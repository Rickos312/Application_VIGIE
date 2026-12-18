(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.10 : CAISSE ET FACTURATION DU PATIENT
     - une facture par patient (numéro F-<numéro du jour>) : actes ajoutés automatiquement
       selon les tarifs (consultation, examens, jours d'hospitalisation, médicaments délivrés)
       ou à la main par la caisse
     - encaissement par mode de paiement (espèces, Airtel Money, Moov Money, carte, chèque,
       virement, assurance) ; AVANCE (acompte) possible à tout moment, même avant les actes
     - reste à payer : un patient qui part sans payer garde un compte ouvert, en rouge,
       « Paiement manquant », avec le téléphone de son ayant droit
     - annuler une facture, supprimer un acte, réduire un montant : SEUL le directeur général,
       et seulement à la demande du DAF (demande motivée, décision tracée)
     - journal de caisse mensuel sans nom (numéros et montants), exportable
     Méthode : ajout par-dessus, le code d'origine n'est pas modifié.
     ========================================================= */
  if(!window.PP || !PP.I || !PP.ext) return;
  var CA = window.CA = {};
  var I = PP.I, ST = I.ST;

  /* ---------- rôles, menu ---------- */
  PP.ext.roles.caisse = {nom:'Caisse', ident:'caisse', txt:"encaisse les paiements et les avances des patients, suit les restes à payer et appelle les ayants droit"};
  PP.ext.roles.daf = {nom:'Direction administrative et financière (DAF)', ident:'daf', txt:"supervise la caisse et les tarifs ; demande au directeur général l'annulation, la suppression ou la réduction d'une facture"};
  if(!ROLES.caisse) ROLES.caisse = {nom:'Caisse', menu:['caisse', 'parc', 'msg']};
  if(!ROLES.daf) ROLES.daf = {nom:'Direction administrative et financière', menu:['caisse', 'parc', 'msg']};
  ['admission', 'dg', 'admin'].forEach(function(r){
    var m = ROLES[r] && ROLES[r].menu; if(!m || m.indexOf('caisse') > -1) return;
    var i = m.indexOf('parc'); m.splice(i > -1 ? i + 1 : m.length, 0, 'caisse');
  });
  if(!MENU.some(function(m){ return m[0] === 'caisse'; })){
    var iM = MENU.findIndex(function(m){ return m[0] === 'parc'; });
    MENU.splice(iM > -1 ? iM + 1 : MENU.length, 0, ['caisse', 'Caisse']);
  }
  ICON.caisse = '<path d="M4 4h16a1 1 0 0 1 1 1v3H3V5a1 1 0 0 1 1-1zm-1 6h18v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zm3 3v2h5v-2zm9 0v4h3v-4z"/>';

  function role(){ return USER && USER.role; }
  function estDG(){ return role() === 'dg'; }
  function estDAF(){ return role() === 'daf'; }
  /* qui encaisse et ajoute des actes : caisse, admission, DAF, administrateur */
  function peutEncaisser(){ return ['caisse', 'admission', 'daf', 'admin'].indexOf(role()) > -1; }
  /* qui voit les factures nominatives */
  function voitFactures(){ return peutEncaisser(); }
  function peutTarifs(){ return ['daf', 'admin'].indexOf(role()) > -1; }

  /* ---------- utilitaires ---------- */
  function F(n){ return fcfa(n || 0); }
  function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : 0; }
  function ent(v){ return Math.max(0, Math.round(num(v))); }
  /* liste des valeurs d'un objet ; la clé est gardée dans _k (non enregistrée) */
  function vals(o){ return Object.keys(o || {}).map(function(k){ var x = o[k]; if(x && typeof x === 'object') Object.defineProperty(x, '_k', {value:k, enumerable:false, configurable:true, writable:true}); return x; }).filter(Boolean); }
  function maintenant(){ return Date.now(); }
  function moisDe(ms){ return I.jourDe(ms).slice(0, 7); }
  function dateH(ms){ return I.jourFr(I.jourDe(ms)) + ' ' + I.heure(ms); }
  function lsGet(k){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }catch(e){ return null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
  function journalS(t){ try{ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Caisse : ' + t + ', par ' + USER.nom}); if(S.journal.length > 400) S.journal.length = 400; }catch(e){} }
  function patients(){ return Object.keys(ST.pts).map(function(k){ return ST.pts[k]; }).filter(Boolean); }

  var MODES = {esp:'Espèces', airtel:'Airtel Money', moov:'Moov Money', carte:'Carte bancaire', cheque:'Chèque', vir:'Virement', assu:'Assurance / prise en charge (CNAMGS, mutuelle)'};
  var TYPES = {avance:'Avance', reglement:'Paiement', rembours:'Remboursement'};
  var DEM = {annuler:'Annuler la facture', supprimer:"Supprimer un acte", reduire:'Réduire le montant'};

  /* ---------- tarifs (enregistrés avec l'hôpital) ---------- */
  function tarifs(){
    if(!S.tarifs) S.tarifs = {cons:{}, consDef:0, ex:{}, hospJour:0, actes:[]};
    var t = S.tarifs; t.cons = t.cons || {}; t.ex = t.ex || {}; t.actes = t.actes || []; t.consDef = +t.consDef || 0; t.hospJour = +t.hospJour || 0;
    return t;
  }
  function prixCons(spec){ var t = tarifs(), v = t.cons[spec]; return v > 0 ? +v : t.consDef; }
  function prixEx(nom){ return +tarifs().ex[nom] || 0; }

  /* ---------- facture du patient ---------- */
  function fac(p){
    if(!p.fac) p.fac = {no:'F-' + (p.num || p.id), l:{}, pay:{}, dem:{}};
    var f = p.fac; f.l = f.l || {}; f.pay = f.pay || {}; f.dem = f.dem || {};
    return f;
  }
  function montantLigne(l){ return l.sup ? 0 : Math.max(0, (+l.pu || 0) * (+l.q || 1) - (+l.rem || 0)); }
  function calc(p){
    var f = p.fac || {}, brut = 0, rem = 0, verse = 0, av = 0;
    vals(f.l).forEach(function(l){ if(!l.sup){ brut += (+l.pu || 0) * (+l.q || 1); rem += Math.min(+l.rem || 0, (+l.pu || 0) * (+l.q || 1)); } });
    var sousTot = brut - rem, remG = Math.min(+f.rem || 0, sousTot), total = f.annulee ? 0 : Math.max(0, sousTot - remG);
    vals(f.pay).forEach(function(x){ verse += +x.m || 0; if(x.type === 'avance') av += +x.m || 0; });
    return {brut:brut, rem:rem + remG, total:total, verse:verse, avances:av, reste:total - verse, annulee:!!f.annulee};
  }
  function reste(p){ return p && p.fac ? calc(p).reste : 0; }
  function attente(p){ return vals((p.fac || {}).dem).filter(function(d){ return d.etat === 'attente'; }); }
  function impaye(p){ return !!(p && p.fin && reste(p) > 0); }
  function etat(p){
    var c = calc(p);
    if(c.annulee) return {t:'Facture annulée', c:'#9aa5b1'};
    if(impaye(p)) return {t:'Paiement manquant', c:'#d63b3b'};
    if(c.reste > 0) return {t:'Reste à payer', c:'#f08c1a'};
    if(c.reste < 0) return {t:'Avance disponible', c:'#2f80ed'};
    if(c.total > 0) return {t:'Soldée', c:'#1f9d55'};
    return {t:'Aucun acte', c:'#9aa5b1'};
  }
  function ajouterLigne(p, lib, pu, q, src, ref){
    var f = fac(p), id = I.uid();
    f.l[id] = {lib:String(lib).slice(0, 80), pu:Math.max(0, Math.round(+pu || 0)), q:Math.max(1, Math.round(+q || 1)), src:src || 'manuel', ref:ref || '', t:maintenant(), par:(USER && USER.nom) || ''};
    if(p.solde && reste(p) > 0) p.solde = 0;
    return id;
  }
  /* Pour le module Stock : ajoute des lignes et enregistre le patient */
  CA.ajouterLignes = function(pid, lignes){
    var p = ST.pts[pid]; if(!p || !lignes || !lignes.length) return;
    lignes.forEach(function(l){ if(l.pu > 0) ajouterLigne(p, l.lib, l.pu, l.q, l.src, l.ref); });
    I.ecrire(p);
  };
  CA.reste = reste; CA.calc = calc;

  /* ---------- journal de caisse : un document par mois, sans nom ---------- */
  function ledCle(m){ return 'vigie.caisse.' + PP.hop() + '--' + PP.cle() + '--' + m; }
  function ledId(m){ return PP.hop() + '--caisse--' + PP.cle() + '--' + m; }
  var LED = {};
  function noter(op){
    op.id = op.id || I.uid(); op.t = op.t || maintenant(); op.par = op.par || (USER && USER.nom) || '';
    var m = moisDe(op.t), loc = lsGet(ledCle(m)) || {};
    loc[op.id] = op; lsSet(ledCle(m), loc);
    if(LED[m]) LED[m][op.id] = op;
    if(PP.local()) return;
    PP.fb().then(function(fb){
      var o = {hopital:PP.hop(), mois:m, ops:{}}; o.ops[op.id] = op;
      return fb.fs.setDoc(fb.fs.doc(fb.db, 'hopitaux', ledId(m)), o, {merge:true});
    }).catch(function(){ /* reste en local ; renvoyé à la prochaine ouverture */ });
  }
  async function lireMois(m){
    var loc = lsGet(ledCle(m)) || {}, r = {};
    Object.keys(loc).forEach(function(k){ r[k] = loc[k]; });
    if(!PP.local()){
      try{
        var fb = await PP.fb(), s = await fb.fs.getDoc(fb.fs.doc(fb.db, 'hopitaux', ledId(m))), d = s.exists() ? s.data() : null, ops = (d && d.ops) || {};
        var manquent = {};
        Object.keys(r).forEach(function(k){ if(!ops[k]) manquent[k] = r[k]; });
        Object.keys(ops).forEach(function(k){ r[k] = ops[k]; });
        if(Object.keys(manquent).length) fb.fs.setDoc(fb.fs.doc(fb.db, 'hopitaux', ledId(m)), {hopital:PP.hop(), mois:m, ops:manquent}, {merge:true}).catch(function(){});
      }catch(e){}
    }
    LED[m] = r; return r;
  }

  /* =========================================================
     BRANCHEMENT SUR LE PARCOURS
     ========================================================= */
  /* Actes ajoutés automatiquement d'après les tarifs */
  PP.ext.apresDeplacer.push(function(p, de, dest, extra){
    var tp = I.typeDe(dest), f;
    if(tp === 'consult' && p.spec){
      var pc = prixCons(p.spec), lib = 'Consultation ' + p.spec;
      if(pc > 0 && !vals((p.fac || {}).l).some(function(l){ return l.src === 'cons' && l.lib === lib && !l.sup; })) ajouterLigne(p, lib, pc, 1, 'cons');
    }
    if(tp === 'examen'){
      (extra && (extra.exBase || extra.ex) || []).forEach(function(x){ var pe = prixEx(x); if(pe > 0) ajouterLigne(p, 'Examen : ' + x, pe, 1, 'ex'); });
    }
    if((dest === 'sortie' || dest === I.salleAdm()) && tarifs().hospJour > 0){
      var h = (p.etapes || []).filter(function(e){ return e.s === 'hospit'; });
      f = fac(p);
      if(h.length && !vals(f.l).some(function(l){ return l.src === 'hosp'; })){
        var j = Math.max(1, Math.ceil((maintenant() - h[0].t0) / 864e5));
        ajouterLigne(p, 'Hospitalisation : ' + j + ' jour' + (j > 1 ? 's' : ''), tarifs().hospJour, j, 'hosp');
      }
    }
  });
  /* Sortie avec un reste à payer : encaisser, ou laisser partir avec un compte ouvert */
  PP.ext.avantDeplacer.push(function(p, dest){
    if(dest !== 'sortie' && dest !== 'externe') return false;
    if(p._sortieOk){ delete p._sortieOk; return false; }
    var c = calc(p);
    if(c.reste > 0){
      modal('Reste à payer : ' + F(c.reste), '<p><b>' + esc(p.nom) + '</b> (n° ' + esc(p.num) + ') doit encore <b>' + F(c.reste) + '</b> sur un total de ' + F(c.total) + '.</p>' +
        '<p class="mute" style="font-size:13px">S\'il part sans payer, son compte reste <b style="color:#b42318">ouvert, en rouge, « Paiement manquant »</b>, dans Caisse. ' + (p.ad && p.ad.tel ? 'Son ayant droit pourra être appelé : ' + esc(p.ad.nom || '') + ' ' + esc(p.ad.tel) + '.' : '<b>Aucun ayant droit n\'est renseigné</b> : complétez-le avant son départ.') + '</p>',
        '<button class="btn" onclick="closeM()">Annuler</button>' + (peutEncaisser() ? '<button class="btn" onclick="CA.facture(\'' + p.id + '\')">Encaisser maintenant</button>' : '') +
        '<button class="btn dan" onclick="CA.partirSansPayer(\'' + p.id + '\',\'' + dest + '\')">Part sans payer (compte ouvert)</button>');
      return true;
    }
    if(c.reste < 0 && peutEncaisser()){
      modal('Avance non utilisée : ' + F(-c.reste), '<p><b>' + esc(p.nom) + '</b> a versé ' + F(c.verse) + ' pour ' + F(c.total) + ' d\'actes. Il reste <b>' + F(-c.reste) + '</b> d\'avance.</p><p class="mute" style="font-size:13px">Remboursez-la depuis la facture, ou laissez-la sur le compte.</p>',
        '<button class="btn" onclick="CA.facture(\'' + p.id + '\')">Ouvrir la facture</button><button class="btn pri" onclick="CA.sortieOk(\'' + p.id + '\',\'' + dest + '\')">Continuer la sortie</button>');
      return true;
    }
    return false;
  });
  CA.sortieOk = function(id, dest){ var p = ST.pts[id]; if(!p) return closeM(); p._sortieOk = 1; closeM(); PP.demander(id, dest); };
  CA.partirSansPayer = function(id, dest){
    var p = ST.pts[id]; if(!p) return closeM();
    var f = fac(p), r = reste(p);
    f.imp = maintenant(); f.impPar = USER.nom;
    I.journal('n° ' + p.num + ' parti sans payer : reste ' + F(r));
    noter({type:'impaye', m:r, no:f.no, num:p.num});
    CA.sortieOk(id, dest);
    toast('Compte ouvert : paiement manquant de ' + F(r) + '.');
  };
  /* Compte ouvert (reste à payer) ou demande en attente : le patient n'est pas effacé */
  PP.ext.garder.push(function(p){ return reste(p) > 0 || attente(p).length > 0; });
  /* Pastilles sur le bonhomme */
  PP.ext.chips.push(function(p){
    if(!voitFactures() || !p.fac) return '';
    var r = reste(p);
    if(r > 0 && (p.fin || p.fac.imp)) return '<span class="chip d">Paiement manquant</span>';
    if(r > 0 && p.aSortir) return '<span class="chip d">Reste ' + esc(F(r)) + '</span>';
    return '';
  });
  /* Fenêtre du patient : résumé de la facture */
  PP.ext.corps.push(function(p){
    if(!voitFactures()) return '';
    var c = calc(p), e = etat(p);
    return '<div class="ca-mini"><b>Facture ' + esc(fac(p).no) + '</b><span>Total ' + F(c.total) + '</span><span>Versé ' + F(c.verse) + '</span><span class="pill" style="--c:' + e.c + '"><i></i>' + e.t + (c.reste ? ' : ' + F(Math.abs(c.reste)) : '') + '</span></div>';
  });
  PP.ext.acts.push(function(p){ return voitFactures() ? '<button class="btn" onclick="CA.facture(\'' + p.id + '\')">Facture et paiements</button>' : ''; });
  /* Accueil : le nom correspond à un compte ouvert */
  function normNom(n){ return I.norm(n).replace(/-/g, ' '); }
  PP.ext.apresCreer.push(function(p){
    var n = normNom(p.nom), L = patients().filter(function(x){ return x.id !== p.id && impaye(x) && normNom(x.nom) === n; });
    if(!L.length) return;
    var tot = L.reduce(function(a, x){ return a + reste(x); }, 0);
    setTimeout(function(){
      modal('Paiement manquant au même nom', '<p>Un compte ouvert existe au nom de <b>' + esc(p.nom) + '</b> : <b style="color:#b42318">' + F(tot) + '</b> à régler (' + L.map(function(x){ return 'n° ' + esc(x.num) + ' du ' + I.jourFr(x.jour); }).join(', ') + ').</p><p class="mute" style="font-size:13px">Vérifiez qu\'il s\'agit de la même personne et orientez-la vers la caisse.</p>',
        '<button class="btn pri" onclick="closeM()">Compris</button>');
    }, 300);
  });

  /* =========================================================
     FENÊTRE DE LA FACTURE
     ========================================================= */
  function optActes(){
    var t = tarifs(), c = I.cfg(), L = [];
    c.specs.forEach(function(s){ var v = prixCons(s); if(v > 0) L.push(['Consultation ' + s, v]); });
    (c.exLabo || []).concat(c.exImg || []).forEach(function(x){ var v = prixEx(x); if(v > 0) L.push(['Examen : ' + x, v]); });
    if(t.hospJour > 0) L.push(['Hospitalisation (par jour)', t.hospJour]);
    t.actes.forEach(function(a){ if(a.prix > 0) L.push([a.lib, a.prix]); });
    return L;
  }
  CA.facture = function(id){
    var p = ST.pts[id]; if(!p) return;
    if(!voitFactures()) return toast('La facture est réservée à la caisse, à l\'admission et au DAF.');
    var f = fac(p), c = calc(p), e = etat(p), can = peutEncaisser() && !c.annulee;
    var L = vals(f.l).sort(function(a, b){ return a.t - b.t; });
    var att = attente(p), attL = {}; att.forEach(function(d){ if(d.lid) attL[d.lid] = 1; });
    var lignes = L.map(function(l){
      var bt = '';
      if(estDAF() && !l.sup && !c.annulee) bt = attL[l._k] ? '<span class="mute" style="font-size:11px">demande en cours</span>' : '<button class="btn sm" onclick="CA.demander(\'' + id + '\',\'supprimer\',\'' + l._k + '\')">Supprimer…</button> <button class="btn sm" onclick="CA.demander(\'' + id + '\',\'reduire\',\'' + l._k + '\')">Réduire…</button>';
      return '<tr class="' + (l.sup ? 'ca-sup' : '') + '"><td>' + esc(l.lib) + (l.sup ? '<br><span class="mute" style="font-size:11px">Supprimé par le DG</span>' : '') + '</td><td style="text-align:right">' + l.q + '</td><td style="text-align:right">' + F(l.pu) + '</td><td style="text-align:right">' + (l.rem ? '− ' + F(l.rem) : '') + '</td><td style="text-align:right"><b>' + F(montantLigne(l)) + '</b></td>' + (estDAF() ? '<td style="white-space:nowrap">' + bt + '</td>' : '') + '</tr>';
    }).join('');
    var pays = vals(f.pay).sort(function(a, b){ return a.t - b.t; }).map(function(x){
      return '<tr><td>' + dateH(x.t) + '</td><td>' + (TYPES[x.type] || x.type) + '</td><td>' + esc(MODES[x.mode] || x.mode || '') + (x.ref ? '<br><span class="mute" style="font-size:11px">Réf. ' + esc(x.ref) + '</span>' : '') + '</td><td style="text-align:right"><b>' + F(x.m) + '</b></td><td>' + esc(x.par || '') + '</td></tr>';
    }).join('');
    var dems = vals(f.dem).sort(function(a, b){ return b.t - a.t; }).map(function(d){ return '<li>' + esc(DEM[d.type]) + (d.m ? ' (' + F(d.m) + ')' : '') + ' : <b>' + (d.etat === 'attente' ? 'en attente du DG' : d.etat === 'acceptee' ? 'acceptée' : 'refusée') + '</b> · ' + esc(d.motif) + (d.rep ? ' · DG : ' + esc(d.rep) : '') + '</li>'; }).join('');
    var corps = '<div class="pp-head"><div><b>' + esc(p.nom) + '</b><div class="mute">N° ' + esc(p.num) + ' · Facture ' + esc(f.no) + ' · ' + I.jourFr(p.jour) + (p.fin ? ' · sorti le ' + dateH(p.fin) : ' · ' + esc(I.nomSalle(p.sal))) + '</div>' +
      '<div style="margin-top:4px"><span class="pill" style="--c:' + e.c + '"><i></i>' + e.t + '</span>' + (f.imp ? ' <span class="pill" style="--c:#d63b3b"><i></i>Parti sans payer le ' + dateH(f.imp) + '</span>' : '') + '</div></div></div>' +
      I.blocContact(p) +
      '<div style="overflow-x:auto;margin-top:10px"><table class="pp-tl"><tr><th>Acte</th><th style="text-align:right">Qté</th><th style="text-align:right">Prix</th><th style="text-align:right">Réduction</th><th style="text-align:right">Montant</th>' + (estDAF() ? '<th></th>' : '') + '</tr>' + (lignes || '<tr><td colspan="6" class="mute">Aucun acte facturé pour l\'instant.</td></tr>') + '</table></div>' +
      '<div class="ca-tot"><span>Total des actes</span><b>' + F(c.brut) + '</b>' + (c.rem ? '<span>Réductions (accordées par le DG)</span><b>− ' + F(c.rem) + '</b>' : '') + (c.annulee ? '<span>Facture annulée par le DG</span><b>0 FCFA</b>' : '') +
      '<span>Total à payer</span><b>' + F(c.total) + '</b><span>Déjà versé' + (c.avances ? ' (dont avances ' + F(c.avances) + ')' : '') + '</span><b>' + F(c.verse) + '</b>' +
      (c.reste >= 0 ? '<span class="ca-r">Reste à payer</span><b class="ca-r">' + F(c.reste) + '</b>' : '<span class="ca-a">Avance disponible</span><b class="ca-a">' + F(-c.reste) + '</b>') + '</div>' +
      (pays ? '<div class="pp-h3" style="margin-top:12px">Paiements</div><div style="overflow-x:auto"><table class="pp-tl"><tr><th>Date</th><th>Type</th><th>Mode</th><th style="text-align:right">Montant</th><th>Par</th></tr>' + pays + '</table></div>' : '') +
      (dems ? '<div class="pp-h3" style="margin-top:12px">Demandes au directeur général</div><ul class="ca-dems">' + dems + '</ul>' : '');
    if(can){
      var dft = c.reste > 0 ? c.reste : '';
      corps += '<div class="ca-enc pp-cfg"><div class="pp-h3" style="margin:0">Encaisser</div><div class="ca-g3">' +
        '<label>Type<select id="ca_type"><option value="reglement">Paiement de la facture</option><option value="avance"' + (c.total === 0 ? ' selected' : '') + '>Avance (acompte)</option></select></label>' +
        '<label>Montant (FCFA)<input type="number" id="ca_m" min="1" step="1" value="' + dft + '"></label>' +
        '<label>Mode de paiement<select id="ca_mode">' + Object.keys(MODES).map(function(k){ return '<option value="' + k + '">' + MODES[k] + '</option>'; }).join('') + '</select></label></div>' +
        '<label>Référence (n° de transaction Mobile Money, de chèque, de prise en charge…)<input type="text" id="ca_ref" maxlength="40"></label>' +
        '<div class="pp-acts" style="margin-top:8px"><button class="btn pri" onclick="CA.encaisser(\'' + id + '\')">Enregistrer le paiement</button>' + (c.reste < 0 ? '<button class="btn" onclick="CA.rembourser(\'' + id + '\')">Rembourser l\'avance (' + F(-c.reste) + ')</button>' : '') + '</div></div>';
      var opts = optActes();
      corps += '<details class="ca-add"><summary>Ajouter un acte à la facture</summary><div class="pp-cfg">' +
        (opts.length ? '<label>Acte du tarif<select id="ca_tar" onchange="CA.choixTarif(this)"><option value="">Acte libre (écrire ci-dessous)</option>' + opts.map(function(o){ return '<option value="' + esc(o[1]) + '">' + esc(o[0]) + ' · ' + F(o[1]) + '</option>'; }).join('') + '</select></label>' : '') +
        '<div class="ca-g3"><label>Libellé<input type="text" id="ca_lib" maxlength="80"></label><label>Prix unitaire (FCFA)<input type="number" id="ca_pu" min="0" step="1"></label><label>Quantité<input type="number" id="ca_q" min="1" step="1" value="1"></label></div>' +
        '<p class="mute" style="font-size:12px">Une fois ajouté, un acte ne peut être supprimé ou réduit que par le directeur général, à la demande du DAF.</p><button class="btn" onclick="CA.ajouterActe(\'' + id + '\')">Ajouter l\'acte</button></div></details>';
    }
    if(estDAF() && !c.annulee){
      var dejaAnn = att.some(function(d){ return d.type === 'annuler'; }), dejaRed = att.some(function(d){ return d.type === 'reduire' && !d.lid; });
      corps += '<div class="ca-daf"><b>Demandes au directeur général</b><span class="mute" style="font-size:12px">Seul le DG peut annuler, supprimer ou réduire ; il décide sur votre demande motivée.</span><div class="pp-acts">' +
        (dejaAnn ? '<span class="mute">Annulation demandée</span>' : '<button class="btn dan" onclick="CA.demander(\'' + id + '\',\'annuler\')">Demander l\'annulation de la facture</button>') +
        (dejaRed ? '<span class="mute">Réduction demandée</span>' : '<button class="btn" onclick="CA.demander(\'' + id + '\',\'reduire\')">Demander une réduction du total</button>') + '</div></div>';
    }
    modal('Facture ' + esc(f.no), corps, '<button class="btn" onclick="CA.imprimer(\'' + id + '\')">Imprimer</button>' + (!p.fin ? '<button class="btn" onclick="PP.ouvrir(\'' + id + '\')">Parcours du patient</button>' : '') + '<button class="btn pri" onclick="closeM();CA.rafraichir()">Fermer</button>');
    var m = document.getElementById('modal'); if(m) m.classList.add('ca-modal');
  };
  CA.choixTarif = function(sel){
    var o = sel.options[sel.selectedIndex];
    document.getElementById('ca_pu').value = sel.value || '';
    document.getElementById('ca_lib').value = sel.value ? o.textContent.replace(/ · [^·]*$/, '') : '';
  };
  CA.ajouterActe = function(id){
    var p = ST.pts[id]; if(!p || !peutEncaisser()) return;
    var lib = String(document.getElementById('ca_lib').value || '').trim(), pu = ent(document.getElementById('ca_pu').value), q = Math.max(1, ent(document.getElementById('ca_q').value));
    if(!lib) return toast('Écrivez le libellé de l\'acte.');
    if(!(pu > 0)) return toast('Indiquez le prix de l\'acte.');
    ajouterLigne(p, lib, pu, q, 'manuel');
    I.ecrire(p); I.journal('Acte ajouté à la facture ' + fac(p).no + ' : ' + lib + ' (' + F(pu * q) + ')');
    toast('Acte ajouté.'); CA.facture(id);
  };
  CA.encaisser = function(id){
    var p = ST.pts[id]; if(!p || !peutEncaisser()) return;
    var c = calc(p); if(c.annulee) return toast('Facture annulée : aucun encaissement.');
    var type = document.getElementById('ca_type').value, m = ent(document.getElementById('ca_m').value), mode = document.getElementById('ca_mode').value, ref = String(document.getElementById('ca_ref').value || '').trim().slice(0, 40);
    if(!(m > 0)) return toast('Indiquez le montant versé.');
    if(m > 50000000) return toast('Montant trop élevé : vérifiez la saisie.');
    if(type === 'reglement' && m > Math.max(0, c.reste)) return toast(c.reste > 0 ? 'Le paiement dépasse le reste à payer (' + F(c.reste) + ') : choisissez « Avance » pour verser plus.' : 'Rien à payer : choisissez « Avance » pour un acompte.');
    if(mode !== 'esp' && mode !== 'assu' && !ref && (mode === 'airtel' || mode === 'moov' || mode === 'cheque')) return toast('Indiquez la référence (n° de transaction ou de chèque).');
    var f = fac(p), pid = I.uid();
    f.pay[pid] = {t:maintenant(), m:m, mode:mode, ref:ref, type:type, par:USER.nom};
    var r = reste(p);
    if(r <= 0 && (p.fin || f.imp)){ p.solde = maintenant(); if(f.imp) f.impSolde = p.solde; }
    I.ecrire(p);
    noter({type:type, m:m, mode:mode, ref:ref, no:f.no, num:p.num, op:pid});
    I.journal((TYPES[type] || 'Paiement') + ' de ' + F(m) + ' (' + MODES[mode] + ') sur la facture ' + f.no);
    toast((type === 'avance' ? 'Avance' : 'Paiement') + ' enregistré : ' + F(m) + (r > 0 ? '. Reste ' + F(r) + '.' : r < 0 ? '. Avance disponible ' + F(-r) + '.' : '. Facture soldée.'));
    CA.facture(id);
  };
  CA.rembourser = function(id){
    var p = ST.pts[id]; if(!p || !peutEncaisser()) return;
    var r = reste(p); if(r >= 0) return;
    var mode = (document.getElementById('ca_mode') || {}).value || 'esp', f = fac(p), pid = I.uid();
    f.pay[pid] = {t:maintenant(), m:r, mode:mode, ref:'', type:'rembours', par:USER.nom};
    I.ecrire(p);
    noter({type:'rembours', m:r, mode:mode, no:f.no, num:p.num, op:pid});
    I.journal('Avance remboursée : ' + F(-r) + ' (facture ' + f.no + ')');
    toast('Remboursement enregistré : ' + F(-r) + '.'); CA.facture(id);
  };

  /* ---------- demandes du DAF au directeur général ---------- */
  CA.demander = function(id, type, lid){
    var p = ST.pts[id]; if(!p || !estDAF()) return;
    var f = fac(p), l = lid ? f.l[lid] : null, c = calc(p);
    var quoi = type === 'annuler' ? 'Annuler toute la facture ' + f.no + ' (' + F(c.total) + ')' : type === 'supprimer' ? 'Supprimer l\'acte « ' + esc(l.lib) + ' » (' + F(montantLigne(l)) + ')' : l ? 'Réduire l\'acte « ' + esc(l.lib) + ' » (' + F(montantLigne(l)) + ')' : 'Réduire le total de la facture ' + f.no + ' (' + F(c.total) + ')';
    modal('Demande au directeur général', '<p><b>' + quoi + '</b></p><div class="pp-cfg">' + (type === 'reduire' ? '<label>Réduction demandée (FCFA)<input type="number" id="ca_dm" min="1" step="1"></label>' : '') +
      '<label>Motif (obligatoire)<textarea id="ca_dmo" maxlength="300" rows="3" placeholder="Erreur de facturation, indigence, geste commercial, prise en charge…"></textarea></label></div><p class="mute" style="font-size:12px">Le DG voit la demande dans sa page Caisse et décide. La décision est tracée.</p>',
      '<button class="btn" onclick="CA.facture(\'' + id + '\')">Retour</button><button class="btn pri" onclick="CA.demanderOk(\'' + id + '\',\'' + type + '\',\'' + (lid || '') + '\')">Envoyer au DG</button>');
  };
  CA.demanderOk = function(id, type, lid){
    var p = ST.pts[id]; if(!p || !estDAF()) return;
    var f = fac(p), motif = String((document.getElementById('ca_dmo') || {}).value || '').trim().slice(0, 300), m = 0;
    if(motif.length < 4) return toast('Écrivez le motif de la demande.');
    if(type === 'reduire'){
      m = ent((document.getElementById('ca_dm') || {}).value);
      var plafond = lid ? montantLigne(f.l[lid]) : calc(p).total;
      if(!(m > 0)) return toast('Indiquez le montant de la réduction.');
      if(m > plafond) return toast('La réduction dépasse le montant (' + F(plafond) + ').');
    }
    var did = I.uid();
    f.dem[did] = {type:type, lid:lid || '', m:m, motif:motif, par:USER.nom, t:maintenant(), etat:'attente'};
    I.ecrire(p);
    noter({type:'demande', dem:type, m:m, no:f.no, num:p.num, motif:motif});
    I.journal('Demande au DG (' + DEM[type] + ') pour la facture ' + f.no);
    toast('Demande envoyée au directeur général.'); CA.facture(id);
  };
  /* Décision du directeur général : seul le DG peut annuler, supprimer ou réduire */
  CA.decider = function(id, did, ok){
    if(!estDG()) return toast('Seul le directeur général décide.');
    var p = ST.pts[id], d = p && p.fac && p.fac.dem[did]; if(!d || d.etat !== 'attente') return;
    var rep = String((document.getElementById('ca_rep_' + did) || {}).value || '').trim().slice(0, 200), f = p.fac;
    if(!ok && !rep) return toast('Indiquez la raison du refus.');
    if(ok){
      if(d.type === 'annuler'){ f.annulee = maintenant(); f.annPar = USER.nom; }
      if(d.type === 'supprimer' && f.l[d.lid]){ f.l[d.lid].sup = maintenant(); f.l[d.lid].supPar = USER.nom; }
      if(d.type === 'reduire'){
        if(d.lid && f.l[d.lid]){ var l = f.l[d.lid]; l.rem = Math.min((+l.rem || 0) + d.m, (+l.pu || 0) * (+l.q || 1)); }
        else f.rem = (+f.rem || 0) + d.m;
      }
      if(reste(p) <= 0 && p.fin) p.solde = maintenant();
    }
    d.etat = ok ? 'acceptee' : 'refusee'; d.dg = USER.nom; d.dgT = maintenant(); d.rep = rep;
    I.ecrire(p);
    noter({type:'decision', dem:d.type, ok:ok, m:d.m, no:f.no, num:p.num, motif:d.motif, rep:rep});
    journalS('décision du DG sur la facture ' + f.no + ' : ' + DEM[d.type] + (ok ? ' acceptée' : ' refusée'));
    toast(ok ? 'Demande acceptée et appliquée.' : 'Demande refusée.');
    vCaisse();
  };

  /* ---------- impression (facture ou reçu) ---------- */
  CA.imprimer = function(id){
    var p = ST.pts[id]; if(!p) return;
    var f = fac(p), c = calc(p), et = (S.etab || {}), hop = (S.settings && S.settings.hopital) || et.nom || '';
    var lg = vals(f.l).filter(function(l){ return !l.sup; }).map(function(l){ return '<tr><td>' + esc(l.lib) + '</td><td class="n">' + l.q + '</td><td class="n">' + F(l.pu) + '</td><td class="n">' + (l.rem ? '− ' + F(l.rem) : '') + '</td><td class="n">' + F(montantLigne(l)) + '</td></tr>'; }).join('');
    var py = vals(f.pay).sort(function(a, b){ return a.t - b.t; }).map(function(x){ return '<tr><td>' + dateH(x.t) + '</td><td>' + (TYPES[x.type] || '') + '</td><td>' + esc(MODES[x.mode] || '') + (x.ref ? ' (' + esc(x.ref) + ')' : '') + '</td><td class="n">' + F(x.m) + '</td></tr>'; }).join('');
    var html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Facture ' + esc(f.no) + '</title><style>body{font:13px Arial,sans-serif;color:#14283a;margin:28px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border-bottom:1px solid #ccd;padding:6px;text-align:left}.n{text-align:right}.tot{margin-top:12px;margin-left:auto;width:320px}.tot td{border:0}.r{color:#b42318;font-weight:bold}.mute{color:#5c6f7a;font-size:11px}</style></head><body>' +
      '<h1>' + esc(hop) + '</h1><div class="mute">' + esc(et.adresse || et.ville || '') + '</div><h2 style="font-size:16px">Facture ' + esc(f.no) + (c.annulee ? ' (ANNULÉE)' : '') + '</h2>' +
      '<div>Patient : <b>' + esc(p.nom) + '</b> · N° ' + esc(p.num) + ' · ' + I.jourFr(p.jour) + '</div><table><tr><th>Acte</th><th class="n">Qté</th><th class="n">Prix</th><th class="n">Réduction</th><th class="n">Montant</th></tr>' + (lg || '<tr><td colspan="5">Aucun acte</td></tr>') + '</table>' +
      '<table class="tot"><tr><td>Total à payer</td><td class="n"><b>' + F(c.total) + '</b></td></tr><tr><td>Versé</td><td class="n">' + F(c.verse) + '</td></tr><tr><td>' + (c.reste >= 0 ? 'Reste à payer' : 'Avance disponible') + '</td><td class="n ' + (c.reste > 0 ? 'r' : '') + '">' + F(Math.abs(c.reste)) + '</td></tr></table>' +
      (py ? '<h3 style="font-size:14px">Paiements</h3><table><tr><th>Date</th><th>Type</th><th>Mode</th><th class="n">Montant</th></tr>' + py + '</table>' : '') +
      '<p class="mute" style="margin-top:24px">Édité le ' + dateH(maintenant()) + ' par ' + esc(USER.nom) + ' · VIGIE</p></body></html>';
    var w = null; try{ w = window.open('', '_blank'); }catch(e){}
    if(!w) return toast('Autorisez les fenêtres pour imprimer la facture.');
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(function(){ try{ w.focus(); w.print(); }catch(e){} }, 300);
  };

  /* =========================================================
     PAGE « CAISSE »
     ========================================================= */
  var VC = {vue:'jour', q:'', mois:''};
  function onglets(){
    var L;
    if(estDG()) L = [['dg', 'Demandes du DAF'], ['journal', 'Journal de caisse']];
    else {
      var nImp = patients().filter(impaye).length, nAtt = patients().reduce(function(a, p){ return a + attente(p).length; }, 0);
      L = [['jour', 'Patients du jour'], ['impayes', 'Paiements manquants' + (nImp ? ' (' + nImp + ')' : '')], ['journal', 'Journal de caisse']];
      if(estDAF()) L.push(['demandes', 'Demandes au DG' + (nAtt ? ' (' + nAtt + ')' : '')]);
      if(peutTarifs()) L.push(['tarifs', 'Tarifs']);
    }
    if(!L.some(function(x){ return x[0] === VC.vue; })) VC.vue = L[0][0];
    return '<div class="pp-tabs">' + L.map(function(x){ return '<button class="' + (VC.vue === x[0] ? 'on' : '') + '" onclick="CA.vue(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  CA.vue = function(v){ VC.vue = v; vCaisse(); };
  function kpis(){
    var j = I.jourDe(maintenant()), enc = 0, av = 0, ouv = 0, aRec = 0, nAtt = 0;
    patients().forEach(function(p){
      if(!p.fac) return;
      vals(p.fac.pay).forEach(function(x){ if(I.jourDe(x.t) === j){ enc += +x.m || 0; if(x.type === 'avance') av += +x.m || 0; } });
      var r = reste(p); if(r > 0){ aRec += r; if(p.fin) ouv++; }
      nAtt += attente(p).length;
    });
    return '<div class="pp-kpis"><div class="pp-kpi"><b>' + F(enc) + '</b><span>Encaissé aujourd\'hui</span></div><div class="pp-kpi"><b>' + F(av) + '</b><span>dont avances</span></div>' +
      '<div class="pp-kpi"><b style="color:' + (aRec ? '#c0392b' : 'var(--navy)') + '">' + F(aRec) + '</b><span>Reste à recouvrer</span></div><div class="pp-kpi"><b style="color:' + (ouv ? '#c0392b' : 'var(--navy)') + '">' + ouv + '</b><span>Comptes ouverts (paiement manquant)</span></div>' +
      '<div class="pp-kpi"><b>' + nAtt + '</b><span>Demandes en attente du DG</span></div></div>';
  }
  function vCaisse(){
    var v = document.getElementById('view'); if(!v || VIEW !== 'caisse') return;
    I.preparer();
    var but = estDG() ? "décider des demandes du DAF : annuler une facture, supprimer un acte, réduire un montant. Vous seul pouvez le faire, et seulement sur demande motivée du DAF. Les patients n'apparaissent que par leur numéro."
      : "encaisser les paiements et les avances des patients, suivre les restes à payer et les comptes ouverts (patients partis sans payer), et tenir le journal de caisse.";
    var act = estDG() ? 'accepter ou refuser chaque demande, consulter le journal de caisse du mois.'
      : 'cliquer sur un patient pour ouvrir sa facture, encaisser (paiement ou avance, mode de paiement), appeler l\'ayant droit d\'un compte ouvert' + (estDAF() ? ', demander au DG une annulation ou une réduction' : '') + '.';
    v.innerHTML = intro(but, act) + kpis() + onglets() + '<div id="ca_corps"></div>';
    var c = document.getElementById('ca_corps');
    ({jour:vJour, impayes:vImpayes, journal:vJournal, demandes:vDemandes, tarifs:vTarifs, dg:vDG})[VC.vue](c);
  }
  CA.rafraichir = function(){ if(USER && VIEW === 'caisse' && !document.getElementById('modal') && VC.vue !== 'tarifs' && VC.vue !== 'journal'){ var a = document.activeElement; if(a && a.id === 'ca_q') return; vCaisse(); } };
  PP.ext.recu.push(function(){ CA.rafraichir(); });
  function ligneP(p, opts){
    var c = calc(p), e = etat(p);
    return '<tr class="ca-row' + (impaye(p) ? ' ca-rouge' : '') + '" onclick="CA.facture(\'' + p.id + '\')"><td><b>' + esc(p.nom) + '</b><br><span class="mute" style="font-size:12px">N° ' + esc(p.num) + ' · ' + esc((p.fac && p.fac.no) || 'F-' + p.num) + '</span></td>' +
      '<td>' + (p.fin ? 'Sorti ' + (I.jourDe(p.fin) === I.jourDe(maintenant()) ? 'à ' + I.heure(p.fin) : 'le ' + dateH(p.fin)) : esc(I.nomSalle(p.sal))) + '</td>' +
      (opts && opts.contact ? '<td>' + (p.ad && (p.ad.tel || p.ad.nom) ? esc(p.ad.nom || '') + (p.ad.lien ? ' (' + esc(p.ad.lien) + ')' : '') + '<br>' + I.lienTel(p.ad.tel) : '<span class="pp-manque">aucun ayant droit</span>') + (p.tel ? '<br><span class="mute" style="font-size:12px">Patient : ' + I.lienTel(p.tel) + '</span>' : '') + '</td>' : '') +
      '<td style="text-align:right">' + F(c.total) + '</td><td style="text-align:right">' + F(c.verse) + '</td><td style="text-align:right"><b style="color:' + (c.reste > 0 ? '#c0392b' : 'inherit') + '">' + F(Math.max(0, c.reste)) + '</b></td>' +
      '<td><span class="pill" style="--c:' + e.c + '"><i></i>' + e.t + '</span></td></tr>';
  }
  function filtre(L){
    var q = normNom(VC.q || '');
    return !q ? L : L.filter(function(p){ return normNom(p.nom).indexOf(q) > -1 || String(p.num).indexOf(VC.q.trim()) > -1 || String(p.n) === VC.q.trim(); });
  }
  CA.chercher = function(v){ VC.q = v; var b = document.getElementById('ca_tab'); if(b) b.innerHTML = tableJour(); };
  function tableJour(){
    var j = I.jourDe(maintenant());
    var L = filtre(patients().filter(function(p){ return !p.fin || I.jourDe(p.fin) === j || p.jour === j; })).sort(function(a, b){ return (b.cree || 0) - (a.cree || 0); });
    return L.length ? '<table><tr><th>Patient</th><th>Où</th><th style="text-align:right">Total</th><th style="text-align:right">Versé</th><th style="text-align:right">Reste</th><th>État</th></tr>' + L.map(function(p){ return ligneP(p); }).join('') + '</table>' : '<p class="mute">Aucun patient' + (VC.q ? ' pour cette recherche' : ' aujourd\'hui') + '.</p>';
  }
  function vJour(c){
    c.innerHTML = '<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:8px"><input class="search" placeholder="Rechercher un patient (nom ou numéro)" id="ca_q" value="' + esc(VC.q) + '" oninput="CA.chercher(this.value)"><span class="mute" style="font-size:12px">Cliquez sur un patient pour ouvrir sa facture.</span></div><div style="overflow-x:auto" id="ca_tab">' + tableJour() + '</div></div>';
  }
  function vImpayes(c){
    var L = patients().filter(impaye).sort(function(a, b){ return a.fin - b.fin; }), tot = L.reduce(function(a, p){ return a + reste(p); }, 0);
    c.innerHTML = '<div class="card"><h2 style="margin-top:0;font-size:16px">Comptes ouverts : paiement manquant' + (L.length ? ' · <span style="color:#c0392b">' + F(tot) + '</span>' : '') + '</h2>' +
      (L.length ? '<p class="mute" style="font-size:13px;margin-top:0">Ces patients sont partis sans régler. Leur compte reste ouvert (en rouge) jusqu\'au paiement. Appelez l\'ayant droit si besoin.</p><div style="overflow-x:auto"><table><tr><th>Patient</th><th>Sortie</th><th>Ayant droit</th><th style="text-align:right">Total</th><th style="text-align:right">Versé</th><th style="text-align:right">Reste</th><th>État</th></tr>' + L.map(function(p){ return ligneP(p, {contact:true}); }).join('') + '</table></div>'
        : '<p class="mute">Aucun paiement manquant.</p>') + '</div>';
  }
  async function vJournal(c){
    var m = VC.mois || moisDe(maintenant());
    c.innerHTML = '<div class="card"><p class="mute">Chargement du journal…</p></div>';
    var ops = vals(await lireMois(m)).sort(function(a, b){ return b.t - a.t; });
    if(VIEW !== 'caisse' || VC.vue !== 'journal') return;
    var enc = ops.filter(function(o){ return TYPES[o.type]; }), parMode = {}, parJour = {}, tot = 0;
    enc.forEach(function(o){ parMode[o.mode] = (parMode[o.mode] || 0) + (+o.m || 0); tot += +o.m || 0; var j = I.jourDe(o.t); parJour[j] = (parJour[j] || 0) + (+o.m || 0); });
    var mois = []; for(var i = 0; i < 12; i++){ var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); mois.push(moisDe(d.getTime())); }
    var lib = function(o){
      if(TYPES[o.type]) return TYPES[o.type] + (o.mode ? ' · ' + (MODES[o.mode] || o.mode) : '') + (o.ref ? ' · réf. ' + esc(o.ref) : '');
      if(o.type === 'impaye') return '<span style="color:#c0392b">Parti sans payer</span>';
      if(o.type === 'demande') return 'Demande du DAF : ' + esc(DEM[o.dem] || o.dem) + ' · ' + esc(o.motif || '');
      if(o.type === 'decision') return 'Décision du DG : ' + esc(DEM[o.dem] || o.dem) + (o.ok ? ' <b style="color:#1f9d55">acceptée</b>' : ' <b style="color:#c0392b">refusée</b>') + (o.rep ? ' · ' + esc(o.rep) : '');
      return esc(o.type);
    };
    c.innerHTML = '<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:center"><label class="mute">Mois <select id="ca_mois" onchange="CA.mois(this.value)">' + mois.map(function(x){ return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + x.split('-').reverse().join('/') + '</option>'; }).join('') + '</select></label><span style="flex:1"></span><button class="btn" onclick="CA.exporter()">Exporter (CSV)</button></div>' +
      '<div class="pp-kpis" style="margin-top:12px"><div class="pp-kpi"><b>' + F(tot) + '</b><span>Total encaissé du mois (remboursements déduits)</span></div>' + Object.keys(parMode).map(function(k){ return '<div class="pp-kpi"><b>' + F(parMode[k]) + '</b><span>' + esc(MODES[k] || k) + '</span></div>'; }).join('') + '</div>' +
      (ops.length ? '<div style="overflow-x:auto"><table><tr><th>Date</th><th>Facture</th><th>N° patient</th><th>Opération</th><th style="text-align:right">Montant</th><th>Par</th></tr>' + ops.map(function(o){ return '<tr><td>' + dateH(o.t) + '</td><td>' + esc(o.no || '') + '</td><td>' + esc(o.num || '') + '</td><td>' + lib(o) + '</td><td style="text-align:right">' + (o.m ? F(o.m) : '') + '</td><td>' + esc(o.par || '') + '</td></tr>'; }).join('') + '</table></div>' : '<p class="mute">Aucune opération ce mois-ci.</p>') +
      '<p class="mute" style="font-size:12px">Le journal ne contient aucun nom : seulement les numéros de facture et de patient.</p></div>';
  }
  CA.mois = function(m){ VC.mois = m; vCaisse(); };
  CA.exporter = function(){
    var m = VC.mois || moisDe(maintenant()), ops = vals(LED[m] || {}).sort(function(a, b){ return a.t - b.t; });
    var q = function(x){ x = String(x == null ? '' : x); if(/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
    var lignes = [['Date', 'Heure', 'Facture', 'N° patient', 'Opération', 'Mode', 'Référence', 'Montant (FCFA)', 'Par'].map(q).join(';')].concat(ops.map(function(o){
      return [I.jourFr(I.jourDe(o.t)), I.heure(o.t), o.no, o.num, TYPES[o.type] || ({impaye:'Parti sans payer', demande:'Demande du DAF : ' + (DEM[o.dem] || ''), decision:'Décision du DG : ' + (DEM[o.dem] || '') + (o.ok ? ' acceptée' : ' refusée')})[o.type] || o.type, MODES[o.mode] || '', o.ref || '', o.m || '', o.par].map(q).join(';');
    }));
    var b = new Blob(['\ufeff' + lignes.join('\r\n')], {type:'text/csv;charset=utf-8'}), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'journal-caisse-' + m + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  function listeDemandes(){
    var L = [];
    patients().forEach(function(p){ vals((p.fac || {}).dem).forEach(function(d){ L.push({p:p, d:d}); }); });
    return L.sort(function(a, b){ return (a.d.etat === 'attente' ? 0 : 1) - (b.d.etat === 'attente' ? 0 : 1) || b.d.t - a.d.t; });
  }
  function libDem(x){
    var f = x.p.fac, l = x.d.lid ? f.l[x.d.lid] : null;
    return DEM[x.d.type] + (l ? ' : « ' + esc(l.lib) + ' » (' + F(montantLigne(l)) + ')' : x.d.type !== 'supprimer' ? ' (total ' + F(calc(x.p).total) + ')' : '') + (x.d.m ? ' · réduction de <b>' + F(x.d.m) + '</b>' : '');
  }
  function vDemandes(c){
    var L = listeDemandes();
    c.innerHTML = '<div class="card"><h2 style="margin-top:0;font-size:16px">Vos demandes au directeur général</h2><p class="mute" style="font-size:13px;margin-top:0">Pour faire une demande : ouvrez la facture du patient (onglet « Patients du jour » ou « Paiements manquants »).</p>' +
      (L.length ? '<div style="overflow-x:auto"><table><tr><th>Date</th><th>Facture</th><th>Demande</th><th>Motif</th><th>Décision</th></tr>' + L.map(function(x){
        return '<tr class="ca-row" onclick="CA.facture(\'' + x.p.id + '\')"><td>' + dateH(x.d.t) + '</td><td>' + esc(x.p.fac.no) + '<br><span class="mute" style="font-size:12px">' + esc(x.p.nom) + '</span></td><td>' + libDem(x) + '</td><td>' + esc(x.d.motif) + '</td><td>' + (x.d.etat === 'attente' ? '<span class="pill" style="--c:#f08c1a"><i></i>En attente</span>' : (x.d.etat === 'acceptee' ? '<span class="pill" style="--c:#1f9d55"><i></i>Acceptée</span>' : '<span class="pill" style="--c:#d63b3b"><i></i>Refusée</span>') + '<br><span class="mute" style="font-size:12px">' + esc(x.d.dg || '') + (x.d.rep ? ' : ' + esc(x.d.rep) : '') + '</span>') + '</td></tr>';
      }).join('') + '</table></div>' : '<p class="mute">Aucune demande.</p>') + '</div>';
  }
  function vDG(c){
    var L = listeDemandes(), att = L.filter(function(x){ return x.d.etat === 'attente'; }), faites = L.filter(function(x){ return x.d.etat !== 'attente'; });
    c.innerHTML = '<div class="card"><h2 style="margin-top:0;font-size:16px">Demandes en attente de votre décision (' + att.length + ')</h2>' +
      (att.length ? att.map(function(x){
        var f = x.p.fac, cc = calc(x.p);
        return '<div class="ca-dg"><div><b>' + libDem(x) + '</b><div class="mute" style="font-size:12px">Facture ' + esc(f.no) + ' · patient n° ' + esc(x.p.num) + ' · total ' + F(cc.total) + ', versé ' + F(cc.verse) + ' · demandé par ' + esc(x.d.par) + ' le ' + dateH(x.d.t) + '</div><div style="margin-top:4px">Motif : ' + esc(x.d.motif) + '</div></div>' +
          '<div class="ca-dgact"><input type="text" id="ca_rep_' + x.d._k + '" maxlength="200" placeholder="Commentaire (obligatoire pour refuser)"><button class="btn pri" onclick="CA.decider(\'' + x.p.id + '\',\'' + x.d._k + '\',true)">Accepter</button><button class="btn dan" onclick="CA.decider(\'' + x.p.id + '\',\'' + x.d._k + '\',false)">Refuser</button></div></div>';
      }).join('') : '<p class="mute">Aucune demande en attente.</p>') + '</div>' +
      (faites.length ? '<div class="card" style="margin-top:12px"><h2 style="margin-top:0;font-size:16px">Décisions récentes</h2><div style="overflow-x:auto"><table><tr><th>Date</th><th>Facture</th><th>Demande</th><th>Décision</th></tr>' + faites.slice(0, 40).map(function(x){ return '<tr><td>' + dateH(x.d.dgT || x.d.t) + '</td><td>' + esc(x.p.fac.no) + '</td><td>' + libDem(x) + '<br><span class="mute" style="font-size:12px">' + esc(x.d.motif) + '</span></td><td>' + (x.d.etat === 'acceptee' ? 'Acceptée' : 'Refusée') + (x.d.rep ? '<br><span class="mute" style="font-size:12px">' + esc(x.d.rep) + '</span>' : '') + '</td></tr>'; }).join('') + '</table></div></div>' : '');
  }
  function vTarifs(c){
    var t = tarifs(), cf = I.cfg(), ex = (cf.labo ? cf.exLabo : []).concat(cf.img ? cf.exImg : []);
    var inp = function(id, v){ return '<input type="number" min="0" step="1" class="ca-px" data-k="' + esc(id) + '" value="' + (v > 0 ? v : '') + '" placeholder="0">'; };
    c.innerHTML = '<div class="card pp-cfg ca-tarifs"><h2 style="margin-top:0;font-size:16px">Tarifs (FCFA)</h2><p class="mute" style="font-size:13px;margin-top:0">Les actes sont ajoutés automatiquement à la facture quand le patient passe en consultation, aux examens ou quitte l\'hospitalisation. Laisser vide : rien n\'est facturé automatiquement.</p>' +
      '<div class="ca-g2"><div><div class="pp-h3">Consultations</div><label>Prix par défaut' + inp('consDef', t.consDef) + '</label>' + cf.specs.map(function(s){ return '<label>' + esc(s) + inp('cons:' + s, t.cons[s]) + '</label>'; }).join('') +
      '<div class="pp-h3" style="margin-top:12px">Hospitalisation</div><label>Prix par jour' + inp('hospJour', t.hospJour) + '</label></div>' +
      '<div><div class="pp-h3">Examens</div>' + (ex.length ? ex.map(function(x){ return '<label>' + esc(x) + inp('ex:' + x, t.ex[x]) + '</label>'; }).join('') : '<p class="mute">Aucun examen sur place.</p>') + '</div></div>' +
      '<div class="pp-h3" style="margin-top:12px">Autres actes (pansement, injection, certificat, carnet…)</div><textarea id="ca_actes" rows="5" placeholder="Une ligne par acte : libellé ; prix&#10;Pansement simple ; 2000&#10;Certificat médical ; 5000">' + esc(t.actes.map(function(a){ return a.lib + ' ; ' + a.prix; }).join('\n')) + '</textarea>' +
      '<p class="mute" style="font-size:12px">Les prix des médicaments et des consommables se gèrent dans le menu Stock.</p><button class="btn pri" onclick="CA.enregTarifs()">Enregistrer les tarifs</button></div>';
  }
  CA.enregTarifs = function(){
    if(!peutTarifs()) return;
    var t = tarifs(), n = {cons:{}, consDef:0, ex:{}, hospJour:0, actes:[]};
    document.querySelectorAll('.ca-px').forEach(function(e){
      var k = e.dataset.k, v = ent(e.value);
      if(k === 'consDef') n.consDef = v; else if(k === 'hospJour') n.hospJour = v;
      else if(k.indexOf('cons:') === 0){ if(v) n.cons[k.slice(5)] = v; }
      else if(k.indexOf('ex:') === 0){ if(v) n.ex[k.slice(3)] = v; }
    });
    var err = '';
    String(document.getElementById('ca_actes').value || '').split('\n').forEach(function(l, i){
      l = l.trim(); if(!l) return;
      var m = l.match(/^(.+?)\s*[;:]\s*([\d\s.,]+)$/);
      if(!m){ err = err || 'Ligne ' + (i + 1) + ' : écrivez « libellé ; prix ».'; return; }
      n.actes.push({lib:m[1].trim().slice(0, 80), prix:ent(m[2])});
    });
    if(err) return toast(err);
    Object.keys(t.ex).forEach(function(k){ if(!(k in n.ex) && !document.querySelector('.ca-px[data-k="ex:' + CSS.escape(k) + '"]')) n.ex[k] = t.ex[k]; });
    S.tarifs = n; journalS('tarifs mis à jour'); save(); toast('Tarifs enregistrés.'); vCaisse();
  };

  /* ---------- branchement dans l'application ---------- */
  var renderCA0 = window.render;
  window.render = function(){
    if(USER && VIEW === 'caisse'){
      if(!ROLES[USER.role] || ROLES[USER.role].menu.indexOf('caisse') < 0){ VIEW = ROLES[USER.role].menu[0]; return renderCA0.apply(this, arguments); }
      VIEW = 'dash';
      try{ renderCA0(); }catch(e){} finally { VIEW = 'caisse'; }
      try{ nav(); }catch(e){}
      var t = document.getElementById('title'); if(t && t.firstChild) t.firstChild.textContent = estDG() ? 'Caisse : décisions du directeur' : 'Caisse';
      var bk = document.getElementById('back'); if(bk) bk.style.display = HIST.length ? '' : 'none';
      vCaisse();
      return;
    }
    return renderCA0.apply(this, arguments);
  };
  /* Aide des postes Caisse et DAF */
  var aideCA0 = window.aide;
  window.aide = function(){
    var r = aideCA0.apply(this, arguments);
    try{
      if(!USER || ['caisse', 'daf', 'admission', 'dg'].indexOf(USER.role) < 0) return r;
      var bd = document.querySelector('#modal .bd'); if(!bd) return r;
      var g = [];
      if(peutEncaisser()) g.push({t:'Encaisser, faire une avance', e:['Menu « Caisse » : cliquez sur le patient pour ouvrir sa facture.', 'Les actes s\'ajoutent selon les tarifs (consultation, examens, hospitalisation, médicaments délivrés) ; « Ajouter un acte » pour le reste.', 'Type « Avance » : le patient verse un acompte, même avant les actes. « Paiement » : il règle la facture.', 'Choisissez le mode (espèces, Airtel Money, Moov Money, carte…) et notez la référence de la transaction.']});
      if(peutEncaisser()) g.push({t:'Reste à payer, paiement manquant', e:['À la sortie, VIGIE affiche le reste à payer.', '« Part sans payer » : le compte reste ouvert, en rouge, dans l\'onglet « Paiements manquants ».', 'Appelez l\'ayant droit (numéro cliquable) ; dès le paiement, le compte se ferme.']});
      if(estDAF()) g.push({t:'Annuler, supprimer, réduire : demande au DG', e:['Ouvrez la facture, puis « Demander l\'annulation », « Supprimer… » ou « Réduire… ».', 'Écrivez le motif : la demande part chez le directeur général.', 'Onglet « Demandes au DG » : suivez la décision.']});
      if(estDG()) g.push({t:'Décider des demandes du DAF', e:['Menu « Caisse » : les demandes en attente s\'affichent avec leur motif.', '« Accepter » applique tout de suite l\'annulation, la suppression ou la réduction ; « Refuser » demande un commentaire.', 'Vous seul pouvez le faire, et seulement sur demande du DAF.']});
      bd.insertAdjacentHTML('beforeend', g.map(function(s){ return '<details class="vg-det"><summary>' + s.t + '</summary><ol>' + s.e.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ol></details>'; }).join(''));
    }catch(e){}
    return r;
  };
  /* Session rouverte sur la page Caisse après actualisation */
  try{
    var ses = JSON.parse(sessionStorage.getItem('vigie.session') || 'null');
    if(USER && ROLES[USER.role] && (VIEW === 'caisse' || (ses && ses.vue === 'caisse')) && ROLES[USER.role].menu.indexOf('caisse') > -1){ VIEW = 'caisse'; render(); }
  }catch(e){}
})();
