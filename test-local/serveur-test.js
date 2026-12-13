// =====================================================================
//  VIGIE – ENVIRONNEMENT DE TEST LOCAL (ERGI SYSTEMS NUMERIC)
//  AJOUTE 0.9.8
//
//  Lance VIGIE sur cet ordinateur, sans Firebase ni serveur ERGI :
//   - sert l'application du dossier app/ (la même que celle mise en ligne) ;
//   - remplace Firebase par une base imitée, gardée par ce serveur : tous les
//     onglets et tous les ordinateurs du réseau qui ouvrent l'adresse partagent
//     les mêmes données (comme plusieurs postes d'un hôpital) ;
//   - enregistre la base dans donnees-test.json (elle survit à un redémarrage) ;
//   - page « Panneau de test » (/__test) : état ERGI de l'hôpital (actif, en
//     attente, suspendu) et remise à zéro des données.
//  Aucune donnée ne part sur Internet. Ne jamais l'utiliser en production.
//
//  Lancement : node serveur-test.js        (Node.js 18 ou plus, aucun module à installer)
//  Options   : PORT=8090 node serveur-test.js     autre port (8080 par défaut)
//              node serveur-test.js --vider       repartir d'une base vide
// =====================================================================
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');

const PORT = +process.env.PORT || 8080;
const APP = path.resolve(__dirname, '..', 'app');   // application assemblée (src/build.py)
const BASE = path.join(__dirname, 'donnees-test.json');   // base imitée enregistrée
const TYPES = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json', '.css':'text/css', '.png':'image/png',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.txt':'text/plain; charset=utf-8', '.xml':'application/xml',
  '.wasm':'application/wasm', '.bin':'application/octet-stream', '.shard1':'application/octet-stream'};

/* ---------------------------------------------------------------- base imitée (comme tests/harness.js) */
let STORE = new Map();
if(process.argv.includes('--vider')) try{ fs.unlinkSync(BASE); }catch(e){}
try{ STORE = new Map(Object.entries(JSON.parse(fs.readFileSync(BASE, 'utf8')))); console.log('Base de test relue : ' + STORE.size + ' document(s).'); }catch(e){}
let tEcriture = null;
function enregistrer(){ clearTimeout(tEcriture); tEcriture = setTimeout(() => { try{ fs.writeFileSync(BASE, JSON.stringify(Object.fromEntries(STORE))); }catch(e){ console.error('Base non enregistrée : ' + e.message); } }, 400); }
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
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
function ecrire(p, d, merge){ const c = STORE.get(p); const data = merge && c ? fusion(JSON.parse(JSON.stringify(c.data)), d) : fusion({}, d); STORE.set(p, {v:(c ? c.v : 0) + 1, data}); enregistrer(); }
function operation(op, a, b, c){
  if(op === 'get'){ const r = STORE.get(a); return r ? {v:r.v, data:r.data} : {v:0, data:null}; }
  if(op === 'set'){ ecrire(a, b, c); return true; }
  if(op === 'commit'){ for(const p of Object.keys(a)){ const r = STORE.get(p); if((r ? r.v : 0) !== a[p]) return false; } b.forEach(w => ecrire(w[0], w[1], w[2])); return true; }
  throw new Error('opération inconnue');
}

