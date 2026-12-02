// Banc de test VIGIE : serveur local + imitation de Firestore partagée entre plusieurs "ordinateurs" (contextes de navigateur)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const http = require('http'), fs = require('fs'), path = require('path');

function serveur(dir, port){
  return new Promise(ok => {
    const s = http.createServer((q, r) => {
      let f = path.join(dir, decodeURIComponent(q.url.split('?')[0]));
      if(f.endsWith('/')) f += 'index.html';
      fs.readFile(f, (e, d) => { if(e){ r.writeHead(404); r.end(); return; } r.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(d); });
    }).listen(port, () => ok(s));
  });
}

const APP_MOD = `const apps=[];export function initializeApp(o,n){n=n||'[DEFAULT]';if(apps.find(a=>a.name===n)){throw new Error('duplicate-app '+n);}const a={name:n,options:o};apps.push(a);return a;}export function getApps(){return apps.slice();}export function getApp(n){n=n||'[DEFAULT]';return apps.find(a=>a.name===n);}`;
const FS_MOD = `
window.__fsA=(op,a,b,c)=>window.__fs(op,a===undefined?null:a,b===undefined?null:b,c===undefined?null:c,window.__claims||null);
export function getFirestore(app){return {app};}
export function doc(db,c,id){return {path:c+'/'+id,id};}
export function deleteField(){return {__op:'del'};}
export function arrayUnion(...v){return {__op:'union',v};}
function snap(r){const d=r&&r.data?JSON.parse(JSON.stringify(r.data)):undefined;return {exists:()=>!!d,data:()=>d};}
export async function getDoc(ref){return snap(await window.__fsA('get',ref.path));}
export async function setDoc(ref,data,o){await window.__fsA('set',ref.path,data,!!(o&&o.merge));}
export function onSnapshot(ref,cb,err){let v=-1,stop=false;const t=async()=>{if(stop)return;try{const r=await window.__fsA('get',ref.path);if(r.v!==v){v=r.v;cb(snap(r));}}catch(e){}if(!stop)setTimeout(t,250);};t();return ()=>{stop=true;};}
export async function runTransaction(db,fn){for(let i=0;i<8;i++){const reads={},writes=[];const tx={get:async ref=>{const r=await window.__fsA('get',ref.path);reads[ref.path]=r.v;return snap(r);},set:(ref,d,o)=>{writes.push([ref.path,d,!!(o&&o.merge)]);return tx;}};const res=await fn(tx);if(await window.__fsA('commit',reads,writes))return res;}throw new Error('transaction abandonnee');}
`;


// Firebase Auth imité : jeton de test du service d'authentification (claims dans la 2e partie)
const AUTH_MOD = `
function lire(){ try{ return JSON.parse(localStorage.getItem('__mockauth')||'null'); }catch(e){ return null; } }
function user(p){ return p ? {uid:p.uid, getIdTokenResult:async()=>({claims:p.claims})} : null; }
export function getAuth(app){ if(!window.__authObj){ const p=lire(); window.__claims=p?p.claims:null; window.__authObj={currentUser:user(p), authStateReady:async()=>{}}; } return window.__authObj; }
export async function signInWithCustomToken(auth,t){ const p=JSON.parse(decodeURIComponent(escape(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))))); localStorage.setItem('__mockauth',JSON.stringify(p)); window.__claims=p.claims; auth.currentUser=user(p); return {user:auth.currentUser}; }
export async function signOut(auth){ localStorage.removeItem('__mockauth'); window.__claims=null; auth.currentUser=null; }
`;
// Mêmes règles que firestore.rules (activées par REGLES.actif)
const REGLES = { actif:false, refus:[] };
function regle(op, p, data, claims){
  if(!REGLES.actif) return true;
  const hop = claims && typeof claims.hop === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(claims.hop) ? claims.hop : null;
  const i = p.indexOf('/'), col = p.slice(0, i), id = p.slice(i + 1);
  const mien = hop && (id === hop || (id.indexOf(hop + '--') === 0 && id.length > hop.length + 2));
  if(col === 'hopitaux') return !!mien;
  if(col === 'ergi_hopitaux') return op === 'get' && !!hop && id === hop;
  if(col === 'ergi_erreurs') return op === 'set' && !!hop && id.indexOf(hop + '--') === 0 && data && data.hop === hop && Object.keys(data).every(k => ['hop','t','msg','src','login','vue','version','nav'].includes(k)) && String(data.msg).length <= 500;
  return false;
}
function refuser(op, p){ REGLES.refus.push(op + ' ' + p); throw new Error('permission-denied'); }

