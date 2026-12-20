#!/usr/bin/env node
/* =========================================================================
   Service d'authentification VIGIE : ERGI SYSTEMS NUMERIC

   Le seul point d'entrée public vers la base. Il vérifie le mot de passe
   d'un compte VIGIE côté serveur, puis remet un jeton Firebase valable
   uniquement pour l'hôpital de ce compte. Les règles Firestore refusent
   tout le reste : on ne peut plus lire ni modifier un autre hôpital, même
   en changeant l'identifiant dans l'URL ou en utilisant la clé web.

     POST /connexion          {hop, login, mdp}           → {jeton}
     POST /inscription/defi                                → {defi, sig, bits}
     POST /inscription        {defi, sig, nonce, hop, login, mdp, donnees}
                                                            → {jeton}
     GET  /sante                                           → {ok:true}

   Protections :
   - blocage par compte (5 échecs, puis 30 s doublé jusqu'à 15 min) et par
     adresse IP (30 échecs en 15 min → 15 min) ;
   - hôpital suspendu par ERGI : aucun jeton ;
   - 0.9.5 : hôpital en attente de validation ERGI : jeton pour l'administrateur seulement ;
   - inscription : preuve de travail (bloque les scripts en masse),
     3 inscriptions par heure et par IP, données vérifiées (taille, comptes,
     mots de passe hachés), impossible d'écraser un hôpital existant,
     hôpital créé « en attente » de validation par ERGI.

   Écoute 127.0.0.1:8740 ; publié en HTTPS par le serveur web (voir README).
   ========================================================================= */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), http = require('http');

