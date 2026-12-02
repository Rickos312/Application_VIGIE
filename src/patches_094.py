# =====================================================================
#  VIGIE 0.9.4 (02/12/2026) - modifications du code d'origine (base-v0.5.html)
#  ERGI SYSTEMS NUMERIC
#
#  Le fichier de base reste fige : chaque modification est un remplacement
#  de texte verifie (le texte d'origine doit etre present exactement une fois,
#  sinon la construction s'arrete). Chaque bloc indique ce qui est SUPPRIME
#  (ancien texte) et ce qui est AJOUTE (nouveau texte).
#
#   1. Heure reelle : l'heure simulee (curseur + bouton « Maintenant ») est supprimee.
#   2. Service / fonction / poste / statut : quatre informations distinctes dans la fiche.
#   3. Nouvelle liste des services et des fonctions.
#  (Les comptes rattaches au fichier du personnel sont dans src/organisation.js.)
# =====================================================================


def remplacer(h, old, new, n=1):
    """Remplace old par new ; old doit apparaitre exactement n fois."""
    assert h.count(old) == n, 'patch 0.9.4 : texte introuvable ou ambigu (%d) : %r' % (h.count(old), old[:90])
    return h.replace(old, new)


def remplacer_bloc(h, debut, fin, new):
    """Remplace tout le texte de debut (inclus) jusqu'a fin (exclu)."""
    assert h.count(debut) == 1, 'patch 0.9.4 : debut de bloc introuvable : %r' % debut[:90]
    i = h.index(debut)
    j = h.index(fin, i)
    return h[:i] + new + h[j:]


# ---------------------------------------------------------------------------
# 2.1 - LISTE DES SERVICES (lieux de travail), regroupes en 4 poles
# SUPPRIME : l'ancienne liste en 6 poles ("Pole Urgences - Reanimation", "Service d'Accueil
#            des Urgences (SAU)", "Accueil - Admissions", "Morgue"...)
# ---------------------------------------------------------------------------
SERVICES_094 = r"""const SERVICES = [
 // 0.9.4 : le SERVICE est le LIEU ou la personne travaille (liste du 02/12/2026)
 ['Pôle Soins',['Urgences','Consultations externes','Médecine générale','Médecine interne','Cardiologie','Pneumologie','Gastro-entérologie','Néphrologie','Neurologie','Endocrinologie-Diabétologie','Dermatologie','Infectiologie','Hématologie','Oncologie','Gériatrie','Pédiatrie','Néonatologie','Gynécologie-Obstétrique / Maternité','Psychiatrie','Ophtalmologie','ORL','Stomatologie / Dentaire','Chirurgie générale','Orthopédie-Traumatologie','Urologie','Neurochirurgie','Bloc opératoire','Anesthésie','Réanimation / Soins intensifs','Hospitalisation','Kinésithérapie / Rééducation']],
 ['Pôle Médico-technique',['Laboratoire','Imagerie médicale / Radiologie','Pharmacie','Banque de sang','Stérilisation']],
 ['Pôle Parcours patient',['Accueil','Admissions','Triage','Caisse / Facturation','Secrétariat médical','Sortie']],
 ['Pôle Administration et support',['Direction générale','Ressources humaines','Comptabilité / Finances','Informatique','Logistique / Magasin','Maintenance biomédicale','Hygiène','Sécurité','Cuisine','Buanderie','Archives','Service social','Ambulances']]
];
"""

