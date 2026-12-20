"""Ajoute la nouvelle page d'accueil SIH à un index.html déjà construit.
Usage : python3 injecter_accueil.py entree.html sortie.html [dossier_photos]
dossier_photos (facultatif) : dpi.jpg, fact.jpg, maint.jpg… (nom = clé « ph » de accueil-sih.js)
"""
import sys, os, base64, json
src, out = sys.argv[1], sys.argv[2]
ici = os.path.dirname(os.path.abspath(__file__))
h = open(src, encoding='utf-8').read()
# le premier </head> et le dernier </body> sont ceux de la page (d'autres existent dans des chaînes JS)
assert '</head>' in h and h.rstrip().endswith('</html>')
assert 'VIGIE – nouvelle page d\'accueil' not in h, 'déjà injecté'
css = open(os.path.join(ici, 'accueil-sih.css'), encoding='utf-8').read()
js = open(os.path.join(ici, 'accueil-sih.js'), encoding='utf-8').read()
photos = {}
if len(sys.argv) > 3:
    for f in sorted(os.listdir(sys.argv[3])):
        if f.lower().endswith('.jpg'):
            photos[f[:-4]] = base64.b64encode(open(os.path.join(sys.argv[3], f), 'rb').read()).decode()
pre = 'window.SIH_PHOTOS = ' + json.dumps(photos) + ';\n' if photos else ''
# nom affiché « VIGIE » remplacé par « SIH » dans toute l'application (noms techniques conservés)
sys.path.insert(0, ici)
from renommer_sih import renommer
h = renommer(h)
h = h.replace('</head>', '<style>\n' + css + '</style>\n</head>', 1)
i = h.rindex('</body>')
h = h[:i] + '<script>\n' + pre + js + '\n</script>\n' + h[i:]
open(out, 'w', encoding='utf-8').write(h)
print(out, len(h), 'photos :', ', '.join(photos) or 'aucune')
