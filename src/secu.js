/* =========================================================
   VIGIE 0.9.2 – SÉCURITÉ (module ajouté, ERGI SYSTEMS NUMERIC)
   - 0.9.2 : accès à la base par jeton du service d'authentification ERGI
   - Mots de passe : PBKDF2-HMAC-SHA256 (310 000 tours, sel de 16 octets),
     conversion automatique des anciens hachages à la connexion réussie.
   - « demo » n'ouvre plus aucun compte (MODIFIE 0.9.5 : supprimé partout, plus de démonstration).
   - 0.9.5 : hôpital en attente de validation ERGI : seul l'administrateur entre (SÉCURITÉ).
   - Mots de passe provisoires de 12 caractères ; 12 caractères minimum à l'inscription.
   - Blocage progressif après 5 échecs de connexion.
   - Logo : PNG / JPEG / WebP seulement, contenu vérifié, 2 Mo maximum, image recréée.
   - Import du personnel : CSV ou Excel (.xlsx) seulement, 5 Mo maximum, lecture locale.
   - Exports CSV : neutralisation des formules (= + - @) pour Excel.
   ========================================================= */
(function(){
  'use strict';
  var ITER = 310000, SEUIL_ECHECS = 5, CLE_ECHECS = 'vigie.echecs';

  /* ---------- PBKDF2-HMAC-SHA256 synchrone (états HMAC précalculés) ---------- */
  var P2 = (function(){
    var K = new Int32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    var IV = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var W = new Int32Array(64);
    function comp(H, M){
      var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7],i,t1,t2,x,y;
      for(i=0;i<16;i++) W[i]=M[i];
      for(i=16;i<64;i++){ x=W[i-15]; y=W[i-2];
        W[i]=(((x>>>7)|(x<<25))^((x>>>18)|(x<<14))^(x>>>3)) + W[i-7] + (((y>>>17)|(y<<15))^((y>>>19)|(y<<13))^(y>>>10)) + W[i-16] | 0; }
      for(i=0;i<64;i++){
        t1 = h + (((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7))) + ((e&f)^(~e&g)) + K[i] + W[i] | 0;
        t2 = (((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10))) + ((a&b)^(a&c)^(b&c)) | 0;
        h=g; g=f; f=e; e=d+t1|0; d=c; c=b; b=a; a=t1+t2|0; }
      H[0]=H[0]+a|0;H[1]=H[1]+b|0;H[2]=H[2]+c|0;H[3]=H[3]+d|0;H[4]=H[4]+e|0;H[5]=H[5]+f|0;H[6]=H[6]+g|0;H[7]=H[7]+h|0;
    }
    function sha(bytes){
      var l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, buf = new Uint8Array(n); buf.set(bytes); buf[l] = 0x80;
      var bits = l * 8; buf[n-4]=bits>>>24; buf[n-3]=bits>>>16; buf[n-2]=bits>>>8; buf[n-1]=bits; buf[n-5]=Math.floor(bits/4294967296);
      var H = new Int32Array(IV), M = new Int32Array(16);
      for(var o=0;o<n;o+=64){ for(var j=0;j<16;j++) M[j]=(buf[o+4*j]<<24)|(buf[o+4*j+1]<<16)|(buf[o+4*j+2]<<8)|buf[o+4*j+3]; comp(H,M); }
      return H;
    }
    function octets(H){ var b=new Uint8Array(32); for(var i=0;i<8;i++){ b[4*i]=H[i]>>>24; b[4*i+1]=H[i]>>>16; b[4*i+2]=H[i]>>>8; b[4*i+3]=H[i]; } return b; }
    function derive(pwd, salt, it){
      var key = pwd.length > 64 ? octets(sha(pwd)) : pwd, k = new Uint8Array(64), j, q; k.set(key);
      var ip = new Int32Array(16), op = new Int32Array(16);
      for(j=0;j<16;j++){ var w=(k[4*j]<<24)|(k[4*j+1]<<16)|(k[4*j+2]<<8)|k[4*j+3]; ip[j]=w^0x36363636; op[j]=w^0x5c5c5c5c; }
      var Hi = new Int32Array(IV), Ho = new Int32Array(IV); comp(Hi, ip); comp(Ho, op);
      var m = new Uint8Array(salt.length + 4); m.set(salt); m[salt.length+3] = 1;
      var tot = 64 + m.length, nb = ((tot + 9 + 63) >> 6) << 6, buf = new Uint8Array(nb); buf.set(m, 64); buf[tot] = 0x80;
      var bits = tot*8; buf[nb-4]=bits>>>24; buf[nb-3]=bits>>>16; buf[nb-2]=bits>>>8; buf[nb-1]=bits;
      var H = new Int32Array(Hi), M = new Int32Array(16);
      for(var o=64;o<nb;o+=64){ for(j=0;j<16;j++) M[j]=(buf[o+4*j]<<24)|(buf[o+4*j+1]<<16)|(buf[o+4*j+2]<<8)|buf[o+4*j+3]; comp(H,M); }
      var B = new Int32Array(16);
      function bloc(U){ for(q=0;q<8;q++) B[q]=U[q]; B[8]=0x80000000; for(q=9;q<15;q++) B[q]=0; B[15]=768; }
      bloc(H); var U = new Int32Array(Ho); comp(U, B);
      var T = new Int32Array(U), S1 = new Int32Array(8), S2 = new Int32Array(8);
      for(var r=1;r<it;r++){
        S1.set(Hi); bloc(U); comp(S1, B);
        S2.set(Ho); bloc(S1); comp(S2, B);
        U.set(S2); for(q=0;q<8;q++) T[q]^=U[q];
      }
      return octets(T);
    }
    function hex(b){ var s=''; for(var i=0;i<b.length;i++) s+=(b[i]<16?'0':'')+b[i].toString(16); return s; }
    return function(pwd, selHex, it){
      var salt = new Uint8Array((selHex.match(/../g) || []).map(function(h){ return parseInt(h, 16); }));
      return hex(derive(new TextEncoder().encode(String(pwd)), salt, it));
    };
  })();
  window.VIGIE_PBKDF2 = P2;

  function reel(){ try{ return !!(S && S.etab && S.etab.nom); }catch(e){ return false; } }
  function egal(a, b){ a = String(a || ''); b = String(b || ''); if(a.length !== b.length) return false; var d = 0; for(var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
  function sel(){ var b = new Uint8Array(16); crypto.getRandomValues(b); return Array.prototype.map.call(b, function(x){ return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }

  /* ---------- hachage des nouveaux mots de passe ---------- */
  window.hacherMdp = function(mdp){ var s = sel(); return {sel:s, mdp:P2(String(mdp == null ? '' : mdp), s, ITER), kdf:'p2', it:ITER}; };

  /* ---------- blocage progressif des essais (5 échecs, puis 30 s, 1 min, 2 min… jusqu'à 15 min) ---------- */
  function lireEchecs(){ try{ return JSON.parse(localStorage.getItem(CLE_ECHECS) || '{}') || {}; }catch(e){ return {}; } }
  function ecrireEchecs(o){ try{ localStorage.setItem(CLE_ECHECS, JSON.stringify(o)); }catch(e){} }
  function cleEchec(login){ var h = 'local';   // MODIFIE 0.9.5 : 'demo' -> 'local'
  try{ if(reel()) h = String(S.etab.nom).toLowerCase(); }catch(e){} return h + '|' + String(login || '').toLowerCase(); }
  function attenteTexte(ms){ var s = Math.ceil(ms / 1000); return s < 60 ? s + ' secondes' : Math.ceil(s / 60) + ' minute(s)'; }
  function direPlusTard(t){ setTimeout(function(){ var e = document.getElementById('lg_err') || document.getElementById('sh_err'); if(e) e.textContent = t; }, 0); }
  function bloque(login){ var r = lireEchecs()[cleEchec(login)]; return r && r.jusqu > Date.now() ? r.jusqu - Date.now() : 0; }
  function noterEchec(login){
    var tous = lireEchecs(), k = cleEchec(login), r = tous[k] || {n:0, jusqu:0}, now = Date.now(); r.n++;
    if(r.n >= SEUIL_ECHECS) r.jusqu = now + Math.min(15 * 60000, 30000 * Math.pow(2, r.n - SEUIL_ECHECS));
    tous[k] = r; ecrireEchecs(tous);
    if(r.n >= SEUIL_ECHECS){
      direPlusTard('Identifiant ou mot de passe incorrect. Trop de tentatives : réessayez dans ' + attenteTexte(r.jusqu - now) + '.');
      try{ if(reel()){ S.journal.unshift({t:new Date().toISOString(), txt:'Compte « ' + String(login).slice(0, 40) + ' » bloqué temporairement après ' + r.n + ' échecs de connexion'}); save(); } }catch(x){}
    }
  }
  function effacerEchecs(login){ var tous = lireEchecs(), k = cleEchec(login); if(tous[k]){ delete tous[k]; ecrireEchecs(tous); } }
  window.VIGIE_bloque = bloque;

  /* ---------- vérification (+ blocage, + conversion des anciens hachages) ---------- */
  var verifAncien = window.verifMdp;
  function verifier(c, mdp){
    if(c.kdf === 'p2') return egal(P2(mdp, c.sel || '', c.it || ITER), c.mdp);
    if(!c.mdp) return false;                                    // MODIFIE 0.9.5 (SÉCURITÉ) : un compte sans mot de passe ne se connecte jamais (SUPPRIME : « demo »)
    var ok = verifAncien(c, mdp);
    if(ok){                                                     // conversion vers PBKDF2
      var n = window.hacherMdp(mdp);
      ['sel', 'mdp', 'kdf', 'it'].forEach(function(k){ c[k] = n[k]; });
      try{ var cc = comptes().find(function(x){ return x.login === c.login; }); if(cc && cc !== c) ['sel', 'mdp', 'kdf', 'it'].forEach(function(k){ cc[k] = n[k]; }); }catch(e){}
      setTimeout(function(){ try{ save(); }catch(e){} }, 0);
    }
    return ok;
  }
  window.verifMdp = function(c, mdp){
    mdp = String(mdp == null ? '' : mdp);
    if(!c) return false;
    var attente = bloque(c.login);
    if(attente){ direPlusTard('Trop de tentatives. Réessayez dans ' + attenteTexte(attente) + '.'); return false; }
    var ok = verifier(c, mdp);
    if(ok) effacerEchecs(c.login); else noterEchec(c.login);
    return ok;
  };

  /* ---------- mots de passe provisoires : 12 caractères ---------- */
  window.mdpProvisoire = function(){
    var a = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789', r = '', b = new Uint8Array(1);
    while(r.length < 12){ crypto.getRandomValues(b); if(b[0] < 216) r += a[b[0] % 54]; }   // tirage sans biais
    return r;
  };

  /* ---------- mot de passe choisi à l'inscription : 12 caractères, lettres et chiffres ---------- */
  function mdpFaible(m){
    m = String(m || '');
    if(m.length < 12) return 'Choisissez un mot de passe de 12 caractères au moins.';
    if(!/[A-Za-zÀ-ÿ]/.test(m) || !/[0-9]/.test(m)) return 'Le mot de passe doit contenir des lettres et des chiffres.';
    if(/^(.)\1+$/.test(m) || /^(?:0123456789|azerty|qwerty|motdepasse|password)/i.test(m)) return 'Ce mot de passe est trop facile à deviner.';
    return '';
  }
  window.VIGIE_mdpFaible = mdpFaible;
  if(typeof window.wEtape === 'function'){
    var wEtapeAvant = window.wEtape;
    window.wEtape = function(d){
      try{
        if(W && W.step === 1 && d > 0){
          window.lireEtape1();
          var pb = mdpFaible(W.etab.mdp);
          if(pb){ var er = document.getElementById('w_err'); if(er) er.textContent = pb; return; }
        }
      }catch(e){}
      return wEtapeAvant.apply(this, arguments);
    };
  }
  if(typeof window.vCreer === 'function'){
    var vCreerAvant = window.vCreer;
    window.vCreer = function(){
      var r = vCreerAvant.apply(this, arguments);
      try{ var i = document.getElementById('w_mdp'); if(i) i.placeholder = '12 caractères minimum, lettres et chiffres'; }catch(e){}
      return r;
    };
  }

  /* ---------- images : contrôle du vrai contenu, taille, image recréée ---------- */
  var MAX_IMG = 2 * 1024 * 1024;
  function signatureImage(buf){
    var b = new Uint8Array(buf.slice(0, 12));
    if(b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
    if(b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
    if(b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
    return '';
  }
  /* Lit un fichier image, vérifie qu'il s'agit bien d'un PNG/JPEG/WebP, puis le redessine (tout contenu caché disparaît). */
  window.VIGIE_imageSure = function(f, cote, format){
    return new Promise(function(ok, ko){
      if(!f) return ko(new Error('Aucun fichier.'));
      if(f.size > MAX_IMG) return ko(new Error('Image trop lourde : 2 Mo au maximum.'));
      var r = new FileReader();
      r.onerror = function(){ ko(new Error('Fichier illisible.')); };
      r.onload = function(){
        var type = signatureImage(r.result);
        if(!type) return ko(new Error('Format refusé : seules les images PNG, JPEG ou WebP sont acceptées.'));
        var url = URL.createObjectURL(new Blob([r.result], {type:type})), img = new Image();
        img.onerror = function(){ URL.revokeObjectURL(url); ko(new Error('Cette image est endommagée.')); };
        img.onload = function(){
          URL.revokeObjectURL(url);
          var k = Math.min(1, (cote || 512) / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          ok(c.toDataURL(format || 'image/png', 0.9));
        };
        img.src = url;
      };
      r.readAsArrayBuffer(f);
    });
  };
  window.logoUp = function(f){
    if(!f) return;
    window.VIGIE_imageSure(f, 512, 'image/png').then(function(d){
      S.settings.logo = d; save(); render(); toast("Logo de l'établissement enregistré.");
    }, function(e){ toast(e.message); });
  };

  /* ---------- import du personnel : CSV ou .xlsx, lecture locale ---------- */
  var MAX_IMPORT = 5 * 1024 * 1024;
  if(typeof window.importer === 'function'){
    var importerAvant = window.importer;
    window.importer = function(f){
      if(!f) return;
      var ext = String(f.name || '').split('.').pop().toLowerCase();
      if(f.size > MAX_IMPORT) return toast('Fichier trop lourd : 5 Mo au maximum.');
      if(ext === 'csv' || ext === 'txt') return importerAvant(f);
      if(ext !== 'xlsx') return toast('Format refusé : utilisez un fichier Excel (.xlsx) ou CSV. Un ancien fichier .xls s\'enregistre en .xlsx depuis Excel.');
      var go = function(){
        window.readXlsxFile(f).then(function(res){
          var rows = Array.isArray(res) && res.length && res[0] && Array.isArray(res[0].data) ? res[0].data : res;
          var p2 = function(n){ return (n < 10 ? '0' : '') + n; };
          integrer(rows.map(function(l){ return l.map(function(v){
            if(v == null) return '';
            if(v instanceof Date) return p2(v.getUTCDate()) + '/' + p2(v.getUTCMonth() + 1) + '/' + v.getUTCFullYear();
            return String(v);
          }); }));
        }, function(){ toast('Ce fichier Excel est illisible ou endommagé.'); });
      };
      if(window.readXlsxFile) return go();
      var s = document.createElement('script'); s.src = 'vendor/read-excel-file.min.js';
      s.onload = go; s.onerror = function(){ toast('Lecture Excel indisponible : enregistrez le fichier en CSV.'); };
      document.head.appendChild(s);
    };
  }
  function fixerChampsFichiers(){
    try{ document.querySelectorAll('input[type=file][accept*=".pdf"]').forEach(function(i){ i.setAttribute('accept', '.csv,.xlsx'); }); }catch(e){}
    try{ document.querySelectorAll('input[type=file][accept="image/*"]').forEach(function(i){ i.setAttribute('accept', 'image/png,image/jpeg,image/webp'); }); }catch(e){}
  }
  if(typeof window.render === 'function'){
    var renderAvant = window.render;
    window.render = function(){ var r = renderAvant.apply(this, arguments); fixerChampsFichiers(); return r; };
  }
  try{ new MutationObserver(fixerChampsFichiers).observe(document.documentElement, {childList:true, subtree:true}); }catch(e){}

  /* ---------- exports CSV : neutraliser les formules ---------- */
  function champSur(v){
    if(/^[=+\-@\t\r]/.test(v) && !/^[+-]?\d+([.,]\d+)?$/.test(v)) return "'" + v;
    return v;
  }
  function csvSur(t){
    var out = '', i = 0, n = t.length, champ = '', guil = false, debut = true;
    function pousser(sep){
      if(debut === 'q') out += '"' + champSur(champ).replace(/"/g, '""') + '"';
      else out += champSur(champ);
      if(sep !== undefined) out += sep;
      champ = ''; debut = true;
    }
    while(i < n){
      var ch = t[i];
      if(guil){
        if(ch === '"'){ if(t[i + 1] === '"'){ champ += '"'; i += 2; continue; } guil = false; i++; continue; }
        champ += ch; i++; continue;
      }
      if(ch === '"' && champ === '' && debut === true){ guil = true; debut = 'q'; i++; continue; }
      if(ch === ';' || ch === ',' || ch === '\t'){ pousser(ch); i++; continue; }
      if(ch === '\r' || ch === '\n'){ pousser(); out += ch; i++; continue; }
      champ += ch; if(debut === true) debut = false; i++;
    }
    if(champ !== '' || debut === 'q') pousser();
    return out;
  }
  window.VIGIE_csvSur = csvSur;
  var BlobAvant = window.Blob;
  var BlobSur = function(parts, opts){
    try{ if(opts && /csv/i.test(opts.type || '') && Array.isArray(parts)) parts = parts.map(function(p){ return typeof p === 'string' ? csvSur(p) : p; }); }catch(e){}
    return new BlobAvant(parts, opts);
  };
  BlobSur.prototype = BlobAvant.prototype;
  window.Blob = BlobSur;

  /* ---------- liaison avec la console Admin ERGI ----------
     - lit « ergi_hopitaux/<hôpital> » : statut (actif, en attente, suspendu), abonnement, commandes ;
     - hôpital suspendu : écran de blocage ; en attente ou abonnement expiré : bandeau ;
     - commandes : « debloquer » (efface les échecs de connexion sur ce poste), « recharger » (resynchronisation) ;
     - erreurs techniques remontées dans « ergi_erreurs » (20 par session au plus). */
  var ERGI = {e:null, envoyees:0, vues:{}};
  function idHop(){ try{ return reel() && window.PP && PP.hop ? PP.hop() : null; }catch(e){ return null; } }
  function faits(){ try{ return JSON.parse(localStorage.getItem('vigie.ergi.faits') || '[]'); }catch(e){ return []; } }
  function bandeau(id, html, bloquant){
    var b = document.getElementById(id);
    if(!html){ if(b) b.remove(); return; }
    if(!b){ b = document.createElement('div'); b.id = id; document.body.appendChild(b); }
    b.setAttribute('style', bloquant
      ? 'position:fixed;inset:0;z-index:99999;background:rgba(7,26,61,.96);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:30px;font:16px/1.6 system-ui,sans-serif'
      : 'position:fixed;left:0;right:0;top:0;z-index:9999;background:#fff1d0;color:#6b4500;text-align:center;padding:6px 12px;font:13px system-ui,sans-serif;border-bottom:1px solid #e8b84a');
    b.innerHTML = html;
  }
  function appliquerErgi(e){
    ERGI.e = e;
    if(!e){ bandeau('ergi_bloc'); bandeau('ergi_info'); return; }
    var fin = e.abonnement && e.abonnement.fin, auj = new Date().toISOString().slice(0, 10);
    if(e.statut === 'suspendu'){
      bandeau('ergi_bloc', '<div><div style="font-size:26px;font-weight:800;margin-bottom:10px">Accès suspendu</div><div>L\'accès de votre établissement à VIGIE est suspendu' + (e.motif ? ' : ' + esc(e.motif) : '.') + '</div><div style="margin-top:14px;color:#bfe3f0">Contactez ERGI SYSTEMS NUMERIC : +241 062 49 77 16 · service-client@ergisystems.com</div></div>', true);
    } else bandeau('ergi_bloc');
    // MODIFIE 0.9.5 (SÉCURITÉ) : en attente de validation : seul l'administrateur entre (bandeau) ; les autres comptes sont bloqués
    var admin = typeof USER !== 'undefined' && USER && USER.role === 'admin';   // AJOUTE : compte connecté = administrateur ?
    if(e.statut === 'en_attente' && typeof USER !== 'undefined' && USER && !admin) bandeau('ergi_bloc', '<div><div style="font-size:26px;font-weight:800;margin-bottom:10px">Hôpital en attente de validation</div><div>Votre hôpital sera activé après validation par ERGI SYSTEMS NUMERIC. En attendant, seul l\'administrateur peut se connecter.</div><div style="margin-top:14px"><button onclick="deconnexion()" style="padding:8px 16px;border-radius:8px;border:0;cursor:pointer">Se déconnecter</button></div></div>', true);   // AJOUTE : autres comptes bloqués
    if(e.statut === 'en_attente') bandeau('ergi_info', 'Votre hôpital sera activé après validation par ERGI SYSTEMS NUMERIC. En attendant, seul l\'administrateur peut se connecter.');   // MODIFIE : bandeau de l'administrateur
    else if(e.statut === 'actif' && fin && fin < auj) bandeau('ergi_info', 'Votre abonnement VIGIE est arrivé à échéance le ' + esc(fin) + '. Contactez ERGI SYSTEMS NUMERIC pour le renouveler.');
    else bandeau('ergi_info');
    var F = faits(), nouveaux = (e.commandes || []).filter(function(c){ return c && c.id && F.indexOf(c.id) < 0; });
    nouveaux.forEach(function(c){
      if(c.type === 'debloquer'){ var t = lireEchecs(); Object.keys(t).forEach(function(k){ if(!c.login || k.split('|')[1] === String(c.login).toLowerCase()) delete t[k]; }); ecrireEchecs(t); }
      F.push(c.id);
    });
    try{ localStorage.setItem('vigie.ergi.faits', JSON.stringify(F.slice(-200))); }catch(x){}
    if(nouveaux.some(function(c){ return c.type === 'recharger'; })){
      try{ toast('Mise à jour demandée par ERGI : VIGIE va se recharger.'); }catch(x){}
      setTimeout(function(){ location.reload(); }, 4000);
    }
  }
  async function lireErgi(){
    var id = idHop(); if(!id) return;
    try{ var f = await PP.fb(), d = await f.fs.getDoc(f.fs.doc(f.db, 'ergi_hopitaux', id)); appliquerErgi(d.exists() ? d.data() : null); }catch(e){}
  }
  window.VIGIE_ergi = {lire: lireErgi, appliquer: appliquerErgi, etat: function(){ return ERGI.e; }};
  setTimeout(lireErgi, 4000); setInterval(lireErgi, 60000);

  function signaler(msg, src){
    try{
      var id = idHop(); if(!id || ERGI.envoyees >= 20) return;
      msg = String(msg || '').slice(0, 500); if(ERGI.vues[msg] || /permission-denied|insufficient permissions/i.test(msg)) return; ERGI.vues[msg] = 1; ERGI.envoyees++;
      // SUPPRIME 0.9.9 : ancienne ligne identique avec version:'0.9.8'
      // SUPPRIME 1.0 : ancienne ligne identique avec version:'0.9.9'
      var o = {hop:id, t:new Date().toISOString(), msg:msg, src:String(src || '').slice(0, 300), login:(typeof USER !== 'undefined' && USER && USER.login) || '', vue:(typeof VIEW !== 'undefined' && VIEW) || '', version:'1.1', nav:String(navigator.userAgent).slice(0, 160)};   // MODIFIE 1.1 SIH : version 1.1 (avant : 1.0) ; MODIFIE 1.0 : version (avant : 0.9.9)
      PP.fb().then(function(f){ return f.fs.setDoc(f.fs.doc(f.db, 'ergi_erreurs', id + '--' + Date.now() + '--' + Math.random().toString(36).slice(2, 8)), o); }).catch(function(){});
    }catch(e){}
  }
  window.addEventListener('error', function(ev){ if(ev && ev.message) signaler(ev.message, (ev.filename || '').split('/').pop() + ':' + (ev.lineno || '') + ':' + (ev.colno || '')); });
  window.addEventListener('unhandledrejection', function(ev){ var r = ev && ev.reason; signaler('Promesse rejetée : ' + (r && r.message ? r.message : String(r)), r && r.stack ? String(r.stack).split('\n')[1] : ''); });

  /* ---------- 0.9.2 : accès à la base par jeton du serveur ERGI ----------
     Le mot de passe est vérifié par le service d'authentification VIGIE, qui
     remet un jeton Firebase valable pour CET hôpital seulement. Les règles
     Firestore refusent tout le reste. Le mot de passe n'est gardé qu'en
     mémoire (jamais enregistré) et seulement le temps de la session. */
  // Adresse du service d'authentification et configuration Firebase : fichier config.js
  // généré par le serveur (voir DEPLOIEMENT.md). Par défaut : même adresse que VIGIE, chemin /auth.
  var CFG = window.VIGIE_CONFIG || {};
  var AUTH_URL = String(window.VIGIE_AUTH_URL || CFG.authUrl || '/auth').replace(/\/+$/, '');
  var FB_WEB = CFG.firebase || null;
  var A = {m:null, auth:null, hopJeton:null, uid:null, dernier:null, creation:null, enCours:null, essai:0};
  function nrm(t){ return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function hopCourant(){ try{ return reel() && !(PP.local && PP.local()) ? nrm(S.etab.nom) : ''; }catch(e){ return ''; } }
  async function modAuth(){
    if(A.auth) return A.auth;
    var base = new URL('vendor/firebase/10.14.1/', location.href).href;
    var m = await delai(Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js')]), 15000);
    var app = (m[0].getApps() || []).find(function(a){ return a.name === '[DEFAULT]'; });
    if(!app){ if(!FB_WEB) throw new Error('VIGIE : config.js absent (configuration Firebase)'); app = m[0].initializeApp(FB_WEB); }
    var auth = m[1].getAuth(app);
    if(auth.authStateReady) await delai(auth.authStateReady(), 8000).catch(function(){});   // session déjà ouverte sur ce poste
    A.m = m[1]; A.auth = auth;
    return A.auth;
  }
  async function hopDuJeton(){
    var u = A.auth && A.auth.currentUser; if(!u) return null;
    if(A.uid === u.uid && A.hopJeton) return A.hopJeton;
    try{ var r = await u.getIdTokenResult(); A.uid = u.uid; A.hopJeton = r.claims && r.claims.hop || null; }catch(e){ return null; }
    return A.hopJeton;
  }
  function delai(p, ms){ return new Promise(function(ok, ko){ var t = setTimeout(function(){ ko(new Error('delai')); }, ms); p.then(function(v){ clearTimeout(t); ok(v); }, function(e){ clearTimeout(t); ko(e); }); }); }
  async function appel(chemin, corps){
    var r = await delai(fetch(AUTH_URL + chemin, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(corps || {}), credentials:'omit', cache:'no-store'}), 20000);
    var j = {}; try{ j = await r.json(); }catch(e){}
    j.status = r.status; return j;
  }
  async function ouvrir(jeton){
    var auth = await modAuth();
    await A.m.signInWithCustomToken(auth, jeton);
    A.uid = null; A.hopJeton = null; await hopDuJeton();
    bandeau('ergi_sync');
  }
  /* preuve de travail demandée par le serveur avant une inscription */
  async function resoudre(defi, bits){
    var enc = new TextEncoder(), n = 0;
    function ok(buf){ var b = new Uint8Array(buf), r = bits, i = 0; while(r >= 8){ if(b[i++] !== 0) return false; r -= 8; } return r === 0 || (b[i] >> (8 - r)) === 0; }
    for(;;){
      var lot = [];
      for(var k = 0; k < 2000; k++) lot.push(crypto.subtle.digest('SHA-256', enc.encode(defi + ':' + (n + k))));
      var res = await Promise.all(lot);
      for(k = 0; k < res.length; k++) if(ok(res[k])) return n + k;
      n += 2000;
    }
  }
  async function inscrire(sec){
    var d = await appel('/inscription/defi', {});
    if(d.status !== 200) throw new Error(d.erreur || 'défi');
    var nonce = await resoudre(d.defi, d.bits);
    var donnees = window.VIGIE_preparerCloud ? await VIGIE_preparerCloud() : JSON.stringify(S);
    return appel('/inscription', {defi:d.defi, sig:d.sig, nonce:nonce, hop:sec.hop, login:sec.login, mdp:sec.mdp, donnees:donnees});
  }
  /* à la connexion : mot de passe vérifié par le serveur ERGI */
  async function connecter(hop, login, mdp){
    if(!hop) return {};   // MODIFIE 0.9.5 : plus d'hôpital « demo »
    A.dernier = {hop:hop, login:String(login || '').toLowerCase(), mdp:String(mdp || '')};
    var r;
    try{ r = await appel('/connexion', {hop:hop, login:A.dernier.login, mdp:A.dernier.mdp}); }
    catch(e){ return {}; }                                  // serveur injoignable : connexion hors ligne
    if(r.status === 200 && r.jeton){ try{ await ouvrir(r.jeton); }catch(e){} return {}; }
    if(r.status === 401 || r.status === 429) return {stop:true, message:r.erreur || 'Identifiant ou mot de passe incorrect.'};
    if(r.status === 403 && r.suspendu){ appliquerErgi({statut:'suspendu', motif:r.motif || ''}); return {stop:true, message:r.erreur}; }
    if(r.status === 403 && r.attente) return {stop:true, message:r.erreur};   // AJOUTE 0.9.5 (SÉCURITÉ) : hôpital en attente : seul l'administrateur entre
    return {};                                              // hôpital pas encore en ligne, ou erreur du service
  }
  /* avant chaque échange avec la base : jeton valable pour l'hôpital ouvert */
  async function pret(){
    var hop = hopCourant(); if(!hop) return;
    try{ await modAuth(); }catch(e){ return; }
    if((await hopDuJeton()) === hop) return;
    if(A.enCours) return A.enCours;
    var sec = (A.dernier && A.dernier.hop === hop && A.dernier.mdp) ? A.dernier : (A.creation && A.creation.hop === hop ? A.creation : null);
    if(!sec){ if(typeof USER !== 'undefined' && USER) bandeau('ergi_sync', 'Synchronisation en ligne en pause : déconnectez-vous puis reconnectez-vous pour la reprendre.'); return; }
    if(Date.now() - A.essai < 30000) return;
    A.essai = Date.now();
    A.enCours = (async function(){
      try{
        var r = await appel('/connexion', {hop:hop, login:sec.login, mdp:sec.mdp});
        if(r.status === 404 && r.inconnu) r = await inscrire(sec);
        if(r.status === 200 && r.jeton) return ouvrir(r.jeton);
        if(r.status === 403 && r.suspendu) appliquerErgi({statut:'suspendu', motif:r.motif || ''});
        if(r.status === 409) bandeau('ergi_sync', 'Un autre hôpital porte déjà ce nom en ligne : contactez ERGI SYSTEMS NUMERIC pour le renommer.');
      }catch(e){}
    })().finally(function(){ A.enCours = null; });
    return A.enCours;
  }
  /* création d'un hôpital : le mot de passe du directeur sert à l'inscrire en ligne */
  var wTerminer0 = window.wTerminer;
  if(typeof wTerminer0 === 'function') window.wTerminer = function(){
    var e = (typeof W !== 'undefined' && W) ? W.etab : null, nom = e && e.nom, mdp = e && e.mdp;
    var r = wTerminer0.apply(this, arguments);
    try{
      if(nom && mdp){
        var c = (S.comptes || []).filter(function(x){ return x.kdf === 'p2'; }).find(function(x){ return egal(P2(String(mdp), x.sel || '', x.it || ITER), x.mdp); });
        if(c) A.creation = {hop:nrm(nom), login:c.login, mdp:String(mdp)};
      }
    }catch(x){ A.errCreation = x.message; }
    return r;
  };
  var deco0 = window.deconnexion;
  if(typeof deco0 === 'function') window.deconnexion = function(){ A.dernier = null; A.creation = null; return deco0.apply(this, arguments); };
  /* AJOUTE 0.9.5 (SÉCURITÉ) : après un changement de mot de passe, le service en ligne utilise le nouveau (gardé en mémoire seulement) */
  function nouveauMdp(login, mdp){ if(A.dernier && A.dernier.login === String(login).toLowerCase()) A.dernier.mdp = String(mdp); if(A.creation && A.creation.login === login) A.creation.mdp = String(mdp); }   // AJOUTE
  window.VIGIE_auth = {connecter:connecter, pret:pret, nouveauMdp:nouveauMdp, etat:function(){ return {hop:A.hopJeton, url:AUTH_URL, creation:!!A.creation, essai:A.essai, hopCourant:hopCourant(), err:A.errCreation}; }};
})();
