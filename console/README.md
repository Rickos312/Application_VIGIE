# Console Admin ERGI VIGIE

Back-office d'ERGI SYSTEMS NUMERIC pour gérer à distance tous les hôpitaux clients de VIGIE :

- **Hôpitaux** : liste, statut, validation, mise en attente, suspension.
- **Comptes** : activer, désactiver, nouveau mot de passe provisoire, débloquer après trop d'échecs.
- **Paiements et abonnements** : valider un paiement, offrir ou prolonger une formule, historique.
- **Dimensionnement** : effectif par service, sous-effectifs, comptes, lits, visages, badges, évolution mois par mois.
- **Relancer un service** : messagerie et resynchronisation des postes, nouvelle clé des QR codes, réenregistrement Face ID.
- **Logs et bugs** : erreurs techniques remontées par les postes, journal d'activité de chaque hôpital.
- **Sauvegardes** : copie de tous les hôpitaux chaque nuit à 2 h (heure de Libreville), 30 jours gardés, restauration.
- **Journal de la console** : chaque action d'ERGI est tracée.

## Sécurité d'accès

- La console écoute **uniquement sur 127.0.0.1:8730** : elle n'est pas visible depuis Internet.
- On y accède par un **tunnel SSH**, puis avec une **double authentification** :
  1. un **jeton à usage unique** généré en ligne de commande sur le serveur (valable 10 minutes) ;
  2. le **mot de passe de la console** (16 caractères minimum, stocké en scrypt).
- Session de 30 minutes d'inactivité (8 h au plus), cookie HttpOnly SameSite=Strict, protection anti-CSRF, contrôle de l'origine, CSP stricte, journal d'audit.

## Installation sur le VPS (à côté de MbIA, sans le perturber)

La console a son propre utilisateur (`vigie`), son propre dossier (`/opt/vigie-console`) et son propre port (8730, en local seulement). Elle ne touche ni à Nginx, ni au pare-feu, ni aux fichiers de MbIA.

```bash
# 1. Vérifier que le port 8730 est libre (aucune ligne ne doit s'afficher)
sudo ss -ltnp | grep 8730

# 2. Utilisateur et dossier dédiés
sudo useradd --system --create-home --home-dir /opt/vigie-console --shell /usr/sbin/nologin vigie
sudo cp -r console/* /opt/vigie-console/
sudo mkdir -p /opt/vigie-console/data && sudo chmod 700 /opt/vigie-console/data
sudo chown -R vigie:vigie /opt/vigie-console

# 3. Dépendance (firebase-admin)
cd /opt/vigie-console && sudo -u vigie npm install --omit=dev

# 4. Clé du compte de service Firebase (voir plus bas), copiée par scp puis :
sudo mv ~/vigie-cle-service.json /opt/vigie-console/data/cle-service.json
sudo chown vigie:vigie /opt/vigie-console/data/cle-service.json && sudo chmod 600 /opt/vigie-console/data/cle-service.json
echo '{"cleServiceFirebase":"/opt/vigie-console/data/cle-service.json"}' | sudo -u vigie tee /opt/vigie-console/data/config.json

# 5. Mot de passe de la console (16 caractères minimum)
sudo -u vigie node /opt/vigie-console/vigie-console.js mot-de-passe

# 6. Service
sudo cp /opt/vigie-console/deploiement/vigie-console.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now vigie-console
sudo systemctl status vigie-console
```

## Service d'authentification VIGIE (étape 2)

`vigie-auth.js` tourne à côté de la console, avec le même utilisateur et le même dossier `data/`, mais sur un autre port (127.0.0.1:8740). C'est le **seul** élément public : Nginx le publie en HTTPS sur `auth-vigie.ergisystems.com` (`deploiement/nginx-auth-vigie.conf`, nouveau fichier qui ne modifie pas la configuration de MbIA).

- Il vérifie le mot de passe d'un compte VIGIE et remet un jeton Firebase valable pour l'hôpital de ce compte seulement.
- Il inscrit les nouveaux hôpitaux (preuve de travail anti-robot, 3 par heure et par IP, statut « en attente »).
- Il bloque après 5 échecs par compte et 30 par IP ; le bouton « Débloquer » de la console lève aussi ce blocage.
- Journal : `data/auth.log`.

Installation et ordre de bascule : voir `BASCULE_ETAPE2.md` à la racine du dépôt.

## Se connecter

Depuis le PC d'ERGI :

```bash
ssh -L 8730:127.0.0.1:8730 utilisateur@IP_DU_VPS
```

Dans cette session SSH, générer un jeton :

```bash
sudo -u vigie node /opt/vigie-console/vigie-console.js jeton
```

Puis ouvrir **http://127.0.0.1:8730** sur le PC, coller le jeton et saisir le mot de passe de la console.

## Clé du compte de service Firebase

À faire par la personne propriétaire du projet Firebase `vigie-7309b` (Tiphanie) :
Console Firebase → ⚙ Paramètres du projet → Comptes de service → **Générer une nouvelle clé privée**.

- Le fichier JSON donne un accès total à la base : il ne va **jamais** dans Git, ni par e-mail, ni sur WhatsApp. On le copie directement sur le serveur par `scp`, puis on le supprime du PC.
- Le dossier `data/` (clé, mot de passe, jetons, sauvegardes, journal) est exclu de Git.

## Tester sans la vraie base

```bash
VIGIE_CONSOLE_DATA=/tmp/vc node vigie-console.js mot-de-passe
# dans /tmp/vc/config.json, ajouter "simulation": true et placer une base de test dans /tmp/vc/simulation.json
VIGIE_CONSOLE_DATA=/tmp/vc node vigie-console.js jeton
VIGIE_CONSOLE_DATA=/tmp/vc node vigie-console.js serveur
```
