// VIGIE 0.10 : caisse (avances, reste à payer, compte ouvert), décisions du DG sur demande du DAF,
// ayant droit, renseignements cliniques vers le laboratoire, stock pharmacie et laboratoire.
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8131, OUT = process.argv[4] || '/tmp';
const log = [], ok = (t, v) => { log.push((v ? 'OK   ' : 'ÉCHEC ') + t); };
async function connecter(page, hop, login, mdp){
  await page.evaluate(() => vLogin());
  await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [hop, login, mdp]);
  await page.waitForTimeout(2500);
  await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); });
  await page.waitForTimeout(1500);
  await page.evaluate(() => closeM());
}
const pt = (page, re) => page.evaluate(r => { const p = Object.values(PP.ST.pts).find(x => new RegExp(r).test(x.nom)); return p ? JSON.parse(JSON.stringify(p)) : null; }, re);
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const HOP = 'Centre Medical Akanda';
  // --- création de l'établissement
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(300); await A.evaluate(() => wEtape(1)); await A.waitForTimeout(300);
  await A.evaluate(() => { wTerminer(); choisirFormule('an1'); payer(); }); await A.waitForTimeout(2600);
  await A.evaluate(() => { entrerDG(); }); await A.waitForTimeout(1500);
  const mdpDG = await A.evaluate(() => (MDP_PROVISOIRES.find(x => x.login === 'dg') || {}).mdp);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); });
  await A.evaluate(() => { S.tutos = S.tutos || {}; S.tutos[USER.login] = {vu:true, masquer:true}; closeM(); }); await A.waitForTimeout(1500); await A.evaluate(() => closeM());
  // --- parcours, tarifs, comptes
  await A.evaluate(() => { go('parc'); PP.vue('org'); }); await A.waitForTimeout(300);
  await A.fill('#pp_specs', 'Médecine générale\nPédiatrie');
  await A.click('button:has-text("Enregistrer l\'organisation")'); await A.waitForTimeout(400);
  ok('Menu de l\'administrateur : Caisse et Stock', await A.evaluate(() => ROLES.admin.menu.includes('caisse') && ROLES.admin.menu.includes('stock')));
  await A.evaluate(() => { go('caisse'); CA.vue('tarifs'); }); await A.waitForTimeout(300);
  await A.fill('.ca-px[data-k="consDef"]', '5000');
  await A.fill('.ca-px[data-k="cons:Pédiatrie"]', '7000');
  await A.fill('.ca-px[data-k="ex:Prise de sang"]', '3000');
  await A.fill('#ca_actes', 'Pansement simple ; 2000\nCertificat médical ; 5000');
  await A.click('button:has-text("Enregistrer les tarifs")'); await A.waitForTimeout(300);
  ok('Tarifs enregistrés (consultation 5 000, pédiatrie 7 000, prise de sang 3 000, 2 actes)', await A.evaluate(() => S.tarifs.consDef === 5000 && S.tarifs.cons['Pédiatrie'] === 7000 && S.tarifs.ex['Prise de sang'] === 3000 && S.tarifs.actes.length === 2));
  await A.evaluate(() => { go('parc'); PP.vue('org'); }); await A.waitForTimeout(300);
  const acces = {};
  async function compte(nom, role, extra){
    await A.fill('#pp_cn', nom); await A.selectOption('#pp_cr', role);
    if(extra && extra.spec) await A.selectOption('#pp_cs', extra.spec);
    if(extra && extra.ex) await A.selectOption('#pp_ce', extra.ex);
    await A.click('button:has-text("Créer le compte")'); await A.waitForTimeout(300);
    const c = await A.$$eval('#modal code', e => e.map(x => x.textContent));
    acces[role] = {login:c[0], mdp:c[1]};
    await A.evaluate(() => closeM());
  }
  ok('Postes Caisse et DAF proposés à la création de compte', await A.locator('#pp_cr option[value="caisse"]').count() === 1 && await A.locator('#pp_cr option[value="daf"]').count() === 1);
  await compte('Mme Prisca OBAME', 'accueil');
  await compte('M. Landry NZE', 'admission');
  await compte('Dr Sylvie MINTSA', 'medecin', {spec:'Médecine générale'});
  await compte('Mme Annick ELLA', 'examen', {ex:'labo'});
  await compte('M. Serge MBOUMBA', 'pharma');
  await compte('Mme Odile KOUMBA', 'caisse');
  await compte('M. Fabrice NDONG', 'daf');
  ok('7 comptes créés : ' + Object.values(acces).map(x => x.login).join(', '), Object.keys(acces).length === 7 && acces.daf.login === 'daf' && acces.caisse.login === 'caisse');
  await A.waitForTimeout(2500);
  const B = await H.ordinateur(browser, 'accueil', url), C = await H.ordinateur(browser, 'admission', url), D = await H.ordinateur(browser, 'medecin', url),
    E = await H.ordinateur(browser, 'labo', url), P = await H.ordinateur(browser, 'pharma', url), K = await H.ordinateur(browser, 'caisse', url), F = await H.ordinateur(browser, 'daf', url), G = await H.ordinateur(browser, 'dg', url);
  await connecter(B, HOP, acces.accueil.login, acces.accueil.mdp);
  await connecter(C, HOP, acces.admission.login, acces.admission.mdp);
  await connecter(D, HOP, acces.medecin.login, acces.medecin.mdp);
  await connecter(E, HOP, acces.examen.login, acces.examen.mdp);
  await connecter(P, HOP, acces.pharma.login, acces.pharma.mdp);
  await connecter(K, HOP, acces.caisse.login, acces.caisse.mdp);
  await connecter(F, HOP, acces.daf.login, acces.daf.mdp);
  await connecter(G, HOP, 'dg', mdpDG);
  ok('Menus : caisse ' + await K.evaluate(() => ROLES[USER.role].menu.join(',')) + ' · daf ' + await F.evaluate(() => ROLES[USER.role].menu.join(',')) + ' · pharmacie ' + await P.evaluate(() => ROLES[USER.role].menu.join(',')),
    await K.evaluate(() => VIEW === 'caisse') && await F.evaluate(() => VIEW === 'caisse' && ROLES.daf.menu.includes('stock')) && await P.evaluate(() => ROLES.pharma.menu.includes('stock')) && await C.evaluate(() => ROLES.admission.menu.includes('caisse')));

  // --- 1. accueil : ayant droit
  await B.fill('#pp_nom', 'M. Davy MOUKETOU'); await B.click('.pp-cat:has-text("Homme")'); await B.waitForTimeout(400);
  ok('Sans ayant droit : l\'accueil est prévenu', await B.locator('#modal:has-text("Ayant droit non renseigné")').count() === 1);
  await B.click('#modal button:has-text("Le renseigner")'); await B.waitForTimeout(200);
  await B.fill('#pp_tel', '+241 77 12 34 56'); await B.fill('#pp_adt', '+241 77 12 34 56'); await B.click('.pp-cat:has-text("Homme")'); await B.waitForTimeout(300);
  ok('Même numéro pour le patient et l\'ayant droit : refusé', await B.evaluate(() => !Object.values(PP.ST.pts).length));
  await B.fill('#pp_adn', 'Mme Rose MOUKETOU'); await B.fill('#pp_adl', 'Épouse'); await B.fill('#pp_adt', '066 98 76 54'); await B.click('.pp-cat:has-text("Homme")'); await B.waitForTimeout(800);
  let p = await pt(B, 'MOUKETOU');
  ok('Patient créé avec téléphone et ayant droit (' + (p && p.ad && p.ad.nom + ', ' + p.ad.lien + ', ' + p.ad.tel) + ')', p && p.tel === '+241 77 12 34 56' && p.ad.tel === '066 98 76 54' && p.ad.lien === 'Épouse');
  await B.fill('#pp_nom', 'Grâce BEKALE'); await B.click('.pp-cat:has-text("Petite fille")'); await B.waitForTimeout(300);
  await B.click('#modal button:has-text("Créer sans ayant droit")'); await B.waitForTimeout(800);
  ok('Création possible sans ayant droit (urgence)', !!(await pt(B, 'BEKALE')));
  await B.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.deplacer(p.id, 'admission'); });
  await C.waitForTimeout(1500);

  // --- 2. admission : avance avant la consultation
  await C.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); CA.facture(p.id); }); await C.waitForTimeout(300);
  ok('Facture ouverte avec les coordonnées de l\'ayant droit', await C.locator('#modal .pp-kbox:has-text("Mme Rose MOUKETOU")').count() === 1);
  await C.selectOption('#ca_type', 'avance'); await C.fill('#ca_m', '10000'); await C.selectOption('#ca_mode', 'airtel');
  await C.click('#modal button:has-text("Enregistrer le paiement")'); await C.waitForTimeout(300);
  ok('Mobile Money sans référence : refusé', await C.evaluate(() => !Object.keys((Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)).fac || {}).pay || {}).length));
  await C.fill('#ca_ref', 'AM2612180001'); await C.click('#modal button:has-text("Enregistrer le paiement")'); await C.waitForTimeout(400);
  p = await pt(C, 'MOUKETOU');
  ok('Avance de 10 000 FCFA (Airtel Money) enregistrée avant tout acte', await C.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); const c = CA.calc(p); return c.verse === 10000 && c.total === 0 && c.reste === -10000; }));
  ok('Affichage « Avance disponible »', await C.locator('#modal .ca-a:has-text("Avance disponible")').count() >= 1);
  await C.evaluate(() => closeM());
  await C.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.deplacer(p.id, 'c:medecine-generale'); }); await D.waitForTimeout(1500);
  p = await pt(D, 'MOUKETOU');
  ok('Consultation facturée automatiquement (5 000 FCFA)', p && Object.values(p.fac.l).some(l => l.src === 'cons' && l.pu === 5000));

  // --- 3. médecin : examens + renseignements cliniques vers le laboratoire
  await D.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.demander(p.id, 'x:labo'); }); await D.waitForTimeout(300);
  ok('Le médecin peut écrire des renseignements cliniques', await D.locator('#modal #pp_clin').count() === 1);
  await D.check('#modal input[value="Prise de sang"]'); await D.check('#modal input[value="Bilan sanguin"]');
  await D.fill('#pp_clin', 'Fièvre à 39 °C depuis 3 jours, céphalées. Suspicion de paludisme. Sous paracétamol.');
  await D.click('#modal .btn.pri'); await D.waitForTimeout(300);
  await E.waitForTimeout(1500);
  ok('Le laboratoire voit la pastille « Renseignements cliniques »', await E.locator('.pp-tok:has-text("MOUKETOU") .chip:has-text("Renseignements cliniques")').count() === 1);
  await E.click('.pp-tok:has-text("MOUKETOU")'); await E.waitForTimeout(300);
  ok('Le laboratoire lit les renseignements du médecin', await E.locator('#modal .pp-clin:has-text("Suspicion de paludisme")').count() === 1);
  await E.evaluate(() => closeM());
  ok('L\'admission ne voit pas les renseignements cliniques', await C.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.ouvrir(p.id); const r = !document.querySelector('#modal .pp-clin') && !/paludisme/.test(document.getElementById('modal').textContent); closeM(); return r; }));
  ok('La caisse ne voit pas les renseignements cliniques', await K.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); CA.facture(p.id); const r = !/paludisme/.test(document.getElementById('modal').textContent); closeM(); return r; }));
  p = await pt(E, 'MOUKETOU');
  ok('Prise de sang facturée (3 000), bilan sanguin sans tarif : non facturé', Object.values(p.fac.l).filter(l => l.src === 'ex').length === 1 && Object.values(p.fac.l).some(l => l.lib === 'Examen : Prise de sang' && l.pu === 3000));

  // --- 4. stock du laboratoire et de la pharmacie
  await E.evaluate(() => go('stock')); await E.waitForTimeout(400);
  ok('Stock du laboratoire : catégories produits actifs et consommables', await E.locator('.sk-cats button:has-text("Produits actifs")').count() === 1 && await E.locator('.sk-cats button:has-text("Consommables")').count() === 1 && await E.locator('.sk-cats button:has-text("Médicaments")').count() === 0);
  await E.click('button:has-text("Nouvel article")'); await E.waitForTimeout(200);
  await E.fill('#sk_nom', 'Test de diagnostic rapide paludisme'); await E.selectOption('#sk_cat', 'reactif'); await E.fill('#sk_unite', 'test'); await E.fill('#sk_prix', '1500'); await E.fill('#sk_achat', '800'); await E.fill('#sk_seuil', '10'); await E.fill('#sk_qte', '25');
  await E.click('#modal button:has-text("Enregistrer")'); await E.waitForTimeout(800);
  await E.click('button:has-text("Nouvel article")'); await E.waitForTimeout(200);
  await E.fill('#sk_nom', 'Tube EDTA'); await E.selectOption('#sk_cat', 'consommable'); await E.fill('#sk_unite', 'pièce'); await E.fill('#sk_qte', '100'); await E.fill('#sk_seuil', '20');
  await E.click('#modal button:has-text("Enregistrer")'); await E.waitForTimeout(800);
  ok('2 articles du laboratoire créés', await E.evaluate(() => document.querySelectorAll('#sk_tab tr').length === 3));
  await E.evaluate(() => { go('parc'); }); await E.waitForTimeout(300);
  await E.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.ouvrir(p.id); }); await E.waitForTimeout(200);
  await E.click('#modal button:has-text("Produits utilisés")'); await E.waitForTimeout(300);
  ok('Produits utilisés : non facturés par défaut au laboratoire', await E.evaluate(() => !document.getElementById('sk_fact').checked));
  await E.evaluate(() => { const s = document.querySelector('.sk_da'); s.value = [...s.options].find(o => /EDTA/.test(o.text)).value; document.querySelector('.sk_dq').value = 2; });
  await E.click('#modal button:has-text("Valider")'); await E.waitForTimeout(1200);
  ok('Tube EDTA : 100 → 98', (Object.values(H.STORE.get([...H.STORE.keys()].find(k => k.includes('--stock--'))).data.arts).find(a => /EDTA/.test(a.nom)) || {}).qte === 98);
  await E.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.deplacer(p.id, 'c:medecine-generale'); }); await D.waitForTimeout(1500);
  // pharmacie
  await P.evaluate(() => go('stock')); await P.waitForTimeout(400);
  ok('Stock de la pharmacie : médicaments, produits réactifs, consommables', await P.locator('.sk-cats button').count() === 4 && await P.locator('.sk-cats button:has-text("Médicaments")').count() === 1);
  for(const [nom, cat, prix, q, per] of [['Artéméther-luméfantrine', 'medicament', 2500, 30, ''], ['Paracétamol 500 mg', 'medicament', 500, 4, ''], ['Seringue 5 ml', 'consommable', 200, 200, ''], ['Amoxicilline 500 mg', 'medicament', 1800, 10, '2026-01-10']]){
    await P.click('button:has-text("Nouvel article")'); await P.waitForTimeout(200);
    await P.fill('#sk_nom', nom); await P.selectOption('#sk_cat', cat); await P.fill('#sk_prix', String(prix)); await P.fill('#sk_qte', String(q)); await P.fill('#sk_seuil', '5'); if(per) await P.fill('#sk_per', per);
    await P.click('#modal button:has-text("Enregistrer")'); await P.waitForTimeout(700);
  }
  ok('4 articles en pharmacie, 3 médicaments actifs', await P.evaluate(() => document.querySelectorAll('#sk_tab tr').length === 5) && /3/.test(await P.locator('.pp-kpi:has-text("Médicaments") b').first().textContent()));
  await P.evaluate(() => SK.vue('alertes')); await P.waitForTimeout(300);
  ok('Alertes : sous le seuil (paracétamol) et périmé (amoxicilline)', await P.locator('.card:has-text("Sous le seuil") td:has-text("Paracétamol")').count() === 1 && await P.locator('.card:has-text("Périmés") td:has-text("Amoxicilline")').count() === 1);
  await P.evaluate(() => SK.vue('arts')); await P.waitForTimeout(200);
  await P.evaluate(() => { const r = [...document.querySelectorAll('#sk_tab tr')].find(t => /Seringue/.test(t.textContent)); r.querySelector('button').click(); }); await P.waitForTimeout(200);
  await P.fill('#sk_mq', '50'); await P.fill('#sk_mf', 'UBIPHARM'); await P.click('#modal button:has-text("Enregistrer")'); await P.waitForTimeout(800);
  ok('Entrée de 50 seringues (200 → 250)', await P.evaluate(() => /250/.test([...document.querySelectorAll('#sk_tab tr')].find(t => /Seringue/.test(t.textContent)).textContent)));
  // médecin -> pharmacie -> délivrance
  await D.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.deplacer(p.id, 'pharma'); }); await P.waitForTimeout(1500);
  await P.evaluate(() => go('parc')); await P.waitForTimeout(400);
  await P.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.ouvrir(p.id); }); await P.waitForTimeout(200);
  await P.click('#modal button:has-text("Délivrer des produits")'); await P.waitForTimeout(300);
  ok('Article périmé non proposé à la délivrance', await P.evaluate(() => ![...document.querySelectorAll('.sk_da option')].some(o => /Amoxicilline/.test(o.text))));
  await P.evaluate(() => { const s = document.querySelector('.sk_da'); s.value = [...s.options].find(o => /Artéméther/.test(o.text)).value; document.querySelector('.sk_dq').value = 1; SK.ligneDl(); const s2 = document.querySelectorAll('.sk_da')[1]; s2.value = [...s2.options].find(o => /Paracétamol/.test(o.text)).value; document.querySelectorAll('.sk_dq')[1].value = 9; });
  await P.click('#modal button:has-text("Valider")'); await P.waitForTimeout(800);
  ok('Délivrance refusée si stock insuffisant (9 paracétamols pour 4)', await P.locator('#modal button:has-text("Valider")').count() === 1);
  await P.evaluate(() => { document.querySelectorAll('.sk_dq')[1].value = 2; });
  await P.click('#modal button:has-text("Valider")'); await P.waitForTimeout(1200);
  p = await pt(P, 'MOUKETOU');
  ok('Médicaments ajoutés à la facture (2 500 + 2 × 500)', Object.values(p.fac.l).filter(l => l.src === 'pharma').reduce((s, l) => s + l.pu * l.q, 0) === 3500);
  const arts = Object.values(H.STORE.get([...H.STORE.keys()].find(k => k.includes('--stock--'))).data.arts);
  ok('Stock en ligne : artéméther 30 → 29, paracétamol 4 → 2', arts.find(a => /Artéméther/.test(a.nom)).qte === 29 && arts.find(a => /Paracétamol/.test(a.nom)).qte === 2);
  const mvtK = [...H.STORE.keys()].find(k => k.includes('--stock-mvt--'));
  ok('Mouvements du mois en ligne (' + (mvtK && Object.keys(H.STORE.get(mvtK).data.mvt).length) + '), avec le n° du patient et sans son nom', mvtK && Object.values(H.STORE.get(mvtK).data.mvt).some(m => m.type === 'patient' && m.num) && !JSON.stringify(H.STORE.get(mvtK).data).includes('MOUKETOU'));
  await P.evaluate(() => { closeM(); const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.deplacer(p.id, 'admission'); }); await C.waitForTimeout(1500);

  // --- 5. sortie avec reste à payer : part sans payer
  p = await pt(C, 'MOUKETOU');
  const tot = await C.evaluate(() => CA.calc(Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom))));
  ok('Total ' + tot.total + ' (5 000 + 3 000 + 3 500), versé ' + tot.verse + ', reste ' + tot.reste, tot.total === 11500 && tot.verse === 10000 && tot.reste === 1500);
  await C.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); PP.demander(p.id, 'sortie'); }); await C.waitForTimeout(300);
  ok('Sortie : la caisse est prévenue du reste à payer', await C.locator('#modal:has-text("Reste à payer : 1")').count() === 1);
  await C.click('#modal button:has-text("Part sans payer")'); await C.waitForTimeout(800);
  p = await pt(C, 'MOUKETOU');
  ok('Patient sorti, compte ouvert (paiement manquant)', p.fin && p.fac.imp);
  await K.evaluate(() => { CA.vue('impayes'); }); await K.waitForTimeout(1500); await K.evaluate(() => CA.vue('impayes')); await K.waitForTimeout(300);
  ok('Caisse : compte en rouge avec l\'ayant droit à appeler', await K.locator('tr.ca-rouge:has-text("MOUKETOU"):has-text("Mme Rose MOUKETOU")').count() === 1 && await K.locator('tr.ca-rouge a[href="tel:066987654"]').count() === 1);
  await C.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom)); p.fin = Date.now() - 3 * 864e5; PP.I.nettoyer(); });
  ok('Après 3 jours, le compte ouvert n\'est pas effacé', !!(await pt(C, 'MOUKETOU')));
  ok('Le patient sans dette est effacé 24 h après sa sortie (contrôle)', await C.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /BEKALE/.test(x.nom)); p.fin = Date.now() - 2 * 864e5; p.sal = 'fin'; PP.I.nettoyer(); return !Object.values(PP.ST.pts).some(x => /BEKALE/.test(x.nom)); }));
  // revient à l'accueil sous le même nom
  await B.waitForTimeout(1200);
  await B.fill('#pp_nom', 'M. Davy Mouketou'); await B.fill('#pp_adt', '066 98 76 54'); await B.click('.pp-cat:has-text("Homme")'); await B.waitForTimeout(900);
  ok('Accueil : alerte « Paiement manquant au même nom »', await B.locator('#modal:has-text("Paiement manquant au même nom")').count() === 1);
  await B.evaluate(() => closeM());

  // --- 6. annuler / supprimer / réduire : seul le DG, sur demande du DAF
  await K.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom) && x.fin); CA.facture(p.id); }); await K.waitForTimeout(300);
  ok('La caisse ne peut ni annuler, ni supprimer, ni réduire', await K.locator('#modal button:has-text("Supprimer"), #modal button:has-text("Réduire"), #modal button:has-text("annulation")').count() === 0);
  await K.evaluate(() => closeM());
  ok('L\'administrateur non plus', await A.evaluate(() => { go('caisse'); const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom) && x.fin); CA.facture(p.id); const n = document.querySelectorAll('#modal button').length && [...document.querySelectorAll('#modal button')].filter(b => /Supprimer|Réduire|annulation/.test(b.textContent)).length; closeM(); return n === 0; }));
  ok('Décision directe sans être DG : refusée', await F.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom) && x.fin); CA.decider(p.id, 'x', true); return !p.fac.annulee; }));
  await F.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom) && x.fin); CA.facture(p.id); }); await F.waitForTimeout(300);
  ok('Le DAF voit les boutons de demande au DG', await F.locator('#modal button:has-text("Demander l\'annulation")').count() === 1 && await F.locator('#modal button:has-text("Supprimer…")').count() >= 3);
  // DAF : supprimer le bilan… la prise de sang (erreur de facturation)
  await F.evaluate(() => { const r = [...document.querySelectorAll('#modal tr')].find(t => /Prise de sang/.test(t.textContent)); [...r.querySelectorAll('button')].find(b => /Supprimer/.test(b.textContent)).click(); }); await F.waitForTimeout(200);
  await F.click('#modal button:has-text("Envoyer au DG")'); await F.waitForTimeout(200);
  ok('Demande sans motif : refusée', await F.locator('#modal button:has-text("Envoyer au DG")').count() === 1);
  await F.fill('#ca_dmo', 'Examen facturé deux fois (déjà payé en externe)'); await F.click('#modal button:has-text("Envoyer au DG")'); await F.waitForTimeout(400);
  await F.click('#modal button:has-text("Demander une réduction du total")'); await F.waitForTimeout(200);
  await F.fill('#ca_dm', '99999'); await F.fill('#ca_dmo', 'Indigence'); await F.click('#modal button:has-text("Envoyer au DG")'); await F.waitForTimeout(200);
  ok('Réduction supérieure au total : refusée', await F.locator('#modal button:has-text("Envoyer au DG")').count() === 1);
  await F.fill('#ca_dm', '500'); await F.click('#modal button:has-text("Envoyer au DG")'); await F.waitForTimeout(400);
  await F.click('#modal button:has-text("Demander l\'annulation")'); await F.waitForTimeout(200);
  await F.fill('#ca_dmo', 'Patient indigent, prise en charge sociale'); await F.click('#modal button:has-text("Envoyer au DG")'); await F.waitForTimeout(400);
  p = await pt(F, 'MOUKETOU.*');
  ok('3 demandes en attente du DG', await F.evaluate(() => Object.values(Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom) && x.fin).fac.dem).filter(d => d.etat === 'attente').length === 3));
  await F.evaluate(() => closeM());
  await G.waitForTimeout(1500);
  await G.evaluate(() => go('caisse')); await G.waitForTimeout(600);
  ok('DG : page Caisse « Demandes du DAF » avec 3 demandes', await G.locator('.ca-dg').count() === 3);
  ok('DG : aucun nom de patient affiché', !(await G.locator('#view').textContent()).includes('MOUKETOU'));
  await G.screenshot({path: OUT + '/c_dg.png', fullPage:true});
  const dids = await G.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => x.fac && x.fac.dem && Object.keys(x.fac.dem).length); const r = {}; Object.keys(p.fac.dem).forEach(k => { r[p.fac.dem[k].type] = k; }); r.pid = p.id; return r; });
  await G.evaluate(d => CA.decider(d.pid, d.annuler, false), dids); await G.waitForTimeout(200);
  ok('Refus sans commentaire : impossible', await G.evaluate(d => PP.ST.pts[d.pid].fac.dem[d.annuler].etat === 'attente', dids));
  await G.fill('#ca_rep_' + dids.annuler, 'Dossier social incomplet'); await G.evaluate(d => CA.decider(d.pid, d.annuler, false), dids); await G.waitForTimeout(400);
  await G.evaluate(d => CA.decider(d.pid, d.supprimer, true), dids); await G.waitForTimeout(400);
  await G.evaluate(d => CA.decider(d.pid, d.reduire, true), dids); await G.waitForTimeout(800);
  const t2 = await G.evaluate(d => { const p = PP.ST.pts[d.pid]; return Object.assign(CA.calc(p), {etats:Object.values(p.fac.dem).map(x => x.etat).sort().join(',')}); }, dids);
  ok('Décisions appliquées : acte supprimé (−3 000), réduction (−500), annulation refusée → total ' + t2.total + ', avance disponible ' + (-t2.reste), t2.total === 8000 && t2.reste === -2000 && t2.etats === 'acceptee,acceptee,refusee' && !t2.annulee);
  await F.waitForTimeout(1500);
  await F.evaluate(() => CA.vue('demandes')); await F.waitForTimeout(300);
  ok('Le DAF voit les décisions (acceptée, refusée avec motif)', await F.locator('#view td:has-text("Dossier social incomplet")').count() === 1 && await F.locator('#view .pill:has-text("Acceptée")').count() === 2);
  // remboursement de l'avance et clôture
  await K.waitForTimeout(800);
  await K.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom) && x.fin); CA.facture(p.id); }); await K.waitForTimeout(300);
  await K.click('#modal button:has-text("Rembourser l\'avance")'); await K.waitForTimeout(500);
  const t3 = await K.evaluate(() => { const p = Object.values(PP.ST.pts).find(x => /MOUKETOU/.test(x.nom) && x.fin); return Object.assign(CA.calc(p), {solde:p.solde}); });
  ok('Avance remboursée : compte soldé et fermé', t3.reste === 0 && t3.solde > 0);
  await K.evaluate(() => closeM());
  // journal de caisse
  await K.evaluate(() => CA.vue('journal')); await K.waitForTimeout(1200);
  const led = [...H.STORE.keys()].find(k => k.includes('--caisse--'));
  const ops = led ? Object.values(H.STORE.get(led).data.ops) : [];
  ok('Journal de caisse en ligne : ' + ops.map(o => o.type).join(', '), ops.some(o => o.type === 'avance' && o.m === 10000) && ops.some(o => o.type === 'impaye') && ops.filter(o => o.type === 'decision').length === 3 && ops.some(o => o.type === 'rembours'));
  ok('Journal de caisse sans nom de patient', led && !JSON.stringify(H.STORE.get(led).data).includes('MOUKETOU') && !JSON.stringify(H.STORE.get(led).data).includes('Rose'));
  ok('Journal affiché : total du mois 8 000 FCFA', /8\s000/.test(await K.locator('.pp-kpi b').first().textContent()) || /8\s000/.test(await K.locator('#ca_corps .pp-kpi b').first().textContent()));
  await K.screenshot({path: OUT + '/c_journal.png', fullPage:true});
  // historique : pas de coordonnées ni de renseignements cliniques
  const hist = [...H.STORE.keys()].find(k => k.includes('--parcours-hist--'));
  ok('Historique sans téléphone, ayant droit ni renseignements cliniques', hist && !/066 98|Rose|paludisme/.test(JSON.stringify(H.STORE.get(hist).data)));
  // actualisation sur Caisse et Stock
  await K.reload(); await K.waitForTimeout(2500);
  ok('Caisse après actualisation : ' + await K.evaluate(() => USER ? USER.role + ' sur ' + VIEW : '-'), await K.evaluate(() => USER && VIEW === 'caisse' && !!document.querySelector('.pp-kpis')));
  await P.evaluate(() => go('stock')); await P.reload(); await P.waitForTimeout(2500);
  ok('Pharmacie après actualisation sur Stock', await P.evaluate(() => USER && VIEW === 'stock' && !!document.getElementById('sk_tab')));
  await P.screenshot({path: OUT + '/c_stock.png', fullPage:true});
  // le DG voit le stock en lecture seule
  await G.evaluate(() => go('stock')); await G.waitForTimeout(600);
  ok('DG : stock en lecture seule (3 services, aucun bouton Entrée)', await G.locator('.sk-svc button').count() === 3 && await G.locator('button:has-text("Entrée")').count() === 0 && await G.locator('button:has-text("Nouvel article")').count() === 0);
  const errs = [A, B, C, D, E, P, K, F, G].reduce((a, x) => a.concat(x.erreurs), []);
  ok('Aucune erreur dans les navigateurs' + (errs.length ? ' : ' + errs.slice(0, 5).join(' | ') : ''), errs.length === 0);
  console.log(log.join('\n'));
  await browser.close(); srv.close();
  process.exit(log.some(l => l.startsWith('ÉCHEC')) ? 1 : 0);
})().catch(e => { console.log(log.join('\n')); console.log('ECHEC', e); process.exit(1); });
