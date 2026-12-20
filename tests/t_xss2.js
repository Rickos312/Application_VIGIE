const H = require('./harness');
const X = n => `<img src=x onerror="window.__xss=(window.__xss||[]).concat('${n}')">`;
(async () => {
  const srv = await H.serveur(process.argv[2], 8152), url = 'http://localhost:8152/';
  const browser = await H.chromium.launch();
  const A = await H.ordinateur(browser, 'xss2', url);
  await H.donneesTest(A);   // AJOUTE 0.9.5 : plus d'hôpital de démonstration
  // témoin : vérifier que le détecteur fonctionne
  await A.evaluate(x => { const d = document.createElement('div'); d.innerHTML = x; document.body.appendChild(d); }, X('temoin'));
  await A.waitForTimeout(300);
  console.log('témoin détecté :', JSON.stringify(await A.evaluate(() => window.__xss)));
  await A.evaluate(() => { window.__xss = []; });
  // administrateur, parcours en local, patient au nom piégé
  await A.evaluate(() => { const c = comptes().find(x => x.role === 'admin') || comptes()[0]; USER = Object.assign({}, c); $('#login').innerHTML = ''; $('#app').style.display = ''; S.parcours = Object.assign(S.parcours || {}, {configure:true}); save(); go('parc'); });
  await A.waitForTimeout(800);
  const ok = await A.evaluate(async x => { const i = document.getElementById('pp_nom'); if(!i) return 'pas de champ'; i.value = x; try { await PP.creer('H'); } catch(e) { return 'err ' + e.message; } return 'créé'; }, X('patient'));
  console.log('création patient :', ok);
  await A.waitForTimeout(1200);
  await A.evaluate(() => { try { PP.redessiner && PP.redessiner(); } catch(e) {} });
  await A.evaluate(() => { const t = document.querySelector('.pp-tok'); if (t) { t.dispatchEvent(new MouseEvent('mouseover', {bubbles:true})); t.click(); } }); await A.waitForTimeout(600);
  await A.evaluate(() => { try { closeM(); PP.vue('hist'); } catch(e) {} }); await A.waitForTimeout(800);
  await A.evaluate(() => { try { PP.vue('lits'); } catch(e) {} }); await A.waitForTimeout(500);
  console.log('XSS déclenchés :', JSON.stringify(await A.evaluate(() => window.__xss)));
  console.log('patients visibles :', await A.locator('.pp-tok').count());
  await browser.close(); srv.close();
})();
