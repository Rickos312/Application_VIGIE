#!/usr/bin/env python3
# AJOUTE 0.9.5 : page de lecture du code de VIGIE en couleurs (ERGI SYSTEMS NUMERIC)
#   - commentaires : VERT
#   - code de securite : ROUGE
#   - reste du code : GRIS
# Utilisation (depuis la racine du depot) :
#   python3 outils/code_en_couleurs.py            -> ecrit docs/code-vigie.html
# La page est autonome (aucun script, aucune ressource externe) : elle s'ouvre dans n'importe quel navigateur.

import html  # AJOUTE : echappement du texte (le code s'affiche tel quel, sans etre interprete)
import os  # AJOUTE : chemins des fichiers
import re  # AJOUTE : reperage des mots de securite
import sys  # AJOUTE : lecture d'un dossier de sortie optionnel

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # AJOUTE : racine du depot

# AJOUTE : fichiers montres dans la page (le fichier de base fige src/base-v0.5.html n'y est pas :
# il est tres long et contient des images ; ses modifications sont dans src/patches_*.py)
FICHIERS = [  # AJOUTE : liste ordonnee des fichiers a afficher
    'src/secu.js',  # AJOUTE : module de securite (entierement en rouge)
    'console/vigie-auth.js',  # AJOUTE : service d'authentification (entierement en rouge)
    'firestore.rules',  # AJOUTE : regles d'acces a la base (entierement en rouge)
    'src/charge.js',  # AJOUTE 0.9.6 : montee en charge (morceaux, archives, IndexedDB)
    'src/officiel.js',  # AJOUTE : version officielle 0.9.5 (si present)
    'src/organisation.js',  # AJOUTE : comptes et organisation 0.9.4
    'src/pp.js',  # AJOUTE : parcours patient
    'src/rh.js',  # AJOUTE : paie et conges
    'src/sync.js',  # AJOUTE : synchronisation
    'src/accueil.js',  # AJOUTE : accueil
    'console/vigie-console.js',  # AJOUTE : console Admin ERGI
    'src/build.py',  # AJOUTE : assemblage de l'application
    'src/patches_094.py',  # AJOUTE : modifications 0.9.4
    'src/patches_095.py',  # AJOUTE : modifications 0.9.5 (si present)
    'src/patches_096.py',  # AJOUTE 0.9.6 : modifications 0.9.6
    'console/morceaux.js',  # AJOUTE 0.9.6 : lecture des morceaux par la console
    'src/patches_097.py',  # AJOUTE 0.9.7 : reconnaissance faciale
    'src/comptes.js',  # AJOUTE 0.9.8 : comptes en arborescence
    'src/enrolement.js',  # AJOUTE 0.9.8 : bureau d'enrolement, badge, trajet
    'src/caisse.js',  # AJOUTE 0.9.8 : caisse, recus, annulations, cloture, nuits
    'src/dossier.js',  # AJOUTE 0.9.8 etape 2 : dossier medical
    'src/transport.js',  # AJOUTE 14/12/2026 : ambulancier et brancardier (scan du bracelet, temps de trajet)
    'src/tickets.js',  # AJOUTE 14/12/2026 : tickets d'intervention du Controle hygiene qualite
    'src/rdv.js',  # AJOUTE (cahier des charges 3.1) : rendez-vous et plannings
    'src/traitements.js',  # AJOUTE (3.2) : suivi des traitements, historique complet
    'src/rapports.js',  # AJOUTE (3.4) : rapports d'activite et tableaux de bord
    'src/patches_098.py',  # AJOUTE 0.9.8 : creation de l'hopital sans formule ni paiement, anciens formulaires de comptes supprimes
]

# AJOUTE : fichiers dont TOUT le code est de la securite
TOUT_SECURITE = {'src/secu.js', 'console/vigie-auth.js', 'firestore.rules'}

# AJOUTE : mots qui signalent une ligne de securite dans les autres fichiers
MOTS_SECU = re.compile(  # AJOUTE : expression des mots de securite
    r'S[ÉE]CURIT[ÉE]|mot de passe|\bmdp\b|hacherMdp|verifMdp|mdpProvisoire|mdpFaible|pbkdf2|PBKDF2|'
    r'\bjeton\b|token|csrf|CSRF|Content-Security-Policy|\bsel\b|hach|chiffr|d[ée]chiffr|'
    r'bloque|blocage|lectureSeule|LECTURE_SEULE|vueAutorisee|droits?\b|refus|autoris',
    re.I)

