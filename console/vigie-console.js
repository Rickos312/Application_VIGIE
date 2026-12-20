#!/usr/bin/env node
/* =========================================================================
   Console Admin ERGI VIGIE : back-office de gestion à distance des hôpitaux
   ERGI SYSTEMS NUMERIC

   Accès : uniquement en local sur le serveur (127.0.0.1), par tunnel SSH,
   avec un jeton à usage unique généré en ligne de commande + mot de passe.

   Commandes :
     node vigie-console.js mot-de-passe     définir le mot de passe de la console
     node vigie-console.js jeton            générer un jeton de connexion (10 min, usage unique)
     node vigie-console.js serveur          lancer la console (127.0.0.1:8730)
     node vigie-console.js sauvegarde       sauvegarder tous les hôpitaux maintenant
   ========================================================================= */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), http = require('http'), zlib = require('zlib'), readline = require('readline');
const MORCEAUX = require('./morceaux');   // AJOUTE 0.9.6 : hôpitaux enregistrés en morceaux (noyau + morceaux)

const RACINE = __dirname;
const DATA = process.env.VIGIE_CONSOLE_DATA || path.join(RACINE, 'data');
const CONFIG = path.join(DATA, 'config.json');
const JETONS = path.join(DATA, 'jetons.json');
const AUDIT = path.join(DATA, 'audit.log');
const SAUV = path.join(DATA, 'sauvegardes');
// 127.0.0.1 par défaut ; 0.0.0.0 dans le conteneur Docker (publié uniquement sur 127.0.0.1 du serveur, accès par tunnel SSH)
const HOTE = process.env.VIGIE_CONSOLE_HOTE || '127.0.0.1';
const PORT = +process.env.VIGIE_CONSOLE_PORT || 8730;
const ITER = 310000;                       // identique à VIGIE 0.9.1
const FORMULES = {
  essai: {nom:"Essai 3 mois", mois:3, montant:800000},
  an1:   {nom:'Formule 1 an', mois:12, montant:10798800},
  an2:   {nom:'Formule 2 ans', mois:24, montant:18357960}
};