const STORE = new Map();
function isObj(v){ return v && typeof v === 'object' && !Array.isArray(v); }
function fusion(t, s){
  for(const k of Object.keys(s)){
    const v = s[k];
    if(isObj(v) && v.__op === 'del') delete t[k];
    else if(isObj(v) && v.__op === 'union'){ const a = Array.isArray(t[k]) ? t[k] : []; v.v.forEach(x => { if(!a.some(y => JSON.stringify(y) === JSON.stringify(x))) a.push(x); }); t[k] = a; }
    else if(isObj(v)) t[k] = fusion(isObj(t[k]) ? t[k] : {}, v);
    else t[k] = v;
  }
  return t;
}
function ecrire(p, d, merge){ const c = STORE.get(p); const data = merge && c ? fusion(JSON.parse(JSON.stringify(c.data)), d) : fusion({}, d); STORE.set(p, {v:(c ? c.v : 0) + 1, data}); }
const OPS = { total:0 };
async function binder(ctx){
  await ctx.exposeBinding('__fs', (src, op, a, b, c, claims) => {
    OPS.total++;
    if(op === 'get' && !regle('get', a, null, claims)) refuser('get', a);
    if(op === 'set' && !regle('set', a, b, claims)) refuser('set', a);
    if(op === 'commit'){ for(const p of Object.keys(a)) if(!regle('get', p, null, claims)) refuser('get', p); for(const w of b) if(!regle('set', w[0], w[1], claims)) refuser('set', w[0]); }
    if(op === 'get'){ const r = STORE.get(a); return r ? {v:r.v, data:r.data} : {v:0, data:null}; }
    if(op === 'set'){ ecrire(a, b, c); return true; }
    if(op === 'commit'){ for(const p of Object.keys(a)){ const r = STORE.get(p); if((r ? r.v : 0) !== a[p]) return false; } b.forEach(w => ecrire(w[0], w[1], w[2])); return true; }
  });
  // config.js : configuration de test (sur le serveur, il est genere a partir du fichier .env)
  await ctx.route('**/config.js', r => r.fulfill({status:200, contentType:'text/javascript', body:'window.VIGIE_CONFIG = ' + JSON.stringify({firebase:{apiKey:'cle-de-test', authDomain:'test.firebaseapp.com', projectId:'vigie-test', appId:'1:1:web:test'}, authUrl:'/auth'}) + ';'}));
  await ctx.route('https://www.gstatic.com/**', r => r.fulfill({status:200, contentType:'text/javascript', headers:{'access-control-allow-origin':'*'}, body: r.request().url().includes('firestore') ? FS_MOD : APP_MOD}));
  await ctx.route('**/vendor/firebase/**', r => r.fulfill({status:200, contentType:'text/javascript', headers:{'access-control-allow-origin':'*'}, body: r.request().url().includes('firestore') ? FS_MOD : r.request().url().includes('firebase-auth') ? AUTH_MOD : APP_MOD}));
  await ctx.route(/^https?:\/\/(?!localhost)/, r => { if(r.request().url().includes('gstatic.com')) return r.fallback(); r.abort(); });
}
async function ordinateur(browser, nom, url, opts){
  const ctx = await browser.newContext(Object.assign({viewport:{width:1400, height:950}, locale:'fr-FR', timezoneId:'Africa/Libreville'}, opts || {}));
  await binder(ctx);
  const page = await ctx.newPage();
  page.erreurs = [];
  page.on('pageerror', e => page.erreurs.push(nom + ' : ' + e.message));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) page.erreurs.push(nom + ' (console) : ' + m.text().slice(0, 200)); });
  await page.goto(url);
  await page.waitForTimeout(600);
  page.nom = nom; page.ctx = ctx;
  return page;
}
// AJOUTE 0.9.5 : changement obligatoire du mot de passe provisoire à la première connexion
const CHANGES = {};   // AJOUTE : mot de passe provisoire -> mot de passe choisi
function mdpActuel(m){ return CHANGES[m] || m; }   // AJOUTE : mot de passe à utiliser pour se reconnecter
async function mdpPerso(page){   // AJOUTE : remplit l'écran « Choisissez votre mot de passe » s'il est affiché
  const r = await page.evaluate(() => {
    if(!document.getElementById('of_mdp') || !document.getElementById('of_m1')) return null;   // AJOUTE : pas d'écran
    const c = (S.comptes || []).find(x => USER && x.login === USER.login); if(!c) return null;   // AJOUTE : compte connecté
    const n = 'Personnel' + USER.login.replace(/[^a-z0-9]/gi, '') + '2026';   // AJOUTE : 12 caractères au moins, lettres et chiffres
    document.getElementById('of_m1').value = n; document.getElementById('of_m2').value = n; OF.validerMdp(true);   // AJOUTE : validation
    return n;   // AJOUTE : nouveau mot de passe
  });
  return r;   // AJOUTE
}
// AJOUTE 0.9.5 : données de test sur ce navigateur (remplacent l'ancien hôpital de démonstration, supprimé)
async function donneesTest(page){
  await page.evaluate(() => {
    S = etatVide(); S.settings.hopital = 'Hôpital de test';   // AJOUTE : établissement vide
    const sv = S.services, roles = [['admin', 'Administrateur'], ['dg', 'Dr Paul MBA'], ['drh', 'Mme Rose ELLA'], ['chef', 'Dr Anne OBIANG'], ['major', 'M. Jean NDONG']];   // AJOUTE : comptes de chaque rôle
    S.comptes = roles.map(([r, n]) => Object.assign({login:r, nom:n, role:r, actif:true, svc:(r === 'chef' || r === 'major') ? sv[0].nom : null}, hacherMdp('MotDePasseTest2026')));   // AJOUTE : mot de passe choisi (pas provisoire)
    for(let i = 0; i < 12; i++) S.personnel.push({id:'p' + i, matricule:'T-' + (100 + i), nom:'NOM' + i, prenom:'Prenom' + i, fonction:'Infirmier diplômé d\'État', poste:'Agent', statutPro:'Titulaire', categorie:'paramedical', equipe:'eqA', serviceId:sv[i % 3].id, sexe:i % 2 ? 'F' : 'H', badge:{numero:'B-' + i, cree:today()}, debutValidite:'', finValidite:''});   // AJOUTE : 12 personnes
    S.absences = [0, 1, 2].map(i => ({id:'a' + i, pid:'p' + i, motif:'Maladie', du:today(), au:today(), statut:'attente', declarePar:'Chef', declareLe:today()}));   // AJOUTE : 3 absences
    save();   // AJOUTE : enregistrement
  });
}
module.exports = { chromium, serveur, ordinateur, STORE, OPS, REGLES, CHANGES, mdpActuel, mdpPerso, donneesTest };   // MODIFIE 0.9.5 : + CHANGES, mdpActuel, mdpPerso, donneesTest   // MODIFIE 0.9.5 : + CHANGES, mdpActuel, mdpPerso
