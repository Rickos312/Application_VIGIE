(function(){
  'use strict';
  /* =========================================================
     VIGIE ajout du 30/11/2026 : PARCOURS DU PATIENT
     Accueil > Admission > Consultation > Examens > Consultation >
     Hospitalisation / Pharmacie > Sortie (par l'admission)
     - patients : nom, catégorie (homme, femme, garçon, fille), numéro du jour ;
       0.10 : téléphone et ayant droit (personne à contacter), renseignements cliniques
       du médecin vers le laboratoire et l'imagerie (visibles des seuls médecins et services d'examens) ;
       tout est effacé 24 h après la sortie (sauf compte ouvert pour paiement manquant)
     - chaque service a sa salle d'attente ; on glisse le bonhomme vers la salle suivante
     - chronomètre « Temps de parcours » et temps passé dans chaque salle (seuils réglables)
     - lits d'hospitalisation, historique anonyme (jour et mois), comptes par poste
     Méthode : ajout par-dessus, le code d'origine n'est pas modifié.
     ========================================================= */
  var PP = window.PP = {};
  /* 0.10 : points d'extension pour les modules Caisse et Stock (ajoutés par-dessus) */
  PP.ext = {corps:[], acts:[], chips:[], avantDeplacer:[], apresDeplacer:[], apresCreer:[], garder:[], recu:[], roles:{}};
  function extRun(k, args){ var r = []; (PP.ext[k] || []).forEach(function(fn){ try{ r.push(fn.apply(null, args)); }catch(e){ if(window.console) console.error(e); } }); return r; }
  var VERSION = '0.10.0';
  var FB_VER = '10.14.1';
  var FB_CONFIG = {
    apiKey: "AIzaSyC7cJ7uzGEJJot-NNNjNmoX-0mLtkO4Kbk",
    authDomain: "vigie-7309b.firebaseapp.com",
    projectId: "vigie-7309b",
    storageBucket: "vigie-7309b.firebasestorage.app",
    messagingSenderId: "1032239199748",
    appId: "1:1032239199748:web:46f00c0e9153127315a751"
  };
  var JOUR_MS = 864e5;

  /* ---------- rôles et comptes du parcours ---------- */
  var RPP = {
    accueil:   {nom:'Accueil',                     txt:"crée le patient (nom et catégorie) puis l'envoie à l'admission"},
    admission: {nom:'Admission',                   txt:"formalités et caisse, choix de la consultation, sortie du patient"},
    medecin:   {nom:'Médecin (consultation)',      txt:"reçoit le patient, demande les examens, décide de la sortie ou de l'hospitalisation"},
    secretaire:{nom:'Secrétariat médical',         txt:"suit la salle d'attente du médecin et appelle les patients"},
    examen:    {nom:'Examens (laboratoire, imagerie)', txt:"réalise les examens demandés puis renvoie le patient au médecin"},
    hospit:    {nom:'Hospitalisation',             txt:"installe le patient dans un lit et suit les lits disponibles"},
    pharma:    {nom:'Pharmacie',                   txt:"délivre les premiers médicaments"}
  };
  Object.keys(RPP).forEach(function(r){ if(!ROLES[r]) ROLES[r] = {nom:RPP[r].nom, menu:['parc', 'msg']}; });
  ['dg', 'admin', 'major', 'chef'].forEach(function(r){
    var m = ROLES[r] && ROLES[r].menu; if(!m || m.indexOf('parc') > -1) return;
    var i = m.indexOf('msg'); m.splice(i > -1 ? i + 1 : 1, 0, 'parc');
  });
  if(!MENU.some(function(m){ return m[0] === 'parc'; })){
    var iM = MENU.findIndex(function(m){ return m[0] === 'msg'; });
    MENU.splice(iM > -1 ? iM + 1 : 1, 0, ['parc', 'Parcours patient']);
  }
  ICON.parc = '<path d="M13.5 5.5a2 2 0 1 0-2-2 2 2 0 0 0 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3A7.3 7.3 0 0 0 19 13v-2a5 5 0 0 1-4.3-2.4l-1-1.6a2.1 2.1 0 0 0-1.7-1 2 2 0 0 0-.8.2L6 8.3V13h2V9.6z"/>';
  function estPP(r){ return !!RPP[r || (USER && USER.role)]; }
  /* L'administrateur organise le parcours et a la main sur tout ; le directeur général ne voit que des chiffres (sans nom) */
  function gestion(){ return !!(USER && USER.role === 'admin'); }
  function estDG(){ return !!(USER && USER.role === 'dg'); }
  function superviseur(){ return USER && ['dg', 'admin', 'major', 'chef'].indexOf(USER.role) > -1; }

  /* Tant qu'aucun établissement n'est créé dans ce navigateur, le parcours reste sur cet ordinateur (pas d'envoi en ligne) */
  function estDemo(){ return !(S && S.etab && S.etab.nom); }
  var descCompte0 = window.descCompte;
  window.descCompte = function(c){
    if(c && PP.ext.roles[c.role]) return PP.ext.roles[c.role].nom;
    if(c && RPP[c.role]){
      var x = RPP[c.role].nom;
      if((c.role === 'medecin' || c.role === 'secretaire') && c.spec) x += ' : ' + c.spec;
      if(c.role === 'examen') x += ' : ' + (c.ex === 'img' ? 'imagerie' : 'laboratoire');
      if(c.role === 'hospit' && c.svcLits){ var sv = (S.services || []).find(function(s){ return s.id === c.svcLits; }); if(sv) x += ' : ' + sv.nom; }
      return x;
    }
    return descCompte0.apply(this, arguments);
  };

  /* ---------- utilitaires ---------- */
  function norm(t){ return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function jourDe(ms){ var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function jourFr(j){ var p = String(j).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function heure(ms){ var d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function duree(ms){
    var m = Math.max(0, Math.round(ms / 60000));
    if(m < 60) return m + ' min';
    if(m < 1440) return Math.floor(m / 60) + ' h ' + pad(m % 60);
    var j = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    return j + ' j ' + h + ' h';
  }
  function dureeMin(m){ return duree((m || 0) * 60000); }
  function uidPP(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function propre(o){ return JSON.parse(JSON.stringify(o)); }
  function maintenant(){ return Date.now(); }
  function lsGet(k){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; }catch(e){ return null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
  function telOk(t){ return /^\+?[0-9][0-9 .-]{5,18}$/.test(String(t || '').trim()); }
  function telPropre(t){ return String(t || '').trim().replace(/\s+/g, ' ').slice(0, 20); }
  function txtCourt(t, n){ return String(t || '').trim().replace(/\s+/g, ' ').slice(0, n); }
  /* Qui voit les coordonnées (téléphone, ayant droit) : accueil, admission, caisse, hospitalisation, DAF, administrateur */
  function voitContact(){ return !!USER && ['accueil', 'admission', 'hospit', 'caisse', 'daf', 'admin', 'medecin', 'secretaire'].indexOf(USER.role) > -1; }
  /* Qui voit les renseignements cliniques : les médecins, les services d'examens, l'administrateur (organisation) */
  function voitClin(){ return !!USER && ['medecin', 'examen', 'admin'].indexOf(USER.role) > -1; }
  function peutEcrireClin(){ return !!USER && (USER.role === 'medecin' || USER.role === 'admin'); }
  function compteDe(login){ return (comptes() || []).find(function(c){ return c.login === login; }); }
  function moi(){ return (USER && compteDe(USER.login)) || USER || {}; }

  /* ---------- organisation du parcours (enregistrée avec l'hôpital) ---------- */
  var SEUILS_DEF = {accueil:[15, 30], admission:[20, 45], consult:[60, 120], examen:[60, 120], pharma:[20, 45]};
  var EX_LABO = ['Prise de sang', 'Bilan sanguin', "Analyse d'urine", 'Test rapide (paludisme, glycémie)'];
  var EX_IMG = ['Radiographie', 'Échographie', 'Scanner', 'IRM'];
  var DEFAUT = {k:'', c:null};
  function cfg(){
    if(!S) return null;
    var c = S.parcours;
    if(!c){
      var hk = estDemo() ? 'demo' : norm(S.etab.nom);
      if(DEFAUT.k === hk && DEFAUT.c) c = DEFAUT.c;
      else c = (DEFAUT = {k:hk, c:{configure:false, combine:false,
        specs:['Médecine générale', 'Gynécologie', 'Pédiatrie', 'Cardiologie'],
        labo:true, exLabo:EX_LABO.slice(), img:true, exImg:EX_IMG.slice(),
        hospit:true, unites:[],
        pharma:true, seuils:JSON.parse(JSON.stringify(SEUILS_DEF))}}).c;
    }
    if(!c.specs || !c.specs.length) c.specs = ['Médecine générale'];
    if(!c.exLabo) c.exLabo = EX_LABO.slice();
    if(!c.exImg) c.exImg = EX_IMG.slice();
    if(!c.unites) c.unites = [];
    if(!c.seuils) c.seuils = JSON.parse(JSON.stringify(SEUILS_DEF));
    Object.keys(SEUILS_DEF).forEach(function(k){ if(!c.seuils[k]) c.seuils[k] = SEUILS_DEF[k].slice(); });
    if(!c.cle){
      var adm = (S.comptes || []).find(function(x){ return x.role === 'admin' && x.sel; });
      c.cle = adm ? adm.sel.slice(0, 10) : 'demo';
    }
    return c;
  }
  function salleAdm(){ return cfg().combine ? 'accueil' : 'admission'; }
  function salles(){
    var c = cfg(), L = [];
    if(c.combine) L.push({id:'accueil', nom:'Accueil et Admission', type:'accueil', court:'Accueil et Admission'});
    else { L.push({id:'accueil', nom:'Accueil', type:'accueil'}); L.push({id:'admission', nom:'Admission', type:'admission'}); }
    c.specs.forEach(function(s){ L.push({id:'c:' + norm(s), nom:'Consultation ' + s, court:s, type:'consult', spec:s}); });
    if(c.labo) L.push({id:'x:labo', nom:'Laboratoire', type:'examen', ex:c.exLabo});
    if(c.img) L.push({id:'x:img', nom:'Imagerie (radiologie)', court:'Imagerie', type:'examen', ex:c.exImg});
    if(c.hospit) L.push({id:'hospit', nom:'Hospitalisation', type:'hospit'});
    if(c.pharma) L.push({id:'pharma', nom:'Pharmacie', type:'pharma'});
    return L;
  }
  function salle(id){ return salles().find(function(s){ return s.id === id; }); }
  function nomSalle(id){
    if(id === 'sortie') return 'Sortie'; if(id === 'externe') return 'Examen externe (sortie)';
    var s = salle(id); if(s) return s.nom;
    if(id === 'admission') return 'Admission';
    if(String(id).indexOf('c:') === 0) return 'Consultation';
    if(id === 'x:labo') return 'Laboratoire'; if(id === 'x:img') return 'Imagerie';
    if(id === 'hospit') return 'Hospitalisation'; if(id === 'pharma') return 'Pharmacie';
    return id;
  }
  function typeDe(id){ var s = salle(id); if(s) return s.type; if(String(id).indexOf('c:') === 0) return 'consult'; if(String(id).indexOf('x:') === 0) return 'examen'; return id; }
  /* Salles que le compte connecté prend en charge (il peut y déplacer les patients) */
  function mesSalles(){
    if(!USER) return [];
    var r = USER.role, c = moi(), L = [], ex = salles().map(function(s){ return s.id; });
    if(gestion()) return ex;
    if(r === 'accueil') L.push('accueil');
    if(r === 'admission') L.push(salleAdm());
    if(r === 'medecin' || r === 'secretaire'){
      var sp = c.spec ? 'c:' + norm(c.spec) : null;
      if(sp && ex.indexOf(sp) > -1) L.push(sp);
      else ex.forEach(function(id){ if(id.indexOf('c:') === 0) L.push(id); });
    }
    if(r === 'examen') L.push(c.ex === 'img' ? 'x:img' : 'x:labo');
    if(r === 'hospit') L.push('hospit');
    if(r === 'pharma') L.push('pharma');
    (c.postes || []).forEach(function(p){ L.push(p === 'admission' ? salleAdm() : p); });
    if(cfg().combine && L.indexOf('accueil') > -1 && L.indexOf('admission') < 0){ /* combiné : même salle */ }
    return L.filter(function(id, i){ return ex.indexOf(id) > -1 && L.indexOf(id) === i; });
  }
  function peutAgir(p){ return !!p && !p.fin && mesSalles().indexOf(p.sal) > -1; }
  function voitLits(){ return cfg().hospit && !estDG() && (superviseur() || ['medecin', 'secretaire', 'hospit', 'pharma'].indexOf(USER.role) > -1); }

  /* ---------- catégories et bonshommes ---------- */
  var CAT = {
    H:{nom:'Homme', c:'#2f80ed'}, F:{nom:'Femme', c:'#e0559a'},
    G:{nom:'Petit garçon', c:'#27ae60'}, L:{nom:'Petite fille', c:'#27ae60'}
  };
  function catDe(k){ return CAT[k] || CAT.H; }
  function bonhomme(cat, taille){
    var k = CAT[cat] ? cat : 'H', c = CAT[k].c, enfant = k === 'G' || k === 'L', fem = k === 'F' || k === 'L';
    var corps = fem
      ? '<path d="M17 17h10a3 3 0 0 1 3 2.6L33.5 35H28v12h-3.6V36h-.8v11H20V35h-5.5L14 19.6A3 3 0 0 1 17 17z" fill="' + c + '"/>'
      : '<path d="M16 17h12a4 4 0 0 1 4 4v13h-3.4v13h-4.4V36h-.4v11h-4.4V34H12V21a4 4 0 0 1 4-4z" fill="' + c + '"/>';
    var tete = '<circle cx="22" cy="9" r="6.6" fill="' + c + '"/>';
    var deco = '';
    if(k === 'F') deco = '<circle cx="22" cy="2.6" r="2.6" fill="' + c + '"/>';
    if(k === 'L') deco = '<circle cx="14.6" cy="8" r="2.6" fill="' + c + '"/><circle cx="29.4" cy="8" r="2.6" fill="' + c + '"/>';
    if(k === 'G') deco = '<path d="M15.6 6.6a6.6 6.6 0 0 1 12.8 0h3.4v1.8H15.6z" fill="#1e7d45"/>';
    var g = deco + tete + corps;
    if(enfant) g = '<g transform="translate(5.5 12.5) scale(.75)">' + g + '</g>';
    return '<svg class="pp-bh" viewBox="0 0 44 50" aria-hidden="true">' + g + '</svg>';
  }
  function icoSalle(type){
    var P = {
      accueil:'<path d="M12 2a4 4 0 1 1-4 4 4 4 0 0 1 4-4zm0 10c4.4 0 8 2 8 4.5V20H4v-3.5C4 14 7.6 12 12 12z"/>',
      admission:'<path d="M3 5h18v4H3zm0 6h18v8H3zm3 2v2h6v-2z"/>',
      consult:'<path d="M6 3v6a4 4 0 0 0 8 0V3h-2v6a2 2 0 0 1-4 0V3zm4 13v1a5 5 0 0 0 10 0v-3.3a2.5 2.5 0 1 0-2 0V17a3 3 0 0 1-6 0v-1z"/>',
      examen:'<path d="M9 2h6v2h-1v5l5 9a2 2 0 0 1-1.8 3H6.8A2 2 0 0 1 5 18l5-9V4H9zm1.3 12-2.5 5h8.4l-2.5-5z"/>',
      hospit:'<path d="M2 7h2v7h8V9h7a3 3 0 0 1 3 3v8h-2v-3H4v3H2zm5 1a2.5 2.5 0 1 1-2.5 2.5A2.5 2.5 0 0 1 7 8z"/>',
      pharma:'<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
      sortie:'<path d="M10 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9v-2h9V5h-9zm-1 5 4 4-4 4v-3H3v-2h6z"/>',
      externe:'<path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14zM5 5h6v2H5v12h12v-6h2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>'
    };
    return '<span class="pp-ico"><svg viewBox="0 0 24 24">' + (P[type] || P.consult) + '</svg></span>';
  }

  /* =========================================================
     DONNÉES : patients du moment (en ligne, en direct) et historique anonyme
     ========================================================= */
  var ST = {ctx:'', pts:{}, cpt:{}, pending:{}, pret:false, prem:true, mode:'local', unsub:null, fb:null, histCache:{}, drag:null, saisie:'', vue:'salles', tout:false, histMode:'jour', histJour:'', histMois:'', hist:null, timer:null, lastSal:{}};
  PP.ST = ST;
  function hopId(){ return estDemo() ? 'demo' : norm(S.etab.nom); }
  function ctxCle(){ return hopId() + '--' + cfg().cle; }
  function lsCle(){ return 'vigie.parcours.' + ctxCle(); }
  function liveId(){ return hopId() + '--parcours--' + cfg().cle; }
  function histId(j){ return hopId() + '--parcours-hist--' + cfg().cle + '--' + j; }
  function sauverLocal(){ lsSet(lsCle(), {pts:ST.pts, cpt:ST.cpt, pending:ST.pending}); }

  async function firebasePP(){
    if(ST.fb) return ST.fb;
    if(estDemo()) throw new Error('demo');
    var base = new URL('vendor/firebase/' + FB_VER + '/', location.href).href;
    var m = await Promise.race([Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js')]),
      new Promise(function(ok, ko){ setTimeout(function(){ ko(new Error('delai')); }, 15000); })]);
    // 0.9.2 : une seule application Firebase (celle de VIGIE), pour partager la session d'authentification
    var apps = (m[0].getApps && m[0].getApps()) || [], app = apps.find(function(a){ return a.name === '[DEFAULT]'; });
    if(!app) app = m[0].initializeApp(FB_CONFIG);
    ST.fb = {fs:m[1], db:m[1].getFirestore(app)};
    return ST.fb;
  }
  function refDoc(id){ return ST.fb.fs.doc(ST.fb.db, 'hopitaux', id); }

  /* Prépare les données de l'hôpital ouvert (appelé à chaque affichage et toutes les 20 s) */
  function aLaPage(){ var m = USER && ROLES[USER.role] && ROLES[USER.role].menu; return !!(m && (m.indexOf('parc') > -1 || m.indexOf('caisse') > -1)); }
  function preparer(){
    if(!S || !USER || !aLaPage()) return;
    var cle = ctxCle();
    if(ST.ctx === cle) return;
    if(ST.unsub){ try{ ST.unsub(); }catch(e){} ST.unsub = null; }
    ST.ctx = cle; ST.prem = true; ST.recu = false; ST.lastSal = {}; ST.histCache = {}; ST.hist = null;
    var l = lsGet(lsCle()) || {};
    ST.pts = l.pts || {}; ST.cpt = l.cpt || {}; ST.pending = l.pending || {};
    ST.mode = estDemo() ? 'local' : 'cloud';
    nettoyer();
    ST.pret = true;
    noterSalles(true);
    if(!estDemo()) abonner(cle);
  }
  async function abonner(cle){
    try{
      var fb = await firebasePP();
      if(ST.ctx !== cle) return;
      var ref = refDoc(liveId());
      var cb = function(d){ if(ST.ctx === cle) recevoir(d); };
      if(typeof fb.fs.onSnapshot === 'function') ST.unsub = fb.fs.onSnapshot(ref, function(s){ cb(s.exists() ? s.data() : null); }, function(){ ST.mode = 'hors ligne'; majEtat(); });
      else { var t = setInterval(function(){ fb.fs.getDoc(ref).then(function(s){ cb(s.exists() ? s.data() : null); }).catch(function(){}); }, 4000); ST.unsub = function(){ clearInterval(t); }; }
      envoyerAttente();
    }catch(e){ ST.mode = 'hors ligne'; majEtat(); }
  }
  function recevoir(d){
    var pts = (d && d.pts) || {};
    Object.keys(pts).forEach(function(k){ if(!pts[k]) delete pts[k]; });
    Object.keys(ST.pending).forEach(function(id){ if(ST.pts[id] && !pts[id]) pts[id] = ST.pts[id]; });
    ST.pts = pts; ST.cpt = (d && d.cpt) || ST.cpt || {}; ST.mode = 'cloud';
    sauverLocal(); nettoyer();
    if(!ST.recu){ ST.recu = true; noterSalles(false); } else arrivees();
    redessiner(); extRun('recu', []);
  }
  /* Écrit un patient (création, déplacement, correction) */
  function ecrire(p){
    p.maj = maintenant(); ST.pts[p.id] = p; ST.pending[p.id] = 1; sauverLocal();
    if(estDemo()){ delete ST.pending[p.id]; sauverLocal(); diffuserLocal(); return; }
    envoyer(p.id);
  }
  async function envoyer(id){
    try{
      var fb = await firebasePP(), o = {hopital:hopId(), maj:new Date().toISOString(), pts:{}};
      o.pts[id] = ST.pts[id] ? propre(ST.pts[id]) : fb.fs.deleteField();
      await fb.fs.setDoc(refDoc(liveId()), o, {merge:true});
      delete ST.pending[id]; sauverLocal();
    }catch(e){ ST.mode = 'hors ligne'; majEtat(); }
  }
  function envoyerAttente(){ Object.keys(ST.pending).forEach(function(id){ envoyer(id); }); }
  function effacer(id){
    delete ST.pts[id]; ST.pending[id] = 1; sauverLocal();
    if(estDemo()){ delete ST.pending[id]; sauverLocal(); diffuserLocal(); return; }
    envoyer(id);
  }
  /* Numéro du jour : un compteur partagé par tous les postes (transaction en ligne) */
  async function numeroter(p){
    var j = p.jour;
    if(!estDemo()){
      try{
        var fb = await firebasePP(), ref = refDoc(liveId());
        var n = await Promise.race([fb.fs.runTransaction(fb.db, async function(tx){
          var s = await tx.get(ref), d = s.exists() ? s.data() : {}, k = ((d.cpt || {})[j] || 0) + 1;
          p.n = k; p.num = jourFr(j).slice(0, 5) + '-' + k;
          var o = {hopital:hopId(), maj:new Date().toISOString(), cpt:{}, pts:{}};
          o.cpt[j] = k; o.pts[p.id] = propre(p);
          tx.set(ref, o, {merge:true});
          return k;
        }), new Promise(function(ok, ko){ setTimeout(function(){ ko(new Error('delai')); }, 8000); })]);
        ST.cpt[j] = n; ST.pts[p.id] = p; sauverLocal();
        return true;
      }catch(e){ /* hors ligne : numérotation locale, envoi plus tard */ }
    }
    var k = Math.max(ST.cpt[j] || 0, maxNum(j)) + 1;
    ST.cpt[j] = k; p.n = k; p.num = jourFr(j).slice(0, 5) + '-' + k;
    ecrire(p); return true;
  }
  function maxNum(j){ var m = 0; Object.keys(ST.pts).forEach(function(k){ var p = ST.pts[k]; if(p && p.jour === j && p.n > m) m = p.n; }); return m; }
  /* Entre onglets du même navigateur (établissement pas encore créé) */
  function diffuserLocal(){ try{ localStorage.setItem('vigie.parcours.signal', String(maintenant())); }catch(e){} }
  window.addEventListener('storage', function(e){
    if(!ST.pret || !e.key) return;
    if(e.key === 'vigie.parcours.signal' || e.key === lsCle()){
      if(!estDemo()) return;
      var l = lsGet(lsCle()) || {}; ST.pts = l.pts || {}; ST.cpt = l.cpt || {};
      arrivees(); redessiner(); extRun('recu', []);
    }
  });

  /* Historique anonyme : un document par jour, sans nom */
  function enregistrement(p){
    var et = (p.etapes || []).map(function(e){
      var f = e.t1 || p.fin || maintenant(), pc = e.pc && e.pc < f ? e.pc : 0;
      return {s:e.s, nom:nomSalle(e.s), att:Math.round(((pc || f) - e.t0) / 60000), pec:pc ? Math.round((f - pc) / 60000) : 0, d:Math.round((f - e.t0) / 60000), par:e.par || '', h:e.t0};
    });
    return {num:p.num, n:p.n, cat:p.cat, motif:p.motif || 'consult', spec:p.spec || '', ex:p.exTous || [], arr:p.cree, fin:p.fin || 0,
      tot:Math.round(((p.fin || maintenant()) - p.cree) / 60000), issue:p.issue || '', hosp:(p.etapes || []).some(function(e){ return e.s === 'hospit'; }), et:et};
  }
  function histLocalCle(){ return 'vigie.parcours.hist.' + ctxCle(); }
  function archiver(p){
    var r = enregistrement(p), loc = lsGet(histLocalCle()) || {};
    loc[p.jour] = loc[p.jour] || {}; loc[p.jour][p.id] = r;
    var jours = Object.keys(loc).sort(); while(jours.length > 62){ delete loc[jours.shift()]; }
    lsSet(histLocalCle(), loc);
    delete ST.histCache[p.jour];
    if(estDemo()) return;
    firebasePP().then(function(fb){ var o = {hopital:hopId(), jour:p.jour, recs:{}}; o.recs[p.id] = r; return fb.fs.setDoc(refDoc(histId(p.jour)), o, {merge:true}); }).catch(function(){});
  }
  /* Le nom s'efface 24 h après la sortie ; le numéro et les temps restent dans l'historique */
  function nettoyer(){
    var t = maintenant();
    Object.keys(ST.pts).forEach(function(id){
      var p = ST.pts[id]; if(!p) return;
      if(p.fin && t - Math.max(p.fin, p.solde || 0) > JOUR_MS){
        if(!p.archive){ p.archive = 1; archiver(p); }
        if(extRun('garder', [p]).some(function(x){ return x === true; })) return;
        effacer(id);
      }
    });
  }

  function salleSpec(id){ var s = salle(id); return s ? s.spec : ''; }

  /* =========================================================
     ACTIONS
     ========================================================= */
  function etapeCourante(p){ return (p.etapes || [])[(p.etapes || []).length - 1] || null; }
  function lireContact(pre){
    var g = function(k){ var e = document.getElementById(pre + k); return e ? e.value : ''; };
    return {tel:g('tel'), adn:g('adn'), adl:g('adl'), adt:g('adt')};
  }
  /* Vérifie les coordonnées saisies ; renvoie un message d'erreur ou '' */
  function erreurContact(k){
    if(k.tel.trim() && !telOk(k.tel)) return 'Téléphone du patient incorrect (chiffres, espaces, + au début).';
    if(k.adt.trim() && !telOk(k.adt)) return "Téléphone de l'ayant droit incorrect (chiffres, espaces, + au début).";
    if(k.adt.trim() && k.tel.trim() && telPropre(k.adt).replace(/\D/g, '') === telPropre(k.tel).replace(/\D/g, '')) return "Le numéro de l'ayant droit doit être différent de celui du patient.";
    return '';
  }
  function appliquerContact(p, k){
    p.tel = telPropre(k.tel);
    p.ad = (k.adn.trim() || k.adt.trim()) ? {nom:txtCourt(k.adn, 60), lien:txtCourt(k.adl, 30), tel:telPropre(k.adt)} : null;
  }
  ST.contact = {tel:'', adn:'', adl:'', adt:''};
  PP.creer = async function(cat, force){
    var inp = document.getElementById('pp_nom'), nom = (inp ? inp.value : ST.saisie || '').trim().replace(/\s+/g, ' ');
    if(!nom){ toast('Écrivez le nom du patient, puis choisissez la catégorie.'); if(inp) inp.focus(); return; }
    if(nom.length > 60) nom = nom.slice(0, 60);
    if(mesSalles().indexOf('accueil') < 0) return toast("Seul l'accueil crée les patients.");
    var k = document.getElementById('pp_tel') ? lireContact('pp_') : ST.contact, err = erreurContact(k);
    if(err) return toast(err);
    if(!k.adt.trim() && !force){
      ST.contact = k;
      return modal('Ayant droit non renseigné', '<p>Aucun <b>ayant droit</b> (personne à contacter) pour <b>' + esc(nom) + '</b>.</p><p class="mute" style="font-size:13px">Son numéro sert à prévenir la famille en cas d\'hospitalisation, ou si le patient part sans payer. Vous pourrez le compléter plus tard (accueil ou admission).</p>',
        '<button class="btn" onclick="closeM();var e=document.getElementById(\'pp_adt\');if(e)e.focus()">Le renseigner</button><button class="btn pri" onclick="closeM();PP.creer(\'' + cat + '\',1)">Créer sans ayant droit</button>');
    }
    var t = maintenant(), p = {id:uidPP(), nom:nom, cat:cat, jour:jourDe(t), cree:t, sal:'accueil', motif:'consult', paye:'', spec:'', ex:[], exTous:[], lit:null, fin:0, issue:'', formalites:false, aSortir:false,
      etapes:[{s:'accueil', t0:t, t1:0, pc:t, par:USER.nom, env:''}], creePar:USER.nom};
    appliquerContact(p, k);
    if(inp) inp.value = ''; ST.saisie = ''; ST.contact = {tel:'', adn:'', adl:'', adt:''};
    ['pp_tel', 'pp_adn', 'pp_adl', 'pp_adt'].forEach(function(x){ var e = document.getElementById(x); if(e) e.value = ''; });
    await numeroter(p);
    extRun('apresCreer', [p]);
    journalPP('Patient créé : n° ' + p.num + ' (' + CAT[cat].nom + ')');
    toast('Patient n° ' + p.num + ' créé : glissez-le vers ' + (cfg().combine ? 'la consultation' : "l'admission") + '.');
    ST.lastSal[p.id] = p.sal; redessiner(p.id);
    if(inp) inp.focus();
  };
  function journalPP(t){ try{ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Parcours patient : ' + t + ', par ' + USER.nom}); if(S.journal.length > 400) S.journal.length = 400; }catch(e){} }

  /* Demande de déplacement (glisser-déposer ou bouton « Envoyer vers ») */
  PP.demander = function(id, dest){
    var p = ST.pts[id]; if(!p) return;
    if(!peutAgir(p)) return toast("Ce patient est dans une autre salle : seul le service qui l'accueille peut le déplacer.");
    if(dest === p.sal) return;
    if(extRun('avantDeplacer', [p, dest]).some(function(x){ return x === true; })) return;
    var t = typeDe(dest);
    if(t === 'examen') return choisirExamens(id, dest);
    if(dest === 'hospit' && !(p.lit && litLibrePour(p, p.lit))) return choisirLit(id, null);
    if(dest === 'externe') return modal('Examen à faire à l\'extérieur', '<p><b>' + esc(p.nom) + '</b> (n° ' + esc(p.num) + ') va faire son examen dans un autre établissement. Son parcours se termine ici (sortie).</p><p class="mute" style="font-size:13px">À son retour avec les résultats, l\'accueil le recrée : nouveau numéro, et l\'admission choisit le motif « Dépôt de résultats ».</p>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="closeM();PP.deplacer(\'' + id + '\',\'externe\')">Confirmer la sortie</button>');
    PP.deplacer(id, dest);
  };
  PP.deplacer = function(id, dest, extra){
    var p = ST.pts[id]; if(!p || !peutAgir(p)) return;
    extra = extra || {};
    var t = maintenant(), cur = etapeCourante(p), de = p.sal;
    if(cur){ cur.t1 = t; if(!cur.pc) cur.pc = 0; if(!cur.par && estPP()) cur.par = USER.nom; }
    if(typeDe(de) === 'admission' || (de === 'accueil' && cfg().combine && dest !== 'sortie')) p.formalites = true;
    if(dest === 'sortie' || dest === 'externe'){
      p.fin = t; p.sal = 'fin'; p.issue = dest === 'externe' ? 'externe' : ((p.etapes || []).some(function(e){ return e.s === 'hospit'; }) ? 'hospit' : 'sortie');
      p.lit = null; p.aSortir = false;
      extRun('apresDeplacer', [p, de, dest, extra]);
      p.archive = 1; archiver(p); ecrire(p);
      journalPP('Sortie du n° ' + p.num + ' après ' + duree(t - p.cree));
      toast('Sortie enregistrée : temps de parcours ' + duree(t - p.cree) + '.');
      redessiner(); return;
    }
    var tp = typeDe(dest);
    if(tp === 'consult') p.spec = salleSpec(dest) || p.spec;
    if(tp === 'examen'){ p.ex = extra.ex || []; p.exP = extra.prec || ''; (p.ex || []).forEach(function(x){ if(p.exTous.indexOf(x) < 0) p.exTous.push(x); }); }
    if(tp === 'examen' && extra.clin){ p.clin = p.clin || {}; p.clin[uidPP()] = {t:t, par:USER.nom, dest:dest, ex:(p.ex || []).slice(), txt:extra.clin}; }
    if(dest === 'hospit' && extra.lit) p.lit = extra.lit;
    if(dest === 'hospit' && extra.sansLit) p.lit = null;
    if(typeDe(dest) === 'admission' || (dest === 'accueil' && cfg().combine)){
      if((p.etapes || []).some(function(e){ return typeDe(e.s) === 'consult'; })){ p.aSortir = true; p.lit = null; }
    }
    if(dest === 'accueil' && !cfg().combine) p.lit = null;
    p.etapes.push({s:dest, t0:t, t1:0, pc:0, par:'', env:USER.nom, ex:tp === 'examen' ? (p.ex || []).slice() : undefined});
    p.sal = dest;
    extRun('apresDeplacer', [p, de, dest, extra]);
    ecrire(p);
    ST.lastSal[p.id] = dest;
    journalPP('n° ' + p.num + ' envoyé vers ' + nomSalle(dest));
    redessiner();
  };
  PP.prendre = function(id){
    var p = ST.pts[id], e = p && etapeCourante(p); if(!e || !peutAgir(p)) return;
    e.pc = maintenant(); e.par = USER.nom; ecrire(p); closeM(); redessiner();
    toast('Pris en charge par ' + USER.nom + '.');
  };
  PP.motif = function(id){
    var p = ST.pts[id]; if(!p || !peutAgir(p)) return;
    var m = document.getElementById('pp_motif'), y = document.getElementById('pp_paye');
    p.motif = m ? m.value : p.motif; p.paye = y ? y.value : p.paye; ecrire(p); toast('Motif enregistré.'); PP.ouvrir(id);
  };
  PP.corriger = function(id){
    var p = ST.pts[id]; if(!p || !peutAgir(p)) return;
    var n = document.getElementById('pp_cnom'), c = document.querySelector('input[name="pp_ccat"]:checked');
    if(n && n.value.trim()) p.nom = n.value.trim().slice(0, 60);
    if(c) p.cat = c.value;
    if(document.getElementById('pp_ktel')){ var k = lireContact('pp_k'), err = erreurContact(k); if(err) return toast(err); appliquerContact(p, k); }
    ecrire(p); closeM(); redessiner(); toast('Patient corrigé.');
  };
  PP.annuler = function(id){
    var p = ST.pts[id]; if(!p || !peutAgir(p) || p.sal !== 'accueil') return;
    modal('Annuler ce patient ?', '<p>Le patient <b>' + esc(p.nom) + '</b> (n° ' + esc(p.num) + ') sera retiré du parcours. À utiliser seulement en cas d\'erreur de saisie.</p>',
      '<button class="btn" onclick="PP.ouvrir(\'' + id + '\')">Retour</button><button class="btn dan" onclick="PP.annulerOk(\'' + id + '\')">Retirer le patient</button>');
  };
  PP.annulerOk = function(id){ var p = ST.pts[id]; if(!p) return closeM(); journalPP('n° ' + p.num + ' retiré (erreur de saisie)'); effacer(id); closeM(); redessiner(); toast('Patient retiré.'); };
  PP.envoyerSel = function(id){ var s = document.getElementById('pp_dest'); if(!s || !s.value) return toast('Choisissez la salle.'); closeM(); PP.demander(id, s.value); };

  /* Choix des examens (en glissant vers le laboratoire ou l'imagerie) */
  function choisirExamens(id, dest){
    var p = ST.pts[id], s = salle(dest); if(!p || !s) return;
    modal('Examens demandés : ' + esc(s.nom),
      '<p style="margin-top:0"><b>' + esc(p.nom) + '</b> · n° ' + esc(p.num) + '</p><p class="mute" style="font-size:13px">Cochez le ou les examens.' + (peutEcrireClin() ? ' Vous pouvez joindre des renseignements cliniques : seuls le service d\'examens et les médecins les verront.' : ' Seul le titre est affiché au service.') + '</p>' +
      '<div class="pp-chk">' + s.ex.map(function(x, i){ return '<label><input type="checkbox" name="pp_ex" value="' + esc(x) + '"' + (i === 0 && s.ex.length === 1 ? ' checked' : '') + '> ' + esc(x) + '</label>'; }).join('') + '</div>' +
      '<label class="pp-cfg" style="display:block">Précision (facultatif, par exemple « de la tête »)<input type="text" id="pp_exp" maxlength="30"></label>' +
      (peutEcrireClin() ? '<label class="pp-cfg" style="display:block">Renseignements cliniques pour le ' + (dest === 'x:img' ? 'service d\'imagerie' : 'laboratoire') + ' (facultatif)<textarea id="pp_clin" maxlength="1000" rows="4" placeholder="Motif de la demande, signes cliniques, hypothèse diagnostique, traitement en cours, antécédents utiles, consignes…"></textarea></label>' : ''),
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="PP.examensOk(\'' + id + '\',\'' + dest + '\')">Envoyer au ' + (dest === 'x:img' ? 'service d\'imagerie' : 'laboratoire') + '</button>');
  }
  PP.examensOk = function(id, dest){
    var ex = Array.prototype.map.call(document.querySelectorAll('input[name="pp_ex"]:checked'), function(x){ return x.value; });
    if(!ex.length) return toast('Cochez au moins un examen.');
    var pr = (document.getElementById('pp_exp') || {}).value || '', base = ex.slice();
    if(pr.trim()) ex = ex.map(function(x, i){ return i === ex.length - 1 ? x + ' ' + pr.trim() : x; });
    var cl = peutEcrireClin() ? String((document.getElementById('pp_clin') || {}).value || '').trim().slice(0, 1000) : '';
    closeM(); PP.deplacer(id, dest, {ex:ex, exBase:base, prec:pr.trim(), clin:cl});
  };

  /* ---------- lits : chaque service déclare ses lits, le major confirme ----------
     S.litsSvc[serviceId] = {lits:[{id, nom, passage, hs}], seq, conf:{par, le, nb} | null, majPar, majLe} */
  function litsSvc(){ if(!S.litsSvc) S.litsSvc = {}; return S.litsSvc; }
  function unites(){
    var LS = (S && S.litsSvc) || {};
    return (S.services || []).filter(function(s){ var d = LS[s.id]; return d && d.lits && d.lits.length; }).map(function(s){ var d = LS[s.id]; return {id:s.id, nom:s.nom, lits:d.lits, conf:d.conf, d:d}; });
  }
  function svcDe(sid){ return (S.services || []).find(function(s){ return s.id === sid; }); }
  function majorDe(sid){ var s = svcDe(sid); return s && (comptes() || []).some(function(c){ return c.role === 'major' && c.svc === s.nom && c.actif !== false; }); }
  /* qui déclare les lits d'un service : son chef, son major, le compte Hospitalisation (du service ou de tout l'hôpital), l'administrateur */
  function peutDeclarer(sid){
    if(!USER) return false;
    if(gestion()) return true;
    if((USER.role === 'chef' || USER.role === 'major') && USER.sid === sid) return true;
    if(USER.role === 'hospit'){ var c = moi(); return !c.svcLits || c.svcLits === sid; }
    return false;
  }
  /* qui confirme : le major du service (ou le chef s'il n'y a pas de major) */
  function peutConfirmer(sid){ return !!USER && USER.sid === sid && (USER.role === 'major' || (USER.role === 'chef' && !majorDe(sid))); }
  function servicesDeclarables(){ return (S.services || []).filter(function(s){ return peutDeclarer(s.id); }); }
  function occupation(){
    var o = {};
    Object.keys(ST.pts).forEach(function(k){ var p = ST.pts[k]; if(p && !p.fin && p.lit) o[p.lit.u + '#' + p.lit.n] = p; });
    return o;
  }
  function litLibrePour(p, lit){ var o = occupation()[lit.u + '#' + lit.n]; return !o || o.id === p.id; }
  function nbLits(sid){
    var tot = 0, occ = 0, pas = 0, O = occupation();
    unites().forEach(function(u){ if(sid && u.id !== sid) return; u.lits.forEach(function(l){ if(l.hs) return; tot++; if(l.passage) pas++; if(O[u.id + '#' + l.id]) occ++; }); });
    return {tot:tot, occ:occ, libres:Math.max(0, tot - occ), passage:pas};
  }
  var CHOIX = {u:null, n:0};
  function choisirLit(id, unite){
    var p = ST.pts[id], U = unites(); if(!p) return;
    if(!U.length) return modal('Aucun lit déclaré', '<p>Aucun service n\'a encore déclaré ses lits. Le patient peut être envoyé en hospitalisation « en attente de lit ».</p><p class="mute" style="font-size:13px">Chaque service déclare ses lits dans Parcours patient &gt; Lits (chef de service ou compte Hospitalisation), puis le major confirme.</p>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="closeM();PP.deplacer(\'' + id + '\',\'hospit\',{sansLit:true})">En attente de lit</button>');
    var u = unite || (p.lit && p.lit.u) || U[0].id, occ = occupation(), un = U.find(function(x){ return x.id === u; }) || U[0];
    CHOIX = {u:un.id, n:0};
    var lits = un.lits.map(function(l){
      var o = occ[un.id + '#' + l.id], libre = (!o || o.id === p.id) && !l.hs;
      if(l.hs) return '<div class="pp-lit occ hs" style="opacity:.5;cursor:not-allowed"><b>' + esc(l.nom) + '</b><span class="mute">Hors service</span></div>';
      return libre ? '<div class="pp-lit libre choix" id="pp_l' + l.id + '" onclick="PP.choixLit(' + l.id + ')"><b>' + esc(l.nom) + '</b><span class="et">Libre</span>' + (l.passage ? '<span class="mute">Lit de passage</span>' : '') + '</div>'
        : '<div class="pp-lit occ" style="opacity:.6;cursor:not-allowed"><b>' + esc(l.nom) + '</b><span class="et"><span class="pp-dot" style="--c:' + catDe(o.cat).c + '"></span>Occupé</span></div>';
    }).join('');
    modal('Hospitalisation : choisir le service et le lit',
      '<p style="margin-top:0"><b>' + esc(p.nom) + '</b> · n° ' + esc(p.num) + '</p>' +
      '<div class="pp-tabs">' + U.map(function(x){ var l = nbLits(x.id).libres; return '<button class="' + (x.id === un.id ? 'on' : '') + '" onclick="PP.uniteLit(\'' + id + '\',\'' + x.id + '\')">' + esc(x.nom) + ' · ' + l + ' libre' + (l > 1 ? 's' : '') + '</button>'; }).join('') + '</div>' +
      (un.conf ? '' : '<div class="pp-note" style="margin:-4px 0 8px">Lits de ce service pas encore confirmés par le major.</div>') +
      '<div class="pp-lits">' + (lits || '<span class="mute">Aucun lit dans ce service.</span>') + '</div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn" onclick="closeM();PP.deplacer(\'' + id + '\',\'hospit\',{sansLit:true})">En attente de lit</button><button class="btn pri" onclick="PP.litOk(\'' + id + '\')">Installer dans ce lit</button>');
  }
  PP.uniteLit = function(id, u){ choisirLit(id, u); };
  PP.choixLit = function(n){ CHOIX.n = n; document.querySelectorAll('.pp-lit.choix').forEach(function(e){ e.classList.toggle('on', e.id === 'pp_l' + n); }); };
  PP.litOk = function(id){
    var p = ST.pts[id]; if(!p) return closeM();
    if(!CHOIX.n) return toast('Cliquez sur un lit libre.');
    var lit = {u:CHOIX.u, n:CHOIX.n}; closeM();
    if(p.sal === 'hospit'){ p.lit = lit; ecrire(p); redessiner(); toast('Lit attribué.'); return; }
    PP.deplacer(id, 'hospit', {lit:lit});
  };
  PP.changerLit = function(id){ choisirLit(id, null); };
  function nomLit(l){
    if(!l) return '';
    var s = svcDe(l.u), d = ((S && S.litsSvc) || {})[l.u], b = d && (d.lits || []).find(function(x){ return x.id === l.n; });
    return (s ? s.nom.replace(/\s*\(.*\)$/, '') : 'Service') + ', ' + (b ? b.nom : 'lit ' + l.n);
  }
  /* « Libérer le lit » : le patient quitte l'établissement sans passer par l'admission */
  var MOTIFS_LIB = {transfert:'Transfert vers un autre établissement', deces:'Décès', contre_avis:'Sortie contre avis médical', fugue:'Départ sans autorisation', autre:'Autre motif'};
  function peutLiberer(p){ return !!p && !p.fin && !!p.lit && (peutAgir(p) || peutDeclarer(p.lit.u)); }
  PP.liberer = function(id){
    var p = ST.pts[id]; if(!peutLiberer(p)) return;
    modal('Libérer le lit', '<p><b>' + esc(p.nom) + '</b> (n° ' + esc(p.num) + ') · ' + esc(nomLit(p.lit)) + '</p><p class="mute" style="font-size:13px">Le lit redevient libre et le parcours du patient se termine. Pour une sortie normale, envoyez plutôt le patient à l\'admission.</p>' +
      '<div class="pp-cfg"><label>Motif<select id="pp_lib">' + Object.keys(MOTIFS_LIB).map(function(k){ return '<option value="' + k + '">' + MOTIFS_LIB[k] + '</option>'; }).join('') + '</select></label></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="PP.libererOk(\'' + id + '\')">Libérer le lit</button>');
  };
  PP.libererOk = function(id){
    var p = ST.pts[id]; if(!peutLiberer(p)) return closeM();
    var m = (document.getElementById('pp_lib') || {}).value || 'autre', t = maintenant(), cur = etapeCourante(p), lit = nomLit(p.lit);
    if(cur){ cur.t1 = t; if(!cur.par) cur.par = USER.nom; }
    p.fin = t; p.sal = 'fin'; p.issue = m; p.lit = null; p.aSortir = false; p.archive = 1;
    archiver(p); ecrire(p); closeM();
    journalPP('Lit libéré (' + lit + ') : n° ' + p.num + ', ' + MOTIFS_LIB[m]);
    toast('Lit libéré : ' + MOTIFS_LIB[m] + '.'); redessiner();
  };

  /* =========================================================
     AFFICHAGE
     ========================================================= */
  function niveau(p){
    if(p.fin) return 0;
    var e = etapeCourante(p), t = typeDe(p.sal), s = cfg().seuils[t];
    if(!e || !s) return 0;
    var m = (maintenant() - e.t0) / 60000;
    return m >= s[1] ? 2 : m >= s[0] ? 1 : 0;
  }
  function jeton(p, opts){
    opts = opts || {};
    var e = etapeCourante(p), lv = niveau(p), drag = peutAgir(p) ? 1 : 0, t = typeDe(p.sal), chip = '';
    if(t === 'examen' && p.ex && p.ex.length) chip = '<span class="chip">' + esc(p.ex.join(', ')) + '</span>';
    else if(p.aSortir) chip = '<span class="chip v">Sortie : formalités</span>';
    else if(p.motif === 'resultats') chip = '<span class="chip r">Dépôt de résultats' + (p.paye ? ' · ' + esc(p.paye) : '') + '</span>';
    else if((t === 'admission' || (t === 'accueil' && cfg().combine)) && p.spec) chip = '<span class="chip">' + esc(p.spec) + '</span>';
    if((t === 'hospit' || t === 'pharma') && p.lit) chip += '<span class="chip v">' + esc(nomLit(p.lit)) + '</span>';
    if(t === 'examen' && voitClin() && p.clin && Object.keys(p.clin).length) chip += '<span class="chip c">Renseignements cliniques</span>';
    chip += extRun('chips', [p]).join('');
    var titre = p.nom + ' · n° ' + p.num + ' · ' + catDe(p.cat).nom + (p.spec ? ' · ' + p.spec : '') + (p.ex && p.ex.length && t === 'examen' ? ' · ' + p.ex.join(', ') : '') + ' · Temps de parcours ' + duree(maintenant() - p.cree);
    return '<div class="pp-tok l' + lv + (e && e.pc && !p.fin ? ' pc' : '') + (opts.nouv ? ' nouv' : '') + '" data-pid="' + p.id + '" data-drag="' + drag + '" title="' + esc(titre) + '">' +
      bonhomme(p.cat) + '<span class="nm">' + esc(p.nom) + '</span><span class="no">N° ' + esc(String(p.n)) + '</span>' +
      '<span class="tp" data-tot="' + p.cree + '">' + duree((p.fin || maintenant()) - p.cree) + '</span>' +
      (e && !p.fin ? '<span class="ic" data-ici="' + e.t0 + '">ici ' + duree(maintenant() - e.t0) + '</span>' : '') + chip + '</div>';
  }
  function patientsDe(sid){
    return Object.keys(ST.pts).map(function(k){ return ST.pts[k]; }).filter(function(p){ return p && !p.fin && p.sal === sid; })
      .sort(function(a, b){ return (etapeCourante(a) || {}).t0 - (etapeCourante(b) || {}).t0; });
  }
  function enCours(){ return Object.keys(ST.pts).map(function(k){ return ST.pts[k]; }).filter(function(p){ return p && !p.fin; }); }
  function sortisDuJour(){ var j = jourDe(maintenant()); return Object.keys(ST.pts).map(function(k){ return ST.pts[k]; }).filter(function(p){ return p && p.fin && jourDe(p.fin) === j; }); }
  function svcHospit(){ return USER && USER.role === 'hospit' ? moi().svcLits || '' : ''; }
  function carteSalle(s, mine, nouv, sansCadre){
    var L = patientsDe(s.id);
    if(mine && s.id === 'hospit' && svcHospit()) L = L.filter(function(p){ return !p.lit || p.lit.u === svcHospit(); });
    var att = L.length ? duree(L.reduce(function(a, p){ return a + (maintenant() - etapeCourante(p).t0); }, 0) / L.length) : '';
    var sub = '';
    if(s.type === 'hospit'){ var b = nbLits(mine ? svcHospit() || undefined : undefined); sub = '<div class="sub">Lits libres : <b>' + b.libres + '</b> sur ' + b.tot + '</div>'; }
    else if(L.length) sub = '<div class="sub">Temps moyen dans la salle : ' + att + '</div>';
    var form = '';
    if(mine && s.id === 'accueil'){
      var kc = ST.contact || {}, ci = function(id, ph, v, ml, t){ return '<input id="' + id + '" placeholder="' + ph + '" maxlength="' + ml + '" autocomplete="off"' + (t ? ' type="tel" inputmode="tel"' : '') + ' value="' + esc(v || '') + '" oninput="PP.ST.contact.' + id.slice(3) + '=this.value">'; };
      form = '<div class="pp-new"><input id="pp_nom" placeholder="Nom du patient" maxlength="60" autocomplete="off" value="' + esc(ST.saisie) + '" oninput="PP.ST.saisie=this.value" onkeydown="if(event.key===\'Enter\'){event.preventDefault();}">' +
        '<div class="pp-contact">' + ci('pp_tel', 'Tél. du patient', kc.tel, 20, 1) + '<span class="t" style="grid-column:span 3;margin:0">Ayant droit (personne à contacter) :</span>' + ci('pp_adn', 'Nom de l\'ayant droit', kc.adn, 60) + ci('pp_adl', 'Lien (épouse, fils…)', kc.adl, 30) + ci('pp_adt', 'Tél. de l\'ayant droit', kc.adt, 20, 1).replace('<input', '<input style="grid-column:span 2"') + '</div>' +
        '<div class="cats">' + Object.keys(CAT).map(function(k){ return '<button class="pp-cat" style="--c:' + CAT[k].c + '" onclick="PP.creer(\'' + k + '\')"><i></i>' + CAT[k].nom + '</button>'; }).join('') + '</div></div>';
    }
    return '<div class="pp-salle pp-drop' + (mine && !sansCadre ? ' mine' : '') + (form ? ' pp-acc' : '') + '" data-s="' + s.id + '"><div class="hd">' + icoSalle(s.type) + '<b>' + esc(s.nom) + '</b><span class="n">' + L.length + '</span></div>' + sub + form +
      '<div class="bd">' + (L.length ? L.map(function(p){ return jeton(p, {nouv:nouv && nouv[p.id]}); }).join('') : '<span class="vide">' + (mine ? 'Aucun patient en attente.' : 'Personne.') + '</span>') + '</div></div>';
  }
  function destinations(){
    var mes = mesSalles(), L = salles().filter(function(s){ return mes.indexOf(s.id) < 0 || mes.length > 1; });
    var h = L.map(function(s){
      var n = patientsDe(s.id).length;
      return '<div class="pp-dest pp-drop" data-s="' + s.id + '">' + icoSalle(s.type) + '<b>' + esc(s.court || s.nom) + '<small>' + n + ' en attente' + (s.type === 'hospit' ? ' · ' + nbLits().libres + ' lits libres' : '') + '</small></b></div>';
    }).join('');
    var tp = mes.map(typeDe);
    if(tp.indexOf('consult') > -1 || gestion()) h += '<div class="pp-dest pp-drop ext" data-s="externe">' + icoSalle('externe') + '<b>Examen à l\'extérieur<small>bon d\'examen, sortie directe</small></b></div>';
    if(mes.indexOf(salleAdm()) > -1 || gestion()) h += '<div class="pp-dest pp-drop fin" data-s="sortie">' + icoSalle('sortie') + '<b>Sortie<small>fin du parcours</small></b></div>';
    return h;
  }
  function legende(){
    return '<div class="pp-leg">' + Object.keys(CAT).filter(function(k){ return k !== 'L'; }).map(function(k){ return '<span><i style="--c:' + CAT[k].c + '"></i>' + (k === 'G' ? 'Enfant' : CAT[k].nom) + '</span>'; }).join('') +
      '<span><i class="sq" style="--c:#f0a24a"></i>Attente longue (seuil orange)</span><span><i class="sq" style="--c:#d63b3b"></i>Attente trop longue (seuil rouge)</span><span><i style="--c:#1f9d55"></i>Pris en charge</span></div>';
  }
  function etatLigne(){
    if(estDemo()) return '<span class="mute" style="font-size:12px">Les patients sont enregistrés sur cet ordinateur.</span>';
    return '<span class="mute" style="font-size:12px" id="pp_etat">' + (ST.mode === 'cloud' ? 'En direct avec tous les postes de l\'hôpital.' : 'Hors ligne : les changements partiront dès que la connexion revient.') + '</span>';
  }
  function majEtat(){ var e = document.getElementById('pp_etat'); if(e) e.outerHTML = etatLigne(); }
  function sonActif(){ var v = lsGet('vigie.parcours.son.' + (USER && USER.login)); return v === null ? true : !!v; }
  PP.basculerSon = function(){ lsSet('vigie.parcours.son.' + USER.login, !sonActif()); dessinerBarre(); if(sonActif()) bip(); };
  function bip(){
    try{
      var A = window.AudioContext || window.webkitAudioContext; if(!A) return;
      var a = PP._ac || (PP._ac = new A()), t = a.currentTime;
      [[660, 0], [880, .16]].forEach(function(x){ var o = a.createOscillator(), g = a.createGain(); o.frequency.value = x[0]; g.gain.setValueAtTime(.0001, t + x[1]); g.gain.exponentialRampToValueAtTime(.12, t + x[1] + .02); g.gain.exponentialRampToValueAtTime(.0001, t + x[1] + .22); o.connect(g); g.connect(a.destination); o.start(t + x[1]); o.stop(t + x[1] + .25); });
    }catch(e){}
  }
  /* Arrivée d'un patient dans une de mes salles : petit son + message */
  function noterSalles(init){ Object.keys(ST.pts).forEach(function(k){ var p = ST.pts[k]; if(p) ST.lastSal[k] = p.fin ? 'fin' : p.sal; }); if(init) ST.prem = false; }
  var NOUV = {};
  function arrivees(){
    if(gestion()) return noterSalles(false);
    var mes = mesSalles(), n = [];
    Object.keys(ST.pts).forEach(function(k){
      var p = ST.pts[k]; if(!p || p.fin) return;
      var avant = ST.lastSal[k];
      if(avant !== p.sal && mes.indexOf(p.sal) > -1 && avant !== undefined || (avant === undefined && !ST.prem && mes.indexOf(p.sal) > -1 && p.sal !== 'accueil')) n.push(p);
    });
    noterSalles(false);
    if(!n.length || !USER) return;
    n.forEach(function(p){ NOUV[p.id] = maintenant(); });
    if(sonActif()) bip();
    toast(n.length === 1 ? 'Nouveau patient : ' + n[0].nom + ' (n° ' + n[0].n + ') arrive en ' + nomSalle(n[0].sal) + '.' : n.length + ' nouveaux patients dans votre salle.');
  }

  /* ---------- page « Parcours patient » ---------- */
  function onglets(){
    if(estDG()){ ST.vue = 'hist'; return '<div class="pp-tabs"><button class="on">Historique</button></div>'; }
    var L = [['salles', 'Salles d\'attente']];
    if(voitLits()) L.push(['lits', 'Lits']);
    if(superviseur()) L.push(['hist', 'Historique']);
    if(gestion()) L.push(['org', 'Organisation']);
    if(!L.some(function(x){ return x[0] === ST.vue; })) ST.vue = 'salles';
    return '<div class="pp-tabs">' + L.map(function(x){ return '<button class="' + (ST.vue === x[0] ? 'on' : '') + '" onclick="PP.vue(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join('') + '</div>';
  }
  PP.vue = function(v){ ST.vue = v; ST.hist = null; vParcours(); };
  function vParcours(){
    preparer();
    var v = document.getElementById('view'); if(!v) return;
    var but = {
      salles:"suivre en direct chaque patient, de l'accueil à la sortie, et le temps qu'il passe dans chaque salle. Seuls le nom, la catégorie, le numéro du jour et les coordonnées (téléphone, ayant droit) sont enregistrés ; tout est effacé 24 h après la sortie.",
      lits:"voir les lits d'hospitalisation libres et occupés, service par service. Chaque service déclare ses lits réels (chef de service ou compte Hospitalisation) et son major confirme le nombre.",
      hist:"mesurer les temps d'attente et de parcours, jour par jour et mois par mois, pour améliorer l'accueil des patients. Aucun nom n'est conservé : seulement le numéro et les temps.",
      org:"décrire le parcours de votre établissement : services présents, consultations, examens sur place, lits, seuils d'attente, et créer les comptes des postes."
    };
    var act = {
      salles: mesSalles().length ? 'glisser un patient (cliquer sans lâcher) et le déposer dans la salle suivante, ou cliquer sur lui pour voir tout son parcours.' : 'cliquer sur un patient pour voir son parcours et le temps passé à chaque étape.',
      lits:'cliquer sur un lit occupé pour voir le patient ou libérer le lit (transfert, décès…), déclarer les lits de votre service, confirmer leur nombre (major).', hist:'changer de jour ou de mois, comparer avec le mois précédent, exporter la liste.', org:"enregistrer l'organisation, puis créer les comptes de l'accueil, de l'admission, des médecins et des services."
    };
    var tete = onglets();
    if(estDG()){ but.hist = "suivre l'activité de l'établissement : nombre de patients, temps d'attente et de parcours, jour par jour et mois par mois. Aucun nom n'est affiché : seulement le numéro du jour et les temps."; }
    v.innerHTML = intro(but[ST.vue] || but.salles, act[ST.vue] || act.salles) + tete + '<div id="pp_corps"></div>';
    dessinerCorps();
  }
  function dessinerCorps(){
    var c = document.getElementById('pp_corps'); if(!c) return;
    if(estDG()){ c.innerHTML = litsDirection() + '<div id="pp_dghist"></div>'; return vHist(document.getElementById('pp_dghist')); }
    if(ST.vue === 'lits') return vLits(c);
    if(ST.vue === 'hist') return vHist(c);
    if(ST.vue === 'org') return vOrg(c);
    vSalles(c);
  }
  function kpis(){
    var L = enCours(), so = sortisDuJour(), j = jourDe(maintenant()), arr = Object.keys(ST.pts).map(function(k){ return ST.pts[k]; }).filter(function(p){ return p && p.jour === j; });
    var moy = L.length ? L.reduce(function(a, p){ return a + maintenant() - p.cree; }, 0) / L.length : 0;
    var rouge = L.filter(function(p){ return niveau(p) === 2; }).length;
    var hosp = L.filter(function(p){ return p.sal === 'hospit' || p.lit; }).length;
    return '<div class="pp-kpis"><div class="pp-kpi"><b>' + L.length + '</b><span>Patients dans l\'hôpital</span></div>' +
      '<div class="pp-kpi"><b>' + arr.length + '</b><span>Arrivés aujourd\'hui</span></div>' +
      '<div class="pp-kpi"><b>' + (L.length ? duree(moy) : '0 min') + '</b><span>Temps de parcours moyen (en cours)</span></div>' +
      '<div class="pp-kpi"><b style="color:' + (rouge ? '#c0392b' : 'var(--navy)') + '">' + rouge + '</b><span>Attentes trop longues</span></div>' +
      (cfg().hospit ? '<div class="pp-kpi"><b>' + hosp + '</b><span>Hospitalisés · ' + nbLits().libres + ' lits libres</span></div>' : '') +
      '<div class="pp-kpi"><b>' + so.length + '</b><span>Sortis aujourd\'hui</span></div></div>';
  }
  function dessinerBarre(){
    var b = document.getElementById('pp_barre'); if(!b) return;
    var mes = mesSalles();
    b.innerHTML = etatLigne() + '<span class="sp"></span>' +
      (mes.length && !gestion() ? '<label class="pp-son" style="font-size:13px"><input type="checkbox" ' + (ST.tout ? 'checked' : '') + ' onchange="PP.ST.tout=this.checked;PP.redessiner()"> Voir tout le parcours</label>' : '') +
      (mes.length ? '<button class="btn sm" onclick="PP.basculerSon()">' + (sonActif() ? 'Son à l\'arrivée : activé' : 'Son à l\'arrivée : coupé') + '</button>' : '');
  }
  function vSalles(c){
    var mes = mesSalles();
    if(!cfg().configure && gestion() && !estDemo()){
      c.insertAdjacentHTML('beforeend', '<div class="pp-warn"><b>Mettez en place le parcours de votre établissement.</b> Indiquez les services présents (accueil et admission séparés ou combinés, consultations, laboratoire, imagerie, lits), puis créez les comptes des postes. <button class="btn sm pri" style="margin-left:8px" onclick="PP.vue(\'org\')">Organiser le parcours</button></div>');
    }
    c.insertAdjacentHTML('beforeend', '<div class="pp-bar" id="pp_barre"></div><div id="pp_kpi"></div>' + legende() + '<div id="pp_plateau"></div>');
    dessinerBarre();
    dessinerPlateau();
  }
  function dessinerPlateau(){
    var c = document.getElementById('pp_plateau'); if(!c) return;
    var k = document.getElementById('pp_kpi'); if(k) k.innerHTML = superviseur() ? kpis() : '';
    var mes = mesSalles(), h = '', nouv = {};
    Object.keys(NOUV).forEach(function(id){ if(maintenant() - NOUV[id] < 4000) nouv[id] = 1; else delete NOUV[id]; });
    if(mes.length && !gestion()){
      h += '<div class="pp-h3">' + (mes.length > 1 ? 'Mes salles' : 'Ma salle d\'attente') + '</div><div class="pp-board">' + mes.map(function(id){ return carteSalle(salle(id), true, nouv); }).join('') + '</div>';
      h += '<div class="pp-h3" style="margin-top:16px">Envoyer vers : glissez le patient sur la salle</div><div class="pp-dests">' + destinations() + '</div>';
      if(ST.tout) h += '<div class="pp-h3">Tout le parcours</div><div class="pp-board">' + salles().filter(function(s){ return mes.indexOf(s.id) < 0; }).map(function(s){ return carteSalle(s, false, nouv); }).join('') + '</div>';
    } else {
      if(gestion()) h += '<div class="pp-h3">Déposer en fin de parcours</div><div class="pp-dests">' + '<div class="pp-dest pp-drop ext" data-s="externe">' + icoSalle('externe') + '<b>Examen à l\'extérieur<small>bon d\'examen, sortie directe</small></b></div><div class="pp-dest pp-drop fin" data-s="sortie">' + icoSalle('sortie') + '<b>Sortie<small>fin du parcours</small></b></div></div>';
      h += '<div class="pp-board">' + salles().map(function(s){ return carteSalle(s, gestion(), nouv, true); }).join('') + '</div>';
    }
    var so = sortisDuJour().sort(function(a, b){ return b.fin - a.fin; });
    if(so.length) h += '<div class="pp-h3" style="margin-top:16px">Sortis aujourd\'hui (' + so.length + ')</div><div class="card" style="padding:10px"><div class="pp-board" style="grid-template-columns:repeat(auto-fill,minmax(100px,1fr))">' + so.slice(0, 60).map(function(p){ return jeton(p); }).join('') + '</div></div>';
    c.innerHTML = h;
  }
  /* Redessine sans perdre une saisie ou un glisser en cours */
  var aRedessiner = false;
  function redessiner(){
    if(USER && VIEW === 'dash'){ majTuile(); return; }
    if(!USER || VIEW !== 'parc') return;
    if(estDG()) return;
    if(ST.drag){ aRedessiner = true; return; }
    if(ST.vue === 'salles'){ if(!document.getElementById('pp_plateau')) return vParcours(); dessinerPlateau(); dessinerBarre(); return; }
    if(ST.vue === 'lits' && !document.getElementById('modal')) dessinerLitsVue();
  }
  PP.redessiner = redessiner;
  /* Les chronomètres avancent toutes les 20 s */
  setInterval(function(){
    if(!USER) return;
    if(!aLaPage()) return;
    try{ preparer(); nettoyer(); if(Object.keys(ST.pending).length && !estDemo()) envoyerAttente(); }catch(e){}
    if(VIEW !== 'parc' || ST.drag) return;
    var t = maintenant();
    document.querySelectorAll('.pp-tok [data-tot]').forEach(function(e){ var tok = e.closest('.pp-tok'), p = ST.pts[tok.dataset.pid]; if(p && !p.fin) e.textContent = duree(t - p.cree); });
    document.querySelectorAll('.pp-tok [data-ici]').forEach(function(e){ e.textContent = 'ici ' + duree(t - +e.dataset.ici); });
    document.querySelectorAll('.pp-tok').forEach(function(tok){ var p = ST.pts[tok.dataset.pid]; if(!p) return; var lv = niveau(p); tok.classList.remove('l0', 'l1', 'l2'); tok.classList.add('l' + lv); });
    var k = document.getElementById('pp_kpi'); if(k && superviseur()) k.innerHTML = kpis();
  }, 20000);

  /* ---------- fenêtre du patient : tout son parcours ---------- */
  PP.ouvrir = function(id){
    var p = ST.pts[id]; if(!p) return;
    var t = maintenant(), cur = etapeCourante(p), agir = peutAgir(p);
    var lignes = (p.etapes || []).map(function(e, i){
      var f = e.t1 || p.fin || t, enC = !e.t1 && !p.fin;
      var att = e.pc ? e.pc - e.t0 : (enC ? f - e.t0 : 0);
      return '<tr class="' + (enC ? 'cur' : '') + '"><td>' + (i + 1) + '. ' + esc(nomSalle(e.s)) + (e.ex && e.ex.length ? '<br><span class="mute" style="font-size:12px">' + esc(e.ex.join(', ')) + '</span>' : '') + '</td><td>' + heure(e.t0) + '</td><td>' + (e.pc ? heure(e.pc) : (enC ? '<span class="mute">en attente</span>' : '')) + '</td><td>' + duree(f - e.t0) + (enC ? ' (en cours)' : '') + '</td><td>' + esc(e.par || '') + '</td></tr>';
    }).join('');
    if(p.fin) lignes += '<tr><td>' + (p.issue === 'externe' ? 'Sortie (examen à l\'extérieur)' : MOTIFS_LIB[p.issue] ? 'Sortie : ' + MOTIFS_LIB[p.issue] : 'Sortie') + '</td><td>' + heure(p.fin) + '</td><td></td><td></td><td></td></tr>';
    var lieu = p.fin ? 'Sorti à ' + heure(p.fin) : esc(nomSalle(p.sal)) + ' depuis ' + duree(t - cur.t0);
    var corps = '<div class="pp-head">' + bonhomme(p.cat) + '<div><b>' + esc(p.nom) + '</b><div class="mute">N° ' + esc(p.num) + ' · ' + catDe(p.cat).nom + (p.spec ? ' · Consultation ' + esc(p.spec) : '') + (p.motif === 'resultats' ? ' · Dépôt de résultats' + (p.paye ? ' (' + esc(p.paye) + ')' : '') : '') + '</div>' +
      '<div style="margin-top:4px"><span class="pill" style="--c:' + (niveau(p) === 2 ? '#d63b3b' : niveau(p) === 1 ? '#f08c1a' : '#1f9d55') + '"><i></i>' + lieu + '</span> <span class="pill" style="--c:#0f766e"><i></i>Temps de parcours : ' + duree((p.fin || t) - p.cree) + '</span>' + (p.lit ? ' <span class="pill" style="--c:#5b7a99"><i></i>' + esc(nomLit(p.lit)) + '</span>' : '') + '</div></div></div>' +
      (p.exTous && p.exTous.length ? '<p style="margin:6px 0"><b>Examens demandés :</b> ' + esc(p.exTous.join(', ')) + '</p>' : '') +
      '<div style="overflow-x:auto"><table class="pp-tl"><tr><th>Étape</th><th>Arrivée</th><th>Pris en charge</th><th>Durée (attente comprise)</th><th>Par</th></tr>' + lignes + '</table></div>';
    if(voitContact()) corps += blocContact(p);
    if(voitClin()) corps += blocClin(p);
    corps += extRun('corps', [p]).join('');
    var acts = '';
    if(agir){
      var mes = mesSalles(), dests = salles().filter(function(s){ return s.id !== p.sal; });
      if(cur && !cur.pc) acts += '<button class="btn pri" onclick="PP.prendre(\'' + id + '\')">Prendre en charge</button>';
      acts += '<span class="row" style="gap:6px"><select id="pp_dest" style="padding:7px;border-radius:8px;border:1px solid #cfd9e2"><option value="">Envoyer vers…</option>' + dests.map(function(s){ return '<option value="' + s.id + '">' + esc(s.nom) + '</option>'; }).join('') +
        (typeDe(p.sal) === 'consult' || gestion() ? '<option value="externe">Examen à l\'extérieur (sortie)</option>' : '') + (mes.indexOf(salleAdm()) > -1 || gestion() ? '<option value="sortie">Sortie</option>' : '') + '</select><button class="btn" onclick="PP.envoyerSel(\'' + id + '\')">Envoyer</button></span>';
      if(typeDe(p.sal) === 'admission' || (p.sal === 'accueil' && cfg().combine)){
        corps += '<div class="pp-cfg" style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end;margin-top:12px"><label>Motif<select id="pp_motif"><option value="consult"' + (p.motif !== 'resultats' ? ' selected' : '') + '>Consultation</option><option value="resultats"' + (p.motif === 'resultats' ? ' selected' : '') + '>Dépôt de résultats</option></select></label>' +
          '<label>Paiement<select id="pp_paye"><option value="">Non précisé</option><option' + (p.paye === 'payant' ? ' selected' : '') + ' value="payant">Payant</option><option' + (p.paye === 'gratuit' ? ' selected' : '') + ' value="gratuit">Gratuit</option></select></label><button class="btn" onclick="PP.motif(\'' + id + '\')">Enregistrer</button></div>';
      }
      if(p.sal === 'accueil'){
        corps += '<div class="pp-cfg" style="margin-top:12px"><label>Corriger le nom<input type="text" id="pp_cnom" value="' + esc(p.nom) + '" maxlength="60"></label><div class="pp-chk">' + Object.keys(CAT).map(function(k){ return '<label><input type="radio" name="pp_ccat" value="' + k + '"' + (p.cat === k ? ' checked' : '') + '> ' + CAT[k].nom + '</label>'; }).join('') + '</div></div>';
        corps += '<div class="pp-cfg pp-kgrid">' + champsContact('pp_k', p) + '</div>';
        acts += '<button class="btn" onclick="PP.corriger(\'' + id + '\')">Enregistrer la correction</button><button class="btn dan" onclick="PP.annuler(\'' + id + '\')">Erreur de saisie</button>';
      }
      if(p.sal === 'hospit' && unites().length) acts += '<button class="btn" onclick="PP.changerLit(\'' + id + '\')">' + (p.lit ? 'Changer de lit' : 'Attribuer un lit') + '</button>';
      if(typeDe(p.sal) === 'consult' && peutEcrireClin()) acts += '<button class="btn" onclick="PP.clinique(\'' + id + '\')">Renseignements cliniques</button>';
    } else if(!p.fin) corps += '<p class="mute" style="font-size:12px;margin-top:10px">Ce patient est pris en charge par le service « ' + esc(nomSalle(p.sal)) + ' » : lui seul peut l\'envoyer à l\'étape suivante.</p>';
    if(peutLiberer(p)) acts += '<button class="btn dan" onclick="PP.liberer(\'' + id + '\')">Libérer le lit (transfert, décès…)</button>';
    if(p.sal !== 'accueil' && peutCompleterContact(p)) acts += '<button class="btn" onclick="PP.contact(\'' + id + '\')">' + (p.ad && p.ad.tel ? 'Modifier l\'ayant droit' : 'Compléter l\'ayant droit') + '</button>';
    acts += extRun('acts', [p]).join('');
    modal('Parcours du patient', corps + (acts ? '<div class="pp-acts">' + acts + '</div>' : ''), '<button class="btn pri" onclick="closeM()">Fermer</button>');
  };

  /* ---------- 0.10 : coordonnées du patient et ayant droit ---------- */
  function champsContact(pre, p){
    var ad = p.ad || {}, ci = function(k, lab, v, ml, t){ return '<label>' + lab + '<input id="' + pre + k + '" maxlength="' + ml + '"' + (t ? ' type="tel" inputmode="tel"' : '') + ' value="' + esc(v || '') + '"></label>'; };
    return ci('tel', 'Téléphone du patient', p.tel, 20, 1) + ci('adn', 'Ayant droit : nom', ad.nom, 60) + ci('adl', 'Lien avec le patient', ad.lien, 30) + ci('adt', 'Téléphone de l\'ayant droit', ad.tel, 20, 1);
  }
  function lienTel(t){ var n = String(t || '').replace(/[^0-9+]/g, ''); return n ? '<a href="tel:' + esc(n) + '">' + esc(t) + '</a>' : ''; }
  function blocContact(p){
    var ad = p.ad || {};
    return '<div class="pp-kbox"><b>Coordonnées</b><span>Patient : ' + (p.tel ? lienTel(p.tel) : '<i class="mute">non renseigné</i>') + '</span>' +
      '<span>Ayant droit : ' + (ad.tel || ad.nom ? esc(ad.nom || '') + (ad.lien ? ' (' + esc(ad.lien) + ')' : '') + (ad.tel ? ' · ' + lienTel(ad.tel) : '') : '<i class="pp-manque">à compléter</i>') + '</span></div>';
  }
  function peutCompleterContact(p){ return !!USER && ['accueil', 'admission', 'caisse', 'daf', 'hospit', 'admin'].indexOf(USER.role) > -1 && (!p.fin || (PP.ext.garder || []).some(function(fn){ try{ return fn(p); }catch(e){ return false; } })); }
  PP.contact = function(id){
    var p = ST.pts[id]; if(!p || !peutCompleterContact(p)) return;
    modal('Coordonnées et ayant droit', '<p style="margin-top:0"><b>' + esc(p.nom) + '</b> · n° ' + esc(p.num) + '</p><div class="pp-cfg pp-kgrid">' + champsContact('pp_m', p) + '</div><p class="mute" style="font-size:12px">L\'ayant droit est appelé en cas d\'hospitalisation, ou si le patient part sans régler sa facture.</p>',
      '<button class="btn" onclick="PP.ouvrir(\'' + id + '\')">Retour</button><button class="btn pri" onclick="PP.contactOk(\'' + id + '\')">Enregistrer</button>');
  };
  PP.contactOk = function(id){
    var p = ST.pts[id]; if(!p || !peutCompleterContact(p)) return;
    var k = lireContact('pp_m'), err = erreurContact(k); if(err) return toast(err);
    appliquerContact(p, k); ecrire(p); journalPP('Coordonnées du n° ' + p.num + ' mises à jour'); toast('Coordonnées enregistrées.'); PP.ouvrir(id);
  };

  /* ---------- 0.10 : renseignements cliniques du médecin pour le laboratoire et l'imagerie ---------- */
  function blocClin(p){
    var L = Object.keys(p.clin || {}).map(function(k){ return p.clin[k]; }).sort(function(a, b){ return a.t - b.t; });
    if(USER.role === 'examen'){ var mien = moi().ex === 'img' ? 'x:img' : 'x:labo'; L = L.filter(function(c){ return !c.dest || c.dest === mien; }); }
    if(!L.length) return '';
    return '<div class="pp-clin"><b>Renseignements cliniques du médecin</b>' + L.map(function(c){
      return '<div class="it"><div class="mute" style="font-size:12px">' + heure(c.t) + ' · ' + esc(c.par || '') + ' → ' + esc(nomSalle(c.dest)) + (c.ex && c.ex.length ? ' · ' + esc(c.ex.join(', ')) : '') + '</div><div class="tx">' + esc(c.txt) + '</div></div>';
    }).join('') + '<div class="mute" style="font-size:11px">Confidentiel : visible des médecins et du service d\'examens seulement ; effacé avec le patient.</div></div>';
  }
  PP.clinique = function(id){
    var p = ST.pts[id]; if(!p || !peutEcrireClin() || (!peutAgir(p) && !gestion())) return;
    var dests = salles().filter(function(s){ return s.type === 'examen'; });
    if(!dests.length) return toast("Aucun laboratoire ni service d'imagerie dans le parcours.");
    modal('Renseignements cliniques', '<p style="margin-top:0"><b>' + esc(p.nom) + '</b> · n° ' + esc(p.num) + '</p><div class="pp-cfg"><label>Destinataire<select id="pp_cld">' + dests.map(function(s){ return '<option value="' + s.id + '">' + esc(s.nom) + '</option>'; }).join('') + '</select></label>' +
      '<label>Renseignements (signes cliniques, hypothèse, traitement en cours, remarques…)<textarea id="pp_clt" maxlength="1000" rows="5"></textarea></label></div><p class="mute" style="font-size:12px">Seuls le service choisi et les médecins les verront. Ils sont effacés avec le patient (24 h après la sortie).</p>',
      '<button class="btn" onclick="PP.ouvrir(\'' + id + '\')">Retour</button><button class="btn pri" onclick="PP.cliniqueOk(\'' + id + '\')">Envoyer</button>');
  };
  PP.cliniqueOk = function(id){
    var p = ST.pts[id]; if(!p || !peutEcrireClin()) return;
    var txt = String((document.getElementById('pp_clt') || {}).value || '').trim().slice(0, 1000), d = (document.getElementById('pp_cld') || {}).value;
    if(!txt) return toast('Écrivez les renseignements.');
    p.clin = p.clin || {}; p.clin[uidPP()] = {t:maintenant(), par:USER.nom, dest:d, ex:[], txt:txt};
    ecrire(p); journalPP('Renseignements cliniques envoyés pour le n° ' + p.num + ' (' + nomSalle(d) + ')'); toast('Renseignements envoyés au service.'); PP.ouvrir(id);
  };

  /* ---------- glisser-déposer (souris, tablette, téléphone) ---------- */
  var DR = null;
  document.addEventListener('pointerdown', function(e){
    if(VIEW !== 'parc' || e.button > 0) return;
    var tok = e.target.closest && e.target.closest('.pp-tok'); if(!tok || !tok.closest('#view')) return;
    DR = {pid:tok.dataset.pid, tok:tok, x:e.clientX, y:e.clientY, actif:false, drag:tok.dataset.drag === '1', zone:null};
  });
  document.addEventListener('pointermove', function(e){
    if(!DR) return;
    if(!DR.actif){
      if(!DR.drag || Math.abs(e.clientX - DR.x) + Math.abs(e.clientY - DR.y) < 8) return;
      DR.actif = true; ST.drag = DR.pid;
      DR.ghost = DR.tok.cloneNode(true); DR.ghost.classList.add('pp-ghost'); DR.ghost.classList.remove('nouv'); document.body.appendChild(DR.ghost);
      DR.tok.classList.add('moving');
      var p = ST.pts[DR.pid];
      document.querySelectorAll('#view .pp-drop').forEach(function(z){ if(p && z.dataset.s !== p.sal) z.classList.add('pp-ok'); });
    }
    e.preventDefault();
    DR.ghost.style.left = e.clientX + 'px'; DR.ghost.style.top = e.clientY + 'px';
    var el = document.elementFromPoint(e.clientX, e.clientY), z = el && el.closest && el.closest('.pp-drop.pp-ok');
    if(z !== DR.zone){ if(DR.zone) DR.zone.classList.remove('pp-over'); DR.zone = z; if(z) z.classList.add('pp-over'); }
  }, {passive:false});
  function finGlisser(e, annule){
    if(!DR) return;
    var d = DR; DR = null;
    if(!d.actif){ if(!annule) PP.ouvrir(d.pid); return; }
    ST.drag = null;
    if(d.ghost) d.ghost.remove();
    d.tok.classList.remove('moving');
    document.querySelectorAll('.pp-drop').forEach(function(z){ z.classList.remove('pp-ok', 'pp-over'); });
    if(!annule && d.zone) PP.demander(d.pid, d.zone.dataset.s);
    else if(aRedessiner){ aRedessiner = false; redessiner(); }
  }
  document.addEventListener('pointerup', function(e){ finGlisser(e, false); });
  document.addEventListener('pointercancel', function(e){ finGlisser(e, true); });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && DR && DR.actif) finGlisser(e, true); });

  /* ---------- onglet Lits ---------- */
  var EDIT = {sid:''};
  function vLits(c){
    var dec = servicesDeclarables();
    if(dec.length && !EDIT.sid){ var U0 = unites().map(function(u){ return u.id; }); EDIT.sid = (dec.find(function(s){ return U0.indexOf(s.id) > -1; }) || dec[0]).id; }
    c.innerHTML = '<div id="pp_litsvue"></div>' + (dec.length ? '<div id="pp_litsdecl" style="margin-top:14px"></div>' : '');
    dessinerLitsVue();
    if(dec.length) dessinerDeclaration();
  }
  function dessinerLitsVue(){
    var c = document.getElementById('pp_litsvue'); if(!c) return;
    var occ = occupation(), b = nbLits(), U = unites();
    var att = enCours().filter(function(p){ return p.sal === 'hospit' && !p.lit; });
    var h = '<div class="pp-kpis"><div class="pp-kpi"><b>' + b.tot + '</b><span>Lits en service' + (b.passage ? ' (dont ' + b.passage + ' de passage)' : '') + '</span></div><div class="pp-kpi"><b style="color:#1f7a45">' + b.libres + '</b><span>Lits libres</span></div><div class="pp-kpi"><b>' + b.occ + '</b><span>Lits occupés</span></div><div class="pp-kpi"><b>' + (b.tot ? Math.round(b.occ / b.tot * 100) : 0) + ' %</b><span>Taux d\'occupation</span></div></div>';
    if(att.length) h += '<div class="pp-warn"><b>En attente de lit :</b> ' + att.map(function(p){ return '<a href="#" onclick="PP.ouvrir(\'' + p.id + '\');return false">' + esc(p.nom) + ' (n° ' + p.n + ')</a>'; }).join(', ') + '</div>';
    if(!U.length) h += '<div class="card">Aucun service n\'a encore déclaré ses lits. Le chef de service ou le compte Hospitalisation les déclare ci-dessous, puis le major confirme.</div>';
    U.forEach(function(u){
      var l = '', nb = nbLits(u.id);
      u.lits.forEach(function(x){
        var p = occ[u.id + '#' + x.id];
        if(x.hs){ l += '<div class="pp-lit hs" style="opacity:.55"><b>' + esc(x.nom) + '</b><span class="mute">Hors service</span></div>'; return; }
        if(!p){ l += '<div class="pp-lit libre"><b>' + esc(x.nom) + '</b><span class="et">Libre</span>' + (x.passage ? '<span class="mute">Lit de passage</span>' : '') + '</div>'; return; }
        var e = (p.etapes || []).filter(function(y){ return y.s === 'hospit'; })[0];
        l += '<div class="pp-lit occ" onclick="PP.ouvrir(\'' + p.id + '\')"><b>' + esc(x.nom) + (x.passage ? ' · passage' : '') + '</b><span class="et"><span class="pp-dot" style="--c:' + catDe(p.cat).c + '"></span>' + esc(p.nom) + '</span><span class="mute">N° ' + esc(p.num) + (e ? ' · depuis ' + duree(maintenant() - e.t0) : '') + '</span>' + (p.sal !== 'hospit' ? '<span class="mute">en ce moment : ' + esc(nomSalle(p.sal)) + '</span>' : '') + '</div>';
      });
      var conf = u.conf ? '<span class="pill" style="--c:#1f9d55"><i></i>' + u.conf.nb + ' lits confirmés par ' + esc(u.conf.par) + ' le ' + new Date(u.conf.le).toLocaleDateString('fr-FR') + '</span>' : '<span class="pill" style="--c:#f08c1a"><i></i>À confirmer par le major</span>';
      h += '<div class="card" style="margin-bottom:12px"><div class="row" style="margin-bottom:8px"><h2 style="margin:0;flex:1;font-size:16px">' + esc(u.nom) + '</h2>' + conf + ' <span class="pill" style="--c:#0f766e"><i></i>' + nb.libres + ' libre' + (nb.libres > 1 ? 's' : '') + ' sur ' + nb.tot + '</span>' + (peutConfirmer(u.id) && !u.conf ? ' <button class="btn sm pri" onclick="PP.confirmerLits(\'' + u.id + '\')">Je confirme : ' + u.lits.length + ' lits</button>' : '') + '</div><div class="pp-lits">' + l + '</div></div>';
    });
    c.innerHTML = h;
  }
  /* Déclaration des lits par le service */
  function dessinerDeclaration(){
    var c = document.getElementById('pp_litsdecl'); if(!c) return;
    var dec = servicesDeclarables(), sid = EDIT.sid, d = litsSvc()[sid] || {lits:[]};
    c.innerHTML = '<div class="card pp-cfg"><div class="row" style="margin-bottom:6px"><h2 style="margin:0;flex:1;font-size:16px">Déclarer les lits du service</h2>' +
      (dec.length > 1 ? '<select id="pp_lsvc" style="width:auto" onchange="PP.litsService(this.value)">' + dec.map(function(s){ return '<option value="' + s.id + '"' + (s.id === sid ? ' selected' : '') + '>' + esc(s.nom) + '</option>'; }).join('') + '</select>' : '<b>' + esc((svcDe(sid) || {}).nom || '') + '</b>') + '</div>' +
      '<div class="pp-note" style="margin-top:0">Indiquez les lits réels du service. Après chaque changement, le major du service confirme le nombre de lits.' + (d.majPar ? ' Dernière modification : ' + esc(d.majPar) + ', le ' + new Date(d.majLe).toLocaleDateString('fr-FR') + '.' : '') + '</div>' +
      '<div style="overflow-x:auto"><table class="pp-tbl"><tr><th>Nom du lit</th><th>Lit de passage</th><th>Hors service</th><th></th></tr><tbody id="pp_lrows">' + d.lits.map(ligneLit).join('') + '</tbody></table></div>' +
      '<div class="row" style="margin-top:8px;gap:8px"><input type="number" id="pp_lnb" min="1" max="200" value="1" style="width:90px"><select id="pp_ltype" style="width:auto"><option value="">Lits</option><option value="passage">Lits de passage</option></select><button class="btn" onclick="PP.ajLits()">+ Ajouter</button><span class="sp" style="flex:1"></span><button class="btn pri" onclick="PP.enregLits()">Enregistrer les lits</button></div></div>';
  }
  function ligneLit(l){
    var occ = occupation()[EDIT.sid + '#' + l.id];
    return '<tr data-id="' + l.id + '"><td><input type="text" class="pp_lnom" value="' + esc(l.nom) + '" maxlength="30"></td><td><input type="checkbox" class="pp_lpas"' + (l.passage ? ' checked' : '') + '></td><td><input type="checkbox" class="pp_lhs"' + (l.hs ? ' checked' : '') + '></td>' +
      '<td style="text-align:right">' + (occ ? '<span class="mute" style="font-size:12px">Occupé</span>' : '<button class="btn sm dan" onclick="this.closest(\'tr\').remove()">×</button>') + '</td></tr>';
  }
  PP.litsService = function(sid){ EDIT.sid = sid; dessinerDeclaration(); };
  PP.ajLits = function(){
    var n = Math.max(1, Math.min(200, parseInt((document.getElementById('pp_lnb') || {}).value, 10) || 1)), pas = (document.getElementById('pp_ltype') || {}).value === 'passage';
    var rows = document.getElementById('pp_lrows'), d = litsSvc()[EDIT.sid] || {seq:0};
    var seq = Math.max(d.seq || 0, Array.prototype.reduce.call(rows.querySelectorAll('tr'), function(a, tr){ return Math.max(a, +tr.dataset.id); }, 0));
    var deja = rows.querySelectorAll('tr').length;
    for(var i = 1; i <= n; i++){ seq++; rows.insertAdjacentHTML('beforeend', ligneLit({id:seq, nom:(pas ? 'Passage ' : 'Lit ') + (deja + i), passage:pas, hs:false})); }
  };
  PP.enregLits = function(){
    var sid = EDIT.sid; if(!peutDeclarer(sid)) return;
    var lits = Array.prototype.map.call(document.querySelectorAll('#pp_lrows tr'), function(tr){ return {id:+tr.dataset.id, nom:tr.querySelector('.pp_lnom').value.trim() || ('Lit ' + tr.dataset.id), passage:tr.querySelector('.pp_lpas').checked, hs:tr.querySelector('.pp_lhs').checked}; });
    var occ = occupation(), manquant = Object.keys(occ).filter(function(k){ return k.indexOf(sid + '#') === 0 && !lits.some(function(l){ return sid + '#' + l.id === k; }); });
    if(manquant.length) return toast('Un lit occupé ne peut pas être supprimé : libérez-le d\'abord.');
    var d = litsSvc()[sid] || {}, seq = lits.reduce(function(a, l){ return Math.max(a, l.id); }, d.seq || 0);
    var auto = peutConfirmer(sid) && USER.role === 'major';
    litsSvc()[sid] = {lits:lits, seq:seq, majPar:USER.nom, majLe:new Date().toISOString(), conf:auto ? {par:USER.nom, le:new Date().toISOString(), nb:lits.length} : null};
    if(!cfg().hospit && S.parcours) S.parcours.hospit = true;
    S.journal.unshift({t:new Date().toISOString(), txt:'Lits déclarés : ' + lits.length + ' (' + ((svcDe(sid) || {}).nom || '') + '), par ' + USER.nom});
    save(); toast(auto ? 'Lits enregistrés et confirmés.' : 'Lits enregistrés : le major du service doit confirmer.'); vLits(document.getElementById('pp_corps'));
  };
  PP.confirmerLits = function(sid){
    var d = litsSvc()[sid]; if(!d || !peutConfirmer(sid)) return;
    d.conf = {par:USER.nom, le:new Date().toISOString(), nb:d.lits.length};
    S.journal.unshift({t:d.conf.le, txt:'Lits confirmés : ' + d.lits.length + ' (' + ((svcDe(sid) || {}).nom || '') + '), par ' + USER.nom});
    save(); toast('Nombre de lits confirmé.'); dessinerLitsVue();
  };
  /* Direction : lits par service, sans nom de patient */
  function litsDirection(){
    var U = unites(); if(!U.length) return '';
    var b = nbLits();
    return '<div class="card" style="margin-bottom:12px"><h2 style="margin-top:0;font-size:16px">Lits aujourd\'hui : ' + b.occ + ' occupés sur ' + b.tot + ' (' + (b.tot ? Math.round(b.occ / b.tot * 100) : 0) + ' %)</h2><div style="overflow-x:auto"><table class="pp-tbl"><tr><th>Service</th><th>Lits</th><th>Occupés</th><th>Libres</th><th>Occupation</th><th>Confirmé par le major</th></tr>' +
      U.map(function(u){ var n = nbLits(u.id); return '<tr><td><b>' + esc(u.nom) + '</b></td><td>' + n.tot + (n.passage ? ' (dont ' + n.passage + ' de passage)' : '') + '</td><td>' + n.occ + '</td><td>' + n.libres + '</td><td>' + (n.tot ? Math.round(n.occ / n.tot * 100) : 0) + ' %</td><td>' + (u.conf ? 'Oui, ' + esc(u.conf.par) : '<span style="color:#c46a00">À confirmer</span>') + '</td></tr>'; }).join('') + '</table></div></div>';
  }

  /* =========================================================
     HISTORIQUE (anonyme) : jour par jour, mois par mois
     ========================================================= */
  async function recsJour(j){
    if(ST.histCache[j]) return ST.histCache[j];
    var out = {}, loc = (lsGet(histLocalCle()) || {})[j] || {};
    Object.assign(out, loc);
    if(!estDemo()){
      try{ var fb = await firebasePP(), s = await fb.fs.getDoc(refDoc(histId(j))); if(s.exists()) Object.assign(out, (s.data() || {}).recs || {}); }catch(e){}
    }
    /* patients du jour encore dans l'hôpital ou sortis depuis moins de 24 h */
    Object.keys(ST.pts).forEach(function(k){ var p = ST.pts[k]; if(p && p.jour === j) out[k] = enregistrement(p); });
    if(j < jourDe(maintenant())) ST.histCache[j] = out;
    return out;
  }
  function liste(o){ return Object.keys(o).map(function(k){ return o[k]; }); }
  function moyenne(a){ return a.length ? a.reduce(function(x, y){ return x + y; }, 0) / a.length : 0; }
  function stats(recs){
    var fin = recs.filter(function(r){ return r.fin; }), parSalle = {}, med = {}, heures = new Array(24).fill(0);
    recs.forEach(function(r){
      heures[new Date(r.arr).getHours()]++;
      (r.et || []).forEach(function(e){
        var t = typeDe(e.s); if(t === 'hospit') return;
        var k = t === 'consult' ? 'Consultation' : e.nom;
        (parSalle[k] = parSalle[k] || []).push(e.att);
        if(t === 'consult' && e.par){ var m = med[e.par] = med[e.par] || {n:0, att:[], pec:[]}; m.n++; m.att.push(e.att); if(e.pec) m.pec.push(e.pec); }
      });
    });
    return {n:recs.length, fin:fin.length, tot:moyenne(fin.filter(function(r){ return !r.hosp; }).map(function(r){ return r.tot; })),
      attCons:moyenne(parSalle.Consultation || []), hosp:recs.filter(function(r){ return r.hosp; }).length, ext:recs.filter(function(r){ return r.issue === 'externe'; }).length,
      res:recs.filter(function(r){ return r.motif === 'resultats'; }).length,
      parSalle:parSalle, med:med, heures:heures, attTot:moyenne(recs.map(function(r){ return (r.et || []).reduce(function(a, e){ return a + (typeDe(e.s) === 'hospit' ? 0 : e.att); }, 0); }))};
  }
  function barres(rows, max, unite, couleur){
    max = max || Math.max.apply(null, rows.map(function(r){ return r[1]; }).concat([1]));
    return '<div class="pp-bars">' + rows.map(function(r){
      return '<div class="pp-brow" data-tip="' + esc(r[0] + ' : ' + (unite === 'min' ? dureeMin(r[1]) : r[1] + ' ' + unite)) + '"><span class="lb">' + esc(r[0]) + '</span><span class="tr"><i style="width:' + Math.max(.5, r[1] / max * 100) + '%;--c:' + (r[2] || couleur || '#0f766e') + '"></i></span><span class="vl">' + (unite === 'min' ? dureeMin(r[1]) : r[1]) + '</span></div>';
    }).join('') + '</div>';
  }
  function colonnes(vals, labels, tips){
    var max = Math.max.apply(null, vals.concat([1]));
    return '<div class="pp-cols">' + vals.map(function(v, i){ return '<div class="c' + (v ? '' : ' z') + '" data-tip="' + esc(tips[i]) + '"><i style="height:' + (v / max * 100) + '%"></i></div>'; }).join('') + '</div>' +
      '<div class="pp-axis">' + labels.map(function(l){ return '<span>' + esc(l) + '</span>'; }).join('') + '</div>';
  }
  function ecart(a, b, inverse){
    if(!b) return '';
    var d = Math.round((a - b) / b * 100); if(!d) return '<em class="mute">=</em>';
    var mauvais = inverse ? d > 0 : d < 0;
    return '<em class="' + (mauvais ? 'pp-up' : 'pp-down') + '">' + (d > 0 ? '+' : '') + d + ' %</em>';
  }
  function moisDe(j){ return j.slice(0, 7); }
  function joursDuMois(m){
    var p = m.split('-'), n = new Date(+p[0], +p[1], 0).getDate(), L = [], auj = jourDe(maintenant());
    for(var i = 1; i <= n; i++){ var j = m + '-' + pad(i); if(j <= auj) L.push(j); }
    return L;
  }
  function moisPrec(m){ var p = m.split('-'), d = new Date(+p[0], +p[1] - 2, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function nomMois(m){ var p = m.split('-'); return MOIS[+p[1] - 1] + ' ' + p[0]; }
  PP.histMode = function(m){ ST.histMode = m; vHist(document.getElementById('pp_corps')); };
  PP.histJour = function(v){ ST.histJour = v; vHist(document.getElementById('pp_corps')); };
  PP.histMois = function(v){ ST.histMois = v; vHist(document.getElementById('pp_corps')); };
  async function vHist(c){
    if(!c) return;
    if(!ST.histJour) ST.histJour = jourDe(maintenant());
    if(!ST.histMois) ST.histMois = moisDe(jourDe(maintenant()));
    var tete = '<div class="pp-bar"><div class="pp-tabs" style="margin:0"><button class="' + (ST.histMode === 'jour' ? 'on' : '') + '" onclick="PP.histMode(\'jour\')">Jour</button><button class="' + (ST.histMode === 'mois' ? 'on' : '') + '" onclick="PP.histMode(\'mois\')">Mois</button></div>' +
      (ST.histMode === 'jour' ? '<input type="date" value="' + ST.histJour + '" max="' + jourDe(maintenant()) + '" onchange="PP.histJour(this.value)" style="padding:7px;border:1px solid #cfd9e2;border-radius:8px">'
        : '<input type="month" value="' + ST.histMois + '" max="' + moisDe(jourDe(maintenant())) + '" onchange="PP.histMois(this.value)" style="padding:7px;border:1px solid #cfd9e2;border-radius:8px">') +
      '<span class="sp"></span><button class="btn sm" onclick="PP.exporter()">Exporter (CSV)</button></div>';
    c.innerHTML = tete + '<div class="card mute">Calcul en cours…</div>';
    var h = '';
    if(ST.histMode === 'jour'){
      var recs = liste(await recsJour(ST.histJour)).sort(function(a, b){ return a.arr - b.arr; }), s = stats(recs);
      if(!c.isConnected) return;
      ST.export = recs;
      if(!recs.length){ c.innerHTML = tete + '<div class="card">Aucun patient enregistré le ' + jourFr(ST.histJour) + '.</div>'; return; }
      h += '<div class="pp-kpis"><div class="pp-kpi"><b>' + s.n + '</b><span>Patients arrivés</span></div><div class="pp-kpi"><b>' + dureeMin(s.tot) + '</b><span>Temps de parcours moyen (sans hospitalisation)</span></div>' +
        '<div class="pp-kpi"><b>' + dureeMin(s.attTot) + '</b><span>Attente totale moyenne par patient</span></div><div class="pp-kpi"><b>' + dureeMin(s.attCons) + '</b><span>Attente moyenne avant la consultation</span></div>' +
        '<div class="pp-kpi"><b>' + s.hosp + '</b><span>Hospitalisés</span></div><div class="pp-kpi"><b>' + s.fin + '</b><span>Sortis</span></div></div>';
      var rows = Object.keys(s.parSalle).map(function(k){ var v = moyenne(s.parSalle[k]), sv = cfg().seuils[k === 'Consultation' ? 'consult' : typeDe((salles().find(function(x){ return x.nom === k; }) || {}).id)];
        return [k, Math.round(v), sv && v >= sv[1] ? '#d63b3b' : sv && v >= sv[0] ? '#f08c1a' : '#0f766e']; });
      h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));align-items:start"><div class="card"><h2 style="font-size:15px;margin-top:0">Attente moyenne par étape</h2>' + barres(rows, 0, 'min') + '<div class="pp-note">Orange ou rouge : au-delà des seuils d\'attente réglés dans Organisation.</div></div>' +
        '<div class="card"><h2 style="font-size:15px;margin-top:0">Arrivées par heure</h2>' + colonnes(s.heures.slice(6, 21), s.heures.slice(6, 21).map(function(v, i){ return String(i + 6); }), s.heures.slice(6, 21).map(function(v, i){ return (i + 6) + ' h : ' + v + ' patient' + (v > 1 ? 's' : ''); })) + '<div class="pp-note">Heures d\'arrivée à l\'accueil, de 6 h à 20 h.</div></div></div>';
      var meds = Object.keys(s.med);
      if(meds.length) h += '<div class="card" style="margin-top:12px"><h2 style="font-size:15px;margin-top:0">Consultations par médecin</h2><div class="pp-scroll"><table class="pp-tbl"><tr><th>Médecin</th><th>Patients reçus</th><th>Attente moyenne avant consultation</th><th>Durée moyenne de consultation</th></tr>' +
        meds.sort(function(a, b){ return s.med[b].n - s.med[a].n; }).map(function(m){ var x = s.med[m]; return '<tr><td><b>' + esc(m) + '</b></td><td>' + x.n + '</td><td>' + dureeMin(moyenne(x.att)) + '</td><td>' + (x.pec.length ? dureeMin(moyenne(x.pec)) : '<span class="mute">non mesurée</span>') + '</td></tr>'; }).join('') + '</table></div><div class="pp-note">La durée de consultation est mesurée quand le médecin clique sur « Prendre en charge ».</div></div>';
      h += '<div class="card" style="margin-top:12px"><h2 style="font-size:15px;margin-top:0">Passages du ' + jourFr(ST.histJour) + '</h2><div class="pp-scroll"><table class="pp-tbl"><tr><th>N°</th><th>Catégorie</th><th>Arrivée</th><th>Consultation</th><th>Étapes</th><th>Temps de parcours</th><th>Issue</th></tr>' +
        recs.map(function(r){ return '<tr><td><b>' + esc(r.num) + '</b></td><td>' + (CAT[r.cat] || {}).nom + '</td><td>' + heure(r.arr) + '</td><td>' + esc(r.spec || '') + (r.motif === 'resultats' ? ' (résultats)' : '') + '</td><td>' + (r.et || []).length + '</td><td>' + (r.fin ? dureeMin(r.tot) : '<span class="mute">en cours</span>') + '</td><td>' + (Object.assign({sortie:'Sortie', externe:'Examen à l\'extérieur', hospit:'Hospitalisé puis sorti'}, MOTIFS_LIB)[r.issue] || (r.hosp ? 'Hospitalisé' : 'En cours')) + '</td></tr>'; }).join('') +
        '</table></div><div class="pp-note">Aucun nom : seulement le numéro du jour, la catégorie et les temps.</div></div>';
    } else {
      var m = ST.histMois, mp = moisPrec(m), jours = joursDuMois(m), joursP = joursDuMois(mp);
      var parJour = await Promise.all(jours.map(function(j){ return recsJour(j); })), parJourP = await Promise.all(joursP.map(function(j){ return recsJour(j); }));
      if(!c.isConnected) return;
      var tous = [].concat.apply([], parJour.map(liste)), tousP = [].concat.apply([], parJourP.map(liste)), s1 = stats(tous), s0 = stats(tousP);
      ST.export = tous;
      var hTot = tous.reduce(function(a, r){ return a + (r.hosp ? 0 : (r.tot || 0)); }, 0), hTotP = tousP.reduce(function(a, r){ return a + (r.hosp ? 0 : (r.tot || 0)); }, 0);
      h += '<div class="pp-kpis"><div class="pp-kpi"><b>' + s1.n + ecart(s1.n, s0.n, false) + '</b><span>Patients en ' + nomMois(m) + '</span></div>' +
        '<div class="pp-kpi"><b>' + dureeMin(s1.tot) + ecart(s1.tot, s0.tot, true) + '</b><span>Temps de parcours moyen</span></div>' +
        '<div class="pp-kpi"><b>' + dureeMin(s1.attCons) + ecart(s1.attCons, s0.attCons, true) + '</b><span>Attente moyenne avant consultation</span></div>' +
        '<div class="pp-kpi"><b>' + Math.round(hTot / 60) + ' h' + ecart(hTot, hTotP, true) + '</b><span>Heures passées par les patients (hors hospitalisation)</span></div>' +
        '<div class="pp-kpi"><b>' + s1.hosp + ecart(s1.hosp, s0.hosp, false) + '</b><span>Hospitalisations</span></div></div>' +
        '<div class="pp-note" style="margin:-6px 0 12px">Pourcentages : comparaison avec ' + nomMois(mp) + ' (' + s0.n + ' patients). Vert : amélioration ; rouge : dégradation.</div>';
      var nb = parJour.map(function(o){ return liste(o).length; });
      h += '<div class="card"><h2 style="font-size:15px;margin-top:0">Patients par jour</h2>' + colonnes(nb, jours.map(function(j){ return String(+j.slice(8)); }), jours.map(function(j, i){ var st = stats(liste(parJour[i])); return jourFr(j) + ' : ' + nb[i] + ' patients, parcours moyen ' + dureeMin(st.tot); })) + '</div>';
      var rows = Object.keys(s1.parSalle).map(function(k){ return [k, Math.round(moyenne(s1.parSalle[k]))]; });
      var mix = []; rows.forEach(function(r){ mix.push(r); if(s0.parSalle[r[0]] && s0.parSalle[r[0]].length) mix.push([r[0] + ' (' + nomMois(mp).split(' ')[0] + ')', Math.round(moyenne(s0.parSalle[r[0]])), '#9aa5b1']); });
      h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));align-items:start;margin-top:12px"><div class="card"><h2 style="font-size:15px;margin-top:0">Attente moyenne par étape : ce mois et le mois précédent</h2>' + barres(mix, 0, 'min') + '</div>';
      var meds = Object.keys(s1.med);
      h += '<div class="card"><h2 style="font-size:15px;margin-top:0">Médecins : attente moyenne de leurs patients</h2>' + (meds.length ? barres(meds.map(function(k){ return [k + ' (' + s1.med[k].n + ')', Math.round(moyenne(s1.med[k].att))]; }).sort(function(a, b){ return b[1] - a[1]; }), 0, 'min') : '<span class="mute">Aucune consultation.</span>') + '<div class="pp-note">Entre parenthèses : nombre de patients reçus dans le mois.</div></div></div>';
    }
    c.innerHTML = tete + h;
  }
  PP.exporter = function(){
    var L = ST.export || []; if(!L.length) return toast('Rien à exporter.');
    var rows = [['Jour', 'N°', 'Catégorie', 'Arrivée', 'Consultation', 'Motif', 'Examens', 'Étapes', 'Temps de parcours (min)', 'Attente avant consultation (min)', 'Issue']].concat(L.map(function(r){
      var c = (r.et || []).filter(function(e){ return typeDe(e.s) === 'consult'; })[0];
      return [jourFr(jourDe(r.arr)), r.num, (CAT[r.cat] || {}).nom, heure(r.arr), r.spec, r.motif === 'resultats' ? 'Dépôt de résultats' : 'Consultation', (r.ex || []).join(', '), (r.et || []).map(function(e){ return e.nom; }).join(' > '), r.fin ? r.tot : '', c ? c.att : '', r.issue];
    }));
    var csv = '﻿' + rows.map(function(r){ return r.map(function(x){ return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'})); a.download = 'parcours_patients_' + (ST.histMode === 'jour' ? ST.histJour : ST.histMois) + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  /* Info-bulle des graphiques */
  var TIP = null;
  document.addEventListener('mousemove', function(e){
    var t = e.target.closest && e.target.closest('#view [data-tip]');
    if(!t){ if(TIP){ TIP.remove(); TIP = null; } return; }
    if(!TIP){ TIP = document.createElement('div'); TIP.className = 'pp-tip'; document.body.appendChild(TIP); }
    TIP.textContent = t.dataset.tip; TIP.style.left = Math.min(innerWidth - TIP.offsetWidth - 8, e.clientX + 12) + 'px'; TIP.style.top = (e.clientY - 34) + 'px';
  });

  /* =========================================================
     ORGANISATION (direction et administrateur)
     ========================================================= */
  var ETAPES = [
    ['accueil', 'Accueil', "On note le nom du patient et sa catégorie. VIGIE lui donne un numéro du jour et lance le chronomètre."],
    ['admission', 'Admission', "Formalités et caisse. L'admission choisit la consultation (gynécologie, pédiatrie…) et y envoie le patient."],
    ['consult', 'Consultation', "Le médecin reçoit le patient. Il peut demander des examens, l'hospitaliser ou le renvoyer vers la sortie."],
    ['examen', 'Examens', "Laboratoire (prise de sang, analyses) ou imagerie (radio, échographie, scanner, IRM). Puis retour chez le médecin."],
    ['hospit', 'Hospitalisation', "Si le médecin le décide : le patient est installé dans un lit libre."],
    ['pharma', 'Pharmacie', "Les premiers médicaments sont délivrés par la pharmacie de l'hôpital."],
    ['sortie', 'Sortie', "Toujours par l'admission (solde à régler). Le temps total passé dans l'hôpital est enregistré."]
  ];
  function schema(){
    var c = cfg();
    var off = {admission:c.combine, examen:!c.labo && !c.img, hospit:!c.hospit, pharma:!c.pharma};
    return '<div class="pp-flow">' + ETAPES.map(function(e, i){
      var nom = e[0] === 'accueil' && c.combine ? 'Accueil et Admission' : e[1], txt = e[0] === 'accueil' && c.combine ? "Un seul service : nom, catégorie, formalités et caisse, puis envoi en consultation." : e[2];
      if(e[0] === 'examen' && off.examen) txt = "Pas d'examen sur place : le médecin remet un bon d'examen et le patient fait sa sortie.";
      return '<div class="pp-step' + (off[e[0]] ? ' off' : '') + '"><b><span class="k">' + (i + 1) + '</span>' + nom + '</b>' + txt + '</div>';
    }).join('') + '</div>';
  }
  function vOrg(c){
    var cf = cfg(), se = cf.seuils;
    var h = '<div class="card" style="margin-bottom:12px"><h2 style="margin-top:0;font-size:16px">Le parcours du patient dans votre établissement</h2><p class="mute" style="margin:0 0 4px;font-size:13px">Chaque étape est un service qui voit arriver le patient, le prend en charge, puis le glisse vers l\'étape suivante. Le temps est mesuré du début à la fin.</p>' + schema() + '</div>';
    h += '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr));align-items:start">';
    h += '<div class="card pp-cfg"><h2 style="margin-top:0;font-size:16px">Services présents</h2>' +
      '<label>Accueil et admission</label><div class="opt"><input type="radio" name="pp_comb" value="0"' + (!cf.combine ? ' checked' : '') + '> Deux services séparés (accueil, puis admission)</div><div class="opt"><input type="radio" name="pp_comb" value="1"' + (cf.combine ? ' checked' : '') + '> Un seul service « Accueil et Admission »</div>' +
      '<label>Consultations (une par ligne)</label><textarea id="pp_specs">' + esc(cf.specs.join('\n')) + '</textarea>' +
      '<label>Examens sur place</label><div class="opt"><input type="checkbox" id="pp_labo"' + (cf.labo ? ' checked' : '') + '> Laboratoire</div><textarea id="pp_exl" style="min-height:70px">' + esc(cf.exLabo.join('\n')) + '</textarea>' +
      '<div class="opt"><input type="checkbox" id="pp_img"' + (cf.img ? ' checked' : '') + '> Imagerie (radiologie)</div><textarea id="pp_exi" style="min-height:70px">' + esc(cf.exImg.join('\n')) + '</textarea>' +
      '<div class="pp-note">Sans laboratoire ni imagerie, le médecin remet un bon d\'examen : « Examen à l\'extérieur », puis sortie.</div>' +
      '<label>Pharmacie</label><div class="opt"><input type="checkbox" id="pp_pha"' + (cf.pharma ? ' checked' : '') + '> Pharmacie de l\'établissement</div></div>';
    h += '<div class="card pp-cfg"><h2 style="margin-top:0;font-size:16px">Hospitalisation et lits</h2><div class="opt"><input type="checkbox" id="pp_hos"' + (cf.hospit ? ' checked' : '') + '> L\'établissement hospitalise des patients</div>' +
      '<label>Lits</label><div class="pp-note" style="margin-top:0">Chaque service déclare ses lits (chef de service ou compte Hospitalisation) dans l\'onglet Lits, puis son major confirme le nombre. Aujourd\'hui : ' + nbLits().tot + ' lits déclarés dans ' + unites().length + ' service' + (unites().length > 1 ? 's' : '') + '.</div>' +
      '<label style="margin-top:14px">Seuils d\'attente (minutes passées dans la salle)</label><table class="pp-seuils"><tr><th>Étape</th><th>Orange</th><th>Rouge</th></tr>' +
      [['accueil', 'Accueil'], ['admission', 'Admission'], ['consult', 'Consultation'], ['examen', 'Examens'], ['pharma', 'Pharmacie']].map(function(x){ return '<tr><td>' + x[1] + '</td><td><input type="number" min="1" id="pp_so_' + x[0] + '" value="' + se[x[0]][0] + '"></td><td><input type="number" min="1" id="pp_sr_' + x[0] + '" value="' + se[x[0]][1] + '"></td></tr>'; }).join('') + '</table>' +
      '<div class="pp-note">Au-delà du seuil orange, le patient s\'affiche en orange ; au-delà du rouge, en rouge. Tout le monde le voit.</div>' +
      '<button class="btn pri" style="width:100%;margin-top:14px" onclick="PP.enregOrg()">Enregistrer l\'organisation</button></div>';
    h += '</div>';
    h += '<div id="pp_comptes" style="margin-top:12px">' + carteComptes() + '</div>';
    c.innerHTML = h;
  }
  function uniteHTML(u){ return '<div class="pp-unit" data-id="' + esc(u.id) + '"><input type="text" class="pp_un" value="' + esc(u.nom) + '" placeholder="Nom de l\'unité"><input type="number" class="pp_ul" min="0" max="300" value="' + (+u.lits || 0) + '" title="Nombre de lits"><button class="btn sm dan" onclick="this.parentNode.remove()" title="Retirer">×</button></div>'; }
  PP.ajUnite = function(){ var b = document.getElementById('pp_unites'); if(b) b.insertAdjacentHTML('beforeend', uniteHTML({id:'u' + uidPP(), nom:'', lits:6})); };
  function lignes(id){ return String((document.getElementById(id) || {}).value || '').split('\n').map(function(x){ return x.trim().replace(/\s+/g, ' '); }).filter(function(x, i, a){ return x && a.indexOf(x) === i; }); }
  PP.enregOrg = function(){
    if(!gestion()) return;
    var cf = cfg(), specs = lignes('pp_specs');
    S.parcours = cf;
    if(!specs.length) return toast('Indiquez au moins une consultation.');
    var comb = document.querySelector('input[name="pp_comb"]:checked');
    cf.combine = !!(comb && comb.value === '1');
    cf.specs = specs.slice(0, 40);
    cf.labo = document.getElementById('pp_labo').checked; cf.exLabo = lignes('pp_exl').slice(0, 30); if(!cf.exLabo.length) cf.exLabo = EX_LABO.slice();
    cf.img = document.getElementById('pp_img').checked; cf.exImg = lignes('pp_exi').slice(0, 30); if(!cf.exImg.length) cf.exImg = EX_IMG.slice();
    cf.pharma = document.getElementById('pp_pha').checked;
    cf.hospit = document.getElementById('pp_hos').checked;
    ['accueil', 'admission', 'consult', 'examen', 'pharma'].forEach(function(k){
      var o = parseInt(document.getElementById('pp_so_' + k).value, 10), r = parseInt(document.getElementById('pp_sr_' + k).value, 10);
      if(o > 0 && r > 0) cf.seuils[k] = [Math.min(o, r), Math.max(o, r)];
    });
    cf.configure = true;
    S.journal.unshift({t:new Date().toISOString(), txt:'Organisation du parcours patient enregistrée, par ' + USER.nom});
    save(); toast('Organisation du parcours enregistrée.'); vParcours();
  };

  /* ---------- comptes des postes du parcours ---------- */
  function optSalles(sel){
    return salles().map(function(s){ return '<label><input type="checkbox" name="pp_postes" value="' + s.id + '"' + (sel && sel.indexOf(s.id) > -1 ? ' checked' : '') + '> ' + esc(s.court || s.nom) + '</label>'; }).join('');
  }
  function carteComptes(){
    var L = (comptes() || []).filter(function(c){ return RPP[c.role] || PP.ext.roles[c.role]; });
    var lignesC = L.map(function(c){
      var off = c.actif === false, postes = (c.postes || []).map(nomSalle).join(', ');
      return '<tr><td><b>' + esc(c.nom) + '</b></td><td>' + esc(window.descCompte(c)) + (postes ? '<br><span class="mute" style="font-size:12px">Aussi : ' + esc(postes) + '</span>' : '') + '</td><td><code>' + esc(c.login) + '</code></td><td>' + (off ? '<span class="pill" style="--c:#9aa5b1"><i></i>Désactivé</span>' : '<span class="pill" style="--c:#1f9d55"><i></i>Actif</span>') + '</td>' +
        '<td style="text-align:right;white-space:nowrap">' + ('<button class="btn sm" onclick="PP.regen(\'' + esc(c.login) + '\')">Nouveau mot de passe</button> <button class="btn sm" onclick="PP.basculer(\'' + esc(c.login) + '\')">' + (off ? 'Réactiver' : 'Désactiver') + '</button>') + '</td></tr>';
    }).join('');
    var c = cfg();
    return '<div class="grid" style="grid-template-columns:2fr 1fr;align-items:start" id="pp_cgrid"><div class="card"><h2 style="margin-top:0;font-size:16px">Comptes du parcours patient</h2>' +
      (L.length ? '<div style="overflow-x:auto"><table><tr><th>Nom</th><th>Poste</th><th>Identifiant</th><th>Statut</th><th></th></tr>' + lignesC + '</table></div>' : '<p class="mute">Aucun compte pour l\'instant. Créez au moins un compte Accueil, un compte Admission et un compte par médecin.</p>') +
      '<div class="pp-note">Un médecin a son propre compte : ses patients sont comptés à son nom. Plusieurs médecins de la même spécialité partagent la même salle d\'attente et prennent les patients à tour de rôle.</div></div>' +
      '<div class="card pp-cfg"><h2 style="margin-top:0;font-size:16px">Créer un compte</h2><label>Nom complet<input type="text" id="pp_cn" placeholder="Ex. : Dr Marie ONDO"></label>' +
      '<label>Poste<select id="pp_cr" onchange="PP.roleChange()">' + Object.keys(RPP).map(function(r){ return '<option value="' + r + '">' + RPP[r].nom + '</option>'; }).join('') + Object.keys(PP.ext.roles).map(function(r){ return '<option value="' + r + '">' + PP.ext.roles[r].nom + '</option>'; }).join('') + '</select></label>' +
      '<div id="pp_cspec" style="display:none"><label>Consultation (salle d\'attente)<select id="pp_cs">' + c.specs.map(function(s){ return '<option>' + esc(s) + '</option>'; }).join('') + '<option value="">Toutes les consultations</option></select></label></div>' +
      '<div id="pp_chos" style="display:none"><label>Service dont il gère les lits<select id="pp_ch"><option value="">Tous les services (petite structure)</option>' + (S.services || []).map(function(s){ return '<option value="' + s.id + '">' + esc(s.nom) + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="pp_cex" style="display:none"><label>Service d\'examens<select id="pp_ce"><option value="labo">Laboratoire</option><option value="img">Imagerie (radiologie)</option></select></label></div>' +
      '<label>Postes supplémentaires (petites structures)</label><div class="pp-chk">' + optSalles([]) + '</div>' +
      '<div class="pp-note" id="pp_crtxt"></div><button class="btn pri" style="width:100%;margin-top:10px" onclick="PP.creerCompte()">Créer le compte</button><div class="pp-note">Un mot de passe provisoire s\'affiche une seule fois.</div></div></div>';
  }
  PP.roleChange = function(){
    var r = (document.getElementById('pp_cr') || {}).value;
    var a = document.getElementById('pp_cspec'), b = document.getElementById('pp_cex'), t = document.getElementById('pp_crtxt');
    if(a) a.style.display = r === 'medecin' || r === 'secretaire' ? '' : 'none';
    if(b) b.style.display = r === 'examen' ? '' : 'none';
    var h2 = document.getElementById('pp_chos'); if(h2) h2.style.display = r === 'hospit' ? '' : 'none';
    var d = RPP[r] || PP.ext.roles[r];
    if(t && d) t.textContent = d.nom + ' : ' + d.txt + '.';
  };
  function identPP(c){
    var b = {accueil:'accueil', admission:'admission', medecin:'dr', secretaire:'secretariat', examen:c.ex === 'img' ? 'imagerie' : 'labo', hospit:'hospit', pharma:'pharmacie'}[c.role] || (PP.ext.roles[c.role] && PP.ext.roles[c.role].ident) || 'poste';
    if(c.role === 'medecin'){ var mots = String(c.nom).replace(/^(dr|pr|docteur|professeur)\.?\s+/i, '').split(/\s+/); b += '.' + norm(mots[mots.length - 1] || 'medecin'); }
    if(c.role === 'secretaire' && c.spec) b += '.' + norm(c.spec).split('-')[0];
    return b.slice(0, 30);
  }
  PP.creerCompte = function(){
    if(!gestion()) return;
    var nom = (document.getElementById('pp_cn').value || '').trim(), role = document.getElementById('pp_cr').value;
    if(!nom) return toast('Indiquez le nom de la personne.');
    var c = {login:'', nom:nom, role:role, actif:true};
    if(role === 'medecin' || role === 'secretaire'){ var sp = document.getElementById('pp_cs').value; if(sp) c.spec = sp; }
    if(role === 'examen') c.ex = document.getElementById('pp_ce').value;
    if(role === 'hospit'){ var hs = document.getElementById('pp_ch').value; if(hs) c.svcLits = hs; }
    var post = Array.prototype.map.call(document.querySelectorAll('input[name="pp_postes"]:checked'), function(x){ return x.value; });
    if(post.length) c.postes = post;
    var liste = compteMod(), base = identPP(c), id = base, n = 2;
    while(liste.some(function(x){ return x.login === id; })) id = base + n++;
    var mp = mdpProvisoire(); Object.assign(c, hacherMdp(mp)); c.login = id;
    liste.push(c); cfg();
    S.journal.unshift({t:new Date().toISOString(), txt:'Compte créé : ' + nom + ' (' + (RPP[role] || PP.ext.roles[role]).nom + '), par ' + USER.nom});
    save();
    var box = document.getElementById('pp_comptes'); if(box) box.innerHTML = carteComptes();
    try{ if(VIEW === 'equipe') render(); }catch(e){}
    PP.roleChange();
    modal('Compte créé', '<p><b>' + esc(nom) + '</b> peut maintenant se connecter (' + esc(window.descCompte(c)) + ').</p><table><tr><th>Nom</th><th>Identifiant</th><th>Mot de passe provisoire</th></tr><tr><td>' + esc(nom) + '</td><td><code>' + esc(id) + '</code></td><td><code>' + esc(mp) + '</code></td></tr></table><p class="mute" style="font-size:13px">Notez ou imprimez cet accès maintenant : le mot de passe ne sera plus affiché. Pour se connecter : nom de l\'hôpital, identifiant et mot de passe.</p>',
      '<button class="btn" onclick="window.print()">Imprimer</button><button class="btn pri" onclick="closeM()">J\'ai noté l\'accès</button>');
    var m = document.getElementById('modal'); if(m) m.classList.add('vg-top');
  };
  PP.regen = function(login){ if(window.VG && VG.regenConfirmer) VG.regenConfirmer(login); };
  PP.basculer = function(login){ if(window.VG && VG.basculer) VG.basculer(login); setTimeout(function(){ var b = document.getElementById('pp_comptes'); if(b) b.innerHTML = carteComptes(); }, 50); };

  /* Page « Comptes de l'équipe » : on ajoute la carte des comptes du parcours */
  var vEquipe0 = window.vEquipe;
  window.vEquipe = function(){
    var r = vEquipe0.apply(this, arguments);
    try{
      if(VIEW === 'equipe' && gestion()){
        document.querySelectorAll('#view table tr').forEach(function(tr){ var code = tr.querySelector('code'); var c = code && compteDe(code.textContent); if(c && (RPP[c.role] || PP.ext.roles[c.role])) tr.remove(); });
        var v = document.getElementById('view'); v.insertAdjacentHTML('beforeend', '<div id="pp_comptes" style="margin-top:14px">' + carteComptes() + '</div>');
        PP.roleChange();
        if(innerWidth < 900){ var g = document.getElementById('pp_cgrid'); if(g) g.style.gridTemplateColumns = '1fr'; }
      }
    }catch(e){}
    return r;
  };

  /* ---------- Tableau de bord du directeur : nombre de patients du jour ---------- */
  function compteJour(){
    var j = jourDe(maintenant()), L = Object.keys(ST.pts).map(function(k){ return ST.pts[k]; }).filter(function(p){ return p && p.jour === j; });
    return {n:L.length, sortis:L.filter(function(p){ return p.fin; }).length};
  }
  function tuileHTML(){
    var c = compteJour();
    return '<div class="card" id="pp_dash" style="margin-bottom:14px;display:flex;align-items:center;gap:16px;flex-wrap:wrap">' + icoSalle('accueil') +
      '<div style="flex:1;min-width:200px"><div style="font-size:30px;font-weight:800;color:var(--navy);line-height:1.1" id="pp_dashn">' + c.n + '</div>' +
      '<div style="font-size:14px;font-weight:600">Patient' + (c.n > 1 ? 's' : '') + ' enregistré' + (c.n > 1 ? 's' : '') + ' aujourd\'hui</div>' +
      '<div class="mute" style="font-size:12px" id="pp_dashs">dont ' + c.sortis + ' sorti' + (c.sortis > 1 ? 's' : '') + ' (parcours terminé)</div></div>' +
      '<button class="btn" onclick="go(\'parc\')">Voir l\'historique</button></div>';
  }
  function majTuile(){
    var t = document.getElementById('pp_dash'); if(!t) return;
    var c = compteJour(), n = document.getElementById('pp_dashn'), s2 = document.getElementById('pp_dashs');
    if(n && n.textContent !== String(c.n)) t.outerHTML = tuileHTML();
    else if(s2) s2.textContent = 'dont ' + c.sortis + ' sorti' + (c.sortis > 1 ? 's' : '') + ' (parcours terminé)';
  }
  var vDash0 = window.vDash;
  window.vDash = function(){
    var r = vDash0.apply(this, arguments);
    try{
      if(estDG() && VIEW === 'dash' && DASHV !== 'plan'){
        preparer();
        var v = document.getElementById('view'), ban = document.getElementById('ban');
        if(v && !document.getElementById('pp_dash')){ if(ban) ban.insertAdjacentHTML('afterend', tuileHTML()); else v.insertAdjacentHTML('afterbegin', tuileHTML()); }
      }
    }catch(e){}
    return r;
  };
  setInterval(function(){ if(USER && VIEW === 'dash' && estDG()) majTuile(); }, 20000);

  /* ---------- branchement dans l'application ---------- */
  var renderPP0 = window.render;
  window.render = function(){
    if(USER && VIEW === 'parc'){
      if(ST.drag){ aRedessiner = true; return; }
      VIEW = 'dash';
      try{ renderPP0(); }catch(e){} finally { VIEW = 'parc'; }
      try{ nav(); }catch(e){}
      var t = document.getElementById('title'); if(t && t.firstChild) t.firstChild.textContent = 'Parcours patient';
      var bk = document.getElementById('back'); if(bk) bk.style.display = HIST.length ? '' : 'none';
      vParcours();
      if(ST.vue === 'org') setTimeout(PP.roleChange, 0);
      return;
    }
    var r = renderPP0.apply(this, arguments);
    if(USER && VIEW === 'adm') admRoles();
    return r;
  };
  /* Administration : noms lisibles des nouveaux postes et lien vers leur création */
  function admRoles(){
    try{
      document.querySelectorAll('#view table tr').forEach(function(tr){ var code = tr.querySelector('code'), c = code && compteDe(code.textContent); if(c && (RPP[c.role] || PP.ext.roles[c.role]) && tr.children[1]) tr.children[1].textContent = window.descCompte(c); });
      var b = document.querySelector('#view button[onclick="VG.ajouter()"]');
      if(b && gestion() && !document.getElementById('pp_admlien')) b.insertAdjacentHTML('afterend', '<div id="pp_admlien" class="mute" style="font-size:12px;margin-top:10px">Accueil, admission, médecins, examens, hospitalisation, pharmacie : <a href="#" onclick="PP.ST.vue=\'org\';go(\'parc\');return false">créer ces comptes dans Parcours patient &gt; Organisation</a>.</div>');
    }catch(e){}
  }
  /* Aide et visite guidée des nouveaux postes */
  var GUIDE_PP = [
    {t:'Voir ma salle d\'attente', e:['Menu « Parcours patient ».', 'Votre salle est encadrée en vert : chaque bonhomme est un patient (bleu : homme, rose : femme, vert : enfant).', 'Sous chaque patient : son temps de parcours depuis l\'accueil, et le temps passé dans votre salle.', 'Orange ou rouge : le patient attend depuis trop longtemps.']},
    {t:'Envoyer un patient à l\'étape suivante', e:['Cliquez sur le bonhomme sans lâcher.', 'Glissez-le sur la salle suivante (rubrique « Envoyer vers »), puis lâchez.', 'Le service suivant le voit arriver tout de suite, avec un petit son.', 'Sur téléphone ou tablette : touchez le bonhomme, puis « Envoyer vers ».']},
    {t:'Voir tout le parcours d\'un patient', e:['Cliquez sur le bonhomme (sans glisser).', 'La fenêtre montre chaque étape, l\'heure d\'arrivée, la prise en charge et la durée.', '« Prendre en charge » indique que vous vous occupez du patient (point vert).']}
  ];
  var GUIDE_ROLE = {
    accueil:{t:'Créer un patient (accueil)', e:['Écrivez son nom dans votre salle, son téléphone et son ayant droit (personne à contacter, avec un deuxième numéro).', 'Cliquez sur Homme, Femme, Petit garçon ou Petite fille.', 'VIGIE lui donne un numéro du jour et lance le chronomètre.', 'Glissez-le ensuite vers l\'admission. Erreur de saisie : cliquez sur le patient, « Erreur de saisie ».']},
    admission:{t:'Admission et sortie', e:['Faites les formalités et la caisse comme d\'habitude.', 'Glissez le patient sur la consultation prévue (gynécologie, pédiatrie…).', 'Retour avec des résultats : cliquez sur le patient, motif « Dépôt de résultats », payant ou gratuit.', 'En fin de parcours (« Sortie : formalités »), glissez le patient sur « Sortie ».']},
    medecin:{t:'Consultation', e:['Cliquez sur le patient puis « Prendre en charge » quand vous l\'appelez : votre temps de consultation est mesuré.', 'Examen : glissez-le sur le laboratoire ou l\'imagerie, cochez le ou les examens et, si besoin, écrivez les renseignements cliniques pour le service.', 'Hospitalisation : glissez-le sur « Hospitalisation » et choisissez un lit libre.', 'Sinon, renvoyez-le à l\'admission pour la sortie. Examen dans un autre établissement : « Examen à l\'extérieur ».']},
    secretaire:{t:'Secrétariat médical', e:['Vous voyez la même salle d\'attente que le médecin.', 'Cliquez sur un patient pour voir depuis quand il attend et d\'où il vient.']},
    examen:{t:'Examens', e:['Passez la souris sur le patient : le titre de l\'examen demandé s\'affiche (aussi sous le bonhomme).', 'Pastille « Renseignements cliniques » : cliquez sur le patient pour lire ce que le médecin a écrit.', 'Examen terminé : glissez le patient sur la consultation du médecin.']},
    hospit:{t:'Hospitalisation et lits', e:['Onglet « Lits » : lits libres et occupés de chaque unité.', 'Cliquez sur un patient puis « Changer de lit » si besoin.', 'Pharmacie : glissez-le vers la pharmacie, il garde son lit.', 'Sortie : glissez-le vers l\'admission (formalités), son lit est libéré.']},
    pharma:{t:'Pharmacie', e:['Le patient arrive avec son lit d\'hospitalisation indiqué sous le bonhomme.', 'Médicaments délivrés : glissez-le vers l\'hospitalisation ou l\'admission.']}
  };
  var aide0 = window.aide;
  window.aide = function(){
    if(!USER || !estPP()) return aide0.apply(this, arguments);
    var g = [GUIDE_ROLE[USER.role]].concat(GUIDE_PP).filter(Boolean);
    modal('Aide : bien utiliser VIGIE',
      '<p class="mute" style="margin-top:0">Connecté en tant que <b>' + esc(window.descCompte(moi())) + '</b>. Cliquez sur un thème pour voir les étapes.</p>' +
      g.map(function(s, i){ return '<details class="vg-det"' + (i === 0 ? ' open' : '') + '><summary>' + s.t + '</summary><ol>' + s.e.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ol></details>'; }).join(''),
      '<button class="btn" onclick="VG.visite(0)">Lancer la visite guidée</button><button class="btn pri" onclick="closeM()">Fermer</button>');
    var m = document.getElementById('modal'); if(m) m.classList.add('vg-top');
  };
  if(window.VG && VG.visite){
    var visite0 = VG.visite;
    VG.visite = function(i){
      if(!USER || !estPP()) return visite0.apply(this, arguments);
      var g = [GUIDE_ROLE[USER.role]].concat(GUIDE_PP).filter(Boolean).map(function(x){ return {t:x.t, x:x.e.join(' ')}; });
      g.unshift({t:'Bienvenue dans VIGIE', x:'Vous êtes au poste « ' + esc(window.descCompte(moi())) + ' ». VIGIE suit le parcours de chaque patient et le temps passé à chaque étape. Les renseignements cliniques ne sont visibles que des médecins et des services d\'examens.'});
      g.push({t:'Vous êtes prêt', x:'Le bouton « Aide » en bas à gauche redonne ces explications.'});
      i = Math.max(0, Math.min(g.length - 1, i || 0));
      if(VIEW !== 'parc'){ try{ go('parc'); }catch(e){} }
      var d = i === g.length - 1;
      modal('Visite guidée : étape ' + (i + 1) + ' sur ' + g.length, '<div class="vg-tuto"><div class="vg-bar"><i style="width:' + Math.round((i + 1) / g.length * 100) + '%"></i></div><h3>' + g[i].t + '</h3><p>' + g[i].x + '</p></div>',
        (i > 0 ? '<button class="btn" onclick="VG.visite(' + (i - 1) + ')">Précédent</button>' : '') + (d ? '<button class="btn pri" onclick="closeM()">Terminer</button>' : '<button class="btn" onclick="closeM()">Quitter la visite</button><button class="btn pri" onclick="VG.visite(' + (i + 1) + ')">Suivant</button>'));
      var m = document.getElementById('modal'); if(m) m.classList.add('vg-top');
    };
  }
  /* Message de bienvenue des nouveaux postes (texte d'introduction) */
  var modal0 = window.modal;
  window.modal = function(t, body, foot){
    if(USER && estPP() && /^Bienvenue dans VIGIE/.test(String(t)) && /<div class="vg-tuto"><p><\/p>/.test(String(body)))
      body = String(body).replace('<div class="vg-tuto"><p></p>', '<div class="vg-tuto"><p>Vous êtes au poste « ' + esc(window.descCompte(moi())) + ' » : vous suivez votre salle d\'attente et vous envoyez chaque patient à l\'étape suivante.</p>');
    return modal0.apply(this, arguments.length ? [t, body, foot] : arguments);
  };
  /* Connexion d'un poste du parcours : la page d'arrivée est « Parcours patient » */
  var deco0 = window.deconnexion;
  window.deconnexion = function(){ ST.ctx = ''; if(ST.unsub){ try{ ST.unsub(); }catch(e){} ST.unsub = null; } return deco0.apply(this, arguments); };

  /* Pour les postes du parcours, « Parcours patient » vient en premier dans le menu */
  var navPP0 = window.nav;
  window.nav = function(){
    var r = navPP0.apply(this, arguments);
    try{
      if(estPP()){ var n = document.getElementById('nav'), bp = n && n.querySelector('button[onclick="go(\'parc\')"]'); if(bp && n.firstChild !== bp) n.insertBefore(bp, n.firstChild); }
    }catch(e){}
    return r;
  };
  /* Outils partagés avec le module Paie et congés */
  PP.fb = firebasePP; PP.hop = hopId; PP.cle = function(){ return cfg().cle; }; PP.local = estDemo;
  PP.I = {ST:ST, ecrire:ecrire, cfg:cfg, salles:salles, salle:salle, nomSalle:nomSalle, typeDe:typeDe, salleAdm:salleAdm, mesSalles:mesSalles, peutAgir:peutAgir,
    journal:journalPP, uid:uidPP, preparer:preparer, redessiner:redessiner, heure:heure, jourDe:jourDe, jourFr:jourFr, duree:duree, norm:norm, moi:moi, gestion:gestion, estDG:estDG,
    lienTel:lienTel, blocContact:blocContact, catDe:catDe, etapeCourante:etapeCourante, aLaPage:aLaPage, nettoyer:nettoyer};
  /* Version affichée */
  try{ var f = document.querySelector('.side .foot'); if(f) f.textContent = 'VIGIE · Version ' + VERSION; }catch(e){}
  /* Session rouverte après actualisation sur la page Parcours patient (ou pour un poste du parcours) */
  try{
    var ses = JSON.parse(sessionStorage.getItem('vigie.session') || 'null');
    if(USER && ROLES[USER.role]){
      if(ses && ses.vue === 'parc') VIEW = 'parc';
      if(ROLES[USER.role].menu.indexOf(VIEW) < 0 && VIEW !== 'adm' && VIEW !== 'equipe' && VIEW !== 'svcd' && VIEW !== 'msg') VIEW = ROLES[USER.role].menu[0];
      render();
    }
  }catch(e){}
})();