# ---------------------------------------------------------------------------
# 2.2 - LISTE DES FONCTIONS (metier / specialite) et tenue associee
# SUPPRIME : 'Médecin interne', 'Médecin externe', 'Infirmier·ère interne', 'Infirmier·ère externe',
#            'Stagiaire interne', "Main-d'œuvre non permanente"... : « interne » et « externe »
#            ne sont plus des fonctions mais des STATUTS (champ separe, voir STATUTS_PRO).
# Format inchange : [fonction, categorie, couleur de blouse, couleur du col (null = combinaison), outil]
# ---------------------------------------------------------------------------
METIERS_094 = r"""/* 0.9.4 – La FONCTION est le métier ou la spécialité (liste du 02/12/2026).
   « Interne » et « externe » ne sont pas des fonctions : ce sont des statuts (voir STATUTS_PRO).
   [fonction, catégorie, couleur de blouse, couleur du col (null = combinaison), outil] */
const METIERS = [
  ['Médecins', [
    ['Médecin généraliste','medical','#ffffff','#9fe3b0','steth'], ['Médecin urgentiste','medical','#ffffff','#f5a3a3','steth'],
    ['Interniste','medical','#ffffff','#9fe3b0','steth'], ['Cardiologue','medical','#ffffff','#f5a3a3','steth'],
    ['Pneumologue','medical','#ffffff','#9fd0f3','steth'], ['Gastro-entérologue','medical','#ffffff','#9fe3b0','steth'],
    ['Néphrologue','medical','#ffffff','#9fd0f3','steth'], ['Neurologue','medical','#ffffff','#9fd0f3','steth'],
    ['Endocrinologue-diabétologue','medical','#ffffff','#9fe3b0','steth'], ['Rhumatologue','medical','#ffffff','#9fd0f3','steth'],
    ['Dermatologue','medical','#ffffff','#9fe3b0','steth'], ['Infectiologue','medical','#ffffff','#9fe3b0','steth'],
    ['Hématologue','medical','#ffffff','#f5a3a3','steth'], ['Oncologue','medical','#ffffff','#9fd0f3','steth'],
    ['Gériatre','medical','#ffffff','#9fe3b0','steth'], ['Pédiatre','medical','#ffffff','#f8c9dc','steth'],
    ['Néonatologue','medical','#ffffff','#f8c9dc','steth'], ['Gynécologue-obstétricien','medical','#ffffff','#f8c9dc','steth'],
    ['Psychiatre','medical','#ffffff','#1fc7b6','carnet'], ['Ophtalmologue','medical','#ffffff','#9fd0f3','steth'],
    ['ORL','medical','#ffffff','#9fd0f3','steth'], ['Anesthésiste-réanimateur','medical','#2e8b84',null,'seringue'],
    ['Radiologue','medical','#1e1e22','#ffffff','film'], ['Biologiste médical','medical','#ffffff','#f5a3a3','tube'],
    ['Anatomopathologiste','medical','#ffffff','#f5a3a3','tube'], ['Médecin légiste','medical','#ffffff','#7f8c8d','carnet'],
    ['Médecin du travail','medical','#ffffff','#9fe3b0','steth']]],
  ['Chirurgiens', [
    ['Chirurgien généraliste / viscéral','medical','#2e8b84',null,''], ['Orthopédiste-traumatologue','medical','#2e8b84',null,''],
    ['Urologue','medical','#2e8b84',null,''], ['Neurochirurgien','medical','#2e8b84',null,''],
    ['Chirurgien cardio-thoracique','medical','#2e8b84',null,''], ['Chirurgien pédiatrique','medical','#2e8b84',null,''],
    ['Chirurgien plasticien','medical','#2e8b84',null,''], ['Chirurgien maxillo-facial','medical','#2e8b84',null,''],
    ['Chirurgien-dentiste','medical','#ffffff','#9fd0f3','']]],
  ['Soins infirmiers et maternité', [
    ["Infirmier diplômé d'État",'paramedical','#9fe3b0','#ffffff','seringue'], ['Infirmier anesthésiste','paramedical','#2e8b84',null,'seringue'],
    ['Infirmier de bloc opératoire','paramedical','#2e8b84',null,''], ['Infirmier de réanimation','paramedical','#9fd0f3','#ffffff','seringue'],
    ['Infirmier puériculteur','paramedical','#f8c9dc','#9fe3b0','seringue'], ['Sage-femme','paramedical','#f8c9dc','#ffffff','steth'],
    ['Aide-soignant','paramedical','#7cf03c','#ffffff',''], ['Auxiliaire de puériculture','paramedical','#f8e08e','#ffffff',''],
    ['Brancardier','paramedical','#ffffff','#f8c9dc','']]],
  ['Pharmacie et médico-technique', [
    ['Pharmacien','medical','#1fc7b6','#1aa6d8','pilule'], ['Préparateur en pharmacie','paramedical','#1fc7b6','#ffffff','pilule'],
    ['Technicien de laboratoire','paramedical','#ffffff','#f5a3a3','tube'], ['Manipulateur en imagerie médicale','paramedical','#1e1e22','#9fd0f3','film'],
    ['Technicien de stérilisation','paramedical','#9fd0f3','#ffffff',''], ['Technicien biomédical','admin','#f07c1e',null,'cle']]],
  ['Rééducation et accompagnement', [
    ['Kinésithérapeute','paramedical','#ffffff','#9b59b6',''], ['Ergothérapeute','paramedical','#ffffff','#9b59b6',''],
    ['Orthophoniste','paramedical','#ffffff','#9b59b6','carnet'], ['Psychologue','paramedical','#ffffff','#1fc7b6','carnet'],
    ['Diététicien / nutritionniste','paramedical','#ffffff','#f2c230','carnet'], ['Assistant social','admin','#1f2f5c','#9fd0f3','dossier']]],
  ['Administration et support', [
    ['Directeur général','admin','#1f2f5c','#ffffff','dossier'], ['Directeur administratif et financier','admin','#1f2f5c','#ffffff','dossier'],
    ['Directeur des ressources humaines','admin','#1f2f5c','#ffffff','dossier'], ['Gestionnaire RH','admin','#1f2f5c','#ffffff','dossier'],
    ['Comptable','admin','#1f2f5c','#ffffff','dossier'], ['Caissier','admin','#1f2f5c','#f2c230','dossier'],
    ['Agent de facturation','admin','#1f2f5c','#f2c230','dossier'], ["Agent d'accueil",'admin','#1f2f5c','#9fd0f3','dossier'],
    ["Agent d'admission",'admin','#1f2f5c','#9fd0f3','dossier'], ['Secrétaire médicale','admin','#1f2f5c','#ffffff','dossier'],
    ['Archiviste','admin','#1f2f5c','#ffffff','dossier'], ['Informaticien','admin','#1f2f5c','#1aa6d8','dossier'],
    ['Logisticien / magasinier','admin','#f07c1e',null,'cle'], ["Agent d'hygiène / d'entretien",'admin','#7fb3d5',null,''],
    ['Agent de sécurité','admin','#1e1e22','#f2c230','radio'], ['Ambulancier / chauffeur','admin','#ffffff','blanc-jaune','radio'],
    ['Cuisinier','admin','#ffffff',null,''], ['Lingère','admin','#f8c9dc',null,'']]]
];
/* 0.9.4 – POSTE : responsabilité hiérarchique (différent de la fonction et du service) */
const POSTES = ['Directeur général','Directeur des ressources humaines','Administrateur du logiciel','Chef de service','Major (surveillant de service)',"Chef d'équipe",'Agent'];
/* 0.9.4 – STATUT : situation administrative (« interne » et « externe » sont des statuts, pas des fonctions) */
const STATUTS_PRO = ['Titulaire','Contractuel','Vacataire','Interne','Externe / stagiaire'];
"""

