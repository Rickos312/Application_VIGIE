// VIGIE 0.9.8 : comptes en arborescence (3 grands comptes, sous-comptes), page Comptes, création de l'hôpital sans formule ni paiement,
// anciens formulaires de création supprimés, droits des nouveaux comptes
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8160;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Hopital Test 098 Libreville';
async function calme(page){
  await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); });
  await page.waitForTimeout(1200); await page.evaluate(() => closeM());
}
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  const errs = []; A.on('pageerror', e => errs.push(e.message));

  // ---------- 1. création de l'hôpital : étape 2 = 3 grands comptes
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  const e2 = await A.evaluate(() => ({cartes:document.querySelectorAll('#cpt_w .cpt-c').length, noms:[...document.querySelectorAll('#cpt_w .cpt-c b')].map(b => b.textContent), ancien:!!document.querySelector('.wbox table.wtab'), pp:!!document.getElementById('w_pp'), formule:document.querySelector('.wsteps').textContent.includes('formule')}));
  ok('Étape 2 : 3 grands comptes (' + e2.noms.join(', ') + ')', e2.cartes === 3 && e2.noms.join('|') === 'Administration|Parcours du patient|Contrôle hygiène qualité');
  ok('Étape 2 : plus d\'ancien tableau (chefs de service, majors) ni de case « Parcours patient complet »', !e2.ancien && !e2.pp);
  ok('Plus d\'étape « Votre formule »', !e2.formule);
  await A.evaluate(() => CPT.wGrand('pp')); await A.waitForTimeout(200);
  const ss = await A.evaluate(() => [...document.querySelectorAll('#cpt_w .cpt-blk h4')].map(h => h.firstChild.textContent.trim()));
  // SUPPRIME 1.0 (kiné/psy) : ok('Parcours du patient : 11 sous-comptes (' + ss.join(', ') + ')', ss.length === 11 && ss[0] === 'Bureau d\'enrôlement' && ss.includes('Brancardier') && ss[10] === 'Autre');
  ok('Parcours du patient : 13 sous-comptes (' + ss.join(', ') + ')', ss.length === 13 && ss[0] === 'Bureau d\'enrôlement' && ss.includes('Brancardier') && ss.includes('Kinésithérapeute') && ss.includes('Psychologue') && ss[12] === 'Autre'); // MODIFIE 1.0 : + Kinésithérapeute et Psychologue
  await A.evaluate(() => CPT.wGrand('')); await A.waitForTimeout(100);
  ok('Bouton retour : les 3 grands comptes', await A.evaluate(() => document.querySelectorAll('#cpt_w .cpt-c').length === 3));
  // validations
  await A.evaluate(() => { CPT.wAjouter('major', 'M. Rodrigue OYONO'); wEtape(1); });
  ok('Major sans service refusé : « ' + await A.evaluate(() => document.getElementById('w_err').textContent) + ' »', await A.evaluate(() => W.step === 2 && /service est obligatoire/.test(document.getElementById('w_err').textContent)));
  await A.evaluate(() => { W.arbo.find(e => e.k === 'major').svc = 'Urgences'; CPT.wAjouter('medecin', 'Pr Alain NZE', {grade:'Professeur'}); wEtape(1); });
  ok('Médecin sans spécialité refusé', await A.evaluate(() => W.step === 2 && /spécialité/.test(document.getElementById('w_err').textContent)));
  await A.evaluate(() => { W.arbo.find(e => e.k === 'medecin').spec = 'Cardiologie';
    CPT.wAjouter('rh', 'Mme Rose ELLA'); CPT.wAjouter('daf', 'M. Hervé MOUSSAVOU'); CPT.wAjouter('adm_autre', 'Mme Nadia BIYOGO', {intitule:'Chargée de communication', svc:'Direction générale'});
    CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Pédiatrie'});
    CPT.wAjouter('infirmier', 'Mme Julie KOUMBA', {svc:'Pédiatrie'}); CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Scanner'}); CPT.wAjouter('pharma', 'M. Eric BEKALE');
    CPT.wAjouter('brancardier', 'M. Paul DIBA'); CPT.wAjouter('chq_surface', 'Mme Odette FOGA'); CPT.wAjouter('chq_info', 'M. Kevin GABA');
    wEtape(1); });
  await A.waitForTimeout(300);
  const e3 = await A.evaluate(() => ({step:W.step, recap:(document.getElementById('cpt_recap') || {}).textContent || '', note:(document.querySelector('.wbox .note') || {}).textContent || ''}));
  ok('Étape 3 : récapitulatif par grand compte', e3.step === 3 && /Administration/.test(e3.recap) && /Parcours du patient/.test(e3.recap) && /Contrôle hygiène qualité/.test(e3.recap) && /Médecin : Cardiologie \(Professeur\)/.test(e3.recap));
  ok('Étape 3 : on entre directement dans l\'hôpital (plus de formule)', /directement/.test(e3.note) && !/formule/.test(e3.note));
  await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const fin = await A.evaluate(() => ({app:document.getElementById('app').style.display !== 'none', user:USER && USER.login, formule:!!document.querySelector('.pformule'), titre:(document.querySelector('#modal h2, #modal .mh b, #modal') || {}).textContent || '', groupes:[...document.querySelectorAll('#modal h3')].map(h => h.textContent), mdp:MDP_PROVISOIRES.slice()}));
  ok('Création : entrée directe dans l\'hôpital, sans formule ni paiement (' + fin.user + ')', fin.app && fin.user === 'admin' && !fin.formule);
  ok('Accès de l\'équipe rangés par grand compte : ' + fin.groupes.join(', '), fin.groupes.join('|') === 'Administration|Parcours du patient|Contrôle hygiène qualité' && /Accès de votre équipe/.test(fin.titre));
  const C = await A.evaluate(() => S.comptes.map(c => { const p = S.personnel.find(x => x.id === c.pid); return {login:c.login, role:c.role, branche:c.branche, sous:c.sous, svc:c.svc || '', spec:c.spec, grade:c.grade, qp:c.qp, labo:c.labo, ex:c.ex, intitule:c.intitule, p:p && {svc:svcNom(p.serviceId), fn:p.fonction}}; }));
  const de = l => C.find(x => x.login === l) || {};
  ok('Identifiants : ' + C.map(x => x.login).join(', '), ['admin', 'dg', 'rh', 'daf', 'enrolement', 'caisse', 'dr.nze', 'dr.mintsa', 'major.urgences', 'infirmier.pediatrie', 'scanner', 'pharmacie', 'brancardier', 'surface', 'informaticien'].every(l => C.some(x => x.login === l)) && C.some(x => /^adm\.chargee/.test(x.login)));
  ok('Chaque compte est rattaché à une fiche du personnel', C.every(x => x.p && x.p.fn));
  ok('Médecin : grade, spécialité, quote-part 25 000 F (Professeur), sans service ; fiche ' + JSON.stringify(de('dr.nze').p), de('dr.nze').grade === 'Professeur' && de('dr.nze').spec === 'Cardiologie' && de('dr.nze').qp === 25000 && !de('dr.nze').svc && de('dr.nze').p.fn === 'Cardiologue');
  ok('Médecin généraliste : quote-part 15 000 F', de('dr.mintsa').qp === 15000 && de('dr.mintsa').grade === 'Généraliste');
  ok('Spécialité absente du parcours : salle de consultation ajoutée', await A.evaluate(() => PP.specs().includes('Cardiologie') && PP.specs().includes('Pédiatrie')));
  ok('Labo : scanner = imagerie', de('scanner').labo === 'Scanner' && de('scanner').ex === 'img' && de('scanner').p.svc === 'Imagerie médicale / Radiologie');
  ok('Major et infirmier : service obligatoire enregistré', de('major.urgences').svc === 'Urgences' && de('infirmier.pediatrie').svc === 'Pédiatrie');
  ok('Autre : intitulé saisi à la main', C.find(x => /^adm\.chargee/.test(x.login)).intitule === 'Chargée de communication');
  ok('Branches : ' + ['dg', 'enrolement', 'surface'].map(l => de(l).branche).join(', '), de('dg').branche === 'adm' && de('enrolement').branche === 'pp' && de('surface').branche === 'chq');
  const PROV = fin.mdp;
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);

  // ---------- 2. anciens formulaires supprimés
  const anc = await A.evaluate(() => ({ajouterCompte:typeof window.ajouterCompte, vgAjouter:typeof VG.ajouter, ppCreer:typeof PP.creerCompte, vFormule:typeof window.vFormule, payer:typeof window.payer, orgParcours:typeof ORG.parcours}));
  ok('Code des anciennes créations supprimé ' + JSON.stringify(anc), Object.values(anc).every(t => t === 'undefined'));
  await A.evaluate(() => go('adm')); await A.waitForTimeout(400);
  ok('Administration : plus de formulaire « Créer un compte », bouton vers la page Comptes', await A.evaluate(() => !document.getElementById('ad_nom') && !!document.querySelector('#view button[onclick="go(\'equipe\')"]')));
  ok('Administration : poste lisible (Labo : Scanner)', await A.locator('#view td:has-text("Labo : Scanner")').count() === 1);
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(500);
  ok('Organisation du parcours : plus de formulaire de création (lien vers Comptes)', await A.evaluate(() => !document.getElementById('pp_cn') && !document.getElementById('pp_cr') && !!document.querySelector('#pp_comptes button[onclick="go(\'equipe\')"]')));

  // ---------- 3. page Comptes
  await A.evaluate(() => go('equipe')); await A.waitForTimeout(400);
  ok('Page « Comptes » : 3 grands comptes', await A.evaluate(() => document.getElementById('title').firstChild.textContent === 'Comptes' && document.querySelectorAll('#view .cpt-c').length === 3));
  await A.evaluate(() => CPT.sous('dg')); await A.waitForTimeout(200);
  ok('DG unique : création bloquée tant qu\'un DG est actif', await A.evaluate(() => !document.getElementById('cpt_prenom') && /existe déjà/.test(document.getElementById('view').textContent)));   // MODIFIE (14/12/2026)
  const n0 = await A.evaluate(() => S.comptes.length);
  await A.evaluate(() => CPT.sous('medecin')); await A.waitForTimeout(200);
  await A.evaluate(() => CPT.creer()); await A.waitForTimeout(200);
  ok('Sans prénom ni nom : compte refusé', await A.evaluate(() => S.comptes.length) === n0);   // MODIFIE (14/12/2026)
  const pid = await A.evaluate(() => { const p = {id:'t98', nom:'ONDO', prenom:'Marie', sexe:'F', fonction:'Gynécologue-obstétricien', poste:'Agent', statutPro:'Titulaire', categorie:'medical', serviceId:S.services.find(s => s.nom === 'Gynécologie-Obstétrique / Maternité').id, matricule:'T-98', equipe:'eqA'}; S.personnel.push(p); save(); render(); return p.id; });
  await A.waitForTimeout(200);
  await A.evaluate(id => { document.getElementById('cpt_civ').value = 'Dr'; document.getElementById('cpt_prenom').value = 'Marie'; document.getElementById('cpt_nom').value = 'Ondo'; document.getElementById('cpt_grade').value = 'Professeur'; CPT.majQp('cpt_'); document.getElementById('cpt_spec').value = 'Gynécologie-Obstétrique / Maternité'; }, pid);   // MODIFIE (14/12/2026) : nom saisi (fiche existante reprise)
  ok('Quote-part proposée selon le grade (Professeur : 25 000)', await A.evaluate(() => document.getElementById('cpt_qp').value === '25000'));
  await A.evaluate(() => { document.getElementById('cpt_qp').value = '30000'; CPT.creer(); }); await A.waitForTimeout(300);
  const cr = await A.evaluate(() => ({codes:[...document.querySelectorAll('#modal code')].map(x => x.textContent), c:S.comptes.find(c => c.pid === 't98')}));
  ok('Médecin créé, rattaché à la fiche existante du même nom : ' + cr.codes.join(' / '), cr.c && cr.c.login === 'dr.ondo' && cr.c.qp === 30000 && cr.c.grade === 'Professeur' && cr.c.nom === 'Dr Marie ONDO' && cr.codes.length === 2);
  ok('La fiche RH garde son service et sa fonction', await A.evaluate(() => { const p = S.personnel.find(x => x.id === 't98'); return svcNom(p.serviceId) === 'Gynécologie-Obstétrique / Maternité' && p.fonction === 'Gynécologue-obstétricien'; }));
  await A.evaluate(() => closeM());
  ok('Journal sans mot de passe', await A.evaluate(c => !S.journal.some(j => j.txt.includes(c)), cr.codes[1]));
  await A.evaluate(() => { CPT.sous('chq_autre'); }); await A.waitForTimeout(200);
  await A.evaluate(() => { document.getElementById('cpt_prenom').value = 'Marie'; document.getElementById('cpt_nom').value = 'ONDO'; CPT.creer(); }); await A.waitForTimeout(200);   // MODIFIE (14/12/2026)
  ok('Autre sans intitulé refusé', await A.evaluate(() => !S.comptes.some(c => c.sous === 'chq_autre')));
  await A.evaluate(() => { document.getElementById('cpt_civ').value = 'Mme'; document.getElementById('cpt_prenom').value = 'Marie'; document.getElementById('cpt_nom').value = 'ONDO'; document.getElementById('cpt_int').value = 'Référente hygiène'; CPT.creer(); }); await A.waitForTimeout(200);   // MODIFIE (14/12/2026)
  ok('Autre (Contrôle hygiène qualité) créé avec son intitulé', await A.evaluate(() => { const c = S.comptes.find(c => c.sous === 'chq_autre'); return c && c.intitule === 'Référente hygiène' && c.role === 'chq_autre'; }));
  await A.evaluate(() => closeM());
  // AJOUTE (14/12/2026) : compte d'une NOUVELLE personne (fiche du personnel créée avec le compte) ; même nom : même fiche
  await A.evaluate(() => { CPT.sous('chq_dt'); }); await A.waitForTimeout(200);
  ok('Formulaire : civilité, prénom, nom ; plus de liste « fichier du personnel »', await A.evaluate(() => !!document.getElementById('cpt_civ') && !!document.getElementById('cpt_prenom') && !!document.getElementById('cpt_nom') && !document.getElementById('cpt_pers') && !document.querySelector('input[name="cpt_mode"]')));
  const np0 = await A.evaluate(() => S.personnel.length);
  await A.evaluate(() => { CPT.creer(); }); await A.waitForTimeout(200);
  ok('Nouvelle personne sans nom : refusée', await A.evaluate(n => S.personnel.length === n && !S.comptes.some(c => c.sous === 'chq_dt'), np0));
  await A.evaluate(() => { document.getElementById('cpt_civ').value = 'Mme'; document.getElementById('cpt_prenom').value = 'nadège'; document.getElementById('cpt_nom').value = 'Boussougou'; CPT.creer(); }); await A.waitForTimeout(300);
  const nd = await A.evaluate(() => { const c = S.comptes.find(c => c.sous === 'chq_dt'), p = c && S.personnel.find(x => x.id === c.pid); return c && p && {nom:c.nom, login:c.login, role:c.role, pn:p.nom, pp:p.prenom, sexe:p.sexe, svc:svcNom(p.serviceId), fn:p.fonction, codes:document.querySelectorAll('#modal code').length}; });
  ok('DT créé pour une nouvelle personne, fiche du personnel créée ' + JSON.stringify(nd), nd && nd.nom === 'Mme Nadège BOUSSOUGOU' && nd.role === 'chq_dt' && nd.pn === 'BOUSSOUGOU' && nd.pp === 'Nadège' && nd.sexe === 'F' && nd.svc === 'Maintenance biomédicale' && nd.fn === 'Technicien biomédical' && nd.codes === 2);
  ok('Journal : fiche du personnel créée', await A.evaluate(() => S.journal.some(j => /Compte créé : Mme Nadège BOUSSOUGOU .*fiche du personnel créée/.test(j.txt))));
  await A.evaluate(() => { closeM(); CPT.sous('chq_elec'); }); await A.waitForTimeout(200);
  await A.evaluate(() => { document.getElementById('cpt_prenom').value = 'Nadège'; document.getElementById('cpt_nom').value = 'BOUSSOUGOU'; CPT.creer(); }); await A.waitForTimeout(200);
  ok('Même prénom et même nom : 2e compte rattaché à la même fiche (pas de doublon)', await A.evaluate(() => { const a = S.comptes.find(c => c.sous === 'chq_dt'), b = S.comptes.find(c => c.sous === 'chq_elec'); return a && b && a.pid === b.pid && S.personnel.filter(p => p.nom === 'BOUSSOUGOU').length === 1 && /existait déjà/.test(document.getElementById('modal').textContent); }));
  await A.evaluate(() => { closeM(); CPT.sous('chq_plomb'); document.getElementById('cpt_civ').value = 'M.'; document.getElementById('cpt_prenom').value = 'Serge'; document.getElementById('cpt_nom').value = 'Mba Obame'; CPT.creer(); }); await A.waitForTimeout(300);
  ok('Plombier (Contrôle hygiène qualité) créé pour une nouvelle personne', await A.evaluate(() => { const c = S.comptes.find(c => c.sous === 'chq_plomb'), p = c && S.personnel.find(x => x.id === c.pid); return c && p && c.nom === 'M. Serge MBA OBAME' && p.sexe === 'H' && svcNom(p.serviceId) === 'Maintenance biomédicale'; }));
  await A.evaluate(() => closeM());
  ok('Cartes des grands comptes : photo sans texte, texte sous la photo', await A.evaluate(() => { const c = document.querySelector('#view .cpt-c'), ph = c.querySelector('.phb'), tx = c.querySelector('.tx'); return !ph.textContent.trim() && ph.getBoundingClientRect().bottom <= tx.getBoundingClientRect().top + 1 && /Administration/.test(tx.textContent); }));
  await A.evaluate(() => { S.comptes.push({login:'chef.urgences', nom:'Dr Jean NDONG', role:'chef', svc:'Urgences', actif:true}); go('equipe'); }); await A.waitForTimeout(300);
  ok('Anciens postes (chef de service) listés à part', await A.evaluate(() => /Anciens postes/.test(document.getElementById('view').textContent)));
  await A.evaluate(() => { S.comptes = S.comptes.filter(c => c.login !== 'chef.urgences'); save(); });
  await A.waitForTimeout(2500);   // envoi en ligne

  // ---------- 4. connexion des nouveaux comptes
  const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const B = await H.ordinateur(browser, 'daf', url);
  await connecter(B, 'daf', mdp('daf'));
  const vb = await B.evaluate(() => ({u:USER && USER.role, v:VIEW, menu:[...document.querySelectorAll('#nav button')].map(b => b.textContent.trim())}));
  // SUPPRIME 0.9.9 : ok('DAF : Caisse et recettes, messagerie, interventions, rapports d\'activité (' + vb.menu.join(', ') + ')', vb.u === 'daf' && vb.v === 'fin' && vb.menu.length === 4 && vb.menu[2] === 'Interventions' && vb.menu[3] === 'Rapports d\'activité');   // MODIFIE 0.9.8 : page Caisse et recettes (caisse.js) ; MODIFIE 14/12/2026 : + Interventions (tickets.js) ; + Rapports d'activité (rapports.js, §3.4)
  // SUPPRIME 1.0 : même contrôle avec 6 menus (sans « Stocks et commandes »)
  // SUPPRIME 1.0 (kiné / psy) : contrôle à 7 menus du DAF (dernier : Stocks et commandes)
  ok('DAF : Caisse et recettes, messagerie, interventions, rapports d\'activité, facturation, dossiers patients, stocks et commandes, kinésithérapie et psychologie (' + vb.menu.join(', ') + ')', vb.u === 'daf' && vb.v === 'fin' && vb.menu.length === 8 && vb.menu[2] === 'Interventions' && vb.menu[3] === 'Rapports d\'activité' && vb.menu[4] === 'Facturation' && vb.menu[5] === 'Dossiers patients' && vb.menu[6] === 'Stocks et commandes' && vb.menu[7] === 'Kinésithérapie et psychologie');   // MODIFIE 1.0 : + Stocks et commandes (stock.js)   // MODIFIE 0.9.9 : + Facturation et Dossiers patients (archives.js)   // MODIFIE 1.0 (20/12/2026) : + Kinésithérapie et psychologie (reeduc.js), 8 menus (avant : 7)
  await B.evaluate(() => go('equipe')); await B.waitForTimeout(300);
  ok('DAF : page Comptes refusée', await B.evaluate(() => VIEW !== 'equipe'));
  const E = await H.ordinateur(browser, 'enrolement', url);
  await connecter(E, 'enrolement', mdp('enrolement'));
  ok('Bureau d\'enrôlement : arrive sur le parcours patient (' + await E.evaluate(() => USER && USER.role + ', ' + VIEW) + ')', await E.evaluate(() => USER && USER.role === 'enrolement' && VIEW === 'parc'));
  const F = await H.ordinateur(browser, 'surface', url);
  await connecter(F, 'surface', mdp('surface'));
  ok('Contrôle hygiène qualité : connexion, page « Interventions » (tickets)', await F.evaluate(() => USER && USER.role === 'chq_surface' && VIEW === 'tic'));   // MODIFIE 14/12/2026 : page d'arrivée = Interventions (tickets.js)
  ok('Description : ' + await F.evaluate(() => descCompte(S.comptes.find(c => c.login === 'surface'))), await F.evaluate(() => descCompte(S.comptes.find(c => c.login === 'surface')) === 'Contrôle hygiène qualité : Technicien de surface'));
  ok('Version affichée 1.1', await A.evaluate(() => document.querySelector('.side .foot').textContent.includes('Version 1.1')));   // MODIFIE 1.1 SIH (avant : 1.0) ; MODIFIE 1.0 (avant : 0.9.9)
  ok('Aucune erreur JavaScript (' + errs.join(' | ') + ')', errs.length === 0);

  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
