(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.4 (02/12/2026) – ORGANISATION DES COMPTES ET HEURE RÉELLE
     ERGI SYSTEMS NUMERIC
     1. Heure réelle : l'horloge suit la date et l'heure de l'ordinateur
        (l'heure simulée est supprimée dans patches_094.py).
     3. Tout compte est rattaché à une personne connue de la RH : chaque compte
        VIGIE est lié à une fiche du personnel (DG, DRH et administrateur compris) ;
        l'administrateur choisit la personne dans le fichier du personnel, il ne
        peut plus saisir un nom inconnu.
     4. Création de l'hôpital : chaque compte saisi reçoit sa fiche (nom, service,
        fonction, poste).
     MODIFIE 0.9.8 : les comptes se créent en arborescence (comptes.js) ; SUPPRIME 0.9.8 :
        ancien tableau de l'étape 2, case « Parcours patient complet », choix d'une
        personne dans les anciens formulaires (Administration, Comptes de l'équipe,
        Organisation du parcours).
     Méthode : ajout par-dessus (chargé en dernier), le code d'origine n'est pas modifié.
     ========================================================= */
  var VERSION = '1.1';   // MODIFIE 1.1 SIH (avant : 1.0) ; MODIFIE 1.0 : VIGIE 1 (avant : 0.9.9)

  /* ---------------------------------------------------------------- utilitaires */
  function norm(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); }
  function sv(nom){
    // service retrouvé par son nom (nom exact, puis nom approchant : « Pharmacie » = « Pharmacie hospitalière »)
    var k = norm(nom); if(!k || !S || !S.services) return null;
    return S.services.find(function(s){ return norm(s.nom) === k; }) ||
           S.services.find(function(s){ var n = norm(s.nom); return n.indexOf(k) > -1 || k.indexOf(n) > -1; }) || null;
  }
  function svOuCree(nom){
    var s = sv(nom); if(s || !nom) return s;
    var pole = ((typeof SERVICES !== 'undefined' ? SERVICES : []).find(function(p){ return p[1].indexOf(nom) > -1; }) || [])[0] || 'Pôle Administration et support';
    s = {id:'s' + uid(), nom:nom, pole:pole}; S.services.push(s); return s;
  }
  function occupe(){
    if(document.getElementById('modal')) return true;
    if(typeof FLUX !== 'undefined' && FLUX) return true;
    var a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest && a.closest('#app'));
  }

  /* =========================================================
     1. HEURE RÉELLE
     ========================================================= */
  function majHeure(){
    var m = heureReelle(), el = document.getElementById('clk');
    if(m !== T){
      T = m;
      // le tableau de bord se met à jour à chaque minute (présents, retards, heures sup)
      if(USER && ['dash', 'svc', 'svcd', 'plan'].indexOf(VIEW) > -1 && !occupe()){ try{ render(); }catch(e){} }
    }
    if(el && el.textContent !== hm(T)) el.textContent = hm(T);
    var c = document.querySelector('.clock');
    if(c) c.title = "Heure réelle de l'ordinateur : " + new Date().toLocaleString('fr-FR', {weekday:'long', day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit'});
  }
  setInterval(majHeure, 5000);
  try{ majHeure(); }catch(e){}

  /* =========================================================
     3. COMPTE = PERSONNE DU FICHIER DU PERSONNEL
     ========================================================= */
  // poste (responsabilité hiérarchique) donné par le rôle du compte
  var POSTE_ROLE = {dg:'Directeur général', drh:'Directeur des ressources humaines', admin:'Administrateur du logiciel', chef:'Chef de service', major:'Major (surveillant de service)'};
  // service (lieu de travail) par défaut d'un rôle
  function serviceDuRole(c){
    var r = c.role;
    if(r === 'dg') return 'Direction générale';
    if(r === 'drh') return 'Ressources humaines';
    if(r === 'admin') return 'Informatique';
    if(r === 'accueil') return 'Accueil';
    if(r === 'admission') return 'Admissions';
    if(r === 'medecin') return 'Consultations externes';
    if(r === 'secretaire') return 'Secrétariat médical';
    if(r === 'examen') return c.ex === 'img' ? 'Imagerie médicale / Radiologie' : 'Laboratoire';
    if(r === 'hospit') return 'Hospitalisation';
    if(r === 'pharma') return 'Pharmacie';
    if(r === 'kine') return 'Kinésithérapie / Rééducation';   // AJOUTE 1.0 (kiné / psy, 20/12/2026)
    if(r === 'psy') return 'Psychologie';   // AJOUTE 1.0 (kiné / psy, 20/12/2026)
    return c.svc || '';
  }
  // fonction (métier) proposée pour un chef de service selon son service
  var FN_CHEF = {urgences:'Médecin urgentiste', pediatrie:'Pédiatre', cardiologie:'Cardiologue', pneumologie:'Pneumologue', neurologie:'Neurologue',
    nephrologie:'Néphrologue', dermatologie:'Dermatologue', infectiologie:'Infectiologue', hematologie:'Hématologue', oncologie:'Oncologue', geriatrie:'Gériatre',
    neonatologie:'Néonatologue', psychiatrie:'Psychiatre', ophtalmologie:'Ophtalmologue', orl:'ORL', medecineinterne:'Interniste', chirurgiegenerale:'Chirurgien généraliste / viscéral',
    urologie:'Urologue', neurochirurgie:'Neurochirurgien', anesthesie:'Anesthésiste-réanimateur', laboratoire:'Biologiste médical', pharmacie:'Pharmacien'};
  function fonctionDuRole(c){
    var r = c.role, s = norm(c.svc || '');
    if(r === 'dg') return 'Directeur général';
    if(r === 'drh') return 'Directeur des ressources humaines';
    if(r === 'admin') return 'Informaticien';
    if(r === 'chef'){
      var k = Object.keys(FN_CHEF).find(function(x){ return s.indexOf(x) === 0; });
      if(k) return FN_CHEF[k];
      if(/gynecolog|maternite/.test(s)) return 'Gynécologue-obstétricien';
      if(/reanimation/.test(s)) return 'Anesthésiste-réanimateur';
      if(/imagerie|radiolog/.test(s)) return 'Radiologue';
      if(/orthoped|traumato/.test(s)) return 'Orthopédiste-traumatologue';
      if(/stomato|dentaire/.test(s)) return 'Chirurgien-dentiste';
      if(/gastro/.test(s)) return 'Gastro-entérologue';
      if(/endocrino/.test(s)) return 'Endocrinologue-diabétologue';
      return 'Médecin généraliste';
    }
    if(r === 'major') return /maternite|gynecolog/.test(s) ? 'Sage-femme' : "Infirmier diplômé d'État";
    if(r === 'accueil') return "Agent d'accueil";
    if(r === 'admission') return "Agent d'admission";
    if(r === 'medecin') return 'Médecin généraliste';
    if(r === 'secretaire') return 'Secrétaire médicale';
    if(r === 'examen') return c.ex === 'img' ? 'Manipulateur en imagerie médicale' : 'Technicien de laboratoire';
    if(r === 'hospit') return "Infirmier diplômé d'État";
    if(r === 'pharma') return 'Pharmacien';
    if(r === 'kine') return 'Masseur-kinésithérapeute';   // AJOUTE 1.0 (kiné / psy, 20/12/2026)
    if(r === 'psy') return 'Psychologue clinicien';   // AJOUTE 1.0 (kiné / psy, 20/12/2026)
    return "Agent d'accueil";
  }
  // nom affiché du compte, avec le titre : Dr (médecins, chirurgiens), sinon Mme / M. selon le sexe de la fiche
  function nomComplet(p){
    var m = METIER[p.fonction], titre = m && (m.g === 'Médecins' || m.g === 'Chirurgiens') ? 'Dr ' : p.sexe === 'F' ? 'Mme ' : p.sexe === 'H' ? 'M. ' : '';
    return titre + (p.prenom ? p.prenom + ' ' : '') + p.nom;
  }

  /* SUPPRIME 0.9.8 : PID_CHOISI (personne choisie dans les anciens formulaires) : la page Comptes donne directement c.pid */
  /* Données saisies dans l'assistant de création de l'hôpital (fonction, service, poste du parcours) */
  var CREATION = null;
  function infoCreation(c){
    if(!CREATION) return null;
    var x = CREATION.find(function(e){ return !e.pris && e.role === c.role && String(e.nom).trim() === String(c.nom).trim(); });
    if(x) x.pris = true;
    return x || null;
  }

  /* Nouvelle fiche du personnel pour la personne d'un compte */
  function nouvelleFiche(c, info, idFixe){
    var d = decoupeNom(c.nom);
    if(/^(Mme|Mlle)$/i.test(d.titre) && FEM.indexOf(d.prenom) < 0) FEM.push(d.prenom);
    var svc = svOuCree((info && info.svc) || c.svc || serviceDuRole(c));
    var p = {id:idFixe || 'p' + uid(), matricule:refHopital() + '-' + (5000 + S.personnel.length + 1), nom:d.nom, prenom:d.prenom,
      fonction:(info && info.fn && METIER[info.fn]) ? info.fn : fonctionDuRole(Object.assign({}, c, {svc:svc ? svc.nom : c.svc})),
      poste:POSTE_ROLE[c.role] || 'Agent', statutPro:'Titulaire', equipe:'eqA', serviceId:svc ? svc.id : null, photo:null,
      debutValidite:'', finValidite:'', sexe:/^(Mme|Mlle)$/i.test(d.titre) ? 'F' : /^(M\.|Mr)$/i.test(d.titre) ? 'H' : '', badge:null,
      numInscription:nouvelleInscription(), refHopital:refHopital(), creeAvecCompte:c.login || true};
    p.categorie = categorieDe094(p);
    S.personnel.push(p);
    if(S.histo && !S.histo[p.id]) S.histo[p.id] = {abs:0, nj:0, ret:0, hsup:0};
    return p;
  }

  /* REMPLACE appliquerComptes (v0.5) : avant, seuls les chefs de service et les majors avaient une fiche.
     Maintenant CHAQUE compte est rattaché à une fiche du personnel (c.pid). */
  window.appliquerComptes = function(liste){
    liste.forEach(function(c){
      if(c.role === 'dg') S.settings.directeur = c.nom;
      if(c.role === 'drh') S.settings.drh = c.nom;
      var info = infoCreation(c);
      if(info && info.ex) c.ex = info.ex;
      if(info && info.spec) c.spec = info.spec;
      var p = null;
      if(c.pid) p = S.personnel.find(function(x){ return x.id === c.pid; });
      // SUPPRIME 0.9.8 : if(!p && PID_CHOISI) … (anciens formulaires)
      if(!p && CREATION){ var d = decoupeNom(c.nom); p = S.personnel.find(function(x){ return x.creeAvecCompte && x.nom === d.nom && x.prenom === d.prenom; }); }   // même personne, plusieurs comptes
      if(!p) p = nouvelleFiche(c, info);
      c.pid = p.id;
      // le poste suit la responsabilité donnée par le compte (on ne rétrograde jamais un poste déjà plus élevé)
      if(POSTE_ROLE[c.role] && (!p.poste || p.poste === 'Agent' || p.poste === "Chef d'équipe")) p.poste = POSTE_ROLE[c.role];
      if(c.role === 'chef' || c.role === 'major'){
        var s = sv(c.svc); if(s){ s[c.role] = p.id; if(!p.serviceId) p.serviceId = s.id; }
      }
    });
  };

  /* Comptes existants (hôpitaux créés avant la 0.9.4) : chaque compte reçoit sa fiche.
     Identifiant de fiche fixe (« pc- » + identifiant du compte) : deux ordinateurs qui font
     la mise à niveau en même temps créent la MÊME fiche (pas de doublon après synchronisation). */
  var S_VU = null;
  function miseANiveau(){
    if(!S || S === S_VU) return; S_VU = S;
    var n = 0;
    (S.personnel || []).forEach(function(p){ n += normaliserFiche094(p); });
    if(S.etab && S.etab.nom && S.comptes && S.comptes.length && USER){
      S.comptes.forEach(function(c){
        if(c.pid && S.personnel.some(function(x){ return x.id === c.pid; })) return;
        var p = persDeCompte(Object.assign({}, c, {pid:null}));
        if(!p){ var id = 'pc-' + norm(c.login); p = S.personnel.find(function(x){ return x.id === id; }) || nouvelleFiche(c, null, id); }
        c.pid = p.id; n++;
        if(POSTE_ROLE[c.role] && (!p.poste || p.poste === 'Agent')) p.poste = POSTE_ROLE[c.role];
      });
    }
    if(n){ try{ save(); }catch(e){} }
  }

  /* SUPPRIME 0.9.8 : optionsPersonnes, CHAMPS, decorer, ORG.actualiser, ORG.choisir, avecPersonne,
     enveloppes de VG.ajouter / ajouterCompte / PP.creerCompte et surveillance des formulaires :
     ces anciens formulaires de création n'existent plus. La page Comptes (comptes.js) choisit
     elle-même la personne dans le fichier du personnel. */
  window.ORG = {};   // MODIFIE 0.9.8 : fonctions utiles à comptes.js (voir plus bas)

  // après chaque affichage : mise à niveau des données
  var render0 = window.render;
  window.render = function(){
    try{ miseANiveau(); }catch(e){}
    var r = render0.apply(this, arguments);
    // SUPPRIME 0.9.8 : try{ decorer(); }catch(e){}
    try{ majHeure(); }catch(e){}
    return r;
  };

  /* =========================================================
     4. CRÉATION DE L'HÔPITAL
     SUPPRIME 0.9.8 : PARCOURS (comptes du « Parcours patient complet »), preparer, etape2,
        etape3, ORG.w, ORG.p, ORG.retirer, ORG.ajouter, ORG.parcours et les enveloppes de
        vCreer / wEtape : l'étape 2 présente maintenant les 3 grands comptes (comptes.js).
     ========================================================= */
  // identifiant des comptes créés avec l'hôpital : choisi par comptes.js (login0)
  var identifiant0 = window.identifiant;
  window.identifiant = function(c){
    if(c && c.login0){
      if(c.login0 === 'dr'){ var mots = String(c.nom).replace(/^(dr|pr|docteur|professeur)\.?\s+/i, '').split(/\s+/); return ('dr.' + (norm(mots[mots.length - 1]) || 'medecin')).slice(0, 30); }
      return c.login0;
    }
    return identifiant0.apply(this, arguments);
  };
  var wTerminer0 = window.wTerminer;
  window.wTerminer = function(){
    if(!W) return wTerminer0.apply(this, arguments);
    // MODIFIE 0.9.8 : plus de comptes « Parcours patient complet » ajoutés ici (SUPPRIME : W.parcoursComplet, W.pp)
    CREATION = W.comptes.filter(function(c){ return c.nom.trim(); }).map(function(c){
      return {role:c.role, nom:c.nom.trim(), fn:c.fn, ex:c.ex, spec:c.spec, svc:c.svcFiche || ((c.role === 'dg' || c.role === 'drh') ? serviceDuRole(c) : c.svc)};   // MODIFIE 0.9.8 : svcFiche = service de la fiche quand le compte n'a pas de service (médecin)
    });
    CREATION.push({role:'admin', nom:(W.etab.admin || 'Administrateur').trim(), fn:'Informaticien', svc:'Informatique'});
    try{ return wTerminer0.apply(this, arguments); }
    finally{ CREATION = null; S_VU = null; }
  };
  // AJOUTE 0.9.8 : fonctions partagées avec comptes.js
  ORG.fonctionDuRole = fonctionDuRole; ORG.serviceDuRole = serviceDuRole; ORG.nomComplet = nomComplet; ORG.svOuCree = svOuCree; ORG.nouvelleFiche = nouvelleFiche;

  try{ var f = document.querySelector('.side .foot'); if(f) f.textContent = 'VIGIE · Version ' + VERSION; }catch(e){}
})();
