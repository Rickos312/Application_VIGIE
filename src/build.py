import sys
src, out = sys.argv[1], sys.argv[2]
h = open(src, encoding='utf-8').read()
css = open('pp.css', encoding='utf-8').read()
js = open('pp.js', encoding='utf-8').read()
js2 = open('rh.js', encoding='utf-8').read()
js3 = open('accueil.js', encoding='utf-8').read()
js4 = open('secu.js', encoding='utf-8').read()
js5 = open('sync.js', encoding='utf-8').read()
js6 = open('organisation.js', encoding='utf-8').read()   # AJOUTE 0.9.4 : heure reelle, comptes rattaches au personnel, parcours patient complet
js7 = open('officiel.js', encoding='utf-8').read()   # AJOUTE 0.9.5 : version officielle (droits, mots de passe, departs, borne)
js8 = open('charge.js', encoding='utf-8').read()   # AJOUTE 0.9.6 : montee en charge (morceaux en ligne, archives, IndexedDB)
js9 = open('comptes.js', encoding='utf-8').read()   # AJOUTE 0.9.8 : comptes en arborescence (page Comptes, etape 2 de la creation de l'hopital)
js10 = open('enrolement.js', encoding='utf-8').read()   # AJOUTE 0.9.8 : bureau d'enrolement (fiche, identifiant, badge QR, trajet)
js11 = open('caisse.js', encoding='utf-8').read()   # AJOUTE 0.9.8 : caisse (facture, recus, annulations, cloture, nuits, tarifs)
js12 = open('dossier.js', encoding='utf-8').read()   # AJOUTE 0.9.8 etape 2 : dossier medical (parametres, consultation, dictaphone, ordonnance, resultats)
js13 = open('transport.js', encoding='utf-8').read()   # AJOUTE (14/12/2026) : ambulancier et brancardier (scan du bracelet, temps de trajet, envoyer vers)
js14 = open('tickets.js', encoding='utf-8').read()   # AJOUTE (14/12/2026) : tickets d'intervention du Controle hygiene qualite
js15 = open('rdv.js', encoding='utf-8').read()   # AJOUTE (cahier des charges 3.1) : rendez-vous et plannings des consultations
js16 = open('traitements.js', encoding='utf-8').read()   # AJOUTE (cahier des charges 3.2) : suivi des traitements, historique complet du patient
js17 = open('rapports.js', encoding='utf-8').read()   # AJOUTE (cahier des charges 3.4) : rapports d'activité et tableaux de bord
js18 = open('archives.js', encoding='utf-8').read()   # AJOUTE (0.9.9) : dossiers patients archives (medecin, DAF, facturation) et module de facturation
js19 = open('stock.js', encoding='utf-8').read()   # AJOUTE 1.0 : gestion des stocks (pharmacie, laboratoire), commandes pharmacie/labo -> DAF -> DG
js20 = open('reeduc.js', encoding='utf-8').read()   # AJOUTE 1.0 (20/12/2026) : kinesitherapeute et psychologue (dossiers, seances, synthese au medecin)
js21 = open('accueil-sih.js', encoding='utf-8').read()   # AJOUTE 1.0 SIH (20/12/2026) : nouvelle page d'accueil (en-tete SIH, 10 ecrans image + texte)
css_sih = open('accueil-sih.css', encoding='utf-8').read()   # AJOUTE 1.0 SIH (20/12/2026) : styles de la nouvelle page d'accueil
js22 = open('dg-tableau.js', encoding='utf-8').read()   # AJOUTE 1.1 SIH (20/12/2026) : tableau de bord de la direction generale (indicateurs en temps reel)
css_dgt = open('dg-tableau.css', encoding='utf-8').read()   # AJOUTE 1.1 SIH (20/12/2026) : styles du tableau de bord de la direction generale
js23 = open('barre-compte.js', encoding='utf-8').read()   # AJOUTE 1.1 SIH (21/12/2026) : barre laterale (menus masques du DG, compte connecte + Se deconnecter en bas)
css_bc = open('barre-compte.css', encoding='utf-8').read()   # AJOUTE 1.1 SIH (21/12/2026) : styles du compte en bas de la barre laterale
import os
# Le service d'authentification est servi a la meme adresse que VIGIE (chemin /auth) : rien a ajouter.
# S'il est sur une autre adresse, la declarer ici pour la CSP : VIGIE_AUTH_ORIGINE=https://auth.exemple.com
AUTH_ORIGINE = os.environ.get('VIGIE_AUTH_ORIGINE', '').strip()
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data: blob:; font-src 'self' data:; "
       "connect-src 'self' https://firestore.googleapis.com https://*.googleapis.com https://nominatim.openstreetmap.org" + (' ' + AUTH_ORIGINE if AUTH_ORIGINE else '') + "; "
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
# 1.0 : configuration web Firebase lue dans config.js (genere par le serveur), plus aucun projet ecrit en dur
a = h.index('  var FIREBASE_CONFIG = {'); b = h.index('};', a) + 2
assert 'apiKey' in h[a:b]
h = h[:a] + "  // Configuration web Firebase : fichier config.js genere par le serveur (voir DEPLOIEMENT.md)\n  var FIREBASE_CONFIG = (window.VIGIE_CONFIG && window.VIGIE_CONFIG.firebase) || null;" + h[b:]
old = "CLOUD.app = (m[0].getApps().find(function(a){ return a.name === '[DEFAULT]'; })) || m[0].initializeApp(FIREBASE_CONFIG);"
assert h.count(old) == 1
h = h.replace(old, "CLOUD.app = (m[0].getApps().find(function(a){ return a.name === '[DEFAULT]'; })) || (function(){ if(!FIREBASE_CONFIG) throw new Error('VIGIE : config.js absent (configuration Firebase)'); return m[0].initializeApp(FIREBASE_CONFIG); })();")
# 1.0 : la version en ligne est gardee telle quelle (base de la fusion entre postes)
old = "return {maj: d.maj || '', data: JSON.parse(d.donnees)};"
assert h.count(old) == 1
h = h.replace(old, "return {maj: d.maj || '', data: JSON.parse(d.donnees), brut: d.donnees};")
old = "S = fusionner(d.data, S); S.cloudMaj = d.maj; initS(); save0();"
assert h.count(old) == 1
h = h.replace(old, old + " if(window.VIGIE_sync) VIGIE_sync.memoriser(id, d.brut);")
old = "S = fusionner(distant.data, ancien); S.cloudMaj = distant.maj; initS(); swap = true;"
assert h.count(old) == 1
h = h.replace(old, old + " if(window.VIGIE_sync) VIGIE_sync.memoriser(normaliser(hNom), distant.brut);")
# 1.0 : envoi par transaction + fusion des modifications des autres postes (plus de pointage perdu)
old = """      S.cloudMaj = new Date().toISOString();
      var json = await preparerCloud();
      if(json.length > 1000000) throw new Error('trop volumineux');
      await avecDelai(c.fs.setDoc(c.fs.doc(c.db, 'hopitaux', id), {nom:S.etab.nom, maj:S.cloudMaj, taille:json.length, donnees:json}), 15000);
"""
assert h.count(old) == 1
new = """      var majConnue = S.cloudMaj, sy = window.VIGIE_sync;
      S.cloudMaj = new Date().toISOString();
      var json = await preparerCloud();
      // MODIFIE 0.9.6 : plus de limite de 1 Mo pour tout l'hopital (envoi en morceaux, charge.js) ; SUPPRIME : if(json.length > 1000000) throw new Error('trop volumineux');
      var ref = c.fs.doc(c.db, 'hopitaux', id), majEnvoi = S.cloudMaj;
      // transaction : si un autre poste a ecrit depuis notre derniere lecture, on fusionne au lieu d'ecraser
      var res = window.VIGIE_charge ? await avecDelai(VIGIE_charge.envoyer(c, id, {json:json, majConnue:majConnue, majEnvoi:majEnvoi, nom:S.etab.nom}), 120000) : await avecDelai(c.fs.runTransaction(c.db, async function(tx){   // MODIFIE 0.9.6 : envoi en morceaux (seuls les morceaux modifies sont ecrits)
        var snap = await tx.get(ref), d = snap.exists() ? snap.data() : null, envoi = json, fus = null;
        if(sy && d && !d.supprime && d.donnees && d.maj && majConnue && d.maj !== majConnue){
          var b = sy.base(id);
          fus = sy.fusion3(b ? JSON.parse(b) : undefined, JSON.parse(json), JSON.parse(d.donnees));
          fus.cloudMaj = majEnvoi; envoi = JSON.stringify(fus);
          if(envoi.length > 1000000) throw new Error('trop volumineux');
        }
        tx.set(ref, {nom:S.etab.nom, maj:majEnvoi, taille:envoi.length, donnees:envoi});
        return {envoi:envoi, fus:fus};
      }), 20000);
      if(res.fus){
        // modifications faites ici pendant l'envoi : rejouees sur la version fusionnee
        var courant = JSON.parse(await preparerCloud());
        S = fusionner(sy.fusion3(JSON.parse(json), courant, res.fus), S); S.cloudMaj = majEnvoi; initS();
        if(!sy.egal(courant, JSON.parse(json))) CLOUD.relance = true;
        CLOUD.aRedessiner = true; try{ if(!occupe()) rafraichir(); }catch(x){}
      }
      if(sy) sy.memoriser(id, res.envoi);
"""
h = h.replace(old, new)
# 1.0 : config.js (configuration propre a chaque serveur) charge avant tout le reste
h = h.replace('<head>', '<head>\n<script src="config.js"></script>', 1)
h = h.replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="' + CSP + '">', 1)
# AJOUTE 0.9.5 : referencement Google et apercu des liens partages (WhatsApp, Facebook, LinkedIn)
SITE = 'https://vigie.ergisystems.com'   # AJOUTE : adresse publique officielle
DESCRIPTION = ("VIGIE suit en temps réel la présence du personnel hospitalier : pointage par reconnaissance faciale, "
               "retards, absences, heures supplémentaires, badges, congés et paie. Par ERGI SYSTEMS NUMERIC, Libreville.")   # AJOUTE : texte affiche par Google sous le titre
