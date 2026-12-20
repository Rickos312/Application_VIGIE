// AJOUTE 1.0 (20/12/2026) : kinésithérapeute et psychologue dans le parcours du patient (src/reeduc.js).
//  Scénario 1 : médecin -> prescription de kinésithérapie (zone, séances) -> caisse -> kinésithérapeute :
//               lecture du dossier, bilan initial envoyé au médecin, séances, bilan de fin.
//  Scénario 2 : accès direct au psychologue (caisse), CNAMGS à 80 %, entretien initial, risque suicidaire
//               obligatoire et alerte urgente, notes confidentielles, synthèse au médecin.
//  Scénario 3 : séance au lit d'un patient hospitalisé ; pages DG / DAF ; sécurité.
// Usage : node t_kp.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8241;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique VIGIE Kine Psy de Lambarene';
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
const espaces = t => t.replace(/\u202f|\u00a0/g, ' ');
async function espion(page){ await page.evaluate(() => { window.__msgs = []; const o = VG.envoyerAuto; VG.envoyerAuto = (l, t, n) => { window.__msgs.push({l:l, t:t, n:n}); return o(l, t, n); }; }); }
async function enroler(E, nom, prenom, sexe, naiss, lm){
  return E.evaluate(async a => { EN.fiche(); const avant = new Set(Object.keys(PP.ST.pts)); document.querySelector('input[name="en_sexe"][value="' + a[3] + '"]').checked = true; const v = (i, x) => document.getElementById(i).value = x;
    v('en_nom', a[0]); v('en_prenom', a[1]); v('en_naiss', a[2]); v('en_tel', '066' + Math.floor(100000 + Math.random() * 899999)); EN.majMedecins(); document.getElementById('en_med').value = a[4]; EN.majCout();
    await EN.enregistrer(); closeM(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); }, [nom, prenom, naiss, sexe, lm]);
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Guy MOUNGUENGUI'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Carole IBINGA'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  const arbo = await A.evaluate(() => { const g = CPT.ARBO.find(x => x.g === 'pp'); return g.sous.filter(x => x.k === 'kine' || x.k === 'psy').map(x => x.role + ':' + x.login + ':' + x.fn); });
  ok('Comptes : « Kinésithérapeute » et « Psychologue » dans le grand compte Parcours du patient (' + arbo.join(', ') + ')', arbo.length === 2 && /kine:kine:Masseur-kinésithérapeute/.test(arbo[0]) && /psy:psy:Psychologue clinicien/.test(arbo[1]));
  await A.evaluate(() => { closeM(); CPT.wAjouter('daf', 'M. Gaston MAKAYA'); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE');
    CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'}); CPT.wAjouter('hospit', 'Mme Rose ONDO');
    CPT.wAjouter('kine', 'M. Kevin MBA'); CPT.wAjouter('psy', 'Mme Laure NDONG'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LK = await login('M. Kevin MBA'), LY = await login('Mme Laure NDONG'), LD = await login('M. Gaston MAKAYA'), LH = await login('Mme Rose ONDO');
  const rk = await A.evaluate(a => a.map(l => { const c = S.comptes.find(x => x.login === l); const p = (S.personnel || []).find(x => x.id === c.pid) || {}; return c.role + '|' + (p.fonction || p.fn || '') + '|' + CPT.posteDe(c); }), [LK, LY]);
  ok('Comptes créés : rôles kine et psy, poste affiché (' + rk.join(' ; ') + ')', /^kine\|/.test(rk[0]) && /^psy\|/.test(rk[1]) && /Kinésithérapeute/.test(rk[0]) && /Psychologue/.test(rk[1]));
  await A.waitForTimeout(2500);
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await C.setViewportSize({width:1400, height:1100}); await connecter(C, 'caisse', mdp('caisse'));
  const M = await H.ordinateur(browser, 'medecin', url); await M.setViewportSize({width:1400, height:1200}); await connecter(M, LM, mdp(LM));
  const K = await H.ordinateur(browser, 'kine', url); await K.setViewportSize({width:1400, height:1200}); await connecter(K, LK, mdp(LK));
  const Y = await H.ordinateur(browser, 'psy', url); await Y.setViewportSize({width:1400, height:1200}); await connecter(Y, LY, mdp(LY));
  const HO = await H.ordinateur(browser, 'hospit', url); await connecter(HO, LH, mdp(LH));
  const DA = await H.ordinateur(browser, 'daf', url); await DA.setViewportSize({width:1500, height:1100}); await connecter(DA, LD, mdp(LD));
  const DG = await H.ordinateur(browser, 'dg', url); await DG.setViewportSize({width:1500, height:1100}); await connecter(DG, 'dg', mdp('dg'));

  // ---------- menus, salles, tarifs
  ok('Kinésithérapeute : menus Parcours patient, Kinésithérapie, Rendez-vous', await K.evaluate(() => ['parc', 'kin', 'rdv'].every(k => ROLES.kine.menu.indexOf(k) > -1) && document.getElementById('nav').textContent.includes('Kinésithérapie')));
  ok('Psychologue : menus Parcours patient, Psychologie, Rendez-vous', await Y.evaluate(() => ['parc', 'psyp', 'rdv'].every(k => ROLES.psy.menu.indexOf(k) > -1) && document.getElementById('nav').textContent.includes('Psychologie')));
  ok('DG et DAF : menu « Kinésithérapie et psychologie »', await DG.evaluate(() => ROLES.dg.menu.indexOf('kps') > -1) && await DA.evaluate(() => ROLES.daf.menu.indexOf('kps') > -1));
  ok('Caisse et médecin : pages Kinésithérapie / Psychologie refusées', await C.evaluate(() => { go('kin'); const a = VIEW; go('psyp'); return a !== 'kin' && VIEW !== 'psyp'; }) && await M.evaluate(() => { go('kps'); return VIEW !== 'kps'; }));
  ok('Kinésithérapeute : page Psychologie refusée (et inversement)', await K.evaluate(() => { go('psyp'); return VIEW !== 'psyp'; }) && await Y.evaluate(() => { go('kin'); return VIEW !== 'kin'; }));
  const sal = await K.evaluate(() => ({s:PP.I.salles().filter(s => s.id === 'x:kine' || s.id === 'x:psy').map(s => s.nom + ':' + s.ex.length), mes:PP.I.mesSalles()}));
  ok('Parcours : salles « Kinésithérapie » et « Psychologie » ; le kinésithérapeute tient la sienne (' + JSON.stringify(sal) + ')', sal.s.length === 2 && JSON.stringify(sal.mes) === '["x:kine"]');
  ok('Psychologue : tient la salle Psychologie', await Y.evaluate(() => JSON.stringify(PP.I.mesSalles()) === '["x:psy"]'));
  const tar = await A.evaluate(() => ['Bilan initial de kinésithérapie', 'Séance de kinésithérapie', 'Séance de kinésithérapie au lit ou à domicile', 'Première consultation psychologique', 'Séance de suivi psychologique', 'Séance de famille ou de couple', 'Bilan psychologique (tests)'].map(x => { const t = CA.tarifsExamen(x); return t.sans + '/' + t.avec; }));
  ok('Tarifs proposés (sans / avec CNAMGS) : ' + tar.join(', '), tar.join(',') === '15000/10000,10000/7000,15000/10000,25000/17000,20000/13000,30000/20000,40000/27000');   // MODIFIE 1.0 : tarifs psy conventionnés (avant : 25000/25000,20000/20000,30000/30000,40000/40000)
  await A.evaluate(() => go('parc')); await A.waitForTimeout(300); await A.evaluate(() => PP.vue('org')); await A.waitForTimeout(300);
  const org = await viewTxt(A);
  ok('Organisation : cases Kinésithérapie / Psychologie et tarifs des actes', await A.evaluate(() => !!document.getElementById('pp_kine') && !!document.getElementById('pp_psy') && !!document.querySelector('.ca_ex[data-n="Séance de kinésithérapie"]')) && /Rééducation et santé mentale/.test(org));

  /* =========================================================
     SCÉNARIO 1 : prescription de kinésithérapie
     ========================================================= */
  const p1 = await enroler(E, 'Mboumba', 'Jean', '01', '1980-03-15', LM);
  await E.waitForTimeout(800);
  const D1 = await E.evaluate(id => PP.ST.pts[id].dossier, p1), V1 = await E.evaluate(id => PP.ST.pts[id].venue, p1);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), p1);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, p1); await C.waitForTimeout(2500);
  await attendre(M, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'c:medecine-generale' && !!EN.venueDe(PP.ST.pts[id]), p1);
  await M.evaluate(a => { window.print = () => {}; PP.prendre(a[2]); closeM(); DM.consult(a[0], a[1]); const v = (i, x) => document.getElementById(i).value = x; v('dm_c_motif', 'Douleur du genou droit après une chute'); v('dm_c_exam', 'Genou gonflé, flexion limitée'); v('dm_c_diag', 'Entorse du ligament latéral interne du genou droit'); DM.enregCs(a[0], a[1]); DM.fermer(a[0], a[1]); closeM(); PP.demander(a[2], 'x:kine'); }, [D1, V1, p1]); await M.waitForTimeout(400);
  const fen = await M.evaluate(() => ({t:document.getElementById('modal').textContent, z:!!document.getElementById('pp_kpz'), n:!!document.getElementById('pp_kpn'), ex:[...document.querySelectorAll('input[name="pp_ex"]')].map(x => x.value)}));
  ok('Médecin : fenêtre « Prescription de kinésithérapie » avec zone, nombre de séances et les 3 actes', /Prescription de kinésithérapie/.test(fen.t) && fen.z && fen.n && fen.ex.length === 3 && /Envoyer au kinésithérapeute/.test(fen.t));
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Bilan initial de kinésithérapie"]').checked = true; document.getElementById('pp_kpz').value = 'Genou droit, entorse'; document.getElementById('pp_kpn').value = '8'; document.getElementById('pp_exrc').value = 'Pas d\'appui complet avant 10 jours'; PP.examensOk(id, 'x:kine'); }, p1); await M.waitForTimeout(2500);
  const dem = await M.evaluate(a => (S.dossiers[a[0]].venues.find(v => v.id === a[1]).dem || []).find(x => x.svc === 'x:kine'), [D1, V1]);
  ok('Prescription notée dans le dossier (zone, 8 séances, renseignements) : ' + JSON.stringify(dem && dem.kp), dem && dem.kp && dem.kp.zone === 'Genou droit, entorse' && dem.kp.nb === 8 && /appui/.test(dem.rc));
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), p1);
  await attendre(C, a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).lignes.some(l => l.svc === 'Kinésithérapie'), [D1, V1]);
  const lk = await C.evaluate(a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).lignes.filter(l => l.svc === 'Kinésithérapie').map(l => l.lib + ':' + l.mt + ':' + l.etat), [D1, V1]);
  ok('Caisse : ligne « Bilan initial de kinésithérapie » 15 000 F à payer, service Kinésithérapie (' + lk.join(', ') + ')', lk.length === 1 && /Bilan initial de kinésithérapie:15000:du/.test(lk[0]));
  await espion(C);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, 'x:kine'); }, p1); await C.waitForTimeout(2500);
  const prev = await C.evaluate(lk => window.__msgs.filter(m => m.l.indexOf(lk) > -1).map(m => m.t), LK);
  ok('Le kinésithérapeute est prévenu du paiement (' + (prev[0] || '').slice(0, 80) + '…)', prev.length === 1 && /Bilan initial de kinésithérapie/.test(prev[0]));
  await attendre(K, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:kine' && !!EN.venueDe(PP.ST.pts[id]), p1);
  await attendre(K, a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).lignes.some(l => l.svc === 'Kinésithérapie' && l.etat === 'paye'), [D1, V1]);
  await K.evaluate(id => { PP.prendre(id); PP.ouvrir(id); }, p1); await K.waitForTimeout(300);
  const fk = await modalTxt(K);
  ok('Kinésithérapeute : fiche du patient avec renseignements du médecin (diagnostic, prescription, 8 séances) et paiement « Payé »', /Entorse du ligament latéral interne/.test(fk) && /Genou droit, entorse/.test(fk) && /8 séances prescrites/.test(fk) && /Dossier de kinésithérapie/.test(fk) && /Payé/.test(fk));
  ok('Kinésithérapeute : ne voit ni l\'examen clinique complet ni l\'ordonnance du médecin (lecture limitée)', !/Genou gonflé, flexion limitée/.test(fk));
  await K.evaluate(d => KP.dossier(d), D1); await K.waitForTimeout(200);
  ok('Dossier de kinésithérapie : boutons Bilan initial, Nouvelle séance, Bilan de fin', /Bilan initial/.test(await modalTxt(K)) && /Nouvelle séance/.test(await modalTxt(K)) && /Bilan de fin/.test(await modalTxt(K)));
  const errZ = await K.evaluate(d => { KP.bilan(d); document.getElementById('kp_zone').value = ''; KP.bilanOk(d); return document.getElementById('kp_err').textContent; }, D1);
  ok('Bilan initial : zone obligatoire (' + errZ + ')', /zone/.test(errZ));
  await K.evaluate(d => { KP.bilan(d); const v = (i, x) => document.getElementById(i).value = x; v('kp_eva', '7'); v('kp_force', '3'); v('kp_mob', 'Flexion 80° (normale 140°)'); v('kp_marche', 'Autonome avec aide technique (canne, béquilles, déambulateur)'); v('kp_obj', 'Marcher sans béquilles en 4 semaines'); v('kp_freq', '2 séances par semaine');
    document.querySelector('input[name="kp_tech"][value="Renforcement musculaire"]').checked = true; document.querySelector('input[name="kp_tech"][value="Rééducation à la marche"]').checked = true; KP.bilanOk(d); }, D1); await K.waitForTimeout(400);
  const bil = await K.evaluate(a => { const d = S.dossiers[a[0]]; const r = (d.venues.find(v => v.id === a[1]).res || []).find(x => x.svc === 'x:kine'); return {b:d.kine.bilans[0], r:r && {pour:r.pour, ex:r.ex, z:r.vals['Zone traitée']}}; }, [D1, V1]);
  ok('Bilan initial enregistré (douleur 7/10, force 3/5, 8 séances, 2 techniques) et envoyé au médecin prescripteur (' + JSON.stringify(bil.r) + ')', bil.b && bil.b.eva === 7 && bil.b.force === '3' && bil.b.plan.nb === 8 && bil.b.plan.tech.length === 2 && bil.r && bil.r.pour === LM && /Genou droit/.test(bil.r.z));
  await K.evaluate(d => { KP.seance(d); const t = document.getElementById('modal').textContent; window.__t = t; document.getElementById('kp_e0').value = '6'; document.getElementById('kp_e1').value = '4'; document.getElementById('kp_obs').value = 'Bonne tolérance'; KP.seanceOk(d); }, D1); await K.waitForTimeout(300);
  const se = await K.evaluate(d => ({t:window.__t, s:S.dossiers[d].kine.seances[0]}), D1);
  ok('Séance n° 1 / 8 : techniques du plan pré-cochées, douleur 6 → 4', /Séance n° 1 \/ 8/.test(se.t) && se.s && se.s.n === 1 && se.s.tech.length === 2 && se.s.eva0 === 6 && se.s.eva1 === 4);
  await K.evaluate(d => { KP.fin(d); document.getElementById('kp_res').value = 'Objectifs atteints'; document.getElementById('kp_eva').value = '1'; document.getElementById('kp_cr').value = 'Marche sans béquilles, flexion 130°'; KP.finOk(d); }, D1); await K.waitForTimeout(300);
  const fn = await K.evaluate(a => { const d = S.dossiers[a[0]]; return {f:d.kine.fins.length, r:(d.venues.find(v => v.id === a[1]).res || []).filter(x => x.svc === 'x:kine').map(x => x.ex[0])}; }, [D1, V1]);
  ok('Bilan de fin enregistré et envoyé au médecin (' + fn.r.join(' + ') + ')', fn.f === 1 && fn.r.length === 2 && fn.r[1] === 'Bilan de fin de kinésithérapie');
  await attendre(M, d => (S.dossiers[d].venues[0].res || []).filter(x => x.svc === 'x:kine').length === 2, D1);
  const rm = await M.evaluate(() => DM.resultatsNonLus().map(x => x.r.svcNom + ' : ' + x.r.ex.join(', ')));
  ok('Médecin : bilans de kinésithérapie dans « Résultats reçus » (' + rm.join(' ; ') + ')', rm.filter(x => /^Kinésithérapie/.test(x)).length === 2);
  await M.evaluate(a => DM.consult(a[0], a[1]), [D1, V1]); await M.waitForTimeout(200);
  ok('Médecin : bilans de kinésithérapie lisibles dans le dossier médical', /Bilan initial de kinésithérapie/.test(await modalTxt(M)) && /Marcher sans béquilles/.test(await modalTxt(M)));
  await M.evaluate(a => { DM.fermer(a[0], a[1]); closeM(); }, [D1, V1]);
  await K.evaluate(() => { closeM(); go('kin'); }); await K.waitForTimeout(300);
  const pk = await viewTxt(K);
  ok('Page « Kinésithérapie » : patient suivi, 1 / 8 séances', /Mes patients en kinésithérapie/.test(pk) && /MBOUMBA Jean/.test(pk) && /1 \/ 8/.test(pk));

  /* =========================================================
     SCÉNARIO 2 : accès direct au psychologue, CNAMGS 80 %
     ========================================================= */
  const p2 = await enroler(E, 'Nzamba', 'Clarisse', '02', '1992-11-04', LM);
  await E.waitForTimeout(800);
  const D2 = await E.evaluate(id => PP.ST.pts[id].dossier, p2), V2 = await E.evaluate(id => PP.ST.pts[id].venue, p2);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), p2);
  await C.evaluate(id => { CA.assuranceOk(id, 'cnamgs', '1234567'); closeM(); PP.demander(id, 'x:psy'); }, p2); await C.waitForTimeout(300);
  const fy = await modalTxt(C);
  ok('Caisse (accès direct) : fenêtre « Orientation vers le psychologue » avec les 4 actes', /Orientation vers le psychologue/.test(fy) && await C.evaluate(() => document.querySelectorAll('input[name="pp_ex"]').length === 4));
  await C.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Première consultation psychologique"]').checked = true; PP.examensOk(id, 'x:psy'); }, p2); await C.waitForTimeout(2500);
  const lp = await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); CA.assurVenue(v); const l = v.lignes.find(x => x.svc === 'Psychologie'); return l && {mt0:l.mt0, partC:l.partC, mt:l.mt}; }, [D2, V2]);
  ok('Psychologie avec CNAMGS 80 % : tarif conventionné 17 000 → CNAMGS 13 600, patient 3 400 (' + JSON.stringify(lp) + ')', lp && lp.partC === 13600 && lp.mt === 3400);   // MODIFIE 1.0 : tarif conventionné (avant : 25 000 → 20 000 / 5 000)
  await attendre(Y, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:psy' && !!EN.venueDe(PP.ST.pts[id]), p2);
  await attendre(Y, a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).lignes.some(l => l.svc === 'Psychologie'), [D2, V2]);
  await Y.evaluate(id => { PP.prendre(id); PP.ouvrir(id); }, p2); await Y.waitForTimeout(300);
  const fp = await modalTxt(Y);
  ok('Psychologue : fiche avec « Venu directement », paiement « Non payé », bouton « Dossier psychologique »', /Venu directement/.test(fp) && /Non payé/.test(fp) && /Dossier psychologique/.test(fp));
  await espion(Y);
  const errR = await Y.evaluate(d => { KP.entretien(d); document.getElementById('kp_motif').value = 'Anxiété, insomnie depuis un deuil'; KP.entretienOk(d); return document.getElementById('kp_err').textContent; }, D2);
  ok('Entretien initial : risque suicidaire obligatoire (' + errR + ')', /risque suicidaire/.test(errR));
  await Y.evaluate(d => { const v = (i, x) => document.getElementById(i).value = x; v('kp_som', 'Insomnie sévère'); v('kp_hum', 'Triste'); v('kp_phq', '19'); v('kp_gad', '30'); v('kp_notes', 'NOTE-SECRETE-PSY : conflit familial'); document.querySelector('input[name="kp_risque"][value="eleve"]').checked = true; KP.entretienOk(d); }, D2); await Y.waitForTimeout(400);
  const ent = await Y.evaluate(a => ({e:S.dossiers[a[0]].psy.entretiens[0], m:window.__msgs.filter(m => m.n === 'urgent' && m.l.indexOf(a[1]) > -1).map(m => m.t)}), [D2, LM]);
  ok('Entretien enregistré (PHQ-9 19, GAD-7 borné à 21, risque élevé)', ent.e && ent.e.phq === 19 && ent.e.gad === 21 && ent.e.risque === 'eleve');
  ok('Risque élevé : alerte URGENTE envoyée au médecin (' + (ent.m[0] || '').slice(0, 70) + '…)', ent.m.length === 1 && /risque suicidaire ÉLEVÉ/.test(ent.m[0]));
  await Y.evaluate(d => { KP.seance(d); document.getElementById('kp_theme').value = 'Gestion du sommeil'; document.getElementById('kp_notes').value = 'NOTE-SECRETE-SEANCE'; document.getElementById('kp_ri').value = 'moyen'; KP.seanceOk(d); }, D2); await Y.waitForTimeout(300);
  ok('Dossier psychologique : le psychologue lit ses notes, risque réévalué « Moyen »', /NOTE-SECRETE-SEANCE/.test(await modalTxt(Y)) && /Risque suicidaire : Moyen/.test(await modalTxt(Y)));
  await Y.evaluate(d => { KP.synthese(d); document.getElementById('kp_syn').value = 'Syndrome anxio-dépressif réactionnel ; suivi hebdomadaire.'; document.getElementById('kp_reco').value = 'Avis psychiatrique si aggravation'; KP.syntheseOk(d); }, D2); await Y.waitForTimeout(300);
  const sy = await Y.evaluate(a => { const r = (S.dossiers[a[0]].venues.find(v => v.id === a[1]).res || []).find(x => x.svc === 'x:psy'); return r && {pour:r.pour, cr:r.cr, json:JSON.stringify(r)}; }, [D2, V2]);
  ok('Synthèse envoyée au médecin de la venue, sans les notes de séance', sy && sy.pour === LM && /anxio-dépressif/.test(sy.cr) && !/NOTE-SECRETE/.test(sy.json));
  await attendre(M, d => (S.dossiers[d].venues[0].res || []).some(x => x.svc === 'x:psy'), D2);
  ok('Médecin : ne peut pas ouvrir le dossier psychologique (notes protégées)', await M.evaluate(d => { KP.dossier(d); return !/NOTE-SECRETE/.test(((document.getElementById('modal') || {}).textContent || '')); }, D2));
  ok('Kinésithérapeute : ne peut pas ouvrir le dossier psychologique d\'un patient qu\'il ne suit pas', await K.evaluate(d => { closeM(); KP.dossier(d); return !/Dossier psychologique/.test(((document.getElementById('modal') || {}).textContent || '')); }, D2));
  ok('Psychologue : refusé sur le dossier de kinésithérapie d\'un autre patient', await Y.evaluate(d => { closeM(); KP.dossier(d); return !/Dossier/.test(((document.getElementById('modal') || {}).textContent || '')) || !/MBOUMBA/.test(((document.getElementById('modal') || {}).textContent || '')); }, D1));
  await Y.evaluate(() => { closeM(); go('psyp'); }); await Y.waitForTimeout(300);
  ok('Page « Psychologie » : patiente suivie, risque affiché', /NZAMBA Clarisse/.test(await viewTxt(Y)) && /Mes patients en psychologie/.test(await viewTxt(Y)));

  /* =========================================================
     SCÉNARIO 3 : séance au lit, rendez-vous, pages DG / DAF
     ========================================================= */
  await M.evaluate(() => closeM());
  await attendre(K, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:kine' && !!EN.venueDe(PP.ST.pts[id]), p1);
  await K.evaluate(id => { closeM(); PP.ST.pts[id].sal = 'hospit'; PP.I.ecrire(PP.ST.pts[id]); }, p1); await K.waitForTimeout(1500);
  await K.evaluate(() => go('kin')); await K.waitForTimeout(300);
  ok('Patient hospitalisé : bouton « Séance au lit » sur la page Kinésithérapie', /Séance au lit/.test(await viewTxt(K)));
  await K.evaluate(d => { KP.auLit(d); KP.auLitOk(d); document.getElementById('kp_obs').value = 'Séance au lit, lever au fauteuil'; KP.seanceOk(d); }, D1); await K.waitForTimeout(400);
  const lit = await K.evaluate(a => { const d = S.dossiers[a[0]], v = d.venues.find(x => x.id === a[1]); return {l:v.lignes.filter(l => l.lib === 'Séance de kinésithérapie au lit ou à domicile').map(l => l.mt + ':' + l.etat), s:d.kine.seances.slice(-1)[0]}; }, [D1, V1]);
  ok('Séance au lit facturée (15 000 F à payer) et notée « au lit » (séance n° 2)', lit.l.length === 1 && lit.l[0] === '15000:du' && lit.s.lit && lit.s.n === 2);
  ok('Rendez-vous : le kinésithérapeute a son planning (praticien) et le médecin aussi', await K.evaluate(lk => { go('rdv'); return VIEW === 'rdv' && document.getElementById('view').textContent.includes('M. Kevin MBA') && /Modifier le planning/.test(document.getElementById('view').textContent); }, LK));
  ok('Enrôlement : le kinésithérapeute et le psychologue figurent parmi les praticiens des rendez-vous', await E.evaluate(a => { go('rdv'); const t = [...document.querySelectorAll('#rv_med option')].map(o => o.value); return a.every(l => t.indexOf(l) > -1); }, [LM, LK, LY]));
  await DG.evaluate(() => go('kps')); await DG.waitForTimeout(300);
  const pg = espaces(await viewTxt(DG));
  ok('DG : page « Kinésithérapie et psychologie » (patients suivis, séances, risque élevé, part CNAMGS) sans nom de patient', /Kinésithérapie/.test(pg) && /Psychologie/.test(pg) && /Patients à risque suicidaire élevé/.test(pg) && !/MBOUMBA|NZAMBA/.test(pg) && /13 600/.test(pg));   // MODIFIE 1.0 : part CNAMGS du tarif conventionné (avant : 20 000)
  await DA.evaluate(() => go('kps')); await DA.waitForTimeout(300);
  ok('DAF : même page, encaissé kinésithérapie 15 000', /15 000/.test(espaces(await viewTxt(DA))));
  await DA.evaluate(() => go('act')); await DA.waitForTimeout(400);
  ok('DAF : « Rapports d\'activité » : recettes du service Kinésithérapie', /Kinésithérapie/.test(await viewTxt(DA)));
  ok('Aide du parcours : rubrique propre au kinésithérapeute', await K.evaluate(() => { go('parc'); aide(); return /Dossier de kinésithérapie/.test(document.getElementById('modal').textContent); }));

  // ---------- erreurs
  const errs = [];
  for(const [n, p] of [['enrolement', E], ['caisse', C], ['medecin', M], ['kine', K], ['psy', Y], ['hospit', HO], ['daf', DA], ['dg', DG]]){ const e = p.erreurs || []; if(e.length) errs.push(n + ': ' + e.join(' | ').slice(0, 300)); }
  ok('Aucune erreur JavaScript (' + errs.join(' ; ') + ')', !errs.length);
  await browser.close(); srv.close();
  console.log(log.join('\n'));
  const ko = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - ko) + '/' + log.length + ' contrôles réussis');
  process.exit(ko ? 1 : 0);
})().catch(e => { console.log(log.join('\n')); console.error(e); process.exit(2); });
