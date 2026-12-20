// VIGIE 0.9.4 : heure réelle, service / fonction / poste / statut, comptes rattachés au personnel (MODIFIE 0.9.8 : création en arborescence)
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8150;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
async function creer(A, hop, parcours){
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, hop);
  await A.waitForTimeout(300);
  await A.evaluate(pc => {   // MODIFIE 0.9.8 : comptes en arborescence (SUPPRIME : chef de service, case « Parcours patient complet »)
    CPT.wAjouter('rh', 'Mme Rose ELLA'); CPT.wAjouter('major', 'M. Rodrigue OYONO', {svc:'Urgences'});
    if(pc){ CPT.wAjouter('enrolement', 'Agent ABA'); CPT.wAjouter('caisse', 'Agent BEKA'); CPT.wAjouter('medecin', 'Dr Agent DIBA', {spec:'Médecine générale'});
      CPT.wAjouter('labo', 'Agent ELLA', {labo:'Prise de sang'}); CPT.wAjouter('labo', 'Agent FOGA', {labo:'Radiologie'}); CPT.wAjouter('pharma', 'Agent ABA'); CPT.wAjouter('hospit', 'Agent HOBA'); }
    wEtape(1);
  }, parcours);
  await A.waitForTimeout(300);
  const etape = await A.evaluate(() => W && W.step);
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ }); await A.waitForTimeout(2600);
  await A.evaluate(() => entrerDG()); await A.waitForTimeout(1200); await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); });
  return etape;
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  const errs = []; A.on('pageerror', e => errs.push(e.message));

  // ---------- 1. heure réelle
  const h1 = await A.evaluate(() => ({slider:!!document.getElementById('slider'), now:!!document.getElementById('now'), T, reel:heureReelle(), clk:document.getElementById('clk').textContent, lib:document.querySelector('.clock span').textContent}));
  ok('Heure simulée supprimée (ni curseur ni bouton « Maintenant »)', !h1.slider && !h1.now);
  ok('T = heure de l\'ordinateur (' + h1.T + ' / ' + h1.reel + ')', Math.abs(h1.T - h1.reel) <= 1);
  ok('Horloge « Heure réelle » ' + h1.clk, h1.lib === 'Heure réelle' && /^\d\d:\d\d$/.test(h1.clk));

  // ---------- 4. création avec « Parcours patient complet »
  const etape = await creer(A, 'Hopital Test 094 Libreville', true);
  ok('Assistant : passage à l\'étape 3 avec les noms du parcours', etape === 3);
  const r = await A.evaluate(() => {
    const L = S.comptes.map(c => { const p = S.personnel.find(x => x.id === c.pid); return {login:c.login, role:c.role, ex:c.ex, pid:c.pid, p:p && {nom:p.nom, svc:svcNom(p.serviceId), fn:p.fonction, poste:p.poste, statut:p.statutPro, fnOk:!!METIER[p.fonction]}}; });
    return {L, nbPers:S.personnel.length};
  });
  const roles = r.L.map(x => x.login);
  ok('Comptes créés : ' + roles.join(', '), ['admin', 'dg', 'rh', 'enrolement', 'caisse', 'labo.sang', 'radiologie', 'pharmacie', 'hospit'].every(l => roles.includes(l)) && !['triage', 'sortie', 'accueil', 'admission', 'secretariat'].some(l => roles.includes(l)) && roles.length === 11 && !roles.some(l => /^chef/.test(l)) && roles.some(l => /^major/.test(l)) && roles.some(l => /^dr\./.test(l)));   // MODIFIE 0.9.8
  ok('Chaque compte est rattaché à une fiche du personnel', r.L.every(x => x.p && x.p.nom && x.p.svc && x.p.svc !== '—' && x.p.fnOk && x.p.poste));
  const de = l => r.L.find(x => x.login === l).p;
  ok('DG : Direction générale / Directeur général / poste Directeur général', de('dg').svc === 'Direction générale' && de('dg').fn === 'Directeur général' && de('dg').poste === 'Directeur général');
  ok('DRH : Ressources humaines / poste Directeur des ressources humaines', de('rh').svc === 'Ressources humaines' && de('rh').poste === 'Directeur des ressources humaines');
  ok('Administrateur : Informatique / Informaticien / Administrateur du logiciel', de('admin').svc === 'Informatique' && de('admin').fn === 'Informaticien' && de('admin').poste === 'Administrateur du logiciel');
  const maj = r.L.find(x => /^major/.test(x.login)).p;   // MODIFIE 0.9.8 : plus de chef de service
  ok('Major des Urgences : Urgences / Infirmier diplômé d\'État (' + JSON.stringify(maj) + ')', maj.svc === 'Urgences' && maj.fn === "Infirmier diplômé d'État");
  ok('Major : poste Major (surveillant de service)', r.L.find(x => /^major/.test(x.login)).p.poste === 'Major (surveillant de service)');
  ok('Labo radiologie : compte examens « imagerie »', r.L.find(x => x.login === 'radiologie').ex === 'img' && de('radiologie').svc === 'Imagerie médicale / Radiologie');   // MODIFIE 0.9.8
  ok('Même personne à l\'enrôlement et à la pharmacie : une seule fiche', r.L.find(x => x.login === 'enrolement').pid === r.L.find(x => x.login === 'pharmacie').pid);   // MODIFIE 0.9.8
  ok('Pas de compte triage ni sortie ; plus d\'accueil, d\'admission ni de secrétariat créés', !r.L.some(x => ['triage', 'sortie', 'accueil', 'admission', 'secretariat'].includes(x.login)));   // MODIFIE 0.9.8
  ok('Statut séparé (Titulaire par défaut)', r.L.every(x => x.p.statut === 'Titulaire'));

  // ---------- 3. l'administrateur ne crée de compte que pour une personne du fichier du personnel (MODIFIE 0.9.8 : page Comptes, voir aussi t_comptes.js)
  await A.evaluate(() => { closeM(); go('equipe'); CPT.sous('major'); }); await A.waitForTimeout(500);
  ok('Page Comptes : la personne se saisit (civilité, prénom, nom), plus de liste du Personnel', await A.evaluate(() => !!document.getElementById('cpt_prenom') && !document.getElementById('cpt_pers') && !document.getElementById('ad_nom')));   // MODIFIE (14/12/2026)
  const n0 = await A.evaluate(() => S.comptes.length);
  await A.evaluate(() => CPT.creer(null, {svc:'Cardiologie'})); await A.waitForTimeout(300);
  ok('Sans prénom ni nom : compte refusé', await A.evaluate(() => S.comptes.length) === n0);   // MODIFIE (14/12/2026)
  const pid = await A.evaluate(() => { const p = {id:'t94', nom:'ONDO', prenom:'Marie', sexe:'F', fonction:"Infirmier diplômé d'État", poste:'Agent', statutPro:'Contractuel', categorie:'paramedical', serviceId:S.services.find(s => s.nom === 'Cardiologie').id, matricule:'T-94', equipe:'eqA'}; S.personnel.push(p); save(); return p.id; });
  await A.evaluate(() => { closeM(); CPT.creer({civ:'Mme', prenom:'Marie', nom:'Ondo'}, {svc:'Cardiologie'}); }); await A.waitForTimeout(400);   // MODIFIE (14/12/2026) : même nom qu'une fiche existante : rattaché, pas de doublon
  const c = await A.evaluate(id => { const c = S.comptes.find(x => x.pid === id); const p = S.personnel.find(x => x.id === id); return c && {login:c.login, role:c.role, svc:c.svc, poste:p.poste, n:S.personnel.filter(x => x.nom === 'ONDO' && x.prenom === 'Marie').length}; }, pid);
  ok('Compte créé pour une personne du fichier, rattaché à sa fiche ' + JSON.stringify(c), c && c.role === 'major' && c.svc === 'Cardiologie' && c.poste === 'Major (surveillant de service)' && c.n === 1);

  // ---------- 2. fiche du personnel : service, fonction, poste, statut
  const R = A;   // même ordinateur, la RH prend la main
  await R.evaluate(() => { USER = {...S.comptes.find(c => c.role === 'drh')}; $('#login').innerHTML = ''; $('#app').style.display = ''; VIEW = 'pers'; render(); editer(''); });
  await R.waitForTimeout(300);
  const champs = await R.evaluate(() => ['f_svc', 'f_fn', 'f_poste', 'f_stat'].map(id => { const e = document.getElementById(id); return e ? e.closest('label').childNodes[0].nodeValue.trim() + ' : ' + e.options.length : null; }));
  ok('Fiche : 4 champs distincts ' + JSON.stringify(champs), champs.every(Boolean));
  const listes = await R.evaluate(() => ({svc:S.services.length, fn:Object.keys(METIER).length, postes:[...document.getElementById('f_poste').options].map(o => o.value), statuts:[...document.getElementById('f_stat').options].map(o => o.value), interneFn:Object.keys(METIER).some(f => /interne|externe/i.test(f) && f !== 'Interniste')}));
  ok('Listes : ' + listes.svc + ' services, ' + listes.fn + ' fonctions, postes et statuts', listes.fn === 75 && listes.postes.length === 7 && listes.statuts.join('|') === 'Titulaire|Contractuel|Vacataire|Interne|Externe / stagiaire' && !listes.interneFn);
  const sauve = await R.evaluate(() => {
    const v = (id, x) => { document.getElementById(id).value = x; };
    v('f_nom', 'MBA'); v('f_prenom', 'Paul'); v('f_nais', '1975-04-02'); v('f_sexe', 'H'); v('f_fn', 'Cardiologue'); v('f_poste', 'Chef de service'); v('f_stat', 'Titulaire');
    v('f_svc', S.services.find(s => s.nom === 'Cardiologie').id); v('f_mat', 'T-9401'); v('f_tel1', '+241 01 02 03 04'); v('f_tel2', '+241 05 06 07 08'); v('f_deb', '2026-01-01'); v('f_fin', '2028-12-31');
    enreg(''); const p = S.personnel.find(x => x.matricule === 'T-9401'); closeM(); return p && {svc:svcNom(p.serviceId), fn:p.fonction, poste:p.poste, statut:p.statutPro, cat:p.categorie};
  });
  ok('Exemple Dr Paul MBA : Cardiologie / Cardiologue / Chef de service ' + JSON.stringify(sauve), sauve && sauve.svc === 'Cardiologie' && sauve.fn === 'Cardiologue' && sauve.poste === 'Chef de service' && sauve.statut === 'Titulaire' && sauve.cat === 'medical');
  // anciennes fiches : « Médecin interne » devient fonction Médecin généraliste + statut Interne
  const mig = await R.evaluate(() => { const p = {fonction:'Infirmier·ère interne', categorie:'paramedical'}; normaliserFiche094(p); return p; });
  ok('Ancienne fiche « Infirmier·ère interne » → ' + mig.fonction + ' / statut ' + mig.statutPro, mig.fonction === "Infirmier diplômé d'État" && mig.statutPro === 'Interne' && mig.poste === 'Agent');

  // ---------- 1 (suite). pointages de la veille non comptés aujourd'hui
  const st = await R.evaluate(() => {
    const p = S.personnel.find(x => x.matricule === 'T-9401'); p.equipe = 'eqA';
    S.pointages.push({pid:p.id, sid:p.serviceId, type:'entree', t:T, ts:Date.now() - 50 * 3600e3});   // il y a 50 h (avant-hier)
    ptsJour.c = null; const a = statut(p).k;
    S.pointages.push({pid:p.id, sid:p.serviceId, type:'entree', t:T, ts:Date.now()}); ptsJour.c = null; const b = statut(p);
    return {a, b:b.dedans};
  });
  ok('Pointage d\'avant-hier ignoré (' + st.a + '), pointage de maintenant compté', ['attente', 'absent'].includes(st.a) && st.b === true);

  // ---------- 4 (suite). sans compte du parcours (MODIFIE 0.9.8 : plus de case « Parcours patient complet »)
  const B = await H.ordinateur(browser, 'b', url);
  await creer(B, 'Clinique Test Sans Parcours', false);
  const sans = await B.evaluate(() => S.comptes.map(c => c.role));
  ok('Sans compte du parcours : seulement DG, DRH, major, administrateur (' + sans.join(',') + ')', sans.every(x => ['admin', 'dg', 'drh', 'major'].includes(x)) && await B.evaluate(() => S.comptes.every(c => S.personnel.some(p => p.id === c.pid))));
  ok('Version 1.1 affichée', (await A.evaluate(() => document.querySelector('.side .foot').textContent)).includes('Version 1.1'));   // MODIFIE 1.1 SIH (avant : 1.0) ; MODIFIE 1.0 (avant : 0.9.9)
  ok('Aucune erreur JS (' + errs.join(' | ') + ')', !errs.length);
  console.log(log.join('\n'));
  await browser.close(); srv.close();
  process.exit(log.some(l => l.startsWith('ÉCHEC')) ? 1 : 0);
})().catch(e => { console.log(log.join('\n')); console.error(e); process.exit(1); });
