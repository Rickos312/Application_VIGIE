// AJOUTE 1.0 (18/12/2026) : remplit les stocks de démonstration (pharmacie et laboratoire) avec outils/catalogue_demo.json,
// en se connectant comme la pharmacie et le laboratoire (l'application crée elle-même les articles : rien n'est écrit à la main dans la base).
// Les articles déjà présents (même nom) ne sont pas recréés : le script peut être relancé sans doublon.
// Usage : node outils/demo_stock.js https://vigie-demo-ergi.netlify.app/   (ou l'adresse d'un serveur de test)
const { chromium } = require('playwright'), path = require('path');
const URL0 = process.argv[2] || 'http://localhost:8790/';
const CAT = require(path.join(__dirname, 'catalogue_demo.json'));
const CD = require(path.join(__dirname, '..', 'demo-netlify', 'netlify', 'functions', 'comptes-demo.json'));
const jour = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
(async () => {
  const b = await chromium.launch();
  let total = 0;
  for(const [login, L] of [['pharmacie', CAT.pharmacie], ['labo.sang', CAT.labo]]){
    const ctx = await b.newContext(), P = await ctx.newPage();
    const errs = []; P.on('pageerror', e => errs.push(e.message));
    await P.goto(URL0, {waitUntil:'load'}); await P.waitForTimeout(1500);
    await P.evaluate(a => { vLogin(); document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [CD.hopital, login, CD.mdp]);
    for(let i = 0; i < 40 && !(await P.evaluate(() => !!(window.USER && window.SK))); i++) await P.waitForTimeout(500);
    await P.waitForTimeout(3000);   // base de l'hôpital lue en entier
    const r = await P.evaluate(a => { const L = a[0], j = a[1]; let n = 0; SK.sansConfirm = true; closeM();
      L.forEach(x => { if(SK.DB().arts.some(y => y.actif !== false && y.nom === x.nom)) return; const o = Object.assign({}, x, {per0:x.per !== undefined ? j[x.nom] : ''}); if(SK.articleOk('', o)) n++; });
      return {n, dep:SK.monDep(), user:USER && USER.login}; }, [L, Object.fromEntries(L.map(x => [x.nom, x.per !== undefined ? jour(x.per) : '']))]);
    await P.waitForTimeout(6000);   // envoi à la base de démonstration
    console.log(login + ' : ' + r.n + ' article(s) ajouté(s) (' + r.dep + ')' + (errs.length ? ' erreurs : ' + errs.join(' | ') : ''));
    total += r.n; await ctx.close();
  }
  await b.close(); console.log('Total : ' + total);
})().catch(e => { console.error(e); process.exit(1); });