# ---------------------------------------------------------------------------
# Correspondance des anciennes fonctions vers la nouvelle liste
# SUPPRIME : l'ancienne fonction migrerFonction (qui renvoyait vers 'Médecin interne',
#            'Infirmier·ère interne', 'Stagiaire interne'...)
# ---------------------------------------------------------------------------
MIGRER_094 = r"""/* 0.9.4 – anciennes fonctions (ou texte libre d'un fichier importé) → nouvelle liste des fonctions */
const ANCIENNES_FONCTIONS = {'Médecin interne':'Médecin généraliste', 'Médecin externe':'Médecin généraliste', 'Pharmacien·ne':'Pharmacien',
  'Infirmier·ère interne':"Infirmier diplômé d'État", 'Infirmier·ère externe':"Infirmier diplômé d'État", 'Aide-soignant·e':'Aide-soignant',
  'Laborantin·e':'Technicien de laboratoire', 'Technicien·ne':'Technicien biomédical', 'Brancardier·ère':'Brancardier', 'Ambulancier·ère':'Ambulancier / chauffeur',
  'Morguier·ère':"Agent d'hygiène / d'entretien", 'Personnel administratif':'Secrétaire médicale', 'Stagiaire interne':"Infirmier diplômé d'État",
  "Main-d'œuvre non permanente":"Agent d'hygiène / d'entretien", 'Médecin, chef de service':'Médecin généraliste', 'Infirmier(ère) major':"Infirmier diplômé d'État"};
function migrerFonction(f, cat){
  if(METIER[f]) return f;
  if(ANCIENNES_FONCTIONS[f]) return ANCIENNES_FONCTIONS[f];
  const n = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  const exact = Object.keys(METIER).find(k => n(k) === n(f)); if(exact) return exact;
  const x = String(f || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const regles = [[/sage/, 'Sage-femme'], [/infirm.*anesth/, 'Infirmier anesthesiste'], [/infirm.*bloc/, 'Infirmier de bloc operatoire'],
    [/infirm.*rea/, 'Infirmier de reanimation'], [/pueric/, 'Infirmier puericulteur'], [/infirm/, "Infirmier diplome d'Etat"], [/aide.?soign/, 'Aide-soignant'],
    [/brancard/, 'Brancardier'], [/ambulanc|chauffeur/, 'Ambulancier / chauffeur'], [/prepar/, 'Preparateur en pharmacie'], [/pharma/, 'Pharmacien'],
    [/radiolog/, 'Radiologue'], [/manipulat|imagerie/, 'Manipulateur en imagerie medicale'], [/biolog/, 'Biologiste medical'], [/labo/, 'Technicien de laboratoire'],
    [/kine/, 'Kinesitherapeute'], [/psychiatr/, 'Psychiatre'], [/psycho/, 'Psychologue'], [/dentist/, 'Chirurgien-dentiste'], [/chirurg/, 'Chirurgien generaliste / visceral'],
    [/cardio/, 'Cardiologue'], [/pediatr/, 'Pediatre'], [/gyn|obst/, 'Gynecologue-obstetricien'], [/anesth/, 'Anesthesiste-reanimateur'], [/urgent/, 'Medecin urgentiste'],
    [/medecin|docteur|^dr\b/, 'Medecin generaliste'], [/secret/, 'Secretaire medicale'], [/accueil/, "Agent d'accueil"], [/admission/, "Agent d'admission"],
    [/caiss/, 'Caissier'], [/factur/, 'Agent de facturation'], [/comptab/, 'Comptable'], [/informat/, 'Informaticien'], [/securit|gardien/, 'Agent de securite'],
    [/cuisin/, 'Cuisinier'], [/linge|buander/, 'Lingere'], [/entretien|hygiene|menage|morgu/, "Agent d'hygiene / d'entretien"], [/sterilis/, 'Technicien de sterilisation'],
    [/techn|maintenance/, 'Technicien biomedical'], [/magasin|logisti/, 'Logisticien / magasinier'], [/archiv/, 'Archiviste'], [/ressources humaines|\brh\b/, 'Gestionnaire RH']];
  const r = regles.find(([re]) => re.test(x));
  if(r){ const k = Object.keys(METIER).find(k => n(k) === n(r[1])); if(k) return k; }
  if(cat === 'medical') return 'Médecin généraliste';
  if(cat === 'admin' || cat === 'temporaire') return "Agent d'accueil";
  return "Infirmier diplômé d'État";
}
/* 0.9.4 – statut déduit d'une ancienne fiche (avant la 0.9.4, « interne / externe » étaient écrits dans la fonction) */
function statutDeAncienne(f, cat){
  const x = String(f || '').toLowerCase();
  if(/stagiaire|élève|eleve/.test(x) && !/interne/.test(x)) return 'Externe / stagiaire';
  if(/interne/.test(x) && !/^interniste/.test(x)) return 'Interne';
  if(/externe/.test(x)) return 'Externe / stagiaire';
  if(/main-d|non permanente|vacat/.test(x) || cat === 'temporaire') return 'Vacataire';
  if(cat === 'interne') return 'Interne';
  return 'Titulaire';
}
/* 0.9.4 – catégorie (utilisée pour les tableaux et les couleurs) : déduite du statut, puis de la fonction */
function categorieDe094(p){
  if(p.statutPro === 'Interne' || p.statutPro === 'Externe / stagiaire') return 'interne';
  if(p.statutPro === 'Vacataire') return 'temporaire';
  return (METIER[p.fonction] || {}).cat || 'paramedical';
}
/* 0.9.4 – mise à niveau d'une fiche : statut, poste, fonction de la nouvelle liste, catégorie */
function normaliserFiche094(p){
  let n = 0;
  if(!p.statutPro){ p.statutPro = statutDeAncienne(p.fonction, p.categorie); n++; }
  if(!p.poste){ const x = String(p.fonction || '').toLowerCase(); p.poste = /chef de service/.test(x) ? 'Chef de service' : /major/.test(x) ? 'Major (surveillant de service)' : 'Agent'; n++; }
  const f = migrerFonction(p.fonction, p.categorie); if(f !== p.fonction){ p.fonction = f; n++; }
  const c = categorieDe094(p); if(c !== p.categorie){ p.categorie = c; n++; }
  return n;
}
"""


