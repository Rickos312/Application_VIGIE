/* =========================================================
   VIGIE 0.9.5 – VERSION OFFICIELLE (module ajouté, ERGI SYSTEMS NUMERIC)
   Chargé en dernier. Chaque ligne est commentée ; les parties de sécurité
   sont marquées « SÉCURITÉ » (affichées en rouge dans docs/code-vigie.html).
   1. Hôpital en attente de validation ERGI : seul l'administrateur entre
   2. Mots de passe : changement obligatoire, « Mot de passe oublié ? »,
      « Changer mon mot de passe », mot de passe provisoire
   3. Droits par rôle : menus, refus d'accès, pages en consultation seule
   4. Plus de démonstration (ancien hôpital de démonstration effacé)
   6. Borne : pointage par le responsable, borne multi-services,
      RH limitée aux services administratifs, DG dispensé de pointage
   7. Départs : date de sortie, désactivation avec motif, suppression limitée
   8. Messagerie : appui long = date et heure complètes
   ========================================================= */
(function(){   // AJOUTE : module isolé (aucune variable globale sauf window.OF)
  'use strict';   // AJOUTE : mode strict
  var VERSION = '1.1';   // MODIFIE 1.1 SIH (avant : 1.0) ; MODIFIE 1.0 : VIGIE 1 (avant : 0.9.9)
  var OF = window.OF = {};   // AJOUTE : fonctions appelées depuis les boutons
  function journal(txt){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:txt}); }   // AJOUTE : ajout au journal (jamais de mot de passe)
  function compteDe(login){ return (S.comptes || []).find(function(c){ return c.login === login; }); }   // AJOUTE : compte par identifiant
  function role(){ return USER ? USER.role : ''; }   // AJOUTE : rôle du compte connecté
  function auj(){ return today(); }   // AJOUTE : date du jour (AAAA-MM-JJ)

  /* ---------- styles du module ---------- */
  var css = document.createElement('style');   // AJOUTE : feuille de style du module
  css.textContent =   // AJOUTE : règles d'affichage
    '.of-ls{background:#eef3f8;border:1px solid #c9d6e3;color:#1f3b57;border-radius:10px;padding:8px 12px;margin:0 0 12px;font-size:13px;font-weight:600}' +   // AJOUTE : bandeau « Consultation seule »
    '.of-ro{opacity:.55;cursor:not-allowed}' +   // AJOUTE : champ grisé
    '.of-attente{background:#fff1d0;color:#6b4500;border-radius:10px;padding:10px 12px;margin:10px 0;font-size:13px;max-width:420px}' +   // AJOUTE : message « en attente de validation »
    '#of_mdp{position:fixed;inset:0;z-index:99990;background:rgba(7,26,61,.92);display:flex;align-items:center;justify-content:center;padding:16px}' +   // AJOUTE : écran de changement obligatoire
    '#of_mdp .box{background:#fff;color:#14212e;border-radius:14px;max-width:420px;width:100%;padding:22px;font:14px/1.5 system-ui,sans-serif}' +   // AJOUTE : boîte du formulaire
    '#of_mdp label{display:block;margin:10px 0 4px;font-weight:600}#of_mdp input{width:100%;box-sizing:border-box;padding:9px;border:1px solid #c9d2db;border-radius:8px}' +   // AJOUTE : champs
    '.msgjour{text-align:center;margin:12px 0 6px}.msgjour span{background:#e9eef3;color:#4a5a6a;border-radius:20px;padding:2px 12px;font-size:12px}' +   // AJOUTE : séparateur de jour de la messagerie
    '.of-sorti{color:#8a5a00;font-size:12px;margin-left:4px}';   // AJOUTE : mention « (sorti le …) »
  document.head.appendChild(css);   // AJOUTE : application des styles

  /* =========================================================
     4. PLUS DE DÉMONSTRATION
     ========================================================= */
  try{   // AJOUTE : un navigateur qui contenait l'hôpital de démonstration repart d'un établissement vide
    var ancienDemo = !(S && S.etab && S.etab.nom) && ((S.personnel || []).length || /démonstration/.test((S.settings || {}).hopital || ''));   // AJOUTE : données fictives sans établissement réel
    if(ancienDemo){ S = etatVide(); if(!S.settings.logo) S.settings.logo = LOGO_DEFAUT; save(); }   // AJOUTE : effacement des données fictives
  }catch(e){}   // AJOUTE : sans effet en cas d'erreur
  try{ if(S && S.settings && S.settings.delaiSup === undefined) S.settings.delaiSup = 30; }catch(e){}   // AJOUTE : délai avant heures sup par défaut (30 min)

  /* =========================================================
     2. MOTS DE PASSE (SÉCURITÉ : DÉBUT)
     ========================================================= */
  var PROV = [];   // SÉCURITÉ : mots de passe provisoires générés, gardés en mémoire jusqu'à leur hachage seulement
  var mdpProv0 = window.mdpProvisoire;   // SÉCURITÉ : générateur d'origine (12 caractères, secu.js)
  window.mdpProvisoire = function(){ var m = mdpProv0(); PROV.push(m); if(PROV.length > 50) PROV.shift(); return m; };   // SÉCURITÉ : on retient qu'il est provisoire
  var hacher0 = window.hacherMdp;   // SÉCURITÉ : hachage PBKDF2 d'origine (secu.js)
  window.hacherMdp = function(m){   // SÉCURITÉ : hachage + marque « provisoire » si le mot de passe vient du générateur
    var r = hacher0(m), i = PROV.indexOf(String(m));   // SÉCURITÉ : hachage, puis recherche dans les provisoires
    if(i > -1){ PROV.splice(i, 1); r.provisoire = true; }   // SÉCURITÉ : provisoire : à changer à la prochaine connexion ; oublié aussitôt
    else r.provisoire = false;   // SÉCURITÉ : mot de passe choisi par la personne elle-même
    return r;   // SÉCURITÉ : {sel, mdp (haché), kdf, it, provisoire}
  };
  function controler(n1, n2, ancien){   // SÉCURITÉ : règles du nouveau mot de passe
    if(n1 !== n2) return 'Les deux mots de passe ne sont pas identiques.';   // SÉCURITÉ : saisi deux fois
    var pb = window.VIGIE_mdpFaible ? VIGIE_mdpFaible(n1) : (n1.length < 12 ? 'Choisissez un mot de passe de 12 caractères au moins.' : '');   // SÉCURITÉ : 12 caractères, lettres et chiffres
    if(pb) return pb;   // SÉCURITÉ : mot de passe refusé
    if(ancien && n1 === ancien) return "Choisissez un mot de passe différent de l'ancien.";   // SÉCURITÉ : pas le même
    return '';   // SÉCURITÉ : accepté
  }
  function enregistrerMdp(c, n1){   // SÉCURITÉ : remplace le mot de passe (haché) du compte
    var h = hacher0(n1);   // SÉCURITÉ : hachage PBKDF2 avec un nouveau sel
    ['sel', 'mdp', 'kdf', 'it'].forEach(function(k){ c[k] = h[k]; });   // SÉCURITÉ : seul le hachage est enregistré
    delete c.provisoire; c.mdpChangeLe = new Date().toISOString();   // SÉCURITÉ : plus provisoire ; date du changement
    if(USER && USER.login === c.login){ delete USER.provisoire; }   // SÉCURITÉ : session à jour
    journal('Mot de passe changé : ' + c.nom);   // SÉCURITÉ : journal sans le mot de passe
    save();   // AJOUTE : enregistrement (puis synchronisation en ligne)
    try{ if(window.VIGIE_auth && VIGIE_auth.nouveauMdp) VIGIE_auth.nouveauMdp(c.login, n1); }catch(e){}   // SÉCURITÉ : le service en ligne utilisera le nouveau mot de passe
  }
  function ecranMdp(oblige){   // SÉCURITÉ : formulaire de changement (obligatoire ou volontaire)
    var c = USER && compteDe(USER.login); if(!c) return;   // SÉCURITÉ : compte connecté
    var b = document.getElementById('of_mdp'); if(b) b.remove();   // AJOUTE : un seul formulaire à la fois
    b = document.createElement('div'); b.id = 'of_mdp';   // AJOUTE : écran par-dessus l'application
    b.innerHTML = '<div class="box"><h2 style="margin:0 0 6px">' + (oblige ? 'Choisissez votre mot de passe' : 'Changer mon mot de passe') + '</h2>' +   // AJOUTE : titre
      '<p style="margin:0;color:#4a5a6a;font-size:13px">' + (oblige ? 'Vous vous êtes connecté avec un mot de passe provisoire. Choisissez maintenant votre mot de passe personnel : personne d\'autre ne le connaîtra, pas même l\'administrateur.' : 'Saisissez votre mot de passe actuel, puis deux fois le nouveau.') + '</p>' +   // AJOUTE : explication
      (oblige ? '' : '<label>Mot de passe actuel</label><input id="of_m0" type="password" autocomplete="current-password">') +   // SÉCURITÉ : mot de passe actuel demandé pour un changement volontaire
      '<label>Nouveau mot de passe</label><input id="of_m1" type="password" autocomplete="new-password">' +   // AJOUTE : nouveau mot de passe
      '<label>Nouveau mot de passe (encore une fois)</label><input id="of_m2" type="password" autocomplete="new-password">' +   // AJOUTE : confirmation
      '<div style="font-size:12px;color:#4a5a6a;margin-top:6px">12 caractères au moins, avec des lettres et des chiffres.</div>' +   // AJOUTE : règle affichée
      '<div id="of_merr" style="color:#b42318;font-size:12px;min-height:18px;margin-top:6px"></div>' +   // AJOUTE : message d'erreur
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">' + (oblige ? '<button class="btn" onclick="deconnexion()">Se déconnecter</button>' : '<button class="btn" onclick="document.getElementById(\'of_mdp\').remove()">Annuler</button>') +   // AJOUTE : sortie possible (déconnexion si obligatoire)
      '<button class="btn pri" onclick="OF.validerMdp(' + (oblige ? 'true' : 'false') + ')">Enregistrer</button></div></div>';   // AJOUTE : validation
    document.body.appendChild(b);   // AJOUTE : affichage
    setTimeout(function(){ var f = document.getElementById(oblige ? 'of_m1' : 'of_m0'); if(f) f.focus(); }, 50);   // AJOUTE : curseur dans le premier champ
  }
  OF.validerMdp = function(oblige){   // SÉCURITÉ : vérification et enregistrement du nouveau mot de passe
    var c = USER && compteDe(USER.login), err = document.getElementById('of_merr'); if(!c) return;   // SÉCURITÉ : compte connecté
    var v = function(k){ var e = document.getElementById(k); return e ? e.value : ''; };   // AJOUTE : lecture d'un champ
    var m0 = v('of_m0'), m1 = v('of_m1'), m2 = v('of_m2');   // SÉCURITÉ : saisies (jamais enregistrées en clair)
    if(!oblige && !verifMdp(c, m0)){ err.textContent = 'Mot de passe actuel incorrect.'; return; }   // SÉCURITÉ : vérification (avec blocage après 5 échecs)
    var pb = controler(m1, m2, oblige ? '' : m0); if(pb){ err.textContent = pb; return; }   // SÉCURITÉ : règles du mot de passe
    if(oblige && verifMdp(c, m1)){ err.textContent = 'Choisissez un mot de passe différent du mot de passe provisoire.'; return; }   // SÉCURITÉ : pas le provisoire
    enregistrerMdp(c, m1);   // SÉCURITÉ : enregistrement haché
    var b = document.getElementById('of_mdp'); if(b) b.remove();   // AJOUTE : fermeture
    toast('Votre mot de passe est enregistré.');   // AJOUTE : confirmation
  };
  OF.changerMdp = function(){ ecranMdp(false); };   // AJOUTE : bouton « Changer mon mot de passe » (tous les comptes)
  function verifierProvisoire(){   // SÉCURITÉ : un compte au mot de passe provisoire doit le changer avant tout
    if(!USER) return;   // AJOUTE : personne de connecté
    var c = compteDe(USER.login);   // SÉCURITÉ : compte enregistré
    if(c && c.provisoire && !document.getElementById('of_mdp')) ecranMdp(true);   // SÉCURITÉ : écran obligatoire
  }
  OF.oublie = function(){   // AJOUTE : lien « Mot de passe oublié ? » de l'écran de connexion
    modal('Mot de passe oublié', '<p>Adressez-vous à l\'administrateur VIGIE de votre établissement : il vous remettra un nouveau mot de passe provisoire.</p>' +   // AJOUTE : message demandé
      '<p class="mute" style="font-size:13px">Vous êtes l\'administrateur VIGIE ? Contactez le service client ERGI SYSTEMS NUMERIC : +241 062 49 77 16 · service-client@ergisystems.com. Il vous remettra un mot de passe provisoire, à changer à la connexion.</p>',   // AJOUTE : contact du service client
      '<button class="btn pri" onclick="closeM()">Compris</button>');   // AJOUTE : fermeture
  };
  /* (SÉCURITÉ : FIN) */

  /* ---------- écran de connexion : lien « Mot de passe oublié ? » ---------- */
  var vLogin0 = window.vLogin;   // AJOUTE : écran de connexion d'origine
  window.vLogin = function(){   // AJOUTE : + lien « Mot de passe oublié ? »
    vLogin0.apply(this, arguments);   // AJOUTE : écran d'origine (hôpital, identifiant, mot de passe, Se connecter)
    try{ var b = document.querySelector('.login form .btn.pri'); if(b && !document.getElementById('of_oubli')) b.insertAdjacentHTML('afterend', '<div style="margin-top:8px;font-size:12px;text-align:right"><a href="#" id="of_oubli" onclick="OF.oublie();return false">Mot de passe oublié ?</a></div>'); }catch(e){}   // AJOUTE : lien sous le bouton
  };

  /* =========================================================
     1. HÔPITAL EN ATTENTE DE VALIDATION
     ========================================================= */
  var connexion0 = window.connexion;   // AJOUTE : connexion d'origine
  window.connexion = function(){   // AJOUTE : après la connexion : état ERGI relu tout de suite
    var r = connexion0.apply(this, arguments);   // AJOUTE : connexion normale
    setTimeout(function(){ try{ if(USER && window.VIGIE_ergi) VIGIE_ergi.lire(); }catch(e){} }, 1500);   // SÉCURITÉ : en attente : seul l'administrateur reste
    return r;   // AJOUTE : résultat d'origine
  };
  var entrerDG0 = window.entrerDG;   // AJOUTE : entrée après le paiement
  window.entrerDG = function(){   // AJOUTE : c'est l'administrateur (créateur de l'hôpital) qui entre
    var a = (S.comptes || []).find(function(c){ return c.role === 'admin'; });   // AJOUTE : compte administrateur
    if(a && S.comptes[0] !== a){ S.comptes.splice(S.comptes.indexOf(a), 1); S.comptes.unshift(a); }   // AJOUTE : l'administrateur en premier
    return entrerDG0.apply(this, arguments);   // AJOUTE : entrée d'origine
  };

  /* =========================================================
     3. DROITS PAR RÔLE (SÉCURITÉ : DÉBUT)
     ========================================================= */
  ROLES.admin.menu = ['dash', 'msg', 'parc', 'pers', 'svc', 'badge', 'borne', 'param', 'adm'];   // SÉCURITÉ : administrateur : pas de Rapports, Paie, Congés
  ROLES.dg.menu = ['dash', 'msg', 'parc', 'rap', 'paie', 'conges', 'svc', 'pers', 'badge', 'borne', 'param'];   // SÉCURITÉ : directeur : tout en lecture, pas d'Administration
  ROLES.drh.menu = ['dash', 'msg', 'pers', 'svc', 'badge', 'paie', 'conges', 'borne', 'rap'];   // SÉCURITÉ : RH : pas de Paramètres, Parcours, Administration
  ROLES.drh.nom = 'Ressources humaines';   // AJOUTE : nom affiché inchangé
  var LECTURE = {   // SÉCURITÉ : pages en consultation seule, par rôle
    admin:{pers:1, svc:1, svcd:1, badge:1},   // SÉCURITÉ : administrateur : personnel et services en lecture, badges à imprimer
    dg:{parc:1, rap:1, paie:1, conges:1, svc:1, svcd:1, pers:1, badge:1, param:1, plan:1},   // SÉCURITÉ : directeur : tout en lecture
    drh:{rap:1}   // SÉCURITÉ : RH : rapports en lecture et export
  };
  function lectureSeule(v){ return !!(USER && LECTURE[USER.role] && LECTURE[USER.role][v === undefined ? VIEW : v]); }   // SÉCURITÉ : la page est-elle en consultation seule ?
  OF.lectureSeule = lectureSeule;   // AJOUTE : utilisé par les tests
  var autorisee0 = window.vueAutorisee;   // SÉCURITÉ : règle d'origine (une page absente du menu est refusée)
  window.vueAutorisee = function(v){   // SÉCURITÉ : + Administration et comptes de l'équipe réservés à l'administrateur
    if(!USER) return true;   // AJOUTE : avant la connexion
    if(!ROLES[USER.role]) return false;   // SÉCURITÉ : rôle inconnu : aucune page
    if((v === 'adm' || v === 'equipe') && USER.role !== 'admin') return false;   // SÉCURITÉ : administrateur seulement
    if(v === 'msg') return true;   // AJOUTE : messagerie pour tous les comptes
    return autorisee0(v);   // SÉCURITÉ : règle du menu
  };
  var EDITION = /^\s*(\+|Ajouter|Modifier|Enregistrer|Supprimer|Importer|Nouveau|Nouvelle|Affecter|Retirer|Valider|Refuser|Créer|Désactiver|Activer|Réactiver|Clôturer|Rouvrir|Remplacer|Générer|Envoyer la demande|Annuler l|Déclarer|Justifier|Enrôler|Choisir un fichier|Télécharger le modèle|Renouveler|Badge express|Libérer|Confirmer|Suivant|Gérer|Changer de formule|Pointer|Vérifier avec la caméra|Utiliser le QR)/i;   // SÉCURITÉ : boutons qui modifient
  function appliquerLecture(){   // SÉCURITÉ : page en consultation seule : bandeau, champs grisés, boutons de modification masqués
    if(!lectureSeule()) return;   // AJOUTE : page modifiable
    var v = document.getElementById('view'); if(!v) return;   // AJOUTE : zone de la page
    var dz = document.getElementById('drop'); if(dz && dz.closest('.card')) dz.closest('.card').style.display = 'none';   // SÉCURITÉ : zone d'import du personnel masquée
    if(!document.getElementById('of_ls')) v.insertAdjacentHTML('afterbegin', '<div class="of-ls" id="of_ls">Consultation seule : vous pouvez consulter' + (VIEW === 'rap' || VIEW === 'paie' ? ', imprimer et exporter' : VIEW === 'badge' ? ' et imprimer' : '') + ' cette page, pas la modifier.</div>');   // SÉCURITÉ : bandeau « Consultation seule »
    [v, document.getElementById('modal')].forEach(function(z){   // SÉCURITÉ : la page et sa fenêtre ouverte
      if(!z) return;   // AJOUTE : pas de fenêtre ouverte
      z.querySelectorAll('input,select,textarea').forEach(function(e){   // SÉCURITÉ : chaque champ
        var h = (e.getAttribute('onchange') || '') + (e.getAttribute('oninput') || '');   // AJOUTE : action du champ
        var modif = e.type === 'file' || /save\(|S\.[a-zA-Z]|RH\.enreg|PP\.(enreg|sauver|maj)/.test(h) || (!h && (e.closest('.form') || /^(f_|rh_|rc_|ad_|eq_|cg_)/.test(e.id || '')));   // SÉCURITÉ : champ qui modifie les données (les filtres de recherche restent utilisables)
        if(modif && !e.disabled){ e.disabled = true; e.classList.add('of-ro'); }   // SÉCURITÉ : champ grisé
      });
      z.querySelectorAll('button,label.btn,a.btn').forEach(function(b){   // SÉCURITÉ : chaque bouton
        if(/Imprimer|Exporter|Télécharger (la|le bulletin|les)|Voir|Fermer|Retour|←/.test(b.textContent)) return;   // AJOUTE : consulter, imprimer, exporter restent possibles
        if(EDITION.test(b.textContent) || (b.tagName === 'LABEL' && b.querySelector('input[type=file]'))) b.style.display = 'none';   // SÉCURITÉ : bouton de modification masqué
      });
    });
  }
  OF.appliquerLecture = appliquerLecture;   // AJOUTE : utilisé par les tests
  var obs = new MutationObserver(function(){ if(USER && lectureSeule()) appliquerLecture(); });   // SÉCURITÉ : les parties redessinées (onglets, fenêtres) restent en consultation seule
  obs.observe(document.body, {childList:true, subtree:true});   // AJOUTE : surveillance de la page
  function garder(nom, permis, objet){   // SÉCURITÉ : une fonction de modification refuse les rôles non autorisés, quel que soit le chemin d'accès
    var o = objet || window, f = o[nom]; if(typeof f !== 'function') return;   // AJOUTE : fonction présente ?
    o[nom] = function(){   // SÉCURITÉ : fonction gardée
      if(USER && permis.indexOf(USER.role) < 0){ toast('Consultation seule : votre compte ne peut pas faire cette modification.'); return; }   // SÉCURITÉ : refus
      return f.apply(this, arguments);   // AJOUTE : rôle autorisé
    };
  }
  ['editer', 'enreg', 'suppr', 'ajouter', 'retirer', 'editerBadge', 'enregBadge', 'badgeExpress', 'importer', 'integrer'].forEach(function(n){ garder(n, ['drh']); });   // SÉCURITÉ : personnel, services, badges : RH seulement
  ['logoUp'].forEach(function(n){ garder(n, ['admin']); });   // SÉCURITÉ : Paramètres : administrateur seulement
  ['ajouterCompte', 'basculerCompte', 'supprCompte', 'confirmerSupprCompte'].forEach(function(n){ garder(n, ['admin']); });   // SÉCURITÉ : comptes : administrateur seulement
  if(window.VG) ['ajouter', 'basculer', 'regenConfirmer', 'regenerer', 'supprimerHopital'].forEach(function(n){ garder(n, ['admin'], VG); });   // SÉCURITÉ : Administration : administrateur seulement
  if(window.RH) ['enregElements', 'cloturer', 'cloturerOk', 'rouvrir', 'rouvrirOk', 'editerFiche', 'enregFiche', 'ajAvance', 'annulerAvance', 'enregConfig', 'reliquat', 'reliquatOk', 'validerConge', 'refuserConge', 'refuserOk', 'retirerConge'].forEach(function(n){ garder(n, ['drh'], RH); });   // SÉCURITÉ : paie et validation des congés : RH seulement
  if(window.RH) garder('demander', ['drh', 'chef', 'major'], RH);   // SÉCURITÉ : demande de congé : RH, chef, major (pas le directeur)
  /* (SÉCURITÉ : FIN) */

  /* ---------- rendu : refus d'accès, consultation seule, mot de passe provisoire ---------- */
  var render0 = window.render;   // AJOUTE : rendu d'origine
  var ANCIENS = false;   // AJOUTE : liste des comptes : actifs (faux) ou anciens comptes (vrai)
  window.render = function(){   // AJOUTE : rendu 0.9.5
    if(USER && VIEW && ROLES[USER.role] && !window.vueAutorisee(VIEW)){ VIEW = ROLES[USER.role].menu[0]; try{ toast("Cette page n'est pas accessible avec votre compte."); }catch(e){} }   // SÉCURITÉ : page refusée même sans passer par le menu
    var tous = null;   // AJOUTE : liste complète des comptes (Administration)
    if(USER && VIEW === 'adm' && S.comptes){ tous = S.comptes; S.comptes = tous.filter(function(c){ return ANCIENS ? c.actif === false : c.actif !== false; }); }   // AJOUTE : actifs ou anciens comptes seulement
    try{ render0.apply(this, arguments); }   // AJOUTE : rendu d'origine
    finally{ if(tous) S.comptes = tous; }   // AJOUTE : liste complète rétablie
    try{ if(USER && VIEW === 'adm') decorerAdmin(); }catch(e){}   // AJOUTE : boutons « Anciens comptes » et « Supprimer »
    try{ appliquerLecture(); }catch(e){}   // SÉCURITÉ : consultation seule
    try{ verifierProvisoire(); }catch(e){}   // SÉCURITÉ : mot de passe provisoire à changer
    try{ boutonMdp(); }catch(e){}   // AJOUTE : icône « Changer mon mot de passe »
    try{ appliquerSorties(); }catch(e){}   // AJOUTE : départs arrivés à leur date
  };
  function boutonMdp(){   // AJOUTE : « Changer mon mot de passe » : icône clé dans l'en-tête, à côté des messages (ordinateur et téléphone)
    if(!USER || document.getElementById('of_cle')) return;   // AJOUTE : déjà présent, ou personne de connecté
    var m = document.getElementById('ms_env_top'); if(!m) return;   // AJOUTE : enveloppe des messages (en-tête)
    m.insertAdjacentHTML('beforebegin', '<button class="btn sm ibbtn" style="margin-right:6px" id="of_cle" title="Changer mon mot de passe" aria-label="Changer mon mot de passe" onclick="OF.changerMdp()"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 14a3 3 0 1 1 3-3 3 3 0 0 1-3 3zm5.6-4A6 6 0 1 0 12.6 14H16v3h3v-3h2v-4z"/></svg></button>');   // AJOUTE : bouton pour tous les comptes
  }
  setInterval(function(){ try{ boutonMdp(); }catch(e){} }, 1000);   // AJOUTE : remis si l'en-tête est redessiné

  /* =========================================================
     7. DÉPARTS
     ========================================================= */
  var MOTIFS_SORTIE = ['Départ volontaire', 'Fin de contrat', 'Retraite', 'Décès', 'Mutation', 'Licenciement', 'Autre'];   // AJOUTE : motifs de sortie (RH)
  var MOTIFS_COMPTE = ['Suspension temporaire', 'Départ', 'Autre'];   // AJOUTE : motifs de désactivation (administrateur)
  function sorti(p){ return !!(p && p.sortie && p.sortie.date && p.sortie.date <= auj()); }   // AJOUTE : la personne a quitté l'établissement
  OF.sorti = sorti;   // AJOUTE : utilisé par les tests
  var actif0 = window.actif;   // AJOUTE : validité d'origine (dates de validité)
  window.actif = function(p){ return sorti(p) ? false : actif0(p); };   // SÉCURITÉ : badge d'une personne sortie : plus valable
  function appliquerSorties(){   // AJOUTE : à la date de sortie : service libéré, comptes désactivés
    if(!S || !S.personnel || !USER) return;   // AJOUTE : rien à faire hors connexion
    var fait = false;   // AJOUTE : modification à enregistrer ?
    S.personnel.forEach(function(p){   // AJOUTE : chaque personne
      if(!sorti(p) || p.sortie.fait) return;   // AJOUTE : pas encore sortie, ou déjà traitée
      p.sortie.fait = new Date().toISOString(); p.sortie.sid = p.serviceId || p.sortie.sid || null; p.serviceId = null;   // AJOUTE : service gardé dans l'historique, retiré des listes actives
      (S.services || []).forEach(function(s){ if(s.chef === p.id) s.chef = null; if(s.major === p.id) s.major = null; });   // AJOUTE : n'est plus chef ni major
      (S.comptes || []).forEach(function(c){   // SÉCURITÉ : comptes de la personne désactivés automatiquement
        if(c.pid !== p.id || c.actif === false || c.role === 'admin') return;   // AJOUTE : autre personne, ou déjà désactivé
        c.actif = false; c.desactivation = {motif:'Départ (' + p.sortie.motif + ')', par:'VIGIE (date de sortie)', le:new Date().toISOString()};   // SÉCURITÉ : connexion impossible
        journal('Compte désactivé automatiquement : ' + c.nom + ' (sorti le ' + fr(p.sortie.date) + ')');   // AJOUTE : journal
      });
      journal('Sortie effective : ' + p.prenom + ' ' + p.nom + ' le ' + fr(p.sortie.date) + ' (' + p.sortie.motif + ')');   // AJOUTE : journal
      fait = true;   // AJOUTE : à enregistrer
    });
    if(fait) save();   // AJOUTE : enregistrement
  }
  OF.appliquerSorties = appliquerSorties;   // AJOUTE : utilisé par les tests
  setInterval(function(){ try{ appliquerSorties(); }catch(e){} }, 60000);   // AJOUTE : vérification chaque minute
  function aHistorique(p){   // AJOUTE : la fiche a-t-elle un historique ?
    var id = p.id;   // AJOUTE : identifiant de la fiche
    return (S.pointages || []).some(function(x){ return x.pid === id; }) || (S.absences || []).some(function(x){ return x.pid === id; }) ||   // AJOUTE : pointages, absences
      (S.retards || []).some(function(x){ return x.pid === id; }) || (S.conges || []).some(function(x){ return x.pid === id; }) ||   // AJOUTE : retards, congés
      (S.comptes || []).some(function(c){ return c.pid === id; }) || !!p.badge ||   // AJOUTE : compte ou badge
      !!(S.dejaPointe && S.dejaPointe[id]);   // AJOUTE 0.9.6 : pointages archivés (plus de 14 jours)
  }
  var suppr0 = window.suppr;   // AJOUTE : suppression d'origine d'une fiche
  window.suppr = function(id){   // AJOUTE : jamais de suppression d'une fiche avec un historique
    var p = S.personnel.find(function(x){ return x.id === id; }); if(!p) return;   // AJOUTE : fiche
    if(aHistorique(p)) return toast('Cette fiche a un historique : elle ne peut pas être supprimée. Enregistrez plutôt une date de sortie.');   // AJOUTE : refus
    if(!confirmReset()) return;   // AJOUTE : second clic pour confirmer
    journal('Fiche supprimée (jamais utilisée) : ' + p.prenom + ' ' + p.nom + ', par ' + USER.nom);   // AJOUTE : journal
    return suppr0(id);   // AJOUTE : suppression
  };
  garder('suppr', ['drh']);   // SÉCURITÉ : RH seulement
  var editer0 = window.editer;   // AJOUTE : formulaire de fiche (déjà gardé : RH seulement)
  window.editer = function(id){   // AJOUTE : + dispense de pointage (DG) et date de sortie
    var r = editer0.apply(this, arguments);   // AJOUTE : formulaire d'origine
    try{
      var p = id && S.personnel.find(function(x){ return x.id === id; }), f = document.querySelector('#modal .form');   // AJOUTE : fiche et formulaire
      if(!p || !f || role() !== 'drh') return r;   // AJOUTE : RH seulement, fiche existante
      if(p.poste === 'Directeur général') f.insertAdjacentHTML('beforeend', '<label class="full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="of_disp" style="width:auto" ' + (p.dispense ? 'checked' : '') + '> Dispensé de pointage (jamais affiché absent ni en retard ; peut toujours badger)</label>');   // AJOUTE : case réservée à la fiche du directeur général
      var so = p.sortie || {};   // AJOUTE : sortie déjà enregistrée
      f.insertAdjacentHTML('beforeend', '<label>Date de sortie<input type="date" id="of_sdate" value="' + esc(so.date || '') + '"></label>' +   // AJOUTE : date de sortie
        '<label>Motif de sortie<select id="of_smotif"><option value="">Choisir…</option>' + MOTIFS_SORTIE.map(function(m){ return '<option ' + (so.motif === m ? 'selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>');   // AJOUTE : motif de sortie
      var del = document.querySelector('#modal .ft .btn.dan'); if(del && aHistorique(p)) del.style.display = 'none';   // AJOUTE : « Supprimer » masqué si la fiche a un historique
    }catch(e){}
    return r;   // AJOUTE : résultat d'origine
  };
  garder('editer', ['drh']);   // SÉCURITÉ : RH seulement
  var enreg0 = window.enreg;   // AJOUTE : enregistrement d'origine de la fiche
  window.enreg = function(id){   // AJOUTE : + dispense et sortie (après un enregistrement réussi)
    var g = function(k){ var e = document.getElementById(k); return e ? (e.type === 'checkbox' ? e.checked : e.value) : undefined; };   // AJOUTE : lecture d'un champ
    var disp = g('of_disp'), sd = g('of_sdate'), sm = g('of_smotif'), avant = S.journal[0];   // AJOUTE : valeurs saisies
    if(sd && !sm) return toast('Choisissez le motif de sortie.');   // AJOUTE : motif obligatoire
    var r = enreg0.apply(this, arguments);   // AJOUTE : enregistrement d'origine
    var p = id && S.personnel.find(function(x){ return x.id === id; });   // AJOUTE : fiche enregistrée
    if(!p || S.journal[0] === avant) return r;   // AJOUTE : fiche non enregistrée (champ manquant) : rien de plus
    var modif = false;   // AJOUTE : à enregistrer ?
    if(disp !== undefined && !!disp !== !!p.dispense){   // AJOUTE : case « Dispensé de pointage » changée
      p.dispense = !!disp; (p.dispenseHist = p.dispenseHist || []).push({etat:!!disp, par:USER.nom, le:new Date().toISOString()});   // AJOUTE : historique de la case
      journal('Dispense de pointage ' + (disp ? 'cochée' : 'décochée') + ' pour ' + p.prenom + ' ' + p.nom + ', par ' + USER.nom); modif = true;   // AJOUTE : journal (qui, quand)
    }
    if(sd !== undefined && (sd || '') !== ((p.sortie && p.sortie.date) || '')){   // AJOUTE : date de sortie changée
      if(sd){ p.sortie = {date:sd, motif:sm, par:USER.nom, le:new Date().toISOString()}; journal('Date de sortie enregistrée pour ' + p.prenom + ' ' + p.nom + ' : ' + fr(sd) + ' (' + sm + '), par ' + USER.nom); }   // AJOUTE : sortie enregistrée
      else if(p.sortie && !p.sortie.fait){ delete p.sortie; journal('Date de sortie retirée pour ' + p.prenom + ' ' + p.nom + ', par ' + USER.nom); }   // AJOUTE : sortie annulée avant sa date
      modif = true;   // AJOUTE : à enregistrer
    }
    if(modif){ save(); appliquerSorties(); render(); }   // AJOUTE : enregistrement
    return r;   // AJOUTE : résultat d'origine
  };
  garder('enreg', ['drh']);   // SÉCURITÉ : RH seulement
  var fiche0 = window.fiche;   // AJOUTE : fiche d'origine (fenêtre)
  window.fiche = function(id){   // AJOUTE : + « Sorti(e) le … »
    var r = fiche0.apply(this, arguments);   // AJOUTE : fiche d'origine
    try{ var p = S.personnel.find(function(x){ return x.id === id; }), bd = document.querySelector('#modal .bd'); if(p && p.sortie && bd) bd.insertAdjacentHTML('afterbegin', '<div class="of-attente">Sorti(e) le ' + esc(fr(p.sortie.date)) + ' · ' + esc(p.sortie.motif || '') + (p.sortie.sid ? ' · dernier service : ' + esc(svcNom(p.sortie.sid)) : '') + '</div>'); }catch(e){}   // AJOUTE : mention de sortie
    return r;   // AJOUTE : résultat d'origine
  };
  var PF = 'actifs';   // AJOUTE : filtre de la liste du personnel : actifs ou sortis
  OF.filtrePers = function(v){ PF = v; tabPers(); };   // AJOUTE : changement de filtre
  var tabPers0 = window.tabPers;   // AJOUTE : liste d'origine du personnel
  window.tabPers = function(){   // AJOUTE : personnel sorti caché des listes actives
    var pa = document.getElementById('pa');   // AJOUTE : filtre « affectés » existant
    if(pa && !document.getElementById('of_pf')) pa.insertAdjacentHTML('afterend', '<select class="search" id="of_pf" onchange="OF.filtrePers(this.value)"><option value="actifs">Personnel actif</option><option value="sortis">Anciens comptes / personnel sorti</option></select>');   // AJOUTE : filtre « Anciens comptes / personnel sorti »
    var tous = S.personnel;   // AJOUTE : liste complète
    S.personnel = tous.filter(function(p){ return PF === 'sortis' ? !!p.sortie : !sorti(p); });   // AJOUTE : liste filtrée le temps de l'affichage
    try{ tabPers0.apply(this, arguments); } finally { S.personnel = tous; }   // AJOUTE : liste complète rétablie
    if(PF === 'sortis') document.querySelectorAll('#ptab a[onclick^="fiche("]').forEach(function(a){ var m = /fiche\('([^']+)'/.exec(a.getAttribute('onclick')), p = m && S.personnel.find(function(x){ return x.id === m[1]; }); if(p && p.sortie) a.insertAdjacentHTML('afterend', '<span class="of-sorti">(sorti le ' + esc(fr(p.sortie.date)) + ')</span>'); });   // AJOUTE : « (sorti le …) »
  };

  /* ---------- comptes : désactivation avec motif, anciens comptes, suppression limitée ---------- */
  function basculerAvecMotif(nom, objet){   // AJOUTE : désactiver demande un motif ; réactiver est possible
    var o = objet || window, f = o[nom]; if(typeof f !== 'function') return;   // AJOUTE : fonction d'origine
    o[nom] = function(login){   // AJOUTE : bascule actif / désactivé
      var c = compteDe(login); if(!c) return;   // AJOUTE : compte
      if(OF._passe) return f.apply(this, arguments);   // AJOUTE : motif déjà choisi : désactivation directe
      if(c.actif === false){ var r = f.apply(this, arguments); if(c.actif !== false){ delete c.desactivation; journal('Compte réactivé : ' + c.nom + ', par ' + USER.nom); save(); } return r; }   // AJOUTE : réactivation (journal)
      OF._bascule = function(){ OF._passe = true; try{ return f.call(o, login); } finally { OF._passe = false; } };   // AJOUTE : désactivation après le choix du motif (sans redemander)
      modal('Désactiver le compte de ' + esc(c.nom), '<div class="form"><label class="full">Motif<select id="of_dmotif">' + MOTIFS_COMPTE.map(function(m){ return '<option>' + m + '</option>'; }).join('') + '</select></label><label class="full">Précision (facultatif)<input id="of_dprec" maxlength="120"></label></div><p class="mute" style="font-size:13px">Le compte ne pourra plus se connecter. Il reste dans l\'historique et peut être réactivé.</p>',   // AJOUTE : choix du motif
        '<button class="btn" onclick="closeM()">Annuler</button><button class="btn dan" onclick="OF.desactiverOk(\'' + esc(login) + '\')">Désactiver</button>');   // AJOUTE : confirmation
    };
  }
  OF.desactiverOk = function(login){   // AJOUTE : désactivation confirmée
    var c = compteDe(login); if(!c || USER.role !== 'admin') return closeM();   // SÉCURITÉ : administrateur seulement
    var m = document.getElementById('of_dmotif').value, pr = document.getElementById('of_dprec').value.trim();   // AJOUTE : motif et précision
    closeM(); OF._bascule();   // AJOUTE : désactivation d'origine
    if(c.actif === false){ c.desactivation = {motif:m + (pr ? ' : ' + pr : ''), par:USER.nom, le:new Date().toISOString()}; journal('Motif de la désactivation de ' + c.nom + ' : ' + c.desactivation.motif + ', par ' + USER.nom); save(); render(); }   // AJOUTE : motif enregistré (qui, quand, pourquoi)
  };
  basculerAvecMotif('basculer', window.VG); basculerAvecMotif('basculerCompte');   // AJOUTE : Administration et comptes de l'équipe
  garder('basculer', ['admin'], window.VG); garder('basculerCompte', ['admin']);   // SÉCURITÉ : administrateur seulement
  function jamaisUtilise(c){   // AJOUTE : compte jamais utilisé (aucune connexion, aucun historique)
    if(c.role === 'admin' || c.mdpChangeLe || c.derniereConnexion) return false;   // AJOUTE : compte principal, ou déjà utilisé
    var j = S.journal || [];   // AJOUTE : journal
    if(j.some(function(e){ return e.txt && (e.txt.indexOf('Connexion : ' + c.nom + ' (') === 0 || e.txt.indexOf(', par ' + c.nom) > -1); })) return false;   // AJOUTE : connexion ou action enregistrée
    return true;   // AJOUTE : jamais connecté (un message suppose une connexion) : jamais utilisé
  }
  OF.jamaisUtilise = jamaisUtilise;   // AJOUTE : utilisé par les tests
  OF.supprimerCompte = function(login){   // AJOUTE : suppression réelle d'un compte jamais utilisé
    var c = compteDe(login); if(!c || USER.role !== 'admin') return;   // SÉCURITÉ : administrateur seulement
    if(!jamaisUtilise(c)) return toast('Ce compte a déjà servi : il ne peut pas être supprimé. Désactivez-le.');   // AJOUTE : refus
    modal('Supprimer ce compte ?', '<p>Le compte de <b>' + esc(c.nom) + '</b> n\'a jamais été utilisé. Il sera supprimé définitivement. Sa fiche reste dans le personnel.</p>',   // AJOUTE : confirmation
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn dan" onclick="OF.supprimerCompteOk(\'' + esc(login) + '\')">Supprimer</button>');   // AJOUTE : boutons
  };
  OF.supprimerCompteOk = function(login){   // AJOUTE : suppression confirmée
    var c = compteDe(login); if(!c || USER.role !== 'admin' || !jamaisUtilise(c)) return closeM();   // SÉCURITÉ : nouvelle vérification
    S.comptes.splice(S.comptes.indexOf(c), 1);   // AJOUTE : suppression
    journal('Compte supprimé (jamais utilisé) : ' + c.nom + ', par ' + USER.nom);   // AJOUTE : journal (qui, quand)
    save(); closeM(); render(); toast('Compte supprimé.');   // AJOUTE : enregistrement
  };
  var supprC0 = window.supprCompte;   // AJOUTE : ancienne suppression (comptes de l'équipe)
  window.supprCompte = function(login){ return OF.supprimerCompte(login); };   // AJOUTE : même règle partout
  window.confirmerSupprCompte = function(login){ return OF.supprimerCompteOk(login); };   // AJOUTE : même règle partout
  OF.anciens = function(v){ ANCIENS = !!v; render(); };   // AJOUTE : filtre « Anciens comptes »
  function decorerAdmin(){   // AJOUTE : page Administration : filtre et boutons
    var h = Array.prototype.find.call(document.querySelectorAll('#view .card h2'), function(x){ return x.textContent === 'Tous les comptes'; });   // AJOUTE : carte des comptes
    if(h && !document.getElementById('of_anc')) h.insertAdjacentHTML('afterend', '<div id="of_anc" style="margin:-4px 0 8px"><button class="btn sm' + (ANCIENS ? '' : ' pri') + '" onclick="OF.anciens(false)">Comptes actifs</button> <button class="btn sm' + (ANCIENS ? ' pri' : '') + '" onclick="OF.anciens(true)">Anciens comptes / personnel sorti</button></div>');   // AJOUTE : filtre
    document.querySelectorAll('#view button[onclick^="VG.regenConfirmer("]').forEach(function(b){   // AJOUTE : ligne de chaque compte
      var m = /VG\.regenConfirmer\('([^']+)'/.exec(b.getAttribute('onclick')), c = m && compteDe(m[1]); if(!c) return;   // AJOUTE : compte de la ligne
      if(jamaisUtilise(c) && !b.parentNode.querySelector('.of-sup')) b.parentNode.insertAdjacentHTML('beforeend', '<button class="btn sm dan of-sup" onclick="OF.supprimerCompte(\'' + esc(c.login) + '\')">Supprimer</button>');   // AJOUTE : « Supprimer » (jamais utilisé)
      if(c.actif === false && c.desactivation){ var td = b.closest('tr') && b.closest('tr').children[4]; if(td && !td.querySelector('.of-mot')) td.insertAdjacentHTML('beforeend', '<div class="mute of-mot" style="font-size:11px">' + esc(c.desactivation.motif) + ' · ' + esc(fr(c.desactivation.le.slice(0, 10))) + '</div>'); }   // AJOUTE : motif affiché
    });
  }
  var regen0 = window.VG && VG.regenerer;   // AJOUTE : « Nouveau mot de passe » d'origine
  if(regen0) VG.regenerer = function(login){   // SÉCURITÉ : le nouveau mot de passe est provisoire (à changer à la connexion)
    var avant = S.journal[0], r = regen0.apply(this, arguments), c = compteDe(login);   // AJOUTE : génération d'origine
    if(c && S.journal[0] !== avant){ S.journal[0].txt = 'Nouveau mot de passe provisoire créé par ' + USER.nom + ' pour ' + c.nom; save(); }   // SÉCURITÉ : journal sans le mot de passe
    return r;   // AJOUTE : résultat d'origine
  };
  if(window.VG) garder('regenerer', ['admin'], VG);   // SÉCURITÉ : administrateur seulement

  /* =========================================================
     6. BORNE
     ========================================================= */
  var POLE_ADMIN = 'Pôle Administration et support';   // AJOUTE : services administratifs (pointage RH)
  function svcAdmin(sid){ var s = (S.services || []).find(function(x){ return x.id === sid; }); return !!(s && s.pole === POLE_ADMIN); }   // AJOUTE : service administratif ?
  function idsPole(pole){ return (S.services || []).filter(function(s){ return s.pole === pole; }).map(function(s){ return s.id; }); }   // AJOUTE : services d'un pôle
  OF.choisirBorne = function(v){   // AJOUTE : choix de la borne au lancement (un service ou plusieurs)
    BORNE.pid = null;   // AJOUTE : aucune personne choisie
    if(v.indexOf('*') === 0){ BORNE.groupe = v; BORNE.sids = idsPole(v.slice(1)); BORNE.sid = BORNE.sids[0]; }   // AJOUTE : borne multi-services (ex. « Borne de l'administration »)
    else { BORNE.groupe = null; BORNE.sids = null; BORNE.sid = v; }   // AJOUTE : borne d'un seul service
    vBorne();   // AJOUTE : réaffichage
  };
  var vBorne0 = window.vBorne;   // AJOUTE : borne d'origine
  window.vBorne = function(){   // AJOUTE : borne multi-services, RH limitée aux services administratifs
    var rh = role() === 'drh';   // AJOUTE : compte RH ?
    if(rh && !svcAdmin(BORNE.sid)){ BORNE.sid = idsPole(POLE_ADMIN)[0]; BORNE.sids = null; BORNE.groupe = null; }   // SÉCURITÉ : la RH ne pointe que les services administratifs
    var r = vBorne0.apply(this, arguments);   // AJOUTE : borne d'origine
    try{
      if(!estService()){   // AJOUTE : administrateur, directeur ou RH : choix de la borne
        var sel = document.querySelector('#door select.search');   // AJOUTE : choix du service d'origine
        var svcs = (S.services || []).filter(function(s){ return !rh || s.pole === POLE_ADMIN; });   // SÉCURITÉ : RH : services administratifs seulement
        var poles = rh ? [POLE_ADMIN] : SERVICES.map(function(x){ return x[0]; });   // AJOUTE : pôles proposés
        var opts = poles.map(function(p){ var v = '*' + p; return '<option value="' + esc(v) + '" ' + (BORNE.groupe === v ? 'selected' : '') + '>' + esc(p === POLE_ADMIN ? "Borne de l'administration (tous les services administratifs)" : 'Borne du ' + p.replace(/^Pôle /, 'pôle ') + ' (tous ses services)') + '</option>'; }).join('') +   // AJOUTE : bornes multi-services
          svcs.map(function(s){ return '<option value="' + s.id + '" ' + (!BORNE.groupe && s.id === BORNE.sid ? 'selected' : '') + '>' + esc(s.nom) + '</option>'; }).join('');   // AJOUTE : un service
        if(sel) sel.outerHTML = '<select class="search" style="max-width:340px" onchange="OF.choisirBorne(this.value)">' + opts + '</select>';   // AJOUTE : nouveau choix
      }
      var ok = function(p){ return p && (!rh || svcAdmin(p.serviceId)) && !sorti(p); };   // SÉCURITÉ : personnes que ce compte peut pointer
      document.querySelectorAll('#blist .pick').forEach(function(el){ var m = /BORNE\.pid='([^']+)'/.exec(el.getAttribute('onclick') || ''); var p = m && S.personnel.find(function(x){ return x.id === m[1]; }); if(!ok(p)) el.remove(); });   // SÉCURITÉ : autres personnes retirées de la liste
    }catch(e){}
    return r;   // AJOUTE : résultat d'origine
  };
  var passage0 = window.enregistrerPassage;   // AJOUTE : enregistrement d'origine d'un passage
  function refuser(p, motif, mode){   // SÉCURITÉ : passage refusé (même affichage que la borne d'origine)
    var door = document.getElementById('door'); if(door) door.classList.add('ko');   // AJOUTE : porte en rouge
    try{ resultat(false, 'Accès refusé', motif, p); }catch(e){}   // AJOUTE : message à l'écran
    journal('Refus à ' + hm(T) + ' : ' + p.prenom + ' ' + p.nom + ' – ' + motif + ' (' + mode + ')'); save();   // AJOUTE : journal
    return false;   // AJOUTE : refusé
  }
  window.enregistrerPassage = function(p, mode){   // AJOUTE : contrôles 0.9.5 avant l'enregistrement
    if(sorti(p)) return refuser(p, 'Badge invalide : a quitté l\'établissement le ' + fr(p.sortie.date), mode);   // SÉCURITÉ : badge d'une personne sortie refusé
    if(role() === 'drh' && !svcAdmin(p.serviceId)) return refuser(p, 'La RH pointe seulement les services administratifs', mode);   // SÉCURITÉ : RH limitée
    if(BORNE.sids && BORNE.sids.indexOf(p.serviceId) > -1) BORNE.sid = p.serviceId;   // AJOUTE : borne multi-services : le service de la personne est accepté
    var ok = passage0.call(this, p, mode);   // AJOUTE : enregistrement d'origine
    if(ok && /^Pointé par /.test(mode || '')){ var x = S.pointages[S.pointages.length - 1]; journal((x && x.type === 'sortie' ? 'Sortie' : 'Entrée') + ' de ' + p.prenom + ' ' + p.nom + ' à ' + hm(T) + ', pointé par ' + USER.nom); save(); }   // AJOUTE : « pointé par » dans le journal et les rapports
    return ok;   // AJOUTE : résultat
  };
  OF.pointerResponsable = function(){   // AJOUTE : « Pointage par le responsable » (remplace la simulation)
    var p = S.personnel.find(function(x){ return x.id === BORNE.pid; }); if(!p) return toast('Choisissez une personne dans la liste.');   // AJOUTE : personne choisie
    zoneVerif(etapes(2));   // AJOUTE : zone de résultat de la borne
    enregistrerPassage(p, 'Pointé par ' + USER.nom);   // AJOUTE : passage marqué « pointé par »
  };
  var statut0 = window.statut;   // AJOUTE : statut de présence d'origine
  ST.dispense = {nom:'Dispensé de pointage', c:'#c9d2db', h:'#c9d2db', txt:"Dispensé de pointage : jamais affiché absent ni en retard."};   // AJOUTE : statut du directeur dispensé
  window.statut = function(p){   // AJOUTE : directeur dispensé : jamais absent, en retard ni à relever
    var r = statut0(p);   // AJOUTE : statut d'origine
    if(!p || !p.dispense) return r;   // AJOUTE : personne non dispensée
    if(r.k === 'absent' || r.k === 'attente') return {k:'dispense'};   // AJOUTE : pas de pointage : ni absent ni en attente
    if(r.retard) r = Object.assign({}, r, {retard:0});   // AJOUTE : jamais en retard
    if(r.k === 'retard') r.k = 'ok';   // AJOUTE : présent
    if(r.k === 'alerte') r.k = 'sup';   // AJOUTE : jamais d'alerte rouge
    return r;   // AJOUTE : statut corrigé
  };
  var logRetard0 = window.logRetard;   // AJOUTE : enregistrement d'origine des retards
  window.logRetard = function(p){ if(p && p.dispense) return; return logRetard0(p); };   // AJOUTE : aucun retard pour le directeur dispensé

  /* =========================================================
     8. MESSAGERIE : appui long sur un message (téléphone)
     ========================================================= */
  var appui = null;   // AJOUTE : minuterie de l'appui long
  document.addEventListener('touchstart', function(e){ var m = e.target.closest && e.target.closest('.msgm[data-info]'); if(!m) return; appui = setTimeout(function(){ toast(m.getAttribute('data-info')); }, 550); }, {passive:true});   // AJOUTE : appui long : date et heure complètes (et lecture)
  ['touchend', 'touchmove', 'touchcancel'].forEach(function(t){ document.addEventListener(t, function(){ clearTimeout(appui); }, {passive:true}); });   // AJOUTE : appui relâché

  /* ---------- version ---------- */
  try{ var f = document.querySelector('.side .foot'); if(f) f.textContent = 'VIGIE · Version ' + VERSION; }catch(e){}   // AJOUTE : version affichée
  OF.version = VERSION;   // AJOUTE : version (tests)
  try{ if(USER) render(); }catch(e){}   // AJOUTE : session déjà ouverte : règles 0.9.5 appliquées tout de suite
})();   // AJOUTE : fin du module
