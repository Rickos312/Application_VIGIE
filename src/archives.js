(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.9 (16/12/2026) – DOSSIERS PATIENTS ARCHIVÉS ET MODULE DE FACTURATION
     ERGI SYSTEMS NUMERIC
     Fichier AJOUTE (demande d'Eric du 16/12/2026) : chaque ligne de ce fichier est un ajout.
     1. DOSSIER PATIENT ARCHIVÉ, consultable à 3 endroits (menu « Dossiers patients ») :
        - MÉDECIN TRAITANT : le dossier médical complet de ses patients, toutes les venues :
          paramètres, consultations (motif, examen clinique, diagnostic, CIM-10, conduite à
          tenir), examens demandés et résultats (labo, radio, scanner, IRM, pièces jointes),
          ordonnances, hospitalisation et traitements donnés, sortie. Imprimable. Bouton
          « Donner un rendez-vous ».
        - DAF et RESPONSABLE DE FACTURATION : le dossier du patient avec toute la partie
          facturation (actes réalisés, facture, reçus, parts CNAMGS et assurance, restes dus).
          SÉCURITÉ (secret médical) : sans le contenu clinique (diagnostics, résultats,
          comptes rendus) ; les actes facturés suffisent à la facturation.
        Une venue est « archivée » à la sortie du patient ; en cours avant.
     2. MODULE « FACTURATION » (DAF et responsable de facturation) :
        - tableau de bord : total des prestations, encaissé, impayés, parts CNAMGS et assurances ;
        - dossiers de facturation par venue, filtres : à compiler, manquants, impayés,
          à signer, signés, envoyés ; recherche ;
        - manquants détectés automatiquement (reste à payer, résultat d'examen absent,
          médicaments ou nuits non facturés, n° CNAMGS ou n° d'adhérent absent, compte rendu
          de consultation absent) et manquants notés à la main (puis « Réglé ») ;
        - le responsable de facturation COMPILE le dossier ; le DAF le SIGNE (signature
          électronique : nom, date, empreinte de contrôle de la facture ; si la facture change
          après la signature, VIGIE le signale) puis l'ENVOIE à qui de droit (CNAMGS, assurance,
          médecin traitant, direction générale, patient, autre). Les destinataires qui ont un
          compte VIGIE reçoivent un message ; les autres sont notés (courrier, remise en main
          propre, e-mail) avec le dossier imprimé.
        - relance de la caisse pour un reste à payer ; impression du dossier de facturation.
     3. RENDEZ-VOUS depuis le dossier patient (médecin) : voir rdv.js (prise de rendez-vous
        ouverte à l'enrôlement, à l'infirmière et au médecin).
     Données (fusion par id) : v.fac = {etat (acompiler, compile, signe, envoye), compile {par, login, t},
     signe {nom, login, t, emp}, envois [{id, dest, mode, t, par}], manq [{id, txt, t, par, regle, tr, parR}],
     notes, hist [{id, t, txt, par}]} ; accès tracés dans d.acces (comme le dossier médical).
     Rôle AJOUTE : « facturation » (Responsable de facturation, grand compte Administration, comptes.js).
     ========================================================= */
  if(!window.PP || !PP.I || !window.EN || !window.DM || !window.CA || typeof ROLES === 'undefined' || typeof MENU === 'undefined') return;   // ROLES, MENU, ICON : constantes globales
  var I = PP.I, AR = window.AR = {version:'0.9.9'};
  var F = EN.F, idL = EN.idLisible;
  var GESTION = ['daf', 'facturation'];   // module Facturation
  var LECTEURS = ['medecin', 'daf', 'facturation'];   // menu « Dossiers patients »
  var ETATS = {acompiler:'À compiler', compile:'Compilé, à signer', signe:'Signé par le DAF', envoye:'Envoyé'};
  var MODES_ENVOI = ['Messagerie VIGIE', 'Courrier', 'Remise en main propre', 'E-mail'];
  var ST = {filtre:'tous', q:'', qd:''};

  /* ---------------------------------------------------------------- outils */
  function D(){ return EN.D(); }
  function role(){ return USER ? USER.role : ''; }
  function estGestion(){ return GESTION.indexOf(role()) > -1; }
  function estDAF(){ return role() === 'daf'; }
  function estMedecin(){ return role() === 'medecin'; }
  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function venue(did, vid){ var d = D()[did]; return d ? (d.venues || []).find(function(v){ return v.id === vid; }) || null : null; }
  function dateH(t){ return t ? new Date(t).toLocaleDateString('fr-FR') + ' ' + I.heure(t) : ''; }
  function dateJ(t){ return t ? new Date(t).toLocaleDateString('fr-FR') : ''; }
  function nl(t){ return esc(t || '').replace(/\n/g, '<br>'); }
  function val(id){ var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t + ', par ' + (USER ? USER.nom : '')}); if(S.journal.length > 400) S.journal.length = 400; }
  function logins(f){ return (S.comptes || []).filter(function(c){ return c.actif !== false && f(c); }).map(function(c){ return c.login; }); }
  function msg(L, txt){ L = (L || []).filter(function(l){ return l && (!USER || l !== USER.login); }); if(L.length && window.VG && VG.envoyerAuto) try{ VG.envoyerAuto(L, txt, 'info'); }catch(e){} }
  function large(){ var m = document.getElementById('modal'); if(m) m.classList.add('dm-l'); }
  function age(naiss){ if(!naiss) return ''; var d = new Date(naiss + 'T00:00:00'), n = new Date(), a = n.getFullYear() - d.getFullYear(); if(n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; }
  function tracer(did, quoi){   // même trace que le dossier médical : une par personne, par action et par heure
    var d = D()[did]; if(!d || !USER) return;
    d.acces = d.acces || []; var t = Date.now(), der = d.acces.find(function(a){ return a.login === USER.login && a.quoi === quoi; });
    if(der && t - der.t < 3600000) return;
    d.acces.unshift({id:'a' + uid(), t:t, login:USER.login, nom:USER.nom, role:USER.role, quoi:quoi}); if(d.acces.length > 100) d.acces.length = 100;
    save();
  }
  function ecrire(did){ save(); var p = EN.ppDuDossier(did); if(p) try{ I.ecrire(p); }catch(e){} }
  /* empreinte de contrôle (cyrb53, 53 bits, hexadécimal) : détecte une facture modifiée après la signature */
  function empreinte(s){
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for(var i = 0; i < s.length; i++){ var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).toUpperCase().padStart(14, '0');
  }

  /* =========================================================
     1. CALCULS DE FACTURATION
     ========================================================= */
  // SUPPRIME 0.9.9 : function partC(l){ return CA.deuxTarifs(l) && l.tarif === 'avec' ? Math.max(0, (+l.ts || 0) - (+l.ta || 0)) : 0; }   // part CNAMGS à réclamer
  function partC(l){ return CA.partLigne ? CA.partLigne(l) : 0; }   // MODIFIE 0.9.9 : part CNAMGS à réclamer (80 % de chaque prestation ; lignes d'avant : écart des deux tarifs)
  // SUPPRIME 0.9.9 : function plein(l){ return CA.deuxTarifs(l) && l.ts !== undefined ? +l.ts || 0 : (l.mt0 …) ; }
  function plein(l){ return Array.isArray(l.parts) ? +l.mt0 || 0 : CA.deuxTarifs(l) && l.ts !== undefined ? +l.ts || 0 : (l.mt0 !== undefined && l.mt0 !== null ? +l.mt0 || 0 : (+l.mt || 0) + (+l.partA || 0)); }   // MODIFIE 0.9.9 : prix de la prestation avant CNAMGS et assurance (tarif retenu)
  function assursV(v){ return CA.assursVenue ? CA.assursVenue(v) : (v.assur ? [v.assur] : []); }   // AJOUTE 0.9.9 : 1 ou 2 assurances de la venue
  function libAssur(v){ return assursV(v).map(function(a){ return '<b>' + esc(a.nom) + '</b> (' + a.taux + ' %)' + (a.num ? ' · n° ' + esc(a.num) : ''); }).join(' + '); }   // AJOUTE 0.9.9
  function montants(v){
    var r = {total:0, patient:0, paye:0, reste:0, cnamgs:0, assur:0, nb:0};
    (v && v.lignes || []).forEach(function(l){
      r.nb++; r.total += plein(l); r.patient += +l.mt || 0; r.cnamgs += partC(l); r.assur += +l.partA || 0;
      if(l.etat === 'paye') r.paye += +l.mt || 0; else if(l.etat === 'du') r.reste += +l.mt || 0;
    });
    return r;
  }
  AR.montants = montants;
  function hospitalise(v){ return (v.trajet || []).some(function(e){ return e.s === 'hospit'; }) || !!v.litU; }
  function manquantsAuto(d, v){
    var M = [], m = montants(v);
    if(m.reste > 0) M.push((v.fin ? 'Impayé après la sortie : ' : 'Reste à payer : ') + F(m.reste));
    (v.dem || []).forEach(function(x){ (x.ex || []).forEach(function(e){ var ok = (v.res || []).some(function(r){ return (r.ex || []).indexOf(e) > -1 || r.svc === x.svc; }); if(!ok) M.push('Résultat d\'examen absent : ' + e); }); });
    if((v.ords || []).length && !(v.lignes || []).some(function(l){ return l.k === 'med'; })) M.push('Médicaments de l\'ordonnance non chiffrés par la pharmacie (à vérifier : achat à l\'extérieur ?)');
    if(hospitalise(v) && !(v.lignes || []).some(function(l){ return l.k === 'nuit'; })) M.push('Nuits d\'hospitalisation non facturées');
    // SUPPRIME 0.9.9 : if(… l.tarif === 'avec' … && !d.cnamgs) M.push('N° CNAMGS absent de la fiche du patient');
    // SUPPRIME 0.9.9 : if(v.assur && !v.assur.num) M.push('N° d\'adhérent de l\'assurance (' + v.assur.nom + ') absent');
    var cn = assursV(v).some(function(a){ return a.id === 'cnamgs'; });   // AJOUTE 0.9.9
    if((cn || (v.lignes || []).some(function(l){ return l.tarif === 'avec'; })) && !d.cnamgs && !assursV(v).some(function(a){ return a.id === 'cnamgs' && a.num; })) M.push('N° CNAMGS absent de la fiche du patient');   // MODIFIE 0.9.9 : CNAMGS cochée ou tarif CNAMGS
    assursV(v).forEach(function(a){ if(a.id !== 'cnamgs' && !a.num) M.push('N° d\'adhérent de l\'assurance (' + a.nom + ') absent'); });   // MODIFIE 0.9.9 : chaque assurance complémentaire
    if(v.medNom && !(v.cs || []).length && v.fin) M.push('Compte rendu de consultation absent');
    return M;
  }
  function fac(v){ return v.fac || {etat:'acompiler'}; }
  function manqMain(v){ return (fac(v).manq || []).filter(function(x){ return !x.regle; }); }
  function tousManquants(d, v){ return manquantsAuto(d, v).concat(manqMain(v).map(function(x){ return x.txt + ' (noté par ' + x.par + ')'; })); }
  AR.manquants = function(did, vid){ var d = D()[did], v = venue(did, vid); return d && v ? tousManquants(d, v) : []; };
  function contenuFacture(did, v){ return JSON.stringify({did:did, vid:v.id, l:(v.lignes || []).map(function(l){ return [l.id, l.lib, plein(l), l.mt, l.partA || 0, partC(l), l.etat]; }), a:v.assur ? [v.assur.nom, v.assur.taux] : null, a2:v.assur2 ? [v.assur2.nom, v.assur2.taux] : null}); }   // MODIFIE 0.9.9 : + 2e assurance
  function empreinteFacture(did, v){ return empreinte(contenuFacture(did, v)); }
  AR.empreinte = function(did, vid){ var v = venue(did, vid); return v ? empreinteFacture(did, v) : ''; };
  function modifieeApresSignature(did, v){ var f = fac(v); return !!(f.signe && f.signe.emp && f.signe.emp !== empreinteFacture(did, v)); }
  /* liste des venues facturables (toutes les venues ayant une facture ou une consultation) */
  function venuesFact(){
    var L = [], DD = D();
    Object.keys(DD).forEach(function(did){ (DD[did].venues || []).forEach(function(v){ if((v.lignes || []).length || v.medNom) L.push({did:did, d:DD[did], v:v}); }); });
    return L.sort(function(a, b){ return (b.v.debut || 0) - (a.v.debut || 0); });
  }
  AR.venuesFact = venuesFact;
  function hist(v, txt){ v.fac = v.fac || {etat:'acompiler'}; v.fac.hist = v.fac.hist || []; v.fac.hist.push({id:'h' + uid(), t:Date.now(), txt:txt, par:USER ? USER.nom : ''}); }

  /* =========================================================
     2. DOSSIERS PATIENTS (médecin, DAF, facturation)
     ========================================================= */
  function droitMedecin(did){ var d = D()[did]; return !!d && estMedecin() && (d.venues || []).some(function(v){ try{ return DM.droits(did, v.id).tout; }catch(e){ return false; } }); }
  function peutLire(did){ return estGestion() || droitMedecin(did); }   // SÉCURITÉ
  AR.peutLire = peutLire;
  function mesDossiers(){
    var DD = D();
    return Object.keys(DD).filter(function(did){ return (DD[did].venues || []).length && peutLire(did); }).map(function(did){
      var d = DD[did], V = (d.venues || []).slice().sort(function(a, b){ return (b.debut || 0) - (a.debut || 0); }), der = V[0];
      return {did:did, d:d, der:der, nb:V.length, archive:V.every(function(v){ return !!v.fin; }), reste:V.reduce(function(s, v){ return s + montants(v).reste; }, 0)};
    }).sort(function(a, b){ return (b.der.debut || 0) - (a.der.debut || 0); });
  }
  AR.mesDossiers = mesDossiers;
  function identite(d, did, medical){
    return '<div class="dm-s"><b style="font-size:16px">' + esc(EN.nomComplet(d)) + '</b> · <span style="font-family:monospace">' + esc(idL(did)) + '</span><br>' +
      (d.sexe === '02' ? 'Féminin' : d.sexe === '01' ? 'Masculin' : '') + (d.naiss ? ' · né(e) le ' + dateJ(new Date(d.naiss + 'T00:00:00').getTime()) + ' (' + age(d.naiss) + ' ans)' : '') +
      (d.lieu ? ' à ' + esc(d.lieu) : '') + (d.prof ? ' · ' + esc(d.prof) : '') + '<br>' +
      (d.tel ? 'Tél. ' + esc(d.tel) + ' · ' : '') + 'N° CNAMGS : ' + (d.cnamgs ? esc(d.cnamgs) : '<span class="mute">non renseigné</span>') +
      (medical && d.atcd ? ['med', 'chir', 'gyn', 'fam', 'all', 'ttt', 'hab'].filter(function(k){ return d.atcd[k]; }).map(function(k){ return '<br><b>' + {med:'Antécédents médicaux', chir:'Antécédents chirurgicaux', gyn:'Gynéco-obstétricaux', fam:'Antécédents familiaux', all:'Allergies', ttt:'Traitements en cours', hab:'Mode de vie'}[k] + ' :</b> ' + nl(d.atcd[k]); }).join('') : '') + '</div>';
  }
  function sejours(v){ var tr = v.trajet || [], L = []; tr.forEach(function(e, i){ if(e.s === 'hospit') L.push({t0:e.t0, t1:(tr[i + 1] && tr[i + 1].t0) || v.fin || 0}); }); return L; }
  function blocHospit(v){
    var S0 = sejours(v); if(!S0.length && !v.litU) return '';
    return '<div class="dm-b"><b>Hospitalisation</b>' + S0.map(function(s){ return '<div class="dm-it">Entrée ' + dateH(s.t0) + (s.t1 ? ' · fin ' + dateH(s.t1) + ' · ' + I.duree(s.t1 - s.t0) : ' · en cours') + (v.lit ? ' · lit ' + (v.lit === 'vip' ? 'VIP' : 'standard') : '') + '</div>'; }).join('') + '</div>';
  }
  /* dossier médical complet d'une venue (médecin) */
  function venueMedicale(did, v){
    var h = '';
    if((v.params || []).length) h += '<div class="dm-b"><b>Paramètres</b>' + v.params.map(function(m){ return '<div class="dm-it">' + dateH(m.t) + ' · ' + (DM.resumeParams ? DM.resumeParams(m) : '') + (m.obs ? '<br>' + nl(m.obs) : '') + ' · <span class="mute">' + esc(m.par) + '</span></div>'; }).join('') + '</div>';
    if((v.cs || []).length) h += '<div class="dm-b"><b>Consultations</b>' + v.cs.map(function(c){ return '<div class="dm-it">' + dateH(c.t) + ' · ' + esc(c.medNom) + (c.spec ? ' (' + esc(c.spec) + ')' : '') +
      [['motif', 'Motif'], ['hdm', 'Histoire de la maladie'], ['exam', 'Examen clinique'], ['diag', 'Diagnostic'], ['cat', 'Conduite à tenir']].filter(function(x){ return c[x[0]]; }).map(function(x){ return '<br><b>' + x[1] + ' :</b> ' + nl(c[x[0]]) + (x[0] === 'diag' && c.cim ? ' (CIM-10 ' + esc(c.cim) + ')' : ''); }).join('') + '</div>'; }).join('') + '</div>';
    if((v.dem || []).length || (v.res || []).length) h += '<div class="dm-b"><b>Examens et résultats (laboratoire, radiologie, scanner, IRM)</b>' +
      (v.dem || []).map(function(x){ return '<div class="dm-it">' + dateH(x.t) + ' · demandé : ' + esc((x.ex || []).join(', ')) + ' (' + esc(I.nomSalle(x.svc)) + ') · ' + esc(x.par) + '</div>'; }).join('') +
      (v.res || []).map(function(r){ return '<div class="dm-it">' + dateH(r.t) + ' · <b>résultat ' + esc(r.svcNom) + '</b> : ' + esc((r.ex || []).map(function(k){ return k + (r.vals && r.vals[k] ? ' = ' + r.vals[k] : ''); }).join(', ')) + (r.cr ? '<br><b>Compte rendu :</b> ' + nl(r.cr) : '') + ' · ' + esc(r.par) +
        ((r.fics || []).length ? '<br>' + r.fics.map(function(f){ return '<button class="btn sm" onclick="DM.voirFic(\'' + esc(f.fid) + '\',\'' + esc(f.nom).replace(/'/g, '') + '\')">Pièce jointe · ' + esc(f.nom) + '</button>'; }).join(' ') : '') + '</div>'; }).join('') + '</div>';
    if((v.ords || []).length) h += '<div class="dm-b"><b>Ordonnances</b>' + v.ords.map(function(o){ return '<div class="dm-it">N° ' + esc(o.n) + ' · ' + dateH(o.t) + ' · ' + esc(o.medNom) + '<br>' + (o.lignes || []).map(function(l){ return esc(l.m) + (l.poso ? ' — ' + esc(l.poso) : '') + (l.duree ? ' — ' + esc(l.duree) : ''); }).join('<br>') + '</div>'; }).join('') + '</div>';
    h += blocHospit(v);
    if((v.adm || []).length) h += '<div class="dm-b"><b>Traitements donnés</b>' + v.adm.slice(-40).map(function(a){ return '<div class="dm-it">' + dateH(a.t) + ' · ' + esc(a.m) + ' : ' + (a.etat === 'donne' ? 'donné' : 'non donné (' + esc(a.motif) + ')') + ' · ' + esc(a.par) + '</div>'; }).join('') + '</div>';
    if((v.audios || []).length) h += '<div class="dm-b"><b>Dictées</b><div class="dm-it">' + v.audios.length + ' enregistrement(s) joint(s) au dossier médical</div></div>';
    return h || '<p class="mute">Rien de noté pour cette venue.</p>';
  }
  /* actes réalisés d'une venue, sans contenu clinique (DAF, facturation) */
  function actes(v){
    var A = [];
    (v.cs || []).forEach(function(c){ A.push([c.t, 'Consultation', esc(c.medNom) + (c.spec ? ' (' + esc(c.spec) + ')' : '')]); });
    if(!(v.cs || []).length && v.medNom) A.push([v.debut, 'Consultation prévue', esc(v.medNom) + (v.spec ? ' (' + esc(v.spec) + ')' : '')]);
    (v.dem || []).forEach(function(x){ var fait = (v.res || []).some(function(r){ return r.svc === x.svc; }); A.push([x.t, 'Examen', esc((x.ex || []).join(', ')) + ' · ' + esc(I.nomSalle(x.svc)) + (fait ? ' · <span class="ca-ok">réalisé</span>' : ' · <span class="ca-du">résultat non rendu</span>')]); });
    (v.ords || []).forEach(function(o){ A.push([o.t, 'Ordonnance', 'N° ' + esc(o.n) + ' · ' + (o.lignes || []).length + ' médicament(s)']); });
    sejours(v).forEach(function(s){ A.push([s.t0, 'Hospitalisation', 'Entrée ' + dateH(s.t0) + (s.t1 ? ' · sortie ' + dateH(s.t1) : ' · en cours')]); });
    if(v.fin) A.push([v.fin, 'Sortie', 'Fin de la venue']);
    A.sort(function(a, b){ return (a[0] || 0) - (b[0] || 0); });
    return '<table class="ca-f" style="width:100%"><tr><th style="width:130px">Date</th><th style="width:130px">Acte</th><th>Détail</th></tr>' + A.map(function(a){ return '<tr><td>' + dateH(a[0]) + '</td><td><b>' + a[1] + '</b></td><td>' + a[2] + '</td></tr>'; }).join('') + '</table>';
  }
  function tableFacture(v){
    var L = v.lignes || [], m = montants(v);
    if(!L.length) return '<p class="mute">Aucune ligne de facture.</p>';
    return '<table class="ca-f" style="width:100%"><tr><th>Prestation</th><th>Service</th><th>Tarif</th><th class="n">Prix</th><th class="n">CNAMGS</th><th class="n">Assurance</th><th class="n">Patient</th><th>État</th></tr>' +
      L.map(function(l){ return '<tr><td>' + esc(l.lib) + (l.nb > 1 ? ' × ' + l.nb : '') + '</td><td>' + esc(l.svc || '') + '</td><td>' + (CA.deuxTarifs(l) ? (l.tarif === 'avec' ? 'avec CNAMGS' : 'sans CNAMGS') : '') + '</td><td class="n">' + F(plein(l)) + '</td><td class="n">' + (partC(l) ? F(partC(l)) : '') + '</td><td class="n">' + (+l.partA ? F(+l.partA) + (l.org ? '<br><span class="mute">' + esc(l.org) + '</span>' : '') : '') + '</td><td class="n">' + F(+l.mt || 0) + '</td><td>' + (l.etat === 'paye' ? '<span class="ca-ok">Payé</span>' : '<span class="ca-du">À payer</span>') + '</td></tr>'; }).join('') +
      '<tr><th colspan="3">Total</th><th class="n">' + F(m.total) + '</th><th class="n">' + F(m.cnamgs) + '</th><th class="n">' + F(m.assur) + '</th><th class="n">' + F(m.patient) + '</th><th></th></tr></table>' +
      '<div class="ca-tot" style="margin-top:6px">Payé par le patient : <b>' + F(m.paye) + '</b> · Reste à payer : <b class="' + (m.reste ? 'ca-du' : 'ca-ok') + '">' + F(m.reste) + '</b>' + (m.cnamgs ? ' · À réclamer à la CNAMGS : <b>' + F(m.cnamgs) + '</b>' : '') + (m.assur ? ' · À réclamer à ' + esc(v.assur ? v.assur.nom : 'l\'assurance') + ' : <b>' + F(m.assur) + '</b>' : '') + '</div>';
  }
  function recusDe(did, v){ return ((S.caisse && S.caisse.recus) || []).filter(function(r){ return r.pid === did && r.vid === v.id; }); }
  function enteteVenue(v){ return 'Venue n° ' + esc(v.num || '') + ' · ' + dateH(v.debut) + (v.fin ? ' → ' + dateH(v.fin) : '') + ' · ' + esc(v.medNom || '') + (v.spec ? ' (' + esc(v.spec) + ')' : '') + ' · ' + (v.fin ? '<b>Archivée</b>' : '<b>En cours</b>'); }
  AR.dossier = function(did){
    var d = D()[did]; if(!d) return;
    if(!peutLire(did)) return toast('Ce dossier n\'est pas dans votre archive.');   // SÉCURITÉ
    var med = estMedecin(); tracer(did, med ? 'archive' : 'archive facturation');
    var V = (d.venues || []).slice().sort(function(a, b){ return (b.debut || 0) - (a.debut || 0); });
    var h = '<div id="ar_dos"><div style="font-size:12px;color:#0f766e;font-weight:700;letter-spacing:.5px">' + esc(S.etab && S.etab.nom || (S.settings && S.settings.hopital) || '') + ' · DOSSIER PATIENT' + (med ? ' (médical complet)' : ' (administratif et facturation)') + '</div>' + identite(d, did, med) +
      V.map(function(v){
        var f = fac(v);
        return '<div class="card" style="margin-top:10px;padding:10px 12px"><div style="font-weight:700;margin-bottom:6px">' + enteteVenue(v) + '</div>' +
          (med ? venueMedicale(did, v) + '<div class="dm-b"><b>Facture</b><div class="dm-it">' + (function(m){ return 'Total ' + F(m.total) + ' · payé ' + F(m.paye) + ' · reste ' + F(m.reste); })(montants(v)) + '</div></div>'
            : '<h3 style="font-size:14px;margin:8px 0 4px">Actes réalisés</h3>' + actes(v) + '<h3 style="font-size:14px;margin:10px 0 4px">Facture</h3>' + tableFacture(v) +
              '<div style="margin-top:6px">État de la facturation : <b>' + ETATS[f.etat || 'acompiler'] + '</b>' + (f.signe ? ' · signé par ' + esc(f.signe.nom) + ' le ' + dateH(f.signe.t) : '') + ' <button class="btn sm" onclick="AR.facture(\'' + did + '\',\'' + v.id + '\')">Dossier de facturation</button></div>') + '</div>';
      }).join('') + '<div class="mute" style="font-size:11px;margin-top:8px">Imprimé par ' + esc(USER.nom) + ' le ' + dateH(Date.now()) + ' · VIGIE</div></div>';
    var der = V[0];
    modal('Dossier patient · ' + esc(EN.nomComplet(d)), h,
      '<button class="btn" onclick="EN.imprimer(document.getElementById(\'ar_dos\').outerHTML)">Imprimer le dossier</button>' +
      (med && der ? '<button class="btn" onclick="DM.consult(\'' + did + '\',\'' + der.id + '\')">Dossier médical de la dernière venue</button>' : '') +
      (med && window.RV && RV.pour ? '<button class="btn pri" onclick="RV.pour(\'' + did + '\')">Donner un rendez-vous</button>' : '') +
      '<button class="btn" onclick="closeM()">Fermer</button>');
    large();
  };

  /* =========================================================
     3. DOSSIER DE FACTURATION D'UNE VENUE
     ========================================================= */
  AR.facture = function(did, vid){
    var d = D()[did], v = venue(did, vid); if(!d || !v) return;
    if(!estGestion()) return toast('Le dossier de facturation est réservé au DAF et au responsable de facturation.');   // SÉCURITÉ
    tracer(did, 'facturation');
    var f = fac(v), MA = manquantsAuto(d, v), MM = (f.manq || []), R = recusDe(did, v), mod = modifieeApresSignature(did, v);
    var h = '<div id="ar_fac"><div style="font-size:12px;color:#0f766e;font-weight:700;letter-spacing:.5px">' + esc(S.etab && S.etab.nom || (S.settings && S.settings.hopital) || '') + ' · DOSSIER DE FACTURATION</div>' + identite(d, did, false) +
      '<div style="margin:6px 0">' + enteteVenue(v) + (assursV(v).length ? '<br>Assurance(s) : ' + libAssur(v) : '') + '</div>' +
      '<h3 style="font-size:14px;margin:10px 0 4px">Actes réalisés</h3>' + actes(v) +
      '<h3 style="font-size:14px;margin:10px 0 4px">Facture</h3>' + tableFacture(v) +
      '<h3 style="font-size:14px;margin:10px 0 4px">Reçus de la caisse</h3>' + (R.length ? '<table class="ca-f" style="width:100%">' + R.map(function(r){ return '<tr><td>' + dateH(r.t) + '</td><td>Reçu n° ' + esc(r.n) + '</td><td>' + esc(r.mode) + '</td><td class="n">' + F(r.total) + '</td><td>' + esc(r.par) + '</td></tr>'; }).join('') + '</table>' : '<p class="mute">Aucun reçu.</p>') +
      '<h3 style="font-size:14px;margin:10px 0 4px">Manquants</h3>' + (MA.length || MM.length ? '<ul style="margin:0;padding-left:18px">' + MA.map(function(x){ return '<li class="ca-du">' + esc(x) + ' <span class="mute">(détecté par VIGIE)</span></li>'; }).join('') +
        MM.map(function(x){ return '<li' + (x.regle ? ' style="text-decoration:line-through;color:#667"' : ' class="ca-du"') + '>' + esc(x.txt) + ' <span class="mute">(' + esc(x.par) + ', ' + dateJ(x.t) + (x.regle ? ' · réglé par ' + esc(x.parR) + ', ' + dateJ(x.tr) : '') + ')</span>' + (!x.regle ? ' <button class="btn sm" onclick="AR.regler(\'' + did + '\',\'' + vid + '\',\'' + x.id + '\')">Réglé</button>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="ca-ok">Aucun manquant.</p>') +
      (f.notes ? '<h3 style="font-size:14px;margin:10px 0 4px">Notes de facturation</h3><div>' + nl(f.notes) + '</div>' : '') +
      '<h3 style="font-size:14px;margin:10px 0 4px">Validation</h3><div>État : <b>' + ETATS[f.etat || 'acompiler'] + '</b>' +
        (f.compile ? '<br>Compilé par ' + esc(f.compile.par) + ' le ' + dateH(f.compile.t) : '') +
        (f.signe ? '<div style="margin-top:6px;border:2px solid #0f766e;border-radius:8px;padding:8px 10px;display:inline-block"><b>Signé électroniquement</b> par ' + esc(f.signe.nom) + ', Directeur administratif et financier<br>le ' + dateH(f.signe.t) + ' · empreinte de contrôle <span style="font-family:monospace">' + esc(f.signe.emp) + '</span></div>' : '') +
        (mod ? '<div class="ca-du" style="margin-top:6px"><b>Attention :</b> la facture a changé depuis la signature. Le dossier doit être recompilé et signé à nouveau.</div>' : '') +
        ((f.envois || []).length ? '<br>Envois : ' + f.envois.map(function(e){ return esc(e.dest) + ' (' + esc(e.mode) + ', ' + dateH(e.t) + ', ' + esc(e.par) + ')'; }).join(' ; ') : '') + '</div>' +
      ((f.hist || []).length ? '<details style="margin-top:8px"><summary class="mute">Historique du dossier (' + f.hist.length + ')</summary>' + f.hist.slice().reverse().map(function(x){ return '<div class="mute" style="font-size:12px">' + dateH(x.t) + ' · ' + esc(x.txt) + ' · ' + esc(x.par) + '</div>'; }).join('') + '</details>' : '') + '</div>';
    var b = '<button class="btn" onclick="EN.imprimer(document.getElementById(\'ar_fac\').outerHTML)">Imprimer</button>' +
      '<button class="btn" onclick="AR.manquant(\'' + did + '\',\'' + vid + '\')">Noter un manquant</button>' +
      (montants(v).reste > 0 ? '<button class="btn" onclick="AR.relancer(\'' + did + '\',\'' + vid + '\')">Relancer la caisse</button>' : '') +
      ((f.etat || 'acompiler') === 'acompiler' || mod ? '<button class="btn pri" onclick="AR.compiler(\'' + did + '\',\'' + vid + '\')">Compiler le dossier</button>' : '') +
      (estDAF() && f.etat === 'compile' && !mod ? '<button class="btn pri" onclick="AR.signer(\'' + did + '\',\'' + vid + '\')">Signer</button>' : '') +
      (estDAF() && (f.etat === 'signe' || f.etat === 'envoye') && !mod ? '<button class="btn pri" onclick="AR.envoyer(\'' + did + '\',\'' + vid + '\')">Envoyer à…</button>' : '') +
      '<button class="btn" onclick="closeM()">Fermer</button>';
    modal('Dossier de facturation · ' + esc(EN.nomComplet(d)), h, b); large();
  };
  AR.manquant = function(did, vid){
    if(!estGestion()) return;   // SÉCURITÉ
    modal('Noter un manquant', '<div class="tk-f"><label>Pièce ou information manquante<input id="ar_mq" maxlength="160" placeholder="Ex. : bon de prise en charge de l\'assurance, signature du patient"></label><div id="ar_err" class="ca-du" style="font-size:13px"></div></div>',
      '<button class="btn" onclick="AR.facture(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="AR.manquantOk(\'' + did + '\',\'' + vid + '\')">Enregistrer</button>');
  };
  AR.manquantOk = function(did, vid, txt){
    var v = venue(did, vid); if(!v || !estGestion()) return null;   // SÉCURITÉ
    txt = String(txt === undefined ? val('ar_mq') : txt).trim().slice(0, 160);
    if(txt.length < 3){ var e = document.getElementById('ar_err'); if(e) e.textContent = 'Décrivez le manquant.'; return null; }
    v.fac = v.fac || {etat:'acompiler'}; v.fac.manq = v.fac.manq || [];
    var x = {id:'m' + uid(), txt:txt, t:Date.now(), par:USER.nom, regle:false}; v.fac.manq.push(x); hist(v, 'Manquant noté : ' + txt);
    journal('Facturation : manquant noté (' + txt + ') pour ' + idL(did)); ecrire(did); toast('Manquant noté.'); AR.facture(did, vid); return x;
  };
  AR.regler = function(did, vid, mid){
    var v = venue(did, vid), x = v && v.fac && (v.fac.manq || []).find(function(m){ return m.id === mid; }); if(!x || !estGestion()) return;   // SÉCURITÉ
    x.regle = true; x.tr = Date.now(); x.parR = USER.nom; hist(v, 'Manquant réglé : ' + x.txt);
    journal('Facturation : manquant réglé (' + x.txt + ') pour ' + idL(did)); ecrire(did); toast('Manquant réglé.'); AR.facture(did, vid);
  };
  AR.relancer = function(did, vid){
    var v = venue(did, vid); if(!v || !estGestion()) return;   // SÉCURITÉ
    var r = montants(v).reste; if(!r) return toast('Rien à payer.');
    msg(logins(function(c){ return c.role === 'caisse'; }), 'Facturation : reste à payer ' + F(r) + ' pour le patient ' + idL(did) + ' (venue n° ' + (v.num || '') + '). Merci de le recevoir à la caisse ou de le contacter.');
    hist(v, 'Relance de la caisse : reste ' + F(r)); journal('Facturation : relance de la caisse (' + F(r) + ') pour ' + idL(did)); ecrire(did); toast('Caisse relancée.'); AR.facture(did, vid);
  };
  AR.compiler = function(did, vid, forcer){
    var d = D()[did], v = venue(did, vid); if(!d || !v) return false;
    if(!estGestion()) { toast('Réservé au DAF et au responsable de facturation.'); return false; }   // SÉCURITÉ
    var M = tousManquants(d, v);
    if(M.length && !forcer){
      modal('Compiler malgré les manquants ?', '<p>Ce dossier a ' + M.length + ' manquant(s) :</p><ul>' + M.map(function(x){ return '<li class="ca-du">' + esc(x) + '</li>'; }).join('') + '</ul><p class="mute">Vous pouvez le compiler quand même (les manquants restent inscrits dans le dossier), ou revenir le compléter.</p>',
        '<button class="btn" onclick="AR.facture(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="AR.compiler(\'' + did + '\',\'' + vid + '\',true)">Compiler quand même</button>');
      return false;
    }
    v.fac = v.fac || {}; v.fac.etat = 'compile'; v.fac.compile = {par:USER.nom, login:USER.login, t:Date.now(), nbManq:M.length}; v.fac.signe = null;
    hist(v, 'Dossier compilé' + (M.length ? ' avec ' + M.length + ' manquant(s)' : ''));
    journal('Facturation : dossier compilé pour ' + idL(did) + ' (venue n° ' + (v.num || '') + ')');
    msg(logins(function(c){ return c.role === 'daf'; }), 'Facturation : dossier de ' + idL(did) + ' (venue n° ' + (v.num || '') + ') compilé, à signer' + (M.length ? ' (' + M.length + ' manquant(s))' : '') + '.');
    ecrire(did); toast('Dossier compilé : il attend la signature du DAF.'); if(document.getElementById('modal')) AR.facture(did, vid); return true;
  };
  AR.signer = function(did, vid){
    var v = venue(did, vid); if(!v) return;
    if(!estDAF()) return toast('La signature est réservée au DAF.');   // SÉCURITÉ
    modal('Signer le dossier de facturation', '<p>Je soussigné(e) <b>' + esc(USER.nom) + '</b>, Directeur administratif et financier, certifie le dossier de facturation de <b>' + esc(EN.nomComplet(D()[did])) + '</b> (venue n° ' + esc(v.num || '') + ') pour un total de <b>' + F(montants(v).total) + '</b>.</p><p class="mute">Votre nom, la date et une empreinte de contrôle de la facture sont inscrits dans le dossier. Toute modification ultérieure de la facture sera signalée.</p>',
      '<button class="btn" onclick="AR.facture(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="AR.signerOk(\'' + did + '\',\'' + vid + '\')">Je signe</button>');
  };
  AR.signerOk = function(did, vid){
    var v = venue(did, vid); if(!v || !estDAF()) return null;   // SÉCURITÉ
    if(!v.fac || v.fac.etat !== 'compile'){ toast('Le dossier doit d\'abord être compilé.'); return null; }
    v.fac.signe = {nom:USER.nom, login:USER.login, t:Date.now(), emp:empreinteFacture(did, v)}; v.fac.etat = 'signe';
    hist(v, 'Dossier signé par le DAF (empreinte ' + v.fac.signe.emp + ')'); journal('Facturation : dossier signé pour ' + idL(did) + ' (venue n° ' + (v.num || '') + ')');
    msg(logins(function(c){ return c.role === 'facturation'; }), 'Facturation : le DAF a signé le dossier de ' + idL(did) + ' (venue n° ' + (v.num || '') + ').');
    ecrire(did); toast('Dossier signé.'); AR.facture(did, vid); return v.fac.signe;
  };
  function destinataires(did, v){
    var L = []; if(montants(v).cnamgs > 0 || D()[did].cnamgs) L.push('CNAMGS');
    // SUPPRIME 0.9.9 : if(v.assur) L.push('Assurance : ' + v.assur.nom);
    assursV(v).forEach(function(a){ if(a.id !== 'cnamgs') L.push('Assurance : ' + a.nom); });   // MODIFIE 0.9.9 : chaque assurance complémentaire (la CNAMGS est déjà proposée)
    L.push('Médecin traitant' + (v.medNom ? ' : ' + v.medNom : ''), 'Direction générale', 'Patient');
    return L;
  }
  AR.envoyer = function(did, vid){
    var v = venue(did, vid); if(!v) return;
    if(!estDAF()) return toast('L\'envoi est réservé au DAF.');   // SÉCURITÉ
    modal('Envoyer le dossier signé', '<div class="tk-f"><div style="font-weight:600;font-size:13px">Destinataires</div>' + destinataires(did, v).map(function(x, i){ return '<label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" class="ar_dst" value="' + esc(x) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(x) + '</label>'; }).join('') +
      '<label>Autre destinataire (facultatif)<input id="ar_autre" maxlength="80" placeholder="Ex. : mutuelle de l\'entreprise du patient"></label>' +
      '<label>Mode d\'envoi pour les destinataires extérieurs<select id="ar_mode">' + MODES_ENVOI.slice(1).map(function(m){ return '<option>' + m + '</option>'; }).join('') + '</select></label>' +
      '<p class="mute" style="font-size:12px;margin:4px 0">Le médecin traitant et la direction générale reçoivent un message dans VIGIE. Pour les autres, imprimez le dossier signé.</p><div id="ar_err" class="ca-du" style="font-size:13px"></div></div>',
      '<button class="btn" onclick="AR.facture(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="AR.envoyerOk(\'' + did + '\',\'' + vid + '\')">Envoyer</button>');
  };
  AR.envoyerOk = function(did, vid, dests, mode){
    var v = venue(did, vid); if(!v || !estDAF()) return null;   // SÉCURITÉ
    if(!v.fac || !v.fac.signe || (v.fac.etat !== 'signe' && v.fac.etat !== 'envoye')){ toast('Le dossier doit d\'abord être signé.'); return null; }
    if(!dests){ dests = Array.prototype.slice.call(document.querySelectorAll('.ar_dst:checked')).map(function(i){ return i.value; }); var a = val('ar_autre'); if(a) dests.push(a.slice(0, 80)); }
    mode = mode || val('ar_mode') || 'Courrier';
    if(!dests.length){ var e = document.getElementById('ar_err'); if(e) e.textContent = 'Choisissez au moins un destinataire.'; return null; }
    var t = Date.now(), txt = 'Dossier de facturation signé par le DAF : patient ' + idL(did) + ', venue n° ' + (v.num || '') + ', total ' + F(montants(v).total) + '.';
    v.fac.envois = v.fac.envois || [];
    dests.forEach(function(x){
      var interne = /^Médecin traitant/.test(x) ? [v.med].concat((v.cs || []).map(function(c){ return c.med; })) : x === 'Direction générale' ? logins(function(c){ return c.role === 'dg'; }) : null;
      if(interne) msg(interne.filter(function(l, i, A){ return l && A.indexOf(l) === i; }), txt);
      v.fac.envois.push({id:'e' + uid(), dest:x, mode:interne ? 'Messagerie VIGIE' : mode, t:t, par:USER.nom});
    });
    v.fac.etat = 'envoye'; hist(v, 'Dossier envoyé à : ' + dests.join(', '));
    journal('Facturation : dossier de ' + idL(did) + ' envoyé à ' + dests.join(', ')); ecrire(did); toast('Envoi enregistré.'); AR.facture(did, vid); return v.fac.envois;
  };

  /* =========================================================
     4. PAGES « FACTURATION » ET « DOSSIERS PATIENTS »
     ========================================================= */
  AR.filtre = function(f){ ST.filtre = f; render(); };
  AR.chercher = function(champ, q){ ST[champ] = String(q || ''); var e = document.getElementById(champ === 'q' ? 'ar_q' : 'ar_qd'), pos = e ? e.selectionStart : 0; render(); var n = document.getElementById(champ === 'q' ? 'ar_q' : 'ar_qd'); if(n){ n.focus(); try{ n.setSelectionRange(pos, pos); }catch(x){} } };
  function correspond(x, q){ q = String(q || '').trim().toLowerCase(); if(!q) return true; return (EN.nomComplet(x.d) + ' ' + x.did + ' ' + idL(x.did) + ' ' + (x.d.cnamgs || '') + ' ' + ((x.v || x.der || {}).medNom || '')).toLowerCase().indexOf(q) > -1; }
  function classe(x){
    var f = fac(x.v), m = montants(x.v), M = tousManquants(x.d, x.v);
    return {etat:f.etat || 'acompiler', manq:M.length, imp:m.reste > 0, m:m, mod:modifieeApresSignature(x.did, x.v)};
  }
  AR.classe = function(did, vid){ var d = D()[did], v = venue(did, vid); return d && v ? classe({did:did, d:d, v:v}) : null; };
  function vFac(){
    var L = venuesFact().map(function(x){ x.c = classe(x); return x; });
    var T = L.reduce(function(a, x){ a.total += x.c.m.total; a.paye += x.c.m.paye; a.reste += x.c.m.reste; a.cnamgs += x.c.m.cnamgs; a.assur += x.c.m.assur; return a; }, {total:0, paye:0, reste:0, cnamgs:0, assur:0});
    var cpt = {tous:L.length, acompiler:0, manq:0, imp:0, compile:0, signe:0, envoye:0};
    L.forEach(function(x){ cpt[x.c.etat]++; if(x.c.manq) cpt.manq++; if(x.c.imp) cpt.imp++; });
    var FI = [['tous', 'Tous'], ['acompiler', 'À compiler'], ['manq', 'Avec manquants'], ['imp', 'Impayés'], ['compile', 'À signer'], ['signe', 'Signés'], ['envoye', 'Envoyés']];
    var vis = L.filter(function(x){ var f = ST.filtre; return (f === 'tous' || (f === 'manq' ? x.c.manq : f === 'imp' ? x.c.imp : x.c.etat === f)) && correspond(x, ST.q); });
    $('#view').innerHTML =
      '<div class="ca-k"><div><span class="mute">Total des prestations</span><b>' + F(T.total) + '</b></div><div><span class="mute">Encaissé (part patient)</span><b>' + F(T.paye) + '</b></div><div><span class="mute">Impayés</span><b class="ca-du">' + F(T.reste) + '</b></div><div><span class="mute">À réclamer à la CNAMGS</span><b>' + F(T.cnamgs) + '</b></div><div><span class="mute">À réclamer aux assurances</span><b>' + F(T.assur) + '</b></div></div>' +
      '<div class="card" style="margin-top:12px"><div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">' + FI.map(function(f){ return '<button class="btn sm' + (ST.filtre === f[0] ? ' pri' : '') + '" onclick="AR.filtre(\'' + f[0] + '\')">' + f[1] + ' (' + cpt[f[0]] + ')</button>'; }).join('') +
        '<input id="ar_q" style="margin-left:auto;min-width:240px" placeholder="Rechercher : nom, identifiant, n° CNAMGS, médecin" value="' + esc(ST.q) + '" oninput="AR.chercher(\'q\',this.value)"></div>' +
      (vis.length ? '<div style="overflow-x:auto;margin-top:10px"><table class="ca-f" style="width:100%"><tr><th>Patient</th><th>Venue</th><th>Médecin</th><th class="n">Total</th><th class="n">Payé</th><th class="n">Reste</th><th class="n">CNAMGS</th><th class="n">Assurance</th><th>Manquants</th><th>État</th><th></th></tr>' +
        vis.slice(0, 300).map(function(x){ var c = x.c; return '<tr><td><b>' + esc(EN.nomComplet(x.d)) + '</b><br><span class="mute" style="font-family:monospace">' + esc(idL(x.did)) + '</span></td><td>n° ' + esc(x.v.num || '') + '<br><span class="mute">' + dateJ(x.v.debut) + (x.v.fin ? ' → ' + dateJ(x.v.fin) : ' · en cours') + '</span></td><td>' + esc(x.v.medNom || '') + '</td><td class="n">' + F(c.m.total) + '</td><td class="n">' + F(c.m.paye) + '</td><td class="n' + (c.m.reste ? ' ca-du' : '') + '">' + F(c.m.reste) + '</td><td class="n">' + (c.m.cnamgs ? F(c.m.cnamgs) : '') + '</td><td class="n">' + (c.m.assur ? F(c.m.assur) : '') + '</td><td>' + (c.manq ? '<span class="ca-du">' + c.manq + '</span>' : '<span class="ca-ok">0</span>') + '</td><td>' + ETATS[c.etat] + (c.mod ? '<br><span class="ca-du">facture modifiée</span>' : '') + '</td><td><button class="btn sm pri" onclick="AR.facture(\'' + x.did + '\',\'' + x.v.id + '\')">Ouvrir</button></td></tr>'; }).join('') + '</table></div>' : '<p class="mute" style="margin-top:10px">Aucun dossier.</p>') + '</div>' +
      '<p class="mute" style="font-size:12px">Le responsable de facturation compile les dossiers ; le DAF les signe puis les envoie. Chaque dossier s\'imprime depuis sa fenêtre.</p>';
  }
  function vDossiers(){
    var L = mesDossiers().filter(function(x){ return correspond(x, ST.qd); }), med = estMedecin();
    $('#view').innerHTML = '<div class="card"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><div class="mute" style="flex:1;min-width:260px">' + (med ? 'Les dossiers médicaux complets de vos patients : consultations, paramètres, examens et résultats (laboratoire, radiologie, scanner, IRM), ordonnances, hospitalisation, traitements. Imprimables ; rendez-vous depuis le dossier.' : 'Les dossiers patients avec toute la partie facturation : actes réalisés, factures, reçus, parts CNAMGS et assurances, restes dus. Le contenu médical (diagnostics, résultats) reste réservé au médecin traitant.') + '</div>' +
      '<input id="ar_qd" style="min-width:240px" placeholder="Rechercher : nom, identifiant, n° CNAMGS" value="' + esc(ST.qd) + '" oninput="AR.chercher(\'qd\',this.value)"></div>' +
      (L.length ? '<div style="overflow-x:auto;margin-top:10px"><table class="ca-f" style="width:100%"><tr><th>Patient</th><th>Identifiant</th><th>Dernière venue</th><th>Venues</th><th>Statut</th>' + (med ? '' : '<th class="n">Reste dû</th>') + '<th></th></tr>' +
        L.slice(0, 400).map(function(x){ return '<tr><td><b>' + esc(EN.nomComplet(x.d)) + '</b></td><td style="font-family:monospace">' + esc(idL(x.did)) + '</td><td>' + dateJ(x.der.debut) + ' · ' + esc(x.der.medNom || '') + '</td><td>' + x.nb + '</td><td>' + (x.archive ? 'Archivé' : '<b>En cours</b>') + '</td>' + (med ? '' : '<td class="n' + (x.reste ? ' ca-du' : '') + '">' + F(x.reste) + '</td>') + '<td><button class="btn sm pri" onclick="AR.dossier(\'' + x.did + '\')">Ouvrir</button></td></tr>'; }).join('') + '</table></div>' : '<p class="mute" style="margin-top:10px">Aucun dossier.</p>') + '</div>';
  }
  AR.vFac = vFac; AR.vDossiers = vDossiers;

  /* ---------------------------------------------------------------- menus */
  MENU.push(['fac', 'Facturation'], ['dpat', 'Dossiers patients']);
  ICON.fac = '<path d="M6 2h9l5 5v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm8 1.5V8h4.5zM8 12v2h8v-2zm0 4v2h8v-2zm0-8v2h4V8z"/>';
  ICON.dpat = '<path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8zm5 5a2 2 0 1 1-2 2 2 2 0 0 1 2-2zm4 8h-8v-1c0-1.3 2.7-2 4-2s4 .7 4 2z"/>';
  function ajouterMenu(){
    GESTION.forEach(function(r){ var m = ROLES[r] && ROLES[r].menu; if(m && m.indexOf('fac') < 0){ var i = m.indexOf('fin'); m.splice(i > -1 ? i + 1 : (r === 'facturation' ? 0 : m.length), 0, 'fac'); } });   // DAF : juste après « Caisse et recettes » ; responsable de facturation : page d'arrivée
    LECTEURS.forEach(function(r){ var m = ROLES[r] && ROLES[r].menu; if(m && m.indexOf('dpat') < 0){ var i = m.indexOf('fac'); if(i < 0) i = m.indexOf('msg') - 1; m.splice(i > -2 ? i + 1 : m.length, 0, 'dpat'); } });
  }
  ajouterMenu();
  var PAGES = {fac:['Facturation', vFac, GESTION], dpat:['Dossiers patients', vDossiers, LECTEURS]};
  var render0 = window.render;
  window.render = function(){
    if(USER && ROLES[USER.role] && (GESTION.concat(LECTEURS).indexOf(USER.role) > -1)) ajouterMenu();   // rôle créé plus tard
    var pg = USER && PAGES[VIEW];
    if(pg){
      var k = VIEW;
      if(!ROLES[USER.role] || ROLES[USER.role].menu.indexOf(k) < 0 || pg[2].indexOf(USER.role) < 0){ VIEW = ROLES[USER.role] ? ROLES[USER.role].menu[0] : 'dash'; return render0.apply(this, arguments); }   // SÉCURITÉ
      VIEW = 'msg';   // cadre de la page (menu, titre) : la messagerie est ouverte à ces rôles
      try{ render0.apply(this, arguments); }catch(e){} finally { VIEW = k; }
      try{ nav(); }catch(e){}
      var t = document.getElementById('title'); if(t && t.firstChild) t.firstChild.textContent = pg[0];
      try{ pg[1](); }catch(e){ if(window.console) console.error(e); }
      return;
    }
    return render0.apply(this, arguments);
  };

  /* ---------------------------------------------------------------- rendez-vous depuis la fiche du patient (enrôlement, infirmière, médecin) */
  var ouvrir0 = PP.H && PP.H.ouvrirExtra;
  if(PP.H) PP.H.ouvrirExtra = function(p, agir){
    var r = ouvrir0 ? ouvrir0(p, agir) || {} : {}, av = '';
    if(p && p.dossier && window.RV && RV.pour && ['enrolement', 'infirmier', 'medecin'].indexOf(role()) > -1) av = '<button class="btn" onclick="RV.pour(\'' + p.dossier + '\')">Donner un rendez-vous</button>';
    return {corps:r.corps || '', acts:r.acts || '', avant:(r.avant || '') + av};
  };

  /* ---------------------------------------------------------------- accès depuis le dossier médical (médecin) */
  var consult0 = DM.consult;
  DM.consult = function(did, vid){
    var r = consult0.apply(this, arguments);
    var f = document.querySelector('#modal button[onclick^="DM.fermer"]');
    if(f && estMedecin() && DM.droits(did, vid).tout){
      f.insertAdjacentHTML('beforebegin', '<button class="btn" onclick="AR.dossier(\'' + did + '\')">Dossier patient archivé</button>' + (window.RV && RV.pour ? '<button class="btn" onclick="RV.pour(\'' + did + '\')">Donner un rendez-vous</button>' : ''));
    }
    return r;
  };
})();
