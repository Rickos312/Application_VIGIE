# =====================================================================
#  VIGIE 0.9.5 (02/12/2026) - passage en version officielle
#  ERGI SYSTEMS NUMERIC
#
#  Modifications du code d'origine (base-v0.5.html, fige) par remplacements
#  de texte verifies, comme pour la 0.9.4. Chaque bloc indique :
#    SUPPRIME : le texte d'origine retire
#    AJOUTE / MODIFIE : le nouveau texte
#  Le reste de la 0.9.5 (droits, mots de passe, departs, borne...) est dans
#  src/officiel.js. Les parties de securite sont marquees « SÉCURITÉ ».
#
#   1. Paiement : plus aucune mention de demonstration ; activation apres validation ERGI
#   4. Hopital de demonstration supprime (comptes, donnees fictives, bouton, mot de passe « demo »)
#   6. Borne : « Pointage par le responsable », plus d'empreinte
#   8. Messagerie : separateurs de jour, heure de chaque message, boite de reception
#   9. Couleurs de presence : retard -> present (delai) -> heures sup -> a relever
#  11. Legal, Google, visiteurs : lien « Mentions legales », textes alternatifs, bouton « Se connecter » lisible
# =====================================================================

from patches_094 import remplacer, remplacer_bloc  # AJOUTE : memes fonctions verifiees que la 0.9.4


