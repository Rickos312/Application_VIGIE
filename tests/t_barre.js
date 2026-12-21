// AJOUTE 1.1 SIH (21/12/2026, demande d'Eric) : barre latérale (src/barre-compte.js).
//  1. DG : Paie, Congés, Services, Personnel, Badges, Interventions, Rendez-vous, Stocks et commandes,
//     Kinésithérapie et psychologie ne sont plus dans le menu ; les pages restent accessibles par leurs liens.
//  2. Tous les comptes : tout en bas de la barre, noms et prénoms + fonction, boutons « Aide » et « Se déconnecter ».
// Usage : node t_barre.js ../app [port]
const H = require('./harness');
const DIR = process.argv[2], PORT = +process.argv[3] || 8261;
const log = [], ok = (t, v) => log.push((v ? 'OK   ' : 'ÉCHEC ') + t);
const HOP = 'Clinique SIH Barre de Franceville';
async function calme(page){ await page.evaluate(() => { try{ S.tutos = S.tutos || {}; if(USER) S.tutos[USER.login] = {vu:true, masquer:true}; }catch(e){} closeM(); }); await page.waitForTimeout(1200); await page.evaluate(() => closeM()); }
async function connecter(page, login, mdp){
  await page.evaluate(() => vLogin()); await page.waitForTimeout(200);
  await page.evaluate(a => { document.getElementById('lg_h').value = a[0]; document.getElementById('lg_u').value = a[1]; document.getElementById('lg_p').value = a[2]; connexion(); }, [HOP, login, H.mdpActuel(mdp)]);
  await page.waitForTimeout(2500);
  const n = await H.mdpPerso(page); if(n) H.CHANGES[mdp] = n;
  await calme(page);
}
const barre = page => page.evaluate(() => { const w = document.getElementById('who'), s = w && w.parentNode;
  return {dernier:!!s && s.lastElementChild === w, nom:(w.querySelector('.bc-nom') || {}).textContent || '', fct:(w.querySelector('.bc-fct') || {}).textContent || '',
    boutons:[...w.querySelectorAll('button')].map(b => b.textContent.trim()), visible:w.getBoundingClientRect().height > 0,
    bas:Math.round(s.getBoundingClientRect().bottom - w.getBoundingClientRect().bottom)}; });