DEBUT_BLOC = re.compile(r'SÉCURITÉ\s*:?\s*D[ÉE]BUT|D[ÉE]BUT\s+SÉCURITÉ')  # AJOUTE : debut d'un bloc de securite
FIN_BLOC = re.compile(r'FIN\s+SÉCURITÉ')  # AJOUTE : fin d'un bloc de securite


def couper(ligne, etat, python):
    """AJOUTE : coupe une ligne en (code, commentaire) ; etat = dans un commentaire /* */ ou non."""
    if python:  # AJOUTE : fichiers Python : commentaire apres # (hors chaine)
        q = None  # AJOUTE : guillemet ouvert
        for i, ch in enumerate(ligne):  # AJOUTE : parcours caractere par caractere
            if q:  # AJOUTE : dans une chaine
                if ch == '\\':  # AJOUTE : caractere echappe : on l'ignore
                    continue  # AJOUTE
                if ch == q:  # AJOUTE : fin de la chaine
                    q = None  # AJOUTE
            elif ch in '\'"':  # AJOUTE : debut d'une chaine
                q = ch  # AJOUTE
            elif ch == '#':  # AJOUTE : debut du commentaire
                return ligne[:i], ligne[i:], etat  # AJOUTE
        return ligne, '', etat  # AJOUTE : pas de commentaire
    code, com, i, q = '', '', 0, None  # AJOUTE : JavaScript / regles Firestore
    while i < len(ligne):  # AJOUTE : parcours de la ligne
        ch, deux = ligne[i], ligne[i:i + 2]  # AJOUTE : caractere courant et paire
        if etat:  # AJOUTE : dans un commentaire /* ... */
            j = ligne.find('*/', i)  # AJOUTE : cherche la fin
            if j < 0:  # AJOUTE : le commentaire continue a la ligne suivante
                com += ligne[i:]  # AJOUTE
                return code, com, True  # AJOUTE
            com += ligne[i:j + 2]  # AJOUTE : partie commentaire
            i, etat = j + 2, False  # AJOUTE : on revient au code
            continue  # AJOUTE
        if q:  # AJOUTE : dans une chaine
            code += ch  # AJOUTE
            if ch == '\\' and i + 1 < len(ligne):  # AJOUTE : caractere echappe
                code += ligne[i + 1]  # AJOUTE
                i += 2  # AJOUTE
                continue  # AJOUTE
            if ch == q:  # AJOUTE : fin de chaine
                q = None  # AJOUTE
            i += 1  # AJOUTE
            continue  # AJOUTE
        if ch in '\'"`':  # AJOUTE : debut de chaine
            q = ch  # AJOUTE
            code += ch  # AJOUTE
            i += 1  # AJOUTE
            continue  # AJOUTE
        if deux == '//' and (i == 0 or ligne[i - 1] not in '\\:'):  # AJOUTE : commentaire de fin de ligne (pas « http:// » ni « \/\/ »)
            return code, com + ligne[i:], False  # AJOUTE
        if deux == '/*':  # AJOUTE : debut de commentaire bloc
            etat = True  # AJOUTE
            continue  # AJOUTE
        code += ch  # AJOUTE : caractere de code
        i += 1  # AJOUTE
    return code, com, etat  # AJOUTE


