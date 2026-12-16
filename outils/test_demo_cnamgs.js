// Test en conditions réelles : CNAMGS 80 % et deux assurances, comptes de démonstration existants
// AJOUTE 0.9.9 (fichier entier). Usage : node outils/test_demo_cnamgs.js (modifie la démo : enrôle un patient fictif et encaisse sa consultation)
const L = require('./lib_demo.js'); const CAP = (process.env.CAP || require('os').tmpdir() + '/vigie_cap2') + '/'; require('fs').mkdirSync(CAP, {recursive:true});
let n = 0, ko = 0; const ok = (t, c) => { n++; if(!c) ko++; console.log((c ? 'OK   ' : 'ÉCHEC ') + t); };
const att = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await L.chromium.launch();
  // 1. administrateur : la CNAMGS dans la liste des assurances
  const A = await L.cnx(b, 'admin');
  const org = await A.evaluate(async () => { PP.ST.vue = 'org'; go('parc'); await new Promise(r => setTimeout(r, 800)); return [...document.querySelectorAll('.ca_asr')].map(r => r.querySelector('.ca_asnom').value + ' ' + r.querySelector('.ca_astx').value + '%').filter(x => !/^ /.test(x)); });
  ok('Administrateur : CNAMGS 80 % en tête de la liste des assurances (' + org.join(', ') + ')', /^CNAMGS 80%/.test(org[0]) && org.length >= 6);
  await A.evaluate(() => document.querySelector('.ca_asr').scrollIntoView({block:'center'})); await A.screenshot({path:CAP + '01_liste_assurances.png'});
  // 2. enrôlement : patient fictif avec n° CNAMGS
  const E = await L.cnx(b, 'enrolement');
  const pid = await E.evaluate(async () => { EN.fiche(); document.querySelector('input[name="en_sexe"][value="01"]').checked = true; document.getElementById('en_nom').value = 'Nzigou'; document.getElementById('en_prenom').value = 'Armel'; document.getElementById('en_naiss').value = '1979-04-02'; const c = document.getElementById('en_cnamgs'); if(c) c.value = 'CN-2026-4471'; document.getElementById('en_med').value = 'dr.mintsa'; EN.majCout(); EN.enregistrer(); await new Promise(r => setTimeout(r, 1500)); closeM(); const p = Object.values(PP.ST.pts).filter(p => p.dossier && S.dossiers[p.dossier] && S.dossiers[p.dossier].nom === 'NZIGOU').pop(); return p && p.id; });
  ok('Enrôlement : patient fictif NZIGOU Armel (n° CNAMGS CN-2026-4471) envoyé à la caisse', !!pid);
  await att(8000);
  // 3. caisse : CNAMGS + ASCOMA
  const C = await L.cnx(b, 'caisse');
  for(let i = 0; i < 10 && !(await C.evaluate(id => !!(PP.ST.pts[id] && EN.venueDe(PP.ST.pts[id])), pid)); i++) await att(2000);
  await C.evaluate(id => { PP.ouvrir(id); CA.assurance(id); }, pid); await att(400);
  const fen = await C.evaluate(() => ({cases:[...document.querySelectorAll('.ca_asc')].map(c => c.value), n:(document.querySelector('.ca_ascn[data-id="cnamgs"]') || {}).value}));
  ok('Caisse : fenêtre « Assurances du patient », CNAMGS en tête, n° CNAMGS pré-rempli (' + fen.n + ')', fen.cases[0] === 'cnamgs' && fen.n === 'CN-2026-4471');
  const asc = await C.evaluate(() => { const a = CA.assurances().find(x => x.nom === 'ASCOMA'); document.querySelector('.ca_asc[value="cnamgs"]').checked = true; const c = document.querySelector('.ca_asc[value="' + a.id + '"]'); c.checked = true; document.querySelector('.ca_ascn[data-id="' + a.id + '"]').value = 'ASC-90812'; return a; });
  ok('Caisse : 3e case refusée (2 assurances au plus)', await C.evaluate(() => { const c = [...document.querySelectorAll('.ca_asc')].find(x => !x.checked); c.checked = true; CA.assurMax(c); return document.querySelectorAll('.ca_asc:checked').length === 2; }));
  await C.screenshot({path:CAP + '02_fenetre_assurances.png'});
  await C.evaluate(id => CA.assuranceOk(id), pid); await att(500);
  const l = await C.evaluate(id => { const v = EN.venueDe(PP.ST.pts[id]); const x = v.lignes.find(l => l.k === 'consult'); return {a1:v.assur && v.assur.nom, a2:v.assur2 && v.assur2.nom, mt0:x.mt0, pc:x.partC, pa:x.partA, mt:x.mt, t2:v.assur2 && v.assur2.taux}; }, pid);
  const pc = Math.round(l.mt0 * 0.8), pa = Math.round((l.mt0 - pc) * l.t2 / 100);
  ok('Consultation ' + l.mt0 + ' F : CNAMGS 80 % = ' + l.pc + ' F, ' + l.a2 + ' ' + l.t2 + ' % du reste = ' + l.pa + ' F, patient ' + l.mt + ' F', l.a1 === 'CNAMGS' && l.a2 === 'ASCOMA' && l.pc === pc && l.pa === pa && l.mt === l.mt0 - pc - pa);
  const tf = await C.evaluate(() => document.getElementById('modal').innerText);
  ok('Facture : les 2 assurances, part CNAMGS et part de la complémentaire', /CNAMGS \(80 %\) · n° CN-2026-4471 \+ ASCOMA/.test(tf) && /Part CNAMGS \(à réclamer à la CNAMGS\)/.test(tf) && /Part de l'assurance complémentaire \(à réclamer à ASCOMA\)/.test(tf));
  await C.evaluate(() => document.querySelector('#modal .ca-f').scrollIntoView()); await C.screenshot({path:CAP + '03_facture_2_assurances.png'});
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); }, pid); await att(500);
  const r = await C.evaluate(() => { const r = S.caisse.recus[S.caisse.recus.length - 1]; return {t:document.getElementById('modal').innerText, total:r.total, a:r.assur && r.assur.nom, a2:r.assur2 && r.assur2.nom}; });
  ok('Reçu : ' + r.total + ' F payés, CNAMGS et ASCOMA sur le reçu', r.total === l.mt && r.a === 'CNAMGS' && r.a2 === 'ASCOMA' && /Part CNAMGS/.test(r.t));
  await C.screenshot({path:CAP + '04_recu.png'});
  await C.evaluate(() => closeM()); await att(8000);
  // 4. DAF et facturation
  const D = await L.cnx(b, 'daf');
  const vd = await D.evaluate(() => document.getElementById('view').innerText);
  ok('DAF : « Part des assurances à réclamer par organisme » avec CNAMGS et ASCOMA', /Part des assurances à réclamer par organisme/.test(vd) && /CNAMGS/.test(vd) && /ASCOMA/.test(vd));
  const F = await L.cnx(b, 'facturation');
  const m = await F.evaluate(() => { const x = AR.venuesFact().find(x => x.d.nom === 'NZIGOU'); return x && AR.montants(x.v); });
  ok('Facturation : dossier NZIGOU, colonnes CNAMGS ' + (m && m.cnamgs) + ' F et assurance ' + (m && m.assur) + ' F', !!m && m.cnamgs === l.pc && m.assur === l.pa && m.total === l.mt0);
  await F.screenshot({path:CAP + '05_facturation.png'});
  const errs = [A, E, C, D, F].reduce((s, p) => s.concat(p.errs), []);
  ok('Aucune erreur JavaScript (' + errs.slice(0, 2).join(' | ') + ')', errs.length === 0);
  console.log('\nRÉSULTAT : ' + (n - ko) + '/' + n + ' contrôles réussis'); await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ERREUR ' + e.message); process.exit(2); });
