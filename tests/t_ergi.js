// Liaison VIGIE <-> console ERGI : statut, commandes, remontée d'erreurs ; export de la base imitée pour la console
const H = require('./harness'), fs = require('fs');
const DIR = process.argv[2], PORT = +process.argv[3] || 8170, EXPORT = process.argv[4];
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const HOP = 'Clinique Console Test';
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(300);
  await A.evaluate(() => { CPT.wAjouter('rh', 'Mme Rose ELLA'); wEtape(1);   /* MODIFIE 0.9.8 : comptes en arborescence */ }); await A.waitForTimeout(300);
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ }); await A.waitForTimeout(2600);
  await A.evaluate(() => entrerDG()); await A.waitForTimeout(1500); await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); });
  await A.waitForTimeout(3000);
  const id = await A.evaluate(() => PP.hop());
  ok('Hôpital en ligne : hopitaux/' + id, H.STORE.has('hopitaux/' + id));
  // 1. suspendu
  H.STORE.set('ergi_hopitaux/' + id, {v:1, data:{statut:'suspendu', motif:'Paiement en retard', commandes:[]}});
  await A.evaluate(() => VIGIE_ergi.lire()); await A.waitForTimeout(500);
  ok('Hôpital suspendu : écran de blocage', await A.evaluate(() => !!document.getElementById('ergi_bloc') && /Accès suspendu/.test(document.getElementById('ergi_bloc').textContent) && /Paiement en retard/.test(document.getElementById('ergi_bloc').textContent)));
  // 2. en attente
  H.STORE.set('ergi_hopitaux/' + id, {v:2, data:{statut:'en_attente', commandes:[]}});
  await A.evaluate(() => VIGIE_ergi.lire()); await A.waitForTimeout(500);
  ok('En attente : administrateur connecté : bandeau, pas de blocage', await A.evaluate(() => USER.role === 'admin' && !document.getElementById('ergi_bloc') && /activé après validation/.test((document.getElementById('ergi_info') || {}).textContent || '')));   // MODIFIE 0.9.5
  await A.evaluate(() => { USER.role = 'dg'; VIGIE_ergi.appliquer({statut:'en_attente', commandes:[]}); });   // AJOUTE 0.9.5 : autre compte
  ok('En attente : autre compte bloqué', await A.evaluate(() => /en attente de validation/.test((document.getElementById('ergi_bloc') || {}).textContent || '')));   // AJOUTE 0.9.5
  await A.evaluate(() => { USER.role = 'admin'; });   // AJOUTE 0.9.5 : retour à l'administrateur
  // 3. actif, abonnement expiré
  H.STORE.set('ergi_hopitaux/' + id, {v:3, data:{statut:'actif', abonnement:{formule:'an1', debut:'2025-01-01', fin:'2025-12-31'}, commandes:[]}});
  await A.evaluate(() => VIGIE_ergi.lire()); await A.waitForTimeout(500);
  ok('Abonnement expiré : bandeau d\'échéance', await A.evaluate(() => /arrivé à échéance/.test((document.getElementById('ergi_info') || {}).textContent || '')));
  // 4. commande de déblocage
  await A.evaluate(() => { localStorage.setItem('vigie.echecs', JSON.stringify({'clinique console test|rh':{n:7, jusqu:Date.now() + 600000}, 'clinique console test|dg':{n:6, jusqu:Date.now() + 600000}})); });
  H.STORE.set('ergi_hopitaux/' + id, {v:4, data:{statut:'actif', commandes:[{id:'c1', type:'debloquer', login:'rh'}]}});
  await A.evaluate(() => VIGIE_ergi.lire()); await A.waitForTimeout(500);
  const ech = await A.evaluate(() => JSON.parse(localStorage.getItem('vigie.echecs')));
  ok('Commande « débloquer rh » : rh débloqué, dg toujours bloqué', !ech['clinique console test|rh'] && !!ech['clinique console test|dg']);
  ok('Actif : plus de bandeau', await A.evaluate(() => !document.getElementById('ergi_info') && !document.getElementById('ergi_bloc')));
  // 5. erreur remontée
  await A.evaluate(() => { setTimeout(() => { throw new Error('Erreur de test VIGIE'); }, 0); }); await A.waitForTimeout(1200);
  const errs = [...H.STORE.keys()].filter(k => k.indexOf('ergi_erreurs/') === 0).map(k => H.STORE.get(k).data);
  ok('Erreur technique remontée à ERGI (' + errs.length + ')', errs.some(e => /Erreur de test VIGIE/.test(e.msg) && e.hop === id && e.version === '1.1'));   // MODIFIE 1.1 SIH (avant : 1.0) ; MODIFIE 1.0 (avant 0.9.9) ; MODIFIE 0.9.9 (avant : 0.9.8)   // MODIFIE 0.9.8 (avant : 0.9.7)
  if(EXPORT){
    const o = {};
    for(const [k, r] of H.STORE){ const i = k.indexOf('/'); const col = k.slice(0, i), d = k.slice(i + 1); if(!r.data) continue; o[col] = o[col] || {}; o[col][d] = r.data; }
    fs.writeFileSync(EXPORT, JSON.stringify(o)); ok('Base imitée exportée pour la console', true);
  }
  console.log(log.join('\n'));
  await browser.close(); srv.close();
})();
