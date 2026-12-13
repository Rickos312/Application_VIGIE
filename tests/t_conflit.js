// Plusieurs postes du même hôpital modifient les données presque en même temps : rien ne doit se perdre.
// Avant 0.9.3, chaque poste renvoyait tout l'hôpital sans relire la version en ligne : le dernier effaçait les autres.
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8210;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
async function calme(page){
  await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); });
  await page.waitForTimeout(1700); await page.evaluate(() => closeM());
}
async function attendreCalme(postes){
  // tous les envois terminés et plus rien en attente
  for(let i = 0; i < 80; i++){
    await postes[0].waitForTimeout(500);
    const etats = await Promise.all(postes.map(p => p.evaluate(() => !!(S && !S.envoiEnAttente))));
    if(etats.every(Boolean)) break;
  }
  await postes[0].waitForTimeout(17000);   // un cycle de lecture (15 s) pour que chacun récupère la version finale
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const HOP = 'Clinique Test Conflit';
  const A = await H.ordinateur(browser, 'borne-SAU', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(300); await A.evaluate(() => wEtape(1)); await A.waitForTimeout(300);
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ }); await A.waitForTimeout(2600);
  await A.evaluate(() => entrerDG()); await A.waitForTimeout(1500);
  const mdpDG = await A.evaluate(() => (MDP_PROVISOIRES.find(x => x.login === 'dg') || {}).mdp);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  await A.waitForTimeout(3000);
  const id = await A.evaluate(() => PP.hop());
  const postes = [A];
  for(const nom of ['borne-Pediatrie', 'borne-Maternite']){
    const P = await H.ordinateur(browser, nom, url);
    await P.evaluate(() => vLogin()); await P.waitForTimeout(200);
    await P.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = 'dg'; document.getElementById('lg_p').value = a[1]; connexion(); }, [HOP, mdpDG]);
    await P.waitForTimeout(3000); await calme(P);
    postes.push(P);
  }
  const [B, C] = [postes[1], postes[2]];
  ok('Trois postes connectés au même hôpital', (await Promise.all(postes.map(p => p.evaluate(() => !!USER && PP.hop())))).every(x => x === id));

  const pointer = (page, qui) => page.evaluate(q => { S.pointages = S.pointages || []; S.pointages.push({pid:'test-' + q, t:new Date().toISOString(), type:'entree', test:q}); save(); }, qui);
  const enLigne = () => JSON.parse(H.STORE.get('hopitaux/' + id).data.donnees);
  const tests = p => (p.pointages || []).filter(x => x.test).map(x => x.test).sort();

  // 1. deux bornes pointent à 1 seconde d'intervalle
  await pointer(A, 'SAU-1'); await A.waitForTimeout(1000); await pointer(B, 'PED-1');
  await attendreCalme(postes);
  let L = tests(enLigne());
  ok('Deux pointages à 1 s d\'intervalle : les deux sont en ligne ' + JSON.stringify(L), L.includes('SAU-1') && L.includes('PED-1'));
  const locaux = await Promise.all(postes.map(p => p.evaluate(() => (S.pointages || []).filter(x => x.test).map(x => x.test).sort())));
  ok('Chaque poste voit les deux pointages', locaux.every(l => l.includes('SAU-1') && l.includes('PED-1')));

  // 2. trois bornes pointent au même instant (changement d'équipe)
  await Promise.all([pointer(A, 'SAU-2'), pointer(B, 'PED-2'), pointer(C, 'MAT-2')]);
  await attendreCalme(postes);
  L = tests(enLigne());
  ok('Trois pointages simultanés : les trois sont en ligne ' + JSON.stringify(L), ['SAU-2', 'PED-2', 'MAT-2'].every(x => L.includes(x)));
  ok('Aucun pointage précédent perdu', ['SAU-1', 'PED-1'].every(x => L.includes(x)));
  ok('Aucun pointage en double', L.length === new Set(L).size);

  // 3. modifications différentes au même moment : un poste ajoute une personne, un autre change un téléphone
  ok('Hôpital neuf : pas encore de personnel (' + await A.evaluate(() => (S.personnel || []).length) + ')', true);
  await A.evaluate(() => { S.personnel = S.personnel || []; S.personnel.push({id:'existant-test', nom:'MBOUMBA', prenom:'Alice', tel:'066 00 00 00'}); save(); });
  await attendreCalme(postes);
  const pid0 = 'existant-test';
  ok('Soignant de référence présent sur les 3 postes', (await Promise.all(postes.map(p => p.evaluate(() => S.personnel.some(x => x.id === 'existant-test'))))).every(Boolean));
  await Promise.all([
    A.evaluate(() => { S.personnel.push({id:'nouveau-test', nom:'NOUVEAU', prenom:'Test'}); save(); }),
    B.evaluate(p => { const x = S.personnel.find(y => y.id === p); if(x){ x.tel = '077 00 00 01'; } save(); }, pid0)
  ]);
  await attendreCalme(postes);
  const d = enLigne();
  ok('Personne ajoutée sur un poste : présente en ligne', d.personnel.some(x => x.id === 'nouveau-test'));
  ok('Téléphone modifié sur un autre poste : conservé en ligne', (d.personnel.find(x => x.id === pid0) || {}).tel === '077 00 00 01');

  const erreurs = postes.flatMap(p => p.erreurs);
  ok('Aucune erreur dans les navigateurs' + (erreurs.length ? ' : ' + erreurs.slice(0, 3).join(' | ') : ''), erreurs.length === 0);
  console.log(log.join('\n'));
  await browser.close(); srv.close();
  process.exit(log.some(l => l.startsWith('ÉCHEC')) ? 1 : 0);
})();