const DATA = process.env.VIGIE_CONSOLE_DATA || path.join(__dirname, 'data');
const CONFIG = path.join(DATA, 'config.json');
const ECHECS = path.join(DATA, 'echecs-auth.json');
const JOURNAL = path.join(DATA, 'auth.log');
const PORT = +process.env.VIGIE_AUTH_PORT || 8740;
// 127.0.0.1 par défaut ; 0.0.0.0 dans le conteneur Docker (le port n'est jamais publié sur Internet, seul Caddy y accède)
const HOTE = process.env.VIGIE_AUTH_HOTE || '127.0.0.1';
const BITS = 18;                                  // preuve de travail : environ 260 000 essais
const TAILLE_MAX = 900 * 1024;                    // Firestore : 1 Mio par document
const ROLE_OK = /^[a-z_]{2,24}$/, LOGIN_OK = /^[a-z0-9._-]{1,40}$/, HOP_OK = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function lireJSON(f, d){ try{ return JSON.parse(fs.readFileSync(f, 'utf8')); }catch(e){ return d; } }
function ecrireJSON(f, o){ const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(o), {mode:0o600}); fs.renameSync(t, f); }
/* Réglages par variables d'environnement (Docker) : ils complètent data/config.json */
function reglagesEnv(c){
  const e = process.env;
  if(e.VIGIE_ORIGINES) c.originesVigie = e.VIGIE_ORIGINES.split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean);
  if(e.VIGIE_DERRIERE_PROXY) c.derriereProxy = /^(1|true|oui)$/i.test(e.VIGIE_DERRIERE_PROXY);
  if(e.VIGIE_CLE_SERVICE) c.cleServiceFirebase = e.VIGIE_CLE_SERVICE;
  return c;
}
function config(){
  const c = lireJSON(CONFIG, {});
  if(!c.cleDefi){ c.cleDefi = crypto.randomBytes(32).toString('hex'); fs.mkdirSync(DATA, {recursive:true, mode:0o700}); ecrireJSON(CONFIG, c); }
  return reglagesEnv(c);
}
function journal(o){ try{ fs.appendFileSync(JOURNAL, JSON.stringify(Object.assign({t:new Date().toISOString()}, o)) + '\n', {mode:0o600}); }catch(e){} }
function egal(a, b){ const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function normaliser(t){ return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }

/* ---------- mots de passe VIGIE (identiques à l'application) ---------- */
// MODIFIE 0.9.6 (SÉCURITÉ / montée en charge) : vérification asynchrone. Avant : pbkdf2Sync bloquait tout le service
// pendant ~50 à 100 ms par connexion (au plus 10 à 20 connexions par seconde, les autres demandes en attente).
// Maintenant le calcul se fait dans les fils de calcul de Node (UV_THREADPOOL_SIZE) sur tous les processeurs.
const pbkdf2 = require('util').promisify(crypto.pbkdf2);   // AJOUTE 0.9.6 : version asynchrone
async function verifier(c, mdp){   // MODIFIE 0.9.6 : async
  if(!c || !c.mdp || !c.sel) return false;                       // compte sans mot de passe : refusé
  mdp = String(mdp == null ? '' : mdp);
  if(c.kdf === 'p2') return egal((await pbkdf2(mdp, Buffer.from(c.sel, 'hex'), +c.it || 310000, 32, 'sha256')).toString('hex'), c.mdp);   // MODIFIE 0.9.6 : avant pbkdf2Sync
  return egal(crypto.createHash('sha256').update(c.sel + '|' + mdp, 'utf8').digest('hex'), c.mdp);  // ancien format (0.9)
}

/* ---------- accès aux données : Firestore (Admin SDK) ou simulation ---------- */
let B = null;
function base(){
  if(B) return B;
  const c = config();
  if(c.simulation){
    const f = path.join(DATA, 'simulation.json');
    B = {
      mode:'simulation',
      async lit(col, id){ const o = lireJSON(f, {}); return o[col] && o[col][id] ? o[col][id] : null; },
      async creeSiAbsent(col, id, data, tolererSupprime){
        const o = lireJSON(f, {}); o[col] = o[col] || {};
        const x = o[col][id]; if(x && !(tolererSupprime && x.supprime)) return false;
        o[col][id] = data; ecrireJSON(f, o); return true;
      },
      async ecrit(col, id, data){ const o = lireJSON(f, {}); o[col] = o[col] || {}; o[col][id] = data; ecrireJSON(f, o); },
      async jeton(uid, claims){   // jeton de test signé localement (la simulation ne parle pas à Google)
        const b = x => Buffer.from(JSON.stringify(x)).toString('base64url');
        const t = b({alg:'HS256', typ:'JWT'}) + '.' + b({uid, claims, iat:Math.floor(Date.now() / 1000)});
        return t + '.' + crypto.createHmac('sha256', c.cleDefi).update(t).digest('base64url');
      }
    };
    return B;
  }
  if(!c.cleServiceFirebase || !fs.existsSync(c.cleServiceFirebase)) throw new Error('Clé de compte de service Firebase absente (« cleServiceFirebase » dans ' + CONFIG + ').');
  const admin = require('firebase-admin');
  if(!admin.apps.length) admin.initializeApp({credential: admin.credential.cert(require(path.resolve(c.cleServiceFirebase)))});
  const db = admin.firestore();
  B = {
    mode:'firestore',
    async lit(col, id){ const d = await db.collection(col).doc(id).get(); return d.exists ? d.data() : null; },
    async creeSiAbsent(col, id, data, tolererSupprime){
      const ref = db.collection(col).doc(id);
      return db.runTransaction(async tx => { const d = await tx.get(ref); if(d.exists && !(tolererSupprime && d.data().supprime)) return false; tx.set(ref, data); return true; });
    },
    async ecrit(col, id, data){ await db.collection(col).doc(id).set(data); },
    async jeton(uid, claims){ return admin.auth().createCustomToken(uid, claims); }
  };
  return B;
}

/* ---------- blocages ---------- */
let E = lireJSON(ECHECS, {comptes:{}, ip:{}, inscr:{}});
function sauverEchecs(){ try{ ecrireJSON(ECHECS, E); }catch(e){} }
function recharger(){ E = lireJSON(ECHECS, {comptes:{}, ip:{}, inscr:{}}); E.comptes = E.comptes || {}; E.ip = E.ip || {}; E.inscr = E.inscr || {}; }
function bloqueCompte(k){ const x = E.comptes[k]; return x && x.jusqu > Date.now() ? Math.ceil((x.jusqu - Date.now()) / 1000) : 0; }
function bloqueIP(ip){ const x = E.ip[ip]; return x && x.jusqu > Date.now() ? Math.ceil((x.jusqu - Date.now()) / 1000) : 0; }
function echec(k, ip){
  const c = E.comptes[k] || {n:0}; c.n++; if(c.n >= 5) c.jusqu = Date.now() + Math.min(30000 * Math.pow(2, c.n - 5), 15 * 60000); E.comptes[k] = c;
  const now = Date.now(), i = E.ip[ip] || {l:[]}; i.l = (i.l || []).filter(t => t > now - 15 * 60000).concat([now]);
  if(i.l.length >= 30) i.jusqu = now + 15 * 60000; E.ip[ip] = i;
  sauverEchecs();
}
function reussite(k){ if(E.comptes[k]){ delete E.comptes[k]; sauverEchecs(); } }

/* ---------- preuve de travail pour l'inscription ---------- */
const DEFIS_UTILISES = new Map();
function signer(defi){ return crypto.createHmac('sha256', config().cleDefi).update(defi).digest('hex'); }
function nouveauDefi(){ const defi = (Date.now() + 10 * 60000) + '.' + crypto.randomBytes(16).toString('hex'); return {defi, sig:signer(defi), bits:BITS}; }
function bitsNuls(hex){ let n = 0; for(const ch of hex){ const v = parseInt(ch, 16); if(v === 0){ n += 4; continue; } n += Math.clz32(v) - 28; break; } return n; }
function defiValide(defi, sig, nonce){
  if(typeof defi !== 'string' || typeof sig !== 'string' || !/^\d+\.[0-9a-f]{32}$/.test(defi)) return false;
  if(!egal(signer(defi), sig)) return false;
  const exp = +defi.split('.')[0]; if(exp < Date.now()) return false;
  if(DEFIS_UTILISES.has(defi)) return false;
  if(bitsNuls(crypto.createHash('sha256').update(defi + ':' + String(nonce)).digest('hex')) < BITS) return false;
  DEFIS_UTILISES.set(defi, exp); for(const [d, e] of DEFIS_UTILISES) if(e < Date.now()) DEFIS_UTILISES.delete(d);
  return true;
}

/* ---------- vérification des données d'un nouvel hôpital ---------- */
function verifierDonnees(hop, json){
  if(typeof json !== 'string' || json.length > TAILLE_MAX) return 'Données trop volumineuses.';
  let S; try{ S = JSON.parse(json); }catch(e){ return 'Données illisibles.'; }
  if(!S || typeof S !== 'object' || !S.etab || typeof S.etab.nom !== 'string') return 'Établissement manquant.';
  if(normaliser(S.etab.nom) !== hop) return "Le nom de l'hôpital ne correspond pas.";
  if(!Array.isArray(S.comptes) || !S.comptes.length || S.comptes.length > 300) return 'Comptes invalides.';
  const vus = new Set();
  for(const c of S.comptes){
    if(!c || typeof c !== 'object' || !LOGIN_OK.test(String(c.login)) || !ROLE_OK.test(String(c.role))) return 'Compte invalide.';
    if(vus.has(c.login)) return 'Identifiant en double.'; vus.add(c.login);
    if(!/^[0-9a-f]{32}$/.test(String(c.sel)) || !/^[0-9a-f]{64}$/.test(String(c.mdp))) return 'Chaque compte doit avoir un mot de passe haché.';
  }
  return S;
}

/* ---------- serveur HTTP ---------- */
function envoyer(res, code, o, h){ res.writeHead(code, Object.assign({'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'}, h || {})); res.end(JSON.stringify(o)); }
function corps(req, max){
  return new Promise((ok, ko) => {
    let n = 0; const b = [];
    req.on('data', d => { n += d.length; if(n > max){ ko(new Error('trop gros')); req.destroy(); } else b.push(d); });
    req.on('end', () => { try{ ok(JSON.parse(Buffer.concat(b).toString('utf8') || '{}')); }catch(e){ ko(new Error('json')); } });
    req.on('error', ko);
  });
}
function ipDe(req){ const c = config(); return (c.derriereProxy && req.headers['x-real-ip']) ? String(req.headers['x-real-ip']) : req.socket.remoteAddress; }
function cors(req){
  const o = req.headers.origin, L = config().originesVigie || [];
  if(o && L.includes(o)) return {'Access-Control-Allow-Origin':o, 'Vary':'Origin', 'Access-Control-Allow-Methods':'POST, GET, OPTIONS', 'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Max-Age':'600'};
  return null;
}
const PAUSE = ms => new Promise(r => setTimeout(r, ms));

async function connexion(req, res, h, ip){
  const b = await corps(req, 4096);
  const hop = String(b.hop || ''), login = String(b.login || '').trim().toLowerCase(), k = hop + '|' + login;
  if(!HOP_OK.test(hop) || !LOGIN_OK.test(login) || typeof b.mdp !== 'string' || b.mdp.length > 200) return envoyer(res, 400, {erreur:'Demande invalide.'}, h);
  const bi = bloqueIP(ip), bc = bloqueCompte(k);
  if(bi || bc) return envoyer(res, 429, {erreur:'Trop de tentatives. Réessayez dans ' + Math.max(bi, bc) + ' s.', attente:Math.max(bi, bc)}, h);
  const doc = await base().lit('hopitaux', hop);
  if(!doc || doc.supprime || typeof doc.donnees !== 'string') return envoyer(res, 404, {erreur:'Hôpital inconnu en ligne.', inconnu:true}, h);
  let S; try{ S = JSON.parse(doc.donnees); }catch(e){ return envoyer(res, 500, {erreur:'Données illisibles.'}, h); }
  const c = (S.comptes || []).find(x => x && x.login === login);
  const ok = c && c.actif !== false && await verifier(c, b.mdp);   // MODIFIE 0.9.6 : await
  if(!ok){
    if(!c) await verifier({mdp:'0'.repeat(64), sel:'0'.repeat(32), kdf:'p2', it:310000}, b.mdp);   // même durée de réponse   // MODIFIE 0.9.6 : await
    echec(k, ip); journal({ev:'échec', hop, login, ip});
    await PAUSE(300 + Math.floor(Math.random() * 300));
    return envoyer(res, 401, {erreur:'Identifiant ou mot de passe incorrect.'}, h);
  }
  const ergi = await base().lit('ergi_hopitaux', hop);
  if(ergi && ergi.statut === 'suspendu'){ journal({ev:'refus suspendu', hop, login, ip}); return envoyer(res, 403, {erreur:"L'accès de votre établissement est suspendu.", suspendu:true, motif:ergi.motif || ''}, h); }
  // AJOUTE 0.9.5 (SÉCURITÉ) : hôpital en attente de validation ERGI : seul l'administrateur reçoit un jeton
  if(ergi && ergi.statut === 'en_attente' && c.role !== 'admin'){ journal({ev:'refus en attente', hop, login, ip}); return envoyer(res, 403, {erreur:"Votre hôpital sera activé après validation par ERGI SYSTEMS NUMERIC. En attendant, seul l'administrateur peut se connecter.", attente:true}, h); }
  reussite(k);
  const jeton = await base().jeton(hop + ':' + login, {hop, role:String(c.role)});
  journal({ev:'connexion', hop, login, ip});
  return envoyer(res, 200, {jeton}, h);
}

async function inscription(req, res, h, ip){
  const b = await corps(req, TAILLE_MAX + 8192);
  if(!defiValide(b.defi, b.sig, b.nonce)) return envoyer(res, 400, {erreur:'Vérification anti-robot invalide ou expirée.'}, h);
  const now = Date.now(), L = (E.inscr[ip] || []).filter(t => t > now - 3600000);
  if(L.length >= 3) return envoyer(res, 429, {erreur:"Trop d'inscriptions depuis cette connexion. Réessayez dans une heure."}, h);
  const hop = String(b.hop || ''), login = String(b.login || '').trim().toLowerCase();
  if(!HOP_OK.test(hop) || !LOGIN_OK.test(login) || typeof b.mdp !== 'string') return envoyer(res, 400, {erreur:'Demande invalide.'}, h);
  const S = verifierDonnees(hop, b.donnees);
  if(typeof S === 'string') return envoyer(res, 400, {erreur:S}, h);
  const c = S.comptes.find(x => x.login === login);
  if(!c || !(await verifier(c, b.mdp))) return envoyer(res, 401, {erreur:'Identifiant ou mot de passe incorrect.'}, h);
  const maj = new Date().toISOString();
  const cree = await base().creeSiAbsent('hopitaux', hop, {nom:S.etab.nom, maj, taille:b.donnees.length, donnees:b.donnees}, true);
  if(!cree) return envoyer(res, 409, {erreur:'Un hôpital porte déjà ce nom en ligne. Connectez-vous avec un compte de cet hôpital.', existe:true}, h);
  E.inscr[ip] = L.concat([now]); sauverEchecs();
  await base().creeSiAbsent('ergi_hopitaux', hop, {statut:'en_attente', cree:maj, paiements:[], commandes:[], historique:[]});
  journal({ev:'inscription', hop, login, ip});
  const jeton = await base().jeton(hop + ':' + login, {hop, role:String(c.role)});
  return envoyer(res, 200, {jeton, maj}, h);
}

function serveur(opts){
  opts = opts || {}; if(opts.base) B = opts.base;
  config(); fs.watchFile(ECHECS, {interval:2000, persistent:false}, recharger);   // la console peut débloquer un compte
  return http.createServer(async (req, res) => {
    const h = cors(req), ip = ipDe(req), url = req.url.split('?')[0];
    if(req.headers.origin && !h) return envoyer(res, 403, {erreur:'Origine refusée.'});
    if(req.method === 'OPTIONS') { res.writeHead(204, h || {}); return res.end(); }
    try{
      if(req.method === 'GET' && url === '/sante') return envoyer(res, 200, {ok:true, mode:base().mode}, h);
      if(req.method !== 'POST') return envoyer(res, 405, {erreur:'Méthode refusée.'}, h);
      if(!/^application\/json/.test(req.headers['content-type'] || '')) return envoyer(res, 415, {erreur:'JSON attendu.'}, h);
      if(url === '/connexion') return await connexion(req, res, h, ip);
      if(url === '/inscription/defi') return envoyer(res, 200, nouveauDefi(), h);
      if(url === '/inscription') return await inscription(req, res, h, ip);
      return envoyer(res, 404, {erreur:'Introuvable.'}, h);
    }catch(e){
      journal({ev:'erreur', url, msg:e.message, ip});
      return envoyer(res, e.message === 'trop gros' ? 413 : 500, {erreur:'Erreur du service.'}, h);
    }
  }).listen(opts.port || PORT, opts.hote || HOTE, () => { if(!opts.silencieux) console.log("Service d'authentification VIGIE : http://" + (opts.hote || HOTE) + ':' + (opts.port || PORT)); });
}

if(require.main === module) serveur();
module.exports = {serveur, verifier, bitsNuls, normaliser, verifierDonnees};
