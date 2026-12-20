(function(){   // AJOUTE 0.9.8 étape 2 : module isolé (une seule variable globale : window.DM)
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (étape 2, 14/12/2026) – DOSSIER MÉDICAL DU PATIENT
     ERGI SYSTEMS NUMERIC
     Le dossier ouvert par le bureau d'enrôlement suit le patient dans chaque service ;
     chaque service l'enrichit :
     1. PRISE DES PARAMÈTRES par l'infirmier (case « Prise des paramètres », avant le
        médecin) : tension, pouls, température, fréquence respiratoire, saturation,
        poids, taille (IMC calculé), glycémie, douleur ; valeurs inhabituelles signalées.
     2. CONSULTATION STRUCTURÉE (sur le modèle des logiciels médicaux français) :
        synthèse à gauche (allergies, antécédents, traitements, paramètres, venues
        précédentes), consultation à droite (motif, histoire de la maladie, examen
        clinique, diagnostic et code CIM-10, conduite à tenir).
     3. DICTAPHONE : le médecin enregistre sa voix ; l'audio est JOINT AU DOSSIER
        (rien n'est envoyé à un service de transcription : les données restent dans VIGIE).
     4. ORDONNANCE avec en-tête pré-rempli (logo et coordonnées de l'établissement,
        service, médecin, grade, N° d'Ordre, patient, âge, poids, date), imprimable ;
        la pharmacie la reçoit pour chiffrer les médicaments.
     5. RÉSULTATS du laboratoire et de l'imagerie : résultat par examen, compte rendu,
        fichiers PDF ou images (2 Mo au plus, pas de DICOM), envoyés au médecin
        prescripteur (message automatique et liste « Résultats reçus »).
     SÉCURITÉ : le contenu médical n'est montré qu'aux soignants du patient
     (médecin du patient ou de sa salle, infirmier de sa salle pour les paramètres et
     l'ordonnance, examens pour leurs examens, pharmacie pour l'ordonnance) ; jamais à
     l'administration, à la caisse ni à l'enrôlement. Chaque ouverture du dossier
     médical est tracée (dossier.acces).
     Fichiers (audio, comptes rendus) : documents « hopitaux/<hop>--fic--<clé>--<id>--<n> »
     de 700 Ko, copie dans IndexedDB du poste ; renvoi automatique après une coupure.
     ========================================================= */
  var VERSION = '0.9.8';
  if(!window.PP || !PP.I || !PP.H || !window.EN) return;   // parcours patient et enrôlement nécessaires
  var I = PP.I, H = PP.H;
  var DM = window.DM = {version:VERSION};
  var MAX_FIC = 2 * 1024 * 1024;   // pièce jointe : 2 Mo au plus (décision du 14/12/2026)
  var TYPES_FIC = {'application/pdf':'PDF', 'image/jpeg':'Image', 'image/png':'Image', 'image/webp':'Image'};   // pas de DICOM
  var MAX_AUDIO = 600;   // dictée : 10 minutes au plus (environ 1,8 Mo)
  var BLOC = 700000;   // taille d'un document de fichier (Firestore : 1 Mo par document)

  /* ---------------------------------------------------------------- outils */
  function D(){ return EN.D(); }
  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function maint(){ return Date.now(); }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t + ', par ' + (USER ? USER.nom : '')}); }
  function compte(login){ return (S.comptes || []).find(function(c){ return c.login === login; }); }
  function moi(){ return (USER && compte(USER.login)) || USER || {}; }
  function role(){ return USER ? USER.role : ''; }
  function venue(did, vid){ var d = D()[did]; return d ? (d.venues || []).find(function(v){ return v.id === vid; }) || null : null; }
  function patient(did){ return EN.ppDuDossier(did); }
  function idL(id){ return EN.idLisible(id); }
  function age(naiss){ if(!naiss) return ''; var d = new Date(naiss + 'T00:00:00'), n = new Date(), a = n.getFullYear() - d.getFullYear(); if(n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; }
  function dateH(t){ return t ? new Date(t).toLocaleDateString('fr-FR') + ' ' + I.heure(t) : ''; }
  function nl(t){ return esc(t || '').replace(/\n/g, '<br>'); }
  function val(id){ var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
  function msg(logins, txt){ logins = (logins || []).filter(function(l){ return l && (!USER || l !== USER.login); }); if(logins.length && window.VG && VG.envoyerAuto) try{ VG.envoyerAuto(logins, txt, 'info'); }catch(e){} }
  function large(){ var m = document.getElementById('modal'); if(m) m.classList.add('dm-l'); }

  /* ---------------------------------------------------------------- droits (SÉCURITÉ) */
  function dansMaSalle(did, v){ var p = patient(did); return !!p && p.venue === v.id && I.mesSalles().indexOf(p.sal) > -1; }
  function estMedecinDe(did, v){
    if(role() !== 'medecin' || !v) return false;
    if(v.med === USER.login || dansMaSalle(did, v)) return true;
    return (v.cs || []).some(function(c){ return c.med === USER.login; }) || (v.dem || []).some(function(x){ return x.parLogin === USER.login; }) || (v.res || []).some(function(r){ return r.pour === USER.login; });
  }
  function estSoignant(did, v){ return ['infirmier', 'hospit'].indexOf(role()) > -1 && !!v && dansMaSalle(did, v); }
  function estExamen(did, v){ return role() === 'examen' && !!v && dansMaSalle(did, v); }
  function estPharma(did, v){ return role() === 'pharma' && !!v && dansMaSalle(did, v); }
  DM.droits = function(did, vid){
    var v = venue(did, vid), m = estMedecinDe(did, v), s = estSoignant(did, v), x = estExamen(did, v), ph = estPharma(did, v);
    return {tout:m, params:m || s, ecrireParams:m || s, ords:m || s || ph, allergies:m || s || ph || x, resultats:x, clinique:x, aucun:!(m || s || x || ph)};   // MODIFIE 1.0 : + clinique (le laboratoire et l'imagerie lisent les paramètres et l'examen clinique, sans les modifier) ; allergies aussi pour eux
  };
  function tracer(did, quoi){   // journal des accès au dossier médical (100 derniers)
    var d = D()[did]; if(!d || !USER) return;
    d.acces = d.acces || [];
    var t = maint(), der = d.acces.find(function(a){ return a.login === USER.login && a.quoi === quoi; });
    if(der && t - der.t < 3600000) return;   // une trace par personne, par action et par heure
    d.acces.unshift({id:'a' + uid(), t:t, login:USER.login, nom:USER.nom, role:USER.role, quoi:quoi});
    if(d.acces.length > 100) d.acces.length = 100;
    save();
  }

  /* ---------------------------------------------------------------- fichiers (audio, comptes rendus, images) */
  var IDB = null;
  function idb(){
    if(IDB) return IDB;
    IDB = new Promise(function(ok, ko){ try{ var r = indexedDB.open('vigie-fichiers', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('f'); }; r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ko(r.error); }; }catch(e){ ko(e); } });
    return IDB;
  }
  function idbPut(k, v){ return idb().then(function(db){ return new Promise(function(ok, ko){ var t = db.transaction('f', 'readwrite'); t.objectStore('f').put(v, k); t.oncomplete = function(){ ok(); }; t.onerror = function(){ ko(t.error); }; }); }); }
  function idbGet(k){ return idb().then(function(db){ return new Promise(function(ok){ var t = db.transaction('f', 'readonly'), r = t.objectStore('f').get(k); r.onsuccess = function(){ ok(r.result || null); }; r.onerror = function(){ ok(null); }; }); }).catch(function(){ return null; }); }
  function cleFic(fid){ return PP.hop() + '--fic--' + PP.cle() + '--' + fid; }
  function enDataUrl(blob){ return new Promise(function(ok, ko){ var r = new FileReader(); r.onload = function(){ ok(r.result); }; r.onerror = function(){ ko(r.error); }; r.readAsDataURL(blob); }); }
  function enBlob(url){ var m = /^data:([^;,]*)(;base64)?,(.*)$/.exec(url || ''); if(!m) return null; var b = atob(m[3]), a = new Uint8Array(b.length); for(var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], {type:m[1]}); }
  var ATT = 'vigie.fic.attente';
  function attente(){ try{ return JSON.parse(localStorage.getItem(ATT) || '[]'); }catch(e){ return []; } }
  function majAttente(L){ try{ localStorage.setItem(ATT, JSON.stringify(L)); }catch(e){} }
  async function envoyer(k, url){
    var fb = await PP.fb(), n = Math.ceil(url.length / BLOC);
    for(var i = 0; i < n; i++) await fb.fs.setDoc(fb.fs.doc(fb.db, 'hopitaux', k + '--' + i), {hopital:PP.hop(), i:i, n:n, d:url.slice(i * BLOC, (i + 1) * BLOC)});
  }
  async function renvoyer(){   // fichiers restés sur le poste après une coupure
    if(PP.local()) return;
    var L = attente(); if(!L.length) return;
    for(var j = 0; j < L.length; j++){ try{ var u = await idbGet(L[j]); if(u) await envoyer(L[j], u); L[j] = ''; }catch(e){} }
    majAttente(L.filter(Boolean));
  }
  setInterval(function(){ if(USER) renvoyer(); }, 60000);
  DM.ecrireFic = async function(blob, nom){
    var url = await enDataUrl(blob), fid = 'f' + uid(), k = cleFic(fid), envoye = true;
    try{ await idbPut(k, url); }catch(e){}
    if(!PP.local()){ try{ await envoyer(k, url); }catch(e){ envoye = false; var L = attente(); L.push(k); majAttente(L); } }
    return {fid:fid, nom:String(nom || 'fichier').slice(0, 80), type:blob.type || '', taille:blob.size, envoye:envoye};
  };
  DM.lireFic = async function(fid){
    var k = cleFic(fid), u = await idbGet(k); if(u) return u;
    if(PP.local()) return null;
    try{
      var fb = await PP.fb(), s0 = await fb.fs.getDoc(fb.fs.doc(fb.db, 'hopitaux', k + '--0')); if(!s0.exists()) return null;
      var d0 = s0.data(), parts = [d0.d];
      for(var i = 1; i < d0.n; i++){ var s = await fb.fs.getDoc(fb.fs.doc(fb.db, 'hopitaux', k + '--' + i)); if(!s.exists()) return null; parts.push(s.data().d); }
      u = parts.join(''); idbPut(k, u).catch(function(){}); return u;
    }catch(e){ return null; }
  };
  var URLS = [];
  DM.voirFic = async function(fid, nom){
    var u = await DM.lireFic(fid); if(!u) return toast('Fichier introuvable sur ce poste et en ligne (connexion ?).');
    var b = enBlob(u); if(!b) return toast('Fichier illisible.');
    var o = URL.createObjectURL(b); URLS.push(o);
    var a = document.createElement('a'); a.href = o; a.target = '_blank'; a.rel = 'noopener';
    if(!/^image\/|^application\/pdf|^audio\//.test(b.type)) a.download = nom || 'fichier';
    document.body.appendChild(a); a.click(); a.remove();
  };
  DM.ecouter = async function(fid, zone){
    var z = document.getElementById(zone); if(!z) return;
    z.innerHTML = '<span class="mute">Chargement…</span>';
    var u = await DM.lireFic(fid); if(!u){ z.innerHTML = '<span class="dm-al">Audio introuvable (connexion ?)</span>'; return; }
    var b = enBlob(u), o = URL.createObjectURL(b); URLS.push(o);
    z.innerHTML = '<audio controls autoplay src="' + o + '" style="width:100%"></audio>';
  };
  function ficHTML(f){ return '<button class="btn sm" onclick="DM.voirFic(\'' + esc(f.fid) + '\',\'' + esc(f.nom).replace(/'/g, '') + '\')">' + esc(TYPES_FIC[f.type] || 'Fichier') + ' · ' + esc(f.nom) + ' (' + Math.ceil(f.taille / 1024) + ' Ko)</button>'; }

  /* ---------------------------------------------------------------- styles */
  var css = document.createElement('style');
  css.textContent =
    '.modal.dm-l .box{width:min(1120px,100%)}' +
    '.dm-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.7fr);gap:14px}@media(max-width:860px){.dm-g{grid-template-columns:minmax(0,1fr)}}' +
    '.dm-s{background:#f5f8fb;border:1px solid #dbe3ec;border-radius:12px;padding:10px 12px;font-size:13px}.dm-s h4{margin:10px 0 4px;font-size:13px;color:#12304a;text-transform:uppercase;letter-spacing:.03em}.dm-s h4:first-child{margin-top:0}' +
    '.dm-al{color:#b42318;font-weight:700}.dm-alb{background:#fdecec;border:1px solid #f3b7b7;border-radius:8px;padding:6px 8px;color:#b42318;font-weight:600}' +
    '.dm-f label{display:block;font-size:13px;font-weight:600;margin-top:8px}.dm-f textarea,.dm-f input,.dm-f select{width:100%;box-sizing:border-box;margin-top:3px}.dm-f textarea{min-height:58px;font:inherit}' +
    '.dm-2{display:grid;grid-template-columns:2fr 1fr;gap:8px}.dm-pg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}@media(max-width:640px){.dm-pg{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '.dm-pg label{font-size:12px;font-weight:600}.dm-pg input{width:100%;box-sizing:border-box}' +
    '.dm-b{border:1px solid #dbe3ec;border-radius:12px;padding:10px 12px;margin-top:12px}.dm-b>b{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}' +
    '.dm-pt{font-size:12px;border-collapse:collapse;width:100%}.dm-pt td,.dm-pt th{padding:3px 5px;border-bottom:1px solid #e6edf3;text-align:left}.dm-hs{color:#b54708;font-weight:700}' +
    '.dm-it{border-top:1px dashed #dbe3ec;padding:6px 0}.dm-it:first-of-type{border-top:0}.dm-n{background:#1fc7b6;color:#04363a;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:700}' +
    '.dm-rec{width:68px;height:68px;border-radius:50%;border:0;background:#d63b3b;color:#fff;font-size:13px;font-weight:700;cursor:pointer}.dm-rec.on{animation:dmp 1s infinite}@keyframes dmp{50%{box-shadow:0 0 0 10px rgba(214,59,59,.2)}}' +
    '.dm-ol{width:100%;border-collapse:collapse}.dm-ol td{padding:3px}.dm-ol input{width:100%;box-sizing:border-box}' +
    '.chip.dmc{background:#e7f6f4;color:#0f766e}.chip.dmr{background:#1fc7b6;color:#04363a}';
  document.head.appendChild(css);

  /* ---------------------------------------------------------------- en-tête patient */
  function entete(did, v){
    var d = D()[did], p = patient(did), voit = (EN.voitNom ? EN.voitNom(p) : EN.voitIdentite(p)) || estMedecinDe(did, v);   // MODIFIE 0.9.8 : nom visible des services (choix B)
    var nom = voit ? '<b>' + esc(EN.nomComplet(d)) + '</b> · ' : '';
    return '<div style="margin-bottom:8px">' + nom + '<span class="en-id" style="font-size:14px">' + esc(idL(did)) + '</span><div class="mute" style="font-size:13px">' + (d.sexe === '01' ? 'Masculin' : 'Féminin') + ' · ' + age(d.naiss) + ' ans' +
      (v ? ' · venue du ' + esc(new Date(v.debut).toLocaleDateString('fr-FR')) + ' · ' + esc(v.medNom || '') + (v.spec ? ' (' + esc(v.spec) + ')' : '') : '') + '</div></div>';
  }
  function allergiesHTML(d){ var a = d.atcd && d.atcd.all; return a ? '<div class="dm-alb">Allergies : ' + esc(a) + '</div>' : '<div class="mute" style="font-size:12px">Allergies : non renseignées</div>'; }

  /* =========================================================
     1. PARAMÈTRES
     ========================================================= */
  var PAR = [   // clé, libellé, unité, min, max (valeurs plausibles), seuils « à surveiller »
    ['ta_s', 'Tension systolique', 'mmHg', 50, 300, function(x){ return x >= 160 || x < 90; }],
    ['ta_d', 'Tension diastolique', 'mmHg', 20, 200, function(x){ return x >= 100 || x < 50; }],
    ['fc', 'Pouls', 'bpm', 20, 250, function(x){ return x > 120 || x < 50; }],
    ['temp', 'Température', '°C', 30, 45, function(x){ return x >= 38 || x < 35.5; }],
    ['fr', 'Fréquence respiratoire', '/min', 5, 80, function(x){ return x > 24 || x < 10; }],
    ['spo2', 'Saturation (SpO2)', '%', 50, 100, function(x){ return x < 94; }],
    ['poids', 'Poids', 'kg', 0.3, 400, null],
    ['taille', 'Taille', 'cm', 20, 250, null],
    ['glyc', 'Glycémie', 'g/L', 0.1, 10, function(x){ return x >= 2 || x < 0.6; }],
    ['douleur', 'Douleur (0 à 10)', '/10', 0, 10, function(x){ return x >= 7; }]
  ];
  function imc(m){ return m.poids && m.taille ? Math.round(m.poids / Math.pow(m.taille / 100, 2) * 10) / 10 : 0; }
  function horsNormes(m){ return PAR.filter(function(x){ return x[5] && m[x[0]] !== undefined && m[x[0]] !== null && m[x[0]] !== '' && x[5](+m[x[0]]); }).map(function(x){ return x[1]; }); }
  function valeurP(m, k){ var x = PAR.find(function(y){ return y[0] === k; }); var v = m[k]; if(v === undefined || v === null || v === '') return ''; return '<span class="' + (x[5] && x[5](+v) ? 'dm-hs' : '') + '">' + esc(String(v).replace('.', ',')) + '</span>'; }
  function resumeParams(m){
    if(!m) return '<span class="mute">Pas encore de paramètres.</span>';
    var t = [];
    if(m.ta_s || m.ta_d) t.push('TA ' + valeurP(m, 'ta_s') + '/' + valeurP(m, 'ta_d') + ' mmHg');
    if(m.fc) t.push('Pouls ' + valeurP(m, 'fc') + ' bpm'); if(m.temp) t.push(valeurP(m, 'temp') + ' °C'); if(m.fr) t.push('FR ' + valeurP(m, 'fr') + '/min');
    if(m.spo2) t.push('SpO2 ' + valeurP(m, 'spo2') + ' %'); if(m.poids) t.push(valeurP(m, 'poids') + ' kg'); if(m.taille) t.push(valeurP(m, 'taille') + ' cm');
    if(imc(m)) t.push('IMC ' + String(imc(m)).replace('.', ',')); if(m.glyc) t.push('Glycémie ' + valeurP(m, 'glyc') + ' g/L'); if(m.douleur !== undefined && m.douleur !== '') t.push('Douleur ' + valeurP(m, 'douleur') + '/10');
    return t.join(' · ') + '<div class="mute" style="font-size:11px">' + dateH(m.t) + ' · ' + esc(m.par) + '</div>' + (m.obs ? '<div style="font-size:12px">' + nl(m.obs) + '</div>' : '');
  }
  DM.resumeParams = function(m){ return resumeParams(m); };   // AJOUTE (cahier des charges §3.2) : utilisé par l'historique du patient (traitements.js)
  function derniers(v){ return v && v.params && v.params.length ? v.params[v.params.length - 1] : null; }
  /* AJOUTE 1.0 (18/12/2026) : RENSEIGNEMENTS CLINIQUES POUR LE LABORATOIRE ET L'IMAGERIE
     Le service qui réalise l'examen lit (sans les modifier) les derniers paramètres du patient
     (poids, tension, température, glycémie…) et l'examen clinique du médecin (motif, examen
     clinique, diagnostic), pour ajuster ses dosages et ses réactifs. Lecture tracée. */
  function cliniqueLabo(did, v){
    var d = D()[did] || {}, c = (v.cs || []).slice(-1)[0], m = derniers(v);
    var h = '<div class="dm-s dm-cl" style="margin-top:10px"><b>Renseignements cliniques</b> <span class="mute" style="font-size:11px">(lecture seule, transmis par le médecin)</span>' +
      '<div style="margin-top:4px">' + allergiesHTML(d) + '</div>' +
      '<div style="margin-top:4px"><b>Paramètres :</b> ' + resumeParams(m) + '</div>';
    if(c){
      [['motif', 'Motif'], ['exam', 'Examen clinique'], ['diag', 'Diagnostic']].forEach(function(k){ if(c[k[0]]) h += '<div style="margin-top:4px"><b>' + k[1] + ' :</b> ' + nl(c[k[0]]) + '</div>'; });
      h += '<div class="mute" style="font-size:11px">' + esc(c.medNom || '') + ' · ' + dateH(c.t) + '</div>';
    } else h += '<div class="mute" style="font-size:12px;margin-top:4px">Pas encore d\'examen clinique saisi par le médecin.</div>';
    var pp0 = patient(did), dm = (v.dem || []).filter(function(x){ return x.rc && (!pp0 || x.svc === pp0.sal); }).slice(-1)[0];   // renseignements destinés à ce service
    if(dm) h += '<div style="margin-top:4px"><b>Renseignements du prescripteur :</b> ' + nl(dm.rc) + '</div>';
    return h + '</div>';
  }
  DM.cliniqueLabo = function(did, vid){ var v = venue(did, vid); if(!v || !DM.droits(did, vid).clinique) return ''; tracer(did, 'clinique'); return cliniqueLabo(did, v); };   // SÉCURITÉ : service d'examen du patient seulement
  DM.params = function(did, vid){
    var v = venue(did, vid); if(!v) return;
    if(!DM.droits(did, vid).ecrireParams) return toast('Seuls l\'infirmier et le médecin du patient prennent ses paramètres.');   // SÉCURITÉ
    var d = D()[did], prec = derniers(v) || {};
    modal('Prise des paramètres', entete(did, v) + allergiesHTML(d) +
      '<div class="dm-pg" style="margin-top:10px">' + PAR.map(function(x){ return '<label>' + esc(x[1]) + ' <span class="mute">(' + esc(x[2]) + ')</span><input type="number" step="any" min="' + x[3] + '" max="' + x[4] + '" id="dm_p_' + x[0] + '" inputmode="decimal"' + ((x[0] === 'taille') && prec.taille ? ' value="' + prec.taille + '"' : '') + '></label>'; }).join('') + '</div>' +
      '<div class="dm-f"><label>Observations<textarea id="dm_p_obs" maxlength="500" placeholder="Ex. : patient essoufflé, à jeun depuis ce matin…"></textarea></label></div><div id="dm_perr" class="dm-al" style="margin-top:6px"></div>',
      '<button class="btn" onclick="DM.retour(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="DM.paramsOk(\'' + did + '\',\'' + vid + '\')">Enregistrer les paramètres</button>');
  };
  DM.paramsOk = function(did, vid){
    var v = venue(did, vid), e = document.getElementById('dm_perr'); if(!v) return closeM();
    if(!DM.droits(did, vid).ecrireParams) return;   // SÉCURITÉ
    var m = {}, n = 0, err = '';
    PAR.forEach(function(x){ var s = val('dm_p_' + x[0]).replace(',', '.'); if(s === '') return; var f = +s; if(isNaN(f) || f < x[3] || f > x[4]){ err = err || x[1] + ' : valeur impossible (' + x[3] + ' à ' + x[4] + ' ' + x[2] + ').'; return; } m[x[0]] = f; n++; });
    if(err){ if(e) e.textContent = err; return; }
    if(!n){ if(e) e.textContent = 'Saisissez au moins un paramètre.'; return; }
    m.obs = val('dm_p_obs').slice(0, 500); m.id = 'p' + uid(); m.t = maint(); m.par = USER.nom; m.parLogin = USER.login;
    v.params = v.params || []; v.params.push(m);
    var hs = horsNormes(m);
    journal('Paramètres pris pour ' + idL(did) + (hs.length ? ' (à surveiller : ' + hs.join(', ') + ')' : ''));
    save();
    var p = patient(did); if(p) I.ecrire(p);
    toast('Paramètres enregistrés' + (hs.length ? ' : à surveiller ' + hs.join(', ') : '') + '.');
    DM.retour(did, vid);
  };
  /* destination « médecin » : d'abord la prise des paramètres s'il y a un infirmier et qu'ils ne sont pas pris */
  function salleMedecin(v){ var L = I.salles(); return (L.find(function(s){ return s.type === 'consult' && s.spec === v.spec; }) || L.find(function(s){ return s.type === 'consult'; }) || {}).id; }
  function infirmierActif(){ return (S.comptes || []).some(function(c){ return c.role === 'infirmier' && c.actif !== false; }); }
  DM.suiteMedecin = function(p, v){ v = v || EN.venueDe(p); if(!v) return null; if(I.salle('param') && infirmierActif() && !(v.params && v.params.length)) return 'param'; return salleMedecin(v); };
  DM.salleMedecin = salleMedecin;

  /* =========================================================
     2. CONSULTATION ET ANTÉCÉDENTS
     ========================================================= */
  var ATCD = [['med', 'Antécédents médicaux'], ['chir', 'Antécédents chirurgicaux'], ['gyn', 'Gynéco-obstétricaux'], ['fam', 'Antécédents familiaux'], ['all', 'Allergies'], ['ttt', 'Traitements en cours'], ['hab', 'Mode de vie (tabac, alcool…)']];
  var CS = [['motif', 'Motif de consultation', 2], ['hdm', 'Histoire de la maladie', 3], ['exam', 'Examen clinique', 3], ['diag', 'Diagnostic', 2], ['cat', 'Conduite à tenir', 3]];
  function maCs(v){ return (v.cs || []).find(function(c){ return c.med === USER.login; }); }
  function lireCs(){ var o = {}, n = 0; CS.forEach(function(x){ var e = document.getElementById('dm_c_' + x[0]); if(e){ o[x[0]] = String(e.value || '').slice(0, 4000); if(o[x[0]].trim()) n++; } }); var c = document.getElementById('dm_c_cim'); if(c){ o.cim = String(c.value || '').trim().toUpperCase().slice(0, 12); if(o.cim) n++; } return {o:o, n:n, la:!!document.getElementById('dm_c_motif')}; }
  /* enregistre la consultation en cours d'édition (avant d'ouvrir une autre fenêtre) */
  function sauverCs(did, vid, silence){
    var v = venue(did, vid), r = lireCs(); if(!v || !r.la || !estMedecinDe(did, v)) return false;
    var c = maCs(v);
    if(!c){ if(!r.n) return false; var m = moi(); c = {id:'c' + uid(), med:USER.login, medNom:USER.nom, spec:m.spec || v.spec || '', t:maint()}; v.cs = v.cs || []; v.cs.push(c); }
    var change = Object.keys(r.o).some(function(k){ return (c[k] || '') !== r.o[k]; }); if(!change) return false;
    Object.assign(c, r.o); c.maj = maint();
    journal('Consultation enregistrée pour ' + idL(did)); save();
    if(!silence) toast('Consultation enregistrée.');
    return true;
  }
  DM.enregCs = function(did, vid){ if(!sauverCs(did, vid, false)) toast('Rien de nouveau à enregistrer.'); };
  DM.aller = function(did, vid, fn, arg){ sauverCs(did, vid, true); DM[fn](did, vid, arg); };   // garde la saisie avant d'ouvrir une autre fenêtre
  DM.retour = function(did, vid){
    var v = venue(did, vid); if(estMedecinDe(did, v)) return DM.consult(did, vid);
    var p = patient(did); if(p && p.venue === vid) return PP.ouvrir(p.id); closeM();
  };
  function venuesAvant(d, v){ return (d.venues || []).filter(function(x){ return x.id !== v.id && x.debut < v.debut; }).reverse(); }
  DM.consult = function(did, vid){
    var d = D()[did], v = venue(did, vid); if(!d || !v) return toast('Dossier introuvable.');
    if(!estMedecinDe(did, v)) return toast('Le dossier médical est réservé aux soignants du patient.');   // SÉCURITÉ
    tracer(did, 'consultation');
    var a = d.atcd || {}, c = maCs(v) || {}, mp = derniers(v), autres = (v.cs || []).filter(function(x){ return x.med !== USER.login; });
    (v.res || []).forEach(function(r){ if(r.pour === USER.login && !r.lu){ r.lu = maint(); } }); save();
    var gauche = '<div class="dm-s">' + entete(did, v) + allergiesHTML(d) +
      '<h4>Antécédents <button class="btn sm" style="float:right" onclick="DM.aller(\'' + did + '\',\'' + vid + '\',\'atcd\')">Modifier</button></h4>' +
      ATCD.filter(function(x){ return x[0] !== 'all'; }).map(function(x){ return a[x[0]] ? '<div><b>' + esc(x[1]) + ' :</b> ' + nl(a[x[0]]) + '</div>' : ''; }).join('') + (ATCD.some(function(x){ return x[0] !== 'all' && a[x[0]]; }) ? '' : '<div class="mute">Non renseignés.</div>') +
      '<h4>Paramètres <button class="btn sm" style="float:right" onclick="DM.aller(\'' + did + '\',\'' + vid + '\',\'params\')">Prendre</button></h4>' + resumeParams(mp) +
      ((v.params || []).length > 1 ? '<div class="mute" style="font-size:11px">' + v.params.length + ' prises pendant cette venue.</div>' : '') +
      (autres.length ? '<h4>Autres consultations de cette venue</h4>' + autres.map(function(x){ return '<div class="dm-it"><b>' + esc(x.medNom) + '</b> (' + esc(x.spec) + ')<br>' + (x.diag ? 'Diagnostic : ' + nl(x.diag) : '') + (x.cat ? '<br>Conduite à tenir : ' + nl(x.cat) : '') + '</div>'; }).join('') : '') +
      '<h4>Venues précédentes</h4>' + (venuesAvant(d, v).map(function(x){ var cs = (x.cs || []).map(function(y){ return (y.diag ? esc(y.diag) : 'sans diagnostic') + ' (' + esc(y.medNom) + ')'; }).join(' ; '); return '<div class="dm-it">' + esc(new Date(x.debut).toLocaleDateString('fr-FR')) + ' · ' + esc(x.spec || '') + (cs ? '<br>' + cs : '') + ((x.ords || []).length ? '<br><span class="mute">' + x.ords.length + ' ordonnance(s)</span>' : '') + '</div>'; }).join('') || '<div class="mute">Première venue.</div>') +
      '</div>';
    var droite = '<div class="dm-f"><b style="font-size:15px">Consultation du ' + esc(new Date(c.t || maint()).toLocaleDateString('fr-FR')) + '</b>' + (c.maj ? ' <span class="mute" style="font-size:12px">enregistrée à ' + I.heure(c.maj) + '</span>' : '') +
      CS.map(function(x){ return x[0] === 'diag' ? '<div class="dm-2"><label>Diagnostic<textarea id="dm_c_diag" rows="2" maxlength="4000">' + esc(c.diag || '') + '</textarea></label><label>Code CIM-10 (facultatif)<input id="dm_c_cim" maxlength="12" placeholder="Ex. : J18.9" value="' + esc(c.cim || '') + '"></label></div>' : '<label>' + esc(x[1]) + '<textarea id="dm_c_' + x[0] + '" rows="' + x[2] + '" maxlength="4000">' + esc(c[x[0]] || '') + '</textarea></label>'; }).join('') +
      '<div style="margin-top:8px"><button class="btn pri" onclick="DM.enregCs(\'' + did + '\',\'' + vid + '\')">Enregistrer la consultation</button></div></div>';
    var aud = (v.audios || []).map(function(x, i){ return '<div class="dm-it"><b>' + esc(x.titre || 'Dictée ' + (i + 1)) + '</b> · ' + Math.round(x.dur) + ' s · ' + dateH(x.t) + ' · ' + esc(x.par) + (x.envoye === false ? ' <span class="dm-hs">(sur ce poste, envoi en attente)</span>' : '') + ' <button class="btn sm" onclick="DM.ecouter(\'' + esc(x.fid) + '\',\'dm_a' + i + '\')">Écouter</button><div id="dm_a' + i + '"></div></div>'; }).join('');
    var ords = (v.ords || []).map(function(o){ return '<div class="dm-it"><b>Ordonnance n° ' + esc(o.n) + '</b> · ' + dateH(o.t) + ' · ' + esc(o.medNom) + '<br>' + o.lignes.map(function(l){ return esc(l.m) + (l.poso ? ' — ' + esc(l.poso) : '') + (l.duree ? ' — ' + esc(l.duree) : ''); }).join('<br>') + ' <button class="btn sm" onclick="DM.imprimerOrd(\'' + did + '\',\'' + vid + '\',\'' + o.id + '\')">Imprimer</button></div>'; }).join('');
    var dem = (v.dem || []).map(function(x){ return '<div class="dm-it"><b>' + esc(I.nomSalle(x.svc)) + '</b> · ' + esc(x.ex.join(', ')) + ' · demandé ' + dateH(x.t) + ' par ' + esc(x.par) + '</div>'; }).join('');
    var res = (v.res || []).map(resHTML).join('');
    var bas = '<div class="dm-b"><b>Examens et résultats</b><div class="mute" style="font-size:12px">Pour demander un examen : glissez le patient sur le laboratoire ou l\'imagerie. Les résultats arrivent ici.</div>' + (dem || '') + (res || '<div class="mute">Aucun résultat pour l\'instant.</div>') + '</div>' +
      '<div class="dm-b"><b>Ordonnances <button class="btn sm pri" onclick="DM.aller(\'' + did + '\',\'' + vid + '\',\'ordonnance\')">Nouvelle ordonnance</button></b>' + (ords || '<div class="mute">Aucune ordonnance.</div>') + '</div>' +
      '<div class="dm-b"><b>Dictaphone <button class="btn sm pri" onclick="DM.aller(\'' + did + '\',\'' + vid + '\',\'dicter\')">Nouvelle dictée</button></b><div class="mute" style="font-size:12px">L\'enregistrement est joint au dossier ; il ne part vers aucun service extérieur.</div>' + (aud || '<div class="mute">Aucune dictée.</div>') + '</div>';   // résultats en premier
    modal('Dossier médical', '<div class="dm-g">' + gauche + '<div>' + droite + bas + '</div></div>',
      '<button class="btn" onclick="DM.fermer(\'' + did + '\',\'' + vid + '\')">Fermer</button>');
    large();
  };
  DM.fermer = function(did, vid){ sauverCs(did, vid, false); closeM(); };
  function resHTML(r){
    return '<div class="dm-it"><b>Résultats ' + esc(r.svcNom) + '</b> · ' + dateH(r.t) + ' · ' + esc(r.par) + (r.pour === (USER && USER.login) && r.lu && maint() - r.lu < 5000 ? ' <span class="dm-n">nouveau</span>' : '') +
      Object.keys(r.vals || {}).map(function(k){ return r.vals[k] ? '<div><b>' + esc(k) + ' :</b> ' + nl(r.vals[k]) + '</div>' : ''; }).join('') +
      (r.cr ? '<div><b>Compte rendu :</b> ' + nl(r.cr) + '</div>' : '') + ((r.fics || []).length ? '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">' + r.fics.map(ficHTML).join('') + '</div>' : '') + '</div>';
  }
  DM.atcd = function(did, vid){
    var d = D()[did], v = venue(did, vid); if(!d || !estMedecinDe(did, v)) return;   // SÉCURITÉ
    var a = d.atcd || {};
    modal('Antécédents', entete(did, v) + '<div class="dm-f">' + ATCD.filter(function(x){ return x[0] !== 'gyn' || d.sexe === '02'; }).map(function(x){ return '<label>' + esc(x[1]) + '<textarea id="dm_t_' + x[0] + '" rows="2" maxlength="2000"' + (x[0] === 'all' ? ' placeholder="Ex. : pénicilline (urticaire). Écrire « aucune connue » si le patient n\'en a pas."' : '') + '>' + esc(a[x[0]] || '') + '</textarea></label>'; }).join('') + '</div>' +
      (a.maj ? '<div class="mute" style="font-size:12px;margin-top:6px">Mis à jour le ' + dateH(a.maj.t) + ' par ' + esc(a.maj.par) + '</div>' : ''),
      '<button class="btn" onclick="DM.consult(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="DM.atcdOk(\'' + did + '\',\'' + vid + '\')">Enregistrer</button>');
  };
  DM.atcdOk = function(did, vid){
    var d = D()[did], v = venue(did, vid); if(!d || !estMedecinDe(did, v)) return;   // SÉCURITÉ
    var a = Object.assign({}, d.atcd || {});
    ATCD.forEach(function(x){ var e = document.getElementById('dm_t_' + x[0]); if(e) a[x[0]] = String(e.value || '').trim().slice(0, 2000); });
    a.maj = {t:maint(), par:USER.nom}; d.atcd = a;
    journal('Antécédents mis à jour pour ' + idL(did)); save(); toast('Antécédents enregistrés.'); DM.consult(did, vid);
  };

  /* =========================================================
     3. DICTAPHONE (audio joint au dossier)
     ========================================================= */
  var REC = null;   // {mr, flux, morceaux, debut, minuteur, did, vid}
  function arreterRec(garder){
    if(!REC) return; var r = REC; r.garder = garder;
    clearInterval(r.minuteur);
    try{ if(r.mr && r.mr.state !== 'inactive') r.mr.stop(); else if(!garder) fin(); }catch(e){}
    function fin(){ if(r.flux) r.flux.getTracks().forEach(function(t){ t.stop(); }); }
    if(!garder) REC = null;
  }
  var closeM0 = window.closeM;
  window.closeM = function(){ if(REC && !REC.fini) arreterRec(false); return closeM0.apply(this, arguments); };   // fermer la fenêtre coupe le micro
  function typeAudio(){ var L = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']; if(!window.MediaRecorder) return ''; for(var i = 0; i < L.length; i++){ try{ if(MediaRecorder.isTypeSupported(L[i])) return L[i]; }catch(e){} } return ''; }
  DM.dicter = function(did, vid){
    var v = venue(did, vid); if(!estMedecinDe(did, v)) return;   // SÉCURITÉ
    modal('Dictaphone', entete(did, v) +
      '<div style="display:flex;gap:16px;align-items:center;margin:10px 0"><button class="dm-rec" id="dm_rec" onclick="DM.recBasculer(\'' + did + '\',\'' + vid + '\')">REC</button><div><div id="dm_rt" style="font:700 24px ui-monospace,monospace">00:00</div><div class="mute" id="dm_rs" style="font-size:13px">Cliquez sur REC pour dicter (10 minutes au plus).</div></div></div>' +
      '<div id="dm_rz"></div>',
      '<button class="btn" onclick="DM.consult(\'' + did + '\',\'' + vid + '\')">Retour</button>');
  };
  function mmss(s){ s = Math.floor(s); return (s < 600 ? '0' : '') + Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  DM.recBasculer = async function(did, vid){
    var b = document.getElementById('dm_rec'), st = document.getElementById('dm_rs');
    if(REC && !REC.fini){ arreterRec(true); return; }
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !typeAudio()){ if(st) st.innerHTML = '<span class="dm-al">Ce navigateur ne permet pas d\'enregistrer. Utilisez Chrome, Edge ou Firefox récent.</span>'; return; }
    var flux;
    try{ flux = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}}); }
    catch(e){ if(st) st.innerHTML = '<span class="dm-al">Microphone indisponible : autorisez le micro pour VIGIE dans le navigateur (cadenas à gauche de l\'adresse). La page doit être en https.</span>'; return; }
    var ty = typeAudio(), mr = new MediaRecorder(flux, {mimeType:ty, audioBitsPerSecond:24000});
    REC = {mr:mr, flux:flux, morceaux:[], debut:maint(), did:did, vid:vid, type:ty.split(';')[0]};
    var r = REC;
    mr.ondataavailable = function(e){ if(e.data && e.data.size) r.morceaux.push(e.data); };
    mr.onstop = function(){
      r.flux.getTracks().forEach(function(t){ t.stop(); });
      if(!r.garder) return;
      r.fini = true; r.dur = (maint() - r.debut) / 1000; r.blob = new Blob(r.morceaux, {type:r.type});
      var z = document.getElementById('dm_rz'), bb = document.getElementById('dm_rec'), s2 = document.getElementById('dm_rs');
      if(bb){ bb.classList.remove('on'); bb.textContent = 'REC'; }
      if(s2) s2.textContent = 'Dictée terminée (' + Math.round(r.dur) + ' s). Écoutez-la puis joignez-la au dossier.';
      if(z){ var o = URL.createObjectURL(r.blob); URLS.push(o); z.innerHTML = '<audio controls src="' + o + '" style="width:100%"></audio><div class="dm-f"><label>Titre (facultatif)<input id="dm_rti" maxlength="60" placeholder="Ex. : observation d\'entrée"></label></div><div class="row" style="gap:8px;margin-top:8px"><button class="btn" onclick="DM.recJeter()">Recommencer</button><button class="btn pri" id="dm_rok" onclick="DM.recJoindre()">Joindre au dossier</button></div>'; }
    };
    mr.start(1000);
    if(b){ b.classList.add('on'); b.textContent = 'STOP'; }
    if(st) st.textContent = 'Enregistrement en cours… cliquez sur STOP pour terminer.';
    r.minuteur = setInterval(function(){ var s = (maint() - r.debut) / 1000, t = document.getElementById('dm_rt'); if(t) t.textContent = mmss(s); if(s >= MAX_AUDIO) arreterRec(true); }, 500);
  };
  DM.recJeter = function(){ var r = REC; REC = null; if(!r) return; DM.dicter(r.did, r.vid); };
  DM.recJoindre = async function(){
    var r = REC; if(!r || !r.blob) return;
    var bt = document.getElementById('dm_rok'); if(bt){ bt.disabled = true; bt.textContent = 'Envoi…'; }
    var ok = await DM.joindreAudio(r.did, r.vid, r.blob, r.dur, val('dm_rti'));
    REC = null;
    if(ok) DM.consult(r.did, r.vid); else if(bt){ bt.disabled = false; bt.textContent = 'Joindre au dossier'; }
  };
  /* joint une dictée au dossier (aussi utilisé par les tests) */
  DM.joindreAudio = async function(did, vid, blob, dur, titre){
    var v = venue(did, vid); if(!v || !estMedecinDe(did, v)) return false;   // SÉCURITÉ
    if(blob.size > 4 * 1024 * 1024){ toast('Dictée trop longue.'); return false; }
    var f;
    try{ f = await DM.ecrireFic(blob, 'dictee.' + (/ogg/.test(blob.type) ? 'ogg' : /mp4/.test(blob.type) ? 'm4a' : 'webm')); }catch(e){ toast('Dictée non enregistrée : ' + (e && e.message || e)); return false; }
    v = venue(did, vid); v.audios = v.audios || [];
    v.audios.push({id:'d' + uid(), fid:f.fid, type:f.type, taille:f.taille, dur:Math.round((+dur || 0) * 10) / 10, titre:String(titre || '').slice(0, 60), t:maint(), par:USER.nom, parLogin:USER.login, envoye:f.envoye});
    journal('Dictée jointe au dossier ' + idL(did) + ' (' + Math.round(dur || 0) + ' s)'); save();
    toast(f.envoye ? 'Dictée jointe au dossier.' : 'Dictée gardée sur ce poste : envoi automatique au retour de la connexion.');
    return true;
  };

  /* =========================================================
     4. ORDONNANCE (en-tête pré-rempli, imprimable)
     ========================================================= */
  function ligneOrd(l){ l = l || {}; return '<tr><td style="width:36%"><input class="dm_om" maxlength="80" placeholder="Médicament, dosage, forme" value="' + esc(l.m || '') + '"></td><td style="width:34%"><input class="dm_op" maxlength="120" placeholder="Posologie (ex. : 1 comprimé matin et soir)" value="' + esc(l.poso || '') + '"></td><td><input class="dm_od" maxlength="30" placeholder="Durée" value="' + esc(l.duree || '') + '"></td><td style="width:70px"><input class="dm_oq" type="number" min="0" placeholder="Qté" value="' + esc(l.qte || '') + '"></td></tr>'; }
  DM.ligneOrd = function(){ var t = document.getElementById('dm_ot'); if(t) t.insertAdjacentHTML('beforeend', ligneOrd()); };
  function enteteOrd(m){ return {medNom:USER.nom, spec:m.spec || '', grade:m.grade || '', ordre:m.ordre || ''}; }
  DM.ordonnance = function(did, vid){
    var d = D()[did], v = venue(did, vid); if(!estMedecinDe(did, v)) return;   // SÉCURITÉ
    var m = moi();
    modal('Nouvelle ordonnance', ordHTML(d, v, Object.assign(enteteOrd(m), {n:'(attribué à l\'enregistrement)', t:maint(), lignes:[], note:''}), true) +
      (m.ordre ? '' : '<div class="pp-note" style="margin-top:8px">Votre N° d\'Ordre n\'est pas renseigné : l\'administrateur peut l\'ajouter sur la page Comptes.</div>') +
      '<table class="dm-ol" id="dm_ot" style="margin-top:10px">' + ligneOrd() + ligneOrd() + ligneOrd() + '</table><button class="btn sm" style="margin-top:6px" onclick="DM.ligneOrd()">+ Ligne</button>' +
      '<div class="dm-f"><label>Mentions (facultatif)<textarea id="dm_on" maxlength="500" rows="2" placeholder="Ex. : à renouveler 1 fois ; non substituable"></textarea></label></div><div id="dm_oerr" class="dm-al"></div>',
      '<button class="btn" onclick="DM.consult(\'' + did + '\',\'' + vid + '\')">Retour</button><button class="btn pri" onclick="DM.ordonnanceOk(\'' + did + '\',\'' + vid + '\')">Enregistrer et imprimer</button>');
    large();
  };
  function numOrd(){ var t = new Date(), c = S.settings || (S.settings = {}); var j = t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate(); if(!c.ordSeq || c.ordSeq.j !== j) c.ordSeq = {j:j, n:0}; c.ordSeq.n++; return String(j).slice(2) + '-' + (c.ordSeq.n < 10 ? '00' : c.ordSeq.n < 100 ? '0' : '') + c.ordSeq.n + '-' + USER.login.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }
  DM.ordonnanceOk = function(did, vid){
    var v = venue(did, vid); if(!v || !estMedecinDe(did, v)) return;   // SÉCURITÉ
    var M = document.querySelectorAll('.dm_om'), P = document.querySelectorAll('.dm_op'), Du = document.querySelectorAll('.dm_od'), Q = document.querySelectorAll('.dm_oq'), L = [];
    Array.prototype.forEach.call(M, function(e, i){ var m = e.value.trim(); if(!m) return; L.push({m:m.slice(0, 80), poso:P[i].value.trim().slice(0, 120), duree:Du[i].value.trim().slice(0, 30), qte:Math.max(0, +Q[i].value || 0) || ''}); });
    if(!L.length){ var e = document.getElementById('dm_oerr'); if(e) e.textContent = 'Saisissez au moins un médicament.'; return; }
    var o = Object.assign({id:'o' + uid(), n:numOrd(), t:maint(), med:USER.login, lignes:L, note:val('dm_on').slice(0, 500)}, enteteOrd(moi()));
    v.ords = v.ords || []; v.ords.push(o);
    journal('Ordonnance ' + o.n + ' pour ' + idL(did)); save();
    var p = patient(did); if(p) I.ecrire(p);
    DM.consult(did, vid); toast('Ordonnance enregistrée.');
    DM.imprimerOrd(did, vid, o.id);
  };
  function ordHTML(d, v, o, apercu){
    var st = S.settings || {}, et = S.etab || {}, mp = derniers(v), logo = typeof st.logo === 'string' && /^data:image\//.test(st.logo) ? st.logo : '';
    var coord = [et.adresse, et.ville].filter(Boolean).join(', '), cont = [et.tel ? 'Tél. ' + et.tel : '', et.email].filter(Boolean).join(' · ');
    var h = '<div style="font:13px/1.45 Arial,Helvetica,sans-serif;color:#111;' + (apercu ? 'border:1px solid #dbe3ec;border-radius:10px;padding:12px' : 'padding:8mm 10mm') + '">' +
      '<table style="width:100%;border-collapse:collapse"><tr>' + (logo ? '<td style="width:84px;vertical-align:top"><img src="' + logo + '" alt="" style="max-width:76px;max-height:76px"></td>' : '') +
      '<td style="vertical-align:top"><b style="font-size:15px">' + esc(et.nom || st.hopital || '') + '</b><br>' + esc(coord) + (cont ? '<br>' + esc(cont) : '') + '<br>Service : Consultation ' + esc(o.spec || v.spec || '') + '</td>' +
      '<td style="vertical-align:top;text-align:right"><b>' + esc(o.medNom) + '</b><br>' + esc([o.grade, o.spec].filter(Boolean).join(' · ')) + '<br>N° d\'Ordre : ' + (o.ordre ? esc(o.ordre) : '<span style="color:#b42318">à renseigner</span>') + '</td></tr></table>' +
      '<hr style="border:0;border-top:2px solid #12304a;margin:8px 0">' +
      '<table style="width:100%;border-collapse:collapse"><tr><td>Patient : <b>' + esc(EN.nomComplet(d)) + '</b><br>' + (d.sexe === '01' ? 'Masculin' : 'Féminin') + ' · ' + age(d.naiss) + ' ans' + (mp && mp.poids ? ' · ' + String(mp.poids).replace('.', ',') + ' kg' : '') + '<br>Identifiant : ' + esc(idL(d.id)) + '</td>' +
      '<td style="text-align:right;vertical-align:top">' + esc(et.ville || '') + (et.ville ? ', le ' : 'Le ') + esc(new Date(o.t).toLocaleDateString('fr-FR')) + '<br>Ordonnance n° ' + esc(o.n) + '</td></tr></table>' +
      (d.atcd && d.atcd.all ? '<div style="margin-top:6px;font-weight:700">Allergies : ' + esc(d.atcd.all) + '</div>' : '') +
      '<div style="text-align:center;font-size:18px;font-weight:700;letter-spacing:4px;margin:14px 0 8px">ORDONNANCE</div>' +
      (o.lignes.length ? '<ol style="padding-left:20px;margin:0">' + o.lignes.map(function(l){ return '<li style="margin-bottom:8px"><b>' + esc(l.m) + '</b>' + (l.qte ? ' · Qté : ' + esc(l.qte) : '') + (l.poso || l.duree ? '<br>' + esc(l.poso) + (l.duree ? ' · pendant ' + esc(l.duree) : '') : '') + '</li>'; }).join('') + '</ol>' : '') +
      (o.note ? '<div style="margin-top:8px">' + nl(o.note) + '</div>' : '') +
      (apercu ? '' : '<div style="margin-top:28mm;text-align:right">Signature et cachet du médecin</div><div style="margin-top:12mm;border-top:1px solid #ccc;padding-top:4px;font-size:10px;color:#666">Ordonnance éditée avec VIGIE · ' + esc(et.nom || '') + '</div>') + '</div>';
    return h;
  }
  DM.imprimerOrd = function(did, vid, oid){
    var d = D()[did], v = venue(did, vid), o = v && (v.ords || []).find(function(x){ return x.id === oid; }); if(!o) return;
    if(!(estMedecinDe(did, v) || estSoignant(did, v) || estPharma(did, v))) return;   // SÉCURITÉ
    EN.imprimer(ordHTML(d, v, o, false));
  };
  DM.ordHTML = function(did, vid, oid){ var d = D()[did], v = venue(did, vid), o = v && (v.ords || []).find(function(x){ return x.id === oid; }); return o ? ordHTML(d, v, o, false) : ''; };

  /* =========================================================
     5. EXAMENS DEMANDÉS ET RÉSULTATS
     ========================================================= */
  function noterDemande(p, dest, ex){
    var v = EN.venueDe(p); if(!v || role() !== 'medecin' || !ex || !ex.length) return;
    v.dem = v.dem || []; v.dem.push({id:'x' + uid(), svc:dest, ex:ex.slice(), t:maint(), par:USER.nom, parLogin:USER.login, rc:I.rcDemande || '', kp:dest === 'x:kine' ? I.kpDemande || null : null});   // MODIFIE 1.0 : + rc (renseignements cliniques du prescripteur) ; + kp (prescription de kinésithérapie : zone, séances)
    I.rcDemande = ''; I.kpDemande = null;   // AJOUTE 1.0 : une seule fois ; MODIFIE 1.0 (kiné) : + kpDemande
  }
  var exCaisse0 = H.examensCaisse;
  if(exCaisse0) H.examensCaisse = function(id, dest, ex, prec){ var p = I.ST.pts[id]; if(p) noterDemande(p, dest, ex); return exCaisse0.apply(this, arguments); };
  var apres0 = H.apresDeplacer;
  H.apresDeplacer = function(p, de, dest, extra){
    if(I.typeDe(dest) === 'examen' && role() === 'medecin' && p.dossier) noterDemande(p, dest, p.ex);   // le médecin glisse le patient sur le laboratoire ou l'imagerie
    if(apres0) apres0(p, de, dest, extra);
  };
  function prescripteur(v, svc, ex){
    var L = (v.dem || []).filter(function(x){ return x.svc === svc; }).reverse();
    var x = L.find(function(y){ return (ex || []).some(function(e){ return y.ex.indexOf(e) > -1; }); }) || L[0];
    return x ? x.parLogin : v.med;
  }
  DM.resultats = function(pid){
    var p = I.ST.pts[pid], v = EN.venueDe(p); if(!p || !v) return;
    if(!estExamen(p.dossier, v)) return toast('Seul le service qui réalise l\'examen saisit ses résultats.');   // SÉCURITÉ
    var ex = (p.ex && p.ex.length ? p.ex : ['Examen']), pour = prescripteur(v, p.sal, ex), c = compte(pour);
    modal('Résultats : ' + esc(I.nomSalle(p.sal)), entete(p.dossier, v) + DM.cliniqueLabo(p.dossier, v.id) +   // MODIFIE 1.0 : + renseignements cliniques (paramètres, examen clinique)
      '<div class="dm-f">' + ex.map(function(x, i){ return '<label>' + esc(x) + '<textarea class="dm_rv" data-ex="' + esc(x) + '" rows="2" maxlength="2000" placeholder="Résultat, valeurs et unités"></textarea></label>'; }).join('') +
      '<label>Compte rendu<textarea id="dm_rcr" rows="4" maxlength="6000"></textarea></label>' +
      '<label>Fichiers (PDF, JPG, PNG ; 2 Mo au plus chacun)<input type="file" id="dm_rf" multiple accept="application/pdf,image/jpeg,image/png,image/webp"></label></div>' +
      '<p class="mute" style="font-size:13px">Envoyé au médecin prescripteur : <b>' + esc(c ? c.nom : 'médecin du patient') + '</b>.</p><div id="dm_rerr" class="dm-al"></div>',
      '<button class="btn" onclick="PP.ouvrir(\'' + pid + '\')">Retour</button><button class="btn pri" id="dm_rok2" onclick="DM.resultatsOk(\'' + pid + '\')">Envoyer au médecin</button>');
  };
  DM.resultatsOk = async function(pid, fichiers){
    var p = I.ST.pts[pid], v = EN.venueDe(p), er = document.getElementById('dm_rerr'), bt = document.getElementById('dm_rok2');
    if(!p || !v || !estExamen(p.dossier, v)) return;   // SÉCURITÉ
    var vals = {}, n = 0;
    document.querySelectorAll('.dm_rv').forEach(function(e){ var t = String(e.value || '').trim().slice(0, 2000); vals[e.dataset.ex] = t; if(t) n++; });
    var cr = val('dm_rcr').slice(0, 6000), inp = document.getElementById('dm_rf'), F = fichiers || (inp && inp.files ? Array.prototype.slice.call(inp.files) : []);
    for(var i = 0; i < F.length; i++){
      if(!TYPES_FIC[F[i].type]){ if(er) er.textContent = '« ' + F[i].name + ' » : format refusé (PDF, JPG, PNG ou WEBP ; pas de DICOM).'; return; }
      if(F[i].size > MAX_FIC){ if(er) er.textContent = '« ' + F[i].name + ' » dépasse 2 Mo (' + (Math.round(F[i].size / 104857.6) / 10).toString().replace('.', ',') + ' Mo).'; return; }
    }
    if(!n && !cr && !F.length){ if(er) er.textContent = 'Saisissez un résultat, un compte rendu ou joignez un fichier.'; return; }
    if(bt){ bt.disabled = true; bt.textContent = 'Envoi…'; }
    var fics = [];
    try{ for(var j = 0; j < F.length; j++) fics.push(await DM.ecrireFic(F[j], F[j].name)); }
    catch(e){ if(er) er.textContent = 'Fichier non enregistré : ' + (e && e.message || e); if(bt){ bt.disabled = false; bt.textContent = 'Envoyer au médecin'; } return; }
    v = EN.venueDe(p);
    var ex = Object.keys(vals), pour = prescripteur(v, p.sal, ex);
    var r = {id:'r' + uid(), svc:p.sal, svcNom:I.nomSalle(p.sal), ex:ex, vals:vals, cr:cr, fics:fics.map(function(f){ return {fid:f.fid, nom:f.nom, type:f.type, taille:f.taille}; }), t:maint(), par:USER.nom, parLogin:USER.login, pour:pour, lu:0};
    v.res = v.res || []; v.res.push(r);
    journal('Résultats ' + r.svcNom + ' envoyés pour ' + idL(p.dossier)); save(); I.ecrire(p);
    msg([pour], 'Résultats disponibles (' + r.svcNom + ') pour le patient ' + idL(p.dossier) + ' : ' + ex.join(', ') + '. Ouvrez son dossier médical (Parcours patient > Résultats reçus).');
    toast('Résultats envoyés au médecin prescripteur.');
    PP.ouvrir(pid);
  };
  function resultatsNonLus(){
    if(role() !== 'medecin') return [];
    var out = [], Dd = D();
    Object.keys(Dd).forEach(function(k){ (Dd[k].venues || []).forEach(function(v){ (v.res || []).forEach(function(r){ if(r.pour === USER.login && !r.lu) out.push({did:k, vid:v.id, r:r}); }); }); });
    return out.sort(function(a, b){ return b.r.t - a.r.t; });
  }
  DM.resultatsNonLus = resultatsNonLus;

  /* =========================================================
     6. PHARMACIE : l'ordonnance pré-remplit le chiffrage
     ========================================================= */
  if(window.CA && CA.chiffrer){
    var chiffrer0 = CA.chiffrer;
    CA.chiffrer = function(pid){
      chiffrer0.apply(this, arguments);
      try{
        var p = I.ST.pts[pid], v = EN.venueDe(p); if(!v || !estPharma(p.dossier, v) || !(v.ords || []).length) return;
        var o = v.ords[v.ords.length - 1], z = document.getElementById('ca_meds'), d = D()[p.dossier];
        while(document.querySelectorAll('.ca_mn').length < o.lignes.length) CA.ligneMed();
        var N = document.querySelectorAll('.ca_mn'), Q = document.querySelectorAll('.ca_mq');
        o.lignes.forEach(function(l, i){ N[i].value = l.m; if(l.qte) Q[i].value = l.qte; });
        if(z) z.insertAdjacentHTML('beforebegin', '<div class="dm-s" style="margin-bottom:8px"><b>Ordonnance n° ' + esc(o.n) + '</b> · ' + esc(o.medNom) + ' · ' + dateH(o.t) + (d.atcd && d.atcd.all ? '<div class="dm-alb" style="margin-top:4px">Allergies : ' + esc(d.atcd.all) + '</div>' : '') + '<div style="margin-top:4px">' + o.lignes.map(function(l){ return esc(l.m) + (l.poso ? ' — ' + esc(l.poso) : '') + (l.duree ? ' — ' + esc(l.duree) : ''); }).join('<br>') + '</div><div class="mute" style="font-size:12px;margin-top:4px">Lignes pré-remplies depuis l\'ordonnance : ajoutez les prix unitaires.</div></div>');
      }catch(e){}
    };
  }

  /* =========================================================
     7. AFFICHAGE DANS LE PARCOURS
     ========================================================= */
  var jeton0 = H.jetonExtra;
  H.jetonExtra = function(p){
    var h = jeton0 ? jeton0(p) || '' : '', v = EN.venueDe(p); if(!v || p.fin) return h;
    var t = I.typeDe(p.sal);
    if((t === 'consult' || t === 'param') && (v.params || []).length) h += '<span class="chip dmc">Paramètres pris</span>';
    if(role() === 'medecin' && (v.res || []).some(function(r){ return r.pour === USER.login && !r.lu; })) h += '<span class="chip dmr">Résultats</span>';
    return h;
  };
  var ouvrir0 = H.ouvrirExtra;
  H.ouvrirExtra = function(p, agir){
    var r = ouvrir0 ? ouvrir0(p, agir) || {} : {}, c = '', a = '', av = '', v = EN.venueDe(p);
    if(v && p.dossier){
      var did = p.dossier, d = D()[did], t = I.typeDe(p.sal), dr = DM.droits(did, v.id);
      if(dr.tout){
        var nl2 = (v.res || []).filter(function(x){ return x.pour === USER.login && !x.lu; }).length;
        c += '<div class="dm-s" style="margin-top:10px">' + allergiesHTML(d) + '<div style="margin-top:6px"><b>Paramètres :</b> ' + resumeParams(derniers(v)) + '</div>' + (nl2 ? '<div style="margin-top:6px"><span class="dm-n">' + nl2 + ' résultat(s) nouveau(x)</span></div>' : '') + '</div>';
        av += '<button class="btn pri" onclick="DM.consult(\'' + did + '\',\'' + v.id + '\')">Dossier médical</button>';
      } else if(dr.params){
        var o = (v.ords || []).slice(-1)[0];
        c += '<div class="dm-s" style="margin-top:10px">' + allergiesHTML(d) + '<div style="margin-top:6px"><b>Paramètres :</b> ' + resumeParams(derniers(v)) + '</div>' +
          (o && t === 'hospit' ? '<div style="margin-top:6px"><b>Ordonnance n° ' + esc(o.n) + '</b> (' + esc(o.medNom) + ')<br>' + o.lignes.map(function(l){ return esc(l.m) + (l.poso ? ' — ' + esc(l.poso) : '') + (l.duree ? ' — ' + esc(l.duree) : ''); }).join('<br>') + '</div>' : '') + '</div>';
        if(agir) av += '<button class="btn' + ((v.params || []).length && t === 'param' ? '' : ' pri') + '" onclick="DM.params(\'' + did + '\',\'' + v.id + '\')">Prendre les paramètres</button>';
        if(agir && t === 'param' && (v.params || []).length){ var dst = salleMedecin(v); if(dst) av += '<button class="btn pri" onclick="closeM();PP.demander(\'' + p.id + '\',\'' + dst + '\')">Envoyer vers ' + esc(I.nomSalle(dst)) + '</button>'; }
      } else if(dr.resultats){
        var mes = (v.res || []).filter(function(x){ return x.svc === p.sal; });
        c += DM.cliniqueLabo(did, v.id);   // AJOUTE 1.0 : paramètres et examen clinique visibles du laboratoire
        c += '<div class="dm-s" style="margin-top:10px"><b>Examens demandés :</b> ' + esc((p.ex || []).join(', ') || '—') + (mes.length ? '<div style="margin-top:6px">' + mes.map(function(x){ return 'Résultats envoyés à ' + I.heure(x.t) + ' par ' + esc(x.par) + (x.fics.length ? ' (' + x.fics.length + ' fichier' + (x.fics.length > 1 ? 's' : '') + ')' : ''); }).join('<br>') + '</div>' : '') + '</div>';
        if(agir) av += '<button class="btn' + (mes.length ? '' : ' pri') + '" onclick="DM.resultats(\'' + p.id + '\')">Saisir les résultats</button>';
      } else if(dr.ords && (v.ords || []).length){
        c += '<div class="dm-s" style="margin-top:10px">' + allergiesHTML(d) + '<div style="margin-top:6px"><b>Ordonnance</b> : ' + v.ords.length + ' (la dernière pré-remplit le chiffrage)</div></div>';
      }
    }
    return {corps:(r.corps || '') + c, acts:(r.acts || '') + a, avant:(r.avant || '') + av};
  };
  var plat0 = H.plateauAvant;
  H.plateauAvant = function(){
    var h = plat0 ? plat0() : '';
    var L = resultatsNonLus(); if(!L.length) return h;
    return h + '<div class="card" style="margin-bottom:12px;border-left:4px solid #1fc7b6"><b>Résultats reçus (' + L.length + ')</b>' + L.slice(0, 12).map(function(x){ return '<div class="row" style="justify-content:space-between;gap:8px;margin-top:6px;flex-wrap:wrap"><span><span class="en-id">' + esc(idL(x.did)) + '</span> · ' + esc(x.r.svcNom) + ' : ' + esc(x.r.ex.join(', ')) + ' · ' + dateH(x.r.t) + '</span><button class="btn sm pri" onclick="DM.consult(\'' + x.did + '\',\'' + x.vid + '\')">Ouvrir le dossier médical</button></div>'; }).join('') + '</div>';
  };
})();
