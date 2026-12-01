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
export function getFirestore(app){return {app};}
export function doc(db,c,id){return {path:c+'/'+id,id};}
export function deleteField(){return {__op:'del'};}
export function arrayUnion(...v){return {__op:'union',v};}
function snap(r){const d=r&&r.data?JSON.parse(JSON.stringify(r.data)):undefined;return {exists:()=>!!d,data:()=>d};}
export async function getDoc(ref){return snap(await window.__fs('get',ref.path));}
export async function setDoc(ref,data,o){await window.__fs('set',ref.path,data,!!(o&&o.merge));}
export function onSnapshot(ref,cb,err){let v=-1,stop=false;const t=async()=>{if(stop)return;try{const r=await window.__fs('get',ref.path);if(r.v!==v){v=r.v;cb(snap(r));}}catch(e){}if(!stop)setTimeout(t,250);};t();return ()=>{stop=true;};}
export async function runTransaction(db,fn){for(let i=0;i<8;i++){const reads={},writes=[];const tx={get:async ref=>{const r=await window.__fs('get',ref.path);reads[ref.path]=r.v;return snap(r);},set:(ref,d,o)=>{writes.push([ref.path,d,!!(o&&o.merge)]);return tx;}};const res=await fn(tx);if(await window.__fs('commit',reads,writes))return res;}throw new Error('transaction abandonnee');}
`;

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
  await ctx.exposeBinding('__fs', (src, op, a, b, c) => {
    OPS.total++;
    if(op === 'get'){ const r = STORE.get(a); return r ? {v:r.v, data:r.data} : {v:0, data:null}; }
    if(op === 'set'){ ecrire(a, b, c); return true; }
    if(op === 'commit'){ for(const p of Object.keys(a)){ const r = STORE.get(p); if((r ? r.v : 0) !== a[p]) return false; } b.forEach(w => ecrire(w[0], w[1], w[2])); return true; }
  });
  await ctx.route('https://www.gstatic.com/**', r => r.fulfill({status:200, contentType:'text/javascript', headers:{'access-control-allow-origin':'*'}, body: r.request().url().includes('firestore') ? FS_MOD : APP_MOD}));
  await ctx.route('**/vendor/firebase/**', r => r.fulfill({status:200, contentType:'text/javascript', headers:{'access-control-allow-origin':'*'}, body: r.request().url().includes('firestore') ? FS_MOD : APP_MOD}));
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
module.exports = { chromium, serveur, ordinateur, STORE, OPS };