/* ---------------- utilitaires ---------------- */
function prep(){ fs.mkdirSync(DATA, {recursive:true, mode:0o700}); fs.mkdirSync(SAUV, {recursive:true, mode:0o700}); }
function lireJSON(f, def){ try{ return JSON.parse(fs.readFileSync(f, 'utf8')); }catch(e){ return def; } }
function ecrireJSON(f, o){ const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(o, null, 2), {mode:0o600}); fs.renameSync(t, f); }
/* Réglages par variables d'environnement (Docker) : ils complètent data/config.json */
function reglagesEnv(c){
  const e = process.env;
  if(e.VIGIE_ORIGINES) c.originesVigie = e.VIGIE_ORIGINES.split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean);
  if(e.VIGIE_DERRIERE_PROXY) c.derriereProxy = /^(1|true|oui)$/i.test(e.VIGIE_DERRIERE_PROXY);
  if(e.VIGIE_CLE_SERVICE) c.cleServiceFirebase = e.VIGIE_CLE_SERVICE;
  return c;
}
function config(){ return reglagesEnv(lireJSON(CONFIG, {})); }
function sha(t){ return crypto.createHash('sha256').update(String(t)).digest('hex'); }
function egal(a, b){ const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function audit(qui, action, detail){
  const l = JSON.stringify({t:new Date().toISOString(), qui, action, detail: detail || ''}) + '\n';
  fs.appendFileSync(AUDIT, l, {mode:0o600});
}
function aujourdhui(){ return new Date().toISOString().slice(0, 10); }
function ajouterMois(iso, n){ const d = new Date((iso || aujourdhui()) + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); }
function mdpProvisoire(){ const a = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; let r = ''; while(r.length < 12){ const b = crypto.randomBytes(1)[0]; if(b < 216) r += a[b % 54]; } return r; }
function hacherVigie(mdp){ const sel = crypto.randomBytes(16).toString('hex'); return {sel, mdp: crypto.pbkdf2Sync(String(mdp), Buffer.from(sel, 'hex'), ITER, 32, 'sha256').toString('hex'), kdf:'p2', it:ITER}; }
function questionCachee(q){
  return new Promise(ok => {
    const rl = readline.createInterface({input:process.stdin, output:process.stdout, terminal:true});
    rl.stdoutMuted = true; rl._writeToOutput = function(s){ if(!rl.stdoutMuted || s.includes(q)) rl.output.write(s); };
    rl.question(q, r => { rl.close(); process.stdout.write('\n'); ok(r); });
  });
}

/* ---------------- accès aux données ---------------- */
/* Firestore via la clé de compte de service (jamais dans Git), ou base de simulation pour les tests. */
function base(){
  const c = config();
  if(c.simulation){
    const f = path.join(DATA, 'simulation.json');
    const lire = () => lireJSON(f, {});
    const ecrire = o => ecrireJSON(f, o);
    return {
      mode: 'simulation',
      async liste(col){ const o = lire()[col] || {}; return Object.keys(o).map(id => ({id, data:o[id]})); },
      async lit(col, id){ const o = lire()[col] || {}; return o[id] ? JSON.parse(JSON.stringify(o[id])) : null; },
      async ecrit(col, id, data, fusion){ const o = lire(); o[col] = o[col] || {}; o[col][id] = fusion ? Object.assign(o[col][id] || {}, data) : data; ecrire(o); },
      async ajoute(col, data){ const id = crypto.randomBytes(8).toString('hex'); await this.ecrit(col, id, data); return id; }
    };
  }
  if(!c.cleServiceFirebase || !fs.existsSync(c.cleServiceFirebase)) throw new Error("Clé de compte de service Firebase absente : renseignez « cleServiceFirebase » dans " + CONFIG);
  const admin = require('firebase-admin');
  if(!admin.apps.length) admin.initializeApp({credential: admin.credential.cert(require(path.resolve(c.cleServiceFirebase)))});
  const db = admin.firestore();
  return {
    mode: 'firestore',
    async liste(col){ const s = await db.collection(col).get(); return s.docs.map(d => ({id:d.id, data:d.data()})); },
    async lit(col, id){ const d = await db.collection(col).doc(id).get(); return d.exists ? d.data() : null; },
    async ecrit(col, id, data, fusion){ await db.collection(col).doc(id).set(data, {merge: !!fusion}); },
    async ajoute(col, data){ const r = await db.collection(col).add(data); return r.id; }
  };
}

/* Les documents d'un hôpital : « hopitaux/<id> » (données) et « hopitaux/<id>--… » (parcours, paie, photos…). */
async function hopitaux(B){
  const docs = await B.liste('hopitaux');
  const ergi = {}; (await B.liste('ergi_hopitaux')).forEach(d => { ergi[d.id] = d.data; });
  const parId = {}; docs.forEach(d => { parId[d.id] = d.data; });   // AJOUTE 0.9.6 : documents par identifiant (morceaux)
  return docs.filter(d => d.data && typeof d.data.donnees === 'string' && d.id.indexOf('--') < 0).map(d => {
    let S = {}; try{ S = MORCEAUX.assembler(JSON.parse(d.data.donnees), parId, d.id); }catch(e){}   // MODIFIE 0.9.6 : hôpital complet rebâti (avant : JSON.parse du seul document)
    return {id:d.id, doc:d.data, S, ergi: ergi[d.id] || null, annexes: docs.filter(x => x.id.indexOf(d.id + '--') === 0).length};
  });
}
function statut(h){
  if(h.doc.supprime) return 'supprimé';
  const e = h.ergi; if(!e || !e.statut) return 'à valider';
  if(e.statut === 'actif' && e.abonnement && e.abonnement.fin && e.abonnement.fin < aujourdhui()) return 'expiré';
  return e.statut;
}
function dimension(S){
  const lits = Object.values(S.litsSvc || {}).reduce((a, x) => a + ((x && x.lits) || []).filter(l => !l.hs).length, 0);
  const services = (S.services || []).length, personnel = (S.personnel || []).length;
  const parService = (S.services || []).map(s => ({nom:s.nom, effectif:(S.personnel || []).filter(p => p.serviceId === s.id).length, minimum:s.min || s.effectifMin || null}));
  return {personnel, comptes:(S.comptes || []).length, comptesActifs:(S.comptes || []).filter(c => c.actif !== false).length, services, lits,
    visages: Object.keys(S.bio || {}).length, badges:(S.personnel || []).filter(p => p.badge).length,
    sousEffectif: parService.filter(s => s.minimum && s.effectif < s.minimum).map(s => s.nom), parService};
}
function resume(h){
  return {id:h.id, nom:(h.S.etab && h.S.etab.nom) || h.doc.nom, type:h.S.etab && h.S.etab.type, ville:h.S.etab && h.S.etab.ville,
    statut: statut(h), maj:h.doc.maj, taille:h.doc.taille, formule:h.ergi && h.ergi.abonnement && h.ergi.abonnement.formule,
    fin:h.ergi && h.ergi.abonnement && h.ergi.abonnement.fin, dim: dimension(h.S)};
}
/* Modification des données d'un hôpital : relecture, changement, horodatage « maj » plus récent (les postes la reprennent). */
async function modifierHopital(B, id, f){
  const d = await B.lit('hopitaux', id); if(!d || typeof d.donnees !== 'string') throw new Error('Hôpital introuvable.');
  const S = JSON.parse(d.donnees), r = f(S);
  const maj = new Date().toISOString(), json = JSON.stringify(S);
  // MODIFIE 0.9.6 : les autres champs du document (stockage, morceaux, taille totale) sont conservés ; avant : {nom, maj, taille, donnees} seulement
  await B.ecrit('hopitaux', id, Object.assign({}, d, {maj, taille:d.stockage === 2 ? d.taille : json.length, donnees:json}));
  await B.ecrit('hopitaux', id + '--signal', {hopital:id, maj});   // AJOUTE 0.9.6 : prévient les ordinateurs connectés (sinon vu au plus tard sous 2 minutes)
  return r;
}
async function ergiMaj(B, id, f){
  const e = (await B.lit('ergi_hopitaux', id)) || {statut:'en_attente', historique:[], paiements:[], commandes:[]};
  f(e); e.maj = new Date().toISOString(); await B.ecrit('ergi_hopitaux', id, e); return e;
}

/* ---------------- sauvegardes ---------------- */
async function sauvegarderTout(qui){
  prep(); const B = base(), jour = new Date().toISOString().replace(/[:]/g, '-').slice(0, 16);
  const dossier = path.join(SAUV, jour); fs.mkdirSync(dossier, {recursive:true, mode:0o700});
  const docs = await B.liste('hopitaux'), H = await hopitaux(B); let n = 0;
  for(const h of H){
    const lot = docs.filter(d => d.id === h.id || d.id.indexOf(h.id + '--') === 0);
    fs.writeFileSync(path.join(dossier, h.id + '.json.gz'), zlib.gzipSync(JSON.stringify({id:h.id, date:new Date().toISOString(), documents:lot})), {mode:0o600});
    n++;
    const mois = aujourdhui().slice(0, 7), dim = dimension(h.S);
    await ergiMaj(B, h.id, e => { e.historique = (e.historique || []).filter(x => x.mois !== mois).concat([{mois, personnel:dim.personnel, comptes:dim.comptes, services:dim.services, lits:dim.lits}]).slice(-36); if(!e.statut) e.statut = 'en_attente'; });
  }
  // conservation : 30 sauvegardes
  const tous = fs.readdirSync(SAUV).sort(); tous.slice(0, Math.max(0, tous.length - 30)).forEach(x => fs.rmSync(path.join(SAUV, x), {recursive:true, force:true}));
  audit(qui || 'automate', 'sauvegarde', n + ' hôpital(aux) dans ' + jour);
  return {dossier:jour, hopitaux:n};
}
function listeSauvegardes(id){
  prep(); return fs.readdirSync(SAUV).sort().reverse().map(d => ({date:d, fichiers: fs.readdirSync(path.join(SAUV, d)).filter(f => !id || f === id + '.json.gz').map(f => ({hopital:f.replace('.json.gz', ''), taille:fs.statSync(path.join(SAUV, d, f)).size}))})).filter(x => x.fichiers.length);
}

/* ---------------- authentification de la console ---------------- */
const SESSIONS = new Map(), ECHECS = {n:0, jusqu:0};
const INACTIVITE = 30 * 60000, DUREE_MAX = 8 * 3600000;
function nouvelleSession(){ const id = crypto.randomBytes(32).toString('base64url'), csrf = crypto.randomBytes(24).toString('base64url'); SESSIONS.set(id, {csrf, debut:Date.now(), vu:Date.now()}); return {id, csrf}; }
function session(req){
  const m = /(?:^|;\s*)vc_s=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || ''); if(!m) return null;
  const s = SESSIONS.get(m[1]); if(!s) return null;
  const now = Date.now(); if(now - s.vu > INACTIVITE || now - s.debut > DUREE_MAX){ SESSIONS.delete(m[1]); return null; }
  s.vu = now; s.id = m[1]; return s;
}
function verifierConnexion(jeton, mdp){
  const now = Date.now();
  if(ECHECS.jusqu > now) return {ok:false, msg:'Trop de tentatives. Réessayez dans ' + Math.ceil((ECHECS.jusqu - now) / 60000) + ' min.'};
  const c = config(), J = lireJSON(JETONS, []), h = sha(String(jeton || '').trim());
  const j = J.find(x => egal(x.h, h) && x.exp > now && !x.utilise);
  let okMdp = false;
  if(c.mdp && c.sel){ const calc = crypto.scryptSync(String(mdp || ''), Buffer.from(c.sel, 'hex'), 64, {N:32768, r:8, p:1, maxmem:64 * 1024 * 1024}).toString('hex'); okMdp = egal(calc, c.mdp); }
  if(!j || !okMdp){
    ECHECS.n++; if(ECHECS.n >= 5){ ECHECS.jusqu = now + 15 * 60000; ECHECS.n = 0; }
    audit('?', 'connexion refusée', (!j ? 'jeton invalide ou expiré' : '') + (!okMdp ? ' mot de passe incorrect' : ''));
    return {ok:false, msg:'Jeton ou mot de passe incorrect.'};
  }
  j.utilise = new Date().toISOString(); ecrireJSON(JETONS, J.filter(x => x.exp > now - 86400000));
  ECHECS.n = 0; audit('ERGI', 'connexion', 'jeton ' + j.h.slice(0, 8));
  return {ok:true};
}

