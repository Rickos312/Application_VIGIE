// AJOUTE 0.9.9 : connexion à la démo de test avec un compte de démonstration (fichier entier)
const {chromium} = require('playwright');
const URL = 'https://vigie-test-ergi.netlify.app/', HOP = 'Clinique VIGIE Démo', MDP = 'VigieDemo2026';
exports.chromium = chromium;
exports.cnx = async function(b, l, w){ const ctx = await b.newContext({viewport:{width:w || 1500, height:1100}, deviceScaleFactor:2}); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(URL, {waitUntil:'networkidle'}); await p.waitForTimeout(2500); await p.evaluate(() => vLogin()); await p.waitForTimeout(300);
  await p.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, l, MDP]); await p.waitForTimeout(6000); return p; };
