// Étape 2 : base verrouillée. Règles Firestore appliquées (mêmes que firestore.rules) + vrai service d'authentification ERGI.
const H = require('./harness'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const DIR = process.argv[2], PORT = +process.argv[3] || 8190, CONSOLE = process.argv[4] || '../console', PA = PORT + 1;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'vauth-'));
fs.writeFileSync(path.join(DATA, 'config.json'), JSON.stringify({originesVigie:['http://localhost:' + PORT]}));
process.env.VIGIE_CONSOLE_DATA = DATA;
const AUTH = require(path.resolve(CONSOLE, 'vigie-auth.js'));
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
// 0.9.3 : le service d'authentification est servi a la meme adresse que VIGIE, chemin /auth (proxy Caddy)
const URL_AUTH = 'http://localhost:' + PORT + '/auth';

// la base du service d'authentification = la base imitée des tests
const baseTest = {
  mode:'test',
  async lit(col, id){ const r = H.STORE.get(col + '/' + id); return r ? JSON.parse(JSON.stringify(r.data)) : null; },
  async creeSiAbsent(col, id, data, tol){ const r = H.STORE.get(col + '/' + id); if(r && !(tol && r.data.supprime)) return false; H.STORE.set(col + '/' + id, {v:(r ? r.v : 0) + 1, data}); return true; },
  async ecrit(col, id, data){ const r = H.STORE.get(col + '/' + id); H.STORE.set(col + '/' + id, {v:(r ? r.v : 0) + 1, data}); },
  async jeton(uid, claims){ const b = x => Buffer.from(JSON.stringify(x)).toString('base64url'); return b({alg:'none'}) + '.' + b({uid, claims}) + '.test'; }
};
async function relier(page){
  await page.ctx.route(URL_AUTH + '/**', async r => {
    const req = r.request();
    if(req.method() === 'OPTIONS') return r.fulfill({status:204, headers:{'access-control-allow-origin':'http://localhost:' + PORT, 'access-control-allow-methods':'POST, GET, OPTIONS', 'access-control-allow-headers':'Content-Type'}});
    const res = await r.fetch({url: req.url().replace(URL_AUTH, 'http://127.0.0.1:' + PA)});
    await r.fulfill({response:res});
  });
}
async function poste(browser, nom, url){ const p = await H.ordinateur(browser, nom, url); await relier(p); return p; }
async function connecter(p, hop, login, mdp){
  await p.evaluate(a => { vLogin(); document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [hop, login, mdp]);
  for(let i = 0; i < 24; i++){ await p.waitForTimeout(500); if(await p.evaluate(() => !!(typeof USER !== 'undefined' && USER) || !!((document.getElementById('lg_err') || {}).textContent) || !!document.getElementById('ergi_bloc'))) break; }
  await p.waitForTimeout(300);
  return p.evaluate(() => ({user: (typeof USER !== 'undefined' && USER) ? USER.login : null, err:(document.getElementById('lg_err') || {}).textContent || '', bloc: !!document.getElementById('ergi_bloc')}));
}
async function post(chemin, corps){
  const r = await fetch('http://127.0.0.1:' + PA + chemin, {method:'POST', headers:{'Content-Type':'application/json', Origin:'http://localhost:' + PORT}, body:JSON.stringify(corps)});
  return {status:r.status, j:await r.json().catch(() => ({}))};
}

(async () => {
  H.REGLES.actif = true;
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const sa = AUTH.serveur({base:baseTest, port:PA, silencieux:true});
  const browser = await H.chromium.launch();
  const HOP = 'Clinique Verrou Test', MDP = 'Secret-VIGIE-2026';

  // 1. création d'un hôpital : inscription en ligne par le serveur (preuve de travail)
  const A = await poste(browser, 'création', url);
  await A.evaluate(a => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', a[0]); v('w_dg', 'Dr Paul MBA'); v('w_mdp', a[1]); v('w_mdp2', a[1]); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, [HOP, MDP]);
  await A.waitForTimeout(300);
  await A.evaluate(() => { CPT.wAjouter('rh', 'Mme Rose ELLA'); wEtape(1);   /* MODIFIE 0.9.8 : comptes en arborescence */ }); await A.waitForTimeout(300);
  const t0 = Date.now();
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ });
  await A.waitForSelector('.paywait.ok', {timeout:20000}).catch(() => {}); await A.waitForTimeout(300);
  await A.evaluate(() => entrerDG()); await A.waitForTimeout(1500); const PROV = await A.evaluate(() => { const p = MDP_PROVISOIRES.slice(); MDP_PROVISOIRES = []; closeM(); return p; });   // MODIFIE 0.9.5 : mots de passe provisoires gardés pour le test « en attente »
  for(let i = 0; i < 30 && !H.STORE.has('hopitaux/clinique-verrou-test'); i++) await A.waitForTimeout(500);
  await A.waitForTimeout(3000);
  const id = 'clinique-verrou-test';
  ok('Hôpital inscrit en ligne par le serveur ERGI (' + Math.round((Date.now() - t0) / 1000) + ' s)', H.STORE.has('hopitaux/' + id));
  ok('Hôpital créé « en attente » de validation ERGI', (H.STORE.get('ergi_hopitaux/' + id) || {data:{}}).data.statut === 'en_attente');
  ok('Poste de création : jeton pour cet hôpital', (await A.evaluate(() => VIGIE_auth.etat().hop)) === id);
  H.REGLES.refus.length = 0;   // refus d'avant le jeton (premières secondes de la création) : normaux
  await A.evaluate(() => { S.etab.tel = '+241 011 00 00 00'; save(); }); await A.waitForTimeout(6000);
  ok('Le poste envoie ses modifications malgré les règles', /011 00 00 00/.test(H.STORE.get('hopitaux/' + id).data.donnees));
  const refusA = H.REGLES.refus.filter(r => r.indexOf(id) > -1 && r.indexOf('ergi_hopitaux') < 0);
  ok('Une fois connecté, aucun refus sur ses propres documents (' + refusA.slice(0, 3).join(', ') + ')', refusA.length === 0);

  // 2. un autre poste se connecte avec le bon mot de passe
  const B = await poste(browser, 'poste 2', url);
  const rb = await connecter(B, HOP, 'admin', MDP);
  ok('Poste 2 : connexion de l\'administrateur avec le bon mot de passe (' + rb.err + ')', rb.user === 'admin');
  ok('Poste 2 : données de l\'hôpital lues sous les règles', (await B.evaluate(() => S.etab.tel)) === '+241 011 00 00 00');

  // 3. mauvais mot de passe : rien n'est lu, blocage au 5e échec
  const C = await poste(browser, 'intrus', url);
  const rc = await connecter(C, HOP, 'admin', 'mauvais');
  ok('Mauvais mot de passe refusé par le serveur, aucune donnée chargée', !rc.user && /incorrect/.test(rc.err) && !(await C.evaluate(() => S && S.etab && S.etab.nom)));
  for(let i = 0; i < 4; i++) await connecter(C, HOP, 'admin', 'mauvais' + i);
  const rc2 = await connecter(C, HOP, 'admin', MDP);
  ok('Au 5e échec, compte bloqué même avec le bon mot de passe (' + rc2.err + ')', !rc2.user && /Trop de tentatives/.test(rc2.err));
  const ech = JSON.parse(fs.readFileSync(path.join(DATA, 'echecs-auth.json'), 'utf8'));
  ok('Blocage enregistré côté serveur (débloquable depuis la console)', !!ech.comptes[id + '|admin'] && ech.comptes[id + '|admin'].jusqu > Date.now());

  // 4. sans jeton, ou avec le jeton d'un autre hôpital : tout est refusé
  const lire = (p, doc) => p.evaluate(async d => { try{ const f = await PP.fb(); const s = await f.fs.getDoc(f.fs.doc(f.db, 'hopitaux', d)); return s.exists() ? 'lu' : 'vide'; }catch(e){ return 'refusé'; } }, doc);
  const ecrire = (p, col, doc) => p.evaluate(async a => { try{ const f = await PP.fb(); await f.fs.setDoc(f.fs.doc(f.db, a[0], a[1]), {statut:'actif'}); return 'écrit'; }catch(e){ return 'refusé'; } }, [col, doc]);
  ok('Sans connexion : lecture de l\'hôpital refusée', (await lire(C, id)) === 'refusé');
  H.STORE.set('hopitaux/autre-hopital', {v:1, data:{nom:'Autre hôpital', donnees:'{}'}});
  ok('Changer l\'identifiant (autre hôpital) : lecture refusée', (await lire(B, 'autre-hopital')) === 'refusé');
  ok('Annexe d\'un autre hôpital (autre-hopital--parcours--x) refusée', (await lire(B, 'autre-hopital--parcours--x')) === 'refusé');
  ok('Préfixe trompeur (' + id + 'x) refusé', (await lire(B, id + 'x')) === 'refusé');
  ok('Un hôpital ne peut pas se valider lui-même (ergi_hopitaux en écriture)', (await ecrire(B, 'ergi_hopitaux', id)) === 'refusé');
  ok('Collection inconnue refusée', (await ecrire(B, 'utilisateurs', 'x')) === 'refusé');

  // déblocage comme depuis la console ERGI (fichier partagé relu par le service)
  const fe = path.join(DATA, 'echecs-auth.json'), EE = JSON.parse(fs.readFileSync(fe, 'utf8')); delete EE.comptes[id + '|admin']; fs.writeFileSync(fe, JSON.stringify(EE));
  await B.waitForTimeout(3500);
  // 5. hôpital suspendu : pas de jeton, écran de blocage
  H.STORE.set('ergi_hopitaux/' + id, {v:9, data:{statut:'suspendu', motif:'Impayé', commandes:[]}});
  const D = await poste(browser, 'poste suspendu', url);
  const rd = await connecter(D, HOP, 'rh', 'peu importe');
  const rd2 = await connecter(D, HOP, 'admin', MDP).catch(() => ({}));
  ok('Hôpital suspendu : connexion refusée et écran de blocage', !rd2.user && rd2.bloc);
  H.STORE.set('ergi_hopitaux/' + id, {v:10, data:{statut:'actif', commandes:[]}});
  // AJOUTE 0.9.5 (SÉCURITÉ) : hôpital en attente de validation ERGI : jeton pour l'administrateur seulement
  H.STORE.set('ergi_hopitaux/' + id, {v:11, data:{statut:'en_attente', commandes:[]}});
  const mdpRH = (PROV.find(x => x.login === 'rh') || {}).mdp;   // AJOUTE : mot de passe provisoire de la RH
  const att1 = await post('/connexion', {hop:id, login:'rh', mdp:mdpRH}), att2 = await post('/connexion', {hop:id, login:'admin', mdp:MDP});
  ok('En attente : RH refusée par le serveur (403)', !!mdpRH && att1.status === 403 && att1.j.attente === true && !att1.j.jeton);
  ok('En attente : administrateur accepté (jeton)', att2.status === 200 && !!att2.j.jeton);
  H.STORE.set('ergi_hopitaux/' + id, {v:12, data:{statut:'actif', commandes:[]}});
  ok('Validé par ERGI : RH acceptée', (await post('/connexion', {hop:id, login:'rh', mdp:mdpRH})).status === 200);

  // 6. scripts : inscriptions forcées
  const r1 = await post('/inscription', {hop:'pirate', login:'dg', mdp:'x', donnees:'{}'});
  ok('Inscription par script sans preuve de travail refusée (' + r1.status + ')', r1.status === 400);
  const d = (await post('/inscription/defi', {})).j;
  let n = 0; while(AUTH.bitsNuls(crypto.createHash('sha256').update(d.defi + ':' + n).digest('hex')) < d.bits) n++;
  const S = {etab:{nom:'Pirate'}, comptes:[{login:'dg', role:'dg'}]};
  const r2 = await post('/inscription', {defi:d.defi, sig:d.sig, nonce:n, hop:'pirate', login:'dg', mdp:'x', donnees:JSON.stringify(S)});
  ok('Compte sans mot de passe haché refusé à l\'inscription (' + r2.j.erreur + ')', r2.status === 400);
  const r3 = await post('/inscription', {defi:d.defi, sig:d.sig, nonce:n, hop:'pirate', login:'dg', mdp:'x', donnees:JSON.stringify(S)});
  ok('Preuve de travail réutilisée refusée', r3.status === 400 && /anti-robot/.test(r3.j.erreur));
  const d2 = (await post('/inscription/defi', {})).j; n = 0; while(AUTH.bitsNuls(crypto.createHash('sha256').update(d2.defi + ':' + n).digest('hex')) < d2.bits) n++;
  const sel = crypto.randomBytes(16).toString('hex'), h = crypto.pbkdf2Sync('Volé-2026-xx', Buffer.from(sel, 'hex'), 310000, 32, 'sha256').toString('hex');
  const S2 = {etab:{nom:HOP}, comptes:[{login:'dg', role:'dg', sel, mdp:h, kdf:'p2', it:310000}]};
  const r4 = await post('/inscription', {defi:d2.defi, sig:d2.sig, nonce:n, hop:id, login:'dg', mdp:'Volé-2026-xx', donnees:JSON.stringify(S2)});
  ok('Impossible d\'écraser un hôpital existant en se réinscrivant (' + r4.status + ')', r4.status === 409 && JSON.parse(H.STORE.get('hopitaux/' + id).data.donnees).comptes.length > 1);
  const r5 = await fetch('http://127.0.0.1:' + PA + '/connexion', {method:'POST', headers:{'Content-Type':'application/json', Origin:'https://site-pirate.example'}, body:'{}'});
  ok('Site d\'une autre origine refusé (' + r5.status + ')', r5.status === 403);

  const errs = [].concat(A.erreurs, B.erreurs).filter(e => !/permission-denied/.test(e));
  ok('Aucune erreur JS (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  await browser.close(); srv.close(); sa.close();
  process.exit(0);
})().catch(e => { console.log(log.join('\n')); console.error(e); process.exit(1); });
