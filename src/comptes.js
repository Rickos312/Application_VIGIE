(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (12/12/2026) – COMPTES EN ARBORESCENCE
     ERGI SYSTEMS NUMERIC
     1. Trois grands comptes, chacun avec ses sous-comptes :
        Administration (DG, RH, DAF, Autre), Parcours du patient (Bureau
        d'enrôlement, Caisse, Médecin, Major, Infirmier, Labo, Hospitalisation,
        Pharmacie, Ambulancier, Brancardier, Autre), Contrôle hygiène qualité
        (DT, Technicien de surface, Électricien, Plomberie, Informaticien,
        Frigoriste, Autre).
     2. Une seule page Comptes (Paramètres > Gérer les comptes, ou Administration
        > Ouvrir la création des comptes) : elle remplace les anciens formulaires
        (Comptes de l'équipe, Organisation du parcours, Administration), supprimés.
        Seul l'administrateur crée les comptes ; chaque compte est rattaché à une
        personne du fichier du personnel.
     3. Création de l'hôpital : l'étape 2 présente les 3 grands comptes (photos) ;
        un clic ouvre les sous-comptes où l'on saisit les personnes. La liste des
        mots de passe provisoires est rangée par grand compte. Plus de formule ni
        de paiement : on entre directement dans l'hôpital.
     4. Les comptes existants des anciens postes (chef de service, secrétariat
        médical, accueil, admission) se connectent toujours ; on n'en crée plus.
     5. MODIFIE (14/12/2026, demande d'Eric) : pour chaque compte, l'administrateur
        saisit la NOUVELLE personne (civilité, prénom, nom) : sa fiche du personnel est
        créée en même temps (service et fonction du sous-compte). Le choix d'une
        personne dans la liste du Personnel est SUPPRIMÉ. Si une fiche du même prénom
        et du même nom existe déjà (import de la RH, autre compte de la même
        personne), le compte y est rattaché : jamais de fiche en double.
     6. MODIFIE (14/12/2026) : cartes des 3 grands comptes : la photo n'a plus de
        texte par-dessus ; titre, description et sous-comptes sont sous la photo.
     Méthode : module ajouté, chargé en dernier (comme les versions précédentes).
     ========================================================= */
  // SUPPRIME 0.9.9 : var VERSION = '0.9.8';   // AJOUTE 0.9.8
  // SUPPRIME 1.0 : var VERSION = '0.9.9';   // MODIFIE 0.9.9
  // SUPPRIME 1.1 : var VERSION = '1.0';   // MODIFIE 1.0 : VIGIE 1, version affichée en bas du menu
  var VERSION = '1.1';   // MODIFIE 1.1 SIH (20/12/2026) : version 1.1 (avant : 1.0)
  var CPT = window.CPT = {};   // AJOUTE 0.9.8 : fonctions appelées depuis les boutons (et par les tests)

  /* ---------------------------------------------------------------- 1. ARBORESCENCE */
  // Labo : type d'examen -> [salle (labo / img), service de la fiche, fonction, identifiant]
  var LABO = {
    'Prise de sang':['labo', 'Laboratoire', 'Technicien de laboratoire', 'labo.sang'],
    'Radiologie':['img', 'Imagerie médicale / Radiologie', 'Manipulateur en imagerie médicale', 'radiologie'],
    'Scanner':['img', 'Imagerie médicale / Radiologie', 'Manipulateur en imagerie médicale', 'scanner'],
    'IRM':['img', 'Imagerie médicale / Radiologie', 'Manipulateur en imagerie médicale', 'irm']
  };
  var GRADES = ['Professeur', 'Généraliste'];
  var QP_DEFAUT = {Professeur:25000, 'Généraliste':15000};
  /* Chaque sous-compte : k (clé), lib (nom affiché), titre (nom complet), role (rôle VIGIE), svc (service de la fiche),
     fn (fonction de la fiche), login (début de l'identifiant), et ses informations propres :
     unique (un seul compte actif), medecin, labo, svcOblig (service obligatoire), autre (intitulé saisi à la main) */
  var ARBO = [
    {g:'adm', nom:'Administration', img:2, txt:"Direction générale, ressources humaines, finances.", sous:[
      {k:'dg', lib:'DG', titre:'Directeur général', role:'dg', svc:'Direction générale', fn:'Directeur général', login:'dg', unique:true},
      {k:'rh', lib:'RH', titre:'Ressources humaines', role:'drh', svc:'Ressources humaines', fn:'Directeur des ressources humaines', login:'rh'},
      {k:'daf', lib:'DAF', titre:'Directeur administratif et financier', role:'daf', svc:'Comptabilité / Finances', fn:'Directeur administratif et financier', login:'daf'},
      {k:'facturation', lib:'Facturation', titre:'Responsable de facturation', role:'facturation', svc:'Comptabilité / Finances', fn:'Responsable de facturation', login:'facturation'},   // AJOUTE (0.9.9, demande d'Eric du 16/12/2026) : compile les dossiers de facturation que le DAF signe (archives.js)
      {k:'adm_autre', lib:'Autre', titre:'Administration (autre poste)', role:'adm_autre', svc:'Direction générale', fn:'Comptable', login:'adm', autre:true}
    ]},
    {g:'pp', nom:'Parcours du patient', img:5, txt:"Du bureau d'enrôlement à la sortie : caisse, médecins, soins, examens, pharmacie.", sous:[
      {k:'enrolement', lib:"Bureau d'enrôlement", titre:"Bureau d'enrôlement", role:'enrolement', svc:'Accueil', fn:"Agent d'accueil", login:'enrolement'},
      {k:'caisse', lib:'Caisse', titre:'Caisse', role:'caisse', svc:'Caisse / Facturation', fn:'Caissier', login:'caisse'},
      {k:'medecin', lib:'Médecin', titre:'Médecin', role:'medecin', svc:'Consultations externes', fn:'Médecin généraliste', login:'dr', medecin:true},
      {k:'major', lib:'Major', titre:'Major (surveillant de service)', role:'major', svc:'', fn:"Infirmier diplômé d'État", login:'major', svcOblig:true},
      {k:'infirmier', lib:'Infirmier', titre:'Infirmier', role:'infirmier', svc:'', fn:"Infirmier diplômé d'État", login:'infirmier', svcOblig:true},
      {k:'labo', lib:'Labo', titre:'Laboratoire et imagerie', role:'examen', svc:'Laboratoire', fn:'Technicien de laboratoire', login:'labo', labo:true},
      {k:'hospit', lib:'Hospitalisation', titre:'Hospitalisation', role:'hospit', svc:'Hospitalisation', fn:"Infirmier diplômé d'État", login:'hospit'},
      {k:'pharma', lib:'Pharmacie', titre:'Pharmacie', role:'pharma', svc:'Pharmacie', fn:'Pharmacien', login:'pharmacie'},
      {k:'kine', lib:'Kinésithérapeute', titre:'Kinésithérapeute', role:'kine', svc:'Kinésithérapie / Rééducation', fn:'Masseur-kinésithérapeute', login:'kine'},   // AJOUTE 1.0 (kiné / psy, 20/12/2026) : salle Kinésithérapie (reeduc.js)
      {k:'psy', lib:'Psychologue', titre:'Psychologue', role:'psy', svc:'Psychologie', fn:'Psychologue clinicien', login:'psy'},   // AJOUTE 1.0 (kiné / psy, 20/12/2026) : salle Psychologie (reeduc.js)
      {k:'ambulancier', lib:'Ambulancier', titre:'Ambulancier', role:'ambulancier', svc:'Ambulances', fn:'Ambulancier / chauffeur', login:'ambulancier'},
      {k:'brancardier', lib:'Brancardier', titre:'Brancardier', role:'brancardier', svc:'Accueil', fn:'Brancardier', login:'brancardier'},
      {k:'pp_autre', lib:'Autre', titre:'Parcours du patient (autre poste)', role:'pp_autre', svc:'Accueil', fn:"Agent d'accueil", login:'parcours', autre:true}
    ]},
    {g:'chq', nom:'Contrôle hygiène qualité', img:7, txt:"Hygiène, entretien et maintenance technique de l'établissement.", sous:[
      {k:'chq_dt', lib:'DT', titre:'Directeur technique', role:'chq_dt', svc:'Maintenance biomédicale', fn:'Technicien biomédical', login:'dt'},
      {k:'chq_surface', lib:'Technicien de surface', titre:'Technicien de surface', role:'chq_surface', svc:'Hygiène', fn:"Agent d'hygiène / d'entretien", login:'surface'},
      {k:'chq_elec', lib:'Électricien', titre:'Électricien', role:'chq_elec', svc:'Maintenance biomédicale', fn:'Technicien biomédical', login:'electricien'},
      {k:'chq_plomb', lib:'Plomberie', titre:'Plombier', role:'chq_plomb', svc:'Maintenance biomédicale', fn:'Technicien biomédical', login:'plombier'},
      {k:'chq_info', lib:'Informaticien', titre:'Informaticien', role:'chq_info', svc:'Informatique', fn:'Informaticien', login:'informaticien'},
      {k:'chq_froid', lib:'Frigoriste', titre:'Frigoriste', role:'chq_froid', svc:'Maintenance biomédicale', fn:'Technicien biomédical', login:'frigoriste'},
      {k:'chq_autre', lib:'Autre', titre:'Contrôle hygiène qualité (autre poste)', role:'chq_autre', svc:'Hygiène', fn:"Agent d'hygiène / d'entretien", login:'chq', autre:true}
    ]}
  ];
  CPT.ARBO = ARBO;   // AJOUTE 0.9.8 : utilisé par les tests
  var ANCIENS_ROLES = ['chef', 'secretaire', 'accueil', 'admission'];   // AJOUTE 0.9.8 : on n'en crée plus ; ils se connectent toujours
  function grand(g){ return ARBO.find(function(x){ return x.g === g; }); }
  function sousDe(k){ var r = null; ARBO.forEach(function(g){ g.sous.forEach(function(x){ if(x.k === k) r = x; }); }); return r; }
  function grandDeSous(k){ return ARBO.find(function(g){ return g.sous.some(function(x){ return x.k === k; }); }); }
  /* Sous-compte d'un compte existant (comptes créés avant la 0.9.8 compris) */
  function sousDuCompte(c){
    if(c.sous && sousDe(c.sous)) return sousDe(c.sous);
    var m = {dg:'dg', drh:'rh', medecin:'medecin', major:'major', examen:'labo', hospit:'hospit', pharma:'pharma'}[c.role];
    if(m) return sousDe(m);
    var r = null; ARBO.forEach(function(g){ g.sous.forEach(function(x){ if(x.role === c.role) r = x; }); }); return r;
  }
  /* Nom affiché du poste d'un compte : sous-compte + précisions (intitulé, grade, spécialité, type d'examen, service) */
  function posteDe(c){
    if(c.role === 'admin') return 'Administrateur VIGIE';
    var x = sousDuCompte(c);
    if(!x) return (window.ROLE_COURT && ROLE_COURT[c.role]) || (ROLES[c.role] && ROLES[c.role].nom) || c.role;
    var t = x.autre ? (c.intitule || 'Autre') : x.titre;
    if(x.medecin) t = 'Médecin' + (c.spec ? ' : ' + c.spec : '') + (c.grade ? ' (' + c.grade + ')' : '');
    if(x.labo) t = 'Labo : ' + (c.labo || (c.ex === 'img' ? 'imagerie' : 'prise de sang'));
    if(x.svcOblig && c.svc) t += ' · ' + c.svc;
    return t;
  }
  CPT.posteDe = posteDe;   // AJOUTE 0.9.8

  /* ---------------------------------------------------------------- 2. RÔLES ET DROITS */
  ARBO.forEach(function(g){
    g.sous.forEach(function(x){
      // SÉCURITÉ : nouveaux rôles : connexion et messagerie seulement (DAF, Contrôle hygiène qualité, ambulancier, brancardier, autres),
      // les rôles du parcours (enrôlement, caisse, infirmier) reçoivent en plus « Parcours patient » dans pp.js
      if(!ROLES[x.role]) ROLES[x.role] = {nom:x.titre, menu:['msg']};
      if(window.ROLE_COURT && !ROLE_COURT[x.role]) ROLE_COURT[x.role] = x.titre;   // AJOUTE 0.9.8 : nom dans l'Administration
      if(window.ROLE_MSG && !ROLE_MSG[x.role]) ROLE_MSG[x.role] = x.titre;   // AJOUTE 0.9.8 : nom dans la messagerie
    });
  });
  var descCompte0 = window.descCompte;   // AJOUTE 0.9.8 : description d'un compte (connexion, listes)
  window.descCompte = function(c){
    var x = c && sousDuCompte(c);
    // SUPPRIME (0.9.9) : if(x && (x.autre || ['daf', 'enrolement', 'caisse', 'infirmier', 'ambulancier', 'brancardier'].indexOf(x.k) > -1 || x.k.indexOf('chq_') === 0)) return grandDeSous(x.k).nom + ' : ' + posteDe(c);
    if(x && (x.autre || ['daf', 'facturation', 'enrolement', 'caisse', 'infirmier', 'ambulancier', 'brancardier', 'kine', 'psy'].indexOf(x.k) > -1 || x.k.indexOf('chq_') === 0)) return grandDeSous(x.k).nom + ' : ' + posteDe(c);   // MODIFIE (0.9.9) : + facturation ; MODIFIE 1.0 : + kinésithérapeute, psychologue
    return descCompte0.apply(this, arguments);
  };

  /* ---------------------------------------------------------------- utilitaires */
  function norm(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ''); }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t}); }
  function qpDefaut(grade){ var q = (S.settings && S.settings.quotePart) || {}; return +(q[grade] || QP_DEFAUT[grade] || 0); }
  function specialites(){
    // d'abord les consultations déjà organisées dans le parcours (salles d'attente existantes), puis les services de soins
    var L = (window.PP && PP.specs ? PP.specs() : []).concat((typeof SERVICES !== 'undefined' ? SERVICES[0][1] : []).filter(function(s){ return ['Urgences', 'Consultations externes'].indexOf(s) < 0; }));
    if(L.indexOf('Médecine générale') < 0) L.unshift('Médecine générale');
    return L.filter(function(s, i){ return L.indexOf(s) === i; });
  }
  function servicesNoms(){ return (S.services || []).map(function(s){ return s.nom; }); }
  function optsListe(L, v, vide){ return (vide ? '<option value="">' + vide + '</option>' : '') + L.map(function(n){ return '<option' + (n === v ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join(''); }
  function fnMedecin(spec, grade){ return (ORG.fonctionDuRole ? ORG.fonctionDuRole({role:'chef', svc:spec || ''}) : 'Médecin généraliste'); }
  /* Début d'identifiant d'un compte (avant numéro de doublon) */
  function loginDe(x, d){
    var mot = function(t){ return (String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/.*\(([^)]+)\).*/, '$1').split(/[^a-z0-9]+/).filter(Boolean)[0]) || ''; };
    if(x.medecin){ var m = String(d.nom || '').replace(/^(dr|pr|docteur|professeur|mme|mlle|m)\.?\s+/i, '').split(/\s+/); return ('dr.' + (norm(m[m.length - 1]) || 'medecin')).slice(0, 30); }
    if(x.labo) return (LABO[d.labo] || LABO['Prise de sang'])[3];
    if(x.svcOblig) return (x.login + (mot(d.svc) ? '.' + mot(d.svc) : '')).slice(0, 30);
    if(x.autre) return (x.login + (mot(d.intitule) ? '.' + mot(d.intitule) : '')).slice(0, 30);
    return x.login;
  }
  /* Informations d'un compte selon son sous-compte (communes à la page Comptes et à la création de l'hôpital) */
  function infosCompte(x, d){
    var o = {role:x.role, branche:grandDeSous(x.k).g, sous:x.k, svcFiche:x.svc || d.svc || '', fn:x.fn};
    if(x.medecin){ o.spec = d.spec; o.grade = d.grade; o.qp = +d.qp || qpDefaut(d.grade); o.fn = fnMedecin(d.spec, d.grade); }   // médecin : sans service (spécialité seulement)
    if(x.medecin && String(d.ordre || '').trim()) o.ordre = String(d.ordre).trim().slice(0, 20);   // AJOUTE 0.9.8 étape 2 : N° d'Ordre des médecins (en-tête de l'ordonnance)
    if(x.labo){ var l = LABO[d.labo] || LABO['Prise de sang']; o.labo = LABO[d.labo] ? d.labo : 'Prise de sang'; o.ex = l[0]; o.svcFiche = l[1]; o.fn = l[2]; }
    if(x.svcOblig){ o.svc = d.svc; o.svcFiche = d.svc; if(x.k === 'major' && ORG.fonctionDuRole) o.fn = ORG.fonctionDuRole({role:'major', svc:d.svc}); }
    if(x.autre){ o.intitule = String(d.intitule || '').trim(); if(d.svc) o.svcFiche = d.svc; }
    if(x.k === 'enrolement') o.postes = ['accueil', 'admission'];   // AJOUTE : salles tenues (voir pp.js mesSalles)
    return o;
  }
  function erreurSaisie(x, d){
    if(x.medecin && !d.spec) return 'Médecin : choisissez sa spécialité.';
    if(x.medecin && GRADES.indexOf(d.grade) < 0) return 'Médecin : choisissez son grade (Professeur ou Généraliste).';
    if(x.medecin && !(+d.qp > 0)) return 'Médecin : indiquez sa quote-part.';
    if(x.svcOblig && !d.svc) return x.lib + ' : le service est obligatoire.';
    if(x.autre && !String(d.intitule || '').trim()) return 'Autre : saisissez l\'intitulé du poste.';
    return '';
  }

  /* ---------------------------------------------------------------- styles */
  var css = document.createElement('style');
  css.textContent =
    '.cpt-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:6px 0 14px}' +
    '@media(max-width:820px){.cpt-g{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:82%;overflow-x:auto;scroll-snap-type:x mandatory}.cpt-g>*{scroll-snap-align:start}}' +
    // MODIFIE (14/12/2026) : photo seule en haut (aucun texte dessus), texte dans un bandeau sous la photo
    '.cpt-c{position:relative;display:flex;flex-direction:column;border-radius:14px;overflow:hidden;cursor:pointer;color:#fff;text-align:left;border:2px solid transparent;padding:0;background:#12304a;font:inherit}' +
    '.cpt-c .phb{display:block;position:relative;height:120px;overflow:hidden;flex:0 0 auto}.cpt-c .ph{position:absolute;inset:0;background-size:cover;background-position:center;transition:transform .6s}.cpt-c:hover .ph{transform:scale(1.05)}' +
    '.cpt-c .tx{display:flex;flex-direction:column;gap:2px;flex:1 1 auto;padding:10px 14px 12px;background:#12304a}' +
    '.cpt-c .hd{display:flex;align-items:center;justify-content:space-between;gap:8px}.cpt-c b{font-size:17px}.cpt-c small{opacity:.9;font-size:12px;line-height:1.35}.cpt-c .nb{flex:0 0 auto;background:rgba(255,255,255,.92);color:#12304a;border-radius:20px;padding:2px 10px;font-size:12px;font-weight:700}' +
    // SUPPRIME (14/12/2026) : styles .cpt-mode (choix « Nouvelle personne » / « Déjà dans le Personnel »)
    '.cpt-c.on{border-color:#1fc7b6;box-shadow:0 0 0 3px rgba(31,199,182,.35)}' +
    '.cpt-s{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 12px}.cpt-s button{border:1px solid #c9d6e3;background:#fff;color:#12304a;border-radius:20px;padding:6px 12px;font:600 13px system-ui,sans-serif;cursor:pointer;min-height:36px}' +
    '.cpt-s button.on{background:#12304a;color:#fff;border-color:#12304a}.cpt-s button i{font-style:normal;opacity:.7;margin-left:4px}' +
    '.cpt-blk{border:1px solid #dbe3ec;border-radius:12px;padding:10px 12px;margin-bottom:10px;background:#fff}.cpt-blk h4{margin:0 0 2px;font-size:14px}' +
    '.cpt-l{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}' +
    '.cpt-l input,.cpt-l select{flex:1 1 140px;min-width:0;width:auto;margin:0;box-sizing:border-box}.cpt-l input:first-child{flex:2 1 200px}.cpt-l .btn,.cpt-l .mute{flex:0 0 auto}' +
    '.cpt-gt{background:#eef3f8;font-weight:700;color:#12304a}';
  document.head.appendChild(css);

  /* =========================================================
     3. PAGE « COMPTES » (administrateur) : remplace « Comptes de l'équipe »
     ========================================================= */
  var P = {g:'adm', k:'dg'};   // grand compte et sous-compte ouverts
  function cartes(nb, sel, act){
    return '<div class="cpt-g">' + ARBO.map(function(g){
      return '<button type="button" class="cpt-c' + (sel === g.g ? ' on' : '') + '" onclick="' + act + '(\'' + g.g + '\')"><span class="phb"><span class="ph" style="background-image:url(\'' + IMG(g.img) + '\')"></span></span>' +   // MODIFIE : photo sans texte
        '<span class="tx"><span class="hd"><b>' + esc(g.nom) + '</b><span class="nb">' + nb(g) + '</span></span><small>' + esc(g.txt) + '</small><small style="margin-top:4px;opacity:.8">' + g.sous.map(function(x){ return esc(x.lib); }).join(' · ') + '</small></span></button>';   // MODIFIE : texte sous la photo
    }).join('') + '</div>';
  }
  function comptesDuSous(x){ return (S.comptes || []).filter(function(c){ return c.role !== 'admin' && sousDuCompte(c) === x; }); }
  // SUPPRIME (14/12/2026) : function optionsPersonnes() (liste « Personne (fichier du personnel) ») : chaque compte crée sa personne
  /* MODIFIE (14/12/2026) : la personne du compte se saisit toujours (civilité, prénom, nom) ; SUPPRIME : MODE, CPT.mode et la liste du Personnel */
  function formPersonne(x){
    var civ = x.medecin ? ['Dr', 'Pr'] : ['M.', 'Mme', 'Mlle', 'Dr'];
    return '<div class="form" id="cpt_nouv" style="grid-template-columns:90px minmax(0,1fr) minmax(0,1fr)"><label>Civilité<select id="cpt_civ">' + civ.map(function(c){ return '<option>' + c + '</option>'; }).join('') + '</select></label>' +
      '<label>Prénom<input id="cpt_prenom" maxlength="40" autocomplete="off"></label><label>Nom<input id="cpt_nom" maxlength="40" autocomplete="off"></label></div>';
  }
  function lireNouvelle(){   // AJOUTE : {civ, prenom, nom} saisis pour une nouvelle personne
    var v = function(k){ var e = document.getElementById(k); return e ? String(e.value || '').trim().replace(/\s+/g, ' ') : ''; };
    var pr = v('cpt_prenom'), no = v('cpt_nom');
    return {civ:v('cpt_civ'), prenom:pr ? pr.charAt(0).toUpperCase() + pr.slice(1) : '', nom:no.toUpperCase()};
  }
  CPT.lireNouvelle = lireNouvelle;   // AJOUTE (tests)
  function champsPropres(x, pfx, d){
    d = d || {};
    var h = '';
    if(x.medecin){
      var gr = d.grade || 'Généraliste';
      h += '<label>Grade<select id="' + pfx + 'grade" onchange="CPT.majQp(\'' + pfx + '\')">' + optsListe(GRADES, gr) + '</select></label>' +
        '<label>Spécialité<select id="' + pfx + 'spec">' + optsListe(specialites(), d.spec || '', 'Choisir…') + '</select></label>' +
        '<label>Quote-part (F CFA)<input id="' + pfx + 'qp" type="number" min="0" step="500" value="' + (d.qp || qpDefaut(gr)) + '"></label>' +
        '<label>N° d\'Ordre des médecins<input id="' + pfx + 'ordre" maxlength="20" placeholder="Imprimé sur ses ordonnances" value="' + esc(d.ordre || '') + '"></label>';   // AJOUTE 0.9.8 étape 2
    }
    if(x.labo) h += '<label>Type d\'examen<select id="' + pfx + 'labo">' + optsListe(Object.keys(LABO), d.labo || 'Prise de sang') + '</select></label>';
    if(x.svcOblig) h += '<label>Service (obligatoire)<select id="' + pfx + 'svc">' + optsListe(servicesNoms(), d.svc || '', 'Choisir…') + '</select></label>';
    if(x.autre) h += '<label class="full">Intitulé du poste<input id="' + pfx + 'int" placeholder="Ex. : Chargé de communication" value="' + esc(d.intitule || '') + '"></label>' +
      '<label class="full">Service<select id="' + pfx + 'svc">' + optsListe(servicesNoms(), d.svc || '', 'Choisir…') + '</select></label>';
    return h;
  }
  function lireChamps(x, pfx){
    var v = function(k){ var e = document.getElementById(pfx + k); return e ? e.value.trim() : ''; };
    return {grade:v('grade'), spec:v('spec'), qp:v('qp'), ordre:v('ordre'), labo:v('labo'), svc:v('svc'), intitule:v('int')};   // MODIFIE 0.9.8 étape 2 : + N° d'Ordre
  }
  CPT.majQp = function(pfx){ var g = document.getElementById(pfx + 'grade'), q = document.getElementById(pfx + 'qp'); if(g && q) q.value = qpDefaut(g.value); };

  window.vEquipe = function(){   // MODIFIE 0.9.8 : page « Comptes » (l'ancienne page « Comptes de l'équipe » est supprimée, patches_098.py)
    if(!USER || USER.role !== 'admin') return go('dash');   // SÉCURITÉ : seul l'administrateur crée les comptes
    if(!grand(P.g)) P.g = 'adm';
    var g = grand(P.g); if(!g.sous.some(function(x){ return x.k === P.k; })) P.k = g.sous[0].k;
    var x = sousDe(P.k);
    var nbG = function(gg){ var n = (S.comptes || []).filter(function(c){ var s = c.role !== 'admin' && c.actif !== false && sousDuCompte(c); return s && grandDeSous(s.k) === gg; }).length; return n + ' compte' + (n > 1 ? 's' : ''); };
    var puces = g.sous.map(function(s){ var n = comptesDuSous(s).filter(function(c){ return c.actif !== false; }).length; return '<button type="button" class="' + (s.k === P.k ? 'on' : '') + '" onclick="CPT.sous(\'' + s.k + '\')">' + esc(s.lib) + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('');
    var lignes = function(L){
      return L.map(function(c){
        var off = c.actif === false;
        return '<tr><td><b>' + esc(c.nom) + '</b></td><td>' + esc(posteDe(c)) + '</td><td><code>' + esc(c.login) + '</code></td>' +
          '<td>' + (off ? '<span class="pill" style="--c:#9aa5b1"><i></i>Désactivé</span>' : '<span class="pill" style="--c:#1f9d55"><i></i>Actif</span>') + '</td>' +
          '<td style="text-align:right;white-space:nowrap">' + (c.role === 'medecin' ? '<button class="btn sm" onclick="CPT.ordre(\'' + esc(c.login) + '\')" title="N° d\'Ordre des médecins">N° d\'Ordre' + (c.ordre ? ' : ' + esc(c.ordre) : ' à saisir') + '</button> ' : '') + '<button class="btn sm" onclick="VG.regenConfirmer(\'' + esc(c.login) + '\')">Nouveau mot de passe</button> <button class="btn sm" onclick="VG.basculer(\'' + esc(c.login) + '\')">' + (off ? 'Réactiver' : 'Désactiver') + '</button></td></tr>';
      }).join('');
    };
    var duGrand = []; g.sous.forEach(function(s){ var L = comptesDuSous(s); if(L.length) duGrand.push('<tr class="cpt-gt"><td colspan="5">' + esc(s.lib) + '</td></tr>' + lignes(L)); });
    var anciens = (S.comptes || []).filter(function(c){ return ANCIENS_ROLES.indexOf(c.role) > -1; });
    var unique = x.unique && comptesDuSous(x).some(function(c){ return c.actif !== false; });
    var qp = (S.settings && S.settings.quotePart) || {};
    $('#view').innerHTML =
      intro("créer les comptes de l'équipe, rangés en 3 grands comptes : Administration, Parcours du patient, Contrôle hygiène qualité. Cette page remplace les anciens formulaires de création.",
            "choisir un grand compte puis un sous-compte, saisir la personne (civilité, prénom, nom : sa fiche du personnel est créée avec le compte), puis créer son compte. Le mot de passe provisoire s'affiche une seule fois ; la personne le change à sa première connexion.") +   // MODIFIE (14/12/2026) : + nouvelle personne
      cartes(nbG, P.g, 'CPT.grand') +
      '<div class="cpt-s" role="tablist" aria-label="Sous-comptes">' + puces + '</div>' +
      '<div class="grid" style="grid-template-columns:2fr 1fr;align-items:start" id="cpt_grid">' +
        '<div class="card"><h2>' + esc(g.nom) + ' : comptes</h2>' + (duGrand.length ? '<div style="overflow-x:auto"><table><tr><th>Nom</th><th>Poste</th><th>Identifiant</th><th>Statut</th><th></th></tr>' + duGrand.join('') + '</table></div>' : '<p class="mute">Aucun compte dans ce grand compte pour l\'instant.</p>') +
          (P.g === 'pp' ? '<div class="note" style="margin-top:12px"><b>Quote-part par défaut des médecins</b><div class="row" style="gap:10px;flex-wrap:wrap;margin-top:6px"><label style="margin:0">Professeur (F CFA)<input id="cpt_qpp" type="number" min="0" step="500" value="' + (qp.Professeur || QP_DEFAUT.Professeur) + '"></label><label style="margin:0">Généraliste (F CFA)<input id="cpt_qpg" type="number" min="0" step="500" value="' + (qp['Généraliste'] || QP_DEFAUT['Généraliste']) + '"></label><button class="btn" onclick="CPT.enregQp()">Enregistrer</button></div><div class="mute" style="font-size:12px;margin-top:4px">Proposée à la création d\'un compte Médecin ; modifiable pour chaque médecin.</div></div>' : '') +
        '</div>' +
        '<div class="card"><h2>Créer un compte : ' + esc(x.lib) + '</h2>' +
          (unique ? '<p class="mute">Un compte ' + esc(x.titre) + ' actif existe déjà. Désactivez-le d\'abord pour en créer un autre.</p>' :
          formPersonne(x) +   // MODIFIE (14/12/2026) : nouvelle personne (fiche créée avec le compte) ou personne du Personnel
          '<div class="form" style="grid-template-columns:minmax(0,1fr)">' + champsPropres(x, 'cpt_') + '</div>' +
          '<div class="mute" style="font-size:12px;margin:8px 0">La fiche du personnel de la personne est créée en même temps que son compte (service et fonction du poste) ; la RH la complète ensuite.</div>' +   // MODIFIE (14/12/2026)
          '<button class="btn pri" style="width:100%" onclick="CPT.creer()">Créer le compte</button>') +
          // SUPPRIME (14/12/2026) : (['daf', 'ambulancier', 'brancardier'].indexOf(x.k) > -1 || x.autre || x.k.indexOf('chq_') === 0 ? '… ses fonctions propres viendront dans une prochaine version.' : '')
          (x.k === 'ambulancier' || x.k === 'brancardier' ? '<div class="mute" style="font-size:12px;margin-top:8px">Ce compte scanne le bracelet du patient, le prend en charge et l\'emmène à l\'étape choisie (temps de trajet mesuré) : page « Parcours patient ».</div>' : '') +   // AJOUTE (14/12/2026) : transport.js
          (x.k === 'kine' || x.k === 'psy' ? '<div class="mute" style="font-size:12px;margin-top:8px">' + (x.k === 'kine' ? 'Ce compte tient la salle « Kinésithérapie » : prescription du médecin, bilan initial, séances, bilan de fin envoyé au médecin ; menu « Kinésithérapie » (patients suivis, séance au lit) et son planning de rendez-vous.' : 'Ce compte tient la salle « Psychologie » : entretien initial, risque suicidaire, séances (notes lues par lui seul), synthèse au médecin ; menu « Psychologie » et son planning de rendez-vous.') + '</div>' : '') +   // AJOUTE 1.0 (kiné / psy, 20/12/2026)
          (x.k.indexOf('chq_') === 0 ? '<div class="mute" style="font-size:12px;margin-top:8px">Ce compte traite les tickets d\'intervention ' + (x.k === 'chq_dt' ? 'de tous les métiers (attribution, suivi, délais)' : 'de son métier') + ' : page « Interventions ».</div>' : '') +   // AJOUTE (14/12/2026) : tickets.js
          (x.autre && x.k.indexOf('chq_') !== 0 ? '<div class="mute" style="font-size:12px;margin-top:8px">Ce compte se connecte, a la messagerie et peut demander des interventions ; ses fonctions propres viendront dans une prochaine version.</div>' : '') +   // MODIFIE (14/12/2026) : seulement les postes « Autre » hors Contrôle hygiène qualité
        '</div>' +
      '</div>' +
      (anciens.length ? '<div class="card" style="margin-top:14px"><h2>Anciens postes</h2><p class="mute" style="font-size:13px;margin-top:0">Chefs de service, secrétariat médical, accueil, admission : on n\'en crée plus, mais ces comptes se connectent toujours.</p><div style="overflow-x:auto"><table><tr><th>Nom</th><th>Poste</th><th>Identifiant</th><th>Statut</th><th></th></tr>' + lignes(anciens) + '</table></div></div>' : '');
    if(innerWidth < 900){ var gr = document.getElementById('cpt_grid'); if(gr) gr.style.gridTemplateColumns = '1fr'; }
  };
  /* AJOUTE 0.9.8 étape 2 : N° d'Ordre d'un médecin déjà créé (administrateur) */
  CPT.ordre = function(login){
    if(!USER || USER.role !== 'admin') return;   // SÉCURITÉ : administrateur seulement
    var c = (S.comptes || []).find(function(y){ return y.login === login && y.role === 'medecin'; }); if(!c) return;
    modal('N° d\'Ordre des médecins', '<p style="margin-top:0"><b>' + esc(c.nom) + '</b> · ' + esc(posteDe(c)) + '</p><label>N° d\'Ordre<input id="cpt_ord" maxlength="20" value="' + esc(c.ordre || '') + '"></label><p class="mute" style="font-size:13px">Imprimé dans l\'en-tête de ses ordonnances.</p>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="CPT.ordreOk(\'' + esc(login) + '\')">Enregistrer</button>');
  };
  CPT.ordreOk = function(login){
    if(!USER || USER.role !== 'admin') return;   // SÉCURITÉ
    var c = compteMod().find(function(y){ return y.login === login && y.role === 'medecin'; }); if(!c) return closeM();
    var v = String((document.getElementById('cpt_ord') || {}).value || '').trim().slice(0, 20);
    if(v) c.ordre = v; else delete c.ordre;
    journal('N° d\'Ordre de ' + c.nom + ' : ' + (v || 'effacé') + ', par ' + USER.nom); save(); closeM(); render(); toast('N° d\'Ordre enregistré.');
  };
  CPT.grand = function(g){ if(!grand(g)) return; P.g = g; P.k = grand(g).sous[0].k; render(); };
  CPT.sous = function(k){ var x = sousDe(k); if(!x) return; P.k = k; P.g = grandDeSous(k).g; render(); };
  CPT.enregQp = function(){
    if(!USER || USER.role !== 'admin') return;   // SÉCURITÉ : administrateur seulement
    var a = +document.getElementById('cpt_qpp').value, b = +document.getElementById('cpt_qpg').value;
    if(!(a > 0) || !(b > 0)) return toast('Indiquez les deux quotes-parts.');
    S.settings.quotePart = {Professeur:a, 'Généraliste':b};
    journal('Quotes-parts par défaut : Professeur ' + a + ' F, Généraliste ' + b + ' F, par ' + USER.nom); save(); render(); toast('Quotes-parts enregistrées.');
  };
  /* Création d'un compte pour une personne du fichier du personnel */
  CPT.creer = function(nv, d){   // MODIFIE (14/12/2026) : nv = {civ, prenom, nom} (sinon lus dans le formulaire) ; SUPPRIME : choix d'une fiche par son identifiant
    if(!USER || USER.role !== 'admin') return toast('Seul l\'administrateur crée les comptes.');   // SÉCURITÉ : administrateur seulement
    var x = sousDe(P.k); if(!x) return;
    nv = nv && typeof nv === 'object' ? {civ:String(nv.civ || '').trim(), prenom:String(nv.prenom || '').trim(), nom:String(nv.nom || '').trim().toUpperCase()} : lireNouvelle();   // MODIFIE
    if(nv.prenom) nv.prenom = nv.prenom.charAt(0).toUpperCase() + nv.prenom.slice(1);
    if(!nv.prenom || !nv.nom) return toast('Saisissez le prénom et le nom de la personne.');   // MODIFIE : plus de choix dans la liste du Personnel
    var p = (S.personnel || []).find(function(y){ return norm(y.nom) === norm(nv.nom) && norm(y.prenom) === norm(nv.prenom); }), dejaFiche = !!p;   // MODIFIE : même prénom et même nom : la fiche existante est reprise (jamais de doublon)
    d = d || lireChamps(x, 'cpt_');
    var pb = erreurSaisie(x, d); if(pb) return toast(pb);
    if(x.unique && comptesDuSous(x).some(function(c){ return c.actif !== false; })) return toast('Un compte ' + x.titre + ' actif existe déjà. Désactivez-le d\'abord.');
    var nom = (nv.civ ? nv.civ + ' ' : '') + nv.prenom + ' ' + nv.nom;   // MODIFIE (14/12/2026) : nom saisi
    var o = infosCompte(x, Object.assign({nom:nom}, d)), svcF = o.svcFiche, fnF = o.fn; delete o.svcFiche; delete o.fn;   // MODIFIE : fiche existante : la RH garde son service et sa fonction
    if(!p){ p = ORG.nouvelleFiche({nom:nom, role:x.role, svc:o.svc}, {svc:svcF, fn:fnF}); p.creeParCompte = true; }   // AJOUTE : fiche du personnel créée avec le compte (service et fonction du poste)
    var c = Object.assign({login:'', nom:nom, actif:true, pid:p.id}, o);
    var liste = compteMod(), base = loginDe(x, Object.assign({nom:p.nom}, d)), id = base, n = 2;
    while(liste.some(function(y){ return y.login === id; })) id = base + n++;
    var mp = mdpProvisoire(); Object.assign(c, hacherMdp(mp)); c.login = id;
    liste.push(c); appliquerComptes([c]);
    if(x.medecin && window.PP && PP.ajouterSpec) PP.ajouterSpec(c.spec);
    journal('Compte créé : ' + nom + ' (' + grandDeSous(x.k).nom + ' > ' + posteDe(c) + ')' + (dejaFiche ? ', rattaché à sa fiche du personnel existante' : ', fiche du personnel créée') + ', par ' + USER.nom);   // MODIFIE : + fiche créée   // le journal ne contient jamais de mot de passe
    save(); render();
    modal('Compte créé', '<p><b>' + esc(nom) + '</b> peut maintenant se connecter : ' + esc(grandDeSous(x.k).nom) + ' > ' + esc(posteDe(c)) + '.' + (dejaFiche ? ' Une fiche du personnel à ce nom existait déjà : le compte y est rattaché.' : ' Sa fiche du personnel a été créée (la RH peut la compléter).') + '</p><table><tr><th>Identifiant</th><td><code>' + esc(id) + '</code></td></tr><tr><th>Mot de passe provisoire</th><td><code>' + esc(mp) + '</code></td></tr></table>' +
      '<p class="mute" style="font-size:13px">Notez ces accès : le mot de passe ne sera plus affiché. La personne choisira son propre mot de passe à sa première connexion.</p>',
      '<button class="btn" onclick="window.print()">Imprimer</button><button class="btn pri" onclick="closeM()">J\'ai noté l\'accès</button>');
    return id;
  };

  /* Administration : poste lisible de chaque compte (sous-compte, intitulé, grade…) */
  var render0 = window.render;
  window.render = function(){
    var r = render0.apply(this, arguments);
    try{
      if(USER && VIEW === 'adm') document.querySelectorAll('#view table tr').forEach(function(tr){ var code = tr.querySelector('code'), c = code && (S.comptes || []).find(function(y){ return y.login === code.textContent; }); if(c && c.role !== 'admin' && tr.children[1]) tr.children[1].textContent = posteDe(c); });
      var f = document.querySelector('.side .foot'); if(f) f.textContent = 'VIGIE · Version ' + VERSION;
    }catch(e){}
    return r;
  };

  /* =========================================================
     4. CRÉATION DE L'HÔPITAL : ÉTAPE 2 EN 3 GRANDS COMPTES
     W.arbo : personnes saisies {id, k (sous-compte), nom, + informations propres}
     ========================================================= */
  function initArbo(){
    if(!W) return;
    if(!W.arbo) W.arbo = [];
    if(!W.arbo.some(function(e){ return e.k === 'dg'; })) W.arbo.unshift({id:'e' + uid(), k:'dg', nom:W.etab.dg || ''});
    var dg = W.arbo.find(function(e){ return e.k === 'dg'; }); if(!dg.nom && W.etab.dg) dg.nom = W.etab.dg;
  }
  function entrees(){ return (W.arbo || []).filter(function(e){ return String(e.nom || '').trim(); }); }
  function dessinerW(){
    var box = document.getElementById('cpt_w'); if(!box) return;
    if(!W.wg){
      var nb = function(g){ var n = entrees().filter(function(e){ return g.sous.some(function(x){ return x.k === e.k; }); }).length; return n + ' personne' + (n > 1 ? 's' : ''); };
      box.innerHTML = cartes(nb, '', 'CPT.wGrand') + '<div class="mute" style="font-size:12px">Le compte du directeur général (Administration > DG) est obligatoire. Vous êtes l\'administrateur : votre compte est déjà créé (étape 1).</div>';
      return;
    }
    var g = grand(W.wg);
    box.innerHTML = '<div class="row" style="gap:10px;margin:4px 0 10px"><button class="btn" onclick="CPT.wGrand(\'\')">← Les 3 grands comptes</button><b style="font-size:16px">' + esc(g.nom) + '</b></div>' +
      g.sous.map(function(x){
        var L = W.arbo.filter(function(e){ return e.k === x.k; });
        return '<div class="cpt-blk"><h4>' + esc(x.lib) + (x.lib !== x.titre && !x.autre ? ' <span class="mute" style="font-weight:400">· ' + esc(x.titre) + '</span>' : '') + '</h4>' +
          L.map(function(e){
            var i = W.arbo.indexOf(e), on = function(k){ return 'CPT.wSet(' + i + ',\'' + k + '\',this.value)'; };
            var h = '<div class="cpt-l"><input value="' + esc(e.nom) + '" placeholder="Nom et prénom" oninput="' + on('nom') + '" aria-label="Nom et prénom">';
            if(x.medecin) h += '<select onchange="' + on('grade') + ';CPT.wQp(' + i + ')" aria-label="Grade">' + optsListe(GRADES, e.grade) + '</select><select onchange="' + on('spec') + '" aria-label="Spécialité">' + optsListe(specialites(), e.spec || '', 'Spécialité…') + '</select><input type="number" min="0" step="500" value="' + (e.qp || '') + '" oninput="' + on('qp') + '" placeholder="Quote-part (F CFA)" aria-label="Quote-part (F CFA)" title="Quote-part (F CFA)"><span class="mute" style="font-size:12px">F CFA (quote-part)</span><input value="' + esc(e.ordre || '') + '" maxlength="20" oninput="' + on('ordre') + '" placeholder="N° d\'Ordre" aria-label="N° d\'Ordre des médecins" title="N° d\'Ordre des médecins">';   // MODIFIE 0.9.8 étape 2 : + N° d'Ordre
            if(x.labo) h += '<select onchange="' + on('labo') + '" aria-label="Type d\'examen">' + optsListe(Object.keys(LABO), e.labo || 'Prise de sang') + '</select>';
            if(x.svcOblig || x.autre) h += '<select onchange="' + on('svc') + '" aria-label="Service">' + optsListe(servicesNoms(), e.svc || '', x.svcOblig ? 'Service (obligatoire)…' : 'Service…') + '</select>';
            if(x.autre) h += '<input value="' + esc(e.intitule || '') + '" placeholder="Intitulé du poste" oninput="' + on('intitule') + '" aria-label="Intitulé du poste">';
            h += (x.k === 'dg' ? '<span class="mute" style="font-size:12px">Obligatoire</span>' : '<button class="btn sm dan" onclick="CPT.wRetirer(' + i + ')">Retirer</button>') + '</div>';
            return h;
          }).join('') +
          (x.unique && L.length ? '' : '<button class="btn sm" style="margin-top:8px" onclick="CPT.wAjouter(\'' + x.k + '\')">+ Ajouter une personne</button>') + '</div>';
      }).join('') +
      '<div class="mute" style="font-size:12px">Une même personne peut tenir plusieurs postes : saisissez le même nom, elle n\'aura qu\'une seule fiche du personnel.</div>';
  }
  CPT.wGrand = function(g){ if(!W) return; W.wg = g || ''; dessinerW(); };
  CPT.wSet = function(i, k, v){ var e = W && W.arbo[i]; if(!e) return; e[k] = v; if(e.k === 'dg' && k === 'nom') W.etab.dg = String(v).trim(); };
  CPT.wQp = function(i){ var e = W.arbo[i]; if(e){ e.qp = qpDefaut(e.grade || 'Généraliste'); dessinerW(); } };
  CPT.wRetirer = function(i){ if(W && W.arbo[i] && W.arbo[i].k !== 'dg'){ W.arbo.splice(i, 1); dessinerW(); } };
  /* Ajoute une personne à un sous-compte (aussi utilisé par les tests) : CPT.wAjouter('major', 'M. Paul OYONO', {svc:'Urgences'}) */
  CPT.wAjouter = function(k, nom, info){
    var x = sousDe(k); if(!W || !x) return;
    initArbo();
    if(x.unique && W.arbo.some(function(e){ return e.k === k; })){ if(nom) W.arbo.find(function(e){ return e.k === k; }).nom = nom; dessinerW(); return; }
    var e = Object.assign({id:'e' + uid(), k:k, nom:nom || ''}, x.medecin ? {grade:'Généraliste', qp:qpDefaut('Généraliste')} : {}, x.labo ? {labo:'Prise de sang'} : {}, info || {});
    if(x.medecin && info && info.grade && !info.qp) e.qp = qpDefaut(info.grade);
    W.arbo.push(e); W.wg = grandDeSous(k).g; dessinerW();
  };
  function validerW(){
    var dg = (W.arbo || []).find(function(e){ return e.k === 'dg'; });
    if(!dg || !String(dg.nom || '').trim()) return 'Administration > DG : indiquez le nom du directeur général.';
    var pb = ''; entrees().some(function(e){ var x = sousDe(e.k); pb = erreurSaisie(x, e); if(pb) pb = e.nom + ' – ' + pb; return !!pb; });
    return pb;
  }
  /* W.comptes (utilisé par la création d'origine et par organisation.js) recalculé depuis l'arborescence */
  function syncComptes(){
    initArbo();
    W.comptes = entrees().map(function(e){
      var x = sousDe(e.k), o = infosCompte(x, e);
      return Object.assign({nom:e.nom.trim(), login0:x.medecin ? 'dr' : loginDe(x, e)}, o, {svc:o.svc || null});
    });
    var i = W.comptes.findIndex(function(c){ return c.role === 'dg'; });
    if(i > 0) W.comptes.unshift(W.comptes.splice(i, 1)[0]);
  }
  CPT.syncComptes = syncComptes;   // AJOUTE : utilisé par les tests
  function recapW(){
    var td = document.getElementById('cpt_recap'); if(!td) return;
    syncComptes();
    var h = ARBO.map(function(g){
      var L = W.comptes.filter(function(c){ return c.branche === g.g; });
      return '<div style="margin-bottom:8px"><b>' + esc(g.nom) + '</b> <span class="mute">(' + L.length + ')</span>' + (L.length ? '<br>' + L.map(function(c){ return esc(c.nom) + ' – ' + esc(posteDe(c)); }).join('<br>') : '<br><span class="mute">Aucun compte</span>') + '</div>';
    }).join('');
    td.innerHTML = h + '<div style="margin-top:4px"><b>Administrateur</b><br>' + esc(W.etab.admin || '') + ' <span class="mute">(vous, identifiant : admin)</span></div>';
  }
  var vCreer0 = window.vCreer;
  window.vCreer = function(){
    var r = vCreer0.apply(this, arguments);
    try{ if(W){ initArbo(); if(W.step === 2) dessinerW(); if(W.step === 3) recapW(); } }catch(e){ if(window.console) console.error(e); }
    return r;
  };
  var wEtape0 = window.wEtape;
  window.wEtape = function(d){
    if(W && W.step === 2){
      if(d > 0){ var pb = validerW(); if(pb){ var er = document.getElementById('w_err'); if(er) er.textContent = pb; return; } }
      syncComptes();
    }
    return wEtape0.apply(this, arguments);
  };
  var wTerminer0 = window.wTerminer;
  window.wTerminer = function(){
    if(!W) return wTerminer0.apply(this, arguments);
    syncComptes();
    var E = W.comptes.filter(function(c){ return c.nom.trim(); });   // même ordre que la création d'origine (et que MDP_PROVISOIRES)
    var r = wTerminer0.apply(this, arguments);   // comptes, fiches du personnel, établissement (plus de formule : patches_098.py)
    try{
      E.forEach(function(e, i){
        var m = MDP_PROVISOIRES[i], c = m && (S.comptes || []).find(function(y){ return y.login === m.login; }); if(!c) return;
        ['branche', 'sous', 'spec', 'grade', 'qp', 'ordre', 'labo', 'ex', 'intitule', 'postes'].forEach(   // MODIFIE 0.9.8 étape 2 : + ordre
          function(k){ if(e[k] !== undefined && e[k] !== '') c[k] = e[k]; });
        if(!e.svc) delete c.svc;   // le médecin et les postes sans service n'ont pas de service sur leur compte
        if(c.spec && window.PP && PP.ajouterSpec) PP.ajouterSpec(c.spec);
        m.g = e.branche; m.poste = posteDe(c);
      });
      save();
    }catch(x){ if(window.console) console.error(x); }
    entrer();
    return r;
  };
  /* Entrée directe dans l'hôpital, puis liste des accès rangée par grand compte */
  function entrer(){
    var L = (MDP_PROVISOIRES || []).slice();
    entrerDG();
    if(!L.length) return;
    var adm = (S.comptes || []).find(function(c){ return c.role === 'admin'; }) || {};
    var h = '<p>Bienvenue ' + esc(adm.nom || '') + '. Votre identifiant est <b>' + esc(adm.login || 'admin') + '</b>, avec le mot de passe que vous avez choisi.</p>' +
      '<p>Voici les accès de votre équipe. <b>Notez-les maintenant</b> : les mots de passe provisoires ne seront plus affichés. Chacun choisira son propre mot de passe à sa première connexion.</p>' +
      ARBO.map(function(g){
        var G = L.filter(function(m){ return m.g === g.g; }); if(!G.length) return '';
        return '<h3 style="margin:12px 0 4px">' + esc(g.nom) + '</h3><table><tr><th>Sous-compte</th><th>Nom</th><th>Identifiant</th><th>Mot de passe provisoire</th></tr>' +
          G.map(function(m){ return '<tr><td>' + esc(m.poste || '') + '</td><td>' + esc(m.nom) + '</td><td><code>' + esc(m.login) + '</code></td><td><code>' + esc(m.mdp) + '</code></td></tr>'; }).join('') + '</table>';
      }).join('');
    modal('Accès de votre équipe', h, '<button class="btn" onclick="window.print()">Imprimer</button><button class="btn pri" onclick="MDP_PROVISOIRES=[];closeM()">J\'ai noté les accès</button>');
  }

  try{ var f = document.querySelector('.side .foot'); if(f) f.textContent = 'VIGIE · Version ' + VERSION; }catch(e){}
})();
