/* Console Admin ERGI VIGIE – interface (aucun script en ligne : CSP stricte) */
'use strict';
let CSRF = '', VUE = 'hop', HOP = null, ONGLET = 'resume';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const fcfa = n => (Math.round(n || 0)).toLocaleString('fr-FR').replace(/ /g, ' ') + ' FCFA';
const date = t => t ? new Date(t).toLocaleString('fr-FR', {dateStyle:'short', timeStyle:'short'}) : '';
const pill = s => '<span class="pill p-' + esc(String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z_]/g, '')) + '">' + esc(s) + '</span>';
function toast(t){ const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
async function api(url, corps){
  const r = await fetch(url, corps ? {method:'POST', headers:{'Content-Type':'application/json', 'X-CSRF':CSRF}, body:JSON.stringify(corps), credentials:'same-origin'} : {credentials:'same-origin'});
  const j = await r.json().catch(() => ({}));
  if(r.status === 401 && url !== '/api/connexion'){ montrerLogin(); throw new Error('Session expirée.'); }
  if(!r.ok) throw new Error(j.erreur || 'Erreur ' + r.status);
  return j;
}
function montrerLogin(){ $('#login').hidden = false; $('#app').hidden = true; $('#nav').hidden = true; }
function montrerApp(){ $('#login').hidden = true; $('#app').hidden = false; $('#nav').hidden = false; afficher(); }

$('#fl').addEventListener('submit', async e => {
  e.preventDefault(); $('#le').textContent = '';
  try{ const r = await api('/api/connexion', {jeton:$('#jt').value, mdp:$('#mp').value}); CSRF = r.csrf; $('#mp').value = ''; $('#jt').value = ''; montrerApp(); }
  catch(x){ $('#le').textContent = x.message; }
});
document.querySelectorAll('#nav button[data-v]').forEach(b => b.addEventListener('click', () => { VUE = b.dataset.v; HOP = null; document.querySelectorAll('#nav button').forEach(x => x.classList.toggle('on', x === b)); afficher(); }));
$('#out').addEventListener('click', async () => { try{ await api('/api/deconnexion', {}); }catch(e){} CSRF = ''; montrerLogin(); });

/* délégation des clics : data-a="action" */
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if(t) ACTIONS[t.dataset.a] && ACTIONS[t.dataset.a](t.dataset, t); });

async function afficher(){
  const a = $('#app'); a.innerHTML = '<div class="carte mute">Chargement…</div>';
  try{
    if(VUE === 'hop') return HOP ? vHopital(a) : vHopitaux(a);
    if(VUE === 'sauv') return vSauvegardes(a);
    if(VUE === 'err') return vErreurs(a);
    if(VUE === 'audit') return vAudit(a);
  }catch(e){ a.innerHTML = '<div class="carte err">' + esc(e.message) + '</div>'; }
}

async function vHopitaux(a){
  const r = await api('/api/hopitaux'), H = r.hopitaux;
  const n = s => H.filter(h => h.statut === s).length;
  a.innerHTML = (r.mode === 'simulation' ? '<div class="carte avert">Mode simulation : données de test, pas la base réelle.</div>' : '') +
    '<div class="kpis">' + [['Hôpitaux', H.length], ['Actifs', n('actif')], ['À valider', n('à valider') + n('en_attente')], ['Suspendus ou expirés', n('suspendu') + n('expiré')], ['Personnel suivi', r.total.personnel], ['Comptes', r.total.comptes]].map(k => '<div class="kpi"><b>' + k[1] + '</b><span>' + k[0] + '</span></div>').join('') + '</div>' +
    '<div class="carte"><h2>Hôpitaux clients</h2><table><tr><th>Établissement</th><th>Ville</th><th>Statut</th><th>Abonnement</th><th>Personnel</th><th>Comptes</th><th>Services</th><th>Lits</th><th>Dernière activité</th></tr>' +
    H.map(h => '<tr class="cl" data-a="ouvrir" data-id="' + esc(h.id) + '"><td><b>' + esc(h.nom) + '</b><br><span class="mute">' + esc(h.type || '') + '</span></td><td>' + esc(h.ville || '') + '</td><td>' + pill(h.statut) + '</td><td>' + esc(h.formule || '') + (h.fin ? '<br><span class="mute">jusqu\'au ' + esc(h.fin) + '</span>' : '') + '</td><td>' + h.dim.personnel + '</td><td>' + h.dim.comptesActifs + ' / ' + h.dim.comptes + '</td><td>' + h.dim.services + (h.dim.sousEffectif.length ? ' <span class="pill p-suspendu">' + h.dim.sousEffectif.length + ' sous-effectif</span>' : '') + '</td><td>' + h.dim.lits + '</td><td>' + date(h.maj) + '</td></tr>').join('') +
    '</table>' + (H.length ? '' : '<p class="mute">Aucun hôpital pour l\'instant.</p>') + '</div>';
}

