// Tests de sécurité VIGIE 0.9.1
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8160;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1500); await page.evaluate(() => closeM()); }
async function essai(page, hop, login, mdp){
  await page.evaluate(() => { try{ closeM(); if(USER) deconnexion(); }catch(e){} vLogin(); }); await page.waitForTimeout(150);
  await page.evaluate(a => { document.getElementById('lg_h') && (document.getElementById('lg_h').value = a[0]); document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [hop, login, mdp]);
  await page.waitForTimeout(1800);
  return page.evaluate(() => ({user: USER && USER.login, err: (document.getElementById('lg_err') || {}).textContent || ''}));
}
(async () => {
  const fs = require('fs'), dossier = require('path').join(__dirname, 'fichiers');
  if(!fs.existsSync(dossier + '/gros.png')) fs.writeFileSync(dossier + '/gros.png', Buffer.concat([fs.readFileSync(dossier + '/ok.png'), Buffer.alloc(2 * 1024 * 1024 + 10)]));
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const HOP = 'Clinique Securite Test';
  const A = await H.ordinateur(browser, 'admin', url);
  const viol = [];
  await A.exposeFunction('__csp', v => viol.push(v));
  await A.evaluate(() => document.addEventListener('securitypolicyviolation', e => window.__csp(e.violatedDirective + ' ' + e.blockedURI)));
  ok('CSP présente', await A.evaluate(() => !!document.querySelector('meta[http-equiv="Content-Security-Policy"]')));
  // 1. mot de passe faible refusé à l'inscription
  const faible = await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'secret123'); v('w_mdp2', 'secret123'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); return {step: W.step, err: document.getElementById('w_err').textContent}; }, HOP);
  ok('Mot de passe de 9 caractères refusé : « ' + faible.err + ' »', faible.step === 1 && /12 caractères/.test(faible.err));
  const lettres = await A.evaluate(() => { const v = (id, x) => { document.getElementById(id).value = x; }; v('w_mdp', 'abcdefghijklmn'); v('w_mdp2', 'abcdefghijklmn'); wEtape(1); return {step: W.step, err: document.getElementById('w_err').textContent}; });
  ok('Mot de passe sans chiffre refusé', lettres.step === 1 && /chiffres/.test(lettres.err));
  await A.evaluate(() => { const v = (id, x) => { document.getElementById(id).value = x; }; v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); wEtape(1); });
  await A.waitForTimeout(300);
  ok('Mot de passe solide accepté', await A.evaluate(() => W.step === 2));
  await A.evaluate(() => { wEtape(1); }); await A.waitForTimeout(300);
  const t0 = Date.now();
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ }); await A.waitForTimeout(2600);
  const mdp = await A.evaluate(() => MDP_PROVISOIRES.slice());
  ok('Création de l\'hôpital et de ' + mdp.length + ' comptes en ' + Math.round((Date.now() - t0) / 100) / 10 + ' s', mdp.length >= 1);
  ok('Mots de passe provisoires de 12 caractères', mdp.every(x => x.mdp.length === 12));
  const hs = await A.evaluate(() => comptes().map(c => ({l:c.login, kdf:c.kdf, it:c.it, n:(c.mdp || '').length, sel:(c.sel || '').length})));
  ok('Tous les comptes hachés en PBKDF2 310 000 tours', hs.every(c => c.kdf === 'p2' && c.it === 310000 && c.n === 64 && c.sel === 32));
  await A.evaluate(() => entrerDG()); await A.waitForTimeout(1200); await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  // 2. conversion d'un ancien hachage SHA-256 + « demo » refusé
  await A.evaluate(() => {
    const vieux = 'f00dbabe' + '0'.repeat(24), mdp = 'Ancien-Mdp-2025';
    S.comptes = S.comptes || [];
    const c = {login:'ancien', nom:'Compte Ancien', role:'drh', actif:true, sel:vieux, mdp:hexSha(vieux + '|' + mdp)};
    const d = {login:'sansmdp', nom:'Compte Sans Mdp', role:'drh', actif:true};
    S.comptes.push(c, d); save();
  });
  let r = await essai(A, HOP, 'ancien', 'Ancien-Mdp-2025');
  ok('Ancien compte (SHA-256) : connexion réussie', r.user === 'ancien');
  await A.waitForTimeout(300);
  ok('Ancien compte converti en PBKDF2 après connexion', await A.evaluate(() => { const c = comptes().find(x => x.login === 'ancien'); return c.kdf === 'p2' && c.mdp.length === 64; }));
  r = await essai(A, HOP, 'ancien', 'Ancien-Mdp-2025');
  ok('Ancien compte : reconnexion avec le hachage converti', r.user === 'ancien');
  r = await essai(A, HOP, 'sansmdp', 'demo');
  ok('« demo » refusé dans un vrai hôpital', !r.user);
  // 3. blocage après 5 échecs
  const bons = mdp[0];
  for(let i = 0; i < 5; i++) r = await essai(A, HOP, bons.login, 'mauvais' + i);
  ok('5 échecs : message de blocage (« ' + r.err + ' »)', /Trop de tentatives/.test(r.err));
  r = await essai(A, HOP, bons.login, bons.mdp);
  ok('Pendant le blocage, même le bon mot de passe est refusé', !r.user && /Trop de tentatives/.test(r.err));
  await A.evaluate(() => { const o = JSON.parse(localStorage.getItem('vigie.echecs')); Object.keys(o).forEach(k => o[k].jusqu = 0); localStorage.setItem('vigie.echecs', JSON.stringify(o)); });
  r = await essai(A, HOP, bons.login, bons.mdp);
  ok('Après le délai, le bon mot de passe passe et le compteur repart à zéro', r.user === bons.login && await A.evaluate(l => !Object.keys(JSON.parse(localStorage.getItem('vigie.echecs') || '{}')).some(k => k.endsWith('|' + l)), bons.login));
  ok('Échecs notés dans le journal', await A.evaluate(() => S.journal.some(j => /Échec de connexion|bloqué temporairement/.test(j.txt))));
  // 4. logo
  r = await essai(A, HOP, 'admin', 'Secret-VIGIE-2026');
  ok('Administrateur connecté', r.user === 'admin');
  await calme(A);
  const logo = async f => { const avant = await A.evaluate(() => S.settings.logo || ''); await A.evaluate(() => { window.__t = []; const t0 = window.toast; window.toast = m => { window.__t.push(m); t0(m); }; }); await A.evaluate(() => go('param')); await A.waitForTimeout(300);
    const inp = await A.$('input[type=file][accept*="image"]'); await inp.setInputFiles(require('path').join(__dirname, 'fichiers') + '/' + f); await A.waitForTimeout(800); return A.evaluate(av => ({t: window.__t.slice(), change: (S.settings.logo || '') !== av, logo: (S.settings.logo || '').slice(0, 22)}), avant); };
  ok('Le champ logo n\'accepte plus que PNG, JPEG, WebP', await A.evaluate(() => { go('param'); const i = document.querySelector('input[type=file][accept*="image"]'); return i && i.accept === 'image/png,image/jpeg,image/webp'; }));
  let L = await logo('piege.svg'); ok('SVG piégé refusé', L.t.some(t => /Format refusé/.test(t)) && !L.change);
  L = await logo('faux.png'); ok('Faux PNG (script) refusé', /Format refusé/.test(L.t[0] || '') && !L.change);
  L = await logo('gros.png'); ok('Image de plus de 2 Mo refusée', /2 Mo/.test(L.t[0] || '') && !L.change);
  L = await logo('ok.png'); ok('Vrai PNG accepté et recréé (' + L.logo + '…)', /enregistré/.test(L.t[0] || '') && L.change && L.logo.indexOf('data:image/png') === 0);
  ok('Aucun script exécuté pendant les essais', await A.evaluate(() => !window.__x));
  // 5. import
  await A.evaluate(() => { const c = comptes().find(x => x.role === 'drh'); USER = Object.assign({}, c); go('pers'); });
  await A.waitForTimeout(400);
  const imp = async f => { await A.evaluate(() => { window.__t = []; }); const n0 = await A.evaluate(() => S.personnel.length); const inp = await A.$('input[type=file][accept*=".csv"]'); if(!inp) return {err:'pas de champ'}; await inp.setInputFiles(require('path').join(__dirname, 'fichiers') + '/' + f); await A.waitForTimeout(1500); return A.evaluate(n0 => ({t: window.__t.slice(), n: S.personnel.length - n0, accept: document.querySelector('input[type=file][accept*=".csv"]').accept}), n0); };
  let I = await imp('cv.pdf'); ok('Import : champ limité à « ' + I.accept + ' »', I.accept === '.csv,.xlsx');
  ok('Import d\'un PDF refusé', /Format refusé/.test(I.t[0] || '') && I.n === 0);
  I = await imp('vieux.xls'); ok('Import d\'un ancien .xls refusé', /Format refusé/.test(I.t[0] || '') && I.n === 0);
  I = await imp('Import_personnel_demo.xlsx'); ok('Import Excel .xlsx en local : ' + I.n + ' personnes (' + (I.t[0] || '') + ')', I.n > 0);
  // 6. CSV
  const csv = await A.evaluate(() => VIGIE_csvSur('Nom;Montant;Note\r\nOBAME;-5;=HYPERLINK("http://x")\r\n"+33 6";1,5;"@SUM(A1)"\r\n'));
  ok('Export CSV : formules neutralisées, nombres négatifs conservés', csv === 'Nom;Montant;Note\r\nOBAME;-5;\'=HYPERLINK("http://x")\r\n"\'+33 6";1,5;"\'@SUM(A1)"\r\n');
  const viaBlob = await A.evaluate(async () => await new Blob(['a;=1+1\n'], {type:'text/csv'}).text());
  ok('Blob CSV filtré automatiquement', viaBlob === "a;'=1+1\n");
  // 7. reconnaissance faciale chargée sous CSP
  const fa = await A.evaluate(async () => { try{ await chargerVisage(); return typeof faceapi + ' ' + faceapi.nets.faceRecognitionNet.isLoaded; }catch(e){ return 'erreur ' + e.message; } });
  ok('Moteur de reconnaissance faciale chargé avec la CSP : ' + fa, fa === 'object true');
  ok('Aucune violation de CSP (' + viol.length + ')' + (viol.length ? ' : ' + viol.slice(0, 3).join(' | ') : ''), viol.length === 0);
  ok('Aucune erreur JS', (A.erreurs || []).length === 0);
  console.log(log.join('\n')); if(A.erreurs && A.erreurs.length) console.log(A.erreurs.slice(0, 5));
  await browser.close(); srv.close();
})();
