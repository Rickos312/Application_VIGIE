// AJOUTE (cahier des charges §3.1, 14/12/2026) : rendez-vous et plannings des consultations (rdv.js).
// Prise de rendez-vous par la secrétaire médicale, l'enrôlement et le médecin (son planning seulement), arrivée le jour
// venu (patient connu : nouvelle venue ; nouveau patient : fiche pré-remplie), absent, annulation, droits, direction sans noms.
// Usage : node t_rdv.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8185;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Polyclinique des Rendez-vous de Franceville';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
}
const vue = page => page.evaluate(() => document.getElementById('view').textContent);
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Guy MOUNGUENGUI'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Carole IBINGA'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE');
    CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'}); CPT.wAjouter('medecin', 'Pr Alain NZE', {spec:'Cardiologie', grade:'Professeur'});
    CPT.wAjouter('pp_autre', 'Mme Estelle BOUSSAMBA', {intitule:'Secrétaire médicale'}); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LP = await login('Pr Alain NZE'), LS = await login('Mme Estelle BOUSSAMBA');
  await A.waitForTimeout(2500);
  const E = await H.ordinateur(browser, 'enrolement', url); await E.setViewportSize({width:1400, height:1200}); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  const SE = await H.ordinateur(browser, 'secretaire', url); await SE.setViewportSize({width:1400, height:1200}); await connecter(SE, LS, mdp(LS));
  const M = await H.ordinateur(browser, 'medecin', url); await M.setViewportSize({width:1400, height:1200}); await connecter(M, LM, mdp(LM));
  const DG = await H.ordinateur(browser, 'dg', url); await connecter(DG, 'dg', mdp('dg'));

  // ---------- menus
  const menu = p => p.evaluate(() => ROLES[USER.role].menu.slice());
  ok('Menu « Rendez-vous » : enrôlement, secrétaire médicale, médecin, DG (lecture)', (await menu(E)).includes('rdv') && (await menu(SE)).includes('rdv') && (await menu(M)).includes('rdv') && (await menu(DG)).includes('rdv'));
  ok('Caisse : pas de page « Rendez-vous »', !(await menu(C)).includes('rdv') && await C.evaluate(() => { go('rdv'); return VIEW !== 'rdv'; }));
  ok('Pages d\'arrivée inchangées (enrôlement : ' + await E.evaluate(() => VIEW) + ', médecin : ' + await M.evaluate(() => VIEW) + ')', await E.evaluate(() => VIEW !== 'rdv') && await M.evaluate(() => VIEW !== 'rdv'));

  // ---------- planning : la secrétaire règle celui du Pr NZE (tous les jours, pour que le test tourne aussi le week-end)
  await SE.evaluate(() => go('rdv')); await SE.waitForTimeout(300);
  ok('Secrétaire : page Rendez-vous, planning par défaut (Lun.-Ven. 08:00-16:00, 20 min)', /Planning : Lun\. Mar\. Mer\. Jeu\. Ven\. · 08:00-16:00 · 20 min/.test(await vue(SE)));
  ok('Planning invalide refusé (fin avant début)', await SE.evaluate(l => !RV.planningOk(l, {jours:[1], debut:'12:00', fin:'09:00', pas:20}), LP));
  await SE.evaluate(l => { RV.planningOk(l, {jours:[0, 1, 2, 3, 4, 5, 6], debut:'07:00', fin:'19:00', pas:30}); RV.planningOk(S.comptes.find(c => c.nom === 'Dr Sylvie MINTSA').login, {jours:[0, 1, 2, 3, 4, 5, 6], debut:'08:00', fin:'12:00', pas:15}); }, LP);
  ok('Planning enregistré : 24 créneaux de 30 min pour le Pr NZE', await SE.evaluate(l => RV.creneaux(l, PP.I.jourDe(Date.now())).length === 24, LP));

  // ---------- un patient déjà connu (dossier fait, parcours terminé)
  const pid0 = await E.evaluate(async lm => { const avant = new Set(Object.keys(PP.ST.pts)); EN.fiche(); document.querySelector('input[name="en_sexe"][value="01"]').checked = true; document.getElementById('en_nom').value = 'Ndong'; document.getElementById('en_prenom').value = 'Serge'; document.getElementById('en_naiss').value = '1979-05-12'; document.getElementById('en_tel').value = '077123456'; EN.majMedecins(); document.getElementById('en_med').value = lm; EN.majCout(); await EN.enregistrer(); return Object.keys(PP.ST.pts).find(k => !avant.has(k)); }, LM);
  await E.waitForTimeout(800); await E.evaluate(() => closeM()); await E.waitForTimeout(2500);
  const D1 = await E.evaluate(id => PP.ST.pts[id].dossier, pid0);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pid0);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.deplacer(id, 'sortie'); }, pid0); await C.waitForTimeout(3000);
  await attendre(SE, d => !!EN.D()[d], D1);

  // ---------- 1. la secrétaire prend un rendez-vous pour le patient connu, avec le Pr NZE, aujourd'hui à 07:30
  const J = await SE.evaluate(() => PP.I.jourDe(Date.now()));
  await SE.evaluate(a => { RV.medecin(a[0]); RV.nouveau(a[0], a[1], '07:30'); document.getElementById('rv_q').value = 'ndong'; RV.chercher(); }, [LP, J]); await SE.waitForTimeout(200);
  ok('Recherche du patient connu par son nom', await SE.evaluate(d => !!document.querySelector('input[name="rv_did"][value="' + d + '"]'), D1));
  const r1b = await SE.evaluate(d => { document.querySelector('input[name="rv_did"][value="' + d + '"]').checked = true; document.getElementById('rv_motif').value = 'Contrôle <b>tension</b>'; document.querySelector('#modal button.btn.pri').click(); return S.rdv[S.rdv.length - 1]; }, D1);
  ok('Rendez-vous enregistré : patient connu, Pr NZE, 07:30, prévu, pris par la secrétaire', r1b && r1b.did === D1 && r1b.med === LP && r1b.heure === '07:30' && r1b.etat === 'prevu' && r1b.par === 'Mme Estelle BOUSSAMBA');
  ok('Créneau déjà pris : refusé', await SE.evaluate(a => !RV.creer({med:a[0], date:a[1], heure:'07:30', nom:'Test', prenom:'X'}), [LP, J]));
  ok('Heure hors planning : refusée', await SE.evaluate(a => !RV.creer({med:a[0], date:a[1], heure:'07:10', nom:'Test', prenom:'X'}), [LP, J]));
  ok('Date passée : refusée', await SE.evaluate(a => !RV.creer({med:a[0], date:'2020-01-06', heure:'08:00', nom:'Test', prenom:'X'}), [LP, J]));
  ok('Sans patient ni nom : refusé', await SE.evaluate(a => !RV.creer({med:a[0], date:a[1], heure:'08:00'}), [LP, J]));
  ok('Le motif est affiché échappé', await SE.evaluate(() => { render(); return !document.querySelector('#view .rv-l b b') && /Contrôle <b>tension<\/b>/.test(document.getElementById('view').textContent); }));
  ok('Pr NZE prévenu par message', [...H.STORE.values()].some(d => JSON.stringify(d).includes('Nouveau rendez-vous le ') && JSON.stringify(d).includes('07:30')));
  ok('Secrétaire : pas de bouton « Arrivé » (c\'est l\'enrôlement qui fait la venue)', await SE.evaluate(() => !document.querySelector('#view button[onclick^="RV.arrivee"]')));

  // ---------- 2. le médecin prend un rendez-vous dans SON planning (nouveau patient), pas dans celui d'un autre
  await M.evaluate(() => go('rdv')); await M.waitForTimeout(300);
  ok('Médecin : voit son planning (pas de liste des médecins)', await M.evaluate(() => !document.getElementById('rv_med') && /Dr Sylvie MINTSA/.test(document.getElementById('view').textContent)));
  const r2 = await M.evaluate(a => RV.creer({med:a[0], date:a[1], heure:'08:15', nom:'Mabika', prenom:'Léa', tel:'066998877', motif:'Première consultation'}), [LM, J]);
  ok('Médecin : rendez-vous dans son planning (nouveau patient MABIKA Léa)', r2 && r2.nouv && r2.nouv.nom === 'MABIKA' && r2.med === LM);
  ok('Médecin : refusé dans le planning d\'un autre médecin', await M.evaluate(a => !RV.creer({med:a[0], date:a[1], heure:'09:00', nom:'Autre', prenom:'Y'}), [LP, J]));

  // ---------- 3. le jour venu : arrivée à l'enrôlement
  await attendre(E, n => (S.rdv || []).length >= n, 2);
  await E.evaluate(() => { go('rdv'); RV.vue('jour'); }); await E.waitForTimeout(300);
  ok('Enrôlement : tous les rendez-vous du jour (2), boutons « Arrivé »', await E.evaluate(() => document.querySelectorAll('#view .rv-l').length === 2 && document.querySelectorAll('#view button[onclick^="RV.arrivee"]').length === 2));
  await E.evaluate(id => RV.arrivee(id), r1b.id); await E.waitForTimeout(1500);
  const a1 = await E.evaluate(a => { const r = S.rdv.find(x => x.id === a[0]), p = EN.ppDuDossier(a[1]), v = p && EN.venueDe(p); return {e:r.etat, did:r.did, med:v && v.med, sal:p && p.sal, nv:EN.D()[a[1]].venues.length}; }, [r1b.id, D1]);
  ok('Patient connu arrivé : nouvelle venue avec le Pr NZE (même identifiant, 2 venues), envoyé à la caisse', a1.e === 'arrive' && a1.med === LP && a1.sal === 'caisse' && a1.nv === 2);
  await E.evaluate(() => closeM());
  ok('Pr NZE prévenu de l\'arrivée', [...H.STORE.values()].some(d => JSON.stringify(d).includes('Votre patient du rendez-vous de 07:30 est arrivé')));
  await E.evaluate(id => RV.arrivee(id), r2.id); await E.waitForTimeout(300);
  ok('Nouveau patient : fiche pré-remplie (nom, prénom, téléphone, médecin)', await E.evaluate(lm => document.getElementById('en_nom').value === 'MABIKA' && document.getElementById('en_prenom').value === 'Léa' && document.getElementById('en_tel').value === '066998877' && document.getElementById('en_med').value === lm, LM));
  await E.evaluate(async () => { document.querySelector('input[name="en_sexe"][value="02"]').checked = true; document.getElementById('en_naiss').value = '1990-03-04'; await EN.enregistrer(); }); await E.waitForTimeout(800);
  const a2 = await E.evaluate(id => { const r = S.rdv.find(x => x.id === id), d = r.did && EN.D()[r.did], p = r.did && EN.ppDuDossier(r.did); return {e:r.etat, nom:d && d.nom, sal:p && p.sal}; }, r2.id);
  ok('Nouveau patient arrivé : dossier créé et rattaché au rendez-vous, envoyé à la caisse', a2.e === 'arrive' && a2.nom === 'MABIKA' && a2.sal === 'caisse');
  await E.evaluate(() => closeM());

  // ---------- 4. absent, annulation
  const r3 = await SE.evaluate(a => RV.creer({med:a[0], date:a[1], heure:'09:00', nom:'Oyane', prenom:'Paul'}), [LP, J]);
  const r4 = await SE.evaluate(a => RV.creer({med:a[0], date:a[1], heure:'09:30', nom:'Ella', prenom:'Rose'}), [LP, J]);
  await SE.evaluate(id => RV.absent(id), r3.id);
  ok('Absent noté', await SE.evaluate(id => S.rdv.find(x => x.id === id).etat === 'absent', r3.id));
  await SE.evaluate(id => RV.annuler(id), r4.id); await SE.waitForTimeout(150);
  ok('Annulation : motif demandé dans une fenêtre', await SE.evaluate(() => !!document.getElementById('rv_amotif')));
  await SE.evaluate(id => { document.getElementById('rv_amotif').value = 'Demande de la patiente'; RV.annuler(id); }, r4.id);
  ok('Annulé avec motif, créneau de nouveau libre', await SE.evaluate(a => { const r = S.rdv.find(x => x.id === a[0]); return r.etat === 'annule' && r.annMotif === 'Demande de la patiente' && RV.libre(a[1], a[2], '09:30'); }, [r4.id, LP, J]));
  await attendre(SE, id => (S.rdv.find(x => x.id === id) || {}).etat === 'arrive', r1b.id, 25000);   // l'arrivée notée à l'enrôlement arrive chez la secrétaire
  ok('Indicateurs du jour (Pr NZE) : 2 rendez-vous (annulés à part), 1 arrivé, 1 absent, 1 annulé', await SE.evaluate(a => { RV.vue('planning'); RV.medecin(a); const t = document.querySelector('.rv-k').textContent; return /Rendez-vous2/.test(t) && /Arrivés1/.test(t) && /Absents1/.test(t) && /Annulés1/.test(t); }, LP));

  // ---------- 5. direction : lecture sans les noms
  await attendre(DG, () => (S.rdv || []).length >= 4, null, 25000);
  ok('DG : voit les rendez-vous sans les noms des patients ni boutons', await DG.evaluate(() => { go('rdv'); RV.vue('jour'); const t = document.getElementById('view').textContent; return document.querySelectorAll('#view .rv-l').length >= 4 && !/NDONG|MABIKA|OYANE/.test(t) && !document.querySelector('#view .rv-l button'); }));
  ok('DG : ne peut pas prendre de rendez-vous', await DG.evaluate(a => !RV.creer({med:a[0], date:a[1], heure:'10:00', nom:'X', prenom:'Y'}), [LP, J]));
  ok('Journal de l\'hôpital : rendez-vous pris, arrivées, annulation', await SE.evaluate(() => S.journal.filter(j => /^Rendez-vous : /.test(j.txt)).length >= 6));

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, SE.erreurs, M.erreurs, DG.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
