# VIGIE 0.9.8 - assemble la démonstration en ligne (Netlify) dans demo-netlify/site
# ERGI SYSTEMS NUMERIC
# - copie l'application assemblée (app/), identique à celle du serveur ;
# - config.js de démonstration ;
# - modules Firebase remplacés par la base de démonstration partagée (fonction /api/fs, Netlify Blobs).
# Usage (depuis la racine du dépôt) : python3 outils/demo_netlify.py
# Puis : node tests/demo_graine.js app   (base de départ : hôpital fictif et comptes), et déploiement de demo-netlify/.
import os, shutil, re

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(RACINE, 'app')
SITE = os.path.join(RACINE, 'demo-netlify', 'site')

html = open(os.path.join(APP, 'index.html'), encoding='utf-8').read()
m = re.search(r"vendor/firebase/' \+ FB_VER|FB_VER\s*=\s*'([0-9.]+)'", html)
ver = re.search(r"FB_VER\s*=\s*'([0-9.]+)'", html)
FB = ver.group(1) if ver else '10.14.1'

if os.path.isdir(SITE): shutil.rmtree(SITE)
shutil.copytree(APP, SITE, ignore=shutil.ignore_patterns('EMPREINTES_SHA256.txt'))

open(os.path.join(SITE, 'config.js'), 'w', encoding='utf-8').write(
  # MODIFIE 0.9.9 : version de la démonstration (avant : "0.9.8-demo")
  # MODIFIE 1.1 SIH : "1.1-demo" (avant : "1.0-demo") ; MODIFIE 1.0 : "1.0-demo" (avant : "0.9.9-demo")
  "window.VIGIE_CONFIG = " + '{"version":"1.1-demo","authUrl":"/auth","demo":true,"firebase":{"apiKey":"demo","authDomain":"vigie-demo.netlify.app","projectId":"vigie-demo","appId":"1:1:web:demo"}}' + ";\n")

APP_MOD = "const apps=[];export function initializeApp(o,n){n=n||'[DEFAULT]';if(apps.find(a=>a.name===n)){throw new Error('duplicate-app '+n);}const a={name:n,options:o};apps.push(a);return a;}export function getApps(){return apps.slice();}export function getApp(n){n=n||'[DEFAULT]';return apps.find(a=>a.name===n);}\n"
AUTH_MOD = """// démonstration : pas de service d'authentification ERGI ; VIGIE vérifie le mot de passe sur le poste
export function getAuth(app){ if(!window.__authObj) window.__authObj={currentUser:null, authStateReady:async()=>{}}; return window.__authObj; }
export async function signInWithCustomToken(auth,t){ throw new Error('démonstration : pas de jeton'); }
export async function signOut(auth){ auth.currentUser=null; }
"""
# Base de démonstration : une seule requête groupée toutes les 1,5 s pour tous les documents suivis (6 s si l'onglet est caché)
FS_MOD = r"""// VIGIE démonstration : remplace Firestore par la base de démonstration partagée (/api/fs)
// SUPPRIME 0.9.9 : même fonction sans délai maximal (une requête sans réponse arrêtait la mise à jour automatique)
// MODIFIE 0.9.9 : délai maximal de 20 s par requête, la mise à jour automatique reprend toujours
async function fsA(op,a,b,c){const ac=new AbortController(),to=setTimeout(()=>ac.abort(),20000);try{const r=await fetch('/api/fs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,a:a===undefined?null:a,b:b===undefined?null:b,c:c===undefined?null:c}),cache:'no-store',signal:ac.signal});const j=await r.json();if(!r.ok)throw new Error(j.erreur||'base de démonstration');return j.r;}finally{clearTimeout(to);}}
export function getFirestore(app){return {app};}
export function doc(db,c,id){return {path:c+'/'+id,id};}
export function deleteField(){return {__op:'del'};}
export function arrayUnion(...v){return {__op:'union',v};}
function snap(r){const d=r&&r.data?JSON.parse(JSON.stringify(r.data)):undefined;return {exists:()=>!!d,data:()=>d};}
export async function getDoc(ref){return snap(await fsA('get',ref.path));}
const SUIVIS=new Map();let minuteur=null;
function planifier(ms){clearTimeout(minuteur);minuteur=setTimeout(tour,ms);}
async function tour(){minuteur=null;if(!SUIVIS.size)return;try{const k={};for(const [p,s] of SUIVIS)k[p]=s.v;const r=await fsA('many',k);for(const p in r){const s=SUIVIS.get(p);if(!s)continue;s.v=r[p].v;s.cbs.forEach(cb=>{try{cb(snap(r[p]));}catch(e){}});}}catch(e){}if(SUIVIS.size)planifier(document.hidden?6000:1500);}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&SUIVIS.size)planifier(50);});
export async function setDoc(ref,data,o){await fsA('set',ref.path,data,!!(o&&o.merge));if(SUIVIS.has(ref.path))planifier(150);}
export function onSnapshot(ref,cb,err){let s=SUIVIS.get(ref.path);if(!s){s={v:-1,cbs:new Set()};SUIVIS.set(ref.path,s);}else if(s.v!==-1){fsA('get',ref.path).then(r=>{try{cb(snap(r));}catch(e){}}).catch(()=>{});}s.cbs.add(cb);planifier(0);return ()=>{s.cbs.delete(cb);if(!s.cbs.size)SUIVIS.delete(ref.path);};}
export async function runTransaction(db,fn){for(let i=0;i<8;i++){const reads={},writes=[];const tx={get:async ref=>{const r=await fsA('get',ref.path);reads[ref.path]=r.v;return snap(r);},set:(ref,d,o)=>{writes.push([ref.path,d,!!(o&&o.merge)]);return tx;}};const res=await fn(tx);if(await fsA('commit',reads,writes)){for(const w of writes)if(SUIVIS.has(w[0]))planifier(150);return res;}await new Promise(r=>setTimeout(r,120+Math.random()*300));}throw new Error('transaction abandonnée');}
"""
d = os.path.join(SITE, 'vendor', 'firebase', FB)
os.makedirs(d, exist_ok=True)
open(os.path.join(d, 'firebase-app.js'), 'w', encoding='utf-8').write(APP_MOD)
open(os.path.join(d, 'firebase-auth.js'), 'w', encoding='utf-8').write(AUTH_MOD)
open(os.path.join(d, 'firebase-firestore.js'), 'w', encoding='utf-8').write(FS_MOD)
# la page d'accueil de la démo renvoie vers /__demo (comptes et mot de passe)
open(os.path.join(SITE, '_redirects'), 'w', encoding='utf-8').write("/demo  /__demo  302\n")
n = sum(len(f) for _, _, f in os.walk(SITE))
print('Démonstration assemblée : ' + SITE + ' (' + str(n) + ' fichiers, Firebase ' + FB + ')')
