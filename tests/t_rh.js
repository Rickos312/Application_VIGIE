// Paie et congés : RH, chef de service et directeur sur 3 ordinateurs, imitation de Firestore
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8140, OUT = process.argv[4] || '/tmp';
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1700); await page.evaluate(() => closeM()); }
async function connecter(page, hop, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [hop, login, H.mdpActuel(mdp)]);   // MODIFIE 0.9.5 : mot de passe choisi si déjà changé
  await page.waitForTimeout(2500); const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n; await calme(page);   // AJOUTE 0.9.5 : changement obligatoire du mot de passe provisoire
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const HOP = 'Polyclinique Marthenica Louis';
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(300);
  await A.evaluate(() => { CPT.wAjouter('rh', 'Mme Rose ELLA'); CPT.wAjouter('major', 'M. Jean NDONG', {svc:'Urgences'}); wEtape(1);   /* MODIFIE 0.9.8 : comptes en arborescence ; le major remplace le chef de service (on n'en crée plus) */ });
  await A.waitForTimeout(300);
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ }); await A.waitForTimeout(2600);
  const mdp = await A.evaluate(() => MDP_PROVISOIRES.slice());
  await A.evaluate(() => entrerDG()); await A.waitForTimeout(1200); await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  // le personnel (comme un import par la RH)
  const pids = await A.evaluate(() => {
    const sv = S.services.find(s => /Urgences/.test(s.nom)) || S.services[0];
    const L = [['MOUSSAVOU', 'Prisca', 'F', 'Infirmier·ère interne'], ['NZÉ', 'Landry', 'H', 'Médecin interne'], ['ONDO', 'Ulrich', 'H', 'Brancardier·ère']];
    const ids = L.map((x, i) => { const p = {id:'t' + i, nom:x[0], prenom:x[1], sexe:x[2], fonction:x[3], categorie:'paramedical', serviceId:sv.id, matricule:'PMB-50' + i, equipe:'eqA', debutValidite:'2025-01-06', finValidite:'2027-12-31'}; S.personnel.push(p); return p.id; });
    save(); return ids;
  });
  await A.waitForTimeout(2500);
  // --- la RH se connecte
  const R = await H.ordinateur(browser, 'rh', url);
  await connecter(R, HOP, 'rh', mdp.find(x => x.login === 'rh').mdp);
  const menu = await R.$$eval('#nav button', b => b.map(x => x.textContent.trim()));
  ok('Menu de la RH : ' + menu.join(' | '), menu.includes('Paie') && menu.includes('Congés'));
  await R.evaluate(() => go('paie')); await R.waitForTimeout(600);
  ok('Page Paie : salariés sans fiche signalés', await R.locator('.pp-warn:has-text("sans fiche de paie")').count() === 1);
  // fiches de paie
  async function fiche(pid, o){
    await R.evaluate(p => RH.editerFiche(p), pid); await R.waitForTimeout(200);
    if(o.mode) await R.selectOption('#rf_mode', o.mode);
    if(o.base) await R.fill('#rf_base', String(o.base));
    if(o.th) await R.fill('#rf_th', String(o.th));
    if(o.sit) await R.selectOption('#rf_sit', o.sit);
    if(o.enf) await R.fill('#rf_enf', String(o.enf));
    await R.fill('#rf_cat', o.cat || 'Catégorie 6');
    for(const [i, pr] of (o.primes || []).entries()){
      if(i > 0) await R.click('#modal button:has-text("+ Ajouter une prime")');
      const row = R.locator('#rf_pr .pp-unit').nth(i);
      await row.locator('.rf_pl').fill(pr[0]); await row.locator('.rf_pm').fill(String(pr[1]));
      if(!pr[2]) await row.locator('.rf_pi').uncheck();
    }
    await R.click('#modal button:has-text("Enregistrer")'); await R.waitForTimeout(300);
  }
  await fiche(pids[0], {base:500000, primes:[['Prime de garde', 25000, true], ['Indemnité de transport', 20000, false]]});
  await fiche(pids[1], {base:300000, sit:'marie', enf:2});
  await fiche(pids[2], {mode:'heure', th:2500});
  ok('3 fiches de paie enregistrées', await R.evaluate(() => Object.keys(S.paie.sal).length === 3));
  // pointages réels datés : Prisca fait un poste de 10 h (2 h sup), Ulrich 6 h payées à l'heure
  await R.evaluate(p => {
    const sid = S.personnel.find(x => x.id === p[0]).serviceId;
    const pt = (pid, type) => { S.pointages.push({pid, sid, type, t:T}); save(); return S.pointages[S.pointages.length - 1]; };
    let e = pt(p[0], 'entree'); e.ts = Date.now() - 10 * 3600e3; pt(p[0], 'sortie');
    e = pt(p[2], 'entree'); e.ts = Date.now() - 6 * 3600e3; pt(p[2], 'sortie');
  }, pids);
  const h = await R.evaluate(m => S.paieHeures[m], await R.evaluate(() => RH.ETAT.mois));
  ok('Heures réelles datées : Prisca ' + (h && h.t0 && h.t0.trav) + ' min dont ' + (h && h.t0 && h.t0.hs) + ' min sup ; Ulrich ' + (h && h.t2 && h.t2.trav) + ' min', h && h.t0 && h.t0.hs === 120 && h.t2.trav === 360);
  // absence validée (formation) pour Prisca, absence en attente pour Landry
  await R.evaluate(p => { const j = new Date(); const d = j.getFullYear() + '-' + String(j.getMonth() + 1).padStart(2, '0') + '-' + String(j.getDate()).padStart(2, '0');
    S.absences.push({id:'ax1', pid:p[0], motif:'Formation', du:d, au:d, statut:'validee', par:'Mme Rose ELLA'}); S.absences.push({id:'ax2', pid:p[1], motif:'Autre (justificatif à fournir)', du:d, au:d, statut:'attente'}); save(); }, pids);
  // avance de 100 000 sur 2 mois pour Prisca
  await R.evaluate(() => RH.vue('avances')); await R.waitForTimeout(300);
  await R.selectOption('#ra_p', pids[0]); await R.fill('#ra_mt', '100000'); await R.fill('#ra_nb', '2');
  await R.click('button:has-text("Enregistrer l\'avance")'); await R.waitForTimeout(300);
  ok('Avance enregistrée (2 mois)', await R.evaluate(() => S.paie.avances.length === 1));
  // éléments du mois : 1 jour non justifié pour Landry
  await R.evaluate(() => RH.vue('bulletins')); await R.waitForTimeout(800);
  ok('Absence en attente signalée avant clôture', await R.locator('.pp-warn:has-text("en attente de justificatif")').count() === 1);
  await R.evaluate(p => RH.elements(p), pids[1]); await R.waitForTimeout(300);
  await R.fill('#rh_nj', '1'); await R.click('#modal button:has-text("Enregistrer et recalculer")'); await R.waitForTimeout(800);
  // calculs
  const b0 = await R.evaluate(p => RH.bulletin(p, RH.ETAT.mois), pids[0]);
  ok('Prisca : brut ' + b0.brut + ' (attendu 532 212)', b0.brut === 532212);
  ok('Prisca : cotisations salariales ' + b0.totSal + ' (attendu 37 255), patronales ' + b0.totPat + ' (attendu 117 619)', b0.totSal === 37255 && b0.totPat === 117619);
  ok('Prisca : IRPP ' + b0.irpp + ' (attendu 38 683), TCS ' + b0.tcs + ' (attendu 19 111)', b0.irpp === 38683 && b0.tcs === 19111);
  ok('Prisca : avance retenue ' + (b0.retenues[0] || {}).mt + ', transport ' + (b0.ajouts[0] || {}).mt + ', net ' + b0.net + ' (attendu 407 163)', b0.net === 407163);
  ok('Prisca : 1 jour d\'absence justifiée, payé (pas de retenue)', b0.e.absJust === 1 && !b0.lignes.some(l => /Absences non justifiées/.test(l.lib)));
  const b1 = await R.evaluate(p => RH.bulletin(p, RH.ETAT.mois), pids[1]);
  ok('Landry (marié, 2 enfants = 3 parts) : 1 jour non justifié retenu, brut ' + b1.brut + ' (attendu 288 462), IRPP ' + b1.irpp + ', TCS ' + b1.tcs + ' (attendu 6 923)', b1.brut === 288462 && b1.sal.parts === 3 && b1.irpp === 0 && b1.tcs === 6923);
  const b2 = await R.evaluate(p => RH.bulletin(p, RH.ETAT.mois), pids[2]);
  ok('Ulrich (à l\'heure) : 6 h × 2 500 = brut ' + b2.brut, b2.brut === 15000);
  await R.screenshot({path: OUT + '/r_bulletins.png', fullPage:true});
  // bulletin imprimable
  const [win] = await Promise.all([R.context().waitForEvent('page'), R.evaluate(p => RH.voir(p), pids[0])]);
  await win.waitForLoadState(); await win.waitForTimeout(300);
  ok('Bulletin imprimable ouvert (net à payer affiché)', (await win.content()).includes('407 163') && (await win.content()).includes('SALAIRE BRUT'));
  await win.screenshot({path: OUT + '/r_bulletin.png', fullPage:true});
  await win.close();
  // congés : le major fait une demande, la RH valide (MODIFIE 0.9.8 : on ne crée plus de chef de service)
  const C = await H.ordinateur(browser, 'major', url);
  const chef = mdp.find(x => /^major/.test(x.login));
  await connecter(C, HOP, chef.login, chef.mdp);
  const menuC = await C.$$eval('#nav button', b => b.map(x => x.textContent.trim()));
  ok('Menu du major : Congés oui, Paie non', menuC.includes('Congés') && !menuC.includes('Paie'));
  await C.evaluate(() => { go('conges'); RH.cvue('nouvelle'); }); await C.waitForTimeout(400);
  const persChef = await C.$$eval('#rc_p option', o => o.length - 1);
  await C.selectOption('#rc_p', pids[0]);
  await C.evaluate(() => { const d = new Date(); const f = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); const a = new Date(d.getTime() + 864e5 * 7); let b = new Date(a); b.setDate(b.getDate() + 3); document.getElementById('rc_du').value = f(a); document.getElementById('rc_au').value = f(b); RH.majJours(); });
  const info = await C.locator('#rc_info').textContent();
  await C.click('button:has-text("Envoyer la demande aux RH")'); await C.waitForTimeout(2500);
  ok('Le major voit ' + persChef + ' personnes de son service et envoie la demande (' + info.split('.')[0] + ')', persChef >= 3 && await C.evaluate(() => S.conges.length === 1));
  await R.waitForTimeout(16000); // synchronisation (toutes les 15 s)
  await R.evaluate(() => { closeM(); go('conges'); RH.cvue('demandes'); }); await R.waitForTimeout(500);
  ok('La RH reçoit la demande', await R.locator('button:has-text("Valider")').count() === 1);
  await R.click('button:has-text("Valider")'); await R.waitForTimeout(400);
  ok('Congé validé = absence justifiée dans VIGIE', await R.evaluate(() => S.conges[0].statut === 'validee' && S.absences.some(a => a.conge === S.conges[0].id && a.statut === 'validee')));
  await R.evaluate(() => RH.cvue('soldes')); await R.waitForTimeout(300);
  const solde = await R.evaluate(p => RH.droits(p), pids[0]);
  ok('Droits de Prisca : acquis ' + solde.acquis + ' j, pris ' + solde.pris + ' j, solde ' + solde.solde + ' j', solde.pris > 0 && solde.solde === solde.acquis - solde.pris);
  await R.screenshot({path: OUT + '/r_soldes.png'});
  await R.evaluate(() => RH.cvue('demandes')); await R.waitForTimeout(300);
  const [fc] = await Promise.all([R.context().waitForEvent('page'), R.click('button:has-text("Fiche de congé")')]);
  await fc.waitForLoadState(); ok('Fiche de congé imprimable', (await fc.content()).includes('FICHE DE CONGÉ')); await fc.screenshot({path: OUT + '/r_fiche_conge.png', fullPage:true}); await fc.close();
  // clôture et livre de paie
  await R.evaluate(() => { go('paie'); RH.vue('bulletins'); }); await R.waitForTimeout(800);
  await R.click('button:has-text("Clôturer la paie du mois")'); await R.click('#modal button:has-text("Clôturer")'); await R.waitForTimeout(1200);
  const docPaie = [...H.STORE.keys()].find(k => k.includes('--paie--'));
  ok('Paie clôturée et copie figée en ligne : ' + docPaie, !!docPaie && Object.keys(H.STORE.get(docPaie).data.bulletins).length === 3);
  await R.evaluate(() => RH.vue('livre')); await R.waitForTimeout(800);
  ok('Livre de paie : 3 lignes + total', await R.locator('.pp-tbl tr').count() === 5);
  await R.screenshot({path: OUT + '/r_livre.png', fullPage:true});
  // le directeur voit la paie ; actualisation de la page
  await R.reload(); await R.waitForTimeout(2000);
  ok('RH après actualisation : ' + await R.evaluate(() => USER ? USER.role + ' sur ' + VIEW : 'déconnecté'), await R.evaluate(() => USER && VIEW === 'paie'));
  await A.evaluate(() => { closeM(); go('paie'); }); await A.waitForTimeout(800);
  ok('L\'administrateur n\'a pas la page Paie (0.9.5)', await A.locator('.pp-tabs button:has-text("Bulletins du mois")').count() === 0 && await A.evaluate(() => VIEW !== 'paie'));   // MODIFIE 0.9.5 : plus de Paie pour l'administrateur
  await R.evaluate(() => { closeM(); aide(); }); await R.waitForTimeout(200);
  ok('Aide RH : thème paie', await R.locator('#modal summary:has-text("Préparer la paie")').count() === 1);
  const err = [].concat(A.erreurs, R.erreurs, C.erreurs);
  ok('Aucune erreur dans les navigateurs' + (err.length ? ' : ' + err.join(' / ') : ''), !err.length);
  console.log(log.join('\n'));
  await browser.close(); srv.close();
})().catch(e => { console.log(log.join('\n')); console.error('ECHEC', e); process.exit(1); });
