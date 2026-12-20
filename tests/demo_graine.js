// VIGIE 0.9.8 : fabrique la base de la démonstration en ligne (Netlify) : un hôpital fictif, tous ses comptes,
// un mot de passe de démonstration commun, les tarifs de la caisse. Écrit demo-netlify/netlify/functions/graine.json
// Usage : node demo_graine.js ../app [port]
const H = require('./harness'), fs = require('fs'), path = require('path');
const DIR = process.argv[2], PORT = +process.argv[3] || 8790;
const HOP = 'Clinique VIGIE Démo', MDP = 'VigieDemo2026';
const COMPTES = [
  ['enrolement', 'Mme Prisca OBAME'], ['caisse', 'M. Landry NZE'],
  ['medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste', ordre:'GAB-1234'}],
  ['medecin', 'Pr Alain NZE', {spec:'Cardiologie', grade:'Professeur', ordre:'GAB-0042'}],
  ['infirmier', 'Mme Rose ONDO'], ['labo', 'Mme Annick ELLA', {labo:'Prise de sang'}], ['labo', 'M. Serge MOUELE', {labo:'Radiologie'}],
  ['hospit', 'M. Rodrigue MBOUMBA'], ['pharma', 'M. Joël BIYOGHE'], ['daf', 'Mme Nadège MOUSSAVOU'],
  ['facturation', 'Mme Nadège KOUMBA'],   // AJOUTE 1.0 : responsable de facturation (ajouté à la main sur la démo en 0.9.9), examine aussi les commandes de stock
  // AJOUTE (14/12/2026) : transport (bracelet, temps de trajet) et tickets d'intervention du Contrôle hygiène qualité
  ['major', 'Mme Pélagie MOUNDOUNGA', {svc:'Urgences'}], ['brancardier', 'M. Patrick MOUGOLA'], ['ambulancier', 'M. Jean-Noël KOMBILA'],
  ['chq_dt', 'M. Rodrigue OBIANG'], ['chq_plomb', 'M. Firmin ONDO'], ['chq_elec', 'M. Steeve BIYOGO'], ['chq_info', 'Mlle Nadia MOUSSAVOU'],
  ['chq_froid', 'M. Arsène NDONG'], ['chq_surface', 'Mme Odette FOGA'],
  // AJOUTE (14/12/2026, demande d'Eric : tous les comptes opérationnels) : RH, postes « Autre » des 3 grands comptes, scanner, IRM
  ['rh', 'Mme Josiane NGOUA'], ['adm_autre', 'M. Fabrice LEYOUBOU', {intitule:'Comptable'}],
  ['pp_autre', 'Mme Estelle BOUSSAMBA', {intitule:'Secrétaire médicale'}], ['labo', 'M. Cédric NZIENGUI', {labo:'Scanner'}], ['labo', 'Mme Clarisse IVANGA', {labo:'IRM'}],
  ['chq_autre', 'Mme Odile MBADINGA', {intitule:'Agent de stérilisation'}],   // MODIFIE 1.0 (20/12/2026) : virgule (entrées ci-dessous)
  ['kine', 'M. Kevin MAGANGA'], ['psy', 'Mme Laure NZOGHE']   // AJOUTE 1.0 (20/12/2026) : kinésithérapeute et psychologue (reeduc.js)
];
const log = m => console.log(m);
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(a => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', a[0]); v('w_dg', 'Dr Paul MBA'); v('w_mdp', a[1]); v('w_mdp2', a[1]); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, [HOP, MDP]);
  await A.waitForTimeout(400);
  await A.evaluate(L => { closeM(); L.forEach(x => CPT.wAjouter(x[0], x[1], x[2])); wEtape(1); }, COMPTES);
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice());
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); });
  // tarifs de la caisse (F CFA)
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(500);
  await A.evaluate(() => {
    // MODIFIE (14/12/2026) : deux tarifs par examen [sans CNAMGS, avec CNAMGS], tarifs donnés par Eric
    const prix = {'Prise de sang':[10000, 5000], 'Radiographie':[20000, 12000], 'Échographie':[25000, 18000], 'Scanner':[35000, 26500], 'IRM':[45000, 38000],
      'Numération formule sanguine (NFS)':[6000, 3500], 'Glycémie':[3000, 1500], 'Goutte épaisse (paludisme)':[3500, 2000]};
    document.querySelectorAll('.ca_ex').forEach(e => { const n = e.dataset.n; e.value = (prix[n] || [5000])[0]; });
    document.querySelectorAll('.ca_exc').forEach(e => { const n = e.dataset.n; e.value = (prix[n] || [5000, 3000])[1]; });   // AJOUTE : tarifs avec CNAMGS
    const v = (id, x) => { const e = document.getElementById(id); if(e) e.value = x; }; v('ca_ns', '15000'); v('ca_nsc', '10000'); v('ca_nv', '25000'); v('ca_nvc', '18000'); v('ca_so', '5000'); v('ca_soc', '3000');   // MODIFIE (14/12/2026) : nuits et soins sans / avec prise en charge, prix d'Eric
    CA.enregTarifs();
  });
  await A.waitForTimeout(2500);
  // chaque compte choisit le mot de passe de démonstration (écran « Choisissez votre mot de passe »)
  const comptes = await A.evaluate(() => S.comptes.map(c => ({login:c.login, nom:c.nom, role:c.role, ordre:c.ordre || ''})));
  for(const c of comptes){
    const pv = PROV.find(x => x.login === c.login); if(!pv) continue;
    const P = await H.ordinateur(browser, c.login, url);
    await P.evaluate(() => vLogin()); await P.waitForTimeout(200);
    await P.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, c.login, pv.mdp]);
    await P.waitForTimeout(2500);
    const ok = await P.evaluate(m => { if(!document.getElementById('of_m1')) return 'pas d\'écran'; document.getElementById('of_m1').value = m; document.getElementById('of_m2').value = m; OF.validerMdp(true); return 'ok'; }, MDP);
    await P.waitForTimeout(4500);   // enregistrement en ligne du nouveau mot de passe
    log(c.login + ' : ' + ok);
    await P.context().close();
  }
  await A.waitForTimeout(2000);
  // vérification : chaque compte entre avec le mot de passe de démonstration
  let bons = 0;
  for(const c of comptes){
    const V = await H.ordinateur(browser, 'verif-' + c.login, url);
    await V.evaluate(() => vLogin()); await V.waitForTimeout(200);
    await V.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, c.login, MDP]);
    await V.waitForTimeout(1800);
    const u = await V.evaluate(() => USER && USER.login); if(u === c.login){ bons++; } else log('ÉCHEC connexion ' + c.login);
    const ecran = await V.evaluate(() => !!document.getElementById('of_m1'));
    if(ecran) log('  (écran de changement de mot de passe encore affiché pour ' + c.login + ')');
    await V.context().close();
  }
  log('Connexions vérifiées : ' + bons + ' / ' + comptes.length);
  // AJOUTE 1.0 : stocks de départ (pharmacie, laboratoire) créés par l'application elle-même (outils/catalogue_demo.json)
  const CAT = require(path.join(__dirname, '..', 'outils', 'catalogue_demo.json'));   // AJOUTE 1.0
  const jour = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);   // AJOUTE 1.0 : péremption relative au jour de la graine
  for(const [lg, L] of [['pharmacie', CAT.pharmacie], ['labo.sang', CAT.labo]]){   // AJOUTE 1.0
    const P = await H.ordinateur(browser, 'stock-' + lg, url);   // AJOUTE 1.0
    await P.evaluate(() => vLogin()); await P.waitForTimeout(200);   // AJOUTE 1.0
    await P.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, lg, MDP]);   // AJOUTE 1.0
    await P.waitForTimeout(2500);   // AJOUTE 1.0
    const n = await P.evaluate(a => { closeM(); let n = 0; a.forEach(x => { if(SK.articleOk('', Object.assign({}, x, {per0:x.per0 || ''}))) n++; }); return n; }, L.map(x => Object.assign({}, x, {per0:x.per !== undefined ? jour(x.per) : ''})));   // AJOUTE 1.0
    await P.waitForTimeout(3000); log('Stock ' + lg + ' : ' + n + ' article(s)'); await P.context().close();   // AJOUTE 1.0
  }
  const out = {};
  for(const [k, v] of H.STORE.entries()) out[k] = v;
  const dest = path.join(__dirname, '..', 'demo-netlify', 'netlify', 'functions', 'graine.json');
  fs.mkdirSync(path.dirname(dest), {recursive:true});
  fs.writeFileSync(dest, JSON.stringify(out));
  fs.writeFileSync(path.join(__dirname, '..', 'demo-netlify', 'netlify', 'functions', 'comptes-demo.json'), JSON.stringify({hopital:HOP, mdp:MDP, comptes}, null, 1));
  log('Graine : ' + Object.keys(out).length + ' documents, ' + Math.round(fs.statSync(dest).size / 1024) + ' Ko');
  log(JSON.stringify(comptes.map(c => [c.role, c.login, c.nom])));
  await browser.close(); srv.close(); process.exit(bons === comptes.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
