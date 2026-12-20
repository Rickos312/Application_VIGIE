(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (14/12/2026) – TRANSPORT DES PATIENTS : AMBULANCIER ET BRANCARDIER
     ERGI SYSTEMS NUMERIC
     Fichier AJOUTE (demande d'Eric du 14/12/2026) : chaque ligne de ce fichier est un ajout.
     Même logique que le parcours du patient et le bracelet :
       1er scan du bracelet  = prise en charge du transport ; l'agent choisit « Envoyer vers »
                               (liste de toutes les étapes du parcours, et la sortie). Le patient
                               part aussitôt vers cette étape : le service d'arrivée le voit
                               « en route vers vous » (le trajet commence).
       2e scan du bracelet   = arrivée : fin du trajet, temps de trajet enregistré (parcours,
                               dossier du patient, journal des transports). L'attente dans le
                               service commence ; le service prend ensuite le patient en charge.
     Sortie (retour à domicile, transfert en ambulance) : le patient sort au 2e scan, si tout est payé.
     SÉCURITÉ :
       - l'agent ne déplace que le patient qu'il transporte (H.peutAgirExtra, pp.js) ;
       - il voit le nom de ce patient seulement (vérification d'identité, enrolement.js), aucun
         contenu médical (pas de dossier, pas de facture) ;
       - un patient déjà transporté par un autre agent est refusé.
     ========================================================= */
  if(!window.PP || !PP.I || !PP.H || !window.EN) return;
  var I = PP.I, H = PP.H;
  var TR = window.TR = {};
  var ROLES_TR = ['ambulancier', 'brancardier'];
  var MODES = {brancardier:['Brancard', 'Fauteuil roulant', 'Lit', 'À pied, accompagné'], ambulancier:['Ambulance', 'Brancard', 'Fauteuil roulant']};
  var FORCE = null;   // patient en cours de déplacement par l'agent (droit limité à cet appel)

  function maint(){ return Date.now(); }
  function estTransport(){ return !!USER && ROLES_TR.indexOf(USER.role) > -1; }
  TR.estTransport = estTransport;
  function P(pid){ return I.ST.pts[pid]; }
  function idL(id){ return EN.idLisible(id || ''); }
  function nomVu(p){ var d = p && p.dossier && EN.D()[p.dossier]; return d && EN.voitNom(p) ? EN.nomComplet(d) : ''; }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Transport : ' + t + ', par ' + (USER ? USER.nom : '')}); if(S.journal.length > 400) S.journal.length = 400; }
  function nomDest(id){ return id === 'sortie' ? 'Sortie' : I.nomSalle(id); }
  function registre(){ if(!Array.isArray(S.transports)) S.transports = []; return S.transports; }   // journal des transports (synchronisé, fusion par id)
  function msg(logins, txt){ logins = (logins || []).filter(function(l){ return l && USER && l !== USER.login; }); if(logins.length && window.VG && VG.envoyerAuto) try{ VG.envoyerAuto(logins, txt, 'info'); }catch(e){} }
  function comptesSalle(sid){   // comptes qui tiennent une salle (pour les prévenir de l'arrivée)
    var t = I.typeDe(sid);
    return (S.comptes || []).filter(function(c){
      if(c.actif === false) return false;
      if(t === 'hospit') return c.role === 'hospit' || c.role === 'infirmier';
      if(t === 'pharma') return c.role === 'pharma';
      if(t === 'caisse') return c.role === 'caisse';
      if(t === 'param') return c.role === 'infirmier';
      if(t === 'accueil' || t === 'admission') return c.role === 'enrolement';
      if(sid === 'x:kine' || sid === 'x:psy') return c.role === (sid === 'x:kine' ? 'kine' : 'psy');   // AJOUTE 1.0 (kiné / psy, 20/12/2026) : arrivée chez le kinésithérapeute ou le psychologue
      if(t === 'examen') return c.role === 'examen' && ((c.ex === 'img') === (sid === 'x:img'));
      if(t === 'consult'){ var s = I.salle(sid); return c.role === 'medecin' && (!c.spec || !s || s.spec === c.spec); }
      return false;
    }).map(function(c){ return c.login; });
  }

  /* SÉCURITÉ : l'agent ne déplace que le patient qu'il est en train d'envoyer ou de déposer (pp.js : peutAgir) */
  H.peutAgirExtra = function(p){ return estTransport() && !!p && FORCE === p.id; };

  var css = document.createElement('style');
  css.textContent = '.tr-pan{margin-bottom:12px}.tr-pan .row{flex-wrap:wrap;gap:8px}.tr-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0}.tr-k div{background:#f2f6fa;border-radius:8px;padding:8px 10px}.tr-k b{display:block;font-size:18px}' +
    '.tr-l{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;border:1px solid #dfe7ee;border-radius:8px;padding:8px 10px;margin-top:6px;font-size:14px}.chip.tr{background:#e8f1fb;color:#1d5fa8}';
  document.head.appendChild(css);

  /* ---------------------------------------------------------------- scan du bracelet */
  TR.scanner = function(){
    if(!estTransport()) return toast('Réservé à l\'ambulancier et au brancardier.');
    modal('Scanner un bracelet', '<div class="en-scan"><video id="tr_v" playsinline muted></video><div class="mute" id="tr_vl" style="font-size:13px;margin:6px 0">Démarrage de la caméra…</div>' +
      '<label style="font-size:13px;font-weight:600">Ou douchette / saisie de l\'identifiant<input id="tr_code" autocomplete="off" placeholder="Identifiant du patient" style="width:100%;margin-top:4px" onkeydown="if(event.key===\'Enter\'){TR.scan(this.value);}"></label>' +
      '<div class="mute" style="font-size:12px;margin-top:6px">1er scan : prise en charge et choix de la destination · 2e scan : arrivée (fin du trajet).</div></div>',
      '<button class="btn" onclick="TR.scan(document.getElementById(\'tr_code\').value)">Valider</button><button class="btn" onclick="closeM()">Fermer</button>');
    setTimeout(function(){ var i = document.getElementById('tr_code'); if(i) i.focus(); }, 60);
    var v = document.getElementById('tr_v'), l = document.getElementById('tr_vl');
    if(EN.lecteur) EN.lecteur(v, function(code){ if(EN.arreterLecteur) EN.arreterLecteur(); TR.scan(code); }, function(t){ if(l) l.textContent = t; }, true);
  };
  /* Rend {type, msg, p} : prise | arrivee | autre | termine | inconnu | vide */
  TR.scan = function(code){
    if(!estTransport()) return {type:'refus', msg:'Réservé à l\'ambulancier et au brancardier.'};
    var id = EN.normId(code); if(!id) return {type:'vide', msg:'Code vide.'};
    var p = EN.ppDuDossier(id), d = EN.D()[id];
    if(!p){ var r0 = d ? {type:'termine', msg:'Ce patient n\'a pas de parcours en cours.'} : {type:'inconnu', msg:'Bracelet inconnu : ' + idL(id)}; closeM(); toast(r0.msg); return r0; }
    if(p.transport && p.transport.login === USER.login){ TR.arrivee(p.id); return {type:'arrivee', p:p}; }
    if(p.transport){ var r1 = {type:'autre', p:p, msg:'Déjà pris en charge par ' + p.transport.nom + ' (' + p.transport.mode + ') depuis ' + I.heure(p.transport.t0) + '.'}; closeM(); toast(r1.msg); return r1; }
    TR.fiche(p.id); return {type:'prise', p:p};
  };

  /* ---------------------------------------------------------------- 1er scan : prise en charge, envoyer vers */
  TR.fiche = function(pid){
    var p = P(pid); if(!p || p.fin || !estTransport()) return;
    if(p.transport) return toast('Déjà pris en charge par ' + p.transport.nom + '.');
    var dests = I.salles().filter(function(s){ return s.id !== p.sal; });
    var modes = MODES[USER.role] || MODES.brancardier;
    modal('Transport du patient',
      '<div class="pp-head">' + I.bonhomme(p.cat) + '<div><b>' + esc(p.dossier ? idL(p.dossier) : 'N° ' + p.num) + '</b><div class="mute">N° du jour ' + esc(p.num) + ' · ' + esc(I.catDe(p.cat).nom) + '</div><div class="mute">Actuellement : <b>' + esc(nomDest(p.sal)) + '</b> depuis ' + I.heure((I.etapeCourante(p) || {}).t0 || p.cree) + '</div></div></div>' +
      '<div class="pp-cfg" style="display:grid;gap:10px;margin-top:12px"><label>Envoyer vers (toutes les étapes du parcours)<select id="tr_dest"><option value="">Choisissez l\'étape…</option>' +
      dests.map(function(s){ return '<option value="' + esc(s.id) + '">' + esc(s.nom) + '</option>'; }).join('') + '<option value="sortie">Sortie (domicile, transfert)</option></select></label>' +
      '<label>Moyen de transport<select id="tr_mode">' + modes.map(function(m){ return '<option>' + esc(m) + '</option>'; }).join('') + '</select></label></div>' +
      '<p class="mute" style="font-size:12px">Le trajet commence maintenant. Scannez de nouveau le bracelet à l\'arrivée : le temps de trajet est enregistré. Le nom du patient s\'affiche après la prise en charge, pour vérifier son identité.</p>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="TR.prendre(\'' + p.id + '\')">Prendre en charge et partir</button>');
  };
  TR.prendre = function(pid, dest, mode){
    if(!estTransport()) return toast('Réservé à l\'ambulancier et au brancardier.');   // SÉCURITÉ
    var p = P(pid); if(!p || p.fin) return closeM();
    if(p.transport) return toast('Déjà pris en charge par ' + p.transport.nom + '.');   // SÉCURITÉ : un seul agent par patient
    dest = dest || (document.getElementById('tr_dest') || {}).value || '';
    mode = mode || (document.getElementById('tr_mode') || {}).value || (MODES[USER.role] || MODES.brancardier)[0];
    if(!dest) return toast('Choisissez l\'étape où vous emmenez le patient.');
    if(dest !== 'sortie' && !I.salle(dest)) return toast('Étape inconnue.');
    if(dest === p.sal) return toast('Le patient est déjà à cette étape.');
    if(dest === 'sortie' && window.CA && p.dossier && CA.reste(p) > 0) return toast('Sortie impossible : il reste ' + EN.F(CA.reste(p)) + ' à payer. Emmenez d\'abord le patient à la caisse.');   // règle de la caisse
    var t = maint();
    p.transport = {id:'tr' + I.uidPP(), login:USER.login, nom:USER.nom, role:USER.role, mode:String(mode).slice(0, 30), t0:t, de:p.sal, vers:dest};
    if(dest !== 'sortie'){
      var extra = {};
      if(I.typeDe(dest) === 'examen'){
        if(p.exAttente && p.exAttente.dest === dest){ extra = {ex:p.exAttente.ex, prec:p.exAttente.prec, dejaFacture:true}; p.exAttente = null; }   // examens déjà choisis et payés à la caisse (null et non delete : l'écriture en ligne fusionne les champs, un champ supprimé reviendrait)
        else extra = {ex:[], dejaFacture:true};   // examens à préciser par le service (rien n'est facturé par le transport)
      }
      if(dest === 'hospit' && !p.lit) extra.sansLit = true;   // en attente de lit : le service d'hospitalisation l'attribue
      FORCE = p.id;
      try{ PP.deplacer(p.id, dest, extra); } finally { FORCE = null; }
      var e = I.etapeCourante(p); if(e && e.s === dest){ e.tr = {login:USER.login, nom:USER.nom, role:USER.role, mode:p.transport.mode}; }
      msg(comptesSalle(dest), 'Patient ' + (p.dossier ? idL(p.dossier) : 'n° ' + p.num) + ' en route vers ' + nomDest(dest) + ' (' + p.transport.mode + ', ' + USER.nom + ').');
    }
    I.ecrire(p);
    journal('prise en charge de ' + (p.dossier ? idL(p.dossier) : 'n° ' + p.num) + ' : ' + nomDest(p.transport.de) + ' → ' + nomDest(dest) + ' (' + p.transport.mode + ')');
    save(); closeM(); I.redessiner();
    var nom = nomVu(p);
    toast('Transport commencé' + (nom ? ' : ' + nom : '') + ' → ' + nomDest(dest) + '. Scannez le bracelet à l\'arrivée.');
    return p.transport;
  };

  /* ---------------------------------------------------------------- 2e scan : arrivée, temps de trajet */
  TR.arrivee = function(pid){
    if(!estTransport()) return toast('Réservé à l\'ambulancier et au brancardier.');   // SÉCURITÉ
    var p = P(pid); if(!p || !p.transport) return closeM();
    if(p.transport.login !== USER.login) return toast('Ce transport est fait par ' + p.transport.nom + '.');   // SÉCURITÉ
    var t = maint(), x = p.transport, dur = t - x.t0;
    if(x.vers === 'sortie' && window.CA && p.dossier && CA.reste(p) > 0) return toast('Sortie impossible : il reste ' + EN.F(CA.reste(p)) + ' à payer.');
    var rec = {id:x.id, num:p.num, pid:p.dossier || '', login:x.login, nom:x.nom, role:x.role, mode:x.mode, de:x.de, vers:x.vers, t0:x.t0, t1:t, dur:dur, jour:I.jourDe(t)};
    p.transports = (p.transports || []).concat([rec]);
    p.transport = null;   // MODIFIE (14/12/2026) : null et non delete, sinon la fusion de l'écriture en ligne remet l'ancien transport
    var v = EN.venueDe(p); if(v){ v.transports = (v.transports || []).concat([rec]); }   // dans le dossier du patient
    registre().unshift(rec); if(S.transports.length > 2000) S.transports.length = 2000;
    if(x.vers === 'sortie'){ FORCE = p.id; try{ PP.deplacer(p.id, 'sortie'); } finally { FORCE = null; } }
    else {
      var e = I.etapeCourante(p);
      if(e && e.s === x.vers && !e.ar && !e.pc){ e.ar = t; e.arPar = USER.nom; e.arTr = true; }   // arrivée = fin du trajet (comme le 1er scan du service)
      I.ecrire(p);
    }
    journal('arrivée de ' + (p.dossier ? idL(p.dossier) : 'n° ' + p.num) + ' en ' + nomDest(x.vers) + ', trajet ' + I.duree(dur));
    save(); closeM(); I.redessiner();
    toast('Arrivée en ' + nomDest(x.vers) + ' : trajet ' + I.duree(dur) + '.');
    return rec;
  };
  /* Erreur de prise en charge : l'agent rend le patient (il reste à l'étape où il a été envoyé) */
  TR.rendre = function(pid){
    var p = P(pid); if(!p || !p.transport || !estTransport() || p.transport.login !== USER.login) return;
    journal('transport annulé pour ' + (p.dossier ? idL(p.dossier) : 'n° ' + p.num) + ' (' + nomDest(p.transport.vers) + ')');
    p.transport = null; I.ecrire(p); save(); closeM(); I.redessiner(); toast('Transport annulé.');   // MODIFIE : null (voir TR.arrivee)
  };

  /* ---------------------------------------------------------------- affichage dans le parcours */
  var jeton0 = H.jetonExtra;
  H.jetonExtra = function(p){
    var h = jeton0 ? jeton0(p) : '';
    if(p && p.transport && !p.fin) h += '<span class="chip tr">En transport · ' + esc(p.transport.mode) + '</span>';
    return h;
  };
  var ouvrir0 = H.ouvrirExtra;
  H.ouvrirExtra = function(p, agir){
    var r = ouvrir0 ? ouvrir0(p, agir) || {} : {}, c = '', a = '';
    if(p && p.transport && !p.fin) c += '<p class="pp-note" style="margin-top:10px">En transport vers <b>' + esc(nomDest(p.transport.vers)) + '</b> depuis ' + I.heure(p.transport.t0) + ' (' + esc(p.transport.mode) + ', ' + esc(p.transport.nom) + ').</p>';
    var L = (p && p.transports) || [];
    if(L.length && !estTransport()) c += '<p class="mute" style="font-size:12px;margin:6px 0 0">Transports : ' + L.map(function(x){ return esc(nomDest(x.de)) + ' → ' + esc(nomDest(x.vers)) + ' en ' + I.duree(x.dur) + ' (' + esc(x.mode) + ')'; }).join(' · ') + '</p>';
    if(estTransport() && p && !p.fin){
      if(!p.transport) a += '<button class="btn pri" onclick="TR.fiche(\'' + p.id + '\')">Prendre en charge le transport</button>';
      else if(p.transport.login === USER.login) a += '<button class="btn pri" onclick="TR.arrivee(\'' + p.id + '\')">Arrivée (fin du trajet)</button><button class="btn" onclick="TR.rendre(\'' + p.id + '\')">Annuler le transport</button>';
    }
    return {corps:(r.corps || '') + c, acts:(r.acts || '') + a, avant:r.avant || ''};
  };
  function mesDuJour(){ var j = I.jourDe(maint()); return registre().filter(function(x){ return x.login === USER.login && x.jour === j; }); }
  TR.mesDuJour = mesDuJour;
  var plat0 = H.plateauAvant;
  H.plateauAvant = function(){
    var h = plat0 ? plat0() : '';
    if(!estTransport()) return h;
    var t = maint(), enc = Object.keys(I.ST.pts).map(function(k){ return I.ST.pts[k]; }).filter(function(p){ return p && !p.fin && p.transport && p.transport.login === USER.login; });
    var J = mesDuJour(), moy = J.length ? J.reduce(function(a, x){ return a + x.dur; }, 0) / J.length : 0;
    return h + '<div class="card tr-pan"><div class="row" style="justify-content:space-between"><b>' + (USER.role === 'ambulancier' ? 'Ambulance' : 'Brancardage') + ' · ' + esc(USER.nom) + '</b><button class="btn pri" onclick="TR.scanner()">Scanner un bracelet</button></div>' +
      '<div class="tr-k"><div><span class="mute">En cours</span><b>' + enc.length + '</b></div><div><span class="mute">Transports aujourd\'hui</span><b>' + J.length + '</b></div><div><span class="mute">Trajet moyen</span><b>' + (J.length ? I.duree(moy) : '—') + '</b></div></div>' +
      (enc.length ? enc.map(function(p){ var nom = nomVu(p); return '<div class="tr-l"><span><b>' + esc(p.dossier ? idL(p.dossier) : 'N° ' + p.num) + '</b>' + (nom ? ' · ' + esc(nom) : '') + '<br><small class="mute">' + esc(nomDest(p.transport.de)) + ' → <b>' + esc(nomDest(p.transport.vers)) + '</b> · ' + esc(p.transport.mode) + ' · depuis ' + I.duree(t - p.transport.t0) + '</small></span><button class="btn sm pri" onclick="TR.arrivee(\'' + p.id + '\')">Arrivée</button></div>'; }).join('') : '<p class="mute" style="font-size:13px;margin:4px 0">Aucun transport en cours. Scannez le bracelet du patient pour le prendre en charge, ou cliquez sur lui.</p>') +
      (J.length ? '<details style="margin-top:8px"><summary style="cursor:pointer;font-size:13px">Mes transports du jour (' + J.length + ')</summary><div style="overflow-x:auto"><table class="pp-tbl" style="margin-top:6px"><tr><th>Départ</th><th>Patient</th><th>Trajet</th><th>Moyen</th><th>Durée</th></tr>' +
        J.map(function(x){ return '<tr><td>' + I.heure(x.t0) + '</td><td>' + esc(x.pid ? idL(x.pid) : 'n° ' + x.num) + '</td><td>' + esc(nomDest(x.de)) + ' → ' + esc(nomDest(x.vers)) + '</td><td>' + esc(x.mode) + '</td><td>' + I.duree(x.dur) + '</td></tr>'; }).join('') + '</table></div></details>' : '') + '</div>';
  };
})();
