/* AJOUTE 1.0 SIH (20/12/2026) : fichier nouveau, assemble par build.py (js21) */
(function(){
  'use strict';
  /* =========================================================
     VIGIE – nouvelle page d'accueil (20/12/2026)
     - En-tête : logo + « Système d'Information Hospitalier (SIH) »,
       slogan « Système intégré de gestion hospitalière »
     - 10 écrans image + texte, dans l'ordre demandé
     Le module remplace l'affichage de la présentation sans toucher au reste :
     l'ancienne présentation est d'abord construite (pop-up d'accueil, etc.),
     puis son contenu est remplacé.
     ========================================================= */
  try{
    /* Photos ajoutées par ce module (base64 JPEG). Vide = photo existante utilisée. */
    var NOUV = window.SIH_PHOTOS || {};

    var ECRANS = [
      {img:1, ph:'p01', k:"Présentation globale du SIH", t:"Tout l'hôpital, sur une seule plateforme",
       p:"Patients, soins, laboratoire, lits, facturation, personnel, maintenance et direction : tous les services de l'hôpital partagent les mêmes informations, en temps réel."},
      {img:8, ph:'p08', k:"Parcours du patient", t:"Chaque patient suivi, de l'accueil à la sortie",
       p:"Enrôlement, bracelet, admission, consultation, examens, hospitalisation, pharmacie, sortie : chaque étape est horodatée et les temps d'attente trop longs passent en alerte."},
      {img:5, ph:'dpi', k:"Dossier patient informatisé", t:"Le dossier médical, complet et partagé",
       p:"Paramètres, antécédents, consultations, notes dictées, traitements et historique : les soignants autorisés retrouvent tout le dossier du patient, au même endroit."},
      {img:3, ph:'p03', k:"Consultations et prescriptions", t:"Du rendez-vous à l'ordonnance",
       p:"Plannings et rendez-vous des consultations, ordonnance pré-remplie et imprimable, transmise à la pharmacie qui la chiffre directement."},
      {img:6, ph:'p06', k:"Laboratoire et imagerie médicale", t:"Examens demandés, résultats rattachés au dossier",
       p:"Le médecin demande les analyses et les examens d'imagerie ; les résultats reviennent dans le dossier du patient, sans papier perdu."},
      {img:10, ph:'p10', k:"Hospitalisation et gestion des lits", t:"Les lits libres de chaque service, en un coup d'œil",
       p:"Urgences, maternité, médecine : chaque service déclare ses lits, le major confirme, la direction suit le taux d'occupation en temps réel."},
      {img:11, ph:'fact', k:"Facturation et recouvrement", t:"Chaque acte facturé, chaque paiement suivi",
       p:"Les services ajoutent leurs actes à la facture, la caisse encaisse, la DAF suit les recettes et les restes à payer, venue par venue."},
      {img:7, ph:'p07', k:"Ressources humaines et paie", t:"Présence pointée, paie calculée",
       p:"Pointage par reconnaissance faciale et badge, retards, absences, congés ; bulletins calculés avec CNSS, CNAMGS et IRPP, prêts à imprimer."},
      {img:4, ph:'maint', k:"Moyens techniques et maintenance", t:"Équipements suivis, interventions tracées",
       p:"Tickets d'intervention, contrôle hygiène et qualité, transport des patients par ambulanciers et brancardiers : chaque demande est suivie jusqu'à sa clôture."},
      {img:2, ph:'p02', k:"Pilotage de la direction générale", t:"Les indicateurs de l'hôpital sous les yeux de la direction",
       p:"Rapports d'activité, tableaux de bord, recettes, occupation des lits et effectifs : la direction générale pilote la performance, service par service."}
    ];

    var I = 0, T = null, DUREE = 6000;
    function src(e){
      if(NOUV[e.ph]) return 'data:image/jpeg;base64,' + NOUV[e.ph];
      return (typeof IMG === 'function') ? IMG(e.img) : '';
    }
    function n2(k){ return (k < 9 ? '0' : '') + (k + 1); }

    function page(){
      var e = ECRANS[I];
      return '<div class="landing sih">' +
        '<header class="sih-top">' + logoVigie(56) +
          '<div class="sih-id"><b>Système d\'Information Hospitalier (SIH)</b><small>Système intégré de gestion hospitalière</small><span class="sih-desc">Une plateforme unique pour le suivi des patients, la coordination des soins, la gestion des ressources humaines et le pilotage de la performance hospitalière.</span></div>' +
          '<span class="sp"></span>' +
          '<button class="btn" onclick="vLogin()">Se connecter</button><button class="btn pri" onclick="vCreer()">Créer mon hôpital</button>' +
        '</header>' +
        '<main class="sih-main">' +
          '<section class="sih-slide" key="' + I + '">' +
            '<figure class="sih-fig"><img src="' + src(e) + '" alt="' + e.k + '"><figcaption>' + n2(I) + ' / ' + ECRANS.length + '</figcaption></figure>' +
            '<div class="sih-txt"><span class="lkick">' + n2(I) + ' · ' + e.k + '</span><h1>' + e.t + '</h1><p>' + e.p + '</p>' +
              '<div class="row sih-cta"><button class="btn pri big" onclick="vCreer()">Créer mon hôpital</button><button class="btn big ghost" onclick="vLogin()">J\'ai déjà mon hôpital</button></div>' +
              '<div class="sih-nav"><button onclick="SIH.aller(-1)" aria-label="Écran précédent">‹</button><span class="sih-bar"><i style="animation-duration:' + DUREE + 'ms"></i></span><button onclick="SIH.aller(1)" aria-label="Écran suivant">›</button></div>' +
            '</div>' +
          '</section>' +
          '<nav class="sih-tabs" aria-label="Écrans de la présentation">' +
            ECRANS.map(function(x, k){ return '<button class="' + (k === I ? 'on' : '') + '" onclick="SIH.voir(' + k + ')"><em>' + n2(k) + '</em>' + x.k + '</button>'; }).join('') +
          '</nav>' +
        '</main>' +
        '<div class="copy sih-copy">SIH · © 2026 ERGI SYSTEMS NUMERIC – Tous droits réservés · <a class="lien-legal" href="mentions-legales.html" target="_blank" rel="noopener">Mentions légales</a></div>' +
      '</div>';
    }
    function afficher(){
      var l = document.getElementById('login');
      if(!l) return;
      var y = (l.querySelector('.sih') || {}).scrollTop || 0;
      l.innerHTML = page();
      var s = l.querySelector('.sih'); if(s) s.scrollTop = y;
      var b = l.querySelector('.sih-tabs .on'); if(b && b.scrollIntoView && window.innerWidth < 900){ try{ b.scrollIntoView({block:'nearest', inline:'center'}); }catch(err){} }
      clearInterval(T);
      T = setInterval(function(){ if(!document.querySelector('.landing.sih')){ clearInterval(T); return; } SIH.aller(1); }, DUREE);
    }
    var SIH = window.SIH = {
      voir: function(k){ I = (k + ECRANS.length) % ECRANS.length; afficher(); },
      aller: function(d){ SIH.voir(I + d); },
      ecrans: ECRANS
    };

    var prec = window.vLanding;
    window.vLanding = function(){
      var r;
      try{ r = prec.apply(this, arguments); }catch(err){}
      try{ clearInterval(SLIDE_T); }catch(err){}
      try{ if(typeof SLIDE !== 'undefined' && SLIDE === 0) I = 0; }catch(err){}
      afficher();
      return r;
    };
    if(document.querySelector('.landing')) window.vLanding();
  }catch(e){ if(window.console) console.error(e); }
})();