async function vHopital(a){
  const h = await api('/api/hopital/' + encodeURIComponent(HOP)), e = h.ergi || {}, ab = e.abonnement || {};
  const onglets = [['resume', 'Résumé'], ['comptes', 'Comptes'], ['paiements', 'Paiements et abonnement'], ['dim', 'Dimensionnement'], ['services', 'Relancer un service'], ['logs', 'Logs et bugs'], ['sauv', 'Sauvegardes']];
  let c = '<div class="carte"><div class="row"><div><button class="btn sec sm" data-a="retour">← Tous les hôpitaux</button><h1 class="mt8">' + esc(h.nom) + ' ' + pill(h.statut) + '</h1><span class="mute">' + esc([h.etab.type, h.etab.ville, h.etab.adresse].filter(Boolean).join(' · ')) + '</span></div></div>' +
    '<div class="tabs">' + onglets.map(o => '<button data-a="onglet" data-o="' + o[0] + '" class="' + (ONGLET === o[0] ? 'on' : '') + '">' + o[1] + '</button>').join('') + '</div>';
  if(ONGLET === 'resume'){
    c += '<div class="grid2"><div><h2>Établissement</h2><table>' + [['Directeur général', h.etab.dg], ['Téléphone', h.etab.tel], ['E-mail', h.etab.email], ['Créé le', h.etab.cree], ['Dernière synchronisation', date(h.maj)], ['Taille des données', Math.round((h.taille || 0) / 1024) + ' Ko'], ['Documents annexes', h.annexes], ['Clé des QR codes', h.cleQR]].map(r => '<tr><td class="mute">' + r[0] + '</td><td>' + esc(r[1] || '—') + '</td></tr>').join('') + '</table></div>' +
      '<div><h2>Validation de l\'hôpital</h2><p>Statut : ' + pill(h.statut) + (e.motif ? '<br><span class="mute">Motif : ' + esc(e.motif) + '</span>' : '') + '</p>' +
      '<label>Motif (facultatif)<input id="motif" maxlength="300"></label><div class="row">' +
      '<button class="btn" data-a="statut" data-s="actif">Valider / réactiver</button><button class="btn or" data-a="statut" data-s="en_attente">Mettre en attente</button><button class="btn dan" data-a="statut" data-s="suspendu">Suspendre</button></div>' +
      '<p class="mute">Un hôpital suspendu voit un écran de blocage sur tous ses postes à la prochaine synchronisation.</p></div></div>';
  }
  if(ONGLET === 'comptes'){
    c += '<h2>Comptes de l\'hôpital (' + h.comptes.length + ')</h2><table><tr><th>Identifiant</th><th>Nom</th><th>Rôle</th><th>Service</th><th>État</th><th>Mot de passe</th><th>Actions</th></tr>' +
      h.comptes.map(x => '<tr><td class="mono">' + esc(x.login) + '</td><td>' + esc(x.nom) + '</td><td>' + esc(x.role) + '</td><td>' + esc(x.svc) + '</td><td>' + pill(x.actif ? 'actif' : 'suspendu') + '</td><td>' + esc(x.hachage) + '</td><td>' +
      (x.actif ? '<button class="btn sec sm" data-a="compte" data-l="' + esc(x.login) + '" data-x="desactiver">Désactiver</button>' : '<button class="btn sm" data-a="compte" data-l="' + esc(x.login) + '" data-x="activer">Activer</button>') +
      ' <button class="btn sec sm" data-a="compte" data-l="' + esc(x.login) + '" data-x="reinit-mdp">Nouveau mot de passe</button> <button class="btn sec sm" data-a="compte" data-l="' + esc(x.login) + '" data-x="debloquer">Débloquer</button></td></tr>').join('') + '</table><div id="secret"></div>';
  }
  if(ONGLET === 'paiements'){
    c += '<div class="grid2"><div><h2>Abonnement</h2><p>' + (ab.formule ? '<b>' + esc(ab.formule) + '</b> du ' + esc(ab.debut) + ' au <b>' + esc(ab.fin) + '</b>' + (ab.offert ? ' (offert)' : '') : 'Aucun abonnement enregistré.') + '</p>' +
      '<h2 class="mt16">Valider un paiement</h2><div class="row"><label>Formule<select id="pf"><option value="an1">Formule 1 an (10 798 800 FCFA)</option><option value="an2">Formule 2 ans (18 357 960 FCFA)</option><option value="essai">Essai 3 mois (800 000 FCFA)</option></select></label><label>Montant reçu (FCFA)<input id="pm" type="number" min="1"></label></div>' +
      '<div class="row"><label>Mode<select id="pmo"><option value="virement">Virement</option><option value="cheque">Chèque</option><option value="mobile_money">Mobile money</option><option value="especes">Espèces</option><option value="carte">Carte</option></select></label><label>Référence<input id="pr" maxlength="80"></label><button class="btn" data-a="paiement">Valider le paiement</button></div>' +
      '<h2 class="mt16">Offrir ou prolonger</h2><div class="row"><label>Offrir la formule<select id="of"><option value="essai">Essai 3 mois</option><option value="an1">1 an</option><option value="an2">2 ans</option></select></label><button class="btn or" data-a="offrir">Offrir</button></div>' +
      '<div class="row"><label>Prolonger de (mois)<input id="pl" type="number" min="1" max="36" value="1"></label><button class="btn sec" data-a="prolonger">Prolonger</button></div></div>' +
      '<div><h2>Historique des paiements</h2><table><tr><th>Date</th><th>Formule</th><th>Montant</th><th>Mode</th><th>Réf.</th></tr>' + (e.paiements || []).slice().reverse().map(p => '<tr><td>' + date(p.date) + '</td><td>' + esc(p.formule) + '</td><td>' + fcfa(p.montant) + (p.montant < p.attendu ? '<br><span class="pill p-en_attente">attendu ' + fcfa(p.attendu) + '</span>' : '') + '</td><td>' + esc(p.mode) + '</td><td>' + esc(p.reference) + '</td></tr>').join('') + '</table>' + ((e.paiements || []).length ? '' : '<p class="mute">Aucun paiement.</p>') + '</div></div>';
  }
  if(ONGLET === 'dim'){
    const d = h.dim, hist = (e.historique || []);
    c += '<div class="kpis">' + [['Personnel', d.personnel], ['Comptes actifs', d.comptesActifs + ' / ' + d.comptes], ['Services', d.services], ['Lits', d.lits], ['Visages enregistrés', d.visages + ' / ' + d.personnel], ['Badges', d.badges]].map(k => '<div class="kpi"><b>' + k[1] + '</b><span>' + k[0] + '</span></div>').join('') + '</div>' +
      '<div class="grid2"><div><h2>Effectif par service</h2><table><tr><th>Service</th><th>Effectif</th><th>Minimum</th></tr>' + d.parService.map(s => '<tr><td>' + esc(s.nom) + '</td><td>' + s.effectif + '</td><td>' + (s.minimum || '—') + (s.minimum && s.effectif < s.minimum ? ' ' + pill('sous-effectif') : '') + '</td></tr>').join('') + '</table></div>' +
      '<div><h2>Évolution mensuelle</h2><table><tr><th>Mois</th><th>Personnel</th><th>Comptes</th><th>Lits</th></tr>' + hist.slice().reverse().map(x => '<tr><td>' + esc(x.mois) + '</td><td>' + x.personnel + '</td><td>' + x.comptes + '</td><td>' + x.lits + '</td></tr>').join('') + '</table>' + (hist.length ? '' : '<p class="mute">Rempli à chaque sauvegarde nocturne.</p>') + '</div></div>';
  }
  if(ONGLET === 'services'){
    c += '<div class="grid2"><div><h2>Messagerie et données</h2><p class="mute">Demande à tous les postes de l\'hôpital de recharger VIGIE et de se resynchroniser (messagerie comprise).</p><button class="btn" data-a="service" data-s="messagerie">Relancer la messagerie</button> <button class="btn sec" data-a="service" data-s="recharger">Resynchroniser tous les postes</button>' +
      '<h2 class="mt16">QR codes des badges</h2><p class="mute">Nouvelle clé de signature : tous les badges actuels deviennent invalides et doivent être réimprimés.</p><button class="btn dan" data-a="service" data-s="qr">Renouveler la clé des QR codes</button></div>' +
      '<div><h2>Reconnaissance faciale</h2><p class="mute">Efface l\'empreinte du visage : la personne devra le réenregistrer à la borne.</p><div class="box"><table><tr><th>Personne</th><th>Fonction</th><th>Visage</th><th></th></tr>' +
      h.personnel.map(p => '<tr><td>' + esc(p.prenom + ' ' + p.nom) + '</td><td>' + esc(p.fonction || '') + '</td><td>' + (p.visage ? 'enregistré' : '—') + '</td><td>' + (p.visage ? '<button class="btn sec sm" data-a="visage" data-p="' + esc(p.id) + '">Réenregistrer</button>' : '') + '</td></tr>').join('') + '</table></div>' +
      '<p class="mute mt16">Comptes et mots de passe : onglet « Comptes ».</p></div></div>';
  }
  if(ONGLET === 'logs'){
    c += '<div class="grid2"><div><h2>Erreurs techniques (' + h.erreurs.length + ')</h2><div class="box"><table><tr><th>Date</th><th>Message</th><th>Poste</th></tr>' + h.erreurs.map(x => '<tr><td>' + date(x.t) + '</td><td class="mono">' + esc(x.msg) + (x.src ? '<br><span class="mute">' + esc(x.src) + '</span>' : '') + '</td><td>' + esc(x.login || '') + '<br><span class="mute">' + esc(x.version || '') + '</span></td></tr>').join('') + '</table></div></div>' +
      '<div><h2>Journal d\'activité</h2><div class="row"><label>Filtrer<input id="filtre" placeholder="connexion, échec, compte…"></label></div><div class="box" id="jbox">' + journalHTML(h.journal, '') + '</div></div></div>';
  }
  if(ONGLET === 'sauv'){
    c += '<h2>Sauvegardes de cet hôpital</h2><p class="mute">Copie automatique chaque nuit à 2 h sur le serveur ERGI (30 dernières gardées). Avant chaque restauration, une sauvegarde est faite.</p><table><tr><th>Date</th><th>Taille</th><th></th></tr>' +
      h.sauvegardes.map(s => '<tr><td>' + esc(s.date) + '</td><td>' + Math.round(s.fichiers[0].taille / 1024) + ' Ko</td><td><button class="btn dan sm" data-a="restaurer" data-d="' + esc(s.date) + '" data-n="' + esc(h.nom) + '">Restaurer</button></td></tr>').join('') + '</table>' + (h.sauvegardes.length ? '' : '<p class="mute">Aucune sauvegarde : lancez-en une depuis l\'onglet Sauvegardes.</p>');
  }
  a.innerHTML = c + '</div>';
  const f = $('#filtre'); if(f) f.addEventListener('input', () => { $('#jbox').innerHTML = journalHTML(h.journal, f.value); });
}
function journalHTML(L, f){ f = (f || '').toLowerCase(); return '<table>' + L.filter(j => !f || String(j.txt).toLowerCase().indexOf(f) > -1).map(j => '<tr><td class="nw">' + date(j.t) + '</td><td>' + esc(j.txt) + '</td></tr>').join('') + '</table>'; }

