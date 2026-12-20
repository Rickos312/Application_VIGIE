// VIGIE 1.0 - démonstration en ligne (ERGI SYSTEMS NUMERIC)   // MODIFIE 1.0 (avant : VIGIE 0.9.8)
// Base de démonstration partagée entre tous les postes : remplace Firestore pour la démo seulement
// (mêmes opérations que test-local/serveur-test.js). Données FICTIVES : aucun vrai patient.
//   POST /api/fs        {op, a, b, c}  op = get | many | set | commit
//   GET  /__demo        page de la démonstration (comptes, mot de passe, remise à zéro)
//   POST /__demo/reset  remise à zéro (base de départ : graine.json)
//   /auth/*             pas de service d'authentification ERGI dans la démo : VIGIE vérifie le mot de passe sur le poste
import { getStore } from "@netlify/blobs";
import GRAINE from "./graine.json";
import COMPTES from "./comptes-demo.json";

const magasin = () => getStore({ name: "vigie-demo", consistency: "strong" });
// SUPPRIME 1.0 : const INIT = "__init-0.9.8-tous-comptes";
const INIT = "__init-1.0-vigie1";   // MODIFIE 1.0 : base de départ de la 1.0 (stock pharmacie / labo, compte facturation) chargée une fois
// (suite de la note précédente) ancien commentaire :   // MODIFIE (14/12/2026) : nouvelle base de départ (nuits et soins sans / avec prise en charge, 27 comptes : tous les postes dont RH, autres postes, scanner, IRM, ambulancier, brancardier, Contrôle hygiène qualité) chargée une fois au déploiement
let pret = false;

