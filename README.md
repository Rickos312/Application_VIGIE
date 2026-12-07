# VIGIE

**Veille Intelligente de Gestion des Intervenants et des Équipes** : logiciel web de gestion hospitalière édité par **ERGI SYSTEMS NUMERIC** (Libreville, Gabon).

VIGIE montre en temps réel ce qui se passe dans un établissement de santé : qui travaille, où sont les patients, quels lits sont libres. Il calcule aussi la paie. Il s'utilise dans un navigateur, sur ordinateur, tablette ou téléphone.

> Version **0.9.7** (7 décembre 2026), correction de la reconnaissance faciale. Dépôt privé, propriété d'ERGI SYSTEMS NUMERIC. Toute diffusion doit être autorisée par la direction.

## Nouveautés de la 0.9.7 : reconnaissance faciale (7 décembre 2026)

<!-- AJOUTE 0.9.7 -->
| Problème (jusqu'à la 0.9.6) | Correction (0.9.7) |
|---|---|
| Chaque visage est chiffré avec une clé propre au navigateur qui l'a enregistré. Un seul visage enregistré sur un autre appareil (ou après effacement des données du navigateur) faisait échouer le déchiffrement de tous : la borne passait au QR code pour tout le monde, avec le message trompeur « module de reconnaissance faciale indisponible ». | Chaque visage est déchiffré séparément : les visages illisibles sont ignorés, les autres restent reconnus. Le journal liste les agents dont le visage est à réenregistrer **sur cette borne**. Si aucun visage du service n'est lisible, la borne affiche la vraie raison. Test : `tests/t_097.js`. |

À retenir : **enregistrez les visages sur la borne qui servira au pointage**. Un visage enregistré sur un autre ordinateur ne peut pas y être lu (protection des données biométriques).

## Nouveautés de la 0.9.6 : montée en charge (3 décembre 2026)

<!-- AJOUTE 0.9.6 -->
Objectif : des hôpitaux de plusieurs milliers d'agents (essai automatique à 5 000 agents : `VIGIE_N=5000 node t_charge.js ../app`).

| Problème (jusqu'à la 0.9.5) | Correction (0.9.6) |
|---|---|
| Tout l'hôpital dans **un seul document Firestore limité à 1 Mo** : envoi refusé au-delà d'environ 2 000 agents ; dès 900 Ko, seuls les 200 derniers pointages partaient en ligne | Hôpital découpé en **morceaux** d'environ 60 Ko (`src/charge.js`) : un noyau (comptes, établissement, réglages, journal, index) et des documents `hopitaux/<id>--m--…`. Seuls les morceaux modifiés sont envoyés |
| Chaque ordinateur **retéléchargeait tout l'hôpital toutes les 15 s** | Un petit document « signal » annonce les changements : rien n'est téléchargé tant que rien ne change, puis seulement les morceaux modifiés |
| Pointages conservés sans fin (10 000 par jour pour 5 000 agents) | Pointages de plus de 14 jours (retards : 400 jours) **archivés en ligne** (`hopitaux/<id>--arch--…`) ; la paie n'en a pas besoin |
| localStorage limité à 5 Mo : **au-delà de 150 à 200 photos, l'enregistrement local échouait sans message** | Les gros hôpitaux sont enregistrés dans **IndexedDB** (plusieurs centaines de Mo) |
| Statut de chaque agent calculé en parcourant tous les pointages : 3,6 s par affichage pour 5 000 agents | **Index des pointages par agent** : 6 ms pour 5 000 agents, tableau de bord en 0,45 s |
| Service d'authentification : calcul du mot de passe bloquant (10 à 20 connexions par seconde au plus) | Calcul **asynchrone** sur tous les processeurs du serveur |

Compatibilité : les hôpitaux enregistrés avant la 0.9.6 sont lus tels quels et passent au nouveau format au premier envoi. Le service d'authentification et la console ERGI lisent les comptes dans le noyau, comme avant ; la console rebâtit l'hôpital complet (`console/morceaux.js`).

## Complément du 3 décembre 2026 : légal, Google et visiteurs

<!-- AJOUTE 03/12/2026 -->
- **Mentions légales** : nouvelle page `app/mentions-legales.html` (éditeur, RCCM, siège, directeur de la publication, hébergeurs, propriété intellectuelle OAPI, données personnelles loi n° 001/2011 / CNPDCP, droit OHADA). Lien « Mentions légales » dans tous les pieds de page.
- **Google** : description, image d'aperçu des liens partagés (`apercu.jpg`), icônes (`favicon-32.png`, `apple-touch-icon.png`, `icone-512.png`), `robots.txt` et `sitemap.xml`. Les photos ont un texte alternatif.
- **Visiteurs** : page d'erreur `404.html` aux couleurs de VIGIE (Nginx ne renvoie plus l'accueil pour une adresse inconnue) ; bouton « Se connecter » de l'accueil plus lisible.
- Test : `tests/t_legal.js`.

## Nouveautés de la 0.9.5 : version officielle (2 décembre 2026)

<!-- AJOUTE 0.9.5 -->
- **Fin de la démonstration.** Il n'y a plus d'hôpital de démonstration :
  - plus de comptes ni de données fictifs ;
  - plus de bouton de rechargement ;
  - le mot de passe « demo » n'ouvre plus rien.
  L'écran de connexion garde seulement le nom de l'hôpital, l'identifiant, le mot de passe, « Se connecter » et « Mot de passe oublié ? ».
- **Paiement.**
  - Plus aucune mention de démonstration.
  - L'hôpital est activé « après validation par ERGI SYSTEMS NUMERIC ».
  - En attendant, seul l'administrateur peut se connecter, avec un bandeau ; les autres comptes sont refusés par le serveur.
- **Mots de passe.**
  - Un mot de passe provisoire doit être changé dès la première connexion : 12 caractères au moins, lettres et chiffres, saisi deux fois.
  - « Changer mon mot de passe » est proposé à chaque compte.
  - « Mot de passe oublié ? » renvoie vers l'administrateur VIGIE de l'établissement.
  - Les mots de passe provisoires créés par l'administrateur ou par ERGI sont tous à changer.
  - Le journal ne contient jamais de mot de passe.
- **Droits par rôle.**
  - Chaque compte ne voit que ses pages. Une page absente du menu est refusée, même par un autre chemin.
  - Les pages en consultation seule affichent un bandeau ; leurs champs sont grisés et leurs boutons de modification masqués.
  - L'administrateur n'a plus Rapports, Paie ni Congés. Le directeur consulte tout sans rien modifier. La RH n'a plus Paramètres, Parcours ni Administration.
- **Borne.**
  - « Pointage par le responsable » remplace la simulation. Le pointage est marqué « pointé par [nom du compte] ».
  - Plus d'empreinte digitale.
  - Une borne peut couvrir plusieurs services, par exemple « Borne de l'administration ».
  - La RH pointe seulement les services administratifs.
  - Case « Dispensé de pointage » dans la fiche du directeur général, réservée à la RH.
- **Départs.**
  - Aucune fiche ni aucun compte avec un historique n'est supprimé.
  - La RH enregistre la date et le motif de sortie. Le compte est alors désactivé à cette date, et le badge refusé à la borne.
  - L'administrateur désactive un compte avec un motif et peut le réactiver.
  - Un filtre « Anciens comptes / personnel sorti » montre les comptes désactivés et les personnes sorties.
  - Seul un compte jamais utilisé peut être supprimé.
- **Messagerie.**
  - Séparateurs « Aujourd'hui », « Hier », le jour, ou la date complète.
  - Heure d'envoi à côté de chaque message.
  - Au survol, ou par appui long sur téléphone, la date et l'heure complètes et, pour l'expéditeur, qui a lu et quand.
- **Couleurs de présence.**
  - Orange « En retard » tant que les heures ne sont pas faites.
  - Puis vert « Présent » pendant le « délai avant passage en heures sup » (30 min, réglable dans Paramètres).
  - Puis jaune « Heures sup ».
  - Puis rouge « À relever ».
  - Les heures sup sont comptées depuis la fin des heures de l'équipe.
- **Code en couleurs** : commentaires en vert, sécurité en rouge, code en gris (voir « Lire le code en couleurs »).

## Nouveautés de la 0.9.4 (2 décembre 2026)

- **Heure réelle** : l'heure simulée (curseur et bouton « Maintenant ») est supprimée. VIGIE n'utilise que la date et l'heure de l'ordinateur ; le tableau de bord se met à jour chaque minute, et les pointages des jours précédents ne comptent plus pour aujourd'hui.
- **Service, fonction, poste et statut** : quatre informations distinctes dans la fiche du personnel. Service = lieu de travail ; fonction = métier ou spécialité ; poste = responsabilité hiérarchique ; statut = titulaire, contractuel, vacataire, interne, externe / stagiaire (« interne » et « externe » ne sont plus des fonctions). Exemple : Dr Paul MBA, service Cardiologie, fonction Cardiologue, poste Chef de service. Nouvelles listes : 55 services en 4 pôles, 75 fonctions, 7 postes. Les anciennes fiches sont converties automatiquement (« Infirmier·ère interne » → fonction Infirmier diplômé d'État, statut Interne).
- **Tout compte est rattaché à une personne connue de la RH** : chaque compte (DG, DRH et administrateur compris) est lié à une fiche du personnel. Pour créer un compte, l'administrateur choisit la personne dans le fichier du personnel ; il ne peut plus saisir un nom inconnu. Les comptes des hôpitaux existants reçoivent leur fiche automatiquement.
- **Création de l'hôpital** : comptes du DG, de la DRH, des chefs de service, des majors et de l'administrateur, chacun avec sa fiche (nom, service, fonction, poste). Case **« Parcours patient complet »** : cochée, VIGIE crée aussi les comptes de l'accueil, des admissions, du secrétariat médical, des consultations, du laboratoire, de l'imagerie, de la pharmacie et de l'hospitalisation.

## Fonctions

| Module | Ce qu'il fait |
|---|---|
| Personnel | Fiches, services, équipes, import Excel ou CSV, badges avec QR code signé |
| Pointage | Borne avec reconnaissance du visage (empreinte chiffrée, aucune photo conservée), puis QR code du badge |
| Présence | Tableau de bord en direct : présents, retards, heures sup, relèves, sous-effectifs par service |
| Absences et rapports RH | Registre pour la paie, retards, absents récurrents, exports CSV |
| Parcours patient | Accueil, admission, consultation, examens, hospitalisation, pharmacie, sortie ; temps d'attente avec alertes ; patients anonymes (nom effacé 24 h après la sortie) |
| Lits | Chaque service déclare ses lits, le major confirme ; libres en vert, occupés en rouge |
| Paie et congés | Bulletins calculés à partir des heures pointées (CNSS, CNAMGS, IRPP, TCS), avances, livre de paie, congés |
| Messagerie | Messages entre postes, avec priorité |
| Administration | Comptes et rôles, sauvegarde, synchronisation, journal des connexions |

## Mise en ligne

VIGIE tourne sur le **VPS d'ERGI** (Hostinger), en conteneurs Docker, **indépendante de MbIA** (son propre Caddy, ses propres réseaux, sa propre console) ; un frontal neutre aiguille les ports 80/443 entre les applications. Guide complet, étape par étape : **[DEPLOIEMENT.md](DEPLOIEMENT.md)**. Chaque envoi sur la branche `main` lance les tests puis le déploiement automatique (`.github/workflows/deploiement.yml`).

## Organisation du dépôt

```
app/                Application assemblée (publiée par le conteneur vigie-web) : index.html, models/, vendor/
                    + pages et fichiers publics écrits à la main (03/12/2026) : mentions-legales.html, 404.html, robots.txt, sitemap.xml, icônes, apercu.jpg
src/                Sources des modules et script d'assemblage de app/index.html (0.9.4 : patches_094.py, organisation.js ; 0.9.5 : patches_095.py, officiel.js ; 0.9.6 : patches_096.py, charge.js ; 0.9.7 : patches_097.py)
tests/              Tests automatiques (Playwright) : non-régression, parcours, paie, synchronisation, XSS, sécurité
console/            Console Admin ERGI et service d'authentification (voir console/README.md)
deploiement/        Images Docker (web, serveur), Caddyfile de VIGIE, script deployer.sh
docker-compose.yml  Les quatre conteneurs : vigie-caddy, vigie-web, vigie-auth, vigie-console
frontal/            Frontal neutre du serveur (HAProxy, ports 80/443) et son installation
.env.exemple        Modèle des réglages du serveur (le vrai .env reste sur le VPS, jamais dans Git)
firestore.rules     Règles de la base : chaque hôpital n'accède qu'à ses propres données
DEPLOIEMENT.md      Mise en ligne pas à pas
```

`app/` ne doit contenir **que** le logiciel : tout ce dossier est publié. Les documents internes (documentation technique, sauvegardes, exports) n'ont rien à faire dans ce dépôt. Aucun compte, aucune clé et aucune configuration propre à un serveur n'est écrite dans le code : tout vient du fichier `.env` du serveur.

## Lire le code en couleurs

<!-- AJOUTE 0.9.5 : lecture du code en couleurs -->
- **Commentaires en vert, sécurité en rouge, code en gris.**
- Page de lecture : `docs/code-vigie.html`. Elle s'ouvre dans n'importe quel navigateur, téléphone compris.
- Régénérer la page après une modification :

  ```bash
  python3 outils/code_en_couleurs.py
  ```

- Sont en rouge :
  - `src/secu.js`, `console/vigie-auth.js` et `firestore.rules`, en entier ;
  - ailleurs, les lignes qui parlent de mots de passe, de jetons, de blocages ou de droits, ou qui sont marquées « SÉCURITÉ ».
- Dans VS Code, `.vscode/settings.json` applique les mêmes couleurs. Le rouge demande l'extension recommandée « Highlight ».

## Architecture

- **Application web statique** : `app/index.html` contient l'interface et la logique (modules `VG` synchronisation et messagerie, `PP` parcours patient et lits, `RH` paie et congés, sécurité, `VIGIE_sync` fusion des modifications entre postes).
- **Configuration** : `config.js`, généré au déploiement à partir du fichier `.env` (projet Firebase, adresse du service d'authentification).
- **Données** : Firebase Cloud Firestore, **projet d'ERGI**. Chaque établissement a son document (depuis la 0.9.6 : un noyau et des morceaux, voir « Nouveautés de la 0.9.6 ») ; les ordinateurs d'un même hôpital partagent ses données. Depuis la 0.9.3, les modifications faites en même temps sur plusieurs postes sont **fusionnées** (transaction Firestore + fusion à trois voies) au lieu de s'écraser : plus de pointage perdu aux changements d'équipe (`tests/t_conflit.js`).
- **Authentification** : `console/vigie-auth.js` vérifie les mots de passe et remet un jeton Firebase par hôpital ; il est servi à la même adresse que VIGIE, sous `/auth`.
- **Bibliothèques locales** (`app/vendor/`, aucun chargement depuis un CDN) : face-api (reconnaissance faciale), jsQR, read-excel-file, SDK Firebase 10.14.1.
- **Hébergement** : VPS ERGI, conteneurs Docker sans droits root et en lecture seule ; HTTPS par le Caddy de VIGIE (certificats Let's Encrypt automatiques) ; aucun réseau partagé avec MbIA.

## Construire `app/index.html`

```bash
cd src
python3 build.py base-v0.5.html ../app/index.html
```

`base-v0.5.html` est la version 0.5 figée. Les modules s'y ajoutent sans modifier son code, à deux exceptions près : le chargement du SDK Firebase, qui passe en local, et les remplacements de la 0.9.4 (`src/patches_094.py` : heure réelle, listes des services et des fonctions, champs poste et statut), chacun vérifié et commenté (ancien texte → nouveau texte). Le module `src/organisation.js`, chargé en dernier, rattache les comptes au fichier du personnel et gère la case « Parcours patient complet ».

## Tests

```bash
npm i playwright && npx playwright install chromium
cd tests
node t_regression.js ../app      # pages de la 0.5, aucune erreur
node t_parcours.js  ../app       # parcours patient sur 9 navigateurs
node t_rh.js        ../app       # paie et congés, bulletin calculé à la main
node t_xss.js       ../app       # injection de code dans toutes les données
node t_secu.js      ../app       # mots de passe, blocage, fichiers, CSV, CSP
node t_ergi.js      ../app       # liaison avec la console ERGI : suspension, bandeaux, commandes, erreurs
node t_auth.js      ../app       # base verrouillée : règles Firestore + service d'authentification ERGI
node t_conflit.js   ../app       # plusieurs postes modifient en même temps : rien ne se perd (0.9.3)
node t_094.js       ../app       # heure réelle, service / fonction / poste / statut, comptes rattachés au personnel (0.9.4)
node t_095.js       ../app       # version officielle : paiement, mots de passe, droits, borne, départs, couleurs (0.9.5)
node t_legal.js     ../app       # légal, Google, page 404 (0.9.5, 03/12/2026)
node t_097.js       ../app       # reconnaissance faciale : un visage illisible ne bloque plus la borne (0.9.7)
node t_charge.js    ../app       # montée en charge : 3 000 agents, morceaux, archives, IndexedDB (0.9.6) ; VIGIE_N=5000 pour 5 000 agents
```

Firestore est imité dans les tests : aucune donnée réelle n'est utilisée.

## Sécurité

Voir [SECURITY.md](SECURITY.md) : mesures en place, points en cours et règles à respecter.

## Contact

ERGI SYSTEMS NUMERIC · Libreville, Gabon · service-client@ergisystems.com · www.ergisystems.com
