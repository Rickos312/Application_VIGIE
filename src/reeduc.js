(function(){   // AJOUTE 1.0 (demande d'Eric du 20/12/2026) : module isolé (une seule variable globale : window.KP)
  'use strict';
  /* =========================================================
     VIGIE 1.0 (20/12/2026) – KINÉSITHÉRAPEUTE ET PSYCHOLOGUE DANS LE PARCOURS DU PATIENT
     ERGI SYSTEMS NUMERIC
     1. PARCOURS : deux salles, « Kinésithérapie » (x:kine) et « Psychologie » (x:psy) (pp.js).
        Kiné : sur prescription du médecin (zone, nombre de séances). Psychologue : orienté par
        le médecin ou envoyé directement par l'enrôlement. Les actes sont facturés comme les
        examens (caisse.js) : deux tarifs (sans / avec CNAMGS), CNAMGS à 80 %, complémentaire,
        module Facturation et rapports d'activité.
     2. LECTURE (seule, tracée) : identité, âge, allergies, antécédents, motif et diagnostic du
        médecin, derniers paramètres, prescription ; kiné : comptes rendus d'imagerie ;
        psychologue : traitements en cours (dernière ordonnance).
     3. DOSSIER DE KINÉSITHÉRAPIE : bilan initial (douleur 0-10, mobilité, force 0-5, marche,
        objectifs, plan de traitement) → envoyé au médecin ; fiches de séance (n° X / N,
        techniques, douleur avant / après) ; bilan de fin → envoyé au médecin.
     4. DOSSIER PSYCHOLOGIQUE : entretien initial (motif, demandeur, contexte, sommeil, appétit,
        humeur, PHQ-9, GAD-7), RISQUE SUICIDAIRE obligatoire (élevé : alerte urgente au médecin),
        séances (NOTES LUES PAR LE PSYCHOLOGUE SEUL), synthèse envoyée au médecin.
     5. MENUS : « Kinésithérapie » (kinésithérapeute) et « Psychologie » (psychologue) : patients
        suivis, séance au lit d'un patient hospitalisé (facturée) ; « Kinésithérapie et
        psychologie » (DG, DAF) : activité et recettes, sans contenu clinique.
     RENDU AU MÉDECIN : bilans et synthèses arrivent dans « Résultats reçus » du médecin
     prescripteur (v.res, comme les résultats du laboratoire) avec un message automatique.
     HIÉRARCHIE : Direction des soins (major / chef de service) puis DG ; argent : caisse, DAF.
     DONNÉES : dossier du patient D()[did].kine = {bilans:[], seances:[], fins:[]} et
     D()[did].psy = {entretiens:[], seances:[], syntheses:[]} (éléments à identifiant unique).
     ========================================================= */
  var VERSION = '1.0';
  if(!window.PP || !PP.I || !PP.H || !window.EN) return;   // parcours patient et enrôlement nécessaires
  var I = PP.I, H = PP.H;
  var KP = window.KP = {version:VERSION};
  var SAL = {kine:'x:kine', psy:'x:psy'};
  var NOM = {kine:'Kinésithérapie', psy:'Psychologie'};
  var EVA = ['0 (aucune)', '1', '2', '3', '4', '5 (moyenne)', '6', '7', '8', '9', '10 (insupportable)'];
  var MARCHE = ['Autonome', 'Autonome avec aide technique (canne, béquilles, déambulateur)', 'Avec l\'aide d\'une personne', 'Fauteuil roulant', 'Alité'];
  var TECH_K = ['Massage', 'Mobilisation articulaire', 'Renforcement musculaire', 'Rééducation à la marche', 'Kinésithérapie respiratoire', 'Électrothérapie / antalgie', 'Étirements', 'Travail de l\'équilibre', 'Exercices à domicile enseignés'];
  var FREQ = ['1 séance par semaine', '2 séances par semaine', '3 séances par semaine', '1 séance par jour'];
  var FIN_K = ['Objectifs atteints', 'Objectifs partiellement atteints', 'Objectifs non atteints', 'Arrêt à la demande du patient', 'Arrêt sur avis médical'];
  var DEM_P = ['Le patient lui-même', 'Le médecin', 'La famille', 'L\'école ou l\'employeur', 'Autre'];
  var SOM = ['Normal', 'Difficultés d\'endormissement', 'Réveils nocturnes', 'Insomnie sévère', 'Hypersomnie'];
  var APP = ['Normal', 'Diminué', 'Augmenté'];
  var HUM = ['Stable', 'Triste', 'Anxieuse', 'Irritable', 'Exaltée', 'Variable'];
  var RISQUE = {faible:'Faible', moyen:'Moyen', eleve:'Élevé'};
  var LIT = false;   // la séance en cours de saisie est une séance au lit

  /* ---------------------------------------------------------------- outils */
  function D(){ return EN.D(); }
  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function maint(){ return Date.now(); }
  function role(){ return USER ? USER.role : ''; }
  function dep(){ return role() === 'kine' ? 'kine' : role() === 'psy' ? 'psy' : ''; }   // service du compte connecté
  function compte(login){ return (S.comptes || []).find(function(c){ return c.login === login; }); }
  function comptesRole(f){ return (S.comptes || []).filter(function(c){ return c.actif !== false && f(c); }).map(function(c){ return c.login; }); }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t + ', par ' + (USER ? USER.nom : '')}); }
  function msg(logins, txt, niv){ logins = (logins || []).filter(function(l, i, a){ return l && (!USER || l !== USER.login) && a.indexOf(l) === i; }); try{ if(window.VG && VG.envoyerAuto && logins.length) VG.envoyerAuto(logins, txt, niv || 'normal'); }catch(e){} }
  function val(id){ var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
  function coche(name){ return Array.prototype.map.call(document.querySelectorAll('input[name="' + name + '"]:checked'), function(x){ return x.value; }); }
  function nl(t){ return esc(t || '').replace(/\n/g, '<br>'); }
  function dateH(t){ return t ? new Date(t).toLocaleDateString('fr-FR') + ' ' + I.heure(t) : ''; }
  function idL(did){ return EN.idLisible(did); }
  function age(naiss){ if(!naiss) return ''; var d = new Date(naiss + 'T00:00:00'), n = new Date(), a = n.getFullYear() - d.getFullYear(); if(n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; }
  function opts(L, sel){ return L.map(function(x){ return '<option' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join(''); }
  function cases(name, L, sel){ return '<div class="kp-chk">' + L.map(function(x){ return '<label><input type="checkbox" name="' + name + '" value="' + esc(x) + '"' + ((sel || []).indexOf(x) > -1 ? ' checked' : '') + '> ' + esc(x) + '</label>'; }).join('') + '</div>'; }
  function arg(){ return Array.prototype.map.call(arguments, function(x){ return '\'' + String(x == null ? '' : x).replace(/[^A-Za-z0-9_:\-]/g, '') + '\''; }).join(','); }   // arguments d'un onclick (identifiants seulement)
  function suivi(d, k){   // dossier de kiné ou de psychologie du patient
    var s = d[k] = d[k] || {};
    (k === 'kine' ? ['bilans', 'seances', 'fins'] : ['entretiens', 'seances', 'syntheses']).forEach(function(x){ if(!Array.isArray(s[x])) s[x] = []; });
    return s;
  }
  function aSuivi(d, k){ var s = d && d[k]; return !!s && ((s.bilans || s.entretiens || []).length + (s.seances || []).length > 0); }
  function patient(did){ return EN.ppDuDossier(did); }
  function venueCourante(did){ var d = D()[did], p = patient(did); if(!d) return null; var v = p ? EN.venueDe(p) : null; return v || (d.venues || []).slice(-1)[0] || null; }
  function dansMaSalle(did){ var p = patient(did), k = dep(); return !!p && !!k && p.sal === SAL[k]; }
  /* SÉCURITÉ : le kinésithérapeute (ou le psychologue) voit le patient qui est dans sa salle, ou qu'il suit déjà ; jamais les autres */
  function peutVoir(did){ var k = dep(), d = D()[did]; return !!k && !!d && (dansMaSalle(did) || aSuivi(d, k)); }
  KP.peutVoir = peutVoir;
  function tracer(did, quoi){   // même journal des accès que le dossier médical (100 derniers, un par heure)
    var d = D()[did]; if(!d || !USER) return;
    d.acces = d.acces || [];
    var t = maint(), der = d.acces.find(function(a){ return a.login === USER.login && a.quoi === quoi; });
    if(der && t - der.t < 3600000) return;
    d.acces.unshift({id:'a' + uid(), t:t, login:USER.login, nom:USER.nom, role:USER.role, quoi:quoi});
    if(d.acces.length > 100) d.acces.length = 100;
  }
  /* médecin à qui rendre compte : celui qui a prescrit (ou orienté), sinon le médecin de la venue */
  function prescription(d, k){
    var L = []; (d.venues || []).forEach(function(v){ (v.dem || []).forEach(function(x){ if(x.svc === SAL[k]) L.push({x:x, v:v}); }); });
    return L.sort(function(a, b){ return a.x.t - b.x.t; }).slice(-1)[0] || null;
  }
  function medecinDe(d, k){
    var p = prescription(d, k); if(p && p.x.parLogin) return p.x.parLogin;
    var L = (d.venues || []).slice().reverse(); for(var i = 0; i < L.length; i++){ if(L[i].med) return L[i].med; }
    return '';
  }
  KP.medecinDe = function(did, k){ var d = D()[did]; return d ? medecinDe(d, k) : ''; };

  /* ---------------------------------------------------------------- lecture du dossier (seule) */
  function entete(did){
    var d = D()[did];
    return '<div style="margin-bottom:8px"><b>' + esc(EN.nomComplet(d)) + '</b> · <span class="en-id" style="font-size:14px">' + esc(idL(did)) + '</span><div class="mute" style="font-size:13px">' + (d.sexe === '01' ? 'Masculin' : 'Féminin') + (d.naiss ? ' · ' + age(d.naiss) + ' ans' : '') + '</div></div>';
  }
  function derniereCs(d){ var L = []; (d.venues || []).forEach(function(v){ (v.cs || []).forEach(function(c){ L.push(c); }); }); return L.sort(function(a, b){ return a.t - b.t; }).slice(-1)[0] || null; }
  function derniersParams(d){ var L = []; (d.venues || []).forEach(function(v){ (v.params || []).forEach(function(m){ L.push(m); }); }); return L.sort(function(a, b){ return (a.t || 0) - (b.t || 0); }).slice(-1)[0] || null; }
  function lectureHTML(did, k){
    var d = D()[did], a = d.atcd || {}, c = derniereCs(d), m = derniersParams(d), pr = prescription(d, k);
    tracer(did, k === 'kine' ? 'kinesitherapie' : 'psychologie');
    var h = '<div class="dm-s kp-lec"><b>Renseignements du dossier</b> <span class="mute" style="font-size:11px">(lecture seule, transmis par le médecin)</span>' +
      (a.all ? '<div class="dm-alb" style="margin-top:4px">Allergies : ' + esc(a.all) + '</div>' : '<div class="mute" style="font-size:12px;margin-top:4px">Allergies : non renseignées</div>');
    (k === 'kine' ? [['med', 'Antécédents médicaux'], ['chir', 'Antécédents chirurgicaux']] : [['med', 'Antécédents médicaux'], ['fam', 'Antécédents familiaux'], ['ttt', 'Traitements en cours'], ['hab', 'Mode de vie']]).forEach(function(x){ if(a[x[0]]) h += '<div style="margin-top:4px"><b>' + x[1] + ' :</b> ' + nl(a[x[0]]) + '</div>'; });
    h += '<div style="margin-top:4px"><b>Paramètres :</b> ' + (window.DM && DM.resumeParams ? DM.resumeParams(m) : '—') + '</div>';
    if(c) [['motif', 'Motif de consultation'], ['diag', 'Diagnostic du médecin']].forEach(function(x){ if(c[x[0]]) h += '<div style="margin-top:4px"><b>' + x[1] + ' :</b> ' + nl(c[x[0]]) + '</div>'; });
    if(pr){
      var kp = pr.x.kp || {};
      h += '<div class="kp-pres"><b>' + (k === 'kine' ? 'Prescription' : 'Orientation') + ' du ' + new Date(pr.x.t).toLocaleDateString('fr-FR') + '</b> par ' + esc(pr.x.par) + ' : ' + esc((pr.x.ex || []).join(', ')) +
        (kp.zone ? '<br>Indication, zone : <b>' + esc(kp.zone) + '</b>' : '') + (kp.nb ? ' · ' + kp.nb + ' séance' + (kp.nb > 1 ? 's' : '') + ' prescrite' + (kp.nb > 1 ? 's' : '') : '') + (pr.x.rc ? '<br>Renseignements : ' + nl(pr.x.rc) : '') + '</div>';
    } else h += '<div class="mute" style="font-size:12px;margin-top:4px">' + (k === 'kine' ? 'Aucune prescription de kinésithérapie dans le dossier.' : 'Venu directement (sans orientation d\'un médecin).') + '</div>';
    if(k === 'kine'){   // comptes rendus d'imagerie (fracture, entorse, prothèse…)
      var R = []; (d.venues || []).forEach(function(v){ (v.res || []).forEach(function(r){ if(r.svc === 'x:img') R.push(r); }); });
      if(R.length) h += '<div style="margin-top:6px"><b>Imagerie :</b>' + R.slice(-3).map(function(r){ return '<div class="kp-it">' + esc((r.ex || []).join(', ')) + ' · ' + dateH(r.t) + Object.keys(r.vals || {}).map(function(x){ return r.vals[x] ? '<br>' + esc(x) + ' : ' + nl(r.vals[x]) : ''; }).join('') + (r.cr ? '<br>' + nl(r.cr) : '') + '</div>'; }).join('') + '</div>';
    } else {   // traitements en cours (psychotropes)
      var O = []; (d.venues || []).forEach(function(v){ (v.ords || []).forEach(function(o){ O.push(o); }); }); var o = O.sort(function(x, y){ return x.t - y.t; }).slice(-1)[0];
      if(o) h += '<div style="margin-top:6px"><b>Dernière ordonnance</b> (' + new Date(o.t).toLocaleDateString('fr-FR') + ', ' + esc(o.medNom || '') + ') : ' + o.lignes.map(function(l){ return esc(l.m) + (l.poso ? ' — ' + esc(l.poso) : ''); }).join(' ; ') + '</div>';
      if(d.charge && d.charge.nom) h += '<div style="margin-top:4px"><b>Personne en charge :</b> ' + esc((d.charge.prenom ? d.charge.prenom + ' ' : '') + d.charge.nom) + (d.charge.tel ? ' · ' + esc(d.charge.tel) : '') + '</div>';
    }
    return h + '</div>';
  }

  /* ---------------------------------------------------------------- rendu au médecin (Résultats reçus) */
  function rendreAuMedecin(did, k, titre, vals, cr){
    var d = D()[did], v = venueCourante(did), pour = medecinDe(d, k);
    if(!v) return '';
    var r = {id:'r' + uid(), svc:SAL[k], svcNom:NOM[k], ex:[titre], vals:vals, cr:cr || '', fics:[], t:maint(), par:USER.nom, parLogin:USER.login, pour:pour, lu:0};
    v.res = v.res || []; v.res.push(r);
    if(pour) msg([pour], titre + ' du patient ' + idL(did) + ' (' + NOM[k] + ', ' + USER.nom + '). Ouvrez son dossier médical (Parcours patient > Résultats reçus).');
    return pour;
  }

  /* ---------------------------------------------------------------- dossier (fenêtre principale) */
  function nbPrescrites(d){ var pr = prescription(d, 'kine'), b = suivi(d, 'kine').bilans.slice(-1)[0]; return (b && b.plan && b.plan.nb) || (pr && pr.x.kp && pr.x.kp.nb) || 0; }
  function histoKine(d){
    var s = suivi(d, 'kine'), N = nbPrescrites(d), h = '';
    h += '<div class="kp-h"><b>Bilans initiaux (' + s.bilans.length + ')</b>' + (s.bilans.length ? s.bilans.slice().reverse().map(function(b){ return '<div class="kp-it">' + dateH(b.t) + ' · ' + esc(b.par) + '<br>Zone : <b>' + esc(b.zone || '—') + '</b> · douleur ' + b.eva + '/10 · force ' + (b.force === '' ? '—' : b.force + '/5') + ' · ' + esc(b.marche) + (b.mob ? '<br>Mobilité : ' + nl(b.mob) : '') + (b.obj ? '<br>Objectifs : ' + nl(b.obj) : '') + '<br>Plan : ' + b.plan.nb + ' séances, ' + esc(b.plan.freq) + (b.plan.tech.length ? ' · ' + esc(b.plan.tech.join(', ')) : '') + (b.ci ? '<br>Précautions : ' + nl(b.ci) : '') + '</div>'; }).join('') : '<div class="mute" style="font-size:12px">Pas encore de bilan initial.</div>') + '</div>';
    h += '<div class="kp-h"><b>Séances : ' + s.seances.length + (N ? ' / ' + N + ' prévues' : '') + '</b>' + (s.seances.length ? s.seances.slice().reverse().slice(0, 30).map(function(x){ return '<div class="kp-it">Séance n° ' + x.n + (N ? ' / ' + N : '') + ' · ' + dateH(x.t) + ' · ' + esc(x.par) + (x.lit ? ' · <span class="chip">au lit</span>' : '') + '<br>' + esc(x.tech.join(', ') || '—') + ' · douleur ' + x.eva0 + ' → ' + x.eva1 + '/10' + (x.obs ? '<br>' + nl(x.obs) : '') + '</div>'; }).join('') : '<div class="mute" style="font-size:12px">Aucune séance.</div>') + '</div>';
    if(s.fins.length) h += '<div class="kp-h"><b>Bilans de fin (' + s.fins.length + ')</b>' + s.fins.slice().reverse().map(function(f){ return '<div class="kp-it">' + dateH(f.t) + ' · ' + esc(f.par) + '<br><b>' + esc(f.res) + '</b> · douleur finale ' + f.eva + '/10 · ' + esc(f.marche) + (f.cr ? '<br>' + nl(f.cr) : '') + (f.reco ? '<br>Conseils : ' + nl(f.reco) : '') + '</div>'; }).join('') + '</div>';
    return h;
  }
  function histoPsy(d){
    var s = suivi(d, 'psy'), moi = role() === 'psy', h = '';
    var r = derRisque(d); if(r) h += '<div class="kp-risque kp-r-' + r.k + '">Risque suicidaire : <b>' + RISQUE[r.k] + '</b> (évalué le ' + dateH(r.t) + ')</div>';
    h += '<div class="kp-h"><b>Entretiens initiaux (' + s.entretiens.length + ')</b>' + (s.entretiens.length ? s.entretiens.slice().reverse().map(function(e){ return '<div class="kp-it">' + dateH(e.t) + ' · ' + esc(e.par) + '<br>Motif : <b>' + nl(e.motif) + '</b> · demande : ' + esc(e.dem) + (e.ctx ? '<br>Contexte : ' + nl(e.ctx) : '') + (e.atcd ? '<br>Antécédents psychologiques : ' + nl(e.atcd) : '') + '<br>Sommeil : ' + esc(e.som) + ' · appétit : ' + esc(e.app) + ' · humeur : ' + esc(e.hum) + (e.phq !== '' ? ' · PHQ-9 : ' + e.phq + '/27' : '') + (e.gad !== '' ? ' · GAD-7 : ' + e.gad + '/21' : '') + '<br>Risque suicidaire : <b>' + RISQUE[e.risque] + '</b>' + (e.plan ? '<br>Plan de suivi : ' + nl(e.plan) : '') + (moi && e.notes ? '<div class="kp-priv">Notes personnelles : ' + nl(e.notes) + '</div>' : '') + '</div>'; }).join('') : '<div class="mute" style="font-size:12px">Pas encore d\'entretien initial.</div>') + '</div>';
    h += '<div class="kp-h"><b>Séances (' + s.seances.length + ')</b>' + (s.seances.length ? s.seances.slice().reverse().slice(0, 30).map(function(x){ return '<div class="kp-it">Séance n° ' + x.n + ' · ' + esc(x.type || '') + ' · ' + dateH(x.t) + ' · ' + esc(x.par) + (x.lit ? ' · <span class="chip">au lit</span>' : '') + (x.theme ? '<br>Thème : ' + esc(x.theme) : '') + (x.risque ? '<br>Risque réévalué : <b>' + RISQUE[x.risque] + '</b>' : '') + (moi && x.notes ? '<div class="kp-priv">Notes de séance : ' + nl(x.notes) + '</div>' : '') + '</div>'; }).join('') : '<div class="mute" style="font-size:12px">Aucune séance.</div>') + '</div>';
    if(s.syntheses.length) h += '<div class="kp-h"><b>Synthèses envoyées au médecin (' + s.syntheses.length + ')</b>' + s.syntheses.slice().reverse().map(function(x){ return '<div class="kp-it">' + dateH(x.t) + ' · ' + esc(x.par) + (x.pourNom ? ' → ' + esc(x.pourNom) : '') + '<br>' + nl(x.txt) + (x.reco ? '<br>Recommandations : ' + nl(x.reco) : '') + '</div>'; }).join('') + '</div>';
    return h;
  }
  function derRisque(d){
    var s = d.psy; if(!s) return null; var L = [];
    (s.entretiens || []).forEach(function(e){ L.push({k:e.risque, t:e.t}); }); (s.seances || []).forEach(function(x){ if(x.risque) L.push({k:x.risque, t:x.t}); });
    return L.sort(function(a, b){ return a.t - b.t; }).slice(-1)[0] || null;
  }
  KP.dossier = function(did){
    var d = D()[did], k = dep(); if(!d || !peutVoir(did)) return toast('Seul le ' + (k === 'psy' ? 'psychologue' : 'kinésithérapeute') + ' du patient ouvre ce dossier.');   // SÉCURITÉ
    suivi(d, k);
    var b = k === 'kine'
      ? '<button class="btn" onclick="KP.bilan(' + arg(did) + ')">Bilan initial</button><button class="btn pri" onclick="KP.seance(' + arg(did) + ')">Nouvelle séance</button><button class="btn" onclick="KP.fin(' + arg(did) + ')">Bilan de fin</button>'
      : '<button class="btn" onclick="KP.entretien(' + arg(did) + ')">Entretien initial</button><button class="btn pri" onclick="KP.seance(' + arg(did) + ')">Nouvelle séance</button><button class="btn" onclick="KP.synthese(' + arg(did) + ')">Synthèse au médecin</button>';
    modal(k === 'kine' ? 'Dossier de kinésithérapie' : 'Dossier psychologique', entete(did) + lectureHTML(did, k) + (k === 'kine' ? histoKine(d) : histoPsy(d)) +
      (k === 'psy' ? '<div class="pp-note">Secret professionnel : vos notes ne sont visibles que par le psychologue ; le médecin reçoit seulement la synthèse et les alertes.</div>' : ''),
      '<button class="btn" onclick="closeM()">Fermer</button>' + b);
    var m = document.getElementById('modal'); if(m) m.classList.add('dm-l');
    save();
  };

  /* ---------------------------------------------------------------- kinésithérapie */
  KP.bilan = function(did){
    var d = D()[did]; if(!d || dep() !== 'kine' || !peutVoir(did)) return;   // SÉCURITÉ
    var pr = prescription(d, 'kine'), kp = (pr && pr.x.kp) || {};
    modal('Bilan initial de kinésithérapie', entete(did) + '<div class="kp-f">' +
      '<label class="full">Indication, zone à traiter<input id="kp_zone" maxlength="120" value="' + esc(kp.zone || '') + '"></label>' +
      '<label>Douleur (échelle de 0 à 10)<select id="kp_eva">' + EVA.map(function(x, i){ return '<option value="' + i + '">' + x + '</option>'; }).join('') + '</select></label>' +
      '<label>Force musculaire (testing de 0 à 5)<select id="kp_force"><option value="">Non testée</option>' + [0, 1, 2, 3, 4, 5].map(function(i){ return '<option value="' + i + '">' + i + ['  : aucune contraction', ' : contraction sans mouvement', ' : mouvement sans pesanteur', ' : contre la pesanteur', ' : contre résistance', ' : force normale'][i] + '</option>'; }).join('') + '</select></label>' +
      '<label class="full">Mobilité articulaire (amplitudes mesurées)<textarea id="kp_mob" rows="2" maxlength="1000" placeholder="Ex. : flexion du genou 90° (normale 140°), extension −10°"></textarea></label>' +
      '<label class="full">Marche et autonomie<select id="kp_marche">' + opts(MARCHE) + '</select></label>' +
      '<label class="full">Objectifs du traitement<textarea id="kp_obj" rows="2" maxlength="1000" placeholder="Ex. : marcher sans canne, reprendre le travail"></textarea></label>' +
      '<label>Nombre de séances prévues<input id="kp_nb" type="number" min="1" max="60" value="' + (kp.nb || 10) + '"></label>' +
      '<label>Fréquence<select id="kp_freq">' + opts(FREQ, FREQ[1]) + '</select></label>' +
      '<div class="full"><b style="font-size:13px">Techniques prévues</b>' + cases('kp_tech', TECH_K) + '</div>' +
      '<label class="full">Contre-indications, précautions<textarea id="kp_ci" rows="2" maxlength="600"></textarea></label></div>' +
      '<p class="mute" style="font-size:13px">Le bilan est envoyé au médecin prescripteur : <b>' + esc((compte(medecinDe(d, 'kine')) || {}).nom || 'aucun médecin trouvé') + '</b>.</p><div id="kp_err" class="dm-al"></div>',
      '<button class="btn" onclick="KP.dossier(' + arg(did) + ')">Retour</button><button class="btn pri" onclick="KP.bilanOk(' + arg(did) + ')">Enregistrer et envoyer au médecin</button>');
  };
  KP.bilanOk = function(did){
    var d = D()[did]; if(!d || dep() !== 'kine' || !peutVoir(did)) return;   // SÉCURITÉ
    var zone = val('kp_zone').slice(0, 120), er = document.getElementById('kp_err');
    if(!zone){ if(er) er.textContent = 'Indiquez la zone à traiter.'; return; }
    var b = {id:'b' + uid(), t:maint(), par:USER.nom, login:USER.login, zone:zone, eva:+val('kp_eva') || 0, force:val('kp_force'), mob:val('kp_mob').slice(0, 1000), marche:val('kp_marche'), obj:val('kp_obj').slice(0, 1000),
      plan:{nb:Math.max(1, Math.min(60, parseInt(val('kp_nb'), 10) || 10)), freq:val('kp_freq'), tech:coche('kp_tech')}, ci:val('kp_ci').slice(0, 600)};
    suivi(d, 'kine').bilans.push(b);
    var vals = {'Zone traitée':b.zone, 'Douleur':b.eva + '/10', 'Force musculaire':b.force === '' ? 'non testée' : b.force + '/5', 'Mobilité':b.mob, 'Marche et autonomie':b.marche, 'Objectifs':b.obj, 'Plan de traitement':b.plan.nb + ' séances, ' + b.plan.freq + (b.plan.tech.length ? ' : ' + b.plan.tech.join(', ') : ''), 'Précautions':b.ci};
    var pour = rendreAuMedecin(did, 'kine', 'Bilan initial de kinésithérapie', vals, '');
    journal('Kinésithérapie : bilan initial de ' + idL(did)); save();
    toast(pour ? 'Bilan enregistré et envoyé au médecin.' : 'Bilan enregistré (aucun médecin à prévenir).');
    KP.dossier(did);
  };
  KP.seance = function(did, lit){
    var d = D()[did], k = dep(); if(!d || !k || !peutVoir(did)) return;   // SÉCURITÉ
    var s = suivi(d, k), n = s.seances.length + 1;
    LIT = !!lit;   // séance au lit : retenue jusqu'à l'enregistrement
    var corps = k === 'kine'
      ? '<label class="full"><b>Séance n° ' + n + (nbPrescrites(d) ? ' / ' + nbPrescrites(d) : '') + '</b>' + (lit ? ' · au lit du patient' : '') + '</label>' +
        '<div class="full"><b style="font-size:13px">Techniques réalisées</b>' + cases('kp_tech', TECH_K, ((s.bilans.slice(-1)[0] || {}).plan || {}).tech) + '</div>' +
        '<label>Douleur avant la séance<select id="kp_e0">' + EVA.map(function(x, i){ return '<option value="' + i + '">' + x + '</option>'; }).join('') + '</select></label>' +
        '<label>Douleur après la séance<select id="kp_e1">' + EVA.map(function(x, i){ return '<option value="' + i + '">' + x + '</option>'; }).join('') + '</select></label>' +
        '<label class="full">Observations (progrès, tolérance, exercices donnés)<textarea id="kp_obs" rows="3" maxlength="1500"></textarea></label>'
      : '<label class="full"><b>Séance n° ' + n + '</b>' + (lit ? ' · au lit du patient' : '') + '</label>' +
        '<label>Type de séance<select id="kp_type">' + opts(['Séance individuelle', 'Séance de famille ou de couple', 'Séance de groupe', 'Passation de tests']) + '</select></label>' +
        '<label>Risque suicidaire réévalué<select id="kp_ri"><option value="">Non réévalué</option>' + Object.keys(RISQUE).map(function(x){ return '<option value="' + x + '">' + RISQUE[x] + '</option>'; }).join('') + '</select></label>' +
        '<label class="full">Thème abordé (court, sans détail intime)<input id="kp_theme" maxlength="120"></label>' +
        '<label class="full">Notes de séance <span class="mute">(visibles par le psychologue seul)</span><textarea id="kp_notes" rows="5" maxlength="4000"></textarea></label>';
    modal('Nouvelle séance : ' + NOM[k], entete(did) + '<div class="kp-f">' + corps + '</div>',
      '<button class="btn" onclick="KP.dossier(' + arg(did) + ')">Retour</button><button class="btn pri" onclick="KP.seanceOk(' + arg(did, lit ? 1 : '') + ')">Enregistrer la séance</button>');
  };
  KP.seanceOk = function(did, lit){
    var d = D()[did], k = dep(); if(!d || !k || !peutVoir(did)) return;   // SÉCURITÉ
    var s = suivi(d, k), x = {id:'s' + uid(), t:maint(), par:USER.nom, login:USER.login, n:s.seances.length + 1, lit:!!lit || LIT};
    LIT = false;
    if(k === 'kine'){ x.tech = coche('kp_tech'); x.eva0 = +val('kp_e0') || 0; x.eva1 = +val('kp_e1') || 0; x.obs = val('kp_obs').slice(0, 1500); if(!x.tech.length && !x.obs) return toast('Cochez une technique ou écrivez une observation.'); }
    else { x.type = val('kp_type'); x.risque = val('kp_ri'); x.theme = val('kp_theme').slice(0, 120); x.notes = val('kp_notes').slice(0, 4000); if(!x.theme && !x.notes) return toast('Écrivez le thème ou vos notes de séance.'); }
    s.seances.push(x);
    if(k === 'psy' && x.risque === 'eleve') alerteRisque(did);
    journal(NOM[k] + ' : séance n° ' + x.n + ' de ' + idL(did)); save();
    toast('Séance n° ' + x.n + ' enregistrée.');
    KP.dossier(did);
  };
  KP.fin = function(did){
    var d = D()[did]; if(!d || dep() !== 'kine' || !peutVoir(did)) return;   // SÉCURITÉ
    var s = suivi(d, 'kine');
    modal('Bilan de fin de kinésithérapie', entete(did) + '<p class="mute" style="font-size:13px;margin-top:0">' + s.seances.length + ' séance(s) réalisée(s)' + (nbPrescrites(d) ? ' sur ' + nbPrescrites(d) + ' prévues' : '') + '.</p><div class="kp-f">' +
      '<label class="full">Résultat<select id="kp_res">' + opts(FIN_K) + '</select></label>' +
      '<label>Douleur finale (0 à 10)<select id="kp_eva">' + EVA.map(function(x, i){ return '<option value="' + i + '">' + x + '</option>'; }).join('') + '</select></label>' +
      '<label>Marche et autonomie<select id="kp_marche">' + opts(MARCHE) + '</select></label>' +
      '<label class="full">Compte rendu pour le médecin<textarea id="kp_cr" rows="4" maxlength="3000"></textarea></label>' +
      '<label class="full">Conseils et exercices à poursuivre à domicile<textarea id="kp_reco" rows="2" maxlength="1000"></textarea></label></div>',
      '<button class="btn" onclick="KP.dossier(' + arg(did) + ')">Retour</button><button class="btn pri" onclick="KP.finOk(' + arg(did) + ')">Enregistrer et envoyer au médecin</button>');
  };
  KP.finOk = function(did){
    var d = D()[did]; if(!d || dep() !== 'kine' || !peutVoir(did)) return;   // SÉCURITÉ
    var s = suivi(d, 'kine'), f = {id:'f' + uid(), t:maint(), par:USER.nom, login:USER.login, res:val('kp_res'), eva:+val('kp_eva') || 0, marche:val('kp_marche'), cr:val('kp_cr').slice(0, 3000), reco:val('kp_reco').slice(0, 1000), nbS:s.seances.length};
    s.fins.push(f);
    var b0 = s.bilans.slice(-1)[0];
    rendreAuMedecin(did, 'kine', 'Bilan de fin de kinésithérapie', {'Résultat':f.res, 'Séances réalisées':String(f.nbS) + (nbPrescrites(d) ? ' / ' + nbPrescrites(d) : ''), 'Douleur':(b0 ? b0.eva + '/10 au début → ' : '') + f.eva + '/10 à la fin', 'Marche et autonomie':f.marche, 'Conseils':f.reco}, f.cr);
    journal('Kinésithérapie : bilan de fin de ' + idL(did)); save();
    toast('Bilan de fin enregistré et envoyé au médecin.');
    KP.dossier(did);
  };

  /* ---------------------------------------------------------------- psychologie */
  function alerteRisque(did){
    var d = D()[did], pour = medecinDe(d, 'psy'), L = pour ? [pour] : comptesRole(function(c){ return c.role === 'medecin'; });
    msg(L, 'ALERTE : risque suicidaire ÉLEVÉ évalué par le psychologue (' + USER.nom + ') pour le patient ' + idL(did) + '. Prise en charge médicale à organiser sans attendre.', 'urgent');
    journal('Psychologie : alerte risque suicidaire élevé pour ' + idL(did));
  }
  KP.entretien = function(did){
    var d = D()[did]; if(!d || dep() !== 'psy' || !peutVoir(did)) return;   // SÉCURITÉ
    var pr = prescription(d, 'psy');
    modal('Entretien initial (psychologie)', entete(did) + '<div class="kp-f">' +
      '<label class="full">Motif de la consultation<textarea id="kp_motif" rows="2" maxlength="1000"></textarea></label>' +
      '<label>Qui fait la demande ?<select id="kp_dem">' + opts(DEM_P, pr ? 'Le médecin' : 'Le patient lui-même') + '</select></label>' +
      '<label>Humeur<select id="kp_hum">' + opts(HUM) + '</select></label>' +
      '<label class="full">Contexte de vie (famille, travail, événements récents)<textarea id="kp_ctx" rows="2" maxlength="1500"></textarea></label>' +
      '<label class="full">Antécédents psychologiques ou psychiatriques<textarea id="kp_atcd" rows="2" maxlength="1000"></textarea></label>' +
      '<label>Sommeil<select id="kp_som">' + opts(SOM) + '</select></label><label>Appétit<select id="kp_app">' + opts(APP) + '</select></label>' +
      '<label>Score PHQ-9 (dépression, 0 à 27, facultatif)<input id="kp_phq" type="number" min="0" max="27"></label><label>Score GAD-7 (anxiété, 0 à 21, facultatif)<input id="kp_gad" type="number" min="0" max="21"></label>' +
      '<div class="full kp-ri"><b>Risque suicidaire (obligatoire)</b><div>' + Object.keys(RISQUE).map(function(x){ return '<label><input type="radio" name="kp_risque" value="' + x + '"> ' + RISQUE[x] + '</label>'; }).join('') + '</div><span class="mute" style="font-size:12px">Élevé : le médecin reçoit aussitôt une alerte urgente.</span></div>' +
      '<label class="full">Plan de suivi (nombre de séances, fréquence, orientation)<textarea id="kp_plan" rows="2" maxlength="1000"></textarea></label>' +
      '<label class="full">Notes personnelles <span class="mute">(visibles par le psychologue seul)</span><textarea id="kp_notes" rows="3" maxlength="4000"></textarea></label></div><div id="kp_err" class="dm-al"></div>',
      '<button class="btn" onclick="KP.dossier(' + arg(did) + ')">Retour</button><button class="btn pri" onclick="KP.entretienOk(' + arg(did) + ')">Enregistrer l\'entretien</button>');
  };
  function score(id, max){ var t = val(id); if(t === '') return ''; var n = parseInt(t, 10); return isFinite(n) ? Math.max(0, Math.min(max, n)) : ''; }
  KP.entretienOk = function(did){
    var d = D()[did]; if(!d || dep() !== 'psy' || !peutVoir(did)) return;   // SÉCURITÉ
    var er = document.getElementById('kp_err'), ri = (document.querySelector('input[name="kp_risque"]:checked') || {}).value || '', motif = val('kp_motif').slice(0, 1000);
    if(!motif){ if(er) er.textContent = 'Écrivez le motif de la consultation.'; return; }
    if(!RISQUE[ri]){ if(er) er.textContent = 'Évaluez le risque suicidaire (obligatoire).'; return; }
    var e = {id:'e' + uid(), t:maint(), par:USER.nom, login:USER.login, motif:motif, dem:val('kp_dem'), hum:val('kp_hum'), ctx:val('kp_ctx').slice(0, 1500), atcd:val('kp_atcd').slice(0, 1000), som:val('kp_som'), app:val('kp_app'), phq:score('kp_phq', 27), gad:score('kp_gad', 21), risque:ri, plan:val('kp_plan').slice(0, 1000), notes:val('kp_notes').slice(0, 4000)};
    suivi(d, 'psy').entretiens.push(e);
    if(ri === 'eleve') alerteRisque(did);
    journal('Psychologie : entretien initial de ' + idL(did)); save();
    toast(ri === 'eleve' ? 'Entretien enregistré : le médecin a reçu une alerte urgente.' : 'Entretien enregistré.');
    KP.dossier(did);
  };
  KP.synthese = function(did){
    var d = D()[did]; if(!d || dep() !== 'psy' || !peutVoir(did)) return;   // SÉCURITÉ
    var pour = compte(medecinDe(d, 'psy'));
    modal('Synthèse pour le médecin', entete(did) + '<div class="kp-f">' +
      '<label class="full">Synthèse (ce que le médecin doit savoir, sans détail intime)<textarea id="kp_syn" rows="5" maxlength="3000"></textarea></label>' +
      '<label class="full">Recommandations (suivi, orientation, traitement à discuter)<textarea id="kp_reco" rows="2" maxlength="1000"></textarea></label></div>' +
      '<p class="mute" style="font-size:13px">Envoyée à : <b>' + esc(pour ? pour.nom : 'aucun médecin trouvé (patient venu directement)') + '</b>. Vos notes de séance ne sont pas envoyées.</p><div id="kp_err" class="dm-al"></div>',
      '<button class="btn" onclick="KP.dossier(' + arg(did) + ')">Retour</button><button class="btn pri" onclick="KP.syntheseOk(' + arg(did) + ')">Envoyer au médecin</button>');
  };
  KP.syntheseOk = function(did){
    var d = D()[did]; if(!d || dep() !== 'psy' || !peutVoir(did)) return;   // SÉCURITÉ
    var txt = val('kp_syn').slice(0, 3000), er = document.getElementById('kp_err');
    if(!txt){ if(er) er.textContent = 'Écrivez la synthèse.'; return; }
    var r = derRisque(d), x = {id:'y' + uid(), t:maint(), par:USER.nom, login:USER.login, txt:txt, reco:val('kp_reco').slice(0, 1000)};
    var pour = rendreAuMedecin(did, 'psy', 'Synthèse psychologique', {'Séances réalisées':String(suivi(d, 'psy').seances.length), 'Risque suicidaire':r ? RISQUE[r.k] : 'non évalué', 'Recommandations':x.reco}, txt);
    x.pour = pour; x.pourNom = (compte(pour) || {}).nom || '';
    suivi(d, 'psy').syntheses.push(x);
    journal('Psychologie : synthèse envoyée pour ' + idL(did)); save();
    toast(pour ? 'Synthèse envoyée au médecin.' : 'Synthèse enregistrée (aucun médecin à prévenir).');
    KP.dossier(did);
  };

  /* ---------------------------------------------------------------- séance au lit (patient hospitalisé) */
  KP.auLit = function(did){
    var k = dep(), p = patient(did); if(!k || !peutVoir(did) || !p || p.sal !== 'hospit') return toast('Le patient doit être hospitalisé.');   // SÉCURITÉ
    var acte = k === 'kine' ? 'Séance de kinésithérapie au lit ou à domicile' : 'Séance de suivi psychologique';
    modal('Séance au lit', entete(did) + '<p>Facturer « <b>' + esc(acte) + '</b> » (' + EN.F(CA.tarifsExamen(acte).sans) + ' sans CNAMGS) sur la facture du patient, puis noter la séance ?</p><p class="mute" style="font-size:13px">La caisse encaisse la ligne avec la sortie du patient ; CNAMGS et assurance s\'appliquent.</p>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="KP.auLitOk(' + arg(did) + ')">Facturer et noter la séance</button>');
  };
  KP.auLitOk = function(did){
    var k = dep(), p = patient(did); if(!k || !peutVoir(did) || !p || p.sal !== 'hospit' || !window.CA || !CA.ligneActe) return;   // SÉCURITÉ
    CA.ligneActe(p, k === 'kine' ? 'Séance de kinésithérapie au lit ou à domicile' : 'Séance de suivi psychologique', SAL[k]);
    journal(NOM[k] + ' : séance au lit facturée pour ' + idL(did)); save();
    KP.seance(did, 1);
  };

  /* ---------------------------------------------------------------- fiche du patient dans le parcours */
  var ouvrir0 = H.ouvrirExtra;
  H.ouvrirExtra = function(p, agir){
    var r = ouvrir0 ? ouvrir0(p, agir) || {} : {}, c = '', av = '', k = dep();
    if(k && p.dossier && D()[p.dossier] && p.sal === SAL[k]){
      var d = D()[p.dossier], s = suivi(d, k), rq = k === 'psy' ? derRisque(d) : null;
      c += lectureHTML(p.dossier, k) + '<div class="dm-s" style="margin-top:8px"><b>' + NOM[k] + ' :</b> ' + (k === 'kine' ? s.bilans.length + ' bilan(s), ' + s.seances.length + ' séance(s)' + (nbPrescrites(d) ? ' sur ' + nbPrescrites(d) : '') : s.entretiens.length + ' entretien(s), ' + s.seances.length + ' séance(s)') + (rq ? ' · risque suicidaire <b>' + RISQUE[rq.k] + '</b>' : '') + '</div>';
      av += '<button class="btn pri" onclick="KP.dossier(' + arg(p.dossier) + ')">' + (k === 'kine' ? 'Dossier de kinésithérapie' : 'Dossier psychologique') + '</button>';
      save();
    }
    return {corps:(r.corps || '') + c, acts:r.acts || '', avant:(r.avant || '') + av};
  };

  /* ---------------------------------------------------------------- pages (menus) */
  function suivis(k){
    var Dd = D(), out = [];
    Object.keys(Dd).forEach(function(did){
      var d = Dd[did], p = patient(did), ici = !!p && p.sal === SAL[k];
      if(!aSuivi(d, k) && !ici) return;
      var s = d[k] || {}, L = (s.seances || []), der = L.length ? L[L.length - 1].t : ((s.bilans || s.entretiens || []).slice(-1)[0] || {}).t || 0;
      out.push({did:did, d:d, p:p, ici:ici, hosp:!!p && p.sal === 'hospit', n:L.length, der:der});
    });
    return out.sort(function(a, b){ return (b.ici - a.ici) || (b.hosp - a.hosp) || (b.der - a.der); });
  }
  function vService(){
    var k = dep(), L = suivis(k), mois = new Date(); mois.setDate(1); mois.setHours(0, 0, 0, 0);
    var nbM = 0; L.forEach(function(x){ ((x.d[k] || {}).seances || []).forEach(function(s){ if(s.t >= mois.getTime()) nbM++; }); });
    var rq = k === 'psy' ? L.filter(function(x){ var r = derRisque(x.d); return r && r.k === 'eleve'; }).length : 0;
    $('#view').innerHTML = '<div class="ca-k">' + kpi('Patients suivis', L.length) + kpi('Dans ma salle', L.filter(function(x){ return x.ici; }).length) + kpi('Hospitalisés', L.filter(function(x){ return x.hosp; }).length) + kpi('Séances ce mois-ci', nbM) + (k === 'psy' ? kpi('Risque suicidaire élevé', rq, rq ? 'kp-al' : '') : '') + '</div>' +
      '<div class="card"><h2 style="margin-top:0;font-size:16px">' + (k === 'kine' ? 'Mes patients en kinésithérapie' : 'Mes patients en psychologie') + '</h2>' +
      (L.length ? '<table class="ca-f" style="width:100%"><tr><th>Patient</th><th>Où</th><th class="n">Séances</th><th>Dernière séance</th>' + (k === 'psy' ? '<th>Risque</th>' : '') + '<th></th></tr>' + L.map(function(x){
        var r = k === 'psy' ? derRisque(x.d) : null, N = k === 'kine' ? nbPrescrites(x.d) : 0;
        return '<tr><td><b>' + esc(EN.nomComplet(x.d)) + '</b><br><span class="en-id">' + esc(idL(x.did)) + '</span></td><td>' + (x.ici ? '<span class="chip">Dans ma salle</span>' : x.hosp ? '<span class="chip">Hospitalisé</span>' : x.p ? esc(I.nomSalle(x.p.sal)) : '<span class="mute">Pas dans l\'établissement</span>') + '</td><td class="n">' + x.n + (N ? ' / ' + N : '') + '</td><td>' + (x.der ? dateH(x.der) : '—') + '</td>' + (k === 'psy' ? '<td>' + (r ? '<span class="kp-b kp-r-' + r.k + '">' + RISQUE[r.k] + '</span>' : '—') + '</td>' : '') +
          '<td style="white-space:nowrap"><button class="btn sm pri" onclick="KP.dossier(' + arg(x.did) + ')">Ouvrir</button>' + (x.hosp ? ' <button class="btn sm" onclick="KP.auLit(' + arg(x.did) + ')">Séance au lit</button>' : '') + '</td></tr>';
      }).join('') + '</table>' : '<p class="mute">Aucun patient pour l\'instant. Les patients arrivent dans votre salle « ' + NOM[k] + ' » du Parcours patient.</p>') + '</div>';
  }
  function kpi(t, v, cl){ return '<div class="card' + (cl ? ' ' + cl : '') + '"><div class="mute" style="font-size:12px">' + t + '</div><b style="font-size:20px">' + v + '</b></div>'; }
  /* DG et DAF : activité et recettes, sans contenu clinique ni nom de patient */
  function vPilote(){
    var Dd = D(), mois = new Date(); mois.setDate(1); mois.setHours(0, 0, 0, 0); var m0 = mois.getTime();
    var A = {kine:{pat:0, b:0, s:0, sM:0, f:0, rec:0, recM:0, cn:0, du:0}, psy:{pat:0, b:0, s:0, sM:0, f:0, rec:0, recM:0, cn:0, du:0, ri:0}};
    Object.keys(Dd).forEach(function(did){
      var d = Dd[did];
      ['kine', 'psy'].forEach(function(k){
        var s = d[k]; if(aSuivi(d, k)) A[k].pat++;
        if(s){ A[k].b += (s.bilans || s.entretiens || []).length; A[k].f += (s.fins || s.syntheses || []).length; (s.seances || []).forEach(function(x){ A[k].s++; if(x.t >= m0) A[k].sM++; }); }
        if(k === 'psy'){ var r = derRisque(d); if(r && r.k === 'eleve') A.psy.ri++; }
      });
      (d.venues || []).forEach(function(v){ (v.lignes || []).forEach(function(l){
        var k = l.svc === 'Kinésithérapie' ? 'kine' : l.svc === 'Psychologie' ? 'psy' : ''; if(!k || l.etat === 'annule') return;
        if(l.etat === 'paye'){ A[k].rec += +l.mt || 0; if(l.pay && l.pay.t >= m0) A[k].recM += +l.mt || 0; } else A[k].du += +l.mt || 0;
        A[k].cn += +l.partC || 0;
      }); });
    });
    function carte(k){ var a = A[k]; return '<div class="card"><h2 style="margin-top:0;font-size:16px">' + NOM[k] + '</h2><table class="ca-f" style="width:100%">' +
      '<tr><td>Patients suivis</td><td class="n"><b>' + a.pat + '</b></td></tr><tr><td>' + (k === 'kine' ? 'Bilans initiaux' : 'Entretiens initiaux') + '</td><td class="n">' + a.b + '</td></tr><tr><td>Séances (total / ce mois-ci)</td><td class="n">' + a.s + ' / ' + a.sM + '</td></tr><tr><td>' + (k === 'kine' ? 'Bilans de fin' : 'Synthèses au médecin') + '</td><td class="n">' + a.f + '</td></tr>' +
      (k === 'psy' ? '<tr><td>Patients à risque suicidaire élevé</td><td class="n' + (a.ri ? ' ca-du' : '') + '">' + a.ri + '</td></tr>' : '') +
      '<tr><td>Encaissé par la caisse (part des patients)</td><td class="n">' + EN.F(a.rec) + '</td></tr><tr><td>dont ce mois-ci</td><td class="n">' + EN.F(a.recM) + '</td></tr><tr><td>Reste à payer</td><td class="n' + (a.du ? ' ca-du' : '') + '">' + EN.F(a.du) + '</td></tr><tr><td>Part CNAMGS à réclamer</td><td class="n">' + EN.F(a.cn) + '</td></tr></table></div>'; }
    $('#view').innerHTML = '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:start">' + carte('kine') + carte('psy') + '</div>' +
      '<p class="mute" style="font-size:12px">Chiffres de l\'établissement, sans nom de patient ni contenu clinique. Les kinésithérapeutes et psychologues dépendent de la Direction des soins (major, chef de service) puis du DG. Détail des recettes : « Rapports d\'activité » et « Facturation ».</p>';
  }

  var ICO_K = '<path d="M13 2a2.5 2.5 0 1 1-2.5 2.5A2.5 2.5 0 0 1 13 2zM9.8 8.5 13 8l3 3 3 .5v2l-4-.6-1.5-1.4-.8 3.4 2.3 2.3V22h-2v-4l-2.4-2.2L9.6 22H7.5l2.8-11.3-1.8.8V15h-2v-4.7z"/>';
  var ICO_P = '<path d="M12 2a8 8 0 0 0-8 8c0 2.6 1.3 4.6 3 6v6h7v-3h2a3 3 0 0 0 3-3v-3l2-1-2-3.4A8 8 0 0 0 12 2z"/>';
  ICON.kin = ICO_K; ICON.psyp = ICO_P; ICON.kps = ICO_K;
  MENU.push(['kin', 'Kinésithérapie'], ['psyp', 'Psychologie'], ['kps', 'Kinésithérapie et psychologie']);
  var PAGES = {kin:['Kinésithérapie', vService, ['kine']], psyp:['Psychologie', vService, ['psy']], kps:['Kinésithérapie et psychologie', vPilote, ['dg', 'daf']]};
  function ajouterMenu(){
    Object.keys(PAGES).forEach(function(k){ PAGES[k][2].forEach(function(r){ var m = ROLES[r] && ROLES[r].menu; if(!m || m.indexOf(k) > -1) return; m.push(k); }); });   // en fin de menu : l'ordre des menus existants ne change pas
  }
  ajouterMenu();
  var render0 = window.render;
  window.render = function(){
    if(USER && ROLES[USER.role]) ajouterMenu();   // rôle créé plus tard (comptes)
    var pg = USER && PAGES[VIEW];
    if(pg){
      var k = VIEW;
      if(!ROLES[USER.role] || ROLES[USER.role].menu.indexOf(k) < 0 || pg[2].indexOf(USER.role) < 0){ VIEW = ROLES[USER.role] ? ROLES[USER.role].menu[0] : 'dash'; return render0.apply(this, arguments); }   // SÉCURITÉ
      VIEW = 'msg';   // cadre de la page (menu, titre) : la messagerie est ouverte à tous
      try{ render0.apply(this, arguments); }catch(e){} finally { VIEW = k; }
      try{ nav(); }catch(e){}
      var t = document.getElementById('title'); if(t && t.firstChild) t.firstChild.textContent = pg[0];
      try{ pg[1](); }catch(e){ if(window.console) console.error(e); }
      return;
    }
    return render0.apply(this, arguments);
  };
  var css = document.createElement('style');
  css.textContent = '.kp-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}.kp-f label{display:block;font-size:13px;font-weight:600}.kp-f input,.kp-f select,.kp-f textarea{width:100%;box-sizing:border-box;margin-top:3px}.kp-f .full{grid-column:1/-1}' +
    '.kp-chk{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:2px 10px;margin-top:4px}.kp-chk label{font-weight:400!important;display:flex!important;gap:6px;align-items:center}.kp-chk input{width:auto!important;margin:0!important}' +
    '.kp-ri div{display:flex;gap:18px;margin:4px 0}.kp-ri label{font-weight:400!important;display:flex!important;gap:6px;align-items:center}.kp-ri input{width:auto!important;margin:0!important}' +
    '.kp-lec{margin-top:6px}.kp-pres{margin-top:6px;padding:6px 8px;background:#eef6ff;border-radius:6px;font-size:13px}.kp-h{margin-top:12px}.kp-it{border-left:3px solid #c8d3df;padding:4px 8px;margin-top:6px;font-size:13px}' +
    '.kp-priv{margin-top:4px;padding:4px 6px;background:#fff8e6;border-radius:4px}.kp-risque{margin-top:10px;padding:6px 10px;border-radius:6px;font-size:14px}' +
    '.kp-r-faible{background:#e6f6ee;color:#127a46}.kp-r-moyen{background:#fff4e0;color:#a15c00}.kp-r-eleve{background:#fde8e7;color:#b42318}.kp-b{display:inline-block;padding:1px 7px;border-radius:10px;font-size:11px;font-weight:700}.kp-al b{color:#b42318}' +
    '@media(max-width:600px){.kp-f{grid-template-columns:minmax(0,1fr)}}';
  document.head.appendChild(css);
})();
