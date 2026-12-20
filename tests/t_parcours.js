// Parcours patient de bout en bout : 6 ordinateurs (administrateur, accueil, admission, médecin, laboratoire, hospitalisation)
// 0.9.8 (refonte) : accueil et admission (anciens comptes) partagent la case Enrôlement
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8125, OUT = process.argv[4] || '/tmp';
const log = [], ok = (t, v) => { log.push((v ? 'OK   ' : 'ÉCHEC ') + t); };
async function glisser(page, depuis, vers){
  try{ await page.locator(vers).first().scrollIntoViewIfNeeded({timeout:2000}); }catch(e){}   // 0.9.8 : salle de destination visible (encadré d'aide plus long)
  const a = await page.locator(depuis).first().boundingBox(), b = await page.locator(vers).first().boundingBox();
  if(!a || !b) throw new Error('élément introuvable : ' + (!a ? depuis : vers));
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  for(let i = 1; i <= 12; i++) await page.mouse.move(a.x + a.width / 2 + (b.x + b.width / 2 - a.x - a.width / 2) * i / 12, a.y + a.height / 2 + (b.y + b.height / 2 - a.y - a.height / 2) * i / 12);
  await page.mouse.up();
  await page.waitForTimeout(400);
}
async function connecter(page, hop, login, mdp){
  await page.evaluate(() => vLogin());
  await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [hop, login, H.mdpActuel(mdp)]);   // MODIFIE 0.9.5 : mot de passe choisi si déjà changé
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;   // AJOUTE 0.9.5 : changement obligatoire du mot de passe provisoire
  await calme(page);
}
async function calme(page){
  await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); });
  await page.waitForTimeout(1700);
  await page.evaluate(() => closeM());
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const HOP = 'Clinique Sainte Marie Libreville';
  // --- l'administrateur crée l'établissement
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(300); await A.evaluate(() => { CPT.wAjouter('major', 'Mme Rita OYANE', {svc:'Urgences'}); wEtape(1);   /* MODIFIE 0.9.8 : comptes en arborescence (plus de chef de service) */ }); await A.waitForTimeout(300);
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ }); await A.waitForTimeout(2600);
  await A.evaluate(() => { entrerDG(); }); await A.waitForTimeout(1500); const mdpDG = await A.evaluate(() => (MDP_PROVISOIRES.find(x => x.login === 'dg') || {}).mdp), mdpMajor = await A.evaluate(() => MDP_PROVISOIRES.find(x => /^major/.test(x.login))); await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  // --- organisation du parcours
  await A.evaluate(() => go('parc')); await A.waitForTimeout(500);
  ok('Le parcours non organisé invite à le mettre en place', await A.locator('.pp-warn').count() === 1);
  await A.evaluate(() => PP.vue('org')); await A.waitForTimeout(300);
  await A.fill('#pp_specs', 'Médecine générale\nGynécologie\nPédiatrie');
  await A.click('button:has-text("Enregistrer l\'organisation")'); await A.waitForTimeout(400);
  ok('Organisation enregistrée (3 consultations)', await A.evaluate(() => S.parcours && S.parcours.configure && S.parcours.specs.length === 3));
  await A.evaluate(() => PP.vue('org')); await A.waitForTimeout(300);
  const acces = {};
  async function compte(nom, sous, extra, cle){   // MODIFIE 0.9.8 : création sur la page Comptes (sous-compte du « Parcours du patient »)
    // MODIFIE (14/12/2026) : la personne se saisit sur la page Comptes ; une fiche du même nom est reprise (ici créée d'abord par la RH)
    const pid = await A.evaluate(n => { const d = decoupeNom(n); let p = S.personnel.find(x => x.nom === d.nom && x.prenom === d.prenom);
      if(!p){ p = {id:'t' + uid(), nom:d.nom, prenom:d.prenom, sexe:/^(Mme|Mlle)$/i.test(d.titre) ? 'F' : 'H', fonction:/^Dr$/i.test(d.titre) ? 'Médecin généraliste' : "Agent d'accueil", poste:'Agent', statutPro:'Titulaire', categorie:'medical', serviceId:S.services[0].id, matricule:'T-' + uid(), equipe:'eqA'}; S.personnel.push(p); save(); }
      return p.id; }, nom);
    await A.evaluate(k => { closeM(); go('equipe'); CPT.sous(k); }, sous); await A.waitForTimeout(200);
    await A.evaluate(a => { const d = decoupeNom(a[0]); CPT.creer({civ:d.titre, prenom:d.prenom, nom:d.nom}, a[1]); }, [nom, extra || {}]); await A.waitForTimeout(300);   // MODIFIE (14/12/2026)
    const c = await A.$$eval('#modal code', e => e.map(x => x.textContent));
    acces[cle] = {login:c[0], mdp:c[1]};
    await A.evaluate(() => closeM());
  }
  // MODIFIE 0.9.8 : accueil et admission sont d'anciens postes (on n'en crée plus, ils se connectent toujours) : comptes repris d'un hôpital existant.
  // Le nouveau circuit (bureau d'enrôlement, caisse) est vérifié par t_patient.js.
  async function ancien(nom, role, cle){
    const r = await A.evaluate(a => { const d = decoupeNom(a[0]); const p = {id:'t' + uid(), nom:d.nom, prenom:d.prenom, sexe:/^(Mme|Mlle)$/i.test(d.titre) ? 'F' : 'H', fonction:"Agent d'accueil", poste:'Agent', statutPro:'Titulaire', categorie:'administratif', serviceId:S.services[0].id, matricule:'T-' + uid(), equipe:'eqA'}; S.personnel.push(p);
      const mp = mdpProvisoire(); S.comptes.push(Object.assign({login:a[1], nom:a[0], role:a[1], actif:true, pid:p.id}, hacherMdp(mp))); save(); return {login:a[1], mdp:mp}; }, [nom, role]);
    acces[cle] = r;
  }
  await ancien('Mme Prisca OBAME', 'accueil', 'accueil');   // MODIFIE 0.9.8
  await ancien('M. Landry NZE', 'admission', 'admission');   // MODIFIE 0.9.8
  await compte('Dr Sylvie MINTSA', 'medecin', {spec:'Gynécologie', grade:'Généraliste', qp:15000}, 'medecin:Gynécologie');   // MODIFIE 0.9.8 : grade et quote-part
  await compte('Mme Annick ELLA', 'labo', {labo:'Prise de sang'}, 'examen');   // MODIFIE 0.9.8 : type d'examen
  await compte('Mme Josiane MBA', 'hospit', {}, 'hospit');
  ok('5 comptes créés : ' + Object.values(acces).map(x => x.login).join(', '), Object.keys(acces).length === 5 && Object.values(acces).every(x => x.login && x.mdp));
  await A.waitForTimeout(2500); // envoi en ligne
  await A.screenshot({path: OUT + '/p_org.png', fullPage:true});
  // --- les postes se connectent depuis leurs ordinateurs
  const B = await H.ordinateur(browser, 'accueil', url), C = await H.ordinateur(browser, 'admission', url), D = await H.ordinateur(browser, 'medecin', url), E = await H.ordinateur(browser, 'labo', url), F = await H.ordinateur(browser, 'hospit', url);
  for(const P of [B, C, D, E, F]) await P.setViewportSize({width:1400, height:1300});   // 0.9.8 : case Enrôlement plus haute (bouton fiche) ; le défilement automatique sert aux vrais écrans
  await connecter(B, HOP, acces.accueil.login, acces.accueil.mdp);
  await connecter(C, HOP, acces.admission.login, acces.admission.mdp);
  await connecter(D, HOP, acces['medecin:Gynécologie'].login, acces['medecin:Gynécologie'].mdp);
  await connecter(E, HOP, acces.examen.login, acces.examen.mdp);
  await connecter(F, HOP, acces.hospit.login, acces.hospit.mdp);
  for(const P of [B, C, D, E, F]) ok(P.nom + ' connecté sur « Parcours patient » (' + await P.evaluate(() => USER && USER.role + ', ' + VIEW) + ')', await P.evaluate(() => VIEW === 'parc'));
  ok('Menu de l\'accueil : ' + (await B.$$eval('#nav button', b => b.map(x => x.textContent.trim()))).join(' | '), true);
  // --- accueil : création de 3 patients
  for(const [nom, cat] of [['Mme Edwige ESSONO', 'Femme'], ['M. Davy MOUKETOU', 'Homme'], ['Grâce BEKALE', 'Petite fille']]){
    await B.fill('#pp_nom', nom); await B.click('.pp-cat:has-text("' + cat + '")'); await B.waitForTimeout(500);
  }
  const nums = await B.evaluate(() => Object.values(PP.ST.pts).map(p => p.n).sort());
  ok('3 patients créés à l\'accueil, numéros ' + nums.join(', '), JSON.stringify(nums) === '[1,2,3]');
  await B.screenshot({path: OUT + '/p_accueil.png'});
  // --- MODIFIE 0.9.8 (refonte) : accueil et admission partagent la case Enrôlement : l'ancien compte Admission voit Mme ESSONO sans déplacement
  await C.waitForTimeout(1200);
  ok('Case unique « Enrôlement » (plus de case Admission)', await C.evaluate(() => PP.I.salles().filter(s => s.id === 'accueil' || s.id === 'admission').map(s => s.nom).join() === 'Enrôlement'));
  ok('L\'ancien compte Admission voit Mme ESSONO dans la case Enrôlement', await C.locator('.pp-salle.mine .pp-tok:has-text("ESSONO")').count() === 1);
  // --- admission : vers la consultation de gynécologie
  await glisser(C, '.pp-tok:has-text("ESSONO")', '.pp-dest[data-s="c:gynecologie"]');
  await D.waitForTimeout(1200);
  ok('Le médecin (gynécologie) la voit arriver', await D.locator('.pp-salle.mine .pp-tok:has-text("ESSONO")').count() === 1);
  ok('Formalités notées', await D.evaluate(() => Object.values(PP.ST.pts).find(p => /ESSONO/.test(p.nom)).formalites === true));
  await D.screenshot({path: OUT + '/p_medecin.png'});
  // --- médecin : clic = fiche du patient, prise en charge
  await D.click('.pp-tok:has-text("ESSONO")'); await D.waitForTimeout(300);
  ok('La fiche du patient montre ses étapes', await D.locator('#modal .pp-tl tr').count() >= 3);   // MODIFIE 0.9.8 : plus d'étape Admission
  await D.screenshot({path: OUT + '/p_fiche.png'});
  await D.click('#modal button:has-text("Prendre en charge")'); await D.waitForTimeout(300);
  // --- médecin : vers le laboratoire (choix de l'examen)
  await glisser(D, '.pp-tok:has-text("ESSONO")', '.pp-dest[data-s="x:labo"]');
  ok('Fenêtre de choix des examens', await D.locator('#modal input[name="pp_ex"]').count() >= 3);
  await D.check('#modal input[value="Prise de sang"]'); await D.click('#modal .btn.pri'); await D.waitForTimeout(300);
  await E.waitForTimeout(1200);
  ok('Le laboratoire la voit avec « Prise de sang »', await E.locator('.pp-tok:has-text("ESSONO") .chip:has-text("Prise de sang")').count() === 1);
  // --- laboratoire : retour au médecin avec le bouton « Envoyer vers » (sans glisser, comme sur téléphone)
  await E.click('.pp-tok:has-text("ESSONO")'); await E.waitForTimeout(300);
  await E.selectOption('#pp_dest', 'c:gynecologie'); await E.click('#modal button:has-text("Envoyer")'); await E.waitForTimeout(300);
  await D.waitForTimeout(1200);
  ok('Retour chez le médecin', await D.locator('.pp-salle.mine .pp-tok:has-text("ESSONO")').count() === 1);
  // --- le service déclare ses lits (compte Hospitalisation), le major confirme
  await F.evaluate(() => PP.vue('lits')); await F.waitForTimeout(300);
  const sau = await F.evaluate(() => S.services.find(s => /Urgences/.test(s.nom)).id);
  if(await F.locator('#pp_lsvc').count()) { await F.selectOption('#pp_lsvc', sau); await F.waitForTimeout(200); }
  await F.fill('#pp_lnb', '5'); await F.click('button:has-text("+ Ajouter")');
  await F.fill('#pp_lnb', '2'); await F.selectOption('#pp_ltype', 'passage'); await F.click('button:has-text("+ Ajouter")');
  await F.click('button:has-text("Enregistrer les lits")'); await F.waitForTimeout(400);
  ok('Le service déclare 7 lits (dont 2 de passage), à confirmer', await F.evaluate(s => S.litsSvc[s].lits.length === 7 && !S.litsSvc[s].conf, sau) && await F.locator('.pill:has-text("À confirmer")').count() === 1);
  await F.waitForTimeout(2500);
  const M = await H.ordinateur(browser, 'major', url);
  await connecter(M, HOP, mdpMajor.login, mdpMajor.mdp);
  await M.evaluate(() => { go('parc'); PP.vue('lits'); }); await M.waitForTimeout(600);
  await M.click('button:has-text("Je confirme")'); await M.waitForTimeout(400);
  ok('Le major confirme les 7 lits', await M.evaluate(s => S.litsSvc[s].conf && S.litsSvc[s].conf.nb === 7, sau));
  await M.screenshot({path: OUT + '/p_lits_major.png'});
  await M.waitForTimeout(2500); await D.waitForTimeout(14000); await D.evaluate(() => { closeM(); PP.redessiner(); });
  await F.evaluate(() => PP.vue('salles')); await F.waitForTimeout(300);
  // --- médecin : hospitalisation (choix du lit)
  await glisser(D, '.pp-tok:has-text("ESSONO")', '.pp-dest[data-s="hospit"]');
  ok('Fenêtre de choix du lit', await D.locator('#modal .pp-lit.libre').count() > 0);
  await D.click('#modal #pp_l2'); await D.click('#modal button:has-text("Installer dans ce lit")'); await D.waitForTimeout(300);
  await F.waitForTimeout(1200);
  await F.waitForTimeout(500);
  ok('L\'hospitalisation la voit, lit attribué', await F.locator('.pp-tok:has-text("ESSONO") .chip:has-text("Lit 2")').count() === 1);
  await F.evaluate(() => PP.vue('lits')); await F.waitForTimeout(300);
  ok('Onglet Lits : lit 2 occupé', await F.locator('.pp-lit.occ:has-text("ESSONO")').count() === 1);
  await F.screenshot({path: OUT + '/p_lits.png'});
  await F.evaluate(() => PP.vue('salles')); await F.waitForTimeout(300);
  // --- hospitalisation : vers l'enrôlement pour la sortie (MODIFIE 0.9.8 : refonte)
  await glisser(F, '.pp-tok:has-text("ESSONO")', '.pp-dest[data-s="accueil"]');
  await C.waitForTimeout(1200);
  ok('L\'enrôlement la voit avec « Sortie : formalités »', await C.locator('.pp-tok:has-text("ESSONO") .chip:has-text("Sortie")').count() === 1);
  ok('Le lit est libéré', await C.evaluate(() => !Object.values(PP.ST.pts).find(p => /ESSONO/.test(p.nom)).lit));
  await glisser(C, '.pp-tok:has-text("ESSONO")', '.pp-dest[data-s="sortie"]');
  await C.waitForTimeout(800);
  const live = [...H.STORE.keys()].find(k => k.includes('--parcours--')), hist = [...H.STORE.keys()].find(k => k.includes('--parcours-hist--'));
  ok('Document du parcours en ligne : ' + live, !!live);
  ok('Historique du jour en ligne : ' + hist, !!hist);
  const rec = hist && Object.values(H.STORE.get(hist).data.recs)[0];
  ok('Historique sans nom (n° ' + (rec && rec.num) + ', ' + (rec && rec.et.length) + ' étapes, ' + (rec && rec.tot) + ' min)', rec && !JSON.stringify(rec).includes('ESSONO') && rec.et.length === 6);   // MODIFIE 0.9.8 : une étape de moins (plus de case Admission)
  ok('Le médecin est noté sur sa consultation', rec && rec.et.some(e => e.par === 'Dr Sylvie MINTSA'));
  // --- « Libérer le lit » (transfert) sans passer par l'admission
  await glisser(C, '.pp-tok:has-text("BEKALE")', '.pp-dest[data-s="c:gynecologie"]'); await D.waitForTimeout(1200);
  await glisser(D, '.pp-tok:has-text("BEKALE")', '.pp-dest[data-s="hospit"]'); await D.click('#modal #pp_l3'); await D.click('#modal button:has-text("Installer dans ce lit")'); await F.waitForTimeout(1500);
  await F.click('.pp-tok:has-text("BEKALE")'); await F.waitForTimeout(300);
  await F.click('#modal button:has-text("Libérer le lit")'); await F.selectOption('#pp_lib', 'transfert'); await F.click('#modal .btn.pri:has-text("Libérer le lit")'); await F.waitForTimeout(800);
  const bek = await F.evaluate(() => Object.values(PP.ST.pts).find(p => /BEKALE/.test(p.nom)));
  ok('Libérer le lit (transfert) : lit libre, parcours terminé', bek.fin && !bek.lit && bek.issue === 'transfert');
  // --- les autres patients : vers l'admission, une personne ne peut pas déplacer le patient d'un autre service
  await D.waitForTimeout(1000);
  ok('Le médecin ne peut pas déplacer un patient de l\'enrôlement (lecture seule)', await D.evaluate(() => { PP.ST.tout = true; PP.redessiner(); return document.querySelector('.pp-tok[data-drag="0"]') !== null; }));
  // --- le patient reste anonyme côté laboratoire : survol = titre de l'examen seulement
  // --- direction : supervision et historique
  await A.evaluate(() => { PP.vue('salles'); }); await A.waitForTimeout(1500);
  ok('La direction voit tout le parcours (' + await A.locator('.pp-salle').count() + ' salles)', await A.locator('.pp-salle').count() >= 7);
  await A.screenshot({path: OUT + '/p_direction.png', fullPage:true});
  await A.evaluate(() => PP.vue('hist')); await A.waitForTimeout(1500);
  ok('Historique du jour : ' + await A.locator('.pp-kpi b').first().textContent() + ' patients', (await A.locator('.pp-tbl tr').count()) >= 4);
  await A.screenshot({path: OUT + '/p_hist.png', fullPage:true});
  // --- actualiser la page de l'accueil : la session et la page restent
  await B.reload(); await B.waitForTimeout(2500);
  ok('Accueil après actualisation : ' + await B.evaluate(() => USER ? USER.role + ' sur ' + VIEW : 'déconnecté'), await B.evaluate(() => USER && VIEW === 'parc' && document.querySelectorAll('.pp-tok').length >= 1));
  // --- nouveaux postes dans l'Administration
  await A.evaluate(() => go('adm')); await A.waitForTimeout(400);
  ok('Administration : rôles lisibles', await A.locator('#view td:has-text("Médecin : Gynécologie (Généraliste)")').count() === 1);   // MODIFIE 0.9.8
  await A.evaluate(() => go('equipe')); await A.waitForTimeout(400);
  ok('Page Comptes : 3 grands comptes', await A.locator('#view .cpt-c').count() === 3);   // MODIFIE 0.9.8
  // --- deux postes d'accueil créent des patients en même temps : numéros uniques
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(400);
  await compte('M. Yannick BOUSSOUGOU', 'enrolement', {}, 'accueil');   // MODIFIE 0.9.8 : nouveau compte Bureau d'enrôlement
  await A.waitForTimeout(2500);
  const G = await H.ordinateur(browser, 'accueil2', url);
  await connecter(G, HOP, acces.accueil.login, acces.accueil.mdp);
  async function creer(P, nom){ await P.fill('#pp_nom', nom); await P.click('.pp-cat:has-text("Homme")'); }
  await Promise.all([creer(B, 'Patient B1'), creer(G, 'Patient G1')]);
  await Promise.all([creer(B, 'Patient B2'), creer(G, 'Patient G2')]);
  await Promise.all([creer(B, 'Patient B3'), creer(G, 'Patient G3')]);
  await B.waitForTimeout(1500);
  const tous = Object.values(H.STORE.get(live).data.pts).map(p => p.n).sort((x, y) => x - y);
  ok('Créations simultanées sur 2 accueils : numéros ' + tous.join(', '), new Set(tous).size === tous.length && tous.length === 9);
  // --- MODIFIE 0.9.8 (refonte) : plus de choix « deux services séparés » : l'organisation annonce un seul poste Enrôlement
  await A.evaluate(() => PP.vue('org')); await A.waitForTimeout(300);
  ok('Organisation : un seul poste Enrôlement, plus de choix Accueil / Admission', await A.locator('input[name="pp_comb"]').count() === 0 && /Un seul poste : l'enrôlement fait l'accueil et l'admission/.test(await A.locator('#view').textContent()));
  ok('Enrôlement : la case porte « Nouveau patient (fiche) » et voit la Sortie', await B.locator('.pp-salle.mine:has-text("Enrôlement") button:has-text("Nouveau patient (fiche)")').count() === 1 && await B.locator('.pp-dest[data-s="sortie"]').count() === 1);
  await B.screenshot({path: OUT + '/p_combine.png'});
  // --- le directeur général : seulement le nombre du jour et l'historique, aucun nom
  const DG = await H.ordinateur(browser, 'directeur', url);
  await connecter(DG, HOP, 'dg', mdpDG);
  await DG.evaluate(() => go('dash')); await DG.waitForTimeout(2500);
  const nDG = await DG.locator('#pp_dashn').textContent().catch(() => '');
  ok('Tableau de bord du directeur : ' + nDG + ' patients enregistrés aujourd\'hui', nDG === '9');
  await DG.screenshot({path: OUT + '/p_dg_dash.png'});
  await DG.evaluate(() => go('parc')); await DG.waitForTimeout(1500);
  const onglets = await DG.$$eval('.pp-tabs button', b => b.map(x => x.textContent));
  ok('Parcours patient du directeur : onglets ' + onglets.join(', '), onglets.join() .startsWith('Historique') && !onglets.includes('Organisation') && !onglets.includes('Lits'));
  ok('Le directeur voit les lits par service (sans nom)', await DG.locator('h2:has-text("Lits aujourd")').count() === 1);
  ok('Le directeur ne voit aucun nom de patient', !(await DG.locator('#view').innerText()).match(/ESSONO|MOUKETOU|BEKALE|Patient B1/) && await DG.locator('.pp-tok').count() === 0);
  await DG.screenshot({path: OUT + '/p_dg_hist.png', fullPage:true});
  await DG.evaluate(() => go('equipe')); await DG.waitForTimeout(400);
  ok('Le directeur ne crée pas les comptes', await DG.locator('#view .cpt-c').count() === 0);   // MODIFIE 0.9.8
  // --- aide d'un poste
  await B.evaluate(() => aide()); await B.waitForTimeout(200);
  ok('Aide de l\'accueil', await B.locator('#modal summary:has-text("Créer un patient")').count() === 1);
  await B.evaluate(() => closeM());
  const err = [].concat(A.erreurs, B.erreurs, C.erreurs, D.erreurs, E.erreurs, F.erreurs, G.erreurs, DG.erreurs, M.erreurs);
  ok('Aucune erreur dans les 9 navigateurs' + (err.length ? ' : ' + err.join(' / ') : ''), !err.length);
  console.log(log.join('\n'));
  await browser.close(); srv.close();
})().catch(e => { console.log(log.join('\n')); console.error('ECHEC', e); process.exit(1); });