META = '\n'.join([   # AJOUTE : balises ajoutees dans <head>
    '<meta name="description" content="' + DESCRIPTION + '">',   # AJOUTE : description Google
    '<meta name="robots" content="index, follow">',   # AJOUTE : page d'accueil referencable
    '<link rel="canonical" href="' + SITE + '/">',   # AJOUTE : adresse officielle (evite les doublons)
    '<meta name="theme-color" content="#12304a">',   # AJOUTE : couleur de la barre du navigateur mobile
    '<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">',   # AJOUTE : icone de l'onglet
    '<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png">',   # AJOUTE : icone sur l'ecran d'accueil du telephone
    '<meta property="og:type" content="website">',   # AJOUTE : apercu des liens partages
    '<meta property="og:site_name" content="VIGIE">',   # AJOUTE
    '<meta property="og:locale" content="fr_FR">',   # AJOUTE
    '<meta property="og:title" content="VIGIE – Veille des équipes hospitalières">',   # AJOUTE
    '<meta property="og:description" content="' + DESCRIPTION + '">',   # AJOUTE
    '<meta property="og:url" content="' + SITE + '/">',   # AJOUTE
    '<meta property="og:image" content="' + SITE + '/apercu.jpg">',   # AJOUTE : image d'apercu 1200 x 630
    '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',   # AJOUTE
    '<meta property="og:image:alt" content="Logo VIGIE et slogan : pointage, retards, absences et badges du personnel hospitalier, en temps réel">',   # AJOUTE
    '<meta name="twitter:card" content="summary_large_image">',   # AJOUTE : apercu sur X (Twitter)
])
h = h.replace('<title>VIGIE', META + '\n<title>VIGIE', 1)   # AJOUTE : place juste avant le titre de la page
# AJOUTE 0.9.4 : modifications du 02/12/2026 (heure reelle, service / fonction / poste / statut) : voir patches_094.py
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import patches_094
h = patches_094.appliquer(h)
import patches_095   # AJOUTE 0.9.5 : passage en version officielle : voir patches_095.py
h = patches_095.appliquer(h)   # AJOUTE 0.9.5
import patches_096   # AJOUTE 0.9.6 : montee en charge : voir patches_096.py
h = patches_096.appliquer(h)   # AJOUTE 0.9.6
import patches_097   # AJOUTE 0.9.7 : reconnaissance faciale (visage illisible ne bloque plus la borne) : voir patches_097.py
h = patches_097.appliquer(h)   # AJOUTE 0.9.7
import patches_098   # AJOUTE 0.9.8 : comptes en arborescence, plus de formule ni de paiement, anciens formulaires de comptes supprimes : voir patches_098.py
h = patches_098.appliquer(h)   # AJOUTE 0.9.8
import patches_099   # AJOUTE 0.9.9 : messagerie, messages automatiques de niveau « info » : voir patches_099.py
h = patches_099.appliquer(h)   # AJOUTE 0.9.9
h = h.replace('</head>', '<style>\n' + css + css_sih + css_dgt + css_bc + '</style>\n</head>', 1)   # MODIFIE 1.1 SIH (21/12) : + css_bc ; MODIFIE 1.1 SIH : + css_dgt (avant : css + css_sih) ; MODIFIE 1.0 SIH : + css_sih (avant : css seul)
# MODIFIE 0.9.8 : + js9 (comptes.js), charge en dernier (avant : js8 en dernier)
h = h.replace('</body>', ''.join('<script>\n' + j + '\n</script>\n' for j in (js, js2, js3, js4, js5, js6, js7, js8, js9, js10, js11, js12, js13, js14, js15, js16, js17, js18, js19, js20, js21, js22, js23)) + '</body>', 1)   # MODIFIE 1.1 SIH (21/12) : + barre-compte.js (en dernier) ; MODIFIE 1.1 SIH : + dg-tableau.js (tableau de bord du DG, en dernier) ; MODIFIE 1.0 SIH : + accueil-sih.js (en dernier, apres accueil.js) ; MODIFIE 1.0 : + stock.js, + reeduc.js (kine / psy) ; MODIFIE (0.9.9) : + archives.js ; MODIFIE (3.4) : + rapports.js ; MODIFIE 0.9.8 : + enrolement.js, caisse.js, dossier.js (etape 2) ; MODIFIE (14/12/2026) : + transport.js, tickets.js ; + rdv.js (cahier des charges 3.1), traitements.js (3.2)
import renommer_sih   # AJOUTE 1.0 SIH (20/12/2026) : nom affiche « VIGIE » -> « SIH » (Systeme d'Information Hospitalier), noms techniques conserves : voir renommer_sih.py
h = renommer_sih.renommer(h)   # AJOUTE 1.0 SIH
open(out, 'w', encoding='utf-8').write(h)
print(out, len(h))
