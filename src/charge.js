/* =========================================================
   VIGIE 0.9.6 : montée en charge (grands hôpitaux, des milliers d'agents)
   ERGI SYSTEMS NUMERIC

   AJOUTE 0.9.6. Pourquoi ce module :
   1. En ligne, tout l'hôpital tenait dans UN document Firestore, limité à 1 Mo :
      au-delà d'environ 2 000 agents, l'envoi était refusé (« trop volumineux ») et,
      dès 900 Ko, seuls les 200 derniers pointages étaient envoyés (les autres perdus en ligne).
      -> L'hôpital est maintenant découpé en « morceaux » (documents de 60 Ko environ) :
         un NOYAU (comptes, établissement, réglages, journal + index des morceaux),
         lu par le service d'authentification et la console comme avant, et des morceaux
         « hopitaux/<id>--m--<nom> ». Seuls les morceaux modifiés sont envoyés ou téléchargés.
   2. Chaque ordinateur retéléchargeait tout l'hôpital toutes les 15 secondes.
      -> Un petit document « signal » prévient des changements : rien n'est téléchargé
         tant que rien n'a changé (vérification de sécurité toutes les 2 minutes).
   3. Les pointages s'accumulaient sans fin (10 000 par jour pour 5 000 agents).
      -> Les pointages de plus de 14 jours (retards : 400 jours) sont archivés en ligne
         (« hopitaux/<id>--arch--… », un document par jour) et retirés des données courantes.
         La paie n'en a pas besoin (heures cumulées à chaque sortie, dans paieHeures).
   4. Le navigateur gardait tout dans localStorage (5 Mo) : au-delà de 150 à 200 photos,
      l'enregistrement local échouait SANS message (données perdues au rechargement hors ligne).
      -> Les gros hôpitaux sont enregistrés dans IndexedDB (plusieurs centaines de Mo).
   5. Le statut de chaque agent parcourait TOUS les pointages (5 000 agents : 3,6 s par affichage).
      -> Index des pointages par agent (patches_096.py) : quelques millisecondes.
   ========================================================= */
