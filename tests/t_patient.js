// VIGIE 0.9.8 : bureau d'enrôlement (fiche, identifiant, bracelet à code-barres), trajet par double scan (arrivée, prise en charge), mode borne, caisse (reçu, annulation validée par le DAF,
// clôture, règle des nuits), information des services, droits de lecture de l'identité
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8166;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Centre Hospitalier Universitaire de Libreville';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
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
  // ---------- hôpital, comptes et tarifs
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'});
    CPT.wAjouter('medecin', 'Pr Alain NZE', {spec:'Cardiologie', grade:'Professeur'}); CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); CPT.wAjouter('daf', 'M. Hervé MOUSSAVOU'); CPT.wAjouter('hospit', 'Mme Josiane MBA'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  ok('Code de l\'hôpital proposé : ' + await A.evaluate(() => EN.codeHop()), await A.evaluate(() => EN.codeHop() === 'CHUL'));
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(500);
  ok('Organisation : carte Tarifs, règle des nuits, code de l\'hôpital', await A.evaluate(() => !!document.getElementById('ca_code') && document.querySelectorAll('input[name="ca_regle"]').length === 2));
  await A.evaluate(() => { document.querySelector('.ca_ex[data-n="Prise de sang"]').value = '8000'; document.getElementById('ca_ns').value = '20000'; document.getElementById('ca_nv').value = '50000'; document.getElementById('ca_so').value = '5000'; CA.enregTarifs(); });
  ok('Tarifs enregistrés', await A.evaluate(() => S.settings.tarifs.ex['Prise de sang'] === 8000 && S.settings.tarifs.nuitStd === 20000 && S.settings.tarifs.regle === 'minuit'));
  ok('Case Caisse dans le parcours', await A.evaluate(() => PP.I.salles().some(s => s.id === 'caisse')));
  await A.waitForTimeout(3000);

  // ---------- enrôlement
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  ok('Enrôlement : boutons Nouveau patient (fiche), Scanner un bracelet, Rechercher un patient ; saisie rapide sans fiche', await E.evaluate(() => /Nouveau patient \(fiche\)/.test(document.getElementById('view').textContent) && /Scanner un bracelet/.test(document.getElementById('view').textContent) && /Rechercher un patient/.test(document.getElementById('view').textContent) && !!document.getElementById('pp_nom')));
  await E.evaluate(() => EN.fiche()); await E.waitForTimeout(200);
  ok('Fiche : médecins généralistes avec coût', await E.evaluate(() => /Dr Sylvie MINTSA — Médecine générale — 15 000 F/.test(document.getElementById('en_med').innerHTML)));
  await E.evaluate(() => { document.getElementById('en_type').value = 'Professeur'; EN.majMedecins(); });
  ok('Fiche : type Professeur → Pr Alain NZE à 25 000 F', await E.evaluate(() => /Pr Alain NZE — Cardiologie — 25 000 F/.test(document.getElementById('en_med').innerHTML)));
  await E.evaluate(() => { document.getElementById('en_type').value = 'Généraliste'; EN.majMedecins(); document.getElementById('en_nom').value = 'Nguema'; document.getElementById('en_prenom').value = 'Paul'; document.getElementById('en_naiss').value = '1997-03-08'; EN.enregistrer(); });
  ok('Fiche incomplète refusée (sexe, médecin)', await E.evaluate(() => /sexe/.test(document.getElementById('en_err').textContent)));
  await E.evaluate(() => { document.querySelector('input[name="en_sexe"][value="01"]').checked = true; document.getElementById('en_lieu').value = 'Oyem'; document.getElementById('en_prof').value = 'Enseignant'; document.getElementById('en_cnamgs').value = '123456789'; document.getElementById('en_tel').value = '077 12 34 56';
    document.getElementById('en_med').value = S.comptes.find(c => c.nom === 'Dr Sylvie MINTSA').login; EN.majCout(); EN.enregistrer(); });
  await E.waitForTimeout(1500);
  const dos = await E.evaluate(() => { const k = Object.keys(S.dossiers)[0], d = S.dossiers[k]; return {k, nom:d.nom, l:d.venues[0].lignes, qr:!!document.querySelector('#modal .brac svg.encb'), txt:document.getElementById('modal').textContent}; });
  await E.screenshot({path:'/tmp/sh_brac.png'});
  const jj = new Date(), dd = String(jj.getDate()).padStart(2, '0') + String(jj.getMonth() + 1).padStart(2, '0') + String(jj.getFullYear()).slice(2);
  ok('Identifiant ' + dos.k + ' = 01 0397 CHUL ' + dd + ' 001', dos.k === '010397CHUL' + dd + '001');
  ok('Bracelet avec code-barres et identifiant lisible', dos.qr && dos.txt.includes('01 0397 CHUL ' + dd + ' 001'));
  // le code-barres imprimé se relit (ZXing, comme une caméra de téléphone) et donne l'identifiant
  const relu = await E.evaluate(async () => {
    await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'vendor/zxing.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
    const svg = document.querySelector('#modal .brac svg.encb'), vb = svg.viewBox.baseVal, c = document.createElement('canvas'); c.width = vb.width * 2 + 40; c.height = vb.height * 2 + 40;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const im = new Image(); const src = new XMLSerializer().serializeToString(svg).replace('<svg', '<svg width="' + vb.width * 2 + '" height="' + vb.height * 2 + '"');
    await new Promise(ok => { im.onload = ok; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src); });
    x.drawImage(im, 20, 20);
    const r = new ZXing.MultiFormatReader(), h = new Map(); h.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.CODE_128]); r.setHints(h);
    try{ return r.decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c)))).getText(); }catch(e){ return 'illisible : ' + e; }
  });
  ok('Code-barres du bracelet relu : ' + relu, relu === dos.k);
  await E.evaluate(k => { window.__print = ''; window.print = () => { window.__print = document.getElementById('printzone').innerHTML; }; EN.imprimerBadge(k); }, dos.k);
  ok('Impression du bracelet (200 x 25 mm, code-barres, nom, identifiant)', await E.evaluate(() => /class="pbrac"/.test(window.__print) && /encb/.test(window.__print) && /NGUEMA Paul/.test(window.__print) && /01 0397 CHUL/.test(window.__print)));
  ok('Facture : consultation 15 000 F à payer', dos.l.length === 1 && dos.l[0].mt === 15000 && dos.l[0].etat === 'du');
  await E.evaluate(() => { EN.fiche(); }); await E.waitForTimeout(100);
  await E.evaluate(() => { document.querySelector('input[name="en_sexe"][value="01"]').checked = true; document.getElementById('en_nom').value = 'NGUEMA'; document.getElementById('en_prenom').value = 'Paul'; document.getElementById('en_naiss').value = '1997-03-08'; document.getElementById('en_med').value = S.comptes.find(c => c.nom === 'Dr Sylvie MINTSA').login; EN.enregistrer(); });
  ok('Doublon détecté (même nom, prénom, naissance)', await E.evaluate(() => /déjà un dossier/.test(document.getElementById('en_err').textContent)));
  await E.evaluate(() => closeM());
  const pid = await E.evaluate(() => Object.values(PP.ST.pts).find(p => p.dossier)?.id);
  ok('Enregistrement : le patient part aussitôt à la caisse (choix a)', await E.evaluate(id => PP.ST.pts[id].sal === 'caisse', pid) && /envoyé à la caisse/.test(dos.txt)); await E.waitForTimeout(300);
  // MODIFIE 0.9.8 : plus de scan à la sortie ; le trajet compte depuis l'envoi. Scanner à l'enrôlement ne change rien.
  ok('Scan à l\'enrôlement après l\'envoi : « attendu en Caisse », rien n\'est enregistré', await E.evaluate(k => { const r = EN.traiterScan(k), e = PP.ST.pts[Object.values(PP.ST.pts).find(p => p.dossier === k).id].etapes.slice(-1)[0]; return r.type === 'ailleurs' && /attendu en Caisse/.test(r.msg) && !e.ar && !e.so; }, dos.k));
  ok('Enrôlement : boutons « Mode borne » et « Scanner un bracelet »', await E.evaluate(() => /Mode borne/.test(document.getElementById('view').textContent) && /Scanner un bracelet/.test(document.getElementById('view').textContent)));
  await E.waitForTimeout(3500);

  // ---------- caisse
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  await attendre(C, k => !!(S.dossiers && S.dossiers[k]) && Object.values(PP.ST.pts).some(p => p.dossier === k && p.sal === 'caisse'), dos.k);
  ok('Caisse : patient dans la salle, « À payer 15 000 F »', await C.evaluate(() => /À payer 15 000 F/.test(document.getElementById('view').textContent)));
  ok('Caisse : voit le nom du patient', await C.evaluate(() => /NGUEMA Paul/.test(document.getElementById('view').textContent)));
  await C.evaluate(k => EN.badgeLu(k), dos.k); await C.waitForTimeout(300);
  const mar = await C.evaluate(id => { const e = PP.ST.pts[id].etapes.slice(-1)[0]; return {ar:e.ar, t0:e.t0, pc:e.pc}; }, pid);
  ok('1er scan à la caisse : arrivée (trajet depuis l\'envoi), pas encore prise en charge', !!mar.ar && mar.ar >= mar.t0 && !mar.pc);
  await C.waitForTimeout(400);
  await C.evaluate(k => EN.badgeLu(k), dos.k); await C.waitForTimeout(300);
  const pc1 = await C.evaluate(id => { const e = PP.ST.pts[id].etapes.slice(-1)[0]; return {ar:e.ar, pc:e.pc, par:e.par}; }, pid);
  ok('2e scan à la caisse : prise en charge (fin de l\'attente)', !!pc1.pc && pc1.pc >= pc1.ar && pc1.par === 'M. Landry NZE');
  await C.evaluate(id => PP.ouvrir(id), pid); await C.waitForTimeout(200);
  ok('Facture dans la fiche du patient', await C.evaluate(() => /Facture/.test(document.getElementById('modal').textContent) && !!document.querySelector('input[name="ca_l"]')));
  await C.evaluate(id => { document.getElementById('ca_mode').value = 'Mobile money'; CA.encaisser(id); }, pid); await C.waitForTimeout(400);
  const rc = await C.evaluate(() => ({t:document.getElementById('modal').textContent, n:S.caisse.recus.length}));
  ok('Reçu numéroté après paiement', /Reçu n°/.test(rc.t) && /15 000 F/.test(rc.t) && rc.n === 1);
  ok('Ligne payée (Mobile money)', await C.evaluate(id => { const v = EN.venueDe(PP.ST.pts[id]); return v.lignes[0].etat === 'paye' && v.lignes[0].pay.mode === 'Mobile money'; }, pid));
  await C.waitForTimeout(800);
  ok('Message automatique au médecin', await C.evaluate(() => { try{ return true; }catch(e){ return false; } }) && [...H.STORE.keys()].some(k => /--conv--/.test(k) && JSON.stringify(H.STORE.get(k).data).includes('Paiement reçu')));
  await C.evaluate(() => closeM()); await C.evaluate(id => PP.ouvrir(id), pid); await C.waitForTimeout(200);
  ok('Bouton « Envoyer vers Consultation Médecine générale »', await C.evaluate(() => /Envoyer vers Consultation Médecine générale/.test(document.getElementById('modal').textContent)));
  await C.evaluate(id => { closeM(); PP.demander(id, 'c:medecine-generale'); }, pid); await C.waitForTimeout(400);
  await C.evaluate(k => EN.badgeLu(k), dos.k); await C.waitForTimeout(3500);

  // ---------- médecin
  const M = await H.ordinateur(browser, 'medecin', url); await connecter(M, PROV.find(x => /mintsa/.test(x.login)).login, PROV.find(x => /mintsa/.test(x.login)).mdp);
  await attendre(M, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'c:medecine-generale', pid);
  ok('Médecin : « Payé » sur le patient', await M.evaluate(() => /Payé/.test(document.querySelector('.pp-salle.mine').textContent)));
  // borne du médecin : 1er scan arrivée, 2e scan prise en charge, 3e scan « déjà pris en charge »
  await M.evaluate(() => EN.borne()); await M.waitForTimeout(300);
  ok('Mode borne : écran plein « Scannez le bracelet du patient »', await M.evaluate(() => !!document.getElementById('en_borne') && /Scannez le bracelet du patient/.test(document.getElementById('b_zone').textContent) && document.activeElement && document.activeElement.id === 'b_in'));
  ok('Borne : le patient est « en route vers vous »', await M.evaluate(() => /En route vers vous \(1\)/.test(document.getElementById('b_liste').textContent)));
  await M.evaluate(k => { const i = document.getElementById('b_in'); i.value = k; i.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true})); }, dos.k); await M.waitForTimeout(300);
  ok('Borne, 1er scan (douchette) : « Arrivée enregistrée », trajet affiché', await M.evaluate(() => { const z = document.getElementById('b_zone'); return z.classList.contains('b-arrivee') && /Arrivée enregistrée/.test(z.textContent) && /Trajet/.test(z.textContent) && /NGUEMA Paul/.test(z.textContent); }));
  await M.waitForTimeout(400);
  await M.evaluate(k => EN.borneScan(k), dos.k); await M.waitForTimeout(300);
  ok('Borne, 2e scan : « Prise en charge », attente affichée', await M.evaluate(() => { const z = document.getElementById('b_zone'); return z.classList.contains('b-pec') && /Attente/.test(z.textContent); }) && await M.evaluate(id => !!PP.ST.pts[id].etapes.slice(-1)[0].pc, pid));
  ok('Borne, 3e scan : « Déjà pris en charge »', await M.evaluate(k => EN.borneScan(k).type === 'deja', dos.k));
  ok('Borne : bracelet inconnu signalé', await M.evaluate(() => EN.borneScan('019999XXXX010101999').type === 'inconnu' && document.getElementById('b_zone').classList.contains('b-inconnu')));
  await M.screenshot({path:'/tmp/sh_borne.png'});
  await M.evaluate(() => EN.quitterBorne()); await M.waitForTimeout(200);
  ok('Quitter la borne', await M.evaluate(() => !document.getElementById('en_borne')));
  const tr = await M.evaluate(id => { const p = PP.ST.pts[id], v = EN.venueDe(p); return v && v.trajet; }, pid);
  ok('Trajet dans le dossier : ' + (tr || []).map(e => e.nom + (e.mar != null ? ' marche ' + e.mar + ' ms' : '') + (e.att != null ? ' attente ' + e.att + ' ms' : '')).join(' | '), tr && tr.length === 3 && tr[1].mar != null && tr[2].mar != null && tr[2].att != null);
  await M.evaluate(id => PP.demander(id, 'x:labo'), pid); await M.waitForTimeout(200);
  ok('Examens : case « passer d\'abord à la caisse » cochée', await M.evaluate(() => !!document.getElementById('pp_excaisse') && document.getElementById('pp_excaisse').checked));
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, pid); await M.waitForTimeout(400);
  ok('Patient envoyé à la caisse avec l\'examen facturé 8 000 F', await M.evaluate(id => { const p = PP.ST.pts[id], v = EN.venueDe(p); return p.sal === 'caisse' && v.lignes.some(l => l.k === 'exam' && l.mt === 8000 && l.etat === 'du'); }, pid));
  await M.waitForTimeout(3500);

  // ---------- caisse : paiement en espèces, annulation (DAF), nouveau paiement par carte
  await attendre(C, id => { const v = EN.venueDe(PP.ST.pts[id]); return PP.ST.pts[id].sal === 'caisse' && v && v.lignes.length === 2; }, pid);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); }, pid); await C.waitForTimeout(300);
  const lid = await C.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'exam').id, pid);
  await C.evaluate(a => { closeM(); CA.annuler(a[0], a[1]); document.getElementById('ca_motif').value = 'Erreur de mode de paiement'; CA.annulerOk(a[0], a[1]); }, [pid, lid]); await C.waitForTimeout(400);
  ok('Demande d\'annulation enregistrée (en attente du DAF)', await C.evaluate(() => S.caisse.annul.length === 1 && S.caisse.annul[0].etat === 'attente'));
  await C.evaluate(id => { closeM(); PP.ouvrir(id); }, pid);
  ok('Caisse : « Annulation demandée » sur la ligne', await C.evaluate(() => /Annulation demandée/.test(document.getElementById('modal').textContent)));
  await C.evaluate(() => closeM()); await C.waitForTimeout(3500);
  const DF = await H.ordinateur(browser, 'daf', url); await connecter(DF, 'daf', mdp('daf'));
  ok('DAF : page « Caisse et recettes »', await DF.evaluate(() => VIEW === 'fin' && /Annulations de paiement/.test(document.getElementById('view').textContent)));
  await attendre(DF, () => S.caisse && S.caisse.annul.some(a => a.etat === 'attente'));
  await DF.evaluate(() => { render(); CA.valider(S.caisse.annul[0].id, true); }); await DF.waitForTimeout(400);
  ok('DAF valide l\'annulation : la ligne redevient à payer', await DF.evaluate(() => S.caisse.annul[0].etat === 'validee' && Object.values(S.dossiers)[0].venues[0].lignes.find(l => l.k === 'exam').etat === 'du'));
  ok('Journal : demande et validation de l\'annulation', await DF.evaluate(() => S.journal.some(j => /Annulation validée/.test(j.txt))));
  await DF.waitForTimeout(3500);
  await attendre(C, id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'exam').etat === 'du', pid);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Carte bancaire'; CA.encaisser(id); closeM(); }, pid); await C.waitForTimeout(300);
  await C.evaluate(id => PP.demander(id, 'x:labo'), pid); await C.waitForTimeout(300);
  ok('Caisse → laboratoire sans redemander les examens', await C.evaluate(id => { const p = PP.ST.pts[id]; return p.sal === 'x:labo' && p.ex.indexOf('Prise de sang') > -1 && !document.querySelector('input[name="pp_ex"]'); }, pid));
  // clôture : 15 000 (mobile) + 8 000 espèces annulés + 8 000 carte = 23 000 net, espèces attendues 0
  await C.evaluate(() => { CA.cloture(); document.getElementById('ca_esp').value = '0'; CA.clotureOk(); }); await C.waitForTimeout(300);
  const clo = await C.evaluate(() => S.caisse.clotures[0]);
  ok('Clôture : net ' + clo.net + ', espèces attendues ' + clo.esp + ', écart ' + clo.ecart, clo.net === 23000 && clo.esp === 0 && clo.ecart === 0 && clo.nbRecus === 3 && clo.nbAnnul === 1);
  ok('Nouvelle session après la clôture', await C.evaluate(() => S.caisse.session === 2));
  await C.evaluate(() => closeM());

  // ---------- laboratoire : identifiant seulement, « Payé »
  const L = await H.ordinateur(browser, 'labo', url); await connecter(L, 'labo.sang', mdp('labo.sang'));
  await attendre(L, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:labo', pid);
  await attendre(L, () => /Payé/.test((document.querySelector('.pp-salle.mine') || {}).textContent || ''));
  const lab = await L.evaluate(() => document.querySelector('.pp-salle.mine').textContent);
  ok('Laboratoire : « Payé », identifiant et nom du patient (choix B) [' + lab.slice(0, 160) + ']', /Payé/.test(lab) && lab.includes('010397CHUL') && /NGUEMA/.test(lab));
  ok('Laboratoire : dossier complet refusé', await L.evaluate(k => { EN.dossier(k); return !document.querySelector('#modal .en-badge'); }, dos.k));

  // ---------- règle des nuits
  const nuits = await C.evaluate(id => {
    const p = PP.ST.pts[id], a = new Date(); a.setDate(a.getDate() - 2); a.setHours(20, 0, 0, 0);
    p.etapes.push({s:'hospit', t0:a.getTime(), t1:0, pc:0}); const r1 = CA.nuitsAFacturer(p).n;
    S.settings.tarifs.regle = '24h'; const r2 = CA.nuitsAFacturer(p).n; S.settings.tarifs.regle = 'minuit';
    p.etapes.pop(); return [r1, r2, Math.ceil((Date.now() - a.getTime()) / 864e5)];
  }, pid);
  ok('Règle des nuits : minuit → ' + nuits[0] + ' nuits ; tranche de 24 h → ' + nuits[1], nuits[0] === 2 && nuits[1] === nuits[2]);

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, M.erreurs, DF.erreurs, L.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
