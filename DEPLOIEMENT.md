# Déployer VIGIE sur le VPS ERGI (Hostinger, Docker)

ERGI SYSTEMS NUMERIC · VIGIE 0.9.5

Ce guide met VIGIE en ligne sur **`https://vigie.ergisystems.com`**, sur le même VPS que MbIA, avec **deux applications totalement indépendantes** et des comptes qui appartiennent tous à ERGI. Chaque étape dit **où** la faire et **comment vérifier** qu'elle a réussi.

**Le serveur** : VPS Hostinger **KVM 2** (`srv1676221.hstgr.cloud`, Paris), adresse IP **72.62.235.72**, Docker déjà installé, MbIA déjà en service (3 conteneurs).

| Étape | Où | Durée | Fréquence |
|---|---|---|---|
| 1. Enregistrement DNS | hPanel Hostinger | 5 min | une fois |
| 2. Projet Firebase d'ERGI | console.firebase.google.com | 20 min | une fois |
| 3. Préparer le VPS | SSH sur le VPS | 15 min | une fois |
| 4. Déployer VIGIE | SSH sur le VPS | 5 min | une fois (ensuite automatique) |
| 5. Installer le frontal (aiguillage 80/443) | SSH sur le VPS | 5 min, coupure de quelques secondes pour MbIA | une fois |
| 6. Console Admin de VIGIE | SSH sur le VPS | 5 min | une fois |
| 7. Déploiement automatique depuis GitHub | GitHub + VPS | 15 min | une fois |
| Ensuite : chaque mise à jour de VIGIE | GitHub (push sur `main`) | automatique | à chaque version |

---

## Comment c'est organisé : deux applications indépendantes

```
                         Internet (ports 80 / 443 du VPS)
                                      │
                       ┌──────────────▼───────────────┐
                       │  FRONTAL  (frontal-haproxy)   │  /opt/frontal — n'appartient à aucune application
                       │  lit l'adresse demandée,      │  ne déchiffre rien, ne stocke rien
                       │  transmet sans déchiffrer     │
                       └───────┬───────────────┬───────┘
          réseau frontal-mbia  │               │  réseau frontal-vigie
                ┌──────────────▼──────┐   ┌────▼────────────────────────────┐
                │ MbIA                │   │ VIGIE                           │
                │  mbia-caddy-1 (HTTPS│   │  vigie-caddy (HTTPS, ses        │
                │   et certificats)   │   │   propres certificats)          │
                │  mbia-api-1         │   │  vigie-web    (le site)         │
                │  mbia-db-1          │   │  vigie-auth   (connexion)       │
                │  réseau mbia_default│   │  réseau vigie-prive             │
                │  sa propre admin    │   │  vigie-console (Console Admin   │
                └─────────────────────┘   │   de VIGIE, 127.0.0.1:8730,     │
                                          │   réseau vigie-console seul)    │
                                          └─────────────────────────────────┘
```

| | MbIA | VIGIE |
|---|---|---|
| Projet Docker | `mbia` (inchangé) | `vigie` (`/opt/vigie`) |
| HTTPS et certificats | son Caddy (`mbia-caddy-1`) | son Caddy (`vigie-caddy`) |
| Réseaux | `mbia_default` + `frontal-mbia` (Caddy seulement) | `vigie-prive`, `vigie-console` + `frontal-vigie` (Caddy seulement) |
| Données | ses volumes | `vigie-data`, `vigie-caddy-data` |
| Console d'administration | la sienne | Console Admin ERGI de VIGIE, `127.0.0.1:8730`, réseau à elle seule |
| Mise à jour | indépendante | indépendante (`deployer.sh` ne lit ni ne modifie rien de MbIA) |

**Pourquoi un frontal ?** Sur un même serveur, **un seul programme** peut recevoir les ports 80 et 443. Aujourd'hui c'est le Caddy de MbIA. Pour que les deux applications soient égales et indépendantes, ce rôle passe à un petit **frontal neutre** (HAProxy). Il regarde seulement l'adresse demandée et transmet la connexion **chiffrée telle quelle** au Caddy de l'application concernée. Chaque application garde son HTTPS, ses certificats et sa configuration.

