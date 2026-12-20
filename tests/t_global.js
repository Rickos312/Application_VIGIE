// AJOUTE (14/12/2026) : TEST GLOBAL DES TROIS GRANDS COMPTES (Administration | Parcours du patient | Contrôle hygiène qualité)
// Un hôpital imaginaire, un compte par sous-compte (noms imaginaires), chaque poste sur son propre ordinateur,
// tous reliés à la même base en ligne (simulée). Scénarios :
//   1. création de l'hôpital (assistant) puis des autres comptes sur la page Comptes (chaque compte = une personne saisie)
//   2. connexion de chaque compte : page d'arrivée et menu propres à son poste
//   3. patiente A (avec CNAMGS) : enrôlement, caisse, paramètres, consultation, ordonnance, prise de sang au tarif CNAMGS,
//      résultats du laboratoire, pharmacie (chiffrage, paiement, remise), sortie
//   4. patient B (sans CNAMGS) : cardiologie, radiographie au tarif normal, hospitalisation (lits déclarés et confirmés), nuits, sortie
//   5. caisse : erreur de paiement, annulation validée par le DAF, clôture ; le DAF reçoit le bilan (examens, part CNAMGS)
//   6. RH et DG : fiches du personnel créées avec les comptes, supervision du parcours
//   7. Contrôle hygiène qualité : signalements par la messagerie entre services (major → surface, surface → DT → plombier → DAF)
//   8. cloisonnement : chaque compte ne voit que ce qui le concerne
// Usage : node t_global.js ../app [port] [fichier JSON du compte rendu]
const H = require('./harness');
const fs = require('fs');
const DIR = process.argv[2], PORT = +process.argv[3] || 8199, SORTIE = process.argv[4] || '';
const log = [], R = [];
let etapeCour = null;
const etape = t => { etapeCour = {titre:t, v:[]}; R.push(etapeCour); log.push('\n### ' + t); };
const ok = (t, v, com) => { log.push((v ? 'OK   ' : 'ÉCHEC ') + t); if(etapeCour) etapeCour.v.push({t, ok:!!v, com:com || ''}); };
const HOP = 'Centre hospitalier des Palmiers d\'Akanda';
const attendre = async (page, fn, arg, ms) => { const t = Date.now(); for(;;){ let v = false; try{ v = await page.evaluate(fn, arg); }catch(e){} if(v) return v; if(Date.now() - t > (ms || 20000)) return v; await page.waitForTimeout(400); } };
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
  await page.evaluate(() => { window.__print = ''; window.print = () => { window.__print = document.getElementById('printzone').innerHTML; }; });
}
const modalTxt = page => page.evaluate(() => (document.getElementById('modal') || {}).textContent || '');
const vueTxt = page => page.evaluate(() => (document.getElementById('view') || {}).textContent || '');
const menu = page => page.evaluate(() => [...document.querySelectorAll('#nav button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean));
const enLigne = s => [...H.STORE.values()].some(d => JSON.stringify(d).includes(s));
async function message(page, dest, txt){   // message envoyé par la messagerie de VIGIE (comme un utilisateur)
  await page.evaluate(d => VG.nouveauMessage(d), dest); await page.waitForTimeout(300);
  await page.evaluate(t => { document.getElementById('ms_txt').value = t; return VG.envoyerNouveau(); }, txt); await page.waitForTimeout(1200);
}
async function recu(page, txt){   // le destinataire voit le message dans sa messagerie
  return attendre(page, t => { try{ if(VIEW !== 'msg') go('msg'); else VG.boite(); }catch(e){} const g = document.querySelector('#view'); if(g && g.textContent.includes(t)) return true;
    const b = [...document.querySelectorAll('#view [onclick*="ouvrirGroupe"]')]; for(const x of b){ x.click(); if(document.getElementById('view').textContent.includes(t)) return true; } return false; }, txt, 25000);
}

async function enroler(E, f){   // fiche patient saisie au bureau d'enrôlement ; renvoie l'identifiant du patient dans le parcours
  const r = await E.evaluate(async f => { const avant = new Set(Object.keys(PP.ST.pts)); EN.fiche();
    document.querySelector('input[name="en_sexe"][value="' + f.sexe + '"]').checked = true; document.getElementById('en_nom').value = f.nom; document.getElementById('en_prenom').value = f.prenom; document.getElementById('en_naiss').value = f.naiss;
    if(f.cnamgs) document.getElementById('en_cnamgs').value = f.cnamgs;
    document.getElementById('en_type').value = f.type || 'Généraliste'; EN.majMedecins(); document.getElementById('en_med').value = f.med; EN.majCout(); await EN.enregistrer();
    const err = (document.getElementById('en_err') || {}).textContent || '';
    const id = Object.keys(PP.ST.pts).find(k => !avant.has(k)); return {id, err, dos:id && PP.ST.pts[id].dossier}; }, f);
  await E.waitForTimeout(1200); await E.evaluate(() => closeM()); await E.waitForTimeout(2500);
  if(!r.id) console.log('Enrôlement impossible : ' + r.err);
  return r;
}
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const PC = {};   // un ordinateur par poste
  const A = await H.ordinateur(browser, 'administrateur', url);

  // =====================================================================================================
  etape('1. Création de l\'hôpital et des comptes (administrateur Mme Viviane OKOGO-NDONG)');
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Aurélien MBOUMBA'); v('w_mdp', 'Palmiers-Akanda-2026'); v('w_mdp2', 'Palmiers-Akanda-2026'); v('w_adm', 'Mme Viviane OKOGO-NDONG'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  // assistant, étape 2 : les comptes du « Parcours du patient » et le DAF, chacun saisi par son nom
  await A.evaluate(() => { closeM();
    CPT.wAjouter('daf', 'M. Gaston MAKAYA');
    CPT.wAjouter('enrolement', 'Mme Prudence AKENDENGUE'); CPT.wAjouter('caisse', 'M. Rodrigue OBIANG');
    CPT.wAjouter('medecin', 'Dr Félicité NDJAVE', {spec:'Médecine générale', grade:'Généraliste', ordre:'GAB-2077'});
    CPT.wAjouter('medecin', 'Pr Octave MAGANGA', {spec:'Cardiologie', grade:'Professeur', ordre:'GAB-0815'});
    CPT.wAjouter('major', 'Mme Huguette MOUELE', {svc:'Urgences'});
    CPT.wAjouter('infirmier', 'M. Brice NDONG');
    CPT.wAjouter('labo', 'Mme Laetitia BOUANGA', {labo:'Prise de sang'}); CPT.wAjouter('labo', 'M. Fabrice IVANGA', {labo:'Radiologie'});
    CPT.wAjouter('hospit', 'Mme Solange NZIENGUI'); CPT.wAjouter('pharma', 'M. Christian MOUSSOUNDA');
    wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1800);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice());
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const acces = {}; PROV.forEach(x => { acces[x.login] = x.mdp; });
  const L = async nom => A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, nom);
  const LOG = {};
  for(const n of ['Dr Aurélien MBOUMBA', 'M. Gaston MAKAYA', 'Mme Prudence AKENDENGUE', 'M. Rodrigue OBIANG', 'Dr Félicité NDJAVE', 'Pr Octave MAGANGA', 'Mme Huguette MOUELE', 'M. Brice NDONG', 'Mme Laetitia BOUANGA', 'M. Fabrice IVANGA', 'Mme Solange NZIENGUI', 'M. Christian MOUSSOUNDA']) LOG[n] = await L(n);
  ok('Hôpital « ' + HOP + ' » créé avec ' + PROV.length + ' comptes par l\'assistant', PROV.length >= 12 && Object.values(LOG).every(Boolean),
    'L\'assistant crée le DG, le compte administrateur et chaque compte saisi par son nom ; chaque personne reçoit un mot de passe provisoire.');
  ok('Une fiche du personnel par compte, créée par l\'assistant (12 personnes)', await A.evaluate(L => L.every(l => { const c = S.comptes.find(x => x.login === l); return c && c.pid && S.personnel.some(p => p.id === c.pid); }), Object.values(LOG)),
    'Aucune personne n\'a été choisie dans une liste : chaque fiche du personnel naît avec le compte.');

  // ---- page Comptes : les autres comptes de l'Administration et du Contrôle hygiène qualité
  const crees = {};
  async function creer(sous, civ, prenom, nom, extra){
    await A.evaluate(k => { closeM(); go('equipe'); CPT.sous(k); }, sous); await A.waitForTimeout(250);
    const avant = await A.evaluate(() => S.personnel.length);
    await A.evaluate(a => { document.getElementById('cpt_civ').value = a[0]; document.getElementById('cpt_prenom').value = a[1]; document.getElementById('cpt_nom').value = a[2]; CPT.creer(null, a[3]); }, [civ, prenom, nom, extra || {}]);
    await A.waitForTimeout(350);
    const c = await A.$$eval('#modal code', e => e.map(x => x.textContent)), t = await modalTxt(A);
    await A.evaluate(() => closeM());
    const r = {login:c[0], mdp:c[1], nouvelleFiche:(await A.evaluate(() => S.personnel.length)) > avant, txt:t};
    crees[civ + ' ' + prenom + ' ' + nom.toUpperCase() + ' (' + sous + ')'] = r; if(r.login) acces[r.login] = r.mdp;
    return r;
  }
  await A.evaluate(() => { go('equipe'); }); await A.waitForTimeout(300);
  ok('Page Comptes : la personne se saisit (civilité, prénom, nom), plus de liste « Déjà dans le Personnel »', await A.evaluate(() => { CPT.sous('rh'); return !!document.getElementById('cpt_prenom') && !!document.getElementById('cpt_nom') && !document.getElementById('cpt_pers'); }),
    'Nouvelle règle d\'Eric : l\'administrateur crée une nouvelle personne pour chaque compte.');
  const rh = await creer('rh', 'Mme', 'Clarisse', 'Ntsame'), aut = await creer('adm_autre', 'Mme', 'Inès', 'Leyoubou', {intitule:'Comptable'});
  const dt = await creer('chq_dt', 'M.', 'Ulrich', 'Engonga'), sf = await creer('chq_surface', 'Mme', 'Rosine', 'Mabika'), el = await creer('chq_elec', 'M.', 'Désiré', 'Nzamba');
  const pl = await creer('chq_plomb', 'M.', 'Gildas', 'Oyane'), inf = await creer('chq_info', 'Mlle', 'Sandrine', 'Mebale'), fr = await creer('chq_froid', 'M.', 'Désiré', 'Nzamba'), ch = await creer('chq_autre', 'Mme', 'Odile', 'Ngoua', {intitule:'Agent de stérilisation'});
  const amb = await creer('ambulancier', 'M.', 'Jean-Noël', 'Kombila'), bra = await creer('brancardier', 'M.', 'Patrick', 'Mougola');
  ok('Administration : DRH (Mme Clarisse NTSAME) et Comptable (Mme Inès LEYOUBOU) créés, fiche créée avec chaque compte', rh.login && aut.login && rh.nouvelleFiche && aut.nouvelleFiche,
    'Identifiants : ' + rh.login + ', ' + aut.login + '.');
  ok('Contrôle hygiène qualité : DT, technicien de surface, électricien, plombier, informaticienne, agent « autre » créés', [dt, sf, el, pl, inf, ch].every(x => x.login && x.nouvelleFiche),
    'Identifiants : ' + [dt, sf, el, pl, inf, ch].map(x => x.login).join(', ') + '.');
  ok('Agent polyvalent : M. Désiré NZAMBA électricien ET frigoriste = 2 comptes, 1 seule fiche du personnel', fr.login && !fr.nouvelleFiche && await A.evaluate(a => S.comptes.find(c => c.login === a[0]).pid === S.comptes.find(c => c.login === a[1]).pid, [el.login, fr.login]),
    'Même prénom et même nom : le 2e compte est rattaché à la fiche existante (pas de doublon dans le Personnel). Message affiché : « ' + (/existait déjà|existante/.test(fr.txt) ? 'fiche existante' : '?') + ' ».');
  ok('Parcours : ambulancier (M. Jean-Noël KOMBILA) et brancardier (M. Patrick MOUGOLA) créés', amb.login && bra.login && amb.nouvelleFiche && bra.nouvelleFiche, '');
  ok('Compte refusé sans prénom ni nom', await A.evaluate(() => { CPT.sous('chq_surface'); const n = S.comptes.length; CPT.creer(); closeM(); return S.comptes.length === n; }), 'Garde-fou : on ne crée pas de compte pour « personne ».');
  ok('DG unique : un 2e Directeur général est refusé', await A.evaluate(() => { CPT.sous('dg'); return !document.getElementById('cpt_prenom') && /existe déjà/.test(document.getElementById('view').textContent); }), '');
  await A.evaluate(() => { closeM(); go('equipe'); }); await A.waitForTimeout(300);
  ok('Page Comptes : 3 cartes, photo sans texte, texte lisible sous la photo', await A.evaluate(() => { const c = [...document.querySelectorAll('#view .cpt-c')]; return c.length === 3 && c.every(x => x.querySelector('.phb .ph') && !x.querySelector('.phb').textContent.trim() && x.querySelector('.tx b')); }), '');
  const nbComptes = await A.evaluate(() => S.comptes.filter(c => c.actif !== false).length), nbFiches = await A.evaluate(() => S.personnel.length);
  ok('Total : ' + nbComptes + ' comptes actifs pour ' + nbFiches + ' fiches du personnel', nbComptes === 24 && nbFiches === 23, 'Une fiche par personne : M. NZAMBA a 2 comptes sur 1 fiche (24 comptes, 23 fiches).');
  // tarifs des examens (Organisation du parcours) : valeurs par défaut sans / avec CNAMGS
  await A.evaluate(() => { PP.ST.vue = 'org'; go('parc'); }); await A.waitForTimeout(400);
  await A.evaluate(() => { document.getElementById('ca_ns').value = '15000'; document.getElementById('ca_nv').value = '30000'; document.getElementById('ca_so').value = '5000'; CA.enregTarifs(); }); await A.waitForTimeout(3000);
  ok('Organisation : tarifs des examens enregistrés (Prise de sang 10 000 / 5 000, Radiographie 20 000 / 12 000) ; nuit standard 15 000 F, VIP 30 000 F, soin 5 000 F', await A.evaluate(() => S.settings.tarifs.nuitStd === 15000 && S.settings.tarifs.ex['Prise de sang'] === 10000 && S.settings.tarifs.exC['Prise de sang'] === 5000 && S.settings.tarifs.ex['Radiographie'] === 20000 && S.settings.tarifs.exC['Radiographie'] === 12000), '');

  // =====================================================================================================
  etape('2. Connexion de chaque compte sur son propre ordinateur');
  const postes = [
    ['DG', 'Dr Aurélien MBOUMBA', LOG['Dr Aurélien MBOUMBA']], ['DAF', 'M. Gaston MAKAYA', LOG['M. Gaston MAKAYA']], ['RH', 'Mme Clarisse NTSAME', rh.login], ['Comptable', 'Mme Inès LEYOUBOU', aut.login],
    ['Enrôlement', 'Mme Prudence AKENDENGUE', LOG['Mme Prudence AKENDENGUE']], ['Caisse', 'M. Rodrigue OBIANG', LOG['M. Rodrigue OBIANG']], ['Infirmier', 'M. Brice NDONG', LOG['M. Brice NDONG']],
    ['Médecin MG', 'Dr Félicité NDJAVE', LOG['Dr Félicité NDJAVE']], ['Cardiologue', 'Pr Octave MAGANGA', LOG['Pr Octave MAGANGA']], ['Labo', 'Mme Laetitia BOUANGA', LOG['Mme Laetitia BOUANGA']],
    ['Radiologie', 'M. Fabrice IVANGA', LOG['M. Fabrice IVANGA']], ['Hospitalisation', 'Mme Solange NZIENGUI', LOG['Mme Solange NZIENGUI']], ['Major', 'Mme Huguette MOUELE', LOG['Mme Huguette MOUELE']],
    ['Pharmacie', 'M. Christian MOUSSOUNDA', LOG['M. Christian MOUSSOUNDA']], ['DT', 'M. Ulrich ENGONGA', dt.login], ['Surface', 'Mme Rosine MABIKA', sf.login], ['Plombier', 'M. Gildas OYANE', pl.login]];
  for(const [cle, nom, lg] of postes){
    const P = await H.ordinateur(browser, cle, url); await P.setViewportSize({width:1400, height:1200});
    await connecter(P, lg, acces[lg]); PC[cle] = P;
    const e = await P.evaluate(() => ({u:USER && USER.nom, r:USER && USER.role, v:VIEW}));
    ok(cle + ' — ' + nom + ' (' + lg + ') connecté : page « ' + e.v + ' », menu : ' + (await menu(P)).join(' | '), e.u === nom, 'Rôle : ' + e.r + '.');
  }

  // =====================================================================================================
  etape('3. Patiente A : Mme Bérénice ALLOGO, assurée CNAMGS (enrôlement → caisse → paramètres → médecin → caisse → labo → médecin → pharmacie → caisse → sortie)');
  const E = PC['Enrôlement'], C = PC['Caisse'], IN = PC['Infirmier'], M = PC['Médecin MG'], LB = PC['Labo'], PH = PC['Pharmacie'];
  const rA = await enroler(E, {sexe:'02', nom:'Allogo', prenom:'Bérénice', naiss:'1988-11-21', cnamgs:'204417731', med:LOG['Dr Félicité NDJAVE']});
  const pA = rA.id, DA = rA.dos;
  ok('Enrôlement (Mme AKENDENGUE) : dossier créé, n° CNAMGS noté, patiente envoyée à la caisse', !!pA && await E.evaluate(id => PP.ST.pts[id].sal === 'caisse', pA), 'Dossier ' + DA + '.');
  ok('Caisse (M. OBIANG) voit arriver Mme ALLOGO sur son ordinateur, avec sa facture', !!await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pA), 'Interopérabilité enrôlement → caisse en temps réel.');
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, pA); await C.waitForTimeout(400);
  ok('Caisse : consultation payée, reçu, patiente orientée vers la prise des paramètres', await C.evaluate(id => PP.ST.pts[id].sal === 'param' && S.caisse.recus.length === 1, pA), '');
  const VA = await C.evaluate(id => PP.ST.pts[id].venue, pA);
  ok('Caisse : pas d\'accès au dossier médical', await C.evaluate(a => DM.droits(a[0], a[1]).aucun, [DA, VA]), 'Secret médical : la caisse ne voit que la facture.');
  await C.waitForTimeout(2500);
  await attendre(IN, a => PP.ST.pts[a[0]] && PP.ST.pts[a[0]].sal === 'param' && S.dossiers[a[1]] && S.dossiers[a[1]].venues.some(v => v.id === a[2]), [pA, DA, VA]);
  await IN.evaluate(a => { PP.ouvrir(a[2]); DM.params(a[0], a[1]); const v = (k, x) => { document.getElementById('dm_p_' + k).value = x; }; v('temp', '39.1'); v('ta_s', '118'); v('ta_d', '76'); v('fc', '104'); v('spo2', '96'); v('poids', '64'); v('taille', '162'); document.getElementById('dm_p_obs').value = 'Fièvre et frissons depuis 48 h'; DM.paramsOk(a[0], a[1]); }, [DA, VA, pA]);
  await IN.waitForTimeout(300);
  ok('Infirmier (M. NDONG) : paramètres saisis (39,1 °C, 64 kg, TA 11/7) dans le dossier', await IN.evaluate(a => { const p = S.dossiers[a[0]].venues.find(x => x.id === a[1]).params[0]; return p.temp === 39.1 && p.poids === 64 && p.par === 'M. Brice NDONG'; }, [DA, VA]), '');
  await IN.evaluate(id => { closeM(); PP.demander(id, 'c:medecine-generale'); }, pA); await IN.waitForTimeout(3000);
  await attendre(M, a => PP.ST.pts[a[0]] && PP.ST.pts[a[0]].sal === 'c:medecine-generale' && S.dossiers[a[1]] && (S.dossiers[a[1]].venues.find(v => v.id === a[2]).params || []).length === 1, [pA, DA, VA]);
  await M.evaluate(id => { PP.prendre(id); PP.ouvrir(id); }, pA); await M.waitForTimeout(200);
  ok('Médecin (Dr NDJAVE) reçoit la patiente avec ses paramètres (39,1 °C)', /39,1 °C/.test(await modalTxt(M)), 'Interopérabilité infirmier → médecin.');
  await M.evaluate(a => { DM.consult(a[0], a[1]); document.getElementById('dm_c_motif').value = 'Fièvre, frissons'; document.getElementById('dm_c_diag').value = 'Suspicion de paludisme'; document.getElementById('dm_c_cim').value = 'B54'; DM.aller(a[0], a[1], 'ordonnance'); }, [DA, VA]); await M.waitForTimeout(200);
  await M.evaluate(a => { const q = s => document.querySelectorAll(s); q('.dm_om')[0].value = 'Artéméther-luméfantrine 20/120 mg'; q('.dm_op')[0].value = '4 comprimés matin et soir'; q('.dm_od')[0].value = '3 jours'; q('.dm_oq')[0].value = '24';
    q('.dm_om')[1].value = 'Paracétamol 1 g'; q('.dm_op')[1].value = '1 comprimé toutes les 8 h si fièvre'; q('.dm_oq')[1].value = '9'; DM.ordonnanceOk(a[0], a[1]); }, [DA, VA]); await M.waitForTimeout(300);
  ok('Médecin : consultation (CIM-10 B54) et ordonnance enregistrées, ordonnance imprimée avec le N° d\'Ordre GAB-2077', await M.evaluate(a => { const v = S.dossiers[a[0]].venues.find(x => x.id === a[1]); return v.cs[0].cim === 'B54' && v.ords.length === 1; }, [DA, VA]) && /GAB-2077/.test(await M.evaluate(() => window.__print)), '');
  await M.evaluate(a => { DM.fermer(a[0], a[1]); PP.demander(a[2], 'x:labo'); }, [DA, VA, pA]); await M.waitForTimeout(200);
  await M.evaluate(id => { document.querySelector('input[name="pp_ex"][value="Prise de sang"]').checked = true; PP.examensOk(id, 'x:labo'); }, pA); await M.waitForTimeout(400);
  ok('Médecin demande une prise de sang (goutte épaisse) : la patiente repart à la caisse', await M.evaluate(id => PP.ST.pts[id].sal === 'caisse', pA), 'L\'examen est facturé avant d\'être fait.');
  // SUPPRIME 0.9.9 : ok('Le médecin ne peut pas choisir le tarif CNAMGS (réservé à la caisse)', await M.evaluate(id => { const l = EN.venueDe(PP.ST.pts[id]).lignes.find(x  …
  ok('Le médecin ne peut pas cocher la CNAMGS (réservé à la caisse)', await M.evaluate(id => { const l = EN.venueDe(PP.ST.pts[id]).lignes.find(x => x.k === 'exam'); CA.assuranceOk(id, ['cnamgs']); return EN.venueDe(PP.ST.pts[id]).lignes.find(x => x.id === l.id).tarif === 'sans' && !EN.venueDe(PP.ST.pts[id]).assur; }, pA), 'Cloisonnement des fonctions.');   // MODIFIE 0.9.9 : CNAMGS cochée dans les assurances (80 % du tarif CNAMGS)
  await M.waitForTimeout(3000);
  await attendre(C, id => { const v = EN.venueDe(PP.ST.pts[id]); return PP.ST.pts[id].sal === 'caisse' && v && v.lignes.some(l => l.k === 'exam'); }, pA);
  await C.evaluate(id => PP.ouvrir(id), pA); await C.waitForTimeout(200);
  const tcA = await modalTxt(C);
  ok('Caisse voit l\'examen demandé, le prescripteur et le n° CNAMGS', /Prise de sang/.test(tcA) && /Demandé par Dr Félicité NDJAVE/.test(tcA) && /204417731/.test(tcA), 'Interopérabilité médecin → caisse.');
  const lA = await C.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'exam').id, pA);
  // SUPPRIME 0.9.9 : await C.evaluate(a => { CA.tarif(a[0], a[1], 'avec'); document.getElementById('ca_mode').value = 'Mobile money'; CA.encaisser(a[0]); closeM(); PP.dema …
  await C.evaluate(a => { CA.assuranceOk(a[0], ['cnamgs']); PP.ouvrir(a[0]); document.getElementById('ca_mode').value = 'Mobile money'; CA.encaisser(a[0]); closeM(); PP.demander(a[0], 'x:labo'); }, [pA, lA]); await C.waitForTimeout(400);   // MODIFIE 0.9.9 : CNAMGS cochée dans les assurances (80 % du tarif CNAMGS)
  // SUPPRIME 0.9.9 : ok('Caisse : tarif « avec CNAMGS » choisi : 5 000 F payés, 5 000 F à réclamer à la CNAMGS ; envoi au laboratoire', await C.evaluate(a => { const l = E …
  ok('Caisse : CNAMGS cochée (n° de la fiche), prise de sang au tarif CNAMGS 5 000 F : 4 000 F à réclamer à la CNAMGS (80 %), 1 000 F payés ; envoi au laboratoire', await C.evaluate(a => { const v = EN.venueDe(PP.ST.pts[a[0]]), l = v.lignes.find(x => x.id === a[1]); return v.assur.id === 'cnamgs' && v.assur.num === '204417731' && l.tarif === 'avec' && l.mt === 1000 && l.partC === 4000 && l.etat === 'paye' && PP.ST.pts[a[0]].sal === 'x:labo'; }, [pA, lA]), '');   // MODIFIE 0.9.9 : CNAMGS cochée dans les assurances (80 % du tarif CNAMGS)
  await C.waitForTimeout(3000);
  await attendre(LB, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'x:labo', pA);
  await LB.evaluate(id => { PP.ouvrir(id); DM.resultats(id); }, pA); await LB.waitForTimeout(200);
  ok('Laboratoire (Mme BOUANGA) : ni diagnostic ni ordonnance visibles', !/paludisme|Artéméther/.test(await modalTxt(LB)), 'Le labo ne voit que l\'examen à faire.');
  await LB.evaluate(id => { document.querySelector('.dm_rv').value = 'Goutte épaisse positive : P. falciparum 2 800/µL'; document.getElementById('dm_rcr').value = 'Paludisme à P. falciparum.'; DM.resultatsOk(id, [new File(['%PDF-1.4 resultat GE'], 'goutte_epaisse.pdf', {type:'application/pdf'})]); }, pA); await LB.waitForTimeout(1200);
  ok('Laboratoire : résultats + PDF envoyés au médecin prescripteur, message automatique « Résultats disponibles »', await LB.evaluate(a => { const r = (S.dossiers[a[0]].venues.find(x => x.id === a[1]).res || [])[0]; return r && r.pour === a[2] && r.fics.length === 1; }, [DA, VA, LOG['Dr Félicité NDJAVE']]) && enLigne('Résultats disponibles'), '');
  await LB.evaluate(id => { closeM(); PP.demander(id, 'c:medecine-generale'); }, pA); await LB.waitForTimeout(3000);
  ok('Médecin : résultats reçus sur son ordinateur et lus dans le dossier', !!await attendre(M, a => (S.dossiers[a[0]].venues.find(x => x.id === a[1]).res || []).length === 1, [DA, VA]) && /P\. falciparum/.test(await M.evaluate(a => { closeM(); DM.consult(a[0], a[1]); const t = document.getElementById('modal').textContent; DM.fermer(a[0], a[1]); return t; }, [DA, VA])), 'Interopérabilité labo → médecin.');
  await M.evaluate(id => PP.demander(id, 'pharma'), pA); await M.waitForTimeout(3000);
  await attendre(PH, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'pharma', pA);
  await PH.evaluate(id => CA.chiffrer(id), pA); await PH.waitForTimeout(200);
  ok('Pharmacie (M. MOUSSOUNDA) : lignes pré-remplies par l\'ordonnance du médecin', await PH.evaluate(() => document.querySelectorAll('.ca_mn')[0].value === 'Artéméther-luméfantrine 20/120 mg'), 'Interopérabilité médecin → pharmacie.');
  await PH.evaluate(id => { const p = document.querySelectorAll('.ca_mp'); p[0].value = '250'; p[1].value = '100'; CA.chiffrerOk(id); }, pA); await PH.waitForTimeout(300);
  // SUPPRIME 0.9.9 : ok('Pharmacie : médicaments chiffrés (24 × 250 + 9 × 100 = 6 900 F), patiente envoyée à la caisse', await PH.evaluate(id => PP.ST.pts[id].sal === 'cai …
  ok('Pharmacie : médicaments chiffrés (24 × 250 + 9 × 100 = 6 900 F), patiente envoyée à la caisse', await PH.evaluate(id => PP.ST.pts[id].sal === 'caisse' && EN.venueDe(PP.ST.pts[id]).lignes.filter(l => l.k === 'med').reduce((s, l) => s + (l.mt0 !== undefined && l.mt0 !== null ? l.mt0 : l.mt), 0) === 6900, pA), '');   // MODIFIE 0.9.9 : prix avant la part CNAMGS (mt0)
  ok('Pharmacie : remise refusée tant que ce n\'est pas payé', await PH.evaluate(id => { CA.remettre(id); return !EN.venueDe(PP.ST.pts[id]).medRemis; }, pA), 'Règle : médicaments remis après paiement.');
  await PH.waitForTimeout(3000);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && EN.venueDe(PP.ST.pts[id]).lignes.some(l => l.k === 'med'), pA);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, 'pharma'); }, pA); await C.waitForTimeout(3000);
  await attendre(PH, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'pharma' && EN.venueDe(PP.ST.pts[id]).lignes.filter(l => l.k === 'med').every(l => l.etat === 'paye'), pA);
  await PH.evaluate(id => { CA.remettre(id); closeM(); }, pA); await PH.waitForTimeout(300);
  ok('Caisse encaisse les médicaments, la pharmacie les remet', await PH.evaluate(id => EN.venueDe(PP.ST.pts[id]).medRemis === 1, pA), 'Interopérabilité pharmacie ↔ caisse.');
  await PH.evaluate(id => PP.demander(id, 'sortie'), pA); await PH.waitForTimeout(500);
  ok('Mme ALLOGO sort : facture soldée (reste 0 F)', await PH.evaluate(id => { const p = PP.ST.pts[id]; return (p.fin || p.sal === 'sortie' || p.sal === 'accueil') && CA.reste(p) === 0; }, pA), 'Parcours A complet.');

  // =====================================================================================================
  etape('4. Patient B : M. Thierry MOUNGUENGUI, sans CNAMGS (cardiologie → radiographie → hospitalisation → nuits → sortie)');
  const PM = PC['Cardiologue'], RX = PC['Radiologie'], HO = PC['Hospitalisation'], MJ = PC['Major'];
  const rB = await enroler(E, {sexe:'01', nom:'Mounguengui', prenom:'Thierry', naiss:'1961-04-02', type:'Professeur', med:LOG['Pr Octave MAGANGA']});
  const pB = rB.id, DB = rB.dos;
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pB);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, 'c:cardiologie'); }, pB); await C.waitForTimeout(400);
  ok('Enrôlement puis caisse : consultation de cardiologie payée (tarif du Professeur)', await C.evaluate(id => PP.ST.pts[id].sal === 'c:cardiologie' && EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'consult').etat === 'paye', pB), 'Le patient est envoyé directement au cardiologue (paramètres non pris : choix de la caisse).');
  await C.waitForTimeout(3000);
  await attendre(PM, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'c:cardiologie', pB);
  await PM.evaluate(id => { PP.prendre(id); closeM(); PP.demander(id, 'x:labo'); }, pB); await PM.waitForTimeout(200);
  const exRadio = await PM.evaluate(() => [...document.querySelectorAll('input[name="pp_ex"]')].map(i => i.value));
  const svcRadio = 'x:img';   // salle Imagerie (compte Labo de type Radiologie)
  await PM.evaluate(a => { closeM(); PP.demander(a[0], a[1]); }, [pB, svcRadio]); await PM.waitForTimeout(200);
  const exImg = await PM.evaluate(() => [...document.querySelectorAll('input[name="pp_ex"]')].map(i => i.value));
  await PM.evaluate(a => { const i = document.querySelector('input[name="pp_ex"][value="Radiographie"]') || document.querySelector('input[name="pp_ex"]'); if(i) i.checked = true; PP.examensOk(a[0], a[1] || 'x:labo'); }, [pB, svcRadio]); await PM.waitForTimeout(400);
  const lB = await PM.evaluate(id => (EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'exam') || {}), pB);
  ok('Cardiologue (Pr MAGANGA) demande une radiographie du thorax (salle ' + (svcRadio || 'x:labo') + ') : retour à la caisse', lB.ex === 'Radiographie' && lB.ts === 20000 && lB.ta === 12000 && await PM.evaluate(id => PP.ST.pts[id].sal === 'caisse', pB), 'Examens proposés au labo : ' + exRadio.join(', ') + ' ; à l\'imagerie : ' + exImg.join(', ') + '.');
  await PM.waitForTimeout(3000);
  await attendre(C, id => PP.ST.pts[id].sal === 'caisse' && EN.venueDe(PP.ST.pts[id]).lignes.some(l => l.k === 'exam'), pB);
  // SUPPRIME 0.9.9 : await C.evaluate(a => { PP.ouvrir(a[0]); CA.tarif(a[0], a[1], 'sans'); document.getElementById('ca_mode').value = 'Carte bancaire'; CA.encaisser(a[0]) …
  await C.evaluate(a => { PP.ouvrir(a[0]); document.getElementById('ca_mode').value = 'Carte bancaire'; CA.encaisser(a[0]); closeM(); PP.demander(a[0], a[2] || 'x:labo'); }, [pB, lB.id, svcRadio]); await C.waitForTimeout(400);   // MODIFIE 0.9.9 : pas d'assurance, tarif normal (plus de choix à la main)
  ok('Caisse : patient sans CNAMGS, tarif normal 20 000 F payé par carte', await C.evaluate(a => { const l = EN.venueDe(PP.ST.pts[a[0]]).lignes.find(x => x.id === a[1]); return l.tarif === 'sans' && l.mt === 20000 && l.partC === 0 && l.etat === 'paye'; }, [pB, lB.id]), '');
  await C.waitForTimeout(3000);
  const dansRadio = await attendre(RX, a => PP.ST.pts[a[0]] && PP.ST.pts[a[0]].sal === (a[1] || 'x:labo'), [pB, svcRadio]);
  ok('Radiologie (M. IVANGA) voit le patient « Payé » avec l\'examen « Radiographie »', !!dansRadio && await RX.evaluate(id => (PP.ST.pts[id].ex || []).indexOf('Radiographie') > -1, pB), '');
  await RX.evaluate(id => { PP.ouvrir(id); DM.resultats(id); document.querySelector('.dm_rv').value = 'Cardiomégalie, index cardio-thoracique 0,58'; document.getElementById('dm_rcr').value = 'Cardiomégalie sans foyer pulmonaire.'; DM.resultatsOk(id, []); }, pB); await RX.waitForTimeout(800);
  await RX.evaluate(a => { closeM(); PP.demander(a, 'c:cardiologie'); }, pB); await RX.waitForTimeout(3000);
  ok('Résultats de la radiographie reçus par le cardiologue', !!await attendre(PM, id => { const v = EN.venueDe(PP.ST.pts[id]); return v && (v.res || []).length === 1 && PP.ST.pts[id].sal === 'c:cardiologie'; }, pB), 'Interopérabilité radiologie → médecin.');
  // lits : le service d'hospitalisation déclare, le major confirme
  await HO.evaluate(() => PP.vue('lits')); await HO.waitForTimeout(300);
  const sau = await HO.evaluate(() => S.services.find(s => /Urgences/.test(s.nom)).id);
  if(await HO.locator('#pp_lsvc').count()){ await HO.selectOption('#pp_lsvc', sau); await HO.waitForTimeout(200); }
  await HO.fill('#pp_lnb', '6'); await HO.click('button:has-text("+ Ajouter")');
  await HO.click('button:has-text("Enregistrer les lits")'); await HO.waitForTimeout(3000);
  await MJ.evaluate(() => { go('parc'); PP.vue('lits'); }); await MJ.waitForTimeout(800);
  await attendre(MJ, s => S.litsSvc && S.litsSvc[s] && S.litsSvc[s].lits.length === 6, sau);
  await MJ.evaluate(() => PP.vue('lits')); await MJ.waitForTimeout(400);
  await MJ.click('button:has-text("Je confirme")'); await MJ.waitForTimeout(400);
  ok('Hospitalisation (Mme NZIENGUI) déclare 6 lits ; la major (Mme MOUELE) les confirme', await MJ.evaluate(s => S.litsSvc[s].conf && S.litsSvc[s].conf.nb === 6, sau), 'Interopérabilité hospitalisation ↔ major.');
  await MJ.waitForTimeout(3000); await PM.waitForTimeout(8000); await PM.evaluate(() => { closeM(); PP.redessiner(); });
  await PM.evaluate(id => PP.demander(id, 'hospit'), pB); await PM.waitForTimeout(300);
  await PM.evaluate(() => { const l = document.querySelector('#modal .pp-lit.libre'); if(l) l.click(); }); await PM.evaluate(id => PP.litOk(id), pB); await PM.waitForTimeout(400);
  ok('Cardiologue hospitalise M. MOUNGUENGUI dans un lit confirmé', await PM.evaluate(id => PP.ST.pts[id].sal === 'hospit' && !!PP.ST.pts[id].lit, pB), '');
  await PM.waitForTimeout(3000);
  ok('L\'hospitalisation voit le patient dans son lit', !!await attendre(HO, id => { PP.vue('salles'); return PP.ST.pts[id] && PP.ST.pts[id].sal === 'hospit' && !!PP.ST.pts[id].lit; }, pB), '');
  // 2 nuits passées (simulées), facturées par la caisse
  await HO.evaluate(id => { const p = PP.ST.pts[id], e = p.etapes.filter(x => x.s === 'hospit').slice(-1)[0], t = Date.now() - 2 * 86400000 - 3600000; e.t0 = t; PP.I.ecrire(p); }, pB); await HO.waitForTimeout(800);
  await HO.evaluate(id => { CA.soin(id); document.getElementById('ca_sl').value = 'Perfusion et surveillance scopée'; document.getElementById('ca_sm').value = '7500'; CA.soinOk(id); closeM(); }, pB); await HO.waitForTimeout(300);
  await HO.evaluate(id => { closeM(); PP.demander(id, 'caisse'); }, pB); await HO.waitForTimeout(3000);
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pB);
  const soinArrive = await attendre(C, id => EN.venueDe(PP.ST.pts[id]).lignes.some(l => l.k === 'soin'), pB, 30000);
  ok('Le soin ajouté par l\'hospitalisation arrive sur la facture de la caisse', !!soinArrive, 'Le patient apparaît à la caisse 1 à 3 secondes avant que la ligne de soin n\'arrive : la caisse doit attendre que la facture soit à jour. Si elle encaisse trop tôt, rien n\'est perdu : le soin reste « à payer » et la sortie est bloquée tant qu\'il n\'est pas réglé (essai fait à part).');
  const nuits = await C.evaluate(id => CA.nuitsAFacturer ? CA.nuitsAFacturer(PP.ST.pts[id]).n : -1, pB);
  await C.evaluate(id => { CA.nuits(id); CA.nuitsOk(id); closeM(); PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); }, pB); await C.waitForTimeout(400);
  ok('Caisse : soin infirmier (7 500 F) et ' + nuits + ' nuit(s) d\'hospitalisation facturés puis payés', nuits >= 2 && await C.evaluate(id => { const v = EN.venueDe(PP.ST.pts[id]); return v.lignes.some(l => l.k === 'nuit') && v.lignes.some(l => l.k === 'soin' && l.mt === 7500) && CA.reste(PP.ST.pts[id]) === 0; }, pB), 'Interopérabilité hospitalisation → caisse.');
  await C.evaluate(id => PP.demander(id, 'sortie'), pB); await C.waitForTimeout(500);
  ok('M. MOUNGUENGUI sort, lit libéré', await C.evaluate(id => { const p = PP.ST.pts[id]; return !p.lit && (p.fin || p.sal === 'sortie'); }, pB), 'Parcours B complet.');

  // =====================================================================================================
  etape('5. Caisse et DAF : annulation, clôture, bilan des examens et part CNAMGS');
  const pC = (await enroler(E, {sexe:'02', nom:'Ivala', prenom:'Murielle', naiss:'2001-07-30', med:LOG['Dr Félicité NDJAVE']})).id;
  await attendre(C, id => PP.ST.pts[id] && PP.ST.pts[id].sal === 'caisse' && !!EN.venueDe(PP.ST.pts[id]), pC);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Carte bancaire'; CA.encaisser(id); closeM(); }, pC); await C.waitForTimeout(300);
  const lC = await C.evaluate(id => EN.venueDe(PP.ST.pts[id]).lignes.find(l => l.k === 'consult').id, pC);
  await C.evaluate(a => { CA.annuler(a[0], a[1]); document.getElementById('ca_motif').value = 'Mme IVALA a payé en espèces, pas par carte'; CA.annulerOk(a[0], a[1]); closeM(); }, [pC, lC]); await C.waitForTimeout(3000);
  ok('Caisse : 3e patiente (Mme Murielle IVALA), paiement saisi par erreur « carte », annulation demandée au DAF', await C.evaluate(() => S.caisse.annul.some(a => a.etat === 'attente')), '');
  const DF = PC['DAF'];
  await attendre(DF, () => S.caisse && S.caisse.annul && S.caisse.annul.some(a => a.etat === 'attente'));
  await DF.evaluate(() => { render(); CA.valider(S.caisse.annul.find(a => a.etat === 'attente').id, true); }); await DF.waitForTimeout(3000);
  ok('DAF (M. MAKAYA) voit la demande sur sa page et la valide', await DF.evaluate(() => S.caisse.annul.some(a => a.etat === 'validee')), 'Interopérabilité caisse → DAF → caisse.');
  await attendre(C, a => EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1]).etat === 'du', [pC, lC]);
  await C.evaluate(id => { PP.ouvrir(id); document.getElementById('ca_mode').value = 'Espèces'; CA.encaisser(id); closeM(); PP.demander(id, DM.suiteMedecin(PP.ST.pts[id])); }, pC); await C.waitForTimeout(400);
  ok('Caisse : la ligne redevient à payer, nouvel encaissement en espèces', await C.evaluate(a => EN.venueDe(PP.ST.pts[a[0]]).lignes.find(l => l.id === a[1]).etat === 'paye', [pC, lC]), '');
  await C.evaluate(() => CA.cloture()); await C.waitForTimeout(200);
  const attendu = await C.evaluate(() => { const t = document.getElementById('ca_ec'); return t ? t.textContent : ''; });
  await C.evaluate(() => { const r = S.caisse.recus.filter(x => x.mode === 'Espèces' && !x.annule).reduce((s, x) => s + x.total, 0); document.getElementById('ca_esp').value = String(r); CA.clotureOk(); }); await C.waitForTimeout(400);
  const clo = await C.evaluate(() => S.caisse.clotures[S.caisse.clotures.length - 1]);
  ok('Clôture de caisse : net ' + clo.net + ' F, ' + clo.nbRecus + ' reçus, ' + clo.nbAnnul + ' annulation, écart ' + clo.ecart + ' F', clo && clo.ecart === 0 && clo.nbAnnul === 1, attendu);
  const bil = (clo.ex || []).map(x => x.ex + ' ' + (x.tarif === 'avec' ? 'avec' : 'sans') + ' CNAMGS : ' + x.nb + ' × ' + x.mt + ' F (part CNAMGS ' + x.partC + ' F)');
  // SUPPRIME 0.9.9 : ok('Clôture : bilan des examens — ' + bil.join(' ; '), (clo.ex || []).some(x => x.ex === 'Prise de sang' && x.tarif === 'avec' && x.partC === 5000) && …
  ok('Clôture : bilan des examens — ' + bil.join(' ; '), (clo.ex || []).some(x => x.ex === 'Prise de sang' && x.tarif === 'avec' && x.partC === 4000) && (clo.ex || []).some(x => x.ex === 'Radiographie' && x.tarif === 'sans' && x.mt === 20000), '');   // MODIFIE 0.9.9 : CNAMGS cochée dans les assurances (80 % du tarif CNAMGS)
  await C.evaluate(() => closeM()); await C.waitForTimeout(3000);
  await attendre(DF, () => S.caisse.clotures.length > 0); await DF.evaluate(() => render()); await DF.waitForTimeout(300);
  const vd = await vueTxt(DF);
  ok('DAF : page « Caisse et recettes » avec « Examens payés aujourd\'hui » et la part CNAMGS à réclamer', /Examens payés aujourd'hui/.test(vd) && /Part CNAMGS/.test(vd) && /Radiographie/.test(vd), 'Interopérabilité caisse → DAF (fermeture de caisse).');
  ok('DAF : message automatique de clôture reçu (examens et part CNAMGS)', enLigne('part CNAMGS à réclamer'), '');

  // =====================================================================================================
  etape('6. Administration : RH, DG et comptable');
  const RHp = PC['RH'], DG = PC['DG'], CP = PC['Comptable'];
  await RHp.evaluate(() => { S.personnel = S.personnel; render(); });
  ok('RH (Mme NTSAME) retrouve dans le Personnel les fiches créées avec les comptes (Dr NDJAVE, M. ENGONGA, M. NZAMBA…)', await RHp.evaluate(() => ['NDJAVE', 'ENGONGA', 'NZAMBA', 'MABIKA', 'KOMBILA'].every(n => S.personnel.some(p => p.nom === n))), 'Les fiches sont à compléter par la RH (date de naissance, contrat…).');
  ok('RH : M. Désiré NZAMBA n\'a qu\'une seule fiche (électricien et frigoriste)', await RHp.evaluate(() => S.personnel.filter(p => p.nom === 'NZAMBA' && p.prenom === 'Désiré').length === 1), '');
  await DG.evaluate(() => { go('parc'); PP.vue('salles'); }); await DG.waitForTimeout(1500);
  ok('DG (Dr MBOUMBA) : page « Parcours patient » en consultation seule (historique anonyme), sans les salles', await DG.evaluate(() => PP.ST.vue === 'hist' && /Consultation seule/.test(document.getElementById('view').textContent) && !document.querySelector('.pp-salle')), 'Choix de l\'application : le DG suit l\'activité (nombre de patients, temps d\'attente) sans voir les noms ni déplacer les patients.');
  ok('DG : historique du jour (' + await DG.evaluate(() => (document.querySelector('.pp-kpi b') || {}).textContent || '?') + ' patients)', await DG.locator('.pp-tbl tr').count() >= 2, '');
  ok('DG : aucun accès au contenu des dossiers médicaux', await DG.evaluate(a => DM.droits(a[0], a[1]).aucun, [DA, VA]), 'Secret médical.');
  ok('Comptable (Mme LEYOUBOU) : connexion et messagerie (fonctions propres prévues dans une prochaine version)', await CP.evaluate(() => USER.role === 'adm_autre' && VIEW === 'msg'), '');

  // =====================================================================================================
  etape('7. Contrôle hygiène qualité : signalements entre services par la messagerie');
  const DT = PC['DT'], SF = PC['Surface'], PL = PC['Plombier'];
  await message(MJ, sf.login, 'Bonjour Mme MABIKA, le lit 1 des Urgences est libéré : bio-nettoyage complet avant le prochain patient, merci.');
  ok('Major (Mme MOUELE) → Technicien de surface (Mme MABIKA) : demande de bio-nettoyage reçue', !!await recu(SF, 'bio-nettoyage complet'), 'Parcours du patient → Contrôle hygiène qualité.');
  await message(SF, dt.login, 'Fuite d\'eau sous le lavabo de la salle de soins des Urgences, le sol est glissant.');
  ok('Technicien de surface → DT (M. ENGONGA) : signalement de fuite reçu', !!await recu(DT, 'Fuite d\'eau sous le lavabo'), '');
  await message(DT, pl.login, 'M. OYANE, intervention urgente : fuite sous le lavabo, salle de soins des Urgences.');
  ok('DT → Plombier (M. OYANE) : ordre d\'intervention reçu', !!await recu(PL, 'intervention urgente'), '');
  await message(PL, dt.login, 'Siphon remplacé, fuite réparée à 15 h 20. Pièce : siphon PVC 40 mm.');
  ok('Plombier → DT : compte rendu d\'intervention reçu', !!await recu(DT, 'Siphon remplacé'), '');
  await message(DT, LOG['M. Gaston MAKAYA'], 'M. MAKAYA, merci de régulariser l\'achat d\'un siphon PVC 40 mm (3 500 F) pour les Urgences.');
  ok('DT → DAF : demande de régularisation d\'achat reçue', !!await recu(DF, 'régulariser l\'achat'), 'Contrôle hygiène qualité → Administration.');
  await message(DF, dt.login, 'Achat validé, imputé à la maintenance.');
  ok('DAF → DT : réponse reçue', !!await recu(DT, 'Achat validé'), 'Administration → Contrôle hygiène qualité.');
  ok('Technicien de surface : page de travail = Interventions (tickets d\'intervention)', await SF.evaluate(() => USER.role === 'chq_surface' && ROLES[USER.role].menu[0] === 'tic'), 'Depuis le 14/12/2026, les comptes du Contrôle hygiène qualité arrivent sur leurs tickets.');   // MODIFIE 14/12/2026 : tickets.js

  // =====================================================================================================
  etape('8. Cloisonnement : chaque compte reste dans son rôle');
  ok('Technicien de surface : pas de parcours patient, pas de dossier médical', await SF.evaluate(a => { go('parc'); const r = VIEW !== 'parc'; return r && DM.droits(a[0], a[1]).aucun; }, [DA, VA]), '');
  ok('DAF : page Comptes refusée', await DF.evaluate(() => { go('equipe'); return VIEW !== 'equipe'; }), '');
  ok('Plombier : page Comptes refusée', await PL.evaluate(() => { go('equipe'); return VIEW !== 'equipe'; }), '');
  ok('Pharmacie : pas de diagnostic dans le dossier', await PH.evaluate(a => { DM.consult(a[0], a[1]); const t = (document.getElementById('modal') || {}).textContent || ''; closeM(); return !/paludisme/.test(t); }, [DA, VA]), '');
  ok('Administrateur : aucun droit sur le dossier médical', await A.evaluate(a => DM.droits(a[0], a[1]).aucun, [DA, VA]), '');
  // SUPPRIME 0.9.9 : ok('Journal de l\'hôpital : comptes, paiements, tarifs, annulation, clôture tracés', await A.evaluate(() => ['Compte', 'Tarif avec CNAMGS', 'Annulatio …
  ok('Journal de l\'hôpital : comptes, paiements, assurances, annulation, clôture tracés', await A.evaluate(() => ['Compte', 'Assurance(s) CNAMGS', 'Annulation validée', 'Clôture'].every(m => S.journal.some(j => j.txt.includes(m) || j.txt.toLowerCase().includes(m.toLowerCase())))), '');   // MODIFIE 0.9.9 : CNAMGS cochée dans les assurances (80 % du tarif CNAMGS)

  const errs = [A].concat(Object.values(PC)).reduce((a, P) => a.concat(P.erreurs || []), []).filter(x => !/Failed to load|net::|favicon/.test(x));
  etape('Bilan technique');
  ok('Aucune erreur JavaScript sur les ' + (1 + Object.keys(PC).length) + ' ordinateurs (' + errs.slice(0, 3).join(' | ') + ')', errs.length === 0, '');
  console.log(log.join('\n'));
  const n = log.filter(l => l.startsWith('ÉCHEC')).length, t = log.filter(l => /^(OK|ÉCHEC)/.test(l)).length;
  console.log('\n' + (t - n) + ' / ' + t + ' vérifications réussies');
  if(SORTIE) fs.writeFileSync(SORTIE, JSON.stringify({hop:HOP, etapes:R, comptes:crees, logins:LOG, total:t, echecs:n}, null, 1));
  await browser.close(); srv.close();
  process.exit(n ? 1 : 0);
})().catch(e => { console.error('ECHEC', e); console.log(log.join('\n')); process.exit(1); });
