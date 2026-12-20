// AJOUTE 0.9.5 (03/12/2026) : test du légal, du référencement Google et des pages visiteurs
// Utilisation : node t_legal.js ../app     (aucun navigateur nécessaire)
'use strict';                                                    // AJOUTE : mode strict
const fs = require('fs'), path = require('path');                // AJOUTE : lecture des fichiers
const app = path.resolve(process.argv[2] || '../app');           // AJOUTE : dossier de l'application
let ok = 0, ko = 0;                                              // AJOUTE : compteurs
function test(nom, cond){ if(cond){ ok++; console.log('OK  ', nom); } else { ko++; console.log('ÉCHEC', nom); } }   // AJOUTE : affiche un résultat
const lire = f => { try{ return fs.readFileSync(path.join(app, f), 'utf8'); }catch(e){ return ''; } };   // AJOUTE : contenu ou vide
const idx = lire('index.html'), ml = lire('mentions-legales.html');   // AJOUTE : pages contrôlées
// AJOUTE : 1. Légal
test('page mentions-legales.html présente', ml.length > 3000);
test('RCCM indiqué', ml.includes('GA-LBV-01-2025-B17-00045'));
test('forme, capital et siège indiqués', ml.includes('SASU') && ml.includes('1 000 000 FCFA') && ml.includes('B.P. 4882'));
test('directeur de la publication et hébergeur indiqués', ml.includes('Directeur de la publication') && ml.includes('Hostinger'));
test('aucune date de naissance publiée', !ml.includes('1974'));
test('lien « Mentions légales » dans les 5 pieds de page', (idx.match(/class="lien-legal" href="mentions-legales\.html"/g) || []).length === 5);   // MODIFIE 1.0 SIH : 5 (avant : 4) : + pied de la nouvelle page d'accueil (accueil-sih.js) ;   // MODIFIE 0.9.8 : 4 (avant : 6) : pages de formule et de paiement supprimées
// AJOUTE : 2. Google
test('meta description', /<meta name="description" content="[^"]{80,}">/.test(idx));
test('image d\'aperçu (og:image) + fichier', idx.includes('og:image" content="https://vigie.ergisystems.com/apercu.jpg') && fs.existsSync(path.join(app, 'apercu.jpg')));
test('favicon + fichiers', idx.includes('href="favicon-32.png"') && fs.existsSync(path.join(app, 'favicon-32.png')) && fs.existsSync(path.join(app, 'apple-touch-icon.png')));
test('robots.txt avec Sitemap', /Sitemap: https:\/\/vigie\.ergisystems\.com\/sitemap\.xml/.test(lire('robots.txt')));
test('sitemap.xml avec accueil et mentions', lire('sitemap.xml').includes('<loc>https://vigie.ergisystems.com/</loc>') && lire('sitemap.xml').includes('mentions-legales.html'));
test('aucune image sans texte alternatif dans l\'application', !/<img src="\$\{[^}]*\}" alt="">/.test(idx));
// AJOUTE : 3. Visiteurs
test('page 404 présente, non référencée, avec retour à l\'accueil', lire('404.html').includes('noindex') && lire('404.html').includes('href="/"'));
const ng = fs.readFileSync(path.join(__dirname, '..', 'deploiement', 'web', 'nginx.conf'), 'utf8');   // AJOUTE : configuration du serveur
test('Nginx renvoie la page 404 (plus l\'accueil) pour une adresse inconnue', ng.includes('error_page 404 /404.html') && ng.includes('try_files $uri $uri/ =404'));
test('bouton « Se connecter » de l\'accueil lisible', idx.includes('.landing header .btn{background:rgba(18,48,74,.55)'));
console.log(ko ? 'ÉCHEC  ' + ko + ' erreur(s), ' + ok + ' OK' : 'OK   ' + ok + ' contrôles');   // AJOUTE : résumé
process.exit(ko ? 1 : 0);                                        // AJOUTE : code de sortie pour l'intégration continue
