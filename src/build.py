import sys
src, out = sys.argv[1], sys.argv[2]
h = open(src, encoding='utf-8').read()
css = open('pp.css', encoding='utf-8').read()
js = open('pp.js', encoding='utf-8').read()
js2 = open('rh.js', encoding='utf-8').read()
js3 = open('accueil.js', encoding='utf-8').read()
js4 = open('secu.js', encoding='utf-8').read()
# 0.10 : caisse (factures, avances, restes à payer, décisions du DG) et stock (pharmacie, laboratoire, imagerie)
js5 = open('caisse.js', encoding='utf-8').read()
js6 = open('stock.js', encoding='utf-8').read()
# Adresse publique du service d'authentification VIGIE (serveur ERGI)
AUTH_URL = 'https://auth-vigie.ergisystems.com'
js4 = js4.replace('__AUTH_URL__', AUTH_URL)
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data: blob:; font-src 'self' data:; "
       "connect-src 'self' https://firestore.googleapis.com https://*.googleapis.com https://nominatim.openstreetmap.org " + AUTH_URL + "; "
       "frame-src https://www.openstreetmap.org; media-src 'self' blob: mediastream:; worker-src 'self' blob:; "
       "object-src 'none'; base-uri 'none'; form-action 'self'")
assert h.count('</head>') == 1 and h.count('</body>') == 1 and h.count('<head>') == 1
# 0.9.1 : SDK Firebase servi en local (vendor/firebase) au lieu de www.gstatic.com
old = "var base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';"
assert h.count(old) == 1
h = h.replace(old, "var base = new URL('vendor/firebase/' + FB_VER + '/', location.href).href;")
# 0.9.2 : une seule application Firebase (session d'authentification partagée)
old = "CLOUD.app = m[0].initializeApp(FIREBASE_CONFIG);"
assert h.count(old) == 1
h = h.replace(old, "CLOUD.app = (m[0].getApps().find(function(a){ return a.name === '[DEFAULT]'; })) || m[0].initializeApp(FIREBASE_CONFIG);")
# 0.9.2 : jeton d'accès à la base avant chaque échange (règles Firestore par hôpital)
old = "if(CLOUD.db) return CLOUD;"
assert h.count(old) == 1
h = h.replace(old, "if(CLOUD.db){ if(window.VIGIE_auth) await VIGIE_auth.pret(); return CLOUD; }")
old = "      CLOUD.db = m[1].getFirestore(CLOUD.app);\n      return CLOUD;"
assert h.count(old) == 1
h = h.replace(old, "      CLOUD.db = m[1].getFirestore(CLOUD.app);\n      if(window.VIGIE_auth) await VIGIE_auth.pret();\n      return CLOUD;")
# 0.9.2 : mot de passe vérifié par le serveur ERGI avant de lire l'hôpital en ligne
old = "try{ distant = await lireDistant(normaliser(hNom)); }catch(e){ joint = false; }"
assert h.count(old) == 1
h = h.replace(old, "if(window.VIGIE_auth){ var ra = await VIGIE_auth.connecter(normaliser(hNom), u, (document.getElementById('lg_p') || {}).value || ''); if(ra && ra.stop){ dire(ra.message); return; } }\n        " + old)
# 0.9.2 : données préparées pour la première inscription en ligne
old = "  async function envoyer(){\n    if(!S || !S.etab || !S.etab.nom) return;"
assert h.count(old) == 1
h = h.replace(old, "  window.VIGIE_preparerCloud = function(){ return preparerCloud(); };\n" + old)
h = h.replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="' + CSP + '">', 1)
h = h.replace('</head>', '<style>\n' + css + '</style>\n</head>', 1)
h = h.replace('</body>', ''.join('<script>\n' + j + '\n</script>\n' for j in (js, js2, js3, js5, js6, js4)) + '</body>', 1)
open(out, 'w', encoding='utf-8').write(h)
print(out, len(h))
