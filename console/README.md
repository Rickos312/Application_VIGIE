# Console Admin ERGI VIGIE et service d'authentification

Back-office d'ERGI SYSTEMS NUMERIC pour gérer à distance tous les hôpitaux clients de VIGIE :

- **Hôpitaux** : liste, statut, validation, mise en attente, suspension.
- **Comptes** : activer, désactiver, nouveau mot de passe provisoire, débloquer après trop d'échecs.
- **Paiements et abonnements** : valider un paiement, offrir ou prolonger une formule, historique.
- **Dimensionnement** : effectif par service, sous-effectifs, comptes, lits, visages, badges, évolution mois par mois.
- **Relancer un service** : messagerie et resynchronisation des postes, nouvelle clé des QR codes, réenregistrement Face ID.
- **Logs et bugs** : erreurs techniques remontées par les postes, journal d'activité de chaque hôpital.
- **Sauvegardes** : copie de tous les hôpitaux chaque nuit à 2 h (heure de Libreville), 30 jours gardés, restauration.
- **Journal de la console** : chaque action d'ERGI est tracée.

## Installation

Tout s'installe avec Docker, en même temps que le site : voir **[DEPLOIEMENT.md](../DEPLOIEMENT.md)** à la racine du dépôt.
Les deux programmes de ce dossier tournent dans la même image (`vigie-serveur`), en deux conteneurs :

| Conteneur | Programme | Accès |
|---|---|---|
| `vigie-auth` | `vigie-auth.js` | Public, en HTTPS : `https://ADRESSE-DE-VIGIE/auth/…` (publié par le Caddy de VIGIE) |
| `vigie-console` | `vigie-console.js serveur` | **Uniquement** `127.0.0.1:8730` sur le serveur, par tunnel SSH |

Leurs données (`config.json`, mot de passe de la console, jetons, journaux, sauvegardes) sont dans le volume Docker **`vigie-data`** (monté sur `/data`). La clé du compte de service Firebase est lue en lecture seule dans `secrets/cle-service-firebase.json` sur le serveur.

## Sécurité d'accès à la console

- La console n'est **jamais** visible depuis Internet : elle n'est publiée que sur `127.0.0.1:8730` du serveur.
- On y accède par un **tunnel SSH**, puis avec une **double authentification** :
  1. un **jeton à usage unique** généré en ligne de commande sur le serveur (valable 10 minutes) ;
  2. le **mot de passe de la console** (16 caractères minimum, stocké en scrypt).
- Session de 30 minutes d'inactivité (8 h au plus), cookie HttpOnly SameSite=Strict, protection anti-CSRF, contrôle de l'origine, CSP stricte, journal d'audit.

## Commandes (sur le VPS, dans `/opt/vigie`)

```bash
# première fois : choisir le mot de passe de la console (16 caractères minimum)
docker compose exec -it console node vigie-console.js mot-de-passe

# à chaque connexion : jeton à usage unique (10 minutes)
docker compose exec console node vigie-console.js jeton

# sauvegarde immédiate de tous les hôpitaux
docker compose exec console node vigie-console.js sauvegarde
```

Depuis le PC d'ERGI, ouvrir le tunnel puis **http://127.0.0.1:8730** :

```bash
ssh -L 8730:127.0.0.1:8730 utilisateur@IP_DU_VPS
```

## Service d'authentification (`vigie-auth.js`)

C'est le **seul** point d'entrée public vers la base :

- il vérifie le mot de passe d'un compte VIGIE et remet un jeton Firebase valable pour l'hôpital de ce compte seulement ;
- il inscrit les nouveaux hôpitaux (preuve de travail anti-robot, 3 par heure et par IP, statut « en attente ») ;
- blocage par compte (5 échecs) et par adresse IP (30 échecs en 15 min), débloquable depuis la console ;
- journal : `auth.log` dans le volume `vigie-data` (`docker compose exec auth tail -f /data/auth.log`).

Réglages par variables d'environnement (fixés dans `docker-compose.yml`) :

| Variable | Rôle |
|---|---|
| `VIGIE_ORIGINES` | adresse(s) de VIGIE autorisées à appeler le service |
| `VIGIE_DERRIERE_PROXY` | lire l'adresse IP réelle transmise par Caddy |
| `VIGIE_CLE_SERVICE` | chemin de la clé du compte de service Firebase |
| `VIGIE_AUTH_HOTE`, `VIGIE_CONSOLE_HOTE` | adresse d'écoute (`0.0.0.0` dans les conteneurs) |

## Clé du compte de service Firebase

Projet Firebase d'**ERGI** → ⚙ Paramètres du projet → Comptes de service → **Générer une nouvelle clé privée**.

- Le fichier JSON donne un accès total à la base : il ne va **jamais** dans Git, ni par e-mail, ni sur WhatsApp. On le copie directement sur le serveur par `scp`, puis on le supprime du PC.
- `secrets/` et `.env` sont exclus de Git (`.gitignore`).

## Tester sans la vraie base

```bash
VIGIE_CONSOLE_DATA=/tmp/vc node vigie-console.js mot-de-passe
# dans /tmp/vc/config.json, ajouter "simulation": true et placer une base de test dans /tmp/vc/simulation.json
VIGIE_CONSOLE_DATA=/tmp/vc node vigie-console.js jeton
VIGIE_CONSOLE_DATA=/tmp/vc node vigie-console.js serveur
```
