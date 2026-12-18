(function(){
  'use strict';
  /* =========================================================
     VIGIE 0.9.8 (14/12/2026) – BUREAU D'ENRÔLEMENT ET SUIVI DU TRAJET PAR BADGE
     ERGI SYSTEMS NUMERIC
     1. Fiche patient : sexe, nom, prénom, date et lieu de naissance, profession,
        n° CNAMGS, téléphone, e-mail, type de consultation (Généraliste ou
        Professeur), médecin attribué avec le coût de sa prestation (quote-part).
     2. Identifiant patient, imprimé en CODE-BARRES (Code 128) sur le BRACELET du patient
        (MODIFIE 0.9.8, 14/12/2026 : avant, QR code sur un badge) :
        sexe (01 masculin, 02 féminin) + mois et année de naissance (MMAA) + code
        de l'hôpital + date d'enregistrement (JJMMAA) + numéro du jour (001…).
        Exemple : 01 0397 CHUL 141226 001. Le numéro du jour vient du compteur
        partagé du parcours : deux patients ne peuvent pas avoir le même identifiant.
     3. Le dossier patient suit le bonhomme : chaque déplacement est enregistré dans
        le dossier (trajet). Recherche par identifiant, n° CNAMGS, téléphone ou nom ;
        nouvelle venue d'un patient déjà connu.
     4. Bracelet (MODIFIE 0.9.8, demande d'Eric du 14/12/2026) : le trajet commence quand le
        service précédent envoie le bonhomme ; dans le service suivant, 1er scan du bracelet
        sur la borne = ARRIVÉE (fin du trajet, début de l'attente), 2e scan = PRISE EN
        CHARGE (fin de l'attente). Même principe pour chaque déplacement. Lecture par une
        douchette (USB), ou par la caméra d'un téléphone ou d'une tablette. « Mode borne » :
        écran plein laissé ouvert dans le bureau, chaque scan est traité tout seul.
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
  /* AJOUTE 0.9.8 : bracelet à code-barres Code 128 (JsBarcode, licence MIT), lisible par toutes les douchettes
     et par la caméra des téléphones et tablettes (BarcodeDetector, sinon ZXing, licence Apache 2.0) */
  function chargerScript(src, pret){ return pret() ? Promise.resolve() : new Promise(function(ok, ko){ var x = document.createElement('script'); x.src = src; x.onload = function(){ ok(); }; x.onerror = function(){ ko(new Error('script ' + src)); }; document.head.appendChild(x); }); }
  var pretCB = chargerScript('vendor/JsBarcode.code128.min.js', function(){ return !!window.JsBarcode; }).catch(function(){});
  function codeBarres(id, h){
    if(!window.JsBarcode) return '<span class="en-id">' + esc(idLisible(id)) + '</span>';
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    try{ JsBarcode(s, id, {format:'CODE128', width:2, height:h || 70, displayValue:false, margin:12, background:'#ffffff', lineColor:'#000000'}); }catch(e){ return '<span class="en-id">' + esc(id) + '</span>'; }
    var w = parseFloat(s.getAttribute('width')) || 300, hh = parseFloat(s.getAttribute('height')) || 90;
    s.removeAttribute('width'); s.removeAttribute('height'); s.removeAttribute('style');
    s.setAttribute('viewBox', '0 0 ' + w + ' ' + hh); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('class', 'encb'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Code-barres ' + id);
    return s.outerHTML;
  }
  EN.codeBarres = codeBarres;
  EN.pretCB = function(){ return pretCB; };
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
    if(p && p.transport && p.transport.login === USER.login) return true;   // AJOUTE (14/12/2026) : l'ambulancier ou le brancardier voit le nom du patient qu'il transporte (vérification d'identité), pas des autres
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
    '.en-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px}.en-f label{display:block;font-size:13px;font-weight:600}.en-f input,.en-f select{width:100%;box-sizing:border-box;margin-top:3px}.en-pc-t{grid-column:1/-1;font-weight:700;font-size:13px;margin-top:6px;padding-top:6px;border-top:1px solid #e3e8ef}.en-f .full{grid-column:1/-1}' +   // MODIFIE 1.0 : + .en-pc-t (titre « Personne en charge »)
    '@media(max-width:600px){.en-f{grid-template-columns:minmax(0,1fr)}}' +
    '.en-sexe{display:flex;gap:18px;margin-top:6px;font-weight:400}.en-f .en-sexe label{display:inline-flex;gap:6px;align-items:center;font-weight:400;font-size:14px}.en-f .en-sexe input{width:auto;margin:0}.en-badge .enqr svg{width:100%;height:auto;display:block}.en-cout{background:#eef6ff;border-radius:8px;padding:8px 10px;font-size:14px}' +
    '.en-badge{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.en-badge .enqr{width:170px;height:auto;display:block;background:#fff;padding:6px;border:1px solid #dde5ee;border-radius:8px}.en-id{font:700 22px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.04em}' +
    '.en-tr td,.en-tr th{font-size:12.5px;padding:5px 6px}.en-mar{color:#b45309;font-weight:600}' +
    '.chip.mar{background:#fff4e0;color:#9a5b00}.chip.idt{background:#eef2f7;color:#24323f}' +
    '.en-scan video{width:100%;max-height:260px;background:#0c1a26;border-radius:10px}.en-res{border-top:1px solid #e3eaf2;padding:8px 0}' +
    '.brac{display:flex;align-items:center;gap:14px;border:1px solid #c9d3de;border-radius:16px;padding:10px 16px;background:#fff;color:#111;max-width:680px;flex-wrap:wrap}.brac .bt{flex:1;min-width:180px;font-size:13px;line-height:1.35}.brac .bt small{display:block;color:#555;font-size:11px}.brac .bt b{display:block;font-size:16px}.brac .bc{text-align:center}.brac .encb{width:300px;height:64px;display:block}.brac .bid{font:700 14px ui-monospace,Menlo,monospace;letter-spacing:.06em}' +   // AJOUTE 0.9.8 : bracelet
    '.pbrac{font-family:Arial,Helvetica,sans-serif;color:#000;width:200mm;height:25mm;box-sizing:border-box;border:1px dashed #999;border-radius:12mm;padding:2mm 10mm;display:flex;align-items:center;gap:6mm}.pbrac .bt{flex:1;font-size:9pt;line-height:1.25}.pbrac .bt b{font-size:11pt;display:block}.pbrac .encb{width:78mm;height:13mm;display:block}.pbrac .bid{font:700 8.5pt monospace;text-align:center;letter-spacing:.05em}' +   // AJOUTE 0.9.8 : impression du bracelet (200 x 25 mm)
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
      chargeChamps(pre.charge) +   // AJOUTE 1.0 : partie « Personne en charge »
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
    return {sexe:sx ? sx.value : '', nom:g('en_nom').toUpperCase(), prenom:g('en_prenom'), naiss:g('en_naiss'), lieu:g('en_lieu'), prof:g('en_prof'), cnamgs:g('en_cnamgs'), tel:g('en_tel'), mail:g('en_mail'), type:g('en_type'), med:g('en_med'), charge:lireCharge()};   // MODIFIE 1.0 : + charge (personne en charge)
  }
  /* AJOUTE 1.0 (18/12/2026) : PERSONNE EN CHARGE du patient (ayant droit, personne à prévenir, garant) :
     nom, prénom, téléphone, e-mail, fonction ou lieu de travail / de domicile. Facultative ; visible là où
     l'identité du patient l'est (enrôlement, caisse, médecin du patient). */
  function chargeChamps(c){   // AJOUTE 1.0
    c = c || {}; var w = function(k){ return esc(c[k] || ''); };
    return '<div class="full en-pc-t">Personne en charge <span class="mute">(ayant droit, à prévenir ; facultatif)</span></div>' +
      '<label>Nom<input id="en_pc_nom" maxlength="60" autocomplete="off" value="' + w('nom') + '"></label><label>Prénom<input id="en_pc_prenom" maxlength="60" autocomplete="off" value="' + w('prenom') + '"></label>' +
      '<label>Téléphone<input id="en_pc_tel" maxlength="20" inputmode="tel" value="' + w('tel') + '"></label><label>E-mail<input id="en_pc_mail" type="email" maxlength="80" value="' + w('mail') + '"></label>' +
      '<label class="full">Fonction, lieu de travail ou de domicile<input id="en_pc_fn" maxlength="100" placeholder="Ex. : enseignant, lycée Léon-Mba, Libreville" value="' + w('fn') + '"></label>';
  }
  function lireCharge(){   // AJOUTE 1.0
    var g = function(id){ var e = document.getElementById(id); return e ? e.value.trim() : ''; };
    var c = {nom:g('en_pc_nom').toUpperCase(), prenom:g('en_pc_prenom'), tel:g('en_pc_tel'), mail:g('en_pc_mail'), fn:g('en_pc_fn')};
    return (c.nom || c.prenom || c.tel || c.mail || c.fn) ? c : null;
  }
  function erreurCharge(c){   // AJOUTE 1.0
    if(!c) return '';
    if(!c.nom) return 'Personne en charge : indiquez au moins son nom.';
    if(!c.tel && !c.mail) return 'Personne en charge : indiquez son téléphone ou son e-mail.';
    if(c.tel && !/^[+\d][\d .-]{5,19}$/.test(c.tel)) return 'Personne en charge : le téléphone n\'est pas valide.';
    if(c.mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.mail)) return 'Personne en charge : l\'e-mail n\'est pas valide.';
    return '';
  }
  function chargeHTML(c){   // AJOUTE 1.0 : affichage dans le dossier
    if(!c) return '<span class="mute">Personne en charge : non renseignée</span>';
    return '<b>Personne en charge :</b> ' + esc([c.nom, c.prenom].filter(Boolean).join(' ')) + (c.fn ? ' · ' + esc(c.fn) : '') + (c.tel ? ' · Tél. ' + esc(c.tel) : '') + (c.mail ? ' · ' + esc(c.mail) : '');
  }
  EN.chargeHTML = chargeHTML;   // AJOUTE 1.0
  EN.charge = function(id){   // AJOUTE 1.0 : modifier la personne en charge (bureau d'enrôlement)
    var d = D()[id]; if(!d) return;
    if(!estEnrolement()) return toast('Seul le bureau d\'enrôlement modifie la fiche.');   // SÉCURITÉ
    modal('Personne en charge', '<p class="mute" style="margin-top:0">' + esc(nomComplet(d)) + ' · ' + esc(idLisible(id)) + '</p><div class="en-f">' + chargeChamps(d.charge) + '</div><div id="en_err" style="color:#b42318;font-size:13px;margin-top:8px"></div>',
      '<button class="btn" onclick="EN.dossier(\'' + id + '\')">Retour</button><button class="btn pri" onclick="EN.chargeOk(\'' + id + '\')">Enregistrer</button>');
  };
  EN.chargeOk = function(id){   // AJOUTE 1.0
    var d = D()[id]; if(!d || !estEnrolement()) return false;   // SÉCURITÉ
    var c = lireCharge(), pb = erreurCharge(c), er = document.getElementById('en_err');
    if(pb){ if(er) er.textContent = pb; return false; }
    d.charge = c; journal('Personne en charge ' + (c ? 'mise à jour' : 'retirée') + ' : dossier ' + idLisible(id)); save();
    if(EN.ecrire) try{ EN.ecrire(id); }catch(e){}
    EN.dossier(id); toast('Fiche mise à jour.'); return true;
  };
  function erreurFiche(f){
    if(!f.sexe) return 'Choisissez le sexe (il compose l\'identifiant : 01 ou 02).';
    if(!f.nom || !f.prenom) return 'Le nom et le prénom sont obligatoires.';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(f.naiss) || new Date(f.naiss) > new Date() || +f.naiss.slice(0, 4) < 1900) return 'Indiquez une date de naissance valide.';
    if(f.mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.mail)) return 'L\'e-mail n\'est pas valide.';
    var ec = erreurCharge(f.charge); if(ec) return ec;   // AJOUTE 1.0 : personne en charge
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
      var d = {id:'', sexe:f.sexe, nom:f.nom, prenom:f.prenom, naiss:f.naiss, lieu:f.lieu, prof:f.prof, cnamgs:f.cnamgs, tel:f.tel, mail:f.mail, charge:f.charge || null, cree:maint(), creePar:USER.nom, venues:[]};   // MODIFIE 1.0 : + charge (personne en charge)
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
  /* AJOUTE (cahier des charges §3.1, rendez-vous) : nouvelle venue d'un patient connu avec le médecin du rendez-vous ;
     renvoie le patient du parcours (ou null). Mêmes règles que EN.nouvelleVenue : enrôlement seulement, pas de 2e parcours. */
  EN.venueAvec = async function(id, medLogin){   // AJOUTE
    if(!estEnrolement()) { toast('Seul le bureau d\'enrôlement enregistre l\'arrivée du patient.'); return null; }   // SÉCURITÉ (AJOUTE)
    var d = D()[id]; if(!d) { toast('Dossier introuvable.'); return null; }   // AJOUTE
    if(ppDuDossier(id)) { toast('Ce patient a déjà un parcours en cours.'); return null; }   // AJOUTE
    try{ var p = await nouvelleVenue(d, medLogin), parti = versCaisse(p); closeM(); EN.badge(id, p.id, parti); return p; }catch(e){ toast('Venue impossible : ' + e.message); return null; }   // AJOUTE : même suite qu'une venue normale (caisse, bracelet)
  };
  EN.estEnrolement = function(){ return estEnrolement(); };   // AJOUTE (cahier des charges §3.1) : utilisé par les rendez-vous

  /* AJOUTE 0.9.8 (refonte, choix a) : dès l'enregistrement de la fiche, le patient part à la caisse */
  function versCaisse(p){
    if(!p || p.sal !== 'accueil' || !I.salle('caisse') || !I.peutAgir(p)) return false;
    try{ PP.deplacer(p.id, 'caisse'); return true; }catch(e){ return false; }
  }
  EN.versCaisse = versCaisse;

  /* ---------------------------------------------------------------- 2. bracelet (code-barres) — MODIFIE 0.9.8 : avant, badge à QR code */
  function nomHop(){ return (S.settings && S.settings.hopital) || (S.etab && S.etab.nom) || ''; }
  function braceletHTML(d, classe){
    return '<div class="' + (classe || 'brac') + '"><div class="bt"><small>' + esc(nomHop()) + '</small><b>' + esc(nomComplet(d)) + '</b>' + (d.sexe === '01' ? 'Masculin' : 'Féminin') + ' · né(e) le ' + esc(dateFr(d.naiss)) + ' (' + age(d.naiss) + ' ans)</div>' +
      '<div class="bc">' + codeBarres(d.id) + '<div class="bid">' + esc(idLisible(d.id)) + '</div></div></div>';
  }
  EN.badge = function(id, pid, parti){   // nom gardé pour les appels existants : affiche le BRACELET
    var d = D()[id]; if(!d) return;
    if(!window.JsBarcode){ pretCB.then(function(){ EN.badge(id, pid, parti); }); return; }
    var p = pid ? I.ST.pts[pid] : ppDuDossier(id), v = p && venueDe(p), l = v && v.lignes.find(function(x){ return x.k === 'consult'; });
    modal('Bracelet du patient',
      '<p class="mute" style="margin-top:0;font-size:13px">Dossier créé : le bonhomme est dans le parcours, son bracelet porte le code-barres de son identifiant.</p>' +
      braceletHTML(d) +
      (v ? '<div class="en-cout" style="margin-top:10px">' + esc(v.medNom) + ' · ' + esc(v.spec) + (l ? ' : <b>' + F(l.mt) + '</b> à payer à la caisse' : '') + '</div>' : '') +
      '<div class="mute" style="font-size:12px;margin-top:6px">Identifiant : sexe · mois et année de naissance · code de l\'hôpital · date d\'enregistrement · numéro du jour.</div>' +
      (parti ? '<div class="pp-note" style="margin-top:10px">Le patient est envoyé à la caisse : imprimez son bracelet et attachez-le à son poignet. À la caisse, son bracelet est scanné à l\'arrivée, puis à la prise en charge.</div>' : ''),
      '<button class="btn pri" onclick="EN.imprimerBadge(\'' + id + '\')">Imprimer le bracelet</button>' + (p && I.peutAgir(p) && p.sal !== 'caisse' && I.salle('caisse') ? '<button class="btn" onclick="closeM();PP.deplacer(\'' + p.id + '\',\'caisse\')">Envoyer à la caisse</button>' : '') + '<button class="btn" onclick="closeM()">Fermer</button>');
  };
  EN.imprimerBadge = function(id){   // imprime le BRACELET (200 x 25 mm)
    var d = D()[id]; if(!d) return;
    if(!window.JsBarcode){ pretCB.then(function(){ EN.imprimerBadge(id); }); return; }
    imprimer(braceletHTML(d, 'pbrac'));
  };
  EN.braceletHTML = function(id){ var d = D()[id]; return d ? braceletHTML(d) : ''; };

  /* ---------------------------------------------------------------- 3. recherche et dossier */
  EN.recherche = function(q){
    modal('Rechercher un patient', '<div class="row" style="gap:8px"><input id="en_q" style="flex:1" placeholder="Identifiant, n° CNAMGS, téléphone ou nom" value="' + esc(q || '') + '" onkeydown="if(event.key===\'Enter\')EN.chercher()"><button class="btn pri" onclick="EN.chercher()">Chercher</button></div><div id="en_rs" style="margin-top:10px"></div>',
      '<button class="btn" onclick="EN.scanner()">Scanner le bracelet</button><button class="btn" onclick="closeM()">Fermer</button>');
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
    return '<div style="overflow-x:auto"><table class="en-tr"><tr><th>Service</th><th>Envoyé</th><th>Trajet</th><th>Arrivée (scan)</th><th>Attente</th><th>Pris en charge</th><th>Par</th></tr>' + tr.map(function(e){
      return '<tr><td>' + esc(e.nom) + '</td><td>' + (e.t0 ? I.heure(e.t0) : '') + '</td><td>' + (e.mar != null ? '<span class="en-mar">' + I.duree(e.mar) + '</span>' : (e.enRoute ? '<span class="en-mar">en route</span>' : '—')) + '</td><td>' + (e.ar ? I.heure(e.ar) + (e.arAuto ? ' *' : '') : '—') + '</td><td>' + (e.att != null ? I.duree(e.att) : '—') + '</td><td>' + (e.pc ? I.heure(e.pc) : '—') + '</td><td>' + esc(e.par || '') + '</td></tr>';
    }).join('') + '</table></div><div class="mute" style="font-size:11px">* arrivée sans scan du bracelet : comptée à la prise en charge.</div>';
  }
  EN.trajetHTML = trajetHTML;
  EN.dossier = function(id){
    var d = D()[id]; if(!d) return toast('Dossier introuvable.');
    var p = ppDuDossier(id), voit = voitIdentite(p) || estEnrolement() || (USER && USER.role === 'caisse');
    if(!voit) return toast('Le dossier complet est réservé au bureau d\'enrôlement, à la caisse et au médecin du patient.');   // SÉCURITÉ
    var vs = (d.venues || []).slice().reverse();
    modal('Dossier patient',
      '<div class="en-badge"><div style="width:220px;background:#fff;padding:4px;border-radius:8px">' + codeBarres(id, 50) + '</div><div><div class="en-id" style="font-size:18px">' + esc(idLisible(id)) + '</div><b>' + esc(nomComplet(d)) + '</b><div class="mute" style="font-size:13px">' + (d.sexe === '01' ? 'Masculin' : 'Féminin') + ' · né(e) le ' + esc(dateFr(d.naiss)) + (d.lieu ? ' à ' + esc(d.lieu) : '') + ' (' + age(d.naiss) + ' ans)' + (d.prof ? ' · ' + esc(d.prof) : '') + '<br>' + (d.cnamgs ? 'CNAMGS ' + esc(d.cnamgs) + ' · ' : '') + esc(d.tel || '') + (d.mail ? ' · ' + esc(d.mail) : '') + '</div></div></div>' +
      '<div class="en-pc" style="margin-top:8px;font-size:13px">' + chargeHTML(d.charge) + (estEnrolement() ? ' <button class="btn sm" onclick="EN.charge(\'' + id + '\')">' + (d.charge ? 'Modifier' : 'Ajouter') + '</button>' : '') + '</div>' +   // AJOUTE 1.0 : personne en charge
      vs.map(function(v){ var tot = v.lignes.reduce(function(a, l){ return a + l.mt; }, 0), du = v.lignes.filter(function(l){ return l.etat === 'du'; }).reduce(function(a, l){ return a + l.mt; }, 0);
        return '<div class="card" style="margin-top:10px;padding:10px"><b>Venue du ' + esc(new Date(v.debut).toLocaleDateString('fr-FR')) + '</b> · n° ' + esc(v.num) + ' · ' + esc(v.medNom) + ' (' + esc(v.spec) + ')' + (v.fin ? ' · sorti à ' + I.heure(v.fin) : ' · <b>en cours</b>') +
          '<div class="mute" style="font-size:12px">Facture : ' + F(tot) + (du ? ' · <b style="color:#b42318">reste ' + F(du) + '</b>' : ' · payée') + '</div>' + trajetHTML(v.trajet) + (window.DM && !DM.droits(id, v.id).aucun && DM.droits(id, v.id).tout ? '<button class="btn sm pri" style="margin-top:6px" onclick="DM.consult(\'' + id + '\',\'' + v.id + '\')">Dossier médical</button>' : '') + '</div>'; }).join('') +   // MODIFIE 0.9.8 étape 2 : accès au dossier médical (médecin du patient)
      (!p && estEnrolement() ? '<div class="card" style="margin-top:10px;padding:10px"><b>Nouvelle venue dans le parcours</b><div class="row" style="gap:8px;margin-top:6px"><select id="en_rv" style="flex:1">' + optMedecins('') + '</select><button class="btn pri" onclick="EN.nouvelleVenue(\'' + id + '\')">Enregistrer la venue</button></div></div>' : ''),
      '<button class="btn" onclick="EN.imprimerBadge(\'' + id + '\')">Imprimer le bracelet</button><button class="btn pri" onclick="closeM()">Fermer</button>');   // MODIFIE 0.9.8 : bracelet
  };

  /* =========================================================
     4. TRAJET ET BRACELET (MODIFIE 0.9.8, demande d'Eric du 14/12/2026)
     Le trajet commence quand le service précédent envoie le bonhomme. Dans le service suivant :
     1er scan du bracelet = ARRIVÉE (fin du trajet, début de l'attente) ;
     2e scan = PRISE EN CHARGE (fin de l'attente). Même principe à chaque déplacement.
     (SUPPRIME 0.9.8 : scan « à la sortie » du service précédent ; le trajet compte depuis l'envoi.)
     ========================================================= */
  function resumeTrajet(p){
    var t = maint();
    return (p.etapes || []).map(function(e, i){
      var r = {s:e.s, nom:I.nomSalle(e.s), t0:e.t0, ar:e.ar || 0, arAuto:!!e.arAuto, pc:e.pc || 0, par:e.par || ''};
      if(i > 0){ if(e.ar) r.mar = e.ar - e.t0; else if(!e.pc && !e.t1 && !p.fin) r.enRoute = true; }   // MODIFIE 0.9.8 : trajet depuis l'envoi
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
    if((p.etapes || []).length > 1 && !e.ar){ e.ar = e.pc; e.arAuto = true; }   // arrivée non scannée (bouton « Prendre en charge ») : comptée à la prise en charge
    setTimeout(function(){ if(p.dossier){ traceTrajet(p); save(); } }, 0);
  };
  /* Un scan de bracelet : arrivée (1er scan) ou prise en charge (2e scan) dans le service de l'agent.
     Rend {type, msg, p, id} : arrivee | pec | deja | ailleurs | termine | inconnu | vide */
  EN.traiterScan = function(code){
    var id = normId(code); if(!id) return {type:'vide', msg:'Code vide.'};
    var p = ppDuDossier(id), d = D()[id], t = maint();
    if(!p) return d ? {type:'termine', id:id, msg:'Ce patient n\'a pas de parcours en cours.'} : {type:'inconnu', id:id, msg:'Bracelet inconnu : ' + idLisible(id)};
    var e = I.etapeCourante(p), salle = I.nomSalle(p.sal);
    if(I.mesSalles().indexOf(p.sal) < 0 || !I.peutAgir(p)) return {type:'ailleurs', id:id, p:p, msg:'Ce patient est attendu en ' + salle + ', pas ici.'};
    if((p.etapes || []).length > 1 && !e.ar && !e.pc){
      e.ar = t; e.arPar = USER.nom; I.ecrire(p); traceTrajet(p); save(); I.redessiner();
      journalPP('Arrivée scannée : ' + idLisible(id) + ' en ' + salle);
      return {type:'arrivee', id:id, p:p, duree:t - e.t0, msg:'Arrivée en ' + salle + ' : trajet ' + I.duree(t - e.t0) + '. L\'attente commence.'};
    }
    if(!e.pc){
      var att = t - (e.ar || e.t0);
      PP.prendre(p.id);
      journalPP('Prise en charge scannée : ' + idLisible(id) + ' en ' + salle);
      return {type:'pec', id:id, p:p, duree:att, msg:'Prise en charge en ' + salle + ' : attente ' + I.duree(att) + '.'};
    }
    return {type:'deja', id:id, p:p, msg:'Déjà pris en charge en ' + salle + ' depuis ' + I.heure(e.pc) + '.'};
  };
  function journalPP(t){ try{ I.journalPP(t); }catch(e){} }
  /* Lecture d'un bracelet hors borne (bouton « Scanner un bracelet ») */
  EN.badgeLu = function(code){
    var r = EN.traiterScan(code);
    if(r.type === 'vide') return;
    if(r.type === 'termine' && estEnrolement()){ closeM(); return EN.dossier(r.id); }
    if(r.type === 'deja'){ closeM(); return PP.ouvrir(r.p.id); }
    closeM(); toast(r.msg);
    if(r.type === 'ailleurs' && r.p && (voitIdentite(r.p) || I.gestion())) PP.ouvrir(r.p.id);
  };
  /* Caméra : BarcodeDetector (Chrome, Android) sinon ZXing (iPhone, iPad, autres) ; code-barres Code 128 (et anciens QR) */
  var LECT = null;
  function arreterLecteur(seulModal){
    if(!LECT || (seulModal && !LECT.modal)) return;
    LECT.stop = true; clearTimeout(LECT.t); if(LECT.flux) LECT.flux.getTracks().forEach(function(x){ x.stop(); }); LECT = null;
  }
  async function lecteur(video, surCode, surEtat, modalLie){
    arreterLecteur();
    var L = LECT = {stop:false, modal:!!modalLie, dernier:'', tDernier:0};
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ surEtat('Caméra indisponible : utilisez une douchette ou saisissez l\'identifiant.'); LECT = null; return; }
    try{ L.flux = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment', width:{ideal:1280}, height:{ideal:720}}, audio:false}); }
    catch(e){ surEtat('Caméra refusée ou absente : utilisez une douchette ou saisissez l\'identifiant.'); if(LECT === L) LECT = null; return; }
    if(L.stop || LECT !== L){ L.flux.getTracks().forEach(function(x){ x.stop(); }); return; }
    video.srcObject = L.flux; video.play().catch(function(){});
    var det = null, zx = null;
    if('BarcodeDetector' in window){ try{ var f = await BarcodeDetector.getSupportedFormats(); if(f.indexOf('code_128') > -1) det = new BarcodeDetector({formats:f.indexOf('qr_code') > -1 ? ['code_128', 'qr_code'] : ['code_128']}); }catch(e){} }
    if(!det){
      try{ await chargerScript('vendor/zxing.min.js', function(){ return !!window.ZXing; }); var hi = new Map(); hi.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.CODE_128, ZXing.BarcodeFormat.QR_CODE]); hi.set(ZXing.DecodeHintType.TRY_HARDER, true); zx = new ZXing.MultiFormatReader(); zx.setHints(hi); }
      catch(e){ surEtat('Lecture par caméra indisponible : utilisez une douchette ou saisissez l\'identifiant.'); return; }
    }
    surEtat('Présentez le code-barres du bracelet à la caméra.');
    var cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently:true});
    var lu = function(txt){ var n = normId(txt), t = maint(); if(!n || (n === L.dernier && t - L.tDernier < 3000)) return; L.dernier = n; L.tDernier = t; surCode(n); };
    var tour = async function(){
      if(L.stop || LECT !== L) return;
      try{
        if(video.videoWidth){
          if(det){ var r = await det.detect(video); if(r && r.length && r[0].rawValue) lu(r[0].rawValue); }
          else { cv.width = video.videoWidth; cv.height = video.videoHeight; cx.drawImage(video, 0, 0); try{ var res = zx.decodeWithState(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(cv)))); if(res) lu(res.getText()); }catch(e){} }
        }
      }catch(e){}
      if(!L.stop && LECT === L) L.t = setTimeout(tour, 200);
    };
    tour();
  }
  EN.lecteur = lecteur; EN.arreterLecteur = arreterLecteur;
  EN.scanner = function(){
    modal('Scanner un bracelet', '<div class="en-scan"><video id="en_v" playsinline muted></video><div class="mute" id="en_vl" style="font-size:13px;margin:6px 0">Démarrage de la caméra…</div>' +
      '<label style="font-size:13px;font-weight:600">Ou douchette / saisie de l\'identifiant<input id="en_code" autocomplete="off" placeholder="Identifiant du patient" style="width:100%;margin-top:4px" onkeydown="if(event.key===\'Enter\'){EN.badgeLu(this.value);}"></label>' +
      '<div class="mute" style="font-size:12px;margin-top:6px">1er scan : arrivée du patient · 2e scan : prise en charge.</div></div>',
      '<button class="btn" onclick="EN.badgeLu(document.getElementById(\'en_code\').value)">Valider</button><button class="btn" onclick="closeM()">Fermer</button>');
    setTimeout(function(){ var i = document.getElementById('en_code'); if(i) i.focus(); }, 60);
    var v = document.getElementById('en_v'), lbl = document.getElementById('en_vl');
    lecteur(v, function(code){ arreterLecteur(); EN.badgeLu(code); }, function(t){ if(lbl) lbl.textContent = t; }, true);
  };
  var closeM0 = window.closeM;
  window.closeM = function(){ arreterLecteur(true); return closeM0.apply(this, arguments); };   // la caméra de la borne reste allumée

  /* =========================================================
     5. MODE BORNE (AJOUTE 0.9.8, demande d'Eric du 14/12/2026)
     Écran plein laissé ouvert dans le bureau d'un service (ordinateur avec douchette USB,
     ou tablette / téléphone avec sa caméra). Chaque scan de bracelet est traité tout seul :
     1er scan = arrivée, 2e scan = prise en charge. Le compte connecté décide du service.
     ========================================================= */
  var BO = null;   // {log:[], minuteur, retour}
  function bip(type){
    try{
      var A = window.AudioContext || window.webkitAudioContext; if(!A) return;
      var c = BO && BO.audio || new A(); if(BO) BO.audio = c;
      var f = {arrivee:[880], pec:[660, 990], deja:[520], ailleurs:[300, 250], inconnu:[220], termine:[300]}[type] || [440];
      f.forEach(function(hz, i){ var o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; o.connect(g); g.connect(c.destination); var t0 = c.currentTime + i * 0.16; g.gain.setValueAtTime(0.18, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14); o.start(t0); o.stop(t0 + 0.15); });
    }catch(e){}
  }
  function nomVu(p){ var d = p && p.dossier && D()[p.dossier]; return d && voitNom(p) ? nomComplet(d) : ''; }
  function listeBorne(){
    var mes = I.mesSalles();
    var L = patientsActifs().filter(function(p){ return mes.indexOf(p.sal) > -1 && p.dossier; }).map(function(p){ var e = I.etapeCourante(p); return {p:p, e:e}; }).filter(function(x){ return x.e && !x.e.pc; });
    var t = maint();
    var route = L.filter(function(x){ return (x.p.etapes || []).length > 1 && !x.e.ar; }), att = L.filter(function(x){ return x.e.ar || (x.p.etapes || []).length < 2; });
    var lg = function(x, txt){ return '<div class="b-l"><span class="en-id">' + esc(idLisible(x.p.dossier)) + '</span>' + (nomVu(x.p) ? ' · ' + esc(nomVu(x.p)) : '') + '<br><small>' + txt + '</small></div>'; };
    return '<h3>En route vers vous (' + route.length + ')</h3>' + (route.map(function(x){ return lg(x, 'envoyé à ' + I.heure(x.e.t0) + ' · trajet ' + I.duree(t - x.e.t0)); }).join('') || '<div class="mute">Personne.</div>') +
      '<h3>Arrivés, en attente (' + att.length + ')</h3>' + (att.map(function(x){ return lg(x, 'arrivé à ' + I.heure(x.e.ar || x.e.t0) + ' · attente ' + I.duree(t - (x.e.ar || x.e.t0))); }).join('') || '<div class="mute">Personne.</div>');
  }
  function majBorne(){ if(!BO) return; var z = document.getElementById('b_liste'); if(z) z.innerHTML = listeBorne(); var j = document.getElementById('b_log'); if(j) j.innerHTML = BO.log.slice(0, 8).map(function(x){ return '<div class="b-l ' + x.type + '"><b>' + esc(x.h) + '</b> · ' + esc(x.txt) + '</div>'; }).join('') || '<div class="mute">Aucun scan pour l\'instant.</div>'; }
  function zoneRepos(){
    var z = document.getElementById('b_zone'); if(!z) return;
    z.className = 'b-zone';
    z.innerHTML = '<div class="b-ico">▌▍▌▌▍▌▍▍▌</div><div class="b-t">Scannez le bracelet du patient</div><div class="b-s">1er scan : arrivée (fin du trajet) · 2e scan : prise en charge (fin de l\'attente)</div>';
  }
  EN.borneScan = function(code){
    if(!BO) return null;
    var r = EN.traiterScan(code), z = document.getElementById('b_zone'); if(r.type === 'vide') return r;
    var nom = r.p ? nomVu(r.p) : '';
    var titre = {arrivee:'Arrivée enregistrée', pec:'Prise en charge', deja:'Déjà pris en charge', ailleurs:'Pas pour ce service', termine:'Parcours terminé', inconnu:'Bracelet inconnu'}[r.type] || '';
    var sous = r.type === 'arrivee' ? 'Trajet : ' + I.duree(r.duree) + ' · l\'attente commence' : r.type === 'pec' ? 'Attente : ' + I.duree(r.duree) : r.msg;
    if(z){ z.className = 'b-zone b-' + r.type; z.innerHTML = '<div class="b-t">' + esc(titre) + '</div><div class="b-id">' + esc(idLisible(r.id || '')) + '</div>' + (nom ? '<div class="b-nom">' + esc(nom) + '</div>' : '') + '<div class="b-s">' + esc(sous) + '</div>'; }
    bip(r.type);
    BO.log.unshift({h:I.heure(maint()), type:r.type, txt:idLisible(r.id || '') + (nom ? ' ' + nom : '') + ' : ' + titre.toLowerCase() + (r.type === 'arrivee' || r.type === 'pec' ? ' (' + sous.split(' · ')[0].toLowerCase() + ')' : '')});
    if(BO.log.length > 30) BO.log.length = 30;
    clearTimeout(BO.retour); BO.retour = setTimeout(zoneRepos, 5000);
    majBorne();
    return r;
  };
  EN.borne = function(){
    if(!USER || !I.mesSalles().length) return toast('La borne sert aux services du parcours patient.');
    EN.quitterBorne(true);
    closeM();
    BO = {log:[]};
    var noms = I.mesSalles().map(function(s){ return I.nomSalle(s); }).filter(function(x, i, a){ return a.indexOf(x) === i; }).join(', ');
    var b = document.createElement('div'); b.id = 'en_borne'; b.className = 'borne';
    b.innerHTML = '<div class="b-h"><div><b>VIGIE · Borne</b> <span>' + esc(noms) + '</span><br><small>' + esc(nomHop()) + ' · ' + esc(USER.nom) + '</small></div><div class="row" style="gap:8px"><button class="btn" id="b_cam" onclick="EN.borneCamera()">Caméra</button><button class="btn" onclick="EN.quitterBorne()">Quitter la borne</button></div></div>' +
      '<div class="b-c"><div><div id="b_zone"></div><video id="b_v" playsinline muted hidden></video><div class="mute" id="b_vl" style="font-size:13px;margin-top:6px"></div>' +
      '<label class="b-in">Douchette ou saisie de l\'identifiant<input id="b_in" autocomplete="off" inputmode="none" placeholder="Le scan s\'écrit ici tout seul" onkeydown="if(event.key===\'Enter\'){event.preventDefault();EN.borneScan(this.value);this.value=\'\';}"></label>' +
      '<h3>Derniers scans</h3><div id="b_log"></div></div><div class="b-side" id="b_liste"></div></div>';
    document.body.appendChild(b);
    zoneRepos(); majBorne();
    var garder = function(){ if(!BO) return; var i = document.getElementById('b_in'), m = document.getElementById('modal'); if(i && !m && document.activeElement !== i) i.focus(); };
    BO.focus = setInterval(garder, 700); garder();
    BO.minuteur = setInterval(majBorne, 5000);
  };
  EN.borneCamera = function(){
    if(!BO) return;
    var v = document.getElementById('b_v'), l = document.getElementById('b_vl'), bt = document.getElementById('b_cam');
    if(BO.cam){ BO.cam = false; arreterLecteur(); v.hidden = true; if(l) l.textContent = ''; if(bt) bt.textContent = 'Caméra'; return; }
    BO.cam = true; v.hidden = false; if(bt) bt.textContent = 'Arrêter la caméra';
    lecteur(v, function(code){ EN.borneScan(code); }, function(t){ if(l) l.textContent = t; }, false);
  };
  EN.quitterBorne = function(silence){
    if(!BO) return;
    clearInterval(BO.focus); clearInterval(BO.minuteur); clearTimeout(BO.retour);
    if(BO.cam) arreterLecteur();
    try{ if(BO.audio) BO.audio.close(); }catch(e){}
    var b = document.getElementById('en_borne'); if(b) b.remove();
    BO = null;
    if(!silence) I.redessiner();
  };
  var cssB = document.createElement('style');
  cssB.textContent = '.borne{position:fixed;inset:0;z-index:45;background:#eef3f8;display:flex;flex-direction:column;font-size:15px}.borne .b-h{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;background:#12304a;color:#fff;padding:12px 20px}.borne .b-h span{color:#7fe3d8;font-weight:600}.borne .b-h small{opacity:.8}' +
    '.borne .b-c{flex:1;overflow:auto;display:grid;grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr);gap:18px;padding:18px 20px}@media(max-width:760px){.borne .b-c{grid-template-columns:minmax(0,1fr)}}' +
    '.borne .b-zone{border-radius:20px;background:#fff;border:3px dashed #9fb3c8;padding:34px 20px;text-align:center;min-height:200px;display:flex;flex-direction:column;justify-content:center;gap:8px;transition:background .2s}' +
    '.borne .b-ico{font:700 44px/1 monospace;letter-spacing:-2px;color:#12304a}.borne .b-t{font-size:26px;font-weight:800;color:#12304a}.borne .b-s{font-size:16px;color:#35516b}.borne .b-id{font:700 24px ui-monospace,Menlo,monospace;letter-spacing:.05em}.borne .b-nom{font-size:20px;font-weight:700}' +
    '.borne .b-arrivee{background:#e6f0ff;border:3px solid #2f6fd6}.borne .b-pec{background:#e3f7ee;border:3px solid #16a34a}.borne .b-deja{background:#f1f4f8;border:3px solid #8aa0b6}.borne .b-ailleurs,.borne .b-termine{background:#fff4e0;border:3px solid #e08a00}.borne .b-inconnu{background:#fdecec;border:3px solid #d14343}' +
    '.borne video{width:100%;max-height:240px;background:#0c1a26;border-radius:12px;margin-top:12px}.borne .b-in{display:block;margin-top:12px;font-size:13px;font-weight:600}.borne .b-in input{width:100%;margin-top:4px;font-size:16px}' +
    '.borne h3{font-size:14px;text-transform:uppercase;letter-spacing:.04em;color:#12304a;margin:16px 0 6px}.borne .b-side{background:#fff;border-radius:16px;padding:6px 14px 14px;border:1px solid #d5dfea}.borne .b-l{padding:6px 0;border-bottom:1px solid #e6edf3;font-size:14px}.borne .b-l small{color:#5a6f84}' +
    '.borne .b-l.arrivee b{color:#2f6fd6}.borne .b-l.pec b{color:#16a34a}.borne .b-l.ailleurs b,.borne .b-l.inconnu b{color:#d14343}';
  document.head.appendChild(cssB);
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && BO && !document.getElementById('modal')) EN.quitterBorne(); });

  /* ---------------------------------------------------------------- affichage dans le parcours */
  var barre0 = H.barreExtra;
  H.barreExtra = function(){ return (barre0 ? barre0() : '') + (I.mesSalles().length ? ' <button class="btn sm pri" onclick="EN.borne()">Mode borne</button> <button class="btn sm" onclick="EN.scanner()">Scanner un bracelet</button>' : '') + (estEnrolement() || (USER && USER.role === 'caisse') ? ' <button class="btn sm" onclick="EN.recherche()">Rechercher un patient</button>' : ''); };   // MODIFIE 0.9.8 (refonte) : « Nouveau patient (fiche) » passé dans la case Enrôlement   // MODIFIE 0.9.8 : + « Mode borne », bracelet
  var jeton0 = H.jetonExtra;
  H.jetonExtra = function(p){
    var h = jeton0 ? jeton0(p) : '';
    if(!p.dossier) return h;
    var d = D()[p.dossier], e = I.etapeCourante(p);
    if(d && voitNom(p)) h += '<span class="chip idt">' + esc(nomComplet(d)) + '</span>';
    if(!p.fin && e && (p.etapes || []).length > 1 && !e.ar && !e.pc) h += '<span class="chip mar">' + 'En route ' + I.duree(maint() - e.t0) + ' · bracelet à scanner' + '</span>';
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
      if(estEnrolement()) a += '<button class="btn" onclick="EN.badge(\'' + p.dossier + '\',\'' + p.id + '\')">Bracelet</button>';   // MODIFIE 0.9.8 : bracelet
    } else if(!p.fin && estEnrolement()){
      c += '<div class="pp-warn" style="margin-top:10px">Patient sans fiche : complétez sa fiche pour lui donner un identifiant, un bracelet et une facture.</div>';
      a += '<button class="btn pri" onclick="EN.fiche(\'' + p.id + '\')">Compléter sa fiche</button>';
    }
    return {corps:(r.corps || '') + c, acts:(r.acts || '') + a, avant:r.avant || ''};
  };
  EN.version = VERSION;
})();
