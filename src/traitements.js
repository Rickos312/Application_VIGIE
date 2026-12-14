(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (cahier des charges §3.2, 14/12/2026) – SUIVI DES TRAITEMENTS ET HISTORIQUE DU PATIENT
     ERGI SYSTEMS NUMERIC
     Fichier AJOUTE (demande d'Eric du 14/12/2026) : chaque ligne de ce fichier est un ajout.
     1. SUIVI DES TRAITEMENTS : à partir des ordonnances de la venue, l'infirmier (ou le médecin
        du patient) note chaque prise : « Donné » (heure, nom) ou « Non donné » avec un motif
        (refus du patient, médicament indisponible…). Dernière prise et nombre de prises par
        médicament ; tout est dans le dossier de la venue (v.adm) et dans le journal.
     2. HISTORIQUE COMPLET DU PATIENT (médecin du patient) : toutes les venues, du plus récent
        au plus ancien : arrivée, déplacements entre services (mutations), paramètres,
        consultations et diagnostics, examens demandés et résultats, ordonnances, traitements
        donnés, sortie. Imprimable. Chaque ouverture est tracée dans le dossier (d.acces).
     SÉCURITÉ : mêmes droits que le dossier médical (DM.droits) : suivi des traitements pour les
     soignants du patient (droit « params »), historique pour son médecin (droit « tout »).
     Données : v.adm = [{id, oid, li, m, t, etat (donne, non), motif, par, login, role}] (fusion par id).
     ========================================================= */
  if(!window.PP || !PP.I || !PP.H || !window.EN || !window.DM) return;
  var I = PP.I, H = PP.H, TT = window.TT = {};
  var MOTIFS = ['Refus du patient', 'Patient absent du lit', 'Médicament indisponible', 'Patient à jeun (examen)', 'Effet indésirable', 'Autre'];

  function D(){ return EN.D(); }
  function venue(did, vid){ var d = D()[did]; return d ? (d.venues || []).find(function(v){ return v.id === vid; }) || null : null; }
  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function dateH(t){ return t ? new Date(t).toLocaleDateString('fr-FR') + ' ' + I.heure(t) : ''; }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t + ', par ' + (USER ? USER.nom : '')}); }
  function ligne(o, li){ return (o.lignes || [])[li] || null; }
  function libLigne(l){ return esc(l.m) + (l.poso ? ' — ' + esc(l.poso) : '') + (l.duree ? ' — ' + esc(l.duree) : ''); }
  function tracer(did, quoi){   // même trace que le dossier médical : une par personne, par action et par heure
    var d = D()[did]; if(!d || !USER) return;
    d.acces = d.acces || []; var t = Date.now(), der = d.acces.find(function(a){ return a.login === USER.login && a.quoi === quoi; });
    if(der && t - der.t < 3600000) return;
    d.acces.unshift({id:'a' + uid(), t:t, login:USER.login, nom:USER.nom, role:USER.role, quoi:quoi}); if(d.acces.length > 100) d.acces.length = 100;
    save();
  }

  /* =========================================================
     1. SUIVI DES TRAITEMENTS
     ========================================================= */
  TT.suivi = function(did, vid){
    var d = D()[did], v = venue(did, vid); if(!d || !v) return;
    if(!DM.droits(did, vid).params) return toast('Le suivi des traitements est réservé aux soignants du patient.');   // SÉCURITÉ
    tracer(did, 'traitements');
    var ords = v.ords || [], adm = v.adm || [];
    var corps = ords.length ? ords.map(function(o){
      return '<div class="dm-b"><b>Ordonnance n° ' + esc(o.n) + '</b> · ' + dateH(o.t) + ' · ' + esc(o.medNom) + o.lignes.map(function(l, li){
        var A = adm.filter(function(a){ return a.oid === o.id && a.li === li; }), dn = A.filter(function(a){ return a.etat === 'donne'; }), der = A[A.length - 1];
        return '<div class="dm-it" style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center"><div>' + libLigne(l) + '<br><span class="mute" style="font-size:12px">' + dn.length + ' prise(s) donnée(s)' + (der ? ' · dernière action : ' + (der.etat === 'donne' ? 'donné' : 'non donné (' + esc(der.motif) + ')') + ' le ' + dateH(der.t) + ' par ' + esc(der.par) : '') + '</span></div>' +
          '<div style="white-space:nowrap"><button class="btn sm pri" onclick="TT.donner(\'' + did + '\',\'' + vid + '\',\'' + o.id + '\',' + li + ',\'donne\')">Donné</button> <button class="btn sm" onclick="TT.nonDonne(\'' + did + '\',\'' + vid + '\',\'' + o.id + '\',' + li + ')">Non donné</button></div></div>';
      }).join('') + '</div>';
    }).join('') : '<p class="mute">Pas d\'ordonnance pour cette venue : le médecin la rédige dans le dossier médical.</p>';
    var hist = adm.slice().reverse().slice(0, 80).map(function(a){ return '<tr><td>' + dateH(a.t) + '</td><td>' + esc(a.m) + '</td><td>' + (a.etat === 'donne' ? '<span class="ca-ok">Donné</span>' : '<span class="ca-du">Non donné</span> : ' + esc(a.motif)) + '</td><td>' + esc(a.par) + '</td></tr>'; }).join('');
    modal('Suivi des traitements · ' + esc(EN.idLisible(did)), '<div class="dm-s" style="margin-bottom:8px">' + (d.atcd && d.atcd.all ? '<div class="dm-alb">Allergies : ' + esc(d.atcd.all) + '</div>' : '<span class="mute">Allergies : non renseignées</span>') + '</div>' + corps +
      '<h3 style="font-size:14px;margin:12px 0 4px">Prises notées</h3>' + (hist ? '<div style="overflow-x:auto"><table class="ca-f"><tr><th>Heure</th><th>Médicament</th><th>Action</th><th>Par</th></tr>' + hist + '</table></div>' : '<p class="mute">Aucune prise notée.</p>'),
      '<button class="btn pri" onclick="closeM()">Fermer</button>');
  };
  TT.nonDonne = function(did, vid, oid, li){
    var v = venue(did, vid), o = v && (v.ords || []).find(function(x){ return x.id === oid; }), l = o && ligne(o, li); if(!l) return;
    modal('Traitement non donné', '<p style="margin-top:0">' + libLigne(l) + '</p><div class="tk-f"><label>Motif<select id="tt_motif">' + MOTIFS.map(function(m){ return '<option>' + m + '</option>'; }).join('') + '</select></label><label>Précision (facultatif)<input id="tt_com" maxlength="150"></label></div>',
      '<button class="btn" onclick="TT.suivi(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="TT.donner(\'' + did + '\',\'' + vid + '\',\'' + oid + '\',' + li + ',\'non\')">Enregistrer</button>');
  };
  TT.donner = function(did, vid, oid, li, etat, motif){
    var v = venue(did, vid); if(!v) return null;
    if(!DM.droits(did, vid).params) { toast('Réservé aux soignants du patient.'); return null; }   // SÉCURITÉ
    var o = (v.ords || []).find(function(x){ return x.id === oid; }), l = o && ligne(o, +li); if(!l) return null;
    etat = etat === 'non' ? 'non' : 'donne';
    if(etat === 'non'){
      if(motif === undefined){ var s = document.getElementById('tt_motif'), c = document.getElementById('tt_com'); motif = (s ? s.value : '') + (c && c.value.trim() ? ' : ' + c.value.trim() : ''); }
      motif = String(motif || '').trim(); if(motif.length < 3){ toast('Indiquez le motif.'); return null; }
    }
    var a = {id:'ad' + uid(), oid:oid, li:+li, m:String(l.m).slice(0, 80), t:Date.now(), etat:etat, motif:etat === 'non' ? motif.slice(0, 200) : '', par:USER.nom, login:USER.login, role:USER.role};
    v.adm = v.adm || []; v.adm.push(a); if(v.adm.length > 2000) v.adm.splice(0, v.adm.length - 2000);
    journal('Traitement ' + (etat === 'donne' ? 'donné' : 'non donné (' + a.motif + ')') + ' : ' + a.m + ' pour ' + EN.idLisible(did));
    save(); var p = EN.ppDuDossier(did); if(p) I.ecrire(p);
    toast(etat === 'donne' ? 'Prise notée : ' + a.m + '.' : 'Noté : non donné.');
    TT.suivi(did, vid);
    return a;
  };

  /* =========================================================
     2. HISTORIQUE COMPLET DU PATIENT
     ========================================================= */
  function evenements(d){
    var E = [];
    (d.venues || []).forEach(function(v){
      var add = function(t, quoi, txt){ if(t) E.push({t:t, v:v.id, quoi:quoi, txt:txt}); };
      add(v.debut, 'Arrivée', 'Venue n° ' + esc(v.num) + ' · ' + esc(v.medNom) + ' (' + esc(v.spec) + ')');
      (v.trajet || []).forEach(function(e, i){ if(i) add(e.t0, 'Déplacement', 'Envoyé en ' + esc(e.nom) + (e.ar ? ' · arrivé à ' + I.heure(e.ar) : '') + (e.pc ? ' · pris en charge à ' + I.heure(e.pc) + (e.par ? ' par ' + esc(e.par) : '') : '')); });
      (v.transports || []).forEach(function(x){ add(x.t1, 'Transport', esc(x.mode) + ' · ' + esc(x.nom) + ' · trajet ' + I.duree(x.dur)); });
      (v.params || []).forEach(function(m){ add(m.t, 'Paramètres', (DM.resumeParams ? DM.resumeParams(m) : '') + ' · ' + esc(m.par)); });
      (v.cs || []).forEach(function(c){ add(c.t, 'Consultation', esc(c.medNom) + (c.motif ? ' · motif : ' + esc(c.motif) : '') + (c.diag ? '<br>Diagnostic : ' + esc(c.diag) + (c.cim ? ' (' + esc(c.cim) + ')' : '') : '') + (c.cat ? '<br>Conduite à tenir : ' + esc(c.cat) : '')); });
      (v.dem || []).forEach(function(x){ add(x.t, 'Examen demandé', esc(I.nomSalle(x.svc)) + ' : ' + esc((x.ex || []).join(', ')) + ' · ' + esc(x.par)); });
      (v.res || []).forEach(function(r){ add(r.t, 'Résultat', esc(r.svcNom) + ' : ' + esc((r.ex || []).map(function(k){ return k + (r.vals && r.vals[k] ? ' = ' + r.vals[k] : ''); }).join(', ')) + (r.cr ? '<br>' + esc(r.cr) : '') + ' · ' + esc(r.par)); });
      (v.ords || []).forEach(function(o){ add(o.t, 'Ordonnance', 'N° ' + esc(o.n) + ' · ' + esc(o.medNom) + '<br>' + o.lignes.map(libLigne).join('<br>')); });
      (v.adm || []).forEach(function(a){ add(a.t, 'Traitement', esc(a.m) + ' : ' + (a.etat === 'donne' ? 'donné' : 'non donné (' + esc(a.motif) + ')') + ' · ' + esc(a.par)); });
      if(v.fin) add(v.fin, 'Sortie', v.issue === 'hospit' ? 'Sortie après hospitalisation' : v.issue === 'externe' ? 'Sortie (examen à l\'extérieur)' : 'Sortie');
    });
    return E.sort(function(a, b){ return b.t - a.t; });
  }
  TT.evenements = function(did){ var d = D()[did]; return d ? evenements(d) : []; };
  TT.historique = function(did, vid){
    var d = D()[did]; if(!d) return;
    if(!DM.droits(did, vid).tout) return toast('L\'historique complet est réservé au médecin du patient.');   // SÉCURITÉ
    tracer(did, 'historique');
    var E = evenements(d), a = d.atcd || {};
    var atcd = [['med', 'Antécédents médicaux'], ['chir', 'Antécédents chirurgicaux'], ['gyn', 'Gynéco-obstétricaux'], ['fam', 'Antécédents familiaux'], ['all', 'Allergies'], ['ttt', 'Traitements au long cours']].filter(function(x){ return a[x[0]]; }).map(function(x){ return '<div><b>' + x[1] + ' :</b> ' + esc(a[x[0]]) + '</div>'; }).join('');
    var nh = (d.venues || []).filter(function(v){ return (v.trajet || []).some(function(e){ return e.s === 'hospit'; }); }).length;
    var h = '<div id="tt_hist"><div class="dm-s"><b>' + esc(EN.nomComplet(d)) + '</b> · ' + esc(EN.idLisible(did)) + '<br><span class="mute">' + (d.venues || []).length + ' venue(s) · ' + (d.venues || []).reduce(function(s, v){ return s + (v.cs || []).length; }, 0) + ' consultation(s) · ' + nh + ' hospitalisation(s)</span>' + (atcd ? '<div style="margin-top:6px">' + atcd + '</div>' : '') + '</div>' +
      '<table class="ca-f" style="margin-top:8px;width:100%"><tr><th style="width:120px">Date</th><th style="width:120px">Événement</th><th>Détail</th></tr>' + (E.map(function(e){ return '<tr><td>' + dateH(e.t) + '</td><td><b>' + e.quoi + '</b></td><td>' + e.txt + '</td></tr>'; }).join('') || '<tr><td colspan="3" class="mute">Rien pour l\'instant.</td></tr>') + '</table></div>';
    modal('Historique complet du patient', h, '<button class="btn" onclick="EN.imprimer(document.getElementById(\'tt_hist\').outerHTML)">Imprimer</button><button class="btn" onclick="DM.consult(\'' + did + '\',\'' + vid + '\')">Retour au dossier médical</button><button class="btn pri" onclick="closeM()">Fermer</button>');
    var m = document.getElementById('modal'); if(m) m.classList.add('dm-l');
  };

  /* ---------------------------------------------------------------- accès depuis le dossier médical et la fiche du patient */
  var consult0 = DM.consult;
  DM.consult = function(did, vid){
    var r = consult0.apply(this, arguments);
    var f = document.querySelector('#modal button[onclick^="DM.fermer"]');
    if(f && DM.droits(did, vid).tout) f.insertAdjacentHTML('beforebegin', '<button class="btn" onclick="TT.historique(\'' + did + '\',\'' + vid + '\')">Historique complet</button><button class="btn" onclick="TT.suivi(\'' + did + '\',\'' + vid + '\')">Suivi des traitements</button>');
    return r;
  };
  var ouvrir0 = H.ouvrirExtra;
  H.ouvrirExtra = function(p, agir){
    var r = ouvrir0 ? ouvrir0(p, agir) || {} : {}, av = '', v = EN.venueDe(p);
    if(v && p.dossier && !p.fin){
      var dr = DM.droits(p.dossier, v.id);
      if(dr.params && !dr.tout && (v.ords || []).length) av += '<button class="btn" onclick="TT.suivi(\'' + p.dossier + '\',\'' + v.id + '\')">Suivi des traitements</button>';   // infirmier, hospitalisation (le médecin passe par le dossier médical)
    }
    return {corps:r.corps || '', acts:r.acts || '', avant:(r.avant || '') + av};
  };
})();
