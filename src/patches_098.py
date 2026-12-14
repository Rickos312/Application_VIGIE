# =====================================================================
#  VIGIE 0.9.8 (12/12/2026) - comptes en arborescence
#  ERGI SYSTEMS NUMERIC
#
#  Modifications du code d'origine (base-v0.5.html, fige) par remplacements
#  de texte verifies, comme pour les versions 0.9.4 a 0.9.7.
#
#   1. Creation de l'hopital : l'etape 2 (ancien tableau DG / RH / chefs de
#      service / majors) est remplacee par les 3 grands comptes (comptes.js)
#   2. Plus de choix de formule ni de paiement : on entre directement dans
#      l'hopital (la validation par ERGI, faite sur le serveur, ne change pas)
#   3. Anciens formulaires de creation des comptes supprimes : page
#      « Comptes de l'equipe » (vEquipe, ajouterCompte) et carte « Creer un
#      compte » de l'Administration (VG.ajouter). La page Comptes (comptes.js)
#      les remplace.
#   4. Noms des roles (Administration, messagerie) accessibles a comptes.js
# =====================================================================

from patches_094 import remplacer, remplacer_bloc  # AJOUTE : memes fonctions verifiees que la 0.9.4


def appliquer(h):  # AJOUTE : applique toutes les modifications 0.9.8

    # ---------- 1. assistant de creation de l'hopital
    h = remplacer(h,
        "<p class=\"mute\">Le directeur crée l'établissement. Il donnera ensuite un accès à la RH, aux chefs de service et aux majors.</p>",
        "<p class=\"mute\">L'administrateur crée l'établissement. Il crée ensuite les comptes de l'équipe, rangés en 3 grands comptes.</p>")  # MODIFIE 0.9.8
    h = remplacer_bloc(h,
        "  if(st === 2) corps = `<p class=\"mute\">Créez les accès de votre équipe.",   # SUPPRIME 0.9.8 : ancien tableau (RH, chef de service, major) et bouton « Ajouter un compte »
        "  if(st === 3) corps = ",
        "  if(st === 2) corps = '<div id=\"cpt_w\"></div>';   // MODIFIE 0.9.8 : les 3 grands comptes et leurs sous-comptes (comptes.js)\n")
    h = remplacer_bloc(h,
        "<tr><th>Comptes</th><td>${W.comptes.filter(c => c.nom.trim())",   # SUPPRIME 0.9.8 : recapitulatif par role (RH, chef de service, major)
        "</table>\n      <div class=\"note\" style=\"margin-top:12px\">Après la création",
        "<tr><th>Comptes</th><td id=\"cpt_recap\"></td></tr>")   # MODIFIE 0.9.8 : recapitulatif par grand compte (comptes.js)
    h = remplacer(h,
        "Après la création, vous choisirez votre formule d'abonnement. Chaque compte reçoit un mot de passe provisoire, à changer à la première connexion.",
        "Après la création, vous entrez directement dans votre hôpital. Chaque compte reçoit un mot de passe provisoire, à changer à la première connexion.")   # MODIFIE 0.9.8 : plus de formule
    h = remplacer(h,
        "Après la création, vous choisirez votre formule d'abonnement. Les mots de passe provisoires de l'équipe s'afficheront une seule fois, avec un bouton pour les imprimer.",
        "Après la création, vous entrez directement dans votre hôpital. Les mots de passe provisoires de l'équipe s'afficheront une seule fois, rangés par grand compte, avec un bouton pour les imprimer.")   # MODIFIE 0.9.8
    h = remplacer(h, "<span>4. Votre formule</span>", "")   # SUPPRIME 0.9.8 : etape « Votre formule »
    h = remplacer(h,
        "Votre établissement, vos équipes de direction, puis votre formule. Vous entrez ensuite directement sur le plan de votre hôpital.",
        "Votre établissement, puis les comptes de votre équipe en 3 grands comptes. Vous entrez ensuite directement dans votre hôpital.")   # MODIFIE 0.9.8
    h = remplacer(h,
        "À l'étape suivante, vous créerez le compte du directeur général avec ceux de l'équipe.",
        "À l'étape suivante, vous créerez les comptes de l'équipe : Administration, Parcours du patient, Contrôle hygiène qualité.")   # MODIFIE 0.9.8
    h = remplacer(h,
        "Créez d'abord le compte du directeur général, puis ceux de la RH, des chefs de service et des majors. Chacun recevra un identifiant et un mot de passe provisoire, affiché une seule fois et imprimable.",
        "Cliquez sur un grand compte pour ouvrir ses sous-comptes, puis saisissez le nom des personnes. Chacune recevra un identifiant et un mot de passe provisoire, affiché une seule fois et imprimable.")   # MODIFIE 0.9.8
    h = remplacer_bloc(h, "<p><b>2. Les comptes.</b>", "<p><b>3. Vérification et formule.</b>",   # SUPPRIME 0.9.8 : aide de l'ancienne etape 2 (chefs de service, majors, « Parcours patient complet »)
        "<p><b>2. Les comptes.</b> Trois grands comptes : Administration, Parcours du patient, Contrôle hygiène qualité. Cliquez sur l\\'un d\\'eux pour saisir les personnes de ses sous-comptes. Chacune reçoit un identifiant et un mot de passe provisoire, affiché une seule fois et imprimable.</p>' +\n        '")   # MODIFIE 0.9.8
    h = remplacer(h,
        "<p><b>3. Vérification et formule.</b> Relisez le récapitulatif, créez l\\'hôpital, puis choisissez votre formule.</p>",
        "<p><b>3. Vérification.</b> Relisez le récapitulatif puis créez l\\'hôpital : vous entrez directement dedans.</p>")   # MODIFIE 0.9.8 : plus de formule

    # ---------- 2. plus de choix de formule ni de paiement
    h = remplacer(h, "  save(); W = null; vFormule();\n",
        "  save(); W = null;   // MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : vFormule()) ; comptes.js fait entrer dans l'hôpital\n", 2)
    h = remplacer_bloc(h,
        "/* ---------- Choix de la formule (juste après la création du compte de l'hôpital) ---------- */",   # SUPPRIME 0.9.8 : cartesFormules, vFormule, choisirFormule, PAY, MODES_PAY, montantPay, vPaiement, lirePay, payer
        "function entrerDG(){",
        "/* SUPPRIME 0.9.8 : choix de la formule et paiement de l'abonnement après la création de l'hôpital.\n"
        "   L'abonnement est enregistré par ERGI SYSTEMS NUMERIC (console ERGI) ; l'hôpital reste en attente de validation. */\n")

    # ---------- 3. anciens formulaires de creation des comptes
    h = remplacer_bloc(h, "function vEquipe(){", "function basculerCompte(login){",
        "/* SUPPRIME 0.9.8 : vEquipe (page « Comptes de l'équipe ») et ajouterCompte (chef de service ou major).\n"
        "   Remplacés par la page Comptes en arborescence (comptes.js, window.vEquipe). */\n")
    h = remplacer_bloc(h, "        '<div class=\"card\"><h2>Créer un compte</h2><div class=\"form\">' +",   # SUPPRIME 0.9.8 : formulaire « Créer un compte » de l'Administration
        "      '</div>' +\n      '<div class=\"grid\" style=\"grid-template-columns:repeat(auto-fit,minmax(320px,1fr));margin-top:14px\">' +",
        "        '<div class=\"card\"><h2>Créer un compte</h2><p style=\"font-size:13px;margin:4px 0 12px\">Les comptes se créent sur la page Comptes, rangés en 3 grands comptes : Administration, Parcours du patient, Contrôle hygiène qualité.</p>' +   // AJOUTE 0.9.8\n"
        "          '<button class=\"btn pri\" style=\"width:100%\" onclick=\"go(\\'equipe\\')\">Ouvrir la création des comptes</button></div>' +   // AJOUTE 0.9.8\n")
    h = remplacer_bloc(h, "  VG.ajouter = function(){", "  VG.basculer = function(login){",
        "  /* SUPPRIME 0.9.8 : VG.ajouter (création d'un compte depuis l'Administration) : voir la page Comptes (comptes.js) */\n")
    h = remplacer(h, "equipe:\"Comptes de l'équipe\"", "equipe:'Comptes'")   # MODIFIE 0.9.8 : titre de la page
    h = remplacer(h,
        "${['dg','admin'].includes(USER.role) ? `<div class=\"card\" style=\"margin-bottom:14px\"><div class=\"row\" style=\"gap:14px;flex-wrap:wrap\"><div><h2 style=\"margin-bottom:2px\">Comptes de l'équipe</h2><div class=\"mute\" style=\"font-size:13px\">Ajouter un chef de service ou un major, désactiver ou supprimer un compte quand quelqu'un quitte l'hôpital.</div>",
        "${['admin'].includes(USER.role) ? `<div class=\"card\" style=\"margin-bottom:14px\"><div class=\"row\" style=\"gap:14px;flex-wrap:wrap\"><div><h2 style=\"margin-bottom:2px\">Comptes</h2><div class=\"mute\" style=\"font-size:13px\">Créer les comptes de l'équipe en 3 grands comptes (Administration, Parcours du patient, Contrôle hygiène qualité), désactiver un compte quand quelqu'un quitte l'hôpital.</div>")   # MODIFIE 0.9.8 : administrateur seulement (seul lui crée les comptes)

    # ---------- 4. noms des roles accessibles aux modules
    h = remplacer(h, "  var ROLE_COURT = {", "  var ROLE_COURT = window.ROLE_COURT = {")   # MODIFIE 0.9.8 : comptes.js ajoute les nouveaux sous-comptes
    h = remplacer(h, "  var ROLE_MSG = {", "  var ROLE_MSG = window.ROLE_MSG = {")   # MODIFIE 0.9.8 : idem pour la messagerie

    # ---------- 5. messages automatiques (paiement reçu, annulation…) pour enrolement.js et caisse.js
    h = remplacer(h, "  function bloquer(b, oui){ if(b){ b.disabled = oui; b.textContent = oui ? 'Envoi…' : 'Envoyer'; } }\n",
        "  function bloquer(b, oui){ if(b){ b.disabled = oui; b.textContent = oui ? 'Envoi…' : 'Envoyer'; } }\n"
        "  VG.envoyerAuto = function(logins, txt, niv){   // AJOUTE 0.9.8 : message envoyé par VIGIE au nom du compte connecté\n"
        "    if(!USER || !logins || !logins.length) return Promise.resolve(null);   // AJOUTE 0.9.8\n"
        "    var parts = logins.concat([USER.login]).filter(function(l, i, a){ return l && a.indexOf(l) === i; });   // AJOUTE 0.9.8 : destinataires + expéditeur\n"
        "    if(parts.length < 2) return Promise.resolve(null);   // AJOUTE 0.9.8 : pas de message à soi-même\n"
        "    return envoyerDans(idConv(parts), parts, String(txt).slice(0, 2000), niv || 'normal').catch(function(){ return null; });   // AJOUTE 0.9.8 : hors ligne : pas de message, sans erreur\n"
        "  };\n")
    return h
