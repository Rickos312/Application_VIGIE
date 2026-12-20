(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (14/12/2026) – CAISSE ET FACTURE DU PATIENT
     ERGI SYSTEMS NUMERIC
     1. Facture de la venue : consultation (quote-part du médecin, à l'enrôlement),
        examens (tarifs du laboratoire et de l'imagerie), médicaments (chiffrés par
        la pharmacie), nuits et soins d'hospitalisation.
     2. Les 4 fonctions de la caisse :
        - encaisser, avec un REÇU numéroté à chaque paiement (imprimable) ;
        - ANNULER un paiement saisi par erreur : le caissier demande avec un motif,
          le DAF valide ou refuse ; tout est écrit dans le journal ;
        - CLÔTURER la caisse du jour : totaux par mode de paiement, annulations
          déduites, espèces attendues et comptées, écart ;
        - RÈGLE DES NUITS (réglage) : une nuit par minuit passé dans le lit, ou par
          tranche de 24 h commencée ; une nuit facturée ne l'est jamais deux fois.
     3. À chaque paiement, le service concerné est prévenu : « Payé » sur le patient
        dans sa salle d'attente et message automatique (médecin, laboratoire,
        imagerie, pharmacie, hospitalisation ; bureau d'enrôlement quand tout est payé
        avant la sortie).
     4. Page « Caisse et recettes » du DAF (validation des annulations, recettes,
        clôtures) ; le directeur général la consulte.
     5. Tarifs (Parcours patient > Organisation, administrateur) : examens, nuits
        (lit standard, lit VIP), soin infirmier, règle des nuits, code de l'hôpital.
     6. AJOUTE (14/12/2026) : DEUX TARIFS PAR EXAMEN, sans et avec CNAMGS. Quand le
        médecin demande un examen, le patient revient à la caisse ; la caisse voit
        chaque examen demandé (et le médecin qui l'a demandé) et choisit le tarif
        (« sans CNAMGS » par défaut ; « avec CNAMGS » sur présentation de la carte).
        Le tarif choisi est écrit sur la ligne de la facture (dossier du patient),
        sur le reçu, à la clôture de caisse et sur la page du DAF, avec la part
        restant à réclamer à la CNAMGS (tarif sans − tarif avec).
     7. AJOUTE (14/12/2026, demande d'Eric) : DEUX TARIFS POUR LES NUITS ET LES SOINS
        D'HOSPITALISATION, sans et avec prise en charge (CNAMGS). Tarifs proposés :
        nuit en lit standard 15 000 / 10 000, nuit en lit VIP 25 000 / 18 000, soin
        infirmier 5 000 / 3 000 (F CFA). Comme pour les examens, la caisse choisit
        le tarif sur chaque ligne ; le reçu, la clôture et la page du DAF montrent
        le bilan de l'hospitalisation et la part à réclamer à la CNAMGS.
     ========================================================= */
  var VERSION = '0.9.8';
  if(!window.PP || !PP.I || !PP.H || !window.EN) return;
  var I = PP.I, H = PP.H;
  var CA = window.CA = {};
  var MODES = ['Espèces', 'Mobile money', 'Carte bancaire', 'Chèque', 'Prise en charge CNAMGS'];
  var F = EN.F, idL = EN.idLisible;

  function C(){ if(!S.caisse) S.caisse = {session:1, debut:Date.now(), recus:[], annul:[], clotures:[]}; var c = S.caisse; c.recus = c.recus || []; c.annul = c.annul || []; c.clotures = c.clotures || []; c.ajust = c.ajust || []; c.relNuits = c.relNuits || []; return c; }   // MODIFIE 1.0 : + ajust (réductions et annulations DAF → DG), relNuits (relances des nuits non facturées)
  var HOSP_DEFAUT = {nuitStd:[15000, 10000], nuitVip:[25000, 18000], soin:[5000, 3000]};   // AJOUTE (14/12/2026) : [sans, avec prise en charge] en F CFA
  function tarifH(t, k, i){ var v = t[k + (i ? 'C' : '')]; return i ? (v !== undefined && v !== '' ? Math.max(0, +v || 0) : HOSP_DEFAUT[k][1]) : ((+v || 0) > 0 ? +v : HOSP_DEFAUT[k][0]); }   // AJOUTE : tarif enregistré, sinon tarif proposé (un tarif « sans » vide ou à 0 reprend le tarif proposé)
  // SUPPRIME : function T(){ … nuitStd:+t.nuitStd || 0, nuitVip:+t.nuitVip || 0, soin:+t.soin || 0 … } (nuits et soin à 0 F si l'administrateur ne les saisissait pas)
  function T(){ var t = (S.settings && S.settings.tarifs) || {}; return {ex:t.ex || {}, exC:t.exC || {}, nuitStd:tarifH(t, 'nuitStd', 0), nuitStdC:tarifH(t, 'nuitStd', 1), nuitVip:tarifH(t, 'nuitVip', 0), nuitVipC:tarifH(t, 'nuitVip', 1), soin:tarifH(t, 'soin', 0), soinC:tarifH(t, 'soin', 1), regle:t.regle === '24h' ? '24h' : 'minuit'}; }   // MODIFIE (14/12/2026) : + tarifs avec prise en charge (nuitStdC, nuitVipC, soinC) et tarifs proposés par défaut
  CA.HOSP_DEFAUT = HOSP_DEFAUT;   // AJOUTE
  CA.T = T;   // MODIFIE : T().exC = tarifs des examens avec CNAMGS
  function maint(){ return Date.now(); }
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t + ', par ' + (USER ? USER.nom : '')}); }
  function uid(){ return I.uidPP(); }
  function estCaisse(){ return !!USER && (USER.role === 'caisse' || I.mesSalles().indexOf('caisse') > -1); }
  function estDAF(){ return !!USER && USER.role === 'daf'; }
  function comptesRole(f){ return (S.comptes || []).filter(function(c){ return c.actif !== false && f(c); }).map(function(c){ return c.login; }); }
  function venue(p){ return EN.venueDe(p); }
  function lignesDu(v){ return (v ? v.lignes : []).filter(function(l){ return l.etat === 'du'; }); }
  function reste(v){ return lignesDu(v).reduce(function(a, l){ return a + l.mt; }, 0); }
  function total(v){ return (v ? v.lignes : []).reduce(function(a, l){ return a + l.mt; }, 0); }
  var AV = 'Avance du patient';   // AJOUTE 1.0 : mode de paiement « déduit de l'avance » (pas d'argent reçu : il l'a été au versement de l'avance)
  function avances(v){ return (v && v.avances || []).filter(function(a){ return !a.annule; }); }   // AJOUTE 1.0 : avances versées sur la venue (sauf annulées)
  function avVerse(v){ return avances(v).reduce(function(a, x){ return a + x.mt; }, 0); }   // AJOUTE 1.0 : total des avances
  function avImpute(v){ return (v ? v.lignes : []).reduce(function(a, l){ return a + (l.etat === 'paye' && l.pay && l.pay.mode === AV ? l.mt : 0); }, 0); }   // AJOUTE 1.0 : part de l'avance déjà utilisée
  function soldeAv(v){ return Math.max(0, avVerse(v) - avImpute(v)); }   // AJOUTE 1.0 : avance encore disponible
  function encaisse(r){ return r.mode === AV ? 0 : r.total; }   // AJOUTE 1.0 : argent reçu par un reçu (0 pour un paiement déduit de l'avance)
  CA.reste = function(p){ return reste(venue(p)); };
  CA.resteVenue = reste; CA.encaisseRecu = encaisse; CA.recus = function(){ return (S && S.caisse && S.caisse.recus) || []; };   // AJOUTE 1.1 (20/12/2026) : reste dû d'une venue, argent reçu par un reçu, liste des reçus (tableau de bord de la direction générale)
  function patientsActifs(){ return Object.keys(I.ST.pts).map(function(k){ return I.ST.pts[k]; }).filter(function(p){ return p && !p.fin; }); }
  function P(pid){ return I.ST.pts[pid]; }
  // SUPPRIME : function tarifExamen(nom) (un seul tarif par examen), remplacée par tarifsExamen ci-dessous
  // AJOUTE : tarifs proposés par défaut (F CFA) : [sans CNAMGS, avec CNAMGS] ; modifiables dans Organisation
  var TARIFS_DEFAUT = {'Prise de sang':[10000, 5000], 'Radiographie':[20000, 12000], 'Échographie':[25000, 18000], 'Scanner':[35000, 26500], 'IRM':[45000, 38000]};
  // AJOUTE 1.0 (demande d'Eric du 20/12/2026) : actes de kinésithérapie et de psychologie, CNAMGS à 80 % comme les autres prestations.
  // Psychologie : tarif avec CNAMGS = tarif sans CNAMGS tant qu'Eric n'a pas fixé de tarif conventionné (modifiable dans Organisation > Tarifs).
  Object.assign(TARIFS_DEFAUT, {'Bilan initial de kinésithérapie':[15000, 10000], 'Séance de kinésithérapie':[10000, 7000], 'Séance de kinésithérapie au lit ou à domicile':[15000, 10000],   // AJOUTE 1.0 (kiné / psy, 20/12/2026)
    // SUPPRIME 1.0 (tarifs conventionnés, 20/12/2026) : 'Première consultation psychologique':[25000, 25000], 'Séance de suivi psychologique':[20000, 20000], 'Séance de famille ou de couple':[30000, 30000], 'Bilan psychologique (tests)':[40000, 40000]});
    'Première consultation psychologique':[25000, 17000], 'Séance de suivi psychologique':[20000, 13000], 'Séance de famille ou de couple':[30000, 20000], 'Bilan psychologique (tests)':[40000, 27000]});   // MODIFIE 1.0 (décision d'Eric du 20/12/2026) : tarifs psy conventionnés CNAMGS (la CNAMGS paie 80 % du tarif avec CNAMGS)
  CA.TARIFS_DEFAUT = TARIFS_DEFAUT;   // AJOUTE
  function cleExamen(nom, liste){ return liste.filter(function(x){ return nom === x || nom.indexOf(x + ' ') === 0; }).sort(function(a, b){ return b.length - a.length; })[0] || ''; }   // AJOUTE : « Radiographie du thorax » → « Radiographie »
  function tarifsExamen(nom){   // AJOUTE : {cle, sans, avec} ; un tarif enregistré l'emporte sur le tarif par défaut
    var t = T(), noms = Object.keys(t.ex).concat(Object.keys(t.exC)).concat(Object.keys(TARIFS_DEFAUT)), k = cleExamen(nom, noms), d = TARIFS_DEFAUT[k] || [0, 0];
    var sans = t.ex[k] !== undefined ? +t.ex[k] || 0 : d[0], avec = t.exC[k] !== undefined ? +t.exC[k] || 0 : d[1];
    if(t.exC[k] === undefined && avec > sans) avec = sans;   // AJOUTE : tarif par défaut jamais plus cher que le tarif sans CNAMGS enregistré
    return {cle:k || nom, sans:sans, avec:avec};
  }
  CA.tarifsExamen = tarifsExamen;   // AJOUTE
  function deuxTarifs(l){ return !!l && (l.k === 'exam' || l.k === 'nuit' || l.k === 'soin'); }   // AJOUTE (14/12/2026) : lignes à deux tarifs (examens, nuits, soins)
  CA.deuxTarifs = deuxTarifs;   // AJOUTE
  function tarifLigne(l){   // AJOUTE : tarifs d'une ligne d'examen (lignes créées avant cette version : tarifs actuels)
    if(l.k !== 'exam'){ if(deuxTarifs(l) && l.ts === undefined){ l.ts = l.mt; l.ta = l.mt; l.tarif = l.tarif || 'sans'; } return l; }   // AJOUTE (14/12/2026) : nuit ou soin facturé avant cette version : un seul tarif (inchangé)
    if(l.ts === undefined){ var x = tarifsExamen(l.lib); l.ex = l.ex || x.cle; l.ts = l.etat === 'paye' ? l.mt : x.sans; l.ta = x.avec; l.tarif = l.tarif || 'sans'; }
    return l;
  }
  // SUPPRIME 0.9.9 : function partLigne(l){ return deuxTarifs(l) && l.tarif === 'avec' ? Math.max(0, (+l.ts || 0) - (+l.ta || 0)) : 0; }   // AJOUTE (14/12/2026) : part à réclamer à la CNAMGS
  function partLigne(l){ return Array.isArray(l.parts) ? +l.partC || 0 : deuxTarifs(l) && l.tarif === 'avec' ? Math.max(0, (+l.ts || 0) - (+l.ta || 0)) : 0; }   // MODIFIE 0.9.9 : part à réclamer à la CNAMGS (80 % du tarif CNAMGS, toutes prestations) ; lignes d'avant la 0.9.9 : écart des deux tarifs
  CA.partLigne = partLigne;   // AJOUTE 0.9.9
  /* AJOUTE (cahier des charges §3.3) : assurances et mutuelles complémentaires. La part de l'organisme s'applique au montant
     restant au patient après le choix du tarif CNAMGS ; l.mt0 = montant avant assurance, l.partA = part de l'assurance, l.mt = part du patient */
  var ASSUR_DEFAUT = ['ASCOMA', 'Gras Savoye', 'AXA', 'NSIA', 'Ogar'];   // AJOUTE : organismes proposés, taux 80 % modifiable par l'administrateur
  // SUPPRIME 0.9.9 : function assurances(){ var a = S.settings && S.settings.assurances; return Array.isArray(a) ? a : ASSUR_DEFAUT.map(function(n, i){ return {id:'as' + (i + 1), nom:n, taux:80, actif:true}; }); }
  var CNAMGS = {id:'cnamgs', nom:'CNAMGS', taux:80, actif:true};   // AJOUTE 0.9.9 : la CNAMGS est un organisme de la liste (80 % de chaque prestation, taux modifiable par l'administrateur)
  function estCnamgs(a){ return !!a && a.id === 'cnamgs'; }   // AJOUTE 0.9.9
  CA.estCnamgs = estCnamgs;   // AJOUTE 0.9.9
  function assurances(){   // MODIFIE 0.9.9 : la CNAMGS est toujours en tête de la liste
    var a = S.settings && S.settings.assurances, L = Array.isArray(a) ? a.slice() : ASSUR_DEFAUT.map(function(n, i){ return {id:'as' + (i + 1), nom:n, taux:80, actif:true}; });   // MODIFIE 0.9.9 (avant : même liste, sans la CNAMGS)
    if(!L.some(estCnamgs)) L.unshift(Object.assign({}, CNAMGS));   // AJOUTE 0.9.9 : CNAMGS ajoutée aux listes déjà enregistrées
    return L.sort(function(x, y){ return estCnamgs(y) - estCnamgs(x); });   // AJOUTE 0.9.9
  }
  CA.assurances = assurances;   // AJOUTE
  function baseLigne(l){ if(deuxTarifs(l)){ tarifLigne(l); return l.tarif === 'avec' ? +l.ta || 0 : +l.ts || 0; } return l.mt0 !== undefined && l.mt0 !== null ? +l.mt0 || 0 : +l.mt || 0; }   // AJOUTE : montant avant assurance
  /* AJOUTE 0.9.9 : assurances de la venue (2 au plus : par exemple CNAMGS + complémentaire), la CNAMGS en premier */
  function assursVenue(v){ return v ? [v.assur, v.assur2].filter(function(a){ return a && a.nom; }).sort(function(x, y){ return estCnamgs(y) - estCnamgs(x); }) : []; }   // AJOUTE 0.9.9
  CA.assursVenue = assursVenue;   // AJOUTE 0.9.9
  function nomsAssur(v){ return assursVenue(v).map(function(a){ return a.nom + ' (' + a.taux + ' %)'; }).join(' + '); }   // AJOUTE 0.9.9 : « CNAMGS (80 %) + ASCOMA (80 %) »
  CA.nomsAssur = nomsAssur;   // AJOUTE 0.9.9
  function nouveauCalcul(l){ return !!l && Array.isArray(l.parts); }   // AJOUTE 0.9.9 : ligne calculée avec la CNAMGS à 80 % (l.parts) ; sinon ligne facturée avant la 0.9.9
  CA.nouveauCalcul = nouveauCalcul;   // AJOUTE 0.9.9
  function assurLigne(v, l){   // AJOUTE : part de l'assurance sur une ligne encore à payer (une ligne payée ne change plus)
    if(!v || !l || l.etat !== 'du' || l.annulDem) return;
    // SUPPRIME 0.9.9 : var b = baseLigne(l), a = v.assur && +v.assur.taux > 0 ? Math.round(b * Math.min(100, +v.assur.taux) / 100) : 0;
    // SUPPRIME 0.9.9 : l.mt0 = b; l.partA = a; l.org = a ? v.assur.nom : null; l.mt = b - a;   // null et 0 plutôt que delete (fusion des documents)
    var A = assursVenue(v), cn = A.some(estCnamgs);   // AJOUTE 0.9.9
    if(deuxTarifs(l)){ tarifLigne(l); l.tarif = cn ? 'avec' : 'sans'; }   // AJOUTE 0.9.9 : le tarif suit l'assurance (tarif CNAMGS si la CNAMGS est cochée)
    var b = baseLigne(l), reste = b, pc = 0, pa = 0, orgs = [], parts = [];   // AJOUTE 0.9.9
    A.forEach(function(a){   // AJOUTE 0.9.9 : la 1re assurance prend son taux du montant, la 2e (complémentaire) son taux de ce qui reste
      var x = +a.taux > 0 ? Math.round(reste * Math.min(100, +a.taux) / 100) : 0; reste -= x;   // AJOUTE 0.9.9
      if(estCnamgs(a)) pc += x; else { pa += x; if(x) orgs.push(a.nom); }   // AJOUTE 0.9.9
      if(x) parts.push({org:a.nom, mt:x, c:estCnamgs(a) ? 1 : 0});   // AJOUTE 0.9.9
    });
    l.mt0 = b; l.partC = pc; l.partA = pa; l.org = orgs.length ? orgs.join(' + ') : null; l.parts = parts; l.mt = reste;   // AJOUTE 0.9.9 ; null et 0 plutôt que delete (fusion des documents)
    appliquerReduc(l);   // AJOUTE 1.0 : réduction validée par le DG, réappliquée après chaque calcul (part du patient)
  }
  function assurVenue(v){ (v ? v.lignes : []).forEach(function(l){ assurLigne(v, l); }); }   // AJOUTE
  function montantReduc(mt, r){ return r ? (r.pct ? Math.round(mt * Math.min(100, Math.max(0, +r.pct)) / 100) : Math.min(mt, Math.max(0, Math.round(+r.mt || 0)))) : 0; }   // AJOUTE 1.0 : réduction (montant ou pourcentage) sur la part du patient
  function appliquerReduc(l){ if(!l.reducDG) return; var r = montantReduc(l.mt, l.reducDG); l.remise = r; l.mt = Math.max(0, l.mt - r); }   // AJOUTE 1.0
  CA.assurVenue = assurVenue;   // AJOUTE
  function nomHosp(l){ return l.k === 'soin' ? 'Soin infirmier' : (l.lit === 'vip' ? 'Nuit en lit VIP' : 'Nuit en lit standard'); }   // AJOUTE (14/12/2026) : ligne du bilan de l'hospitalisation
  function numRecu(){ var d = new Date(); return String(d.getFullYear()).slice(2) + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + '-' + Math.random().toString(36).slice(2, 4).toUpperCase(); }
  function msg(logins, txt){ try{ if(window.VG && VG.envoyerAuto && logins.length) VG.envoyerAuto(logins, txt, 'normal'); }catch(e){} }

  var css = document.createElement('style');
  css.textContent =
    '.ca-f td,.ca-f th{font-size:13px;padding:6px}.ca-f td.n{text-align:right;white-space:nowrap}.ca-tot{display:flex;gap:14px;justify-content:flex-end;flex-wrap:wrap;margin:6px 0;font-size:14px}.ca-tot b{font-size:16px}' +
    '.ca-ok{color:#1f7a3f;font-weight:600}.ca-du{color:#b42318;font-weight:600}.ca-at{color:#9a5b00;font-weight:600}' +
    '.chip.pay{background:#e3f5e9;color:#1f7a3f}.chip.npay{background:#fde8e6;color:#b42318}' +
    '.ca-dg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}.ca-dg label{display:block;font-size:13px;font-weight:600}.ca-dg select,.ca-dg input,.ca-dg textarea{width:100%;box-sizing:border-box;margin-top:3px}.ca-dg .full{grid-column:1/-1}.ca-dgap{margin:10px 0;padding:8px;background:#f4f7fb;border-radius:8px;font-size:14px}.ca-ann td{color:#6b7280}' +   // AJOUTE 1.0 : demande au DG, lignes annulées
    '.ca-pan{margin-bottom:12px}.ca-pan .row{flex-wrap:wrap;gap:8px}.ca-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0}.ca-k div{background:#f2f6fa;border-radius:8px;padding:8px 10px}.ca-k b{display:block;font-size:18px}' +
    '.precu{font-family:system-ui,sans-serif;width:80mm;font-size:12px}.precu h2{font-size:15px;margin:0}.precu table{width:100%;border-collapse:collapse}.precu td{padding:2px 0;border-bottom:1px dotted #999}.precu td.n{text-align:right}';
  document.head.appendChild(css);

  /* =========================================================
     FACTURE : lignes ajoutées par les services
     ========================================================= */
  function ajouterLigne(p, o){
    var v = venue(p); if(!v) return null;
    var l = Object.assign({id:'l' + uid(), etat:'du', cree:maint(), par:USER.nom}, o);
    v.lignes.push(l); assurLigne(v, l); return l;   // MODIFIE (§3.3) : + part de l'assurance de la venue (SUPPRIME : v.lignes.push(l); return l;)
  }
  var SVC_EX = {'x:labo':'Laboratoire', 'x:img':'Imagerie', 'x:kine':'Kinésithérapie', 'x:psy':'Psychologie'};   // AJOUTE 1.0 (kiné / psy, 20/12/2026) : service écrit sur la ligne de facture
  CA.SVC_EX = SVC_EX;   // AJOUTE 1.0 (kiné / psy, 20/12/2026)
  CA.ligneActe = function(p, x, dest){ return ligneExamen(p, x, dest); };   // AJOUTE 1.0 (kiné / psy, 20/12/2026) : séance facturée par le kinésithérapeute ou le psychologue (séance au lit : reeduc.js)
  // AJOUTE : ligne d'examen avec ses deux tarifs ; « sans CNAMGS » tant que la caisse n'a pas choisi
  function ligneExamen(p, x, dest){
    var t = tarifsExamen(x);
    return ajouterLigne(p, {k:'exam', svc:SVC_EX[dest] || 'Laboratoire', lib:x,   /* MODIFIE 1.0 : + Kinésithérapie, Psychologie (avant : dest === 'x:img' ? 'Imagerie' : 'Laboratoire') */ ex:t.cle, ts:t.sans, ta:t.avec, tarif:'sans', partC:0, mt:t.sans, dest:dest, presc:USER && USER.role === 'medecin' ? USER.nom : ''});
  }
  // examens : le médecin choisit « passer d'abord à la caisse »
  H.examensCaisse = function(id, dest, ex, prec){
    var p = P(id); if(!p) return;
    if(p.dossier) ex.forEach(function(x){ ligneExamen(p, x, dest); });   // MODIFIE : deux tarifs (sans / avec CNAMGS)
    p.exAttente = {dest:dest, ex:ex, prec:prec || ''}; p.suite = dest;
    PP.deplacer(id, 'caisse');
    save();
  };
  // depuis la caisse, l'envoi au laboratoire reprend les examens déjà choisis (et payés)
  var dem0 = H.avantDemander;
  H.avantDemander = function(p, dest){
    if(dem0 && dem0(p, dest)) return true;
    if(p.exAttente && p.exAttente.dest === dest){ var x = p.exAttente; p.exAttente = null; PP.deplacer(p.id, dest, {ex:x.ex, prec:x.prec, dejaFacture:true}); return true; }   // MODIFIE (14/12/2026) : p.exAttente = null au lieu de delete (l'écriture en ligne fusionne les champs : un champ supprimé revenait et pouvait servir une 2e fois sans paiement)
    if(dest === 'sortie' && p.dossier && reste(venue(p)) > 0){
      modal('Reste à payer', '<p>Il reste <b>' + F(reste(venue(p))) + '</b> à payer pour le patient ' + esc(idL(p.dossier)) + '.</p>',
        '<button class="btn" onclick="closeM()">Annuler</button>' + (I.salle('caisse') ? '<button class="btn pri" onclick="closeM();PP.deplacer(\'' + p.id + '\',\'caisse\')">Envoyer à la caisse</button>' : '') +
        '<button class="btn dan" onclick="CA.sortieDue(\'' + p.id + '\')">Sortie avec reste dû</button>');
      return true;
    }
    return false;
  };
  CA.sortieDue = function(pid){
    var p = P(pid), v = venue(p); if(!p) return closeM();
    if(v){ v.resteDu = reste(v); journal('Sortie avec reste dû : ' + idL(p.dossier) + ', ' + F(v.resteDu)); }
    closeM(); PP.deplacer(pid, 'sortie');
  };
  var apres0 = H.apresDeplacer;
  H.apresDeplacer = function(p, de, dest, extra){
    if(apres0) apres0(p, de, dest, extra);
    // examens choisis sans passer par la caisse : facturés quand même (le labo voit « non payé »)
    if(p.dossier && extra && extra.ex && extra.ex.length && !extra.dejaFacture && I.typeDe(dest) === 'examen'){
      extra.ex.forEach(function(x){ ligneExamen(p, x, dest); });   // MODIFIE : deux tarifs (sans / avec CNAMGS)
      save();
    }
  };

  /* ---------------------------------------------------------------- encaissement et reçu */
  function factureHTML(p, edit){
    var v = venue(p); if(!v) return '';
    assurVenue(v);   // AJOUTE (§3.3) : part de l'assurance à jour (tarifs, organisme)
    var pa = v.lignes.reduce(function(a, l){ return a + (l.etat === 'du' || (l.etat === 'paye' && l.partA) ? +l.partA || 0 : 0); }, 0);   // AJOUTE (§3.3) : part de l'assurance sur la facture
    var lig = v.lignes.map(function(l){
      if(deuxTarifs(l)) tarifLigne(l);   // MODIFIE (14/12/2026) : examens, nuits et soins (SUPPRIME : if(l.k === 'exam'))
      if(l.etat === 'annule') return '<tr class="ca-ann"><td></td><td>' + esc(l.svc) + '</td><td><s>' + esc(l.lib) + '</s><br><span class="mute" style="font-size:11px">Annulée par le DG' + (l.annDG ? ' le ' + new Date(l.annDG.t).toLocaleDateString('fr-FR') + ' (' + esc(l.annDG.par) + ')' : '') + '</span></td><td class="n">' + F(0) + (l.annDG ? '<br><span class="mute" style="font-size:11px"><s>' + F(l.annDG.avant) + '</s></span>' : '') + '</td><td><span class="ca-at">Annulée</span></td></tr>';   // AJOUTE 1.0 : ligne annulée par le DG
      var et = l.etat === 'paye' ? '<span class="ca-ok">Payé à ' + I.heure(l.pay.t) + ' (' + esc(l.pay.mode) + ')</span><br><span class="mute" style="font-size:11px">reçu ' + esc(l.pay.recu) + '</span>' : '<span class="ca-du">À payer</span>';
      if(l.annulDem) et += '<br><span class="ca-at">Annulation demandée</span>';
      if(l.reducDG && l.etat === 'du' && l.remise) et += '<br><span class="mute" style="font-size:11px">Réduction DG : − ' + F(l.remise) + (l.reducDG.pct ? ' (' + l.reducDG.pct + ' %)' : '') + '</span>';   // AJOUTE 1.0
      if(l.reducPaye) et += '<br><span class="mute" style="font-size:11px">Réduite par le DG : ' + F(l.reducPaye.avant) + ' → ' + F(l.reducPaye.apres) + '</span>';   // AJOUTE 1.0
      if(demDGde(l)) et += '<br><span class="ca-at">Demande DAF → DG en attente</span>';   // AJOUTE 1.0
      var act = '';
      if(edit && l.etat === 'paye' && !l.annulDem) act = ' <button class="btn sm" onclick="CA.annuler(\'' + p.id + '\',\'' + l.id + '\')">Annuler</button>';
      return '<tr><td>' + (edit && l.etat === 'du' ? '<input type="checkbox" name="ca_l" value="' + l.id + '" checked onchange="CA.majTotal(\'' + p.id + '\')">' : '') + '</td><td>' + esc(l.svc) + '</td><td>' + esc(l.lib) + (l.mt || l.partA ? '' : ' <span class="ca-at">tarif à fixer</span>') + (deuxTarifs(l) ? choixTarifHTML(p, l, edit) : '') + (nouveauCalcul(l) ? (l.parts.length ? '<br><span class="mute" style="font-size:11px">' + l.parts.map(function(x){ return 'Part ' + esc(x.org) + ' : ' + F(x.mt); }).join(' · ') + ' (sur ' + F(l.mt0) + ')</span>' : '') : (l.partA ? '<br><span class="mute" style="font-size:11px">Part ' + esc(l.org || 'assurance') + ' : ' + F(l.partA) + ' (sur ' + F(l.mt0) + ')</span>' : '')) + '</td><td class="n">' + F(l.mt) + '</td><td>' + et + act + '</td></tr>';   // MODIFIE (14/12/2026) : choix du tarif aussi sur les nuits et les soins (SUPPRIME : l.k === 'exam' ?)
    }).join('');
    // SUPPRIME 0.9.9 : pc = part CNAMGS des examens (écart des deux tarifs) ; ph = part CNAMGS des nuits et des soins
    var nh = nuitsAFacturer(p), d = EN.D()[p.dossier], pc = v.lignes.reduce(function(a, l){ return a + partLigne(l); }, 0);   // MODIFIE 0.9.9 : part CNAMGS de toutes les prestations
    var ph = 0;   // MODIFIE 0.9.9 : compris dans pc   // AJOUTE (14/12/2026) : part CNAMGS des nuits et des soins ; choixTarifHTML aussi sur les nuits et les soins (MODIFIE ligne « deuxTarifs(l) ? choixTarifHTML »)
    return '<div class="card ca-f" style="margin-top:10px;padding:10px"><b>Facture</b>' + (d && v.lignes.some(function(l){ return deuxTarifs(l); }) ? ' <span class="mute" style="font-size:12px">· ' + (d.cnamgs ? 'n° CNAMGS du patient : ' + esc(d.cnamgs) : 'pas de n° CNAMGS dans la fiche') + '</span>' : '') + (v.resteDu ? ' <span class="ca-du">(sortie avec reste dû)</span>' : '') +   // MODIFIE (14/12/2026) : n° CNAMGS affiché dès qu'une ligne a deux tarifs
      '<div style="overflow-x:auto"><table><tr><th></th><th>Service</th><th>Prestation</th><th>Montant</th><th>État</th></tr>' + (lig || '<tr><td colspan="5" class="mute">Aucune prestation.</td></tr>') + '</table></div>' +
      '<div class="row" style="gap:8px;margin:6px 0;font-size:13px;flex-wrap:wrap"><span>Assurance(s) : ' + (assursVenue(v).length ? assursVenue(v).map(function(a){ return '<b>' + esc(a.nom) + '</b> (' + a.taux + ' %)' + (a.num ? ' · n° ' + esc(a.num) : ''); }).join(' + ') : '<span class="mute">aucune</span>') + '</span>' + (edit ? '<button class="btn sm" onclick="CA.assurance(\'' + p.id + '\')">' + (assursVenue(v).length ? 'Changer les assurances' : 'Ajouter une assurance') + '</button>' : '') + '</div>' +   // AJOUTE (§3.3)
      '<div class="ca-tot"><span>Total ' + F(total(v)) + '</span><span>Payé ' + F(total(v) - reste(v)) + '</span><b>Reste ' + F(reste(v)) + '</b></div>' +
      (pa ? '<div class="ca-tot mute" style="font-size:12px">Part de l\'assurance complémentaire (à réclamer à ' + esc(assursVenue(v).filter(function(a){ return !estCnamgs(a); }).map(function(a){ return a.nom; }).join(' + ') || (v.assur ? v.assur.nom : 'l\'organisme')) + ') : ' + F(pa) + '</div>' : '') +   // AJOUTE (§3.3)
      (pc ? '<div class="ca-tot mute" style="font-size:12px">Part CNAMGS (à réclamer à la CNAMGS) : ' + F(pc) + '</div>' : '') +   // AJOUTE
      (ph ? '<div class="ca-tot mute" style="font-size:12px">Part CNAMGS de l\'hospitalisation, nuits et soins (à réclamer à la CNAMGS) : ' + F(ph) + '</div>' : '') +   // AJOUTE (14/12/2026)
      (nh.n > 0 ? '<div class="pp-warn" style="margin:6px 0">Hospitalisation : ' + nh.n + ' nuit(s) pas encore facturée(s). <button class="btn sm" onclick="CA.nuits(\'' + p.id + '\')">Facturer les nuits</button></div>' : '') +
      (avVerse(v) ? '<div class="ca-tot ca-av" style="font-size:13px"><span>Avance versée ' + F(avVerse(v)) + '</span><span>Utilisée ' + F(avImpute(v)) + '</span><b>Solde de l\'avance ' + F(soldeAv(v)) + '</b></div>' : '') +   // AJOUTE 1.0 : avance sur facture
      (reste(v) > soldeAv(v) ? '<div class="ca-tot"><b class="ca-du ca-pm">Paiement manquant : ' + F(reste(v) - soldeAv(v)) + '</b></div>' : '') +   // AJOUTE 1.0 : compte ouvert, en rouge
      (edit ? '<div class="row" style="gap:8px;justify-content:flex-start;margin:6px 0"><button class="btn sm" onclick="CA.avance(\'' + p.id + '\')">Avance sur facture</button>' + avances(v).map(function(a){ return a.annulDem ? '<span class="ca-at" style="font-size:12px">Annulation de l\'avance ' + esc(a.n) + ' demandée</span>' : ''; }).join('') + '</div>' : '') +   // AJOUTE 1.0 : bouton de l'avance
      (edit && lignesDu(v).length ? '<div class="row" style="gap:8px;justify-content:flex-end"><span id="ca_sel" style="font-size:14px"></span><select id="ca_mode">' + (soldeAv(v) ? '<option value="' + AV + '">Déduire de l\'avance (solde ' + F(soldeAv(v)) + ')</option>' : '') + MODES.map(function(m){ return '<option>' + m + '</option>'; }).join('') + '</select><button class="btn pri" onclick="CA.encaisser(\'' + p.id + '\')">Encaisser</button></div>' : '') +   // MODIFIE 1.0 : + option « Déduire de l'avance » quand une avance est disponible
      '</div>';
  }
  /* AJOUTE : choix du tarif d'un examen (sans / avec CNAMGS) par la caisse ; sinon affichage du tarif retenu */
  function choixTarifHTML(p, l, edit){
    var h = l.presc ? '<br><span class="mute" style="font-size:11px">Demandé par ' + esc(l.presc) + '</span>' : '';
    var ex = l.k === 'exam', ls = ex ? 'Sans CNAMGS' : 'Sans prise en charge', la = ex ? 'Avec CNAMGS' : 'Avec prise en charge CNAMGS';   // AJOUTE (14/12/2026) : libellés des nuits et des soins
    if(false && edit && l.etat === 'du' && !l.annulDem) return h + '<br><select class="ca-tarif" aria-label="Tarif de ' + (ex ? 'l\'examen' : 'la prestation') + '" onchange="CA.tarif(\'' + p.id + '\',\'' + l.id + '\',this.value)" style="margin-top:4px;font-size:12px">' +   // MODIFIE (14/12/2026) : examen, nuit ou soin
      '<option value="sans"' + (l.tarif !== 'avec' ? ' selected' : '') + '>' + ls + ' : ' + F(l.ts) + '</option><option value="avec"' + (l.tarif === 'avec' ? ' selected' : '') + '>' + la + ' : ' + F(l.ta) + '</option></select>';   // MODIFIE (14/12/2026) : libellés ls / la
    // MODIFIE 0.9.9 (ligne précédente : « if(false && … ») : plus de choix du tarif à la main ; le tarif suit l'assurance de la venue (tarif CNAMGS si la CNAMGS est cochée)
    // SUPPRIME 0.9.9 : return h + '<br><span …>Tarif ' + (… ' (part CNAMGS ' + F(l.ts - l.ta) + ')' …) + '</span>';
    return h + '<br><span class="mute" style="font-size:11px">Tarif ' + (l.tarif === 'avec' ? (ex ? 'avec CNAMGS' : 'avec prise en charge CNAMGS') + (nouveauCalcul(l) ? '' : ' (part CNAMGS ' + F(l.ts - l.ta) + ')') : (ex ? 'sans CNAMGS' : 'sans prise en charge')) + '</span>';   // MODIFIE 0.9.9
  }
  CA.tarif = function(pid, lid, choix){   // AJOUTE
    if(!estCaisse()) return toast('Seule la caisse choisit le tarif.');   // SÉCURITÉ
    return toast('Le tarif suit l\'assurance : cochez « CNAMGS » dans les assurances de la venue.');   // AJOUTE 0.9.9 : plus de choix à la main (la suite de la fonction n'est plus exécutée)
    var p = P(pid), v = venue(p), l = v && v.lignes.find(function(x){ return x.id === lid; }); if(!l || !deuxTarifs(l) || l.etat !== 'du' || l.annulDem) return;   // SÉCURITÉ : une ligne payée ne change plus ; MODIFIE (14/12/2026) : examens, nuits et soins (SUPPRIME : l.k !== 'exam')
    tarifLigne(l); l.tarif = choix === 'avec' ? 'avec' : 'sans'; l.mt = l.tarif === 'avec' ? l.ta : l.ts; l.partC = l.tarif === 'avec' ? l.ts - l.ta : 0; l.tarifPar = USER.nom; l.tarifT = maint();
    assurLigne(v, l);   // AJOUTE (§3.3) : la part de l'assurance porte sur le tarif choisi
    var d = EN.D()[p.dossier];
    journal('Tarif ' + (l.tarif === 'avec' ? 'avec CNAMGS' : 'sans CNAMGS') + (l.k === 'exam' ? '' : ' (prise en charge)') + ' pour ' + l.lib + ' (' + F(l.mt) + ') : ' + idL(p.dossier) + (l.tarif === 'avec' && !(d && d.cnamgs) ? ', sans n° CNAMGS dans la fiche' : ''));   // MODIFIE (14/12/2026) : + « (prise en charge) » pour une nuit ou un soin
    save(); I.ecrire(p); PP.ouvrir(pid);
    if(l.tarif === 'avec' && !(d && d.cnamgs)) toast('Attention : pas de n° CNAMGS dans la fiche du patient.');
  };
  /* AJOUTE (§3.3) : la caisse rattache la venue à une assurance ou une mutuelle (n° d'adhérent) ; proposée à la venue suivante */
  CA.assurance = function(pid){
    if(!estCaisse()) return toast('Seule la caisse choisit l\'assurance.');   // SÉCURITÉ
    var p = P(pid), v = venue(p); if(!v) return;
    // SUPPRIME 0.9.9 : liste déroulante d'un seul organisme (ca_as) et un seul n° d'adhérent (ca_asn)
    var d = EN.D()[p.dossier] || {}, L = assurances().filter(function(a){ return a.actif !== false && a.nom; });   // MODIFIE 0.9.9
    var cur = assursVenue(v); if(!cur.length) cur = [d.assurDef, d.assurDef2].filter(Boolean);   // AJOUTE 0.9.9 : assurances de la venue, sinon celles de la venue précédente
    var coche = function(a){ return cur.find(function(c){ return c.id === a.id; }); };   // AJOUTE 0.9.9
    modal('Assurances du patient', '<p class="mute" style="margin-top:0;font-size:13px">Cochez une ou deux assurances (par exemple la CNAMGS et une assurance complémentaire). La CNAMGS prend son taux sur le tarif CNAMGS ; la complémentaire prend son taux sur ce qui reste. Les lignes déjà payées ne changent pas.</p>' +   // MODIFIE 0.9.9
      L.map(function(a){ var c = coche(a), n = c && c.num || (estCnamgs(a) ? d.cnamgs || '' : ''); return '<div class="row" style="gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap"><label style="display:flex;gap:6px;align-items:center;font-weight:600;min-width:220px"><input type="checkbox" class="ca_asc" value="' + esc(a.id) + '"' + (c ? ' checked' : '') + ' onchange="CA.assurMax(this)">' + esc(a.nom) + ' <span class="mute" style="font-weight:400">(' + a.taux + ' %)</span></label><input class="ca_ascn" data-id="' + esc(a.id) + '" maxlength="30" placeholder="' + (estCnamgs(a) ? 'N° CNAMGS' : 'N° d\'adhérent') + '" aria-label="N° de ' + esc(a.nom) + '" value="' + esc(n) + '" style="flex:1;min-width:140px"></div>'; }).join('') +   // AJOUTE 0.9.9 : une case et un n° par organisme
      '<div id="ca_aserr" class="ca-du" style="font-size:13px"></div>',   // AJOUTE 0.9.9
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="CA.assuranceOk(\'' + pid + '\')">Enregistrer</button>');
  };
  CA.assurMax = function(cb){   // AJOUTE 0.9.9 : deux assurances au plus
    var C = document.querySelectorAll('.ca_asc:checked'), e = document.getElementById('ca_aserr');   // AJOUTE 0.9.9
    if(C.length > 2){ cb.checked = false; if(e) e.textContent = 'Deux assurances au plus (une principale et une complémentaire).'; } else if(e) e.textContent = '';   // AJOUTE 0.9.9
  };
  CA.assuranceOk = function(pid, id, num){
    if(!estCaisse()) return toast('Seule la caisse choisit l\'assurance.');   // SÉCURITÉ
    var p = P(pid), v = venue(p); if(!v) return;
    // SUPPRIME 0.9.9 : un seul organisme (id) et un seul n° (num), lus dans ca_as et ca_asn
    // MODIFIE 0.9.9 : id = un identifiant ou une liste (2 au plus) ; num = un n° ou une liste dans le même ordre ; sans argument : cases cochées
    var ids = id === undefined ? Array.prototype.map.call(document.querySelectorAll('.ca_asc:checked'), function(x){ return x.value; }) : (Array.isArray(id) ? id : (id ? [id] : [])).filter(Boolean);   // AJOUTE 0.9.9
    var nums = num === undefined ? ids.map(function(i){ var e = document.querySelector('.ca_ascn[data-id="' + i + '"]'); return e ? e.value : ''; }) : (Array.isArray(num) ? num : [num]);   // AJOUTE 0.9.9
    if(ids.length > 2) return toast('Deux assurances au plus.');   // AJOUTE 0.9.9 ; SÉCURITÉ
    var A = ids.map(function(i){ return assurances().find(function(x){ return x.id === i && x.actif !== false; }); });   // AJOUTE 0.9.9
    if(A.some(function(a){ return !a; })) return toast('Organisme inconnu.');   // MODIFIE 0.9.9
    if(ids.length === 2 && ids[0] === ids[1]) return toast('Choisissez deux organismes différents.');   // AJOUTE 0.9.9
    var d = EN.D()[p.dossier], t = maint();   // AJOUTE 0.9.9
    var O = A.map(function(a, k){ var n = String(nums[k] || '').trim().slice(0, 30); if(!n && estCnamgs(a) && d && d.cnamgs) n = d.cnamgs; return {id:a.id, nom:a.nom, taux:Math.max(0, Math.min(100, +a.taux || 0)), num:n, par:USER.nom, t:t}; }).sort(function(x, y){ return estCnamgs(y) - estCnamgs(x); });   // AJOUTE 0.9.9 : la CNAMGS en premier
    v.assur = O[0] || null; v.assur2 = O[1] || null;   // MODIFIE 0.9.9 : + assurance complémentaire (v.assur2)
    if(d){ d.assurDef = O[0] ? {id:O[0].id, num:O[0].num} : null; d.assurDef2 = O[1] ? {id:O[1].id, num:O[1].num} : null; var c = O.find(estCnamgs); if(c && c.num && !d.cnamgs) d.cnamgs = c.num; }   // MODIFIE 0.9.9 : proposées à la venue suivante ; n° CNAMGS reporté dans la fiche
    assurVenue(v);
    journal(O.length ? 'Assurance(s) ' + O.map(function(a){ return a.nom + ' (' + a.taux + ' %)'; }).join(' + ') + ' pour ' + idL(p.dossier) : 'Assurance retirée pour ' + idL(p.dossier));   // MODIFIE 0.9.9
    save(); I.ecrire(p); if(d && EN.ecrire) try{ EN.ecrire(p.dossier); }catch(e){} PP.ouvrir(pid);   // MODIFIE 0.9.9 : + fiche du patient
    return v.assur;
  };
  CA.majTotal = function(pid){
    var v = venue(P(pid)), z = document.getElementById('ca_sel'); if(!v || !z) return;
    var ids = Array.prototype.map.call(document.querySelectorAll('input[name="ca_l"]:checked'), function(x){ return x.value; });
    z.textContent = 'Sélection : ' + F(v.lignes.filter(function(l){ return ids.indexOf(l.id) > -1; }).reduce(function(a, l){ return a + l.mt; }, 0));
  };
  CA.encaisser = function(pid){
    if(!estCaisse()) return toast('Seule la caisse encaisse.');   // SÉCURITÉ
    var p = P(pid), v = venue(p); if(!v) return;
    var ids = Array.prototype.map.call(document.querySelectorAll('input[name="ca_l"]:checked'), function(x){ return x.value; });
    assurVenue(v);   // AJOUTE (§3.3) : parts de l'assurance à jour avant l'encaissement
    var L = v.lignes.filter(function(l){ return ids.indexOf(l.id) > -1 && l.etat === 'du'; });
    if(!L.length) return toast('Cochez au moins une ligne à payer.');
    var mode = (document.getElementById('ca_mode') || {}).value || 'Espèces', t = maint(), n = numRecu(), c = C();
    if(mode === AV){ var sel = L.reduce(function(a, l){ return a + l.mt; }, 0), so = soldeAv(v); if(sel > so) return toast('Solde de l\'avance insuffisant (' + F(so) + ' pour ' + F(sel) + ') : décochez des lignes ou choisissez un autre mode.'); }   // AJOUTE 1.0 : l'avance couvre toute la sélection
    if(mode !== AV && MODES.indexOf(mode) < 0) mode = 'Espèces';   // AJOUTE 1.0 : mode inconnu refusé
    L.forEach(function(l){ l.etat = 'paye'; l.pay = {mode:mode, t:t, recu:n, par:USER.nom}; });
    var r = {n:n, t:t, pid:p.dossier, vid:v.id, num:p.num, mode:mode, lignes:L.map(function(l){ var o = {id:l.id, svc:l.svc, lib:l.lib, mt:l.mt, k:l.k, partA:+l.partA || 0, org:l.org || null, partC:partLigne(l), parts:nouveauCalcul(l) ? l.parts : null}; if(l.k === 'exam'){ tarifLigne(l); o.ex = l.ex; o.tarif = l.tarif; o.partC = partLigne(l); } else if(deuxTarifs(l)){ tarifLigne(l); o.tarif = l.tarif; o.partC = partLigne(l); o.nb = l.nb || 1; o.lit = l.lit || ''; } return o; }), total:L.reduce(function(a, l){ return a + l.mt; }, 0), session:c.session, par:USER.nom, parLogin:USER.login, assur:v.assur ? {nom:v.assur.nom, taux:v.assur.taux, num:v.assur.num || ''} : null, assur2:v.assur2 ? {nom:v.assur2.nom, taux:v.assur2.taux, num:v.assur2.num || ''} : null};   // MODIFIE (§3.3) : + assur ; lignes du reçu + partA, org ; MODIFIE 0.9.9 : + assur2, part CNAMGS (partC) de toutes les lignes, détail des parts
    if(mode === AV) r.solde = soldeAv(v);   // AJOUTE 1.0 : solde de l'avance après le paiement
    c.recus.push(r);   // MODIFIE : les lignes d'examen du reçu portent le tarif choisi (sans / avec CNAMGS) et la part CNAMGS ; MODIFIE (14/12/2026) : nuits et soins aussi (tarif, part CNAMGS, nombre de nuits, lit)
    journal('Paiement de ' + F(r.total) + ' (' + mode + ') pour ' + idL(p.dossier) + ', reçu ' + n);
    save();
    prevenir(p, v, r);
    I.ecrire(p); I.redessiner();
    CA.recu(n);
  };
  /* =========================================================
     AJOUTE 1.0 (18/12/2026) : AVANCE SUR FACTURE
     Le patient verse une somme à l'avance (par exemple à l'entrée en hospitalisation),
     même avant les prestations. Un reçu « avance » est remis ; l'argent compte dans la
     caisse du jour (mode choisi). Ensuite, à chaque paiement, la caisse choisit
     « Déduire de l'avance » : les lignes sont payées sur le solde, sans nouvel argent.
     Le solde restant et le « paiement manquant » (en rouge) sont sur la facture.
     Une avance non utilisée peut être annulée (remboursée) : la caisse demande, le DAF valide.
     ========================================================= */
  CA.avance = function(pid){   // AJOUTE 1.0
    if(!estCaisse()) return toast('Seule la caisse reçoit une avance.');   // SÉCURITÉ
    var p = P(pid), v = venue(p); if(!v) return;
    var L = avances(v);
    modal('Avance sur facture', '<p class="mute" style="margin-top:0;font-size:13px">L\'avance est déduite des prestations de cette venue (consultation, examens, médicaments, nuits, soins). Reste à payer actuellement : <b>' + F(reste(v)) + '</b> · solde de l\'avance : <b>' + F(soldeAv(v)) + '</b>.</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap"><label style="flex:1;min-width:160px;font-size:13px;font-weight:600">Montant de l\'avance (F CFA)<input id="ca_avm" type="number" min="1" step="1" style="width:100%;margin-top:4px" value="' + (reste(v) > soldeAv(v) ? reste(v) - soldeAv(v) : '') + '"></label>' +
      '<label style="flex:1;min-width:160px;font-size:13px;font-weight:600">Mode<select id="ca_avmode" style="width:100%;margin-top:4px">' + MODES.filter(function(m){ return m !== 'Prise en charge CNAMGS'; }).map(function(m){ return '<option>' + m + '</option>'; }).join('') + '</select></label></div>' +
      (L.length ? '<h3 style="font-size:14px;margin:12px 0 4px">Avances de la venue</h3><table class="ca-f">' + L.map(function(a){ return '<tr><td>' + new Date(a.t).toLocaleString('fr-FR') + '<br><span class="mute">reçu ' + esc(a.n) + '</span></td><td>' + esc(a.mode) + '</td><td class="n">' + F(a.mt) + '</td><td>' + (a.annulDem ? '<span class="ca-at">Annulation demandée</span>' : '<button class="btn sm" onclick="CA.annulAvance(\'' + pid + '\',\'' + a.n + '\')">Annuler</button>') + ' <button class="btn sm" onclick="CA.recu(\'' + a.n + '\')">Reçu</button></td></tr>'; }).join('') + '</table>' : '') +
      '<div id="ca_averr" class="ca-du" style="font-size:13px"></div>',
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="CA.avanceOk(\'' + pid + '\')">Encaisser l\'avance</button>');
  };
  CA.avanceOk = function(pid, montant, mode){   // AJOUTE 1.0 (montant et mode : utilisés par les tests)
    if(!estCaisse()) return toast('Seule la caisse reçoit une avance.');   // SÉCURITÉ
    var p = P(pid), v = venue(p); if(!v) return null;
    var mt = Math.round(+(montant !== undefined ? montant : (document.getElementById('ca_avm') || {}).value) || 0);
    mode = mode || (document.getElementById('ca_avmode') || {}).value || 'Espèces';
    if(MODES.indexOf(mode) < 0 || mode === 'Prise en charge CNAMGS') mode = 'Espèces';   // SÉCURITÉ : mode connu, argent réellement reçu
    if(!(mt > 0) || mt > 100000000){ var e = document.getElementById('ca_averr'); if(e) e.textContent = 'Indiquez un montant valable.'; else toast('Indiquez un montant valable.'); return null; }
    var t = maint(), n = numRecu(), c = C();
    v.avances = v.avances || [];
    v.avances.push({n:n, t:t, mt:mt, mode:mode, par:USER.nom});
    var r = {n:n, t:t, pid:p.dossier, vid:v.id, num:p.num, mode:mode, lignes:[], total:mt, avance:true, session:c.session, par:USER.nom, parLogin:USER.login};
    c.recus.push(r);
    journal('Avance sur facture de ' + F(mt) + ' (' + mode + ') pour ' + idL(p.dossier) + ', reçu ' + n);
    save(); I.ecrire(p); I.redessiner();
    CA.recu(n);
    return r;
  };
  CA.annulAvance = function(pid, n){   // AJOUTE 1.0
    if(!estCaisse()) return toast('Seule la caisse demande une annulation.');   // SÉCURITÉ
    var v = venue(P(pid)), a = v && avances(v).find(function(x){ return x.n === n; }); if(!a) return;
    if(soldeAv(v) < a.mt) return toast('Cette avance a déjà servi à payer des prestations : annulez d\'abord ces paiements.');
    modal('Annuler l\'avance ' + esc(n), '<p class="mute" style="margin-top:0">Avance de ' + F(a.mt) + ' (' + esc(a.mode) + '). Le DAF valide le remboursement.</p><label style="display:block;font-size:13px;font-weight:600">Motif<textarea id="ca_motif" rows="2" maxlength="300" style="width:100%;margin-top:4px"></textarea></label>',
      '<button class="btn" onclick="CA.avance(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="CA.annulAvanceOk(\'' + pid + '\',\'' + n + '\')">Envoyer la demande au DAF</button>');
  };
  CA.annulAvanceOk = function(pid, n, motif){   // AJOUTE 1.0
    if(!estCaisse()) return toast('Seule la caisse demande une annulation.');   // SÉCURITÉ
    var p = P(pid), v = venue(p), x = v && avances(v).find(function(y){ return y.n === n; }); if(!x || x.annulDem) return;
    var m = String(motif !== undefined ? motif : (document.getElementById('ca_motif') || {}).value || '').trim();
    if(m.length < 4) return toast('Indiquez le motif de l\'annulation.');
    if(soldeAv(v) < x.mt) return toast('Cette avance a déjà servi.');
    var a = {id:'a' + uid(), t:maint(), pid:p.dossier, vid:v.id, lid:null, avance:n, lib:'Avance sur facture', mt:x.mt, mode:x.mode, recu:n, motif:m.slice(0, 300), dem:USER.nom, demLogin:USER.login, etat:'attente'};
    C().annul.push(a); x.annulDem = a.id;
    journal('Demande d\'annulation de l\'avance ' + n + ' (' + F(x.mt) + ') pour ' + idL(p.dossier) + ', motif : ' + a.motif);
    save(); msg(comptesRole(function(c){ return c.role === 'daf'; }), 'Demande d\'annulation d\'une avance à valider : ' + F(x.mt) + ', reçu ' + n + ', patient ' + idL(p.dossier) + '. Motif : ' + a.motif + '. Page « Caisse et recettes ».');
    toast('Demande envoyée au DAF.'); PP.ouvrir(pid);
    return a;
  };
  function carteAvances(){   // AJOUTE 1.0 : page « Caisse et recettes » : avances reçues et soldes non utilisés
    var L = [];
    Object.keys(EN.D()).forEach(function(k){ (EN.D()[k].venues || []).forEach(function(v){ if(avVerse(v)) L.push({id:k, v:v, ve:avVerse(v), ut:avImpute(v), so:soldeAv(v), du:reste(v)}); }); });
    if(!L.length) return '';
    L.sort(function(a, b){ return (b.v.debut || 0) - (a.v.debut || 0); });
    var tot = L.reduce(function(a, x){ return a + x.so; }, 0);
    return '<div class="card"><h2>Avances sur facture</h2><table class="ca-f"><tr><th>Patient</th><th class="n">Versé</th><th class="n">Utilisé</th><th class="n">Solde</th><th class="n">Reste à payer</th></tr>' + L.slice(0, 60).map(function(x){ return '<tr><td>' + esc(idL(x.id)) + (x.v.fin ? '<br><span class="mute" style="font-size:11px">sorti le ' + new Date(x.v.fin).toLocaleDateString('fr-FR') + '</span>' : '') + '</td><td class="n">' + F(x.ve) + '</td><td class="n">' + F(x.ut) + '</td><td class="n"><b>' + F(x.so) + '</b></td><td class="n' + (x.du > x.so ? ' ca-du' : '') + '">' + F(x.du) + '</td></tr>'; }).join('') + '</table><div class="mute" style="font-size:12px">Solde des avances non encore utilisées : <b>' + F(tot) + '</b> (argent déjà en caisse, à valoir sur les prestations ou à rembourser).</div></div>';
  }
  CA.soldeAvance = function(v){ return soldeAv(v); };   // AJOUTE 1.0 : tests et autres modules
  CA.AV = AV;   // AJOUTE 1.0

  /* =========================================================
     AJOUTE 1.0 (18/12/2026, demande d'Eric) : RÉDUCTIONS ET ANNULATIONS DE FACTURE, DAF → DG
     - Les erreurs de caisse gardent leur circuit : la caisse demande, le DAF valide (CA.annuler / CA.valider).
     - Le DAF demande au DG, avec un motif obligatoire : réduire une ligne (montant ou pourcentage de la part
       du patient), annuler une ligne, ou annuler toute la facture de la venue.
     - Le DG valide ou refuse (onglet « Demandes de la DAF » de « Caisse et recettes ») ; le DAF et la caisse
       sont prévenus. Ligne pas encore payée : le montant dû baisse. Ligne déjà payée : la caisse rembourse la
       différence (enregistrée comme une annulation validée : clôture, page DAF, rapports).
     - Tout est tracé : avant / après par ligne, demandeur, motif, décideur, avis, date (S.caisse.ajust, journal).
     - Nuits non facturées : liste en lecture seule pour le DG et le DAF (patient anonymisé), relance de la caisse.
     ========================================================= */
  var TYPES_AJ = {reduire:'Réduire', annuler:'Annuler'};
  function estDG(){ return !!USER && USER.role === 'dg'; }
  function demDGde(l){ return C().ajust.some(function(a){ return a.etat === 'attente' && (a.lid === l.id || (a.cible === 'facture' && a.lids.indexOf(l.id) > -1)); }); }
  function venueDe(did, vid){ var d = EN.D()[did]; return d ? (d.venues || []).find(function(v){ return v.id === vid; }) || null : null; }
  function lignesCibles(v, a){ return v.lignes.filter(function(l){ return (l.etat === 'du' || l.etat === 'paye') && (a.cible === 'facture' ? a.lids.indexOf(l.id) > -1 : l.id === a.lid); }); }
  function apresLigne(l, a){ if(a.type === 'annuler') return 0; if(a.parLigne && a.parLigne[l.id] !== undefined) return Math.max(0, l.mt - a.parLigne[l.id]); return Math.max(0, l.mt - montantReduc(l.mt, a.mode === 'pct' ? {pct:a.val} : {mt:a.val})); }
  function repartir(L, val){   // réduction en montant sur toute la facture : répartie au prorata des lignes (le reste de l'arrondi sur la dernière)
    var tot = L.reduce(function(s, l){ return s + l.mt; }, 0), o = {}, fait = 0; val = Math.min(val, tot);
    L.forEach(function(l, i){ var x = i === L.length - 1 ? val - fait : (tot ? Math.round(val * l.mt / tot) : 0); x = Math.min(l.mt, Math.max(0, x)); o[l.id] = x; fait += x; });
    return o;
  }
  CA.demandeDG = function(did, vid){
    if(!estDAF()) return toast('Seul le DAF fait une demande au DG.');   // SÉCURITÉ
    var d = EN.D()[did], v = venueDe(did, vid); if(!d || !v) return;
    assurVenue(v);
    var L = v.lignes.filter(function(l){ return l.etat === 'du' || l.etat === 'paye'; });
    modal('Demande au DG : réduction ou annulation', '<p class="mute" style="margin-top:0;font-size:13px">Patient ' + esc(idL(did)) + ' · ' + esc(EN.nomComplet(d)) + ' · venue du ' + new Date(v.debut).toLocaleDateString('fr-FR') + '. Les erreurs de caisse restent annulées par la caisse et le DAF ; cette demande est décidée par le DG.</p>' +
      '<div class="ca-dg"><label>Portée<select id="ca_dgc" onchange="CA.majDemDG(\'' + did + '\',\'' + vid + '\')"><option value="facture">Toute la facture (' + L.length + ' ligne' + (L.length > 1 ? 's' : '') + ', ' + F(L.reduce(function(s, l){ return s + l.mt; }, 0)) + ')</option>' +
      L.map(function(l){ var bloq = l.annulDem || demDGde(l); return '<option value="' + l.id + '"' + (bloq ? ' disabled' : '') + '>' + esc(l.svc + ' · ' + l.lib) + ' : ' + F(l.mt) + (l.etat === 'paye' ? ' (payé)' : ' (à payer)') + (bloq ? ' – demande en cours' : '') + '</option>'; }).join('') + '</select></label>' +
      '<label>Action<select id="ca_dgt" onchange="CA.majDemDG(\'' + did + '\',\'' + vid + '\')"><option value="reduire">Réduire</option><option value="annuler">Annuler</option></select></label>' +
      '<label id="ca_dgm_l">Réduction en<select id="ca_dgm" onchange="CA.majDemDG(\'' + did + '\',\'' + vid + '\')"><option value="montant">Montant (F CFA)</option><option value="pct">Pourcentage (%)</option></select></label>' +
      '<label id="ca_dgv_l">Valeur<input id="ca_dgv" type="number" min="1" step="1" oninput="CA.majDemDG(\'' + did + '\',\'' + vid + '\')"></label>' +
      '<label class="full">Motif (obligatoire)<textarea id="ca_dgmo" rows="2" maxlength="300"></textarea></label></div><div id="ca_dgap" class="ca-dgap"></div><div id="ca_dgerr" class="ca-du" style="font-size:13px"></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="CA.demandeDGOk(\'' + did + '\',\'' + vid + '\')">Envoyer la demande au DG</button>');
    CA.majDemDG(did, vid);
  };
  function lireDem(v){
    var g = function(id){ return ((document.getElementById(id) || {}).value || '').trim(); };
    var c = g('ca_dgc') || 'facture';
    return {cible:c === 'facture' ? 'facture' : 'ligne', lid:c === 'facture' ? null : c, type:g('ca_dgt') === 'annuler' ? 'annuler' : 'reduire', mode:g('ca_dgm') === 'pct' ? 'pct' : 'montant', val:+g('ca_dgv') || 0, motif:g('ca_dgmo')};
  }
  CA.majDemDG = function(did, vid){   // aperçu avant / après
    var v = venueDe(did, vid), z = document.getElementById('ca_dgap'); if(!v || !z) return;
    var o = lireDem(v), red = o.type === 'reduire';
    ['ca_dgm_l', 'ca_dgv_l'].forEach(function(id){ var e = document.getElementById(id); if(e) e.style.display = red ? '' : 'none'; });
    o.lids = v.lignes.filter(function(l){ return (l.etat === 'du' || l.etat === 'paye') && !l.annulDem && !demDGde(l); }).map(function(l){ return l.id; });
    var L = lignesCibles(v, o); if(o.cible === 'facture' && red && o.mode === 'montant') o.parLigne = repartir(L, o.val);
    var av = L.reduce(function(s, l){ return s + l.mt; }, 0), ap = L.reduce(function(s, l){ return s + apresLigne(l, o); }, 0), remb = L.filter(function(l){ return l.etat === 'paye'; }).reduce(function(s, l){ return s + l.mt - apresLigne(l, o); }, 0);
    z.innerHTML = 'Avant : <b>' + F(av) + '</b> → après : <b>' + F(ap) + '</b>' + (remb ? ' · <span class="ca-du">à rembourser au patient : ' + F(remb) + '</span>' : '');
  };
  CA.demandeDGOk = function(did, vid, o){   // o : utilisé par les tests
    if(!estDAF()) return toast('Seul le DAF fait une demande au DG.');   // SÉCURITÉ
    var d = EN.D()[did], v = venueDe(did, vid); if(!d || !v) return null;
    o = o || lireDem(v);
    var er = document.getElementById('ca_dgerr'), dire = function(t){ if(er) er.textContent = t; else toast(t); return null; };
    if(String(o.motif || '').trim().length < 4) return dire('Le motif est obligatoire.');
    o.type = o.type === 'annuler' ? 'annuler' : 'reduire'; o.mode = o.mode === 'pct' ? 'pct' : 'montant'; o.val = Math.round(+o.val || 0);
    if(o.type === 'reduire' && (!(o.val > 0) || (o.mode === 'pct' && o.val > 100))) return dire(o.mode === 'pct' ? 'Indiquez un pourcentage entre 1 et 100.' : 'Indiquez le montant de la réduction.');
    var libres = v.lignes.filter(function(l){ return (l.etat === 'du' || l.etat === 'paye') && !l.annulDem && !demDGde(l); });
    if(o.cible === 'facture') o.lids = libres.map(function(l){ return l.id; });
    else { var l0 = libres.find(function(l){ return l.id === o.lid; }); if(!l0) return dire('Ligne introuvable ou déjà en cours de traitement.'); o.lids = [l0.id]; }
    if(!o.lids.length) return dire('Aucune ligne à traiter.');
    var L = lignesCibles(v, o);
    if(o.type === 'reduire' && o.mode === 'montant' && o.val > L.reduce(function(s, l){ return s + l.mt; }, 0)) return dire('La réduction dépasse le montant ' + (o.cible === 'ligne' ? 'de la ligne' : 'de la facture') + '.');
    o.parLigne = o.type === 'reduire' && o.mode === 'montant' && o.cible === 'facture' ? repartir(L, o.val) : null;
    var a = {id:'g' + uid(), t:maint(), pid:did, vid:vid, num:v.num, cible:o.cible, lid:o.cible === 'ligne' ? o.lids[0] : null, lids:o.lids, type:o.type, mode:o.mode, val:o.type === 'reduire' ? o.val : 0, parLigne:o.parLigne, motif:String(o.motif).trim().slice(0, 300), dem:USER.nom, demLogin:USER.login, etat:'attente',
      avant:L.map(function(l){ return {lid:l.id, lib:l.lib, svc:l.svc, etat:l.etat, mt:l.mt, apres:apresLigne(l, o)}; })};
    a.totAvant = a.avant.reduce(function(s, x){ return s + x.mt; }, 0); a.totApres = a.avant.reduce(function(s, x){ return s + x.apres; }, 0);
    C().ajust.push(a);
    journal('Demande au DG : ' + libAj(a) + ' pour ' + idL(did) + ' (' + F(a.totAvant) + ' → ' + F(a.totApres) + '), motif : ' + a.motif);
    save(); msg(comptesRole(function(c){ return c.role === 'dg'; }), 'Demande de la DAF à valider : ' + libAj(a) + ', patient ' + idL(did) + ', ' + F(a.totAvant) + ' → ' + F(a.totApres) + '. Motif : ' + a.motif + '. Page « Caisse et recettes », onglet « Demandes de la DAF ».');
    if(typeof closeM === 'function') closeM(); toast('Demande envoyée au DG.'); FT.tab = 'dem'; if(VIEW === 'fin') render();
    return a;
  };
  function libAj(a){
    var q = a.cible === 'facture' ? 'toute la facture' : (a.avant[0] ? a.avant[0].lib : 'ligne');
    return a.type === 'annuler' ? 'Annuler ' + q : 'Réduire ' + q + ' de ' + (a.mode === 'pct' ? a.val + ' %' : F(a.val));
  }
  CA.decisionDG = function(aid, ok, avis){
    if(!estDG()) return toast('Seul le DG valide ces demandes.');   // SÉCURITÉ
    var c = C(), a = c.ajust.find(function(x){ return x.id === aid; }); if(!a || a.etat !== 'attente') return null;
    avis = String(avis !== undefined ? avis : ((document.getElementById('ca_dgav_' + aid) || {}).value || '')).trim().slice(0, 300);
    if(!ok && avis.length < 3) return toast('Indiquez le motif du refus.');
    var v = venueDe(a.pid, a.vid), t = maint();
    a.par = USER.nom; a.parLogin = USER.login; a.tv = t; a.avis = avis; a.sessionV = c.session;
    if(!ok || !v){ a.etat = 'refusee'; }
    else {
      a.etat = 'validee'; a.res = [];
      lignesCibles(v, a).forEach(function(l){
        var av = l.mt, ap = apresLigne(l, a), paye = l.etat === 'paye', rb = paye ? av - ap : 0;
        if(a.type === 'annuler'){
          var sv = {k:l.k, ex:l.ex, tarif:l.tarif, nb:l.nb, lit:l.lit, partC:partLigne(l), partA:+l.partA || 0, org:l.org || null, parts:nouveauCalcul(l) ? l.parts : null};
          if(paye && av > 0) c.annul.push(Object.assign({id:'a' + uid(), t:a.t, pid:a.pid, vid:a.vid, lid:l.id, lib:l.lib, mt:rb, mode:l.pay.mode, recu:l.pay.recu, motif:'Annulation validée par le DG : ' + a.motif, dem:a.dem, demLogin:a.demLogin, etat:'validee', par:USER.nom, tv:t, sessionV:c.session, dg:a.id}, sv));   // remboursement (comptes, bilans)
          l.annDG = {t:t, par:USER.nom, avant:av, aj:a.id, etatAvant:l.etat}; l.etat = 'annule'; l.mt = 0; l.partC = 0; l.partA = 0; l.org = null; l.parts = []; l.reducDG = null;
        } else if(paye){
          if(rb > 0) c.annul.push({id:'a' + uid(), t:a.t, pid:a.pid, vid:a.vid, lid:l.id, lib:l.lib + ' (réduction)', mt:rb, mode:l.pay.mode, recu:l.pay.recu, motif:'Réduction validée par le DG : ' + a.motif, dem:a.dem, demLogin:a.demLogin, etat:'validee', par:USER.nom, tv:t, sessionV:c.session, dg:a.id, partC:0, partA:0, parts:null});
          l.mt = ap; l.reducPaye = {avant:av, apres:ap, t:t, par:USER.nom, aj:a.id};
        } else {
          l.reducDG = a.mode === 'pct' ? {pct:a.val} : {mt:a.parLigne ? a.parLigne[l.id] || 0 : a.val}; l.reducDG.aj = a.id; l.reducDG.par = USER.nom; l.reducDG.t = t;
          assurLigne(v, l); ap = l.mt;
        }
        a.res.push({lid:l.id, lib:l.lib, svc:l.svc, etat:paye ? 'paye' : 'du', avant:av, apres:ap, rembourse:rb, mode:paye ? l.pay.mode : ''});
      });
      a.totRemb = a.res.reduce(function(s, x){ return s + x.rembourse; }, 0); a.totApresV = a.res.reduce(function(s, x){ return s + x.apres; }, 0);
    }
    journal((ok ? 'DG : demande validée : ' : 'DG : demande refusée : ') + libAj(a) + ' pour ' + idL(a.pid) + (ok && a.res ? ' (' + F(a.totAvant) + ' → ' + F(a.totApresV) + (a.totRemb ? ', remboursement ' + F(a.totRemb) : '') + ')' : '') + (avis ? ', avis : ' + avis : ''));
    save();
    var txt = 'Décision du DG (' + USER.nom + ') : ' + libAj(a) + ', patient ' + idL(a.pid) + ' : ' + (ok ? 'VALIDÉE' + (a.res ? ' (' + F(a.totAvant) + ' → ' + F(a.totApresV) + ')' : '') : 'REFUSÉE') + (avis ? '. Avis : ' + avis : '') + '.';
    msg([a.demLogin], txt);
    msg(comptesRole(function(x){ return x.role === 'caisse'; }), txt + (ok && a.totRemb ? ' Remboursez ' + F(a.totRemb) + ' au patient (' + a.res.filter(function(x){ return x.rembourse; }).map(function(x){ return x.mode; }).filter(function(m, i, T){ return T.indexOf(m) === i; }).join(', ') + ').' : ''));
    var p = EN.ppDuDossier(a.pid); if(p){ try{ I.ecrire(p); }catch(e){} }
    if(VIEW === 'fin') render();
    return a;
  };
  /* ---------- nuits d'hospitalisation non facturées (lecture seule, patient anonymisé) ---------- */
  function nuitsNonFacturees(){
    var L = [], t = T();
    Object.keys(I.ST.pts).forEach(function(k){
      var p = I.ST.pts[k]; if(!p || !p.dossier) return;
      var v = venue(p); if(!v) return;
      var nh = nuitsAFacturer(p); if(!(nh.n > 0)) return;
      var svc = p.lit ? (((S.services || []).find(function(s){ return s.id === p.lit.u; }) || {}).nom || I.nomSalle(p.sal)) : I.nomSalle(p.sal);
      var prix = v.lit === 'vip' ? t.nuitVip : t.nuitStd, rel = C().relNuits.filter(function(r){ return r.pid === p.dossier && r.vid === v.id; }).slice(-1)[0];
      L.push({p:p, v:v, did:p.dossier, svc:svc, n:nh.n, deja:nh.deja, total:nh.total, debut:nh.debut, mt:nh.n * prix, lit:v.lit === 'vip' ? 'VIP' : 'standard', rel:rel, sorti:!!p.fin});
    });
    return L.sort(function(a, b){ return b.n - a.n; });
  }
  CA.nuitsNonFacturees = nuitsNonFacturees;
  CA.relancerNuits = function(did, vid){   // le DG ou le DAF demande à la caisse de facturer
    if(!(estDG() || estDAF())) return toast('Réservé au DG et au DAF.');   // SÉCURITÉ
    var L = nuitsNonFacturees().filter(function(x){ return !did || (x.did === did && x.v.id === vid); }); if(!L.length) return toast('Aucune nuit à facturer.');
    L.forEach(function(x){ C().relNuits.push({id:'r' + uid(), t:maint(), pid:x.did, vid:x.v.id, n:x.n, mt:x.mt, par:USER.nom, parLogin:USER.login}); });
    journal('Relance de la caisse : nuits non facturées (' + L.map(function(x){ return idL(x.did) + ' : ' + x.n; }).join(', ') + ')');
    save();
    msg(comptesRole(function(c){ return c.role === 'caisse'; }), USER.nom + ' demande de facturer les nuits d\'hospitalisation : ' + L.map(function(x){ return 'patient ' + idL(x.did) + ' (n° ' + x.p.num + ', ' + x.svc + ') : ' + x.n + ' nuit(s), environ ' + F(x.mt); }).join(' ; ') + '. Ouvrez la facture du patient, bouton « Facturer les nuits ».');
    toast('Demande envoyée à la caisse.'); if(VIEW === 'fin') render();
    return L.length;
  };
  function vNuits(){
    var L = nuitsNonFacturees(), tot = L.reduce(function(s, x){ return s + x.mt; }, 0);
    return '<div class="card"><div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="margin:0">Nuits d\'hospitalisation non facturées</h2>' + (L.length ? '<button class="btn sm pri" onclick="CA.relancerNuits()">Demander à la caisse de tout facturer</button>' : '') + '</div>' +
      '<p class="mute" style="font-size:12px">Lecture seule. Patients identifiés par leur identifiant (sans nom). Montant estimé au tarif sans prise en charge ; la caisse applique les assurances en facturant.</p>' +
      (L.length ? '<table class="ca-f" style="width:100%"><tr><th>Patient</th><th>Service</th><th>Entrée</th><th class="n">Nuits à facturer</th><th class="n">Déjà facturées</th><th class="n">Montant estimé</th><th>Dernière relance</th><th></th></tr>' + L.map(function(x){ return '<tr><td style="font-family:monospace">' + esc(idL(x.did)) + (x.sorti ? '<br><span class="ca-du" style="font-size:11px">sorti</span>' : '') + '</td><td>' + esc(x.svc) + '<br><span class="mute" style="font-size:11px">lit ' + x.lit + '</span></td><td>' + new Date(x.debut).toLocaleString('fr-FR') + '</td><td class="n"><b>' + x.n + '</b></td><td class="n">' + x.deja + '</td><td class="n">' + F(x.mt) + '</td><td>' + (x.rel ? new Date(x.rel.t).toLocaleString('fr-FR') + '<br><span class="mute" style="font-size:11px">' + esc(x.rel.par) + '</span>' : '—') + '</td><td><button class="btn sm" onclick="CA.relancerNuits(\'' + x.did + '\',\'' + x.v.id + '\')">Demander à la caisse</button></td></tr>'; }).join('') + '<tr><td colspan="5"><b>Total estimé</b></td><td class="n"><b>' + F(tot) + '</b></td><td colspan="2"></td></tr></table>' : '<p class="mute">Aucune nuit en attente de facturation.</p>') + '</div>';
  }
  /* ---------- onglet « Demandes de la DAF » ---------- */
  function ligneAjHTML(a){
    var et = a.etat === 'attente' ? '<span class="ca-at">En attente du DG</span>' : a.etat === 'validee' ? '<span class="ca-ok">Validée</span>' : '<span class="ca-du">Refusée</span>';
    var det = (a.res || a.avant).map(function(x){ return esc(x.svc + ' · ' + x.lib) + ' : ' + F(x.mt !== undefined && !a.res ? x.mt : x.avant) + ' → <b>' + F(x.apres) + '</b>' + (x.rembourse ? ' <span class="ca-du">(remboursé ' + F(x.rembourse) + ', ' + esc(x.mode) + ')</span>' : '') + (x.etat === 'paye' && !a.res ? ' <span class="mute">(payé)</span>' : ''); }).join('<br>');
    var act = a.etat === 'attente' && estDG() ? '<textarea id="ca_dgav_' + a.id + '" rows="1" maxlength="300" placeholder="Avis (obligatoire pour refuser)" style="width:100%;margin-top:6px"></textarea><div class="row" style="gap:6px;margin-top:4px"><button class="btn sm" onclick="CA.decisionDG(\'' + a.id + '\',false)">Refuser</button><button class="btn sm pri" onclick="CA.decisionDG(\'' + a.id + '\',true)">Valider</button></div>' : '';
    return '<tr><td>' + new Date(a.t).toLocaleString('fr-FR') + '<br><span class="mute" style="font-size:11px">' + esc(a.dem) + '</span></td><td style="font-family:monospace">' + esc(idL(a.pid)) + '</td><td><b>' + esc(libAj(a)) + '</b><br><span style="font-size:12px">' + det + '</span><br><span class="mute" style="font-size:12px">Motif : ' + esc(a.motif) + '</span></td><td class="n">' + F(a.totAvant) + ' → <b>' + F(a.res ? a.totApresV : a.totApres) + '</b></td><td>' + et + (a.par ? '<br><span class="mute" style="font-size:11px">' + esc(a.par) + ', ' + new Date(a.tv).toLocaleString('fr-FR') + (a.avis ? ' : « ' + esc(a.avis) + ' »' : '') + '</span>' : '') + act + '</td></tr>';
  }
  function vDem(){
    var A = C().ajust.slice().reverse(), att = A.filter(function(a){ return a.etat === 'attente'; });
    return (estDAF() ? '<div class="card"><h2 style="margin-top:0">Nouvelle demande au DG</h2><p class="mute" style="font-size:13px;margin-top:0">Réduire une ligne (montant ou pourcentage), annuler une ligne ou toute la facture. Les erreurs de caisse restent traitées par la caisse et le DAF (onglet « Recettes »).</p><div class="row" style="gap:8px"><input id="ca_dgq" style="flex:1;min-width:240px" placeholder="Rechercher le patient : identifiant, nom, n° du jour" oninput="CA.chercherFacture(this.value)"></div><div id="ca_dgres" style="margin-top:8px"></div></div>' : '') +
      '<div class="card"><h2 style="margin-top:0">Demandes de la DAF' + (att.length ? ' · ' + att.length + ' en attente' : '') + '</h2>' + (estDG() && att.length ? '<div class="pp-warn" style="margin-bottom:8px">' + att.length + ' demande(s) attendent votre décision.</div>' : '') +
      (A.length ? '<div style="overflow-x:auto"><table class="ca-f" style="width:100%"><tr><th>Demande</th><th>Patient</th><th>Objet (avant → après)</th><th class="n">Total</th><th>Décision</th></tr>' + A.slice(0, 100).map(ligneAjHTML).join('') + '</table></div>' : '<p class="mute">Aucune demande.</p>') + '</div>';
  }
  CA.chercherFacture = function(q){
    var z = document.getElementById('ca_dgres'); if(!z || !estDAF()) return;
    q = String(q || '').toLowerCase().trim(); if(q.length < 2){ z.innerHTML = ''; return; }
    var L = [];
    Object.keys(EN.D()).forEach(function(k){ var d = EN.D()[k], nom = (EN.nomComplet(d) || '').toLowerCase(); (d.venues || []).forEach(function(v){ if(!v.lignes.some(function(l){ return l.etat === 'du' || l.etat === 'paye'; })) return; if(nom.indexOf(q) > -1 || k.toLowerCase().indexOf(q.replace(/\s/g, '')) > -1 || idL(k).toLowerCase().indexOf(q) > -1 || String(v.num || '').toLowerCase().indexOf(q) > -1) L.push({k:k, d:d, v:v}); }); });
    L.sort(function(a, b){ return (b.v.debut || 0) - (a.v.debut || 0); });
    z.innerHTML = L.length ? '<table class="ca-f" style="width:100%">' + L.slice(0, 20).map(function(x){ return '<tr><td><b>' + esc(EN.nomComplet(x.d)) + '</b><br><span class="mute" style="font-family:monospace;font-size:11px">' + esc(idL(x.k)) + '</span></td><td>Venue du ' + new Date(x.v.debut).toLocaleDateString('fr-FR') + ' (n° ' + esc(x.v.num) + ')</td><td class="n">' + F(total(x.v)) + '<br><span class="mute" style="font-size:11px">reste ' + F(reste(x.v)) + '</span></td><td><button class="btn sm pri" onclick="CA.demandeDG(\'' + x.k + '\',\'' + x.v.id + '\')">Demander au DG</button></td></tr>'; }).join('') + '</table>' : '<p class="mute">Aucune facture trouvée.</p>';
  };
  function tableAj(L){   // clôture de caisse : réductions et annulations validées par le DG
    if(!L.length) return '<p class="mute">Aucune réduction ni annulation validée par le DG.</p>';
    var rm = 0, rd = 0;
    return '<table class="ca-f"><tr><th>Patient</th><th>Objet</th><th class="n">Avant</th><th class="n">Après</th><th class="n">Remboursé</th><th>Validé par</th></tr>' + L.map(function(a){ var r = a.res || []; rm += a.totRemb || 0; rd += a.totAvant - (a.totApresV || 0); return '<tr><td>' + esc(idL(a.pid)) + '</td><td>' + esc(libAj(a)) + '<br><span class="mute" style="font-size:11px">demandé par ' + esc(a.dem) + ' : ' + esc(a.motif) + '</span></td><td class="n">' + F(a.totAvant) + '</td><td class="n">' + F(a.totApresV || 0) + '</td><td class="n">' + (a.totRemb ? F(a.totRemb) : '—') + '</td><td>' + esc(a.par) + '</td></tr>'; }).join('') +
      '<tr><td colspan="2"><b>Total</b></td><td></td><td class="n"><b>− ' + F(rd) + '</b></td><td class="n"><b>' + F(rm) + '</b></td><td></td></tr></table><div class="mute" style="font-size:11px">Les remboursements sont déjà déduits des totaux par mode de paiement ci-dessus.</div>';
  }
  var FT = {tab:'rec'};
  CA.ongletFin = function(t){ FT.tab = t; render(); };

  /* le service concerné est prévenu du paiement */
  function prevenir(p, v, r){
    var groupes = {};
    r.lignes.forEach(function(l){
      var dest = [];
      if(l.k === 'consult') dest = [v.med];
      else if(l.k === 'exam' && (l.svc === 'Kinésithérapie' || l.svc === 'Psychologie')) dest = comptesRole(function(c){ return c.role === (l.svc === 'Psychologie' ? 'psy' : 'kine'); });   // AJOUTE 1.0 (kiné / psy, 20/12/2026) : le kinésithérapeute ou le psychologue est prévenu du paiement
      else if(l.k === 'exam') dest = comptesRole(function(c){ return c.role === 'examen' && (c.ex || 'labo') === (l.svc === 'Imagerie' ? 'img' : 'labo'); });
      else if(l.k === 'med') dest = comptesRole(function(c){ return c.role === 'pharma'; });
      else if(l.k === 'nuit' || l.k === 'soin') dest = comptesRole(function(c){ return c.role === 'hospit'; });
      dest.forEach(function(d){ (groupes[d] = groupes[d] || []).push(l.lib); });
    });
    var base = 'Paiement reçu pour le patient ' + idL(p.dossier) + ' (n° ' + p.num + ')';
    Object.keys(groupes).forEach(function(d){ msg([d], base + ' : ' + groupes[d].join(', ') + '. Reçu ' + r.n + ' (' + r.mode + '). Vous pouvez le prendre en charge.'); });
    if(!reste(v) && p.suite === 'sortie') msg(comptesRole(function(c){ return c.role === 'enrolement'; }), base + ' : tout est payé, la sortie peut être faite.');
  }
  CA.recu = function(n){
    var r = C().recus.find(function(x){ return x.n === n; }); if(!r) return;
    var d = EN.D()[r.pid], hop = (S.settings && S.settings.hopital) || (S.etab && S.etab.nom) || '';
    var corps = '<div class="precu" id="ca_recu"><h2>' + esc(hop) + '</h2><div>Reçu n° <b>' + esc(r.n) + '</b></div><div>' + new Date(r.t).toLocaleString('fr-FR') + '</div><div>Patient : ' + esc(idL(r.pid)) + (d ? ' · ' + esc(EN.nomComplet(d)) : '') + '</div>' +
      '<table style="margin-top:6px">' + (r.avance ? '<tr><td>Avance sur facture (à valoir sur les prestations de la venue)</td><td class="n">' + F(r.total) + '</td></tr>' : '') + r.lignes.map(function(l){ return '<tr><td>' + esc(l.svc) + ' · ' + esc(l.lib) + (l.k === 'exam' && l.tarif ? ' <i>(' + (l.tarif === 'avec' ? 'tarif CNAMGS' : 'sans CNAMGS') + ')</i>' : (l.tarif ? ' <i>(' + (l.tarif === 'avec' ? 'prise en charge CNAMGS' : 'sans prise en charge') + ')</i>' : '')) + '</td><td class="n">' + F(l.mt) + '</td></tr>'; }).join('') + '<tr><td><b>Total payé</b></td><td class="n"><b>' + F(r.total) + '</b></td></tr>' + (partRecu(r) ? '<tr><td>Part CNAMGS (non payée par le patient)</td><td class="n">' + F(partRecu(r)) + '</td></tr>' : '') + (assurRecu(r) ? '<tr><td>Part ' + esc(r.assur ? r.assur.nom : 'assurance') + (r.assur && r.assur.num ? ' (n° ' + esc(r.assur.num) + ')' : '') + ' (non payée par le patient)</td><td class="n">' + F(assurRecu(r)) + '</td></tr>' : '') + '</table>' +   // AJOUTE (§3.3) : part de l'assurance   // MODIFIE (14/12/2026) : tarif des nuits et soins sur le reçu
      '<div style="margin-top:4px">Mode : ' + esc(r.mode === AV ? 'déduit de l\'avance versée' : r.mode) + ' · Caisse : ' + esc(r.par) + '</div>' + (r.solde !== undefined ? '<div>Solde de l\'avance après ce reçu : ' + F(r.solde) + '</div>' : '') + '</div>';
    var p = EN.ppDuDossier(r.pid);   // MODIFIE (reçu ci-dessus) : tarif de chaque examen et part CNAMGS ; MODIFIE (14/12/2026) : tarif des nuits et des soins
    modal('Reçu de paiement', corps, '<button class="btn" onclick="CA.imprimerRecu(\'' + r.n + '\')">Imprimer le reçu</button>' + (p ? '<button class="btn pri" onclick="closeM();PP.ouvrir(\'' + p.id + '\')">Retour au patient</button>' : '') + '<button class="btn" onclick="closeM()">Fermer</button>');
  };
  function assurRecu(r){ return (r.lignes || []).reduce(function(a, l){ return a + (+l.partA || 0); }, 0); }   // AJOUTE (§3.3)
  function partRecu(r){ return (r.lignes || []).reduce(function(a, l){ return a + (+l.partC || 0); }, 0); }   // AJOUTE
  CA.imprimerRecu = function(n){ var z = document.getElementById('ca_recu'); if(z) EN.imprimer(z.outerHTML); };

  /* ---------------------------------------------------------------- annulation (caissier demande, DAF valide) */
  CA.annuler = function(pid, lid){
    var v = venue(P(pid)), l = v && v.lignes.find(function(x){ return x.id === lid; }); if(!l || l.etat !== 'paye') return;
    modal('Annuler un paiement', '<p>' + esc(l.lib) + ' · <b>' + F(l.mt) + '</b> · reçu ' + esc(l.pay.recu) + ' (' + esc(l.pay.mode) + ')</p><label style="font-size:13px;font-weight:600">Motif (obligatoire)<textarea id="ca_motif" style="width:100%;min-height:70px;margin-top:4px" placeholder="Ex. : mauvais mode de paiement, mauvais patient"></textarea></label><p class="mute" style="font-size:12px">La demande part au DAF, qui la valide ou la refuse. Elle est écrite dans le journal.</p>',
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn dan" onclick="CA.annulerOk(\'' + pid + '\',\'' + lid + '\')">Envoyer la demande</button>');
  };
  CA.annulerOk = function(pid, lid){
    if(!estCaisse()) return toast('Seule la caisse demande une annulation.');   // SÉCURITÉ
    var p = P(pid), v = venue(p), l = v && v.lignes.find(function(x){ return x.id === lid; }), m = ((document.getElementById('ca_motif') || {}).value || '').trim();
    if(!l || l.etat !== 'paye') return closeM();
    if(m.length < 4) return toast('Indiquez le motif de l\'annulation.');
    var a = {id:'a' + uid(), t:maint(), pid:p.dossier, vid:v.id, lid:lid, lib:l.lib, mt:l.mt, mode:l.pay.mode, recu:l.pay.recu, motif:m.slice(0, 300), dem:USER.nom, demLogin:USER.login, etat:'attente'};
    if(l.k === 'exam'){ tarifLigne(l); a.k = 'exam'; a.ex = l.ex; a.tarif = l.tarif; a.partC = l.tarif === 'avec' ? l.ts - l.ta : 0; }   // AJOUTE : examen annulé retiré du bilan des examens
    else if(deuxTarifs(l)){ tarifLigne(l); a.k = l.k; a.tarif = l.tarif; a.partC = partLigne(l); a.nb = l.nb || 1; a.lit = l.lit || ''; }   // AJOUTE (14/12/2026) : nuit ou soin annulé retiré du bilan de l'hospitalisation
    a.partA = +l.partA || 0; a.org = l.org || null;   // AJOUTE (§3.3) : part de l'assurance retirée du bilan si l'annulation est validée
    a.partC = partLigne(l); a.parts = nouveauCalcul(l) ? l.parts : null;   // AJOUTE 0.9.9 : part CNAMGS de toute prestation (consultation, médicaments…) et détail des parts
    C().annul.push(a); l.annulDem = a.id;
    journal('Demande d\'annulation : ' + l.lib + ' (' + F(l.mt) + ', reçu ' + l.pay.recu + ') pour ' + idL(p.dossier) + ', motif : ' + a.motif);
    save(); msg(comptesRole(function(c){ return c.role === 'daf'; }), 'Demande d\'annulation de paiement à valider : ' + l.lib + ', ' + F(l.mt) + ', reçu ' + l.pay.recu + ', patient ' + idL(p.dossier) + '. Motif : ' + a.motif + '. Page « Caisse et recettes ».');
    toast('Demande envoyée au DAF.'); PP.ouvrir(pid);
  };
  CA.valider = function(aid, ok){
    if(!estDAF()) return toast('Seul le DAF valide les annulations.');   // SÉCURITÉ
    var c = C(), a = c.annul.find(function(x){ return x.id === aid; }); if(!a || a.etat !== 'attente') return;
    var d = EN.D()[a.pid], v = d && (d.venues || []).find(function(x){ return x.id === a.vid; }), l = v && v.lignes.find(function(x){ return x.id === a.lid; });
    a.etat = ok ? 'validee' : 'refusee'; a.par = USER.nom; a.tv = maint(); a.sessionV = c.session;
    if(a.avance && v){ var av = (v.avances || []).find(function(x){ return x.n === a.avance; }); if(av){ delete av.annulDem; if(ok) av.annule = {t:a.tv, par:USER.nom}; } }   // AJOUTE 1.0 : annulation d'une avance
    if(l){ delete l.annulDem; if(ok){ l.annule = (l.annule || []).concat([{recu:l.pay.recu, mode:l.pay.mode, t:a.tv, par:USER.nom}]); l.etat = 'du'; l.pay = null; } }
    journal((ok ? 'Annulation validée' : 'Annulation refusée') + ' : ' + a.lib + ' (' + F(a.mt) + ', reçu ' + a.recu + ')');
    save(); msg([a.demLogin], 'Annulation ' + (ok ? 'validée' : 'refusée') + ' par le DAF : ' + a.lib + ', ' + F(a.mt) + ', reçu ' + a.recu + (ok ? '. La ligne est de nouveau à payer.' : '.'));
    var p = EN.ppDuDossier(a.pid); if(p) I.ecrire(p);
    render();
  };

  /* ---------------------------------------------------------------- clôture de caisse */
  function stats(session){
    var c = C(), R = c.recus.filter(function(r){ return r.session === session; }), A = c.annul.filter(function(a){ return a.etat === 'validee' && a.sessionV === session; });
    var pm = MODES.map(function(m){ var enc = R.filter(function(r){ return r.mode === m; }).reduce(function(s, r){ return s + r.total; }, 0), ann = A.filter(function(a){ return a.mode === m; }).reduce(function(s, a){ return s + a.mt; }, 0); return {m:m, enc:enc, ann:ann, net:enc - ann}; });
    var AJ = c.ajust.filter(function(a){ return a.etat === 'validee' && a.sessionV === session; });   // AJOUTE 1.0 : réductions et annulations validées par le DG
    return {AJ:AJ, R:R, A:A, pm:pm, net:pm.reduce(function(s, x){ return s + x.net; }, 0), esp:pm[0].net, ex:bilanExamens(R, A), hosp:bilanHosp(R, A), assur:bilanAssur(R, A)};   // MODIFIE (§3.3) : + bilan des assurances   // MODIFIE : + bilan des examens ; MODIFIE (14/12/2026) : + bilan de l'hospitalisation
  }
  /* AJOUTE : bilan des examens payés, par examen et par tarif (annulations validées déduites) */
  function bilanExamens(R, A){
    var m = {};
    function ajout(ex, tarif, mt, pc, n){ var k = ex + '|' + tarif, x = m[k] = m[k] || {ex:ex, tarif:tarif, nb:0, mt:0, partC:0}; x.nb += n; x.mt += n * mt; x.partC += n * pc; }
    R.forEach(function(r){ r.lignes.forEach(function(l){ if(l.k === 'exam') ajout(l.ex || l.lib, l.tarif || 'sans', l.mt, +l.partC || 0, 1); }); });
    A.forEach(function(a){ if(a.k === 'exam') ajout(a.ex || a.lib, a.tarif || 'sans', a.mt, +a.partC || 0, -1); });
    return Object.keys(m).map(function(k){ return m[k]; }).filter(function(x){ return x.nb; }).sort(function(a, b){ return a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : a.tarif < b.tarif ? 1 : -1; });
  }
  CA.bilanExamens = bilanExamens;   // AJOUTE
  /* AJOUTE (14/12/2026) : bilan de l'hospitalisation payée (nuits standard, nuits VIP, soins), par tarif ; nb = nombre de nuits ou de soins */
  function bilanHosp(R, A){
    var m = {};
    function ajout(l, s){ var nom = nomHosp(l), tarif = l.tarif || 'sans', k = nom + '|' + tarif, x = m[k] = m[k] || {ex:nom, tarif:tarif, nb:0, mt:0, partC:0}; x.nb += s * (+l.nb || 1); x.mt += s * l.mt; x.partC += s * (+l.partC || 0); }
    R.forEach(function(r){ r.lignes.forEach(function(l){ if(l.k === 'nuit' || l.k === 'soin') ajout(l, 1); }); });
    A.forEach(function(a){ if(a.k === 'nuit' || a.k === 'soin') ajout(a, -1); });
    return Object.keys(m).map(function(k){ return m[k]; }).filter(function(x){ return x.nb; }).sort(function(a, b){ return a.ex < b.ex ? -1 : a.ex > b.ex ? 1 : a.tarif < b.tarif ? 1 : -1; });
  }
  CA.bilanHosp = bilanHosp;   // AJOUTE (14/12/2026)
  /* AJOUTE (§3.3) : part des assurances par organisme (reçus moins annulations validées) ; nb = reçus concernés */
  function bilanAssur(R, A){
    var m = {};
    function x(org){ return m[org] = m[org] || {org:org, nb:0, partA:0, paye:0}; }
    // SUPPRIME 0.9.9 : seulement l.partA / l.org (une assurance par ligne, sans la CNAMGS)
    function parts(l){ return Array.isArray(l.parts) ? l.parts : [].concat(+l.partA > 0 && l.org ? [{org:l.org, mt:+l.partA}] : [], +l.partC > 0 ? [{org:'CNAMGS', mt:+l.partC}] : []); }   // AJOUTE 0.9.9 : parts de chaque organisme (lignes d'avant la 0.9.9 : assurance + écart CNAMGS)
    R.forEach(function(r){ var vu = {}; r.lignes.forEach(function(l){ parts(l).forEach(function(q){ if(!(+q.mt > 0)) return; var o = x(q.org); o.partA += +q.mt; o.paye += +l.mt || 0; if(!vu[q.org]){ vu[q.org] = 1; o.nb++; } }); }); });   // MODIFIE 0.9.9
    A.forEach(function(a){ parts(a).forEach(function(q){ if(!(+q.mt > 0)) return; var o = x(q.org); o.partA -= +q.mt; o.paye -= +a.mt || 0; }); });   // MODIFIE 0.9.9
    return Object.keys(m).map(function(k){ return m[k]; }).filter(function(o){ return o.partA; }).sort(function(a, b){ return b.partA - a.partA; });
  }
  CA.bilanAssur = bilanAssur;   // AJOUTE (§3.3)
  function tableAssur(L){   // AJOUTE (§3.3)
    if(!L || !L.length) return '<p class="mute">Aucune part d\'assurance.</p>';
    var t = L.reduce(function(a, o){ return {nb:a.nb + o.nb, pa:a.pa + o.partA, py:a.py + o.paye}; }, {nb:0, pa:0, py:0});
    return '<table class="ca-f"><tr><th>Organisme</th><th>Reçus</th><th>Payé par les patients</th><th>Part à réclamer</th></tr>' + L.map(function(o){ return '<tr><td>' + esc(o.org) + '</td><td class="n">' + o.nb + '</td><td class="n">' + F(o.paye) + '</td><td class="n"><b>' + F(o.partA) + '</b></td></tr>'; }).join('') +
      '<tr><td><b>Total</b></td><td class="n"><b>' + t.nb + '</b></td><td class="n"><b>' + F(t.py) + '</b></td><td class="n"><b>' + F(t.pa) + '</b></td></tr></table><div class="mute" style="font-size:11px">Part à réclamer : montant pris en charge par l\'assurance ou la mutuelle, à facturer à l\'organisme.</div>';
  }
  function tableExamens(L, hosp){   // AJOUTE ; MODIFIE (14/12/2026) : hosp = tableau de l'hospitalisation (nuits et soins)
    if(!L || !L.length) return '<p class="mute">' + (hosp ? 'Aucune nuit ni aucun soin payé.' : 'Aucun examen payé.') + '</p>';   // MODIFIE (14/12/2026)
    var t = L.reduce(function(a, x){ return {nb:a.nb + x.nb, mt:a.mt + x.mt, pc:a.pc + x.partC}; }, {nb:0, mt:0, pc:0});
    return '<table class="ca-f"><tr><th>' + (hosp ? 'Prestation' : 'Examen') + '</th><th>Tarif</th><th>Nombre</th><th>Encaissé</th><th>Part CNAMGS</th></tr>' + L.map(function(x){ return '<tr><td>' + esc(x.ex) + '</td><td>' + (x.tarif === 'avec' ? (hosp ? 'Avec prise en charge' : 'Avec CNAMGS') : (hosp ? 'Sans prise en charge' : 'Sans CNAMGS')) + '</td><td class="n">' + x.nb + '</td><td class="n">' + F(x.mt) + '</td><td class="n">' + (x.partC ? F(x.partC) : '—') + '</td></tr>'; }).join('') +   // MODIFIE (14/12/2026) : colonnes et libellés du tableau de l'hospitalisation
      '<tr><td><b>Total</b></td><td></td><td class="n"><b>' + t.nb + '</b></td><td class="n"><b>' + F(t.mt) + '</b></td><td class="n"><b>' + F(t.pc) + '</b></td></tr></table><div class="mute" style="font-size:11px">Part CNAMGS : montant à réclamer à la CNAMGS (tarif sans CNAMGS − tarif payé par l\'assuré).</div>';
  }
  function tableStats(s){ return '<table class="ca-f"><tr><th>Mode</th><th>Encaissé</th><th>Annulé</th><th>Net</th></tr>' + s.pm.map(function(x){ return '<tr><td>' + x.m + '</td><td class="n">' + F(x.enc) + '</td><td class="n">' + (x.ann ? '− ' + F(x.ann) : '—') + '</td><td class="n"><b>' + F(x.net) + '</b></td></tr>'; }).join('') + '<tr><td><b>Total</b></td><td></td><td></td><td class="n"><b>' + F(s.net) + '</b></td></tr></table>'; }
  CA.cloture = function(){
    if(!estCaisse()) return toast('Seule la caisse clôture.');   // SÉCURITÉ
    var c = C(), s = stats(c.session);
    modal('Clôture de caisse', '<p class="mute" style="margin-top:0">Session n° ' + c.session + ', ouverte le ' + new Date(c.debut).toLocaleString('fr-FR') + ' · ' + s.R.length + ' reçu(s) · ' + s.A.length + ' annulation(s) validée(s)</p>' + tableStats(s) + '<h3 style="font-size:14px;margin:10px 0 4px">Examens</h3>' + tableExamens(s.ex) + '<h3 style="font-size:14px;margin:10px 0 4px">Hospitalisation : nuits et soins</h3>' + tableExamens(s.hosp, true) + '<h3 style="font-size:14px;margin:10px 0 4px">Assurances et mutuelles</h3>' + tableAssur(s.assur) + '<h3 style="font-size:14px;margin:10px 0 4px">Réductions et annulations validées par le DG</h3>' + tableAj(s.AJ) +   /* AJOUTE 1.0 */   // MODIFIE : + bilan des examens ; MODIFIE (14/12/2026) : + hospitalisation ; MODIFIE (§3.3) : + assurances
      '<label style="display:block;margin-top:10px;font-size:13px;font-weight:600">Espèces comptées dans le tiroir (F CFA)<input id="ca_esp" type="number" min="0" step="1" style="width:100%;margin-top:4px" oninput="CA.majEcart(' + s.esp + ')"></label><div id="ca_ec" class="mute" style="margin-top:4px">Espèces attendues : ' + F(s.esp) + '</div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="CA.clotureOk()">Clôturer la caisse</button>');
  };
  CA.majEcart = function(a){ var e = document.getElementById('ca_esp'), z = document.getElementById('ca_ec'); if(!e || !z) return; var c = +e.value || 0; z.textContent = 'Espèces attendues : ' + F(a) + ' · comptées : ' + F(c) + ' · écart : ' + (c - a > 0 ? '+' : '') + F(c - a); };
  CA.clotureOk = function(){
    var e = document.getElementById('ca_esp'); if(!e || e.value === '') return toast('Indiquez les espèces comptées.');
    var c = C(), s = stats(c.session), compte = Math.max(0, +e.value || 0), fin = maint();
    var k = {session:c.session, debut:c.debut, fin:fin, par:USER.nom, pm:s.pm, net:s.net, nbRecus:s.R.length, nbAnnul:s.A.length, esp:s.esp, compte:compte, ecart:compte - s.esp, ex:s.ex, hosp:s.hosp, assur:s.assur, aj:s.AJ.map(function(a){ return {id:a.id, pid:a.pid, objet:libAj(a), avant:a.totAvant, apres:a.totApresV || 0, rembourse:a.totRemb || 0, dem:a.dem, par:a.par}; })};   /* MODIFIE 1.0 : + aj (réductions et annulations validées par le DG) */   // MODIFIE (§3.3) : + assur   // MODIFIE : + bilan des examens ; MODIFIE (14/12/2026) : + hospitalisation
    c.clotures.unshift(k); c.session++; c.debut = fin;
    journal('Clôture de caisse, session ' + k.session + ' : ' + F(k.net) + ' net, espèces attendues ' + F(k.esp) + ', comptées ' + F(compte) + ', écart ' + F(k.ecart));
    var kx = (k.ex || []).reduce(function(a, x){ return {nb:a.nb + x.nb, mt:a.mt + x.mt, pc:a.pc + x.partC}; }, {nb:0, mt:0, pc:0});   // AJOUTE
    var kh = (k.hosp || []).reduce(function(a, x){ return {mt:a.mt + x.mt, pc:a.pc + x.partC}; }, {mt:0, pc:0});   // AJOUTE (14/12/2026)
    var ka = (k.assur || []).map(function(o){ return o.org + ' ' + F(o.partA); });   // AJOUTE (§3.3)
    save(); msg(comptesRole(function(x){ return x.role === 'daf'; }), 'Clôture de caisse (session ' + k.session + ') : ' + F(k.net) + ' net, ' + k.nbRecus + ' reçu(s), écart espèces ' + F(k.ecart) + (kx.nb ? '. Examens : ' + kx.nb + ' payé(s), ' + F(kx.mt) + ', part CNAMGS à réclamer ' + F(kx.pc) : '') + (kh.mt ? '. Hospitalisation (nuits et soins) : ' + F(kh.mt) + ', part CNAMGS à réclamer ' + F(kh.pc) : '') + (ka.length ? '. Assurances, part à réclamer : ' + ka.join(', ') : '') + '.');   // MODIFIE (§3.3) : + assurances   // MODIFIE : + examens ; MODIFIE (14/12/2026) : + hospitalisation
    CA.voirCloture(k.session);
  };
  CA.voirCloture = function(session){
    var k = C().clotures.find(function(x){ return x.session === session; }); if(!k) return;
    var h = '<div class="precu" id="ca_clo" style="width:auto"><h2>Clôture de caisse · session ' + k.session + '</h2><div>' + new Date(k.debut).toLocaleString('fr-FR') + ' → ' + new Date(k.fin).toLocaleString('fr-FR') + ' · par ' + esc(k.par) + '</div>' + tableStats(k) +
      '<div style="margin-top:6px">Reçus : ' + k.nbRecus + ' · annulations : ' + k.nbAnnul + '<br>Espèces attendues : ' + F(k.esp) + ' · comptées : ' + F(k.compte) + ' · <b>écart : ' + (k.ecart > 0 ? '+' : '') + F(k.ecart) + '</b></div>' + (k.ex ? '<h3 style="font-size:14px;margin:10px 0 4px">Examens</h3>' + tableExamens(k.ex) : '') + (k.hosp ? '<h3 style="font-size:14px;margin:10px 0 4px">Hospitalisation : nuits et soins</h3>' + tableExamens(k.hosp, true) : '') + (k.assur ? '<h3 style="font-size:14px;margin:10px 0 4px">Assurances et mutuelles</h3>' + tableAssur(k.assur) : '') + '</div>';   // MODIFIE (§3.3) : + assurances   // MODIFIE : + examens ; MODIFIE (14/12/2026) : + hospitalisation
    modal('Clôture de caisse', h, '<button class="btn" onclick="EN.imprimer(document.getElementById(\'ca_clo\').outerHTML)">Imprimer</button><button class="btn pri" onclick="closeM()">Fermer</button>');
    render();
  };

  /* ---------------------------------------------------------------- règle des nuits, soins, pharmacie */
  function minuits(a, b){ var x = new Date(a); x.setHours(24, 0, 0, 0); var n = 0; while(x.getTime() <= b){ n++; x.setDate(x.getDate() + 1); } return n; }
  function debutHospit(p){ var e = (p.etapes || []).find(function(x){ return x.s === 'hospit'; }); return e ? e.t0 : 0; }
  function nuitsAFacturer(p){
    var v = venue(p), a = debutHospit(p); if(!v || !a) return {n:0, total:0, deja:0};
    var fin = p.fin || maint(), tot = T().regle === '24h' ? Math.max(1, Math.ceil((fin - a) / 864e5)) : minuits(a, fin);
    return {n:Math.max(0, tot - (v.nuitsFact || 0)), total:tot, deja:v.nuitsFact || 0, debut:a};
  }
  CA.nuitsAFacturer = nuitsAFacturer;
  CA.nuits = function(pid){
    var p = P(pid), v = venue(p), nh = nuitsAFacturer(p); if(!v) return;
    if(nh.n <= 0) return toast('Toutes les nuits passées sont déjà facturées.');
    var t = T();
    modal('Facturer les nuits', '<p>Arrivée en hospitalisation : <b>' + new Date(nh.debut).toLocaleString('fr-FR') + '</b><br>Règle : ' + (t.regle === '24h' ? 'une nuit par tranche de 24 h commencée' : 'une nuit à chaque minuit passé dans le lit') + '<br>Nuits : ' + nh.total + ' · déjà facturées : ' + nh.deja + ' · <b>à facturer : ' + nh.n + '</b></p>' +
      '<label style="font-size:13px;font-weight:600">Lit<select id="ca_lit" style="width:100%;margin-top:4px"><option value="std"' + (v.lit !== 'vip' ? ' selected' : '') + '>Lit standard (chambre de 4) : ' + F(t.nuitStd) + ' la nuit (' + F(t.nuitStdC) + ' avec prise en charge)</option><option value="vip"' + (v.lit === 'vip' ? ' selected' : '') + '>Lit VIP (chambre de 2, rideau séparateur) : ' + F(t.nuitVip) + ' la nuit (' + F(t.nuitVipC) + ' avec prise en charge)</option></select></label><p class="mute" style="font-size:12px">La caisse choisit ensuite le tarif sans ou avec prise en charge (CNAMGS) sur la facture.</p>',   // MODIFIE (14/12/2026) : les deux tarifs de la nuit
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="CA.nuitsOk(\'' + pid + '\')">Facturer ' + nh.n + ' nuit(s)</button>');
  };
  CA.nuitsOk = function(pid){
    var p = P(pid), v = venue(p), nh = nuitsAFacturer(p); if(!v || nh.n <= 0) return closeM();
    var lit = (document.getElementById('ca_lit') || {}).value === 'vip' ? 'vip' : 'std', t = T(), prix = lit === 'vip' ? t.nuitVip : t.nuitStd, prixC = lit === 'vip' ? t.nuitVipC : t.nuitStdC;   // MODIFIE (14/12/2026) : + prixC (avec prise en charge)
    v.lit = lit;
    ajouterLigne(p, {k:'nuit', svc:'Hospitalisation', lib:nh.n + ' nuit' + (nh.n > 1 ? 's' : '') + ' en lit ' + (lit === 'vip' ? 'VIP' : 'standard') + ' (nuits ' + (nh.deja + 1) + (nh.n > 1 ? ' à ' + nh.total : '') + ')', mt:nh.n * prix, nb:nh.n, lit:lit, ts:nh.n * prix, ta:Math.min(nh.n * prixC, nh.n * prix), tarif:'sans', partC:0});   // MODIFIE (14/12/2026) : deux tarifs, « sans prise en charge » tant que la caisse n'a pas choisi
    v.nuitsFact = nh.total;
    journal(nh.n + ' nuit(s) facturée(s) pour ' + idL(p.dossier));
    save(); I.ecrire(p); PP.ouvrir(pid);
  };
  CA.soin = function(pid){
    modal('Ajouter un soin', '<label style="font-size:13px;font-weight:600">Soin<input id="ca_sl" value="Soin infirmier" style="width:100%;margin-top:4px" placeholder="Pansement, perfusion…"></label><label style="font-size:13px;font-weight:600;display:block;margin-top:8px">Montant sans prise en charge (F CFA)<input id="ca_sm" type="number" min="0" value="' + T().soin + '" style="width:100%;margin-top:4px"></label><label style="font-size:13px;font-weight:600;display:block;margin-top:8px">Montant avec prise en charge CNAMGS (F CFA)<input id="ca_smc" type="number" min="0" value="' + T().soinC + '" style="width:100%;margin-top:4px"></label><p class="mute" style="font-size:12px">La caisse choisit le tarif sur la facture.</p>',   // MODIFIE (14/12/2026) : deux montants (sans / avec prise en charge)
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="CA.soinOk(\'' + pid + '\')">Ajouter à la facture</button>');
  };
  CA.soinOk = function(pid){
    var p = P(pid), lib = ((document.getElementById('ca_sl') || {}).value || '').trim() || 'Soin infirmier', mt = Math.max(0, +(document.getElementById('ca_sm') || {}).value || 0);
    var ec = document.getElementById('ca_smc'), mtc = ec && ec.value !== '' ? Math.min(mt, Math.max(0, +ec.value || 0)) : Math.min(mt, T().soinC);   // AJOUTE (14/12/2026) : montant avec prise en charge (jamais plus cher que sans)
    if(!ajouterLigne(p, {k:'soin', svc:'Hospitalisation', lib:lib.slice(0, 80), mt:mt, nb:1, ts:mt, ta:mtc, tarif:'sans', partC:0})) return closeM();   // MODIFIE (14/12/2026) : deux tarifs
    journal('Soin ajouté : ' + lib + ' pour ' + idL(p.dossier)); save(); I.ecrire(p); PP.ouvrir(pid);
  };
  function ligneMed(){ return '<div class="row" style="gap:6px;margin-top:6px"><input class="ca_mn" placeholder="Médicament" style="flex:2"><input class="ca_mq" type="number" min="1" value="1" style="width:70px" title="Quantité"><input class="ca_mp" type="number" min="0" placeholder="Prix unitaire" style="width:120px"></div>'; }
  CA.ligneMed = function(){ var z = document.getElementById('ca_meds'); if(z) z.insertAdjacentHTML('beforeend', ligneMed()); };
  CA.chiffrer = function(pid){
    modal('Chiffrer les médicaments', '<p class="mute" style="margin-top:0;font-size:13px">Une ligne par médicament. Le patient paie à la caisse ; les médicaments ne sont remis qu\'après paiement.</p><div id="ca_meds">' + ligneMed() + ligneMed() + ligneMed() + '</div><button class="btn sm" style="margin-top:6px" onclick="CA.ligneMed()">+ Ligne</button>',
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="CA.chiffrerOk(\'' + pid + '\')">Ajouter à la facture et envoyer à la caisse</button>');
  };
  CA.chiffrerOk = function(pid){
    var p = P(pid), v = venue(p); if(!v) return closeM();
    var N = document.querySelectorAll('.ca_mn'), Q = document.querySelectorAll('.ca_mq'), Px = document.querySelectorAll('.ca_mp'), n = 0;
    v.medN = (v.medN || 0) + 1;
    Array.prototype.forEach.call(N, function(e, i){ var nom = e.value.trim(), q = Math.max(1, +Q[i].value || 1), pu = Math.max(0, +Px[i].value || 0); if(!nom) return; ajouterLigne(p, {k:'med', svc:'Pharmacie', lib:nom.slice(0, 60) + ' × ' + q, mt:q * pu, lot:v.medN}); n++; });
    if(!n){ v.medN--; return toast('Saisissez au moins un médicament.'); }
    journal('Médicaments chiffrés pour ' + idL(p.dossier)); p.suite = 'pharma'; save(); closeM();
    if(I.salle('caisse')) PP.deplacer(pid, 'caisse'); else I.ecrire(p);
  };
  function medsPayes(v){ var L = v ? v.lignes.filter(function(l){ return l.k === 'med' && l.lot === v.medN; }) : []; return L.length && L.every(function(l){ return l.etat === 'paye'; }); }
  CA.remettre = function(pid){
    var p = P(pid), v = venue(p); if(!v) return;
    if(!medsPayes(v)) return toast('Médicaments non payés : remise interdite. Envoyez le patient à la caisse.');   // règle : remise après paiement
    v.medRemis = v.medN; journal('Médicaments remis à ' + idL(p.dossier)); save(); I.ecrire(p); toast('Remise enregistrée.'); PP.ouvrir(pid);
  };

  /* ---------------------------------------------------------------- affichage dans le parcours */
  var jeton0 = H.jetonExtra;
  H.jetonExtra = function(p){
    var h = jeton0 ? jeton0(p) : '', v = venue(p); if(!v || p.fin) return h;
    var t = I.typeDe(p.sal), L = v.lignes;
    if(t === 'caisse') return h + (reste(v) ? '<span class="chip npay">À payer ' + F(reste(v)) + '</span>' : '<span class="chip pay">Tout est payé</span>');
    if(t === 'consult') L = L.filter(function(l){ return l.k === 'consult'; });
    else if(t === 'examen') L = L.filter(function(l){ return l.k === 'exam' && l.dest === p.sal && (p.ex || []).indexOf(l.lib) > -1; });
    else if(t === 'pharma') L = L.filter(function(l){ return l.k === 'med' && l.lot === v.medN; });
    else if(t === 'hospit') L = L.filter(function(l){ return l.k === 'nuit' || l.k === 'soin'; });
    else return h;
    if(!L.length) return h;
    return h + (L.every(function(l){ return l.etat === 'paye'; }) ? '<span class="chip pay">Payé</span>' : '<span class="chip npay">Non payé</span>');
  };
  var ouvrir0 = H.ouvrirExtra;
  H.ouvrirExtra = function(p, agir){
    var r = ouvrir0 ? ouvrir0(p, agir) || {} : {}, c = '', a = '', av = '', v = venue(p);
    if(v){
      var role = USER.role, t = I.typeDe(p.sal);
      if(estCaisse() || role === 'enrolement' || role === 'admission' || role === 'accueil' || estDAF()) c += factureHTML(p, estCaisse() && !p.fin);
      else {
        var mine = v.lignes.filter(function(l){ return (role === 'medecin' && l.k === 'consult') || (role === 'examen' && l.k === 'exam') || ((role === 'kine' || role === 'psy') && l.k === 'exam' && l.dest === (role === 'kine' ? 'x:kine' : 'x:psy')) || (role === 'pharma' && l.k === 'med') || ((role === 'hospit' || role === 'infirmier') && (l.k === 'nuit' || l.k === 'soin')); });   // MODIFIE 1.0 : le kinésithérapeute et le psychologue voient le paiement de leurs actes
        if(mine.length) c += '<div class="card ca-f" style="margin-top:10px;padding:10px"><b>Paiement</b><table>' + mine.map(function(l){ return '<tr><td>' + esc(l.lib) + '</td><td class="n">' + F(l.mt) + '</td><td>' + (l.etat === 'paye' ? '<span class="ca-ok">Payé</span>' : '<span class="ca-du">Non payé</span>') + '</td></tr>'; }).join('') + '</table></div>';
      }
      if(estCaisse() && !p.fin && p.suite && p.sal === 'caisse'){ var dst = p.suite === 'medecin' ? (window.DM && DM.suiteMedecin ? DM.suiteMedecin(p, v) : null) || (I.salles().find(function(s){ return s.type === 'consult' && s.spec === v.spec; }) || I.salles().find(function(s){ return s.type === 'consult'; }) || {}).id : p.suite; if(dst && I.salle(dst)) av += '<button class="btn pri" onclick="closeM();PP.demander(\'' + p.id + '\',\'' + dst + '\')">Envoyer vers ' + esc(I.nomSalle(dst)) + '</button>'; }   // MODIFIE 0.9.8 étape 2 : d'abord la prise des paramètres
      if(agir && t === 'pharma'){ a += '<button class="btn" onclick="CA.chiffrer(\'' + p.id + '\')">Chiffrer les médicaments</button>'; if(v.medN && v.medRemis !== v.medN) a += '<button class="btn' + (medsPayes(v) ? ' pri' : '') + '" onclick="CA.remettre(\'' + p.id + '\')">Remettre les médicaments</button>'; }
      if(!p.fin && debutHospit(p) && (agir || estCaisse()) && (t === 'hospit' || estCaisse())){ a += '<button class="btn" onclick="CA.nuits(\'' + p.id + '\')">Facturer les nuits</button>'; if(t === 'hospit') a += '<button class="btn" onclick="CA.soin(\'' + p.id + '\')">Ajouter un soin</button>'; }
    }
    return {corps:(r.corps || '') + c, acts:(r.acts || '') + a, avant:(r.avant || '') + av};
  };
  var plat0 = H.plateauAvant;
  H.plateauAvant = function(){
    var h = plat0 ? plat0() : '';
    if(!estCaisse() || I.gestion()) return h;
    var c = C(), s = stats(c.session), att = c.annul.filter(function(a){ return a.etat === 'attente'; }).length;
    var dus = patientsActifs().filter(function(p){ return p.dossier && p.sal !== 'caisse' && reste(venue(p)) > 0; });
    return h + '<div class="card ca-pan"><div class="row" style="justify-content:space-between"><b>Caisse · session n° ' + c.session + '</b><span class="row"><button class="btn sm" onclick="EN.scanner()">Scanner un badge</button><button class="btn sm pri" onclick="CA.cloture()">Clôture de caisse</button></span></div>' +
      '<div class="ca-k"><div><span class="mute">Encaissé (session)</span><b>' + F(s.net) + '</b></div><div><span class="mute">Reçus</span><b>' + s.R.length + '</b></div><div><span class="mute">Annulations en attente du DAF</span><b>' + att + '</b></div><div><span class="mute">Patients ailleurs avec un reste à payer</span><b>' + dus.length + '</b></div></div>' +
      (dus.length ? '<div style="font-size:13px">Reste à payer (famille d\'un patient hospitalisé, patient au labo…) : ' + dus.map(function(p){ return '<button class="btn sm" onclick="PP.ouvrir(\'' + p.id + '\')">' + esc(idL(p.dossier)) + ' · ' + esc(I.nomSalle(p.sal)) + ' · ' + F(reste(venue(p))) + '</button>'; }).join(' ') + '</div>' : '') + '</div>';
  };
  var org0 = H.orgExtra;
  H.orgExtra = function(){
    var h = org0 ? org0() : '', t = T(), cf = I.cfg(), ex = (cf.labo ? cf.exLabo : []).concat(cf.img ? cf.exImg : []).concat(cf.kine !== false ? cf.exKine || [] : []).concat(cf.psy !== false ? cf.exPsy || [] : []);   // MODIFIE 1.0 : + actes de kinésithérapie et de psychologie
    return h + '<div class="card pp-cfg" style="margin-top:12px"><h2 style="margin-top:0;font-size:16px">Caisse : tarifs (F CFA), règle des nuits, code de l\'hôpital</h2>' +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr));align-items:start"><div>' +
      '<label>Code de l\'hôpital (identifiant patient)<input id="ca_code" maxlength="8" value="' + esc(EN.codeHop()) + '"></label><div class="pp-note">Exemple d\'identifiant : 01 0397 <b>' + esc(EN.codeHop()) + '</b> 141226 001.</div>' +
      '<label>Règle de calcul des nuits</label><div class="opt"><input type="radio" name="ca_regle" value="minuit"' + (t.regle === 'minuit' ? ' checked' : '') + '> Une nuit à chaque minuit passé dans le lit</div><div class="opt"><input type="radio" name="ca_regle" value="24h"' + (t.regle === '24h' ? ' checked' : '') + '> Une nuit par tranche de 24 h commencée</div>' +
      // SUPPRIME : trois champs à un seul tarif (ca_ns, ca_nv, ca_so) ; MODIFIE (14/12/2026) : tableau à deux tarifs (sans / avec prise en charge)
      '<label>Hospitalisation</label><table class="pp-seuils"><tr><th></th><th>Sans prise en charge</th><th>Avec prise en charge</th></tr>' +
      '<tr><td>Nuit en lit standard (chambre de 4)</td><td><input id="ca_ns" type="number" min="0" aria-label="Nuit standard sans prise en charge" value="' + t.nuitStd + '"></td><td><input id="ca_nsc" type="number" min="0" aria-label="Nuit standard avec prise en charge" value="' + t.nuitStdC + '"></td></tr>' +
      '<tr><td>Nuit en lit VIP (chambre de 2)</td><td><input id="ca_nv" type="number" min="0" aria-label="Nuit VIP sans prise en charge" value="' + t.nuitVip + '"></td><td><input id="ca_nvc" type="number" min="0" aria-label="Nuit VIP avec prise en charge" value="' + t.nuitVipC + '"></td></tr>' +
      '<tr><td>Soin infirmier</td><td><input id="ca_so" type="number" min="0" aria-label="Soin sans prise en charge" value="' + t.soin + '"></td><td><input id="ca_soc" type="number" min="0" aria-label="Soin avec prise en charge" value="' + t.soinC + '"></td></tr></table>' +
      '<div class="pp-note">Tarifs proposés : nuit standard 15 000 / 10 000, nuit VIP 25 000 / 18 000, soin 5 000 / 3 000. Le tarif avec prise en charge s\'applique quand la CNAMGS est cochée.</div></div>' +
      '<div><label>Examens (laboratoire, imagerie), kinésithérapie et psychologie</label><table class="pp-seuils"><tr><th></th><th>Sans CNAMGS</th><th>Avec CNAMGS</th></tr>' + ex.map(function(x, i){ var tx = tarifsExamen(x); return '<tr><td>' + esc(x) + '</td><td><input type="number" min="0" class="ca_ex" data-n="' + esc(x) + '" aria-label="' + esc(x) + ' sans CNAMGS" value="' + (tx.sans || '') + '"></td><td><input type="number" min="0" class="ca_exc" data-n="' + esc(x) + '" aria-label="' + esc(x) + ' avec CNAMGS" value="' + (tx.avec || '') + '"></td></tr>'; }).join('') + '</table><div class="pp-note">Deux tarifs par examen : sans CNAMGS et avec CNAMGS (tarif dont la CNAMGS prend 80 %). Le tarif avec CNAMGS s\'applique quand la CNAMGS est cochée dans les assurances du patient. Un tarif vide apparaît « tarif à fixer » sur la facture.</div></div></div>' +   // MODIFIE : deux tarifs (sans / avec CNAMGS) ; MODIFIE 1.0 : titre « Examens (laboratoire, imagerie), kinésithérapie et psychologie »
      '<label style="margin-top:12px">Assurances et mutuelles (CNAMGS et complémentaires)</label><table class="pp-seuils"><tr><th>Organisme</th><th>Taux pris en charge (%)</th><th>Actif</th></tr>' + assurances().concat([{id:'', nom:'', taux:80, actif:true}, {id:'', nom:'', taux:80, actif:true}]).map(function(a){ return '<tr class="ca_asr" data-id="' + esc(a.id) + '"><td><input class="ca_asnom" maxlength="40" aria-label="Organisme" value="' + esc(a.nom) + '" placeholder="Nouvel organisme"' + (estCnamgs(a) ? ' readonly' : '') + '></td><td><input class="ca_astx" type="number" min="0" max="100" aria-label="Taux" value="' + (+a.taux || 0) + '"></td><td><input class="ca_asac" type="checkbox" aria-label="Actif"' + (a.actif !== false ? ' checked' : '') + '></td></tr>'; }).join('') + '</table><div class="pp-note">La CNAMGS prend en charge son taux (80 %) du tarif CNAMGS de chaque prestation ; une assurance complémentaire prend son taux de ce qui reste. La caisse coche une ou deux assurances du patient sur la facture.</div>' +   // AJOUTE (§3.3)
      '<button class="btn pri" style="width:100%;margin-top:12px" onclick="CA.enregTarifs()">Enregistrer les tarifs</button></div>';
  };
  CA.enregTarifs = function(){
    if(!I.gestion()) return;   // SÉCURITÉ : administrateur
    var t = T(), r = document.querySelector('input[name="ca_regle"]:checked'), code = String((document.getElementById('ca_code') || {}).value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if(!code) return toast('Indiquez le code de l\'hôpital (lettres et chiffres).');
    var ex = {}; document.querySelectorAll('.ca_ex').forEach(function(e){ if(e.value !== '') ex[e.dataset.n] = Math.max(0, +e.value || 0); });
    var exC = {}; document.querySelectorAll('.ca_exc').forEach(function(e){ if(e.value !== '') exC[e.dataset.n] = Math.max(0, +e.value || 0); });   // AJOUTE : tarifs avec CNAMGS
    var vN = function(id, d){ var e = document.getElementById(id); return e && e.value !== '' ? Math.max(0, +e.value || 0) : d; };   // AJOUTE (14/12/2026) : champ vide = tarif proposé
    S.settings.tarifs = {ex:ex, exC:exC, nuitStd:vN('ca_ns', t.nuitStd), nuitStdC:vN('ca_nsc', t.nuitStdC), nuitVip:vN('ca_nv', t.nuitVip), nuitVipC:vN('ca_nvc', t.nuitVipC), soin:vN('ca_so', t.soin), soinC:vN('ca_soc', t.soinC), regle:r && r.value === '24h' ? '24h' : 'minuit'};   // MODIFIE (14/12/2026) : + tarifs avec prise en charge
    S.settings.codeHop = code;
    var as = []; document.querySelectorAll('.ca_asr').forEach(function(r){ var nom = r.querySelector('.ca_asnom').value.trim().slice(0, 40); if(r.dataset.id === 'cnamgs') nom = 'CNAMGS'; if(!nom) return; as.push({id:r.dataset.id || 'as' + uid(), nom:nom, taux:Math.max(0, Math.min(100, Math.round(+r.querySelector('.ca_astx').value || 0))), actif:r.querySelector('.ca_asac').checked}); });   // AJOUTE (§3.3)
    if(document.querySelector('.ca_asr')) S.settings.assurances = as;   // AJOUTE (§3.3)
    // MODIFIE ci-dessus : S.settings.tarifs.exC (tarifs avec CNAMGS)
    journal('Tarifs de la caisse enregistrés (règle des nuits : ' + (S.settings.tarifs.regle === '24h' ? 'tranche de 24 h' : 'minuit') + ', code ' + code + ')');
    save(); toast('Tarifs enregistrés.'); render();
  };

  /* =========================================================
     PAGE « CAISSE ET RECETTES » (DAF ; consultation par le DG)
     ========================================================= */
  ROLES.daf = ROLES.daf || {nom:'Directeur administratif et financier', menu:['msg']};
  if(ROLES.daf.menu.indexOf('fin') < 0) ROLES.daf.menu.unshift('fin');
  if(ROLES.dg && ROLES.dg.menu.indexOf('fin') < 0) ROLES.dg.menu.push('fin');
  if(!MENU.some(function(m){ return m[0] === 'fin'; })) MENU.push(['fin', 'Caisse et recettes']);
  ICON.fin = '<path d="M2 6h20v12H2zm2 2v8h16V8zm8 1.5A2.5 2.5 0 1 1 9.5 12 2.5 2.5 0 0 1 12 9.5zM5 10h2v4H5zm12 0h2v4h-2z"/>';
  function vFin(){
    var c = C(), s = stats(c.session), daf = estDAF(), A = c.annul.slice().reverse(), att = A.filter(function(a){ return a.etat === 'attente'; });
    var j = new Date().toDateString(), Rj = c.recus.filter(function(r){ return new Date(r.t).toDateString() === j; });
    var parSvc = {}; Rj.forEach(function(r){ r.lignes.forEach(function(l){ parSvc[l.svc] = (parSvc[l.svc] || 0) + l.mt; }); });
    var Aj = c.annul.filter(function(a){ return a.etat === 'validee' && a.tv && new Date(a.tv).toDateString() === j; }), exJ = bilanExamens(Rj, Aj), hoJ = bilanHosp(Rj, Aj);   // AJOUTE : examens du jour ; MODIFIE (14/12/2026) : + hospitalisation du jour
    var dus = []; Object.keys(EN.D()).forEach(function(k){ (EN.D()[k].venues || []).forEach(function(v){ var rr = reste(v); if(rr && v.fin) dus.push({id:k, v:v, r:rr}); }); });
    var nAtt = c.ajust.filter(function(a){ return a.etat === 'attente'; }).length, nN = nuitsNonFacturees().length;   // AJOUTE 1.0 : onglets
    var barre = '<div class="row ca-tabs" style="gap:6px;margin-bottom:12px;flex-wrap:wrap">' + [['rec', 'Recettes'], ['dem', 'Demandes de la DAF' + (nAtt ? ' (' + nAtt + ')' : '')], ['nuits', 'Nuits non facturées' + (nN ? ' (' + nN + ')' : '')]].map(function(x){ return '<button class="btn sm' + (FT.tab === x[0] ? ' pri' : '') + '" onclick="CA.ongletFin(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div>';   // AJOUTE 1.0
    if(FT.tab === 'dem'){ $('#view').innerHTML = barre + vDem(); return; }   // AJOUTE 1.0
    if(FT.tab === 'nuits'){ $('#view').innerHTML = barre + vNuits(); return; }   // AJOUTE 1.0
    $('#view').innerHTML = barre +   // MODIFIE 1.0 : + onglets
      (daf ? '' : '<div class="note" style="margin-bottom:12px">Consultation seule : les annulations de caisse sont validées par le DAF ; les réductions et annulations demandées par le DAF sont décidées par le DG (onglet « Demandes de la DAF »).</div>') +   // MODIFIE 1.0 : texte
      '<div class="ca-k"><div><span class="mute">Encaissé aujourd\'hui</span><b>' + F(Rj.reduce(function(a, r){ return a + encaisse(r); }, 0)) + '</b></div><div><span class="mute">Session en cours (n° ' + c.session + ')</span><b>' + F(s.net) + '</b></div><div><span class="mute">Annulations à valider</span><b>' + att.length + '</b></div><div><span class="mute">Restes dus après sortie</span><b>' + F(dus.reduce(function(a, x){ return a + x.r; }, 0)) + '</b></div></div>' +
      '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr));align-items:start">' +
      '<div class="card"><h2>Annulations de paiement</h2>' + (A.length ? '<div style="overflow-x:auto"><table class="ca-f"><tr><th>Demande</th><th>Prestation</th><th>Motif</th><th>État</th></tr>' + A.slice(0, 60).map(function(a){ return '<tr><td>' + new Date(a.t).toLocaleString('fr-FR') + '<br><span class="mute">' + esc(a.dem) + '</span></td><td>' + esc(a.lib) + '<br>' + F(a.mt) + ' · reçu ' + esc(a.recu) + '<br><span class="mute">' + esc(idL(a.pid)) + '</span></td><td>' + esc(a.motif) + '</td><td>' + (a.etat === 'attente' ? (daf ? '<button class="btn sm pri" onclick="CA.valider(\'' + a.id + '\',true)">Valider</button> <button class="btn sm dan" onclick="CA.valider(\'' + a.id + '\',false)">Refuser</button>' : '<span class="ca-at">En attente</span>') : (a.etat === 'validee' ? '<span class="ca-ok">Validée</span>' : '<span class="ca-du">Refusée</span>') + '<br><span class="mute">' + esc(a.par || '') + '</span>') + '</td></tr>'; }).join('') + '</table></div>' : '<p class="mute">Aucune demande.</p>') + '</div>' +
      '<div class="card"><h2>Recettes du jour par service</h2>' + (Object.keys(parSvc).length ? '<table class="ca-f">' + Object.keys(parSvc).map(function(k){ return '<tr><td>' + esc(k) + '</td><td class="n">' + F(parSvc[k]) + '</td></tr>'; }).join('') + '</table>' : '<p class="mute">Aucun paiement aujourd\'hui.</p>') +
      '<h2 style="margin-top:14px">Session en cours</h2>' + tableStats(s) + '</div>' +
      '<div class="card"><h2>Examens payés aujourd\'hui (sans / avec CNAMGS)</h2>' + tableExamens(exJ) + '</div>' +   // AJOUTE
      '<div class="card"><h2>Hospitalisation payée aujourd\'hui : nuits et soins (sans / avec prise en charge)</h2>' + tableExamens(hoJ, true) + '</div>' +   // AJOUTE (14/12/2026)
      '<div class="card"><h2>Part des assurances à réclamer par organisme</h2>' + tableAssur(bilanAssur(c.recus, c.annul.filter(function(a){ return a.etat === 'validee'; }))) + '<p class="mute" style="font-size:12px">Tous les reçus depuis l\'ouverture de la caisse. Aujourd\'hui : ' + F(bilanAssur(Rj, Aj).reduce(function(a, o){ return a + o.partA; }, 0)) + '.</p></div>' +   // AJOUTE (§3.3)
      '<div class="card"><h2>Clôtures de caisse</h2>' + (c.clotures.length ? '<table class="ca-f"><tr><th>Session</th><th>Fin</th><th>Net</th><th>Écart espèces</th><th></th></tr>' + c.clotures.slice(0, 40).map(function(k){ return '<tr><td>' + k.session + '</td><td>' + new Date(k.fin).toLocaleString('fr-FR') + '<br><span class="mute">' + esc(k.par) + '</span></td><td class="n">' + F(k.net) + '</td><td class="n ' + (k.ecart ? 'ca-du' : 'ca-ok') + '">' + (k.ecart > 0 ? '+' : '') + F(k.ecart) + '</td><td><button class="btn sm" onclick="CA.voirCloture(' + k.session + ')">Voir</button></td></tr>'; }).join('') + '</table>' : '<p class="mute">Aucune clôture.</p>') + '</div>' +
      '<div class="card"><h2>Derniers reçus</h2>' + (c.recus.length ? '<table class="ca-f">' + c.recus.slice(-30).reverse().map(function(r){ return '<tr><td>' + new Date(r.t).toLocaleString('fr-FR') + '<br><span class="mute">' + esc(r.n) + '</span></td><td>' + esc(idL(r.pid)) + '</td><td>' + esc(r.mode) + '</td><td class="n">' + F(r.total) + '</td></tr>'; }).join('') + '</table>' : '<p class="mute">Aucun reçu.</p>') + '</div>' +
      carteAvances() +   // AJOUTE 1.0 : avances sur facture
      (dus.length ? '<div class="card"><h2>Restes dus après la sortie</h2><table class="ca-f">' + dus.map(function(x){ return '<tr><td>' + esc(idL(x.id)) + '</td><td>' + new Date(x.v.fin).toLocaleDateString('fr-FR') + '</td><td class="n ca-du">' + F(x.r) + '</td></tr>'; }).join('') + '</table></div>' : '') +
      '</div>';
  }
  var render0 = window.render;
  window.render = function(){
    if(USER && VIEW === 'fin'){
      if(!ROLES[USER.role] || ROLES[USER.role].menu.indexOf('fin') < 0){ VIEW = ROLES[USER.role] ? ROLES[USER.role].menu[0] : 'dash'; return render0.apply(this, arguments); }   // SÉCURITÉ : page réservée au DAF et au DG
      VIEW = 'msg';   // cadre de la page (menu, titre) : la messagerie est ouverte au DAF et au DG
      try{ render0.apply(this, arguments); }catch(e){} finally { VIEW = 'fin'; }
      try{ nav(); }catch(e){}
      var t = document.getElementById('title'); if(t && t.firstChild) t.firstChild.textContent = 'Caisse et recettes';
      try{ vFin(); }catch(e){ if(window.console) console.error(e); }
      return;
    }
    return render0.apply(this, arguments);
  };
  CA.version = VERSION;
})();
