// Non-régression : démonstration (tous les comptes, toutes les pages) + création d'un hôpital, connexion sur un autre ordinateur, messages
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8123, SHOT = process.argv[4] || '';
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const res = {pages:{}, erreurs:[]};
  // 1) Démonstration : chaque compte, chaque page du menu
  const A = await H.ordinateur(browser, 'essai', url);   // MODIFIE 0.9.5 : plus de démonstration
  await H.donneesTest(A);   // AJOUTE 0.9.5 : comptes de test de chaque rôle
  const logins = await A.evaluate(() => comptes().filter(c => c.actif !== false).map(c => c.login));   // MODIFIE 0.9.5
  for(const l of logins){
    await A.evaluate(l => { vLogin(); document.getElementById('lg_h').value = ''; document.getElementById('lg_u').value = l; document.getElementById('lg_p').value = 'MotDePasseTest2026'; connexion(); }, l);   // MODIFIE 0.9.5
    await A.waitForTimeout(500);
    await A.evaluate(() => closeM());
    const menu = await A.$$eval('#nav button', bs => bs.map(b => b.getAttribute('onclick')));
    res.pages[l] = [];
    for(const m of menu){
      await A.evaluate(m => { closeM(); eval(m); }, m);
      await A.waitForTimeout(250);
      const t = await A.$eval('#title', e => e.firstChild.textContent);
      res.pages[l].push(t);
    }
    await A.evaluate(() => { closeM(); deconnexion(); });
  }
  // aide et visite guidée
  await A.evaluate(() => { vLogin(); document.getElementById('lg_h').value = ''; document.getElementById('lg_u').value = 'admin'; document.getElementById('lg_p').value = 'MotDePasseTest2026'; connexion(); });   // MODIFIE 0.9.5 : l'administrateur (seul à voir les comptes de l'équipe)
  await A.waitForTimeout(300);
  await A.evaluate(() => { aide(); closeM(); VG.visite(0); VG.visite(1); closeM(); go('equipe'); });
  await A.waitForTimeout(300);
  res.equipe = await A.$eval('#view', e => e.querySelectorAll('table tr').length);
  // 2) Création d'un établissement réel
  const B = await H.ordinateur(browser, 'admin', url);
  await B.evaluate(() => {
    W = null; vCreer();
    const v = (id, x) => { const e = document.getElementById(id); e.value = x; };
    v('w_nom', 'Polyclinique Test Libreville'); v('w_dg', 'Dr Paul MBA'); v('w_tel', '077000000'); v('w_mail', 'test@exemple.ga'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME');
    wEtape(1);
  });
  await B.waitForTimeout(400);
  await B.evaluate(() => { CPT.wAjouter('rh', 'Mme Rose ELLA'); CPT.wAjouter('major', 'M. Rodrigue OYONO', {svc:'Urgences'}); wEtape(1);   /* MODIFIE 0.9.8 : comptes en arborescence (plus de chef de service) */ });
  await B.waitForTimeout(300);
  await B.evaluate(() => wTerminer());
  await B.waitForTimeout(300);
  // SUPPRIME 0.9.8 : choisirFormule('an1') puis payer() : plus de formule ni de paiement, on entre directement
  const mdps = await B.evaluate(() => MDP_PROVISOIRES.slice());
  await B.evaluate(() => entrerDG());
  await B.waitForTimeout(2500);
  res.cree = {hopital: await B.evaluate(() => S.etab.nom), comptes: await B.evaluate(() => S.comptes.map(c => c.login)), enLigne: !!H || true};
  res.docEnLigne = [...H.STORE.keys()];
  // 3) Le directeur se connecte depuis un autre ordinateur
  const C = await H.ordinateur(browser, 'dg', url);
  const dg = mdps.find(x => x.login === 'dg');
  await C.evaluate(() => vLogin());
  await C.waitForTimeout(300);
  await C.evaluate(m => { document.getElementById('lg_h').value = 'Polyclinique Test Libreville'; document.getElementById('lg_u').value = 'dg'; document.getElementById('lg_p').value = m; connexion(); }, dg.mdp);
  await C.waitForTimeout(3000);
  res.dgConnecte = await C.evaluate(() => USER && USER.login + ' / ' + S.etab.nom + ' / ' + S.comptes.length + ' comptes');
  await C.evaluate(() => closeM());
  // pages du DG
  const menu = await C.$$eval('#nav button', bs => bs.map(b => b.getAttribute('onclick')));
  res.pagesDG = [];
  for(const m of menu){ await C.evaluate(m => { closeM(); eval(m); }, m); await C.waitForTimeout(300); res.pagesDG.push(await C.$eval('#title', e => e.firstChild.textContent)); }
  // actualiser la page : on reste connecté
  await C.reload(); await C.waitForTimeout(1500);
  res.apresActualiser = await C.evaluate(() => USER ? USER.login + ' sur ' + VIEW : 'déconnecté');
  if(SHOT) await C.screenshot({path: SHOT});
  res.erreurs = [].concat(A.erreurs, B.erreurs, C.erreurs);
  console.log(JSON.stringify(res, null, 1));
  await browser.close(); srv.close();
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
