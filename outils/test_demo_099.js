// Test en conditions réelles de la 0.9.9 sur la démo de test, avec les comptes de démonstration existants
// AJOUTE 0.9.9 (fichier entier). Usage : node outils/test_demo_099.js (modifie la démo : circuit complet sur la patiente fictive MBA ONDO Clarisse)
const L = require('./lib_demo.js'); const CAP = (process.env.CAP || require('os').tmpdir() + '/vigie_cap') + '/'; require('fs').mkdirSync(CAP, {recursive:true});
const DID = '021288CVD151226011';   // MBA ONDO Clarisse (patiente fictive créée par Claude)
let n = 0, ko = 0; const ok = (t, c) => { n++; if(!c) ko++; console.log((c ? 'OK   ' : 'ÉCHEC ') + t); };
const att = ms => new Promise(r => setTimeout(r, ms));
async function boite(p, re){ return p.evaluate(async r => { VIEW = 'msg'; render(); await new Promise(x => setTimeout(x, 2500)); const t = document.getElementById('view').innerText; return new RegExp(r).test(t); }, re); }
(async () => {
  const b = await L.chromium.launch();
  // ---------- 1. Responsable de facturation
  const FA = await L.cnx(b, 'facturation');
  const f1 = await FA.evaluate(d => ({role:USER.role, nom:USER.nom, view:VIEW, menu:ROLES.facturation.menu, nb:AR.venuesFact().length, kpi:document.getElementById('view').innerText.slice(0, 300), v:AR.venuesFact().find(x => x.did === d)}), DID);
  ok('Facturation : connexion « facturation » (' + f1.nom + '), page d\'arrivée Facturation', f1.role === 'facturation' && f1.view === 'fac');
  ok('Facturation : menus Facturation + Dossiers patients (' + f1.menu.join(', ') + ')', f1.menu[0] === 'fac' && f1.menu.includes('dpat'));
  ok('Facturation : les ' + f1.nb + ' dossiers existants de la démo sont listés', f1.nb >= 11);
  ok('Facturation : indicateurs (prestations, encaissé, impayés, CNAMGS, assurances)', /Total des prestations/.test(f1.kpi) && /Impayés/.test(f1.kpi) && /CNAMGS/.test(f1.kpi));
  await FA.screenshot({path:CAP + '01_facturation_liste.png'});
  const VID = f1.v.v.id;
  const filtres = await FA.evaluate(() => { const r = {}; ['impaye', 'manq', 'acompiler'].forEach(f => { try{ AR.filtre(f); r[f] = document.querySelectorAll('#view tbody tr').length; }catch(e){ r[f] = 'err'; } }); AR.filtre('tous'); AR.chercher('q', 'OBONE'); r.recherche = document.querySelectorAll('#view tbody tr').length; AR.chercher('q', ''); return r; });
  ok('Facturation : filtres et recherche (' + JSON.stringify(filtres) + ')', filtres.recherche >= 1 && !Object.values(filtres).includes('err'));
  const tf = await FA.evaluate(a => { AR.facture(a[0], a[1]); return document.getElementById('modal').innerText; }, [DID, VID]);
  ok('Dossier de facturation de Clarisse : actes, facture, reçus de la caisse, manquants', /Actes réalisés/.test(tf) && /Facture/.test(tf) && /Reçu/.test(tf) && /Manquants/.test(tf));
  ok('SÉCURITÉ : aucun diagnostic ni résultat dans le dossier de facturation', !/Diagnostic|CIM-10|Compte rendu/.test(tf));
  ok('Responsable de facturation : pas de bouton « Signer »', await FA.evaluate(() => !document.querySelector('#modal button[onclick^="AR.signer"]')));
  await FA.screenshot({path:CAP + '02_dossier_facturation.png'});
  await FA.evaluate(a => AR.manquantOk(a[0], a[1], 'Test 0.9.9 : copie de la carte d\'identité à joindre'), [DID, VID]);
  const nm = await FA.evaluate(a => AR.manquants(a[0], a[1]).length, [DID, VID]);
  ok('Facturation : manquant noté à la main (' + nm + ' manquant(s) au total)', nm >= 2);
  const mq = await FA.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); const m = (v.fac.manq || []).find(x => /Test 0.9.9/.test(x.txt)); AR.regler(a[0], a[1], m.id); return (v.fac.manq || []).find(x => x.id === m.id); }, [DID, VID]);
  ok('Facturation : manquant réglé (barré, avec nom et date)', !!mq && (mq.ok || mq.regle || mq.fin));
  await FA.evaluate(a => AR.compiler(a[0], a[1], true), [DID, VID]); await att(500);
  ok('Facturation : dossier compilé (état « compilé »)', await FA.evaluate(a => S.dossiers[a[0]].venues.find(x => x.id === a[1]).fac.etat === 'compile', [DID, VID]));
  ok('SÉCURITÉ : le responsable de facturation ne peut pas signer', await FA.evaluate(a => AR.signerOk(a[0], a[1]) === null, [DID, VID]));
  await att(8000);
  // ---------- 2. DAF
  const DA = await L.cnx(b, 'daf');
  const d1 = await DA.evaluate(a => ({menu:ROLES.daf.menu.slice(), etat:(S.dossiers[a[0]].venues.find(x => x.id === a[1]).fac || {}).etat}), [DID, VID]);
  ok('DAF : menus Caisse et recettes, Facturation, Dossiers patients (' + d1.menu.join(', ') + ')', d1.menu.includes('fac') && d1.menu.includes('dpat'));
  ok('DAF : reçoit le dossier compilé par la facturation (synchronisation en ligne)', d1.etat === 'compile');
  ok('DAF : message « compilé, à signer » reçu dans la messagerie', await boite(DA, 'compilé, à signer'));
  await DA.evaluate(() => { VIEW = 'fac'; render(); });
  const sg = await DA.evaluate(a => { AR.facture(a[0], a[1]); AR.signer(a[0], a[1]); const t = document.getElementById('modal').innerText; return {t, s:AR.signerOk(a[0], a[1])}; }, [DID, VID]);
  ok('DAF : signature électronique (nom, date, empreinte ' + (sg.s && sg.s.emp) + ')', !!sg.s && /Je soussigné/.test(sg.t) && !!sg.s.emp);
  await DA.screenshot({path:CAP + '03_signe_daf.png'});
  const env = await DA.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); return AR.envoyerOk(a[0], a[1], ['Médecin traitant : ' + v.medNom, 'Direction générale', 'CNAMGS'], 'Courrier'); }, [DID, VID]);
  ok('DAF : envoi au médecin traitant, à la DG (VIGIE) et à la CNAMGS (courrier)', !!env && env.length >= 3 && env[env.length - 3].mode === 'Messagerie VIGIE' && env[env.length - 1].mode === 'Courrier');   // MODIFIE : les envois s'ajoutent à chaque exécution du test
  const impF = await DA.evaluate(() => { let h = ''; const i0 = EN.imprimer; EN.imprimer = x => { h = x; }; const bt = document.querySelector('#modal button[onclick*="ar_fac"]'); if(bt) bt.click(); EN.imprimer = i0; return h; });
  ok('DAF : impression du dossier de facturation signé', /DOSSIER DE FACTURATION/.test(impF) && /Signé électroniquement/.test(impF));
  await DA.evaluate(() => { closeM(); VIEW = 'dpat'; render(); });
  const dd = await DA.evaluate(d => { AR.dossier(d); return document.getElementById('modal').innerText; }, DID);
  ok('DAF : « Dossiers patients » : dossier administratif et facturation de Clarisse', /MBA ONDO/.test(dd) && /Facture|facturation/i.test(dd));
  ok('SÉCURITÉ : le DAF ne voit pas le contenu médical (diagnostic, résultats)', !/Diagnostic|Compte rendu/.test(dd));
  const impD = await DA.evaluate(() => { let h = ''; const i0 = EN.imprimer; EN.imprimer = x => { h = x; }; const bt = document.querySelector('#modal button[onclick*="ar_dos"]'); if(bt) bt.click(); EN.imprimer = i0; return h.length; });
  ok('DAF : impression du dossier patient', impD > 500);
  await DA.screenshot({path:CAP + '04_dossier_daf.png'});
  await att(8000);
  // ---------- 3. Médecin traitant
  const M = await L.cnx(b, 'dr.mintsa', 1400);
  const m1 = await M.evaluate(d => ({menu:ROLES.medecin.menu.slice(), mes:AR.mesDossiers().map(x => x.did), lire:AR.peutLire(d)}), DID);
  ok('Médecin : menu « Dossiers patients » (' + m1.menu.join(', ') + ')', m1.menu.includes('dpat'));
  ok('Médecin : ses ' + m1.mes.length + ' patients archivés, dont Clarisse', m1.mes.includes(DID) && m1.lire);
  ok('Médecin : message du DAF « dossier de facturation signé » reçu', await boite(M, 'Dossier de facturation signé'));
  await M.evaluate(() => { VIEW = 'dpat'; render(); });
  const dm = await M.evaluate(d => { AR.dossier(d); return document.getElementById('modal').innerText; }, DID);
  ok('Médecin : dossier médical complet (paramètres, consultation, diagnostic, examens et résultats, ordonnance, facture)', /Paramètres/.test(dm) && /Consultations/.test(dm) && /Diagnostic/.test(dm) && /Examens et résultats/.test(dm) && /Ordonnances/.test(dm) && /Facture/.test(dm));
  await M.screenshot({path:CAP + '05_dossier_medecin.png'});
  const impM = await M.evaluate(() => { let h = ''; const i0 = EN.imprimer; EN.imprimer = x => { h = x; }; const bt = document.querySelector('#modal button[onclick*="ar_dos"]'); if(bt) bt.click(); EN.imprimer = i0; return h; });
  ok('Médecin : impression du dossier patient complet', /DOSSIER PATIENT/.test(impM) && /Diagnostic/.test(impM));
  const rvM = await M.evaluate(d => { closeM(); RV.pour(d); const meds = [...document.getElementById('rv_pmed').options].map(o => o.value); const h = document.getElementById('rv_ph'); const nh = h ? h.options.length : 0; document.getElementById('rv_pmotif').value = 'Contrôle (test VIGIE 0.9.9)'; const r = RV.pourOk(d); return {meds, nh, r:r && {med:r.med, date:r.date, heure:r.heure}}; }, DID);
  ok('Médecin : redonne un rendez-vous (dans son propre planning) : ' + JSON.stringify(rvM.r), !!rvM.r && rvM.r.med === 'dr.mintsa' && rvM.meds.length === 1);
  const bts = await M.evaluate(d => { closeM(); const v = S.dossiers[d].venues.slice().sort((a, b) => b.debut - a.debut)[0]; DM.consult(d, v.id); return {a:!!document.querySelector('#modal button[onclick^="AR.dossier"]'), r:!!document.querySelector('#modal button[onclick^="RV.pour"]')}; }, DID);
  ok('Médecin : boutons « Dossier patient archivé » et « Donner un rendez-vous » dans le dossier médical', bts.a && bts.r);
  await M.screenshot({path:CAP + '06_consult_medecin.png'});
  // ---------- 4. Infirmière et enrôlement : rendez-vous
  const IN = await L.cnx(b, 'infirmier');
  const rvI = await IN.evaluate(d => { RV.pour(d, 'dr.nze'); document.getElementById('rv_pmotif').value = 'Suivi (test VIGIE 0.9.9)'; const r = RV.pourOk(d); return {menu:ROLES.infirmier.menu.includes('rdv'), r:r && {med:r.med, date:r.date, heure:r.heure}}; }, DID);
  ok('Infirmière : menu « Rendez-vous » et rendez-vous donné : ' + JSON.stringify(rvI.r), rvI.menu && !!rvI.r);
  await IN.screenshot({path:CAP + '07_rdv_infirmiere.png'});
  ok('SÉCURITÉ : l\'infirmière n\'ouvre pas les dossiers archivés', await IN.evaluate(d => !AR.peutLire(d) && !ROLES.infirmier.menu.includes('dpat'), DID));
  const E = await L.cnx(b, 'enrolement');
  const rvE = await E.evaluate(d => { const r0 = RV.pour(d, 'dr.mintsa'); const bt = !!document.getElementById('rv_ph'); closeM(); return {menu:ROLES.enrolement.menu.includes('rdv'), bt}; }, DID);
  ok('Enrôlement : menu « Rendez-vous » et fenêtre « Donner un rendez-vous » (non enregistré)', rvE.menu && rvE.bt);
  // ---------- 5. DG, caisse, retour facturation
  const DG = await L.cnx(b, 'dg');
  ok('DG : message « dossier de facturation signé » reçu', await boite(DG, 'Dossier de facturation signé'));
  const C = await L.cnx(b, 'caisse');
  ok('SÉCURITÉ : la caisse n\'a ni Facturation ni Dossiers patients, et ne peut pas compiler', await C.evaluate(a => !ROLES.caisse.menu.includes('fac') && !ROLES.caisse.menu.includes('dpat') && AR.compiler(a[0], a[1], true) === false, [DID, VID]));
  await att(4000);
  const fin = await FA.evaluate(async a => { await new Promise(x => setTimeout(x, 3000)); VIEW = 'fac'; closeM(); render(); const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); return {etat:v.fac.etat, rdv:S.rdv.filter(r => r.did === a[0] && r.etat === 'prevu').length, txt:document.getElementById('view').innerText}; }, [DID, VID]);
  ok('Facturation : voit le dossier « envoyé » (filtre Envoyés)', fin.etat === 'envoye' && /Envoyés \(1\)/.test(fin.txt));
  ok('Rendez-vous de Clarisse visibles partout (' + fin.rdv + ')', fin.rdv >= 2);
  await FA.screenshot({path:CAP + '08_facturation_fin.png'});
  const errs = [FA, DA, M, IN, E, DG, C].reduce((s, p) => s.concat(p.errs), []);
  ok('Aucune erreur JavaScript sur les 7 comptes (' + errs.slice(0, 2).join(' | ') + ')', errs.length === 0);
  console.log('\nRÉSULTAT : ' + (n - ko) + '/' + n + ' contrôles réussis');
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ERREUR ' + e.message); process.exit(2); });