const menu = page => page.evaluate(() => [...document.querySelectorAll('#nav button')].map(b => (/go\('([^']+)'\)/.exec(b.getAttribute('onclick') || '') || [])[1]));
(async () => {
  const srv = await H.serveur(DIR, PORT), url = 'http://localhost:' + PORT + '/';
  const browser = await H.chromium.launch();
  const errs = [];
  const A = await H.ordinateur(browser, 'admin', url); await A.setViewportSize({width:1440, height:900});
  A.on('pageerror', e => errs.push('admin: ' + e));
  await A.evaluate(h => { W = null; vCreer(); const v = (id, x) => { document.getElementById(id).value = x; }; v('w_nom', h); v('w_dg', 'Dr Guy MOUNGUENGUI'); v('w_mdp', 'Secret-SIH-2026'); v('w_mdp2', 'Secret-SIH-2026'); v('w_adm', 'Mme Carole IBINGA'); wEtape(1); }, HOP);
  await A.waitForTimeout(400);
  await A.evaluate(() => { closeM(); CPT.wAjouter('caisse', 'M. Landry NZE'); CPT.wAjouter('medecin', 'Dr Sylvie MINTSA', {spec:'Pédiatrie', grade:'Généraliste'}); wEtape(1); });
  await A.waitForTimeout(300); await A.evaluate(() => wTerminer()); await A.waitForTimeout(1500);
  const PROV = await A.evaluate(() => MDP_PROVISOIRES.slice()); const mdp = l => (PROV.find(x => x.login === l) || {}).mdp;
  const LM = await A.evaluate(n => (S.comptes.find(c => c.nom === n) || {}).login, 'Dr Sylvie MINTSA');
  await A.evaluate(() => { MDP_PROVISOIRES = []; closeM(); }); await calme(A);
  const ba = await barre(A);
  ok('Administrateur : compte tout en bas de la barre (' + ba.nom + ' · ' + ba.fct + ')', ba.dernier && ba.visible && ba.bas < 2 && /IBINGA/.test(ba.nom) && ba.fct === 'Administrateur');
  ok('Administrateur : boutons « Aide » et « Se déconnecter »', JSON.stringify(ba.boutons) === '["Aide","Se déconnecter"]');
  ok('Administrateur : menus inchangés (Services, Personnel présents)', (await menu(A)).includes('svc') && (await menu(A)).includes('pers'));
  await A.waitForTimeout(1500);

  // ---------- DG
  const DG = await H.ordinateur(browser, 'dg', url); await DG.setViewportSize({width:1440, height:900});
  DG.on('pageerror', e => errs.push('dg: ' + e));
  await connecter(DG, 'dg', mdp('dg'));
  const md = await menu(DG);
  const MASQ = ['paie', 'conges', 'svc', 'pers', 'badge', 'tic', 'rdv', 'stk', 'kps'];
  ok('DG : menus retirés (Paie, Congés, Services, Personnel, Badges, Interventions, Rendez-vous, Stocks, Kiné/psy) — menu : ' + md.join(', '), MASQ.every(k => !md.includes(k)));
  ok('DG : menus gardés (tableau de bord, messages, parcours, rapports, pointage, paramètres, caisse, rapports d\'activité)', ['dash', 'msg', 'parc', 'rap', 'borne', 'param', 'fin', 'act'].every(k => md.includes(k)));
  await DG.evaluate(() => go('pers')); await DG.waitForTimeout(400);
  ok('DG : la page Personnel reste accessible par lien (masquée, pas interdite)', await DG.evaluate(() => VIEW === 'pers' && document.getElementById('view').textContent.length > 50));
  ok('DG : après navigation, toujours pas de « Personnel » dans le menu', !(await menu(DG)).includes('pers'));
  await DG.evaluate(() => go('dash')); await DG.waitForTimeout(400);
  const bd = await barre(DG);
  ok('DG : compte tout en bas (' + bd.nom + ' · ' + bd.fct + ')', bd.dernier && bd.visible && bd.bas < 2 && bd.nom === 'Dr Guy MOUNGUENGUI' && bd.fct === 'Directeur général');
  ok('DG : boutons « Aide » et « Se déconnecter »', JSON.stringify(bd.boutons) === '["Aide","Se déconnecter"]');
  await DG.screenshot({path:(process.env.SHOT_DIR || '/tmp') + '/barre_dg.png'});
  await DG.evaluate(() => { [...document.querySelectorAll('#who button')].find(b => b.textContent === 'Se déconnecter').click(); }); await DG.waitForTimeout(1200);
  ok('DG : « Se déconnecter » ferme la session', await DG.evaluate(() => !USER && document.getElementById('app').style.display === 'none'));

  // ---------- médecin et caisse
  const M = await H.ordinateur(browser, 'medecin', url); await M.setViewportSize({width:1440, height:900});
  M.on('pageerror', e => errs.push('medecin: ' + e));
  await connecter(M, LM, mdp(LM));
  const bm = await barre(M);
  ok('Médecin : noms et prénoms + fonction avec spécialité (' + bm.nom + ' · ' + bm.fct + ')', bm.dernier && bm.nom === 'Dr Sylvie MINTSA' && /Médecin/.test(bm.fct) && /Pédiatrie/.test(bm.fct));
  ok('Médecin : « Se déconnecter » en bas de la barre', bm.boutons.includes('Se déconnecter'));
  await M.evaluate(() => go('parc')); await M.waitForTimeout(600);
  ok('Médecin : compte toujours en bas sur la page Parcours patient', (await barre(M)).dernier && (await barre(M)).nom === 'Dr Sylvie MINTSA');
  const C = await H.ordinateur(browser, 'caisse', url); await C.setViewportSize({width:1440, height:900});
  C.on('pageerror', e => errs.push('caisse: ' + e));
  await connecter(C, 'caisse', mdp('caisse'));
  const bc = await barre(C);
  ok('Caisse : noms et prénoms + fonction (' + bc.nom + ' · ' + bc.fct + ')', bc.dernier && bc.nom === 'M. Landry NZE' && /Caisse/i.test(bc.fct));
  await C.reload(); await C.waitForTimeout(2500); await C.evaluate(() => closeM());
  const bc2 = await barre(C);
  ok('Caisse : après actualisation de la page, compte toujours en bas', bc2.dernier && bc2.nom === 'M. Landry NZE' && bc2.boutons.includes('Se déconnecter'));

  // ---------- téléphone
  await C.setViewportSize({width:390, height:800}); await C.waitForTimeout(300);
  ok('Téléphone : bouton « Se déconnecter » dans l\'en-tête', await C.evaluate(() => [...document.querySelectorAll('.mwho button')].some(b => b.textContent === 'Se déconnecter' && b.getBoundingClientRect().height > 0)));

  ok('Aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''), !errs.length);
  await browser.close(); srv.close();
  console.log(log.join('\n')); const n = log.filter(l => l.startsWith('ÉCHEC')).length;
  console.log(n ? n + ' échec(s)' : log.length + '/' + log.length + ' OK'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); console.log(log.join('\n')); process.exit(1); });
