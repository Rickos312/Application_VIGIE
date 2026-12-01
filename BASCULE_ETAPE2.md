# Étape 2 : verrouillage de la base VIGIE — procédure de bascule

**Date limite : avant le 24 décembre 2026.** Ce jour-là, les règles « mode test » de Firestore expirent et la base refuse **toutes** les connexions : VIGIE ne pourrait plus synchroniser. La bascule ci-dessous doit donc être finie avant.

## Ce qui change

| Avant (0.9.1) | Après (0.9.2 + règles) |
|---|---|
| N'importe qui connaissant le nom d'un hôpital peut lire ses données dans la base (mots de passe hachés compris). | Le mot de passe est vérifié **par le serveur ERGI** ; le poste reçoit un jeton valable pour **son** hôpital seulement. |
| Changer l'identifiant d'un hôpital dans une requête donne accès à un autre hôpital. | Refusé par les règles Firestore. |
| La clé web Firebase suffit pour écrire n'importe où. | Sans jeton : tout est refusé. |
| Un script peut créer des hôpitaux en masse. | Inscription par le serveur : preuve de travail anti-robot, 3 par heure et par connexion, données vérifiées, création « en attente » de validation ERGI. |
| Un hôpital pourrait modifier son propre abonnement. | Statut, abonnement et paiements (`ergi_hopitaux`) : lecture seule pour l'hôpital, modifiables seulement depuis la console ERGI. |
| Blocage après 5 échecs seulement sur le poste. | Blocage aussi **sur le serveur** (par compte et par adresse IP), débloquable depuis la console. |

Aucun mot de passe n'est à migrer : le serveur vérifie les mots de passe existants (anciens et nouveaux formats).

## Qui fait quoi, dans l'ordre

### 1. Tiphanie (propriétaire du projet Firebase `vigie-7309b`), dans la console Firebase

1. **Authentication** → *Commencer* (activer le service ; aucun fournisseur à cocher : VIGIE utilise des jetons personnalisés).
2. **Paramètres du projet → Comptes de service → Générer une nouvelle clé privée.** Ne jamais l'envoyer par e-mail ni WhatsApp : la copier directement sur le serveur (voir `console/README.md`) puis la supprimer du PC.
3. **Paramètres du projet → Utilisateurs et autorisations** : ajouter Eric comme *Propriétaire*, pour qu'ERGI ne dépende pas d'un seul compte.

### 2. ERGI, sur le serveur (VPS)

1. Créer l'entrée DNS **`auth-vigie.ergisystems.com`** vers l'adresse IP du VPS.
2. Installer la console et le service d'authentification (`console/README.md`), puis :
   ```bash
   # adresse(s) publique(s) de VIGIE autorisées à appeler le service
   sudo -u vigie nano /opt/vigie-console/data/config.json
   #  "originesVigie": ["https://ADRESSE-DE-VIGIE"], "derriereProxy": true
   sudo cp /opt/vigie-console/deploiement/vigie-auth.service /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now vigie-auth
   sudo cp /opt/vigie-console/deploiement/nginx-auth-vigie.conf /etc/nginx/sites-available/auth-vigie.conf
   sudo ln -s /etc/nginx/sites-available/auth-vigie.conf /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx          # nginx -t doit dire « ok » avant le reload
   sudo certbot --nginx -d auth-vigie.ergisystems.com
   curl https://auth-vigie.ergisystems.com/sante        # → {"ok":true,"mode":"firestore"}
   ```

### 3. Mettre en ligne VIGIE 0.9.2

Déployer le dossier `app/` (Cloudflare). La 0.9.2 fonctionne **avec ou sans** les nouvelles règles : on peut la publier tout de suite.

### 4. Attendre que chaque hôpital se soit reconnecté une fois

Chaque poste doit se connecter au moins une fois en 0.9.2 (déconnexion puis connexion) pour recevoir son jeton. Le journal `/opt/vigie-console/data/auth.log` montre les connexions par hôpital. Un poste resté connecté sans jeton affiche : « Synchronisation en ligne en pause : déconnectez-vous puis reconnectez-vous ».

### 5. Publier les règles

1. Console Firebase → **Firestore → Règles** : coller le contenu de `firestore.rules`.
2. **Tester dans le « Rules Playground »** avant de publier :
   - lecture `hopitaux/un-hopital`, *non authentifié* → **refusé** ;
   - lecture `hopitaux/un-hopital`, authentifié avec le jeton personnalisé `{"hop":"un-hopital"}` → **autorisé** ;
   - lecture `hopitaux/autre-hopital` avec le même jeton → **refusé** ;
   - écriture `ergi_hopitaux/un-hopital` avec le même jeton → **refusé**.
3. **Publier.** Retour arrière possible en une minute (onglet Règles → historique).

### 6. Ensuite (renforcement)

- **Restreindre la clé web** (Google Cloud → API et services → Identifiants) aux adresses de VIGIE (*Référents HTTP*) et aux API Firestore, Identity Toolkit et Token Service.
- **App Check** (reCAPTCHA) : à ajouter dans une prochaine version ; il demande une modification de l'application et un compte reCAPTCHA.
- **Paie séparée** : aujourd'hui la paie est dans le même document que le reste de l'hôpital ; tout compte de l'hôpital peut donc techniquement la lire (l'écran, lui, la réserve à la RH et à la direction). La séparer dans un document lisible seulement par les rôles `drh`, `dg` et `admin` est prévu (le jeton porte déjà le rôle).

## Tests

`tests/t_auth.js` applique les mêmes règles que `firestore.rules` et lance le vrai service d'authentification : inscription, connexion d'un autre poste, mauvais mot de passe, blocage, changement d'identifiant, préfixe trompeur, écriture de son propre abonnement, hôpital suspendu, inscriptions par script, autre site.
