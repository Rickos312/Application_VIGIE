// AJOUTE (0.9.9, 16/12/2026) : dossiers patients archivés (médecin, DAF, responsable de facturation), module de facturation
// (manquants, impayés, compilation, signature du DAF, envoi, impression), rendez-vous depuis le dossier (archives.js, rdv.js).
// Usage : node t_facturation.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8199;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique de la Facturation de Lambaréné';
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
  ok('Grand compte Administration : sous-compte « Responsable de facturation »', await A.evaluate(() => CPT.ARBO.find(g => g.g === 'adm').sous.some(x => x.k === 'facturation' && x.role === 'facturation')));
  await A.evaluate(() => { closeM(); CPT.wAjouter('daf', 'M. Gaston MAKAYA'); CPT.wAjouter('facturation', 'Mme Nadège KOUMBA'); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE');
    CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'}); CPT.wAjouter('medecin', 'Dr Paul NZE', {spec:'Cardiologie', grade:'Généraliste'});
    CPT.wAjouter('infirmier', 'Mme Rose ONDO'); CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LP = await login('Dr Paul NZE'), LI = await login('Mme Rose ONDO'), LL = await login('Mme Annick ELLA'), LF = await login('Mme Nadège KOUMBA'), LD = await login('M. Gaston MAKAYA');
  ok('Compte du responsable de facturation créé (rôle facturation)', await A.evaluate(l => (S.comptes.find(c => c.login === l) || {}).role === 'facturation', LF));
  await A.waitForTimeout(2500);
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  const IN = await H.ordinateur(browser, 'infirmier', url); await connecter(IN, LI, mdp(LI));
  const M = await H.ordinateur(browser, 'medecin', url); await M.setViewportSize({width:1400, height:1200}); await connecter(M, LM, mdp(LM));
  const P2 = await H.ordinateur(browser, 'medecin2', url); await connecter(P2, LP, mdp(LP));
  const LB = await H.ordinateur(browser, 'labo', url); await connecter(LB, LL, mdp(LL));
  const FA = await H.ordinateur(browser, 'facturation', url); await FA.setViewportSize({width:1500, height:1100}); await connecter(FA, LF, mdp(LF));
  const DA = await H.ordinateur(browser, 'daf', url); await DA.setViewportSize({width:1500, height:1100}); await connecter(DA, LD, mdp(LD));

  // ---------- menus
  ok('Responsable de facturation : menus « Facturation » (page d\'arrivée) et « Dossiers patients »', await FA.evaluate(() => ROLES.facturation.menu[0] === 'fac' && ROLES.facturation.menu.indexOf('dpat') > -1 && VIEW === 'fac'));
  ok('DAF : menus « Caisse et recettes », « Facturation », « Dossiers patients »', await DA.evaluate(() => ['fin', 'fac', 'dpat'].every(k => ROLES.daf.menu.indexOf(k) > -1)));
  ok('Médecin : menu « Dossiers patients », pas « Facturation »', await M.evaluate(() => ROLES.medecin.menu.indexOf('dpat') > -1 && ROLES.medecin.menu.indexOf('fac') < 0));
  ok('Infirmier, enrôlement, médecin : menu « Rendez-vous »', await IN.evaluate(() => ROLES.infirmier.menu.indexOf('rdv') > -1) && await E.evaluate(() => ROLES.enrolement.menu.indexOf('rdv') > -1) && await M.evaluate(() => ROLES.medecin.menu.indexOf('rdv') > -1));
  ok('Caisse : ni « Facturation » ni « Dossiers patients » (page refusée)', await C.evaluate(() => { go('fac'); const a = VIEW; go('dpat'); return a !== 'fac' && VIEW !== 'dpat'; }));

  // ---------- parcours complet : enrôlement (CNAMGS), caisse, paramètres, consultation, ordonnance, prise de sang, résultat
  const pid = await E.evaluate(async lm => { const avant = new Set(Object.keys(PP.ST.pts)); EN.fiche(); document.querySelector('input[name="en_sexe"][value="02"]').checked = true; const v = (i, x) => document.getElementById(i).value = x;
    v('en_nom', 'Mba Ondo'); v('en_prenom', 'Clarisse'); v('en_naiss', '1988-03-12'); v('en_tel', '077000000'); EN.majMedecins(); document.getElementById('en_med').value = lm; EN.majCout(); await EN.enregistrer(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); }, LM);
  await E.waitForTimeout(800); await E.evaluate(() => closeM());
  const DID = await E.evaluate(id => PP.ST.pts[id].dossier, pid), VID = await E.evaluate(id => PP.ST.pts[id].venue, pid);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pid);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, pid); await C.waitForTimeout(3000);
  await attendre(IN, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'param', pid); await attendre(IN, d => !!S.dossiers[d], DID);
  // rendez-vous depuis la fiche du patient (infirmière)
  await IN.evaluate(id => PP.ouvrir(id), pid); await IN.waitForTimeout(150);
  ok('Infirmière : bouton « Donner un rendez-vous » dans la fiche du patient', /Donner un rendez-vous/.test(await modalTxt(IN)));
  const rvI = await IN.evaluate(a => { closeM(); RV.planningOk(a[1], {jours:[0, 1, 2, 3, 4, 5, 6], debut:'08:00', fin:'12:00', pas:20}); RV.pour(a[0], a[1]); const h = document.getElementById('rv_ph'); const n = h ? h.options.length : 0; const r = RV.pourOk(a[0]); return {n, r:r && {med:r.med, did:r.did, heure:r.heure}}; }, [DID, LP]);
  ok('Infirmière : rendez-vous pris pour la patiente chez le Dr NZE (créneaux libres proposés : ' + rvI.n + ')', rvI.n === 12 && rvI.r && rvI.r.med === LP && rvI.r.did === DID && rvI.r.heure === '08:00');
  await IN.evaluate(a => { DM.params(a[0], a[1]); const v = (k, x) => { document.getElementById('dm_p_' + k).value = x; }; v('temp', '38.6'); v('ta_s', '128'); v('ta_d', '82'); DM.paramsOk(a[0], a[1]); closeM(); PP.demander(a[2], 'c:medecine-generale'); }, [DID, VID, pid]); await IN.waitForTimeout(3000);
  await attendre(M, a => PP.ST.pts[a[0]] && PP.ST.pts[a[0]].sal === 'c:medecine-generale' && ((S.dossiers[a[1]] || {}).venues || []).some(v => v.params && v.params.length), [pid, DID]);
  await M.evaluate(a => { window.print = () => {}; PP.prendre(a[2]); closeM(); DM.consult(a[0], a[1]); const v = (i, x) => document.getElementById(i).value = x; v('dm_c_motif', 'Fièvre et céphalées'); v('dm_c_diag', 'Paludisme simple'); v('dm_c_cim', 'B54'); DM.enregCs(a[0], a[1]); DM.aller(a[0], a[1], 'ordonnance');
    const q = s => document.querySelectorAll(s); q('.dm_om')[0].value = 'Artéméther-luméfantrine 80/480'; q('.dm_op')[0].value = '1 comprimé matin et soir'; q('.dm_od')[0].value = '3 jours'; DM.ordonnanceOk(a[0], a[1]); closeM(); DM.fermer(a[0], a[1]); PP.demander(a[2], 'x:labo'); }, [DID, VID, pid]); await M.waitForTimeout(200);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, pid); await M.waitForTimeout(3000);
  await attendre(C, id => { const v = PP.ST.pts[id] && EN.venueDe(PP.ST.pts[id]); return PP.ST.pts[id].sal === 'caisse' && v && v.lignes.some(l => l.k === 'exam'); }, pid);
  // SUPPRIME 0.9.9 : await C.evaluate(id => { const l = EN.venueDe(PP.ST.pts[id]).lignes.find(x => x.k === 'exam'); PP.ouvrir(id); CA.tarif(id, l.id, 'avec'); document.get …
  await C.evaluate(id => { PP.ouvrir(id); CA.assuranceOk(id, ['cnamgs'], ['']); PP.ouvrir(id); document.getElementById('ca_mode').value = 'Mobile money'; CA.encaisser(id); closeM(); PP.demander(id, 'x:labo'); }, pid); await C.waitForTimeout(3000);   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS), sans n° CNAMGS
  await attendre(LB, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:labo', pid);
  await LB.evaluate(async id => { PP.ouvrir(id); DM.resultats(id); document.querySelector('.dm_rv').value = 'Goutte épaisse positive : P. falciparum'; document.getElementById('dm_rcr').value = 'Paludisme à P. falciparum.'; await DM.resultatsOk(id, []); closeM(); PP.demander(id, 'c:medecine-generale'); }, pid); await LB.waitForTimeout(3000);
  await attendre(M, a => (((S.dossiers[a[0]] || {}).venues || []).find(v => v.id === a[1]) || {}).res, [DID, VID]);

  // ---------- facturation : venue en cours, manquants détectés (n° CNAMGS absent alors que le tarif CNAMGS a été choisi)
  await attendre(FA, a => ((((S.dossiers[a[0]] || {}).venues || []).find(v => v.id === a[1]) || {}).lignes || []).some(l => l.k === 'exam' && l.etat === 'paye'), [DID, VID]);
  const mt = await FA.evaluate(a => AR.montants(S.dossiers[a[0]].venues.find(v => v.id === a[1])), [DID, VID]);
  // SUPPRIME 0.9.9 : ok('Montants : total 25 000 (consultation 15 000 + prise de sang 10 000), payé 20 000, CNAMGS 5 000, reste 0 (' + JSON.stringify(mt) + ')', mt.total = …
  ok('Montants : total 20 000 (consultation 15 000 payée avant + prise de sang au tarif CNAMGS 5 000), payé 16 000, CNAMGS 4 000 (80 %), reste 0 (' + JSON.stringify(mt) + ')', mt.total === 20000 && mt.paye === 16000 && mt.cnamgs === 4000 && mt.reste === 0);   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS), sans n° CNAMGS
  const mq = await FA.evaluate(a => AR.manquants(a[0], a[1]), [DID, VID]);
  ok('Manquants détectés : n° CNAMGS absent, médicaments non chiffrés (' + mq.join(' | ') + ')', mq.some(x => /N° CNAMGS absent/.test(x)) && mq.some(x => /non chiffrés/.test(x)) && !mq.some(x => /Résultat d'examen absent/.test(x)));
  await FA.evaluate(() => go('fac')); await FA.waitForTimeout(300);
  const vf = await viewTxt(FA);
  ok('Page Facturation : tableau de bord (total, encaissé, impayés, CNAMGS, assurances) et la patiente', /Total des prestations/.test(vf) && /À réclamer à la CNAMGS/.test(vf) && /MBA ONDO Clarisse/.test(vf) && /Avec manquants \(1\)/.test(vf));
  await FA.evaluate(() => AR.filtre('imp')); await FA.waitForTimeout(150);
  ok('Filtre « Impayés » : aucun dossier (tout est payé)', /Aucun dossier/.test(await viewTxt(FA)));
  await FA.evaluate(() => { AR.filtre('tous'); AR.chercher('q', 'clarisse'); }); await FA.waitForTimeout(150);
  ok('Recherche par prénom', /MBA ONDO Clarisse/.test(await viewTxt(FA)));
  await FA.evaluate(a => AR.facture(a[0], a[1]), [DID, VID]); await FA.waitForTimeout(150);
  const tf = await modalTxt(FA);
  ok('Dossier de facturation : actes, facture (tarif avec CNAMGS), reçus, manquants', /Actes réalisés/.test(tf) && /Prise de sang/.test(tf) && /avec CNAMGS/.test(tf) && /Reçu n°/.test(tf) && /N° CNAMGS absent/.test(tf));
  ok('SÉCURITÉ : pas de contenu clinique dans le dossier de facturation (diagnostic, résultat)', !/Paludisme/.test(tf) && !/falciparum/.test(tf));
  ok('Responsable de facturation : pas de bouton « Signer »', await FA.evaluate(() => !document.querySelector('#modal button[onclick^="AR.signer"]')));
  // manquant noté à la main, puis réglé
  const m1 = await FA.evaluate(a => AR.manquantOk(a[0], a[1], 'Bon de prise en charge CNAMGS'), [DID, VID]);
  ok('Manquant noté à la main', !!m1 && /Bon de prise en charge/.test(await modalTxt(FA)));
  // compiler : avertissement des manquants, puis compilation quand même
  const c0 = await FA.evaluate(a => AR.compiler(a[0], a[1]), [DID, VID]);
  ok('Compilation : avertissement des manquants (3)', c0 === false && /3 manquant\(s\)/.test(await modalTxt(FA)));
  await FA.evaluate(a => AR.regler(a[0], a[1], a[2]), [DID, VID, m1.id]);
  const c1 = await FA.evaluate(a => AR.compiler(a[0], a[1], true), [DID, VID]);
  ok('Dossier compilé (état « Compilé, à signer »)', c1 === true && await FA.evaluate(a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).fac.etat === 'compile', [DID, VID]));
  ok('Le responsable de facturation ne peut pas signer', await FA.evaluate(a => { AR.signerOk(a[0], a[1]); return S.dossiers[a[0]].venues.find(v => v.id === a[1]).fac.etat === 'compile'; }, [DID, VID]));

  // ---------- DAF : signature, envoi, impression
  await attendre(DA, a => ((((S.dossiers[a[0]] || {}).venues || []).find(v => v.id === a[1]) || {}).fac || {}).etat === 'compile', [DID, VID]);
  await DA.evaluate(a => { go('fac'); AR.filtre('compile'); }, [DID, VID]); await DA.waitForTimeout(150);
  ok('DAF : le dossier apparaît dans « À signer »', /MBA ONDO Clarisse/.test(await viewTxt(DA)));
  await DA.evaluate(a => AR.facture(a[0], a[1]), [DID, VID]); await DA.waitForTimeout(150);
  ok('DAF : bouton « Signer »', await DA.evaluate(() => !!document.querySelector('#modal button[onclick^="AR.signer"]')));
  const sg = await DA.evaluate(a => AR.signerOk(a[0], a[1]), [DID, VID]);
  ok('DAF : dossier signé (nom, date, empreinte de contrôle)', !!sg && sg.nom === 'M. Gaston MAKAYA' && /^[0-9A-F]{14}$/.test(sg.emp) && /Signé électroniquement/.test(await modalTxt(DA)));
  const env = await DA.evaluate(a => AR.envoyerOk(a[0], a[1], ['CNAMGS', 'Médecin traitant : Dr Sylvie MINTSA'], 'Courrier'), [DID, VID]);
  ok('DAF : envoi à la CNAMGS (courrier) et au médecin traitant (messagerie SIH)', !!env && env.length === 2 && env[0].mode === 'Courrier' && env[1].mode === 'Messagerie SIH' && await DA.evaluate(a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).fac.etat === 'envoye', [DID, VID]));   // MODIFIE 1.0 SIH (avant : Messagerie VIGIE)
  ok('Impression du dossier de facturation (signature imprimée)', await DA.evaluate(() => { let h = ''; const i0 = EN.imprimer; EN.imprimer = x => { h = x; }; document.querySelector('#modal button[onclick*="ar_fac"]').click(); EN.imprimer = i0; return /DOSSIER DE FACTURATION/.test(h) && /Signé électroniquement/.test(h); }));
  // facture modifiée après la signature : signalée
  ok('Facture modifiée après la signature : signalée, nouvelle compilation demandée', await DA.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); v.lignes.push({id:'lt', k:'soin', lib:'Soin infirmier', svc:'Hospitalisation', mt:5000, ts:5000, ta:3000, tarif:'sans', etat:'du'}); const c = AR.classe(a[0], a[1]); AR.facture(a[0], a[1]); const t = document.getElementById('modal').textContent; v.lignes.pop(); return c.mod && c.imp && /a changé depuis la signature/.test(t); }, [DID, VID]));
  ok('Journal : compilation, signature et envoi', await DA.evaluate(() => S.journal.some(j => /^Facturation : dossier signé/.test(j.txt)) && S.journal.some(j => /^Facturation : dossier de .* envoyé à CNAMGS/.test(j.txt))));
  ok('Ouvertures du dossier tracées (facturation)', await DA.evaluate(d => (S.dossiers[d].acces || []).some(a => a.quoi === 'facturation' && a.nom === 'M. Gaston MAKAYA'), DID));
  ok('DAF : page Messages affichée avec les messages automatiques de la facturation (niveau « info »)', await DA.evaluate(async () => { const v0 = VIEW; let ok = true; try{ VIEW = 'msg'; render(); await new Promise(r => setTimeout(r, 2500)); ok = /Nadège KOUMBA/.test(document.getElementById('view').innerText); }catch(e){ ok = false; } VIEW = v0; render(); return ok; }));   // AJOUTE 0.9.9 : défaut trouvé sur la démo (NIV['info'] inconnu, patches_099.py)

  // ---------- dossiers patients : DAF (administratif et facturation) et médecin (médical complet)
  await DA.evaluate(() => { closeM(); go('dpat'); }); await DA.waitForTimeout(150);
  ok('DAF : « Dossiers patients » liste la patiente', /MBA ONDO Clarisse/.test(await viewTxt(DA)));
  await DA.evaluate(d => AR.dossier(d), DID); await DA.waitForTimeout(150);
  const td = await modalTxt(DA);
  ok('DAF : dossier patient avec la facturation, sans le contenu médical', /administratif et facturation/.test(td) && /Actes réalisés/.test(td) && /Facture/.test(td) && !/Paludisme/.test(td) && !/38,6|38\.6/.test(td));
  await attendre(M, a => ((((S.dossiers[a[0]] || {}).venues || []).find(v => v.id === a[1]) || {}).fac || {}).etat === 'envoye', [DID, VID]);
  await M.evaluate(() => { closeM(); go('dpat'); }); await M.waitForTimeout(150);
  ok('Médecin : « Dossiers patients » liste sa patiente', /MBA ONDO Clarisse/.test(await viewTxt(M)));
  await M.evaluate(d => AR.dossier(d), DID); await M.waitForTimeout(150);
  const tm = await modalTxt(M);
  ok('Médecin : dossier complet (paramètres, consultation, diagnostic CIM-10, résultat du labo, ordonnance)', /médical complet/.test(tm) && /Paramètres/.test(tm) && /Paludisme simple/.test(tm) && /CIM-10 B54/.test(tm) && /falciparum/.test(tm) && /Artéméther/.test(tm));
  ok('Médecin : boutons « Imprimer le dossier » et « Donner un rendez-vous »', /Imprimer le dossier/.test(tm) && /Donner un rendez-vous/.test(tm));
  const rvM = await M.evaluate(d => { RV.pour(d); const sel = document.getElementById('rv_pmed'); const meds = [...sel.options].map(o => o.value); const r = RV.pourOk(d); return {meds, r:r && {med:r.med, did:r.did}}; }, DID);
  ok('Médecin : rendez-vous donné dans son propre planning seulement', rvM.meds.length === 1 && rvM.meds[0] === LM && rvM.r && rvM.r.med === LM && rvM.r.did === DID);
  ok('Dossier médical : boutons « Dossier patient archivé » et « Donner un rendez-vous »', await M.evaluate(a => { closeM(); DM.consult(a[0], a[1]); const ok = !!document.querySelector('#modal button[onclick^="AR.dossier"]') && !!document.querySelector('#modal button[onclick^="RV.pour"]'); closeM(); return ok; }, [DID, VID]));
  ok('SÉCURITÉ : un autre médecin (Dr NZE) n\'a pas ce dossier', await P2.evaluate(d => { AR.dossier(d); const t = (document.getElementById('modal') || {}).textContent || ''; return !AR.peutLire(d) && !/Paludisme/.test(t) && !AR.mesDossiers().length; }, DID));
  ok('SÉCURITÉ : la caisse et le labo n\'ouvrent ni dossier archivé ni dossier de facturation', await C.evaluate(a => { AR.dossier(a[0]); AR.facture(a[0], a[1]); const t = (document.getElementById('modal') || {}).textContent || ''; return !/DOSSIER/.test(t); }, [DID, VID]) && await LB.evaluate(d => !AR.peutLire(d), DID));
  ok('SÉCURITÉ : seul le DAF signe et envoie (le médecin non)', await M.evaluate(a => !AR.signerOk(a[0], a[1]) && !AR.envoyerOk(a[0], a[1], ['CNAMGS'], 'Courrier'), [DID, VID]));
  // sortie : la venue est archivée
  await M.evaluate(id => PP.demander(id, 'sortie'), pid); await M.waitForTimeout(3000);
  await attendre(DA, a => !!(((S.dossiers[a[0]] || {}).venues || []).find(v => v.id === a[1]) || {}).fin, [DID, VID]);
  await DA.evaluate(() => { closeM(); go('dpat'); }); await DA.waitForTimeout(150);
  ok('Après la sortie : dossier « Archivé »', /Archivé/.test(await viewTxt(DA)));
  ok('Rendez-vous de la patiente : 2 (infirmière, médecin)', await M.evaluate(d => S.rdv.filter(r => r.did === d && r.etat === 'prevu').length === 2, DID));

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, IN.erreurs, M.erreurs, P2.erreurs, LB.erreurs, FA.erreurs, DA.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
