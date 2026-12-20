// AJOUTE 0.9.6 (03/12/2026) : montée en charge. Un hôpital de 3 000 agents sur plusieurs postes :
// enregistrement en morceaux (plus de limite de 1 Mo), archives des anciens pointages, fusion entre postes,
// lecture seulement s'il y a du nouveau, index des pointages (rapidité), IndexedDB (localStorage plein).
// Utilisation : node t_charge.js ../app
'use strict';   // AJOUTE : mode strict
const H = require('./harness');   // AJOUTE : banc de test (Firestore imité, plusieurs navigateurs)
const MORCEAUX = require('../console/morceaux');   // AJOUTE : même lecture que la console ERGI
const DIR = process.argv[2], PORT = +process.argv[3] || 8236;   // AJOUTE : dossier de l'application, port
const N = +process.env.VIGIE_N || 3000;   // AJOUTE : nombre d'agents (au-delà de l'ancienne limite d'environ 2 000) ; VIGIE_N=5000 pour l'essai à 5 000
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);   // AJOUTE : résultats
async function calme(page){   // AJOUTE : ferme les fenêtres d'aide
  await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); });   // AJOUTE
  await page.waitForTimeout(1500); await page.evaluate(() => closeM());   // AJOUTE
}
async function attendreEnvoi(postes, extra){   // AJOUTE : tous les envois terminés
  for(let i = 0; i < 160; i++){   // AJOUTE : 80 s au plus
    await postes[0].waitForTimeout(500);   // AJOUTE
    const e = await Promise.all(postes.map(p => p.evaluate(() => !!(S && !S.envoiEnAttente))));   // AJOUTE
    if(e.every(Boolean)) break;   // AJOUTE
  }
  await postes[0].waitForTimeout(extra || 2000);   // AJOUTE
}
function enLigne(id){   // AJOUTE : hôpital complet tel qu'il est en ligne (comme la console)
  const docs = {}; for(const [p, r] of H.STORE) if(p.indexOf('hopitaux/') === 0) docs[p.slice(9)] = r.data;   // AJOUTE : documents par identifiant
  return MORCEAUX.assembler(JSON.parse(docs[id].donnees), docs, id);   // AJOUTE
}
function versions(){ const v = {}; for(const [p, r] of H.STORE) v[p] = r.v; return v; }   // AJOUTE : numéro de version de chaque document
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';   // AJOUTE : serveur local
  const browser = await H.chromium.launch();   // AJOUTE
  const HOP = 'CHU Test Charge';   // AJOUTE : hôpital de test
  const A = await H.ordinateur(browser, 'poste-RH', url);   // AJOUTE : premier poste (création de l'hôpital)
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Paul MBA'); v('w_mdp', 'Secret-VIGIE-2026'); v('w_mdp2', 'Secret-VIGIE-2026'); v('w_adm', 'Mme Claire ADMIN'); v('w_ville', 'Libreville'); }, HOP);   // AJOUTE
  await A.waitForTimeout(300); await A.evaluate(() => wEtape(1)); await A.waitForTimeout(300);   // AJOUTE
  await A.evaluate(() => { wTerminer();   /* MODIFIE 0.9.8 : plus de formule ni de paiement (SUPPRIME : choisirFormule('an1'); payer();) */ }); await A.waitForTimeout(2600);   // AJOUTE
  await A.evaluate(() => entrerDG()); await A.waitForTimeout(1500);   // AJOUTE
  const mdpDG = await A.evaluate(() => (MDP_PROVISOIRES.find(x => x.login === 'dg') || {}).mdp);   // AJOUTE : mot de passe du directeur
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A); await A.waitForTimeout(2500);   // AJOUTE
  const id = await A.evaluate(() => PP.hop());   // AJOUTE : identifiant en ligne

  // AJOUTE : 1. 3 000 agents, pointages d'aujourd'hui, pointages de 20 jours, heures de paie de 3 mois
  const t0 = Date.now();   // AJOUTE
  await A.evaluate(a => {   // AJOUTE
    const [n, maintenant] = a, sv = S.services, jour = 864e5;   // AJOUTE
    for(let i = 0; i < n; i++) S.personnel.push({id:'ag' + i, matricule:'CHU-' + (10000 + i), nom:'NOM' + i, prenom:'Prenom' + i, fonction:'Infirmier diplômé d\'État', poste:'Agent', statutPro:'Titulaire', categorie:'paramedical', equipe:'eqA', serviceId:sv[i % sv.length].id, sexe:i % 2 ? 'F' : 'H', badge:{numero:'B-' + i, cree:'2026-01-05'}});   // AJOUTE : agents
    for(let i = 0; i < n; i++){ const p = S.personnel[S.personnel.length - n + i]; S.pointages.push({pid:p.id, sid:p.serviceId, type:'entree', t:420, ts:maintenant - 2 * 3600e3, mode:'Visage'}); }   // AJOUTE : entrées d'aujourd'hui
    for(let i = 0; i < n; i++){ const p = S.personnel[S.personnel.length - n + i]; S.pointages.push({pid:p.id, sid:p.serviceId, type:'entree', t:420, ts:maintenant - 20 * jour, mode:'Visage', vieux:1}); }   // AJOUTE : pointages d'il y a 20 jours (à archiver)
    S.paieHeures = {}; ['2026-10', '2026-11', '2026-12'].forEach(m => { S.paieHeures[m] = {}; for(let i = 0; i < n; i++) S.paieHeures[m]['ag' + i] = {trav:9600, hs:120, postes:20}; });   // AJOUTE : paie
    save();   // AJOUTE
  }, [N, Date.now()]);
  await attendreEnvoi([A], 1500);   // AJOUTE
  const doc = H.STORE.get('hopitaux/' + id).data;   // AJOUTE : noyau en ligne
  const nbMorceaux = [...H.STORE.keys()].filter(p => p.indexOf('hopitaux/' + id + '--m--') === 0).length;   // AJOUTE
  ok('Envoi d\'un hôpital de ' + N + ' agents en ' + Math.round((Date.now() - t0) / 1000) + ' s (avant : refusé au-delà de 1 Mo)', !!doc && doc.stockage === 2);   // AJOUTE
  ok('Noyau léger : ' + Math.round(doc.donnees.length / 1024) + ' Ko (limite d\'un document : 1 Mo) ; taille totale ' + Math.round(doc.taille / 1024) + ' Ko', doc.donnees.length < 200000 && doc.taille > 1000000);   // AJOUTE
  ok('Hôpital découpé en ' + nbMorceaux + ' morceaux', nbMorceaux >= 20);   // AJOUTE
  let L = enLigne(id);   // AJOUTE
  const ags = P => P.filter(x => /^ag\d+$/.test(x.id));   // AJOUTE : agents de test (l'hôpital a déjà le directeur et l'administrateur)
  ok('En ligne : ' + ags(L.personnel).length + ' agents de test (comptes lisibles par le serveur d\'authentification : ' + JSON.parse(doc.donnees).comptes.length + ')', ags(L.personnel).length === N && Array.isArray(JSON.parse(doc.donnees).comptes));   // AJOUTE
  ok('Pointages d\'aujourd\'hui tous en ligne (' + L.pointages.filter(x => !x.vieux).length + ')', L.pointages.filter(x => !x.vieux && /^ag/.test(x.pid)).length === N);   // AJOUTE : avant : seuls les 200 derniers partaient
  ok('Pointages de plus de 14 jours retirés des données courantes', !L.pointages.some(x => x.vieux));   // AJOUTE
  const archives = [...H.STORE.keys()].filter(p => p.indexOf('hopitaux/' + id + '--arch--pointages-') === 0);   // AJOUTE
  const archives_n = archives.reduce((a, p) => a + JSON.parse(H.STORE.get(p).data.donnees).length, 0);   // AJOUTE
  ok('Pointages anciens archivés en ligne : ' + archives_n + ' dans ' + archives.length + ' document(s)', archives_n === N);   // AJOUTE
  ok('Poste RH : pointages anciens retirés aussi, agents marqués « a déjà pointé »', await A.evaluate(n => !S.pointages.some(x => x.vieux) && Object.keys(S.dejaPointe || {}).length >= n, N));   // AJOUTE
  ok('Paie : ' + Object.keys(L.paieHeures).length + ' mois intacts', Object.keys(L.paieHeures).length === 3 && Object.keys(L.paieHeures['2026-11']).length === N);   // AJOUTE

  // AJOUTE : 2. un deuxième poste se connecte et reçoit tout l'hôpital
  const B = await H.ordinateur(browser, 'borne-SAU', url);   // AJOUTE
  await B.evaluate(() => vLogin()); await B.waitForTimeout(200);   // AJOUTE
  await B.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = 'dg'; document.getElementById('lg_p').value = a[1]; connexion(); }, [HOP, mdpDG]);   // AJOUTE
  await B.waitForTimeout(6000); await H.mdpPerso(B); await B.waitForTimeout(2500); await calme(B);   // AJOUTE
  ok('Deuxième poste : ' + await B.evaluate(() => S.personnel.length) + ' agents reçus', await B.evaluate(n => S.personnel.length >= n, N));   // AJOUTE
  await attendreEnvoi([A, B], 2000);   // AJOUTE

  // AJOUTE : 3. modifications simultanées sur les deux postes : rien ne se perd
  const avant = versions();   // AJOUTE : pour compter les documents réécrits
  await Promise.all([   // AJOUTE
    A.evaluate(() => { S.pointages.push({pid:'ag1', sid:S.personnel[1].serviceId, type:'sortie', t:900, ts:Date.now(), test:'A'}); save(); }),   // AJOUTE : pointage sur le poste A
    B.evaluate(() => { S.pointages.push({pid:'ag2', sid:S.personnel[2].serviceId, type:'sortie', t:900, ts:Date.now(), test:'B'}); const p = S.personnel.find(x => x.id === 'ag5'); p.tel = '077 00 00 05'; save(); })   // AJOUTE : pointage + téléphone sur le poste B
  ]);
  await attendreEnvoi([A, B], 2500);   // AJOUTE
  L = enLigne(id);   // AJOUTE
  const tests = L.pointages.filter(x => x.test).map(x => x.test).sort();   // AJOUTE
  ok('Deux pointages simultanés sur deux postes : les deux sont en ligne ' + JSON.stringify(tests), tests.join() === 'A,B');   // AJOUTE
  ok('Téléphone modifié sur un poste : conservé en ligne', (L.personnel.find(x => x.id === 'ag5') || {}).tel === '077 00 00 05');   // AJOUTE
  ok('Aucun agent perdu ni dupliqué (' + ags(L.personnel).length + ')', ags(L.personnel).length === N && new Set(L.personnel.map(x => x.id)).size === L.personnel.length);   // AJOUTE
  const apres = versions(), reecrits = Object.keys(apres).filter(p => p.indexOf('--m--') > 0 && p.indexOf(id) > 0 && apres[p] !== avant[p]).length;   // AJOUTE
  ok('Seuls les morceaux modifiés sont réécrits : ' + reecrits + ' sur ' + nbMorceaux, reecrits > 0 && reecrits <= 8);   // AJOUTE : avant : tout l'hôpital à chaque envoi

  // AJOUTE : 4. rien n'est téléchargé quand rien ne change
  await B.waitForTimeout(16000);   // AJOUTE : le poste B a récupéré la dernière version
  const r = await B.evaluate(async i => { const f = await PP.fb(); await VIGIE_charge.lire(f, i, false); await new Promise(z => setTimeout(z, 1200)); const x = await VIGIE_charge.lire(f, i, true); return !!(x && x.inchange); }, id);   // AJOUTE
  ok('Lecture toutes les 15 s : rien n\'est téléchargé tant que rien ne change (signal)', r);   // AJOUTE
  await A.evaluate(() => { S.journal.unshift({t:new Date().toISOString(), txt:'Changement test charge'}); save(); });   // AJOUTE : changement sur A
  await attendreEnvoi([A], 1500);   // AJOUTE
  const r2 = await B.evaluate(async i => { const f = await PP.fb(); const x = await VIGIE_charge.lire(f, i, true); return !!(x && !x.inchange && x.data); }, id);   // AJOUTE
  ok('Changement sur un autre poste : signal reçu, nouvelle version lue', r2);   // AJOUTE

  // AJOUTE : 5. rapidité : statut de tous les agents
  const ms = await B.evaluate(() => { const t = performance.now(); S.personnel.forEach(p => statut(p)); return Math.round(performance.now() - t); });   // AJOUTE
  ok('Statut des ' + N + ' agents calculé en ' + ms + ' ms (avant : plusieurs secondes)', ms < 300);   // AJOUTE
  const msr = await B.evaluate(() => { VIEW = 'dash'; const t = performance.now(); try{ render(); }catch(e){} return Math.round(performance.now() - t); });   // AJOUTE
  ok('Tableau de bord de ' + N + ' agents affiché en ' + msr + ' ms', msr < 3000);   // AJOUTE

  // AJOUTE : 6. enregistrement local : photos (localStorage plein) -> IndexedDB, et rechargement de la page
  await A.evaluate(() => {   // AJOUTE : 150 photos (≈ 35 Ko chacune) : plus de 5 Mo
    const c = document.createElement('canvas'); c.width = 240; c.height = 300; const g = c.getContext('2d');   // AJOUTE
    for(let k = 0; k < 3000; k++){ g.fillStyle = 'hsl(' + (k * 37 % 360) + ',40%,' + (30 + k % 50) + '%)'; g.fillRect(Math.random() * 240, Math.random() * 300, 10, 10); }   // AJOUTE
    const ph = c.toDataURL('image/jpeg', 0.82); for(let i = 0; i < 150; i++) S.personnel[i].photo = ph; save();   // AJOUTE
  });
  await A.waitForTimeout(1500); await A.evaluate(() => VIGIE_local.flush());   // AJOUTE
  ok('Hôpital trop gros pour localStorage : enregistré dans IndexedDB (' + await A.evaluate(() => VIGIE_local.mode) + ')', await A.evaluate(() => VIGIE_local.mode === 'IndexedDB'));   // AJOUTE
  await attendreEnvoi([A], 3000);   // AJOUTE : photos envoyées
  await A.reload(); await A.waitForTimeout(3500);   // AJOUTE : rechargement de la page (session gardée dans l'onglet)
  const rel = await A.evaluate(() => ({n:(S.personnel || []).length, ph:(S.personnel || []).filter(p => p.photo).length, pret:VIGIE_local.pret}));   // AJOUTE
  ok('Après rechargement : ' + rel.n + ' agents et ' + rel.ph + ' photos relus depuis IndexedDB', rel.pret && rel.n >= N && rel.ph >= 150);   // AJOUTE

  // AJOUTE : 7. console ERGI : même lecture (effectifs exacts)
  ok('Console ERGI : l\'hôpital rebâti compte ' + ags(enLigne(id).personnel).length + ' agents de test', ags(enLigne(id).personnel).length === N);   // AJOUTE

  const erreurs = [A, B].flatMap(p => p.erreurs);   // AJOUTE
  ok('Aucune erreur dans les navigateurs' + (erreurs.length ? ' : ' + erreurs.slice(0, 3).join(' | ') : ''), erreurs.length === 0);   // AJOUTE
  console.log(log.join('\n'));   // AJOUTE
  const ko = log.filter(l => l.indexOf('ÉCHEC') === 0).length;   // AJOUTE
  console.log(ko ? 'ÉCHEC  ' + ko + ' contrôle(s) en échec' : 'OK   ' + log.length + ' contrôles');   // AJOUTE : résumé
  await browser.close(); srv.close(); process.exit(ko ? 1 : 0);   // AJOUTE
})().catch(e => { console.error('ÉCHEC ', e); process.exit(1); });   // AJOUTE