**Ce qui a été vérifié** (sur une copie fidèle du serveur, avec un MbIA de test) :
- aucun conteneur de VIGIE ne peut joindre un conteneur de MbIA, ni par son nom ni par son adresse IP, et inversement ; le frontal ne voit que les deux Caddy ;
- VIGIE arrêtée → MbIA continue ; MbIA arrêtée ou entièrement recréée → VIGIE continue ; le frontal redémarre même si une application est arrêtée ;
- VIGIE reçoit l'adresse IP réelle des visiteurs (nécessaire au blocage anti-intrusion de la connexion) ;
- le retour arrière du frontal remet le `docker-compose.yml` de MbIA à l'identique, octet pour octet.

**Le seul changement fait dans MbIA** : dans son `docker-compose.yml`, les lignes `ports` de son Caddy sont mises en commentaire (les ports 80/443 passent au frontal) et son Caddy rejoint le réseau `frontal-mbia`. Chaque ligne retirée ou ajoutée est annotée dans le fichier (`# SUPPRIME (frontal)` / `# AJOUTE (frontal)`), une copie de l'original est gardée (`docker-compose.yml.avant-frontal`). Le Caddyfile, l'API et la base de MbIA ne sont pas touchés.

---

## Étape 1 · Enregistrement DNS (hPanel Hostinger)

hPanel → **Domaines** → `ergisystems.com` → **DNS / Serveurs de noms** → **Ajouter un enregistrement** :

| Type | Nom | Pointe vers | TTL |
|---|---|---|---|
| A | `vigie` | `72.62.235.72` | 3600 |

