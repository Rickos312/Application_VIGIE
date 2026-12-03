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
     4. Création de l'hôpital : DG, DRH, chefs de service, majors et administrateur,
        chacun avec sa fiche (nom, service, fonction, poste) ; case « Parcours
        patient complet » pour créer aussi les comptes du parcours patient.
     Méthode : ajout par-dessus (chargé en dernier), le code d'origine n'est pas modifié.
     ========================================================= */
  var VERSION = '0.9.6';   // MODIFIE 0.9.6 (avant : 0.9.5)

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
    return "Agent d'accueil";
  }
  // nom affiché du compte, avec le titre : Dr (médecins, chirurgiens), sinon Mme / M. selon le sexe de la fiche
  function nomComplet(p){
    var m = METIER[p.fonction], titre = m && (m.g === 'Médecins' || m.g === 'Chirurgiens') ? 'Dr ' : p.sexe === 'F' ? 'Mme ' : p.sexe === 'H' ? 'M. ' : '';
    return titre + (p.prenom ? p.prenom + ' ' : '') + p.nom;
  }

  /* Personne choisie dans le fichier du personnel (création d'un compte par l'administrateur) */
  var PID_CHOISI = null;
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
      if(!p && PID_CHOISI) p = S.personnel.find(function(x){ return x.id === PID_CHOISI; });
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

  /* ---------------------------------------------------------------- création d'un compte par l'administrateur
     Le champ « Nom complet » est remplacé par le choix d'une personne du fichier du personnel. */
  function optionsPersonnes(){
    var L = (S.personnel || []).filter(function(p){ return actif(p) !== false; }).slice().sort(function(a, b){ return (a.nom + a.prenom).localeCompare(b.nom + b.prenom); });
    var avec = {}; (comptes() || []).forEach(function(c){ if(c.pid && c.actif !== false) avec[c.pid] = (avec[c.pid] || 0) + 1; });
    return '<option value="">Choisir la personne…</option>' + L.map(function(p){
      return '<option value="' + esc(p.id) + '">' + esc(p.nom + ' ' + p.prenom) + ' – ' + esc(p.fonction || '') + ' · ' + esc(svcNom(p.serviceId)) + (avec[p.id] ? ' (a déjà un compte)' : '') + '</option>';
    }).join('');
  }
  // pfx : préfixe des champs du formulaire (ad = Administration, eq = Comptes de l'équipe, pp = parcours patient)
  var CHAMPS = {ad:{nom:'ad_nom', sexe:'ad_sexe', svc:'ad_svc'}, eq:{nom:'eq_nom', sexe:'eq_sexe', svc:'eq_svc'}, pp:{nom:'pp_cn'}};
  function decorer(){
    Object.keys(CHAMPS).forEach(function(k){
      var f = CHAMPS[k], champ = document.getElementById(f.nom);
      if(!champ || document.getElementById(k + '_pers')) return;
      var lab = champ.closest('label');
      champ.type = 'hidden'; champ.value = '';
      var nl = document.createElement('label'); nl.className = 'full';
      nl.innerHTML = 'Personne (fichier du personnel)<select id="' + k + '_pers" onchange="ORG.choisir(\'' + k + '\')">' + optionsPersonnes() + '</select>' +
        '<span class="mute" style="font-size:11px;font-weight:400">Un compte est toujours rattaché à une personne connue de la RH. Si elle n\'apparaît pas, la RH doit d\'abord créer sa fiche (onglet Personnel).</span>';
      if(lab){ lab.style.display = 'none'; lab.parentNode.insertBefore(nl, lab); }
    });
  }
  window.ORG = {
    // liste des personnes remise à jour (fiche créée pendant que le formulaire est ouvert)
    actualiser:function(){ Object.keys(CHAMPS).forEach(function(k){ var s = document.getElementById(k + '_pers'); if(s){ var v = s.value; s.innerHTML = optionsPersonnes(); s.value = v; } }); },
    choisir:function(k){
      var f = CHAMPS[k], id = (document.getElementById(k + '_pers') || {}).value;
      var p = S.personnel.find(function(x){ return x.id === id; });
      var n = document.getElementById(f.nom); if(n) n.value = p ? nomComplet(p) : '';
      if(p && f.sexe){ var se = document.getElementById(f.sexe); if(se && p.sexe) se.value = p.sexe; }
      if(p && f.svc){ var sc = document.getElementById(f.svc); if(sc && p.serviceId) sc.value = p.serviceId; }
    }
  };
  function avecPersonne(k, fn){
    return function(){
      var sel = document.getElementById(k + '_pers');
      if(sel && !sel.value) return toast("Choisissez la personne dans le fichier du personnel : un compte ne peut être créé que pour une personne connue de la RH.");
      if(sel) ORG.choisir(k);
      PID_CHOISI = sel ? sel.value : null;
      var avant = (S.comptes || []).length;
      try{ return fn.apply(this, arguments); }
      finally{
        // comptes qui ne passent pas par appliquerComptes (parcours patient) : rattachement direct
        if(PID_CHOISI && S.comptes && S.comptes.length > avant){
          var p = S.personnel.find(function(x){ return x.id === PID_CHOISI; });
          S.comptes.slice(avant).forEach(function(c){ if(!c.pid){ c.pid = PID_CHOISI; } });
          if(p) S.comptes.slice(avant).forEach(function(c){ if(POSTE_ROLE[c.role] && (!p.poste || p.poste === 'Agent')) p.poste = POSTE_ROLE[c.role]; });
          try{ save(); }catch(e){}
        }
        PID_CHOISI = null;
        setTimeout(decorer, 0);
      }
    };
  }
  if(window.VG && VG.ajouter) VG.ajouter = avecPersonne('ad', VG.ajouter);
  if(typeof window.ajouterCompte === 'function') window.ajouterCompte = avecPersonne('eq', window.ajouterCompte);
  if(window.PP && PP.creerCompte) PP.creerCompte = avecPersonne('pp', PP.creerCompte);

  // formulaires redessinés sans passer par render() (page Organisation du parcours) : on les surveille aussi
  var attente = false;
  try{ new MutationObserver(function(){ if(attente) return; attente = true; setTimeout(function(){ attente = false; try{ decorer(); }catch(e){} }, 0); })
    .observe(document.body, {childList:true, subtree:true}); }catch(e){}
  // après chaque affichage : mise à niveau des données et formulaires de création de compte
  var render0 = window.render;
  window.render = function(){
    try{ miseANiveau(); }catch(e){}
    var r = render0.apply(this, arguments);
    try{ decorer(); }catch(e){}
    try{ majHeure(); }catch(e){}
    return r;
  };

  /* =========================================================
     4. CRÉATION DE L'HÔPITAL
     ========================================================= */
  /* Comptes du parcours patient créés si la case « Parcours patient complet » est cochée.
     MODIFIE (02/12/2026) : le triage, la caisse / facturation et la sortie n'ont PAS de compte :
     le triage est fait par l'accueil, la caisse / facturation et la sortie par l'admission. */
  var PARCOURS = [
    // AJOUTE : desc = ce que fait le poste, affiché sous son nom dans l'assistant (le nom reste simple)
    {k:'accueil',       lib:'Accueil',             role:'accueil',    svc:'Accueil',                         login:'accueil',     desc:"Accueille le patient, crée sa fiche et fait le triage."},
    {k:'admissions',    lib:'Admissions',            role:'admission',  svc:'Admissions',                      login:'admission',   desc:"Formalités, caisse et facturation, choix de la consultation, sortie du patient."},   // MODIFIE : libellés simples, sans préciser triage / caisse / sortie
    // SUPPRIME : comptes « triage » (accueil), « caisse » et « sortie » (admission) : pas de compte propre
    {k:'secretariat',   lib:'Secrétariat médical',   role:'secretaire', svc:'Secrétariat médical',             login:'secretariat', desc:"Suit la salle d'attente du médecin et appelle les patients."},
    {k:'consultations', lib:'Consultations',         role:'medecin',    svc:'Consultations externes',          login:'dr',          desc:"Reçoit le patient, demande les examens, décide de la sortie ou de l'hospitalisation."},
    {k:'laboratoire',   lib:'Laboratoire',           role:'examen',     svc:'Laboratoire',                     login:'labo',        ex:'labo', desc:'Réalise les analyses demandées puis renvoie le patient au médecin.'},
    {k:'imagerie',      lib:'Imagerie',              role:'examen',     svc:'Imagerie médicale / Radiologie',  login:'imagerie',    ex:'img',  desc:'Réalise les examens d\'imagerie puis renvoie le patient au médecin.'},
    {k:'pharmacie',     lib:'Pharmacie',             role:'pharma',     svc:'Pharmacie',                       login:'pharmacie',   desc:'Délivre les premiers médicaments.'},
    {k:'hospitalisation', lib:'Hospitalisation',     role:'hospit',     svc:'Hospitalisation',                 login:'hospit',      desc:'Installe le patient dans un lit et suit les lits disponibles.'}
  ];
  function preparer(){
    if(!W) return;
    if(W.parcoursComplet === undefined) W.parcoursComplet = false;
    if(!W.pp) W.pp = PARCOURS.map(function(x){ return Object.assign({nom:''}, x, {fn:x.fn || fonctionDuRole(x)}); });
    W.comptes.forEach(function(c){ if(!c.fn || !METIER[c.fn]) c.fn = fonctionDuRole(c); });
  }
  function optsSvc(v){ return S.services.map(function(s){ return '<option ' + (s.nom === v ? 'selected' : '') + '>' + esc(s.nom) + '</option>'; }).join(''); }
  function etape2(){
    var box = document.querySelector('.wbox'), t = box && box.querySelector('table.wtab'); if(!t) return;
    var btn = t.nextElementSibling; if(btn && btn.tagName === 'BUTTON') btn.remove();
    var lignes = W.comptes.map(function(c, i){
      var fixe = c.role === 'dg' || c.role === 'drh';
      return '<tr><td>' + (c.role === 'dg' ? '<b>Directeur général</b>' : '<select onchange="ORG.w(' + i + ',\'role\',this.value,1)">' + [['drh', 'Directeur des RH'], ['chef', 'Chef de service'], ['major', 'Major (surveillant)']].map(function(o){ return '<option value="' + o[0] + '"' + (c.role === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>') + '</td>' +
        '<td><input value="' + esc(c.nom) + '" placeholder="Nom et prénom" oninput="ORG.w(' + i + ',\'nom\',this.value)"></td>' +
        '<td>' + (fixe ? '<span class="mute">' + esc(serviceDuRole(c)) + '</span>' : '<select onchange="ORG.w(' + i + ',\'svc\',this.value,1)">' + optsSvc(c.svc) + '</select>') + '</td>' +
        '<td><select onchange="ORG.w(' + i + ',\'fn\',this.value)">' + optionsFonctions(c.fn) + '</select></td>' +
        '<td>' + (c.role === 'dg' ? '<span class="mute" style="font-size:12px">Obligatoire</span>' : '<button class="btn sm dan" onclick="ORG.retirer(' + i + ')">Retirer</button>') + '</td></tr>';
    }).join('');
    var adm = '<tr><td><b>Administrateur</b></td><td>' + esc(W.etab.admin || '') + ' <span class="mute">(vous)</span></td><td><span class="mute">Informatique</span></td><td><span class="mute">Informaticien</span></td><td><span class="mute" style="font-size:12px">Étape 1</span></td></tr>';
    t.innerHTML = '<tr><th>Poste</th><th>Nom et prénom</th><th>Service</th><th>Fonction</th><th></th></tr>' + lignes + adm;
    var pp = '<button class="btn" style="margin-top:10px" onclick="ORG.ajouter()">Ajouter un chef de service ou un major</button>' +
      '<div class="note" style="margin-top:14px"><label style="display:flex;gap:8px;align-items:center;font-weight:600;cursor:pointer"><input type="checkbox" id="w_pp"' + (W.parcoursComplet ? ' checked' : '') + ' onchange="ORG.parcours(this.checked)"> Parcours patient complet</label>' +
      '<div class="mute" style="font-size:12px;margin-top:4px">Cochée : VIGIE crée aussi les comptes du parcours patient : accueil, admissions, secrétariat médical, consultations, laboratoire, imagerie, pharmacie, hospitalisation. Chacun a sa fiche du personnel. Non cochée : ces comptes ne sont pas créés (vous pourrez les ajouter plus tard).</div></div>';
    if(W.parcoursComplet){
      // MODIFIE : sous le nom de chaque poste, sa description (ce qu'il fait)
      pp += '<table class="wtab" id="w_pptab" style="margin-top:10px"><tr><th>Poste du parcours</th><th>Nom et prénom</th><th>Service</th><th>Fonction</th></tr>' + W.pp.map(function(x, i){
        return '<tr><td><b>' + esc(x.lib) + '</b>' + (x.desc ? '<div class="mute" style="font-size:11px;font-weight:400;max-width:220px">' + esc(x.desc) + '</div>' : '') + '</td><td><input value="' + esc(x.nom) + '" placeholder="Nom et prénom" oninput="ORG.p(' + i + ',\'nom\',this.value)"></td><td><span class="mute">' + esc(x.svc) + '</span></td>' +
          '<td><select onchange="ORG.p(' + i + ',\'fn\',this.value)">' + optionsFonctions(x.fn) + '</select></td></tr>';
      }).join('') + '</table><div class="mute" style="font-size:12px;margin-top:6px">Une même personne peut tenir plusieurs postes : saisissez le même nom, elle n\'aura qu\'une seule fiche.</div>';
    }
    t.insertAdjacentHTML('afterend', '<div id="w_ppbox">' + pp + '</div>');
  }
  function etape3(){
    var rec = document.querySelector('.wbox table.recap'); if(!rec) return;
    var tous = W.comptes.filter(function(c){ return c.nom.trim(); }).map(function(c){ return {nom:c.nom, poste:POSTE_ROLE[c.role] || 'Agent', svc:(c.role === 'dg' || c.role === 'drh') ? serviceDuRole(c) : c.svc, fn:c.fn}; });
    tous.push({nom:W.etab.admin || 'Administrateur', poste:'Administrateur du logiciel', svc:'Informatique', fn:'Informaticien'});
    if(W.parcoursComplet) W.pp.forEach(function(x){ if(x.nom.trim()) tous.push({nom:x.nom, poste:'Agent', svc:x.svc, fn:x.fn, lib:x.lib}); });
    rec.querySelectorAll('tr').forEach(function(tr){
      var th = tr.querySelector('th');
      if(th && th.textContent === 'Comptes'){
        tr.querySelector('td').innerHTML = tous.map(function(x){ return '<b>' + esc(x.nom) + '</b> – ' + esc(x.lib ? 'Parcours patient : ' + x.lib : x.poste) + '<br><span class="mute" style="font-size:12px">Service : ' + esc(x.svc) + ' · Fonction : ' + esc(x.fn) + ' · Poste : ' + esc(x.poste) + '</span>'; }).join('<br>');
      }
    });
    rec.insertAdjacentHTML('beforeend', '<tr><th>Parcours patient complet</th><td>' + (W.parcoursComplet ? 'Oui : ' + W.pp.filter(function(x){ return x.nom.trim(); }).length + ' compte(s) du parcours' : 'Non') + '</td></tr>');
    var note = document.querySelector('.wbox .note');
    if(note) note.textContent += ' Chaque compte est rattaché à une fiche du personnel (nom, service, fonction, poste) que la RH complétera (date de naissance, téléphones, visage, badge).';
  }
  ORG.w = function(i, k, v, redessiner){
    var c = W.comptes[i]; if(!c) return; c[k] = v;
    if(k === 'role' || k === 'svc') c.fn = fonctionDuRole(c);
    if(redessiner) window.vCreer();
  };
  ORG.p = function(i, k, v){ if(W.pp[i]) W.pp[i][k] = v; };
  ORG.retirer = function(i){ if(W.comptes[i] && W.comptes[i].role !== 'dg'){ W.comptes.splice(i, 1); window.vCreer(); } };
  ORG.ajouter = function(){ var s = S.services[0] ? S.services[0].nom : ''; W.comptes.push({role:'chef', nom:'', svc:s, fn:fonctionDuRole({role:'chef', svc:s})}); window.vCreer(); };
  ORG.parcours = function(on){ W.parcoursComplet = !!on; window.vCreer(); };

  var vCreer0 = window.vCreer;
  window.vCreer = function(){
    if(W) preparer();
    var r = vCreer0.apply(this, arguments);
    if(W) preparer();
    try{ if(W && W.step === 2) etape2(); if(W && W.step === 3) etape3(); }catch(e){ if(window.console) console.error(e); }
    return r;
  };
  var wEtape0 = window.wEtape;
  window.wEtape = function(d){
    if(W && W.step === 2 && d > 0){
      var err = document.getElementById('w_err');
      var sansFn = W.comptes.filter(function(c){ return c.nom.trim() && !METIER[c.fn]; });
      if(sansFn.length){ if(err) err.textContent = 'Choisissez la fonction de ' + sansFn[0].nom + '.'; return; }
      if(W.parcoursComplet){
        var vide = W.pp.filter(function(x){ return !x.nom.trim(); });
        if(vide.length){ if(err) err.textContent = 'Parcours patient complet : indiquez le nom de la personne pour : ' + vide.map(function(x){ return x.lib; }).join(', ') + '.'; return; }
      }
    }
    return wEtape0.apply(this, arguments);
  };
  // identifiant des comptes du parcours créés avec l'hôpital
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
    preparer();
    var ajout = W.parcoursComplet ? W.pp.filter(function(x){ return x.nom.trim(); }).map(function(x){
      return {role:x.role, nom:x.nom.trim(), svc:x.svc, fn:x.fn, ex:x.ex, login0:x.login};
    }) : [];
    W.comptes = W.comptes.concat(ajout);
    CREATION = W.comptes.filter(function(c){ return c.nom.trim(); }).map(function(c){
      return {role:c.role, nom:c.nom.trim(), fn:c.fn, ex:c.ex, svc:(c.role === 'dg' || c.role === 'drh') ? serviceDuRole(c) : c.svc};
    });
    CREATION.push({role:'admin', nom:(W.etab.admin || 'Administrateur').trim(), fn:'Informaticien', svc:'Informatique'});
    try{ return wTerminer0.apply(this, arguments); }
    finally{ CREATION = null; S_VU = null; }
  };

  try{ var f = document.querySelector('.side .foot'); if(f) f.textContent = 'VIGIE · Version ' + VERSION; }catch(e){}
})();
