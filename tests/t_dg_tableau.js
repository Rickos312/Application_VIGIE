// AJOUTE 1.1 SIH (20/12/2026, demande d'Eric) : tableau de bord de la direction générale (src/dg-tableau.js).
//  Le DG voit en haut de son accueil : patients enregistrés, consultations du jour, patients en attente,
//  durée moyenne d'attente (mn), patients hospitalisés, lits disponibles, taux d'occupation,
//  personnel présent / absent, recettes journalières, factures impayées.
//  Les valeurs se mettent à jour d'elles-mêmes quand les autres postes renseignent les données (temps réel).
// Usage : node t_dg_tableau.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8251;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique SIH Tableau de Libreville';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
}
const val = (page, k) => page.evaluate(k => ((document.getElementById('dgt_' + k) || {}).textContent || '').replace(/\u202f|\u00a0/g, ' '), k);
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const errs = [];
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Guy MOUNGUENGUI'); v('w_mdp', 'Secret-SIH-2026'); v('w_mdp2', 'Secret-SIH-2026'); v('w_adm', 'Mme Carole IBINGA'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE');
    CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'}); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const LM = await A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, 'Dr Sylvie MINTSA');
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  await A.waitForTimeout(2000);

  const DG = await H.ordinateur(browser, 'dg', url); await DG.setViewportSize({width:1440, height:1200});
  DG.on('pageerror', e => errs.push(String(e)));
  await connecter(DG, 'dg', mdp('dg'));
  await DG.evaluate(() => { go('dash'); }); await DG.waitForTimeout(800);

  // ---------- 1. le tableau est là, avec ses 11 indicateurs
  const lib = await DG.evaluate(() => Array.from(document.querySelectorAll('#dgtb .dgt-l')).map(x => x.textContent));
  ok('Tableau de bord de la direction générale en haut de l\'accueil du DG', await DG.evaluate(() => !!document.getElementById('dgtb') && /Tableau de bord de la direction générale/.test(document.getElementById('dgtb').textContent)));
  const ATT = ['Patients enregistrés', 'Consultations du jour', 'Patients en attente', 'Durée moyenne d\'attente', 'Patients hospitalisés', 'Lits disponibles', 'Taux d\'occupation', 'Personnel présent', 'Personnel absent', 'Recettes journalières', 'Factures impayées'];
  ok('Les 11 indicateurs sont affichés (' + lib.length + ')', ATT.every(x => lib.indexOf(x) > -1) && lib.length === 11);
  ok('Mention « Temps réel » avec l\'heure de mise à jour', /Temps réel · \d\d:\d\d:\d\d/.test(await DG.evaluate(() => document.querySelector('#dgtb .dgt-live').textContent)));
  ok('Au départ : aucun patient, attente « — », aucun lit déclaré', (await val(DG, 'enr')) === '0' && (await val(DG, 'dur')) === '—' && (await val(DG, 'lib')) === '—');
  ok('Ancienne tuile « patients enregistrés » masquée (reprise dans le tableau)', await DG.evaluate(() => { const t = document.getElementById('pp_dash'); return !t || getComputedStyle(t).display === 'none'; }));

  // ---------- 2. l'enrôlement enregistre un patient, la caisse encaisse
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await C.setViewportSize({width:1400, height:1100}); await connecter(C, 'caisse', mdp('caisse'));
  const pid = await E.evaluate(async lm => { EN.fiche(); document.querySelector('input[name="en_sexe"][value="02"]').checked = true; const v = (i, x) => document.getElementById(i).value = x;
    v('en_nom', 'Mboumba'); v('en_prenom', 'Clarisse'); v('en_naiss', '1982-03-14'); v('en_tel', '066778899'); EN.majMedecins(); document.getElementById('en_med').value = lm; EN.majCout();
    const avant = new Set(Object.keys(PP.ST.pts)); await EN.enregistrer(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); }, LM);
  await E.waitForTimeout(800); await E.evaluate(() => closeM());
  ok('DG : « Patients enregistrés » passe à 1 sans recharger la page', await attendre(DG, () => (document.getElementById('dgt_enr') || {}).textContent === '1', null, 15000));
  ok('DG : 1 patient en attente (à la caisse)', await attendre(DG, () => (document.getElementById('dgt_att') || {}).textContent === '1', null, 10000));
  ok('DG : durée moyenne d\'attente en minutes', /^\d+ mn$/.test(await val(DG, 'dur')));
  ok('DG : facture de consultation impayée comptée', await attendre(DG, () => (document.getElementById('dgt_imp') || {}).textContent === '1', null, 10000));

  await attendre(C, id => PP.ST.pts[id] && !!EN.venueDe(PP.ST.pts[id]), pid);
  await C.evaluate(id => { PP.ouvrir(id); document.querySelectorAll('input[name="ca_l"]').forEach(x => x.checked = true); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); }, pid);
  await C.waitForTimeout(600);
  const paye = await C.evaluate(() => S.caisse.recus.reduce((a, r) => a + r.total, 0));
  ok('Caisse : consultation encaissée (' + paye + ' FCFA)', paye > 0);
  ok('DG : recettes journalières = montant encaissé', await attendre(DG, m => (document.getElementById('dgt_rec') || {}).textContent.replace(/\u202f|\u00a0/g, ' ') === m.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' FCFA', paye, 15000));
  ok('DG : plus de facture impayée après le paiement', await attendre(DG, () => (document.getElementById('dgt_imp') || {}).textContent === '0', null, 10000));

  // ---------- 3. consultation : le patient chez le médecin, pris en charge
  const sal = await C.evaluate(() => (PP.I.salles().find(s => s.type === 'consult') || {}).id);
  await C.evaluate(a => { try{ PP.deplacer(a[0], a[1]); }catch(e){} }, [pid, sal]); await C.waitForTimeout(800);
  const M = await H.ordinateur(browser, 'medecin', url); await connecter(M, LM, mdp(LM));
  await attendre(M, id => !!PP.ST.pts[id], pid);
  await M.evaluate(id => { const p = PP.ST.pts[id], e = PP.I.etapeCourante(p); if(e && !e.pc){ e.pc = Date.now(); e.par = USER.nom; PP.I.ecrire(p); } }, pid);   // prise en charge par le médecin
  ok('DG : 1 consultation du jour', await attendre(DG, () => (document.getElementById('dgt_con') || {}).textContent === '1', null, 15000));
  ok('DG : plus de patient en attente', await attendre(DG, () => (document.getElementById('dgt_att') || {}).textContent === '0', null, 10000));

  // ---------- 4. lits déclarés et personnel
  await A.evaluate(() => { const s = S.services[0]; S.litsSvc = S.litsSvc || {}; S.litsSvc[s.id] = {lits:[1, 2, 3, 4].map(i => ({id:i, nom:'Lit ' + i})), seq:4, conf:null, majPar:USER.nom, majLe:new Date().toISOString()}; save(); });
  ok('DG : 4 lits disponibles sur 4', await attendre(DG, () => (document.getElementById('dgt_lib') || {}).textContent === '4', null, 15000));
  ok('DG : taux d\'occupation 0 %', (await val(DG, 'occ')) === '0 %');
  const pers = await DG.evaluate(() => { const r = DGT.calculer(); let p = 0, a = 0; S.personnel.filter(x => x.serviceId).forEach(x => { const k = statut(x).k; if(['ok', 'retard', 'sup', 'alerte'].includes(k)) p++; if(['absent', 'justifie'].includes(k)) a++; }); return {r, p, a}; });
  ok('DG : personnel présent / absent = pointage du jour (' + pers.r.presents + ' / ' + pers.r.absents + ')', pers.r.presents === pers.p && pers.r.absents === pers.a && (await val(DG, 'pre')) === String(pers.p));

  // ---------- 5. réservé au DG, aucune erreur
  ok('Caisse : pas de tableau de la direction', await C.evaluate(() => { go('dash'); return !document.getElementById('dgtb'); }));
  ok('Aucune erreur JavaScript côté DG' + (errs.length ? ' : ' + errs.join(' | ') : ''), !errs.length);
  await DG.screenshot({path:(process.env.SHOT_DIR || '/tmp') + '/dg_tableau.png', fullPage:false});

  await browser.close(); srv.close();
  console.log(log.join('\n')); const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log(n ? n + ' échec(s)' : log.length + '/' + log.length + ' OK'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); console.log(log.join('\n')); process.exit(1); });