/* ---------------------------------------------------------------- modules Firebase imités (servis à la place de app/vendor/firebase) */
const CONFIG = 'window.VIGIE_CONFIG = ' + JSON.stringify({version:'test-local', authUrl:'/auth', firebase:{apiKey:'cle-de-test', authDomain:'test.local', projectId:'vigie-test-local', appId:'1:1:web:test'}}) + ';';
const APP_MOD = `const apps=[];export function initializeApp(o,n){n=n||'[DEFAULT]';if(apps.find(a=>a.name===n)){throw new Error('duplicate-app '+n);}const a={name:n,options:o};apps.push(a);return a;}export function getApps(){return apps.slice();}export function getApp(n){n=n||'[DEFAULT]';return apps.find(a=>a.name===n);}`;
const FS_MOD = `
async function fsA(op,a,b,c){const r=await fetch('/__fs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,a:a===undefined?null:a,b:b===undefined?null:b,c:c===undefined?null:c}),cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.erreur||'base de test');return j.r;}
export function getFirestore(app){return {app};}
export function doc(db,c,id){return {path:c+'/'+id,id};}
export function deleteField(){return {__op:'del'};}
export function arrayUnion(...v){return {__op:'union',v};}
function snap(r){const d=r&&r.data?JSON.parse(JSON.stringify(r.data)):undefined;return {exists:()=>!!d,data:()=>d};}
export async function getDoc(ref){return snap(await fsA('get',ref.path));}
export async function setDoc(ref,data,o){await fsA('set',ref.path,data,!!(o&&o.merge));}
export function onSnapshot(ref,cb,err){let v=-1,stop=false;const t=async()=>{if(stop)return;try{const r=await fsA('get',ref.path);if(r.v!==v){v=r.v;cb(snap(r));}}catch(e){}if(!stop)setTimeout(t,700);};t();return ()=>{stop=true;};}
export async function runTransaction(db,fn){for(let i=0;i<8;i++){const reads={},writes=[];const tx={get:async ref=>{const r=await fsA('get',ref.path);reads[ref.path]=r.v;return snap(r);},set:(ref,d,o)=>{writes.push([ref.path,d,!!(o&&o.merge)]);return tx;}};const res=await fn(tx);if(await fsA('commit',reads,writes))return res;}throw new Error('transaction abandonnee');}
`;
// pas de service d'authentification ERGI : /auth répond « absent », VIGIE vérifie alors le mot de passe sur le poste (comme hors ligne)
const AUTH_MOD = `
export function getAuth(app){ if(!window.__authObj) window.__authObj={currentUser:null, authStateReady:async()=>{}}; return window.__authObj; }
export async function signInWithCustomToken(auth,t){ throw new Error('environnement de test : pas de jeton'); }
export async function signOut(auth){ auth.currentUser=null; }
`;