async function vSauvegardes(a){
  const L = await api('/api/sauvegardes');
  a.innerHTML = '<div class="carte"><div class="row"><div><h2>Sauvegardes de tous les hôpitaux</h2><span class="mute">Chaque nuit à 2 h, 30 dernières conservées sur le serveur ERGI.</span></div><button class="btn" data-a="sauvegarder">Sauvegarder maintenant</button></div>' +
    '<table class="mt16"><tr><th>Date</th><th>Hôpitaux</th><th>Taille</th></tr>' + L.map(s => '<tr><td>' + esc(s.date) + '</td><td>' + s.fichiers.length + '</td><td>' + Math.round(s.fichiers.reduce((x, f) => x + f.taille, 0) / 1024) + ' Ko</td></tr>').join('') + '</table></div>';
}
async function vErreurs(a){
  const L = await api('/api/erreurs');
  a.innerHTML = '<div class="carte"><h2>Erreurs techniques remontées par VIGIE (' + L.length + ')</h2><table><tr><th>Date</th><th>Hôpital</th><th>Message</th><th>Poste</th></tr>' + L.map(x => '<tr><td>' + date(x.t) + '</td><td>' + esc(x.hop) + '</td><td class="mono">' + esc(x.msg) + '<br><span class="mute">' + esc(x.src || '') + '</span></td><td>' + esc(x.login || '') + ' ' + esc(x.version || '') + '</td></tr>').join('') + '</table>' + (L.length ? '' : '<p class="mute">Aucune erreur.</p>') + '</div>';
}
async function vAudit(a){
  const L = await api('/api/audit');
  a.innerHTML = '<div class="carte"><h2>Journal de la console (300 dernières actions)</h2><table><tr><th>Date</th><th>Action</th><th>Détail</th></tr>' + L.map(x => '<tr><td>' + date(x.t) + '</td><td>' + esc(x.action) + '</td><td>' + esc(x.detail) + '</td></tr>').join('') + '</table></div>';
}