def appliquer(h):  # AJOUTE : applique toutes les modifications 0.9.5 au code d'origine
    # -----------------------------------------------------------------
    # 4. HOPITAL DE DEMONSTRATION SUPPRIME
    # -----------------------------------------------------------------
    # SUPPRIME : bloc « Démonstration : cliquez sur un compte pour entrer directement » et ses boutons « Entrer »
    h = remplacer_bloc(h, "${comptes().some(c => !c.mdp && c.actif !== false) ? `<div class=\"acc\">",  # SUPPRIME : debut du bloc
                       "\n    </form><div class=\"copy\" style=\"position:absolute",  # SUPPRIME : jusqu'a la fin du formulaire
                       "")  # AJOUTE : rien a la place (seuls hopital, identifiant, mot de passe, « Se connecter »)
    # MODIFIE : sous « Connexion », plus le nom de l'hopital de demonstration
    h = remplacer(h, "<div class=\"mute\">${esc(S.settings.hopital)}</div></div></div>\n      <label>Identifiant",
                  "<div class=\"mute\">${esc(S.settings.hopital || 'Votre établissement')}</div></div></div>\n      <label>Identifiant")
    # SUPPRIME : les 6 comptes fictifs (dg, drh, chef.sau, major.sau, chef.pediatrie, admin)
    h = remplacer_bloc(h, "const COMPTES_DEMO = [\n", "\nfunction comptes(){",
                       "const COMPTES_DEMO = [];   // MODIFIE 0.9.5 : plus aucun compte fictif")
    # SÉCURITÉ : un hopital sans compte n'a aucun compte (plus de comptes fictifs de remplacement)
    h = remplacer(h, "function comptes(){ return (S && S.comptes && S.comptes.length) ? S.comptes : COMPTES_DEMO; }",
                  "function comptes(){ return (S && S.comptes) ? S.comptes : []; }   // MODIFIE 0.9.5 (SÉCURITÉ) : plus de comptes de démonstration")
    h = remplacer(h, "function compteMod(){ if(!S.comptes || !S.comptes.length) S.comptes = COMPTES_DEMO.map(c => ({...c})); return S.comptes; }",
                  "function compteMod(){ if(!S.comptes) S.comptes = []; return S.comptes; }   // MODIFIE 0.9.5 : plus de comptes de démonstration")
    # SÉCURITÉ : SUPPRIME la regle « un compte sans mot de passe entre avec demo » : un compte sans mot de passe ne se connecte jamais
    h = remplacer(h, "if(c.mdp) return hexSha(c.sel + '|' + mdp) === c.mdp; return mdp.trim().toLowerCase() === 'demo'; }",
                  "if(c.mdp) return hexSha(c.sel + '|' + mdp) === c.mdp; return false; }   // MODIFIE 0.9.5 (SÉCURITÉ) : « demo » supprimé")
    # SUPPRIME : donnees fictives (66 personnes, pointages, absences) ; AJOUTE : un etablissement vide (services, equipes, reglages)
    h = remplacer_bloc(h, "/* ---------- données de démonstration ---------- */\nfunction demo(){", "\n\n/* ---------- règles de présence",
                       DEMO_095)
    h = remplacer(h, "/* Comptes de démonstration (fictifs) et droits par rôle */", "/* Droits par rôle (MODIFIE 0.9.5 : plus de comptes fictifs) */")  # SUPPRIME : mention de demonstration
    # MODIFIE : au demarrage, etablissement vide au lieu de l'hopital de demonstration
    h = remplacer(h, "S = load() || demo(); if(!S.absences) S.absences = []; if(!S.settings.logo) S.settings.logo = LOGO_DEFAUT; if(!S.histo) S.histo = genHisto(); save();",
                  "S = load() || etatVide(); if(!S.absences) S.absences = []; if(!S.settings.logo) S.settings.logo = LOGO_DEFAUT; if(!S.histo) S.histo = {}; save();   // MODIFIE 0.9.5 : plus de démonstration")
    # SUPPRIME : historique du mois invente (absences, retards, heures sup fictifs)
    h = remplacer_bloc(h, "/* ---------- Historique du mois (démonstration) pour les rapports RH ---------- */\nfunction genHisto(){", "\nfunction histo(p){",
                       "/* ---------- Historique du mois pour les rapports RH (MODIFIE 0.9.5 : plus de données inventées) ---------- */\nfunction genHisto(){ return {}; }")
    # SUPPRIME : retards inventes pour les jours passes du mois (seuls les retards reellement pointes restent)
    h = remplacer_bloc(h, "    // jours passés du mois : données de démonstration (comme le registre des absences), complétées par les retards réellement enregistrés\n",
                       "    // aujourd'hui : calculé en direct d'après les pointages", "")
    # SUPPRIME : bouton « Recharger les données de démonstration » dans Paramètres
    h = remplacer(h, "\n        <button class=\"btn dan\" style=\"margin-top:16px\" onclick=\"if(confirmReset()){S=demo();save();render();toast('Données de démonstration rechargées.')}\">Recharger les données de démonstration</button>", "")
    # MODIFIE : apres suppression de l'hopital, etablissement vide (et non plus l'hopital de demonstration)
    h = remplacer(h, "    S = demo(); initS(); save0();", "    S = etatVide(); initS(); save0();   // MODIFIE 0.9.5")
    # SUPPRIME : mentions de demonstration dans les textes
    h = remplacer(h, " Démonstration : les mots de passe provisoires sont « demo ».</div>", " Chaque compte reçoit un mot de passe provisoire, à changer à la première connexion.</div>")
    h = remplacer(h, "Les jours passés du mois sont des données de démonstration ; les absences déclarées dans l'application s'ajoutent automatiquement.",
                  "Les absences déclarées dans l'application s'ajoutent automatiquement.")
    h = remplacer(h, "Données du mois en cours (démonstration). Les absences", "Données du mois en cours. Les absences")
    h = remplacer(h, "Les retards sont enregistrés automatiquement au pointage. Les jours passés du mois sont des données de démonstration ; ceux enregistrés dans l'application s'y ajoutent.",
                  "Les retards sont enregistrés automatiquement au pointage.")
    h = remplacer(h, "$('#sidehop').textContent = S.settings.hopital.replace(' (démonstration)', '');", "$('#sidehop').textContent = S.settings.hopital || '';   // MODIFIE 0.9.5")

    # SÉCURITÉ : le directeur et l'administrateur ne prennent plus les droits de la RH pour les fiches, services et badges
    # (lecture seule pour eux) ; ils les gardent seulement pour valider un passage a la borne et enregistrer un visage
    h = remplacer(h, "['fiche','vSvcDetail','editer','enreg','vBadge','peutEnroler','validerSecours','badgeExpress'].forEach(function(n){",
                  "['peutEnroler','validerSecours'].forEach(function(n){   // MODIFIE 0.9.5 (SÉCURITÉ) : fiche, vSvcDetail, editer, enreg, vBadge, badgeExpress retirés")

    # -----------------------------------------------------------------
    # 1. PAIEMENT : version officielle
    # -----------------------------------------------------------------
    # MODIFIE : l'hopital n'est plus active des la confirmation
    h = remplacer(h, "Choisissez comment vous souhaitez payer. Votre hôpital est activé dès la confirmation.",
                  "Choisissez comment vous souhaitez payer. Votre hôpital sera activé après validation par ERGI SYSTEMS NUMERIC.")
    # SUPPRIME : « Démonstration : aucun montant n'est réellement débité »
    h = remplacer(h, "🔒 Paiement sécurisé · Démonstration : aucun montant n'est réellement débité.", "🔒 Paiement sécurisé")
    h = remplacer(h, "Chèque à l'ordre de ERGI SYSTEMS NUMERIC. Votre accès est activé le temps de réceptionner et d'encaisser le chèque.",
                  "Chèque à l'ordre de ERGI SYSTEMS NUMERIC. Votre hôpital sera activé après réception du chèque et validation par ERGI SYSTEMS NUMERIC.")
    h = remplacer(h, "La facture contient nos coordonnées bancaires. Votre accès est activé pendant 15 jours, le temps de recevoir le virement.",
                  "La facture contient nos coordonnées bancaires. Votre hôpital sera activé après réception du virement et validation par ERGI SYSTEMS NUMERIC.")
    h = remplacer(h, "${md === 'virement' ? 'Recevoir la facture et activer' : md === 'cheque' ? 'Enregistrer le chèque et activer' : 'Payer ' + fcfa(mt.m)}",
                  "${md === 'virement' ? 'Recevoir la facture' : md === 'cheque' ? 'Enregistrer le chèque' : 'Payer ' + fcfa(mt.m)}")
    # MODIFIE : le paiement est enregistre ; l'hopital reste « en attente » jusqu'a la validation ERGI
    h = remplacer(h, "PAY.mode === 'cheque' ? 'En attente du chèque' : 'Payé', ...",
                  "PAY.mode === 'cheque' ? 'En attente du chèque' : 'Paiement reçu', validation:'en_attente', ...")
    h = remplacer(h, "<b>${p.statut === 'Payé' ? 'Paiement confirmé' :", "<b>${p.statut === 'Paiement reçu' ? 'Paiement enregistré' :")
    h = remplacer(h, "<button class=\"btn pri big\" onclick=\"entrerDG()\">Entrer dans mon hôpital</button></div>`;",
                  "<div class=\"of-attente\">Votre hôpital sera activé après validation par ERGI SYSTEMS NUMERIC. En attendant, seul l'administrateur peut se connecter.</div>"  # AJOUTE
                  "<button class=\"btn pri big\" onclick=\"entrerDG()\">Entrer dans mon hôpital</button></div>`;")

    # -----------------------------------------------------------------
    # 6. BORNE : pointage par le responsable, plus d'empreinte
    # -----------------------------------------------------------------
    h = remplacer(h, "<span>2. Visage / empreinte</span>", "<span>2. Visage</span>")  # SUPPRIME : « empreinte »
    # SUPPRIME : boutons « Passer : badge + visage » et « Passer : badge + empreinte » ; AJOUTE : un seul bouton
    h = remplacer(h, "<button class=\"btn pri\" onclick=\"passage('Badge + reconnaissance faciale')\">Passer : badge + visage</button><button class=\"btn\" onclick=\"passage('Badge + empreinte')\">Passer : badge + empreinte</button>",
                  "<button class=\"btn pri\" onclick=\"OF.pointerResponsable()\">Pointer cette personne</button>")
    h = remplacer(h, "mode.includes('empreinte') ? \"Lecture de l'empreinte…\" : 'Reconnaissance du visage…'", "'Reconnaissance du visage…'")  # SUPPRIME : empreinte
    h = remplacer(h, "et une <b>empreinte numérique chiffrée</b> du visage", "et un <b>modèle numérique chiffré</b> du visage")  # MODIFIE : plus le mot « empreinte »
    h = remplacer(h, "h.textContent = 'Simuler un passage (démonstration)';", "h.textContent = 'Pointage par le responsable';")  # MODIFIE : titre
    h = remplacer(h, "<h2>Simuler un passage</h2>", "<h2>Pointage par le responsable</h2>")  # MODIFIE : titre
    h = remplacer(h, "Choisissez la personne qui se présente à la porte (heure réelle : <b>${hm(T)}</b>).",
                  "Le responsable choisit la personne présente et la pointe (heure réelle : <b>${hm(T)}</b>). Le pointage est marqué « pointé par » son nom.")
    # MODIFIE : la validation manuelle est marquee « pointé par [nom du compte] »
    h = remplacer(h, "enregistrerPassage(p, `Validation manuelle (${ROLES[USER.role].nom})`);", "enregistrerPassage(p, `Pointé par ${USER.nom}`);")

    # -----------------------------------------------------------------
    # 9. COULEURS DE PRESENCE
    # -----------------------------------------------------------------
    # MODIFIE : apres les heures de l'equipe, vert pendant le « délai avant heures sup », puis jaune, puis rouge
    h = remplacer(h, "  if(travail >= quota) return {k:'sup', ...info};\n  if(retard > 0) return {k:'retard', ...info};",
                  "  const delai = (S.settings.delaiSup === undefined ? 30 : +S.settings.delaiSup);   // AJOUTE 0.9.5 : délai avant heures sup (Paramètres)\n"
                  "  if(travail >= quota + delai) return {k:'sup', ...info, hs:travail - quota};   // MODIFIE 0.9.5 : heures sup comptées depuis la fin des heures\n"
                  "  if(travail >= quota) return {k:'ok', ...info, fini:true};   // AJOUTE 0.9.5 : heures faites : vert « Présent » pendant le délai\n"
                  "  if(retard > 0) return {k:'retard', ...info};")
    h = remplacer(h, "txt:'Présent, dans ses heures de travail.'}", "txt:'Présent, dans ses heures de travail ; reste vert pendant le délai avant heures sup une fois ses heures faites.'}")
    h = remplacer(h, "txt:'Heures normales terminées : en heures supplémentaires autorisées.'}",
                  "txt:'Heures faites et délai avant heures sup passé : en heures supplémentaires autorisées.'}")
    # AJOUTE : reglage « Délai avant passage en heures sup » dans Paramètres
    h = remplacer(h, "<label>Heures sup autorisées<input type=\"number\" min=\"0\" max=\"12\" value=\"${s.supAutorisees}\" onchange=\"S.settings.supAutorisees=+this.value;save();render()\"></label>",
                  "<label>Heures sup autorisées<input type=\"number\" min=\"0\" max=\"12\" value=\"${s.supAutorisees}\" onchange=\"S.settings.supAutorisees=+this.value;save();render()\"></label>\n"
                  "          <label>Délai avant passage en heures sup (minutes)<input type=\"number\" min=\"0\" max=\"120\" value=\"${s.delaiSup === undefined ? 30 : s.delaiSup}\" onchange=\"S.settings.delaiSup=+this.value;save();render()\"></label>")

    # -----------------------------------------------------------------
    # 8. MESSAGERIE : dates et heures
    # -----------------------------------------------------------------
    # MODIFIE : heure dans la boite de reception : aujourd'hui 14:52, hier « Hier », cette semaine le jour, avant jj/mm/aaaa
    h = remplacer(h, "  function heureMsg(t){ var d = new Date(t), j = new Date(); return (d.toDateString() === j.toDateString() ? '' : d.toLocaleDateString('fr-FR', {day:'2-digit', month:'2-digit'}) + ' ') + d.toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'}); }",
                  MSG_095)
    # AJOUTE : separateur de jour avant le premier message de chaque jour, heure seule a cote du message,
    #          infobulle (survol ou appui long) : date et heure completes, et pour l'expediteur qui a lu et quand
    h = remplacer(h, "    fil.innerHTML = ms.length ? ms.map(function(m){\n      var moi = m.de === USER.login, n = niveau(m);\n      return '<div class=\"msgm ' + (moi ? 'moi' : '') + '\" style=\"--c:' + NIV[n].c + '\">'",
                  "    var jPrec = '';   // AJOUTE 0.9.5 : jour du message precedent\n"
                  "    fil.innerHTML = ms.length ? ms.map(function(m){\n      var moi = m.de === USER.login, n = niveau(m);\n"
                  "      var jour = new Date(m.t).toDateString(), sep = jour !== jPrec ? '<div class=\"msgjour\"><span>' + esc(jourMsg(m.t)) + '</span></div>' : ''; jPrec = jour;   // AJOUTE 0.9.5\n"
                  "      return sep + '<div class=\"msgm ' + (moi ? 'moi' : '') + '\" title=\"' + esc(detailMsg(m, cid, moi)) + '\" data-info=\"' + esc(detailMsg(m, cid, moi)) + '\" style=\"--c:' + NIV[n].c + '\">'")
    h = remplacer(h, "'</div><div class=\"msgt\">' + heureMsg(m.t) + (moi ? ' · ' + etatLu(m, cid) : '') + '</div></div>';",
                  "'</div><div class=\"msgt\">' + heureSeule(m.t) + (moi ? ' · ' + etatLu(m, cid) : '') + '</div></div>';   // MODIFIE 0.9.5 : heure d'envoi seule")
    # ---------------------------------------------------------------- 11. Légal, Google, visiteurs (03/12/2026)
    # AJOUTE : lien « Mentions légales » dans les 6 pieds de page (accueil, connexion, création, paiement, application)
    h = remplacer(h, "VIGIE · © 2026 ERGI SYSTEMS NUMERIC – Tous droits réservés",  # SUPPRIME : pied de page sans lien
                  "VIGIE · © 2026 ERGI SYSTEMS NUMERIC – Tous droits réservés · <a class=\"lien-legal\" href=\"mentions-legales.html\" target=\"_blank\" rel=\"noopener\">Mentions légales</a>",  # AJOUTE : lien (nouvel onglet : la saisie en cours n'est pas perdue)
                  6)
    # MODIFIE : textes alternatifs des images (lecteurs d'écran, Google) ; avant : alt="" (vide)
    h = remplacer(h, "<img src=\"${S.settings.logo}\" alt=\"\"",  # SUPPRIME : logo sans texte
                  "<img src=\"${S.settings.logo}\" alt=\"Logo de l'établissement\"")  # AJOUTE
    h = remplacer(h, "<div class=\"bpho\">${p.photo ? `<img src=\"${p.photo}\" alt=\"\">",  # SUPPRIME : photo du badge sans texte
                  "<div class=\"bpho\">${p.photo ? `<img src=\"${p.photo}\" alt=\"Photo de ${esc(p.prenom || '')} ${esc(p.nom || '')}\">")  # AJOUTE
    h = remplacer(h, "<div class=\"enres\"><img src=\"${meilleur.photo}\" alt=\"\">",  # SUPPRIME : photo reconnue sans texte
                  "<div class=\"enres\"><img src=\"${meilleur.photo}\" alt=\"Photo de la personne reconnue\">")  # AJOUTE
    h = remplacer(h, "<div class=\"pph\">${p.photo ? `<img src=\"${p.photo}\" alt=\"\">",  # SUPPRIME : photo du profil sans texte
                  "<div class=\"pph\">${p.photo ? `<img src=\"${p.photo}\" alt=\"Photo de ${esc(p.prenom || '')} ${esc(p.nom || '')}\">")  # AJOUTE
    # MODIFIE : bouton « Se connecter » de l'accueil plus lisible sur les photos (avant : fond blanc a 10 %, bordure a 30 %)
    h = remplacer(h, ".landing header .btn{background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.3)}",  # SUPPRIME
                  ".landing header .btn{background:rgba(18,48,74,.55);color:#fff;border-color:rgba(255,255,255,.75);font-weight:600}"  # AJOUTE : fond bleu nuit, bordure nette
                  ".lien-legal{color:inherit;text-decoration:underline}")  # AJOUTE : lien des pieds de page, couleur du texte autour
    return h  # AJOUTE : code modifie


