/* =========================================================
   VIGIE 0.9.6 : lecture d'un hôpital enregistré en morceaux (côté serveur)
   ERGI SYSTEMS NUMERIC

   AJOUTE 0.9.6. Depuis la 0.9.6, l'application enregistre un hôpital en un NOYAU
   (« hopitaux/<id> » : comptes, établissement, réglages, journal + index) et des
   MORCEAUX (« hopitaux/<id>--m--<nom> »). Ce fichier rebâtit l'hôpital complet
   pour la console ERGI (effectifs, sauvegardes) et les tests.
   Même logique que rebatir() / index() dans src/charge.js.
   ========================================================= */
'use strict';   // AJOUTE : mode strict
const M = '__morceau__';   // AJOUTE : marque d'un descripteur (identique à charge.js)

function estDesc(v){ return !!v && typeof v === 'object' && !Array.isArray(v) && typeof v[M] === 'string'; }   // AJOUTE : descripteur de morceaux ?
function feuilles(v, acc){   // AJOUTE : {nom: empreinte} des morceaux d'un descripteur
  if(!estDesc(v)) return acc;   // AJOUTE
  if(v[M] === 'v') acc[v.p[0]] = v.p[1];   // AJOUTE : un seul morceau
  else if(v[M] === 'a' || v[M] === 'o') v.p.forEach(x => { acc[x[0]] = x[1]; });   // AJOUTE : plusieurs morceaux
  else if(v[M] === 'k') Object.keys(v.c).forEach(k => feuilles(v.c[k], acc));   // AJOUTE : clé par clé
  return acc;   // AJOUTE
}
function index(noyau){   // AJOUTE : tous les morceaux d'un noyau
  const acc = {};   // AJOUTE
  if(!noyau || typeof noyau !== 'object') return acc;   // AJOUTE
  Object.keys(noyau).forEach(k => feuilles(noyau[k], acc));   // AJOUTE
  if(noyau.settings) feuilles(noyau.settings.logo, acc);   // AJOUTE : logo de l'établissement
  return acc;   // AJOUTE
}
function rebatir(v, lire){   // AJOUTE : descripteur -> donnée d'origine
  if(!estDesc(v)) return v;   // AJOUTE : donnée restée dans le noyau
  if(v[M] === 'v') return lire(v.p[0]);   // AJOUTE
  if(v[M] === 'a'){ const r = []; v.p.forEach(x => { const b = lire(x[0]) || []; for(const e of b) r.push(e); }); return r; }   // AJOUTE : blocs mis bout à bout
  const o = {};   // AJOUTE : objet
  if(v[M] === 'o') v.p.forEach(x => Object.assign(o, lire(x[0]) || {}));   // AJOUTE : paquets réunis
  else Object.keys(v.c).forEach(k => { o[k] = rebatir(v.c[k], lire); });   // AJOUTE : clé par clé
  return o;   // AJOUTE
}
/* noyau : objet du champ « donnees » ; docs : {idDocument: data} ; id : identifiant de l'hôpital */
function assembler(noyau, docs, id){   // AJOUTE : hôpital complet (les morceaux manquants donnent des listes vides)
  const lire = nom => { const d = docs[id + '--m--' + nom]; try{ return d && typeof d.donnees === 'string' ? JSON.parse(d.donnees) : null; }catch(e){ return null; } };   // AJOUTE : contenu d'un morceau
  const S = {};   // AJOUTE
  Object.keys(noyau || {}).forEach(k => { S[k] = rebatir(noyau[k], lire); });   // AJOUTE
  if(S.settings && estDesc(S.settings.logo)) S.settings = Object.assign({}, S.settings, {logo:rebatir(S.settings.logo, lire)});   // AJOUTE : logo
  return S;   // AJOUTE
}
module.exports = { assembler, index, estDesc };   // AJOUTE : utilisé par vigie-console.js et les tests