(function(){   // AJOUTE : module isolé (aucune variable globale en dehors de VIGIE_charge et VIGIE_local)
  'use strict';   // AJOUTE : mode strict
  var VERSION = '0.9.6';   // AJOUTE : version du module
  var M = '__morceau__';   // AJOUTE : marque d'un descripteur de morceaux dans le noyau
  var CIBLE = 60000;   // AJOUTE : taille visée d'un morceau (caractères JSON), petite pour n'envoyer que ce qui change
  var SEUIL = 4000;   // AJOUTE : une donnée de plus de 4 000 caractères quitte le noyau
  var MAX_MORCEAU = 850000;   // AJOUTE : limite d'un document Firestore (1 Mo) avec une marge
  var MAX_ENVOI = 8500000;   // AJOUTE : limite d'une transaction Firestore (10 Mo) avec une marge
  var GARDES = {comptes:1, etab:1, settings:1, journal:1, cloudMaj:1, archives:1};   // AJOUTE : restent dans le noyau (lus par vigie-auth.js et la console)
  var CONSERVATION = {   // AJOUTE : données courantes conservées, le reste est archivé en ligne
    pointages: {jours:14, jour:function(x){ return x && typeof x.ts === 'number' ? new Date(x.ts).toISOString().slice(0, 10) : ''; }},   // AJOUTE : pointages datés (ts = date réelle)
    retards: {jours:400, jour:function(x){ return x && typeof x.date === 'string' ? x.date.slice(0, 10) : ''; }}   // AJOUTE : un retard par agent et par jour
  };
  var ARCH_BLOC = 8000;   // AJOUTE : éléments par document d'archive (8 000 pointages ≈ 600 Ko)
  var CH = window.VIGIE_charge = {version:VERSION};   // AJOUTE : fonctions publiques du module

  /* ---------- empreintes ---------- */
  function h53(s){   // AJOUTE : empreinte rapide sur 53 bits (cyrb53), pour savoir si un morceau a changé
    var a = 0xdeadbeef, b = 0x41c6ce57;   // AJOUTE : graines
    for(var i = 0; i < s.length; i++){ var c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }   // AJOUTE : mélange
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);   // AJOUTE : finalisation
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);   // AJOUTE
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);   // AJOUTE : texte court
  }
  function empreinte(json){ return h53(json) + '.' + json.length; }   // AJOUTE : empreinte + longueur
  function nomSur(chemin){   // AJOUTE : nom de document Firestore sûr pour un chemin de données
    var s = String(chemin).replace(/[^A-Za-z0-9_.~-]/g, '_');   // AJOUTE : caractères autorisés seulement
    if(s !== String(chemin) || s.length > 60) s = s.slice(0, 40) + '_' + h53(String(chemin));   // AJOUTE : chemin modifié ou long : suffixe unique
    return s;   // AJOUTE
  }
  function estDesc(v){ return !!v && typeof v === 'object' && !Array.isArray(v) && typeof v[M] === 'string'; }   // AJOUTE : est-ce un descripteur ?

  /* ---------- découpage d'une donnée en morceaux ---------- */
  function feuille(chemin, json, morceaux){ var nom = nomSur(chemin); morceaux[nom] = json; var d = {}; d[M] = 'v'; d.p = [nom, empreinte(json)]; return d; }   // AJOUTE : donnée entière dans un morceau
  function blocs(liste, n){ var r = []; for(var i = 0; i < liste.length; i += n) r.push(liste.slice(i, i + n)); return r; }   // AJOUTE : découpe une liste en blocs de n éléments
  function partager(v, chemin, avant, morceaux){   // AJOUTE : remplace une donnée volumineuse par un descripteur
    if(v === null || typeof v !== 'object') return v;   // AJOUTE : valeur simple : reste dans le noyau
    var json = JSON.stringify(v);   // AJOUTE : taille réelle
    if(json.length <= SEUIL) return v;   // AJOUTE : petite donnée : reste dans le noyau
    if(json.length <= CIBLE && !Array.isArray(v)) return feuille(chemin, json, morceaux);   // AJOUTE : un seul morceau
    var d = {}, nom = nomSur(chemin);   // AJOUTE : descripteur et préfixe des noms
    if(Array.isArray(v)){   // AJOUTE : liste : morceaux qui se suivent (l'ordre est conservé)
      d[M] = 'a'; d.p = [];   // AJOUTE
      var groupes = [], cle = CONSERVATION[chemin] && CONSERVATION[chemin].jour;   // AJOUTE : pointages et retards : un groupe par jour
      if(cle){   // AJOUTE : groupement par jour : un nouveau pointage ne modifie que le morceau du jour
        var parJour = {}, ordre = [];   // AJOUTE
        v.forEach(function(x){ var j = cle(x) || 'sans-date'; if(!parJour[j]){ parJour[j] = []; ordre.push(j); } parJour[j].push(x); });   // AJOUTE
        ordre.sort().forEach(function(j){ var n = Math.max(1, Math.floor(CIBLE * parJour[j].length / Math.max(1, JSON.stringify(parJour[j]).length))); blocs(parJour[j], n).forEach(function(b, i){ groupes.push([nom + '.' + j + '-' + i, b]); }); });   // AJOUTE : jours dans l'ordre, blocs de 60 Ko
      } else {   // AJOUTE : autre liste (personnel...) : blocs de taille fixe, reprise de la version précédente
        var n = avant && avant[M] === 'a' && avant.n ? avant.n : Math.max(1, Math.floor(CIBLE * v.length / json.length));   // AJOUTE : même découpage que la dernière fois (seuls les blocs modifiés changent)
        var bl = blocs(v, n);   // AJOUTE
        if(bl.some(function(b){ return JSON.stringify(b).length > MAX_MORCEAU; })){ n = Math.max(1, Math.floor(CIBLE * v.length / json.length)); bl = blocs(v, n); }   // AJOUTE : éléments devenus plus gros : nouveau découpage
        d.n = n; bl.forEach(function(b, i){ groupes.push([nom + '-' + i, b]); });   // AJOUTE
      }
      groupes.forEach(function(g){ var js = JSON.stringify(g[1]); morceaux[g[0]] = js; d.p.push([g[0], empreinte(js)]); });   // AJOUTE : un morceau par groupe
      return d;   // AJOUTE
    }
    var cles = Object.keys(v);   // AJOUTE : objet
    if(json.length / Math.max(1, cles.length) >= CIBLE / 4){   // AJOUTE : grosses valeurs (paie par mois...) : découpage clé par clé
      d[M] = 'k'; d.c = {};   // AJOUTE
      cles.forEach(function(k){ d.c[k] = partager(v[k], chemin + '.' + k, avant && avant[M] === 'k' && avant.c ? avant.c[k] : null, morceaux); });   // AJOUTE : chaque valeur est découpée à son tour
      return d;   // AJOUTE
    }
    var B = avant && avant[M] === 'o' && avant.b ? avant.b : Math.ceil(json.length / CIBLE);   // AJOUTE : nombre de paquets (repris de la version précédente)
    function paquets(nb){ var P = []; for(var i = 0; i < nb; i++) P.push({}); cles.slice().sort().forEach(function(k){ P[parseInt(h53(k), 36) % nb][k] = v[k]; }); return P.map(function(o){ return JSON.stringify(o); }); }   // AJOUTE : répartition stable des clés
    var P = paquets(B);   // AJOUTE
    if(P.some(function(js){ return js.length > MAX_MORCEAU; })){ B = Math.ceil(json.length / CIBLE); P = paquets(B); }   // AJOUTE : paquets devenus trop gros
    d[M] = 'o'; d.b = B; d.p = [];   // AJOUTE
    P.forEach(function(js, i){ var nm = nom + '~' + i; morceaux[nm] = js; d.p.push([nm, empreinte(js)]); });   // AJOUTE : un morceau par paquet
    return d;   // AJOUTE
  }
  function decouper(S, avant){   // AJOUTE : hôpital complet -> {noyau, morceaux}
    var noyau = {}, morceaux = {};   // AJOUTE
    Object.keys(S).forEach(function(k){ noyau[k] = GARDES[k] ? S[k] : partager(S[k], k, avant && avant[k], morceaux); });   // AJOUTE : chaque donnée de premier niveau
    if(noyau.settings && typeof noyau.settings.logo === 'string' && noyau.settings.logo.length > SEUIL){   // AJOUTE : logo de l'établissement : hors du noyau (lu à chaque changement)
      noyau.settings = Object.assign({}, noyau.settings);   // AJOUTE : copie (l'original n'est pas modifié)
      noyau.settings.logo = feuille('settings.logo', JSON.stringify(noyau.settings.logo), morceaux);   // AJOUTE
    }
    return {noyau:noyau, morceaux:morceaux};   // AJOUTE
  }
  function feuilles(v, acc){   // AJOUTE : liste {nom: empreinte} des morceaux d'un descripteur
    if(!estDesc(v)) return acc;   // AJOUTE
    if(v[M] === 'v') acc[v.p[0]] = v.p[1];   // AJOUTE : un seul morceau
    else if(v[M] === 'a' || v[M] === 'o') v.p.forEach(function(x){ acc[x[0]] = x[1]; });   // AJOUTE : plusieurs morceaux
    else if(v[M] === 'k') Object.keys(v.c).forEach(function(k){ feuilles(v.c[k], acc); });   // AJOUTE : clé par clé
    return acc;   // AJOUTE
  }
  function index(noyau){   // AJOUTE : tous les morceaux d'un noyau
    var acc = {};   // AJOUTE
    if(!noyau || typeof noyau !== 'object') return acc;   // AJOUTE
    Object.keys(noyau).forEach(function(k){ feuilles(noyau[k], acc); });   // AJOUTE
    if(noyau.settings) feuilles(noyau.settings.logo, acc);   // AJOUTE : logo
    return acc;   // AJOUTE
  }
  function rebatir(v, lire){   // AJOUTE : descripteur -> donnée d'origine
    if(!estDesc(v)) return v;   // AJOUTE : donnée restée dans le noyau
    if(v[M] === 'v') return lire(v.p[0]);   // AJOUTE
    if(v[M] === 'a'){ var r = []; v.p.forEach(function(x){ var b = lire(x[0]); for(var i = 0; i < b.length; i++) r.push(b[i]); }); return r; }   // AJOUTE : blocs mis bout à bout
    var o = {};   // AJOUTE : objet
    if(v[M] === 'o') v.p.forEach(function(x){ var b = lire(x[0]); Object.keys(b).forEach(function(k){ o[k] = b[k]; }); });   // AJOUTE : paquets réunis
    else Object.keys(v.c).forEach(function(k){ o[k] = rebatir(v.c[k], lire); });   // AJOUTE : clé par clé
    return o;   // AJOUTE
  }
  function assembler(noyau, lire){   // AJOUTE : noyau + morceaux -> hôpital complet
    var S = {};   // AJOUTE
    Object.keys(noyau).forEach(function(k){ S[k] = rebatir(noyau[k], lire); });   // AJOUTE
    if(S.settings && estDesc(S.settings.logo)){ S.settings = Object.assign({}, S.settings); S.settings.logo = rebatir(S.settings.logo, lire); }   // AJOUTE : logo
    return S;   // AJOUTE
  }
  CH.decouper = decouper; CH.assembler = assembler; CH.index = index; CH.empreinte = empreinte;   // AJOUTE : utilisés par les tests

  /* ---------- ordre stable (les morceaux ne changent que si les données changent) ---------- */
  function canon(S){   // AJOUTE : pointages triés par date réelle, retards par date (tri stable)
    function trier(L, f){ return L.map(function(x, i){ return [f(x), i, x]; }).sort(function(a, b){ return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]; }).map(function(z){ return z[2]; }); }   // AJOUTE
    if(Array.isArray(S.pointages)) S.pointages = trier(S.pointages, function(x){ return x && typeof x.ts === 'number' ? x.ts : 0; });   // AJOUTE
    if(Array.isArray(S.retards)) S.retards = trier(S.retards, function(x){ return x && x.date ? String(x.date) : ''; });   // AJOUTE
    return S;   // AJOUTE
  }
  function jourLimite(jours){ return new Date(Date.now() - jours * 864e5).toISOString().slice(0, 10); }   // AJOUTE : premier jour conservé
  function extraireArchives(S){   // AJOUTE : retire les données anciennes -> {nomDoc: [éléments]}
    var A = {};   // AJOUTE : documents d'archive à compléter
    Object.keys(CONSERVATION).forEach(function(cle){   // AJOUTE : pointages, retards
      var L = S[cle]; if(!Array.isArray(L) || !L.length) return;   // AJOUTE
      var c = CONSERVATION[cle], lim = jourLimite(c.jours), garde = [];   // AJOUTE
      L.forEach(function(x){ var j = c.jour(x); if(j && j < lim){ (A[cle + '-' + j] = A[cle + '-' + j] || []).push(x); } else garde.push(x); });   // AJOUTE : ancien -> archive
      if(garde.length === L.length) return;   // AJOUTE : rien à archiver
      S[cle] = garde;   // AJOUTE : données courantes
      if(cle === 'pointages'){ S.dejaPointe = S.dejaPointe || {}; L.forEach(function(x){ if(garde.indexOf(x) < 0 && x.pid) S.dejaPointe[x.pid] = 1; }); }   // AJOUTE : souvenir que l'agent a pointé (fiche non supprimable)
    });
    var jours = Object.keys(A);   // AJOUTE
    if(jours.length){ S.archives = Array.isArray(S.archives) ? S.archives.slice() : []; jours.forEach(function(j){ if(S.archives.indexOf(j) < 0) S.archives.push(j); }); S.archives.sort(); }   // AJOUTE : liste des archives (console, suppression)
    return A;   // AJOUTE
  }
  CH.extraireArchives = extraireArchives; CH.canon = canon;   // AJOUTE : tests

  /* ---------- copie locale des morceaux déjà reçus (on ne retélécharge que ce qui change) ---------- */
  var CACHE = {};   // AJOUTE : id -> {nom: {e: empreinte, v: valeur}}
  function cache(id){ return CACHE[id] || (CACHE[id] = {}); }   // AJOUTE
  function refM(c, id, nom){ return c.fs.doc(c.db, 'hopitaux', id + '--m--' + nom); }   // AJOUTE : document d'un morceau
  function refSignal(c, id){ return c.fs.doc(c.db, 'hopitaux', id + '--signal'); }   // AJOUTE : document « signal » (petit)
  function refArch(c, id, nom, k){ return c.fs.doc(c.db, 'hopitaux', id + '--arch--' + nom + '-' + k); }   // AJOUTE : document d'archive

  /* ---------- signal : savoir s'il y a du nouveau sans tout télécharger ---------- */
  var SALE = {}, LU = {}, VU = {}, ABO = {};   // AJOUTE : à relire ? / dernière lecture / dernière version vue / abonnements
  function surveiller(c, id){   // AJOUTE : écoute du document signal (Firestore ne renvoie que les changements)
    if(ABO[id] || typeof c.fs.onSnapshot !== 'function') return;   // AJOUTE : déjà abonné ou indisponible
    try{ ABO[id] = c.fs.onSnapshot(refSignal(c, id), function(s){ var d = s && s.exists() ? s.data() : null; if(!d || d.maj !== VU[id]) SALE[id] = true; }, function(){ ABO[id] = null; SALE[id] = true; }); }   // AJOUTE : nouvelle version -> relire
    catch(e){ ABO[id] = null; }   // AJOUTE
  }
  function aRelire(id){ return !ABO[id] || SALE[id] !== false || !LU[id] || Date.now() - LU[id] > 120000; }   // AJOUTE : pas d'abonnement, signal reçu, ou plus de 2 min

  /* ---------- lecture de l'hôpital en ligne ---------- */
  async function telecharger(c, id, liste, lire){   // AJOUTE : télécharge des morceaux, 8 à la fois
    var ok = true, i = 0;   // AJOUTE
    async function suivant(){ while(i < liste.length && ok){ var nom = liste[i++][0], e = liste[i - 1][1], d = await lire(refM(c, id, nom)); d = d && d.exists() ? d.data() : null; if(!d || d.e !== e){ ok = false; return; } cache(id)[nom] = {e:e, v:JSON.parse(d.donnees)}; } }   // AJOUTE : un morceau d'une autre version : relecture complète
    var t = []; for(var k = 0; k < 8; k++) t.push(suivant());   // AJOUTE : 8 téléchargements en parallèle
    await Promise.all(t);   // AJOUTE
    return ok;   // AJOUTE
  }
  CH.lire = async function(c, id, siChange){   // AJOUTE : remplace la lecture d'un seul document (lireDistant)
    surveiller(c, id);   // AJOUTE : abonnement au signal
    if(siChange && !aRelire(id)) return {inchange:true};   // AJOUTE : rien de nouveau : aucun téléchargement
    for(var essai = 0; essai < 4; essai++){   // AJOUTE : une écriture pendant la lecture -> on relit
      SALE[id] = false;   // AJOUTE : un signal reçu pendant la lecture la fera recommencer
      var snap = await c.fs.getDoc(c.fs.doc(c.db, 'hopitaux', id));   // AJOUTE : noyau
      if(!snap.exists()) return null;   // AJOUTE : hôpital inconnu en ligne
      var d = snap.data(); LU[id] = Date.now(); VU[id] = d.maj;   // AJOUTE
      if(d.supprime) return {supprime:true, maj:d.maj || ''};   // AJOUTE : hôpital supprimé
      var noyau = JSON.parse(d.donnees), ix = index(noyau), C = cache(id);   // AJOUTE
      var manque = Object.keys(ix).filter(function(n){ return !C[n] || C[n].e !== ix[n]; }).map(function(n){ return [n, ix[n]]; });   // AJOUTE : morceaux nouveaux ou modifiés
      if(manque.length && !(await telecharger(c, id, manque, function(r){ return c.fs.getDoc(r); }))) continue;   // AJOUTE
      Object.keys(C).forEach(function(n){ if(!(n in ix)) delete C[n]; });   // AJOUTE : morceaux disparus
      var S = assembler(noyau, function(n){ return JSON.parse(JSON.stringify(C[n].v)); });   // AJOUTE : copie (la copie locale reste intacte)
      return {maj:d.maj || '', data:S, brut:JSON.stringify(S)};   // AJOUTE : même forme qu'avant
    }
    throw new Error('lecture incomplète');   // AJOUTE : réessai au prochain tour
  };

  /* ---------- envoi : transaction (fusion avec les autres postes) en ne réécrivant que les morceaux modifiés ---------- */
  CH.envoyer = async function(c, id, o){   // AJOUTE : o = {json, majConnue, majEnvoi, nom}
    var sy = window.VIGIE_sync, ref = c.fs.doc(c.db, 'hopitaux', id);   // AJOUTE
    var res = await c.fs.runTransaction(c.db, async function(tx){   // AJOUTE : relancée par Firestore si un autre poste écrit en même temps
      var local = canon(JSON.parse(o.json));   // AJOUTE : version de ce poste (nouvelle copie à chaque essai)
      var snap = await tx.get(ref), d = snap.exists() ? snap.data() : null, fus = null, envoi = local, avant = null, ixAvant = {};   // AJOUTE
      if(d && !d.supprime && typeof d.donnees === 'string'){   // AJOUTE : version en ligne existante
        avant = JSON.parse(d.donnees); ixAvant = index(avant);   // AJOUTE : noyau et morceaux en ligne
        if(sy && d.maj && o.majConnue && d.maj !== o.majConnue){   // AJOUTE : un autre poste a écrit depuis notre dernière lecture
          var C = cache(id), lus = {};   // AJOUTE
          for(var n in ixAvant){ if(!C[n] || C[n].e !== ixAvant[n]){ var s = await tx.get(refM(c, id, n)); var x = s.exists() ? s.data() : null; if(!x || x.e !== ixAvant[n]) throw new Error('morceau manquant'); lus[n] = JSON.parse(x.donnees); } }   // AJOUTE : morceaux changés ailleurs
          var distant = assembler(avant, function(nm){ return JSON.parse(JSON.stringify(lus[nm] !== undefined ? lus[nm] : C[nm].v)); });   // AJOUTE : version en ligne complète
          var b = sy.base(id);   // AJOUTE : dernière version commune
          fus = canon(sy.fusion3(b ? JSON.parse(b) : undefined, local, distant)); fus.cloudMaj = o.majEnvoi; envoi = fus;   // AJOUTE : fusion à trois voies (sync.js)
        }
      }
      var arch = extraireArchives(envoi), docsArch = [];   // AJOUTE : données anciennes -> archives
      for(var nomA in arch){   // AJOUTE : chaque jour archivé : on complète l'archive existante
        var exist = [], k = 0;   // AJOUTE
        while(k < 50){ var sa = await tx.get(refArch(c, id, nomA, k)); if(!sa.exists() || !sa.data().donnees) break; exist = exist.concat(JSON.parse(sa.data().donnees)); k++; }   // AJOUTE : archive déjà écrite
        var vu = {}; exist.forEach(function(x){ vu[JSON.stringify(x)] = 1; });   // AJOUTE : sans doublon
        var tout = exist.concat(arch[nomA].filter(function(x){ return !vu[JSON.stringify(x)]; }));   // AJOUTE
        blocs(tout, ARCH_BLOC).forEach(function(bl, i){ docsArch.push([refArch(c, id, nomA, i), {hopital:id, archive:nomA, donnees:JSON.stringify(bl)}]); });   // AJOUTE
      }
      var dec = decouper(envoi, avant), total = 0, ecrits = {};   // AJOUTE : nouveaux morceaux
      var noyauJson = JSON.stringify(dec.noyau);   // AJOUTE
      if(noyauJson.length > MAX_MORCEAU) throw new Error('trop volumineux');   // AJOUTE : le noyau doit tenir dans un document
      Object.keys(dec.morceaux).forEach(function(nom){ var js = dec.morceaux[nom], e = empreinte(js); if(ixAvant[nom] !== e){ total += js.length; ecrits[nom] = [e, js]; } });   // AJOUTE : seulement les morceaux modifiés
      docsArch.forEach(function(w){ total += w[1].donnees.length; });   // AJOUTE
      if(total + noyauJson.length > MAX_ENVOI) throw new Error('trop volumineux');   // AJOUTE : limite d'une transaction
      Object.keys(ecrits).forEach(function(nom){ tx.set(refM(c, id, nom), {hopital:id, e:ecrits[nom][0], donnees:ecrits[nom][1]}); });   // AJOUTE : écriture des morceaux modifiés
      Object.keys(ixAvant).forEach(function(nom){ if(!(nom in dec.morceaux)) tx.set(refM(c, id, nom), {hopital:id, e:'', obsolete:true}); });   // AJOUTE : morceaux devenus inutiles : vidés
      docsArch.forEach(function(w){ tx.set(w[0], w[1]); });   // AJOUTE : archives
      var taille = noyauJson.length; Object.keys(dec.morceaux).forEach(function(n){ taille += dec.morceaux[n].length; });   // AJOUTE : taille totale (console)
      tx.set(ref, {nom:o.nom, maj:o.majEnvoi, taille:taille, donnees:noyauJson, stockage:2, morceaux:Object.keys(dec.morceaux).length});   // AJOUTE : noyau (même forme qu'avant : nom, maj, taille, donnees)
      tx.set(refSignal(c, id), {hopital:id, maj:o.majEnvoi});   // AJOUTE : prévient les autres postes
      return {envoi:JSON.stringify(envoi), fus:fus, morceaux:dec.morceaux, archive:Object.keys(arch).length > 0, ixNouv:index(dec.noyau)};   // AJOUTE : rien n'est modifié ici avant la validation
    });
    var C = cache(id);   // AJOUTE : transaction validée : copie locale à jour
    Object.keys(res.morceaux).forEach(function(n){ C[n] = {e:res.ixNouv[n], v:JSON.parse(res.morceaux[n])}; });   // AJOUTE
    Object.keys(C).forEach(function(n){ if(!(n in res.ixNouv)) delete C[n]; });   // AJOUTE
    VU[id] = o.majEnvoi; LU[id] = Date.now();   // AJOUTE : notre propre écriture ne déclenche pas de relecture
    if(res.archive && typeof S !== 'undefined' && S) Object.keys(CONSERVATION).forEach(function(cle){ var lim = jourLimite(CONSERVATION[cle].jours); if(Array.isArray(S[cle])) S[cle] = S[cle].filter(function(x){ var j = CONSERVATION[cle].jour(x); return !j || j >= lim; }); });   // AJOUTE : données archivées retirées de ce poste aussi
    if(res.archive && typeof S !== 'undefined' && S){ var e2 = JSON.parse(res.envoi); S.archives = e2.archives; S.dejaPointe = e2.dejaPointe; }   // AJOUTE : liste des archives
    return {envoi:res.envoi, fus:res.fus};   // AJOUTE : même forme qu'avant
  };

  /* ---------- suppression de l'hôpital : morceaux et archives effacés aussi ---------- */
  CH.effacer = async function(c, id){   // AJOUTE : appelé après le marquage « supprimé »
    var noms = Object.keys(cache(id)), arch = (typeof S !== 'undefined' && S && Array.isArray(S.archives)) ? S.archives : [];   // AJOUTE
    for(var i = 0; i < noms.length; i++){ try{ await c.fs.setDoc(refM(c, id, noms[i]), {hopital:id, e:'', obsolete:true}); }catch(e){} }   // AJOUTE : morceaux vidés
    for(var j = 0; j < arch.length; j++){ for(var k = 0; k < 50; k++){ try{ var s = await c.fs.getDoc(refArch(c, id, arch[j], k)); if(!s.exists() || !s.data().donnees) break; await c.fs.setDoc(refArch(c, id, arch[j], k), {hopital:id, supprime:true}); }catch(e){ break; } } }   // AJOUTE : archives vidées
    delete CACHE[id];   // AJOUTE
  };

  /* =========================================================
     Enregistrement local : IndexedDB quand localStorage (5 Mo) ne suffit plus
     ========================================================= */
  var IDB_NOM = 'vigie-local', LS_MAX = 4500000;   // AJOUTE : base locale, taille au-delà de laquelle on quitte localStorage
  var L = window.VIGIE_local = {pret:false, mode:'localStorage'};   // AJOUTE : état public (tests, console du navigateur)
  function idb(){ return new Promise(function(ok, ko){ var r = indexedDB.open(IDB_NOM, 1); r.onupgradeneeded = function(){ r.result.createObjectStore('etat'); }; r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ko(r.error); }; }); }   // AJOUTE : ouverture
  async function idbPut(k, v){ var db = await idb(); return new Promise(function(ok, ko){ var t = db.transaction('etat', 'readwrite'); t.objectStore('etat').put(v, k); t.oncomplete = function(){ ok(true); }; t.onerror = function(){ ko(t.error); }; }); }   // AJOUTE : écriture
  async function idbGet(k){ var db = await idb(); return new Promise(function(ok, ko){ var t = db.transaction('etat', 'readonly'), r = t.objectStore('etat').get(k); r.onsuccess = function(){ ok(r.result); }; r.onerror = function(){ ko(r.error); }; }); }   // AJOUTE : lecture
  async function idbDel(k){ var db = await idb(); return new Promise(function(ok){ var t = db.transaction('etat', 'readwrite'); t.objectStore('etat').delete(k); t.oncomplete = function(){ ok(true); }; t.onerror = function(){ ok(false); }; }); }   // AJOUTE : suppression
  var enCours = false, aRefaire = null, idbVide = false;   // AJOUTE : une écriture IndexedDB à la fois (la plus récente gagne)
  async function ecrireIdb(k, v){ if(enCours){ aRefaire = [k, v]; return; } enCours = true; try{ await idbPut(k, v); }catch(e){} enCours = false; if(aRefaire){ var r = aRefaire; aRefaire = null; ecrireIdb(r[0], r[1]); } }   // AJOUTE
  function mini(S, t){   // AJOUTE : petite copie gardée dans localStorage (connexion et ouverture de session avant la lecture d'IndexedDB)
    return {__idb:t, etab:S.etab, settings:Object.assign({}, S.settings || {}, {logo:undefined}), comptes:S.comptes, services:S.services, equipes:S.equipes, personnel:[], pointages:[], absences:[], retards:[], histo:{}, journal:[], cloudMaj:S.cloudMaj};   // AJOUTE
  }
  L.ecrire = function(cle, S){   // AJOUTE : remplace localStorage.setItem dans save()
    var json; try{ json = JSON.stringify(S); }catch(e){ return; }   // AJOUTE
    if(json.length <= LS_MAX){   // AJOUTE : petit hôpital : localStorage comme avant
      try{ localStorage.setItem(cle, json); L.mode = 'localStorage'; if(!idbVide){ idbVide = true; idbDel(cle).catch(function(){}); } return; }catch(e){ /* plein : IndexedDB */ }   // AJOUTE : ancienne copie IndexedDB effacée
    }
    if(!L.pret) return;   // AJOUTE (SÉCURITÉ des données) : IndexedDB pas encore relu : ne jamais écraser la copie complète par une copie partielle
    var t = Date.now(); L.mode = 'IndexedDB'; idbVide = false;   // AJOUTE
    try{ localStorage.setItem(cle, JSON.stringify(mini(S, t))); }catch(e){}   // AJOUTE : repère + comptes
    ecrireIdb(cle, {t:t, json:json});   // AJOUTE : copie complète
  };
  function normal(t){ return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }   // AJOUTE : identifiant de l'hôpital (comme normaliser() de l'application)
  function completer(S){   // AJOUTE : champs indispensables (comme initS() de l'application)
    if(!S.settings) S.settings = {}; if(!S.absences) S.absences = []; if(!S.journal) S.journal = []; if(!S.pointages) S.pointages = [];   // AJOUTE
    if(!S.settings.logo && typeof LOGO_DEFAUT !== 'undefined') S.settings.logo = LOGO_DEFAUT; if(!S.histo) S.histo = {};   // AJOUTE
  }
  L.flush = function(){ return new Promise(function(ok){ (function att(){ if(!enCours && !aRefaire) return ok(true); setTimeout(att, 30); })(); }); };   // AJOUTE : attend la fin des écritures (tests)
  (async function relire(){   // AJOUTE : au démarrage : copie complète depuis IndexedDB si localStorage n'a qu'un repère
    try{
      var v = null; try{ v = JSON.parse(localStorage.getItem(KEY) || 'null'); }catch(e){}   // AJOUTE : KEY : clé de l'application (base-v0.5.html)
      if(v && v.__idb){   // AJOUTE : la copie complète est dans IndexedDB
        var r = await idbGet(KEY);   // AJOUTE
        if(r && r.json && r.t >= v.__idb){   // AJOUTE : copie au moins aussi récente que le repère
          S = JSON.parse(r.json); completer(S); L.mode = 'IndexedDB';   // AJOUTE : données complètes
          var id = S.etab && S.etab.nom ? normal(S.etab.nom) : '', b = id ? await idbGet('base.' + id) : null;   // AJOUTE : dernière version commune (fusion)
          if(b && window.VIGIE_sync && !VIGIE_sync.base(id)) VIGIE_sync.memoriser(id, b);   // AJOUTE
          if(typeof USER !== 'undefined' && USER) try{ render(); }catch(e){}   // AJOUTE : session rouverte : écran redessiné avec les données complètes
        }
      }
    }catch(e){}
    L.pret = true;   // AJOUTE : les enregistrements peuvent maintenant aller dans IndexedDB
  })();
  if(window.VIGIE_sync){   // AJOUTE : « base » de fusion : plus jamais une ancienne copie restée dans localStorage
    var mem0 = VIGIE_sync.memoriser;   // AJOUTE
    VIGIE_sync.memoriser = function(id, json){   // AJOUTE
      mem0(id, json);   // AJOUTE : mémoire + localStorage (si la place suffit)
      try{ if(localStorage.getItem('vigie.syncbase.' + id) !== json){ localStorage.removeItem('vigie.syncbase.' + id); ecrireIdb('base.' + id, json); } }catch(e){}   // AJOUTE (SÉCURITÉ des données) : copie trop grosse : l'ancienne est retirée, la nouvelle va dans IndexedDB
    };
  }
  window.VIGIE_versionCharge = VERSION;   // AJOUTE : version visible
})();