def appliquer(h):
    # ======================================================= 1. HEURE REELLE
    # SUPPRIME : le curseur « Heure simulée » et le bouton « Maintenant » du bandeau
    h = remplacer(h, """      <div class="clock" title="Faites glisser pour simuler l'heure de la journée">
        <div><span>Heure simulée</span><br><b id="clk">14:00</b></div>
        <input type="range" id="slider" min="300" max="1439" step="5">
        <button class="btn sm" id="now" title="Revenir à l'heure actuelle">Maintenant</button>
      </div>""",
        # AJOUTE : horloge en lecture seule, heure de l'ordinateur (mise à jour par organisation.js)
        """      <div class="clock" title="Heure réelle de l'ordinateur">
        <div><span>Heure réelle</span><br><b id="clk">--:--</b></div>
      </div>""")
    # SUPPRIME : let T = 14*60 (heure simulée fixée à 14 h) ; AJOUTE : heure de l'ordinateur
    h = remplacer(h, "let T = 14*60;              // heure simulée, en minutes depuis minuit",
        "// 0.9.4 : heure RÉELLE (date et heure de l'ordinateur), en minutes depuis minuit ; plus d'heure simulée\n"
        "function heureReelle(){ const d = new Date(); return d.getHours()*60 + d.getMinutes(); }\n"
        "let T = heureReelle();\n"
        "/* 0.9.4 : pointages du jour. Un pointage daté (ts = date et heure réelles) est replacé par rapport\n"
        "   à minuit aujourd'hui (négatif = la veille, pour l'équipe de nuit) ; les plus anciens sont ignorés. */\n"
        "function ptsJour(){\n"
        "  T = heureReelle();   // l'heure de référence est toujours celle de l'instant présent\n"
        "  const m0 = new Date(); m0.setHours(0, 0, 0, 0); const z = m0.getTime(), L = S.pointages || [], c = ptsJour.c;\n"
        "  if(c && c.s === L && c.n === L.length && c.z === z && c.d === L[L.length - 1]) return c.v;\n"
        "  const v = L.map(x => x.ts ? Object.assign({}, x, {t:Math.floor((x.ts - z) / 60000)}) : x).filter(x => x.t >= -1440);\n"
        "  ptsJour.c = {s:L, n:L.length, z, d:L[L.length - 1], v}; return v;\n"
        "}")
    # MODIFIE : statut calculé à l'heure réelle, sur les pointages du jour (S.pointages -> ptsJour())
    h = remplacer(h, "// Calcule le statut d'une personne à l'heure simulée T", "// Calcule le statut d'une personne à l'heure réelle T (0.9.4)")
    h = remplacer(h, "const pts = S.pointages.filter(x => x.pid === p.id && x.t <= T).sort((a, b) => a.t - b.t);",
                     "const pts = ptsJour().filter(x => x.pid === p.id && x.t <= T).sort((a, b) => a.t - b.t);")
    h = remplacer(h, "const pts = S.pointages.filter(x => x.pid === id).sort((a, b) => a.t - b.t);",
                     "const pts = ptsJour().filter(x => x.pid === id).sort((a, b) => a.t - b.t);")
    h = remplacer(h, "${S.pointages.filter(x => x.t <= T).sort((a, b) => b.t - a.t).slice(0, 10)",
                     "${ptsJour().filter(x => x.t <= T).sort((a, b) => b.t - a.t).slice(0, 10)")
    # MODIFIE : un passage à la borne est enregistré à l'heure réelle de l'instant même
    h = remplacer(h, "S.pointages.push({pid:p.id, sid:BORNE.sid, type, t:T, mode});",
                     "S.pointages.push({pid:p.id, sid:BORNE.sid, type, t:(T = heureReelle()), mode});", 2)
    # SUPPRIME : mise à jour du curseur à chaque affichage
    h = remplacer(h, "  $('#clk').textContent = hm(T);\n  $('#slider').value = T;\n", "  $('#clk').textContent = hm(T);\n")
    # SUPPRIME : les commandes du curseur et du bouton « Maintenant »
    h = remplacer(h, """$('#slider').oninput = e => { T = +e.target.value; if(VIEW !== 'borne') render(); else { $('#clk').textContent = hm(T); } };
$('#slider').onchange = () => render();
$('#now').onclick = () => { const d = new Date(); T = Math.max(300, d.getHours()*60 + d.getMinutes()); render(); toast('Heure réelle : ' + hm(T)); };
""", "// 0.9.4 : curseur d'heure simulée supprimé ; l'horloge suit l'heure de l'ordinateur (organisation.js)\n")
    # MODIFIE : textes d'aide qui parlaient de l'heure simulée
    h = remplacer(h, "faire glisser l'heure simulée en haut pour voir la journée défiler.",
                     "l'heure affichée en haut est l'heure réelle de l'ordinateur.")
    h = remplacer(h, "(heure simulée : <b>${hm(T)}</b>)", "(heure réelle : <b>${hm(T)}</b>)")

    # ======================================================= 2.1 SERVICES
    h = remplacer_bloc(h, "// Services d'un hôpital général public, regroupés par pôle", "\nconst NOMS = ",
        "// Services d'un hôpital général public, regroupés par pôle\n" + SERVICES_094)
    # MODIFIE : services de démonstration et comptes proposés à la création, avec les nouveaux noms
    h = remplacer(h, """const cibles = ["Service d'Accueil des Urgences (SAU)",'Réanimation polyvalente','Chirurgie générale et viscérale','Pédiatrie',"Maternité – Salle d'accouchement",'Consultations externes','Médecine interne','Laboratoire de biologie médicale'];""",
                     """const cibles = ['Urgences','Réanimation / Soins intensifs','Chirurgie générale','Pédiatrie','Gynécologie-Obstétrique / Maternité','Consultations externes','Médecine interne','Laboratoire'];""")
    h = remplacer(h, """svc:"Service d'Accueil des Urgences (SAU)\"""", """svc:'Urgences'""", 6)

    # ======================================================= 2.2 FONCTIONS, POSTES, STATUTS
    h = remplacer_bloc(h, "/* v0.7 – Fonctions exercées à l'hôpital (liste organisée) et tenue associée.", "\nconst METIER = {};", METIERS_094)
    h = remplacer_bloc(h, "/* anciennes fonctions → nouvelle liste */\nfunction migrerFonction(f, cat){", "\nfunction optionsFonctions", MIGRER_094)
    # MODIFIE : options de choix du poste et du statut (à côté de celles de la fonction)
    h = remplacer(h, "function optionsFonctions(sel){",
        "function optionsPostes(sel){ return POSTES.map(x => `<option ${x === (sel || 'Agent') ? 'selected' : ''}>${esc(x)}</option>`).join(''); }\n"
        "function optionsStatuts(sel){ return STATUTS_PRO.map(x => `<option ${x === (sel || 'Titulaire') ? 'selected' : ''}>${esc(x)}</option>`).join(''); }\n"
        "function optionsFonctions(sel){")
    # MODIFIE : personnel de démonstration : la fonction vient de la nouvelle liste, statut séparé
    h = remplacer(h, "fonction:pick(FONCTIONS[cat]), equipe:",
        "fonction:pick(FONCTIONS[cat].length ? FONCTIONS[cat] : FONCTIONS.paramedical), statutPro:cat === 'interne' ? 'Interne' : cat === 'temporaire' ? 'Vacataire' : 'Titulaire', poste:'Agent', equipe:")
    h = remplacer(h, "s.chef = m.find(p => p.categorie === 'medical')?.id || null;",
                     "s.chef = m.find(p => p.categorie === 'medical')?.id || null; m.forEach(p => { if(p.id === s.chef) p.poste = 'Chef de service'; });")
    h = remplacer(h, "s.major = m.find(p => /Infirmier/.test(p.fonction) && p.categorie === 'paramedical')?.id || null; });",
                     "s.major = m.find(p => /Infirmier/.test(p.fonction) && p.categorie === 'paramedical')?.id || null; m.forEach(p => { if(p.id === s.major) p.poste = 'Major (surveillant de service)'; }); });")
    # MODIFIE : mise à jour des fiches existantes au démarrage (statut + poste + fonction de la nouvelle liste)
    h = remplacer(h, """    const f = migrerFonction(p.fonction, p.categorie); if(f !== p.fonction){ p.fonction = f; n++; }
    p.categorie = METIER[p.fonction].cat;""", """    n += normaliserFiche094(p);   // 0.9.4 (remplace : migrerFonction + p.categorie = METIER[p.fonction].cat)""")

    # ---- fiche du personnel : quatre champs distincts (service, fonction, poste, statut)
    h = remplacer(h, """<label>Fonction<select id="f_fn" onchange="majApercu()">${optionsFonctions(p.fonction)}</select></label>
      <label class="full">Service d'affectation<select id="f_svc" onchange="majCode()">""",
        """<label>Fonction (métier, spécialité)<select id="f_fn" onchange="majApercu()">${optionsFonctions(p.fonction)}</select></label>
      <label>Poste (responsabilité)<select id="f_poste">${optionsPostes(p.poste)}</select></label>
      <label>Statut<select id="f_stat" onchange="majApercu()">${optionsStatuts(p.statutPro)}</select></label>
      <label class="full">Service (lieu de travail)<select id="f_svc" onchange="majCode()">""")
    h = remplacer(h, "['f_fn','la fonction'],['f_svc','le service d\\'affectation']",
                     "['f_fn','la fonction'],['f_poste','le poste'],['f_stat','le statut'],['f_svc','le service']")
    h = remplacer(h, "sexe:v('f_sexe'), fonction:m.n, categorie:m.cat, serviceId:v('f_svc'),",
                     "sexe:v('f_sexe'), fonction:m.n, poste:v('f_poste'), statutPro:v('f_stat'), categorie:categorieDe094({fonction:m.n, statutPro:v('f_stat')}), serviceId:v('f_svc'),")
    # aperçu de l'avatar : la couleur suit aussi le statut (interne / stagiaire)
    h = remplacer(h, "categorie:(METIER[fn] || {}).cat || 'admin', fonction:fn,",
                     "categorie:categorieDe094({fonction:fn, statutPro:g('f_stat')}), fonction:fn,")
    # ---- fiche affichée : fonction, poste, service et statut
    h = remplacer(h, """<div class="mute">${esc(p.fonction)} · ${esc(svcNom(p.serviceId))}</div>""",
        """<div class="mute">${esc(p.fonction)} · ${esc(p.poste || 'Agent')} · ${esc(svcNom(p.serviceId))}</div>""")
    h = remplacer(h, """<tr><th>Matricule</th><td>${esc(p.matricule)}</td><th>Service</th><td>${esc(svcNom(p.serviceId))}</td></tr>""",
        """<tr><th>Matricule</th><td>${esc(p.matricule)}</td><th>Service</th><td>${esc(svcNom(p.serviceId))}</td></tr>
      <tr><th>Fonction</th><td>${esc(p.fonction)}</td><th>Poste</th><td>${esc(p.poste || 'Agent')}</td></tr>
      <tr><th>Statut</th><td>${esc(p.statutPro || 'Titulaire')}</td><th></th><td></td></tr>""")
    # ---- liste du personnel : colonnes Poste et Statut
    h = remplacer(h, "<th>Matricule</th><th>Fonction</th><th>Code service</th>", "<th>Matricule</th><th>Fonction</th><th>Poste</th><th>Statut</th><th>Code service</th>")
    h = remplacer(h, "<td>${esc(p.fonction)}</td><td style=\"font-size:12px\">${esc(codeService(p))}</td>",
                     "<td>${esc(p.fonction)}</td><td>${esc(p.poste || 'Agent')}</td><td>${esc(p.statutPro || 'Titulaire')}</td><td style=\"font-size:12px\">${esc(codeService(p))}</td>")
    h = remplacer(h, "(p.prenom+' '+p.nom+' '+p.matricule+' '+p.fonction).toLowerCase().includes(q));",
                     "(p.prenom+' '+p.nom+' '+p.matricule+' '+p.fonction+' '+(p.poste || '')+' '+(p.statutPro || '')).toLowerCase().includes(q));")
    # ---- import Excel / CSV : colonnes « fonction », « poste » et « statut » distinctes
    # SUPPRIME : fn:col('fonction','poste') (la colonne « poste » était lue comme la fonction)
    h = remplacer(h, "fn:col('fonction','poste'),", "fn:col('fonction','metier','specialite'), po:col('poste','responsabilite'), st:col('statut'),")
    h = remplacer(h, "if(METIER[fonction]) cat = METIER[fonction].cat;",
        "const statutPro = c.st >= 0 && r[c.st] ? (STATUTS_PRO.find(s => norm(s) === norm(r[c.st]) || norm(s).startsWith(norm(r[c.st]).slice(0, 5))) || statutDeAncienne(r[c.st], cat)) : statutDeAncienne(r[c.fn] || '', cat);\n"
        "    const poste = c.po >= 0 && r[c.po] ? (POSTES.find(s => norm(s) === norm(r[c.po]) || norm(s).startsWith(norm(r[c.po]).slice(0, 5))) || 'Agent') : 'Agent';\n"
        "    cat = categorieDe094({fonction, statutPro});")
    # MODIFIE : sans colonne « fonction », les catégories sans fonction propre (interne, temporaire) prennent celle du paramédical
    h = remplacer(h, "r[c.fn] ? metierDe(r[c.fn], cat) : FONCTIONS[cat][0];", "r[c.fn] ? metierDe(r[c.fn], cat) : (FONCTIONS[cat][0] || FONCTIONS.paramedical[0]);")
    h = remplacer(h, "nom, prenom, categorie:cat, fonction,\n", "nom, prenom, categorie:cat, fonction, poste, statutPro,\n")
    # MODIFIE : aide de l'assistant de création (étape 2) : fiche de chaque compte et case « Parcours patient complet »
    h = remplacer(h, "Créez d\\'abord le directeur général, puis la RH, les chefs de service et les majors. Chacun reçoit un identifiant et un mot de passe provisoire, affiché une seule fois et imprimable.",
        "Créez d\\'abord le directeur général, puis la RH, les chefs de service et les majors (nom, service et fonction) : chacun a sa fiche du personnel. Cochez « Parcours patient complet » pour créer aussi les comptes de l\\'accueil (qui fait aussi le triage), des admissions (caisse / facturation et sortie), du secrétariat, des consultations, du laboratoire, de l\\'imagerie, de la pharmacie et de l\\'hospitalisation. Chacun reçoit un identifiant et un mot de passe provisoire, affiché une seule fois et imprimable.")
    return h
