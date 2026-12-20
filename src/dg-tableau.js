/* AJOUTE 1.1 SIH (20/12/2026, demande d'Eric) : TABLEAU DE BORD DE LA DIRECTION GÉNÉRALE
   Indicateurs décisionnels immédiatement exploitables, en haut de l'accueil du DG.
   Chaque valeur se calcule à partir des informations saisies par les services, au fur et à mesure
   (temps réel) : elle est recalculée toutes les 5 secondes et à chaque retour sur l'accueil.
     Patients        : patients enregistrés, consultations du jour, patients en attente, durée moyenne d'attente (mn)
     Hospitalisation : patients hospitalisés, lits disponibles, taux d'occupation
     Personnel       : personnel présent, personnel absent (pointage du jour)
     Finances        : recettes journalières, factures impayées
   Sources (lecture seule, rien n'est écrit) :
     - parcours patient du jour (PP.I.ST.pts : étapes, arrivée t0, prise en charge pc, lit) ;
     - lits déclarés par les services (PP.I.nbLits) ;
     - pointage du personnel (statut() de la base) ;
     - reçus de caisse et factures des venues (CA.recus, CA.encaisseRecu, CA.resteVenue, EN.D).
   Module ajouté par src/build.py après accueil-sih.js. Aucune donnée médicale ni nominative affichée. */
