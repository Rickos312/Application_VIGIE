// AJOUTE (cahier des charges §3.4, 14/12/2026) : rapports d'activité (jour, semaine, mois) et tableaux de bord.
// DG / DAF : tout l'hôpital avec les recettes ; major : son service, sans recettes ; caisse : pas d'accès.
// Impression et export Excel (CSV). Usage : node t_rapports.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8189;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Hôpital des Rapports de Lambaréné';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
  await page.evaluate(() => { window.__print = ''; window.print = () => { window.__print = (document.getElementById('printzone') || {}).innerHTML || 'x'; }; });
}
const vue = page => page.evaluate(() => document.getElementById('view').textContent.replace(/[\u202f\u00a0]/g, ' '));
async function enroler(E, nom, prenom, sexe, med){
  return E.evaluate(async a => { const avant = new Set(Object.keys(PP.ST.pts)); EN.fiche(); document.querySelector('input[name="en_sexe"][value="' + a[3] + '"]').checked = true; document.getElementById('en_nom').value = a[0]; document.getElementById('en_prenom').value = a[1]; document.getElementById('en_naiss').value = '1985-04-12'; EN.majMedecins(); document.getElementById('en_med').value = a[2]; EN.majCout(); await EN.enregistrer(); closeM(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); }, [nom, prenom, med, sexe]);
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'});
    CPT.wAjouter('medecin', 'Dr Paul NDONG', {spec:'Pédiatrie', grade:'Généraliste'}); CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); CPT.wAjouter('hospit', 'M. Rodrigue MBOUMBA');
    CPT.wAjouter('daf', 'Mme Nadège MOUSSAVOU'); CPT.wAjouter('major', 'Mme Huguette MOUELE', {svc:'Urgences'}); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => S.comptes.find(c => c.nom === n).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LP = await login('Dr Paul NDONG'), LD = await login('Mme Nadège MOUSSAVOU'), LJ = await login('Mme Huguette MOUELE');
  const sau = await A.evaluate(() => S.services.find(s => /Urgences/.test(s.nom)).id);
  await A.evaluate(s => { S.litsSvc = S.litsSvc || {}; S.litsSvc[s] = {lits:[1, 2, 3, 4].map(n => ({id:n, nom:'Lit ' + n})).concat([{id:5, nom:'Lit 5', hs:true}]), seq:5, conf:{par:'test', le:Date.now(), nb:4}}; save(); }, sau);
  ok('Administrateur : menu « Rapports d\'activité »', await A.evaluate(() => ROLES.admin.menu.indexOf('act') > -1));
  await A.waitForTimeout(2500);

  // ---------- activité : 2 patients (un homme, une femme), un examen, une hospitalisation aux Urgences, une sortie
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const pA = await enroler(E, 'Ondo', 'Marc', '01', LM); await E.waitForTimeout(400);
  const pB = await enroler(E, 'Koumba', 'Alice', '02', LP); await E.waitForTimeout(3000);
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  await attendre(C, a => a.every(id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id])), [pA, pB]);
  await C.evaluate(a => a.forEach(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = id === a[0] ? 'Espèces' : 'Mobile money'; CA.encaisser(id); closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }), [pA, pB]); await C.waitForTimeout(3000);
  const M = await H.ordinateur(browser, 'medecin', url); await connecter(M, LM, mdp(LM));
  await attendre(M, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'c:medecine-generale', pA);
  await M.evaluate(id => { PP.prendre(id); closeM(); PP.demander(id, 'x:labo'); }, pA); await M.waitForTimeout(200);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, pA); await M.waitForTimeout(3000);
  await attendre(C, id => { const v = EN.venueDe(PP.ST.pts[id]); return PP.ST.pts[id].sal === 'caisse' && v && v.lignes.some(l => l.k === 'exam'); }, pA);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); }, pA);
  await C.evaluate(a => PP.deplacer(a[0], 'hospit', {lit:{u:a[1], n:2}}), [pA, sau]); await C.waitForTimeout(300);
  ok('Hospitalisation : lit du service noté dans la venue (v.litU)', await C.evaluate(a => EN.venueDe(PP.ST.pts[a[0]]).litU === a[1], [pA, sau]));
  const P2 = await H.ordinateur(browser, 'pediatre', url); await connecter(P2, LP, mdp(LP));
  await attendre(P2, id => PP.ST.pts[id] && /^c:/.test(PP.ST.pts[id].sal), pB);
  await P2.evaluate(id => { PP.prendre(id); closeM(); PP.deplacer(id, 'sortie'); }, pB); await P2.waitForTimeout(3500);
  const recettes = await C.evaluate(() => S.caisse.recus.reduce((a, r) => a + r.total, 0));

  // ---------- DG : tout l'hôpital
  const G = await H.ordinateur(browser, 'dg', url); await G.setViewportSize({width:1400, height:1100}); await connecter(G, 'dg', mdp('dg'));
  await attendre(G, a => a.every(id => PP.ST.pts[id]) && (S.caisse || {}).recus && S.caisse.recus.length === 3 && PP.ST.pts[a[1]].fin, [pA, pB]);
  ok('DG : menu « Rapports d\'activité »', await G.evaluate(() => ROLES.dg.menu.indexOf('act') > -1 && MENU.some(m => m[0] === 'act')));
  ok('DG : la page « Rapports » existante (clé rap) reste intacte', await G.evaluate(() => { go('rap'); return VIEW === 'rap' && !/Rapport d'activité ·/.test(document.getElementById('view').textContent); }));
  await G.evaluate(() => { RP.per('jour'); go('act'); }); await G.waitForTimeout(400);
  const r = await G.evaluate(() => RP.dernier.r);
  ok('Journée : 2 venues, 2 patients, 2 nouveaux, 1 homme, 1 femme, 2 consultations', r.venues === 2 && r.patients === 2 && r.nouveaux === 2 && r.h === 1 && r.f === 1 && r.cs === 2);
  ok('Consultations par médecin et par service', r.parMed['Dr Sylvie MINTSA'] === 1 && r.parMed['Dr Paul NDONG'] === 1 && r.parSvc['Médecine générale'] === 1 && r.parSvc['Pédiatrie'] === 1);
  ok('Examens : 1 Prise de sang', r.nbEx === 1 && r.ex['Prise de sang'] === 1);
  ok('Hospitalisation : 1 entrée, 4 lits (lit hors service exclu), 1 lit occupé', r.hospE === 1 && r.lits === 4 && r.occNow === 1);
  ok('Sorties : 1 retour à domicile', r.sorties === 1 && r.issues['Retour à domicile'] === 1);
  ok('Recettes nettes = somme des reçus (' + recettes + ' F), par mode et par service', r.rec.net === recettes && r.rec.recus === 3 && r.rec.parMode['Mobile money'] > 0 && r.rec.parSvc['Consultation'] > 0 && r.rec.parSvc['Laboratoire'] > 0);
  const t = await vue(G);
  ok('Page : titre, cartes et tableaux (tout l\'hôpital)', await G.evaluate(() => document.getElementById('title').textContent.indexOf('Rapports d\'activité') === 0) && /Tout l'hôpital · Journée du/.test(t) && /Consultations par médecin/.test(t) && /Recettes par service/.test(t) && /Taux d'occupation de la période/.test(t) && !/ONDO|KOUMBA/.test(t));
  await G.evaluate(() => RP.per('semaine')); await G.waitForTimeout(200);
  ok('Semaine (lundi → dimanche) : mêmes venues', await G.evaluate(() => RP.dernier.r.venues === 2 && /^Semaine du/.test(RP.dernier.P.lib) && new Date(RP.dernier.P.a).getDay() === 1 && RP.dernier.P.jours === 7));
  await G.evaluate(() => RP.per('mois')); await G.waitForTimeout(200);
  ok('Mois : mêmes venues', await G.evaluate(() => RP.dernier.r.venues === 2 && /^Mois de/.test(RP.dernier.P.lib)));
  // MODIFIE : date locale du navigateur (Africa/Libreville) ; toISOString donnait la veille après 23 h UTC
  await G.evaluate(() => { RP.per('jour'); const d = new Date(); d.setDate(d.getDate() - 1); RP.aller((x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'))(d)); }); await G.waitForTimeout(200);
  ok('Veille : aucune activité', await G.evaluate(() => RP.dernier.r.venues === 0 && RP.dernier.r.rec.net === 0));
  await G.evaluate(() => RP.aller((x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'))(new Date()))); await G.waitForTimeout(200);
  await G.evaluate(() => RP.imprimer()); await G.waitForTimeout(300);
  ok('Impression du rapport', await G.evaluate(() => /Consultations par médecin/.test(window.__print)));
  await G.evaluate(() => RP.csv()); await G.waitForTimeout(200);
  const csv = await G.evaluate(() => RP.dernierCSV);
  ok('Export Excel (CSV ; avec BOM) : patients, médecins, examens, recettes', csv.charCodeAt(0) === 0xfeff && /Patients;Venues;2/.test(csv) && /Consultations par médecin;Dr Sylvie MINTSA;1/.test(csv) && /Examens par type;Prise de sang;1/.test(csv) && new RegExp('Recettes;Net \\(F CFA\\);' + recettes).test(csv));
  ok('Export : pas de formule Excel injectée', await G.evaluate(() => RP.texteCSV([['=CMD()', '-2+3', 5.5]]) === '\ufeff\'=CMD();\'-2+3;5,5'));

  // ---------- DAF : recettes ; major : son service ; caisse : refusé
  const DF = await H.ordinateur(browser, 'daf', url); await connecter(DF, LD, mdp(LD));
  await attendre(DF, () => (S.caisse || {}).recus && S.caisse.recus.length === 3);
  await DF.evaluate(() => { RP.per('jour'); go('act'); }); await DF.waitForTimeout(300);
  ok('DAF : rapport de tout l\'hôpital avec les recettes', await DF.evaluate(r => RP.dernier.r.rec.net === r && !RP.dernier.svc, recettes));
  const MJ = await H.ordinateur(browser, 'major', url); await connecter(MJ, LJ, mdp(LJ));
  await attendre(MJ, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'hospit' && EN.venueDe(PP.ST.pts[id]) && EN.venueDe(PP.ST.pts[id]).litU, pA);
  await MJ.evaluate(() => { RP.per('jour'); go('act'); }); await MJ.waitForTimeout(300);
  const rm = await MJ.evaluate(() => ({r:RP.dernier.r, svc:RP.dernier.svc && RP.dernier.svc.nom}));
  ok('Major : tableau de bord de son service (Urgences) : 1 venue, 1 hospitalisation, 4 lits, 1 occupé', /Urgences/.test(rm.svc) && rm.r.venues === 1 && rm.r.hospE === 1 && rm.r.lits === 4 && rm.r.occNow === 1);
  const tm = await vue(MJ);
  ok('Major : pas de recettes, mention du service', !/Recettes par service/.test(tm) && /Service Urgences/.test(tm) && /Tableau de bord de votre service/.test(tm));
  ok('Caisse : pas de rapports (menu et page refusés)', await C.evaluate(() => { const m = ROLES.caisse.menu.indexOf('act') < 0; go('act'); return m && VIEW !== 'act'; }));
  ok('Médecin : pas de rapports', await M.evaluate(() => { go('act'); return VIEW !== 'act' && ROLES.medecin.menu.indexOf('act') < 0; }));

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, M.erreurs, P2.erreurs, G.erreurs, DF.erreurs, MJ.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
