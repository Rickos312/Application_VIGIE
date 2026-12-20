// AJOUTE (cahier des charges §3.3, 14/12/2026) : assurances et mutuelles complémentaires. L'administrateur règle les
// organismes et leur taux ; la caisse rattache la venue à un organisme (n° d'adhérent) ; la part de l'organisme est
// déduite de chaque ligne à payer (après le tarif CNAMGS), écrite sur la facture, le reçu, la clôture et la page du DAF.
// Usage : node t_assurances.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8188;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique des Assurances de Franceville';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
  await page.evaluate(() => { window.print = () => {}; });
}
const modalTxt = page => page.evaluate(() => (document.getElementById('modal') || {}).textContent || '');
const nb = s => s.replace(/[  ]/g, ' ');
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'});
    CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); CPT.wAjouter('daf', 'Mme Nadège MOUSSAVOU'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = nom => A.evaluate(n => S.comptes.find(c => c.nom === n).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LD = await login('Mme Nadège MOUSSAVOU');

  // ---------- Organisation : organismes proposés, taux modifiables
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(400);
  const org = await A.evaluate(() => [...document.querySelectorAll('.ca_asr')].map(r => [r.querySelector('.ca_asnom').value, +r.querySelector('.ca_astx').value]));
  // SUPPRIME 0.9.9 : ok('Organisation : ASCOMA, Gras Savoye, AXA, NSIA, Ogar à 80 % et deux lignes libres', JSON.stringify(org) === JSON.stringify([['ASCOMA', 80], ['Gras  …
  ok('Organisation : CNAMGS, ASCOMA, Gras Savoye, AXA, NSIA, Ogar à 80 % et deux lignes libres ; nom de la CNAMGS non modifiable', JSON.stringify(org) === JSON.stringify([['CNAMGS', 80], ['ASCOMA', 80], ['Gras Savoye', 80], ['AXA', 80], ['NSIA', 80], ['Ogar', 80], ['', 80], ['', 80]]) && await A.evaluate(() => document.querySelector('.ca_asr[data-id="cnamgs"] .ca_asnom').readOnly));   // MODIFIE 0.9.9
  // SUPPRIME 0.9.9 : await A.evaluate(() => { const R = [...document.querySelectorAll('.ca_asr')]; R[2].querySelector('.ca_astx').value = '70'; R[4].querySelector('.ca_asa …
  await A.evaluate(() => { const R = [...document.querySelectorAll('.ca_asr')]; R[3].querySelector('.ca_astx').value = '70'; R[5].querySelector('.ca_asac').checked = false; R[6].querySelector('.ca_asnom').value = 'Mutuelle <img src=x onerror=alert(1)>'; R[6].querySelector('.ca_astx').value = '150'; CA.enregTarifs(); });   // MODIFIE 0.9.9 : une ligne de plus (CNAMGS)
  await A.waitForTimeout(300);
  const as = await A.evaluate(() => S.settings.assurances);
  // SUPPRIME 0.9.9 : ok('Assurances enregistrées : AXA 70 %, Ogar inactif, nouvel organisme (taux plafonné à 100 %)', as.length === 6 && as[2].nom === 'AXA' && as[2].taux  …
  ok('Assurances enregistrées : CNAMGS 80 %, AXA 70 %, Ogar inactif, nouvel organisme (taux plafonné à 100 %)', as.length === 7 && as[0].id === 'cnamgs' && as[0].taux === 80 && as[3].nom === 'AXA' && as[3].taux === 70 && as[3].id === 'as3' && as[5].actif === false && as[6].taux === 100 && /^as/.test(as[6].id));   // MODIFIE 0.9.9
  ok('Organisation : nom de l\'organisme échappé', await A.evaluate(() => !document.querySelector('#view img') && [...document.querySelectorAll('.ca_asnom')].some(e => /^Mutuelle <img/.test(e.value))));
  await A.waitForTimeout(2500);

  // ---------- enrôlement, caisse : assurance AXA
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  await E.evaluate(l => { EN.fiche(); document.querySelector('input[name="en_sexe"][value="01"]').checked = true; document.getElementById('en_nom').value = 'Mbina'; document.getElementById('en_prenom').value = 'Jean'; document.getElementById('en_naiss').value = '1980-06-01';
    document.getElementById('en_med').value = l; EN.majCout(); EN.enregistrer(); }, LM);
  await E.waitForTimeout(1500);
  const DID = await E.evaluate(() => Object.keys(S.dossiers)[0]), pid = await E.evaluate(() => Object.values(PP.ST.pts).find(p => p.dossier)?.id);
  // SUPPRIME 0.9.9 : ok('Enrôlement : facture visible, pas de bouton pour changer l\'assurance', await E.evaluate(id => { PP.ouvrir(id); return /Assurance \/ mutuelle : au …
  ok('Enrôlement : facture visible, pas de bouton pour changer l\'assurance', await E.evaluate(id => { PP.ouvrir(id); return /Assurance\(s\) : aucune/.test(document.getElementById('modal').textContent) && !document.querySelector('#modal button[onclick^="CA.assurance"]'); }, pid));   // MODIFIE 0.9.9
  ok('Enrôlement : ne peut pas choisir l\'assurance', await E.evaluate(id => { closeM(); return !CA.assuranceOk(id, 'as3', 'X') && !EN.venueDe(PP.ST.pts[id]).assur; }, pid));
  await E.evaluate(() => closeM()); await E.waitForTimeout(3000);
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pid);
  await C.evaluate(id => PP.ouvrir(id), pid); await C.waitForTimeout(150);
  ok('Caisse : « Ajouter une assurance » sur la facture', await C.evaluate(() => !!document.querySelector('#modal button[onclick^="CA.assurance"]')));
  await C.evaluate(id => CA.assurance(id), pid); await C.waitForTimeout(150);
  // SUPPRIME 0.9.9 : const opts = await C.evaluate(() => [...document.querySelectorAll('#ca_as option')].map(o => o.textContent)); …
  const opts = await C.evaluate(() => [...document.querySelectorAll('.ca_asc')].map(o => o.parentNode.textContent.trim()));   // MODIFIE 0.9.9 : cases à cocher
  // SUPPRIME 0.9.9 : ok('Choix : « Aucune » et les 5 organismes actifs (pas Ogar), AXA 70 %', opts.length === 6 && /^Aucune/.test(opts[0]) && opts.includes('AXA (70 % pris …
  ok('Choix : CNAMGS en tête et les organismes actifs (pas Ogar), AXA 70 % : ' + opts.join(' | '), opts.length === 6 && /^CNAMGS \(80 %\)/.test(opts[0]) && opts.includes('AXA (70 %)') && !opts.some(o => /Ogar/.test(o)));   // MODIFIE 0.9.9
  ok('Choix : pas plus de 2 cases cochées', await C.evaluate(() => { const c = [...document.querySelectorAll('.ca_asc')]; [0, 1, 2].forEach(i => { c[i].checked = true; CA.assurMax(c[i]); }); const n = document.querySelectorAll('.ca_asc:checked').length, m = /Deux assurances au plus/.test(document.getElementById('ca_aserr').textContent); c.forEach(x => { x.checked = false; }); return n === 2 && m; }));   // AJOUTE 0.9.9
  ok('Choix : nom de l\'organisme échappé', await C.evaluate(() => !document.querySelector('#modal img')));
  // SUPPRIME 0.9.9 : await C.evaluate(() => { document.getElementById('ca_as').value = 'as3'; document.getElementById('ca_asn').value = 'AXA-778'; }); await C.evaluate(id  …
  await C.evaluate(() => { document.querySelector('.ca_asc[value="as3"]').checked = true; document.querySelector('.ca_ascn[data-id="as3"]').value = 'AXA-778'; }); await C.evaluate(id => CA.assuranceOk(id), pid); await C.waitForTimeout(150);   // MODIFIE 0.9.9
  const lc = await C.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'consult'), pid);
  ok('Consultation 15 000 F : part AXA 10 500 F, patient 4 500 F', lc.mt0 === 15000 && lc.partA === 10500 && lc.org === 'AXA' && lc.mt === 4500);
  const tf = nb(await modalTxt(C));
  // SUPPRIME 0.9.9 : ok('Facture : assurance AXA (70 %), n° adhérent, part à réclamer, reste 4 500 F', /Assurance \/ mutuelle : AXA \(70 %\) · n° adhérent AXA-778/.test(tf …
  ok('Facture : assurance AXA (70 %), n° adhérent, part à réclamer, reste 4 500 F', /Assurance\(s\) : AXA \(70 %\) · n° AXA-778/.test(tf) && /Part AXA : 10 500 F \(sur 15 000 F\)/.test(tf) && /Part de l'assurance complémentaire \(à réclamer à AXA\) : 10 500 F/.test(tf) && /Reste 4 500 F/.test(tf));   // MODIFIE 0.9.9
  ok('Assurance proposée pour la venue suivante (fiche du patient)', await C.evaluate(d => { const a = S.dossiers[d].assurDef; return a && a.id === 'as3' && a.num === 'AXA-778'; }, DID));
  // SUPPRIME 0.9.9 : ok('Journal : assurance choisie', await C.evaluate(() => S.journal.some(j => /^Assurance AXA \(70 %\)/.test(j.txt)))); …
  ok('Journal : assurance choisie', await C.evaluate(() => S.journal.some(j => /^Assurance\(s\) AXA \(70 %\)/.test(j.txt))));   // MODIFIE 0.9.9
  await C.evaluate(id => { document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); }, pid); await C.waitForTimeout(200);
  const rc = nb(await modalTxt(C));
  ok('Reçu : 4 500 F payés, part AXA (n° AXA-778) 10 500 F non payée par le patient', /Total payé\s*4 500 F/.test(rc) && /Part AXA \(n° AXA-778\) \(non payée par le patient\)\s*10 500 F/.test(rc));
  ok('Reçu enregistré : part et organisme sur la ligne, assurance du reçu', await C.evaluate(() => { const r = S.caisse.recus[0], l = r.lignes[0]; return r.total === 4500 && l.partA === 10500 && l.org === 'AXA' && r.assur && r.assur.nom === 'AXA' && r.assur.num === 'AXA-778'; }));
  await C.evaluate(id => { closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, pid); await C.waitForTimeout(3000);

  // ---------- médecin : examen demandé, la part de l'assurance s'applique aussitôt
  const M = await H.ordinateur(browser, 'medecin', url); await connecter(M, LM, mdp(LM));
  await attendre(M, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'c:medecine-generale' && !!(EN.venueDe(PP.ST.pts[id]) || {}).assur, pid);
  ok('Médecin : ne peut pas changer l\'assurance', await M.evaluate(id => !CA.assuranceOk(id, '') && EN.venueDe(PP.ST.pts[id]).assur.nom === 'AXA', pid));
  await M.evaluate(id => { PP.prendre(id); closeM(); PP.demander(id, 'x:labo'); }, pid); await M.waitForTimeout(200);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, pid); await M.waitForTimeout(400);
  const le = await M.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'exam'), pid);
  ok('Prise de sang 10 000 F : part AXA 7 000 F, patient 3 000 F', le && le.mt0 === 10000 && le.partA === 7000 && le.mt === 3000);
  await M.waitForTimeout(3000);

  // ---------- caisse : tarif CNAMGS puis assurance (complémentaire)
  await attendre(C, id => { const v = EN.venueDe(PP.ST.pts[id]); return PP.ST.pts[id].sal === 'caisse' && v && v.lignes.some(l => l.k === 'exam'); }, pid);
  // SUPPRIME 0.9.9 : await C.evaluate(a => CA.tarif(a[0], a[1], 'avec'), [pid, le.id]); await C.waitForTimeout(150); …
  await C.evaluate(id => CA.assuranceOk(id, ['as3', 'cnamgs'], ['AXA-778', 'CN-555']), pid); await C.waitForTimeout(150);   // MODIFIE 0.9.9 : CNAMGS + AXA (complémentaire)
  const le2 = await C.evaluate(a => EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1]), [pid, le.id]);
  // SUPPRIME 0.9.9 : ok('Avec CNAMGS (5 000 F) puis AXA 70 % : part CNAMGS 5 000 F, part AXA 3 500 F, patient 1 500 F', le2.partC === 5000 && le2.mt0 === 5000 && le2.partA …
  ok('CNAMGS + AXA : tarif CNAMGS 5 000 F, part CNAMGS 80 % 4 000 F, part AXA 70 % du reste 700 F, patient 300 F', le2.tarif === 'avec' && le2.mt0 === 5000 && le2.partC === 4000 && le2.partA === 700 && le2.org === 'AXA' && le2.mt === 300 && le2.parts.length === 2);   // MODIFIE 0.9.9
  ok('Deux assurances : CNAMGS principale, AXA complémentaire, n° CNAMGS reporté dans la fiche', await C.evaluate(a => { const v = EN.venueDe(PP.ST.pts[a[0]]); return v.assur.id === 'cnamgs' && v.assur.num === 'CN-555' && v.assur2.id === 'as3' && S.dossiers[a[1]].cnamgs === 'CN-555' && S.dossiers[a[1]].assurDef2.id === 'as3'; }, [pid, DID]));   // AJOUTE 0.9.9
  ok('Pas plus de deux assurances', await C.evaluate(id => { CA.assuranceOk(id, ['cnamgs', 'as3', 'as1']); const v = EN.venueDe(PP.ST.pts[id]); return v.assur.id === 'cnamgs' && v.assur2.id === 'as3'; }, pid));   // AJOUTE 0.9.9
  ok('Facture : les deux assurances et les deux parts', await C.evaluate(id => { PP.ouvrir(id); const t = document.getElementById('modal').textContent; closeM(); return /Assurance\(s\) : CNAMGS \(80 %\) · n° CN-555 \+ AXA \(70 %\) · n° AXA-778/.test(t) && /Part CNAMGS : 4\s000 F · Part AXA : 700 F/.test(t); }, pid));   // AJOUTE 0.9.9
  // SUPPRIME 0.9.9 : await C.evaluate(id => CA.assuranceOk(id, '', ''), pid); await C.waitForTimeout(100); …
  await C.evaluate(id => CA.assuranceOk(id, [], []), pid); await C.waitForTimeout(100);   // MODIFIE 0.9.9
  // SUPPRIME 0.9.9 : ok('Assurance retirée : la ligne à payer revient à 5 000 F, la consultation payée ne change pas', await C.evaluate(a => { const v = EN.venueDe(PP.ST.p …
  ok('Assurances retirées : la ligne à payer revient au tarif normal 10 000 F, la consultation payée ne change pas', await C.evaluate(a => { const v = EN.venueDe(PP.ST.pts[a[0]]), e = v.lignes.find(l => l.id === a[1]), c = v.lignes.find(l => l.k === 'consult'); return !v.assur && !v.assur2 && e.tarif === 'sans' && e.mt === 10000 && e.partA === 0 && e.partC === 0 && e.org === null && c.mt === 4500 && c.partA === 10500; }, [pid, le.id]));   // MODIFIE 0.9.9
  // SUPPRIME 0.9.9 : await C.evaluate(id => CA.assuranceOk(id, 'as3', 'AXA-778'), pid); …
  await C.evaluate(id => CA.assuranceOk(id, ['cnamgs', 'as3'], ['CN-555', 'AXA-778']), pid);   // MODIFIE 0.9.9
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Mobile money'; CA.encaisser(id); }, pid); await C.waitForTimeout(200);
  // SUPPRIME 0.9.9 : ok('Reçu de l\'examen : 1 500 F payés, part CNAMGS 5 000 F, part AXA 3 500 F', await C.evaluate(() => { const r = S.caisse.recus[1], l = r.lignes[0];  …
  ok('Reçu de l\'examen : 300 F payés, part CNAMGS 4 000 F, part AXA 700 F, deux assurances sur le reçu', await C.evaluate(() => { const r = S.caisse.recus[1], l = r.lignes[0]; return r.total === 300 && l.partC === 4000 && l.partA === 700 && l.org === 'AXA' && r.assur.nom === 'CNAMGS' && r.assur2.nom === 'AXA'; }));   // MODIFIE 0.9.9
  // annulation du paiement de l'examen, validée par le DAF
  await C.evaluate(a => { closeM(); CA.annuler(a[0], a[1]); document.getElementById('ca_motif').value = 'Erreur de mode de paiement'; CA.annulerOk(a[0], a[1]); }, [pid, le.id]); await C.waitForTimeout(150);
  // SUPPRIME 0.9.9 : ok('Demande d\'annulation : part de l\'assurance notée', await C.evaluate(() => { const a = S.caisse.annul[0]; return a.partA === 3500 && a.org === 'A …
  ok('Demande d\'annulation : parts des assurances notées', await C.evaluate(() => { const a = S.caisse.annul[0]; return a.partA === 700 && a.partC === 4000 && a.org === 'AXA' && a.mt === 300; }));   // MODIFIE 0.9.9
  await C.evaluate(() => closeM()); await C.waitForTimeout(3000);
  const DF = await H.ordinateur(browser, 'daf', url); await connecter(DF, LD, mdp(LD));
  await attendre(DF, () => S.caisse && S.caisse.annul && S.caisse.annul.length > 0);
  await DF.evaluate(() => go('fin')); await DF.waitForTimeout(300);
  const tv = nb(await DF.evaluate(() => document.getElementById('view').textContent));
  // SUPPRIME 0.9.9 : ok('DAF : « Part des assurances à réclamer par organisme » (AXA, 2 reçus, 14 000 F)', /Part des assurances à réclamer par organisme/.test(tv) && /AXA2 …
  ok('DAF : « Part des assurances à réclamer par organisme » (AXA, 2 reçus, 11 200 F ; CNAMGS 4 000 F)', /Part des assurances à réclamer par organisme/.test(tv) && /AXA2/.test(tv) && /11 200 F/.test(tv) && /CNAMGS1/.test(tv));   // MODIFIE 0.9.9
  await DF.evaluate(() => CA.valider(S.caisse.annul[0].id, true)); await DF.waitForTimeout(300);
  ok('DAF : annulation validée, part AXA ramenée à 10 500 F', await DF.evaluate(() => { const b = CA.bilanAssur(S.caisse.recus, S.caisse.annul.filter(a => a.etat === 'validee')); return b.length === 1 && b[0].org === 'AXA' && b[0].partA === 10500 && b[0].paye === 4500; }));
  await DF.waitForTimeout(3000);

  // ---------- clôture de caisse
  await attendre(C, () => S.caisse.annul[0] && S.caisse.annul[0].etat === 'validee');
  await attendre(C, id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'exam').etat === 'du', pid);
  // SUPPRIME 0.9.9 : ok('Ligne de nouveau à payer : 1 500 F avec AXA', await C.evaluate(id => { PP.ouvrir(id); const l = EN.venueDe(PP.ST.pts[id]).lignes.find(x => x.k === …
  ok('Ligne de nouveau à payer : 300 F avec CNAMGS et AXA', await C.evaluate(id => { PP.ouvrir(id); const l = EN.venueDe(PP.ST.pts[id]).lignes.find(x => x.k === 'exam'); closeM(); return l.mt === 300 && l.partA === 700 && l.partC === 4000; }, pid));   // MODIFIE 0.9.9
  await C.evaluate(() => CA.cloture()); await C.waitForTimeout(200);
  ok('Clôture : tableau « Assurances et mutuelles »', /Assurances et mutuelles/.test(await modalTxt(C)) && /AXA/.test(await modalTxt(C)));
  await C.evaluate(() => { document.getElementById('ca_esp').value = '4500'; CA.clotureOk(); }); await C.waitForTimeout(300);
  ok('Clôture enregistrée : AXA, part à réclamer 10 500 F', await C.evaluate(() => { const k = S.caisse.clotures[0], a = (k.assur || [])[0]; return a && a.org === 'AXA' && a.partA === 10500; }));
  await C.waitForTimeout(1500);
  ok('Message au DAF : part des assurances à réclamer (AXA)', [...H.STORE.values()].some(d => JSON.stringify(d).includes('Assurances, part à réclamer : AXA 10')));

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, M.erreurs, DF.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
