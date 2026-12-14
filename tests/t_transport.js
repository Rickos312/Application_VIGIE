// AJOUTE (14/12/2026) : ambulancier et brancardier (transport.js). 1er scan du bracelet = prise en charge et « Envoyer vers »
// (toutes les étapes du parcours) ; 2e scan = arrivée, temps de trajet. Droits : l'agent ne déplace que le patient qu'il
// transporte, voit son nom seulement, aucun contenu médical ; sortie refusée s'il reste à payer.
// Usage : node t_transport.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8183;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique du Transport de Owendo';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
}
const modalTxt = page => page.evaluate(() => (document.getElementById('modal') || {}).textContent || '');
async function enroler(E, f){
  const r = await E.evaluate(async f => { const avant = new Set(Object.keys(PP.ST.pts)); EN.fiche();
    document.querySelector('input[name="en_sexe"][value="' + f.sexe + '"]').checked = true; document.getElementById('en_nom').value = f.nom; document.getElementById('en_prenom').value = f.prenom; document.getElementById('en_naiss').value = f.naiss;
    EN.majMedecins(); document.getElementById('en_med').value = f.med; EN.majCout(); await EN.enregistrer();
    const id = Object.keys(PP.ST.pts).find(k => !avant.has(k)); return {id, dos:id && PP.ST.pts[id].dossier}; }, f);
  await E.waitForTimeout(800); await E.evaluate(() => closeM()); await E.waitForTimeout(2500);
  return r;
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'admin', url);
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire OBAME'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('enrolement', 'Mme Prisca OBAME'); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Médecine générale', grade:'Généraliste'});
    CPT.wAjouter('labo', 'Mme Annick ELLA', {labo:'Prise de sang'}); CPT.wAjouter('brancardier', 'M. Patrick MOUGOLA'); CPT.wAjouter('ambulancier', 'M. Jean-Noël KOMBILA'); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const login = async nom => A.evaluate(n => S.comptes.find(c => c.nom === n).login, nom);
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const LM = await login('Dr Sylvie MINTSA'), LB = await login('M. Patrick MOUGOLA'), LA = await login('M. Jean-Noël KOMBILA');
  await A.waitForTimeout(2500);

  // ---------- connexion : page « Parcours patient » avec le panneau du transport
  const B = await H.ordinateur(browser, 'brancardier', url); await B.setViewportSize({width:1400, height:1200}); await connecter(B, LB, mdp(LB));
  const AM = await H.ordinateur(browser, 'ambulancier', url); await AM.setViewportSize({width:1400, height:1200}); await connecter(AM, LA, mdp(LA));
  ok('Brancardier : arrive sur « Parcours patient » (' + await B.evaluate(() => USER.role + ', ' + VIEW) + ')', await B.evaluate(() => USER.role === 'brancardier' && VIEW === 'parc'));
  ok('Brancardier : panneau « Brancardage » avec « Scanner un bracelet »', await B.evaluate(() => /Brancardage/.test(document.getElementById('view').textContent) && !!document.querySelector('#view button[onclick="TR.scanner()"]')));
  ok('Ambulancier : panneau « Ambulance »', await AM.evaluate(() => USER.role === 'ambulancier' && VIEW === 'parc' && /Ambulance/.test(document.getElementById('view').textContent)));

  // ---------- un patient payé à la caisse
  const E = await H.ordinateur(browser, 'enrolement', url); await connecter(E, 'enrolement', mdp('enrolement'));
  const C = await H.ordinateur(browser, 'caisse', url); await connecter(C, 'caisse', mdp('caisse'));
  const M = await H.ordinateur(browser, 'medecin', url); await connecter(M, LM, mdp(LM));
  const r1 = await enroler(E, {sexe:'01', nom:'Ndong', prenom:'Serge', naiss:'1979-05-12', med:LM}); const p1 = r1.id, D1 = r1.dos;
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), p1);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); }, p1); await C.waitForTimeout(3000);
  await attendre(B, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && EN.venueDe(PP.ST.pts[id]) && CA.reste(PP.ST.pts[id]) === 0, p1);

  // ---------- droits avant la prise en charge
  ok('Brancardier : ne déplace pas un patient qu\'il ne transporte pas', await B.evaluate(id => { PP.deplacer(id, 'pharma'); PP.demander(id, 'c:medecine-generale'); return PP.ST.pts[id].sal === 'caisse'; }, p1));
  ok('Brancardier : nom du patient caché avant la prise en charge', await B.evaluate(id => !EN.voitNom(PP.ST.pts[id]), p1));
  ok('Brancardier : pas de dossier médical ni de facture', await B.evaluate(a => { PP.ouvrir(a[1]); const t = document.getElementById('modal').textContent; closeM(); return DM.droits(a[0], PP.ST.pts[a[1]].venue).aucun && !/Facture|Encaisser/.test(t) && /Prendre en charge le transport/.test(t); }, [D1, p1]));

  // ---------- 1er scan : prise en charge, choix de l'étape (toutes les étapes du parcours + sortie)
  await B.evaluate(d => TR.scan(d), D1); await B.waitForTimeout(200);
  const opts = await B.evaluate(() => [...document.querySelectorAll('#tr_dest option')].map(o => o.value).filter(Boolean));
  ok('1er scan : fiche de transport, « Envoyer vers » = toutes les étapes du parcours et la sortie (' + opts.join(', ') + ')', opts.length >= 5 && opts.includes('c:medecine-generale') && opts.includes('x:labo') && opts.includes('sortie') && !opts.includes('caisse'));
  ok('Moyens du brancardier : brancard, fauteuil roulant, lit, à pied', await B.evaluate(() => [...document.querySelectorAll('#tr_mode option')].map(o => o.value).join() === 'Brancard,Fauteuil roulant,Lit,À pied, accompagné'));
  await B.evaluate(id => { document.getElementById('tr_dest').value = 'c:medecine-generale'; document.getElementById('tr_mode').value = 'Fauteuil roulant'; TR.prendre(id); }, p1); await B.waitForTimeout(300);
  ok('Prise en charge : patient envoyé vers la consultation, transport ouvert', await B.evaluate(id => { const p = PP.ST.pts[id]; return p.sal === 'c:medecine-generale' && p.transport && p.transport.login === USER.login && p.transport.de === 'caisse' && p.transport.mode === 'Fauteuil roulant'; }, p1));
  ok('Étape notée « transport par le brancardier »', await B.evaluate(id => { const e = PP.I.etapeCourante(PP.ST.pts[id]); return e.s === 'c:medecine-generale' && e.tr && e.tr.nom === 'M. Patrick MOUGOLA' && !e.ar; }, p1));
  ok('Brancardier : voit maintenant le nom (vérification d\'identité) : ' + await B.evaluate(id => EN.voitNom(PP.ST.pts[id]) ? EN.nomComplet(EN.dossierDe(PP.ST.pts[id])) : '', p1), await B.evaluate(id => EN.voitNom(PP.ST.pts[id]), p1));
  ok('Panneau : 1 transport en cours avec le bouton « Arrivée »', await B.evaluate(() => { PP.redessiner(); return /En cours1/.test(document.querySelector('.tr-pan .tr-k').textContent) && !!document.querySelector('.tr-pan button[onclick^="TR.arrivee"]'); }));
  await B.waitForTimeout(2500);
  ok('Médecin : patient « en route vers vous » avec « En transport · Fauteuil roulant »', !!await attendre(M, id => { const p = PP.ST.pts[id]; return p && p.sal === 'c:medecine-generale' && p.transport; }, p1) && await M.evaluate(() => { PP.redessiner(); return /En transport · Fauteuil roulant/.test(document.getElementById('view').textContent); }));
  ok('Médecin : message « en route vers Consultation »', [...H.STORE.values()].some(d => JSON.stringify(d).includes('en route vers Consultation Médecine générale')));
  ok('Ambulancier : patient déjà transporté par un autre agent refusé', await AM.evaluate(d => TR.scan(d).type === 'autre', D1) && await AM.evaluate(id => { TR.prendre(id, 'pharma', 'Ambulance'); return PP.ST.pts[id].transport.login !== USER.login; }, p1));

  // ---------- 2e scan : arrivée, temps de trajet
  await B.waitForTimeout(1500);
  await B.evaluate(d => TR.scan(d), D1); await B.waitForTimeout(300);
  const rec = await B.evaluate(id => { const p = PP.ST.pts[id]; return {tr:p.transport, L:p.transports, e:PP.I.etapeCourante(p), reg:S.transports[0]}; }, p1);
  ok('2e scan : arrivée, trajet ' + Math.round((rec.L && rec.L[0] ? rec.L[0].dur : 0) / 100) / 10 + ' s enregistré', !rec.tr && rec.L && rec.L.length === 1 && rec.L[0].dur >= 1500 && rec.L[0].de === 'caisse' && rec.L[0].vers === 'c:medecine-generale');
  ok('Arrivée notée sur l\'étape (fin du trajet, début de l\'attente)', rec.e.ar && rec.e.arTr && rec.e.arPar === 'M. Patrick MOUGOLA' && !rec.e.pc);
  ok('Journal des transports et dossier du patient', rec.reg && rec.reg.id === rec.L[0].id && await B.evaluate(id => (EN.venueDe(PP.ST.pts[id]).transports || []).length === 1, p1));
  ok('Après l\'arrivée : le brancardier ne peut plus déplacer le patient et ne voit plus son nom', await B.evaluate(id => { PP.deplacer(id, 'pharma'); return PP.ST.pts[id].sal === 'c:medecine-generale' && !EN.voitNom(PP.ST.pts[id]); }, p1));
  ok('Panneau : 1 transport aujourd\'hui, trajet moyen affiché', await B.evaluate(() => { PP.redessiner(); const t = document.querySelector('.tr-pan .tr-k').textContent; return /aujourd'hui1/.test(t) && !/Trajet moyen—/.test(t); }));
  await B.waitForTimeout(2500);
  await attendre(M, id => { const e = PP.I.etapeCourante(PP.ST.pts[id]); return e && e.ar && !PP.ST.pts[id].transport; }, p1);
  ok('Médecin : patient arrivé (attente en cours), transport visible dans sa fiche', await M.evaluate(id => { PP.ouvrir(id); const t = document.getElementById('modal').textContent; closeM(); return /Transports : Caisse → Consultation Médecine générale/.test(t); }, p1));

  // ---------- examens payés à la caisse : le brancardier emmène au laboratoire sans refacturer
  await M.evaluate(id => { PP.prendre(id); closeM(); PP.demander(id, 'x:labo'); }, p1); await M.waitForTimeout(200);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, p1); await M.waitForTimeout(2500);
  await attendre(C, id => PP.ST.pts[id].sal === 'caisse' && EN.venueDe(PP.ST.pts[id]).lignes.some(l => l.k === 'exam'), p1);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); }, p1); await C.waitForTimeout(3000);
  await attendre(B, id => PP.ST.pts[id].sal === 'caisse' && CA.reste(PP.ST.pts[id]) === 0 && PP.ST.pts[id].exAttente, p1);
  await B.evaluate(id => TR.prendre(id, 'x:labo', 'Brancard'), p1); await B.waitForTimeout(300);
  ok('Brancardier : caisse → laboratoire avec l\'examen payé, sans nouvelle facture', await B.evaluate(id => { const p = PP.ST.pts[id], v = EN.venueDe(p); return p.sal === 'x:labo' && p.ex.indexOf('Prise de sang') > -1 && v.lignes.filter(l => l.k === 'exam').length === 1 && !p.exAttente; }, p1));
  await B.evaluate(id => TR.arrivee(id), p1); await B.waitForTimeout(300);

  // ---------- sortie (transfert en ambulance) : refusée s'il reste à payer, puis faite au 2e scan
  const r2 = await enroler(E, {sexe:'02', nom:'Moussavou', prenom:'Léa', naiss:'1950-02-03', med:LM}); const p2 = r2.id, D2 = r2.dos;
  await attendre(AM, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), p2);
  ok('Ambulancier : sortie refusée tant qu\'il reste à payer', await AM.evaluate(id => { const r = TR.prendre(id, 'sortie', 'Ambulance'); return !r && !PP.ST.pts[id].transport; }, p2));
  await attendre(C, id => PP.ST.pts[id] && !!EN.venueDe(PP.ST.pts[id]), p2);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Mobile money'; CA.encaisser(id); closeM(); }, p2); await C.waitForTimeout(3000);
  await attendre(AM, id => CA.reste(PP.ST.pts[id]) === 0, p2);
  await AM.evaluate(d => TR.scan(d), D2); await AM.waitForTimeout(200);
  ok('Moyens de l\'ambulancier : ambulance en premier', await AM.evaluate(() => document.getElementById('tr_mode').value === 'Ambulance'));
  await AM.evaluate(id => { document.getElementById('tr_dest').value = 'sortie'; TR.prendre(id); }, p2); await AM.waitForTimeout(300);
  ok('Ambulance vers la sortie : le patient reste dans le parcours pendant le trajet', await AM.evaluate(id => { const p = PP.ST.pts[id]; return !p.fin && p.transport && p.transport.vers === 'sortie'; }, p2));
  await AM.waitForTimeout(1200);
  await AM.evaluate(d => TR.scan(d), D2); await AM.waitForTimeout(300);
  ok('2e scan (arrivée) : sortie enregistrée, transport dans le journal', await AM.evaluate(d => { const r = S.transports.find(x => x.pid === d && x.vers === 'sortie'); return !!r && r.mode === 'Ambulance' && r.dur >= 1000 && !EN.ppDuDossier(d); }, D2));
  ok('Bracelet d\'un patient sorti : « pas de parcours en cours »', await AM.evaluate(d => TR.scan(d).type === 'termine', D2));
  ok('Bracelet inconnu', await AM.evaluate(() => TR.scan('029999XXXX010101999').type === 'inconnu'));
  ok('Un autre compte (caisse) ne peut pas utiliser le transport', await C.evaluate(d => TR.scan(d).type === 'refus', D1));
  ok('Journal de l\'hôpital (vu par l\'administrateur) : prises en charge et arrivées', !!await attendre(A, () => S.journal.filter(j => /^Transport : /.test(j.txt)).length >= 6, null, 30000));
  ok('Page Comptes : le brancardier a ses fonctions (plus « prochaine version »)', await A.evaluate(() => { go('equipe'); CPT.sous('brancardier'); return /scanne le bracelet du patient/.test(document.getElementById('view').textContent); }));

  const errs = [].concat(A.erreurs, B.erreurs, AM.erreurs, E.erreurs, C.erreurs, M.erreurs).filter(x => !/Failed to load|net::|favicon/.test(x));
  ok('Aucune erreur JavaScript (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0);
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log('\n' + (log.length - n) + ' / ' + log.length + ' vérifications réussies');
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
