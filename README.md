# VIGIE

**Veille Intelligente de Gestion des Intervenants et des Équipes** : logiciel web de gestion hospitalière édité par **ERGI SYSTEMS NUMERIC** (Libreville, Gabon).

VIGIE montre en temps réel ce qui se passe dans un établissement de santé : qui travaille, où sont les patients, quels lits sont libres. Il calcule aussi la paie. Il s'utilise dans un navigateur, sur ordinateur, tablette ou téléphone.

> Version **0.9.4** (2 décembre 2026). Dépôt privé, propriété d'ERGI SYSTEMS NUMERIC. Toute diffusion doit être autorisée par la direction.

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
src/                Sources des modules et script d'assemblage de app/index.html (0.9.4 : patches_094.py, organisation.js)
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
- **Données** : Firebase Cloud Firestore, **projet d'ERGI**. Chaque établissement a son document ; les ordinateurs d'un même hôpital partagent ses données. Depuis la 0.9.3, les modifications faites en même temps sur plusieurs postes sont **fusionnées** (transaction Firestore + fusion à trois voies) au lieu de s'écraser : plus de pointage perdu aux changements d'équipe (`tests/t_conflit.js`).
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
```

Firestore est imité dans les tests : aucune donnée réelle n'est utilisée.

## Sécurité

Voir [SECURITY.md](SECURITY.md) : mesures en place, points en cours et règles à respecter.

## Contact

ERGI SYSTEMS NUMERIC · Libreville, Gabon · service-client@ergisystems.com · www.ergisystems.com
