// AJOUTE 1.0 (18/12/2026) : VIGIE 1 – patch du parcours du patient (5 interfaces) et 3 scénarios complets.
//  1. Enrôlement : partie « Personne en charge » (nom, prénom, téléphone, e-mail, fonction) dans la création du patient.
//  2. Caisse : avance sur facture (reçu, « Déduire de l'avance », solde, paiement manquant, clôture, page DAF).
//  3. Médecin -> laboratoire : paramètres et examen clinique visibles du laboratoire (lecture seule).
//  4. Laboratoire : menu « Réactifs et consommables » (tarifs, stock, péremption), réactifs décomptés à l'examen.
//  5. Pharmacie : menu « Gestion de stock » (péremptions, anomalies, consommation, médicaments à payer),
//     commande -> DAF -> DG -> réception.
// Usage : node t_v1.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8231;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique VIGIE Un de Franceville';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
}
const modalTxt = page => page.evaluate(() => (document.getElementById('modal') || {}).textContent || '');
const viewTxt = page => page.evaluate(() => (document.getElementById('view') || {}).textContent || '');
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Guy MOUNGUENGUI'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Carole IBINGA'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('daf', 'M. Gaston MAKAYA'); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE');
    CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'}); CPT.wAjouter('infirmier', 'Mme Rose ONDO');
    CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); CPT.wAjouter('pharma', 'M. Eric BEKALE'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LI = await login('Mme Rose ONDO'), LL = await login('Mme Annick ELLA'), LD = await login('M. Gaston MAKAYA'), LP = await login('M. Eric BEKALE');
  await A.waitForTimeout(2500);
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await C.setViewportSize({width:1400, height:1100}); await connecter(C, 'caisse', mdp('caisse'));
  const IN = await H.ordinateur(browser, 'infirmier', url); await connecter(IN, LI, mdp(LI));
  const M = await H.ordinateur(browser, 'medecin', url); await M.setViewportSize({width:1400, height:1200}); await connecter(M, LM, mdp(LM));
  const LB = await H.ordinateur(browser, 'labo', url); await LB.setViewportSize({width:1500, height:1100}); await connecter(LB, LL, mdp(LL));
  const PH = await H.ordinateur(browser, 'pharmacie', url); await PH.setViewportSize({width:1500, height:1100}); await connecter(PH, LP, mdp(LP));
  const DA = await H.ordinateur(browser, 'daf', url); await DA.setViewportSize({width:1500, height:1100}); await connecter(DA, LD, mdp(LD));
  const DG = await H.ordinateur(browser, 'dg', url); await DG.setViewportSize({width:1500, height:1100}); await connecter(DG, 'dg', mdp('dg'));

  // ---------- version et menus
  const ver = await A.evaluate(() => document.querySelector('.side .foot').textContent);
  ok('Version 1.1 affichée', /Version 1\.1/.test(ver));   // MODIFIE 1.1 SIH (avant : 1.0)
  ok('Pharmacie : menu « Gestion de stock »', await PH.evaluate(() => ROLES.pharma.menu.indexOf('stp') > -1 && document.getElementById('nav').textContent.includes('Gestion de stock')));
  ok('Laboratoire : menu « Réactifs et consommables »', await LB.evaluate(() => ROLES.examen.menu.indexOf('stl') > -1 && document.getElementById('nav').textContent.includes('Réactifs et consommables')));
  ok('DAF et DG : menu « Stocks et commandes »', await DA.evaluate(() => ROLES.daf.menu.indexOf('stk') > -1) && await DG.evaluate(() => ROLES.dg.menu.indexOf('stk') > -1));
  ok('Caisse : pages de stock refusées', await C.evaluate(() => { go('stp'); const a = VIEW; go('stk'); return a !== 'stp' && VIEW !== 'stk'; }));
  ok('Médecin : pages de stock refusées', await M.evaluate(() => { go('stl'); return VIEW !== 'stl'; }));

  /* =========================================================
     SCÉNARIO 1 : enrôlement avec personne en charge, avance sur facture
     ========================================================= */
  const fiche = await E.evaluate(() => { EN.fiche(); return ['en_pc_nom', 'en_pc_prenom', 'en_pc_tel', 'en_pc_mail', 'en_pc_fn'].every(i => !!document.getElementById(i)) && /Personne en charge/.test(document.getElementById('modal').textContent); });
  ok('Enrôlement : partie « Personne en charge » (nom, prénom, téléphone, e-mail, fonction) dans la fiche', fiche);
  const err1 = await E.evaluate(async lm => { document.querySelector('input[name="en_sexe"][value="01"]').checked = true; const v = (i, x) => document.getElementById(i).value = x;
    v('en_nom', 'Nguema'); v('en_prenom', 'Arthur'); v('en_naiss', '1975-06-02'); v('en_tel', '066112233'); EN.majMedecins(); document.getElementById('en_med').value = lm; EN.majCout();
    v('en_pc_prenom', 'Martine'); await EN.enregistrer(); const a = document.getElementById('en_err').textContent;
    v('en_pc_nom', 'Nguema'); v('en_pc_mail', 'pas-un-mail'); await EN.enregistrer(); return [a, document.getElementById('en_err').textContent]; }, LM);
  ok('Personne en charge : nom obligatoire si la partie est remplie, e-mail contrôlé (' + err1.join(' | ') + ')', /au moins son nom/.test(err1[0]) && /e-mail/.test(err1[1]));
  const pid = await E.evaluate(async () => { const avant = new Set(Object.keys(PP.ST.pts)); const v = (i, x) => document.getElementById(i).value = x;
    v('en_pc_mail', 'martine.nguema@exemple.ga'); v('en_pc_tel', '077445566'); v('en_pc_fn', 'Épouse, enseignante au lycée Léon-Mba'); await EN.enregistrer(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); });
  await E.waitForTimeout(800); await E.evaluate(() => closeM());
  const DID = await E.evaluate(id => PP.ST.pts[id].dossier, pid), VID = await E.evaluate(id => PP.ST.pts[id].venue, pid);
  const ch = await E.evaluate(d => S.dossiers[d].charge, DID);
  ok('Personne en charge enregistrée dans le dossier (' + JSON.stringify(ch) + ')', ch && ch.nom === 'NGUEMA' && ch.prenom === 'Martine' && ch.tel === '077445566' && ch.mail === 'martine.nguema@exemple.ga' && /enseignante/.test(ch.fn));
  await E.evaluate(d => EN.dossier(d), DID);
  ok('Dossier du patient : personne en charge affichée, bouton « Modifier »', /Personne en charge : NGUEMA Martine/.test(await modalTxt(E)) && /Modifier/.test(await modalTxt(E)));
  const mod = await E.evaluate(d => { EN.charge(d); document.getElementById('en_pc_tel').value = '074000111'; return EN.chargeOk(d) && S.dossiers[d].charge.tel; }, DID);
  ok('Enrôlement : personne en charge modifiable (téléphone 074000111)', mod === '074000111');
  await E.evaluate(() => closeM());
  // caisse : avance avant les prestations
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pid);
  await attendre(C, d => !!(S.dossiers[d] && S.dossiers[d].charge), DID);
  await C.evaluate(d => EN.dossier(d), DID);
  ok('Caisse : voit la personne en charge dans le dossier', /Personne en charge : NGUEMA Martine/.test(await modalTxt(C)));
  await C.evaluate(id => { closeM(); PP.ouvrir(id); }, pid); await C.waitForTimeout(200);
  ok('Caisse : bouton « Avance sur facture » sur la facture', /Avance sur facture/.test(await modalTxt(C)));
  const av = await C.evaluate(id => { CA.avance(id); const t = document.getElementById('modal').textContent; document.getElementById('ca_avm').value = '50000'; document.getElementById('ca_avmode').value = 'Mobile money'; const r = CA.avanceOk(id); return {t:/Montant de l'avance/.test(t), r:r && {total:r.total, avance:r.avance, mode:r.mode}, recu:document.getElementById('modal').textContent}; }, pid);
  ok('Avance de 50 000 F CFA encaissée (Mobile money), reçu « Avance sur facture »', av.t && av.r && av.r.total === 50000 && av.r.avance && av.r.mode === 'Mobile money' && /Avance sur facture/.test(av.recu));
  await C.evaluate(id => { closeM(); PP.ouvrir(id); }, pid); await C.waitForTimeout(200);
  const f1 = await modalTxt(C);
  ok('Facture : avance versée 50 000, solde 50 000, option « Déduire de l\'avance »', /Avance versée 50\s?000/.test(f1.replace(/\u202f|\u00a0/g, ' ')) && /Solde de l'avance 50\s?000/.test(f1.replace(/\u202f|\u00a0/g, ' ')) && await C.evaluate(() => !!document.querySelector('#ca_mode option[value="Avance du patient"]')));
  await C.evaluate(id => { document.getElementById('ca_mode').value = 'Avance du patient'; CA.encaisser(id); }, pid); await C.waitForTimeout(200);
  const st1 = await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); const l = v.lignes.find(x => x.k === 'consult'); const c = S.caisse; const j = new Date().toDateString(); return {etat:l.etat, mode:l.pay && l.pay.mode, solde:CA.soldeAvance(v), recu:document.getElementById('modal').textContent}; }, [DID, VID]);
  ok('Consultation (15 000) payée en « Déduire de l\'avance » : solde restant 35 000 (' + JSON.stringify({e:st1.etat, m:st1.mode, s:st1.solde}) + ')', st1.etat === 'paye' && st1.mode === 'Avance du patient' && st1.solde === 35000 && /déduit de l'avance/.test(st1.recu) && /Solde de l'avance après ce reçu/.test(st1.recu));
  const stats = await C.evaluate(() => { CA.cloture(); const t = document.getElementById('modal').textContent; closeM(); return t; });
  ok('Clôture : Mobile money 50 000 (l\'avance), la consultation n\'est pas comptée deux fois', /Mobile money50\s?000/.test(stats.replace(/\u202f|\u00a0/g, ' ').replace(/F CFA/g, '')) || /Mobile money\s*50\s?000/.test(stats.replace(/\u202f|\u00a0/g, ' ')));
  ok('Encaisser plus que le solde est refusé', await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); v.lignes.push({id:'ltest', k:'soin', svc:'Hospitalisation', lib:'Soin test', mt:40000, etat:'du'}); save(); PP.ouvrir(a[2]); document.querySelectorAll('input[name="ca_l"]').forEach(x => x.checked = x.value === 'ltest'); document.getElementById('ca_mode').value = 'Avance du patient'; CA.encaisser(a[2]); return v.lignes.find(x => x.id === 'ltest').etat === 'du'; }, [DID, VID, pid]));
  const pm = await C.evaluate(id => { PP.ouvrir(id); return document.getElementById('modal').textContent; }, pid);
  ok('Facture : « Paiement manquant : 5 000 » en rouge (40 000 dus, 35 000 d\'avance)', /Paiement manquant : 5\s?000/.test(pm.replace(/\u202f|\u00a0/g, ' ')) && await C.evaluate(() => !!document.querySelector('.ca-pm.ca-du')));
  ok('Annulation d\'une avance déjà utilisée refusée', await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); const n = v.avances[0].n; CA.annulAvanceOk(a[2], n, 'Erreur de saisie'); return !v.avances[0].annulDem; }, [DID, VID, pid]));
  await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); v.lignes = v.lignes.filter(x => x.id !== 'ltest'); save(); closeM(); PP.demander(a[2], DM.suiteMedecin(PP.ST.pts[a[2]])); }, [DID, VID, pid]); await C.waitForTimeout(2500);
  await attendre(DA, d => !!(S.dossiers[d] && S.dossiers[d].venues[0].avances), DID);
  await DA.evaluate(() => go('fin')); await DA.waitForTimeout(300);
  const fin = (await viewTxt(DA)).replace(/\u202f|\u00a0/g, ' ');
  ok('Page DAF « Caisse et recettes » : carte « Avances sur facture » (versé 50 000, utilisé 15 000, solde 35 000)', /Avances sur facture/.test(fin) && /50 000.*15 000.*35 000/.test(fin));

  /* =========================================================
     SCÉNARIO 2 : paramètres et examen clinique visibles du laboratoire ; réactifs décomptés
     ========================================================= */
  await attendre(IN, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'param', pid);
  await IN.evaluate(a => { DM.params(a[0], a[1]); const v = (k, x) => { document.getElementById('dm_p_' + k).value = x; }; v('temp', '39.2'); v('ta_s', '150'); v('ta_d', '95'); v('poids', '82'); v('glyc', '2.4'); DM.paramsOk(a[0], a[1]); closeM(); PP.demander(a[2], 'c:medecine-generale'); }, [DID, VID, pid]); await IN.waitForTimeout(2500);
  await attendre(M, a => PP.ST.pts[a[0]] && PP.ST.pts[a[0]].sal === 'c:medecine-generale' && ((S.dossiers[a[1]] || {}).venues || []).some(v => v.params && v.params.length), [pid, DID]);
  await M.evaluate(a => { window.print = () => {}; PP.prendre(a[2]); closeM(); DM.consult(a[0], a[1]); const v = (i, x) => document.getElementById(i).value = x; v('dm_c_motif', 'Fièvre depuis 3 jours'); v('dm_c_exam', 'Patient fébrile, polyurie, soif intense'); v('dm_c_diag', 'Suspicion de diabète décompensé'); DM.enregCs(a[0], a[1]); DM.fermer(a[0], a[1]); closeM(); PP.demander(a[2], 'x:labo'); }, [DID, VID, pid]); await M.waitForTimeout(400);
  const rcChamp = await M.evaluate(() => !!document.getElementById('pp_exrc'));
  ok('Médecin : champ « Renseignements cliniques pour le service » dans la demande d\'examen', rcChamp);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; document.getElementById('pp_exrc').value = 'Diabétique connu, à jeun depuis 8 h'; const c = document.getElementById('pp_excaisse'); if(c) c.checked = false; PP.examensOk(id, 'x:labo'); }, pid); await M.waitForTimeout(3000);
  // laboratoire : stock de réactifs
  await LB.evaluate(() => go('stl')); await LB.waitForTimeout(300);
  ok('Laboratoire : page « Réactifs et consommables » (liste des tarifs et du stock)', /Liste des tarifs et du stock/.test(await viewTxt(LB)));
  const arts = await LB.evaluate(() => { const fut = new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10), proche = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
    const a = SK.articleOk('', {nom:'Bandelettes glycémie', cat:'reactif', unite:'test', pa:150, pv:500, seuil:20, q0:30, lot0:'GL-24', per0:fut});
    const b = SK.articleOk('', {nom:'Tubes EDTA', cat:'conso', unite:'tube', pa:100, pv:0, seuil:50, q0:60, lot0:'', per0:''});
    const c = SK.articleOk('', {nom:'Réactif hémogramme', cat:'reactif', unite:'flacon', pa:12000, pv:0, seuil:2, q0:3, lot0:'HG-7', per0:proche});
    return {a:a && a.id, b:b && b.id, c:c && c.id, q:[SK.qteArt(a.id), SK.qteArt(b.id), SK.qteArt(c.id)]}; });
  ok('Laboratoire : 3 articles créés avec prix, seuil, lot et péremption (stocks ' + arts.q.join(', ') + ')', arts.a && arts.b && arts.c && arts.q.join() === '30,60,3');
  const vl = await viewTxt(LB);
  ok('Liste : catégories « Produits actifs (réactifs) » et « Consommables », valeur du stock', /Produits actifs \(réactifs\)/.test(vl) && /Consommables/.test(vl) && /Valeur du stock/.test(vl));
  await LB.evaluate(() => SK.onglet('per')); await LB.waitForTimeout(150);
  ok('Péremptions : lot HG-7 signalé (péremption dans 20 jours)', /HG-7/.test(await viewTxt(LB)) && /Dans 2\d j/.test(await viewTxt(LB)));
  await attendre(LB, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:labo', pid);
  await attendre(LB, d => { const v = S.dossiers[d] && S.dossiers[d].venues[0]; return v && (v.cs || []).length && (v.dem || []).some(x => x.rc); }, DID);   // dossier synchronisé (quelques secondes)
  await LB.evaluate(id => { closeM(); PP.ouvrir(id); }, pid); await LB.waitForTimeout(200);
  const carte = await modalTxt(LB);
  ok('Laboratoire : fiche du patient avec renseignements cliniques (paramètres, examen clinique, diagnostic)', /Renseignements cliniques/.test(carte) && /39,2/.test(carte) && /Patient fébrile, polyurie/.test(carte) && /Suspicion de diabète/.test(carte) && /Diabétique connu, à jeun/.test(carte));
  await LB.evaluate(id => DM.resultats(id), pid); await LB.waitForTimeout(200);
  const mres = await modalTxt(LB);
  ok('Saisie des résultats : renseignements cliniques et « Réactifs et consommables utilisés »', /Renseignements cliniques/.test(mres) && /Glycémie/.test(mres) && /Réactifs et consommables utilisés/.test(mres));
  ok('Laboratoire : paramètres en lecture seule (pas de saisie)', await LB.evaluate(a => { const d = DM.droits(a[0], a[1]); return d.clinique && !d.ecrireParams && !d.tout; }, [DID, VID]));
  await LB.evaluate(async a => { document.querySelector('.dm_rv').value = 'Glycémie à jeun 2,6 g/L'; await DM.resultatsOk(a[0], [], [{art:a[1], q:2}, {art:a[2], q:1}]); closeM(); }, [pid, arts.a, arts.b]); await LB.waitForTimeout(400);
  const q2 = await LB.evaluate(a => [SK.qteArt(a[0]), SK.qteArt(a[1])], [arts.a, arts.b]);
  ok('Réactifs décomptés du stock après l\'envoi des résultats (bandelettes 30→28, tubes 60→59)', q2.join() === '28,59');
  const trop = await LB.evaluate(async a => { DM.resultats(a[0]); const n = ((S.dossiers[a[2]].venues[0]) .res || []).length; await DM.resultatsOk(a[0], [], [{art:a[1], q:999}]); return n === (S.dossiers[a[2]].venues[0].res || []).length && /stock insuffisant/.test(document.getElementById('dm_rerr').textContent); }, [pid, arts.c, DID]);
  ok('Résultats bloqués si le stock de réactif est insuffisant', trop);
  const ano = await LB.evaluate(a => { closeM(); return SK.anomalieOk(a, {type:'casse', q:1, txt:'Flacon tombé et cassé'}); }, arts.c);
  ok('Laboratoire : anomalie « casse » signalée, stock 3→2', ano && ano.etat === 'ouverte' && await LB.evaluate(a => SK.qteArt(a), arts.c) === 2);
  await LB.evaluate(() => SK.onglet('conso')); await LB.waitForTimeout(150);
  ok('Consommation du jour : bandelettes 2 tests (coût d\'achat 300)', /Bandelettes glycémie2 test/.test((await viewTxt(LB)).replace(/\s+/g, ' ').replace(/ (\d)/g, '$1')) || /Bandelettes glycémie\s*2 test/.test(await viewTxt(LB)));

  /* =========================================================
     SCÉNARIO 3 : pharmacie – stock, péremption, anomalie, commande pharmacie → DAF → DG → réception
     ========================================================= */
  await PH.evaluate(() => go('stp')); await PH.waitForTimeout(300);
  ok('Pharmacie : page « Gestion de stock » (médicaments restant à payer affichés)', /Stock et tarifs/.test(await viewTxt(PH)) && /Médicaments restant à payer/.test(await viewTxt(PH)));
  const pa = await PH.evaluate(() => { const fut = new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10), passe = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10);
    const a = SK.articleOk('', {nom:'Paracétamol 500 mg', cat:'med', unite:'boîte', pa:400, pv:1000, seuil:20, q0:25, lot0:'PA-01', per0:fut});
    const b = SK.articleOk('', {nom:'Amoxicilline 1 g', cat:'med', unite:'boîte', pa:1800, pv:3500, seuil:10, q0:4, lot0:'AM-09', per0:passe});
    const c = SK.articleOk('', {nom:'Seringues 5 ml', cat:'conso', unite:'pièce', pa:50, pv:150, seuil:100, q0:300});
    return {a:a.id, b:b.id, c:c.id}; });
  const al = await PH.evaluate(b => { const e = SK.alerte(SK.DB().arts.find(x => x.id === b)); return {per:e.perimes.length, q:e.q, bas:e.bas}; }, pa.b);
  ok('Pharmacie : lot périmé détecté (Amoxicilline, lot AM-09)', al.per === 1 && al.bas);
  const so = await PH.evaluate(b => SK.sortieOk(b, {q:1, ty:'patient', motif:'Ordonnance test'}), pa.b);
  ok('Sortie refusée sur un lot périmé (stock non délivrable)', !so);
  await PH.evaluate(b => { SK.sansConfirm = true; const l = SK.DB().lots.find(x => x.art === b); SK.perime(l.id); }, pa.b);
  ok('Lot périmé retiré du stock (Amoxicilline 4→0, rupture)', await PH.evaluate(b => SK.qteArt(b) === 0 && SK.alerte(SK.DB().arts.find(x => x.id === b)).rupture, pa.b));
  const s2 = await PH.evaluate(a => SK.sortieOk(a, {q:8, ty:'patient', motif:'Patient NGUEMA'}), pa.a);
  ok('Délivrance au patient : Paracétamol 25→17 (sous le seuil de 20)', s2 && await PH.evaluate(a => SK.qteArt(a) === 17 && SK.alerte(SK.DB().arts.find(x => x.id === a)).bas, pa.a));
  const an2 = await PH.evaluate(c => SK.anomalieOk(c, {type:'ecart', q:20, txt:'Écart d\'inventaire : 20 seringues manquantes'}), pa.c);
  ok('Anomalie « écart d\'inventaire » : Seringues 300→280', an2 && await PH.evaluate(c => SK.qteArt(c) === 280, pa.c));
  await PH.evaluate(() => SK.onglet('conso')); await PH.waitForTimeout(150);
  const vc = await viewTxt(PH);
  ok('Consommation : jour, mois, année ; achats du mois', /Aujourd'hui/.test(vc) && /Ce mois-ci/.test(vc) && /Cette année/.test(vc) && /Achats entrés en stock ce mois-ci/.test(vc));
  // commande
  await PH.evaluate(() => { SK.onglet('liste'); SK.commande(); }); await PH.waitForTimeout(200);
  const pre = await PH.evaluate(() => Array.from(document.querySelectorAll('.sk_cq')).filter(e => +e.value > 0).length);
  ok('Nouvelle commande : articles en rupture ou sous le seuil pré-remplis (' + pre + ')', pre >= 2);
  const cmd = await PH.evaluate(a => { closeM(); return SK.commandeOk([{art:a.a, qte:40}, {art:a.b, qte:20}], 'Urgent : rupture d\'amoxicilline'); }, pa);
  ok('Commande envoyée à la DAF (total 52 000 = 40 × 400 + 20 × 1 800)', cmd && cmd.etat === 'daf' && cmd.total === 52000);
  ok('Pharmacie : ne peut pas valider sa propre commande', await PH.evaluate(id => { SK.decider(id, 'valider', 'ok'); return SK.DB().cmds.find(c => c.id === id).etat === 'daf'; }, cmd.id));
  await attendre(DA, id => !!(S.stock && S.stock.cmds.find(c => c.id === id)), cmd.id);
  await DA.evaluate(() => go('stk')); await DA.waitForTimeout(300);
  const vd = await viewTxt(DA);
  ok('DAF : page « Stocks et commandes » (Pharmacie, Laboratoire, commande à examiner)', /Pharmacie/.test(vd) && /Laboratoire/.test(vd) && /à traiter/.test(vd) && new RegExp(cmd.n).test(vd));
  ok('DAF : alertes visibles (ruptures, anomalies ouvertes)', /Anomalies ouvertes/.test(vd) && /Ruptures \/ sous le seuil/.test(vd));
  ok('DAF : ne peut pas valider à la place du DG', await DA.evaluate(id => { SK.decider(id, 'valider'); return SK.DB().cmds.find(c => c.id === id).etat === 'daf'; }, cmd.id));
  const t1 = await DA.evaluate(id => { SK.voirCmd(id); const t = document.getElementById('modal').textContent; SK.decider(id, 'transmettre', 'Budget disponible'); return {t, e:SK.DB().cmds.find(c => c.id === id).etat}; }, cmd.id);
  ok('DAF : bon de commande ouvert, transmis au DG', /Transmettre au DG/.test(t1.t) && t1.e === 'dg');
  await attendre(DG, id => (S.stock && S.stock.cmds.find(c => c.id === id) || {}).etat === 'dg', cmd.id);
  await DG.evaluate(() => go('stk')); await DG.waitForTimeout(300);
  ok('DG : commande à valider affichée', /attendent votre validation/.test(await viewTxt(DG)));
  const t2 = await DG.evaluate(id => { SK.voirCmd(id); const t = document.getElementById('modal').textContent; SK.decider(id, 'valider', 'Accord'); return {t, e:SK.DB().cmds.find(c => c.id === id).etat}; }, cmd.id);
  ok('DG : commande validée (avis de la DAF visible dans l\'historique)', /Budget disponible/.test(t2.t) && t2.e === 'validee');
  await attendre(PH, id => (S.stock.cmds.find(c => c.id === id) || {}).etat === 'validee', cmd.id);
  const fut2 = new Date(Date.now() + 500 * 864e5).toISOString().slice(0, 10);
  const sansPer = await PH.evaluate(id => !SK.receptionOk(id, [{qte:40, lot:'PA-02', per:''}, {qte:20, lot:'AM-10', per:''}]), cmd.id);
  ok('Réception : date de péremption obligatoire pour les médicaments', sansPer);
  const rec = await PH.evaluate(a => SK.receptionOk(a[0], [{qte:40, lot:'PA-02', per:a[1]}, {qte:20, lot:'AM-10', per:a[1]}]), [cmd.id, fut2]);
  ok('Réception : stock Paracétamol 17→57, Amoxicilline 0→20, commande « Reçue »', rec && rec.etat === 'recue' && await PH.evaluate(a => SK.qteArt(a.a) === 57 && SK.qteArt(a.b) === 20, pa));
  await DG.evaluate(() => { closeM(); SK.onglet('cmd'); }); await attendre(DG, id => (S.stock.cmds.find(c => c.id === id) || {}).etat === 'recue', cmd.id);
  const bg = await DG.evaluate(() => { const b = SK.bilan('pharma'); return {achats:b.achatsM, val:b.valeur}; });
  ok('DG : achats reçus ce mois et valeur du stock pharmacie à jour (' + JSON.stringify(bg) + ')', bg.achats >= 52000 && bg.val > 0);
  const fau = await DA.evaluate(() => { const c = SK.commandeOk && (() => { try{ return SK.commandeOk([{art:'x', qte:1}]); }catch(e){ return 'err'; } })(); return c; });
  ok('DAF : ne peut pas créer de commande de service', !fau);

  // ---------- sécurité et erreurs
  const errs = [];
  for(const [n, p] of [['enrolement', E], ['caisse', C], ['labo', LB], ['pharmacie', PH], ['daf', DA], ['dg', DG], ['medecin', M]]){ const e = p.erreurs || []; if(e.length) errs.push(n + ': ' + e.join(' | ').slice(0, 200)); }
  ok('Aucune erreur JavaScript (' + errs.join(' ; ') + ')', !errs.length);
  await browser.close(); srv.close();
  console.log(log.join('\n'));
  const ko = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - ko) + '/' + log.length + ' contrôles réussis');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.log(log.join('\n')); console.error(e); process.exit(2); });
