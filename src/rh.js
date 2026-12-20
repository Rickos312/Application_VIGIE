(function(){
  'use strict';
  /* =========================================================
     VIGIE ajout du 30/11/2026 : RH, PAIE ET CONGÉS
     - fiche de paie de chaque salarié (salaire de base, primes, situation de famille)
     - éléments du mois repris de VIGIE : heures travaillées et heures sup (pointages datés),
       absences validées, retards ; complétés par la RH
     - avances sur salaire, retenues automatiques
     - bulletin de paie (modèle en colonnes), cotisations CNSS et CNAMGS, IRPP, TCS
     - livre de paie, clôture du mois
     - congés : demande, validation, droits acquis, fiche de congé
     Méthode : ajout par-dessus, le code d'origine n'est pas modifié.
     ========================================================= */
  var RH = window.RH = {};

  /* ---------- menus ---------- */
  ICON.paie = '<path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 3v2h16V8zm2 6v2h5v-2z"/>';
  ICON.conges = '<path d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zm-2 7v10h14V9zm2 2h4v4H7z"/>';
  (function(){
    var iR = MENU.findIndex(function(m){ return m[0] === 'rap'; });
    if(!MENU.some(function(m){ return m[0] === 'paie'; })) MENU.splice(iR > -1 ? iR + 1 : MENU.length, 0, ['paie', 'Paie'], ['conges', 'Congés']);
    var ajout = function(r, items){
      var m = ROLES[r] && ROLES[r].menu; if(!m) return;
      var i = m.indexOf('rap');
      items.forEach(function(k, n){ if(m.indexOf(k) < 0) m.splice(i > -1 ? i + 1 + n : m.length, 0, k); });
    };
    ajout('drh', ['paie', 'conges']); ajout('dg', ['paie', 'conges']); ajout('admin', ['paie', 'conges']);
    ['chef', 'major'].forEach(function(r){ var m = ROLES[r] && ROLES[r].menu; if(m && m.indexOf('conges') < 0) m.push('conges'); });
  })();
  function estRH(){ return !!(USER && ['drh', 'dg', 'admin'].indexOf(USER.role) > -1); }
  function estChef(){ return !!(USER && ['chef', 'major'].indexOf(USER.role) > -1); }

  /* ---------- utilitaires ---------- */
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function jourDe(ms){ var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function moisCourant(){ return jourDe(Date.now()).slice(0, 7); }
  function frD(j){ return j ? String(j).slice(0, 10).split('-').reverse().join('/') : ''; }
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function nomMois(m){ var p = m.split('-'); return MOIS[+p[1] - 1] + ' ' + p[0]; }
  function finMois(m){ var p = m.split('-'); return m + '-' + pad(new Date(+p[0], +p[1], 0).getDate()); }
  function moisPlus(m, k){ var p = m.split('-'), d = new Date(+p[0], +p[1] - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function arr(n){ return Math.round(n || 0); }
  function f0(n){ return arr(n).toLocaleString('fr-FR').replace(/ | /g, ' '); }
  function fx(n, d){ return (Math.round((n || 0) * Math.pow(10, d)) / Math.pow(10, d)).toLocaleString('fr-FR', {minimumFractionDigits:d, maximumFractionDigits:d}).replace(/ | /g, ' '); }
  function F(n){ return f0(n) + ' FCFA'; }
  function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : 0; }
  function nomP(p){ return p ? (p.prenom ? p.prenom + ' ' : '') + p.nom : ''; }
  function pers(pid){ return (S.personnel || []).find(function(p){ return p.id === pid; }); }
  function lsGet(k){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }catch(e){ return null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
  /* jours ouvrables (lundi au samedi) entre deux dates incluses */
  function joursOuvrables(du, au){
    if(!du || !au || au < du) return 0;
    var n = 0, d = new Date(du + 'T00:00:00'), f = new Date(au + 'T00:00:00');
    for(; d <= f; d.setDate(d.getDate() + 1)) if(d.getDay() !== 0) n++;
    return n;
  }
  function chevauche(du, au, m){ var a = m + '-01', b = finMois(m); return {du:du < a ? a : du, au:au > b ? b : au, ok:!(au < a || du > b)}; }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t + ', par ' + USER.nom}); }

  /* =========================================================
     CONFIGURATION (taux vérifiés au 30/11/2026, modifiables)
     CNSS (réforme de décembre 2025) : vieillesse, invalidité, décès 5 % salarié et 11 % employeur,
     prestations familiales 5 % et accidents du travail 2 % employeur, plafond 1 500 000 FCFA par mois.
     CNAMGS : 2 % salarié et 4,1 % employeur, plafond 2 500 000 FCFA par mois.
     IRPP : barème progressif par part (quotient familial), abattement de 20 %.
     TCS : 5 % au-delà de 150 000 FCFA par mois.
     ========================================================= */
  var CFG_DEF = {
    employeur:{raison:'', adresse:'', nif:'', cnss:'', convention:''},
    cnss:{sal:5, avid:11, pf:5, at:2, plafond:1500000},
    cnamgs:{sal:2, pat:4.1, plafond:2500000},
    tcs:{taux:5, seuil:150000},
    irpp:{abatt:20, plafondAbatt:10000000, deduireCotis:true},
    heuresMois:173.33, joursMois:26, hs1:25, hs2:50, seuilHs1:32, retenirRetards:false,
    congesParMois:2, debutPeriode:1, plafondAvance:50,
    mention:'Dans votre intérêt, conservez ce bulletin sans limitation de durée.'
  };
  var BAREME = [[1500000, 0, 0], [1920000, 5, 75000], [2700000, 10, 171000], [3600000, 15, 306000], [5160000, 20, 486000], [7500000, 25, 744000], [11000000, 30, 1119000], [Infinity, 35, 1669000]];
  function fusion(def, o){ var r = {}; Object.keys(def).forEach(function(k){ var d = def[k], v = o && o[k]; r[k] = (d && typeof d === 'object' && !Array.isArray(d)) ? fusion(d, v || {}) : (v === undefined || v === null || v === '' ? d : v); }); return r; }
  function paie(){
    if(!S.paie) S.paie = {};
    var P = S.paie;
    if(!P.sal) P.sal = {}; if(!P.avances) P.avances = []; if(!P.vars) P.vars = {}; if(!P.clos) P.clos = {};
    return P;
  }
  function cfg(){ var c = fusion(CFG_DEF, (S.paie && S.paie.cfg) || {}); if(!c.employeur.raison) c.employeur.raison = (S.etab && S.etab.nom) || S.settings.hopital || ''; if(!c.employeur.adresse) c.employeur.adresse = [S.etab && S.etab.adresse, S.etab && S.etab.ville].filter(Boolean).join(', '); return c; }
  function fiche(pid){ return paie().sal[pid] || null; }
  function parts(f){
    var e = Math.min(6, Math.max(0, parseInt(f.enfants, 10) || 0)), marie = f.situation === 'marie' || f.situation === 'veuf';
    if(marie) return 2 + e * 0.5;
    return e ? 2 + (e - 1) * 0.5 : 1;
  }
  function impotParPart(q){ for(var i = 0; i < BAREME.length; i++){ if(q <= BAREME[i][0]) return Math.max(0, q * BAREME[i][1] / 100 - BAREME[i][2]); } return 0; }

  /* =========================================================
     HEURES RÉELLES : chaque pointage est daté (date et heure réelles) à partir de cette version
     ========================================================= */
  var VUS = new WeakSet(), S_VU = null;
  function semer(){ (S && S.pointages || []).forEach(function(x){ VUS.add(x); }); S_VU = S; }
  function heures(){ if(!S.paieHeures) S.paieHeures = {}; return S.paieHeures; }
  function horodater(){
    if(!S || !S.pointages) return;
    if(S !== S_VU) return semer();
    var t = Date.now();
    S.pointages.forEach(function(x){
      if(VUS.has(x)) return; VUS.add(x);
      if(x.ts) return;
      x.ts = t;
      if(x.type === 'sortie') cumuler(x);
    });
  }
  function cumuler(sortie){
    var e = S.pointages.filter(function(x){ return x.pid === sortie.pid && x.type === 'entree' && x.ts && x.ts < sortie.ts && !x.paire; }).sort(function(a, b){ return b.ts - a.ts; })[0];
    if(!e) return;
    e.paire = 1;
    var min = Math.round((sortie.ts - e.ts) / 60000); if(min <= 0 || min > 36 * 60) return;
    var p = pers(sortie.pid), eq = p && typeof equipeDe === 'function' ? equipeDe(p) : null, normal = eq ? eq.duree * 60 : 480;
    var m = jourDe(e.ts).slice(0, 7), H = heures(); H[m] = H[m] || {};
    var h = H[m][sortie.pid] = H[m][sortie.pid] || {trav:0, hs:0, postes:0};
    var delai = S.settings && S.settings.delaiSup !== undefined ? +S.settings.delaiSup : 30;   // AJOUTE 0.9.5 : délai avant heures sup (Paramètres)
    h.trav += min; h.hs += (min - normal >= delai ? min - normal : 0); h.postes++;   // MODIFIE 0.9.5 : heures sup comptées depuis la fin des heures, une fois le délai passé (avant : dès la fin des heures)
    var mois = Object.keys(H).sort(); while(mois.length > 14) delete H[mois.shift()];
  }
  var saveRH0 = window.save;
  window.save = function(){ try{ horodater(); }catch(e){} return saveRH0.apply(this, arguments); };
  try{ semer(); }catch(e){}
  /* l'hôpital ouvert change (connexion, données reçues des autres ordinateurs) : on repart de ses pointages */
  setInterval(function(){ try{ if(S && S !== S_VU) semer(); }catch(e){} }, 1500);

  /* =========================================================
     ÉLÉMENTS DU MOIS (repris de VIGIE + saisie RH)
     ========================================================= */
  function congesDe(pid, m){
    return (S.conges || []).filter(function(c){ return c.pid === pid && c.statut === 'validee'; }).map(function(c){ var x = chevauche(c.du, c.au, m); return x.ok ? {c:c, j:joursOuvrables(x.du, x.au)} : null; }).filter(Boolean);
  }
  function absencesDe(pid, m){
    /* absences déclarées dans VIGIE (hors congés gérés dans l'onglet Congés) */
    var out = {just:0, attente:0, liste:[]};
    (S.absences || []).forEach(function(a){
      if(a.pid !== pid || a.conge) return;
      var x = chevauche(a.du, a.au, m); if(!x.ok) return;
      var j = joursOuvrables(x.du, x.au);
      if(a.statut === 'validee') out.just += j; else out.attente += j;
      out.liste.push({motif:a.motif, du:x.du, au:x.au, j:j, statut:a.statut});
    });
    return out;
  }
  function retardsDe(pid, m){
    var L = (S.retards || []).filter(function(r){ return r.pid === pid && String(r.date).slice(0, 7) === m; });
    return {n:L.length, min:L.reduce(function(a, r){ return a + (r.min || 0); }, 0)};
  }
  function vars(pid, m){ var V = paie().vars; return (V[m] && V[m][pid]) || {}; }
  function elements(pid, m){
    var v = vars(pid, m), h = (heures()[m] || {})[pid] || {trav:0, hs:0, postes:0}, ab = absencesDe(pid, m), rt = retardsDe(pid, m), cg = congesDe(pid, m);
    var hsAuto = Math.round(h.hs / 60 * 100) / 100, travAuto = Math.round(h.trav / 60 * 100) / 100;
    return {
      hs:v.hs !== undefined && v.hs !== '' ? num(v.hs) : hsAuto, hsAuto:hsAuto, hsSaisi:v.hs !== undefined && v.hs !== '',
      trav:v.trav !== undefined && v.trav !== '' ? num(v.trav) : travAuto, travAuto:travAuto, postes:h.postes,
      absNJ:num(v.absNJ), absJust:ab.just, absAttente:ab.attente, absListe:ab.liste,
      retards:rt.n, retardMin:rt.min,
      sansSolde:cg.filter(function(x){ return x.c.type === 'sans-solde'; }).reduce(function(a, x){ return a + x.j; }, 0),
      conges:cg.filter(function(x){ return x.c.type !== 'sans-solde'; }).reduce(function(a, x){ return a + x.j; }, 0),
      primes:(v.primes || []).filter(function(x){ return x && x.lib && num(x.mt); }), note:v.note || ''
    };
  }
  function avancesDuMois(pid, m){
    var t = 0, L = [];
    paie().avances.forEach(function(a){
      if(a.pid !== pid || a.annulee) return;
      var n = Math.max(1, parseInt(a.nb, 10) || 1), k = 0;
      for(var i = 0; i < n; i++){ if(moisPlus(a.debut, i) === m){ k = Math.round(a.mt / n); if(i === n - 1) k = a.mt - Math.round(a.mt / n) * (n - 1); } }
      if(k){ t += k; L.push({a:a, mt:k}); }
    });
    return {total:t, liste:L};
  }

  /* =========================================================
     CALCUL DU BULLETIN
     ========================================================= */
  function calculer(pid, m, cumulAvant){
    var p = pers(pid), f = fiche(pid), c = cfg(); if(!p || !f) return null;
    var e = elements(pid, m), lignes = [], ajouts = [], retenues = [];
    var base = num(f.base), horaire = f.mode === 'heure';
    var th = horaire ? num(f.tauxH) : (c.heuresMois ? base / c.heuresMois : 0);
    var tj = horaire ? th * 8 : (c.joursMois ? base / c.joursMois : 0);
    if(horaire){ lignes.push({lib:'Salaire de base (heures travaillées)', nb:e.trav, taux:th, mt:e.trav * th, d:2}); }
    else lignes.push({lib:'Salaire de base', nb:c.heuresMois, taux:th, mt:base, d:2});
    var hs1 = Math.min(e.hs, c.seuilHs1), hs2 = Math.max(0, e.hs - c.seuilHs1);
    lignes.push({lib:'Heures supplémentaires à ' + (100 + c.hs1) + ' %', nb:hs1, taux:th * (1 + c.hs1 / 100), mt:hs1 * th * (1 + c.hs1 / 100), d:2, vide:!hs1});
    lignes.push({lib:'Heures supplémentaires à ' + (100 + c.hs2) + ' %', nb:hs2, taux:th * (1 + c.hs2 / 100), mt:hs2 * th * (1 + c.hs2 / 100), d:2, vide:!hs2});
    (f.primes || []).forEach(function(x){ if(x && x.lib && num(x.mt) && x.imp !== false) lignes.push({lib:x.lib, nb:1, taux:num(x.mt), mt:num(x.mt)}); });
    e.primes.forEach(function(x){ lignes.push({lib:x.lib + ' (ce mois)', nb:1, taux:num(x.mt), mt:num(x.mt)}); });
    if(!horaire && e.absNJ) lignes.push({lib:'Absences non justifiées (retenue)', nb:e.absNJ, taux:tj, mt:-e.absNJ * tj, d:1});
    if(!horaire && e.sansSolde) lignes.push({lib:'Congé sans solde (retenue)', nb:e.sansSolde, taux:tj, mt:-e.sansSolde * tj, d:1});
    if(c.retenirRetards && e.retardMin) lignes.push({lib:'Retards (' + e.retards + ', retenue)', nb:e.retardMin / 60, taux:th, mt:-e.retardMin / 60 * th, d:2});
    lignes.forEach(function(l){ l.mt = arr(l.mt); });
    var brut = Math.max(0, lignes.reduce(function(a, l){ return a + l.mt; }, 0));
    var bC = Math.min(brut, c.cnss.plafond), bM = Math.min(brut, c.cnamgs.plafond);
    var cot = [
      {g:'CNSS', lib:'Assurance vieillesse, invalidité, décès', base:bC, tsal:c.cnss.sal, tpat:c.cnss.avid},
      {g:'CNSS', lib:'Prestations familiales', base:bC, tsal:0, tpat:c.cnss.pf},
      {g:'CNSS', lib:'Accidents du travail, maladies professionnelles', base:bC, tsal:0, tpat:c.cnss.at},
      {g:'CNAMGS', lib:'Assurance maladie', base:bM, tsal:c.cnamgs.sal, tpat:c.cnamgs.pat}
    ];
    cot.forEach(function(x){ x.psal = arr(x.base * x.tsal / 100); x.ppat = arr(x.base * x.tpat / 100); });
    var totSal = cot.reduce(function(a, x){ return a + x.psal; }, 0), totPat = cot.reduce(function(a, x){ return a + x.ppat; }, 0);
    /* IRPP : revenu annualisé, abattement de 20 %, quotient familial */
    var imposable = Math.max(0, brut - (c.irpp.deduireCotis ? totSal : 0)), np = parts(f);
    var annuel = imposable * 12, abatt = Math.min(annuel * c.irpp.abatt / 100, c.irpp.plafondAbatt), rni = Math.floor(Math.max(0, annuel - abatt) / 1000) * 1000;
    var q = rni / np, irppAn = impotParPart(q) * np, irpp = arr(irppAn / 12);
    var tcs = arr(Math.max(0, brut - c.tcs.seuil) * c.tcs.taux / 100);
    var av = avancesDuMois(pid, m);
    if(av.total) retenues.push({lib:'Retenue pour avance sur salaire', mt:av.total});
    (f.primes || []).forEach(function(x){ if(x && x.lib && num(x.mt) && x.imp === false) ajouts.push({lib:x.lib, mt:arr(num(x.mt))}); });
    var netAvant = brut - totSal + ajouts.reduce(function(a, x){ return a + x.mt; }, 0) - av.total;
    var net = netAvant - irpp - tcs;
    var cu = cumulAvant || {brut:0, imposable:0, irpp:0, net:0};
    return {pid:pid, mois:m, calcule:new Date().toISOString(),
      sal:{nom:p.nom, prenom:p.prenom || '', matricule:p.matricule || '', fonction:p.fonction || '', service:svcNom(p.serviceId), categorie:f.categorie || '', embauche:f.embauche || p.debutValidite || '', cnss:f.cnss || '', adresse:f.adresse || '', situation:f.situation || 'celibataire', enfants:+f.enfants || 0, parts:np, paiement:f.paiement || 'Virement', horaire:horaire},
      e:{hs:e.hs, trav:e.trav, absNJ:e.absNJ, absJust:e.absJust, conges:e.conges, retards:e.retards},
      lignes:lignes, brut:brut, cot:cot, totSal:totSal, totPat:totPat, ajouts:ajouts, retenues:retenues,
      imposable:imposable, irpp:irpp, tauxIrpp:imposable ? irpp / imposable * 100 : 0, tcs:tcs, netAvant:netAvant, net:net, cout:brut + totPat + ajouts.reduce(function(a, x){ return a + x.mt; }, 0),
      cumul:{brut:cu.brut + brut, imposable:cu.imposable + imposable, irpp:cu.irpp + irpp, net:cu.net + net}};
  }

  /* ---------- clôture du mois : copie figée des bulletins (en ligne, un document par mois) ---------- */
  function idMois(m){ return (window.PP && PP.hop ? PP.hop() : 'local') + '--paie--' + (window.PP && PP.cle ? PP.cle() : 'x') + '--' + m; }
  var CACHE = {};
  async function lireClos(m){
    if(CACHE[m]) return CACHE[m];
    var loc = lsGet('vigie.paie.' + idMois(m));
    if(loc){ CACHE[m] = loc; return loc; }
    if(!(paie().clos[m])) return null;
    try{ if(window.PP && !PP.local()){ var fb = await PP.fb(), s = await fb.fs.getDoc(fb.fs.doc(fb.db, 'hopitaux', idMois(m))); if(s.exists()){ CACHE[m] = s.data().bulletins || {}; lsSet('vigie.paie.' + idMois(m), CACHE[m]); return CACHE[m]; } } }catch(e){}
    return null;
  }
  async function cumulAvant(pid, m){
    var an = m.slice(0, 4), cu = {brut:0, imposable:0, irpp:0, net:0};
    for(var k = 1; k < +m.slice(5); k++){
      var mm = an + '-' + pad(k); if(!paie().clos[mm]) continue;
      var b = await lireClos(mm), x = b && b[pid]; if(!x) continue;
      cu.brut += x.brut; cu.imposable += x.imposable; cu.irpp += x.irpp; cu.net += x.net;
    }
    return cu;
  }
  async function bulletin(pid, m){
    if(paie().clos[m]){ var b = await lireClos(m); if(b && b[pid]) return b[pid]; }
    return calculer(pid, m, await cumulAvant(pid, m));
  }

  /* =========================================================
     PAGE « PAIE »
     ========================================================= */
  var ETAT = {vue:'bulletins', mois:moisCourant(), cvue:'demandes'};
  RH.ETAT = ETAT;
  RH.vue = function(v){ ETAT.vue = v; vPaie(); };
  RH.mois = function(m){ if(m) ETAT.mois = m; vPaie(); };
  function salaries(){ return (S.personnel || []).filter(function(p){ return !p.finValidite || p.finValidite >= ETAT.mois + '-01'; }).sort(function(a, b){ return String(a.nom).localeCompare(b.nom); }); }
  function vPaie(){
    var v = document.getElementById('view'); if(!v) return;
    if(!estRH()){ v.innerHTML = '<div class="card">Cette page est réservée aux Ressources humaines et à la direction.</div>'; return; }
    var T = [['bulletins', 'Bulletins du mois'], ['salaries', 'Fiches de paie des salariés'], ['avances', 'Avances sur salaire'], ['livre', 'Livre de paie'], ['config', 'Configuration des bulletins']];
    var but = {
      bulletins:"préparer la paie du mois : VIGIE reprend les heures travaillées, les heures supplémentaires, les absences, les congés et les avances, puis calcule le bulletin de chaque salarié.",
      salaries:"enregistrer pour chaque salarié son salaire de base, ses primes et sa situation de famille (pour l'impôt).",
      avances:"accorder une avance sur salaire ; elle est retenue automatiquement sur les bulletins suivants.",
      livre:"voir et exporter le récapitulatif de la paie du mois et les montants à déclarer (CNSS, CNAMGS, impôts).",
      config:"régler l'en-tête des bulletins (employeur) et les taux de cotisation, d'impôt et de majoration des heures supplémentaires."
    };
    var clos = paie().clos[ETAT.mois];
    v.innerHTML = intro(but[ETAT.vue], ETAT.vue === 'bulletins' ? "compléter les éléments du mois, voir et imprimer chaque bulletin (PDF), puis clôturer la paie du mois." : '') +
      '<div class="pp-tabs">' + T.map(function(x){ return '<button class="' + (ETAT.vue === x[0] ? 'on' : '') + '" onclick="RH.vue(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div>' +
      (['bulletins', 'livre'].indexOf(ETAT.vue) > -1 ? '<div class="pp-bar"><label class="row" style="gap:6px;font-weight:600">Mois de paie <input type="month" value="' + ETAT.mois + '" onchange="RH.mois(this.value)" style="padding:7px;border:1px solid #cfd9e2;border-radius:8px"></label>' + (clos ? '<span class="pill" style="--c:#1f9d55"><i></i>Paie clôturée le ' + frD(clos.le) + ' par ' + esc(clos.par) + '</span>' : '<span class="pill" style="--c:#f08c1a"><i></i>Paie en préparation</span>') + '<span class="sp"></span></div>' : '') +
      '<div id="rh_corps"></div>';
    var c = document.getElementById('rh_corps');
    ({bulletins:vBulletins, salaries:vSalaries, avances:vAvances, livre:vLivre, config:vConfig})[ETAT.vue](c);
  }

  /* ---------- Bulletins du mois ---------- */
  async function vBulletins(c){
    var m = ETAT.mois, L = salaries(), clos = paie().clos[m], sansFiche = L.filter(function(p){ return !fiche(p.id); });
    var rows = [], tot = {brut:0, net:0, cout:0, n:0};
    for(var i = 0; i < L.length; i++){
      var p = L[i], b = fiche(p.id) ? await bulletin(p.id, m) : null;
      if(b){ tot.brut += b.brut; tot.net += b.net; tot.cout += b.cout; tot.n++; }
      rows.push({p:p, b:b, e:fiche(p.id) ? elements(p.id, m) : null});
    }
    if(!c.isConnected) return;
    var attente = rows.filter(function(r){ return r.e && r.e.absAttente; });
    var h = '<div class="pp-kpis"><div class="pp-kpi"><b>' + tot.n + ' / ' + L.length + '</b><span>Salariés avec une fiche de paie</span></div><div class="pp-kpi"><b>' + F(tot.brut) + '</b><span>Masse salariale brute</span></div><div class="pp-kpi"><b>' + F(tot.net) + '</b><span>Total net à payer</span></div><div class="pp-kpi"><b>' + F(tot.cout) + '</b><span>Coût total employeur</span></div></div>';
    if(sansFiche.length) h += '<div class="pp-warn"><b>' + sansFiche.length + ' salarié' + (sansFiche.length > 1 ? 's' : '') + ' sans fiche de paie</b> (salaire de base non renseigné) : <a href="#" onclick="RH.vue(\'salaries\');return false">compléter les fiches</a>.</div>';
    if(attente.length && !clos) h += '<div class="pp-warn"><b>Absences en attente de justificatif :</b> ' + attente.map(function(r){ return esc(nomP(r.p)) + ' (' + r.e.absAttente + ' j)'; }).join(', ') + '. Faites-les valider avant de clôturer, ou indiquez les jours non justifiés dans les éléments du mois.</div>';
    h += '<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;flex:1;font-size:16px">Paie de ' + nomMois(m) + '</h2>' +
      (tot.n ? '<button class="btn" onclick="RH.imprimerTous()">Imprimer tous les bulletins</button>' : '') +
      (!clos && tot.n ? '<button class="btn pri" onclick="RH.cloturer()">Clôturer la paie du mois</button>' : '') + (clos && USER.role !== 'chef' ? '<button class="btn" onclick="RH.rouvrir()">Rouvrir le mois</button>' : '') + '</div>' +
      '<div style="overflow-x:auto"><table class="pp-tbl rh-tbl"><tr><th>Salarié</th><th>Service</th><th>Heures sup</th><th>Absences</th><th>Congés</th><th>Avance</th><th>Brut</th><th>Net à payer</th><th></th></tr>' +
      rows.map(function(r){
        var p = r.p, b = r.b, e = r.e;
        if(!b) return '<tr><td><b>' + esc(nomP(p)) + '</b><div class="mute">' + esc(p.matricule || '') + '</div></td><td>' + esc(svcNom(p.serviceId)) + '</td><td colspan="6"><span class="mute">Fiche de paie à compléter</span></td><td style="text-align:right"><button class="btn sm" onclick="RH.editerFiche(\'' + p.id + '\')">Compléter</button></td></tr>';
        var av = avancesDuMois(p.id, m).total;
        return '<tr><td><b>' + esc(nomP(p)) + '</b><div class="mute">' + esc(p.matricule || '') + '</div></td><td>' + esc(svcNom(p.serviceId)) + '</td><td>' + fx(b.e.hs, 2) + ' h</td><td>' + (b.e.absNJ ? '<b style="color:#b42318">' + b.e.absNJ + ' j non just.</b>' : '') + (b.e.absJust ? (b.e.absNJ ? '<br>' : '') + b.e.absJust + ' j justifiés' : '') + (e && e.absAttente && !clos ? '<br><span style="color:#c46a00">' + e.absAttente + ' j en attente</span>' : '') + (!b.e.absNJ && !b.e.absJust && !(e && e.absAttente) ? '<span class="mute">0</span>' : '') + '</td><td>' + (b.e.conges ? b.e.conges + ' j' : '<span class="mute">0</span>') + '</td><td>' + (av ? F(av) : '<span class="mute">0</span>') + '</td><td>' + F(b.brut) + '</td><td><b>' + F(b.net) + '</b></td>' +
          '<td style="text-align:right;white-space:nowrap">' + (!clos ? '<button class="btn sm" onclick="RH.elements(\'' + p.id + '\')">Éléments du mois</button> ' : '') + '<button class="btn sm pri" onclick="RH.voir(\'' + p.id + '\')">Bulletin</button></td></tr>';
      }).join('') + '</table></div>' +
      '<div class="pp-note">Heures sup : calculées d\'après les entrées et sorties pointées (au-delà de la durée de l\'équipe), modifiables dans « Éléments du mois ». Absences : celles déclarées et validées dans VIGIE. Congés : ceux validés dans l\'onglet Congés.</div></div>';
    c.innerHTML = h;
  }
  RH.elements = function(pid){
    var p = pers(pid), m = ETAT.mois, e = elements(pid, m), v = vars(pid, m), f = fiche(pid) || {};
    var pr = (v.primes || []).concat([{lib:'', mt:''}, {lib:'', mt:''}]).slice(0, Math.max(2, (v.primes || []).length + 1));
    modal('Éléments du mois : ' + esc(nomP(p)) + ' (' + nomMois(m) + ')',
      '<div class="pp-cfg"><div class="pp-note" style="margin-top:0">Repris de VIGIE pour ' + nomMois(m) + ' : ' + e.postes + ' poste' + (e.postes > 1 ? 's' : '') + ' pointé' + (e.postes > 1 ? 's' : '') + ', ' + fx(e.travAuto, 2) + ' h travaillées, ' + fx(e.hsAuto, 2) + ' h sup ; ' + e.absJust + ' j d\'absence justifiée, ' + e.absAttente + ' j en attente de justificatif ; ' + e.retards + ' retard' + (e.retards > 1 ? 's' : '') + ' (' + e.retardMin + ' min) ; ' + e.conges + ' j de congé' + (e.sansSolde ? ', ' + e.sansSolde + ' j sans solde' : '') + '.</div>' +
      (e.absListe.length ? '<table class="pp-tbl" style="margin:8px 0"><tr><th>Absence</th><th>Du</th><th>Au</th><th>Jours</th><th>Statut</th></tr>' + e.absListe.map(function(a){ return '<tr><td>' + esc(a.motif) + '</td><td>' + frD(a.du) + '</td><td>' + frD(a.au) + '</td><td>' + a.j + '</td><td>' + (a.statut === 'validee' ? 'Validée (payée)' : 'En attente') + '</td></tr>'; }).join('') + '</table>' : '') +
      (f.mode === 'heure' ? '<label>Heures travaillées (payées à l\'heure)<input type="number" step="0.25" min="0" id="rh_trav" value="' + (v.trav !== undefined && v.trav !== '' ? v.trav : e.travAuto) + '"></label>' : '') +
      '<label>Heures supplémentaires du mois<input type="number" step="0.25" min="0" id="rh_hs" value="' + (v.hs !== undefined && v.hs !== '' ? v.hs : e.hsAuto) + '"></label>' +
      (f.mode === 'heure' ? '' : '<label>Jours d\'absence non justifiée (retenus sur le salaire)<input type="number" step="0.5" min="0" id="rh_nj" value="' + (v.absNJ || 0) + '"></label>') +
      '<label>Primes ou indemnités exceptionnelles de ce mois (imposables)</label><div id="rh_pr">' + pr.map(function(x){ return '<div class="pp-unit" style="grid-template-columns:1fr 140px"><input type="text" class="rh_pl" placeholder="Libellé (ex. : prime de garde)" value="' + esc(x.lib || '') + '"><input type="number" class="rh_pm" placeholder="Montant" value="' + esc(x.mt || '') + '"></div>'; }).join('') + '</div>' +
      '<label>Note interne (facultatif)<input type="text" id="rh_note" value="' + esc(v.note || '') + '" maxlength="120"></label></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RH.enregElements(\'' + pid + '\')">Enregistrer et recalculer</button>');
  };
  RH.enregElements = function(pid){
    var m = ETAT.mois, V = paie().vars; V[m] = V[m] || {};
    var g = function(id){ var e = document.getElementById(id); return e ? e.value : undefined; };
    var x = {hs:g('rh_hs'), absNJ:num(g('rh_nj')), note:(g('rh_note') || '').trim()};
    if(g('rh_trav') !== undefined) x.trav = g('rh_trav');
    x.primes = Array.prototype.map.call(document.querySelectorAll('#rh_pr .pp-unit'), function(d){ return {lib:d.querySelector('.rh_pl').value.trim(), mt:num(d.querySelector('.rh_pm').value)}; }).filter(function(y){ return y.lib && y.mt; });
    V[m][pid] = x;
    var mois = Object.keys(V).sort(); while(mois.length > 14) delete V[mois.shift()];
    save(); closeM(); vPaie(); toast('Éléments enregistrés, bulletin recalculé.');
  };
  RH.voir = async function(pid){ var b = await bulletin(pid, ETAT.mois); if(!b) return toast('Fiche de paie à compléter.'); imprimer([b]); };
  RH.imprimerTous = async function(){
    var L = [];
    for(var p of salaries()){ if(fiche(p.id)){ var b = await bulletin(p.id, ETAT.mois); if(b) L.push(b); } }
    if(!L.length) return toast('Aucun bulletin à imprimer.');
    imprimer(L);
  };
  RH.cloturer = function(){
    var m = ETAT.mois;
    modal('Clôturer la paie de ' + nomMois(m) + ' ?', '<p>Les bulletins de ' + nomMois(m) + ' seront figés : ils ne changeront plus, même si une fiche est modifiée plus tard. Leurs montants serviront aux cumuls annuels des bulletins suivants.</p><p class="mute" style="font-size:13px">Vous pourrez rouvrir le mois si une correction est nécessaire.</p>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RH.cloturerOk()">Clôturer</button>');
  };
  RH.cloturerOk = async function(){
    var m = ETAT.mois, out = {};
    for(var p of salaries()){ if(fiche(p.id)){ var b = calculer(p.id, m, await cumulAvant(p.id, m)); if(b) out[p.id] = b; } }
    var id = idMois(m); lsSet('vigie.paie.' + id, out); CACHE[m] = out;
    paie().clos[m] = {le:new Date().toISOString(), par:USER.nom, n:Object.keys(out).length};
    journal('Paie de ' + nomMois(m) + ' clôturée (' + Object.keys(out).length + ' bulletins)');
    save(); closeM();
    try{ if(window.PP && !PP.local()){ var fb = await PP.fb(); await fb.fs.setDoc(fb.fs.doc(fb.db, 'hopitaux', id), {hopital:PP.hop(), mois:m, bulletins:JSON.parse(JSON.stringify(out))}); } }catch(e){ toast('Paie clôturée sur cet ordinateur ; envoi en ligne au prochain essai.'); }
    vPaie(); toast('Paie de ' + nomMois(m) + ' clôturée.');
  };
  RH.rouvrir = function(){
    var m = ETAT.mois;
    modal('Rouvrir la paie de ' + nomMois(m) + ' ?', '<p>Les bulletins seront recalculés avec les données actuelles. Pensez à clôturer de nouveau après vos corrections.</p>', '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RH.rouvrirOk()">Rouvrir</button>');
  };
  RH.rouvrirOk = function(){ var m = ETAT.mois; delete paie().clos[m]; delete CACHE[m]; try{ localStorage.removeItem('vigie.paie.' + idMois(m)); }catch(e){} journal('Paie de ' + nomMois(m) + ' rouverte'); save(); closeM(); vPaie(); };

  /* ---------- Fiches de paie des salariés ---------- */
  function vSalaries(c){
    var L = salaries();
    c.innerHTML = '<div class="card"><div style="overflow-x:auto"><table class="pp-tbl"><tr><th>Salarié</th><th>Fonction</th><th>Service</th><th>Rémunération</th><th>Primes fixes</th><th>Parts (impôt)</th><th></th></tr>' +
      L.map(function(p){ var f = fiche(p.id);
        return '<tr><td><b>' + esc(nomP(p)) + '</b><div class="mute">' + esc(p.matricule || '') + '</div></td><td>' + esc(p.fonction || '') + '</td><td>' + esc(svcNom(p.serviceId)) + '</td>' +
          (f ? '<td>' + (f.mode === 'heure' ? F(f.tauxH) + ' / heure' : F(f.base) + ' / mois') + '</td><td>' + ((f.primes || []).filter(function(x){ return x.lib; }).map(function(x){ return esc(x.lib) + ' : ' + F(x.mt); }).join('<br>') || '<span class="mute">Aucune</span>') + '</td><td>' + parts(f) + '</td>' : '<td colspan="3"><span class="mute">Non renseignée</span></td>') +
          '<td style="text-align:right"><button class="btn sm ' + (f ? '' : 'pri') + '" onclick="RH.editerFiche(\'' + p.id + '\')">' + (f ? 'Modifier' : 'Compléter') + '</button></td></tr>'; }).join('') +
      '</table></div>' + (L.length ? '' : '<p class="mute">Aucun salarié : ajoutez d\'abord le personnel (menu Personnel).</p>') + '</div>';
  }
  RH.editerFiche = function(pid){
    var p = pers(pid), f = fiche(pid) || {mode:'mois', base:'', situation:'celibataire', enfants:0, paiement:'Virement', primes:[]};
    var pr = (f.primes || []).concat([{lib:'', mt:'', imp:true}]);
    modal('Fiche de paie : ' + esc(nomP(p)),
      '<div class="pp-cfg"><div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">' +
      '<label>Mode de rémunération<select id="rf_mode" onchange="document.getElementById(\'rf_bm\').style.display=this.value===\'heure\'?\'none\':\'\';document.getElementById(\'rf_bh\').style.display=this.value===\'heure\'?\'\':\'none\'"><option value="mois"' + (f.mode !== 'heure' ? ' selected' : '') + '>Salaire mensuel</option><option value="heure"' + (f.mode === 'heure' ? ' selected' : '') + '>Payé à l\'heure (vacataire, gardes)</option></select></label>' +
      '<label id="rf_bm"' + (f.mode === 'heure' ? ' style="display:none"' : '') + '>Salaire de base mensuel (FCFA)<input type="number" min="0" id="rf_base" value="' + esc(f.base || '') + '"></label>' +
      '<label id="rf_bh"' + (f.mode === 'heure' ? '' : ' style="display:none"') + '>Taux horaire (FCFA)<input type="number" min="0" id="rf_th" value="' + esc(f.tauxH || '') + '"></label>' +
      '<label>Catégorie ou échelon<input type="text" id="rf_cat" value="' + esc(f.categorie || '') + '" placeholder="Ex. : Catégorie 7, échelon 2"></label>' +
      '<label>Date d\'embauche<input type="date" id="rf_emb" value="' + esc(f.embauche || p.debutValidite || '') + '"></label>' +
      '<label>N° CNSS du salarié<input type="text" id="rf_cnss" value="' + esc(f.cnss || '') + '"></label>' +
      '<label>Situation de famille<select id="rf_sit"><option value="celibataire">Célibataire, divorcé(e)</option><option value="marie"' + (f.situation === 'marie' ? ' selected' : '') + '>Marié(e)</option><option value="veuf"' + (f.situation === 'veuf' ? ' selected' : '') + '>Veuf, veuve</option></select></label>' +
      '<label>Enfants à charge<input type="number" min="0" max="20" id="rf_enf" value="' + (+f.enfants || 0) + '"></label>' +
      '<label>Mode de paiement<select id="rf_pay">' + ['Virement', 'Espèces', 'Chèque', 'Mobile money'].map(function(x){ return '<option' + (f.paiement === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<label>Adresse (facultatif)<input type="text" id="rf_adr" value="' + esc(f.adresse || '') + '"></label></div>' +
      '<label style="margin-top:12px">Primes et indemnités fixes (chaque mois)</label><div id="rf_pr">' + pr.map(primeHTML).join('') + '</div><button class="btn sm" onclick="document.getElementById(\'rf_pr\').insertAdjacentHTML(\'beforeend\',RH.primeHTML({lib:\'\',mt:\'\',imp:true}))">+ Ajouter une prime</button>' +
      '<div class="pp-note">« Imposable » : soumise aux cotisations et à l\'impôt (prime d\'ancienneté, de garde, de responsabilité…). Non cochée : indemnité non imposable ajoutée au net (transport, par exemple).</div></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RH.enregFiche(\'' + pid + '\')">Enregistrer</button>');
  };
  function primeHTML(x){ return '<div class="pp-unit" style="grid-template-columns:1fr 130px 110px 34px"><input type="text" class="rf_pl" placeholder="Libellé" value="' + esc(x.lib || '') + '"><input type="number" class="rf_pm" placeholder="Montant" value="' + esc(x.mt || '') + '"><label class="opt" style="margin:0;font-weight:500"><input type="checkbox" class="rf_pi"' + (x.imp !== false ? ' checked' : '') + '> Imposable</label><button class="btn sm dan" onclick="this.parentNode.remove()">×</button></div>'; }
  RH.primeHTML = primeHTML;
  RH.enregFiche = function(pid){
    var g = function(id){ return (document.getElementById(id) || {}).value || ''; };
    var mode = g('rf_mode'), f = {mode:mode, base:num(g('rf_base')), tauxH:num(g('rf_th')), categorie:g('rf_cat').trim(), embauche:g('rf_emb'), cnss:g('rf_cnss').trim(), situation:g('rf_sit'), enfants:Math.max(0, parseInt(g('rf_enf'), 10) || 0), paiement:g('rf_pay'), adresse:g('rf_adr').trim()};
    if(mode === 'heure' ? !f.tauxH : !f.base) return toast(mode === 'heure' ? 'Indiquez le taux horaire.' : 'Indiquez le salaire de base.');
    f.primes = Array.prototype.map.call(document.querySelectorAll('#rf_pr .pp-unit'), function(d){ return {lib:d.querySelector('.rf_pl').value.trim(), mt:num(d.querySelector('.rf_pm').value), imp:d.querySelector('.rf_pi').checked}; }).filter(function(x){ return x.lib && x.mt; });
    paie().sal[pid] = f; journal('Fiche de paie de ' + nomP(pers(pid)) + ' enregistrée');
    save(); closeM(); vPaie(); toast('Fiche de paie enregistrée.');
  };

  /* ---------- Avances sur salaire ---------- */
  function vAvances(c){
    var L = paie().avances.slice().sort(function(a, b){ return b.date < a.date ? -1 : 1; }), m0 = moisCourant();
    c.innerHTML = '<div class="grid" style="grid-template-columns:2fr 1fr;align-items:start" id="rh_avg"><div class="card"><h2 style="margin-top:0;font-size:16px">Avances accordées</h2>' +
      (L.length ? '<div style="overflow-x:auto"><table class="pp-tbl"><tr><th>Date</th><th>Salarié</th><th>Montant</th><th>Retenue</th><th>Reste à retenir</th><th>Accordée par</th><th></th></tr>' + L.map(function(a){
        var n = Math.max(1, +a.nb || 1), passe = 0; for(var i = 0; i < n; i++) if(moisPlus(a.debut, i) < m0) passe++;
        var reste = a.annulee ? 0 : Math.max(0, a.mt - Math.round(a.mt / n) * passe);
        return '<tr><td>' + frD(a.date) + '</td><td><b>' + esc(nomP(pers(a.pid))) + '</b></td><td>' + F(a.mt) + '</td><td>' + (n > 1 ? n + ' mois dès ' : '') + nomMois(a.debut) + '</td><td>' + (a.annulee ? '<span class="mute">Annulée</span>' : reste ? F(reste) : '<span class="pill" style="--c:#1f9d55"><i></i>Soldée</span>') + '</td><td>' + esc(a.par || '') + '</td><td>' + (!a.annulee && reste === a.mt ? '<button class="btn sm dan" onclick="RH.annulerAvance(\'' + a.id + '\')">Annuler</button>' : '') + '</td></tr>';
      }).join('') + '</table></div>' : '<p class="mute">Aucune avance pour l\'instant.</p>') + '</div>' +
      '<div class="card pp-cfg"><h2 style="margin-top:0;font-size:16px">Accorder une avance</h2><label>Salarié<select id="ra_p"><option value="">Choisir…</option>' + salaries().filter(function(p){ return fiche(p.id); }).map(function(p){ return '<option value="' + p.id + '">' + esc(nomP(p)) + '</option>'; }).join('') + '</select></label>' +
      '<label>Montant (FCFA)<input type="number" min="0" id="ra_mt"></label><label>Date<input type="date" id="ra_d" value="' + jourDe(Date.now()) + '"></label>' +
      '<label>Retenue à partir de<input type="month" id="ra_deb" value="' + m0 + '"></label><label>Nombre de mois de retenue<input type="number" min="1" max="12" id="ra_nb" value="1"></label>' +
      '<div class="pp-note">Plafond conseillé : ' + cfg().plafondAvance + ' % du salaire de base. La retenue apparaît sur le bulletin (« Retenue pour avance sur salaire »).</div><button class="btn pri" style="width:100%;margin-top:10px" onclick="RH.ajAvance()">Enregistrer l\'avance</button>' +
      '<p class="mute" style="font-size:12px">Seuls les salariés qui ont une fiche de paie sont proposés.</p></div></div>';
    if(innerWidth < 900){ var g = document.getElementById('rh_avg'); if(g) g.style.gridTemplateColumns = '1fr'; }
  }
  RH.ajAvance = function(){
    var g = function(id){ return (document.getElementById(id) || {}).value || ''; };
    var pid = g('ra_p'), mt = num(g('ra_mt')), f = fiche(pid);
    if(!pid || !f) return toast('Choisissez le salarié.');
    if(mt <= 0) return toast('Indiquez le montant.');
    var plaf = (f.mode === 'heure' ? 0 : num(f.base)) * cfg().plafondAvance / 100;
    var go = function(){
      paie().avances.push({id:'av' + Date.now().toString(36), pid:pid, mt:Math.round(mt), date:g('ra_d') || jourDe(Date.now()), debut:g('ra_deb') || moisCourant(), nb:Math.max(1, Math.min(12, parseInt(g('ra_nb'), 10) || 1)), par:USER.nom});
      journal('Avance sur salaire de ' + F(mt) + ' à ' + nomP(pers(pid))); save(); closeM(); vPaie(); toast('Avance enregistrée.');
    };
    if(plaf && mt > plaf){ RH._go = go; return modal('Avance au-dessus du plafond', '<p>L\'avance (' + F(mt) + ') dépasse ' + cfg().plafondAvance + ' % du salaire de base (' + F(plaf) + '). Confirmer quand même ?</p>', '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RH._go()">Confirmer</button>'); }
    go();
  };
  RH.annulerAvance = function(id){ var a = paie().avances.find(function(x){ return x.id === id; }); if(!a) return; a.annulee = true; journal('Avance annulée pour ' + nomP(pers(a.pid))); save(); vPaie(); toast('Avance annulée.'); };

  /* ---------- Livre de paie ---------- */
  async function vLivre(c){
    var m = ETAT.mois, L = [];
    for(var p of salaries()){ if(fiche(p.id)){ var b = await bulletin(p.id, m); if(b) L.push(b); } }
    if(!c.isConnected) return;
    if(!L.length){ c.innerHTML = '<div class="card">Aucun bulletin pour ' + nomMois(m) + '.</div>'; return; }
    var s = function(k){ return L.reduce(function(a, b){ return a + (typeof k === 'function' ? k(b) : b[k]); }, 0); };
    var cot = function(b, g, part){ return b.cot.filter(function(x){ return x.g === g; }).reduce(function(a, x){ return a + x[part]; }, 0); };
    RH._livre = L;
    c.innerHTML = '<div class="pp-kpis"><div class="pp-kpi"><b>' + F(s(function(b){ return cot(b, 'CNSS', 'psal') + cot(b, 'CNSS', 'ppat'); })) + '</b><span>À verser à la CNSS (salarié + employeur)</span></div>' +
      '<div class="pp-kpi"><b>' + F(s(function(b){ return cot(b, 'CNAMGS', 'psal') + cot(b, 'CNAMGS', 'ppat'); })) + '</b><span>À verser à la CNAMGS</span></div>' +
      '<div class="pp-kpi"><b>' + F(s('irpp') + s('tcs')) + '</b><span>Impôts retenus (IRPP + TCS)</span></div><div class="pp-kpi"><b>' + F(s('net')) + '</b><span>Net à payer</span></div></div>' +
      '<div class="card"><div class="row" style="margin-bottom:8px"><h2 style="margin:0;flex:1;font-size:16px">Livre de paie : ' + nomMois(m) + '</h2><button class="btn" onclick="RH.exporterLivre()">Exporter (CSV)</button></div><div style="overflow-x:auto"><table class="pp-tbl"><tr><th>Matricule</th><th>Nom</th><th>Brut</th><th>CNSS sal.</th><th>CNAMGS sal.</th><th>IRPP</th><th>TCS</th><th>Avances</th><th>Net à payer</th><th>Charges employeur</th><th>Coût total</th></tr>' +
      L.map(function(b){ return '<tr><td>' + esc(b.sal.matricule) + '</td><td><b>' + esc(b.sal.prenom + ' ' + b.sal.nom) + '</b></td><td>' + f0(b.brut) + '</td><td>' + f0(cot(b, 'CNSS', 'psal')) + '</td><td>' + f0(cot(b, 'CNAMGS', 'psal')) + '</td><td>' + f0(b.irpp) + '</td><td>' + f0(b.tcs) + '</td><td>' + f0(b.retenues.reduce(function(a, x){ return a + x.mt; }, 0)) + '</td><td><b>' + f0(b.net) + '</b></td><td>' + f0(b.totPat) + '</td><td>' + f0(b.cout) + '</td></tr>'; }).join('') +
      '<tr style="font-weight:800;background:#f3f8f7"><td></td><td>Total (' + L.length + ')</td><td>' + f0(s('brut')) + '</td><td>' + f0(s(function(b){ return cot(b, 'CNSS', 'psal'); })) + '</td><td>' + f0(s(function(b){ return cot(b, 'CNAMGS', 'psal'); })) + '</td><td>' + f0(s('irpp')) + '</td><td>' + f0(s('tcs')) + '</td><td>' + f0(s(function(b){ return b.retenues.reduce(function(a, x){ return a + x.mt; }, 0); })) + '</td><td>' + f0(s('net')) + '</td><td>' + f0(s('totPat')) + '</td><td>' + f0(s('cout')) + '</td></tr></table></div><div class="pp-note">Montants en FCFA.</div></div>';
  }
  RH.exporterLivre = function(){
    var L = RH._livre || []; if(!L.length) return;
    var cot = function(b, g, part){ return b.cot.filter(function(x){ return x.g === g; }).reduce(function(a, x){ return a + x[part]; }, 0); };
    var rows = [['Mois', 'Matricule', 'Nom', 'Prénom', 'Service', 'Brut', 'CNSS salarié', 'CNAMGS salarié', 'IRPP', 'TCS', 'Avances retenues', 'Net à payer', 'CNSS employeur', 'CNAMGS employeur', 'Coût total']].concat(L.map(function(b){
      return [b.mois, b.sal.matricule, b.sal.nom, b.sal.prenom, b.sal.service, b.brut, cot(b, 'CNSS', 'psal'), cot(b, 'CNAMGS', 'psal'), b.irpp, b.tcs, b.retenues.reduce(function(a, x){ return a + x.mt; }, 0), b.net, cot(b, 'CNSS', 'ppat'), cot(b, 'CNAMGS', 'ppat'), b.cout];
    }));
    var csv = '﻿' + rows.map(function(r){ return r.map(function(x){ return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'})); a.download = 'livre_de_paie_' + ETAT.mois + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  /* ---------- Configuration des bulletins ---------- */
  function vConfig(c){
    var k = cfg(), e = k.employeur;
    var inp = function(id, v, t, step){ return '<input type="' + (t || 'number') + '"' + (step ? ' step="' + step + '"' : '') + ' id="' + id + '" value="' + esc(v) + '">'; };
    c.innerHTML = '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr));align-items:start"><div class="card pp-cfg"><h2 style="margin-top:0;font-size:16px">En-tête des bulletins (employeur)</h2>' +
      '<label>Raison sociale' + inp('rc_rs', e.raison, 'text') + '</label><label>Adresse' + inp('rc_adr', e.adresse, 'text') + '</label><label>NIF' + inp('rc_nif', e.nif, 'text') + '</label><label>N° employeur CNSS' + inp('rc_cnss', e.cnss, 'text') + '</label><label>Convention collective (facultatif)' + inp('rc_conv', e.convention, 'text') + '</label>' +
      '<div class="pp-note">Le logo de l\'établissement (menu Paramètres) apparaît en haut du bulletin.</div>' +
      '<label>Mention en bas du bulletin' + inp('rc_men', k.mention, 'text') + '</label>' +
      '<h2 style="font-size:16px;margin-top:16px">Temps de travail</h2><label>Heures payées par mois (salaire mensuel)' + inp('rc_hm', k.heuresMois, 'number', '0.01') + '</label><label>Jours ouvrables par mois (retenue d\'une journée d\'absence)' + inp('rc_jm', k.joursMois) + '</label>' +
      '<label>Majoration des premières heures sup (%)' + inp('rc_hs1', k.hs1) + '</label><label>Nombre d\'heures sup du mois à ce premier taux' + inp('rc_shs', k.seuilHs1) + '</label><label>Majoration des heures sup suivantes (%)' + inp('rc_hs2', k.hs2) + '</label>' +
      '<div class="opt"><input type="checkbox" id="rc_rr"' + (k.retenirRetards ? ' checked' : '') + '> Retenir les minutes de retard sur le salaire</div>' +
      '<div class="pp-note">Les taux de majoration dépendent de votre convention collective : vérifiez-les.</div></div>' +
      '<div class="card pp-cfg"><h2 style="margin-top:0;font-size:16px">Cotisations et impôts</h2><table class="pp-seuils"><tr><th>Cotisation</th><th>Salarié %</th><th>Employeur %</th><th>Plafond</th></tr>' +
      '<tr><td>CNSS : vieillesse, invalidité, décès</td><td>' + inp('rc_cs', k.cnss.sal, 'number', '0.01') + '</td><td>' + inp('rc_cav', k.cnss.avid, 'number', '0.01') + '</td><td rowspan="3">' + inp('rc_cpl', k.cnss.plafond) + '</td></tr>' +
      '<tr><td>CNSS : prestations familiales</td><td></td><td>' + inp('rc_cpf', k.cnss.pf, 'number', '0.01') + '</td></tr><tr><td>CNSS : accidents du travail</td><td></td><td>' + inp('rc_cat', k.cnss.at, 'number', '0.01') + '</td></tr>' +
      '<tr><td>CNAMGS : assurance maladie</td><td>' + inp('rc_ms', k.cnamgs.sal, 'number', '0.01') + '</td><td>' + inp('rc_mp', k.cnamgs.pat, 'number', '0.01') + '</td><td>' + inp('rc_mpl', k.cnamgs.plafond) + '</td></tr></table>' +
      '<label>TCS : taux (%) et part du salaire exonérée par mois</label><div class="pp-unit" style="grid-template-columns:1fr 1fr">' + inp('rc_tt', k.tcs.taux, 'number', '0.01') + inp('rc_ts', k.tcs.seuil) + '</div>' +
      '<label>IRPP : abattement (%) et plafond annuel de l\'abattement</label><div class="pp-unit" style="grid-template-columns:1fr 1fr">' + inp('rc_ia', k.irpp.abatt, 'number', '0.01') + inp('rc_ip', k.irpp.plafondAbatt) + '</div>' +
      '<div class="opt"><input type="checkbox" id="rc_id"' + (k.irpp.deduireCotis ? ' checked' : '') + '> Déduire les cotisations du salarié avant de calculer l\'IRPP</div>' +
      '<div class="pp-note">IRPP : barème progressif de 0 à 35 % appliqué au revenu annuel par part (quotient familial : 1 part pour une personne seule, 2 pour un couple, une demi-part par enfant). Taux vérifiés le 30/11/2026 (CNSS après la réforme de décembre 2025) ; à mettre à jour si la loi change.</div>' +
      '<h2 style="font-size:16px;margin-top:16px">Congés et avances</h2><label>Jours de congé acquis par mois de service' + inp('rc_cm', k.congesParMois, 'number', '0.5') + '</label><label>Début de la période de congés (mois)<select id="rc_dp">' + MOIS.map(function(x, i){ return '<option value="' + (i + 1) + '"' + (+k.debutPeriode === i + 1 ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
      '<label>Plafond conseillé des avances (% du salaire de base)' + inp('rc_pa', k.plafondAvance) + '</label>' +
      '<button class="btn pri" style="width:100%;margin-top:14px" onclick="RH.enregConfig()">Enregistrer la configuration</button></div></div>';
  }
  RH.enregConfig = function(){
    var g = function(id){ return (document.getElementById(id) || {}).value; }, ch = function(id){ return !!(document.getElementById(id) || {}).checked; };
    paie().cfg = {
      employeur:{raison:(g('rc_rs') || '').trim(), adresse:(g('rc_adr') || '').trim(), nif:(g('rc_nif') || '').trim(), cnss:(g('rc_cnss') || '').trim(), convention:(g('rc_conv') || '').trim()},
      cnss:{sal:num(g('rc_cs')), avid:num(g('rc_cav')), pf:num(g('rc_cpf')), at:num(g('rc_cat')), plafond:num(g('rc_cpl'))},
      cnamgs:{sal:num(g('rc_ms')), pat:num(g('rc_mp')), plafond:num(g('rc_mpl'))},
      tcs:{taux:num(g('rc_tt')), seuil:num(g('rc_ts'))}, irpp:{abatt:num(g('rc_ia')), plafondAbatt:num(g('rc_ip')), deduireCotis:ch('rc_id')},
      heuresMois:num(g('rc_hm')) || 173.33, joursMois:num(g('rc_jm')) || 26, hs1:num(g('rc_hs1')), hs2:num(g('rc_hs2')), seuilHs1:num(g('rc_shs')), retenirRetards:ch('rc_rr'),
      congesParMois:num(g('rc_cm')) || 2, debutPeriode:parseInt(g('rc_dp'), 10) || 1, plafondAvance:num(g('rc_pa')), mention:(g('rc_men') || '').trim()
    };
    journal('Configuration des bulletins de paie enregistrée'); save(); vPaie(); toast('Configuration enregistrée.');
  };

  /* =========================================================
     BULLETIN IMPRIMABLE (modèle en colonnes, A4)
     ========================================================= */
  function bulletinHTML(b){
    var k = cfg(), e = k.employeur, m = b.mois, logo = S.settings && S.settings.logo;
    var sit = {celibataire:'Célibataire', marie:'Marié(e)', veuf:'Veuf, veuve'}[b.sal.situation] || '';
    var L = b.lignes.filter(function(l){ return !l.vide; });
    var ligne = function(l){ return '<tr><td class="g">' + esc(l.lib) + '</td><td>' + (l.nb !== undefined ? fx(l.nb, l.d || 0) : '') + '</td><td>' + (l.taux !== undefined ? fx(l.taux, 2) : '') + '</td><td>' + f0(l.mt) + '</td></tr>'; };
    var grp = {}; b.cot.forEach(function(x){ (grp[x.g] = grp[x.g] || []).push(x); });
    return '<div class="bp"><div class="t">Bulletin de paie</div>' +
      '<div class="hd"><div><b>Employeur</b>' + (logo ? '<img src="' + logo + '" alt="">' : '') + '<div class="big">' + esc(e.raison) + '</div><div>' + esc(e.adresse) + '</div>' + (e.nif ? '<div>NIF : ' + esc(e.nif) + '</div>' : '') + (e.cnss ? '<div>N° employeur CNSS : ' + esc(e.cnss) + '</div>' : '') + (e.convention ? '<div>' + esc(e.convention) + '</div>' : '') + '<div>Période du 01/' + m.slice(5) + '/' + m.slice(0, 4) + ' au ' + frD(finMois(m)) + '</div></div>' +
      '<div><b>Salarié</b><div class="big">' + esc(b.sal.prenom + ' ' + b.sal.nom) + '</div>' + (b.sal.adresse ? '<div>' + esc(b.sal.adresse) + '</div>' : '') + '<div>Matricule : ' + esc(b.sal.matricule) + '</div><div>Emploi : ' + esc(b.sal.fonction) + ' (' + esc(b.sal.service) + ')</div>' + (b.sal.categorie ? '<div>Classification : ' + esc(b.sal.categorie) + '</div>' : '') + (b.sal.embauche ? '<div>Date d\'entrée : ' + frD(b.sal.embauche) + '</div>' : '') + (b.sal.cnss ? '<div>N° CNSS : ' + esc(b.sal.cnss) + '</div>' : '') + '<div>Situation : ' + sit + (b.sal.enfants ? ', ' + b.sal.enfants + ' enfant' + (b.sal.enfants > 1 ? 's' : '') : '') + ' (' + fx(b.sal.parts, 1) + ' part' + (b.sal.parts > 1 ? 's' : '') + ')</div><div>Payé par ' + esc(String(b.sal.paiement).toLowerCase()) + ' le ' + frD(finMois(m)) + '</div></div></div>' +
      '<table><tr class="th"><th class="g"></th><th>Nombre</th><th>Taux</th><th>Montant</th></tr>' + L.map(ligne).join('') + '<tr class="tot"><td class="g" colspan="3">SALAIRE BRUT</td><td>' + f0(b.brut) + '</td></tr></table>' +
      '<table><tr class="th"><th class="g">Cotisations et contributions sociales</th><th>Base</th><th>Taux salarié</th><th>Part salarié</th><th>Taux employeur</th><th>Part employeur</th></tr>' +
      Object.keys(grp).map(function(g){ return '<tr class="sec"><td class="g" colspan="6">' + (g === 'CNSS' ? 'CNSS (sécurité sociale)' : 'CNAMGS (assurance maladie)') + '</td></tr>' + grp[g].map(function(x){ return '<tr><td class="g">' + esc(x.lib) + '</td><td>' + f0(x.base) + '</td><td>' + (x.tsal ? fx(x.tsal, 2) + ' %' : '') + '</td><td>' + (x.psal ? f0(x.psal) : '') + '</td><td>' + fx(x.tpat, 2) + ' %</td><td>' + f0(x.ppat) + '</td></tr>'; }).join(''); }).join('') +
      '<tr class="tot"><td class="g" colspan="3">TOTAL DES COTISATIONS</td><td>' + f0(b.totSal) + '</td><td></td><td>' + f0(b.totPat) + '</td></tr></table>' +
      '<table>' + b.retenues.map(function(x){ return '<tr><td class="g">' + esc(x.lib) + '</td><td>-' + f0(x.mt) + '</td></tr>'; }).join('') + b.ajouts.map(function(x){ return '<tr><td class="g">' + esc(x.lib) + ' (non imposable)</td><td>' + f0(x.mt) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td class="g">SALAIRE NET AVANT IMPÔT SUR LE REVENU</td><td>' + f0(b.netAvant) + '</td></tr></table>' +
      '<table><tr class="th"><th class="g">Impôt sur le revenu</th><th>Base</th><th>Taux</th><th>Montant</th><th>Cumul annuel</th></tr>' +
      '<tr><td class="g">Montant net imposable</td><td></td><td></td><td>' + f0(b.imposable) + '</td><td>' + f0(b.cumul.imposable) + '</td></tr>' +
      '<tr><td class="g">IRPP retenu à la source</td><td>' + f0(b.imposable) + '</td><td>' + fx(b.tauxIrpp, 2) + ' %</td><td>' + f0(b.irpp) + '</td><td>' + f0(b.cumul.irpp) + '</td></tr>' +
      '<tr><td class="g">Taxe complémentaire sur les salaires (TCS)</td><td>' + f0(Math.max(0, b.brut - k.tcs.seuil)) + '</td><td>' + fx(k.tcs.taux, 2) + ' %</td><td>' + f0(b.tcs) + '</td><td></td></tr>' +
      '<tr class="net"><td class="g" colspan="3">SALAIRE NET À PAYER AU SALARIÉ (EN FCFA)</td><td colspan="2">' + f0(b.net) + '</td></tr></table>' +
      '<table class="pied"><tr><td class="g">Coût total pour l\'employeur</td><td>' + f0(b.cout) + '</td></tr><tr><td class="g">Cumul brut de l\'année</td><td>' + f0(b.cumul.brut) + '</td></tr><tr><td class="g">Cumul net payé de l\'année</td><td>' + f0(b.cumul.net) + '</td></tr></table>' +
      '<div class="men">' + esc(k.mention) + '</div></div>';
  }
  var CSS_BP = '@page{size:A4;margin:12mm}body{font:11px/1.35 Arial,Helvetica,sans-serif;color:#111;margin:0}.bp{max-width:760px;margin:0 auto 18px;page-break-after:always}.bp:last-child{page-break-after:auto}' +
    '.t{text-align:center;font-size:17px;font-weight:700;margin:4px 0 8px}.hd{display:grid;grid-template-columns:1fr 1fr;gap:16px;border:1px solid #999;padding:8px 10px;margin-bottom:6px}.hd b{display:block;font-size:12px;margin-bottom:2px}.hd .big{font-weight:700;font-size:12px}.hd img{float:right;width:46px;height:46px;object-fit:contain;border-radius:6px}' +
    'table{width:100%;border-collapse:collapse;margin-bottom:6px}td,th{border:1px solid #bbb;padding:3px 6px;text-align:right;font-variant-numeric:tabular-nums}td.g,th.g{text-align:left}tr.th th{background:#eef1f3;font-weight:700}tr.sec td{background:#f6f7f8;font-weight:700}tr.tot td{font-weight:700;font-size:12px}tr.net td{font-weight:800;font-size:13px;background:#eef6f4}' +
    '.pied{width:60%;margin-left:auto}.men{text-align:center;font-style:italic;color:#444;margin-top:6px}.barre{position:sticky;top:0;background:#12304a;color:#fff;padding:10px;text-align:center;font:14px Arial}.barre button{font:inherit;padding:6px 14px;margin-left:10px;cursor:pointer}@media print{.barre{display:none}}';
  function imprimer(L){
    var html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Bulletin' + (L.length > 1 ? 's' : '') + ' de paie ' + nomMois(L[0].mois) + '</title><style>' + CSS_BP + '</style></head><body><div class="barre">' + L.length + ' bulletin' + (L.length > 1 ? 's' : '') + ' de paie · ' + nomMois(L[0].mois) + '<button onclick="window.print()">Imprimer ou enregistrer en PDF</button></div>' + L.map(bulletinHTML).join('') + '</body></html>';
    var w = window.open('', '_blank');
    if(!w){ RH._html = html; return modal('Bulletin de paie', '<div style="max-height:70vh;overflow:auto"><style>' + CSS_BP.replace(/body\{[^}]*\}/, '').replace('@page{size:A4;margin:12mm}', '') + '</style>' + L.map(bulletinHTML).join('') + '</div>', '<button class="btn pri" onclick="closeM()">Fermer</button>'); }
    w.document.open(); w.document.write(html); w.document.close();
  }
  RH.bulletinHTML = bulletinHTML; RH.calculer = calculer; RH.bulletin = bulletin; RH.parts = parts; RH.impotParPart = impotParPart;

  /* =========================================================
     PAGE « CONGÉS »
     ========================================================= */
  var TYPES = {annuel:'Congé annuel', maladie:'Congé maladie', maternite:'Congé de maternité', familial:'Évènement familial', 'sans-solde':'Congé sans solde'};
  function conges(){ if(!S.conges) S.conges = []; return S.conges; }
  function visibles(){ return (S.personnel || []).filter(function(p){ return estRH() || (estChef() && p.serviceId === USER.sid); }); }
  function periode(){
    var k = cfg(), d = new Date(), deb = +k.debutPeriode || 1, an = d.getFullYear() - ((d.getMonth() + 1) < deb ? 1 : 0);
    return {du:an + '-' + pad(deb) + '-01', debutMois:an + '-' + pad(deb)};
  }
  /* Droits : jours acquis par mois de service depuis le début de la période (ou l'embauche), plus le reliquat */
  function droits(pid){
    var k = cfg(), pe = periode(), f = fiche(pid) || {}, p = pers(pid) || {}, emb = f.embauche || p.debutValidite || pe.du;
    var dep = emb > pe.du ? emb : pe.du, d0 = new Date(dep + 'T00:00:00'), now = new Date();
    var mois = Math.max(0, (now.getFullYear() - d0.getFullYear()) * 12 + now.getMonth() - d0.getMonth() + (now.getDate() >= d0.getDate() ? 0 : -1));
    var acquis = Math.round(mois * k.congesParMois * 2) / 2, reliquat = num((S.paie && S.paie.reliquats && S.paie.reliquats[pid]) || 0);
    var pris = conges().filter(function(c){ return c.pid === pid && c.type === 'annuel' && c.statut === 'validee' && c.au >= pe.du; }).reduce(function(a, c){ return a + (c.du < pe.du ? joursOuvrables(pe.du, c.au) : c.jours); }, 0);
    var demande = conges().filter(function(c){ return c.pid === pid && c.type === 'annuel' && c.statut === 'demande'; }).reduce(function(a, c){ return a + c.jours; }, 0);
    return {acquis:acquis, reliquat:reliquat, pris:pris, demande:demande, solde:acquis + reliquat - pris, depuis:dep};
  }
  RH.cvue = function(v){ ETAT.cvue = v; vConges(); };
  function vConges(){
    var v = document.getElementById('view'); if(!v) return;
    if(!estRH() && !estChef()){ v.innerHTML = '<div class="card">Page réservée aux Ressources humaines, à la direction et aux responsables de service.</div>'; return; }
    var L = conges().filter(function(c){ var p = pers(c.pid); return p && (estRH() || p.serviceId === USER.sid); }).sort(function(a, b){ return b.le < a.le ? -1 : 1; });
    var att = L.filter(function(c){ return c.statut === 'demande'; });
    var T = [['demandes', 'Demandes de congé' + (att.length ? ' (' + att.length + ')' : '')], ['soldes', 'Droits et soldes'], ['nouvelle', 'Nouvelle demande']];
    v.innerHTML = intro(estRH() ? "enregistrer les demandes de congé, les valider ou les refuser, suivre les droits de chaque salarié et imprimer la fiche de congé. Un congé validé apparaît comme absence justifiée et passe dans la paie." : "faire une demande de congé pour une personne de votre service et suivre sa réponse. La validation est faite par les Ressources humaines.", '') +
      '<div class="pp-tabs">' + T.map(function(x){ return '<button class="' + (ETAT.cvue === x[0] ? 'on' : '') + '" onclick="RH.cvue(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div><div id="rh_ccorps"></div>';
    var c = document.getElementById('rh_ccorps');
    if(ETAT.cvue === 'soldes') return vSoldes(c);
    if(ETAT.cvue === 'nouvelle') return vNouvelle(c);
    var coul = {demande:'#f08c1a', validee:'#1f9d55', refusee:'#9aa5b1'}, txt = {demande:'En attente', validee:'Validé', refusee:'Refusé'};
    c.innerHTML = '<div class="card">' + (L.length ? '<div style="overflow-x:auto"><table class="pp-tbl rh-tbl"><tr><th>Demandé le</th><th>Salarié</th><th>Service</th><th>Type</th><th>Du</th><th>Au</th><th>Jours ouvrables</th><th>Statut</th><th></th></tr>' + L.map(function(x){
      var p = pers(x.pid);
      return '<tr><td>' + frD(x.le) + '<div class="mute">' + esc(x.demandePar || '') + '</div></td><td><b>' + esc(nomP(p)) + '</b></td><td>' + esc(svcNom(p.serviceId)) + '</td><td>' + esc(TYPES[x.type] || x.type) + '</td><td>' + frD(x.du) + '</td><td>' + frD(x.au) + '</td><td>' + x.jours + '</td><td><span class="pill" style="--c:' + coul[x.statut] + '"><i></i>' + txt[x.statut] + '</span>' + (x.validePar ? '<div class="mute">' + esc(x.validePar) + ' · ' + frD(x.valideLe) + '</div>' : '') + (x.motifRefus ? '<div class="mute">' + esc(x.motifRefus) + '</div>' : '') + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' + (x.statut === 'demande' && estRH() ? '<button class="btn sm pri" onclick="RH.validerConge(\'' + x.id + '\')">Valider</button> <button class="btn sm" onclick="RH.refuserConge(\'' + x.id + '\')">Refuser</button> ' : '') + (x.statut === 'demande' && !estRH() ? '<button class="btn sm" onclick="RH.retirerConge(\'' + x.id + '\')">Retirer</button> ' : '') + (x.statut === 'validee' ? '<button class="btn sm" onclick="RH.ficheConge(\'' + x.id + '\')">Fiche de congé</button>' : '') + '</td></tr>';
    }).join('') + '</table></div>' : '<p class="mute">Aucune demande de congé.</p>') + '</div>';
  }
  function vSoldes(c){
    var P = visibles(), pe = periode();
    c.innerHTML = '<div class="card"><div class="pp-note" style="margin-top:0">Période de congés en cours depuis le ' + frD(pe.du) + ' · ' + cfg().congesParMois + ' jours ouvrables acquis par mois de service.</div><div style="overflow-x:auto"><table class="pp-tbl"><tr><th>Salarié</th><th>Service</th><th>Acquis</th><th>Reliquat antérieur</th><th>Pris</th><th>Demandés</th><th>Solde</th><th></th></tr>' +
      P.map(function(p){ var d = droits(p.id); return '<tr><td><b>' + esc(nomP(p)) + '</b></td><td>' + esc(svcNom(p.serviceId)) + '</td><td>' + d.acquis + ' j</td><td>' + d.reliquat + ' j</td><td>' + d.pris + ' j</td><td>' + (d.demande ? d.demande + ' j' : '') + '</td><td><b style="color:' + (d.solde < 0 ? '#b42318' : 'var(--navy)') + '">' + d.solde + ' j</b></td><td style="text-align:right">' + (estRH() ? '<button class="btn sm" onclick="RH.reliquat(\'' + p.id + '\')">Reliquat</button>' : '') + '</td></tr>'; }).join('') +
      '</table></div>' + (P.length ? '' : '<p class="mute">Aucun salarié.</p>') + '</div>';
  }
  RH.reliquat = function(pid){
    var d = droits(pid);
    modal('Reliquat de congés : ' + esc(nomP(pers(pid))), '<div class="pp-cfg"><label>Jours restant de la période précédente<input type="number" step="0.5" id="rh_rel" value="' + d.reliquat + '"></label></div>', '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RH.reliquatOk(\'' + pid + '\')">Enregistrer</button>');
  };
  RH.reliquatOk = function(pid){ paie(); S.paie.reliquats = S.paie.reliquats || {}; S.paie.reliquats[pid] = num(document.getElementById('rh_rel').value); save(); closeM(); vConges(); };
  function vNouvelle(c){
    var P = visibles(), j = jourDe(Date.now());
    c.innerHTML = '<div class="card pp-cfg" style="max-width:640px"><h2 style="margin-top:0;font-size:16px">Nouvelle demande de congé</h2><label>Salarié<select id="rc_p" onchange="RH.majJours()"><option value="">Choisir…</option>' + P.map(function(p){ return '<option value="' + p.id + '">' + esc(nomP(p)) + ' (' + esc(svcNom(p.serviceId)) + ')</option>'; }).join('') + '</select></label>' +
      '<label>Type de congé<select id="rc_t" onchange="RH.majJours()">' + Object.keys(TYPES).map(function(k){ return '<option value="' + k + '">' + TYPES[k] + '</option>'; }).join('') + '</select></label>' +
      '<div class="grid" style="grid-template-columns:1fr 1fr;gap:10px"><label>Du<input type="date" id="rc_du" value="' + j + '" onchange="RH.majJours()"></label><label>Au (inclus)<input type="date" id="rc_au" value="' + j + '" onchange="RH.majJours()"></label></div>' +
      '<label>Commentaire (facultatif)<input type="text" id="rc_c" maxlength="120"></label><div class="pp-note" id="rc_info"></div>' +
      '<button class="btn pri" style="width:100%;margin-top:10px" onclick="RH.demander()">' + (estRH() ? 'Enregistrer la demande' : 'Envoyer la demande aux RH') + '</button></div>';
    RH.majJours();
  }
  RH.majJours = function(){
    var i = document.getElementById('rc_info'); if(!i) return;
    var g = function(id){ return (document.getElementById(id) || {}).value; }, n = joursOuvrables(g('rc_du'), g('rc_au')), pid = g('rc_p');
    var t = n + ' jour' + (n > 1 ? 's' : '') + ' ouvrable' + (n > 1 ? 's' : '') + ' (du lundi au samedi).';
    if(pid && g('rc_t') === 'annuel'){ var d = droits(pid); t += ' Solde actuel : ' + d.solde + ' j' + (n > d.solde ? ' : la demande dépasse le solde.' : '.'); }
    if(g('rc_t') === 'sans-solde') t += ' Ces jours seront retenus sur le salaire.';
    i.textContent = t;
  };
  RH.demander = function(){
    var g = function(id){ return (document.getElementById(id) || {}).value || ''; };
    var pid = g('rc_p'), du = g('rc_du'), au = g('rc_au'), type = g('rc_t');
    if(!pid) return toast('Choisissez le salarié.');
    if(!du || !au || au < du) return toast('Vérifiez les dates : la fin doit être après le début.');
    var n = joursOuvrables(du, au); if(!n) return toast('Aucun jour ouvrable dans cette période.');
    var x = {id:'cg' + Date.now().toString(36), pid:pid, type:type, du:du, au:au, jours:n, commentaire:g('rc_c').trim(), statut:'demande', demandePar:USER.nom, le:new Date().toISOString()};
    conges().push(x); journal('Demande de congé (' + TYPES[type] + ', ' + n + ' j) pour ' + nomP(pers(pid)));
    save(); ETAT.cvue = 'demandes'; vConges(); toast(estRH() ? 'Demande enregistrée : vous pouvez la valider.' : 'Demande envoyée aux Ressources humaines.');
  };
  var MOTIF_ABS = {annuel:'Congé annuel', maladie:'Maladie (certificat médical)', maternite:'Congé de maternité', familial:'Évènement familial', 'sans-solde':'Congé sans solde'};
  RH.validerConge = function(id){
    var x = conges().find(function(c){ return c.id === id; }); if(!x || !estRH()) return;
    x.statut = 'validee'; x.validePar = USER.nom; x.valideLe = new Date().toISOString();
    /* le congé validé devient une absence justifiée dans VIGIE (couleur verte, registre des absences) */
    S.absences = S.absences || [];
    if(!S.absences.some(function(a){ return a.conge === id; })) S.absences.push({id:'a' + Date.now().toString(36), pid:x.pid, motif:MOTIF_ABS[x.type] || 'Congé annuel', du:x.du, au:x.au, statut:'validee', par:USER.nom, declarePar:x.demandePar, declareLe:x.le, valideLe:x.valideLe, conge:id});
    journal('Congé validé (' + TYPES[x.type] + ', ' + x.jours + ' j) pour ' + nomP(pers(x.pid)));
    save(); vConges(); toast('Congé validé.');
  };
  RH.refuserConge = function(id){
    modal('Refuser la demande', '<div class="pp-cfg"><label>Motif du refus (facultatif)<input type="text" id="rh_mr" maxlength="120"></label></div>', '<button class="btn" onclick="closeM()">Annuler</button><button class="btn dan" onclick="RH.refuserOk(\'' + id + '\')">Refuser</button>');
  };
  RH.refuserOk = function(id){ var x = conges().find(function(c){ return c.id === id; }); if(!x) return closeM(); x.statut = 'refusee'; x.validePar = USER.nom; x.valideLe = new Date().toISOString(); x.motifRefus = (document.getElementById('rh_mr') || {}).value || ''; journal('Congé refusé pour ' + nomP(pers(x.pid))); save(); closeM(); vConges(); toast('Demande refusée.'); };
  RH.retirerConge = function(id){ var L = conges(), i = L.findIndex(function(c){ return c.id === id && c.statut === 'demande'; }); if(i < 0) return; L.splice(i, 1); save(); vConges(); toast('Demande retirée.'); };
  RH.ficheConge = function(id){
    var x = conges().find(function(c){ return c.id === id; }); if(!x) return;
    var p = pers(x.pid), d = droits(x.pid), e = cfg().employeur, logo = S.settings && S.settings.logo, f = fiche(x.pid) || {};
    var reprise = (function(){ var t = new Date(x.au + 'T00:00:00'); do{ t.setDate(t.getDate() + 1); } while(t.getDay() === 0); return jourDe(t.getTime()); })();
    var html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fiche de congé</title><style>@page{size:A4;margin:16mm}body{font:12px/1.5 Arial,sans-serif;color:#111;max-width:720px;margin:0 auto}h1{text-align:center;font-size:18px;margin:18px 0}.hd{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #12304a;padding-bottom:8px}.hd img{width:56px;height:56px;object-fit:contain}table{width:100%;border-collapse:collapse;margin:10px 0}td,th{border:1px solid #bbb;padding:6px 8px;text-align:left}th{background:#eef1f3;width:40%}.sig{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-top:40px}.sig div{border-top:1px solid #555;padding-top:6px;text-align:center;min-height:70px}.barre{background:#12304a;color:#fff;padding:10px;text-align:center}.barre button{margin-left:10px;padding:6px 14px}@media print{.barre{display:none}}</style></head><body>' +
      '<div class="barre">Fiche de congé<button onclick="window.print()">Imprimer ou enregistrer en PDF</button></div><div class="hd"><div><b>' + esc(e.raison) + '</b><br>' + esc(e.adresse) + '</div>' + (logo ? '<img src="' + logo + '" alt="">' : '') + '</div><h1>FICHE DE CONGÉ</h1>' +
      '<table><tr><th>Nom et prénom</th><td>' + esc(nomP(p)) + '</td></tr><tr><th>Matricule</th><td>' + esc(p.matricule || '') + '</td></tr><tr><th>Fonction</th><td>' + esc(p.fonction || '') + '</td></tr><tr><th>Service</th><td>' + esc(svcNom(p.serviceId)) + '</td></tr>' + (f.embauche ? '<tr><th>Date d\'entrée</th><td>' + frD(f.embauche) + '</td></tr>' : '') + '</table>' +
      '<table><tr><th>Nature du congé</th><td>' + esc(TYPES[x.type]) + '</td></tr><tr><th>Date de départ</th><td>' + frD(x.du) + '</td></tr><tr><th>Dernier jour de congé</th><td>' + frD(x.au) + '</td></tr><tr><th>Date de reprise</th><td>' + frD(reprise) + '</td></tr><tr><th>Nombre de jours ouvrables</th><td>' + x.jours + '</td></tr>' +
      (x.type === 'annuel' ? '<tr><th>Droits acquis sur la période</th><td>' + d.acquis + ' j (+ reliquat ' + d.reliquat + ' j)</td></tr><tr><th>Solde après ce congé</th><td>' + d.solde + ' j</td></tr>' : '') +
      (x.commentaire ? '<tr><th>Commentaire</th><td>' + esc(x.commentaire) + '</td></tr>' : '') + '<tr><th>Demandé par</th><td>' + esc(x.demandePar || '') + ', le ' + frD(x.le) + '</td></tr><tr><th>Validé par</th><td>' + esc(x.validePar || '') + ', le ' + frD(x.valideLe) + '</td></tr></table>' +
      '<div class="sig"><div>Le salarié</div><div>Le chef de service</div><div>Les Ressources humaines</div></div></body></html>';
    var w = window.open('', '_blank'); if(!w) return toast('Autorisez l\'ouverture des fenêtres pour imprimer la fiche.');
    w.document.open(); w.document.write(html); w.document.close();
  };
  RH.droits = droits; RH.joursOuvrables = joursOuvrables;

  /* =========================================================
     BRANCHEMENT
     ========================================================= */
  var renderRH0 = window.render;
  window.render = function(){
    if(USER && (VIEW === 'paie' || VIEW === 'conges')){
      var v0 = VIEW; VIEW = 'dash';
      try{ renderRH0(); }catch(e){} finally { VIEW = v0; }
      try{ nav(); }catch(e){}
      var t = document.getElementById('title'); if(t && t.firstChild) t.firstChild.textContent = v0 === 'paie' ? 'Paie' : 'Congés';
      var bk = document.getElementById('back'); if(bk) bk.style.display = HIST.length ? '' : 'none';
      if(v0 === 'paie') vPaie(); else vConges();
      return;
    }
    return renderRH0.apply(this, arguments);
  };
  /* Aide : thèmes Paie et Congés pour la RH et les responsables */
  var aideRH0 = window.aide;
  window.aide = function(){
    var r = aideRH0.apply(this, arguments);
    try{
      var bd = document.querySelector('#modal .bd'); if(!bd || !USER) return r;
      var g = [];
      if(estRH()) g.push({t:'Préparer la paie du mois', e:['Menu « Paie », onglet « Fiches de paie des salariés » : salaire de base, primes, situation de famille de chaque salarié.', 'Onglet « Bulletins du mois » : VIGIE reprend les heures sup pointées, les absences validées, les congés et les avances.', 'Bouton « Éléments du mois » pour corriger les heures sup, indiquer les jours d\'absence non justifiée ou une prime exceptionnelle.', 'Bouton « Bulletin » pour voir et imprimer (ou enregistrer en PDF), puis « Clôturer la paie du mois ».']});
      if(estRH() || estChef()) g.push({t:'Demander et valider un congé', e:['Menu « Congés », onglet « Nouvelle demande » : salarié, type, dates (les jours ouvrables sont calculés).', estRH() ? 'Onglet « Demandes de congé » : « Valider » ou « Refuser ». Un congé validé devient une absence justifiée et passe dans la paie.' : 'La RH valide ou refuse ; la réponse s\'affiche dans « Demandes de congé ».', 'Onglet « Droits et soldes » : jours acquis, pris et restants de chaque salarié.', 'Congé validé : bouton « Fiche de congé » pour l\'imprimer et la faire signer.']});
      if(g.length) bd.insertAdjacentHTML('beforeend', g.map(function(s){ return '<details class="vg-det"><summary>' + s.t + '</summary><ol>' + s.e.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ol></details>'; }).join(''));
    }catch(e){}
    return r;
  };
  /* Session rouverte sur Paie ou Congés après actualisation */
  try{
    var ses = JSON.parse(sessionStorage.getItem('vigie.session') || 'null');
    if(USER && ses && (ses.vue === 'paie' || ses.vue === 'conges') && ROLES[USER.role] && ROLES[USER.role].menu.indexOf(ses.vue) > -1){ VIEW = ses.vue; render(); }
  }catch(e){}
})();
