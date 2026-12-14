(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (14/12/2026) – TICKETS D'INTERVENTION (CONTRÔLE HYGIÈNE QUALITÉ)
     ERGI SYSTEMS NUMERIC
     Fichier AJOUTE (demande d'Eric du 14/12/2026) : chaque ligne de ce fichier est un ajout.
     Inspiré des gestionnaires de tickets connus (GLPI, Jira Service Management, Zendesk),
     en restant simple :
       1. Tout compte (un service, une personne) DEMANDE une intervention : quoi, où, quel
          métier (électricité, plomberie, froid, informatique, hygiène, autre), quelle priorité.
       2. Le ticket arrive dans la FILE DU MÉTIER (les comptes du Contrôle hygiène qualité de ce
          métier) et chez le DT. Un technicien le prend (« Je prends ») ou le DT l'attribue.
       3. Le technicien DÉMARRE l'intervention (compteur de temps), peut la mettre en PAUSE
          (attente d'une pièce…) et la reprendre, puis la TERMINE avec un compte rendu.
       4. Le DEMANDEUR (la personne ou son service) confirme : satisfait → ticket CLOS (note de
          1 à 5) ; pas satisfait → ticket ROUVERT et renvoyé au technicien.
     Compteurs : délai d'intervention (demande → début de l'intervention), temps de réalisation
     (temps passé « en cours », pauses déduites), durée totale (demande → résolution).
     Priorités et délais cibles : urgente 30 min / 4 h, haute 2 h / 24 h, normale 8 h / 3 jours,
     basse 24 h / 7 jours (début de l'intervention / résolution). Un ticket hors délai est « en retard ».
     Les tickets sont enregistrés avec l'hôpital (S.tickets), synchronisés entre les postes.
     SÉCURITÉ : chacun voit ses demandes et celles de son service ; un technicien voit la file
     de son métier ; le DT, l'administrateur et le DG voient tout (le DG en lecture). Seul le
     technicien attribué fait avancer l'intervention ; seul le demandeur (ou son service) clôt.
     ========================================================= */
  if(typeof ROLES === 'undefined' || typeof MENU === 'undefined') return;   // ROLES et MENU sont des const globales (pas sur window)
  var TK = window.TK = {};
  var METIERS = [
    {k:'elec', nom:'Électricité', role:'chq_elec'},
    {k:'plomb', nom:'Plomberie', role:'chq_plomb'},
    {k:'froid', nom:'Froid et climatisation', role:'chq_froid'},
    {k:'info', nom:'Informatique', role:'chq_info'},
    {k:'hyg', nom:'Hygiène et nettoyage', role:'chq_surface'},
    {k:'autre', nom:'Autre (maintenance générale)', role:'chq_autre'}
  ];
  var MIN = 60000, HEURE = 60 * MIN, JOUR = 24 * HEURE;
  var PRIO = {
    urgente:{nom:'Urgente', c:'#d63b3b', prise:30 * MIN, resol:4 * HEURE, niv:'urgent'},
    haute:{nom:'Haute', c:'#e07b00', prise:2 * HEURE, resol:JOUR, niv:'prio'},
    normale:{nom:'Normale', c:'#1f6fb2', prise:8 * HEURE, resol:3 * JOUR, niv:'normal'},
    basse:{nom:'Basse', c:'#6b7a89', prise:JOUR, resol:7 * JOUR, niv:'normal'}
  };
  var ETATS = {
    nouveau:{nom:'Nouveau', c:'#1f6fb2'}, attribue:{nom:'Attribué', c:'#6a4fb3'}, en_cours:{nom:'En cours', c:'#e07b00'},
    en_pause:{nom:'En pause', c:'#9a6b00'}, resolu:{nom:'Résolu : à confirmer', c:'#1f9d55'}, clos:{nom:'Clos', c:'#55606b'}, annule:{nom:'Annulé', c:'#9aa5b1'}
  };
  var OUVERTS = ['nouveau', 'attribue', 'en_cours', 'en_pause'];
  TK.METIERS = METIERS; TK.PRIO = PRIO; TK.ETATS = ETATS;
  var ST = {filtre:'', minuteur:null};

  function maint(){ return Date.now(); }
  function L(){ if(!S) return []; if(!Array.isArray(S.tickets)) S.tickets = []; return S.tickets; }
  function T(id){ return L().find(function(t){ return t.id === id; }); }
  function metier(k){ return METIERS.find(function(m){ return m.k === k; }) || METIERS[METIERS.length - 1]; }
  function compte(login){ return (S.comptes || []).find(function(c){ return c.login === login; }); }
  function actifs(f){ return (S.comptes || []).filter(function(c){ return c.actif !== false && f(c); }); }
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  function numero(){ var d = new Date(); return 'INT-' + String(d.getFullYear()).slice(2) + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + '-' + Math.random().toString(36).slice(2, 4).toUpperCase(); }
  function uid(){ return 'tk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function heure(t){ return t ? new Date(t).toLocaleString('fr-FR', {day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}) : ''; }
  function duree(ms){ ms = Math.max(0, ms || 0); var s = Math.floor(ms / 1000), j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return j ? j + ' j ' + h + ' h' : h ? h + ' h ' + p2(m) + ' min' : m + ' min ' + p2(x) + ' s'; }
  TK.duree = duree;
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Intervention : ' + t + ', par ' + (USER ? USER.nom : '')}); if(S.journal.length > 400) S.journal.length = 400; }
  function msg(logins, txt, niv){ logins = (logins || []).filter(function(l, i, a){ return l && USER && l !== USER.login && a.indexOf(l) === i; }); if(logins.length && window.VG && VG.envoyerAuto) try{ VG.envoyerAuto(logins, txt, niv || 'normal'); }catch(e){} }
  function hist(t, txt){ t.hist = t.hist || []; t.hist.push({t:maint(), par:USER.nom, login:USER.login, txt:txt}); }

  /* ---------------------------------------------------------------- rôles et droits */
  function role(){ return USER ? USER.role : ''; }
  function estDT(){ return role() === 'chq_dt'; }
  function estGest(){ return estDT() || role() === 'admin'; }   // pilotage : attribution, priorité, annulation
  function estLecteur(){ return role() === 'dg'; }   // direction : tout voir, en lecture
  function estChq(){ return role().indexOf('chq_') === 0; }
  function estTech(t){ return !!USER && metier(t.cat).role === role(); }
  function estAssigne(t){ return !!USER && !!t.assig && t.assig.login === USER.login; }
  function estDemandeur(t){ return !!USER && !!t.dem && (t.dem.login === USER.login || t.dem.role === role()); }   // la personne ou son service (même poste)
  function voit(t){ return !!USER && (estGest() || estLecteur() || estDemandeur(t) || estTech(t) || estAssigne(t)); }
  TK.voit = voit;
  function techniciens(cat){ var r = metier(cat).role; return actifs(function(c){ return c.role === r; }); }
  function dts(){ return actifs(function(c){ return c.role === 'chq_dt'; }); }
  function intervenants(){ return actifs(function(c){ return String(c.role).indexOf('chq_') === 0; }); }

  /* ---------------------------------------------------------------- compteurs */
  function tempsReal(t, a){ a = a || maint(); return (t.seg || []).reduce(function(s, x){ return s + ((x.t1 || (t.etat === 'en_cours' ? a : x.t0)) - x.t0); }, 0); }
  function delaiInterv(t, a){ return (t.tPrise || a || maint()) - t.cree; }
  function dureeTot(t, a){ return (t.tResolu || (t.etat === 'clos' || t.etat === 'annule' ? t.tClos : 0) || a || maint()) - t.cree; }
  function enRetard(t, a){
    a = a || maint(); var p = PRIO[t.prio] || PRIO.normale;
    if(OUVERTS.indexOf(t.etat) < 0) return false;
    if(!t.tPrise && a - t.cree > p.prise) return 'prise';
    if(a - t.cree > p.resol) return 'resol';
    return false;
  }
  TK.tempsReal = tempsReal; TK.delaiInterv = delaiInterv; TK.enRetard = enRetard;

  /* ---------------------------------------------------------------- styles */
  var css = document.createElement('style');
  css.textContent = '.tk-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:0 0 12px}.tk-k div{background:#fff;border:1px solid #dfe7ee;border-radius:10px;padding:10px 12px}.tk-k b{display:block;font-size:20px}.tk-k span{font-size:12px;color:#5b6b7a}' +
    '.tk-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.tk-tabs button{border:1px solid #cfd9e2;background:#fff;border-radius:999px;padding:6px 12px;cursor:pointer;font-size:13px}.tk-tabs button.on{background:#12304a;color:#fff;border-color:#12304a}' +
    '.tk-l{display:grid;grid-template-columns:1fr auto;gap:6px 12px;align-items:center;border:1px solid #dfe7ee;border-left:5px solid var(--p,#1f6fb2);border-radius:10px;padding:10px 12px;margin-bottom:8px;background:#fff;cursor:pointer}.tk-l:hover{background:#f6f9fc}' +
    '.tk-l small{color:#5b6b7a}.tk-chip{display:inline-block;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:600;color:#fff;background:var(--c,#1f6fb2);margin-right:4px}.tk-ret{color:#c0392b;font-weight:700;font-size:12px}' +
    '.tk-cpt{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}.tk-cpt div{background:#f2f6fa;border-radius:8px;padding:8px 10px}.tk-cpt b{display:block;font-size:17px}.tk-cpt span{font-size:12px;color:#5b6b7a}' +
    '.tk-h{font-size:13px;border-left:2px solid #dfe7ee;margin:6px 0 0 4px;padding-left:10px}.tk-h div{margin-bottom:4px}.tk-f label{display:block;font-size:13px;font-weight:600;margin-top:8px}.tk-f input,.tk-f select,.tk-f textarea{width:100%;margin-top:4px}' +
    '.tk-etoiles{display:flex;gap:6px;margin-top:6px}.tk-etoiles label{font-weight:400}';
  document.head.appendChild(css);
  function chip(txt, c){ return '<span class="tk-chip" style="--c:' + c + '">' + esc(txt) + '</span>'; }

  /* ---------------------------------------------------------------- 1. nouvelle demande */
  TK.nouveau = function(cat){
    if(!USER) return;
    modal('Demander une intervention', '<div class="tk-f">' +
      '<label>Objet de la demande<input id="tk_titre" maxlength="90" placeholder="Ex. : prise électrique qui chauffe, fuite sous le lavabo"></label>' +
      '<label>Lieu (service, salle, chambre)<input id="tk_lieu" maxlength="80" placeholder="Ex. : Urgences, salle de soins 2"></label>' +
      '<label>Métier concerné<select id="tk_cat">' + METIERS.map(function(m){ return '<option value="' + m.k + '"' + (m.k === cat ? ' selected' : '') + '>' + esc(m.nom) + '</option>'; }).join('') + '</select></label>' +
      '<label>Priorité<select id="tk_prio">' + Object.keys(PRIO).map(function(k){ var p = PRIO[k]; return '<option value="' + k + '"' + (k === 'normale' ? ' selected' : '') + '>' + p.nom + ' (début sous ' + duree(p.prise).replace(/ 00 s$| 0 s$/, '') + ', résolution sous ' + duree(p.resol).replace(/ 00 min$| 0 h$/, '') + ')</option>'; }).join('') + '</select></label>' +
      '<label>Description<textarea id="tk_desc" maxlength="1000" style="min-height:80px" placeholder="Ce que vous constatez, depuis quand, risques pour les patients…"></textarea></label>' +
      '<div id="tk_err" class="ca-du" style="margin-top:6px;font-size:13px"></div></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="TK.creer()">Envoyer la demande</button>');
    setTimeout(function(){ var i = document.getElementById('tk_titre'); if(i) i.focus(); }, 50);
  };
  TK.creer = function(o){
    if(!USER) return null;
    var g = function(id){ var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
    o = o || {titre:g('tk_titre'), lieu:g('tk_lieu'), cat:g('tk_cat'), prio:g('tk_prio'), desc:g('tk_desc')};
    var titre = String(o.titre || '').trim().slice(0, 90), lieu = String(o.lieu || '').trim().slice(0, 80);
    var er = document.getElementById('tk_err');
    if(titre.length < 3){ if(er) er.textContent = 'Indiquez l\'objet de la demande.'; else toast('Indiquez l\'objet de la demande.'); return null; }
    if(!lieu){ if(er) er.textContent = 'Indiquez le lieu de l\'intervention.'; else toast('Indiquez le lieu de l\'intervention.'); return null; }
    var t = {id:uid(), num:numero(), titre:titre, lieu:lieu, cat:metier(o.cat).k, prio:PRIO[o.prio] ? o.prio : 'normale', desc:String(o.desc || '').trim().slice(0, 1000), etat:'nouveau',
      dem:{login:USER.login, nom:USER.nom, role:USER.role}, cree:maint(), assig:null, seg:[], hist:[], com:[], reouv:0};
    hist(t, 'Demande créée (' + metier(t.cat).nom + ', priorité ' + PRIO[t.prio].nom.toLowerCase() + ')');
    L().unshift(t); if(S.tickets.length > 3000) S.tickets.length = 3000;
    journal('demande ' + t.num + ' : ' + t.titre + ' (' + t.lieu + ')');
    save(); closeM();
    msg(techniciens(t.cat).concat(dts()).map(function(c){ return c.login; }), 'Nouvelle demande d\'intervention ' + t.num + ' (' + metier(t.cat).nom + ', priorité ' + PRIO[t.prio].nom.toLowerCase() + ') : ' + t.titre + ' — ' + t.lieu + '. Page « Interventions ».', PRIO[t.prio].niv);
    toast('Demande envoyée : ' + t.num + '.');
    if(VIEW === 'tic') render();
    return t;
  };

  /* ---------------------------------------------------------------- 2. prise en charge, attribution */
  TK.prendre = function(id){
    var t = T(id); if(!t) return;
    if(!(estTech(t) || estDT()) || ['nouveau', 'attribue'].indexOf(t.etat) < 0 || (t.assig && t.assig.login !== USER.login && t.etat !== 'nouveau')) return toast('Vous ne pouvez pas prendre ce ticket.');   // SÉCURITÉ
    t.assig = {login:USER.login, nom:USER.nom}; t.tAssig = maint(); t.etat = 'attribue';
    hist(t, 'Pris par ' + USER.nom); journal(t.num + ' pris par ' + USER.nom);
    save(); msg([t.dem.login], 'Votre demande ' + t.num + ' (' + t.titre + ') est prise en charge par ' + USER.nom + '.');
    TK.ouvrir(id);
  };
  TK.attribuer = function(id, login){
    var t = T(id); if(!t) return;
    if(!estGest()) return toast('Seul le DT attribue les interventions.');   // SÉCURITÉ
    if(OUVERTS.indexOf(t.etat) < 0) return toast('Ce ticket n\'est plus ouvert.');
    login = login || (document.getElementById('tk_assig') || {}).value || '';
    var c = compte(login); if(!c || String(c.role).indexOf('chq_') !== 0 || c.actif === false) return toast('Choisissez un intervenant du Contrôle hygiène qualité.');   // SÉCURITÉ
    var ancien = t.assig ? t.assig.login : '';
    if(t.etat === 'en_cours'){ var s = (t.seg || [])[t.seg.length - 1]; if(s && !s.t1) s.t1 = maint(); t.etat = 'en_pause'; }   // changement d'intervenant : le compteur s'arrête
    t.assig = {login:c.login, nom:c.nom}; t.tAssig = maint(); if(t.etat === 'nouveau') t.etat = 'attribue';
    hist(t, 'Attribué à ' + c.nom + ' par ' + USER.nom); journal(t.num + ' attribué à ' + c.nom);
    save(); msg([c.login], 'Intervention ' + t.num + ' qui vous est attribuée (priorité ' + PRIO[t.prio].nom.toLowerCase() + ') : ' + t.titre + ' — ' + t.lieu + '.', PRIO[t.prio].niv);
    if(ancien && ancien !== c.login) msg([ancien], 'L\'intervention ' + t.num + ' a été attribuée à ' + c.nom + '.');
    TK.ouvrir(id);
  };
  TK.priorite = function(id, prio){
    var t = T(id); if(!t || !estGest() || !PRIO[prio] || OUVERTS.indexOf(t.etat) < 0) return;   // SÉCURITÉ
    t.prio = prio; hist(t, 'Priorité : ' + PRIO[prio].nom.toLowerCase()); save(); TK.ouvrir(id);
  };

  /* ---------------------------------------------------------------- 3. intervention : démarrer, pause, reprendre, terminer */
  TK.demarrer = function(id){
    var t = T(id); if(!t) return;
    if(!estAssigne(t) || ['attribue', 'en_pause'].indexOf(t.etat) < 0) return toast('Seul l\'intervenant attribué démarre l\'intervention.');   // SÉCURITÉ
    var a = maint(), reprise = t.etat === 'en_pause';
    t.seg = t.seg || []; t.seg.push({t0:a, t1:0, par:USER.nom}); t.etat = 'en_cours';
    if(!t.tPrise){ t.tPrise = a; }
    hist(t, reprise ? 'Intervention reprise' : 'Intervention démarrée (délai d\'intervention ' + duree(a - t.cree) + ')');
    journal(t.num + (reprise ? ' repris' : ' démarré'));
    save(); if(!reprise) msg([t.dem.login], 'Intervention ' + t.num + ' démarrée par ' + USER.nom + ' : ' + t.titre + '.');
    TK.ouvrir(id);
  };
  TK.pause = function(id){
    var t = T(id); if(!t) return;
    if(!estAssigne(t) || t.etat !== 'en_cours') return;   // SÉCURITÉ
    var m = String((document.getElementById('tk_pmotif') || {}).value || '').trim();
    if(!document.getElementById('tk_pmotif')){
      return modal('Mettre en pause', '<div class="tk-f"><label>Motif de la pause<select id="tk_pmotif"><option>Attente d\'une pièce</option><option>Attente d\'accès au local</option><option>Intervention extérieure nécessaire</option><option>Autre urgence</option><option>Fin de service</option></select></label></div>',
        '<button class="btn" onclick="TK.ouvrir(\'' + id + '\')">Retour</button><button class="btn pri" onclick="TK.pause(\'' + id + '\')">Mettre en pause</button>');
    }
    var s = t.seg[t.seg.length - 1]; if(s && !s.t1) s.t1 = maint();
    t.etat = 'en_pause'; hist(t, 'En pause : ' + m.slice(0, 80)); journal(t.num + ' en pause'); save(); TK.ouvrir(id);
  };
  TK.terminer = function(id){
    var t = T(id); if(!t) return;
    if(!estAssigne(t) || ['en_cours', 'en_pause'].indexOf(t.etat) < 0) return toast('Seul l\'intervenant attribué termine l\'intervention.');   // SÉCURITÉ
    var z = document.getElementById('tk_cr');
    if(!z){
      return modal('Terminer l\'intervention', '<div class="tk-f"><label>Compte rendu (obligatoire)<textarea id="tk_cr" maxlength="1000" style="min-height:90px" placeholder="Ce qui a été fait, pièces changées, conseils…"></textarea></label><div id="tk_err" class="ca-du" style="font-size:13px;margin-top:6px"></div></div><p class="mute" style="font-size:12px">Le demandeur confirme ensuite que tout est en ordre : il clôt le ticket ou le rouvre.</p>',
        '<button class="btn" onclick="TK.ouvrir(\'' + id + '\')">Retour</button><button class="btn pri" onclick="TK.terminer(\'' + id + '\')">Intervention terminée</button>');
    }
    var cr = String(z.value || '').trim();
    if(cr.length < 4){ var e = document.getElementById('tk_err'); if(e) e.textContent = 'Écrivez le compte rendu de l\'intervention.'; return; }
    var a = maint(), s = t.seg[t.seg.length - 1]; if(s && !s.t1) s.t1 = a;
    t.etat = 'resolu'; t.tResolu = a; t.cr = cr.slice(0, 1000);
    hist(t, 'Intervention terminée (réalisation ' + duree(tempsReal(t, a)) + ') : ' + t.cr);
    journal(t.num + ' terminé, réalisation ' + duree(tempsReal(t, a)));
    save(); msg([t.dem.login], 'Intervention ' + t.num + ' terminée par ' + USER.nom + ' : ' + t.titre + '. Compte rendu : ' + t.cr + '. Merci de confirmer sur la page « Interventions » (satisfait : clôture ; sinon : réouverture).', 'prio');
    TK.ouvrir(id);
  };

  /* ---------------------------------------------------------------- 4. le demandeur : clôture (satisfait) ou réouverture */
  TK.cloturer = function(id, note, com){
    var t = T(id); if(!t) return;
    if(!estDemandeur(t) || t.etat !== 'resolu') return toast('Seul le demandeur (ou son service) clôt le ticket, après l\'intervention.');   // SÉCURITÉ
    if(note === undefined){ var r = document.querySelector('input[name="tk_note"]:checked'); note = r ? +r.value : 0; com = String((document.getElementById('tk_scom') || {}).value || ''); }
    note = Math.max(0, Math.min(5, Math.round(+note || 0)));
    if(!note) return toast('Donnez une note de satisfaction (1 à 5).');
    t.etat = 'clos'; t.tClos = maint(); t.sat = {note:note, com:String(com || '').trim().slice(0, 300), par:USER.nom};
    hist(t, 'Clos par ' + USER.nom + ' : satisfaction ' + note + '/5' + (t.sat.com ? ' (' + t.sat.com + ')' : ''));
    journal(t.num + ' clos, satisfaction ' + note + '/5');
    save(); if(t.assig) msg([t.assig.login], 'Intervention ' + t.num + ' close par le demandeur : satisfaction ' + note + '/5.');
    TK.ouvrir(id);
  };
  TK.rouvrir = function(id, motif){
    var t = T(id); if(!t) return;
    if(!estDemandeur(t) || t.etat !== 'resolu') return;   // SÉCURITÉ
    if(motif === undefined) motif = String((document.getElementById('tk_scom') || {}).value || '').trim();
    if(String(motif).length < 4) return toast('Expliquez ce qui ne va pas (zone « Commentaire »).');
    t.etat = t.assig ? 'attribue' : 'nouveau'; t.reouv = (t.reouv || 0) + 1; t.tResolu = 0;   // 0 et non delete : un champ supprimé peut revenir par la fusion en ligne
    hist(t, 'Rouvert par ' + USER.nom + ' (pas satisfait) : ' + String(motif).slice(0, 300));
    journal(t.num + ' rouvert');
    save(); msg((t.assig ? [t.assig.login] : []).concat(dts().map(function(c){ return c.login; })), 'Intervention ' + t.num + ' ROUVERTE par le demandeur : ' + String(motif).slice(0, 300), 'prio');
    TK.ouvrir(id);
  };
  TK.annuler = function(id){
    var t = T(id); if(!t) return;
    var ok = (estDemandeur(t) && ['nouveau', 'attribue'].indexOf(t.etat) > -1) || (estGest() && OUVERTS.indexOf(t.etat) > -1);
    if(!ok) return toast('Ce ticket ne peut plus être annulé.');   // SÉCURITÉ
    var s = (t.seg || [])[(t.seg || []).length - 1]; if(s && !s.t1) s.t1 = maint();
    t.etat = 'annule'; t.tClos = maint(); hist(t, 'Annulé par ' + USER.nom); journal(t.num + ' annulé');
    save(); if(t.assig) msg([t.assig.login], 'Intervention ' + t.num + ' annulée par ' + USER.nom + '.');
    TK.ouvrir(id);
  };
  TK.commenter = function(id){
    var t = T(id), z = document.getElementById('tk_com'); if(!t || !z || !voit(t) || estLecteur()) return;
    var x = String(z.value || '').trim(); if(!x) return;
    t.com = t.com || []; t.com.push({t:maint(), par:USER.nom, login:USER.login, txt:x.slice(0, 600)});
    save();
    var dest = [t.dem.login].concat(t.assig ? [t.assig.login] : []);
    msg(dest, 'Commentaire sur l\'intervention ' + t.num + ' (' + USER.nom + ') : ' + x.slice(0, 300));
    TK.ouvrir(id);
  };

  /* ---------------------------------------------------------------- fiche d'un ticket */
  function compteurs(t){
    var a = maint();
    return '<div class="tk-cpt">' +
      '<div><span>Délai d\'intervention' + (t.tPrise ? '' : ' (en attente)') + '</span><b' + (t.tPrise ? '' : ' data-tk-t0="' + t.cree + '"') + '>' + duree(delaiInterv(t, a)) + '</b></div>' +
      '<div><span>Temps de réalisation</span><b' + (t.etat === 'en_cours' ? ' data-tk-t0="' + (t.seg[t.seg.length - 1].t0) + '" data-tk-base="' + (tempsReal(t, a) - (a - t.seg[t.seg.length - 1].t0)) + '"' : '') + '>' + duree(tempsReal(t, a)) + '</b></div>' +
      '<div><span>Durée totale</span><b' + (OUVERTS.indexOf(t.etat) > -1 ? ' data-tk-t0="' + t.cree + '"' : '') + '>' + duree(dureeTot(t, a)) + '</b></div>' +
      '<div><span>Délais cibles (' + PRIO[t.prio].nom.toLowerCase() + ')</span><b style="font-size:13px">début ' + duree(PRIO[t.prio].prise).replace(/ 00 s$| 0 s$/, '') + ' · fin ' + duree(PRIO[t.prio].resol).replace(/ 00 min$| 0 h$/, '') + '</b></div></div>';
  }
  TK.ouvrir = function(id){
    var t = T(id); if(!t) return closeM();
    if(!voit(t)) return toast('Ce ticket ne vous concerne pas.');   // SÉCURITÉ
    var m = metier(t.cat), r = enRetard(t), acts = '';
    var c = '<div><b style="font-size:16px">' + esc(t.titre) + '</b><div class="mute" style="font-size:13px">' + esc(t.num) + ' · ' + esc(t.lieu) + ' · ' + esc(m.nom) + '</div>' +
      '<div style="margin-top:6px">' + chip(ETATS[t.etat].nom, ETATS[t.etat].c) + chip('Priorité ' + PRIO[t.prio].nom.toLowerCase(), PRIO[t.prio].c) + (r ? ' <span class="tk-ret">En retard (' + (r === 'prise' ? 'début' : 'résolution') + ')</span>' : '') + (t.reouv ? ' <span class="mute" style="font-size:12px">rouvert ' + t.reouv + ' fois</span>' : '') + '</div>' +
      '<p style="font-size:13px;margin:8px 0">Demandé par <b>' + esc(t.dem.nom) + '</b> le ' + heure(t.cree) + ' · Intervenant : <b>' + (t.assig ? esc(t.assig.nom) : 'pas encore attribué') + '</b></p>' +
      (t.desc ? '<p style="font-size:14px;white-space:pre-wrap;margin:6px 0">' + esc(t.desc) + '</p>' : '') + compteurs(t) +
      (t.cr ? '<div class="pp-note" style="margin:6px 0"><b>Compte rendu :</b> ' + esc(t.cr) + '</div>' : '') +
      (t.sat ? '<div class="pp-note" style="margin:6px 0"><b>Satisfaction :</b> ' + t.sat.note + '/5' + (t.sat.com ? ' · ' + esc(t.sat.com) : '') + '</div>' : '') +
      '<details style="margin-top:8px"' + ((t.com || []).length ? ' open' : '') + '><summary style="cursor:pointer;font-size:13px">Historique et commentaires</summary><div class="tk-h">' +
      (t.hist || []).concat((t.com || []).map(function(x){ return {t:x.t, par:x.par, txt:'« ' + x.txt + ' »'}; })).sort(function(a, b){ return a.t - b.t; }).map(function(x){ return '<div><span class="mute">' + heure(x.t) + ' · ' + esc(x.par) + '</span><br>' + esc(x.txt) + '</div>'; }).join('') + '</div></details></div>';
    // actions selon le rôle et l'état
    if(OUVERTS.indexOf(t.etat) > -1){
      if((estTech(t) || estDT()) && (t.etat === 'nouveau' || (t.etat === 'attribue' && !t.assig))) acts += '<button class="btn pri" onclick="TK.prendre(\'' + t.id + '\')">Je prends</button>';
      if(estAssigne(t) && t.etat === 'attribue') acts += '<button class="btn pri" onclick="TK.demarrer(\'' + t.id + '\')">Démarrer l\'intervention</button>';
      if(estAssigne(t) && t.etat === 'en_pause') acts += '<button class="btn pri" onclick="TK.demarrer(\'' + t.id + '\')">Reprendre</button>';
      if(estAssigne(t) && t.etat === 'en_cours') acts += '<button class="btn" onclick="TK.pause(\'' + t.id + '\')">Pause</button>';
      if(estAssigne(t) && (t.etat === 'en_cours' || t.etat === 'en_pause')) acts += '<button class="btn pri" onclick="TK.terminer(\'' + t.id + '\')">Terminer</button>';
      if(estGest()){
        c += '<div class="pp-cfg" style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end;margin-top:10px"><label style="font-size:13px;font-weight:600">Attribuer à<select id="tk_assig">' + intervenants().map(function(x){ return '<option value="' + esc(x.login) + '"' + (t.assig && t.assig.login === x.login ? ' selected' : (!t.assig && x.role === m.role ? ' selected' : '')) + '>' + esc(x.nom) + ' · ' + esc((window.ROLE_COURT && ROLE_COURT[x.role]) || x.role) + '</option>'; }).join('') + '</select></label><button class="btn" onclick="TK.attribuer(\'' + t.id + '\')">Attribuer</button>' +
          '<label style="font-size:13px;font-weight:600">Priorité<select onchange="TK.priorite(\'' + t.id + '\',this.value)">' + Object.keys(PRIO).map(function(k){ return '<option value="' + k + '"' + (k === t.prio ? ' selected' : '') + '>' + PRIO[k].nom + '</option>'; }).join('') + '</select></label><span></span></div>';
      }
      if((estDemandeur(t) && ['nouveau', 'attribue'].indexOf(t.etat) > -1) || estGest()) acts += '<button class="btn dan" onclick="TK.annuler(\'' + t.id + '\')">Annuler la demande</button>';
    }
    if(t.etat === 'resolu' && estDemandeur(t)){
      c += '<div class="card" style="margin-top:10px;padding:10px"><b>L\'intervention vous satisfait-elle ?</b><div class="tk-etoiles">' + [1, 2, 3, 4, 5].map(function(n){ return '<label><input type="radio" name="tk_note" value="' + n + '"' + (n === 5 ? ' checked' : '') + '> ' + n + '</label>'; }).join('') + '<span class="mute" style="font-size:12px">(5 = très satisfait)</span></div>' +
        '<label style="display:block;font-size:13px;font-weight:600;margin-top:6px">Commentaire (obligatoire pour rouvrir)<textarea id="tk_scom" maxlength="300" style="width:100%;margin-top:4px"></textarea></label></div>';
      acts += '<button class="btn pri" onclick="TK.cloturer(\'' + t.id + '\')">Satisfait : clôturer</button><button class="btn dan" onclick="TK.rouvrir(\'' + t.id + '\')">Pas satisfait : rouvrir</button>';
    }
    if(!estLecteur() && t.etat !== 'annule') c += '<div class="row" style="gap:6px;margin-top:10px"><input id="tk_com" maxlength="600" placeholder="Ajouter un commentaire…" style="flex:1"><button class="btn sm" onclick="TK.commenter(\'' + t.id + '\')">Commenter</button></div>';
    modal('Intervention ' + esc(t.num), c + (acts ? '<div class="pp-acts">' + acts + '</div>' : ''), '<button class="btn pri" onclick="closeM()">Fermer</button>');
    demarrerMinuteur();
  };
  function demarrerMinuteur(){
    if(ST.minuteur) return;
    ST.minuteur = setInterval(function(){
      var z = document.querySelectorAll('[data-tk-t0]'); if(!z.length && VIEW !== 'tic'){ clearInterval(ST.minuteur); ST.minuteur = null; return; }
      var a = maint(); Array.prototype.forEach.call(z, function(e){ e.textContent = duree((+e.getAttribute('data-tk-base') || 0) + a - (+e.getAttribute('data-tk-t0'))); });
    }, 1000);
  }

  /* ---------------------------------------------------------------- page « Interventions » */
  function visibles(){ return L().filter(voit); }
  function onglets(){
    var o = [['mes', 'Mes demandes']];
    if(estChq() && !estDT()) o.unshift(['file', 'Ma file (' + metier((METIERS.find(function(m){ return m.role === role(); }) || {}).k).nom + ')']);
    if(estChq()) o.splice(1, 0, ['moi', 'Attribuées à moi']);
    if(estGest() || estLecteur()) o.unshift(['tous', 'Tous les tickets']);
    o.push(['clos', 'Clos et annulés']);
    return o;
  }
  function filtrer(f){
    var V = visibles();
    if(f === 'clos') return V.filter(function(t){ return t.etat === 'clos' || t.etat === 'annule'; });
    V = V.filter(function(t){ return t.etat !== 'clos' && t.etat !== 'annule'; });
    if(f === 'mes') return V.filter(estDemandeur);
    if(f === 'moi') return V.filter(estAssigne);
    if(f === 'file') return V.filter(estTech);
    return V;
  }
  TK.filtrer = filtrer;
  function ordre(a, b){ var po = ['urgente', 'haute', 'normale', 'basse'], ea = OUVERTS.indexOf(a.etat) > -1 ? 0 : 1, eb = OUVERTS.indexOf(b.etat) > -1 ? 0 : 1; return ea - eb || (!!enRetard(b) - !!enRetard(a)) || po.indexOf(a.prio) - po.indexOf(b.prio) || b.cree - a.cree; }
  function ligne(t){
    var r = enRetard(t), a = maint();
    return '<div class="tk-l" style="--p:' + PRIO[t.prio].c + '" onclick="TK.ouvrir(\'' + t.id + '\')" role="button" tabindex="0"><div><b>' + esc(t.titre) + '</b> ' + (r ? '<span class="tk-ret">En retard</span>' : '') + '<br><small>' + esc(t.num) + ' · ' + esc(t.lieu) + ' · ' + esc(metier(t.cat).nom) + ' · demandé par ' + esc(t.dem.nom) + ' le ' + heure(t.cree) + (t.assig ? ' · intervenant : ' + esc(t.assig.nom) : '') + '</small></div>' +
      '<div style="text-align:right">' + chip(ETATS[t.etat].nom, ETATS[t.etat].c) + chip(PRIO[t.prio].nom, PRIO[t.prio].c) + '<br><small>' + (t.etat === 'en_cours' ? 'en cours : <b data-tk-t0="' + t.seg[t.seg.length - 1].t0 + '" data-tk-base="' + (tempsReal(t, a) - (a - t.seg[t.seg.length - 1].t0)) + '">' + duree(tempsReal(t, a)) + '</b>' : t.tPrise ? 'réalisation ' + duree(tempsReal(t, a)) : 'attente ' + duree(a - t.cree)) + '</small></div></div>';
  }
  function kpis(V){
    var a = maint(), ouv = V.filter(function(t){ return OUVERTS.indexOf(t.etat) > -1; }), pris = V.filter(function(t){ return t.tPrise; }), fin = V.filter(function(t){ return t.tResolu; }), sat = V.filter(function(t){ return t.sat; });
    var moy = function(L, f){ return L.length ? L.reduce(function(s, t){ return s + f(t); }, 0) / L.length : 0; };
    return '<div class="tk-k"><div><span>Ouverts</span><b>' + ouv.length + '</b></div><div><span>En cours</span><b>' + V.filter(function(t){ return t.etat === 'en_cours'; }).length + '</b></div>' +
      '<div><span>En retard</span><b style="color:' + (V.filter(function(t){ return enRetard(t, a); }).length ? '#c0392b' : 'inherit') + '">' + V.filter(function(t){ return enRetard(t, a); }).length + '</b></div>' +
      '<div><span>Terminés, à confirmer</span><b>' + V.filter(function(t){ return t.etat === 'resolu'; }).length + '</b></div>' +
      '<div><span>Délai d\'intervention moyen</span><b>' + (pris.length ? duree(moy(pris, function(t){ return t.tPrise - t.cree; })) : '—') + '</b></div>' +
      '<div><span>Temps de réalisation moyen</span><b>' + (fin.length ? duree(moy(fin, function(t){ return tempsReal(t, a); })) : '—') + '</b></div>' +
      '<div><span>Satisfaction moyenne</span><b>' + (sat.length ? (Math.round(moy(sat, function(t){ return t.sat.note; }) * 10) / 10).toString().replace('.', ',') + ' / 5' : '—') + '</b></div></div>';
  }
  TK.vue = function(f){ ST.filtre = f; render(); };
  function vTickets(){
    var o = onglets(); if(!o.some(function(x){ return x[0] === ST.filtre; })) ST.filtre = o[0][0];
    var V = filtrer(ST.filtre).sort(ordre), tous = visibles();
    $('#view').innerHTML =
      '<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px"><p class="mute" style="margin:0;max-width:720px;font-size:14px">' + (estChq() ? 'Les demandes d\'intervention de tous les services arrivent ici. Prenez un ticket, démarrez l\'intervention (le temps est compté), terminez-la avec un compte rendu : le demandeur confirme et clôt le ticket.' : 'Signalez une panne ou un besoin (électricité, plomberie, froid, informatique, hygiène…). Le Contrôle hygiène qualité intervient ; vous clôturez le ticket quand tout est en ordre.') + '</p>' +
      (estLecteur() ? '' : '<button class="btn pri" onclick="TK.nouveau()">+ Demander une intervention</button>') + '</div>' +
      kpis(estGest() || estLecteur() || estChq() ? tous.filter(function(t){ return estGest() || estLecteur() || estDT() || estTech(t) || estAssigne(t); }) : tous.filter(estDemandeur)) +
      '<div class="tk-tabs">' + o.map(function(x){ return '<button class="' + (x[0] === ST.filtre ? 'on' : '') + '" onclick="TK.vue(\'' + x[0] + '\')">' + esc(x[1]) + ' (' + filtrer(x[0]).length + ')</button>'; }).join('') + '</div>' +
      (V.length ? V.slice(0, 300).map(ligne).join('') : '<div class="card"><p class="mute" style="margin:0">Aucun ticket ici.</p></div>');
    demarrerMinuteur();
  }

  /* ---------------------------------------------------------------- menu « Interventions » pour tous les comptes */
  MENU.push(['tic', 'Interventions']);
  ICON.tic = '<path d="M22.7 19 13.6 9.9c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z"/>';
  function ajouterMenu(){
    Object.keys(ROLES).forEach(function(r){
      var m = ROLES[r] && ROLES[r].menu; if(!m || m.indexOf('tic') > -1) return;
      if(String(r).indexOf('chq_') === 0) m.unshift('tic');   // Contrôle hygiène qualité : la page de travail est « Interventions »
      else m.push('tic');   // les autres comptes : demander une intervention et suivre leurs demandes
    });
  }
  ajouterMenu();
  TK.ajouterMenu = ajouterMenu;
  var render0 = window.render;
  window.render = function(){
    if(USER && ROLES[USER.role] && ROLES[USER.role].menu.indexOf('tic') < 0) ajouterMenu();   // rôle créé plus tard
    if(USER && VIEW === 'tic'){
      if(!ROLES[USER.role] || ROLES[USER.role].menu.indexOf('tic') < 0){ VIEW = ROLES[USER.role] ? ROLES[USER.role].menu[0] : 'dash'; return render0.apply(this, arguments); }   // SÉCURITÉ
      VIEW = 'msg';   // cadre de la page (menu, titre) : la messagerie est ouverte à tous les comptes
      try{ render0.apply(this, arguments); }catch(e){} finally { VIEW = 'tic'; }
      try{ nav(); }catch(e){}
      var ti = document.getElementById('title'); if(ti && ti.firstChild) ti.firstChild.textContent = 'Interventions';
      try{ vTickets(); }catch(e){ if(window.console) console.error(e); }
      return;
    }
    return render0.apply(this, arguments);
  };
})();
