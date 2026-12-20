// AJOUTE (14/12/2026) : tickets d'intervention du Contrôle hygiène qualité (tickets.js). Un service demande, le métier
// intervient (compteur de temps, pauses déduites), le demandeur clôt (satisfait) ou rouvre. Droits et synchronisation.
// Usage : node t_tickets.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8184;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Hôpital des Tickets de Lambaréné';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
}
const voitTk = (page, id) => page.evaluate(id => { const t = S.tickets.find(x => x.id === id); return !!t && TK.voit(t); }, id);
const tk = (page, id) => page.evaluate(id => JSON.parse(JSON.stringify(S.tickets.find(x => x.id === id) || null)), id);
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Hervé NGUEMA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Carine ESSONO'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('major', 'Mme Pélagie MOUNDOUNGA', {svc:'Urgences'}); CPT.wAjouter('chq_dt', 'M. Rodrigue OBIANG'); CPT.wAjouter('chq_plomb', 'M. Firmin ONDO');
    CPT.wAjouter('chq_elec', 'M. Steeve BIYOGO'); CPT.wAjouter('chq_info', 'Mlle Nadia MOUSSAVOU'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LMJ = await login('Mme Pélagie MOUNDOUNGA'), LDT = await login('M. Rodrigue OBIANG'), LPL = await login('M. Firmin ONDO'), LEL = await login('M. Steeve BIYOGO'), LIN = await login('Mlle Nadia MOUSSAVOU');
  await A.waitForTimeout(2500);
  const MJ = await H.ordinateur(browser, 'major', url); await MJ.setViewportSize({width:1400, height:1200}); await connecter(MJ, LMJ, mdp(LMJ));
  const DT = await H.ordinateur(browser, 'dt', url); await connecter(DT, LDT, mdp(LDT));
  const PL = await H.ordinateur(browser, 'plombier', url); await PL.setViewportSize({width:1400, height:1200}); await connecter(PL, LPL, mdp(LPL));
  const EL = await H.ordinateur(browser, 'electricien', url); await connecter(EL, LEL, mdp(LEL));
  const IN = await H.ordinateur(browser, 'informaticienne', url); await connecter(IN, LIN, mdp(LIN));
  const DG = await H.ordinateur(browser, 'dg', url); await connecter(DG, 'dg', mdp('dg'));

  // ---------- pages et menus
  ok('Plombier : arrive sur « Interventions » (' + await PL.evaluate(() => VIEW + ', ' + document.getElementById('title').textContent.trim().slice(0, 20)) + ')', await PL.evaluate(() => USER.role === 'chq_plomb' && VIEW === 'tic' && /Interventions/.test(document.getElementById('title').textContent)));
  ok('DT : arrive sur « Interventions », onglet « Tous les tickets »', await DT.evaluate(() => VIEW === 'tic' && /Tous les tickets/.test(document.getElementById('view').textContent)));
  ok('Major : « Interventions » dans son menu, page d\'arrivée inchangée (' + await MJ.evaluate(() => VIEW) + ')', await MJ.evaluate(() => ROLES[USER.role].menu.indexOf('tic') > 0 && VIEW !== 'tic'));
  ok('DG : « Interventions » en lecture (pas de bouton « Demander »)', await DG.evaluate(() => { go('tic'); return VIEW === 'tic' && !document.querySelector('#view button[onclick="TK.nouveau()"]'); }));

  // ---------- 1. le major des Urgences demande une intervention de plomberie
  await MJ.evaluate(() => { go('tic'); TK.nouveau(); }); await MJ.waitForTimeout(200);
  ok('Formulaire : objet, lieu, métier (6), priorité (4), description', await MJ.evaluate(() => ['tk_titre', 'tk_lieu', 'tk_cat', 'tk_prio', 'tk_desc'].every(i => document.getElementById(i)) && document.querySelectorAll('#tk_cat option').length === 6 && document.querySelectorAll('#tk_prio option').length === 4));
  ok('Demande sans lieu refusée', await MJ.evaluate(() => { document.getElementById('tk_titre').value = 'Fuite'; const r = TK.creer(); return !r && /lieu/.test(document.getElementById('tk_err').textContent); }));
  const t1 = await MJ.evaluate(() => { const v = (i, x) => { document.getElementById(i).value = x; }; v('tk_titre', 'Fuite sous le lavabo <img src=x onerror=alert(1)>'); v('tk_lieu', 'Urgences, salle de soins 2'); v('tk_cat', 'plomb'); v('tk_prio', 'haute'); v('tk_desc', 'Eau au sol depuis ce matin, risque de chute.'); const t = TK.creer(); return t && t.id; });
  const T1 = await tk(MJ, t1);
  ok('Ticket créé : ' + (T1 && T1.num) + ', nouveau, priorité haute, plomberie', T1 && /^INT-\d{6}-\d{4}-[A-Z0-9]{2}$/.test(T1.num) && T1.etat === 'nouveau' && T1.prio === 'haute' && T1.cat === 'plomb' && T1.dem.login === LMJ);
  ok('Titre affiché échappé (pas d\'injection HTML)', await MJ.evaluate(() => { render(); return !document.querySelector('#view img') && /&lt;img|<img/.test(document.getElementById('view').textContent); }));
  ok('Plombier : le ticket arrive dans sa file (synchronisation)', !!await attendre(PL, id => S.tickets && S.tickets.some(t => t.id === id), t1) && await PL.evaluate(id => TK.filtrer('file').some(t => t.id === id), t1));
  ok('Plombier : message automatique « Nouvelle demande d\'intervention »', [...H.STORE.values()].some(d => JSON.stringify(d).includes('Nouvelle demande d') && JSON.stringify(d).includes(T1.num)));
  await attendre(EL, id => S.tickets && S.tickets.some(t => t.id === id), t1);
  ok('Électricien : ne voit pas le ticket de plomberie', !await voitTk(EL, t1) && await EL.evaluate(id => { TK.ouvrir(id); return !/Fuite/.test((document.getElementById('modal') || {}).textContent || '') || !document.getElementById('modal').classList.contains('on'); }, t1));
  ok('Électricien : ne peut pas prendre le ticket', await EL.evaluate(id => { TK.prendre(id); return !S.tickets.find(t => t.id === id).assig; }, t1));

  // ---------- 2. le plombier prend, démarre, met en pause, reprend, termine
  await PL.evaluate(id => TK.prendre(id), t1); await PL.waitForTimeout(300);
  ok('Plombier : « Je prends » → attribué à lui', await PL.evaluate(a => { const t = S.tickets.find(x => x.id === a[0]); return t.etat === 'attribue' && t.assig.login === a[1]; }, [t1, LPL]));
  ok('Fiche : bouton « Démarrer l\'intervention » et compteurs', await PL.evaluate(() => /Démarrer l'intervention/.test(document.getElementById('modal').textContent) && /Délai d'intervention/.test(document.getElementById('modal').textContent) && /Temps de réalisation/.test(document.getElementById('modal').textContent)));
  await PL.waitForTimeout(1200);
  await PL.evaluate(id => TK.demarrer(id), t1); await PL.waitForTimeout(1500);
  ok('Démarré : en cours, délai d\'intervention mesuré, compteur en direct', await PL.evaluate(id => { const t = S.tickets.find(x => x.id === id); return t.etat === 'en_cours' && t.tPrise - t.cree >= 1000 && !!document.querySelector('#modal [data-tk-base]'); }, t1));
  await PL.evaluate(id => TK.pause(id), t1); await PL.waitForTimeout(150);
  ok('Pause : motif demandé', await PL.evaluate(() => !!document.getElementById('tk_pmotif')));
  await PL.evaluate(id => { document.getElementById('tk_pmotif').value = 'Attente d\'une pièce'; TK.pause(id); }, t1); await PL.waitForTimeout(1500);
  const rP = await PL.evaluate(id => { const t = S.tickets.find(x => x.id === id); return {e:t.etat, r1:TK.tempsReal(t)}; }, t1);
  await PL.waitForTimeout(1200);
  const r2 = await PL.evaluate(id => TK.tempsReal(S.tickets.find(x => x.id === id)), t1);
  ok('En pause : le temps de réalisation ne court plus (' + rP.r1 + ' ms puis ' + r2 + ' ms)', rP.e === 'en_pause' && rP.r1 >= 1400 && rP.r1 === r2);
  await PL.evaluate(id => TK.demarrer(id), t1); await PL.waitForTimeout(1000);
  ok('Reprise : en cours, 2 périodes de travail', await PL.evaluate(id => { const t = S.tickets.find(x => x.id === id); return t.etat === 'en_cours' && t.seg.length === 2; }, t1));
  await PL.evaluate(id => TK.terminer(id), t1); await PL.waitForTimeout(150);
  ok('Terminer sans compte rendu : refusé', await PL.evaluate(id => { TK.terminer(id); return S.tickets.find(x => x.id === id).etat === 'en_cours' && /compte rendu/.test(document.getElementById('tk_err').textContent); }, t1));
  await PL.evaluate(id => { document.getElementById('tk_cr').value = 'Joint du siphon changé, sol séché.'; TK.terminer(id); }, t1); await PL.waitForTimeout(300);
  const T1b = await tk(PL, t1);
  ok('Terminé : « Résolu : à confirmer », réalisation ' + Math.round((T1b.seg || []).reduce((s, x) => s + x.t1 - x.t0, 0) / 100) / 10 + ' s (pause déduite)', T1b.etat === 'resolu' && T1b.tResolu && T1b.cr && T1b.seg.every(s => s.t1));
  ok('Le plombier ne peut pas clôturer son propre ticket', await PL.evaluate(id => { TK.cloturer(id, 5, ''); return S.tickets.find(x => x.id === id).etat === 'resolu'; }, t1));

  // ---------- 3. le demandeur rouvre (pas satisfait), puis clôt (satisfait)
  await attendre(MJ, id => (S.tickets.find(x => x.id === id) || {}).etat === 'resolu', t1);
  ok('Major : message « Intervention terminée… merci de confirmer »', [...H.STORE.values()].some(d => JSON.stringify(d).includes('Merci de confirmer')));
  ok('Major : fiche « L\'intervention vous satisfait-elle ? »', await MJ.evaluate(id => { TK.ouvrir(id); return /vous satisfait-elle/.test(document.getElementById('modal').textContent); }, t1));
  ok('Réouverture sans motif : refusée', await MJ.evaluate(id => { TK.rouvrir(id, ''); return S.tickets.find(x => x.id === id).etat === 'resolu'; }, t1));
  await MJ.evaluate(id => TK.rouvrir(id, 'Le sol est encore mouillé ce soir.'), t1); await MJ.waitForTimeout(300);
  ok('Rouvert : renvoyé au plombier (attribué), 1 réouverture', await MJ.evaluate(id => { const t = S.tickets.find(x => x.id === id); return t.etat === 'attribue' && t.reouv === 1 && !t.tResolu; }, t1));
  await attendre(PL, id => (S.tickets.find(x => x.id === id) || {}).etat === 'attribue', t1);
  await PL.evaluate(id => { TK.demarrer(id); TK.terminer(id); document.getElementById('tk_cr').value = 'Raccord resserré, contrôle après 1 h : sec.'; TK.terminer(id); }, t1); await PL.waitForTimeout(300);
  await attendre(MJ, id => (S.tickets.find(x => x.id === id) || {}).etat === 'resolu', t1);
  ok('Le DT ne clôt pas à la place du demandeur', await attendre(DT, id => (S.tickets.find(x => x.id === id) || {}).etat === 'resolu', t1) && await DT.evaluate(id => { TK.cloturer(id, 5, ''); return S.tickets.find(x => x.id === id).etat === 'resolu'; }, t1));
  await MJ.evaluate(id => { TK.ouvrir(id); document.querySelector('input[name="tk_note"][value="4"]').checked = true; document.getElementById('tk_scom').value = 'Rapide, merci.'; TK.cloturer(id); }, t1); await MJ.waitForTimeout(300);
  ok('Clos par le demandeur : satisfaction 4/5', await MJ.evaluate(id => { const t = S.tickets.find(x => x.id === id); return t.etat === 'clos' && t.sat.note === 4 && t.sat.com === 'Rapide, merci.' && t.tClos; }, t1));
  ok('Plombier : ticket dans « Clos et annulés », plus dans sa file', !!await attendre(PL, id => (S.tickets.find(x => x.id === id) || {}).etat === 'clos', t1) && await PL.evaluate(id => TK.filtrer('clos').some(t => t.id === id) && !TK.filtrer('file').some(t => t.id === id), t1));

  // ---------- 4. le DT attribue un ticket urgent d'informatique à l'informaticienne
  const t2 = await MJ.evaluate(() => TK.creer({titre:'Poste de tri en panne', lieu:'Urgences, accueil', cat:'info', prio:'urgente', desc:'L\'écran reste noir.'}).id);
  await attendre(DT, id => S.tickets.some(t => t.id === id), t2);
  ok('DT : voit le ticket urgent, liste d\'attribution limitée au Contrôle hygiène qualité', await DT.evaluate(id => { TK.ouvrir(id); const o = [...document.querySelectorAll('#tk_assig option')].map(x => S.comptes.find(c => c.login === x.value)); return o.length === 4 && o.every(c => c && c.role.indexOf('chq_') === 0) && document.getElementById('tk_assig').value === o.find(c => c.role === 'chq_info').login; }, t2));
  ok('DT : attribution à un compte hors Contrôle hygiène qualité refusée', await DT.evaluate(a => { TK.attribuer(a[0], a[1]); return !S.tickets.find(x => x.id === a[0]).assig; }, [t2, LMJ]));
  await DT.evaluate(a => TK.attribuer(a[0], a[1]), [t2, LIN]); await DT.waitForTimeout(300);
  ok('Attribué à l\'informaticienne', await DT.evaluate(a => { const t = S.tickets.find(x => x.id === a[0]); return t.etat === 'attribue' && t.assig.login === a[1]; }, [t2, LIN]));
  await attendre(IN, id => S.tickets && S.tickets.some(t => t.id === id && t.assig), t2);
  ok('Informaticienne : ticket dans « Attribuées à moi » + message urgent', await IN.evaluate(id => TK.filtrer('moi').some(t => t.id === id), t2) && [...H.STORE.values()].some(d => JSON.stringify(d).includes('qui vous est attribuée')));
  ok('Électricien : ne peut pas démarrer le ticket d\'un autre', await attendre(EL, id => S.tickets.some(t => t.id === id), t2) !== null && await EL.evaluate(id => { TK.demarrer(id); const t = S.tickets.find(x => x.id === id); return t.etat === 'attribue'; }, t2));
  ok('En retard : urgent pas démarré après 31 min (calcul)', await DT.evaluate(id => { const t = S.tickets.find(x => x.id === id); return TK.enRetard(t, t.cree + 31 * 60000) === 'prise' && !TK.enRetard(t, t.cree + 10 * 60000); }, t2));
  await DT.evaluate(id => TK.priorite(id, 'haute'), t2); await DT.waitForTimeout(200);
  ok('DT : change la priorité', await DT.evaluate(id => S.tickets.find(x => x.id === id).prio === 'haute', t2));
  ok('Major : ne change pas la priorité', !!await attendre(MJ, id => (S.tickets.find(x => x.id === id) || {}).prio === 'haute', t2) && await MJ.evaluate(id => { TK.priorite(id, 'basse'); return S.tickets.find(x => x.id === id).prio === 'haute'; }, t2));

  // ---------- 5. annulation, lecture du DG, tableau de bord
  const t3 = await MJ.evaluate(() => TK.creer({titre:'Prise électrique qui chauffe', lieu:'Urgences, box 3', cat:'elec', prio:'normale'}).id);
  await MJ.evaluate(id => TK.annuler(id), t3); await MJ.waitForTimeout(300);
  ok('Le demandeur annule sa demande non commencée', await MJ.evaluate(id => S.tickets.find(x => x.id === id).etat === 'annule', t3));
  await attendre(DG, () => (S.tickets || []).length >= 3, null, 25000);
  ok('DG : voit tous les tickets (3), lecture seule', await DG.evaluate(() => S.tickets.every(t => TK.voit(t)) && S.tickets.length === 3));
  ok('DG : ne peut ni commenter ni annuler', await DG.evaluate(id => { TK.ouvrir(id); const c = !!document.getElementById('tk_com'); TK.annuler(id); closeM(); return !c && S.tickets.find(x => x.id === id).etat !== 'annule'; }, t2));
  ok('DT : indicateurs (ouverts, satisfaction 4 / 5, délai moyen)', !!await attendre(DT, () => S.tickets.length === 3 && S.tickets.some(t => t.etat === 'annule'), null) && await DT.evaluate(() => { go('tic'); TK.vue('tous'); const t = document.querySelector('.tk-k').textContent; return /Ouverts1/.test(t) && /4 \/ 5/.test(t) && !/Délai d'intervention moyen—/.test(t); }));
  await IN.evaluate(id => { TK.ouvrir(id); document.getElementById('tk_com').value = 'J\'arrive dans 10 minutes.'; TK.commenter(id); }, t2); await IN.waitForTimeout(300);
  ok('Commentaire de l\'intervenante enregistré et visible du demandeur', !!await attendre(MJ, id => ((S.tickets.find(x => x.id === id) || {}).com || []).length === 1, t2) && await MJ.evaluate(id => { TK.ouvrir(id); return /J'arrive dans 10 minutes/.test(document.getElementById('modal').textContent); }, t2));
  ok('Journal de l\'hôpital : demandes, prises, clôtures', await DT.evaluate(() => S.journal.filter(j => /^Intervention : /.test(j.txt)).length >= 8));

  const errs = [].concat(A.erreurs, MJ.erreurs, DT.erreurs, PL.erreurs, EL.erreurs, IN.erreurs, DG.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
