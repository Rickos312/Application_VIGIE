import sys
src, out = sys.argv[1], sys.argv[2]
h = open(src, encoding='utf-8').read()
css = open('pp.css', encoding='utf-8').read()
js = open('pp.js', encoding='utf-8').read()
js2 = open('rh.js', encoding='utf-8').read()
js3 = open('accueil.js', encoding='utf-8').read()
js4 = open('secu.js', encoding='utf-8').read()
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data: blob:; font-src 'self' data:; "
       "connect-src 'self' https://firestore.googleapis.com https://*.googleapis.com https://nominatim.openstreetmap.org; "
       "frame-src https://www.openstreetmap.org; media-src 'self' blob: mediastream:; worker-src 'self' blob:; "
       "object-src 'none'; base-uri 'none'; form-action 'self'")
assert h.count('</head>') == 1 and h.count('</body>') == 1 and h.count('<head>') == 1
# 0.9.1 : SDK Firebase servi en local (vendor/firebase) au lieu de www.gstatic.com
old = "var base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';"
assert h.count(old) == 1
h = h.replace(old, "var base = new URL('vendor/firebase/' + FB_VER + '/', location.href).href;")
h = h.replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="' + CSP + '">', 1)
h = h.replace('</head>', '<style>\n' + css + '</style>\n</head>', 1)
h = h.replace('</body>', ''.join('<script>\n' + j + '\n</script>\n' for j in (js, js2, js3, js4)) + '</body>', 1)
open(out, 'w', encoding='utf-8').write(h)
print(out, len(h))
