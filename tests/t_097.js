// AJOUTE 0.9.7 : reconnaissance faciale : un visage illisible sur la borne (enregistré sur un autre
// appareil) ne doit plus faire basculer tout le monde sur le QR code
const H = require('./harness');   // AJOUTE : serveur local, navigateur, base imitée
const DIR = process.argv[2], PORT = +process.argv[3] || 8197;   // AJOUTE : dossier de l'application, port
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);   // AJOUTE : résultats
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';   // AJOUTE : application servie
  const browser = await H.chromium.launch();   // AJOUTE : navigateur
  const A = await H.ordinateur(browser, 't097', url);   // AJOUTE : un ordinateur
  await H.donneesTest(A);   // AJOUTE : comptes et personnel de test
  // AJOUTE : borne simulée (caméra, module et analyse remplacés ; on observe seulement la décision)
  const essai = async scenario => A.evaluate(async sc => {
    const sid = S.services[0].id, ag = S.personnel.filter(p => p.serviceId === sid).slice(0, 2);   // AJOUTE : 2 agents du même service
    ag.forEach((p, i) => p.badge = p.badge || {numero:'B' + i});   // AJOUTE : badges
    S.bio = {};   // AJOUTE : visages
    const lisible = await chiffrerModele(new Float32Array(128).fill(0.1));   // AJOUTE : chiffré par CETTE borne
    const etranger = {iv:b64(crypto.getRandomValues(new Uint8Array(12))), ct:b64(crypto.getRandomValues(new Uint8Array(528)))};   // AJOUTE : chiffré ailleurs
    S.bio[ag[0].id] = sc === 'aucun' ? etranger : lisible; S.bio[ag[1].id] = etranger;   // AJOUTE
    BORNE = Object.assign({}, BORNE || {}, {sid});   // AJOUTE : borne du service
    window._bioIllisibles = null; S.journal = [];   // AJOUTE
    let raison = null;   // AJOUTE
    window.ouvrirCamera = async () => { FLUX = {getTracks:() => []}; };   // AJOUTE : caméra imitée
    window.chargerVisage = async () => {};   // AJOUTE : module imité
    window.descripteur = async () => null;   // AJOUTE : pas d'analyse (seule la préparation est testée)
    window.passerQR = async r => { raison = r; };   // AJOUTE : on note le passage au QR code
    window.zoneVerif = h => { let z = document.getElementById('t097'); if(!z){ z = document.createElement('div'); z.id = 't097'; document.body.appendChild(z); } z.innerHTML = h; };   // AJOUTE
    await verifCamera();   // AJOUTE : vérification lancée
    const n = VERIF && VERIF.modeles ? VERIF.modeles.length : 0;   // AJOUTE
    clearTimeout(BOUCLE); VERIF = null;   // AJOUTE : arrêt de la boucle
    return {raison, n, journal:(S.journal[0] || {}).txt || '', nom:ag[1].prenom + ' ' + ag[1].nom};   // AJOUTE
  }, scenario);
  const r1 = await essai('un');   // AJOUTE : un visage lisible, un illisible
  ok('Un visage illisible ne bloque plus la borne (pas de passage au QR code)', r1.raison === null);
  ok('Le visage lisible reste comparé (' + r1.n + ')', r1.n === 1);
  ok('Journal : agent à réenregistrer sur ce poste', /à réenregistrer ici/.test(r1.journal) && r1.journal.includes(r1.nom));
  const r2 = await essai('aucun');   // AJOUTE : aucun visage lisible
  ok('Aucun visage lisible : QR code avec la vraie raison', /enregistrés sur un autre appareil/.test(r2.raison || ''));
  ok('Plus le message trompeur « module indisponible »', !/indisponible/.test(r2.raison || ''));
  console.log(log.join('\n'));
  await browser.close(); srv.close();   // AJOUTE
  process.exit(log.some(l => l.startsWith('ÉCHEC')) ? 1 : 0);   // AJOUTE
})().catch(e => { console.error(e); process.exit(1); });