# AJOUTE : etablissement vide (remplace la fonction demo() et ses donnees fictives)
DEMO_095 = r"""/* ---------- établissement vide (MODIFIE 0.9.5 : les données de démonstration sont supprimées) ---------- */
function etatVide(){
  const services = [];   // AJOUTE : liste des services (lieux de travail) sans personne
  SERVICES.forEach(([pole, list]) => list.forEach(nom => services.push({id:'s'+(services.length+1), nom, pole, min:2, chef:null, major:null})));   // AJOUTE
  const equipes = [   // AJOUTE : equipes par defaut (modifiables dans Paramètres)
    {id:'eqA', nom:'Équipe Jour A', debut:'07:30', duree:8},
    {id:'eqB', nom:'Équipe Jour B', debut:'10:00', duree:8},
    {id:'eqN', nom:'Équipe Nuit',   debut:'19:00', duree:12}
  ];
  const settings = {hopital:'', tolerance:15, supAutorisees:4, seuilRouge:18, delaiSup:30};   // AJOUTE : reglages (delai avant heures sup 30 min)
  return {v:3, settings, services, equipes, personnel:[], pointages:[], absences:[], retards:[], histo:{}, bio:{}, comptes:[], journal:[]};   // AJOUTE : aucune personne, aucun compte
}
function demo(){ return etatVide(); }   // MODIFIE 0.9.5 : ancien nom gardé pour les modules, renvoie un établissement vide"""

