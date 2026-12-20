(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (cahier des charges §3.1, 14/12/2026) – RENDEZ-VOUS ET PLANNINGS DES CONSULTATIONS
     ERGI SYSTEMS NUMERIC
     Fichier AJOUTE (demande d'Eric du 14/12/2026) : chaque ligne de ce fichier est un ajout.
     1. PLANNING DE CHAQUE MÉDECIN : jours de consultation, heures de début et de fin, durée
        d'un rendez-vous (réglés par le médecin, l'enrôlement, la secrétaire médicale ou
        l'administrateur). Les créneaux du jour en découlent.
     2. PRISE DE RENDEZ-VOUS (choix d'Eric : l'enrôlement, la secrétaire médicale et le médecin
        lui-même ; le médecin seulement dans son propre planning) : patient déjà connu (recherche
        par identifiant, nom, téléphone, n° CNAMGS) ou nouveau patient (nom, prénom, téléphone),
        motif. Un créneau ne porte qu'un rendez-vous. Le médecin est prévenu (message).
     3. LE JOUR VENU, le bureau d'enrôlement clique « Arrivé » : patient connu → nouvelle venue
        avec le médecin du rendez-vous (identifiant permanent, pas de doublon) ; nouveau patient →
        fiche pré-remplie (nom, prénom, téléphone, médecin). Le patient part à la caisse comme
        d'habitude, le médecin est prévenu. Sinon : « Absent » ou « Annulé » (motif).
     Données : S.rdv = [{id, med, medNom, date 'AAAA-MM-JJ', heure 'HH:MM', did (dossier) ou nouv
     {nom, prenom, tel}, motif, etat (prevu, arrive, absent, annule), par, cree, …}] (fusion par id).
     Plannings : S.settings.rdvPlan[login du médecin] = {jours:[1..6], debut, fin, pas}.
     SÉCURITÉ : la direction (DG, administrateur) voit les plannings sans les noms des patients.
     MODIFIE (0.9.9, 16/12/2026) : prise de rendez-vous à l'enrôlement, chez l'infirmière et chez le médecin ;
     rendez-vous donné depuis le dossier du patient (RV.pour).
     ========================================================= */
  if(!window.PP || !PP.I || !window.EN || typeof ROLES === 'undefined' || typeof MENU === 'undefined') return;   // ROLES et MENU sont des const globales
  var I = PP.I, RV = window.RV = {};
  // SUPPRIME (0.9.9) : var PRENEURS = ['enrolement', 'accueil', 'admission', 'pp_autre', 'medecin'];
  // SUPPRIME 1.0 : var PRENEURS = ['enrolement', 'accueil', 'admission', 'pp_autre', 'medecin', 'infirmier'];
  var PRENEURS = ['enrolement', 'accueil', 'admission', 'pp_autre', 'medecin', 'infirmier', 'kine', 'psy'];   // MODIFIE (0.9.9, demande d'Eric du 16/12/2026) : + l'infirmière ; prise de rendez-vous à l'enrôlement, chez l'infirmière et chez le médecin ; MODIFIE 1.0 : + kinésithérapeute, psychologue
  var LECTEURS = ['dg', 'admin'];   // consultation sans les noms des patients
  var JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
  var PLAN_DEFAUT = {jours:[1, 2, 3, 4, 5], debut:'08:00', fin:'16:00', pas:20};
  var ST = {date:'', med:'', vue:'planning', attente:null};

  /* ---------------------------------------------------------------- outils */
  function L(){ if(!S) return []; if(!Array.isArray(S.rdv)) S.rdv = []; return S.rdv; }
  function R(id){ return L().find(function(x){ return x.id === id; }); }
  function role(){ return USER ? USER.role : ''; }
  function estPreneur(){ return PRENEURS.indexOf(role()) > -1; }
  function estLecteur(){ return LECTEURS.indexOf(role()) > -1; }
  var PRATICIENS = ['medecin', 'kine', 'psy'];   // AJOUTE 1.0 (kiné / psy, 20/12/2026) : le kinésithérapeute et le psychologue ont leur planning, comme le médecin
  function estMedecin(){ return PRATICIENS.indexOf(role()) > -1; }   // MODIFIE 1.0 (avant : role() === 'medecin') : un praticien ne gère que son planning
  function peutGerer(r){ return estPreneur() && (!estMedecin() || (r ? r.med : ST.med) === USER.login); }   // SÉCURITÉ : le médecin ne gère que son planning
  function voitNoms(){ return estPreneur(); }   // SÉCURITÉ : pas de noms pour la direction
  function medecins(){ return (S.comptes || []).filter(function(c){ return PRATICIENS.indexOf(c.role) > -1 && c.actif !== false; }); }   // MODIFIE 1.0 (avant : c.role === 'medecin') : + kinésithérapeutes et psychologues
  function specDe(c){ return c.spec || (c.role === 'kine' ? 'Kinésithérapie' : c.role === 'psy' ? 'Psychologie' : 'Médecine générale'); }   // AJOUTE 1.0 (kiné / psy) : intitulé du planning
  function compte(login){ return (S.comptes || []).find(function(c){ return c.login === login; }); }
  function uid(){ return 'rv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  function auj(){ return I.jourDe(Date.now()); }
  function dateFr(j){ var p = String(j || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function jourSem(j){ return new Date(j + 'T12:00:00').getDay(); }
  function decaler(j, n){ var d = new Date(j + 'T12:00:00'); d.setDate(d.getDate() + n); return I.jourDe(d.getTime()); }
  function minutes(h){ var m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? +m[1] * 60 + +m[2] : -1; }
  function hhmm(m){ return p2(Math.floor(m / 60)) + ':' + p2(m % 60); }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:'Rendez-vous : ' + t + ', par ' + (USER ? USER.nom : '')}); if(S.journal.length > 400) S.journal.length = 400; }
  function msg(logins, txt){ logins = (logins || []).filter(function(l){ return l && USER && l !== USER.login; }); if(logins.length && window.VG && VG.envoyerAuto) try{ VG.envoyerAuto(logins, txt, 'info'); }catch(e){} }
  function val(id){ var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }

  /* ---------------------------------------------------------------- 1. plannings et créneaux */
  function plan(login){ var P = (S.settings && S.settings.rdvPlan) || {}, x = P[login] || {}; return {jours:Array.isArray(x.jours) ? x.jours : PLAN_DEFAUT.jours, debut:x.debut || PLAN_DEFAUT.debut, fin:x.fin || PLAN_DEFAUT.fin, pas:+x.pas || PLAN_DEFAUT.pas}; }
  function creneaux(login, j){
    var p = plan(login); if(p.jours.indexOf(jourSem(j)) < 0) return [];
    var a = minutes(p.debut), b = minutes(p.fin), out = []; if(a < 0 || b <= a) return out;
    for(var m = a; m + p.pas <= b; m += p.pas) out.push(hhmm(m));
    return out;
  }
  RV.plan = plan; RV.creneaux = creneaux;
  function duJour(login, j){ return L().filter(function(r){ return r.med === login && r.date === j && r.etat !== 'annule'; }); }
  function libre(login, j, h){ return !L().some(function(r){ return r.med === login && r.date === j && r.heure === h && r.etat !== 'annule'; }); }
  RV.libre = libre;
  RV.planning = function(login){
    login = login || ST.med; if(!peutGerer({med:login}) && !(USER && USER.role === 'admin')) return toast('Vous ne pouvez pas modifier ce planning.');   // SÉCURITÉ
    var c = compte(login), p = plan(login); if(!c) return;
    modal('Planning de ' + esc(c.nom), '<div class="tk-f"><label>Jours de consultation</label><div class="row" style="gap:10px;flex-wrap:wrap">' + [1, 2, 3, 4, 5, 6, 0].map(function(d){ return '<label style="font-weight:400;display:inline-flex;gap:4px;align-items:center"><input type="checkbox" class="rv_j" value="' + d + '"' + (p.jours.indexOf(d) > -1 ? ' checked' : '') + '> ' + JOURS[d] + '</label>'; }).join('') + '</div>' +
      '<div class="row" style="gap:10px;margin-top:8px"><label style="flex:1">Début<input id="rv_deb" type="time" value="' + p.debut + '"></label><label style="flex:1">Fin<input id="rv_fin" type="time" value="' + p.fin + '"></label><label style="flex:1">Durée d\'un rendez-vous<select id="rv_pas">' + [10, 15, 20, 30, 45, 60].map(function(n){ return '<option value="' + n + '"' + (n === p.pas ? ' selected' : '') + '>' + n + ' min</option>'; }).join('') + '</select></label></div><div id="rv_perr" class="ca-du" style="font-size:13px;margin-top:6px"></div></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RV.planningOk(\'' + esc(login) + '\')">Enregistrer le planning</button>');
  };
  RV.planningOk = function(login, o){
    if(!peutGerer({med:login}) && !(USER && USER.role === 'admin')) return false;   // SÉCURITÉ
    o = o || {jours:Array.prototype.filter.call(document.querySelectorAll('.rv_j'), function(e){ return e.checked; }).map(function(e){ return +e.value; }), debut:val('rv_deb'), fin:val('rv_fin'), pas:+val('rv_pas')};
    var er = document.getElementById('rv_perr');
    if(!o.jours.length || minutes(o.debut) < 0 || minutes(o.fin) <= minutes(o.debut) || !(o.pas >= 5)){ if(er) er.textContent = 'Choisissez au moins un jour et une heure de fin après l\'heure de début.'; return false; }
    S.settings = S.settings || {}; S.settings.rdvPlan = S.settings.rdvPlan || {};
    S.settings.rdvPlan[login] = {jours:o.jours, debut:o.debut, fin:o.fin, pas:o.pas};
    journal('planning de ' + ((compte(login) || {}).nom || login) + ' : ' + o.jours.map(function(d){ return JOURS[d]; }).join(' ') + ' ' + o.debut + '-' + o.fin + ', ' + o.pas + ' min');
    save(); closeM(); toast('Planning enregistré.'); if(VIEW === 'rdv') render();
    return true;
  };

  /* ---------------------------------------------------------------- 2. prise de rendez-vous */
  function nomPatient(r){
    if(!voitNoms()) return r.did ? EN.idLisible(r.did) : 'Nouveau patient';   // SÉCURITÉ
    if(r.did){ var d = EN.D()[r.did]; return d ? EN.nomComplet(d) + ' · ' + EN.idLisible(r.did) : EN.idLisible(r.did); }
    return ((r.nouv.nom || '').toUpperCase() + ' ' + (r.nouv.prenom || '')).trim() + ' (nouveau patient)';
  }
  RV.nouveau = function(med, j, h){
    if(!peutGerer({med:med})) return toast('Vous ne pouvez pas prendre de rendez-vous dans ce planning.');   // SÉCURITÉ
    var c = compte(med); if(!c) return;
    modal('Rendez-vous avec ' + esc(c.nom), '<p class="mute" style="margin-top:0">' + JOURS[jourSem(j)] + ' ' + dateFr(j) + ' à <b>' + esc(h) + '</b> · ' + esc(specDe(c)) + '</p><div class="tk-f">' +   // MODIFIE 1.0 : specDe(c) (avant : c.spec || 'Médecine générale')
      '<label>Patient déjà connu : identifiant, nom, téléphone ou n° CNAMGS<input id="rv_q" autocomplete="off" oninput="RV.chercher()" placeholder="Ex. : NDONG ou 077…"></label><div id="rv_rs" style="margin-top:6px"></div>' +
      '<div class="mute" style="font-size:12px;margin-top:8px">Nouveau patient (sa fiche sera faite à son arrivée) :</div>' +
      '<div class="row" style="gap:8px"><label style="flex:1">Nom<input id="rv_nom" maxlength="60"></label><label style="flex:1">Prénom<input id="rv_prenom" maxlength="60"></label><label style="flex:1">Téléphone<input id="rv_tel" maxlength="20" inputmode="tel"></label></div>' +
      '<label>Motif (facultatif)<input id="rv_motif" maxlength="120" placeholder="Ex. : contrôle tension, suite de traitement"></label><div id="rv_err" class="ca-du" style="font-size:13px;margin-top:6px"></div></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RV.creer(null,\'' + esc(med) + '\',\'' + esc(j) + '\',\'' + esc(h) + '\')">Enregistrer le rendez-vous</button>');
  };
  RV.chercher = function(){
    var z = document.getElementById('rv_rs'), q = val('rv_q').toLowerCase(); if(!z) return;
    if(q.length < 2) return z.innerHTML = '';
    var n = EN.normId(q), t = q.replace(/\D/g, ''), D = EN.D();
    var res = Object.keys(D).map(function(k){ return D[k]; }).filter(function(d){ return (n.length >= 4 && d.id.indexOf(n) > -1) || (t.length >= 4 && ((d.tel || '').replace(/\D/g, '').indexOf(t) > -1 || (d.cnamgs || '').replace(/\D/g, '').indexOf(t) > -1)) || EN.nomComplet(d).toLowerCase().indexOf(q) > -1; }).slice(0, 8);
    z.innerHTML = res.length ? res.map(function(d){ return '<label style="display:flex;gap:6px;align-items:center;font-weight:400;font-size:13px"><input type="radio" name="rv_did" value="' + esc(d.id) + '"> ' + esc(EN.nomComplet(d)) + ' · ' + esc(EN.idLisible(d.id)) + (d.tel ? ' · ' + esc(d.tel) : '') + '</label>'; }).join('') : '<span class="mute" style="font-size:12px">Aucun patient connu : remplissez « Nouveau patient ».</span>';
  };
  RV.creer = function(o, med, j, h){
    if(!USER) return null;
    if(!o){ var sel = document.querySelector('input[name="rv_did"]:checked'); o = {med:med, date:j, heure:h, did:sel ? sel.value : '', nom:val('rv_nom'), prenom:val('rv_prenom'), tel:val('rv_tel'), motif:val('rv_motif')}; }
    var er = document.getElementById('rv_err'), err = function(t){ if(er) er.textContent = t; else toast(t); return null; };
    if(!peutGerer({med:o.med})) return err('Vous ne pouvez pas prendre de rendez-vous dans ce planning.');   // SÉCURITÉ
    var c = compte(o.med); if(!c || c.role !== 'medecin') return err('Médecin inconnu.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(o.date || '') || o.date < auj()) return err('Date passée : choisissez un autre jour.');
    if(creneaux(o.med, o.date).indexOf(o.heure) < 0) return err('Ce créneau n\'est pas dans le planning du médecin.');
    if(!libre(o.med, o.date, o.heure)) return err('Ce créneau est déjà pris.');
    if(o.did && !EN.D()[o.did]) return err('Dossier introuvable.');
    if(!o.did && (String(o.nom || '').trim().length < 2 || String(o.prenom || '').trim().length < 1)) return err('Choisissez un patient connu, ou indiquez le nom et le prénom du nouveau patient.');
    var r = {id:uid(), med:c.login, medNom:c.nom, spec:specDe(c), date:o.date, heure:o.heure, did:o.did || '', nouv:o.did ? null : {nom:String(o.nom).trim().toUpperCase().slice(0, 60), prenom:String(o.prenom).trim().slice(0, 60), tel:String(o.tel || '').trim().slice(0, 20)},   // MODIFIE 1.0 : specDe(c) (avant : c.spec || 'Médecine générale')
      motif:String(o.motif || '').trim().slice(0, 120), etat:'prevu', par:USER.nom, parLogin:USER.login, cree:Date.now()};
    L().push(r); if(S.rdv.length > 5000) S.rdv.splice(0, S.rdv.length - 5000);
    journal('pris le ' + dateFr(r.date) + ' à ' + r.heure + ' avec ' + c.nom + ' pour ' + (r.did ? EN.idLisible(r.did) : 'un nouveau patient'));
    save(); closeM();
    msg([c.login], 'Nouveau rendez-vous le ' + dateFr(r.date) + ' à ' + r.heure + (r.motif ? ' (' + r.motif + ')' : '') + ', pris par ' + USER.nom + '. Page « Rendez-vous ».');
    toast('Rendez-vous enregistré : ' + dateFr(r.date) + ' à ' + r.heure + '.');
    if(VIEW === 'rdv') render();
    return r;
  };

  /* AJOUTE (0.9.9) : RENDEZ-VOUS DONNÉ DEPUIS LE DOSSIER DU PATIENT (médecin, infirmière, enrôlement) :
     le patient est déjà choisi ; on choisit le médecin (le médecin : lui-même), le jour et un créneau libre. */
  function libres(med, j){ return creneaux(med, j).filter(function(h){ return libre(med, j, h); }); }   // AJOUTE (0.9.9)
  RV.libres = libres;   // AJOUTE (0.9.9)
  RV.pour = function(did, med){   // AJOUTE (0.9.9)
    var d = EN.D()[did]; if(!d) return;   // AJOUTE
    if(!estPreneur()) return toast('Vous ne pouvez pas prendre de rendez-vous.');   // AJOUTE ; SÉCURITÉ
    var V = (d.venues || []).slice().sort(function(a, b){ return (b.debut || 0) - (a.debut || 0); });   // AJOUTE
    var M = estMedecin() ? medecins().filter(function(c){ return c.login === USER.login; }) : medecins();   // AJOUTE ; SÉCURITÉ : le médecin dans son planning seulement
    med = estMedecin() ? USER.login : (med || (V[0] && V[0].med) || (M[0] && M[0].login) || '');   // AJOUTE
    var j = decaler(auj(), 1);   // AJOUTE : demain par défaut
    modal('Donner un rendez-vous à ' + esc(EN.nomComplet(d)), '<p class="mute" style="margin-top:0">' + esc(EN.idLisible(did)) + (d.tel ? ' · ' + esc(d.tel) : '') + '</p><div class="tk-f">' +   // AJOUTE
      '<label>Médecin<select id="rv_pmed" onchange="RV.pourMaj()">' + M.map(function(c){ return '<option value="' + esc(c.login) + '"' + (c.login === med ? ' selected' : '') + '>' + esc(c.nom) + ' · ' + esc(specDe(c)) + '</option>'; }).join('') + '</select></label>' +   // AJOUTE ; MODIFIE 1.0 : specDe(c) (avant : c.spec || 'Médecine générale')
      '<div class="row" style="gap:8px"><label style="flex:1">Jour<input type="date" id="rv_pj" value="' + j + '" min="' + auj() + '" onchange="RV.pourMaj()"></label><label style="flex:1">Heure<select id="rv_ph"></select></label></div>' +   // AJOUTE
      '<label>Motif (facultatif)<input id="rv_pmotif" maxlength="120" placeholder="Ex. : contrôle après traitement, résultats d\'examen"></label><div id="rv_err" class="ca-du" style="font-size:13px;margin-top:6px"></div></div>',   // AJOUTE
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="RV.pourOk(\'' + esc(did) + '\')">Enregistrer le rendez-vous</button>');   // AJOUTE
    RV.pourMaj();   // AJOUTE
  };
  RV.pourMaj = function(){   // AJOUTE (0.9.9) : créneaux libres du médecin ce jour-là
    var s = document.getElementById('rv_ph'), med = val('rv_pmed'), j = val('rv_pj'); if(!s) return;   // AJOUTE
    var H = /^\d{4}-\d{2}-\d{2}$/.test(j) ? libres(med, j) : [];   // AJOUTE
    s.innerHTML = H.length ? H.map(function(h){ return '<option>' + h + '</option>'; }).join('') : '<option value="">Aucun créneau libre ce jour</option>';   // AJOUTE
  };
  RV.pourOk = function(did, o){   // AJOUTE (0.9.9)
    o = o || {med:val('rv_pmed'), date:val('rv_pj'), heure:val('rv_ph'), motif:val('rv_pmotif')};   // AJOUTE
    if(!o.heure){ var e = document.getElementById('rv_err'); if(e) e.textContent = 'Choisissez un jour avec un créneau libre.'; return null; }   // AJOUTE
    return RV.creer({med:o.med, date:o.date, heure:o.heure, did:did, motif:o.motif || ''});   // AJOUTE : mêmes contrôles que la page Rendez-vous
  };

  /* ---------------------------------------------------------------- 3. le jour du rendez-vous */
  RV.arrivee = async function(id){
    var r = R(id); if(!r || r.etat !== 'prevu') return;
    if(!EN.estEnrolement()) return toast('L\'arrivée du patient est enregistrée par le bureau d\'enrôlement.');   // SÉCURITÉ : la fiche et la venue sont faites à l'enrôlement
    if(r.date !== auj()) return toast('Ce rendez-vous n\'est pas pour aujourd\'hui.');
    if(r.did){
      var p = await EN.venueAvec(r.did, r.med); if(!p) return;
      marquerArrive(r, r.did, p);
      return;
    }
    ST.attente = r.id;   // nouveau patient : fiche pré-remplie, le rendez-vous est rattaché au dossier créé
    EN.fiche(null, {nom:r.nouv.nom, prenom:r.nouv.prenom, tel:r.nouv.tel});
    var c = compte(r.med), t = document.getElementById('en_type'), m = document.getElementById('en_med');
    if(c && t){ t.value = c.grade || 'Généraliste'; EN.majMedecins(); }
    if(m){ m.value = r.med; EN.majCout(); }
  };
  function marquerArrive(r, did, p){
    r.etat = 'arrive'; r.did = did; r.tArr = Date.now(); r.arrPar = USER.nom; r.num = p ? p.num : '';
    journal('arrivée du patient ' + EN.idLisible(did) + ' (rendez-vous de ' + r.heure + ' avec ' + r.medNom + ')');
    save();
    msg([r.med], 'Votre patient du rendez-vous de ' + r.heure + ' est arrivé (' + EN.idLisible(did) + (p ? ', n° ' + p.num : '') + ') ; il passe à la caisse puis vient vers vous.');
  }
  var enr0 = EN.enregistrer;
  EN.enregistrer = async function(pid){   // nouveau patient d'un rendez-vous : le dossier créé est rattaché au rendez-vous
    var rid = ST.attente, avant = Object.keys(EN.D());
    await enr0.apply(this, arguments);
    if(!rid) return;
    var nv = Object.keys(EN.D()).filter(function(k){ return avant.indexOf(k) < 0; });
    var r = R(rid);
    if(nv.length === 1 && r && r.etat === 'prevu'){ ST.attente = null; marquerArrive(r, nv[0], EN.ppDuDossier(nv[0])); }
  };
  RV.absent = function(id){
    var r = R(id); if(!r || r.etat !== 'prevu' || !peutGerer(r)) return;   // SÉCURITÉ
    if(r.date > auj()) return toast('Le rendez-vous n\'a pas encore eu lieu.');
    r.etat = 'absent'; r.tAbs = Date.now(); r.absPar = USER.nom;
    journal('patient absent au rendez-vous du ' + dateFr(r.date) + ' à ' + r.heure + ' (' + r.medNom + ')'); save(); if(VIEW === 'rdv') render();
  };
  RV.annuler = function(id, motif){
    var r = R(id); if(!r || r.etat !== 'prevu' || !peutGerer(r)) return;   // SÉCURITÉ
    if(motif === undefined){
      if(!document.getElementById('rv_amotif')) return modal('Annuler le rendez-vous', '<p style="margin-top:0">' + dateFr(r.date) + ' à <b>' + esc(r.heure) + '</b> avec ' + esc(r.medNom) + '</p><div class="tk-f"><label>Motif (obligatoire)<input id="rv_amotif" maxlength="200" placeholder="Ex. : demande du patient, médecin absent"></label></div>',
        '<button class="btn" onclick="closeM()">Retour</button><button class="btn dan" onclick="RV.annuler(\'' + r.id + '\')">Annuler le rendez-vous</button>');
      motif = val('rv_amotif');
    }
    motif = String(motif).trim(); if(motif.length < 3) return toast('Indiquez le motif de l\'annulation.');
    closeM();
    r.etat = 'annule'; r.tAnn = Date.now(); r.annPar = USER.nom; r.annMotif = motif.slice(0, 200);
    journal('annulé : ' + dateFr(r.date) + ' à ' + r.heure + ' avec ' + r.medNom + ' (' + r.annMotif + ')'); save();
    msg([r.med], 'Rendez-vous annulé : ' + dateFr(r.date) + ' à ' + r.heure + ' (' + r.annMotif + ').');
    if(VIEW === 'rdv') render();
  };

  /* ---------------------------------------------------------------- page « Rendez-vous » */
  var css = document.createElement('style');
  css.textContent = '.rv-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.rv-l{display:grid;grid-template-columns:70px 1fr auto;gap:8px;align-items:center;border:1px solid #dfe7ee;border-radius:10px;padding:8px 10px;margin-bottom:6px;background:#fff}' +
    '.rv-l.lib{background:#f7fafc;border-style:dashed}.rv-h{font:700 15px ui-monospace,Menlo,monospace}.rv-e{display:inline-block;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:600;color:#fff;margin-left:4px}' +
    '.rv-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:0 0 12px}.rv-k div{background:#fff;border:1px solid #dfe7ee;border-radius:10px;padding:8px 10px}.rv-k b{display:block;font-size:20px}.rv-k span{font-size:12px;color:#5b6b7a}';
  document.head.appendChild(css);
  var ETATS = {prevu:['Prévu', '#1f6fb2'], arrive:['Arrivé', '#1f9d55'], absent:['Absent', '#b42318'], annule:['Annulé', '#9aa5b1']};
  function etat(r){ var e = ETATS[r.etat] || ETATS.prevu; return '<span class="rv-e" style="background:' + e[1] + '">' + e[0] + '</span>'; }
  function actions(r){
    var a = '';
    if(r.etat === 'prevu' && r.date === auj() && EN.estEnrolement()) a += '<button class="btn sm pri" onclick="RV.arrivee(\'' + r.id + '\')">Arrivé</button> ';
    if(r.etat === 'prevu' && peutGerer(r) && r.date <= auj()) a += '<button class="btn sm" onclick="RV.absent(\'' + r.id + '\')">Absent</button> ';
    if(r.etat === 'prevu' && peutGerer(r)) a += '<button class="btn sm dan" onclick="RV.annuler(\'' + r.id + '\')">Annuler</button>';
    return a;
  }
  function ligneRdv(r, avecMed){
    return '<div class="rv-l"><div class="rv-h">' + esc(r.heure) + '</div><div><b>' + esc(nomPatient(r)) + '</b>' + etat(r) + '<br><small class="mute">' + (avecMed ? esc(r.medNom) + ' · ' : '') + (r.motif ? esc(r.motif) + ' · ' : '') + 'pris par ' + esc(r.par) + (r.etat === 'annule' && r.annMotif ? ' · annulé : ' + esc(r.annMotif) : '') + (r.etat === 'arrive' ? ' · arrivé à ' + I.heure(r.tArr) : '') + '</small></div><div>' + actions(r) + '</div></div>';
  }
  function kpis(Lj){
    var n = function(e){ return Lj.filter(function(r){ return r.etat === e; }).length; };
    return '<div class="rv-k"><div><span>Rendez-vous</span><b>' + Lj.filter(function(r){ return r.etat !== 'annule'; }).length + '</b></div><div><span>Prévus</span><b>' + n('prevu') + '</b></div><div><span>Arrivés</span><b>' + n('arrive') + '</b></div><div><span>Absents</span><b>' + n('absent') + '</b></div><div><span>Annulés</span><b>' + n('annule') + '</b></div></div>';
  }
  function vRdv(){
    var M = medecins();
    if(estMedecin()) ST.med = USER.login;   // SÉCURITÉ : le médecin voit son planning
    else if(!ST.med || !M.some(function(c){ return c.login === ST.med; })) ST.med = (M[0] || {}).login || '';
    if(!ST.date) ST.date = auj();
    var j = ST.date, z = $('#view');
    var barre = '<div class="rv-bar"><button class="btn sm' + (ST.vue === 'planning' ? ' pri' : '') + '" onclick="RV.vue(\'planning\')">Planning d\'un médecin</button>' + (estMedecin() ? '' : '<button class="btn sm' + (ST.vue === 'jour' ? ' pri' : '') + '" onclick="RV.vue(\'jour\')">Tous les rendez-vous du jour</button>') +
      '<span style="flex:1"></span><button class="btn sm" onclick="RV.jour(-1)" aria-label="Jour précédent">◀</button><input type="date" id="rv_date" value="' + j + '" onchange="RV.aller(this.value)"><button class="btn sm" onclick="RV.jour(1)" aria-label="Jour suivant">▶</button><button class="btn sm" onclick="RV.aller(\'' + auj() + '\')">Aujourd\'hui</button></div>';
    if(ST.vue === 'jour' && !estMedecin()){
      var Lj = L().filter(function(r){ return r.date === j; }).sort(function(a, b){ return a.heure < b.heure ? -1 : a.heure > b.heure ? 1 : 0; });
      z.innerHTML = barre + '<h2 style="font-size:16px">' + JOURS[jourSem(j)] + ' ' + dateFr(j) + ' · tous les médecins</h2>' + kpis(Lj) + (Lj.length ? Lj.map(function(r){ return ligneRdv(r, true); }).join('') : '<div class="card"><p class="mute" style="margin:0">Aucun rendez-vous ce jour.</p></div>');
      return;
    }
    var c = compte(ST.med);
    if(!c){ z.innerHTML = barre + '<div class="card"><p class="mute" style="margin:0">Aucun médecin : créez les comptes des médecins (page Comptes).</p></div>'; return; }
    var cr = creneaux(c.login, j), Ld = L().filter(function(r){ return r.med === c.login && r.date === j; }), p = plan(c.login);
    var lignes = cr.map(function(h){
      var x = Ld.filter(function(r){ return r.heure === h; }), actif = x.find(function(r){ return r.etat !== 'annule'; });
      if(actif) return ligneRdv(actif, false);
      return '<div class="rv-l lib"><div class="rv-h">' + h + '</div><div class="mute">Libre</div><div>' + (peutGerer({med:c.login}) && j >= auj() ? '<button class="btn sm" onclick="RV.nouveau(\'' + esc(c.login) + '\',\'' + j + '\',\'' + h + '\')">Prendre rendez-vous</button>' : '') + '</div></div>';
    }).join('');
    var hors = Ld.filter(function(r){ return cr.indexOf(r.heure) < 0 || r.etat === 'annule'; });
    z.innerHTML = barre +
      '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">' + (estMedecin() ? '<b>' + esc(c.nom) + '</b>' : '<select id="rv_med" onchange="RV.medecin(this.value)">' + M.map(function(x){ return '<option value="' + esc(x.login) + '"' + (x.login === c.login ? ' selected' : '') + '>' + esc(x.nom) + ' · ' + esc(x.spec || 'Médecine générale') + '</option>'; }).join('') + '</select>') +
      '<span class="mute" style="font-size:13px">Planning : ' + p.jours.map(function(d){ return JOURS[d]; }).join(' ') + ' · ' + p.debut + '-' + p.fin + ' · ' + p.pas + ' min</span>' + (peutGerer({med:c.login}) || (USER && USER.role === 'admin') ? '<button class="btn sm" onclick="RV.planning(\'' + esc(c.login) + '\')">Modifier le planning</button>' : '') + '</div>' +
      '<h2 style="font-size:16px">' + JOURS[jourSem(j)] + ' ' + dateFr(j) + '</h2>' + kpis(Ld) +
      (cr.length ? lignes : '<div class="card"><p class="mute" style="margin:0">Pas de consultation ce jour dans le planning de ce médecin.</p></div>') +
      (hors.length ? '<h3 style="font-size:14px;margin-top:12px">Annulés et hors planning</h3>' + hors.map(function(r){ return ligneRdv(r, false); }).join('') : '');
  }
  RV.vue = function(v){ ST.vue = v; render(); };
  RV.aller = function(j){ if(/^\d{4}-\d{2}-\d{2}$/.test(j || '')){ ST.date = j; render(); } };
  RV.jour = function(n){ ST.date = decaler(ST.date || auj(), n); render(); };
  RV.medecin = function(l){ ST.med = l; render(); };
  RV.duJour = function(login, j){ return duJour(login, j || auj()); };

  /* ---------------------------------------------------------------- menu « Rendez-vous » */
  MENU.push(['rdv', 'Rendez-vous']);
  ICON.rdv = '<path d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zm-2 7h14v11H5zm2 2v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm-8 4v2h2v-2zm4 0v2h2v-2z"/>';
  function ajouterMenu(){
    PRENEURS.concat(LECTEURS).forEach(function(r){
      var m = ROLES[r] && ROLES[r].menu; if(!m || m.indexOf('rdv') > -1) return;
      var i = m.indexOf('msg'); m.splice(i > -1 ? i + 1 : m.length, 0, 'rdv');   // juste après la messagerie : la page d'arrivée ne change pas
    });
  }
  ajouterMenu();
  var render0 = window.render;
  window.render = function(){
    if(USER && ROLES[USER.role] && (PRENEURS.indexOf(USER.role) > -1 || LECTEURS.indexOf(USER.role) > -1) && ROLES[USER.role].menu.indexOf('rdv') < 0) ajouterMenu();   // rôle créé plus tard
    if(USER && VIEW === 'rdv'){
      if(!ROLES[USER.role] || ROLES[USER.role].menu.indexOf('rdv') < 0){ VIEW = ROLES[USER.role] ? ROLES[USER.role].menu[0] : 'dash'; return render0.apply(this, arguments); }   // SÉCURITÉ
      VIEW = 'msg';   // cadre de la page (menu, titre)
      try{ render0.apply(this, arguments); }catch(e){} finally { VIEW = 'rdv'; }
      try{ nav(); }catch(e){}
      var ti = document.getElementById('title'); if(ti && ti.firstChild) ti.firstChild.textContent = 'Rendez-vous';
      try{ vRdv(); }catch(e){ if(window.console) console.error(e); }
      return;
    }
    return render0.apply(this, arguments);
  };
})();
