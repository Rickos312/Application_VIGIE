/* =========================================================
   VIGIE : fusion des modifications de plusieurs postes (synchronisation)
   ERGI SYSTEMS NUMERIC

   Problème corrigé : chaque poste renvoyait TOUT l'hôpital à chaque
   modification, sans relire la version en ligne. Quand deux postes
   écrivaient à moins de 15 s d'intervalle (deux bornes de pointage à 7 h),
   le second effaçait le travail du premier (pointage perdu, paie fausse).

   Principe (fusion « à trois voies », comme Git) :
     base    = dernière version en ligne connue de CE poste
     local   = version de ce poste (avec ses modifications)
     distant = version en ligne actuelle (avec celles des autres postes)
   Ce que le poste a changé depuis « base » est appliqué sur « distant ».
   Les listes d'objets (personnel, pointages, absences...) sont fusionnées
   élément par élément ; si les deux postes modifient la MÊME valeur,
   la modification de ce poste (la plus récente) l'emporte.

   L'envoi se fait dans une transaction Firestore : si un autre poste écrit
   pendant ce temps, la transaction recommence avec la nouvelle version.
   ========================================================= */
(function(){
  'use strict';
  function estObjet(v){ return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function egal(a, b){
    if(a === b) return true;
    if(typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
    if(Array.isArray(a) !== Array.isArray(b)) return false;
    if(Array.isArray(a)){ if(a.length !== b.length) return false; for(var i = 0; i < a.length; i++) if(!egal(a[i], b[i])) return false; return true; }
    var ka = Object.keys(a), kb = Object.keys(b);
    if(ka.length !== kb.length) return false;
    for(var j = 0; j < ka.length; j++){ if(!Object.prototype.hasOwnProperty.call(b, ka[j]) || !egal(a[ka[j]], b[ka[j]])) return false; }
    return true;
  }
  var CLES = ['id', 'login', 'cid', 'pid', 'code', 'nom'];
  // identité d'un élément de liste : son identifiant s'il en a un, sinon son contenu
  function cleDe(x, cle){ if(estObjet(x) && cle && x[cle] !== undefined && x[cle] !== null) return cle + ':' + JSON.stringify(x[cle]); return 'v:' + JSON.stringify(x); }
  // une liste d'objets a un identifiant commun s'il est présent et unique dans chacune des versions
  function cleCommune(listes){
    for(var c = 0; c < CLES.length; c++){
      var k = CLES[c], ok = true, vu = false;
      for(var i = 0; i < listes.length && ok; i++){
        var s = {};
        for(var j = 0; j < listes[i].length; j++){
          var x = listes[i][j];
          if(!estObjet(x) || x[k] === undefined || x[k] === null){ ok = false; break; }
          var v = JSON.stringify(x[k]); if(s[v]){ ok = false; break; } s[v] = 1; vu = true;
        }
      }
      if(ok && vu) return k;
    }
    return null;
  }
  function fusionListe(b, l, r){
    b = Array.isArray(b) ? b : [];
    var objets = l.concat(r, b).every(estObjet);
    if(!objets) return l;                       // liste de valeurs simples modifiée des deux côtés : ce poste l'emporte
    var cle = cleCommune([b, l, r]);
    var mb = {}, ml = {}, mr = {}, k, i;
    for(i = 0; i < b.length; i++) mb[cleDe(b[i], cle)] = b[i];
    for(i = 0; i < l.length; i++) ml[cleDe(l[i], cle)] = l[i];
    for(i = 0; i < r.length; i++) mr[cleDe(r[i], cle)] = r[i];
    var res = [], fait = {};
    // ordre de la version en ligne, puis les ajouts de ce poste
    for(i = 0; i < r.length; i++){
      k = cleDe(r[i], cle); if(fait[k]) continue; fait[k] = 1;
      var dansB = Object.prototype.hasOwnProperty.call(mb, k), dansL = Object.prototype.hasOwnProperty.call(ml, k);
      if(!dansL && dansB && egal(mb[k], r[i])) continue;           // supprimé ici, inchangé ailleurs
      if(!dansL && dansB) { res.push(r[i]); continue; }            // supprimé ici mais modifié ailleurs : on garde
      res.push(dansL ? fusion3(dansB ? mb[k] : undefined, ml[k], r[i]) : r[i]);
    }
    for(i = 0; i < l.length; i++){
      k = cleDe(l[i], cle); if(fait[k]) continue; fait[k] = 1;
      var etaitB = Object.prototype.hasOwnProperty.call(mb, k);
      if(etaitB && egal(mb[k], l[i])) continue;                    // supprimé ailleurs, inchangé ici
      res.push(l[i]);                                              // ajouté ici (ou modifié ici et supprimé ailleurs)
    }
    return res;
  }
  function fusion3(b, l, r){
    if(egal(l, r)) return l;
    if(b !== undefined && egal(b, l)) return r;                    // seul l'autre poste a changé
    if(b !== undefined && egal(b, r)) return l;                    // seul ce poste a changé
    if(estObjet(l) && estObjet(r)){
      var bo = estObjet(b) ? b : {}, res = {}, cles = {}, k;
      Object.keys(r).forEach(function(x){ cles[x] = 1; });
      Object.keys(l).forEach(function(x){ cles[x] = 1; });
      for(k in cles){
        var inL = Object.prototype.hasOwnProperty.call(l, k), inR = Object.prototype.hasOwnProperty.call(r, k), inB = Object.prototype.hasOwnProperty.call(bo, k);
        if(inL && inR){ res[k] = fusion3(inB ? bo[k] : undefined, l[k], r[k]); continue; }
        if(inL){ if(inB && egal(bo[k], l[k])) continue; res[k] = l[k]; continue; }   // supprimé ailleurs
        if(inB && egal(bo[k], r[k])) continue;                                         // supprimé ici
        res[k] = r[k];
      }
      return res;
    }
    if(Array.isArray(l) && Array.isArray(r)) return fusionListe(b, l, r);
    return l;                                                      // conflit sur une même valeur : ce poste l'emporte
  }

  /* ---------- « base » : dernière version en ligne connue de ce poste (survit au rechargement) ---------- */
  var MEM = {};
  function cleBase(id){ return 'vigie.syncbase.' + id; }
  function memoriser(id, json){
    if(!id || typeof json !== 'string') return;
    MEM[id] = json;
    try{ localStorage.setItem(cleBase(id), json); }catch(e){ /* stockage plein : la base reste en mémoire */ }
  }
  function lire(id){
    if(MEM[id]) return MEM[id];
    try{ return localStorage.getItem(cleBase(id)); }catch(e){ return null; }
  }
  function oublier(id){ delete MEM[id]; try{ localStorage.removeItem(cleBase(id)); }catch(e){} }

  window.VIGIE_sync = { fusion3: fusion3, memoriser: memoriser, base: lire, oublier: oublier, egal: egal };
})();