const ACTIONS = {
  ouvrir: d => { HOP = d.id; ONGLET = 'resume'; afficher(); },
  retour: () => { HOP = null; afficher(); },
  onglet: d => { ONGLET = d.o; afficher(); },
  statut: async d => { if(d.s === 'suspendu' && !confirm('Suspendre cet hôpital ? Tous ses postes seront bloqués.')) return; try{ await api('/api/hopital/' + HOP + '/statut', {statut:d.s, motif:($('#motif') || {}).value || ''}); toast('Statut enregistré.'); afficher(); }catch(e){ toast(e.message); } },
  compte: async d => {
    const msg = {'desactiver':'Désactiver ce compte ?', 'reinit-mdp':'Générer un nouveau mot de passe provisoire ? L\'ancien ne fonctionnera plus.'}[d.x];
    if(msg && !confirm(msg)) return;
    try{
      const r = await api('/api/hopital/' + HOP + '/compte', {login:d.l, action:d.x});
      if(r.mdp){ await afficher(); $('#secret').innerHTML = '<div class="carte"><h2>Mot de passe provisoire de « ' + esc(d.l) + ' »</h2><div class="secret">' + esc(r.mdp) + '</div><p class="mute">Affiché une seule fois. Transmettez-le à la personne par un canal sûr ; elle le changera à la connexion.</p></div>'; return; }
      toast(d.x === 'debloquer' ? 'Déblocage envoyé aux postes de l\'hôpital.' : 'Compte mis à jour.'); afficher();
    }catch(e){ toast(e.message); }
  },
  paiement: async () => { try{ await api('/api/hopital/' + HOP + '/paiement', {formule:$('#pf').value, montant:$('#pm').value, mode:$('#pmo').value, reference:$('#pr').value}); toast('Paiement validé, abonnement activé.'); afficher(); }catch(e){ toast(e.message); } },
  offrir: async () => { if(!confirm('Offrir cette formule sans paiement ?')) return; try{ await api('/api/hopital/' + HOP + '/abonnement', {formule:$('#of').value, offert:true}); toast('Formule offerte.'); afficher(); }catch(e){ toast(e.message); } },
  prolonger: async () => { try{ await api('/api/hopital/' + HOP + '/prolonger', {mois:$('#pl').value}); toast('Abonnement prolongé.'); afficher(); }catch(e){ toast(e.message); } },
  service: async d => { if(d.s === 'qr' && !confirm('Renouveler la clé ? Tous les badges devront être réimprimés.')) return; try{ await api('/api/hopital/' + HOP + '/service', {service:d.s}); toast('Demande envoyée.'); }catch(e){ toast(e.message); } },
  visage: async d => { if(!confirm('Effacer cette empreinte de visage ?')) return; try{ await api('/api/hopital/' + HOP + '/service', {service:'visage', pid:d.p}); toast('Visage à réenregistrer.'); afficher(); }catch(e){ toast(e.message); } },
  restaurer: async d => { const n = prompt('Restaurer la sauvegarde du ' + d.d + ' ? Les données actuelles seront remplacées.\nRecopiez le nom de l\'hôpital pour confirmer :'); if(n == null) return; try{ const r = await api('/api/hopital/' + HOP + '/restaurer', {date:d.d, confirmation:n}); toast('Restauré : ' + r.documents + ' documents.'); afficher(); }catch(e){ toast(e.message); } },
  sauvegarder: async () => { try{ const r = await api('/api/sauvegarde', {}); toast('Sauvegarde : ' + r.hopitaux + ' hôpital(aux).'); afficher(); }catch(e){ toast(e.message); } }
};

api('/api/session').then(r => { CSRF = r.csrf; montrerApp(); }).catch(() => montrerLogin());