const isObj = v => v && typeof v === "object" && !Array.isArray(v);
function fusion(t, s){
  for(const k of Object.keys(s)){
    const v = s[k];
    if(isObj(v) && v.__op === "del") delete t[k];
    else if(isObj(v) && v.__op === "union"){ const a = Array.isArray(t[k]) ? t[k] : []; v.v.forEach(x => { if(!a.some(y => JSON.stringify(y) === JSON.stringify(x))) a.push(x); }); t[k] = a; }
    else if(isObj(v)) t[k] = fusion(isObj(t[k]) ? t[k] : {}, v);
    else t[k] = v;
  }
  return t;
}
async function semer(st, forcer){
  if(pret && !forcer) return;
  if(!forcer && await st.getMetadata(INIT)){ pret = true; return; }
  if(!forcer) forcer = true;   // AJOUTE 1.0 : nouvelle base de départ : on efface l'ancienne (données fictives de la 0.9.x) pour repartir propre
  if(forcer){ const { blobs } = await st.list(); for(const b of blobs) await st.delete(b.key); }
  for(const [k, d] of Object.entries(GRAINE)) await st.setJSON(k, d.data, { metadata: { v: d.v || 1 } });
  await st.set(INIT, String(Date.now()));
  pret = true;
}
async function lire(st, k){
  const r = await st.getWithMetadata(k, { type: "json" });
  return r ? { v: (r.metadata && r.metadata.v) || 1, data: r.data, etag: r.etag } : { v: 0, data: null, etag: null };
}
async function ecrire(st, k, d, merge){
  for(let i = 0; i < 6; i++){
    const c = await lire(st, k);
    const data = merge && c.data ? fusion(JSON.parse(JSON.stringify(c.data)), d) : fusion({}, d);
    const opt = { metadata: { v: c.v + 1 } };
    if(c.etag) opt.onlyIfMatch = c.etag; else opt.onlyIfNew = true;
    const r = await st.setJSON(k, data, opt);
    if(r.modified !== false) return true;
  }
  throw new Error("écriture concurrente : réessayez");
}
async function operation(st, op, a, b, c){
  if(op === "get"){ const r = await lire(st, a); return { v: r.v, data: r.data }; }
  if(op === "many"){   // a = {chemin: version connue} -> seulement les documents qui ont changé
    const out = {};
    await Promise.all(Object.keys(a || {}).slice(0, 40).map(async k => {
      const m = await st.getMetadata(k), v = m ? (m.metadata && m.metadata.v) || 1 : 0;
      if(v !== a[k]){ const r = await lire(st, k); out[k] = { v: r.v, data: r.data }; }
    }));
    return out;
  }
  if(op === "set"){ await ecrire(st, a, b, c); return true; }
  if(op === "commit"){   // a = {chemin: version lue}, b = [[chemin, données, merge]]
    for(const k of Object.keys(a || {})){ const m = await st.getMetadata(k), v = m ? (m.metadata && m.metadata.v) || 1 : 0; if(v !== a[k]) return false; }
    for(const w of b || []) await ecrire(st, w[0], w[1], w[2]);
    return true;
  }
  throw new Error("opération inconnue");
}
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const POSTES = { admin: "Administrateur (création des comptes, tarifs)", dg: "Directeur général", enrolement: "Enrôlement (accueil et bureau d'admission)", caisse: "Caisse", medecin: "Médecin", infirmier: "Infirmier (prise des paramètres)", examen: "Laboratoire / imagerie", hospit: "Hospitalisation", pharma: "Pharmacie", daf: "DAF (validation des annulations, recettes)", facturation: "Responsable de facturation", kine: "Kinésithérapeute", psy: "Psychologue" };   // MODIFIE 1.0 (20/12/2026) : + kinésithérapeute, psychologue   // MODIFIE 0.9.9 : + Responsable de facturation (le reste de la ligne est inchangé)
function page(msg){
  const L = COMPTES.comptes.map(c => `<tr><td>${esc(POSTES[c.role] || c.role)}${c.ordre ? `<br><small>N° d'Ordre ${esc(c.ordre)}</small>` : ""}</td><td>${esc(c.nom)}</td><td><code>${esc(c.login)}</code></td></tr>`).join("");
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>SIH · Démonstration</title> <!-- MODIFIE 1.0 SIH (20/12/2026) : nom « SIH » (avant : « VIGIE ») -->
<style>body{font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;margin:0;background:#eef3f8;color:#14212e}header{background:linear-gradient(120deg,#0d2b45,#12807a);color:#fff;padding:22px 24px}main{max-width:900px;margin:0 auto;padding:18px}
.c{background:#fff;border-radius:14px;padding:16px 18px;margin-bottom:14px;border:1px solid #d5dfea}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:7px 8px;border-bottom:1px solid #e3eaf2;vertical-align:top}code{background:#eef3f8;padding:2px 6px;border-radius:6px;font-size:14px}
a.b,button{display:inline-block;font:700 15px system-ui;border-radius:10px;border:0;background:#12807a;color:#fff;padding:11px 18px;text-decoration:none;cursor:pointer}button.d{background:#fff;color:#b42318;border:1px solid #b42318}.n{background:#fff4e0;border:1px solid #f0c27a;border-radius:10px;padding:10px 12px;font-size:14px}.ok{background:#e3f7ee;border:1px solid #8fd3ae;border-radius:10px;padding:10px 12px}</style></head><body>
<header><b style="font-size:22px">SIH · Démonstration</b><div style="opacity:.9">ERGI SYSTEMS NUMERIC · version 1.0 · données fictives</div></header><main> <!-- MODIFIE 1.0 SIH (20/12/2026) : nom « SIH » (avant : « VIGIE ») -->
${msg ? `<div class="ok">${esc(msg)}</div><br>` : ""}
<div class="c"><a class="b" href="/">Ouvrir le SIH</a><p>Ouvrez le SIH sur plusieurs ordinateurs, téléphones ou onglets : chacun est un poste de l'hôpital, tous voient les mêmes patients en direct.</p> <!-- MODIFIE 1.0 SIH (20/12/2026) : nom « SIH » (avant : « VIGIE ») -->
<p><b>Établissement :</b> <code>${esc(COMPTES.hopital)}</code><br><b>Mot de passe de tous les comptes :</b> <code>${esc(COMPTES.mdp)}</code></p></div>
<div class="c"><h3 style="margin-top:0">Comptes de démonstration</h3><table><tr><th>Poste</th><th>Nom</th><th>Identifiant</th></tr>${L}</table></div>
<div class="c"><h3 style="margin-top:0">Parcours à tester</h3><ol><li><b>Enrôlement</b> : case Enrôlement, « Nouveau patient (fiche) », « Enregistrer et générer le QR code » : bonhomme, bracelet à code-barres et parcours ; le patient part à la caisse.</li>
<li><b>Caisse</b> : « Mode borne », puis scannez le bracelet (douchette, caméra du téléphone, ou tapez l'identifiant) : 1er scan = arrivée, 2e scan = prise en charge. Encaissez, envoyez aux paramètres.</li>
<li><b>Infirmier</b>, <b>médecin</b>, <b>laboratoire</b>, <b>pharmacie</b> : même principe de double scan à chaque arrivée ; paramètres, dossier médical, ordonnance, résultats.</li><li><b>DAF</b> : page « Caisse et recettes ».</li><li><b>Kinésithérapeute</b> (<code>kine</code>) et <b>psychologue</b> (<code>psy</code>) : le médecin glisse le patient sur « Kinésithérapie » (prescription : zone, séances) ou « Psychologie » ; l'enrôlement ou la caisse peut aussi l'envoyer directement chez le psychologue. Bilan, séances, synthèse envoyée au médecin.</li></ol>
<p class="n">Pour scanner avec un téléphone : ouvrez le SIH sur le téléphone, connectez-vous avec le compte du service, « Mode borne » puis « Caméra », et présentez le bracelet (imprimé ou affiché sur un autre écran).</p></div> <!-- MODIFIE 1.0 SIH (20/12/2026) : nom « SIH » (avant : « VIGIE ») -->
<div class="c"><h3 style="margin-top:0">Remise à zéro</h3><p style="font-size:14px">Efface les patients et réglages ajoutés, et remet l'hôpital de démonstration de départ. Ensuite, sur chaque appareil, reconnectez-vous dans une fenêtre de navigation privée (le SIH garde une copie sur chaque poste).</p> <!-- MODIFIE 1.0 SIH (20/12/2026) : nom « SIH » (avant : « VIGIE ») -->
<form method="post" action="/__demo/reset" onsubmit="return confirm('Remettre la démonstration à zéro ?')"><button class="d">Remettre la démonstration à zéro</button></form></div>
<p class="n">Démonstration publique : n'y saisissez aucune donnée réelle de patient.</p></main></body></html>`;
}
export default async (req) => {
  const u = new URL(req.url), st = magasin();
  try{
    if(u.pathname.startsWith("/auth")) return json({ erreur: "Pas de service d'authentification dans la démonstration." }, 404);
    await semer(st, false);
    if(u.pathname === "/api/fs" && req.method === "POST"){
      const j = await req.json();
      return json({ r: await operation(st, j.op, j.a, j.b, j.c) });
    }
    if(u.pathname === "/__demo/reset" && req.method === "POST"){ await semer(st, true); return new Response(page("Démonstration remise à zéro."), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }); }
    if(u.pathname === "/__demo" || u.pathname === "/__demo/") return new Response(page(""), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    return json({ erreur: "introuvable" }, 404);
  }catch(e){ return json({ erreur: e.message }, 500); }
};
export const config = { path: ["/api/fs", "/__demo", "/__demo/*", "/auth", "/auth/*"] };
