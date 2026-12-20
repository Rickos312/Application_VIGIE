// AJOUTE 1.0 (20/12/2026, fichier entier) : ajoute le kinésithérapeute et le psychologue à une démo en ligne SANS remise à zéro.
// L'administrateur de la démo crée les deux comptes par la page Comptes (l'application fait tout elle-même : rien n'est écrit
// à la main dans la base), puis chaque compte choisit le mot de passe commun de la démonstration.
// Un compte déjà présent (même rôle) n'est pas recréé : le script peut être relancé sans doublon.
// Usage : node outils/demo_kine_psy.js https://vigie-demo-ergi.netlify.app/   (ou l'adresse d'un serveur de test)
const { chromium } = require('playwright'), path = require('path');
const URL0 = process.argv[2] || 'http://localhost:8790/';
const CD = require(path.join(__dirname, '..', 'demo-netlify', 'netlify', 'functions', 'comptes-demo.json'));
const NOUVEAUX = [['kine', {civ:'M.', prenom:'Kevin', nom:'MAGANGA'}], ['psy', {civ:'Mme', prenom:'Laure', nom:'NZOGHE'}]];
async function poste(b, login, mdp){
  const ctx = await b.newContext({viewport:{width:1400, height:1000}}), P = await ctx.newPage();
  P.errs = []; P.on('pageerror', e => P.errs.push(e.message));
  await P.goto(URL0, {waitUntil:'load'}); await P.waitForTimeout(2000);
  await P.evaluate(a => { vLogin(); document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [CD.hopital, login, mdp]);
  for(let i = 0; i < 40 && !(await P.evaluate(() => (typeof USER !== 'undefined' && !!USER) ||   /* MODIFIE 1.0 : USER n'est pas une propriété de window */ !!document.getElementById('of_m1'))); i++) await P.waitForTimeout(500);
  await P.waitForTimeout(3000);   // base de l'hôpital lue en entier
  return P;
}
(async () => {
  const b = await chromium.launch();
  const A = await poste(b, 'admin', CD.mdp);
  if(!(await A.evaluate(() => typeof USER !== 'undefined' && USER && USER.role === 'admin'   /* MODIFIE 1.0 */))) throw new Error('connexion administrateur impossible');
  const crees = await A.evaluate(L => {
    MDP_PROVISOIRES = []; closeM(); go('equipe'); const out = [];
    L.forEach(x => { if(S.comptes.some(c => c.role === x[0] && c.actif !== false)) return; CPT.sous(x[0]); CPT.creer(x[1]); });
    (MDP_PROVISOIRES || []).forEach(m => out.push({login:m.login, mdp:m.mdp}));
    closeM(); return out;
  }, NOUVEAUX);
  await A.waitForTimeout(8000);   // envoi à la base de démonstration
  // AJOUTE 1.0 : compte déjà présent mais sans le mot de passe commun -> l'administrateur génère un mot de passe provisoire (VG.regenerer, comme le bouton de la page)
  for(const [role] of NOUVEAUX){
    const login = await A.evaluate(r => (S.comptes.find(c => c.role === r && c.actif !== false) || {}).login, role);   // AJOUTE 1.0
    if(!login || crees.some(c => c.login === login)) continue;   // AJOUTE 1.0
    const T = await poste(b, login, CD.mdp), ok = await T.evaluate(() => typeof USER !== 'undefined' && !!USER); await T.context().close();   // AJOUTE 1.0
    if(ok) continue;   // AJOUTE 1.0 : le mot de passe commun fonctionne déjà
    const mp = await A.evaluate(l => { VG.regenerer(l); const k = [...document.querySelectorAll('#modal code')].map(x => x.textContent); closeM(); return k[k.length - 1]; }, login);   // AJOUTE 1.0
    if(mp) crees.push({login, mdp:mp});   // AJOUTE 1.0
  }
  await A.waitForTimeout(8000);   // AJOUTE 1.0 : envoi à la base de démonstration
  console.log('Comptes créés : ' + (crees.map(c => c.login).join(', ') || 'aucun (déjà présents)'));
  for(const c of crees){
    const P = await poste(b, c.login, c.mdp);
    const r = await P.evaluate(m => { if(!document.getElementById('of_m1')) return 'pas d\'écran de mot de passe'; document.getElementById('of_m1').value = m; document.getElementById('of_m2').value = m; OF.validerMdp(true); return 'mot de passe de démonstration choisi'; }, CD.mdp);
    await P.waitForTimeout(6000);
    console.log(c.login + ' : ' + r + (P.errs.length ? ' (erreurs : ' + P.errs.join(' | ') + ')' : ''));
    await P.context().close();
  }
  // vérification : connexion avec le mot de passe commun, salle et menus
  for(const [role] of NOUVEAUX){
    const login = await A.evaluate(r => (S.comptes.find(c => c.role === r && c.actif !== false) || {}).login, role);
    const P = await poste(b, login, CD.mdp);
    const v = await P.evaluate(() => (typeof USER !== 'undefined' && USER) ?  {login:USER.login, role:USER.role, salles:PP.I.mesSalles(), menu:ROLES[USER.role].menu} : null);   // MODIFIE 1.0 : USER n'est pas une propriété de window
    console.log('Vérification ' + role + ' : ' + JSON.stringify(v) + (P.errs.length ? ' erreurs : ' + P.errs.join(' | ') : ''));
    await P.context().close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
