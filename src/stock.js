(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.10 : GESTION DE STOCK (PHARMACIE, LABORATOIRE, IMAGERIE)
     - articles par service et par catégorie :
         pharmacie   : médicaments (principes actifs), produits réactifs, consommables
         laboratoire : produits actifs (réactifs), consommables (non actifs)
         imagerie    : produits actifs, consommables
     - prix de vente (facturé au patient) et prix d'achat, seuil d'alerte, lot, péremption,
       article actif ou retiré
     - mouvements : entrée (réception), sortie (consommation, perte, péremption), inventaire,
       délivrance à un patient (ajoutée à sa facture) ; chaque mouvement est tracé
     - alertes : ruptures, stock sous le seuil, produits périmés ou bientôt périmés
     - données : un document par hôpital pour les articles, un document par mois pour les
       mouvements ; quantités modifiées par transaction (deux postes ne s'écrasent pas)
     Méthode : ajout par-dessus, le code d'origine n'est pas modifié.
     ========================================================= */
  if(!window.PP || !PP.I || !PP.ext) return;
  var SK = window.SK = {};
  var I = PP.I, ST = I.ST;

  var SVCS = {pharma:'Pharmacie', labo:'Laboratoire', img:'Imagerie'};
  var CATS = {
    pharma:{medicament:'Médicaments (principes actifs)', reactif:'Produits réactifs', consommable:'Consommables'},
    labo:{reactif:'Produits actifs (réactifs)', consommable:'Consommables (non actifs)'},
    img:{reactif:'Produits actifs (produits de contraste…)', consommable:'Consommables (films, gel…)'}
  };
  var CAT_C = {medicament:'#2f80ed', reactif:'#8e44ad', consommable:'#0f766e'};
  var SORTIES = {conso:'Consommation du service', perte:'Perte ou casse', perime:'Produit périmé', retour:'Retour au fournisseur', autre:'Autre motif'};
  var TYPES = {entree:'Entrée', sortie:'Sortie', inventaire:'Inventaire', patient:'Délivré au patient', creation:'Création'};

  /* ---------- menu ---------- */
  ICON.stock = '<path d="M3 7 12 2l9 5v10l-9 5-9-5zm2 1.7v7.1l6 3.4v-7.1zm14 0-6 3.4v7.1l6-3.4zM12 4.3 6 7.6l6 3.3 6-3.3z"/>';
  if(!MENU.some(function(m){ return m[0] === 'stock'; })){
    var iM = MENU.findIndex(function(m){ return m[0] === 'caisse'; });
    if(iM < 0) iM = MENU.findIndex(function(m){ return m[0] === 'parc'; });
    MENU.splice(iM > -1 ? iM + 1 : MENU.length, 0, ['stock', 'Stock']);
  }
  ['pharma', 'examen', 'admin', 'daf', 'dg'].forEach(function(r){
    var m = ROLES[r] && ROLES[r].menu; if(!m || m.indexOf('stock') > -1) return;
    var i = m.indexOf('caisse'); if(i < 0) i = m.indexOf('parc');
    m.splice(i > -1 ? i + 1 : m.length, 0, 'stock');
  });

  function role(){ return USER && USER.role; }
  /* service de stock du compte connecté (pharmacie, laboratoire ou imagerie) */
  function monSvc(){ var r = role(); if(r === 'pharma') return 'pharma'; if(r === 'examen') return I.moi().ex === 'img' ? 'img' : 'labo'; return ''; }
  function svcsVisibles(){
    var c = I.cfg(), m = monSvc();
    if(m) return [m];
    return Object.keys(SVCS).filter(function(s){ return s === 'pharma' ? c.pharma !== false : s === 'labo' ? c.labo !== false : c.img !== false; });
  }
  function peutGerer(svc){ return role() === 'admin' || monSvc() === svc; }
  function peutPrix(svc){ return peutGerer(svc) || role() === 'daf'; }

  /* ---------- utilitaires ---------- */
  function F(n){ return fcfa(n || 0); }
  function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : 0; }
  function ent(v){ return Math.max(0, Math.round(num(v))); }
  function maintenant(){ return Date.now(); }
  function moisDe(ms){ return I.jourDe(ms).slice(0, 7); }
  function dateH(ms){ return I.jourFr(I.jourDe(ms)) + ' ' + I.heure(ms); }
  function lsGet(k){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }catch(e){ return null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
  function propre(o){ return JSON.parse(JSON.stringify(o)); }
  function avecDelai(p, ms){ return Promise.race([p, new Promise(function(ok, ko){ setTimeout(function(){ ko(new Error('delai')); }, ms); })]); }
  function journalS(t){ try{ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Stock : ' + t + ', par ' + USER.nom}); if(S.journal.length > 400) S.journal.length = 400; }catch(e){} }
  function joursAvant(per){ if(!per) return Infinity; var d = new Date(per + 'T23:59:59'); return Math.floor((d - new Date()) / 864e5); }

  /* =========================================================
     DONNÉES
     ========================================================= */
  var D = {ctx:'', arts:{}, unsub:null, mode:'local', mvt:{}};
  function ctx(){ return PP.hop() + '--' + PP.cle(); }
  function stockId(){ return PP.hop() + '--stock--' + PP.cle(); }
  function mvtId(m){ return PP.hop() + '--stock-mvt--' + PP.cle() + '--' + m; }
  function lsArts(){ return 'vigie.stock.' + ctx(); }
  function lsMvt(m){ return 'vigie.stock.mvt.' + ctx() + '--' + m; }
  function pret(){
    if(!S || !USER) return;
    var c = ctx(); if(D.ctx === c) return;
    if(D.unsub){ try{ D.unsub(); }catch(e){} D.unsub = null; }
    D.ctx = c; D.arts = lsGet(lsArts()) || {}; D.mvt = {};
    D.mode = PP.local() ? 'local' : 'cloud';
    if(!PP.local()) abonner(c);
  }
  async function abonner(c){
    try{
      var fb = await PP.fb(); if(D.ctx !== c) return;
      var ref = fb.fs.doc(fb.db, 'hopitaux', stockId());
      var cb = function(d){ if(D.ctx !== c) return; D.arts = (d && d.arts) || {}; Object.keys(D.arts).forEach(function(k){ if(!D.arts[k]) delete D.arts[k]; }); lsSet(lsArts(), D.arts); D.mode = 'cloud'; redessiner(); };
      if(typeof fb.fs.onSnapshot === 'function') D.unsub = fb.fs.onSnapshot(ref, function(s){ cb(s.exists() ? s.data() : null); }, function(){ D.mode = 'hors ligne'; });
      else { var t = setInterval(function(){ fb.fs.getDoc(ref).then(function(s){ cb(s.exists() ? s.data() : null); }).catch(function(){}); }, 5000); D.unsub = function(){ clearInterval(t); }; }
    }catch(e){ D.mode = 'hors ligne'; }
  }
  function articles(svc){ return Object.keys(D.arts).map(function(k){ return D.arts[k]; }).filter(function(a){ return a && (!svc || a.svc === svc); }); }
  function etatArt(a){
    var j = joursAvant(a.per);
    if(a.actif === false) return {k:'inactif', t:'Retiré', c:'#9aa5b1'};
    if(a.per && j < 0) return {k:'perime', t:'Périmé', c:'#7a1f1f'};
    if(!(a.qte > 0)) return {k:'rupture', t:'Rupture', c:'#d63b3b'};
    if(a.seuil > 0 && a.qte <= a.seuil) return {k:'bas', t:'Sous le seuil', c:'#f08c1a'};
    if(a.per && j <= 90) return {k:'bientot', t:'Périme dans ' + j + ' j', c:'#c27c0e'};
    return {k:'ok', t:'Disponible', c:'#1f9d55'};
  }

  /* Écrit un article (création, modification de la fiche ; pas la quantité) */
  async function ecrireArt(a, mvtInit){
    a.maj = maintenant(); a.majPar = USER.nom;
    if(PP.local()){
      D.arts[a.id] = a; lsSet(lsArts(), D.arts);
      if(mvtInit) noterMvtLocal(mvtInit);
      return true;
    }
    var fb = await PP.fb(), ref = fb.fs.doc(fb.db, 'hopitaux', stockId());
    if(mvtInit){
      await avecDelai(fb.fs.runTransaction(fb.db, async function(tx){
        var m = moisDe(mvtInit.t), mref = fb.fs.doc(fb.db, 'hopitaux', mvtId(m));
        await tx.get(ref);
        var o = {hopital:PP.hop(), arts:{}}; o.arts[a.id] = propre(a); tx.set(ref, o, {merge:true});
        var om = {hopital:PP.hop(), mois:m, mvt:{}}; om.mvt[mvtInit.id] = propre(mvtInit); tx.set(mref, om, {merge:true});
      }), 10000);
    } else {
      var o = {hopital:PP.hop(), arts:{}}; o.arts[a.id] = propre(a);
      await avecDelai(fb.fs.setDoc(ref, o, {merge:true}), 10000);
    }
    D.arts[a.id] = a; lsSet(lsArts(), D.arts);
    return true;
  }
  function noterMvtLocal(mv){
    var m = moisDe(mv.t), l = lsGet(lsMvt(m)) || {}; l[mv.id] = mv; lsSet(lsMvt(m), l);
    if(D.mvt[m]) D.mvt[m][mv.id] = mv;
  }
  /* Mouvements de quantité : [{id (article), delta, ...infos}] ; tout passe ou rien (transaction) */
  async function mouvements(liste){
    var t = maintenant(), m = moisDe(t);
    var mvts = liste.map(function(x){ return Object.assign({id:I.uid(), t:t, par:USER.nom}, x.info, {art:x.id, delta:x.delta}); });
    if(PP.local()){
      liste.forEach(function(x){ var a = D.arts[x.id]; if(!a) throw new Error('article'); if((a.qte || 0) + x.delta < 0) throw new Error('insuffisant:' + a.nom); });
      liste.forEach(function(x, i){ var a = D.arts[x.id]; mvts[i].av = a.qte || 0; a.qte = (a.qte || 0) + x.delta; mvts[i].ap = a.qte; a.maj = t; if(x.maj) Object.assign(a, x.maj); });
      lsSet(lsArts(), D.arts); mvts.forEach(noterMvtLocal);
      return mvts;
    }
    var fb = await PP.fb(), ref = fb.fs.doc(fb.db, 'hopitaux', stockId()), mref = fb.fs.doc(fb.db, 'hopitaux', mvtId(m));
    await avecDelai(fb.fs.runTransaction(fb.db, async function(tx){
      var s = await tx.get(ref), d = s.exists() ? s.data() : {}, arts = d.arts || {}, o = {hopital:PP.hop(), arts:{}}, om = {hopital:PP.hop(), mois:m, mvt:{}};
      var cumul = {};
      liste.forEach(function(x, i){
        var a = arts[x.id]; if(!a) throw new Error('article');
        var av = cumul[x.id] != null ? cumul[x.id] : (a.qte || 0), ap = av + x.delta;
        if(ap < 0) throw new Error('insuffisant:' + a.nom);
        cumul[x.id] = ap; mvts[i].av = av; mvts[i].ap = ap;
        o.arts[x.id] = Object.assign(o.arts[x.id] || {}, {qte:ap, maj:t}, x.maj || {});
        om.mvt[mvts[i].id] = propre(mvts[i]);
      });
      tx.set(ref, o, {merge:true}); tx.set(mref, om, {merge:true});
    }), 10000);
    mvts.forEach(function(mv){ var a = D.arts[mv.art]; if(a){ a.qte = mv.ap; a.maj = t; } });
    liste.forEach(function(x){ var a = D.arts[x.id]; if(a && x.maj) Object.assign(a, x.maj); });
    lsSet(lsArts(), D.arts); mvts.forEach(noterMvtLocal);
    return mvts;
  }
  function erreurMvt(e){
    var m = String(e && e.message || e);
    if(m.indexOf('insuffisant:') === 0) return 'Stock insuffisant : ' + m.slice(12) + '.';
    if(m === 'article') return 'Article introuvable (actualisez la page).';
    return 'Mouvement non enregistré : connexion nécessaire. Réessayez dans un instant.';
  }
  async function lireMvt(m){
    var r = Object.assign({}, lsGet(lsMvt(m)) || {});
    if(!PP.local()){
      try{ var fb = await PP.fb(), s = await avecDelai(fb.fs.getDoc(fb.fs.doc(fb.db, 'hopitaux', mvtId(m))), 10000), d = s.exists() ? s.data() : null; Object.assign(r, (d && d.mvt) || {}); }catch(e){}
    }
    D.mvt[m] = r; return r;
  }

  /* =========================================================
     PAGE « STOCK »
     ========================================================= */
  var V = {svc:'', vue:'arts', cat:'', q:'', inactifs:false, mois:''};
  function svcCourant(){ var L = svcsVisibles(); if(L.indexOf(V.svc) < 0) V.svc = L[0] || 'pharma'; return V.svc; }
  SK.svc = function(s){ V.svc = s; V.cat = ''; vStock(); };
  SK.vue = function(v){ V.vue = v; vStock(); };
  SK.cat = function(c){ V.cat = c; dessinerTable(); };
  SK.chercher = function(q){ V.q = q; dessinerTable(); };
  SK.inactifs = function(v){ V.inactifs = v; dessinerTable(); };
  function kpis(svc){
    var L = articles(svc), act = L.filter(function(a){ return a.actif !== false; }), e = act.map(etatArt);
    var val = act.reduce(function(s, a){ return s + (a.qte > 0 ? a.qte * (a.achat || a.prix || 0) : 0); }, 0);
    var n = function(k){ return e.filter(function(x){ return x.k === k; }).length; };
    var k = '<div class="pp-kpis"><div class="pp-kpi"><b>' + act.length + '</b><span>Articles actifs</span></div>';
    Object.keys(CATS[svc]).forEach(function(c){ k += '<div class="pp-kpi"><b>' + act.filter(function(a){ return a.cat === c; }).length + '</b><span>' + esc(CATS[svc][c]) + ' actifs</span></div>'; });
    k += '<div class="pp-kpi"><b style="color:' + (n('rupture') ? '#c0392b' : 'var(--navy)') + '">' + n('rupture') + '</b><span>En rupture</span></div>' +
      '<div class="pp-kpi"><b style="color:' + (n('bas') ? '#d97706' : 'var(--navy)') + '">' + n('bas') + '</b><span>Sous le seuil d\'alerte</span></div>' +
      '<div class="pp-kpi"><b style="color:' + (n('perime') + n('bientot') ? '#c0392b' : 'var(--navy)') + '">' + n('perime') + ' / ' + n('bientot') + '</b><span>Périmés / à périmer (90 j)</span></div>' +
      '<div class="pp-kpi"><b>' + F(val) + '</b><span>Valeur du stock (prix d\'achat, sinon de vente)</span></div></div>';
    return k;
  }
  function vStock(){
    var v = document.getElementById('view'); if(!v || VIEW !== 'stock') return;
    pret();
    var svc = svcCourant(), L = svcsVisibles(), lecture = !peutGerer(svc);
    var but = 'gérer le stock ' + (svc === 'pharma' ? 'de la pharmacie : médicaments (principes actifs), produits réactifs et consommables' : svc === 'labo' ? 'du laboratoire : produits actifs (réactifs) et consommables' : 'de l\'imagerie : produits actifs et consommables') + ', avec leurs prix, les entrées, les sorties et les alertes.';
    var act = lecture ? 'consulter les articles, les mouvements et les alertes' + (peutPrix(svc) ? ', modifier les prix' : '') + '.' : 'créer un article, enregistrer une entrée (réception), une sortie ou un inventaire, voir les alertes, exporter la liste.';
    v.innerHTML = intro(but, act) +
      (L.length > 1 ? '<div class="pp-tabs sk-svc">' + L.map(function(s){ return '<button class="' + (s === svc ? 'on' : '') + '" onclick="SK.svc(\'' + s + '\')">' + SVCS[s] + '</button>'; }).join('') + '</div>' : '') +
      kpis(svc) +
      '<div class="pp-tabs">' + [['arts', 'Articles'], ['alertes', 'Alertes'], ['mvt', 'Mouvements']].map(function(x){ return '<button class="' + (V.vue === x[0] ? 'on' : '') + '" onclick="SK.vue(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div><div id="sk_corps"></div>';
    var c = document.getElementById('sk_corps');
    if(V.vue === 'mvt') return vMvt(c, svc);
    if(V.vue === 'alertes') return vAlertes(c, svc);
    vArts(c, svc);
  }
  function vArts(c, svc){
    var cats = CATS[svc];
    c.innerHTML = '<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
      '<div class="sk-cats"><button class="' + (!V.cat ? 'on' : '') + '" onclick="SK.cat(\'\');SK.marquer(this)">Tous</button>' + Object.keys(cats).map(function(k){ return '<button class="' + (V.cat === k ? 'on' : '') + '" style="--c:' + CAT_C[k] + '" onclick="SK.cat(\'' + k + '\');SK.marquer(this)"><i></i>' + esc(cats[k]) + '</button>'; }).join('') + '</div>' +
      '<input class="search" id="sk_q" placeholder="Rechercher un article" value="' + esc(V.q) + '" oninput="SK.chercher(this.value)">' +
      '<label class="mute" style="font-size:13px"><input type="checkbox" ' + (V.inactifs ? 'checked' : '') + ' onchange="SK.inactifs(this.checked)"> Voir les articles retirés</label><span style="flex:1"></span>' +
      (peutGerer(svc) ? '<button class="btn pri" onclick="SK.article()">Nouvel article</button>' : '') + '<button class="btn" onclick="SK.exporter()">Exporter (CSV)</button></div><div style="overflow-x:auto" id="sk_tab"></div></div>';
    dessinerTable();
  }
  SK.marquer = function(b){ b.parentNode.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x === b); }); };
  function filtres(svc){
    var q = I.norm(V.q || '');
    return articles(svc).filter(function(a){ return (V.inactifs || a.actif !== false) && (!V.cat || a.cat === V.cat) && (!q || I.norm(a.nom + ' ' + (a.forme || '') + ' ' + (a.lot || '')).indexOf(q) > -1); })
      .sort(function(a, b){ return String(a.nom).localeCompare(String(b.nom), 'fr'); });
  }
  function dessinerTable(){
    var b = document.getElementById('sk_tab'); if(!b) return;
    var svc = svcCourant(), L = filtres(svc), g = peutGerer(svc), pp = peutPrix(svc);
    b.innerHTML = L.length ? '<table class="sk-t"><tr><th>Article</th><th>Catégorie</th><th style="text-align:right">Stock</th><th style="text-align:right">Seuil</th><th style="text-align:right">Prix de vente</th><th>Péremption</th><th>État</th><th></th></tr>' + L.map(function(a){
      var e = etatArt(a);
      return '<tr class="' + (a.actif === false ? 'sk-off' : '') + '"><td><b>' + esc(a.nom) + '</b>' + (a.forme || a.lot ? '<br><span class="mute" style="font-size:12px">' + esc([a.forme, a.lot ? 'lot ' + a.lot : ''].filter(Boolean).join(' · ')) + '</span>' : '') + '</td>' +
        '<td><span class="pill" style="--c:' + CAT_C[a.cat] + '"><i></i>' + esc((CATS[svc][a.cat] || a.cat).replace(/ \(.*\)$/, '')) + '</span></td>' +
        '<td style="text-align:right"><b style="color:' + (e.k === 'rupture' ? '#c0392b' : e.k === 'bas' ? '#d97706' : 'inherit') + '">' + (a.qte || 0) + '</b> ' + esc(a.unite || '') + '</td><td style="text-align:right">' + (a.seuil || '') + '</td>' +
        '<td style="text-align:right">' + (a.prix ? F(a.prix) : '<span class="mute">—</span>') + '</td><td>' + (a.per ? I.jourFr(a.per) : '') + '</td><td><span class="pill" style="--c:' + e.c + '"><i></i>' + e.t + '</span></td>' +
        '<td style="white-space:nowrap;text-align:right">' + (g && a.actif !== false ? '<button class="btn sm" onclick="SK.mouvement(\'' + a.id + '\',\'entree\')">Entrée</button> <button class="btn sm" onclick="SK.mouvement(\'' + a.id + '\',\'sortie\')">Sortie</button> <button class="btn sm" onclick="SK.mouvement(\'' + a.id + '\',\'inventaire\')">Inventaire</button> ' : '') + (pp ? '<button class="btn sm" onclick="SK.article(\'' + a.id + '\')">Modifier</button>' : '') + '</td></tr>';
    }).join('') + '</table>' : '<p class="mute">' + (articles(svc).length ? 'Aucun article pour ce filtre.' : 'Aucun article pour l\'instant.' + (g ? ' Cliquez sur « Nouvel article ».' : '')) + '</p>';
  }
  function vAlertes(c, svc){
    var L = articles(svc).filter(function(a){ return a.actif !== false; }), grp = {rupture:[], bas:[], perime:[], bientot:[]};
    L.forEach(function(a){ var e = etatArt(a); if(grp[e.k]) grp[e.k].push(a); if(e.k !== 'perime' && e.k !== 'bientot' && a.per && joursAvant(a.per) <= 90) grp[joursAvant(a.per) < 0 ? 'perime' : 'bientot'].push(a); });
    var bloc = function(t, l, coul, info){ return '<div class="card" style="margin-bottom:12px"><h2 style="margin-top:0;font-size:15px;color:' + coul + '">' + t + ' (' + l.length + ')</h2>' + (l.length ? '<table><tr><th>Article</th><th style="text-align:right">Stock</th><th>' + info[0] + '</th></tr>' + l.map(function(a){ return '<tr><td><b>' + esc(a.nom) + '</b> <span class="mute" style="font-size:12px">' + esc(a.forme || '') + '</span></td><td style="text-align:right">' + (a.qte || 0) + ' ' + esc(a.unite || '') + '</td><td>' + info[1](a) + '</td></tr>'; }).join('') + '</table>' : '<p class="mute">Rien à signaler.</p>') + '</div>'; };
    c.innerHTML = bloc('En rupture', grp.rupture, '#c0392b', ['Seuil', function(a){ return a.seuil || ''; }]) + bloc('Sous le seuil d\'alerte : à commander', grp.bas, '#d97706', ['Seuil', function(a){ return a.seuil; }]) +
      bloc('Périmés : à retirer', grp.perime, '#7a1f1f', ['Péremption', function(a){ return I.jourFr(a.per); }]) + bloc('Périment dans moins de 90 jours', grp.bientot, '#c27c0e', ['Péremption', function(a){ return I.jourFr(a.per) + ' (' + joursAvant(a.per) + ' j)'; }]);
  }
  async function vMvt(c, svc){
    var m = V.mois || moisDe(maintenant());
    c.innerHTML = '<div class="card"><p class="mute">Chargement des mouvements…</p></div>';
    var L = Object.keys(await lireMvt(m)).map(function(k){ return D.mvt[m][k]; }).filter(function(x){ return x && x.svc === svc; }).sort(function(a, b){ return b.t - a.t; });
    if(VIEW !== 'stock' || V.vue !== 'mvt') return;
    var mois = []; for(var i = 0; i < 12; i++){ var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); mois.push(moisDe(d.getTime())); }
    c.innerHTML = '<div class="card"><div class="row" style="gap:10px"><label class="mute">Mois <select onchange="SK.mois(this.value)">' + mois.map(function(x){ return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + x.split('-').reverse().join('/') + '</option>'; }).join('') + '</select></label></div>' +
      (L.length ? '<div style="overflow-x:auto"><table><tr><th>Date</th><th>Article</th><th>Mouvement</th><th style="text-align:right">Quantité</th><th style="text-align:right">Avant → après</th><th>Détail</th><th>Par</th></tr>' + L.map(function(x){
        return '<tr><td>' + dateH(x.t) + '</td><td>' + esc(x.nom || '') + '</td><td>' + (TYPES[x.type] || x.type) + '</td><td style="text-align:right;color:' + (x.delta < 0 ? '#c0392b' : '#1f9d55') + '"><b>' + (x.delta > 0 ? '+' : '') + x.delta + '</b></td><td style="text-align:right">' + (x.av != null ? x.av + ' → ' + x.ap : '') + '</td>' +
          '<td>' + esc([x.motif ? (SORTIES[x.motif] || x.motif) : '', x.num ? 'patient n° ' + x.num : '', x.fourn || '', x.ref ? 'réf. ' + x.ref : '', x.lot ? 'lot ' + x.lot : '', x.note || ''].filter(Boolean).join(' · ')) + '</td><td>' + esc(x.par || '') + '</td></tr>';
      }).join('') + '</table></div>' : '<p class="mute">Aucun mouvement ce mois-ci.</p>') + '</div>';
  }
  SK.mois = function(m){ V.mois = m; vStock(); };
  SK.exporter = function(){
    var svc = svcCourant(), L = filtres(svc);
    var q = function(x){ x = String(x == null ? '' : x); if(/^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
    var lignes = [['Article', 'Catégorie', 'Forme', 'Unité', 'Stock', 'Seuil', 'Prix de vente', 'Prix d\'achat', 'Lot', 'Péremption', 'État'].map(q).join(';')].concat(L.map(function(a){
      return [a.nom, CATS[svc][a.cat] || a.cat, a.forme || '', a.unite || '', a.qte || 0, a.seuil || '', a.prix || '', a.achat || '', a.lot || '', a.per ? I.jourFr(a.per) : '', etatArt(a).t].map(q).join(';');
    }));
    var b = new Blob(['\ufeff' + lignes.join('\r\n')], {type:'text/csv;charset=utf-8'}), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'stock-' + svc + '-' + I.jourDe(maintenant()) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ---------- fiche article ---------- */
  SK.article = function(id){
    var svc = svcCourant(), a = id ? D.arts[id] : null;
    if(a) svc = a.svc;
    if(!(a ? peutPrix(svc) : peutGerer(svc))) return;
    var g = peutGerer(svc), x = a || {cat:Object.keys(CATS[svc])[0], actif:true};
    var dis = g ? '' : ' disabled';
    var champ = function(id2, lab, v, t, extra){ return '<label>' + lab + '<input type="' + (t || 'text') + '" id="' + id2 + '" value="' + esc(v == null ? '' : v) + '"' + (extra || '') + '></label>'; };
    modal(a ? 'Modifier : ' + esc(a.nom) : 'Nouvel article : ' + SVCS[svc], '<div class="pp-cfg sk-form">' +
      champ('sk_nom', 'Nom de l\'article', x.nom, 'text', ' maxlength="80"' + dis) +
      '<label>Catégorie<select id="sk_cat"' + dis + '>' + Object.keys(CATS[svc]).map(function(k){ return '<option value="' + k + '"' + (x.cat === k ? ' selected' : '') + '>' + esc(CATS[svc][k]) + '</option>'; }).join('') + '</select></label>' +
      '<div class="ca-g2">' + champ('sk_forme', 'Forme ou présentation (ex. comprimé 500 mg)', x.forme, 'text', ' maxlength="60"' + dis) + champ('sk_unite', 'Unité de stock (boîte, flacon, test, pièce…)', x.unite, 'text', ' maxlength="20"' + dis) +
      champ('sk_prix', 'Prix de vente unitaire (FCFA)', x.prix || '', 'number', ' min="0" step="1"') + champ('sk_achat', 'Prix d\'achat unitaire (FCFA)', x.achat || '', 'number', ' min="0" step="1"') +
      champ('sk_seuil', 'Seuil d\'alerte (quantité)', x.seuil || '', 'number', ' min="0" step="1"' + dis) + champ('sk_lot', 'Lot', x.lot, 'text', ' maxlength="30"' + dis) +
      champ('sk_per', 'Date de péremption', x.per, 'date', dis) + (a ? '' : champ('sk_qte', 'Quantité en stock aujourd\'hui', '', 'number', ' min="0" step="1"')) + '</div>' +
      (a && g ? '<label class="opt"><input type="checkbox" id="sk_actif"' + (x.actif !== false ? ' checked' : '') + '> Article actif (décocher pour le retirer de la liste)</label>' : '') +
      (a ? '<p class="mute" style="font-size:12px">La quantité se change par une entrée, une sortie ou un inventaire (mouvement tracé).</p>' : '') + '</div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.articleOk(\'' + (id || '') + '\',\'' + svc + '\')">Enregistrer</button>');
  };
  SK.articleOk = async function(id, svc){
    var a = id ? D.arts[id] : null;
    if(!(a ? peutPrix(svc) : peutGerer(svc))) return;
    var v = function(k){ var e = document.getElementById(k); return e ? e.value : ''; }, g = peutGerer(svc);
    var n = a ? propre(a) : {id:'a' + I.uid(), svc:svc, qte:0, actif:true, cree:maintenant(), creePar:USER.nom};
    if(g){
      n.nom = String(v('sk_nom')).trim().replace(/\s+/g, ' ').slice(0, 80); n.cat = v('sk_cat'); n.forme = String(v('sk_forme')).trim().slice(0, 60); n.unite = String(v('sk_unite')).trim().slice(0, 20);
      n.seuil = ent(v('sk_seuil')); n.lot = String(v('sk_lot')).trim().slice(0, 30); n.per = /^\d{4}-\d{2}-\d{2}$/.test(v('sk_per')) ? v('sk_per') : '';
      var ac = document.getElementById('sk_actif'); if(ac) n.actif = ac.checked;
      if(!n.nom) return toast('Écrivez le nom de l\'article.');
      if(!CATS[svc][n.cat]) return toast('Choisissez la catégorie.');
      if(articles(svc).some(function(x){ return x.id !== n.id && I.norm(x.nom) === I.norm(n.nom) && I.norm(x.forme || '') === I.norm(n.forme || '') && (x.lot || '') === n.lot; })) return toast('Cet article existe déjà (même nom, forme et lot).');
    }
    n.prix = ent(v('sk_prix')); n.achat = ent(v('sk_achat'));
    var init = null;
    if(!a){ var q = ent(v('sk_qte')); n.qte = q; if(q > 0) init = {id:I.uid(), t:maintenant(), par:USER.nom, art:n.id, nom:n.nom, svc:svc, type:'creation', delta:q, av:0, ap:q, lot:n.lot}; }
    try{ await ecrireArt(n, init); }catch(e){ return toast('Article non enregistré : connexion nécessaire.'); }
    journalS((a ? 'article modifié : ' : 'article créé : ') + n.nom + ' (' + SVCS[svc] + ')');
    closeM(); toast(a ? 'Article enregistré.' : 'Article créé.'); vStock();
  };

  /* ---------- entrée, sortie, inventaire ---------- */
  SK.mouvement = function(id, type){
    var a = D.arts[id]; if(!a || !peutGerer(a.svc)) return;
    var corps = '<p style="margin-top:0"><b>' + esc(a.nom) + '</b> ' + esc(a.forme || '') + '<br><span class="mute">En stock : ' + (a.qte || 0) + ' ' + esc(a.unite || '') + '</span></p><div class="pp-cfg">';
    if(type === 'entree') corps += '<div class="ca-g2"><label>Quantité reçue<input type="number" id="sk_mq" min="1" step="1"></label><label>Fournisseur<input type="text" id="sk_mf" maxlength="60"></label><label>Bon de livraison ou facture n°<input type="text" id="sk_mr" maxlength="40"></label><label>Prix d\'achat unitaire (FCFA)<input type="number" id="sk_ma" min="0" step="1" value="' + (a.achat || '') + '"></label><label>Lot<input type="text" id="sk_ml" maxlength="30" value="' + esc(a.lot || '') + '"></label><label>Date de péremption<input type="date" id="sk_mp" value="' + esc(a.per || '') + '"></label></div>';
    if(type === 'sortie') corps += '<div class="ca-g2"><label>Quantité sortie<input type="number" id="sk_mq" min="1" step="1"></label><label>Motif<select id="sk_mm">' + Object.keys(SORTIES).map(function(k){ return '<option value="' + k + '">' + SORTIES[k] + '</option>'; }).join('') + '</select></label></div><label>Précision<input type="text" id="sk_mn" maxlength="80"></label>';
    if(type === 'inventaire') corps += '<label>Quantité comptée en rayon<input type="number" id="sk_mq" min="0" step="1" value="' + (a.qte || 0) + '"></label><label>Remarque<input type="text" id="sk_mn" maxlength="80"></label><p class="mute" style="font-size:12px">L\'écart avec le stock affiché est enregistré comme mouvement d\'inventaire.</p>';
    corps += '</div>';
    modal({entree:'Entrée en stock (réception)', sortie:'Sortie de stock', inventaire:'Inventaire'}[type], corps, '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="SK.mouvementOk(\'' + id + '\',\'' + type + '\')">Enregistrer</button>');
  };
  SK.mouvementOk = async function(id, type){
    var a = D.arts[id]; if(!a || !peutGerer(a.svc)) return;
    var v = function(k){ var e = document.getElementById(k); return e ? e.value : ''; }, q = ent(v('sk_mq')), delta, info = {svc:a.svc, nom:a.nom, type:type}, maj = null;
    if(type === 'inventaire'){ if(v('sk_mq') === '') return toast('Indiquez la quantité comptée.'); delta = q - (a.qte || 0); info.note = String(v('sk_mn')).trim().slice(0, 80); if(!delta) { closeM(); return toast('Aucun écart : rien à enregistrer.'); } }
    else {
      if(!(q > 0)) return toast('Indiquez la quantité.');
      if(type === 'sortie'){ if(q > (a.qte || 0)) return toast('Stock insuffisant : ' + (a.qte || 0) + ' ' + (a.unite || '') + ' disponibles.'); delta = -q; info.motif = v('sk_mm'); info.note = String(v('sk_mn')).trim().slice(0, 80); }
      else { delta = q; info.fourn = String(v('sk_mf')).trim().slice(0, 60); info.ref = String(v('sk_mr')).trim().slice(0, 40); info.lot = String(v('sk_ml')).trim().slice(0, 30);
        maj = {}; var pa = ent(v('sk_ma')); if(pa) maj.achat = pa; if(info.lot) maj.lot = info.lot; if(/^\d{4}-\d{2}-\d{2}$/.test(v('sk_mp'))) maj.per = v('sk_mp'); }
    }
    try{ await mouvements([{id:id, delta:delta, info:info, maj:maj}]); }catch(e){ return toast(erreurMvt(e)); }
    journalS(TYPES[type] + ' : ' + a.nom + ' (' + (delta > 0 ? '+' : '') + delta + ')');
    closeM(); toast('Mouvement enregistré. Stock : ' + D.arts[id].qte + ' ' + (a.unite || '') + '.'); vStock();
  };

  /* =========================================================
     DÉLIVRANCE AU PATIENT (pharmacie) ET PRODUITS UTILISÉS (laboratoire, imagerie)
     ========================================================= */
  function svcSalle(sal){ return sal === 'pharma' ? 'pharma' : sal === 'x:labo' ? 'labo' : sal === 'x:img' ? 'img' : ''; }
  function peutDelivrer(p){ var s = svcSalle(p.sal); return !!s && !p.fin && I.peutAgir(p) && (monSvc() === s || role() === 'admin'); }
  PP.ext.acts.push(function(p){
    if(!peutDelivrer(p)) return '';
    pret();
    return '<button class="btn" onclick="SK.delivrer(\'' + p.id + '\')">' + (p.sal === 'pharma' ? 'Délivrer des produits (stock)' : 'Produits utilisés (stock)') + '</button>';
  });
  PP.ext.corps.push(function(p){
    var L = Object.keys(p.deliv || {}).map(function(k){ return p.deliv[k]; }).sort(function(a, b){ return a.t - b.t; });
    if(!L.length || !USER || ['pharma', 'medecin', 'hospit', 'examen', 'admin', 'caisse', 'admission', 'daf'].indexOf(USER.role) < 0) return '';
    return '<div class="sk-deliv"><b>Produits délivrés ou utilisés</b>' + L.map(function(d){ return '<div>' + I.heure(d.t) + ' · ' + esc(SVCS[d.svc] || '') + ' : ' + d.items.map(function(x){ return esc(x.nom) + ' × ' + x.q; }).join(', ') + ' <span class="mute">(' + esc(d.par) + ')</span></div>'; }).join('') + '</div>';
  });
  var DL = {pid:'', svc:'', rows:1};
  function ligneDl(i, svc){
    var L = articles(svc).filter(function(a){ return a.actif !== false && a.qte > 0 && etatArt(a).k !== 'perime'; }).sort(function(a, b){ return String(a.nom).localeCompare(String(b.nom), 'fr'); });
    return '<div class="sk-dl"><select class="sk_da"><option value="">Choisir un article…</option>' + L.map(function(a){ return '<option value="' + a.id + '">' + esc(a.nom + (a.forme ? ' · ' + a.forme : '')) + ' (' + a.qte + ' ' + esc(a.unite || '') + (a.prix ? ', ' + F(a.prix) : '') + ')</option>'; }).join('') + '</select><input type="number" class="sk_dq" min="1" step="1" value="1"></div>';
  }
  SK.delivrer = function(pid){
    var p = ST.pts[pid]; if(!p || !peutDelivrer(p)) return;
    pret();
    var svc = svcSalle(p.sal); DL = {pid:pid, svc:svc};
    if(!articles(svc).some(function(a){ return a.actif !== false && a.qte > 0; })) return modal('Stock vide', '<p>Aucun article disponible dans le stock « ' + SVCS[svc] + ' ».</p><p class="mute">Créez les articles dans le menu Stock.</p>', '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="closeM();go(\'stock\')">Ouvrir le stock</button>');
    var fact = svc === 'pharma';
    modal(svc === 'pharma' ? 'Délivrer des produits' : 'Produits utilisés', '<p style="margin-top:0"><b>' + esc(p.nom) + '</b> · n° ' + esc(p.num) + '</p><div class="pp-cfg"><div id="sk_dls">' + ligneDl(0, svc) + '</div><button class="btn sm" onclick="SK.ligneDl()">+ Ajouter un article</button>' +
      (window.CA ? '<label class="opt"><input type="checkbox" id="sk_fact"' + (fact ? ' checked' : '') + '> Ajouter à la facture du patient (prix de vente)</label>' : '') + '</div>',
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" onclick="SK.delivrerOk()">Valider</button>');
  };
  SK.ligneDl = function(){ var b = document.getElementById('sk_dls'); if(b) b.insertAdjacentHTML('beforeend', ligneDl(b.children.length, DL.svc)); };
  SK.delivrerOk = async function(){
    var p = ST.pts[DL.pid]; if(!p || !peutDelivrer(p)) return;
    var rows = Array.prototype.map.call(document.querySelectorAll('#sk_dls .sk-dl'), function(r){ return {id:r.querySelector('.sk_da').value, q:ent(r.querySelector('.sk_dq').value)}; }).filter(function(r){ return r.id && r.q > 0; });
    if(!rows.length) return toast('Choisissez au moins un article et sa quantité.');
    var cumul = {};
    for(var i = 0; i < rows.length; i++){ var a = D.arts[rows[i].id]; cumul[a.id] = (cumul[a.id] || 0) + rows[i].q; if(cumul[a.id] > (a.qte || 0)) return toast('Stock insuffisant : ' + a.nom + ' (' + (a.qte || 0) + ' disponibles).'); }
    var fact = !!(document.getElementById('sk_fact') || {}).checked;
    var liste = rows.map(function(r){ var a = D.arts[r.id]; return {id:r.id, delta:-r.q, info:{svc:a.svc, nom:a.nom, type:'patient', num:p.num, fact:fact}}; });
    try{ await mouvements(liste); }catch(e){ return toast(erreurMvt(e)); }
    var items = rows.map(function(r){ var a = D.arts[r.id]; return {nom:a.nom + (a.forme ? ' ' + a.forme : ''), q:r.q, pu:a.prix || 0, art:r.id}; });
    p.deliv = p.deliv || {}; p.deliv[I.uid()] = {t:maintenant(), par:USER.nom, svc:DL.svc, items:items.map(function(x){ return {nom:x.nom, q:x.q}; })};
    var aFact = items.filter(function(x){ return x.pu > 0; });
    if(fact && window.CA && CA.ajouterLignes && aFact.length) CA.ajouterLignes(p.id, aFact.map(function(x){ return {lib:(DL.svc === 'pharma' ? 'Pharmacie : ' : SVCS[DL.svc] + ' : ') + x.nom, pu:x.pu, q:x.q, src:DL.svc, ref:x.art}; }));
    else I.ecrire(p);
    I.journal(SVCS[DL.svc] + ' : ' + items.map(function(x){ return x.nom + ' × ' + x.q; }).join(', ') + ' pour le n° ' + p.num);
    toast('Enregistré : stock mis à jour' + (fact ? ' et facture complétée' : '') + '.');
    PP.ouvrir(p.id);
  };

  /* ---------- branchement dans l'application ---------- */
  function redessiner(){
    if(!USER || VIEW !== 'stock' || document.getElementById('modal')) return;
    var a = document.activeElement; if(a && (a.id === 'sk_q')) { dessinerTable(); return; }
    vStock();
  }
  var renderSK0 = window.render;
  window.render = function(){
    if(USER && VIEW === 'stock'){
      if(!ROLES[USER.role] || ROLES[USER.role].menu.indexOf('stock') < 0){ VIEW = ROLES[USER.role].menu[0]; return renderSK0.apply(this, arguments); }
      VIEW = 'dash';
      try{ renderSK0(); }catch(e){} finally { VIEW = 'stock'; }
      try{ nav(); }catch(e){}
      var t = document.getElementById('title'); if(t && t.firstChild) t.firstChild.textContent = 'Stock' + (monSvc() ? ' : ' + SVCS[monSvc()] : '');
      var bk = document.getElementById('back'); if(bk) bk.style.display = HIST.length ? '' : 'none';
      vStock();
      return;
    }
    return renderSK0.apply(this, arguments);
  };
  var decoSK0 = window.deconnexion;
  window.deconnexion = function(){ D.ctx = ''; if(D.unsub){ try{ D.unsub(); }catch(e){} D.unsub = null; } return decoSK0.apply(this, arguments); };
  var aideSK0 = window.aide;
  window.aide = function(){
    var r = aideSK0.apply(this, arguments);
    try{
      if(!USER || !(monSvc() || role() === 'admin')) return r;
      var bd = document.querySelector('#modal .bd'); if(!bd) return r;
      var g = [{t:'Gérer le stock', e:['Menu « Stock » : la liste des articles par catégorie (médicaments, produits réactifs ou actifs, consommables).', '« Nouvel article » : nom, catégorie, prix de vente et d\'achat, seuil d\'alerte, lot, péremption.', '« Entrée » à chaque réception, « Sortie » pour une consommation ou une perte, « Inventaire » après comptage.', 'Onglet « Alertes » : ruptures, stock bas, produits périmés ou bientôt périmés.']}];
      if(monSvc() === 'pharma') g.push({t:'Délivrer au patient', e:['Cliquez sur le patient arrivé à la pharmacie, puis « Délivrer des produits ».', 'Choisissez les articles et les quantités : le stock baisse et la facture du patient est complétée.']});
      if(monSvc() === 'labo' || monSvc() === 'img') g.push({t:'Produits utilisés pour un patient', e:['Cliquez sur le patient, puis « Produits utilisés ».', 'Le stock baisse ; cochez « Ajouter à la facture » seulement si le produit est facturé à part.']});
      bd.insertAdjacentHTML('beforeend', g.map(function(s){ return '<details class="vg-det"><summary>' + s.t + '</summary><ol>' + s.e.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ol></details>'; }).join(''));
    }catch(e){}
    return r;
  };
  try{
    var ses = JSON.parse(sessionStorage.getItem('vigie.session') || 'null');
    if(USER && ROLES[USER.role] && (VIEW === 'stock' || (ses && ses.vue === 'stock')) && ROLES[USER.role].menu.indexOf('stock') > -1){ VIEW = 'stock'; render(); }
  }catch(e){}
})();
