// AJOUTE (cahier des charges §3.2, 14/12/2026) : suivi des traitements (prises données / non données) et historique complet
// du patient (traitements.js). Droits : soignants du patient pour le suivi, médecin du patient pour l'historique.
// Usage : node t_traitements.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8186;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Centre Médical des Traitements de Mouila';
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
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Guy MOUNGUENGUI'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Carole IBINGA'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'});
    CPT.wAjouter('infirmier', 'Mme Rose ONDO'); CPT.wAjouter('hospit', 'M. Rodrigue MBOUMBA'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LI = await login('Mme Rose ONDO'), LH = await login('M. Rodrigue MBOUMBA');
  await A.waitForTimeout(2500);
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  const IN = await H.ordinateur(browser, 'infirmier', url); await connecter(IN, LI, mdp(LI));
  const M = await H.ordinateur(browser, 'medecin', url); await M.setViewportSize({width:1400, height:1200}); await connecter(M, LM, mdp(LM));
  const HO = await H.ordinateur(browser, 'hospit', url); await HO.setViewportSize({width:1400, height:1200}); await connecter(HO, LH, mdp(LH));

  // ---------- parcours : enrôlement, caisse, paramètres, consultation, ordonnance, hospitalisation
  const pid = await E.evaluate(async lm => { const avant = new Set(Object.keys(PP.ST.pts)); EN.fiche(); document.querySelector('input[name="en_sexe"][value="02"]').checked = true; document.getElementById('en_nom').value = 'Moussavou'; document.getElementById('en_prenom').value = 'Léa'; document.getElementById('en_naiss').value = '1950-02-03'; EN.majMedecins(); document.getElementById('en_med').value = lm; EN.majCout(); await EN.enregistrer(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); }, LM);
  await E.waitForTimeout(800); await E.evaluate(() => closeM());
  const DID = await E.evaluate(id => PP.ST.pts[id].dossier, pid), VID = await E.evaluate(id => PP.ST.pts[id].venue, pid);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pid);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, pid); await C.waitForTimeout(3000);
  await attendre(IN, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'param', pid);
  await attendre(IN, d => !!S.dossiers[d], DID);
  await IN.evaluate(a => { DM.params(a[0], a[1]); const v = (k, x) => { document.getElementById('dm_p_' + k).value = x; }; v('temp', '38.2'); v('ta_s', '135'); v('ta_d', '85'); DM.paramsOk(a[0], a[1]); closeM(); PP.demander(a[2], 'c:medecine-generale'); }, [DID, VID, pid]); await IN.waitForTimeout(3000);
  await attendre(M, a => PP.ST.pts[a[0]] && PP.ST.pts[a[0]].sal === 'c:medecine-generale' && ((S.dossiers[a[1]] || {}).venues || []).some(v => v.params && v.params.length), [pid, DID]);
  await M.evaluate(a => { PP.prendre(a[2]); closeM(); DM.consult(a[0], a[1]); document.getElementById('dm_c_diag').value = 'Pneumopathie'; DM.enregCs(a[0], a[1]); DM.aller(a[0], a[1], 'ordonnance');
    const q = s => document.querySelectorAll(s); q('.dm_om')[0].value = 'Amoxicilline 1 g'; q('.dm_op')[0].value = '1 comprimé matin et soir'; q('.dm_od')[0].value = '7 jours';
    q('.dm_om')[1].value = 'Paracétamol <img src=x onerror=alert(1)>'; q('.dm_op')[1].value = 'si fièvre'; window.print = () => {}; DM.ordonnanceOk(a[0], a[1]); closeM(); }, [DID, VID, pid]); await M.waitForTimeout(300);
  ok('Médecin : ordonnance de 2 médicaments', await M.evaluate(a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).ords[0].lignes.length === 2, [DID, VID]));
  await M.evaluate(a => DM.consult(a[0], a[1]), [DID, VID]); await M.waitForTimeout(150);
  ok('Dossier médical : boutons « Historique complet » et « Suivi des traitements »', await M.evaluate(() => !!document.querySelector('#modal button[onclick^="TT.historique"]') && !!document.querySelector('#modal button[onclick^="TT.suivi"]')));
  await M.evaluate(id => { closeM(); PP.deplacer(id, 'hospit', {sansLit:true}); }, pid); await M.waitForTimeout(3000);

  // ---------- hospitalisation : suivi des traitements
  await attendre(HO, a => PP.ST.pts[a[0]] && PP.ST.pts[a[0]].sal === 'hospit' && ((S.dossiers[a[1]] || {}).venues || []).some(v => v.ords && v.ords.length), [pid, DID]);
  await HO.evaluate(id => PP.ouvrir(id), pid); await HO.waitForTimeout(150);
  ok('Hospitalisation : bouton « Suivi des traitements » dans la fiche du patient', /Suivi des traitements/.test(await modalTxt(HO)));
  await HO.evaluate(a => TT.suivi(a[0], a[1]), [DID, VID]); await HO.waitForTimeout(150);
  ok('Suivi : les 2 médicaments de l\'ordonnance avec « Donné » / « Non donné »', await HO.evaluate(() => /Amoxicilline 1 g — 1 comprimé matin et soir — 7 jours/.test(document.getElementById('modal').textContent) && document.querySelectorAll('#modal button[onclick^="TT.donner"]').length === 2));
  ok('Nom du médicament affiché échappé', await HO.evaluate(() => !document.querySelector('#modal img') && /Paracétamol <img/.test(document.getElementById('modal').textContent)));
  const oid = await HO.evaluate(a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).ords[0].id, [DID, VID]);
  await HO.evaluate(a => TT.donner(a[0], a[1], a[2], 0, 'donne'), [DID, VID, oid]); await HO.waitForTimeout(150);
  await HO.evaluate(a => TT.nonDonne(a[0], a[1], a[2], 1), [DID, VID, oid]); await HO.waitForTimeout(150);
  ok('Non donné : motif à choisir', await HO.evaluate(() => document.querySelectorAll('#tt_motif option').length === 6));
  await HO.evaluate(a => { document.getElementById('tt_motif').value = 'Refus du patient'; document.getElementById('tt_com').value = 'apyrétique'; TT.donner(a[0], a[1], a[2], 1, 'non'); }, [DID, VID, oid]); await HO.waitForTimeout(150);
  const adm = await HO.evaluate(a => S.dossiers[a[0]].venues.find(v => v.id === a[1]).adm, [DID, VID]);
  ok('Prises notées dans le dossier : donné (Amoxicilline), non donné (Refus du patient : apyrétique), par l\'agent', adm && adm.length === 2 && adm[0].etat === 'donne' && adm[0].m === 'Amoxicilline 1 g' && adm[1].etat === 'non' && adm[1].motif === 'Refus du patient : apyrétique' && adm[0].par === 'M. Rodrigue MBOUMBA');
  ok('Suivi : « 1 prise(s) donnée(s) » et tableau des prises', await HO.evaluate(() => /1 prise\(s\) donnée\(s\)/.test(document.getElementById('modal').textContent) && document.querySelectorAll('#modal table tr').length === 3));
  ok('Hospitalisation : pas d\'historique complet (réservé au médecin)', await HO.evaluate(a => { closeM(); TT.historique(a[0], a[1]); return !/Historique complet du patient/.test((document.getElementById('modal') || {}).textContent || ''); }, [DID, VID]));

  // ---------- droits : l'infirmier (salles paramètres et hospitalisation) suit le patient ; l'enrôlement et la caisse non
  await attendre(IN, a => (((S.dossiers[a[0]] || {}).venues || []).find(v => v.id === a[1]) || {}).adm && PP.ST.pts[a[2]].sal === 'hospit', [DID, VID, pid]);
  ok('Infirmier (salle d\'hospitalisation aussi) : suivi des traitements ouvert', await IN.evaluate(a => { closeM(); TT.suivi(a[0], a[1]); const t = (document.getElementById('modal') || {}).textContent || ''; closeM(); return /Suivi des traitements/.test(t) && /Amoxicilline/.test(t); }, [DID, VID]));
  ok('Enrôlement : aucune prise possible, pas de suivi', await E.evaluate(a => { closeM(); const r = TT.donner(a[0], a[1], a[2], 0, 'donne'); TT.suivi(a[0], a[1]); return !r && !/Suivi des traitements/.test((document.getElementById('modal') || {}).textContent || ''); }, [DID, VID, oid]));
  ok('Caisse : ni suivi ni historique', await C.evaluate(a => { closeM(); TT.suivi(a[0], a[1]); TT.historique(a[0], a[1]); return !(document.getElementById('modal') || {}).textContent || !/Suivi|Historique/.test(document.getElementById('modal').textContent); }, [DID, VID]));

  // ---------- médecin : historique complet
  await attendre(M, a => ((((S.dossiers[a[0]] || {}).venues || []).find(v => v.id === a[1]) || {}).adm || []).length === 2, [DID, VID]);
  await M.evaluate(a => TT.historique(a[0], a[1]), [DID, VID]); await M.waitForTimeout(150);
  const th = await modalTxt(M);
  ok('Historique : arrivée, déplacements, paramètres, consultation (diagnostic), ordonnance, traitements', /Arrivée/.test(th) && /Déplacement/.test(th) && /Hospitalisation/.test(th) && /Paramètres/.test(th) && /Diagnostic : Pneumopathie/.test(th) && /Ordonnance/.test(th) && /Amoxicilline 1 g : donné/.test(th) && /non donné \(Refus du patient/.test(th));
  ok('Historique : résumé (1 venue, 1 consultation, 1 hospitalisation) et bouton « Imprimer »', /1 venue\(s\) · 1 consultation\(s\) · 1 hospitalisation\(s\)/.test(th) && /Imprimer/.test(th));
  ok('Historique : du plus récent au plus ancien', await M.evaluate(d => { const E = TT.evenements(d); return E.length > 6 && E.every((e, i) => !i || E[i - 1].t >= e.t); }, DID));
  ok('Ouverture de l\'historique tracée dans le dossier', await M.evaluate(d => (S.dossiers[d].acces || []).some(a => a.quoi === 'historique' && a.nom === 'Dr Sylvie MINTSA'), DID));
  ok('Journal de l\'hôpital : traitement donné et non donné', await HO.evaluate(() => S.journal.some(j => /^Traitement donné : Amoxicilline/.test(j.txt)) && S.journal.some(j => /^Traitement non donné/.test(j.txt))));

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, IN.erreurs, M.erreurs, HO.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