(function(){
  'use strict';
  if(typeof window === 'undefined') return;   // AJOUTE 1.1 : navigateur seulement
  var DGT = window.DGT = {version:'1.1'};   // AJOUTE 1.1 : fonctions publiques (tests)

  /* ---------- outils ---------- */
  function estDG(){ return !!(typeof USER !== 'undefined' && USER && USER.role === 'dg'); }   // AJOUTE 1.1 : réservé au directeur général
  function jour(ms){ var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }   // AJOUTE 1.1 : AAAA-MM-JJ
  function fcfa(n){ return Math.round(n || 0).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ') + ' FCFA'; }   // AJOUTE 1.1 : montant lisible
  function pl(n, s, p){ return n > 1 ? (p || s + 's') : s; }   // AJOUTE 1.1 : pluriel
  function typeSalle(id){ try{ return PP.I.typeDe(id); }catch(e){ return id; } }   // AJOUTE 1.1 : type de salle (consult, examen, hospit…)
  function patients(){ try{ var P = PP.I.ST.pts || {}; return Object.keys(P).map(function(k){ return P[k]; }).filter(Boolean); }catch(e){ return []; } }   // AJOUTE 1.1 : patients du parcours

  /* ---------- calcul des indicateurs ---------- */
  DGT.calculer = function(maintenant){
    var t = maintenant || Date.now(), j = jour(t), L = patients(), r = {};   // AJOUTE 1.1
    // Patients
    var duJour = L.filter(function(p){ return p.jour === j; });   // AJOUTE 1.1 : patients arrivés aujourd'hui
    r.enregistres = duJour.length;   // AJOUTE 1.1 : patients enregistrés aujourd'hui
    r.sortis = duJour.filter(function(p){ return p.fin; }).length;   // AJOUTE 1.1 : dont parcours terminé
    var consult = 0, consultAtt = 0, attente = 0, durees = [];   // AJOUTE 1.1
    L.forEach(function(p){
      var E = p.etapes || [];   // AJOUTE 1.1 : étapes du parcours {s, t0, pc, t1}
      E.forEach(function(e, i){
        if(!e || !e.t0) return;   // AJOUTE 1.1
        var cour = i === E.length - 1 && !p.fin;   // AJOUTE 1.1 : étape où se trouve le patient
        if(typeSalle(e.s) === 'consult' && jour(e.t0) === j){ if(e.pc) consult++; else if(cour) consultAtt++; }   // AJOUTE 1.1 : consultations commencées aujourd'hui
        if(e.s === 'accueil' || typeSalle(e.s) === 'hospit') return;   // AJOUTE 1.1 : ni l'accueil (instantané) ni le séjour en lit ne sont de l'attente
        if(e.pc && e.pc > e.t0 && jour(e.pc) === j) durees.push(e.pc - e.t0);   // AJOUTE 1.1 : attente terminée aujourd'hui (arrivée -> prise en charge)
        else if(!e.pc && cour){ attente++; durees.push(Math.max(0, t - e.t0)); }   // AJOUTE 1.1 : patient qui attend en ce moment
      });
    });
    r.consultations = consult; r.consultAttente = consultAtt;   // AJOUTE 1.1
    r.enAttente = attente;   // AJOUTE 1.1 : patients pas encore pris en charge dans leur salle
    r.attenteMn = durees.length ? Math.round(durees.reduce(function(a, x){ return a + x; }, 0) / durees.length / 60000) : null;   // AJOUTE 1.1 : durée moyenne d'attente en minutes (null : pas encore de donnée)
    // Hospitalisation
    r.hospitalises = L.filter(function(p){ return !p.fin && (p.lit || typeSalle(p.sal) === 'hospit'); }).length;   // AJOUTE 1.1 : patients en lit ou en attente de lit
    var b = {tot:0, occ:0, libres:0}; try{ b = PP.I.nbLits(); }catch(e){}   // AJOUTE 1.1 : lits déclarés par les services (hors service exclus)
    r.litsTotal = b.tot; r.litsLibres = b.libres; r.litsOccupes = b.occ;   // AJOUTE 1.1
    r.occupation = b.tot ? Math.round(b.occ / b.tot * 100) : null;   // AJOUTE 1.1 : taux d'occupation (%)
    // Personnel (pointage du jour)
    var pres = 0, abs = 0, just = 0, ret = 0;   // AJOUTE 1.1
    try{ (S.personnel || []).filter(function(p){ return p.serviceId; }).forEach(function(p){ var k = statut(p).k; if(['ok', 'retard', 'sup', 'alerte'].indexOf(k) > -1){ pres++; if(k === 'retard') ret++; } else if(k === 'absent'){ abs++; } else if(k === 'justifie'){ abs++; just++; } }); }catch(e){}   // AJOUTE 1.1 : présents = en poste (à l'heure, en retard, heures sup, à relever)
    r.presents = pres; r.retards = ret; r.absents = abs; r.justifies = just;   // AJOUTE 1.1
    // Finances
    var R = []; try{ R = CA.recus(); }catch(e){}   // AJOUTE 1.1 : reçus de caisse
    r.recettes = R.filter(function(x){ return jour(x.t) === j; }).reduce(function(a, x){ var m = 0; try{ m = CA.encaisseRecu(x); }catch(e){ m = x.total || 0; } return a + (+m || 0); }, 0);   // AJOUTE 1.1 : argent encaissé aujourd'hui (comme « Caisse et recettes »)
    var nI = 0, mI = 0, nS = 0;   // AJOUTE 1.1
    try{ var D = EN.D(); Object.keys(D).forEach(function(k){ (D[k].venues || []).forEach(function(v){ var x = CA.resteVenue(v); if(x > 0){ nI++; mI += x; if(v.fin) nS++; } }); }); }catch(e){}   // AJOUTE 1.1 : factures avec un reste à payer
    r.impayees = nI; r.impayeesMt = mI; r.impayeesSortis = nS;   // AJOUTE 1.1
    r.t = t;   // AJOUTE 1.1 : heure du calcul
    return r;
  };

  /* ---------- affichage ---------- */
  // niveau : '' normal, 'w' à surveiller (orange), 'a' alerte (rouge), 'v' vide (aucune donnée encore)
  function tuile(id, val, lib, sous, niv, clic){   // AJOUTE 1.1 : une tuile d'indicateur
    return '<div class="dgt-k ' + (niv || '') + '" data-k="' + id + '"' + (clic ? ' role="button" tabindex="0" onclick="' + clic + '"' : '') + '><span class="dgt-l">' + lib + '</span><b id="dgt_' + id + '">' + val + '</b><small>' + sous + '</small></div>';   // AJOUTE 1.1
  }
  function niveau(x, w, a){ return x === null ? 'v' : (x >= a ? 'a' : (x >= w ? 'w' : '')); }   // AJOUTE 1.1 : seuils
  DGT.html = function(r){
    r = r || DGT.calculer();   // AJOUTE 1.1
    var h = new Date(r.t).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit', second:'2-digit'});   // AJOUTE 1.1
    var g = function(titre, tuiles){ return '<div class="dgt-g"><h3>' + titre + '</h3><div class="dgt-row">' + tuiles + '</div></div>'; };   // AJOUTE 1.1 : un groupe d'indicateurs
    return '<section class="card dgtb" id="dgtb" aria-live="polite">' +
      '<div class="dgt-h"><div><h2>Tableau de bord de la direction générale</h2><p class="mute">Indicateurs du jour, mis à jour automatiquement à mesure que les services renseignent le parcours, les lits, le pointage et la caisse.</p></div>' +
      '<span class="dgt-live"><i></i>Temps réel · <span id="dgt_heure">' + h + '</span></span></div>' +
      g('Patients',
        tuile('enr', r.enregistres, 'Patients enregistrés', r.enregistres ? 'dont ' + r.sortis + ' ' + pl(r.sortis, 'sorti') : 'aucun aujourd\'hui', r.enregistres ? '' : 'v', "go('parc')") +
        tuile('con', r.consultations, 'Consultations du jour', r.consultAttente + ' en attente du médecin', r.consultations || r.consultAttente ? '' : 'v', "go('parc')") +
        tuile('att', r.enAttente, 'Patients en attente', 'pas encore pris en charge', niveau(r.enAttente, 5, 10), "go('parc')") +
        tuile('dur', r.attenteMn === null ? '—' : r.attenteMn + ' mn', 'Durée moyenne d\'attente', r.attenteMn === null ? 'en attente de données' : 'arrivée → prise en charge', niveau(r.attenteMn, 30, 60), "go('parc')")) +
      g('Hospitalisation',
        tuile('hos', r.hospitalises, 'Patients hospitalisés', r.hospitalises ? 'en lit ou en attente de lit' : 'aucun en ce moment', r.hospitalises ? '' : 'v', "go('parc')") +
        tuile('lib', r.litsTotal ? r.litsLibres : '—', 'Lits disponibles', r.litsTotal ? 'sur ' + r.litsTotal + ' ' + pl(r.litsTotal, 'lit') + ' en service' : 'aucun lit déclaré', r.litsTotal ? (r.litsLibres === 0 ? 'a' : (r.litsLibres <= 2 ? 'w' : '')) : 'v', "go('parc')") +
        tuile('occ', r.occupation === null ? '—' : r.occupation + ' %', 'Taux d\'occupation', r.occupation === null ? 'aucun lit déclaré' : r.litsOccupes + ' ' + pl(r.litsOccupes, 'lit occupé', 'lits occupés'), niveau(r.occupation, 85, 95), "go('parc')")) +
      g('Personnel',
        tuile('pre', r.presents, 'Personnel présent', r.retards ? 'dont ' + r.retards + ' en retard' : 'pointage du jour', r.presents || r.absents ? '' : 'v', "DGT.voirPersonnel()") +
        tuile('abs', r.absents, 'Personnel absent', r.justifies ? 'dont ' + r.justifies + ' ' + pl(r.justifies, 'justifiée', 'justifiées') : (r.absents ? 'non justifiées' : 'aucune absence'), r.absents - r.justifies > 0 ? 'w' : '', "DGT.voirPersonnel()")) +
      g('Finances',
        tuile('rec', fcfa(r.recettes), 'Recettes journalières', 'encaissé aujourd\'hui', r.recettes ? '' : 'v', "go('fin')") +
        tuile('imp', r.impayees, 'Factures impayées', r.impayees ? fcfa(r.impayeesMt) + ' à recouvrer' + (r.impayeesSortis ? ', dont ' + r.impayeesSortis + ' après sortie' : '') : 'aucune', r.impayeesSortis ? 'a' : (r.impayees ? 'w' : ''), "go('fin')")) +
      '</section>';
  };
  DGT.voirPersonnel = function(){ var a = document.querySelector('#view .grid.k4'); if(a && a.scrollIntoView) a.scrollIntoView({behavior:'smooth', block:'start'}); };   // AJOUTE 1.1 : descend au tableau du personnel (même page)

  /* ---------- insertion dans l'accueil du DG et mise à jour en direct ---------- */
  var SIG = '';   // AJOUTE 1.1 : dernière valeur affichée (on ne redessine que si une valeur change)
  function signature(r){ var o = {}; Object.keys(r).forEach(function(k){ if(k !== 't') o[k] = r[k]; }); return JSON.stringify(o); }   // AJOUTE 1.1
  function placer(){
    if(!estDG() || typeof VIEW === 'undefined' || VIEW !== 'dash' || (typeof DASHV !== 'undefined' && DASHV === 'plan')) return;   // AJOUTE 1.1 : accueil du DG seulement
    var v = document.getElementById('view'); if(!v) return;   // AJOUTE 1.1
    try{ PP.I.preparer(); }catch(e){}   // AJOUTE 1.1 : charge le parcours du jour s'il ne l'est pas encore
    var r = DGT.calculer(), z = document.getElementById('dgtb');   // AJOUTE 1.1
    if(!z){   // AJOUTE 1.1 : première fois : sous la bannière, avant le reste de l'accueil
      var ban = document.getElementById('ban');   // AJOUTE 1.1
      if(ban) ban.insertAdjacentHTML('afterend', DGT.html(r)); else v.insertAdjacentHTML('afterbegin', DGT.html(r));   // AJOUTE 1.1
      SIG = signature(r); return;   // AJOUTE 1.1
    }
    var s = signature(r);   // AJOUTE 1.1
    if(s !== SIG){ z.outerHTML = DGT.html(r); SIG = s; }   // AJOUTE 1.1 : une valeur a changé : tableau redessiné
    else { var hh = document.getElementById('dgt_heure'); if(hh) hh.textContent = new Date(r.t).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit', second:'2-digit'}); }   // AJOUTE 1.1 : sinon seule l'heure avance
  }
  DGT.placer = placer;   // AJOUTE 1.1 : tests
  var vDashDG0 = window.vDash;   // AJOUTE 1.1 : accueil d'origine (base + parcours patient)
  window.vDash = function(){
    var r = vDashDG0.apply(this, arguments);   // AJOUTE 1.1
    try{ placer(); }catch(e){}   // AJOUTE 1.1
    return r;   // AJOUTE 1.1
  };
  setInterval(function(){ try{ placer(); }catch(e){} }, 5000);   // AJOUTE 1.1 : temps réel (les données des autres postes arrivent par la synchronisation)
})();