def page(sortie):
    """AJOUTE : construit la page HTML de lecture du code."""
    sections, sommaire, total = [], [], {'c': 0, 's': 0, 'g': 0}  # AJOUTE : contenu, sommaire, compteurs
    for rel in FICHIERS:  # AJOUTE : chaque fichier
        chemin = os.path.join(RACINE, rel)  # AJOUTE
        if not os.path.exists(chemin):  # AJOUTE : fichier pas encore cree : ignore
            continue  # AJOUTE
        with open(chemin, encoding='utf-8') as f:  # AJOUTE : lecture du fichier
            lignes = f.read().split('\n')  # AJOUTE
        python = rel.endswith('.py')  # AJOUTE : syntaxe des commentaires
        etat, bloc, rangs = False, False, []  # AJOUTE : commentaire ouvert, bloc de securite ouvert, lignes HTML
        for n, l in enumerate(lignes, 1):  # AJOUTE : chaque ligne
            if len(l) > 400:  # AJOUTE : ligne tres longue (image, liste) : raccourcie a l'affichage
                l = l[:400] + ' …'  # AJOUTE
            code, com, etat = couper(l, etat, python)  # AJOUTE : partie code / partie commentaire
            if DEBUT_BLOC.search(com):  # AJOUTE : ouverture d'un bloc de securite
                bloc = True  # AJOUTE
            secu = rel in TOUT_SECURITE or bloc or bool(MOTS_SECU.search(l))  # AJOUTE : ligne de securite ?
            if FIN_BLOC.search(com):  # AJOUTE : fermeture du bloc
                bloc = False  # AJOUTE
            cls = 's' if secu and code.strip() else 'g'  # AJOUTE : rouge (securite) ou gris (code)
            if code.strip():  # AJOUTE : compteur des lignes de code
                total[cls] += 1  # AJOUTE
            if com.strip():  # AJOUTE : compteur des commentaires
                total['c'] += 1  # AJOUTE
            rangs.append('<tr><td class="n">%d</td><td><span class="%s">%s</span><span class="c">%s</span></td></tr>'  # AJOUTE : ligne affichee
                         % (n, cls, html.escape(code), html.escape(com)))  # AJOUTE
        ident = re.sub(r'[^a-z0-9]+', '-', rel.lower())  # AJOUTE : ancre du fichier
        sommaire.append('<a href="#%s">%s</a>' % (ident, html.escape(rel)))  # AJOUTE : lien du sommaire
        sections.append('<h2 id="%s">%s%s</h2><table>%s</table>' % (  # AJOUTE : section du fichier
            ident, html.escape(rel), ' <small class="s">· entièrement sécurité</small>' if rel in TOUT_SECURITE else '', ''.join(rangs)))  # AJOUTE
    doc = """<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Code VIGIE en couleurs</title><style>
:root{--fond:#14181d;--texte:#e6e9ec;--gris:#9aa3ad;--vert:#3fbf6f;--rouge:#ff5a5a;--bord:#2a313a}
body{margin:0;background:var(--fond);color:var(--texte);font:14px/1.5 system-ui,sans-serif}
header{padding:16px;border-bottom:1px solid var(--bord)}h1{margin:0 0 6px;font-size:20px}
.leg span{display:inline-block;margin-right:14px}.nav{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.nav a{color:var(--texte);background:#1f252d;border:1px solid var(--bord);border-radius:6px;padding:3px 8px;text-decoration:none;font-size:12px}
main{padding:0 16px 40px}h2{font-size:15px;margin:26px 0 8px}small{font-weight:400}
table{border-collapse:collapse;width:100%;font:12px/1.45 ui-monospace,Consolas,monospace}
td{vertical-align:top;white-space:pre-wrap;word-break:break-word;padding:0 6px}td.n{color:#5d6670;text-align:right;user-select:none;width:1%;white-space:nowrap}
.g{color:var(--gris)}.s{color:var(--rouge)}.c{color:var(--vert)}
</style></head><body><header><h1>Code de VIGIE en couleurs</h1>
<div class="leg"><span class="c">■ commentaires (vert) : {C}</span><span class="s">■ sécurité (rouge) : {S}</span><span class="g">■ code (gris) : {G}</span></div>
<div class="nav">{NAV}</div></header><main>{SEC}</main></body></html>"""  # AJOUTE : modele de la page (les {..} sont remplaces ci-dessous)
    for k, v in (("{C}", str(total['c'])), ("{S}", str(total['s'])), ("{G}", str(total['g'])), ("{NAV}", ''.join(sommaire)), ("{SEC}", ''.join(sections))):  # AJOUTE : remplissage
        doc = doc.replace(k, v)  # AJOUTE
    os.makedirs(os.path.dirname(sortie), exist_ok=True)  # AJOUTE : dossier de sortie
    with open(sortie, 'w', encoding='utf-8') as f:  # AJOUTE : ecriture de la page
        f.write(doc)  # AJOUTE
    return total  # AJOUTE : compteurs (affiches par la commande)


if __name__ == '__main__':  # AJOUTE : lancement en ligne de commande
    cible = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RACINE, 'docs', 'code-vigie.html')  # AJOUTE : fichier produit
    t = page(cible)  # AJOUTE : generation
    print('Page ecrite : %s (commentaires %d, securite %d, code %d)' % (cible, t['c'], t['s'], t['g']))  # AJOUTE : resume
