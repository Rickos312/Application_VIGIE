// VIGIE 0.9.8 étape 2 : dossier médical — prise des paramètres (infirmier, avant le médecin), consultation structurée,
// antécédents, dictaphone (audio joint au dossier), ordonnance avec en-tête pré-rempli et N° d'Ordre, résultats du laboratoire
// (compte rendu, fichier 2 Mo au plus, pas de DICOM) envoyés au médecin prescripteur, pharmacie, droits d'accès
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8171;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Centre Hospitalier Universitaire de Libreville';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
  await page.evaluate(() => { window.__print = ''; window.print = () => { window.__print = document.getElementById('printzone').innerHTML; }; });
}
const shot = async (page, n) => { if(process.env.CAPTURES) await page.screenshot({path:process.env.CAPTURES + '/dm_' + n + '.png'}); };
const modalTxt = page => page.evaluate(() => (document.getElementById('modal') || {}).textContent || '');
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const micro = await H.chromium.launch({args:['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']});   // micro simulé pour le dictaphone
  const A = await H.ordinateur(browser, 'admin', url);
  // ---------- hôpital, comptes (médecin avec N° d'Ordre, infirmier, laboratoire, pharmacie)
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste', ordre:'GAB-1234'});
    CPT.wAjouter('medecin', 'Pr Alain NZE', {spec:'Cardiologie', grade:'Professeur'}); CPT.wAjouter('infirmier', 'Mme Rose ONDO'); CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); CPT.wAjouter('pharma', 'M. Joël BIYOGHE'); wEtape(1); });
  ok('Création : champ N° d\'Ordre sur la ligne du médecin', await A.evaluate(() => { CPT.wGrand('pp'); return !!document.querySelector('#cpt_w input[aria-label="N° d\'Ordre des médecins"]'); }));
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = async nom => A.evaluate(n => S.comptes.find(c => c.nom === n).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LP = await login('Pr Alain NZE'), LI = await login('Mme Rose ONDO'), LL = await login('Mme Annick ELLA'), LPh = await login('M. Joël BIYOGHE');
  ok('N° d\'Ordre enregistré sur le compte du médecin', await A.evaluate(l => S.comptes.find(c => c.login === l).ordre === 'GAB-1234', LM));
  ok('Case « Prise des paramètres » dans le parcours, après la caisse', await A.evaluate(() => { const L = PP.I.salles().map(s => s.id); return L.indexOf('param') === L.indexOf('caisse') + 1; }));
  await A.evaluate(() => { go('equipe'); CPT.sous('medecin'); }); await A.waitForTimeout(200);
  ok('Page Comptes : bouton N° d\'Ordre des médecins', await A.evaluate(() => /N° d'Ordre : GAB-1234/.test(document.getElementById('view').textContent) && /N° d'Ordre à saisir/.test(document.getElementById('view').textContent)));
  await A.evaluate(l => { CPT.ordre(l); document.getElementById('cpt_ord').value = 'GAB-0042'; CPT.ordreOk(l); }, LP);
  ok('N° d\'Ordre ajouté après coup par l\'administrateur', await A.evaluate(l => S.comptes.find(c => c.login === l).ordre === 'GAB-0042', LP));
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(400);
  await A.evaluate(() => { document.querySelector('.ca_ex[data-n="Prise de sang"]').value = '8000'; CA.enregTarifs(); });
  await A.waitForTimeout(3000);

  // ---------- enrôlement puis caisse
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  await E.evaluate(l => { EN.fiche(); document.querySelector('input[name="en_sexe"][value="01"]').checked = true; document.getElementById('en_nom').value = 'Nguema'; document.getElementById('en_prenom').value = 'Paul'; document.getElementById('en_naiss').value = '1997-03-08';
    document.getElementById('en_med').value = l; EN.majCout(); EN.enregistrer(); }, LM);
  await E.waitForTimeout(1500);
  const DID = await E.evaluate(() => Object.keys(S.dossiers)[0]), pid = await E.evaluate(() => Object.values(PP.ST.pts).find(p => p.dossier)?.id);
  ok('Enregistrement : patient envoyé aussitôt à la caisse', await E.evaluate(id => PP.ST.pts[id].sal === 'caisse', pid)); await E.evaluate(() => closeM()); await E.waitForTimeout(3500);
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse', pid);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.ouvrir(id); }, pid); await C.waitForTimeout(300);
  ok('Caisse : « Envoyer vers Prise des paramètres » (un infirmier existe, paramètres pas pris)', /Envoyer vers Prise des paramètres/.test(await modalTxt(C)));
  await C.evaluate(id => { closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, pid); await C.waitForTimeout(300);
  ok('Patient dans la salle des paramètres', await C.evaluate(id => PP.ST.pts[id].sal === 'param', pid));
  ok('Caisse : aucun contenu médical dans la fiche du patient', await C.evaluate(id => { PP.ouvrir(id); const t = document.getElementById('modal').textContent; closeM(); return !/Dossier médical|Paramètres :|Allergies/.test(t); }, pid));
  ok('Caisse : dossier médical refusé', await C.evaluate(a => { closeM(); DM.consult(a[0], a[1]); return !document.getElementById('modal') && DM.droits(a[0], a[1]).aucun; }, [DID, await C.evaluate(id => PP.ST.pts[id].venue, pid)]));
  await C.waitForTimeout(3000);
  const VID = await C.evaluate(id => PP.ST.pts[id].venue, pid);

  // ---------- infirmier : paramètres
  const IN = await H.ordinateur(browser, 'infirmier', url); await connecter(IN, LI, mdp(LI));
  await attendre(IN, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'param', pid);
  await IN.evaluate(id => PP.ouvrir(id), pid); await IN.waitForTimeout(200);
  const ti = await modalTxt(IN);
  ok('Infirmier : « Prendre les paramètres », nom du patient visible, pas de n° CNAMGS', /Prendre les paramètres/.test(ti) && /NGUEMA Paul/.test(ti) && !/CNAMGS 0/.test(ti));
  await IN.evaluate(a => { DM.params(a[0], a[1]); document.getElementById('dm_p_temp').value = '55'; DM.paramsOk(a[0], a[1]); }, [DID, VID]);
  await shot(IN, '1_parametres');
  ok('Valeur impossible refusée (température 55 °C)', /impossible/.test(await IN.evaluate(() => document.getElementById('dm_perr').textContent)));
  await IN.evaluate(a => { const v = (k, x) => { document.getElementById('dm_p_' + k).value = x; }; v('temp', '38.6'); v('ta_s', '150'); v('ta_d', '95'); v('fc', '96'); v('spo2', '97'); v('poids', '72'); v('taille', '175'); document.getElementById('dm_p_obs').value = 'Fièvre depuis 3 jours'; DM.paramsOk(a[0], a[1]); }, [DID, VID]);
  await IN.waitForTimeout(300);
  await shot(IN, '2_fiche_infirmier');
  const pr = await IN.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); return v.params && v.params[0]; }, [DID, VID]);
  ok('Paramètres enregistrés dans le dossier (38,6 °C, 72 kg, par l\'infirmier)', pr && pr.temp === 38.6 && pr.poids === 72 && pr.par === 'Mme Rose ONDO');
  const ti2 = await modalTxt(IN);
  ok('Fiche : IMC calculé, fièvre signalée, « Envoyer vers Consultation Médecine générale »', /IMC 23,5/.test(ti2) && /Envoyer vers Consultation Médecine générale/.test(ti2) && await IN.evaluate(() => !!document.querySelector('#modal .dm-hs')));
  await IN.evaluate(id => { closeM(); PP.demander(id, 'c:medecine-generale'); }, pid); await IN.waitForTimeout(300);
  ok('Patient envoyé au médecin, jeton « Paramètres pris »', await IN.evaluate(id => PP.ST.pts[id].sal === 'c:medecine-generale', pid));
  await IN.waitForTimeout(3000);

  // ---------- médecin : consultation, antécédents, dictaphone, ordonnance, examen
  const M = await H.ordinateur(micro, 'medecin', url); await connecter(M, LM, mdp(LM));
  await attendre(M, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'c:medecine-generale', pid);
  ok('Médecin : jeton « Paramètres pris »', await M.evaluate(() => /Paramètres pris/.test(document.querySelector('.pp-salle.mine').textContent)));
  await M.evaluate(id => { PP.prendre(id); PP.ouvrir(id); }, pid); await M.waitForTimeout(200);
  ok('Médecin : bouton « Dossier médical » et paramètres dans la fiche', /Dossier médical/.test(await modalTxt(M)) && /38,6 °C/.test(await modalTxt(M)));
  await M.evaluate(a => DM.consult(a[0], a[1]), [DID, VID]); await M.waitForTimeout(200);
  const tc = await modalTxt(M);
  ok('Dossier médical : synthèse (paramètres, venues) et consultation structurée', /Consultation du/.test(tc) && /Motif de consultation/.test(tc) && /Histoire de la maladie/.test(tc) && /Examen clinique/.test(tc) && /Code CIM-10/.test(tc) && /Conduite à tenir/.test(tc) && /38,6/.test(tc) && /Première venue/.test(tc));
  await shot(M, '3_dossier_medical');
  ok('Dossier médical : fenêtre large', await M.evaluate(() => document.getElementById('modal').classList.contains('dm-l')));
  await M.evaluate(a => { document.getElementById('dm_c_motif').value = 'Fièvre et toux'; document.getElementById('dm_c_diag').value = 'Pneumopathie aiguë'; document.getElementById('dm_c_cim').value = 'j18.9'; DM.aller(a[0], a[1], 'atcd'); }, [DID, VID]);
  await M.waitForTimeout(200);
  ok('Saisie gardée en ouvrant les antécédents', await M.evaluate(a => { const c = S.dossiers[a[0]].venues.find(x => x.id === a[1]).cs[0]; return c.motif === 'Fièvre et toux' && c.cim === 'J18.9'; }, [DID, VID]));
  await M.evaluate(a => { document.getElementById('dm_t_all').value = 'Pénicilline (urticaire)'; document.getElementById('dm_t_med').value = 'Asthme'; DM.atcdOk(a[0], a[1]); }, [DID, VID]); await M.waitForTimeout(200);
  ok('Antécédents et allergies dans le dossier (affichés en rouge)', await M.evaluate(() => /Allergies : Pénicilline/.test(document.querySelector('#modal .dm-alb').textContent)) && /Asthme/.test(await modalTxt(M)));
  ok('Pas d\'antécédents gynéco-obstétricaux pour un homme', await M.evaluate(a => { DM.atcd(a[0], a[1]); const r = !document.getElementById('dm_t_gyn'); DM.consult(a[0], a[1]); return r; }, [DID, VID]));
  // dictaphone avec le micro simulé
  await M.evaluate(a => DM.aller(a[0], a[1], 'dicter'), [DID, VID]); await M.waitForTimeout(200);
  await M.evaluate(a => DM.recBasculer(a[0], a[1]), [DID, VID]); await M.waitForTimeout(2600);
  await shot(M, '8_dictaphone');
  ok('Dictaphone : enregistrement en cours (minuteur)', await M.evaluate(() => /Enregistrement en cours/.test(document.getElementById('dm_rs').textContent) && document.getElementById('dm_rt').textContent !== '00:00'));
  await M.evaluate(a => DM.recBasculer(a[0], a[1]), [DID, VID]); await M.waitForTimeout(800);
  ok('Dictaphone : dictée terminée, écoute avant de joindre', await M.evaluate(() => !!document.querySelector('#dm_rz audio') && !!document.getElementById('dm_rok')));
  await M.evaluate(() => { document.getElementById('dm_rti').value = 'Observation'; DM.recJoindre(); }); await M.waitForTimeout(1200);
  const au = await M.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); return v.audios || []; }, [DID, VID]);
  ok('Dictée jointe au dossier (' + (au[0] ? au[0].dur + ' s, ' + au[0].taille + ' octets, ' + au[0].type : 'aucune') + ')', au.length === 1 && au[0].dur >= 2 && au[0].taille > 0 && au[0].titre === 'Observation' && au[0].envoye === true);
  ok('Audio enregistré en ligne (documents --fic--), aucun service extérieur', [...H.STORE.keys()].some(k => k.includes('--fic--') && k.includes(au[0] && au[0].fid)));
  ok('Dossier médical : dictée listée avec « Écouter »', /Observation/.test(await modalTxt(M)) && /Écouter/.test(await modalTxt(M)));
  await M.evaluate(() => DM.ecouter(document.querySelector('[onclick^="DM.ecouter"]').getAttribute('onclick').match(/'([^']+)'/)[1], 'dm_a0')); await M.waitForTimeout(600);
  ok('Écoute de la dictée', await M.evaluate(() => !!document.querySelector('#dm_a0 audio')));
  // ordonnance
  await M.evaluate(a => DM.aller(a[0], a[1], 'ordonnance'), [DID, VID]); await M.waitForTimeout(200);
  const to = await modalTxt(M);
  ok('Ordonnance : en-tête pré-rempli (hôpital, service, médecin, N° d\'Ordre, patient, âge, poids, allergies)', to.includes(HOP) && /Consultation Médecine générale/.test(to) && /Dr Sylvie MINTSA/.test(to) && /N° d'Ordre : GAB-1234/.test(to) && /NGUEMA Paul/.test(to) && /72 kg/.test(to) && /Allergies : Pénicilline/.test(to) && /ORDONNANCE/.test(to));
  await shot(M, '4_ordonnance');
  await M.evaluate(a => { DM.ordonnanceOk(a[0], a[1]); }, [DID, VID]);
  ok('Ordonnance vide refusée', /au moins un médicament/.test(await M.evaluate(() => document.getElementById('dm_oerr').textContent)));
  await M.evaluate(a => { const q = s => document.querySelectorAll(s); q('.dm_om')[0].value = 'Azithromycine 500 mg'; q('.dm_op')[0].value = '1 comprimé par jour'; q('.dm_od')[0].value = '3 jours'; q('.dm_oq')[0].value = '3';
    q('.dm_om')[1].value = 'Paracétamol 1 g'; q('.dm_op')[1].value = '1 comprimé toutes les 8 h si fièvre'; q('.dm_oq')[1].value = '8'; document.getElementById('dm_on').value = 'Non substituable'; DM.ordonnanceOk(a[0], a[1]); }, [DID, VID]);
  await M.waitForTimeout(300);
  const imp = await M.evaluate(() => window.__print);
  ok('Ordonnance imprimée : n°, lignes, mentions, signature', /Ordonnance n° \d{6}-\d{3}-/.test(imp) && /Azithromycine 500 mg/.test(imp) && /pendant 3 jours/.test(imp) && /Non substituable/.test(imp) && /Signature et cachet du médecin/.test(imp) && /GAB-1234/.test(imp));
  if(process.env.CAPTURES){ const pg = await micro.newPage(); await pg.setContent('<!doctype html><meta charset=utf-8><body style="margin:0;width:794px">' + imp + '</body>'); await pg.screenshot({path:process.env.CAPTURES + '/dm_5_ordonnance_imprimee.png', fullPage:true}); await pg.close(); }
  ok('Ordonnance enregistrée dans le dossier', await M.evaluate(a => S.dossiers[a[0]].venues.find(x => x.id === a[1]).ords.length === 1, [DID, VID]));
  await M.evaluate(a => DM.fermer(a[0], a[1]), [DID, VID]);
  // examen
  await M.evaluate(id => PP.demander(id, 'x:labo'), pid); await M.waitForTimeout(200);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, pid); await M.waitForTimeout(400);
  ok('Examen demandé noté dans le dossier (prescripteur)', await M.evaluate(a => { const d = S.dossiers[a[0]].venues.find(x => x.id === a[1]).dem; return d && d[0].svc === 'x:labo' && d[0].ex[0] === 'Prise de sang' && d[0].parLogin === a[2]; }, [DID, VID, LM]));
  await M.waitForTimeout(3000);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse', pid);
  await C.evaluate(id => { PP.ouvrir(id); CA.encaisser(id); closeM(); PP.demander(id, 'x:labo'); }, pid); await C.waitForTimeout(3000);

  // ---------- laboratoire : résultats
  const L = await H.ordinateur(browser, 'labo', url); await connecter(L, LL, mdp(LL));
  await attendre(L, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:labo', pid);
  await L.evaluate(id => PP.ouvrir(id), pid); await L.waitForTimeout(200);
  const tl = await modalTxt(L);
  // SUPPRIME 1.0 : ok('Laboratoire : « Saisir les résultats », nom visible, ni consultation ni allergies', … && !/Pneumopathie|Pénicilline/.test(tl));
  ok('Laboratoire : « Saisir les résultats », nom visible, renseignements cliniques en lecture seule (allergies, examen clinique)', /Saisir les résultats/.test(tl) && /NGUEMA Paul/.test(tl) && /Renseignements cliniques/.test(tl) && /Pénicilline/.test(tl) && !/Prendre les paramètres|Dossier médical/.test(tl));   // MODIFIE 1.0 : demande d'Eric (18/12/2026) : le laboratoire voit les paramètres et l'examen clinique pour ajuster ses réactifs
  await L.evaluate(id => DM.resultats(id), pid); await L.waitForTimeout(200);
  await shot(L, '6_resultats_labo');
  ok('Résultats : destinataire = médecin prescripteur', /Dr Sylvie MINTSA/.test(await modalTxt(L)));
  await L.evaluate(id => { document.querySelector('.dm_rv').value = 'Hémoglobine 12,5 g/dL ; GB 14 000/mm3'; document.getElementById('dm_rcr').value = 'Hyperleucocytose à polynucléaires.'; DM.resultatsOk(id, [new File([new Uint8Array(2.2 * 1024 * 1024)], 'gros.pdf', {type:'application/pdf'})]); }, pid);
  await L.waitForTimeout(200);
  ok('Fichier de plus de 2 Mo refusé', /dépasse 2 Mo/.test(await L.evaluate(() => document.getElementById('dm_rerr').textContent)));
  await L.evaluate(id => DM.resultatsOk(id, [new File(['x'], 'irm.dcm', {type:'application/dicom'})]), pid); await L.waitForTimeout(100);
  ok('Fichier DICOM refusé', /DICOM/.test(await L.evaluate(() => document.getElementById('dm_rerr').textContent)));
  await L.evaluate(id => { const pdf = new File(['%PDF-1.4 compte rendu VIGIE'], 'nfs.pdf', {type:'application/pdf'}); DM.resultatsOk(id, [pdf]); }, pid); await L.waitForTimeout(1200);
  const rs = await L.evaluate(a => (S.dossiers[a[0]].venues.find(x => x.id === a[1]).res || [])[0], [DID, VID]);
  ok('Résultats enregistrés : valeur, compte rendu, fichier, pour le prescripteur', rs && /12,5/.test(rs.vals['Prise de sang']) && /Hyperleucocytose/.test(rs.cr) && rs.fics.length === 1 && rs.pour === LM);
  await L.waitForTimeout(1000);
  ok('Message automatique au médecin : « Résultats disponibles »', [...H.STORE.keys()].some(k => /--conv--/.test(k) && JSON.stringify(H.STORE.get(k).data).includes('Résultats disponibles')));
  await L.evaluate(id => { closeM(); PP.demander(id, 'c:medecine-generale'); }, pid); await L.waitForTimeout(3000);

  // ---------- médecin : résultats reçus
  await attendre(M, a => (S.dossiers[a[0]].venues.find(x => x.id === a[1]).res || []).length === 1, [DID, VID]);
  await M.evaluate(() => { closeM(); render(); }); await M.waitForTimeout(300);
  ok('Médecin : encadré « Résultats reçus (1) » et jeton « Résultats »', await M.evaluate(() => /Résultats reçus \(1\)/.test(document.getElementById('view').textContent)));
  await M.evaluate(a => DM.consult(a[0], a[1]), [DID, VID]); await M.waitForTimeout(200);
  await shot(M, '7_dossier_resultats');
  const tm = await modalTxt(M);
  ok('Dossier médical : résultats, compte rendu, fichier, marqués lus', /Hémoglobine 12,5/.test(tm) && /Hyperleucocytose/.test(tm) && /nfs\.pdf/.test(tm) && await M.evaluate(a => !!S.dossiers[a[0]].venues.find(x => x.id === a[1]).res[0].lu, [DID, VID]));
  ok('Fichier du laboratoire lu depuis un autre poste (en ligne)', await M.evaluate(async f => { const u = await DM.lireFic(f); return !!u && atob(u.split(',')[1]).includes('compte rendu VIGIE'); }, rs.fics[0].fid));
  ok('Accès au dossier médical tracé', await M.evaluate(a => (S.dossiers[a[0]].acces || []).some(x => x.login === a[1] && x.quoi === 'consultation'), [DID, LM]));
  await M.evaluate(a => DM.fermer(a[0], a[1]), [DID, VID]);
  await M.evaluate(id => PP.demander(id, 'pharma'), pid); await M.waitForTimeout(3000);

  // ---------- pharmacie : chiffrage pré-rempli par l'ordonnance
  const PH = await H.ordinateur(browser, 'pharma', url); await connecter(PH, LPh, mdp(LPh));
  await attendre(PH, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'pharma', pid);
  await PH.evaluate(id => CA.chiffrer(id), pid); await PH.waitForTimeout(200);
  ok('Pharmacie : ordonnance, allergies et lignes pré-remplies', await PH.evaluate(() => { const n = document.querySelectorAll('.ca_mn'), q = document.querySelectorAll('.ca_mq'); return n[0].value === 'Azithromycine 500 mg' && q[0].value === '3' && n[1].value === 'Paracétamol 1 g' && /Allergies : Pénicilline/.test(document.getElementById('modal').textContent); }));
  ok('Pharmacie : pas de consultation ni de diagnostic', await PH.evaluate(a => { DM.consult(a[0], a[1]); return !/Pneumopathie/.test((document.getElementById('modal') || {}).textContent || ''); }, [DID, VID]));
  ok('Administrateur : aucun droit sur le dossier médical', await A.evaluate(a => DM.droits(a[0], a[1]).aucun, [DID, VID]));

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, IN.erreurs, M.erreurs, L.erreurs, PH.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(x => x.startsWith('OK')).length;
  console.log('\n' + n + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); await micro.close(); srv.close();
  process.exit(n === log.length ? 0 : 1);
})().catch(e => { console.error(e); console.log(log.join('\n')); process.exit(1); });
