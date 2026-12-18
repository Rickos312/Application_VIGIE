(function(){   // AJOUTE 1.0 : module isolé (une seule variable globale : window.SK)
  'use strict';
  /* =========================================================
     VIGIE 1.0 (18/12/2026) – GESTION DES STOCKS ET COMMANDES
     ERGI SYSTEMS NUMERIC
     1. PHARMACIE (menu « Gestion de stock ») : médicaments (principes actifs), produits
        réactifs, consommables ; prix d'achat et tarif ; stock par lot avec DATE DE
        PÉREMPTION ; alertes (rupture, sous le seuil, périmé, bientôt périmé) ;
        ANOMALIES (casse, écart d'inventaire, produit défectueux, vol…) ; consommation
        par jour, mois et année ; coût d'achat ; médicaments restant à payer (caisse).
     2. LABORATOIRE (menu « Réactifs et consommables ») : produits actifs (réactifs) et
        consommables, liste des tarifs et du stock, péremptions ; chaque réactif utilisé
        pour un examen est DÉCOMPTÉ DU STOCK (saisie des résultats). L'imagerie a la même page.
     3. COMMANDES DE RÉAPPROVISIONNEMENT : la pharmacie ou le laboratoire prépare la
        commande → la DAF (ou la facturation) l'examine et la transmet → le DG valide ou
        refuse → le service réceptionne (lots et péremptions) : le stock augmente.
        Bon de commande imprimable ; message automatique à chaque étape.
     4. DAF ET DG (menu « Stocks et commandes ») : valeur des stocks, alertes,
        consommations et achats du mois, anomalies, commandes à traiter.
     DONNÉES : S.stock = {arts:[], lots:[], mvts:[], cmds:[], anoms:[]} (éléments à identifiant
     unique : deux postes qui travaillent en même temps ne s'écrasent pas). La quantité d'un lot
     est la somme de ses mouvements (entrées +, sorties −).
     ========================================================= */
  var VERSION = '1.0';
  if(!window.PP || !PP.I || !window.EN) return;   // parcours patient et enrôlement nécessaires
  var I = PP.I;
  var SK = window.SK = {version:VERSION};
  var DEPS = {pharma:'Pharmacie', labo:'Laboratoire', img:'Imagerie'};
  var CATS = {
    pharma:{med:'Médicaments (principes actifs)', reactif:'Produits réactifs', conso:'Consommables'},
    labo:{reactif:'Produits actifs (réactifs)', conso:'Consommables'},
    img:{reactif:'Produits actifs (contraste…)', conso:'Consommables'}
  };
  var SORTIES = {conso:'Consommation du service', patient:'Délivré au patient', examen:'Utilisé pour un examen', retour:'Retour au fournisseur', autre:'Autre motif'};
  var ANOMS = {casse:'Casse ou détérioration', ecart:'Écart d\'inventaire', defaut:'Produit défectueux ou non conforme', vol:'Vol ou disparition', rupture:'Rupture constatée', autre:'Autre anomalie'};
  var ETATS = {daf:'À examiner par la DAF', dg:'À valider par le DG', validee:'Validée par le DG', refusee:'Refusée', recue:'Reçue'};
  var ALERTE_J = 90;   // péremption : alerte 90 jours avant
  var ST = {tab:'liste', q:'', dep:''};

  /* ---------------------------------------------------------------- outils */
  function F(n){ return EN.F(Math.round(n || 0)); }
  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function maint(){ return Date.now(); }
  function role(){ return USER ? USER.role : ''; }
  function compte(login){ return (S.comptes || []).find(function(c){ return c.login === login; }); }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Stock : ' + t + ', par ' + (USER ? USER.nom : '')}); }
  function comptesRole(f){ return (S.comptes || []).filter(function(c){ return c.actif !== false && f(c); }).map(function(c){ return c.login; }); }
  function msg(logins, txt){ logins = (logins || []).filter(function(l){ return l && (!USER || l !== USER.login); }); try{ if(window.VG && VG.envoyerAuto && logins.length) VG.envoyerAuto(logins, txt, 'normal'); }catch(e){} }
  function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : 0; }
  function ent(v){ return Math.max(0, Math.round(num(v))); }
  function val(id){ var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
  function jour(t){ var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dateFr(j){ return j ? j.split('-').reverse().join('/') : ''; }
  function joursAvant(per){ if(!per) return Infinity; return Math.floor((new Date(per + 'T23:59:59') - new Date()) / 864e5); }
  function DB(){
    var s = S.stock = S.stock || {};
    ['arts', 'lots', 'mvts', 'cmds', 'anoms'].forEach(function(k){ if(!Array.isArray(s[k])) s[k] = []; });
    return s;
  }
  SK.DB = DB;

  /* ---------------------------------------------------------------- droits (SÉCURITÉ) */
  function monDep(){   // service de stock du compte connecté
    var r = role(); if(r === 'pharma') return 'pharma';
    if(r === 'examen'){ var c = compte(USER.login) || {}; return (c.ex || 'labo') === 'img' ? 'img' : 'labo'; }
    return '';
  }
  function estPilote(){ return ['daf', 'dg', 'facturation'].indexOf(role()) > -1; }   // DAF, DG, facturation : vue d'ensemble
  function peutGerer(dep){ return !!dep && monDep() === dep; }   // seul le service gère ses articles et ses mouvements
  SK.monDep = monDep;

  /* ---------------------------------------------------------------- calculs */
  function art(id){ return DB().arts.find(function(a){ return a.id === id; }); }
  function lot(id){ return DB().lots.find(function(l){ return l.id === id; }); }
  function qteLot(lid){ return DB().mvts.reduce(function(a, m){ return a + (m.lot === lid ? m.q : 0); }, 0); }
  function lotsDe(aid){ return DB().lots.filter(function(l){ return l.art === aid; }).map(function(l){ return Object.assign({q:qteLot(l.id)}, l); }).filter(function(l){ return l.q > 0; }).sort(function(a, b){ return (a.per || '9999') < (b.per || '9999') ? -1 : 1; }); }
  function qteArt(aid){ return DB().mvts.reduce(function(a, m){ return a + (m.art === aid ? m.q : 0); }, 0); }
  function artsDe(dep){ return DB().arts.filter(function(a){ return a.dep === dep && a.actif !== false; }).sort(function(a, b){ return a.cat < b.cat ? -1 : a.cat > b.cat ? 1 : a.nom.localeCompare(b.nom); }); }
  function alerte(a){   // état d'un article
    var q = qteArt(a.id), L = lotsDe(a.id), per = L.filter(function(l){ return joursAvant(l.per) < 0; }), proche = L.filter(function(l){ var j = joursAvant(l.per); return j >= 0 && j <= ALERTE_J; });
    return {q:q, rupture:q <= 0, bas:q > 0 && q <= (+a.seuil || 0), perimes:per, proches:proche, prochaine:L.length ? L[0].per : ''};
  }
  SK.qteArt = qteArt; SK.alerte = alerte;
  function periode(t, p){ var d = new Date(t), n = new Date(); if(p === 'j') return d.toDateString() === n.toDateString(); if(p === 'm') return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth(); return d.getFullYear() === n.getFullYear(); }
  function conso(dep, p){   // sorties (hors anomalies) d'une période, par article : quantité, coût d'achat, valeur au tarif
    var m = {};
    DB().mvts.forEach(function(x){
      if(x.q >= 0 || x.dep !== dep || x.type !== 'sortie' || !periode(x.t, p)) return;
      var a = art(x.art); if(!a) return;
      var o = m[a.id] = m[a.id] || {a:a, q:0, pa:0, pv:0}; o.q += -x.q; o.pa += -x.q * (+a.pa || 0); o.pv += -x.q * (+a.pv || 0);
    });
    return Object.keys(m).map(function(k){ return m[k]; }).sort(function(a, b){ return b.q - a.q; });
  }
  // MODIFIE 1.0 (après la mise en ligne) : le stock de départ d'un article n'est pas un achat
  function achats(dep, p){ return DB().mvts.filter(function(x){ return x.q > 0 && x.dep === dep && x.type === 'entree' && x.motif !== 'Stock de départ' && periode(x.t, p); }).reduce(function(s, x){ return s + x.q * (+x.pa || +((art(x.art) || {}).pa) || 0); }, 0); }
  function valeur(dep){ return artsDe(dep).reduce(function(s, a){ return s + Math.max(0, qteArt(a.id)) * (+a.pa || 0); }, 0); }
  function medsDus(){   // médicaments chiffrés par la pharmacie et pas encore payés à la caisse
    var t = 0, n = 0;
    Object.keys(EN.D()).forEach(function(k){ (EN.D()[k].venues || []).forEach(function(v){ (v.lignes || []).forEach(function(l){ if(l.k === 'med' && l.etat === 'du'){ t += +l.mt || 0; n++; } }); }); });
    return {t:t, n:n};
  }
  function bilan(dep){
    var A = artsDe(dep), al = A.map(function(a){ return {a:a, e:alerte(a)}; });
    return {nb:A.length, valeur:valeur(dep), ruptures:al.filter(function(x){ return x.e.rupture; }).length, bas:al.filter(function(x){ return x.e.bas; }).length,
      perimes:al.reduce(function(s, x){ return s + x.e.perimes.length; }, 0), proches:al.reduce(function(s, x){ return s + x.e.proches.length; }, 0),
      anoms:DB().anoms.filter(function(x){ return x.dep === dep && x.etat === 'ouverte'; }).length,
      cmds:DB().cmds.filter(function(c){ return c.dep === dep && ['daf', 'dg', 'validee'].indexOf(c.etat) > -1; }).length,
      consoM:conso(dep, 'm').reduce(function(s, x){ return s + x.pa; }, 0), achatsM:achats(dep, 'm')};
  }
  SK.bilan = bilan; SK.conso = conso; SK.medsDus = medsDus;

  /* ---------------------------------------------------------------- mouvements */
  function mouvement(o){   // o = {art, lot, q (+ entrée, − sortie), type, motif, pid, ref, pa}
    var a = art(o.art); if(!a) return null;
    var m = {id:'m' + uid(), t:maint(), dep:a.dep, art:a.id, lot:o.lot || '', q:Math.round(o.q), type:o.type, motif:String(o.motif || '').slice(0, 200), par:USER.nom, parLogin:USER.login};
    if(o.pid) m.pid = o.pid; if(o.ref) m.ref = o.ref; if(o.pa !== undefined) m.pa = +o.pa || 0;
    DB().mvts.push(m);
    return m;
  }
  /* sortie d'une quantité : lots les plus proches de la péremption d'abord (lots périmés exclus) */
  function sortir(aid, q, type, motif, extra){
    var L = lotsDe(aid).filter(function(l){ return joursAvant(l.per) >= 0 || !l.per; }), dispo = L.reduce(function(s, l){ return s + l.q; }, 0);
    if(q > dispo) return {err:'Stock insuffisant (' + dispo + ' disponible' + (dispo > 1 ? 's' : '') + ', lots périmés exclus).'};
    var reste = q, M = [];
    L.forEach(function(l){ if(reste <= 0) return; var x = Math.min(reste, l.q); M.push(mouvement(Object.assign({art:aid, lot:l.id, q:-x, type:type, motif:motif}, extra || {}))); reste -= x; });
    return {mvts:M};
  }
  SK.sortir = function(aid, q, type, motif, extra){ var a = art(aid); if(!a || !peutGerer(a.dep)) return {err:'Seul le service gère ce stock.'}; var r = sortir(aid, ent(q), type || 'sortie', motif, extra); if(!r.err) save(); return r; };   // SÉCURITÉ

  /* ---------------------------------------------------------------- articles */
  SK.article = function(aid){
    var dep = aid ? (art(aid) || {}).dep : (ST.dep || monDep()), a = aid ? art(aid) : {cat:Object.keys(CATS[dep] || {})[0], unite:'unité', seuil:10};
    if(!peutGerer(dep)) return toast('Seul le service gère ses articles.');   // SÉCURITÉ
    var cats = CATS[dep];
    modal(aid ? 'Modifier l\'article' : 'Nouvel article : ' + DEPS[dep],
      '<div class="sk-f"><label class="full">Désignation<input id="sk_nom" maxlength="80" value="' + esc(a.nom || '') + '" placeholder="Ex. : Paracétamol 500 mg comprimé"></label>' +
      '<label>Catégorie<select id="sk_cat">' + Object.keys(cats).map(function(k){ return '<option value="' + k + '"' + (a.cat === k ? ' selected' : '') + '>' + cats[k] + '</option>'; }).join('') + '</select></label>' +
      '<label>Unité<input id="sk_un" maxlength="30" value="' + esc(a.unite || '') + '" placeholder="boîte, flacon, test, ml"></label>' +
      '<label>Prix d\'achat unitaire (F CFA)<input id="sk_pa" type="number" min="0" step="1" value="' + (a.pa || '') + '"></label>' +
      '<label>Tarif unitaire (F CFA)<input id="sk_pv" type="number" min="0" step="1" value="' + (a.pv || '') + '"></label>' +
      '<label>Seuil d\'alerte<input id="sk_seuil" type="number" min="0" step="1" value="' + (a.seuil || 0) + '"></label>' +
      '<label>Référence ou code (facultatif)<input id="sk_ref" maxlength="40" value="' + esc(a.ref || '') + '"></label>' +
      (aid ? '' : '<div class="full sk-st">Stock de départ (facultatif)</div><label>Quantité<input id="sk_q0" type="number" min="0" step="1"></label><label>N° de lot<input id="sk_lot0" maxlength="30"></label><label>Date de péremption<input id="sk_per0" type="date"></label>') +
      '</div><div id="sk_err" class="sk-err"></div>',
      (aid ? '<button class="btn" onclick="SK.retirer(\'' + aid + '\')">Retirer de la liste</button>' : '') + '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.articleOk(\'' + (aid || '') + '\')">Enregistrer</button>');
  };
  SK.articleOk = function(aid, o){   // o : utilisé par les tests
    var dep = aid ? (art(aid) || {}).dep : (o && o.dep) || ST.dep || monDep();
    if(!peutGerer(dep)) return toast('Seul le service gère ses articles.');   // SÉCURITÉ
    o = o || {nom:val('sk_nom'), cat:val('sk_cat'), unite:val('sk_un'), pa:val('sk_pa'), pv:val('sk_pv'), seuil:val('sk_seuil'), ref:val('sk_ref'), q0:val('sk_q0'), lot0:val('sk_lot0'), per0:val('sk_per0')};
    var er = document.getElementById('sk_err'), dire = function(t){ if(er) er.textContent = t; else toast(t); return null; };
    if(String(o.nom || '').trim().length < 2) return dire('Indiquez la désignation.');
    if(!CATS[dep][o.cat]) return dire('Choisissez la catégorie.');
    if(o.per0 && !/^\d{4}-\d{2}-\d{2}$/.test(o.per0)) return dire('Date de péremption non valable.');
    var nom = String(o.nom).trim().slice(0, 80);
    if(DB().arts.some(function(a){ return a.dep === dep && a.actif !== false && a.id !== aid && a.nom.toLowerCase() === nom.toLowerCase(); })) return dire('Cet article existe déjà.');
    var a = aid ? art(aid) : {id:'k' + uid(), dep:dep, cree:maint(), creePar:USER.nom, actif:true};
    Object.assign(a, {nom:nom, cat:o.cat, unite:String(o.unite || 'unité').slice(0, 30), pa:ent(o.pa), pv:ent(o.pv), seuil:ent(o.seuil), ref:String(o.ref || '').slice(0, 40), maj:maint()});
    if(!aid) DB().arts.push(a);
    if(!aid && ent(o.q0) > 0) entree(a.id, ent(o.q0), o.lot0, o.per0, 'Stock de départ', a.pa);
    journal((aid ? 'article modifié : ' : 'article créé : ') + a.nom + ' (' + DEPS[dep] + ')'); save();
    closeM(); render(); return a;
  };
  SK.retirer = function(aid){
    var a = art(aid); if(!a || !peutGerer(a.dep)) return;   // SÉCURITÉ
    if(!confirm('Retirer « ' + a.nom + ' » de la liste ? L\'historique est gardé.')) return;
    a.actif = false; a.maj = maint(); journal('article retiré : ' + a.nom); save(); closeM(); render();
  };
  function entree(aid, q, numLot, per, motif, pa, ref){
    var a = art(aid), l = {id:'l' + uid(), art:aid, lot:String(numLot || '').slice(0, 30), per:per || '', t:maint(), par:USER.nom};
    DB().lots.push(l);
    return mouvement({art:aid, lot:l.id, q:q, type:'entree', motif:motif, pa:pa !== undefined && pa !== '' ? ent(pa) : (a.pa || 0), ref:ref});
  }

  /* ---------------------------------------------------------------- entrée, sortie, anomalie */
  SK.entree = function(aid){
    var a = art(aid); if(!a || !peutGerer(a.dep)) return toast('Seul le service gère ce stock.');   // SÉCURITÉ
    modal('Entrée en stock : ' + esc(a.nom), '<div class="sk-f"><label>Quantité (' + esc(a.unite) + ')<input id="sk_q" type="number" min="1" step="1"></label><label>Prix d\'achat unitaire<input id="sk_pa2" type="number" min="0" step="1" value="' + (a.pa || '') + '"></label>' +
      '<label>N° de lot<input id="sk_lot" maxlength="30"></label><label>Date de péremption<input id="sk_per" type="date"></label><label class="full">Motif<input id="sk_mo" maxlength="120" value="Réception fournisseur"></label></div><div id="sk_err" class="sk-err"></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.entreeOk(\'' + aid + '\')">Enregistrer l\'entrée</button>');
  };
  SK.entreeOk = function(aid, o){
    var a = art(aid); if(!a || !peutGerer(a.dep)) return null;   // SÉCURITÉ
    o = o || {q:val('sk_q'), pa:val('sk_pa2'), lot:val('sk_lot'), per:val('sk_per'), motif:val('sk_mo')};
    var er = document.getElementById('sk_err');
    if(!(ent(o.q) > 0)){ if(er) er.textContent = 'Indiquez la quantité.'; return null; }
    if(a.cat !== 'conso' && !o.per){ if(er) er.textContent = 'Indiquez la date de péremption du lot.'; return null; }
    var m = entree(aid, ent(o.q), o.lot, o.per, o.motif || 'Entrée', o.pa);
    journal('entrée de ' + ent(o.q) + ' ' + a.unite + ' : ' + a.nom); save(); closeM(); render(); return m;
  };
  SK.sortie = function(aid){
    var a = art(aid); if(!a || !peutGerer(a.dep)) return toast('Seul le service gère ce stock.');   // SÉCURITÉ
    modal('Sortie de stock : ' + esc(a.nom), '<p class="mute" style="margin-top:0">Stock : ' + qteArt(aid) + ' ' + esc(a.unite) + '. Les lots les plus proches de la péremption sortent en premier.</p><div class="sk-f"><label>Quantité<input id="sk_q" type="number" min="1" step="1"></label>' +
      '<label>Motif<select id="sk_ty">' + Object.keys(SORTIES).filter(function(k){ return a.dep === 'pharma' ? k !== 'examen' : k !== 'patient'; }).map(function(k){ return '<option value="' + k + '">' + SORTIES[k] + '</option>'; }).join('') + '</select></label>' +
      '<label class="full">Précision (patient, examen, service…)<input id="sk_mo" maxlength="120"></label></div><div id="sk_err" class="sk-err"></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.sortieOk(\'' + aid + '\')">Enregistrer la sortie</button>');
  };
  SK.sortieOk = function(aid, o){
    var a = art(aid); if(!a || !peutGerer(a.dep)) return null;   // SÉCURITÉ
    o = o || {q:val('sk_q'), ty:val('sk_ty'), motif:val('sk_mo')};
    var er = document.getElementById('sk_err'), q = ent(o.q);
    if(!(q > 0)){ if(er) er.textContent = 'Indiquez la quantité.'; return null; }
    var r = sortir(aid, q, 'sortie', (SORTIES[o.ty] || 'Sortie') + (o.motif ? ' : ' + o.motif : ''));
    if(r.err){ if(er) er.textContent = r.err; else toast(r.err); return null; }
    journal('sortie de ' + q + ' ' + a.unite + ' : ' + a.nom); save(); closeM(); render(); avertirSeuil(a); return r;
  };
  function avertirSeuil(a){   // passage sous le seuil : message au service et à la DAF
    var e = alerte(a); if(!(e.rupture || e.bas)) return;
    msg(comptesRole(function(c){ return c.role === 'daf'; }), 'Stock ' + DEPS[a.dep] + ' : ' + a.nom + (e.rupture ? ' en RUPTURE.' : ' sous le seuil (' + e.q + ' ' + a.unite + ' restant).') + ' Une commande de réapprovisionnement est à prévoir.');
  }
  SK.perime = function(lid){   // retrait d'un lot périmé
    var l = lot(lid), a = l && art(l.art); if(!a || !peutGerer(a.dep)) return;   // SÉCURITÉ
    var q = qteLot(lid); if(q <= 0) return;
    if(typeof confirm === 'function' && !SK.sansConfirm && !confirm('Retirer du stock le lot ' + (l.lot || '') + ' (' + q + ' ' + a.unite + ', périmé le ' + dateFr(l.per) + ') ?')) return;
    mouvement({art:a.id, lot:lid, q:-q, type:'perime', motif:'Lot périmé retiré (' + dateFr(l.per) + ')'});
    journal('lot périmé retiré : ' + a.nom + ' (' + q + ')'); save(); render();
  };
  SK.anomalie = function(aid){
    var a = art(aid); if(!a || !peutGerer(a.dep)) return toast('Seul le service gère ce stock.');   // SÉCURITÉ
    modal('Signaler une anomalie : ' + esc(a.nom), '<div class="sk-f"><label>Type<select id="sk_at">' + Object.keys(ANOMS).map(function(k){ return '<option value="' + k + '">' + ANOMS[k] + '</option>'; }).join('') + '</select></label>' +
      '<label>Quantité perdue (0 si aucune)<input id="sk_q" type="number" min="0" step="1" value="0"></label><label class="full">Description<textarea id="sk_ad" rows="3" maxlength="500"></textarea></label></div><div id="sk_err" class="sk-err"></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.anomalieOk(\'' + aid + '\')">Signaler</button>');
  };
  SK.anomalieOk = function(aid, o){
    var a = art(aid); if(!a || !peutGerer(a.dep)) return null;   // SÉCURITÉ
    o = o || {type:val('sk_at'), q:val('sk_q'), txt:val('sk_ad')};
    var er = document.getElementById('sk_err'), q = ent(o.q);
    if(!ANOMS[o.type]) o.type = 'autre';
    if(String(o.txt || '').trim().length < 4){ if(er) er.textContent = 'Décrivez l\'anomalie.'; return null; }
    if(q > Math.max(0, qteArt(aid))){ if(er) er.textContent = 'La quantité dépasse le stock.'; return null; }
    var x = {id:'n' + uid(), t:maint(), dep:a.dep, art:aid, nom:a.nom, type:o.type, q:q, txt:String(o.txt).trim().slice(0, 500), par:USER.nom, parLogin:USER.login, etat:'ouverte'};
    if(q > 0){ var L = lotsDe(aid), reste = q; L.forEach(function(l){ if(reste <= 0) return; var y = Math.min(reste, l.q); mouvement({art:aid, lot:l.id, q:-y, type:'anomalie', motif:ANOMS[o.type], ref:x.id}); reste -= y; }); }
    DB().anoms.push(x);
    journal('anomalie signalée : ' + a.nom + ' (' + ANOMS[o.type] + ')'); save();
    msg(comptesRole(function(c){ return c.role === 'daf' || c.role === 'dg'; }), 'Anomalie de stock (' + DEPS[a.dep] + ') : ' + a.nom + ', ' + ANOMS[o.type] + (q ? ', ' + q + ' ' + a.unite + ' perdu(s)' : '') + '. ' + x.txt);
    closeM(); render(); avertirSeuil(a); return x;
  };
  SK.anomalieTraitee = function(nid){
    var x = DB().anoms.find(function(y){ return y.id === nid; }); if(!x || x.etat !== 'ouverte') return;
    if(!(estPilote() || peutGerer(x.dep))) return;   // SÉCURITÉ
    var t = prompt('Suite donnée à l\'anomalie :', ''); if(t === null) return;
    x.etat = 'traitee'; x.trait = {t:maint(), par:USER.nom, txt:String(t).slice(0, 300)}; journal('anomalie traitée : ' + x.nom); save(); render();
  };

  /* ---------------------------------------------------------------- commandes */
  function numCmd(dep){ var d = new Date(); return 'BC-' + {pharma:'PH', labo:'LA', img:'IM'}[dep] + '-' + String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + Math.random().toString(36).slice(2, 5).toUpperCase(); }
  function cmd(id){ return DB().cmds.find(function(c){ return c.id === id; }); }
  SK.commande = function(){
    var dep = ST.dep || monDep(); if(!peutGerer(dep)) return toast('Seul le service prépare ses commandes.');   // SÉCURITÉ
    var A = artsDe(dep);
    if(!A.length) return toast('Ajoutez d\'abord des articles.');
    modal('Commande de réapprovisionnement : ' + DEPS[dep], '<p class="mute" style="margin-top:0;font-size:13px">Les articles en rupture ou sous le seuil sont pré-remplis. Circuit : votre service → DAF (ou facturation) → validation du DG → réception.</p>' +
      '<div style="max-height:46vh;overflow:auto"><table class="ca-f sk-t"><tr><th>Article</th><th class="n">Stock</th><th class="n">Seuil</th><th class="n">Prix d\'achat</th><th class="n">Quantité</th></tr>' + A.map(function(a){ var e = alerte(a), prop = e.rupture || e.bas ? Math.max((+a.seuil || 0) * 2 - Math.max(0, e.q), 1) : ''; return '<tr><td>' + esc(a.nom) + '<br><span class="mute" style="font-size:11px">' + esc(CATS[dep][a.cat]) + '</span></td><td class="n' + (e.rupture || e.bas ? ' ca-du' : '') + '">' + e.q + '</td><td class="n">' + (a.seuil || 0) + '</td><td class="n">' + F(a.pa) + '</td><td class="n"><input class="sk_cq" data-a="' + a.id + '" type="number" min="0" step="1" style="width:80px" value="' + prop + '"></td></tr>'; }).join('') + '</table></div>' +
      '<label style="display:block;margin-top:8px;font-size:13px;font-weight:600">Observations (fournisseur, urgence…)<textarea id="sk_cn" rows="2" maxlength="500" style="width:100%"></textarea></label><div id="sk_err" class="sk-err"></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.commandeOk()">Envoyer à la DAF</button>');
  };
  SK.commandeOk = function(lignes, note){   // lignes : [{art, qte}] (tests)
    var dep = ST.dep || monDep(); if(!peutGerer(dep)) return null;   // SÉCURITÉ
    if(!lignes){ lignes = []; document.querySelectorAll('.sk_cq').forEach(function(e){ if(ent(e.value) > 0) lignes.push({art:e.dataset.a, qte:ent(e.value)}); }); note = val('sk_cn'); }
    var L = lignes.map(function(x){ var a = art(x.art); return a && a.dep === dep && ent(x.qte) > 0 ? {art:a.id, nom:a.nom, unite:a.unite, qte:ent(x.qte), pa:+a.pa || 0} : null; }).filter(Boolean);
    var er = document.getElementById('sk_err');
    if(!L.length){ if(er) er.textContent = 'Indiquez au moins une quantité.'; else toast('Indiquez au moins une quantité.'); return null; }
    var c = {id:'c' + uid(), n:numCmd(dep), dep:dep, t:maint(), par:USER.nom, parLogin:USER.login, lignes:L, total:L.reduce(function(s, l){ return s + l.qte * l.pa; }, 0), note:String(note || '').slice(0, 500), etat:'daf', hist:[{t:maint(), par:USER.nom, quoi:'Commande préparée et envoyée à la DAF'}]};
    DB().cmds.push(c);
    journal('commande ' + c.n + ' envoyée à la DAF (' + F(c.total) + ')'); save();
    msg(comptesRole(function(x){ return x.role === 'daf' || x.role === 'facturation'; }), 'Commande de réapprovisionnement ' + c.n + ' (' + DEPS[dep] + ', ' + L.length + ' article(s), ' + F(c.total) + ') à examiner. Menu « Stocks et commandes ».');
    if(typeof closeM === 'function') closeM(); render(); return c;
  };
  SK.voirCmd = function(id){
    var c = cmd(id); if(!c) return;
    if(!(estPilote() || peutGerer(c.dep))) return;   // SÉCURITÉ
    var r = role(), act = '';
    if(c.etat === 'daf' && (r === 'daf' || r === 'facturation')) act = '<button class="btn" onclick="SK.decider(\'' + id + '\',\'refus\')">Refuser</button><button class="btn pri" onclick="SK.decider(\'' + id + '\',\'transmettre\')">Transmettre au DG</button>';
    else if(c.etat === 'dg' && r === 'dg') act = '<button class="btn" onclick="SK.decider(\'' + id + '\',\'refus\')">Refuser</button><button class="btn pri" onclick="SK.decider(\'' + id + '\',\'valider\')">Valider la commande</button>';
    else if(c.etat === 'validee' && peutGerer(c.dep)) act = '<button class="btn pri" onclick="SK.reception(\'' + id + '\')">Réceptionner</button>';
    modal('Commande ' + esc(c.n), cmdHTML(c) + (act && c.etat !== 'validee' ? '<label style="display:block;margin-top:8px;font-size:13px;font-weight:600">Avis ou motif<textarea id="sk_av" rows="2" maxlength="300" style="width:100%"></textarea></label>' : ''),
      '<button class="btn" onclick="SK.imprimerCmd(\'' + id + '\')">Imprimer le bon de commande</button>' + act + '<button class="btn" onclick="closeM()">Fermer</button>');
  };
  function cmdHTML(c, imp){
    return '<div><b>' + esc(DEPS[c.dep]) + '</b> · ' + new Date(c.t).toLocaleString('fr-FR') + ' · demandé par ' + esc(c.par) + '<br>État : <b class="sk-e sk-e-' + c.etat + '">' + ETATS[c.etat] + '</b></div>' +
      '<table class="ca-f" style="margin-top:8px;width:100%"' + (imp ? ' border="1" cellpadding="4" cellspacing="0"' : '') + '><tr><th>Article</th><th class="n">Quantité</th><th class="n">Prix d\'achat</th><th class="n">Montant</th></tr>' + c.lignes.map(function(l){ return '<tr><td>' + esc(l.nom) + '</td><td class="n">' + l.qte + ' ' + esc(l.unite || '') + '</td><td class="n">' + F(l.pa) + '</td><td class="n">' + F(l.qte * l.pa) + '</td></tr>'; }).join('') + '<tr><td colspan="3"><b>Total estimé</b></td><td class="n"><b>' + F(c.total) + '</b></td></tr></table>' +
      (c.note ? '<div style="margin-top:6px">Observations : ' + esc(c.note) + '</div>' : '') +
      '<div style="margin-top:8px;font-size:12px">' + c.hist.map(function(h){ return new Date(h.t).toLocaleString('fr-FR') + ' · ' + esc(h.par) + ' : ' + esc(h.quoi) + (h.avis ? ' (« ' + esc(h.avis) + ' »)' : ''); }).join('<br>') + '</div>';
  }
  SK.decider = function(id, quoi, avis){
    var c = cmd(id), r = role(); if(!c) return null;
    avis = String(avis !== undefined ? avis : val('sk_av')).slice(0, 300);
    var t = maint(), dem = [c.parLogin];
    if(c.etat === 'daf' && (r === 'daf' || r === 'facturation')){   // SÉCURITÉ : étape de la DAF
      if(quoi === 'transmettre'){ c.etat = 'dg'; c.hist.push({t:t, par:USER.nom, quoi:'Examinée et transmise au DG', avis:avis}); msg(comptesRole(function(x){ return x.role === 'dg'; }), 'Commande ' + c.n + ' (' + DEPS[c.dep] + ', ' + F(c.total) + ') transmise par ' + USER.nom + ' : validation attendue. Menu « Stocks et commandes ».'); msg(dem, 'Votre commande ' + c.n + ' a été transmise au DG.'); }
      else if(quoi === 'refus'){ if(avis.length < 3) return toast('Indiquez le motif du refus.'); c.etat = 'refusee'; c.hist.push({t:t, par:USER.nom, quoi:'Refusée par la DAF', avis:avis}); msg(dem, 'Votre commande ' + c.n + ' a été refusée par la DAF : ' + avis); }
      else return null;
    } else if(c.etat === 'dg' && r === 'dg'){   // SÉCURITÉ : décision du DG
      if(quoi === 'valider'){ c.etat = 'validee'; c.hist.push({t:t, par:USER.nom, quoi:'Validée par le DG', avis:avis}); msg(dem.concat(comptesRole(function(x){ return x.role === 'daf' || x.role === 'facturation'; })), 'Commande ' + c.n + ' (' + DEPS[c.dep] + ', ' + F(c.total) + ') VALIDÉE par le DG. Achat à lancer ; le service la réceptionnera à la livraison.'); }
      else if(quoi === 'refus'){ if(avis.length < 3) return toast('Indiquez le motif du refus.'); c.etat = 'refusee'; c.hist.push({t:t, par:USER.nom, quoi:'Refusée par le DG', avis:avis}); msg(dem.concat(comptesRole(function(x){ return x.role === 'daf'; })), 'Commande ' + c.n + ' refusée par le DG : ' + avis); }
      else return null;
    } else return toast('Cette étape ne vous revient pas.');
    journal('commande ' + c.n + ' : ' + ETATS[c.etat]); save();
    if(typeof closeM === 'function') closeM(); render(); return c;
  };
  SK.reception = function(id){
    var c = cmd(id); if(!c || c.etat !== 'validee' || !peutGerer(c.dep)) return;   // SÉCURITÉ
    modal('Réception de la commande ' + esc(c.n), '<p class="mute" style="margin-top:0;font-size:13px">Saisissez la quantité reçue, le lot et la date de péremption de chaque article.</p><table class="ca-f sk-t"><tr><th>Article</th><th class="n">Commandé</th><th>Reçu</th><th>Lot</th><th>Péremption</th></tr>' +
      c.lignes.map(function(l, i){ return '<tr><td>' + esc(l.nom) + '</td><td class="n">' + l.qte + '</td><td><input class="sk_rq" data-i="' + i + '" type="number" min="0" step="1" style="width:70px" value="' + l.qte + '"></td><td><input class="sk_rl" data-i="' + i + '" maxlength="30" style="width:90px"></td><td><input class="sk_rp" data-i="' + i + '" type="date"></td></tr>'; }).join('') + '</table><div id="sk_err" class="sk-err"></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.receptionOk(\'' + id + '\')">Enregistrer la réception</button>');
  };
  SK.receptionOk = function(id, recu){   // recu : [{qte, lot, per}] (tests)
    var c = cmd(id); if(!c || c.etat !== 'validee' || !peutGerer(c.dep)) return null;   // SÉCURITÉ
    if(!recu){ recu = c.lignes.map(function(l, i){ var g = function(cl){ var e = document.querySelector('.' + cl + '[data-i="' + i + '"]'); return e ? e.value : ''; }; return {qte:g('sk_rq'), lot:g('sk_rl'), per:g('sk_rp')}; }); }
    var er = document.getElementById('sk_err');
    for(var i = 0; i < c.lignes.length; i++){ var a = art(c.lignes[i].art); if(a && a.cat !== 'conso' && ent(recu[i].qte) > 0 && !recu[i].per){ if(er) er.textContent = 'Date de péremption manquante : ' + a.nom + '.'; return null; } }
    c.lignes.forEach(function(l, k){ var q = ent(recu[k].qte); l.recu = q; if(q > 0 && art(l.art)) entree(l.art, q, recu[k].lot, recu[k].per, 'Réception de la commande ' + c.n, l.pa, c.id); });
    c.etat = 'recue'; c.hist.push({t:maint(), par:USER.nom, quoi:'Reçue et entrée en stock'});
    journal('commande ' + c.n + ' reçue'); save();
    msg(comptesRole(function(x){ return x.role === 'daf' || x.role === 'facturation'; }), 'Commande ' + c.n + ' (' + DEPS[c.dep] + ') reçue et entrée en stock par ' + USER.nom + '.');
    if(typeof closeM === 'function') closeM(); render(); return c;
  };
  SK.imprimerCmd = function(id){
    var c = cmd(id); if(!c || !(estPilote() || peutGerer(c.dep))) return;   // SÉCURITÉ
    var et = S.etab || {};
    EN.imprimer('<div style="font:13px/1.45 Arial,sans-serif;padding:10mm"><b style="font-size:16px">' + esc(et.nom || (S.settings && S.settings.hopital) || '') + '</b><br>' + esc([et.adresse, et.ville].filter(Boolean).join(', ')) +
      '<h2 style="text-align:center;letter-spacing:2px">BON DE COMMANDE N° ' + esc(c.n) + '</h2>' + cmdHTML(c, true) +
      '<table style="width:100%;margin-top:22mm"><tr><td>Le service demandeur</td><td>La DAF</td><td>Le Directeur général</td></tr></table></div>');
  };

  /* ---------------------------------------------------------------- laboratoire : réactifs utilisés pour un examen */
  function lignesReactifs(dep){
    var A = artsDe(dep).filter(function(a){ return qteArt(a.id) > 0; });
    if(!A.length) return '';
    var opt = '<option value="">—</option>' + A.map(function(a){ return '<option value="' + a.id + '">' + esc(a.nom) + ' (' + qteArt(a.id) + ' ' + esc(a.unite) + ')</option>'; }).join('');
    return '<div class="sk-reac"><b>Réactifs et consommables utilisés</b> <span class="mute" style="font-size:12px">(décomptés du stock à l\'envoi)</span>' +
      [0, 1, 2, 3].map(function(){ return '<div class="row" style="gap:6px;margin-top:4px"><select class="sk_ra" style="flex:1">' + opt + '</select><input class="sk_rq2" type="number" min="1" step="1" value="1" style="width:70px" aria-label="Quantité"></div>'; }).join('') + '</div>';
  }
  if(window.DM && DM.resultats && DM.resultatsOk){
    var res0 = DM.resultats;
    DM.resultats = function(pid){
      var r = res0.apply(this, arguments), dep = monDep();
      var z = document.getElementById('dm_rerr');
      if(z && dep && dep !== 'pharma'){ var h = lignesReactifs(dep); if(h) z.insertAdjacentHTML('beforebegin', h); }
      return r;
    };
    var resOk0 = DM.resultatsOk;
    DM.resultatsOk = async function(pid, fichiers, reactifs){   // reactifs : [{art, q}] (tests)
      var p = I.ST.pts[pid], v = p && EN.venueDe(p), n0 = v ? (v.res || []).length : 0, dep = monDep();
      var R = reactifs || [];
      if(!reactifs){ var Q = document.querySelectorAll('.sk_rq2'); document.querySelectorAll('.sk_ra').forEach(function(e, i){ if(e.value) R.push({art:e.value, q:ent(Q[i] && Q[i].value)}); }); }
      var tot = {}; R.forEach(function(x){ if(x.q > 0) tot[x.art] = (tot[x.art] || 0) + x.q; });
      for(var k in tot){ var a = art(k); if(!a || a.dep !== dep){ toast('Article de stock inconnu.'); return; } var dispo = lotsDe(k).filter(function(l){ return joursAvant(l.per) >= 0 || !l.per; }).reduce(function(s, l){ return s + l.q; }, 0); if(tot[k] > dispo){ var er = document.getElementById('dm_rerr'); if(er) er.textContent = a.nom + ' : stock insuffisant (' + dispo + ').'; return; } }
      var out = await resOk0.call(this, pid, fichiers);
      v = p && EN.venueDe(p);
      if(v && (v.res || []).length > n0 && Object.keys(tot).length){   // résultats bien envoyés : décompte des réactifs
        var ex = (p.ex || []).join(', ') || 'examen';
        Object.keys(tot).forEach(function(k){ sortir(k, tot[k], 'sortie', SORTIES.examen + ' : ' + ex + ' (patient ' + EN.idLisible(p.dossier) + ')', {pid:p.dossier}); avertirSeuil(art(k)); });
        journal('réactifs décomptés pour ' + ex); save();
      }
      return out;
    };
  }

  /* ---------------------------------------------------------------- pages */
  function kpi(lib, v, cls){ return '<div class="' + (cls || '') + '"><span class="mute">' + lib + '</span><b>' + v + '</b></div>'; }
  function onglets(L){ return '<div class="sk-tabs">' + L.map(function(x){ return '<button class="btn sm' + (ST.tab === x[0] ? ' pri' : '') + '" onclick="SK.onglet(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div>'; }
  SK.onglet = function(t){ ST.tab = t; render(); };
  SK.chercher = function(q){ ST.q = q; var p = document.getElementById('sk_corps'); if(p) p.innerHTML = listeHTML(ST.dep, peutGerer(ST.dep)); };
  SK.voirDep = function(d){ ST.dep = DEPS[d] ? d : ''; ST.tab = ST.dep ? 'liste' : 'cmd'; render(); };
  function listeHTML(dep, gere){
    var q = (ST.q || '').toLowerCase(), A = artsDe(dep).filter(function(a){ return !q || a.nom.toLowerCase().indexOf(q) > -1 || (a.ref || '').toLowerCase().indexOf(q) > -1; });
    if(!A.length) return '<p class="mute">Aucun article' + (q ? ' pour cette recherche' : '') + '.' + (gere ? ' Cliquez sur « + Article ».' : '') + '</p>';
    var cat = '';
    return '<div style="overflow-x:auto"><table class="ca-f sk-t" style="width:100%"><tr><th>Article</th><th>Unité</th><th class="n">Prix d\'achat</th><th class="n">Tarif</th><th class="n">Stock</th><th class="n">Seuil</th><th>Prochaine péremption</th><th class="n">Valeur</th>' + (gere ? '<th></th>' : '') + '</tr>' +
      A.map(function(a){ var e = alerte(a), h = '';
        if(a.cat !== cat){ cat = a.cat; h += '<tr class="sk-cat"><td colspan="' + (gere ? 9 : 8) + '">' + esc(CATS[dep][a.cat]) + '</td></tr>'; }
        var etat = e.rupture ? '<span class="sk-b sk-r">Rupture</span>' : e.bas ? '<span class="sk-b sk-o">Sous le seuil</span>' : '';
        var per = e.perimes.length ? '<span class="sk-b sk-r">' + e.perimes.length + ' lot(s) périmé(s)</span>' : e.prochaine ? '<span class="' + (joursAvant(e.prochaine) <= ALERTE_J ? 'sk-b sk-o' : '') + '">' + dateFr(e.prochaine) + '</span>' : '<span class="mute">—</span>';
        return h + '<tr><td><b>' + esc(a.nom) + '</b>' + (a.ref ? ' <span class="mute" style="font-size:11px">' + esc(a.ref) + '</span>' : '') + ' ' + etat + '</td><td>' + esc(a.unite) + '</td><td class="n">' + F(a.pa) + '</td><td class="n">' + F(a.pv) + '</td><td class="n"><b>' + e.q + '</b></td><td class="n">' + (a.seuil || 0) + '</td><td>' + per + '</td><td class="n">' + F(Math.max(0, e.q) * (a.pa || 0)) + '</td>' +
          (gere ? '<td style="white-space:nowrap"><button class="btn sm" onclick="SK.entree(\'' + a.id + '\')">Entrée</button> <button class="btn sm" onclick="SK.sortie(\'' + a.id + '\')">Sortie</button> <button class="btn sm" onclick="SK.anomalie(\'' + a.id + '\')">Anomalie</button> <button class="btn sm" onclick="SK.article(\'' + a.id + '\')">Modifier</button></td>' : '') + '</tr>'; }).join('') + '</table></div>';
  }
  function peremptionsHTML(deps, gere){
    var L = [];
    DB().lots.forEach(function(l){ var a = art(l.art); if(!a || a.actif === false || deps.indexOf(a.dep) < 0 || !l.per) return; var q = qteLot(l.id); if(q > 0) L.push({l:l, a:a, q:q, j:joursAvant(l.per)}); });
    L.sort(function(x, y){ return x.j - y.j; });
    if(!L.length) return '<p class="mute">Aucun lot avec une date de péremption en stock.</p>';
    return '<table class="ca-f sk-t" style="width:100%"><tr>' + (deps.length > 1 ? '<th>Service</th>' : '') + '<th>Article</th><th>Lot</th><th class="n">Quantité</th><th>Péremption</th><th>État</th>' + (gere ? '<th></th>' : '') + '</tr>' + L.map(function(x){
      var et = x.j < 0 ? '<span class="sk-b sk-r">Périmé depuis ' + (-x.j) + ' j</span>' : x.j <= 30 ? '<span class="sk-b sk-r">Dans ' + x.j + ' j</span>' : x.j <= ALERTE_J ? '<span class="sk-b sk-o">Dans ' + x.j + ' j</span>' : '<span class="sk-b sk-v">Dans ' + x.j + ' j</span>';
      return '<tr>' + (deps.length > 1 ? '<td>' + DEPS[x.a.dep] + '</td>' : '') + '<td>' + esc(x.a.nom) + '</td><td>' + esc(x.l.lot || '—') + '</td><td class="n">' + x.q + '</td><td>' + dateFr(x.l.per) + '</td><td>' + et + '</td>' + (gere ? '<td>' + (x.j < 0 ? '<button class="btn sm" onclick="SK.perime(\'' + x.l.id + '\')">Retirer du stock</button>' : '') + '</td>' : '') + '</tr>'; }).join('') + '</table>';
  }
  function consoHTML(dep){
    return [['j', 'Aujourd\'hui'], ['m', 'Ce mois-ci'], ['a', 'Cette année']].map(function(p){
      var L = conso(dep, p[0]), t = L.reduce(function(s, x){ return {pa:s.pa + x.pa, pv:s.pv + x.pv}; }, {pa:0, pv:0});
      return '<h3 style="font-size:14px;margin:12px 0 4px">' + p[1] + '</h3>' + (L.length ? '<table class="ca-f sk-t" style="width:100%"><tr><th>Article</th><th class="n">Quantité sortie</th><th class="n">Coût d\'achat</th><th class="n">Valeur au tarif</th></tr>' + L.map(function(x){ return '<tr><td>' + esc(x.a.nom) + '</td><td class="n">' + x.q + ' ' + esc(x.a.unite) + '</td><td class="n">' + F(x.pa) + '</td><td class="n">' + F(x.pv) + '</td></tr>'; }).join('') + '<tr><td><b>Total</b></td><td></td><td class="n"><b>' + F(t.pa) + '</b></td><td class="n"><b>' + F(t.pv) + '</b></td></tr></table>' : '<p class="mute">Aucune sortie.</p>');
    }).join('') + '<p class="mute" style="font-size:12px">Achats entrés en stock ce mois-ci : <b>' + F(achats(dep, 'm')) + '</b> · cette année : <b>' + F(achats(dep, 'a')) + '</b>.</p>';
  }
  function mvtsHTML(deps){
    var L = DB().mvts.filter(function(m){ return deps.indexOf(m.dep) > -1; }).slice(-150).reverse();
    if(!L.length) return '<p class="mute">Aucun mouvement.</p>';
    var TY = {entree:'Entrée', sortie:'Sortie', perime:'Périmé retiré', anomalie:'Anomalie'};
    return '<table class="ca-f sk-t" style="width:100%"><tr><th>Date</th>' + (deps.length > 1 ? '<th>Service</th>' : '') + '<th>Article</th><th>Mouvement</th><th class="n">Quantité</th><th>Motif</th><th>Par</th></tr>' + L.map(function(m){ var a = art(m.art) || {nom:'?'}, l = lot(m.lot); return '<tr><td>' + new Date(m.t).toLocaleString('fr-FR') + '</td>' + (deps.length > 1 ? '<td>' + DEPS[m.dep] + '</td>' : '') + '<td>' + esc(a.nom) + (l && l.lot ? '<br><span class="mute" style="font-size:11px">lot ' + esc(l.lot) + '</span>' : '') + '</td><td>' + (TY[m.type] || m.type) + '</td><td class="n ' + (m.q < 0 ? 'ca-du' : 'ca-ok') + '">' + (m.q > 0 ? '+' : '') + m.q + '</td><td>' + esc(m.motif) + '</td><td>' + esc(m.par) + '</td></tr>'; }).join('') + '</table>';
  }
  function cmdsHTML(deps){
    var L = DB().cmds.filter(function(c){ return deps.indexOf(c.dep) > -1; }).slice().reverse();
    if(!L.length) return '<p class="mute">Aucune commande.</p>';
    return '<table class="ca-f sk-t" style="width:100%"><tr><th>N°</th><th>Date</th>' + (deps.length > 1 ? '<th>Service</th>' : '') + '<th class="n">Articles</th><th class="n">Montant</th><th>État</th><th></th></tr>' + L.slice(0, 80).map(function(c){ return '<tr><td>' + esc(c.n) + '</td><td>' + new Date(c.t).toLocaleDateString('fr-FR') + '</td>' + (deps.length > 1 ? '<td>' + DEPS[c.dep] + '</td>' : '') + '<td class="n">' + c.lignes.length + '</td><td class="n">' + F(c.total) + '</td><td><span class="sk-e sk-e-' + c.etat + '">' + ETATS[c.etat] + '</span></td><td><button class="btn sm" onclick="SK.voirCmd(\'' + c.id + '\')">Ouvrir</button></td></tr>'; }).join('') + '</table>';
  }
  function anomsHTML(deps){
    var L = DB().anoms.filter(function(x){ return deps.indexOf(x.dep) > -1; }).slice().reverse();
    if(!L.length) return '<p class="mute">Aucune anomalie signalée.</p>';
    return '<table class="ca-f sk-t" style="width:100%"><tr><th>Date</th>' + (deps.length > 1 ? '<th>Service</th>' : '') + '<th>Article</th><th>Anomalie</th><th class="n">Qté perdue</th><th>Description</th><th>État</th></tr>' + L.slice(0, 80).map(function(x){ return '<tr><td>' + new Date(x.t).toLocaleString('fr-FR') + '<br><span class="mute" style="font-size:11px">' + esc(x.par) + '</span></td>' + (deps.length > 1 ? '<td>' + DEPS[x.dep] + '</td>' : '') + '<td>' + esc(x.nom) + '</td><td>' + ANOMS[x.type] + '</td><td class="n">' + (x.q || '—') + '</td><td>' + esc(x.txt) + '</td><td>' + (x.etat === 'ouverte' ? '<span class="sk-b sk-o">Ouverte</span> <button class="btn sm" onclick="SK.anomalieTraitee(\'' + x.id + '\')">Marquer traitée</button>' : '<span class="sk-b sk-v">Traitée</span><br><span class="mute" style="font-size:11px">' + esc(x.trait.par) + (x.trait.txt ? ' : ' + esc(x.trait.txt) : '') + '</span>') + '</td></tr>'; }).join('') + '</table>';
  }
  function vService(){   // page du service (pharmacie, laboratoire, imagerie)
    var dep = ST.dep = monDep(), b = bilan(dep), gere = peutGerer(dep), md = dep === 'pharma' ? medsDus() : null;
    var tabs = [['liste', dep === 'pharma' ? 'Stock et tarifs' : 'Liste des tarifs et du stock'], ['per', 'Péremptions' + (b.perimes + b.proches ? ' (' + (b.perimes + b.proches) + ')' : '')], ['conso', 'Consommation'], ['mvt', 'Mouvements'], ['cmd', 'Commandes' + (b.cmds ? ' (' + b.cmds + ')' : '')], ['ano', 'Anomalies' + (b.anoms ? ' (' + b.anoms + ')' : '')]];
    if(!tabs.some(function(t){ return t[0] === ST.tab; })) ST.tab = 'liste';
    var corps = ST.tab === 'liste' ? listeHTML(dep, gere) : ST.tab === 'per' ? peremptionsHTML([dep], gere) : ST.tab === 'conso' ? consoHTML(dep) : ST.tab === 'mvt' ? mvtsHTML([dep]) : ST.tab === 'cmd' ? cmdsHTML([dep]) : anomsHTML([dep]);
    $('#view').innerHTML = '<div class="ca-k sk-k">' + kpi('Articles', b.nb) + kpi('Valeur du stock (achat)', F(b.valeur)) + kpi('Ruptures / sous le seuil', b.ruptures + ' / ' + b.bas, b.ruptures + b.bas ? 'sk-al' : '') + kpi('Lots périmés / < ' + ALERTE_J + ' j', b.perimes + ' / ' + b.proches, b.perimes ? 'sk-al' : '') + kpi('Consommé ce mois (coût d\'achat)', F(b.consoM)) +
      (md ? kpi('Médicaments restant à payer', F(md.t) + ' <span class="mute" style="font-size:12px">(' + md.n + ' ligne' + (md.n > 1 ? 's' : '') + ')</span>', md.t ? 'sk-al' : '') : '') + '</div>' +
      '<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between">' + onglets(tabs) + '<span class="row" style="gap:6px">' + (gere ? '<button class="btn sm" onclick="SK.article()">+ Article</button><button class="btn sm pri" onclick="SK.commande()">Nouvelle commande</button>' : '') + '<button class="btn sm" onclick="SK.csv(\'' + dep + '\')">Exporter (CSV)</button></span></div>' +
      (ST.tab === 'liste' ? '<input id="sk_q" style="margin-top:8px;min-width:260px" placeholder="Rechercher un article" value="' + esc(ST.q) + '" oninput="SK.chercher(this.value)">' : '') +
      '<div id="sk_corps" style="margin-top:10px">' + corps + '</div></div>';
  }
  function vPilote(){   // DAF, DG, facturation : vue d'ensemble et commandes
    var deps = Object.keys(DEPS).filter(function(d){ return d === 'pharma' || artsDe(d).length || DB().cmds.some(function(c){ return c.dep === d; }) || d === 'labo'; });
    var r = role(), aFaire = DB().cmds.filter(function(c){ return (c.etat === 'daf' && (r === 'daf' || r === 'facturation')) || (c.etat === 'dg' && r === 'dg'); });
    var tabs = [['cmd', 'Commandes' + (aFaire.length ? ' (' + aFaire.length + ' à traiter)' : '')], ['per', 'Péremptions'], ['ano', 'Anomalies'], ['mvt', 'Mouvements']].concat(deps.map(function(d){ return ['d_' + d, 'Stock ' + DEPS[d]]; }));
    if(!tabs.some(function(t){ return t[0] === ST.tab; })) ST.tab = 'cmd';
    var md = medsDus();
    var corps = ST.tab === 'cmd' ? (aFaire.length ? '<div class="pp-warn" style="margin-bottom:8px">' + aFaire.length + ' commande(s) attendent votre ' + (r === 'dg' ? 'validation' : 'examen') + '.</div>' : '') + cmdsHTML(deps) : ST.tab === 'per' ? peremptionsHTML(deps, false) : ST.tab === 'ano' ? anomsHTML(deps) : ST.tab === 'mvt' ? mvtsHTML(deps) : (function(){ var d = ST.tab.slice(2); ST.dep = d; return listeHTML(d, false) + consoHTML(d); })();
    $('#view').innerHTML = '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));align-items:start;margin-bottom:12px">' + deps.map(function(d){ var b = bilan(d); return '<div class="card sk-dep"><h2>' + DEPS[d] + '</h2><table class="ca-f" style="width:100%">' +
        '<tr><td>Valeur du stock (prix d\'achat)</td><td class="n"><b>' + F(b.valeur) + '</b></td></tr><tr><td>Consommé ce mois (coût d\'achat)</td><td class="n">' + F(b.consoM) + '</td></tr><tr><td>Achats reçus ce mois</td><td class="n">' + F(b.achatsM) + '</td></tr>' +
        '<tr><td>Ruptures / sous le seuil</td><td class="n' + (b.ruptures + b.bas ? ' ca-du' : '') + '">' + b.ruptures + ' / ' + b.bas + '</td></tr><tr><td>Lots périmés / bientôt périmés</td><td class="n' + (b.perimes ? ' ca-du' : '') + '">' + b.perimes + ' / ' + b.proches + '</td></tr>' +
        '<tr><td>Anomalies ouvertes</td><td class="n' + (b.anoms ? ' ca-du' : '') + '">' + b.anoms + '</td></tr><tr><td>Commandes en cours</td><td class="n">' + b.cmds + '</td></tr>' +
        (d === 'pharma' ? '<tr><td>Médicaments restant à payer (caisse)</td><td class="n' + (md.t ? ' ca-du' : '') + '">' + F(md.t) + '</td></tr>' : '') + '</table></div>'; }).join('') + '</div>' +
      '<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap">' + onglets(tabs) + '</div><div id="sk_corps" style="margin-top:10px">' + corps + '</div></div>';
  }
  SK.csv = function(dep){
    if(!(peutGerer(dep) || estPilote())) return;   // SÉCURITÉ
    var L = [['Catégorie', 'Article', 'Référence', 'Unité', 'Prix achat', 'Tarif', 'Stock', 'Seuil', 'Prochaine péremption', 'Valeur achat']];
    artsDe(dep).forEach(function(a){ var e = alerte(a); L.push([CATS[dep][a.cat], a.nom, a.ref || '', a.unite, a.pa || 0, a.pv || 0, e.q, a.seuil || 0, e.prochaine, Math.max(0, e.q) * (a.pa || 0)]); });
    var txt = '\ufeff' + L.map(function(r){ return r.map(function(x){ x = String(x == null ? '' : x); if(/^[=+\-@]/.test(x)) x = "'" + x; return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(';'); }).join('\n');
    var u = URL.createObjectURL(new Blob([txt], {type:'text/csv;charset=utf-8'})), a = document.createElement('a'); a.href = u; a.download = 'stock-' + dep + '-' + jour(maint()) + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 2000);
  };

  /* ---------------------------------------------------------------- menus */
  var ICO = '<path d="M3 7 12 2l9 5v10l-9 5-9-5zm2 1.7v7.1l6 3.4v-7.1zm14 0-6 3.4v7.1l6-3.4zM12 4.3 6 7.6l6 3.3 6-3.3z"/>';
  ICON.stp = ICO; ICON.stl = ICO; ICON.stk = ICO;
  MENU.push(['stp', 'Gestion de stock'], ['stl', 'Réactifs et consommables'], ['stk', 'Stocks et commandes']);
  var PAGES = {stp:['Gestion de stock', vService, ['pharma']], stl:['Réactifs et consommables', vService, ['examen']], stk:['Stocks et commandes', vPilote, ['daf', 'dg', 'facturation']]};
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
  css.textContent = '.sk-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}.sk-f label{display:block;font-size:13px;font-weight:600}.sk-f input,.sk-f select,.sk-f textarea{width:100%;box-sizing:border-box;margin-top:3px}.sk-f .full{grid-column:1/-1}' +
    '.sk-st{font-weight:700;font-size:13px;border-top:1px solid #e3e8ef;padding-top:6px}.sk-err{color:#b42318;font-size:13px;margin-top:8px}.sk-tabs{display:flex;gap:6px;flex-wrap:wrap}' +
    '.sk-t td,.sk-t th{vertical-align:middle}.sk-cat td{background:#f1f5f9;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:.4px}' +
    '.sk-b{display:inline-block;padding:1px 7px;border-radius:10px;font-size:11px;font-weight:700}.sk-r{background:#fde8e7;color:#b42318}.sk-o{background:#fff4e0;color:#a15c00}.sk-v{background:#e6f6ee;color:#127a46}' +
    '.sk-e{font-weight:700}.sk-e-daf,.sk-e-dg{color:#a15c00}.sk-e-validee{color:#1d4ed8}.sk-e-refusee{color:#b42318}.sk-e-recue{color:#127a46}.sk-k .sk-al b{color:#b42318}' +
    '.sk-reac{margin:10px 0;padding:8px;border:1px dashed #c8d3df;border-radius:8px}@media(max-width:600px){.sk-f{grid-template-columns:minmax(0,1fr)}}';
  document.head.appendChild(css);
})();
