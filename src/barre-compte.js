/* AJOUTE 1.1 SIH (21/12/2026, demande d'Eric) : BARRE LATÉRALE
   1. Compte du directeur général (dg) : menus masqués dans la barre latérale (Paie, Congés, Services,
      Personnel, Badges, Interventions, Rendez-vous, Stocks et commandes, Kinésithérapie et psychologie).
      Les pages restent accessibles par leurs liens (tableau de bord, plan de l'hôpital) : aucun droit retiré.
   2. Tous les comptes : tout en bas de la barre latérale, le compte connecté (noms et prénoms, fonction)
      avec les boutons « Aide » et « Se déconnecter » (avant : « Quitter », nom et rôle au-dessus de la version).
   Module ajouté par src/build.py en dernier (après dg-tableau.js) : il enveloppe nav() et render(). */
(function(){
  'use strict';
  if(typeof window === 'undefined') return;   // AJOUTE 1.1 : navigateur seulement
  var BC = window.BC = {};   // AJOUTE 1.1 : fonctions publiques (tests)

  /* ---------- 1. menus masqués pour le DG ---------- */
  var MASQUES_DG = ['paie', 'conges', 'svc', 'pers', 'badge', 'tic', 'rdv', 'stk', 'kps'];   // AJOUTE 1.1 : Paie, Congés, Services, Personnel, Badges, Interventions, Rendez-vous, Stocks et commandes, Kinésithérapie et psychologie
  BC.masquesDG = MASQUES_DG;   // AJOUTE 1.1
  function masquerMenusDG(){
    if(!(typeof USER !== 'undefined' && USER && USER.role === 'dg')) return;   // AJOUTE 1.1 : compte DG seulement
    document.querySelectorAll('#nav button').forEach(function(b){   // AJOUTE 1.1
      var m = /go\('([^']+)'\)/.exec(b.getAttribute('onclick') || '');   // AJOUTE 1.1 : page ouverte par le bouton
      if(m && MASQUES_DG.indexOf(m[1]) > -1) b.remove();   // AJOUTE 1.1 : bouton retiré du menu (la page n'est pas interdite)
    });
  }
  var navBC0 = window.nav;   // AJOUTE 1.1 : menu d'origine (base + modules)
  window.nav = function(){
    var r = navBC0.apply(this, arguments);   // AJOUTE 1.1
    try{ masquerMenusDG(); }catch(e){}   // AJOUTE 1.1
    return r;   // AJOUTE 1.1
  };

  /* ---------- 2. compte connecté en bas de la barre latérale ---------- */
  var FONCTIONS = {admin:'Administrateur', dg:'Directeur général', drh:'Responsable des ressources humaines'};   // AJOUTE 1.1 : intitulés courts (la description de ces comptes décrit leurs droits, pas leur fonction)
  function esc2(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }   // AJOUTE 1.1 : texte sûr dans le HTML
  BC.fonction = function(){
    if(typeof USER === 'undefined' || !USER) return '';   // AJOUTE 1.1
    var c = null; try{ c = (S.comptes || []).find(function(x){ return x.login === USER.login; }) || null; }catch(e){}   // AJOUTE 1.1 : compte complet (spécialité, service…)
    var svc = (c && c.svc) || USER.svc || '';   // AJOUTE 1.1
    if(FONCTIONS[USER.role]) return FONCTIONS[USER.role];   // AJOUTE 1.1
    if(USER.role === 'chef') return 'Chef de service' + (svc ? ' · ' + svc : '');   // AJOUTE 1.1
    if(USER.role === 'major') return 'Major' + (svc ? ' · ' + svc : '');   // AJOUTE 1.1
    var d = ''; try{ d = window.descCompte(c || USER) || ''; }catch(e){}   // AJOUTE 1.1 : fonction décrite par les modules (médecin et spécialité, caisse, infirmier…)
    if(!d){ try{ d = ROLES[USER.role].nom; }catch(e){} }   // AJOUTE 1.1 : à défaut, le nom du rôle
    d = String(d).replace(/^Parcours du patient : /, '');   // AJOUTE 1.1 : « Parcours du patient : Caisse » -> « Caisse » (le poste suffit)
    return d;   // AJOUTE 1.1
  };
  BC.compte = function(){
    var who = document.getElementById('who'); if(!who || typeof USER === 'undefined' || !USER) return;   // AJOUTE 1.1
    var side = who.parentNode, foot = side && side.querySelector('.foot');   // AJOUTE 1.1
    if(foot && foot.nextElementSibling !== who && side.lastElementChild !== who) side.appendChild(who);   // AJOUTE 1.1 : le compte passe tout en bas, sous la version
    who.classList.add('bc-who');   // AJOUTE 1.1
    who.innerHTML = '<div class="bc-id"><b class="bc-nom">' + esc2(USER.nom) + '</b><span class="bc-fct">' + esc2(BC.fonction()) + '</span></div>' +   // AJOUTE 1.1 : noms et prénoms + fonction
      '<div class="bc-btns"><button class="btn sm" onclick="aide()">Aide</button><button class="btn sm" onclick="deconnexion()">Se déconnecter</button></div>';   // AJOUTE 1.1 : « Se déconnecter » (avant : « Quitter »)
  };
  var renderBC0 = window.render;   // AJOUTE 1.1 : affichage d'origine
  window.render = function(){
    var r = renderBC0.apply(this, arguments);   // AJOUTE 1.1
    try{ BC.compte(); }catch(e){}   // AJOUTE 1.1
    return r;   // AJOUTE 1.1
  };
  /* téléphone : la barre latérale devient une barre d'onglets ; le bouton de l'en-tête dit aussi « Se déconnecter » */
  try{ document.querySelectorAll('.mwho button[onclick^="deconnexion"]').forEach(function(b){ b.textContent = 'Se déconnecter'; }); }catch(e){}   // AJOUTE 1.1 (avant : « Quitter »)
  /* session déjà ouverte (actualisation de la page) : barre mise à jour tout de suite */
  try{ if(typeof USER !== 'undefined' && USER && document.getElementById('app') && document.getElementById('app').style.display !== 'none'){ nav(); BC.compte(); } }catch(e){}   // AJOUTE 1.1
})();