**Vérifier** (depuis n'importe quel ordinateur, après quelques minutes) :
```bash
nslookup vigie.ergisystems.com
```
→ doit afficher `72.62.235.72`.

---

## Étape 2 · Projet Firebase d'ERGI

Avec le **compte Google d'ERGI** (pas un compte personnel) sur **https://console.firebase.google.com** :

1. **Ajouter un projet** → nom : `vigie-ergi` → Google Analytics : *désactivé* → Créer.
2. **Formule Blaze** (en bas à gauche → *Mettre à niveau*). Indispensable en production : la formule gratuite coupe la base dès 50 000 lectures par jour, ce que quelques cliniques atteignent vite. Le coût réel de VIGIE est de quelques euros par mois. Ajoutez tout de suite une **alerte de budget** (par exemple 10 € par mois) : *Utilisation et facturation → Détails et paramètres → Budgets*.
3. **Firestore Database** → *Créer une base de données* → **mode production** → emplacement `europe-west1 (Belgique)` (proche du VPS de Paris) → Créer.
4. **Firestore → Règles** → remplacer tout le texte par le contenu du fichier **`firestore.rules`** de ce dépôt → **Publier**.
5. **Authentication** → *Commencer*. Ne cochez **aucun** fournisseur : VIGIE utilise des jetons émis par son propre serveur.
6. **⚙ Paramètres du projet → Général → Vos applications** → icône **Web `</>`** → nom `VIGIE` → *Enregistrer* (ne pas cocher Hosting). Gardez l'écran **« Configuration du SDK »** ouvert : ses 6 valeurs vont dans le fichier `.env` (étape 3).
7. **⚙ Paramètres du projet → Comptes de service** → **Générer une nouvelle clé privée** → un fichier `.json` est téléchargé. **Ne l'envoyez à personne** (ni e-mail, ni WhatsApp) : il donne un accès total à la base. Il sera copié directement sur le VPS à l'étape 3, puis supprimé du PC.
8. **⚙ Paramètres du projet → Utilisateurs et autorisations** → ajoutez une **deuxième personne d'ERGI comme Propriétaire**, pour ne jamais dépendre d'un seul compte.

---

## Étape 3 · Préparer le VPS (une fois)

Connexion (utilisateur `root` du VPS, mot de passe ou clé définis dans hPanel → VPS → *Mot de passe root*) :
```bash
ssh root@72.62.235.72
```

**3.1 · Outils et utilisateur de déploiement** (utilisé par GitHub à l'étape 7 ; root ne sert plus au quotidien) :
```bash
apt-get update && apt-get install -y rsync python3 curl
```
```bash
adduser --disabled-password --gecos "" deploy
```
```bash
echo 'deploy ALL=(root) NOPASSWD: /opt/vigie/deploiement/deployer.sh' > /etc/sudoers.d/vigie-deploy && chmod 440 /etc/sudoers.d/vigie-deploy
```

**3.2 · Le code** (la première fois, depuis GitHub, avec une clé en lecture seule) :
```bash
ssh-keygen -t ed25519 -f /root/.ssh/vigie_github -N "" -C "vps-vigie-lecture"
```
```bash
cat /root/.ssh/vigie_github.pub
```
→ GitHub : dépôt **Application_VIGIE → Settings → Deploy keys → Add deploy key**, collez la ligne, laissez **« Allow write access » décoché**.
```bash
GIT_SSH_COMMAND="ssh -i /root/.ssh/vigie_github -o StrictHostKeyChecking=accept-new" git clone git@github.com:Rickos312/Application_VIGIE.git /opt/vigie
```
```bash
chown -R deploy:deploy /opt/vigie
```

**3.3 · Les réglages (`.env`)** :
```bash
cd /opt/vigie && cp .env.exemple .env && nano .env
```
Remplissez `VIGIE_DOMAINE`, `EMAIL_HTTPS` et les 6 valeurs `FIREBASE_…` de l'écran « Configuration du SDK » (étape 2.6) :

| Console Firebase | `.env` |
|---|---|
| `apiKey` | `FIREBASE_API_KEY` |
| `authDomain` | `FIREBASE_AUTH_DOMAIN` |
| `projectId` | `FIREBASE_PROJECT_ID` |
| `storageBucket` | `FIREBASE_STORAGE_BUCKET` |
| `messagingSenderId` | `FIREBASE_MESSAGING_SENDER_ID` |
| `appId` | `FIREBASE_APP_ID` |

**3.4 · La clé de compte de service** :
```bash
mkdir -p /opt/vigie/secrets
```
puis, depuis **votre PC**, dans le dossier où le fichier a été téléchargé :
```bash
scp vigie-ergi-firebase-adminsdk-*.json root@72.62.235.72:/opt/vigie/secrets/cle-service-firebase.json
```
et **supprimez le fichier du PC**.

**Vérifier** :
```bash
cd /opt/vigie && sudo bash deploiement/deployer.sh --verifier
```
→ toutes les lignes doivent commencer par ✓.

---

## Étape 4 · Déployer VIGIE

```bash
cd /opt/vigie && sudo bash deploiement/deployer.sh
```

Le script :
1. vérifie Docker, `.env`, la clé Firebase et que le port local de la console (8730) est libre ;
2. crée le réseau `frontal-vigie` ;
3. construit les images, vérifie l'intégrité des fichiers (empreintes SHA-256), démarre `vigie-web`, `vigie-auth` et `vigie-console`, et attend qu'ils soient en bonne santé. Le Caddy de VIGIE (`vigie-caddy`, HTTPS) n'est démarré **qu'une fois le frontal en place** (étape 5) : sinon, Let's Encrypt frapperait chez MbIA, qui tient encore les ports 80/443, et la demande de certificat échouerait.

Il **ne touche pas à MbIA**. Tant que le frontal n'est pas installé (étape 5), VIGIE tourne mais n'est pas encore visible sur Internet : le script l'indique en rouge, c'est normal.

**Vérifier** : `docker compose ps` → 3 conteneurs `vigie-…` « Up » (le 4ᵉ, `vigie-caddy`, démarre à l'étape 5).

---

## Étape 5 · Installer le frontal (une fois)

C'est la seule étape qui concerne MbIA : son Caddy cède les ports 80/443 au frontal. **Prévoyez quelques secondes de coupure pour MbIA**, à une heure creuse.

```bash
sudo bash /opt/vigie/frontal/installer-frontal.sh
```

Le script :
1. copie le frontal dans `/opt/frontal` et crée `/opt/frontal/.env` (adresse de VIGIE ; **toutes les autres adresses restent à MbIA**) ; retrouve l'adresse de MbIA dans son Caddyfile, y compris écrite sous forme de variable (`{$DOMAIN}` → `mbia.ergisystems.fr`), pour la vérifier après la bascule ;
2. crée les réseaux `frontal-mbia` et `frontal-vigie` (un par application) ;
3. retrouve tout seul le `docker-compose.yml` de MbIA, en garde une copie (`…avant-frontal`), met en commentaire les lignes `ports` de son Caddy et lui ajoute le réseau `frontal-mbia`, avec une annotation sur chaque ligne ; fait valider le fichier par Docker avant de continuer ;
4. bascule : le Caddy de MbIA libère 80/443, le frontal les prend ;
5. vérifie que MbIA répond (**sinon, tout est remis comme avant automatiquement**), puis démarre le Caddy de VIGIE, qui obtient son certificat HTTPS (moins d'une minute), et vérifie que `https://vigie.ergisystems.com` répond.

**Vérifier** :
- ouvrez MbIA comme d'habitude : elle fonctionne ;
- ouvrez **https://vigie.ergisystems.com** : la page VIGIE s'affiche avec le cadenas HTTPS (si le certificat n'est pas encore là, le DNS de l'étape 1 n'est pas encore actif : attendez puis rechargez) ;
- `docker ps` : seul `frontal-haproxy` publie `0.0.0.0:80` et `0.0.0.0:443`.

**Revenir à la situation d'avant à tout moment** (MbIA reprend 80/443, son fichier est restauré à l'identique) :
```bash
sudo bash /opt/vigie/frontal/installer-frontal.sh --retour
```

**⚠ Hostinger Docker Manager** : MbIA apparaît dans hPanel → VPS → *Docker Manager*. Si vous modifiez ou redéployez MbIA depuis ce panneau, gardez les lignes `ports` de son Caddy **en commentaire** (elles le sont dans le fichier) : sinon le Caddy de MbIA ne pourra pas démarrer, les ports 80/443 étant au frontal. Le projet vide **`application-vigie`** créé dans ce panneau n'est pas utilisé (VIGIE est installée dans `/opt/vigie` par SSH et GitHub) : vous pouvez le supprimer pour éviter toute confusion (*Gérer → Supprimer*).

**Ajouter plus tard une nouvelle application** sur le serveur : elle aura son propre Caddy, sur un nouveau réseau `frontal-<nom>` ; on ajoute son adresse dans les fichiers du frontal (voir `frontal/haproxy.cfg`). MbIA et VIGIE ne sont pas concernées.

---

## Étape 6 · Console Admin de VIGIE

La console de VIGIE est **distincte** de l'administration de MbIA : son propre conteneur (`vigie-console`), son propre réseau (elle y est seule), son propre port local (`127.0.0.1:8730`), ses propres données (volume `vigie-data`), son propre mot de passe.

Première fois, choisir son mot de passe (16 caractères minimum, à garder dans le gestionnaire de mots de passe d'ERGI) :
```bash
cd /opt/vigie && docker compose exec -it console node vigie-console.js mot-de-passe
```
La console démarre toute seule dès que le mot de passe est enregistré.

Pour s'y connecter : voir **[console/README.md](console/README.md)** (tunnel SSH + jeton à usage unique). Si le port 8730 était un jour utilisé par autre chose, changez `VIGIE_CONSOLE_PORT` dans `.env` et relancez `deployer.sh`.

---

## Étape 7 · Déploiement automatique depuis GitHub

Une fois en place, chaque `push` sur la branche **`main`** :
1. lance les **tests automatiques** (si un test échoue, rien n'est déployé) ;
2. envoie le code sur le VPS (sans jamais toucher à `.env` ni à `secrets/`) ;
3. lance `deployer.sh`, qui ne met à jour **que VIGIE**.

Fichier : `.github/workflows/deploiement.yml`.

**7.1 · Clé SSH réservée à GitHub** (sur le VPS) :
```bash
ssh-keygen -t ed25519 -f /root/github-deploy -N "" -C "github-actions-vigie"
```
```bash
mkdir -p /home/deploy/.ssh && cat /root/github-deploy.pub >> /home/deploy/.ssh/authorized_keys && chown -R deploy:deploy /home/deploy/.ssh && chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys
```
```bash
cat /root/github-deploy
```
→ copiez **tout** le texte affiché (clé privée), il va dans GitHub. Puis :
```bash
ssh-keyscan -t ed25519 72.62.235.72
```
→ copiez la ligne affichée.

**7.2 · Secrets GitHub** : dépôt → **Settings → Secrets and variables → Actions → New repository secret** :

| Nom | Valeur |
|---|---|
| `VPS_HOTE` | `72.62.235.72` |
| `VPS_UTILISATEUR` | `deploy` |
| `VPS_CLE_SSH` | la clé privée (7.1) |
| `VPS_EMPREINTE` | la ligne `ssh-keyscan` (7.1) |

Puis supprimez la clé privée du VPS : `rm /root/github-deploy`.

**7.3 · Protection** : dépôt → **Settings → Environments → New environment** → `production` → cochez **Required reviewers** et ajoutez-vous. Chaque déploiement attendra votre validation d'un clic dans l'onglet *Actions*.

**Vérifier** : onglet **Actions** → *Deploiement VIGIE* → **Run workflow**. Les deux étapes (tests, déploiement) doivent passer au vert.

---

## Au quotidien

| Besoin | Commande (sur le VPS) |
|---|---|
| État de VIGIE | `cd /opt/vigie && docker compose ps` |
| Journaux de VIGIE | `cd /opt/vigie && docker compose logs -f` |
| Revenir à la version précédente de VIGIE | `cd /opt/vigie && sudo bash deploiement/deployer.sh --retour` |
| Redémarrer VIGIE (sans toucher à MbIA) | `cd /opt/vigie && docker compose restart` |
| Sauvegarde immédiate des données VIGIE | `cd /opt/vigie && docker compose exec console node vigie-console.js sauvegarde` |
| Certificats HTTPS de VIGIE | `cd /opt/vigie && docker compose logs caddy --tail 50` |
| État du frontal | `docker logs frontal-haproxy --tail 50` |
| Tout remettre comme avant le frontal | `sudo bash /opt/vigie/frontal/installer-frontal.sh --retour` |
| Mettre VIGIE à jour à la main (par exemple vers la 0.9.5) | `cd /opt/vigie && git pull && sudo bash deploiement/deployer.sh` |

**Mise à jour du code** : travaillez sur une branche, ouvrez une *pull request*, puis fusionnez dans `main` : le déploiement se fait seul (étape 7). Après une modification de `src/`, régénérez l'application et ses empreintes avant de pousser :
```bash
cd src && python3 build.py base-v0.5.html ../app/index.html && cd ../app && find . -type f ! -name EMPREINTES_SHA256.txt | LC_ALL=C sort | xargs sha256sum > EMPREINTES_SHA256.txt
```

**Le VPS** : l'offre KVM 2 (2 processeurs, 8 Go de mémoire, 100 Go de disque) est largement suffisante : VIGIE est limitée à 768 Mo de mémoire au total pour ses 4 conteneurs, le frontal à 128 Mo. Pensez au **renouvellement de l'offre avant le 16/12/2026** (renouvellement automatique actif dans hPanel) et passez les **sauvegardes Hostinger en quotidien** si l'offre le permet (en plus de la sauvegarde de nuit de la console VIGIE).

## Passage à la 0.9.8 (comptes en arborescence)

<!-- AJOUTE 0.9.8 -->
1. Sur le VPS, une fois la version fusionnée dans `main` (le déploiement automatique s'en charge) ou à la main :
   ```bash
   cd /opt/vigie && git pull && sed -i 's/^VIGIE_VERSION=.*/VIGIE_VERSION=0.9.8/' .env && sudo bash deploiement/deployer.sh
   ```
2. Sur chaque poste : rechargez la page (`Cmd + Maj + R` sur Mac, `Ctrl + Maj + R` sur Windows) ; le bas du menu doit afficher 0.9.8.
3. Rien à changer côté serveur : le service d'authentification accepte déjà les nouveaux rôles (lettres minuscules et `_`, 24 caractères au plus) et la validation de l'hôpital par ERGI est inchangée.
4. Hôpitaux existants : leurs comptes (chefs de service, secrétariat, accueil, admission compris) continuent de se connecter ; les nouveaux comptes se créent sur la page Comptes. L'abonnement d'un nouvel hôpital s'enregistre dans la console ERGI (plus de choix de formule dans VIGIE).
5. Étape 2 (dossier médical) <!-- AJOUTE 0.9.8 étape 2 --> : le dictaphone a besoin du micro. `deploiement/web/entetes-securite.conf` l'autorise désormais pour VIGIE seule (`microphone=(self)`) ; le fichier est repris par `deployer.sh` qui reconstruit l'image web. Vérification après déploiement :
   ```bash
   curl -sI https://<adresse de VIGIE>/ | grep -i permissions-policy
   ```
   doit afficher `microphone=(self)`. Le dictaphone ne fonctionne qu'en https (ou sur `localhost` pour l'environnement de test).
6. Sur chaque poste médecin : la première dictée demande l'autorisation du micro ; répondre « Autoriser ».

## Passage à la 0.9.7 (reconnaissance faciale)

<!-- AJOUTE 0.9.7 -->
1. Sur le VPS :
   ```bash
   cd /opt/vigie && git pull && sed -i 's/^VIGIE_VERSION=.*/VIGIE_VERSION=0.9.7/' .env && sudo bash deploiement/deployer.sh
   ```
2. Sur chaque borne : rechargez la page (`Cmd + Maj + R` sur Mac, `Ctrl + Maj + R` sur Windows) ; le bas du menu doit afficher 0.9.7.
3. Ouvrez le **journal** de l'hôpital : la ligne « Reconnaissance faciale : … à réenregistrer ici » donne les agents dont le visage doit être réenregistré **sur cette borne**.

## Passage à la 0.9.6 (montée en charge)

<!-- AJOUTE 0.9.6 -->
1. Sur le VPS, mettez la version à jour dans `.env`, puis déployez :
   ```bash
   cd /opt/vigie && git pull && sed -i 's/^VIGIE_VERSION=.*/VIGIE_VERSION=0.9.6/' .env && sudo bash deploiement/deployer.sh
   ```
2. Demandez aux utilisateurs de **recharger la page** (touche F5) ou utilisez « Recharger » dans la console ERGI pour chaque hôpital : un onglet resté ouvert sur l'ancienne version ne sait pas lire le nouveau format.
3. Rien d'autre à faire : chaque hôpital passe au nouveau format (noyau + morceaux) au premier enregistrement. Les règles Firestore ne changent pas (les morceaux `hopitaux/<id>--…` sont déjà couverts).

**Dimensionnement (essais du 3 décembre 2026)** :

| | Avant (0.9.5) | 0.9.6 |
|---|---|---|
| Agents par hôpital | ~300 à 500 en confort, refus au-delà d'environ 2 000 (1 Mo) | 5 000 essayés (22 contrôles réussis), sans limite fixe |
| Tableau de bord, 5 000 agents | 3,6 s (11 s avec une semaine de pointages) | 0,45 s |
| Téléchargement par ordinateur connecté | Tout l'hôpital toutes les 15 s | Rien tant que rien ne change ; seulement les morceaux modifiés |
| Utilisateurs de la plateforme (tous hôpitaux) | Chaque hôpital est indépendant | 5 000 utilisateurs et plus : Firestore s'adapte seul ; le VPS ne sert que les pages et les connexions |

Au-delà d'environ **10 000 agents dans un même hôpital**, ou sur des téléphones très anciens, il faudra une étape suivante : que chaque poste ne charge que son service (lecture par service côté serveur).

## À savoir après la mise en ligne (0.9.5)

<!-- AJOUTE 0.9.5 -->
- **Hôpitaux en attente de validation** : seul leur administrateur pourra se connecter tant que vous ne les aurez pas validés. Pour un hôpital qui doit continuer à fonctionner normalement, cliquez sur « Valider / réactiver » dans la console ERGI.
- **Nouveaux mots de passe** : les comptes recevront à leur prochaine connexion l'écran « Choisissez votre mot de passe » s'ils ont un mot de passe provisoire.
<!-- AJOUTE 03/12/2026 -->
- **Mentions légales** : elles sont à l'adresse https://vigie.ergisystems.com/mentions-legales.html. Si une information de la société change (siège, capital, représentant légal), modifiez `app/mentions-legales.html`, régénérez `app/EMPREINTES_SHA256.txt`, puis redéployez.
- **Google** : déclarez le site dans Google Search Console (https://search.google.com/search-console), puis envoyez le plan du site `https://vigie.ergisystems.com/sitemap.xml`. L'aperçu des liens partagés se vérifie avec l'outil de partage de Facebook ou en envoyant le lien dans WhatsApp.
- **Page 404** : une adresse inexistante affiche maintenant « Cette page n'existe pas » au lieu de l'accueil.

---

## Annexe A · Ce qui a changé par rapport à l'ancienne installation

| Avant | Maintenant |
|---|---|
| Site hébergé sur Cloudflare (compte personnel `tiphaniennonnang`) | Site sur le VPS ERGI, conteneur `vigie-web` |
| Base Firebase `vigie-7309b` (compte personnel) | Projet Firebase d'ERGI, configuré dans `.env` |
| Configuration Firebase écrite en dur à 3 endroits du code | Un seul fichier `config.js`, généré au déploiement |
| Service d'authentification sur `auth-vigie.ergisystems.com` + Nginx installé sur le serveur | Conteneur `vigie-auth`, publié par le Caddy de VIGIE sous `/auth` de la même adresse |
| Console installée à la main (systemd) | Conteneur `vigie-console`, sur un réseau à lui seul |
| Ports 80/443 tenus par le Caddy de MbIA | Frontal neutre ; MbIA et VIGIE ont chacune leur Caddy et leur réseau |
| Un poste pouvait effacer les modifications d'un autre (pointages perdus aux changements d'équipe) | Fusion des modifications de tous les postes (test `tests/t_conflit.js`) |
| Mise en ligne manuelle | Tests puis déploiement automatiques depuis GitHub |

Les hôpitaux inscrits dans l'ancienne base ne sont **pas** repris : on repart de zéro.

## Annexe B · Fichiers de l'installation

| Fichier | Rôle |
|---|---|
| `docker-compose.yml` | Les 4 conteneurs de VIGIE, leurs réseaux et volumes (commentés ligne par ligne) |
| `deploiement/caddy/Caddyfile` | HTTPS de VIGIE (son propre Caddy) |
| `deploiement/web/` | Image du site (Nginx sans root, en-têtes de sécurité) |
| `deploiement/serveur/` | Image du serveur ERGI (authentification + console) |
| `deploiement/deployer.sh` | Installation / mise à jour / retour arrière de VIGIE |
| `frontal/` | Le frontal neutre (HAProxy) et son installation (`installer-frontal.sh`) |
| `.env.exemple`, `frontal/.env.exemple` | Modèles de réglages (les vrais `.env` restent sur le VPS) |
