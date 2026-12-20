// AJOUTE 0.9.5 : passage en version officielle : paiement, mots de passe, droits, fin de la démonstration,
// borne, départs, messagerie, couleurs de présence
const H = require('./harness');   // AJOUTE : serveur local, navigateur, base imitée
const DIR = process.argv[2], PORT = +process.argv[3] || 8195;   // AJOUTE : dossier de l'application, port
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);   // AJOUTE : résultats
const MDP = 'MotDePasseTest2026';   // AJOUTE : mot de passe des comptes de test
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';   // AJOUTE : application servie
  const browser = await H.chromium.launch();   // AJOUTE : navigateur
  const A = await H.ordinateur(browser, 't095', url);   // AJOUTE : un ordinateur
  const ev = (f, a) => A.evaluate(f, a);   // AJOUTE : raccourci
  const entrer = async login => { await ev(l => { try{ closeM(); if(USER) deconnexion(); }catch(e){} vLogin(); document.getElementById('lg_h').value = (S.etab && S.etab.nom) || ''; document.getElementById('lg_u').value = l[0]; document.getElementById('lg_p').value = l[1]; connexion(); }, [login, MDP]); await A.waitForTimeout(700); await ev(() => closeM()); };   // AJOUTE : connexion par le formulaire

  // ---------- 4. plus de démonstration ----------
  ok('Navigateur neuf : aucun compte, aucune personne', await ev(() => comptes().length === 0 && S.personnel.length === 0 && !/démonstration/i.test(S.settings.hopital)));
  await ev(() => vLogin());
  const login = await ev(() => document.getElementById('login').textContent);
  ok('Écran de connexion sans comptes de démonstration ni « Entrer »', !/Démonstration|Entrer →/.test(login));
  ok('Lien « Mot de passe oublié ? »', /Mot de passe oublié \?/.test(login));
  await ev(() => OF.oublie());
  ok('Message « Adressez-vous à l\'administrateur SIH… » + service client', /Adressez-vous à l'administrateur SIH de votre établissement : il vous remettra un nouveau mot de passe provisoire\./.test(await ev(() => document.getElementById('modal').textContent)) && /service-client@ergisystems\.com/.test(await ev(() => document.getElementById('modal').textContent)));   // MODIFIE 1.0 SIH (avant : administrateur VIGIE)
  ok('« demo » n\'ouvre aucun compte sans mot de passe', await ev(() => !verifMdp({login:'x', nom:'X', role:'dg'}, 'demo')));
  ok('Aucun bouton « Recharger les données de démonstration » dans le code', await ev(() => !document.documentElement.innerHTML.includes('Recharger les données de démonstration')));

  // ---------- données de test ----------
  await H.donneesTest(A);   // AJOUTE : comptes admin, dg, drh, chef, major + 12 personnes
  await ev(() => { S.etab = {nom:'Hôpital de test'}; save(); });   // AJOUTE : établissement « réel »

  // ---------- 1. paiement ----------
  // MODIFIE 0.9.8 : plus de choix de formule ni de paiement à la création de l'hôpital (SUPPRIME : contrôle de la page de paiement)
  ok('Plus de page de formule ni de paiement', await ev(() => typeof window.vFormule === 'undefined' && typeof window.vPaiement === 'undefined' && typeof window.payer === 'undefined'));

  // ---------- 3. menus par rôle ----------
  const menus = await ev(() => ({admin:ROLES.admin.menu.join(','), dg:ROLES.dg.menu.join(','), drh:ROLES.drh.menu.join(',')}));
  ok('Menu administrateur : ' + menus.admin, menus.admin === 'dash,msg,rdv,parc,pers,svc,badge,borne,param,adm,tic,act');   // MODIFIE 14/12/2026 : + Interventions (tickets.js) ; + Rendez-vous (rdv.js, §3.1) et Rapports d'activité (rapports.js, §3.4)
  // SUPPRIME 1.0 : ok('Menu directeur : ' + menus.dg, menus.dg === 'dash,msg,rdv,parc,rap,paie,conges,svc,pers,badge,borne,param,fin,tic,act');
  // SUPPRIME 1.0 (kiné / psy) : ok('Menu directeur : ' + menus.dg, menus.dg === '…,act,stk');
  ok('Menu directeur : ' + menus.dg, menus.dg === 'dash,msg,rdv,parc,rap,paie,conges,svc,pers,badge,borne,param,fin,tic,act,stk,kps');   // MODIFIE 1.0 (20/12/2026) : + Kinésithérapie et psychologie (reeduc.js) ; MODIFIE 1.0 : + Stocks et commandes (stock.js) ;   // MODIFIE (§3.1, §3.4) : + rdv, act ;   // MODIFIE 0.9.8 : + Caisse et recettes (consultation) ; 14/12/2026 : + Interventions (lecture)
  ok('Menu RH : ' + menus.drh, menus.drh === 'dash,msg,pers,svc,badge,paie,conges,borne,rap,tic');   // MODIFIE 14/12/2026 : + Interventions (tickets.js)
  await entrer('admin');
  ok('Administrateur connecté', await ev(() => USER && USER.role === 'admin'));
  await ev(() => go('rap')); await A.waitForTimeout(150);
  ok('Administrateur : Rapports refusés par le menu', await ev(() => VIEW !== 'rap'));
  await ev(() => { VIEW = 'paie'; render(); }); await A.waitForTimeout(150);
  ok('Administrateur : Paie refusée même sans passer par le menu', await ev(() => VIEW === 'dash'));
  await ev(() => go('pers')); await A.waitForTimeout(200);
  ok('Administrateur : Personnel en consultation seule (bandeau)', await ev(() => !!document.getElementById('of_ls')));
  ok('Administrateur : « Ajouter une personne » masqué', await ev(() => ![...document.querySelectorAll('#view button')].some(b => /Ajouter une personne/.test(b.textContent) && b.style.display !== 'none')));
  await ev(() => editer('p1')); await A.waitForTimeout(100);
  ok('Administrateur : modification de fiche refusée (autre chemin)', await ev(() => !document.querySelector('#modal #f_nom')));
  await A.waitForTimeout(1100); ok('Bouton « Changer mon mot de passe » dans l\'en-tête', await ev(() => !!document.getElementById('of_cle')));   // MODIFIE : icône clé à côté des messages

  // ---------- 2. mot de passe provisoire ----------
  const cree = await ev(() => { go('adm'); const mp = mdpProvisoire(); const c = Object.assign({login:'nze', nom:'Dr Test NZE', role:'drh', actif:true}, hacherMdp(mp)); S.comptes.push(c); S.journal.unshift({t:new Date().toISOString(), txt:'Compte créé : Dr Test NZE, par ' + USER.nom}); save(); return {login:c.login, prov:c.provisoire, mp, j:JSON.stringify(S.journal)}; });   // AJOUTE : compte créé avec un mot de passe généré (comme « Créer le compte »)
  ok('Compte créé : mot de passe provisoire', cree.prov === true && !!cree.mp);
  ok('Le journal ne contient jamais le mot de passe', !cree.j.includes(cree.mp));
  await ev(l => { VG.regenerer(l); closeM(); }, cree.login);
  ok('« Nouveau mot de passe » : journal « provisoire créé par … »', await ev(() => /^Nouveau mot de passe provisoire créé par .* pour Dr Test NZE$/.test(S.journal[0].txt)));
  const mp2 = await ev(l => { const c = S.comptes.find(x => x.login === l), mp = mdpProvisoire(); Object.assign(c, hacherMdp(mp)); save(); return mp; }, cree.login);
  await ev(a => { deconnexion(); vLogin(); document.getElementById('lg_h').value = S.etab.nom; document.getElementById('lg_u').value = a[0]; document.getElementById('lg_p').value = a[1]; connexion(); }, [cree.login, mp2]); await A.waitForTimeout(700);
  ok('Connexion avec un provisoire : changement obligatoire', await ev(() => !!document.getElementById('of_mdp') && !document.getElementById('of_m0')));
  await ev(() => { document.getElementById('of_m1').value = 'court1'; document.getElementById('of_m2').value = 'court1'; OF.validerMdp(true); });
  ok('Mot de passe trop court refusé', await ev(() => /12 caractères/.test(document.getElementById('of_merr').textContent)));
  await ev(() => { document.getElementById('of_m1').value = 'NouveauSecret2026'; document.getElementById('of_m2').value = 'NouveauSecret2027'; OF.validerMdp(true); });
  ok('Deux saisies différentes refusées', await ev(() => /pas identiques/.test(document.getElementById('of_merr').textContent)));
  await ev(() => { document.getElementById('of_m1').value = 'NouveauSecret2026'; document.getElementById('of_m2').value = 'NouveauSecret2026'; OF.validerMdp(true); });
  const apres = await ev(l => { const c = S.comptes.find(x => x.login === l); return {prov:c.provisoire, ecran:!!document.getElementById('of_mdp'), j:S.journal[0].txt, ok:verifMdp(c, 'NouveauSecret2026')}; }, cree.login);
  ok('Mot de passe choisi enregistré, plus provisoire', !apres.prov && !apres.ecran && apres.ok);
  ok('Journal « Mot de passe changé »', /^Mot de passe changé : Dr Test NZE$/.test(apres.j));
  await ev(() => OF.changerMdp());
  ok('« Changer mon mot de passe » demande le mot de passe actuel', await ev(() => !!document.getElementById('of_m0')));
  await ev(() => { document.getElementById('of_m0').value = 'faux'; document.getElementById('of_m1').value = 'AutreSecret2026'; document.getElementById('of_m2').value = 'AutreSecret2026'; OF.validerMdp(false); });
  ok('Mot de passe actuel faux : refusé', await ev(() => /actuel incorrect/.test(document.getElementById('of_merr').textContent)));
  await ev(() => document.getElementById('of_mdp').remove());

  // ---------- 3. directeur : tout en lecture ----------
  await entrer('dg');
  await ev(() => go('param')); await A.waitForTimeout(200);
  ok('Directeur : Paramètres en consultation seule (champs grisés)', await ev(() => !!document.getElementById('of_ls') && [...document.querySelectorAll('#view .form input')].every(i => i.disabled)));
  await ev(() => go('adm')); await A.waitForTimeout(100);
  ok('Directeur : Administration refusée', await ev(() => VIEW !== 'adm'));
  await ev(() => { go('paie'); RH.cloturer(); }); await A.waitForTimeout(200);
  ok('Directeur : clôture de la paie refusée', await ev(() => !document.querySelector('#modal') || !/Clôturer/.test(document.querySelector('#modal').textContent)));

  // ---------- 6. borne ----------
  await entrer('drh');
  await ev(() => { const adm = S.services.filter(s => s.pole === 'Pôle Administration et support'); S.personnel[0].serviceId = adm[0].id; S.personnel[1].serviceId = adm[1].id; save(); go('borne'); }); await A.waitForTimeout(300);
  const borne = await ev(() => ({opts:[...document.querySelectorAll('#door select option')].map(o => o.textContent), noms:[...document.querySelectorAll('#blist .pick b')].map(b => b.textContent), txt:document.getElementById('view').textContent}));
  ok('RH : borne limitée aux services administratifs', borne.opts.length > 1 && borne.opts.every(o => /administration|Direction générale|Ressources humaines|Comptabilité|Informatique|Logistique|Maintenance|Hygiène|Sécurité|Cuisine|Buanderie|Archives|Service social|Ambulances/i.test(o)));
  ok('« Borne de l\'administration » proposée', borne.opts.some(o => /Borne de l'administration/.test(o)));
  ok('RH : seules les personnes des services administratifs', borne.noms.length === 2);
  ok('« Pointage par le responsable », plus d\'empreinte ni de simulation', /Pointage par le responsable/.test(borne.txt) && !/empreinte|Simuler|démonstration/i.test(borne.txt));
  await ev(() => { OF.choisirBorne('*Pôle Administration et support'); BORNE.pid = 'p1'; OF.pointerResponsable(); }); await A.waitForTimeout(300);
  ok('Borne multi-services : pointage accepté pour un autre service du pôle', await ev(() => S.pointages.some(x => x.pid === 'p1' && /^Pointé par /.test(x.mode))));
  ok('Journal « pointé par [nom du compte] »', await ev(() => S.journal.some(j => /^Entrée de Prenom1 NOM1 à .*, pointé par Mme Rose ELLA$/.test(j.txt))));

  // ---------- 6. directeur dispensé ----------
  await ev(() => { S.personnel[2].poste = 'Directeur général'; save(); editer('p2'); });
  ok('Case « Dispensé de pointage » dans la fiche du DG (RH)', await ev(() => !!document.getElementById('of_disp')));
  await ev(() => { closeM(); editer('p3'); });
  ok('Pas de case pour une autre fiche', await ev(() => !document.getElementById('of_disp')));
  await ev(() => { closeM(); const p = S.personnel[2]; p.dispense = true; S.equipes[0].debut = '00:00'; save(); });
  ok('DG dispensé : jamais absent', await ev(() => statut(S.personnel[2]).k === 'dispense'));

  // ---------- 7. départs ----------
  await ev(() => { closeM(); editer('p4'); });
  ok('Fiche : date et motif de sortie (RH)', await ev(() => !!document.getElementById('of_sdate') && document.getElementById('of_smotif').options.length === 8));
  await ev(() => { closeM(); S.comptes.push(Object.assign({login:'agent4', nom:'Prenom4 NOM4', role:'chef', svc:S.services[1].nom, pid:'p4', actif:true}, hacherMdp('x'))); S.personnel[4].sortie = {date:today(), motif:'Retraite', par:'test', le:new Date().toISOString()}; save(); OF.appliquerSorties(); });
  const sortie = await ev(() => ({svc:S.personnel[4].serviceId, actif:S.comptes.find(c => c.login === 'agent4').actif, valide:actif(S.personnel[4])}));
  ok('À la date de sortie : compte désactivé, service libéré, badge invalide', sortie.svc === null && sortie.actif === false && sortie.valide === false);
  await ev(() => { go('pers'); }); await A.waitForTimeout(200);
  ok('Personnel sorti caché de la liste active', await ev(() => !document.getElementById('ptab').textContent.includes('Prenom4 NOM4')));
  await ev(() => OF.filtrePers('sortis')); await A.waitForTimeout(100);
  ok('Filtre « Anciens comptes / personnel sorti » : « (sorti le …) »', await ev(() => /\(sorti le /.test(document.getElementById('ptab').textContent)));
  await ev(() => { OF.filtrePers('actifs'); S.pointages.push({pid:'p5', sid:S.personnel[5].serviceId, type:'entree', t:0, ts:Date.now()}); save(); suppr('p5'); });
  ok('Fiche avec historique : jamais supprimée', await ev(() => S.personnel.some(p => p.id === 'p5')));

  // ---------- 7. comptes : motif, suppression d'un compte jamais utilisé ----------
  await entrer('admin');
  await ev(() => { go('adm'); VG.basculer('major'); }); await A.waitForTimeout(100);
  ok('Désactivation : motif demandé', await ev(() => document.getElementById('of_dmotif').options.length === 3));
  await ev(() => { document.getElementById('of_dmotif').value = 'Suspension temporaire'; OF.desactiverOk('major'); });
  ok('Compte désactivé avec motif (qui, quand)', await ev(() => { const c = S.comptes.find(x => x.login === 'major'); return c.actif === false && c.desactivation.motif === 'Suspension temporaire' && !!c.desactivation.par; }));
  ok('Compte désactivé caché des comptes actifs', await ev(() => !document.getElementById('view').textContent.includes('M. Jean NDONG')));
  await ev(() => OF.anciens(true));
  ok('« Anciens comptes » : compte désactivé et son motif', await ev(() => /M\. Jean NDONG/.test(document.getElementById('view').textContent) && /Suspension temporaire/.test(document.getElementById('view').textContent)));
  await ev(() => { OF.anciens(false); VG.basculer('major'); });
  ok('Réactivation possible', await ev(() => S.comptes.find(x => x.login === 'major').actif !== false));
  ok('Compte jamais utilisé : bouton « Supprimer »', await ev(() => [...document.querySelectorAll('.of-sup')].length > 0));
  await ev(() => OF.supprimerCompteOk('chef'));
  ok('Compte jamais utilisé supprimé', await ev(() => !S.comptes.some(x => x.login === 'chef')));
  await ev(() => OF.supprimerCompte('dg'));
  ok('Compte déjà utilisé : suppression refusée', await ev(() => S.comptes.some(x => x.login === 'dg')));

  // ---------- 9. couleurs de présence ----------
  const couleurs = await ev(() => {
    const p = S.personnel[6], now = Date.now(), res = {};   // AJOUTE : une personne, équipe de 8 h
    const cas = {retard:470, vert:485, sup:520, rouge:725};   // AJOUTE : minutes travaillées après une arrivée 30 min en retard
    Object.keys(cas).forEach(k => {
      const trav = cas[k], arrivee = now - trav * 60000, d = new Date(arrivee - 30 * 60000);   // AJOUTE : début d'équipe 30 min avant l'arrivée
      S.equipes[1].debut = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); S.equipes[1].duree = 8; p.equipe = S.equipes[1].id;   // AJOUTE
      S.pointages = S.pointages.filter(x => x.pid !== p.id); S.pointages.push({pid:p.id, sid:p.serviceId, type:'entree', t:0, ts:arrivee});   // AJOUTE : arrivée
      res[k] = statut(p).k;   // AJOUTE : couleur
    });
    return res;
  });
  ok('Arrivé en retard, heures pas faites : orange « En retard »', couleurs.retard === 'retard');
  ok('Heures faites, dans le délai : vert « Présent »', couleurs.vert === 'ok');
  ok('Délai passé : jaune « Heures sup »', couleurs.sup === 'sup');
  ok('Au-delà des heures sup autorisées : rouge « À relever »', couleurs.rouge === 'alerte');
  ok('Paramètres : « Délai avant passage en heures sup » (30 min)', await ev(() => { go('param'); return /Délai avant passage en heures sup/.test(document.getElementById('view').textContent) && S.settings.delaiSup === 30; }));

  // ---------- 8. messagerie ----------
  const html = await ev(() => document.documentElement.innerHTML);
  ok('Messagerie : séparateurs de jour (Aujourd\'hui, Hier, jour, date complète)', /function jourMsg/.test(html) && /"Aujourd'hui"/.test(html));

  ok('Version 1.1 affichée', /Version 1\.1/.test(   // MODIFIE 1.1 SIH (avant : 1.0) ; MODIFIE 1.0 (avant : 0.9.9)
    await ev(() => document.querySelector('.side .foot').textContent)));
  ok('Aucune erreur JS (' + (A.erreurs || []).join(' | ').slice(0, 200) + ')', !(A.erreurs || []).length);
  console.log(log.join('\n'));
  await browser.close(); srv.close();
  process.exit(log.some(l => l.startsWith('ÉCHEC')) ? 1 : 0);
})().catch(e => { console.log(log.join('\n')); console.log('ECHEC', e); process.exit(1); });
