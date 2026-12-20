// AJOUTE 1.0 (18/12/2026, demande d'Eric) : réductions et annulations demandées par le DAF, décidées par le DG.
//  1. Le DAF demande : réduire une ligne (montant ou pourcentage), annuler une ligne ou toute la facture, motif obligatoire.
//  2. Le DG reçoit un message, voit l'onglet « Demandes de la DAF » de « Caisse et recettes », valide ou refuse ;
//     la caisse et le DAF sont prévenus.
//  3. Le DG voit les « Nuits non facturées » (lecture seule, patient anonymisé) et peut relancer la caisse.
//  4. Tout est tracé (avant / après, demandeur, décideur) ; les décisions validées apparaissent dans la clôture et les rapports.
//  Le circuit des erreurs de caisse (caisse -> DAF) reste inchangé.
// Usage : node t_dg.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8241;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique VIGIE DG de Moanda';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
  await page.evaluate(() => { window.__msgs = []; if(window.VG && VG.envoyerAuto){ const f = VG.envoyerAuto; VG.envoyerAuto = function(l, t, n){ window.__msgs.push({l:l.slice(), t:t}); return f.apply(this, arguments); }; } });   // espion des messages automatiques
}
const viewTxt = page => page.evaluate(() => ((document.getElementById('view') || {}).textContent || '').replace(/\u202f|\u00a0/g, ' '));
const modalTxt = page => page.evaluate(() => ((document.getElementById('modal') || {}).textContent || '').replace(/\u202f|\u00a0/g, ' '));
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Guy MOUNGUENGUI'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Carole IBINGA'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('daf', 'M. Gaston MAKAYA'); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE');
    CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'}); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LD = await login('M. Gaston MAKAYA');
  await A.waitForTimeout(2500);
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await C.setViewportSize({width:1400, height:1100}); await connecter(C, 'caisse', mdp('caisse'));
  const DA = await H.ordinateur(browser, 'daf', url); await DA.setViewportSize({width:1500, height:1100}); await connecter(DA, LD, mdp(LD));
  const DG = await H.ordinateur(browser, 'dg', url); await DG.setViewportSize({width:1500, height:1100}); await connecter(DG, 'dg', mdp('dg'));

  // ---------- un patient enrôlé, une facture de 4 lignes
  const pid = await E.evaluate(async lm => { EN.fiche(); document.querySelector('input[name="en_sexe"][value="02"]').checked = true; const v = (i, x) => document.getElementById(i).value = x;
    v('en_nom', 'Mboumba'); v('en_prenom', 'Clarisse'); v('en_naiss', '1982-03-14'); v('en_tel', '066778899'); EN.majMedecins(); document.getElementById('en_med').value = lm; EN.majCout();
    const avant = new Set(Object.keys(PP.ST.pts)); await EN.enregistrer(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); }, LM);
  await E.waitForTimeout(800); await E.evaluate(() => closeM());
  const DID = await E.evaluate(id => PP.ST.pts[id].dossier, pid), VID = await E.evaluate(id => PP.ST.pts[id].venue, pid);
  await attendre(C, id => PP.ST.pts[id] && !!EN.venueDe(PP.ST.pts[id]), pid);
  const venue = (pg) => pg.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); return JSON.parse(JSON.stringify(v.lignes)); }, [DID, VID]);
  await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]);
    v.lignes.push({id:'l1', k:'soin', svc:'Hospitalisation', lib:'Pansement', mt:20000, etat:'du'}, {id:'l2', k:'soin', svc:'Hospitalisation', lib:'Perfusion', mt:10000, etat:'du'}, {id:'l3', k:'soin', svc:'Hospitalisation', lib:'Injection', mt:30000, etat:'du'});
    save(); PP.ouvrir(a[2]); document.querySelectorAll('input[name="ca_l"]').forEach(x => x.checked = x.value === 'l3' || v.lignes.find(l => l.id === x.value).k === 'consult'); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(a[2]); closeM(); }, [DID, VID, pid]);
  await C.waitForTimeout(500);
  const L0 = await venue(C), cons = L0.find(l => l.k === 'consult');
  ok('Facture de départ : consultation et injection payées en espèces, pansement et perfusion dus (' + L0.map(l => l.lib + ' ' + l.mt + ' ' + l.etat).join(', ') + ')', cons && cons.etat === 'paye' && L0.find(l => l.id === 'l3').etat === 'paye' && L0.find(l => l.id === 'l1').etat === 'du');
  await attendre(DA, a => { const d = S.dossiers[a[0]]; const v = d && d.venues.find(x => x.id === a[1]); return v && v.lignes.some(l => l.id === 'l3' && l.etat === 'paye'); }, [DID, VID]);

  /* ---------- 1. la demande du DAF */
  ok('Caisse : la demande au DG est refusée (réservée au DAF)', await C.evaluate(a => !CA.demandeDGOk(a[0], a[1], {cible:'ligne', lid:'l1', type:'reduire', mode:'pct', val:10, motif:'Essai caisse'}) && !(S.caisse.ajust || []).length, [DID, VID]));
  ok('DG : ne peut pas faire la demande lui-même', await DG.evaluate(a => !CA.demandeDGOk(a[0], a[1], {cible:'ligne', lid:'l1', type:'reduire', mode:'pct', val:10, motif:'Essai DG'}), [DID, VID]));
  await DA.evaluate(() => go('fin')); await DA.waitForTimeout(300);
  ok('DAF : onglet « Demandes de la DAF » dans « Caisse et recettes »', /Demandes de la DAF/.test(await viewTxt(DA)) && /Nuits non facturées/.test(await viewTxt(DA)));
  await DA.evaluate(() => CA.ongletFin('dem')); await DA.waitForTimeout(200);
  const rech = await DA.evaluate(() => { const q = document.getElementById('ca_dgq'); q.value = 'mboumba'; CA.chercherFacture(q.value); return document.getElementById('ca_dgres').textContent; });
  ok('DAF : recherche de la facture par le nom, bouton « Demander au DG »', /MBOUMBA/i.test(rech) && /Demander au DG/.test(rech));
  const formu = await DA.evaluate(a => { CA.demandeDG(a[0], a[1]); const m = document.getElementById('modal').textContent; document.getElementById('ca_dgc').value = 'l1'; document.getElementById('ca_dgt').value = 'reduire'; document.getElementById('ca_dgm').value = 'pct'; document.getElementById('ca_dgv').value = '25'; CA.majDemDG(a[0], a[1]);
    const ap = document.getElementById('ca_dgap').textContent; const r = CA.demandeDGOk(a[0], a[1]); return {m:m, ap:ap, r:!!r, err:document.getElementById('ca_dgerr') ? document.getElementById('ca_dgerr').textContent : ''}; }, [DID, VID]);
  ok('Formulaire : portée (facture ou ligne), action, montant ou %, aperçu avant / après (' + formu.ap.replace(/\u202f|\u00a0/g, ' ') + ')', /Toute la facture/.test(formu.m) && /Pansement/.test(formu.m) && /Pourcentage/.test(formu.m) && /20 000/.test(formu.ap.replace(/\u202f|\u00a0/g, ' ')) && /15 000/.test(formu.ap.replace(/\u202f|\u00a0/g, ' ')));
  ok('Motif obligatoire : demande refusée sans motif (' + formu.err + ')', !formu.r && /motif est obligatoire/.test(formu.err));
  const d1 = await DA.evaluate(a => { document.getElementById('ca_dgmo').value = 'Patiente indigente, avis de l\'assistante sociale'; const r = CA.demandeDGOk(a[0], a[1]); return r && {id:r.id, av:r.totAvant, ap:r.totApres, dem:r.dem, etat:r.etat}; }, [DID, VID]);
  ok('Demande 1 : réduire le pansement de 25 % (20 000 → 15 000), en attente, demandeur tracé', d1 && d1.av === 20000 && d1.ap === 15000 && d1.etat === 'attente' && d1.dem === 'M. Gaston MAKAYA');
  const msgDG = await DA.evaluate(() => window.__msgs.find(m => /Demande de la DAF à valider/.test(m.t)));
  ok('Le DG reçoit un message (' + (msgDG ? msgDG.t.slice(0, 80) : '') + '…)', !!msgDG && msgDG.l.indexOf('dg') > -1);
  ok('Pourcentage > 100 refusé', await DA.evaluate(a => !CA.demandeDGOk(a[0], a[1], {cible:'ligne', lid:'l2', type:'reduire', mode:'pct', val:120, motif:'Essai trop fort'}), [DID, VID]));
  ok('Réduction supérieure au montant de la ligne refusée', await DA.evaluate(a => !CA.demandeDGOk(a[0], a[1], {cible:'ligne', lid:'l2', type:'reduire', mode:'montant', val:15000, motif:'Essai trop fort'}), [DID, VID]));
  ok('Ligne déjà en demande : 2e demande refusée', await DA.evaluate(a => !CA.demandeDGOk(a[0], a[1], {cible:'ligne', lid:'l1', type:'annuler', motif:'Doublon de demande'}), [DID, VID]));
  const d2 = await DA.evaluate(a => { const r = CA.demandeDGOk(a[0], a[1], {cible:'ligne', lid:'l3', type:'reduire', mode:'montant', val:5000, motif:'Geste commercial validé en réunion'}); return r && {id:r.id, av:r.totAvant, ap:r.totApres}; }, [DID, VID]);
  ok('Demande 2 : réduire l\'injection déjà payée de 5 000 (30 000 → 25 000)', d2 && d2.av === 30000 && d2.ap === 25000);
  const d3 = await DA.evaluate(a => { const r = CA.demandeDGOk(a[0], a[1], {cible:'ligne', lid:'l2', type:'annuler', motif:'Perfusion non posée'}); return r && {id:r.id, av:r.totAvant, ap:r.totApres}; }, [DID, VID]);
  ok('Demande 3 : annuler la perfusion (10 000 → 0)', d3 && d3.av === 10000 && d3.ap === 0);

  /* ---------- 2. la décision du DG */
  await attendre(DG, n => (S.caisse && S.caisse.ajust || []).filter(a => a.etat === 'attente').length >= n, 3);
  await DG.evaluate(() => go('fin')); await DG.waitForTimeout(300);
  ok('DG : onglet « Demandes de la DAF (3) »', /Demandes de la DAF \(3\)/.test(await viewTxt(DG)));
  await DG.evaluate(() => CA.ongletFin('dem')); await DG.waitForTimeout(200);
  const vdg = await viewTxt(DG);
  ok('DG : demandes listées avec motif, avant → après, boutons Valider / Refuser', /3 demande\(s\) attendent votre décision/.test(vdg) && /Patiente indigente/.test(vdg) && /Valider/.test(vdg) && /Refuser/.test(vdg) && /Perfusion non posée/.test(vdg));
  ok('DG : la liste ne montre pas le nom du patient', !/MBOUMBA/i.test(vdg));
  ok('DAF : ne peut pas valider', await DA.evaluate(id => !CA.decisionDG(id, true, 'ok'), d1.id));
  ok('DG : refus sans avis impossible', await DG.evaluate(id => !CA.decisionDG(id, false, '') && S.caisse.ajust.find(a => a.id === id).etat === 'attente', d3.id));
  const r1 = await DG.evaluate(id => { window.__msgs = []; const a = CA.decisionDG(id, true, 'Accordé'); return a && {etat:a.etat, par:a.par, ap:a.totApresV, m:window.__msgs.map(m => ({l:m.l, t:m.t}))}; }, d1.id);
  ok('DG valide la demande 1 : pansement 15 000, décideur tracé', r1 && r1.etat === 'validee' && r1.par === 'Dr Guy MOUNGUENGUI' && r1.ap === 15000);
  ok('Le DAF et la caisse sont prévenus de la décision', r1 && r1.m.some(m => m.l.indexOf(LD) > -1 && /VALIDÉE/.test(m.t)) && r1.m.some(m => m.l.indexOf('caisse') > -1 && /VALIDÉE/.test(m.t)));
  const r2 = await DG.evaluate(id => { window.__msgs = []; const a = CA.decisionDG(id, true, 'Accordé'); return a && {remb:a.totRemb, m:window.__msgs.map(m => m.t).join(' | ')}; }, d2.id);
  ok('DG valide la demande 2 : 5 000 à rembourser en espèces, la caisse est prévenue (' + (r2 ? r2.m.slice(0, 160) : '') + ')', r2 && r2.remb === 5000 && /Remboursez 5\s?000/.test(r2.m.replace(/\u202f|\u00a0/g, ' ')) && /Espèces/.test(r2.m));
  const r3 = await DG.evaluate(id => { const a = CA.decisionDG(id, false, 'La perfusion a bien été posée (feuille de soins)'); return a && a.etat; }, d3.id);
  ok('DG refuse la demande 3 avec un avis', r3 === 'refusee');
  await attendre(C, () => (S.caisse.ajust || []).filter(a => a.etat !== 'attente').length >= 3);
  await C.waitForTimeout(800);
  const L1 = await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); PP.ouvrir(a[2]); const t = document.getElementById('modal').textContent.replace(/\u202f|\u00a0/g, ' '); closeM(); return {l:JSON.parse(JSON.stringify(v.lignes)), t:t, reste:CA.reste(PP.ST.pts[a[2]])}; }, [DID, VID, pid]);
  const g = id => L1.l.find(l => l.id === id);
  ok('Caisse : pansement dû 15 000 (« Réduction DG »), perfusion toujours due 10 000, reste à payer 25 000 (' + L1.reste + ')', g('l1').mt === 15000 && g('l1').etat === 'du' && /Réduction DG/.test(L1.t) && g('l2').mt === 10000 && L1.reste === 25000);
  ok('Caisse : injection payée ramenée à 25 000, remboursement de 5 000 enregistré', g('l3').mt === 25000 && g('l3').reducPaye && await C.evaluate(id => S.caisse.annul.some(a => a.dg === id && a.mt === 5000 && a.etat === 'validee'), d2.id));
  ok('Circuit des erreurs de caisse inchangé : bouton « Annuler » sur une ligne payée (caisse → DAF)', /Annuler/.test(L1.t) && await C.evaluate(() => typeof CA.annulerOk === 'function' && typeof CA.valider === 'function'));
  const pc = await C.evaluate(a => { PP.ouvrir(a[2]); document.querySelectorAll('input[name="ca_l"]').forEach(x => x.checked = x.value === 'l1'); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(a[2]); closeM(); const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); const l = v.lignes.find(x => x.id === 'l1'); return {e:l.etat, mt:l.mt}; }, [DID, VID, pid]);
  ok('Caisse : le pansement réduit est encaissé à 15 000', pc.e === 'paye' && pc.mt === 15000);

  // annuler toute la facture
  await attendre(DA, a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); return v.lignes.find(l => l.id === 'l1').etat === 'paye'; }, [DID, VID]);
  const d4 = await DA.evaluate(a => { const r = CA.demandeDGOk(a[0], a[1], {cible:'facture', type:'annuler', motif:'Patiente évacuée, prise en charge par l\'État'}); return r && {id:r.id, n:r.lids.length, av:r.totAvant}; }, [DID, VID]);
  ok('Demande 4 : annuler toute la facture (' + (d4 && d4.n) + ' lignes, ' + (d4 && d4.av) + ')', d4 && d4.n === 4 && d4.av === cons.mt + 15000 + 10000 + 25000);
  await attendre(DG, id => (S.caisse.ajust || []).some(a => a.id === id), d4.id);
  const r4 = await DG.evaluate(id => { const a = CA.decisionDG(id, true, 'Accordé, dossier transmis'); return a && {remb:a.totRemb, ap:a.totApresV}; }, d4.id);
  ok('DG valide : toute la facture annulée, remboursement des lignes payées (' + (r4 && r4.remb) + ')', r4 && r4.ap === 0 && r4.remb === cons.mt + 15000 + 25000);
  await attendre(C, id => (S.caisse.ajust || []).some(a => a.id === id && a.etat === 'validee'), d4.id); await C.waitForTimeout(800);
  const L2 = await C.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); PP.ouvrir(a[2]); const t = document.getElementById('modal').textContent; closeM(); return {l:JSON.parse(JSON.stringify(v.lignes)), t:t, reste:CA.reste(PP.ST.pts[a[2]])}; }, [DID, VID, pid]);
  ok('Facture : toutes les lignes « Annulée par le DG », barrées, reste 0, montant d\'avant conservé', L2.l.every(l => l.etat === 'annule' && l.mt === 0 && l.annDG && l.annDG.avant > 0) && /Annulée par le DG/.test(L2.t) && L2.reste === 0);

  /* ---------- 4. traçabilité, clôture, rapports */
  const tr = await DG.evaluate(() => S.caisse.ajust.map(a => ({e:a.etat, dem:a.dem, par:a.par, mo:a.motif, av:a.avant && a.avant.length, tv:!!a.tv, avis:a.avis})));
  ok('Traçabilité : chaque demande garde avant / après, demandeur, motif, décideur, date et avis', tr.length === 4 && tr.every(a => a.dem && a.mo && a.av && a.par && a.tv && a.avis));
  ok('Journal : demandes et décisions tracées', await DG.evaluate(() => { const j = JSON.stringify(S.journal || S.logs || []); return /Demande au DG/.test(j) && /DG : demande validée/.test(j) && /DG : demande refusée/.test(j); }));
  const clo = await C.evaluate(() => { CA.cloture(); const t = document.getElementById('modal').textContent.replace(/\u202f|\u00a0/g, ' '); closeM(); return t; });
  ok('Clôture de caisse : rubrique « Réductions et annulations validées par le DG » avec les 3 décisions validées', /Réductions et annulations validées par le DG/.test(clo) && /Réduire Pansement de 25 %/.test(clo) && /Annuler toute la facture/.test(clo));
  await DG.evaluate(() => go('act')); await DG.waitForTimeout(400);
  const rap = await DG.evaluate(() => { const v = VIEW; return {v:v, t:(document.getElementById('view') || {}).textContent.replace(/\u202f|\u00a0/g, ' '), dg:RP.dernier && RP.dernier.r && RP.dernier.r.rec.dg, csv:RP.dernier ? RP.texteCSV(RP.lignesCSV(RP.dernier.P, RP.dernier.r, RP.dernier.svc)) : ''}; });
  ok('Rapports : décisions du DG (' + JSON.stringify(rap.dg) + ')', rap.dg && rap.dg.nb === 3 && rap.dg.reduc === 5000 + 5000 && rap.dg.remb === 5000 + cons.mt + 15000 + 25000 && /validée\(s\) par le DG/.test(rap.t));
  ok('Export Excel : rubrique « Décisions du DG »', /Décisions du DG/.test(rap.csv));

  /* ---------- 3. nuits non facturées */
  const p2 = await E.evaluate(async lm => { EN.fiche(); document.querySelector('input[name="en_sexe"][value="01"]').checked = true; const v = (i, x) => document.getElementById(i).value = x;
    v('en_nom', 'Obiang'); v('en_prenom', 'Serge'); v('en_naiss', '1960-01-20'); v('en_tel', '066001122'); EN.majMedecins(); document.getElementById('en_med').value = lm; EN.majCout();
    const avant = new Set(Object.keys(PP.ST.pts)); await EN.enregistrer(); const id = Object.keys(PP.ST.pts).find(k => !avant.has(k)); closeM();
    const p = PP.ST.pts[id]; p.etapes = (p.etapes || []).concat([{s:'hospit', t0:Date.now() - 3 * 864e5 - 3600e3}]); PP.I.ecrire(p); return id; }, LM);
  await attendre(DG, id => PP.ST.pts[id] && (PP.ST.pts[id].etapes || []).some(e => e.s === 'hospit') && !!EN.venueDe(PP.ST.pts[id]), p2);
  await DG.evaluate(() => { go('fin'); CA.ongletFin('nuits'); }); await DG.waitForTimeout(300);
  const vn = await viewTxt(DG), D2 = await DG.evaluate(id => PP.ST.pts[id].dossier, p2);
  const nx = await DG.evaluate(d => { const x = CA.nuitsNonFacturees().find(y => y.did === d); return x ? {n:x.n, mt:x.mt, svc:x.svc} : {liste:CA.nuitsNonFacturees().length, p:Object.values(PP.ST.pts).filter(p => p.dossier === d).map(p => ({v:p.venue, e:p.etapes}))}; }, D2);
  ok('DG : onglet « Nuits non facturées » avec le patient hospitalisé (3 nuits, montant estimé) (' + JSON.stringify(nx) + ')', /Nuits d'hospitalisation non facturées/.test(vn) && nx.n >= 3 && nx.mt > 0);
  ok('Nuits non facturées : patient anonymisé (identifiant, sans nom), lecture seule', !/OBIANG/i.test(vn) && /Lecture seule/.test(vn) && await DG.evaluate(() => !document.querySelector('#view input[type="number"]')));
  const rel = await DG.evaluate(d => { window.__msgs = []; const x = CA.nuitsNonFacturees().find(y => y.did === d); if(!x) return {n:0, m:[]}; const n = CA.relancerNuits(d, x.v.id); return {n:n, m:window.__msgs.map(m => ({l:m.l, t:m.t}))}; }, D2);
  ok('DG : « Demander à la caisse » envoie un message à la caisse', rel.n === 1 && rel.m.some(m => m.l.indexOf('caisse') > -1 && /facturer les nuits/.test(m.t)));
  ok('Caisse : relance des nuits refusée (DG et DAF seulement)', await C.evaluate(() => !CA.relancerNuits()));
  await attendre(C, id => PP.ST.pts[id] && (PP.ST.pts[id].etapes || []).some(e => e.s === 'hospit') && !!EN.venueDe(PP.ST.pts[id]), p2);
  const nf = await C.evaluate(id => { CA.nuits(id); CA.nuitsOk(id); closeM(); const v = EN.venueDe(PP.ST.pts[id]); return {f:v.nuitsFact, n:v.lignes.filter(l => l.k === 'nuit').length}; }, p2); await C.waitForTimeout(300);
  ok('Caisse : nuits facturées (' + JSON.stringify(nf) + ')', nf.f >= 3 && nf.n === 1);
  await attendre(DG, d => { const v = S.dossiers[d] && S.dossiers[d].venues[0]; return v && v.nuitsFact >= 3; }, D2);
  ok('Après facturation par la caisse, le patient sort de la liste des nuits non facturées', await DG.evaluate(d => !CA.nuitsNonFacturees().some(y => y.did === d), D2));

  // ---------- erreurs JavaScript
  const errs = [];
  for(const pg of [E, C, DA, DG]){ const e = await pg.evaluate(() => (window.__erreurs || []).length).catch(() => 0); errs.push(e); }
  ok('Aucune erreur JavaScript relevée (' + errs.join(',') + ')', errs.every(x => !x));
  console.log(log.join('\n'));
  const ko = log.filter(l => l.startsWith('ÉCHEC')).length; console.log('\n' + (log.length - ko) + ' OK, ' + ko + ' ÉCHEC(S)');
  await browser.close(); srv.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); console.log(log.join('\n')); process.exit(2); });
