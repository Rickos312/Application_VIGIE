(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (14/12/2026) – BUREAU D'ENRÔLEMENT ET SUIVI DU TRAJET PAR BADGE
     ERGI SYSTEMS NUMERIC
     1. Fiche patient : sexe, nom, prénom, date et lieu de naissance, profession,
        n° CNAMGS, téléphone, e-mail, type de consultation (Généraliste ou
        Professeur), médecin attribué avec le coût de sa prestation (quote-part).
     2. Identifiant patient, imprimé en QR code sur le badge :
        sexe (01 masculin, 02 féminin) + mois et année de naissance (MMAA) + code
        de l'hôpital + date d'enregistrement (JJMMAA) + numéro du jour (001…).
        Exemple : 01 0397 CHUL 141226 001. Le numéro du jour vient du compteur
        partagé du parcours : deux patients ne peuvent pas avoir le même identifiant.
     3. Le dossier patient suit le bonhomme : chaque déplacement est enregistré dans
        le dossier (trajet). Recherche par identifiant, n° CNAMGS, téléphone ou nom ;
        nouvelle venue d'un patient déjà connu.
     4. Badge : à la sortie d'un service, le badge lancé démarre le compteur de
        marche ; à l'entrée du service de destination, il l'arrête et lance
        l'attente ; « Prendre en charge » arrête l'attente. Lecture par la caméra
        ou par un lecteur QR branché en USB.
     5. SÉCURITÉ (données de santé) : nom, naissance, n° CNAMGS ne sont visibles que
        du bureau d'enrôlement, de la caisse et du médecin du patient ; les autres
        services ne voient que l'identifiant.
     Données : S.dossiers[identifiant] = {identité, venues:[{lignes (facture), trajet…}]}
     ========================================================= */
  var VERSION = '0.9.8';
  if(!window.PP || !PP.I || !PP.H) return;
  var I = PP.I, H = PP.H;
  var EN = window.EN = {};

  /* ---------------------------------------------------------------- utilitaires */
  function D(){ if(!S.dossiers) S.dossiers = {}; return S.dossiers; }
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  function maint(){ return Date.now(); }
  function journal(t){ S.journal = S.journal || []; S.journal.unshift({t:new Date().toISOString(), txt:t + ', par ' + (USER ? USER.nom : '')}); }
  var MOTS_VIDES = ['DE', 'DU', 'DES', 'LA', 'LE', 'LES', 'L', 'D', 'ET', 'AU', 'AUX', 'EN'];
  function initiales(n){ var m = String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(function(x){ return x && MOTS_VIDES.indexOf(x) < 0; }); return (m.map(function(x){ return x[0]; }).join('') || 'HOP').slice(0, 6); }
  function codeHop(){ var c = S.settings && S.settings.codeHop; return String(c || initiales(S.etab && S.etab.nom)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'HOP'; }
  EN.codeHop = codeHop; EN.initiales = initiales;
  function idPatient(sexe, naiss, t, n){ var d = new Date(t); return sexe + naiss.slice(5, 7) + naiss.slice(2, 4) + codeHop() + p2(d.getDate()) + p2(d.getMonth() + 1) + String(d.getFullYear()).slice(2) + String(n).padStart(3, '0'); }
  function idLisible(id){ var m = /^(0[12])(\d{4})([A-Z0-9]+?)(\d{6})(\d{3,})$/.exec(id || ''); return m ? [m[1], m[2], m[3], m[4], m[5]].join(' ') : (id || ''); }
  function normId(t){ return String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function age(naiss){ if(!naiss) return 99; var d = new Date(naiss + 'T00:00:00'), n = new Date(), a = n.getFullYear() - d.getFullYear(); if(n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; }
  function catPour(sexe, naiss){ var enf = age(naiss) < 15; return sexe === '02' ? (enf ? 'L' : 'F') : (enf ? 'G' : 'H'); }
  function nomComplet(d){ return d ? (String(d.nom || '').toUpperCase() + ' ' + (d.prenom || '')).trim() : ''; }
  function dateFr(iso){ var p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function compte(login){ return (S.comptes || []).find(function(c){ return c.login === login; }); }
  function qpDe(c){ var q = (S.settings && S.settings.quotePart) || {}; return +(c && c.qp) || +(q[(c && c.grade) || 'Généraliste']) || (c && c.grade === 'Professeur' ? 25000 : 15000); }
  function F(n){ return (Math.round(+n || 0)).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' F'; }
  EN.F = F; EN.idLisible = idLisible; EN.normId = normId; EN.nomComplet = nomComplet; EN.D = D;
  function medecins(type){ return (S.comptes || []).filter(function(c){ return c.role === 'medecin' && c.actif !== false && (!type || (c.grade || 'Généraliste') === type); }); }
  function patientsActifs(){ return Object.keys(I.ST.pts).map(function(k){ return I.ST.pts[k]; }).filter(function(p){ return p && !p.fin; }); }
  function ppDuDossier(id){ return patientsActifs().find(function(p){ return p.dossier === id; }); }
  function venueDe(p){ var d = p && p.dossier && D()[p.dossier]; if(!d) return null; return (d.venues || []).find(function(v){ return v.id === p.venue; }) || null; }
  EN.venueDe = venueDe; EN.dossierDe = function(p){ return p && p.dossier ? D()[p.dossier] : null; }; EN.ppDuDossier = ppDuDossier;
  /* SÉCURITÉ : qui voit l'identité (nom, naissance, n° CNAMGS) d'un patient */
  function voitIdentite(p){
    if(!USER) return false;
    if(['enrolement', 'accueil', 'admission', 'caisse'].indexOf(USER.role) > -1) return true;
    if(USER.role === 'medecin'){ var v = venueDe(p); return !!(v && v.med === USER.login) || (!!p && I.mesSalles().indexOf(p.sal) > -1); }
    return false;
  }
  EN.voitIdentite = voitIdentite;
  /* AJOUTE 0.9.8 (14/12/2026, choix B d'Eric) : le NOM du patient est visible de tous les services qui le prennent en charge
     (patient dans une de leurs salles), pour éviter de confondre deux patients ; date de naissance et n° CNAMGS restent
     réservés à l'enrôlement, à la caisse et au médecin. La direction (DG) et l'administrateur ne voient pas les noms. */
  function voitNom(p){
    if(voitIdentite(p)) return true;
    if(!USER || ['admin', 'dg'].indexOf(USER.role) > -1) return false;   // SÉCURITÉ : pas de nom pour la direction
    return !!p && I.mesSalles().indexOf(p.sal) > -1;
  }
  EN.voitNom = voitNom;
  function estEnrolement(){ return !!USER && I.mesSalles().indexOf('accueil') > -1; }
  /* impression : zone d'impression de VIGIE */
  function imprimer(html){
    var z = document.getElementById('printzone'); if(!z) return;
    z.innerHTML = html; z.style.display = 'block';
    var fin = function(){ z.innerHTML = ''; z.style.display = 'none'; window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    try{ window.print(); }catch(e){}
  }
  EN.imprimer = imprimer;
  function qrSvg(txt, taille){ try{ var q = qrcode(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({cellSize:taille || 4, margin:2, scalable:true}); }catch(e){ return ''; } }

  /* ---------------------------------------------------------------- styles */
  var css = document.createElement('style');
  css.textContent =
    '.en-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}.en-f label{display:block;font-size:13px;font-weight:600}.en-f input,.en-f select{width:100%;box-sizing:border-box;margin-top:3px}.en-f .full{grid-column:1/-1}' +
    '@media(max-width:600px){.en-f{grid-template-columns:minmax(0,1fr)}}' +
    '.en-sexe{display:flex;gap:18px;margin-top:6px;font-weight:400}.en-f .en-sexe label{display:inline-flex;gap:6px;align-items:center;font-weight:400;font-size:14px}.en-f .en-sexe input{width:auto;margin:0}.en-badge .enqr svg{width:100%;height:auto;display:block}.en-cout{background:#eef6ff;border-radius:8px;padding:8px 10px;font-size:14px}' +
    '.en-badge{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.en-badge .enqr{width:170px;height:auto;display:block;background:#fff;padding:6px;border:1px solid #dde5ee;border-radius:8px}.en-id{font:700 22px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.04em}' +
    '.en-tr td,.en-tr th{font-size:12.5px;padding:5px 6px}.en-mar{color:#b45309;font-weight:600}' +
    '.chip.mar{background:#fff4e0;color:#9a5b00}.chip.idt{background:#eef2f7;color:#24323f}' +
    '.en-scan video{width:100%;max-height:260px;background:#0c1a26;border-radius:10px}.en-res{border-top:1px solid #e3eaf2;padding:8px 0}' +
    '.pbadge{font-family:system-ui,sans-serif;border:1px solid #000;border-radius:8px;padding:10px;width:85mm;display:flex;gap:10px;align-items:center}.pbadge svg{width:32mm;height:32mm}.pbadge b{display:block;font-size:13px}.pbadge .id{font:700 12px monospace}';
  document.head.appendChild(css);

  /* =========================================================
     1. FICHE PATIENT
     ========================================================= */
  // MODIFIE 0.9.8 (refonte) : la case Enrôlement porte le bouton « Nouveau patient (fiche) » (avant : barre du parcours),
  // puis la saisie rapide d'un patient SANS fiche (urgence, identité inconnue)
  H.formAccueil = function(){
    return '<div class="pp-new">' + (estEnrolement() ? '<button class="btn pri" style="width:100%;margin-bottom:8px" onclick="EN.fiche()">Nouveau patient (fiche)</button>' : '') + '<input id="pp_nom" placeholder="Sans fiche (urgence) : nom provisoire" maxlength="60" autocomplete="off" value="' + esc(I.ST.saisie) + '" oninput="PP.ST.saisie=this.value" onkeydown="if(event.key===\'Enter\'){event.preventDefault();}" title="Patient sans fiche (urgence, identité inconnue) : sa fiche sera complétée ensuite">' +
      '<div class="cats">' + ['H', 'F', 'G', 'L'].map(function(k){ var c = I.catDe(k); return '<button class="pp-cat" style="--c:' + c.c + '" onclick="PP.creer(\'' + k + '\')"><i></i>' + c.nom + '</button>'; }).join('') + '</div></div>';
  };
  function optMedecins(type, sel){
    var L = medecins(type);
    if(!L.length) return '<option value="">Aucun compte ' + (type === 'Professeur' ? 'Professeur' : 'Généraliste') + ' (page Comptes)</option>';
    return '<option value="">Choisir le médecin…</option>' + L.map(function(c){ return '<option value="' + esc(c.login) + '"' + (c.login === sel ? ' selected' : '') + '>' + esc(c.nom) + ' — ' + esc(c.spec || 'Médecine générale') + ' — ' + F(qpDe(c)) + '</option>'; }).join('');
  }
  /* pid : patient déjà dans le parcours, sans fiche (urgence) : sa fiche lui est rattachée */
  EN.fiche = function(pid, pre){
    if(!estEnrolement()) return toast('Seul le bureau d\'enrôlement crée les fiches patient.');
    pre = pre || {};
    var p = pid ? I.ST.pts[pid] : null;
    var v = function(k){ return esc(pre[k] || ''); };
    modal(p ? 'Fiche du patient n° ' + esc(p.num) : 'Nouveau patient',
      (p ? '<p class="mute" style="margin-top:0;font-size:13px">Patient arrivé sans fiche (« ' + esc(p.nom) + ' ») : sa fiche est rattachée à son parcours en cours.</p>' : '') +
      '<div class="en-f">' +
      '<label class="full">Sexe<div class="en-sexe"><label><input type="radio" name="en_sexe" value="01"' + (pre.sexe === '01' ? ' checked' : '') + '> Masculin (01)</label><label><input type="radio" name="en_sexe" value="02"' + (pre.sexe === '02' ? ' checked' : '') + '> Féminin (02)</label></div></label>' +
      '<label>Nom<input id="en_nom" maxlength="60" autocomplete="off" value="' + v('nom') + '"></label><label>Prénom<input id="en_prenom" maxlength="60" autocomplete="off" value="' + v('prenom') + '"></label>' +
      '<label>Date de naissance<input id="en_naiss" type="date" value="' + v('naiss') + '"></label><label>Lieu de naissance<input id="en_lieu" maxlength="60" value="' + v('lieu') + '"></label>' +
      '<label>Profession<input id="en_prof" maxlength="60" value="' + v('prof') + '"></label><label>N° CNAMGS<input id="en_cnamgs" maxlength="30" inputmode="numeric" value="' + v('cnamgs') + '"></label>' +
      '<label>Téléphone<input id="en_tel" maxlength="20" inputmode="tel" value="' + v('tel') + '"></label><label>E-mail<input id="en_mail" type="email" maxlength="80" value="' + v('mail') + '"></label>' +
      '<label>Type de consultation<select id="en_type" onchange="EN.majMedecins()"><option>Généraliste</option><option>Professeur</option></select></label>' +
      '<label>Médecin attribué<select id="en_med" onchange="EN.majCout()">' + optMedecins('Généraliste') + '</select></label>' +
      '<div class="full en-cout" id="en_cout">Choisissez le médecin : le coût de sa prestation s\'affiche ici.</div>' +
      '</div><div id="en_err" style="color:#b42318;font-size:13px;margin-top:8px"></div>',
      '<button class="btn" onclick="closeM()">Annuler</button><button class="btn pri" onclick="EN.enregistrer(' + (p ? '\'' + p.id + '\'' : '') + ')">Enregistrer et générer le QR code</button>');
  };
  EN.majMedecins = function(){ var t = document.getElementById('en_type'), m = document.getElementById('en_med'); if(t && m){ m.innerHTML = optMedecins(t.value); EN.majCout(); } };
  EN.majCout = function(){
    var m = document.getElementById('en_med'), z = document.getElementById('en_cout'); if(!m || !z) return;
    var c = compte(m.value);
    z.innerHTML = c ? 'Prestation de <b>' + esc(c.nom) + '</b> (' + esc(c.grade || 'Généraliste') + ', ' + esc(c.spec || 'Médecine générale') + ') : <b>' + F(qpDe(c)) + '</b>, à payer à la caisse.' : 'Choisissez le médecin : le coût de sa prestation s\'affiche ici.';
  };
  function lireFiche(){
    var g = function(id){ var e = document.getElementById(id); return e ? e.value.trim() : ''; };
    var sx = document.querySelector('input[name="en_sexe"]:checked');
    return {sexe:sx ? sx.value : '', nom:g('en_nom').toUpperCase(), prenom:g('en_prenom'), naiss:g('en_naiss'), lieu:g('en_lieu'), prof:g('en_prof'), cnamgs:g('en_cnamgs'), tel:g('en_tel'), mail:g('en_mail'), type:g('en_type'), med:g('en_med')};
  }
  function erreurFiche(f){
    if(!f.sexe) return 'Choisissez le sexe (il compose l\'identifiant : 01 ou 02).';
    if(!f.nom || !f.prenom) return 'Le nom et le prénom sont obligatoires.';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(f.naiss) || new Date(f.naiss) > new Date() || +f.naiss.slice(0, 4) < 1900) return 'Indiquez une date de naissance valide.';
    if(f.mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.mail)) return 'L\'e-mail n\'est pas valide.';
    if(!f.med) return 'Choisissez le médecin attribué.';
    return '';
  }
  function doublon(f){
    return Object.keys(D()).map(function(k){ return D()[k]; }).find(function(d){
      return (f.cnamgs && d.cnamgs && d.cnamgs === f.cnamgs) || (d.nom === f.nom && String(d.prenom).toLowerCase() === f.prenom.toLowerCase() && d.naiss === f.naiss);
    });
  }
  EN.enregistrer = async function(pid){
    var f = lireFiche(), er = document.getElementById('en_err'), pb = erreurFiche(f);
    if(pb){ if(er) er.textContent = pb; return; }
    var dj = doublon(f);
    if(dj){ if(er) er.innerHTML = 'Ce patient a déjà un dossier : <b>' + esc(idLisible(dj.id)) + '</b>. <button class="btn sm" onclick="EN.dossier(\'' + dj.id + '\')">Ouvrir son dossier</button>'; return; }
    var b = document.querySelector('#modal .ft .btn.pri, #modal button.btn.pri'); if(b) b.disabled = true;
    try{
      var d = {id:'', sexe:f.sexe, nom:f.nom, prenom:f.prenom, naiss:f.naiss, lieu:f.lieu, prof:f.prof, cnamgs:f.cnamgs, tel:f.tel, mail:f.mail, cree:maint(), creePar:USER.nom, venues:[]};
      var p = await nouvelleVenue(d, f.med, pid);
      var parti = versCaisse(p);   // AJOUTE 0.9.8 (refonte, choix a) : le patient part aussitôt à la caisse
      closeM(); EN.badge(d.id, p && p.id, parti);
    }catch(e){ if(er) er.textContent = 'Enregistrement impossible : ' + e.message; if(b) b.disabled = false; }
  };
  /* Crée (ou reprend) le patient du parcours et sa venue, avec la ligne de consultation */
  async function nouvelleVenue(d, medLogin, pid){
    var t = maint(), med = compte(medLogin), p = pid ? I.ST.pts[pid] : null;
    if(!med) throw new Error('médecin introuvable');
    if(!p){
      p = {id:I.uidPP(), nom:'…', cat:catPour(d.sexe, d.naiss), jour:I.jourDe(t), cree:t, sal:'accueil', motif:'consult', paye:'', spec:med.spec || '', ex:[], exTous:[], lit:null, fin:0, issue:'', formalites:false, aSortir:false,
        etapes:[{s:'accueil', t0:t, t1:0, pc:t, par:USER.nom, env:''}], creePar:USER.nom};
      await I.numeroter(p);   // numéro du jour : compteur partagé par tous les postes
    }
    if(!d.id){ d.id = idPatient(d.sexe, d.naiss, p.cree, p.n); D()[d.id] = d; journal('Dossier patient créé : ' + idLisible(d.id)); }
    var v = {id:'v' + I.uidPP(), pp:p.id, num:p.num, debut:t, med:med.login, medNom:med.nom, spec:med.spec || 'Médecine générale', grade:med.grade || 'Généraliste', lignes:[], trajet:[], fin:0};
    v.lignes.push({id:'l' + I.uidPP(), k:'consult', svc:'Consultation', lib:'Consultation ' + med.nom + ' (' + v.grade + ', ' + v.spec + ')', mt:qpDe(med), etat:'du', cree:t, par:USER.nom});
    d.venues = d.venues || []; d.venues.push(v);
    p.nom = d.id; p.dossier = d.id; p.venue = v.id; p.cat = catPour(d.sexe, d.naiss); p.spec = med.spec || p.spec; p.medecin = med.login; p.suite = 'medecin';
    I.ecrire(p); traceTrajet(p);
    journal('Venue enregistrée : ' + idLisible(d.id) + ' (n° ' + p.num + '), consultation ' + med.nom);
    save(); I.redessiner();
    return p;
  }
  EN.nouvelleVenue = async function(id){
    var d = D()[id], m = document.getElementById('en_rv'); if(!d || !m || !m.value) return toast('Choisissez le médecin.');
    if(ppDuDossier(id)) return toast('Ce patient a déjà un parcours en cours.');
    try{ var p = await nouvelleVenue(d, m.value), parti = versCaisse(p); closeM(); EN.badge(id, p.id, parti); }catch(e){ toast('Venue impossible : ' + e.message); }   // MODIFIE 0.9.8 (refonte) : envoi automatique à la caisse
  };

  /* AJOUTE 0.9.8 (refonte, choix a) : dès l'enregistrement de la fiche, le patient part à la caisse */
  function versCaisse(p){
    if(!p || p.sal !== 'accueil' || !I.salle('caisse') || !I.peutAgir(p)) return false;
    try{ PP.deplacer(p.id, 'caisse'); return true; }catch(e){ return false; }
  }
  EN.versCaisse = versCaisse;

  /* ---------------------------------------------------------------- 2. badge (QR code) */
  EN.badge = function(id, pid, parti){
    var d = D()[id]; if(!d) return;
    var p = pid ? I.ST.pts[pid] : ppDuDossier(id), v = p && venueDe(p), l = v && v.lignes.find(function(x){ return x.k === 'consult'; });
    modal('Badge du patient',
      '<div class="en-badge"><div class="enqr">' + qrSvg(id, 5) + '</div><div><div class="en-id">' + esc(idLisible(id)) + '</div>' +
      '<div style="margin-top:6px"><b>' + esc(nomComplet(d)) + '</b><br><span class="mute">' + (d.sexe === '01' ? 'Masculin' : 'Féminin') + ' · né(e) le ' + esc(dateFr(d.naiss)) + (d.cnamgs ? ' · CNAMGS ' + esc(d.cnamgs) : '') + '</span></div>' +
      (v ? '<div class="en-cout" style="margin-top:8px">' + esc(v.medNom) + ' · ' + esc(v.spec) + (l ? ' : <b>' + F(l.mt) + '</b> à payer à la caisse' : '') + '</div>' : '') +
      '<div class="mute" style="font-size:12px;margin-top:6px">Identifiant : sexe · mois et année de naissance · code de l\'hôpital · date d\'enregistrement · numéro du jour.</div></div></div>' +
      (parti ? '<div class="pp-note" style="margin-top:10px">Le patient est envoyé à la caisse. Imprimez son badge et remettez-le-lui.</div>' : ''),   // AJOUTE 0.9.8 (refonte)
      '<button class="btn" onclick="EN.imprimerBadge(\'' + id + '\')">Imprimer le badge</button>' + (p && I.peutAgir(p) && p.sal !== 'caisse' && I.salle('caisse') ? '<button class="btn pri" onclick="closeM();PP.deplacer(\'' + p.id + '\',\'caisse\')">Envoyer à la caisse</button>' : '') + '<button class="btn" onclick="closeM()">Fermer</button>');
  };
  EN.imprimerBadge = function(id){
    var d = D()[id]; if(!d) return;
    imprimer('<div class="pbadge">' + qrSvg(id, 3) + '<div><b>' + esc((S.settings && S.settings.hopital) || (S.etab && S.etab.nom) || '') + '</b><span class="id">' + esc(idLisible(id)) + '</span><br>' + esc(nomComplet(d)) + '<br><small>Né(e) le ' + esc(dateFr(d.naiss)) + '</small></div></div>');
  };

  /* ---------------------------------------------------------------- 3. recherche et dossier */
  EN.recherche = function(q){
    modal('Rechercher un patient', '<div class="row" style="gap:8px"><input id="en_q" style="flex:1" placeholder="Identifiant, n° CNAMGS, téléphone ou nom" value="' + esc(q || '') + '" onkeydown="if(event.key===\'Enter\')EN.chercher()"><button class="btn pri" onclick="EN.chercher()">Chercher</button></div><div id="en_rs" style="margin-top:10px"></div>',
      '<button class="btn" onclick="EN.scanner()">Scanner le badge</button><button class="btn" onclick="closeM()">Fermer</button>');
    setTimeout(function(){ var i = document.getElementById('en_q'); if(i){ i.focus(); if(q) EN.chercher(); } }, 50);
  };
  EN.chercher = function(){
    var z = document.getElementById('en_rs'), q = (document.getElementById('en_q') || {}).value || ''; if(!z) return;
    var n = normId(q), t = q.replace(/\D/g, ''), s = q.trim().toLowerCase();
    if(!s) return z.innerHTML = '';
    var R = Object.keys(D()).map(function(k){ return D()[k]; }).filter(function(d){
      return (n.length >= 4 && d.id.indexOf(n) > -1) || (t.length >= 4 && ((d.cnamgs || '').replace(/\D/g, '').indexOf(t) > -1 || (d.tel || '').replace(/\D/g, '').indexOf(t) > -1)) || (s.length >= 2 && nomComplet(d).toLowerCase().indexOf(s) > -1);
    }).slice(0, 20);
    z.innerHTML = R.length ? R.map(function(d){ var p = ppDuDossier(d.id); return '<div class="en-res row" style="gap:10px;flex-wrap:wrap;justify-content:space-between"><div><b>' + esc(nomComplet(d)) + '</b> · ' + esc(idLisible(d.id)) + '<br><span class="mute" style="font-size:12px">Né(e) le ' + esc(dateFr(d.naiss)) + ' · ' + (d.venues || []).length + ' venue(s)' + (p ? ' · <b>en cours : ' + esc(I.nomSalle(p.sal)) + '</b>' : '') + '</span></div><button class="btn sm" onclick="EN.dossier(\'' + d.id + '\')">Ouvrir le dossier</button></div>'; }).join('') : '<p class="mute">Aucun patient trouvé.</p>';
  };
  function trajetHTML(tr){
    if(!tr || !tr.length) return '<p class="mute" style="font-size:12px">Pas encore de déplacement.</p>';
    return '<div style="overflow-x:auto"><table class="en-tr"><tr><th>Service</th><th>Envoyé</th><th>Marche</th><th>Arrivée</th><th>Attente</th><th>Pris en charge</th><th>Par</th></tr>' + tr.map(function(e){
      return '<tr><td>' + esc(e.nom) + '</td><td>' + (e.t0 ? I.heure(e.t0) : '') + '</td><td>' + (e.mar != null ? '<span class="en-mar">' + I.duree(e.mar) + '</span>' : (e.enRoute ? '<span class="en-mar">en route</span>' : '—')) + '</td><td>' + (e.ar ? I.heure(e.ar) + (e.arAuto ? ' *' : '') : '—') + '</td><td>' + (e.att != null ? I.duree(e.att) : '—') + '</td><td>' + (e.pc ? I.heure(e.pc) : '—') + '</td><td>' + esc(e.par || '') + '</td></tr>';
    }).join('') + '</table></div><div class="mute" style="font-size:11px">* arrivée non badgée : comptée à la prise en charge.</div>';
  }
  EN.trajetHTML = trajetHTML;
  EN.dossier = function(id){
    var d = D()[id]; if(!d) return toast('Dossier introuvable.');
    var p = ppDuDossier(id), voit = voitIdentite(p) || estEnrolement() || (USER && USER.role === 'caisse');
    if(!voit) return toast('Le dossier complet est réservé au bureau d\'enrôlement, à la caisse et au médecin du patient.');   // SÉCURITÉ
    var vs = (d.venues || []).slice().reverse();
    modal('Dossier patient',
      '<div class="en-badge"><div class="enqr" style="width:110px">' + qrSvg(id, 3) + '</div><div><div class="en-id" style="font-size:18px">' + esc(idLisible(id)) + '</div><b>' + esc(nomComplet(d)) + '</b><div class="mute" style="font-size:13px">' + (d.sexe === '01' ? 'Masculin' : 'Féminin') + ' · né(e) le ' + esc(dateFr(d.naiss)) + (d.lieu ? ' à ' + esc(d.lieu) : '') + ' (' + age(d.naiss) + ' ans)' + (d.prof ? ' · ' + esc(d.prof) : '') + '<br>' + (d.cnamgs ? 'CNAMGS ' + esc(d.cnamgs) + ' · ' : '') + esc(d.tel || '') + (d.mail ? ' · ' + esc(d.mail) : '') + '</div></div></div>' +
      vs.map(function(v){ var tot = v.lignes.reduce(function(a, l){ return a + l.mt; }, 0), du = v.lignes.filter(function(l){ return l.etat === 'du'; }).reduce(function(a, l){ return a + l.mt; }, 0);
        return '<div class="card" style="margin-top:10px;padding:10px"><b>Venue du ' + esc(new Date(v.debut).toLocaleDateString('fr-FR')) + '</b> · n° ' + esc(v.num) + ' · ' + esc(v.medNom) + ' (' + esc(v.spec) + ')' + (v.fin ? ' · sorti à ' + I.heure(v.fin) : ' · <b>en cours</b>') +
          '<div class="mute" style="font-size:12px">Facture : ' + F(tot) + (du ? ' · <b style="color:#b42318">reste ' + F(du) + '</b>' : ' · payée') + '</div>' + trajetHTML(v.trajet) + (window.DM && !DM.droits(id, v.id).aucun && DM.droits(id, v.id).tout ? '<button class="btn sm pri" style="margin-top:6px" onclick="DM.consult(\'' + id + '\',\'' + v.id + '\')">Dossier médical</button>' : '') + '</div>'; }).join('') +   // MODIFIE 0.9.8 étape 2 : accès au dossier médical (médecin du patient)
      (!p && estEnrolement() ? '<div class="card" style="margin-top:10px;padding:10px"><b>Nouvelle venue dans le parcours</b><div class="row" style="gap:8px;margin-top:6px"><select id="en_rv" style="flex:1">' + optMedecins('') + '</select><button class="btn pri" onclick="EN.nouvelleVenue(\'' + id + '\')">Enregistrer la venue</button></div></div>' : ''),
      '<button class="btn" onclick="EN.imprimerBadge(\'' + id + '\')">Imprimer le badge</button><button class="btn pri" onclick="closeM()">Fermer</button>');
  };

  /* =========================================================
     4. TRAJET : badge à la sortie (marche), à l'entrée (arrivée), prise en charge
     ========================================================= */
  function resumeTrajet(p){
    var t = maint();
    return (p.etapes || []).map(function(e, i){
      var r = {s:e.s, nom:I.nomSalle(e.s), t0:e.t0, ar:e.ar || 0, arAuto:!!e.arAuto, pc:e.pc || 0, par:e.par || ''};
      if(i > 0){ var dep = e.so || e.t0; if(e.ar) r.mar = e.ar - dep; else if(!e.pc && !e.t1 && !p.fin) r.enRoute = true; }
      var debutAtt = e.ar || e.t0; if(e.pc) r.att = Math.max(0, e.pc - debutAtt); else if(e.ar && !e.t1) r.att = t - e.ar;
      return r;
    });
  }
  function traceTrajet(p){ var v = venueDe(p); if(!v) return; v.trajet = resumeTrajet(p); v.sal = p.sal; if(p.fin){ v.fin = p.fin; v.issue = p.issue; } }
  // le dossier suit le bonhomme : chaque déplacement est noté dans la venue
  var apres0 = H.apresDeplacer;
  H.apresDeplacer = function(p, de, dest, extra){
    if(apres0) apres0(p, de, dest, extra);
    if(!p.dossier) return;
    traceTrajet(p);
    journal('Dossier ' + idLisible(p.dossier) + ' transmis : ' + I.nomSalle(de) + ' → ' + I.nomSalle(dest));
    save();
  };
  var prendre0 = H.avantPrendre;
  H.avantPrendre = function(p, e){
    if(prendre0) prendre0(p, e);
    if((p.etapes || []).length > 1 && !e.ar){ e.ar = e.pc; e.arAuto = true; }   // arrivée non badgée : comptée à la prise en charge
    setTimeout(function(){ if(p.dossier){ traceTrajet(p); save(); } }, 0);
  };
  /* Lecture d'un badge (caméra ou lecteur USB) */
  EN.badgeLu = function(code){
    var id = normId(code); if(!id) return;
    var p = ppDuDossier(id), d = D()[id], t = maint();
    if(!p){
      if(d && estEnrolement()) return EN.dossier(id);
      return toast(d ? 'Ce patient n\'a pas de parcours en cours.' : 'Badge inconnu : ' + idLisible(id));
    }
    var mes = I.mesSalles(), e = I.etapeCourante(p), prev = (p.etapes || [])[(p.etapes || []).length - 2];
    if(mes.indexOf(p.sal) > -1){
      if(prev && !e.ar && !e.pc){
        e.ar = t; e.arPar = USER.nom; I.ecrire(p); traceTrajet(p); save(); closeM(); I.redessiner();
        toast('Arrivée enregistrée en ' + I.nomSalle(p.sal) + ' : marche ' + I.duree(t - (e.so || e.t0)) + '. L\'attente commence.');
        return;
      }
      closeM(); return PP.ouvrir(p.id);   // patient de ma salle : l'envoyer ou le prendre en charge
    }
    if(prev && mes.indexOf(prev.s) > -1 && !e.so && !e.ar && !e.pc){
      e.so = t; I.ecrire(p); traceTrajet(p); save(); closeM(); I.redessiner();
      toast('Sortie enregistrée : le patient part vers ' + I.nomSalle(p.sal) + '. Le compteur de marche démarre.');
      return;
    }
    closeM(); toast('Ce patient est attendu en ' + I.nomSalle(p.sal) + '.');
    if(voitIdentite(p) || I.gestion()) PP.ouvrir(p.id);
  };
  var FLUX = null, BOUCLE = null;
  function arreter(){ clearTimeout(BOUCLE); BOUCLE = null; if(FLUX){ FLUX.getTracks().forEach(function(x){ x.stop(); }); FLUX = null; } }
  function chargerJsQR(){ return window.jsQR ? Promise.resolve() : new Promise(function(ok, ko){ var s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
  EN.scanner = function(){
    arreter();
    modal('Scanner un badge', '<div class="en-scan"><video id="en_v" playsinline muted></video><div class="mute" id="en_vl" style="font-size:13px;margin:6px 0">Démarrage de la caméra…</div>' +
      '<label style="font-size:13px;font-weight:600">Ou lecteur QR / saisie de l\'identifiant<input id="en_code" autocomplete="off" placeholder="Identifiant du patient" style="width:100%;margin-top:4px" onkeydown="if(event.key===\'Enter\'){EN.badgeLu(this.value);}"></label></div>',
      '<button class="btn" onclick="EN.badgeLu(document.getElementById(\'en_code\').value)">Valider</button><button class="btn" onclick="closeM()">Fermer</button>');
    setTimeout(function(){ var i = document.getElementById('en_code'); if(i) i.focus(); }, 60);
    var v = document.getElementById('en_v'), lbl = document.getElementById('en_vl');
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ if(lbl) lbl.textContent = 'Caméra indisponible : utilisez un lecteur QR ou saisissez l\'identifiant.'; return; }
    navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}, audio:false}).then(function(f){
      if(!document.getElementById('en_v')){ f.getTracks().forEach(function(x){ x.stop(); }); return; }
      FLUX = f; v.srcObject = f; v.play().catch(function(){});
      return chargerJsQR().then(function(){
        if(lbl) lbl.textContent = 'Présentez le QR code du badge à la caméra.';
        var cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently:true});
        var tour = function(){
          if(!FLUX || !document.getElementById('en_v')) return arreter();
          try{ if(v.videoWidth){ cv.width = v.videoWidth; cv.height = v.videoHeight; cx.drawImage(v, 0, 0); var im = cx.getImageData(0, 0, cv.width, cv.height), c = jsQR(im.data, im.width, im.height, {inversionAttempts:'attemptBoth'}); if(c && c.data){ arreter(); return EN.badgeLu(c.data); } } }catch(e){}
          BOUCLE = setTimeout(tour, 250);
        };
        tour();
      });
    }).catch(function(){ if(lbl) lbl.textContent = 'Caméra refusée ou absente : utilisez un lecteur QR ou saisissez l\'identifiant.'; });
  };
  var closeM0 = window.closeM;
  window.closeM = function(){ arreter(); return closeM0.apply(this, arguments); };

  /* ---------------------------------------------------------------- affichage dans le parcours */
  var barre0 = H.barreExtra;
  H.barreExtra = function(){ return (barre0 ? barre0() : '') + (I.mesSalles().length ? ' <button class="btn sm" onclick="EN.scanner()">Scanner un badge</button>' : '') + (estEnrolement() || (USER && USER.role === 'caisse') ? ' <button class="btn sm" onclick="EN.recherche()">Rechercher un patient</button>' : ''); };   // MODIFIE 0.9.8 (refonte) : « Nouveau patient (fiche) » passé dans la case Enrôlement
  var jeton0 = H.jetonExtra;
  H.jetonExtra = function(p){
    var h = jeton0 ? jeton0(p) : '';
    if(!p.dossier) return h;
    var d = D()[p.dossier], e = I.etapeCourante(p);
    if(d && voitNom(p)) h += '<span class="chip idt">' + esc(nomComplet(d)) + '</span>';
    if(!p.fin && e && (p.etapes || []).length > 1 && !e.ar && !e.pc) h += '<span class="chip mar">' + (e.so ? 'En route ' + I.duree(maint() - e.so) : 'Envoyé, pas encore badgé') + '</span>';
    return h;
  };
  var ouvrir0 = H.ouvrirExtra;
  H.ouvrirExtra = function(p, agir){
    var r = ouvrir0 ? ouvrir0(p, agir) || {} : {};
    var c = '', a = '';
    if(p.dossier){
      var d = D()[p.dossier], v = venueDe(p);
      c += '<div class="card" style="margin-top:10px;padding:10px"><b>Dossier patient</b> · <span class="en-id" style="font-size:15px">' + esc(idLisible(p.dossier)) + '</span>' +
        (d && voitIdentite(p) ? '<div>' + esc(nomComplet(d)) + ' · né(e) le ' + esc(dateFr(d.naiss)) + ' (' + age(d.naiss) + ' ans)' + (d.cnamgs ? ' · CNAMGS ' + esc(d.cnamgs) : '') + '</div>' : (d && voitNom(p) ? '<div><b>' + esc(nomComplet(d)) + '</b> · ' + age(d.naiss) + ' ans</div><div class="mute" style="font-size:12px">Date de naissance et n° CNAMGS : enrôlement, caisse et médecin du patient.</div>' : '<div class="mute" style="font-size:12px">Nom visible des services qui prennent en charge le patient.</div>')) +   // MODIFIE 0.9.8 : nom visible des services (choix B)
        (v ? '<div class="mute" style="font-size:12px;margin-top:2px">Médecin attribué : ' + esc(v.medNom) + ' (' + esc(v.spec) + ')</div>' : '') +
        '<div style="margin-top:6px"><b style="font-size:13px">Trajet de service en service</b>' + trajetHTML(resumeTrajet(p)) + '</div></div>';
      if(d && (voitIdentite(p) || estEnrolement())) a += '<button class="btn" onclick="EN.dossier(\'' + p.dossier + '\')">Dossier complet</button>';
      if(estEnrolement()) a += '<button class="btn" onclick="EN.badge(\'' + p.dossier + '\',\'' + p.id + '\')">Badge</button>';
    } else if(!p.fin && estEnrolement()){
      c += '<div class="pp-warn" style="margin-top:10px">Patient sans fiche : complétez sa fiche pour lui donner un identifiant, un badge et une facture.</div>';
      a += '<button class="btn pri" onclick="EN.fiche(\'' + p.id + '\')">Compléter sa fiche</button>';
    }
    return {corps:(r.corps || '') + c, acts:(r.acts || '') + a, avant:r.avant || ''};
  };
  EN.version = VERSION;
})();
