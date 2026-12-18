/* =====================================================================
   VIGIE 0.9.8 — RAPPORTS D'ACTIVITÉ ET TABLEAUX DE BORD (cahier des charges §3.4)
   AJOUTE (14/12/2026) : module entier.
   Page « Rapports d'activité » : par jour, par semaine ou par mois, chiffres agrégés (aucun nom de patient) :
   - patients (venues, patients distincts, nouveaux dossiers, hommes / femmes) ;
   - consultations par médecin et par service (spécialité) ;
   - examens demandés et résultats rendus, par examen ;
   - hospitalisations (entrées, journées, durée moyenne) et taux d'occupation des lits ;
   - sorties par issue ; recettes (par service, par mode, part CNAMGS, part des assurances).
   Impression et export Excel (fichier CSV, séparateur « ; », lisible par Excel).
   Droits : DG, administrateur et DAF voient tout l'hôpital ; chef de service et major voient leur service.
   Données : S.dossiers (venues : debut, fin, issue, medNom, spec, cs, dem, res, trajet, litU), S.caisse (reçus,
   annulations), S.litsSvc (lits déclarés par service). v.litU = service du lit, noté à l'entrée en hospitalisation.
   ===================================================================== */
(function(){
  if(!window.PP || !PP.I || !PP.H || !window.EN || typeof ROLES === 'undefined') return;   // ROLES, MENU, ICON : constantes globales
  var I = PP.I, H = PP.H;
  var RP = window.RP = {};
  var TOUT = ['dg', 'admin', 'daf'], SERVICE = ['chef', 'major'];   // tout l'hôpital / leur service
  var ST = {per:'mois', date:''};
  var F = EN.F;
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  function iso(d){ return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function norm(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); }
  function role(){ return USER ? USER.role : ''; }
  function autorise(){ return TOUT.indexOf(role()) > -1 || (SERVICE.indexOf(role()) > -1 && !!USER.sid); }
  function monService(){ return SERVICE.indexOf(role()) > -1 ? (S.services || []).find(function(s){ return s.id === USER.sid; }) || null : null; }

  /* ---------------------------------------------------------------- période */
  function periode(per, date){
    var d = /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? new Date(date + 'T00:00:00') : new Date(); d.setHours(0, 0, 0, 0);
    var a = new Date(d), b;
    if(per === 'jour'){ b = new Date(a); b.setDate(b.getDate() + 1); }
    else if(per === 'semaine'){ a.setDate(a.getDate() - ((a.getDay() + 6) % 7)); b = new Date(a); b.setDate(b.getDate() + 7); }   // du lundi au dimanche
    else { a.setDate(1); b = new Date(a); b.setMonth(b.getMonth() + 1); per = 'mois'; }
    var fin = new Date(b.getTime() - 1);
    var lib = per === 'jour' ? 'Journée du ' + a.toLocaleDateString('fr-FR') : per === 'semaine' ? 'Semaine du ' + a.toLocaleDateString('fr-FR') + ' au ' + fin.toLocaleDateString('fr-FR') : 'Mois de ' + a.toLocaleDateString('fr-FR', {month:'long', year:'numeric'});
    return {per:per, a:a.getTime(), b:b.getTime(), lib:lib, jours:Math.round((b - a) / 864e5)};
  }
  RP.periode = periode;

  /* ---------------------------------------------------------------- calcul */
  function dans(t, P){ return !!t && t >= P.a && t < P.b; }
  function plus(m, k, n){ m[k] = (m[k] || 0) + (n === undefined ? 1 : n); }
  function liste(m){ return Object.keys(m).map(function(k){ return [k, m[k]]; }).sort(function(x, y){ return y[1] - x[1] || (x[0] < y[0] ? -1 : 1); }); }
  function sejours(v){   // séjours en hospitalisation d'une venue : [{t0, t1}]
    var tr = v.trajet || [], L = [];
    tr.forEach(function(e, i){ if(e.s === 'hospit') L.push({t0:e.t0, t1:(tr[i + 1] && tr[i + 1].t0) || v.fin || Date.now()}); });
    return L;
  }
  function duService(v, svc){   // venue rattachée au service (spécialité de la consultation, ou lit du service)
    if(!svc) return true;
    var n = norm(svc.nom), s = norm(v.spec);
    return v.litU === svc.id || (!!s && !!n && (s === n || s.indexOf(n) > -1 || n.indexOf(s) > -1));
  }
  function litsDe(sid){ var d = (S.litsSvc || {})[sid]; return d && d.lits ? d.lits.filter(function(l){ return !l.hs; }).length : 0; }
  RP.calcul = function(P, svc){
    var D = EN.D(), r = {venues:0, patients:0, nouveaux:0, h:0, f:0, cs:0, parMed:{}, parSvc:{}, ex:{}, nbEx:0, nbRes:0, hospE:0, journees:0, issues:{}, sorties:0,
      rec:{net:0, parSvc:{}, parMode:{}, cnamgs:0, assur:{}, recus:0, annul:0}, lits:0, occ:0, occNow:0};
    var vus = {};
    Object.keys(D).forEach(function(id){
      var d = D[id], V = d.venues || [], prem = V.reduce(function(m, v){ return Math.min(m, v.debut || Infinity); }, Infinity);
      V.forEach(function(v){
        if(!duService(v, svc)) return;
        if(dans(v.debut, P)){
          r.venues++; if(!vus[id]){ vus[id] = 1; r.patients++; if(d.sexe === '01') r.h++; else if(d.sexe === '02') r.f++; }
          if(v.debut === prem) r.nouveaux++;
          if(v.medNom){ r.cs++; plus(r.parMed, v.medNom); plus(r.parSvc, v.spec || 'Non précisé'); }   // une venue = une consultation demandée
        }
        (v.dem || []).forEach(function(x){ if(dans(x.t, P)) (x.ex || []).forEach(function(e){ plus(r.ex, e); r.nbEx++; }); });
        (v.res || []).forEach(function(x){ if(dans(x.t, P)) r.nbRes++; });
        sejours(v).forEach(function(s){
          if(dans(s.t0, P)) r.hospE++;
          var a = Math.max(s.t0, P.a), b = Math.min(s.t1, P.b, Date.now()); if(b > a) r.journees += (b - a) / 864e5;
        });
        if(dans(v.fin, P)){ r.sorties++; plus(r.issues, LIB_ISSUE[v.issue] || v.issue || 'Sortie'); }
      });
    });
    // lits : déclarés par les services (hors service), occupation de la période et occupation actuelle
    var sids = svc ? [svc.id] : Object.keys(S.litsSvc || {});
    r.lits = sids.reduce(function(a, s){ return a + litsDe(s); }, 0);
    var jPer = Math.max(0, (Math.min(P.b, Date.now()) - P.a) / 864e5);
    r.occ = r.lits && jPer ? Math.min(100, Math.round(r.journees / (r.lits * jPer) * 100)) : 0;
    Object.keys(I.ST.pts).forEach(function(k){ var p = I.ST.pts[k]; if(p && !p.fin && p.lit && sids.indexOf(p.lit.u) > -1) r.occNow++; });
    r.journees = Math.round(r.journees * 10) / 10;
    // recettes : reçus de la période moins annulations validées pendant la période (tout l'hôpital uniquement)
    if(!svc && window.CA){
      var c = S.caisse || {}, R = (c.recus || []).filter(function(x){ return dans(x.t, P); }), A = (c.annul || []).filter(function(a){ return a.etat === 'validee' && dans(a.tv, P); });
      r.rec.recus = R.length; r.rec.annul = A.length;
      // SUPPRIME 0.9.9 (2 lignes) : … if(+l.partA > 0) plus(r.rec.assur, l.org || 'Assurance', +l.partA) … ; … if(+a.partA > 0) plus(r.rec.assur, a.org || 'Assurance', -a.partA) …
      function assurs(l, s){ if(Array.isArray(l.parts)) l.parts.forEach(function(q){ if(!q.c && +q.mt > 0) plus(r.rec.assur, q.org, s * q.mt); }); else if(+l.partA > 0) plus(r.rec.assur, l.org || 'Assurance', s * l.partA); }   // AJOUTE 0.9.9 : parts des complémentaires (la CNAMGS est comptée à part)
      // SUPPRIME 1.0 : R.forEach(function(x){ r.rec.net += x.total; plus(r.rec.parMode, x.mode, x.total); … (un paiement « Déduire de l'avance » était compté une 2e fois)
      R.forEach(function(x){ var av = x.mode === (CA.AV || 'Avance du patient'); if(!av){ r.rec.net += x.total; plus(r.rec.parMode, x.mode, x.total); } x.lignes.forEach(function(l){ plus(r.rec.parSvc, l.svc || 'Autre', l.mt); r.rec.cnamgs += +l.partC || 0; assurs(l, 1); }); });   // MODIFIE 0.9.9 : chaque assurance complémentaire de la ligne (2 possibles)
      // SUPPRIME 1.0 : A.forEach(function(a){ r.rec.net -= a.mt; plus(r.rec.parMode, a.mode, -a.mt); …
      A.forEach(function(a){ if(a.mode !== (CA.AV || 'Avance du patient')){ r.rec.net -= a.mt; plus(r.rec.parMode, a.mode, -a.mt); } r.rec.cnamgs -= +a.partC || 0; assurs(a, -1); });   // MODIFIE 0.9.9
      var AJ = (c.ajust || []).filter(function(a){ return a.etat === 'validee' && dans(a.tv, P); });   // AJOUTE 1.0 : réductions et annulations validées par le DG
      r.rec.dg = {nb:AJ.length, reduc:AJ.filter(function(a){ return a.type === 'reduire'; }).reduce(function(s, a){ return s + a.totAvant - (a.totApresV || 0); }, 0), annul:AJ.filter(function(a){ return a.type === 'annuler'; }).reduce(function(s, a){ return s + a.totAvant; }, 0), remb:AJ.reduce(function(s, a){ return s + (a.totRemb || 0); }, 0)};   // AJOUTE 1.0
    }
    return r;
  };
  var LIB_ISSUE = {sortie:'Retour à domicile', hospit:'Sortie après hospitalisation', externe:'Orienté vers un autre établissement', transfert:'Transfert vers un autre établissement', deces:'Décès', contre_avis:'Sortie contre avis médical', fugue:'Départ sans autorisation', autre:'Autre motif'};   // mêmes libellés que la page Parcours patient

  /* ---------------------------------------------------------------- affichage */
  function tab(t, L, f){ return '<h3 class="rp-h">' + esc(t) + '</h3>' + (L.length ? '<table class="rp-t">' + L.map(function(x){ return '<tr><td>' + esc(x[0]) + '</td><td class="n">' + (f ? f(x[1]) : x[1]) + '</td></tr>'; }).join('') + '</table>' : '<p class="mute">Aucune donnée sur la période.</p>'); }
  function corps(P, r, svc){
    var dm = r.hospE ? Math.round(r.journees / r.hospE * 10) / 10 : 0, hop = (S.settings && S.settings.hopital) || (S.etab && S.etab.nom) || '';
    return '<div id="rp_zone"><div class="rp-tete"><b>' + esc(hop) + '</b> · Rapport d\'activité · ' + esc(svc ? 'Service ' + svc.nom : 'Tout l\'hôpital') + ' · ' + esc(P.lib) + '</div>' +
      '<div class="rp-k">' + [['Venues', r.venues], ['Patients', r.patients], ['Nouveaux patients', r.nouveaux], ['Consultations', r.cs], ['Examens demandés', r.nbEx], ['Hospitalisations', r.hospE], ['Occupation des lits', r.lits ? r.occ + ' %' : '—']].concat(svc ? [] : [['Recettes nettes', F(r.rec.net)]]).map(function(x){ return '<div><span class="mute">' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join('') + '</div>' +
      '<div class="rp-g"><div class="card">' + tab('Patients', [['Venues', r.venues], ['Patients distincts', r.patients], ['Nouveaux dossiers', r.nouveaux], ['Hommes', r.h], ['Femmes', r.f], ['Sorties', r.sorties]]) + tab('Sorties par issue', liste(r.issues)) + '</div>' +
      '<div class="card">' + tab('Consultations par médecin', liste(r.parMed)) + tab('Consultations par service', liste(r.parSvc)) + '</div>' +
      '<div class="card">' + tab('Examens demandés (' + r.nbEx + ') · résultats rendus : ' + r.nbRes, liste(r.ex)) + '</div>' +
      '<div class="card">' + tab('Hospitalisation', [['Entrées', r.hospE], ['Journées d\'hospitalisation', String(r.journees).replace('.', ',')], ['Durée moyenne de séjour (jours)', String(dm).replace('.', ',')], ['Lits déclarés (hors service)', r.lits], ['Taux d\'occupation de la période', r.lits ? r.occ + ' %' : '—'], ['Lits occupés en ce moment', r.occNow]]) + '</div>' +
      (svc ? '' : '<div class="card">' + tab('Recettes par service', liste(r.rec.parSvc), F) + tab('Recettes par mode de paiement', liste(r.rec.parMode), F) + tab('À réclamer', [['Part CNAMGS', r.rec.cnamgs]].concat(liste(r.rec.assur).map(function(x){ return ['Assurance ' + x[0], x[1]]; })), F) + '<p class="mute" style="font-size:12px">' + r.rec.recus + ' reçu(s), ' + r.rec.annul + ' annulation(s) validée(s) déduite(s).</p>' + dgHTML(r.rec.dg) + '</div>') +   // MODIFIE 1.0 : réductions et annulations validées par le DG
      '</div></div>';
  }
  function vRap(){
    var svc = monService(), P = periode(ST.per, ST.date), r = RP.calcul(P, svc);
    RP.dernier = {P:P, r:r, svc:svc};
    $('#view').innerHTML = '<div class="card rp-bar"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">' +
      ['jour', 'semaine', 'mois'].map(function(k){ return '<button class="btn sm' + (P.per === k ? ' pri' : '') + '" onclick="RP.per(\'' + k + '\')">' + {jour:'Jour', semaine:'Semaine', mois:'Mois'}[k] + '</button>'; }).join('') +
      '<input type="date" id="rp_d" value="' + iso(new Date(P.a)) + '" onchange="RP.aller(this.value)" aria-label="Date de la période">' +
      '<span style="flex:1"></span><button class="btn sm" onclick="RP.imprimer()">Imprimer</button><button class="btn sm pri" onclick="RP.csv()">Exporter (Excel)</button></div>' +
      (svc ? '<div class="mute" style="font-size:12px;margin-top:6px">Tableau de bord de votre service : ' + esc(svc.nom) + '. Les recettes sont suivies par le DAF et le DG.</div>' : '') + '</div>' + corps(P, r, svc);
  }
  RP.per = function(k){ ST.per = k; render(); };
  RP.aller = function(j){ if(/^\d{4}-\d{2}-\d{2}$/.test(j || '')){ ST.date = j; render(); } };
  RP.imprimer = function(){ var z = document.getElementById('rp_zone'); if(z && autorise()) EN.imprimer('<style>' + CSS + '</style>' + z.outerHTML); };

  /* ---------------------------------------------------------------- export Excel (CSV) */
  // AJOUTE 1.0 : ligne des réductions et annulations validées par le DG (demandées par le DAF)
  function dgHTML(d){ if(!d) return ''; return '<p class="mute rp-dg" style="font-size:12px">' + d.nb + ' réduction(s) ou annulation(s) validée(s) par le DG : réductions ' + Math.round(d.reduc).toLocaleString('fr-FR') + ' F, annulations ' + Math.round(d.annul).toLocaleString('fr-FR') + ' F, remboursements ' + Math.round(d.remb).toLocaleString('fr-FR') + ' F.</p>'; }   // AJOUTE 1.0
  RP.lignesCSV = function(P, r, svc){
    var L = [['Rapport d\'activité', svc ? 'Service ' + svc.nom : 'Tout l\'hôpital', P.lib]], add = function(rub, m, f){ liste(m).forEach(function(x){ L.push([rub, x[0], f ? Math.round(x[1]) : x[1]]); }); };
    [['Patients', 'Venues', r.venues], ['Patients', 'Patients distincts', r.patients], ['Patients', 'Nouveaux dossiers', r.nouveaux], ['Patients', 'Hommes', r.h], ['Patients', 'Femmes', r.f], ['Patients', 'Sorties', r.sorties], ['Consultations', 'Total', r.cs]].forEach(function(x){ L.push(x); });
    add('Sorties par issue', r.issues); add('Consultations par médecin', r.parMed); add('Consultations par service', r.parSvc);
    L.push(['Examens', 'Demandés', r.nbEx]); L.push(['Examens', 'Résultats rendus', r.nbRes]); add('Examens par type', r.ex);
    [['Hospitalisation', 'Entrées', r.hospE], ['Hospitalisation', 'Journées', r.journees], ['Hospitalisation', 'Lits déclarés', r.lits], ['Hospitalisation', 'Taux d\'occupation (%)', r.occ], ['Hospitalisation', 'Lits occupés maintenant', r.occNow]].forEach(function(x){ L.push(x); });
    if(!svc){ L.push(['Recettes', 'Net (F CFA)', r.rec.net]); add('Recettes par service (F CFA)', r.rec.parSvc, 1); add('Recettes par mode (F CFA)', r.rec.parMode, 1); L.push(['À réclamer', 'Part CNAMGS (F CFA)', r.rec.cnamgs]); add('À réclamer : assurances (F CFA)', r.rec.assur, 1); if(r.rec.dg){ L.push(['Décisions du DG', 'Réductions et annulations validées', r.rec.dg.nb]); L.push(['Décisions du DG', 'Montant des réductions (F CFA)', r.rec.dg.reduc]); L.push(['Décisions du DG', 'Montant des annulations (F CFA)', r.rec.dg.annul]); L.push(['Décisions du DG', 'Remboursements (F CFA)', r.rec.dg.remb]); } }   // MODIFIE 1.0 : décisions du DG dans l'export
    return L;
  };
  function cell(x){ var s = String(x === undefined || x === null ? '' : x); if(typeof x === 'number') s = s.replace('.', ','); if(/^[=+\-@]/.test(s) && typeof x !== 'number') s = '\'' + s; return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }   // SÉCURITÉ : pas de formule Excel injectée
  RP.texteCSV = function(L){ return '﻿' + L.map(function(l){ return l.map(cell).join(';'); }).join('\r\n'); };
  RP.csv = function(){
    if(!autorise() || !RP.dernier) return;
    var x = RP.dernier, t = RP.texteCSV(RP.lignesCSV(x.P, x.r, x.svc));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], {type:'text/csv;charset=utf-8'}));
    a.download = 'rapport-activite-' + x.P.per + '-' + iso(new Date(x.P.a)) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    RP.dernierCSV = t;
    try{ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Rapport d\'activité exporté (' + x.P.lib + '), par ' + USER.nom}); save(); }catch(e){}
  };

  /* ---------------------------------------------------------------- lit du service noté dans la venue (rapports par service) */
  var apres0 = H.apresDeplacer;
  H.apresDeplacer = function(p, de, dest, extra){
    if(apres0) apres0(p, de, dest, extra);
    try{ if(dest === 'hospit' && p.dossier && p.lit && p.lit.u){ var v = EN.venueDe(p); if(v && v.litU !== p.lit.u){ v.litU = p.lit.u; save(); } } }catch(e){}
  };

  /* ---------------------------------------------------------------- menu « Rapports d'activité » (clé 'act' : 'rap' est déjà la page « Rapports » RH du DG et de la DRH) */
  var CSS = '.rp-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}.rp-k div{background:#f2f6fa;border-radius:8px;padding:8px 10px}.rp-k b{display:block;font-size:18px}' +
    '.rp-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px;align-items:start}.rp-t{width:100%;border-collapse:collapse}.rp-t td{font-size:13px;padding:4px 6px;border-bottom:1px solid #eef1f4}.rp-t td.n{text-align:right;white-space:nowrap}.rp-h{font-size:14px;margin:10px 0 4px}.rp-tete{margin:8px 0;font-size:14px}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  MENU.push(['act', 'Rapports d\'activité']);
  ICON.act = '<path d="M4 3h2v16h15v2H4zm4 10h3v4H8zm5-5h3v9h-3zm5 3h3v6h-3z"/>';
  function ajouterMenu(){ TOUT.concat(SERVICE).forEach(function(r){ var m = ROLES[r] && ROLES[r].menu; if(m && m.indexOf('act') < 0) m.push('act'); }); }
  ajouterMenu();
  var render0 = window.render;
  window.render = function(){
    if(USER && VIEW === 'act'){
      var m = ROLES[USER.role] && ROLES[USER.role].menu;
      if(!m || m.indexOf('act') < 0 || !autorise()){ VIEW = m ? m[0] : 'dash'; return render0.apply(this, arguments); }   // SÉCURITÉ : DG, administrateur, DAF, chef de service, major
      VIEW = m[0] === 'act' ? (m[1] || 'dash') : m[0];   // cadre de la page (menu, titre) : première page du rôle
      try{ render0.apply(this, arguments); }catch(e){} finally { VIEW = 'act'; }
      try{ nav(); }catch(e){}
      var ti = document.getElementById('title'); if(ti && ti.firstChild) ti.firstChild.textContent = 'Rapports d\'activité';
      try{ vRap(); }catch(e){ if(window.console) console.error(e); }
      return;
    }
    return render0.apply(this, arguments);
  };
  RP.version = '0.9.8';
})();