# AJOUTE : fonctions d'affichage des dates de la messagerie
MSG_095 = r"""  /* MODIFIE 0.9.5 : dates de la messagerie */
  var JOURS_MSG = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];   // AJOUTE : noms des jours
  function ecartJours(t){ var d = new Date(t), j = new Date(); d.setHours(0, 0, 0, 0); j.setHours(0, 0, 0, 0); return Math.round((j - d) / 864e5); }   // AJOUTE : jours entre la date et aujourd'hui
  function heureSeule(t){ return new Date(t).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'}); }   // AJOUTE : 14:52
  function dateLongue(t){ var s = new Date(t).toLocaleDateString('fr-FR', {weekday:'long', day:'numeric', month:'long', year:'numeric'}); return s.charAt(0).toUpperCase() + s.slice(1); }   // AJOUTE : Lundi 30 novembre 2026
  function jourMsg(t){ var e = ecartJours(t); return e <= 0 ? "Aujourd'hui" : e === 1 ? 'Hier' : e < 7 ? JOURS_MSG[new Date(t).getDay()] : dateLongue(t); }   // AJOUTE : separateur de jour du fil
  function heureMsg(t){ var e = ecartJours(t); return e <= 0 ? heureSeule(t) : e === 1 ? 'Hier' : e < 7 ? JOURS_MSG[new Date(t).getDay()] : new Date(t).toLocaleDateString('fr-FR', {day:'2-digit', month:'2-digit', year:'numeric'}); }   // MODIFIE : boite de reception
  function detailMsg(m, cid, moi){   // AJOUTE : infobulle : date et heure completes ; pour l'expediteur, qui a lu et quand
    var t = 'Envoyé le ' + dateLongue(m.t) + ' à ' + heureSeule(m.t);
    if(!moi) return t;
    var lu = (MSG.docs[cid] || {}).lu || {}, L = participants(cid).filter(function(x){ return x !== USER.login && lu[x] && lu[x] >= m.t; });
    return t + (L.length ? ' · Lu par ' + L.map(function(x){ return nomDe(x) + ' (' + (ecartJours(lu[x]) <= 0 ? '' : jourMsg(lu[x]).toLowerCase() + ' ') + heureSeule(lu[x]) + ')'; }).join(', ') : ' · Pas encore lu');
  }"""
