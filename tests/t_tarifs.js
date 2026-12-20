// VIGIE 0.9.8 (14/12/2026) : deux tarifs par examen (sans / avec CNAMGS). Le médecin demande un examen, le patient
// revient à la caisse ; la caisse voit l'examen demandé et le prescripteur, choisit le tarif ; le tarif est écrit dans
// la facture du dossier, sur le reçu, à la clôture de caisse et sur la page du DAF (avec la part CNAMGS à réclamer).
// AJOUTE (14/12/2026) : nuits (lit standard, lit VIP) et soins à deux tarifs, sans / avec prise en charge CNAMGS, choisis par la caisse.
// Usage : node t_tarifs.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8177;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique des Tarifs de Libreville';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
  await page.evaluate(() => { window.__print = ''; window.print = () => { window.__print = document.getElementById('printzone').innerHTML; }; });
}
const modalTxt = page => page.evaluate(() => (document.getElementById('modal') || {}).textContent || '');
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  // ---------- hôpital et comptes (pas d'infirmier : le patient va directement au médecin)
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste', ordre:'GAB-1234'});
    CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); CPT.wAjouter('daf', 'Mme Nadège MOUSSAVOU'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = async nom => A.evaluate(n => S.comptes.find(c => c.nom === n).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LD = await login('Mme Nadège MOUSSAVOU');

  // ---------- Organisation : deux tarifs par examen, tarifs par défaut
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(400);
  ok('Organisation : colonnes « Sans CNAMGS » et « Avec CNAMGS »', await A.evaluate(() => /Sans CNAMGS/.test(document.getElementById('view').textContent) && /Avec CNAMGS/.test(document.getElementById('view').textContent) && !!document.querySelector('.ca_exc[data-n="Prise de sang"]')));
  const def = await A.evaluate(() => ['Prise de sang', 'Radiographie', 'Échographie', 'Scanner', 'IRM'].map(n => [n, +document.querySelector('.ca_ex[data-n="' + n + '"]').value, +document.querySelector('.ca_exc[data-n="' + n + '"]').value]));
  ok('Tarifs proposés : ' + def.map(x => x[0] + ' ' + x[1] + '/' + x[2]).join(', '), JSON.stringify(def) === JSON.stringify([['Prise de sang', 10000, 5000], ['Radiographie', 20000, 12000], ['Échographie', 25000, 18000], ['Scanner', 35000, 26500], ['IRM', 45000, 38000]]));
  // AJOUTE (14/12/2026) : tarifs des nuits et des soins proposés (sans / avec prise en charge)
  const hd = await A.evaluate(() => ['ca_ns', 'ca_nsc', 'ca_nv', 'ca_nvc', 'ca_so', 'ca_soc'].map(i => +document.getElementById(i).value));
  ok('Hospitalisation : tarifs proposés nuit standard 15 000 / 10 000, nuit VIP 25 000 / 18 000, soin 5 000 / 3 000 (' + hd.join(', ') + ')', JSON.stringify(hd) === '[15000,10000,25000,18000,5000,3000]');
  await A.evaluate(() => { document.querySelector('.ca_exc[data-n="Échographie"]').value = '17500'; CA.enregTarifs(); });
  ok('Tarifs de l\'hospitalisation enregistrés (sans et avec prise en charge)', await A.evaluate(() => { const t = S.settings.tarifs; return t.nuitStd === 15000 && t.nuitStdC === 10000 && t.nuitVip === 25000 && t.nuitVipC === 18000 && t.soin === 5000 && t.soinC === 3000; }));   // AJOUTE (14/12/2026)
  ok('Tarifs enregistrés (sans et avec CNAMGS)', await A.evaluate(() => S.settings.tarifs.ex['Prise de sang'] === 10000 && S.settings.tarifs.exC['Prise de sang'] === 5000 && S.settings.tarifs.exC['Échographie'] === 17500 && S.settings.tarifs.exC['Scanner'] === 26500));
  ok('Examen avec précision : « Radiographie du thorax » → tarifs de la Radiographie', await A.evaluate(() => { const t = CA.tarifsExamen('Radiographie du thorax'); return t.cle === 'Radiographie' && t.sans === 20000 && t.avec === 12000; }));
  await A.waitForTimeout(3000);

  // ---------- enrôlement (patient avec n° CNAMGS), caisse, médecin
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  await E.evaluate(l => { EN.fiche(); document.querySelector('input[name="en_sexe"][value="01"]').checked = true; document.getElementById('en_nom').value = 'Nguema'; document.getElementById('en_prenom').value = 'Paul'; document.getElementById('en_naiss').value = '1997-03-08';
    document.getElementById('en_cnamgs').value = '123456789'; document.getElementById('en_med').value = l; EN.majCout(); EN.enregistrer(); }, LM);
  await E.waitForTimeout(1500);
  const DID = await E.evaluate(() => Object.keys(S.dossiers)[0]), pid = await E.evaluate(() => Object.values(PP.ST.pts).find(p => p.dossier)?.id);
  await E.evaluate(() => closeM()); await E.waitForTimeout(3500);
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse', pid);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, pid); await C.waitForTimeout(3000);
  const M = await H.ordinateur(browser, 'medecin', url); await connecter(M, LM, mdp(LM));
  await attendre(M, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'c:medecine-generale', pid);
  await M.evaluate(id => { PP.prendre(id); closeM(); PP.demander(id, 'x:labo'); }, pid); await M.waitForTimeout(200);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, pid); await M.waitForTimeout(400);
  const l0 = await M.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'exam'), pid);
  ok('Examen demandé : patient renvoyé à la caisse, ligne avec les deux tarifs, « sans CNAMGS » par défaut, prescripteur', await M.evaluate(id => PP.ST.pts[id].sal === 'caisse', pid) && l0 && l0.ts === 10000 && l0.ta === 5000 && l0.tarif === 'sans' && l0.mt === 10000 && l0.presc === 'Dr Sylvie MINTSA');
  ok('Le médecin ne choisit pas le tarif (réservé à la caisse)', await M.evaluate(a => { CA.tarif(a[0], a[1], 'avec'); return EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1]).tarif === 'sans'; }, [pid, l0.id]));
  await M.waitForTimeout(3000);

  // ---------- caisse : voit l'examen demandé et choisit le tarif avec CNAMGS
  await attendre(C, id => { const v = EN.venueDe(PP.ST.pts[id]); return PP.ST.pts[id].sal === 'caisse' && v && v.lignes.some(l => l.k === 'exam'); }, pid);
  await C.evaluate(id => PP.ouvrir(id), pid); await C.waitForTimeout(200);
  const tc = await modalTxt(C);
  // SUPPRIME 0.9.9 : ok('Caisse : examen demandé, prescripteur, n° CNAMGS du patient, choix du tarif', /Prise de sang/.test(tc) && /Demandé par Dr Sylvie MINTSA/.test(tc) && /n° CNA …
  ok('Caisse : examen demandé, prescripteur, n° CNAMGS du patient, bouton des assurances (plus de choix du tarif à la main)', /Prise de sang/.test(tc) && /Demandé par Dr Sylvie MINTSA/.test(tc) && /n° CNAMGS du patient : 123456789/.test(tc) && await C.evaluate(() => !document.querySelector('#modal select.ca-tarif') && !!document.querySelector('#modal button[onclick^="CA.assurance"]')));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(id => CA.assurance(id), pid); await C.waitForTimeout(150);   // AJOUTE 0.9.9
  ok('Fenêtre des assurances : CNAMGS 80 % en tête, cases à cocher, n° CNAMGS pré-rempli', await C.evaluate(() => { const c = [...document.querySelectorAll('.ca_asc')]; const n = document.querySelector('.ca_ascn[data-id="cnamgs"]'); return c.length >= 6 && c[0].value === 'cnamgs' && /CNAMGS \(80 %\)/.test(c[0].parentNode.textContent) && n && n.value === '123456789'; }));   // AJOUTE 0.9.9
  if(process.env.CAPTURES){ await C.evaluate(() => document.querySelector('#modal .ca-f').scrollIntoView()); await C.locator('#modal .ca-f').screenshot({path:process.env.CAPTURES + '/tarif_1_caisse.png'}); }
  // SUPPRIME 0.9.9 : await C.evaluate(a => CA.tarif(a[0], a[1], 'avec'), [pid, l0.id]); await C.waitForTimeout(200);
  await C.evaluate(() => { document.querySelector('.ca_asc[value="cnamgs"]').checked = true; }); await C.evaluate(id => CA.assuranceOk(id), pid); await C.waitForTimeout(200);   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  const l1 = await C.evaluate(a => EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1]), [pid, l0.id]);
  // SUPPRIME 0.9.9 : ok('Tarif avec CNAMGS : 5 000 F à payer, part CNAMGS 5 000 F, écrit dans le dossier du patient', l1.tarif === 'avec' && l1.mt === 5000 && l1.partC === 5000 && a …
  ok('CNAMGS cochée : tarif CNAMGS 5 000 F, part CNAMGS 80 % = 4 000 F, 1 000 F à payer, écrit dans le dossier du patient', l1.tarif === 'avec' && l1.mt0 === 5000 && l1.partC === 4000 && l1.mt === 1000 && await C.evaluate(a => S.dossiers[a[0]].venues[0].lignes.find(l => l.id === a[1]).partC === 4000, [DID, l0.id]));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Facture : reste 5 000 F et part CNAMGS affichée', /Reste 5\s000/.test(await modalTxt(C)) && /Part CNAMGS des examens \(à réclamer à la CNAMGS\) : 5\s000/.te …
  ok('Facture : reste 1 000 F, part CNAMGS affichée, CNAMGS dans les assurances', /Reste 1\s000/.test(await modalTxt(C)) && /Part CNAMGS \(à réclamer à la CNAMGS\) : 4\s000/.test(await modalTxt(C)) && /Assurance\(s\) : CNAMGS \(80 %\)/.test(await modalTxt(C)));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Journal : choix du tarif', await C.evaluate(() => S.journal.some(j => /Tarif avec CNAMGS pour Prise de sang \(5\s000/.test(j.txt))));
  ok('Journal : assurance CNAMGS', await C.evaluate(() => S.journal.some(j => /Assurance\(s\) CNAMGS \(80 %\)/.test(j.txt))));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(id => { document.getElementById('ca_mode').value = 'Mobile money'; CA.encaisser(id); }, pid); await C.waitForTimeout(300);
  const recu = await modalTxt(C);
  // SUPPRIME 0.9.9 : ok('Reçu : examen « tarif CNAMGS », total payé 5 000 F, part CNAMGS 5 000 F', /Prise de sang \(tarif CNAMGS\)/.test(recu) && /Total payé5\s000/.test(recu.replac …
  ok('Reçu : examen « tarif CNAMGS », total payé 1 000 F, part CNAMGS', /Prise de sang \(tarif CNAMGS\)/.test(recu) && /Total payé1\s000/.test(recu.replace(/\s+F/g, ' F').replace('Total payé ', 'Total payé')) && /Part CNAMGS \(non payée par le patient\)/.test(recu));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Reçu enregistré avec le tarif', await C.evaluate(() => { const r = S.caisse.recus[S.caisse.recus.length - 1], l = r.lignes.find(x => x.k === 'exam'); return …
  ok('Reçu enregistré avec le tarif et la part CNAMGS', await C.evaluate(() => { const r = S.caisse.recus[S.caisse.recus.length - 1], l = r.lignes.find(x => x.k === 'exam'); return l && l.tarif === 'avec' && l.partC === 4000 && l.ex === 'Prise de sang' && r.total === 1000; }));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(id => { closeM(); PP.ouvrir(id); }, pid); await C.waitForTimeout(200);
  // SUPPRIME 0.9.9 : ok('Ligne payée : tarif affiché, plus de choix possible', /Tarif avec CNAMGS \(part CNAMGS 5\s000/.test(await modalTxt(C)) && await C.evaluate(() => !document.q …
  ok('Ligne payée : tarif et part CNAMGS affichés, pas de choix', /Tarif avec CNAMGS/.test(await modalTxt(C)) && /Part CNAMGS : 4\s000/.test(await modalTxt(C)) && await C.evaluate(() => !document.querySelector('#modal select.ca-tarif')));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Ligne payée : tarif non modifiable', await C.evaluate(a => { CA.tarif(a[0], a[1], 'sans'); return EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1] …
  ok('Ligne payée : inchangée si on retire la CNAMGS', await C.evaluate(a => { CA.assuranceOk(a[0], []); const l = EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1]); const r = l.mt === 1000 && l.partC === 4000; CA.assuranceOk(a[0], ['cnamgs'], ['123456789']); closeM(); return r; }, [pid, l0.id]));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(id => { closeM(); PP.demander(id, 'x:labo'); }, pid); await C.waitForTimeout(300);
  ok('Caisse → laboratoire sans redemander l\'examen', await C.evaluate(id => PP.ST.pts[id].sal === 'x:labo', pid));

  // ---------- AJOUTE (14/12/2026) : hospitalisation, deux tarifs pour les nuits et les soins (patient assuré)
  await C.evaluate(id => { const p = PP.ST.pts[id]; p.etapes.push({s:'hospit', t0:Date.now() - 2 * 864e5 - 3600e3, t1:0, pc:0}); PP.I.ecrire(p); }, pid);   // 2 nuits passées en hospitalisation (simulées)
  await C.evaluate(id => { CA.nuits(id); document.getElementById('ca_lit').value = 'vip'; CA.nuitsOk(id); CA.soin(id); document.getElementById('ca_sl').value = 'Pansement'; CA.soinOk(id); }, pid); await C.waitForTimeout(200);
  const hn = await C.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.filter(l => l.k === 'nuit' || l.k === 'soin').map(l => [l.k, l.nb, l.ts, l.ta, l.tarif, l.mt]), pid);
  // SUPPRIME 0.9.9 : ok('Nuits VIP et soin facturés avec leurs deux tarifs, « sans prise en charge » par défaut : ' + JSON.stringify(hn), JSON.stringify(hn) === JSON.stringify([['nu …
  ok('Nuits VIP et soin : tarif avec prise en charge automatique (CNAMGS cochée), 80 % pris par la CNAMGS : ' + JSON.stringify(hn), JSON.stringify(hn) === JSON.stringify([['nuit', 2, 50000, 36000, 'avec', 7200], ['soin', 1, 5000, 3000, 'avec', 600]]));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(id => PP.ouvrir(id), pid); await C.waitForTimeout(150);
  // SUPPRIME 0.9.9 : ok('Facture : choix « Sans / Avec prise en charge CNAMGS » sur la nuit et le soin', await C.evaluate(() => { const s = [...document.querySelectorAll('#modal sel …
  ok('Facture : pas de choix à la main sur la nuit et le soin', await C.evaluate(() => !document.querySelector('#modal select.ca-tarif')));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  const ln = await C.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.filter(l => l.k === 'nuit' || l.k === 'soin').map(l => l.id), pid);
  // SUPPRIME 0.9.9 : await C.evaluate(a => { CA.tarif(a[0], a[1], 'avec'); CA.tarif(a[0], a[2], 'avec'); }, [pid, ln[0], ln[1]]); await C.waitForTimeout(150);
  // SUPPRIME 0.9.9 : ok('Avec prise en charge : 36 000 F + 3 000 F à payer, part CNAMGS 14 000 + 2 000 F', await C.evaluate(a => { const L = EN.venueDe(PP.ST.pts[a[0]]).lignes; cons …
  ok('Avec prise en charge : 7 200 F + 600 F à payer, part CNAMGS 28 800 + 2 400 F', await C.evaluate(a => { const L = EN.venueDe(PP.ST.pts[a[0]]).lignes; const n = L.find(l => l.id === a[1]), s = L.find(l => l.id === a[2]); return n.mt === 7200 && n.partC === 28800 && s.mt === 600 && s.partC === 2400; }, [pid, ln[0], ln[1]]));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Facture : part CNAMGS de l\'hospitalisation affichée (16 000 F)', /Part CNAMGS de l'hospitalisation, nuits et soins \(à réclamer à la CNAMGS\) : 16\s000/.te …
  ok('Facture : part CNAMGS de toute la venue affichée (4 000 + 28 800 + 2 400 = 35 200 F)', /Part CNAMGS \(à réclamer à la CNAMGS\) : 35\s200/.test(await modalTxt(C)));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Le médecin ne choisit pas le tarif d\'une nuit', await M.evaluate(a => { CA.tarif(a[0], a[1], 'sans'); return true; }, [pid, ln[0]]) && await C.evaluate(a = …
  ok('Le médecin ne change pas les assurances', await M.evaluate(id => { CA.assuranceOk(id, []); return true; }, pid) && await C.evaluate(a => EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1]).tarif === 'avec', [pid, ln[0]]));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(id => { document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); }, pid); await C.waitForTimeout(200);
  const rh = await modalTxt(C);
  ok('Reçu : « (prise en charge CNAMGS) » et part CNAMGS non payée par le patient', /prise en charge CNAMGS/.test(rh) && /Part CNAMGS \(non payée par le patient\)/.test(rh));
  // SUPPRIME 0.9.9 : ok('Reçu enregistré : nuits (2, VIP) et soin avec tarif et part CNAMGS', await C.evaluate(() => { const r = S.caisse.recus[S.caisse.recus.length - 1], n = r.lig …
  ok('Reçu enregistré : nuits (2, VIP) et soin avec tarif et part CNAMGS', await C.evaluate(() => { const r = S.caisse.recus[S.caisse.recus.length - 1], n = r.lignes.find(l => l.k === 'nuit'), s = r.lignes.find(l => l.k === 'soin'); return n && n.tarif === 'avec' && n.partC === 28800 && n.nb === 2 && n.lit === 'vip' && s && s.partC === 2400; }));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(() => closeM());

  // ---------- clôture de caisse : bilan des examens
  await C.evaluate(() => CA.cloture()); await C.waitForTimeout(200);
  const tcl = await modalTxt(C);
  // SUPPRIME 0.9.9 : ok('Clôture : tableau des examens (Prise de sang, avec CNAMGS, 1, 5 000 F, part 5 000 F)', /Examens/.test(tcl) && /Prise de sangAvec CNAMGS15\s000\sF5\s000/.tes …
  ok('Clôture : tableau des examens (Prise de sang, avec CNAMGS, 1, 1 000 F, part 4 000 F)', /Prise de sang.*Avec CNAMGS.*1.*1\s000.*4\s000/.test(tcl));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  await C.evaluate(() => { document.getElementById('ca_esp').value = '15000'; CA.clotureOk(); }); await C.waitForTimeout(300);
  // SUPPRIME 0.9.9 : ok('Clôture enregistrée avec le bilan des examens', await C.evaluate(() => { const k = S.caisse.clotures[0], x = (k.ex || [])[0]; return x && x.ex === 'Prise de …
  ok('Clôture enregistrée avec le bilan des examens', await C.evaluate(() => { const k = S.caisse.clotures[0], x = (k.ex || [])[0]; return x && x.ex === 'Prise de sang' && x.tarif === 'avec' && x.nb === 1 && x.mt === 1000 && x.partC === 4000; }));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Clôture : bilan de l\'hospitalisation (2 nuits VIP avec prise en charge 36 000 F, part 14 000 F ; 1 soin 3 000 F, part 2 000 F)', await C.evaluate(() => { c …
  ok('Clôture : bilan de l\'hospitalisation (2 nuits VIP avec prise en charge 7 200 F, part 28 800 F ; 1 soin 600 F, part 2 400 F)', await C.evaluate(() => { const h = S.caisse.clotures[0].hosp || []; const n = h.find(x => x.ex === 'Nuit en lit VIP'), s = h.find(x => x.ex === 'Soin infirmier'); return n && n.tarif === 'avec' && n.nb === 2 && n.mt === 7200 && n.partC === 28800 && s && s.mt === 600 && s.partC === 2400; }));   // MODIFIE 0.9.9 : CNAMGS cochée (80 % du tarif CNAMGS)
  ok('Clôture : CNAMGS dans « Part des assurances par organisme » (35 200 F)', await C.evaluate(() => { const a = (S.caisse.clotures[0].assur || []).find(o => o.org === 'CNAMGS'); return !!a && a.partA === 35200; }));   // AJOUTE 0.9.9
  ok('Clôture imprimable : examens inclus', /Examens/.test(await modalTxt(C)) && /Part CNAMGS/.test(await modalTxt(C)));
  await C.evaluate(() => closeM()); await C.waitForTimeout(3500);

  // ---------- DAF : examens du jour, message de clôture
  const DF = await H.ordinateur(browser, 'daf', url); await connecter(DF, LD, mdp(LD));
  await attendre(DF, () => S.caisse && S.caisse.clotures && S.caisse.clotures.length > 0);
  await DF.evaluate(() => render()); await DF.waitForTimeout(200);
  const vd = await DF.evaluate(() => document.getElementById('view').textContent);
  ok('DAF : « Examens payés aujourd\'hui » avec le tarif CNAMGS et la part à réclamer', /Examens payés aujourd'hui/.test(vd) && /Prise de sang/.test(vd) && /Avec CNAMGS/.test(vd) && /Part CNAMGS/.test(vd));
  ok('DAF : clôture avec examens', await DF.evaluate(() => { CA.voirCloture(S.caisse.clotures[0].session); const t = document.getElementById('modal').textContent; closeM(); return /Examens/.test(t) && /Avec CNAMGS/.test(t); }));
  ok('DAF : « Hospitalisation payée aujourd\'hui » (nuits et soins, sans / avec prise en charge)', /Hospitalisation payée aujourd'hui/.test(vd) && /Nuit en lit VIP/.test(vd) && /Avec prise en charge/.test(vd));   // AJOUTE (14/12/2026)
  ok('DAF prévenu à la clôture : hospitalisation et part CNAMGS', [...H.STORE.values()].some(d => JSON.stringify(d).includes('Hospitalisation (nuits et soins)')));   // AJOUTE (14/12/2026)
  ok('DAF prévenu à la clôture : examens et part CNAMGS', [...H.STORE.values()].some(d => JSON.stringify(d).includes('Examens : 1 payé(s)') && JSON.stringify(d).includes('part CNAMGS à réclamer')));

  // ---------- annulation d'un examen payé : retirée du bilan
  ok('Bilan : une annulation validée retire l\'examen', await DF.evaluate(() => { const R = [{lignes:[{k:'exam', ex:'Scanner', tarif:'avec', mt:26500, partC:8500}]}], A = [{k:'exam', ex:'Scanner', tarif:'avec', mt:26500, partC:8500}]; return CA.bilanExamens(R, A).length === 0 && CA.bilanExamens(R, []).length === 1; }));

  const errs = [].concat(A.erreurs, E.erreurs, C.erreurs, M.erreurs, DF.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