/* ---------------------------------------------------------------- panneau de test */
function hopitaux(){
  return [...STORE.keys()].filter(k => /^hopitaux\/[^-]+(-[^-]+)*$/.test(k) && !k.includes('--')).map(k => {
    const id = k.slice(9), e = STORE.get('ergi_hopitaux/' + id), d = STORE.get(k).data || {};
    return {id, nom:d.nom || id, statut:(e && e.data && e.data.statut) || 'aucun (comme actif)'};
  });
}
function panneau(){
  const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const L = hopitaux();
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VIGIE · Panneau de test</title>
<style>body{font:15px/1.5 system-ui,sans-serif;margin:0;background:#eef3f8;color:#14212e}header{background:#12304a;color:#fff;padding:18px 24px}main{max-width:900px;margin:0 auto;padding:20px}
.c{background:#fff;border-radius:12px;padding:16px 18px;margin-bottom:14px;border:1px solid #d5dfea}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:8px;border-bottom:1px solid #e3eaf2}
button{font:600 14px system-ui;border-radius:8px;border:1px solid #12304a;background:#fff;color:#12304a;padding:8px 12px;cursor:pointer;margin:2px}button.d{border-color:#b42318;color:#b42318}a{color:#12304a}</style></head><body>
<header><b style="font-size:20px">VIGIE · Panneau de test</b><div style="opacity:.85;font-size:13px">Environnement local : base imitée, aucune donnée en ligne. ${STORE.size} document(s) en base.</div></header><main>
<div class="c"><a href="/"><b>Ouvrir VIGIE</b></a> : plusieurs onglets ou ordinateurs du réseau = plusieurs postes de l'hôpital.</div>
<div class="c"><h3 style="margin-top:0">Hôpitaux de la base de test</h3>${L.length ? `<table><tr><th>Hôpital</th><th>État ERGI</th><th></th></tr>${L.map(h => `<tr><td><b>${esc(h.nom)}</b><br><small>${esc(h.id)}</small></td><td>${esc({actif:'Actif (validé)', en_attente:'En attente de validation', suspendu:'Suspendu'}[h.statut] || h.statut)}</td><td>
<form method="post" action="/__test/statut" style="display:inline"><input type="hidden" name="id" value="${esc(h.id)}"><button name="statut" value="actif">Valider (actif)</button><button name="statut" value="en_attente">En attente</button><button name="statut" value="suspendu" class="d">Suspendre</button></form></td></tr>`).join('')}</table>
<p style="font-size:13px;color:#4a5a6a">En attente : seul l'administrateur entre (comme en production). Suspendu : écran de blocage. Après un changement, rechargez VIGIE.</p>` : '<p>Aucun hôpital pour l\'instant : ouvrez VIGIE et cliquez sur « Créer mon hôpital ».</p>'}</div>
<div class="c"><h3 style="margin-top:0">Remise à zéro</h3><p style="font-size:13px">Efface toute la base de test. Dans chaque navigateur, videz aussi les données du site (ou ouvrez une fenêtre de navigation privée) : VIGIE garde une copie sur chaque poste.</p>
<form method="post" action="/__test/vider"><button class="d">Effacer toute la base de test</button></form></div></main></body></html>`;
}

/* ---------------------------------------------------------------- serveur */
function lireCorps(q){ return new Promise((ok, ko) => { let n = 0; const b = []; q.on('data', d => { n += d.length; if(n > 50 * 1024 * 1024){ ko(new Error('trop volumineux')); q.destroy(); } else b.push(d); }); q.on('end', () => ok(Buffer.concat(b).toString('utf8'))); q.on('error', ko); }); }
function envoyer(r, code, type, corps){ r.writeHead(code, {'Content-Type':type, 'Cache-Control':'no-store'}); r.end(corps); }
const srv = http.createServer(async (q, r) => {
  try{
    const u = decodeURIComponent(q.url.split('?')[0]);
    if(u === '/__fs' && q.method === 'POST'){
      const j = JSON.parse(await lireCorps(q));
      return envoyer(r, 200, 'application/json', JSON.stringify({r:operation(j.op, j.a, j.b, j.c)}));
    }
    if(u.indexOf('/auth') === 0) return envoyer(r, 404, 'application/json', '{"erreur":"Pas de service d\'authentification dans l\'environnement de test."}');
    if(u === '/config.js') return envoyer(r, 200, TYPES['.js'], CONFIG);
    if(u.indexOf('/vendor/firebase/') === 0) return envoyer(r, 200, TYPES['.js'], u.includes('firestore') ? FS_MOD : u.includes('firebase-auth') ? AUTH_MOD : APP_MOD);
    if(u === '/__test' || u === '/__test/') return envoyer(r, 200, TYPES['.html'], panneau());
    if(u === '/__test/statut' && q.method === 'POST'){
      const f = new URLSearchParams(await lireCorps(q)), id = f.get('id'), st = f.get('statut');
      if(id && ['actif', 'en_attente', 'suspendu'].includes(st)){ ecrire('ergi_hopitaux/' + id, {statut:st, motif:st === 'suspendu' ? 'Test de suspension' : '', commandes:[]}, true); console.log('État ERGI de ' + id + ' : ' + st); }
      r.writeHead(303, {Location:'/__test'}); return r.end();
    }
    if(u === '/__test/vider' && q.method === 'POST'){ STORE = new Map(); enregistrer(); console.log('Base de test effacée.'); r.writeHead(303, {Location:'/__test'}); return r.end(); }
    let f = path.normalize(path.join(APP, u));
    if(f !== APP && f.indexOf(APP + path.sep) !== 0) return envoyer(r, 403, 'text/plain', 'Refusé');   // pas de sortie du dossier app/
    if(u.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, (e, d) => {
      if(e){ fs.readFile(path.join(APP, '404.html'), (e2, d2) => envoyer(r, 404, TYPES['.html'], e2 ? 'Page introuvable' : d2)); return; }
      envoyer(r, 200, TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', d);
    });
  }catch(e){ envoyer(r, 500, 'application/json', JSON.stringify({erreur:e.message})); }
});
if(!fs.existsSync(path.join(APP, 'index.html'))){ console.error('app/index.html introuvable : lancez d\'abord  cd src && python3 build.py base-v0.5.html ../app/index.html'); process.exit(1); }
srv.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('\n  VIGIE · environnement de test local');
  console.log('  ----------------------------------');
  console.log('  Sur cet ordinateur      : http://localhost:' + PORT + '/');
  ips.forEach(ip => console.log('  Autres postes (réseau)  : http://' + ip + ':' + PORT + '/'));
  console.log('  Panneau de test         : http://localhost:' + PORT + '/__test');
  console.log('\n  Base imitée : ' + BASE);
  console.log('  Arrêter : Ctrl + C\n');
});
srv.on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Le port ' + PORT + ' est déjà utilisé : essayez  PORT=8090 node serveur-test.js' : e.message); process.exit(1); });