/* ---------------- serveur HTTP (127.0.0.1 seulement) ---------------- */
const ENTETES = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store'
};
function envoyer(res, code, corps, type){ res.writeHead(code, Object.assign({'Content-Type': type || 'application/json; charset=utf-8'}, ENTETES)); res.end(typeof corps === 'string' || Buffer.isBuffer(corps) ? corps : JSON.stringify(corps)); }
function lireCorps(req){ return new Promise((ok, ko) => { let t = ''; req.on('data', c => { t += c; if(t.length > 1e6){ ko(new Error('trop gros')); req.destroy(); } }); req.on('end', () => { try{ ok(t ? JSON.parse(t) : {}); }catch(e){ ko(new Error('JSON invalide')); } }); }); }
const STATIQUES = {'/':'index.html', '/app.js':'app.js', '/style.css':'style.css', '/logo-ergi.png':'logo-ergi.png'};
const TYPES = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.png':'image/png'};

async function api(req, res, s, url){
  const B = base(), p = url.pathname, q = url.searchParams;
  const m = /^\/api\/hopital\/([a-z0-9-]+)(?:\/([a-z-]+))?$/.exec(p);
  if(req.method === 'GET' && p === '/api/hopitaux'){
    const H = await hopitaux(B);
    return envoyer(res, 200, {mode:B.mode, hopitaux:H.map(resume), total:{hopitaux:H.length, personnel:H.reduce((a, h) => a + dimension(h.S).personnel, 0), comptes:H.reduce((a, h) => a + dimension(h.S).comptes, 0)}});
  }
  if(req.method === 'GET' && m && !m[2]){
    const H = await hopitaux(B), h = H.find(x => x.id === m[1]); if(!h) return envoyer(res, 404, {erreur:'Hôpital introuvable.'});
    const err = (await B.liste('ergi_erreurs')).map(d => d.data).filter(e => e.hop === h.id).sort((a, b) => b.t < a.t ? -1 : 1).slice(0, 200);
    return envoyer(res, 200, Object.assign(resume(h), {
      etab: h.S.etab ? {nom:h.S.etab.nom, type:h.S.etab.type, ville:h.S.etab.ville, adresse:h.S.etab.adresse, dg:h.S.etab.dg, tel:h.S.etab.tel, email:h.S.etab.email, cree:h.S.etab.cree} : {},
      comptes:(h.S.comptes || []).map(c => ({login:c.login, nom:c.nom, role:c.role, svc:c.svc || '', actif:c.actif !== false, hachage:c.kdf === 'p2' ? 'PBKDF2' : (c.mdp ? 'ancien SHA-256' : 'aucun')})),
      personnel:(h.S.personnel || []).map(p => ({id:p.id, nom:p.nom, prenom:p.prenom, fonction:p.fonction, visage:!!(h.S.bio && h.S.bio[p.id]), badge:!!p.badge})),
      journal:(h.S.journal || []).slice(0, 300), erreurs:err, ergi:h.ergi || {}, sauvegardes:listeSauvegardes(h.id).slice(0, 30), annexes:h.annexes,
      cleQR: h.S.settings && h.S.settings.cleQR ? 'définie' : 'absente'
    }));
  }
  if(req.method === 'GET' && p === '/api/erreurs'){
    const L = (await B.liste('ergi_erreurs')).map(d => d.data).filter(e => !q.get('hop') || e.hop === q.get('hop')).sort((a, b) => b.t < a.t ? -1 : 1).slice(0, 500);
    return envoyer(res, 200, L);
  }
  if(req.method === 'GET' && p === '/api/audit'){
    const L = (fs.existsSync(AUDIT) ? fs.readFileSync(AUDIT, 'utf8').trim().split('\n') : []).slice(-300).reverse().map(l => { try{ return JSON.parse(l); }catch(e){ return null; } }).filter(Boolean);
    return envoyer(res, 200, L);
  }
  if(req.method === 'GET' && p === '/api/sauvegardes') return envoyer(res, 200, listeSauvegardes());
  if(req.method !== 'POST') return envoyer(res, 404, {erreur:'Inconnu.'});

  /* --- actions (POST) : jeton anti-CSRF obligatoire --- */
  if(!egal(req.headers['x-csrf'] || '', s.csrf)) return envoyer(res, 403, {erreur:'Requête refusée (CSRF).'});
  const b = await lireCorps(req);
  if(p === '/api/sauvegarde') return envoyer(res, 200, await sauvegarderTout('ERGI'));
  if(!m || !m[2]) return envoyer(res, 404, {erreur:'Inconnu.'});
  const id = m[1], action = m[2];

  if(action === 'statut'){
    if(!['actif', 'suspendu', 'en_attente'].includes(b.statut)) return envoyer(res, 400, {erreur:'Statut invalide.'});
    const e = await ergiMaj(B, id, e => { e.statut = b.statut; e.motif = String(b.motif || '').slice(0, 300); e.statutLe = new Date().toISOString(); });
    audit('ERGI', 'statut ' + b.statut, id + (b.motif ? ' : ' + b.motif : '')); return envoyer(res, 200, e);
  }
  if(action === 'abonnement'){
    const f = FORMULES[b.formule]; if(!f) return envoyer(res, 400, {erreur:'Formule invalide.'});
    const debut = /^\d{4}-\d{2}-\d{2}$/.test(b.debut || '') ? b.debut : aujourdhui();
    const e = await ergiMaj(B, id, e => { e.abonnement = {formule:b.formule, debut, fin: /^\d{4}-\d{2}-\d{2}$/.test(b.fin || '') ? b.fin : ajouterMois(debut, f.mois), offert: !!b.offert}; if(b.offert) e.statut = 'actif'; });
    audit('ERGI', 'abonnement ' + b.formule + (b.offert ? ' (offert)' : ''), id + ' jusqu\'au ' + e.abonnement.fin); return envoyer(res, 200, e);
  }
  if(action === 'prolonger'){
    const n = Math.max(1, Math.min(36, parseInt(b.mois, 10) || 1));
    const e = await ergiMaj(B, id, e => { e.abonnement = e.abonnement || {formule:'an1', debut:aujourdhui()}; const base0 = e.abonnement.fin && e.abonnement.fin > aujourdhui() ? e.abonnement.fin : aujourdhui(); e.abonnement.fin = ajouterMois(base0, n); });
    audit('ERGI', 'prolongation ' + n + ' mois', id + ' jusqu\'au ' + e.abonnement.fin); return envoyer(res, 200, e);
  }
  if(action === 'paiement'){
    const montant = Math.round(+b.montant); if(!(montant > 0)) return envoyer(res, 400, {erreur:'Montant invalide.'});
    if(!['virement', 'cheque', 'mobile_money', 'especes', 'carte'].includes(b.mode)) return envoyer(res, 400, {erreur:'Mode de paiement invalide.'});
    const f = FORMULES[b.formule]; if(!f) return envoyer(res, 400, {erreur:'Formule invalide.'});
    const e = await ergiMaj(B, id, e => {
      const pay = {id:crypto.randomBytes(6).toString('hex'), date:new Date().toISOString(), montant, attendu:f.montant, formule:b.formule, mode:b.mode, reference:String(b.reference || '').slice(0, 80), valide:true, validePar:'ERGI'};
      e.paiements = (e.paiements || []).concat([pay]);
      const deb = e.abonnement && e.abonnement.fin && e.abonnement.fin > aujourdhui() ? e.abonnement.fin : aujourdhui();
      e.abonnement = {formule:b.formule, debut:deb, fin:ajouterMois(deb, f.mois), offert:false};
      e.statut = 'actif';
    });
    audit('ERGI', 'paiement validé', id + ' ' + montant + ' FCFA (' + b.mode + ', ' + (b.reference || 'sans réf.') + ')'); return envoyer(res, 200, e);
  }
  if(action === 'compte'){
    const login = String(b.login || ''), act = b.action;
    if(act === 'debloquer'){
      const e = await ergiMaj(B, id, e => { e.commandes = (e.commandes || []).concat([{id:crypto.randomBytes(6).toString('hex'), type:'debloquer', login, t:new Date().toISOString()}]).slice(-50); });
      // blocage côté serveur d'authentification (fichier partagé, relu par vigie-auth.js)
      const fe = path.join(DATA, 'echecs-auth.json'), E = lireJSON(fe, null);
      if(E && E.comptes && E.comptes[id + '|' + login.toLowerCase()]){ delete E.comptes[id + '|' + login.toLowerCase()]; ecrireJSON(fe, E); }
      audit('ERGI', 'déblocage du compte', id + ' / ' + login); return envoyer(res, 200, {ok:true, commandes:e.commandes.length});
    }
    const r = await modifierHopital(B, id, S => {
      const c = (S.comptes || []).find(x => x.login === login); if(!c) throw new Error('Compte introuvable.');
      if(act === 'activer'){ c.actif = true; }
      else if(act === 'desactiver'){ if(c.role === 'admin') throw new Error("Le compte administrateur ne peut pas être désactivé d'ici."); c.actif = false; c.desactivation = {motif:String(b.motif || 'Autre').slice(0, 120), par:'ERGI SYSTEMS NUMERIC', le:new Date().toISOString()}; }   // MODIFIE 0.9.5 : motif enregistré
      // MODIFIE 0.9.5 (SÉCURITÉ) : mot de passe provisoire, à changer obligatoirement à la prochaine connexion ; le journal ne contient jamais le mot de passe
      else if(act === 'reinit-mdp'){ const mp = mdpProvisoire(); Object.assign(c, hacherVigie(mp), {provisoire:true}); S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Nouveau mot de passe provisoire créé par ERGI SYSTEMS NUMERIC pour ' + c.nom}); return {mdp:mp}; }
      else throw new Error('Action inconnue.');
      S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Compte ' + c.nom + (c.actif ? ' activé' : ' désactivé') + ' par ERGI'});
      return {};
    });
    audit('ERGI', 'compte ' + act, id + ' / ' + login); return envoyer(res, 200, Object.assign({ok:true}, r));
  }
  if(action === 'service'){
    const t = b.service;
    if(t === 'messagerie' || t === 'recharger'){
      await ergiMaj(B, id, e => { e.commandes = (e.commandes || []).concat([{id:crypto.randomBytes(6).toString('hex'), type:'recharger', motif:t, t:new Date().toISOString()}]).slice(-50); });
      audit('ERGI', 'relance ' + t, id); return envoyer(res, 200, {ok:true});
    }
    if(t === 'qr'){
      await modifierHopital(B, id, S => { S.settings = S.settings || {}; S.settings.cleQR = crypto.randomBytes(32).toString('hex'); S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Clé de signature des QR codes renouvelée par ERGI : réimprimer les badges'}); });
      audit('ERGI', 'renouvellement clé QR', id); return envoyer(res, 200, {ok:true});
    }
    if(t === 'visage'){
      const pid = String(b.pid || ''), Hv = await hopitaux(B), hv = Hv.find(x => x.id === id);   // MODIFIE 0.9.6 : la personne est cherchée dans l'hôpital complet (le personnel peut être en morceaux)
      const r = await modifierHopital(B, id, S => { const p = ((hv && hv.S.personnel) || []).find(x => x.id === pid); if(!p) throw new Error('Personne introuvable.'); if(S.bio) delete S.bio[pid]; S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Visage de ' + p.prenom + ' ' + p.nom + ' à réenregistrer (demande ERGI)'}); return p.prenom + ' ' + p.nom; });
      audit('ERGI', 'réenregistrement visage', id + ' / ' + r); return envoyer(res, 200, {ok:true});
    }
    return envoyer(res, 400, {erreur:'Service inconnu.'});
  }
  if(action === 'restaurer'){
    const fichier = path.join(SAUV, path.basename(String(b.date || '')), id + '.json.gz');
    if(!fs.existsSync(fichier)) return envoyer(res, 404, {erreur:'Sauvegarde introuvable.'});
    const H = await hopitaux(B), h = H.find(x => x.id === id), nom = h ? resume(h).nom : id;
    if(String(b.confirmation || '').trim() !== nom) return envoyer(res, 400, {erreur:'Recopiez exactement le nom de l\'hôpital pour confirmer.'});
    await sauvegarderTout('ERGI (avant restauration)');
    const lot = JSON.parse(zlib.gunzipSync(fs.readFileSync(fichier))).documents;
    for(const d of lot){ const data = Object.assign({}, d.data); if(d.id === id) data.maj = new Date().toISOString(); await B.ecrit('hopitaux', d.id, data); }
    audit('ERGI', 'restauration', id + ' depuis ' + b.date + ' (' + lot.length + ' documents)'); return envoyer(res, 200, {ok:true, documents:lot.length});
  }
  return envoyer(res, 404, {erreur:'Inconnu.'});
}

/* Accès local uniquement. Dans Docker (VIGIE_CONSOLE_DOCKER=1), le port est publié sur 127.0.0.1 du
   serveur : ces connexions arrivent par la passerelle du réseau privé de la console, et par elle seule
   (aucun autre conteneur n'est sur ce réseau). Toute autre adresse est refusée. */
function passerelleDocker(){
  try{
    for(const l of fs.readFileSync('/proc/net/route', 'utf8').split('\n').slice(1)){
      const c = l.trim().split(/\s+/);
      if(c[1] === '00000000' && c[2] && c[2] !== '00000000'){ const h = c[2]; return [6, 4, 2, 0].map(i => parseInt(h.substr(i, 2), 16)).join('.'); }
    }
  }catch(e){}
  return null;
}
const PASSERELLE = /^(1|true|oui)$/i.test(process.env.VIGIE_CONSOLE_DOCKER || '') ? passerelleDocker() : null;
function local(ip){
  ip = String(ip || '').replace(/^::ffff:/, '');
  return ip === '127.0.0.1' || ip === '::1' || (!!PASSERELLE && ip === PASSERELLE);
}
function serveur(){
  prep();
  const c = config(); if(!c.mdp) { console.error('Définissez d\'abord le mot de passe : node vigie-console.js mot-de-passe'); process.exit(1); }
  const srv = http.createServer(async (req, res) => {
    try{
      if(!local(req.socket.remoteAddress)) return envoyer(res, 403, {erreur:'Accès local uniquement.'});
      const url = new URL(req.url, 'http://' + HOTE + ':' + PORT);
      const origine = req.headers.origin;
      if(origine && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origine)) return envoyer(res, 403, {erreur:'Origine refusée.'});
      if(req.method === 'GET' && STATIQUES[url.pathname]){
        const f = path.join(RACINE, 'public', STATIQUES[url.pathname]); return envoyer(res, 200, fs.readFileSync(f), TYPES[path.extname(f)]);
      }
      if(req.method === 'POST' && url.pathname === '/api/connexion'){
        const b = await lireCorps(req), v = verifierConnexion(b.jeton, b.mdp);
        if(!v.ok) return envoyer(res, 401, {erreur:v.msg});
        const n = nouvelleSession();
        res.setHeader('Set-Cookie', 'vc_s=' + n.id + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800');
        return envoyer(res, 200, {ok:true, csrf:n.csrf});
      }
      const s = session(req);
      if(url.pathname === '/api/session') return envoyer(res, s ? 200 : 401, s ? {ok:true, csrf:s.csrf} : {erreur:'Non connecté.'});
      if(!s) return envoyer(res, 401, {erreur:'Non connecté.'});
      if(url.pathname === '/api/deconnexion'){ SESSIONS.delete(s.id); audit('ERGI', 'déconnexion'); res.setHeader('Set-Cookie', 'vc_s=; Max-Age=0; Path=/'); return envoyer(res, 200, {ok:true}); }
      if(url.pathname.indexOf('/api/') === 0) return await api(req, res, s, url);
      envoyer(res, 404, {erreur:'Introuvable.'});
    }catch(e){ envoyer(res, 500, {erreur:e.message}); }
  });
  srv.listen(PORT, HOTE, () => console.log('Console Admin ERGI VIGIE : http://' + HOTE + ':' + PORT + ' (accès par tunnel SSH)'));
  // sauvegarde automatique chaque nuit vers 02 h 00 (heure de Libreville, UTC+1)
  setInterval(() => { const d = new Date(Date.now() + 3600000); if(d.getUTCHours() === 2 && d.getUTCMinutes() === 0) sauvegarderTout().catch(e => audit('automate', 'échec sauvegarde', e.message)); }, 60000);
}

/* ---------------- ligne de commande ---------------- */
(async () => {
  const cmd = process.argv[2];
  prep();
  if(cmd === 'mot-de-passe'){
    const a = await questionCachee('Nouveau mot de passe de la console (16 caractères minimum) : ');
    if(a.length < 16){ console.error('Trop court : 16 caractères minimum.'); process.exit(1); }
    const b = await questionCachee('Confirmez : '); if(a !== b){ console.error('Les deux saisies sont différentes.'); process.exit(1); }
    const c = config(), sel = crypto.randomBytes(16).toString('hex');
    c.sel = sel; c.mdp = crypto.scryptSync(a, Buffer.from(sel, 'hex'), 64, {N:32768, r:8, p:1, maxmem:64 * 1024 * 1024}).toString('hex');
    ecrireJSON(CONFIG, c); audit('ERGI', 'mot de passe de la console modifié'); console.log('Mot de passe enregistré.');
  } else if(cmd === 'jeton'){
    const t = crypto.randomBytes(24).toString('base64url'), J = lireJSON(JETONS, []).filter(x => x.exp > Date.now());
    J.push({h:sha(t), exp:Date.now() + 10 * 60000}); ecrireJSON(JETONS, J); audit('ERGI', 'jeton généré');
    console.log('Jeton (valable 10 minutes, une seule utilisation) :\n\n  ' + t + '\n');
  } else if(cmd === 'serveur'){
    // Docker : tant que le mot de passe n'est pas défini, on attend (au lieu de redémarrer en boucle)
    if(!config().mdp){
      console.error("Console en attente : définissez le mot de passe  (docker compose exec -it console node vigie-console.js mot-de-passe)");
      await new Promise(ok => { const t = setInterval(() => { if(config().mdp){ clearInterval(t); ok(); } }, 5000); });
      console.log('Mot de passe défini : démarrage de la console.');
    }
    serveur();
  } else if(cmd === 'sauvegarde'){
    const r = await sauvegarderTout('ligne de commande'); console.log('Sauvegarde : ' + r.hopitaux + ' hôpital(aux) dans ' + path.join(SAUV, r.dossier));
  } else {
    console.log('Commandes : mot-de-passe | jeton | serveur | sauvegarde');
  }
})().catch(e => { console.error(e.message); process.exit(1); });
