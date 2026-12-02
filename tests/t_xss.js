// Injecte des charges XSS dans toutes les données saisissables, puis visite chaque page de chaque rôle.
const H = require('./harness');
const X = n => `<img src=x onerror="window.__xss=(window.__xss||[]).concat('${n}')">`;
(async () => {
  const srv = await H.serveur(process.argv[2], 8151), url = 'http://localhost:8151/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'xss', url);
  await H.donneesTest(A);   // AJOUTE 0.9.5 : plus d'hôpital de démonstration
  const roles = await A.evaluate((X) => {
    const x = n => X.replace('NAME', n);
    S.settings.hopital = x('hopital');
    S.personnel.slice(0, 6).forEach((p, i) => { p.nom = x('nom' + i); p.prenom = x('prenom' + i); p.fonction = x('fonction' + i); p.matricule = x('mat' + i); });
    S.services.slice(0, 3).forEach((s, i) => { s.nom = x('service' + i); });
    (S.absences || []).slice(0, 3).forEach((a, i) => { a.motif = x('motif' + i); a.commentaire = x('comm' + i); });
    S.journal.unshift({t: new Date().toISOString(), txt: x('journal')});
    S.messages = S.messages || [];
    try { S.messages.push({id:'m1', de:'admin', a:['admin'], texte:x('message'), sujet:x('sujet'), t:new Date().toISOString(), imp:'urgent', lu:{}}); } catch(e) {}
    S.parcours = Object.assign(S.parcours || {}, {configure:true});
    S.litsSvc = {}; (S.services.slice(0,1)).forEach(s => { S.litsSvc[s.id] = {lits:[{id:'l1', nom:x('lit'), passage:false}], seq:1, conf:null}; });
    save();
    return Object.keys(ROLES);
  }, X('NAME'));
  const visited = [];
  for (const role of roles) {
    const c = await A.evaluate(r => (comptes().find(x => x.role === r) || {}).login, role);
    if (!c) continue;
    await A.evaluate(l => { try { closeM(); } catch(e) {} USER = Object.assign({}, comptes().find(x => x.login === l)); if (USER.svc) { const sv = S.services.find(s => s.nom === USER.svc); USER.sid = sv && sv.id; } $('#login').innerHTML = ''; $('#app').style.display = ''; }, c);
    const menu = await A.evaluate(() => (ROLES[USER.role].menu || MENU.map(m => m[0] || m.id)).map(m => typeof m === 'string' ? m : (m.id || m[0])));
    for (const v of menu) {
      try { await A.evaluate(v => { try { closeM(); } catch(e) {} go(v); }, v); await A.waitForTimeout(250); visited.push(role + ':' + v); } catch (e) {}
    }
  }
  // patient avec nom piégé dans le parcours (mode local)
  await A.evaluate((n) => { try { PP.creer && PP.creer('H', n); } catch(e) {} }, X('patient'));
  await A.evaluate(() => { try { go('parc'); } catch(e) {} }); await A.waitForTimeout(500);
  const hits = await A.evaluate(() => window.__xss || []);
  console.log('pages visitées :', visited.length);
  console.log('XSS déclenchés :', hits.length ? [...new Set(hits)].join(', ') : 'aucun');
  console.log('erreurs JS :', (A.erreurs || []).slice(0, 5));
  await browser.close(); srv.close();
})();
