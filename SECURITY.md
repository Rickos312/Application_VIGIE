# Sécurité de VIGIE

Audit du 1er décembre 2026, versions 0.9.1 et 0.9.2.

## En place

| Domaine | Mesure |
|---|---|
| Mots de passe | PBKDF2-HMAC-SHA256, 310 000 tours, sel aléatoire de 16 octets. Les anciens hachages SHA-256 sont convertis à la connexion. Jamais stockés en clair. |
| Mots de passe choisis | 12 caractères au moins, lettres et chiffres, mots trop simples refusés. |
| Mots de passe provisoires | 12 caractères tirés au hasard (générateur cryptographique, sans biais), affichés une seule fois. |
| Essais de connexion | Blocage après 5 échecs : 30 s, puis le double à chaque échec, jusqu'à 15 min. Échecs notés dans le journal. |
| Compte « demo » | N'ouvre plus aucun compte dans un véritable établissement. |
| Injection de code (XSS) | Échappement systématique. Test automatique sur 44 pages et tous les rôles : aucune exécution. |
| Fichiers envoyés | Logo : PNG, JPEG ou WebP seulement, vrai contenu vérifié, 2 Mo maximum, image redessinée (tout contenu caché disparaît). Import du personnel : CSV ou .xlsx, 5 Mo maximum. |
| Exports CSV | Les cellules commençant par = + - @ sont neutralisées (formules Excel piégées). |
| Scripts tiers | Tous servis depuis `app/vendor/`, aucun CDN. |
| Politique de contenu (CSP) | Scripts, connexions et cadres limités aux origines nécessaires ; `object-src 'none'`, `base-uri 'none'`. |
| En-têtes HTTP | `deploiement/web/entetes-securite.conf` : anti-intégration dans un cadre, `nosniff`, HSTS, caméra et géolocalisation limitées au site. |
| Biométrie | Empreinte du visage chiffrée AES-256-GCM avec une clé non exportable, sur l'ordinateur de pointage. Aucune photo conservée. |
| Badges | QR codes signés HMAC-SHA256. |
| Patients | Anonymes : nom effacé 24 h après la sortie, aucune donnée médicale. |
| Accès à la base (0.9.2) | Mot de passe vérifié par le service d'authentification ERGI, qui remet un jeton valable pour un seul hôpital. Règles Firestore (`firestore.rules`) : chaque hôpital n'accède qu'à ses documents ; changer l'identifiant dans une requête est refusé. Publiées à la création du projet Firebase d'ERGI (`DEPLOIEMENT.md`, étape 2). |
| Essais de connexion côté serveur | 5 échecs par compte (30 s doublé jusqu'à 15 min) et 30 par adresse IP  ; levée du blocage depuis la console ERGI. |
| Inscription | Par le serveur seulement : preuve de travail anti-robot, 3 par heure et par connexion, comptes vérifiés (mots de passe hachés obligatoires), impossible d'écraser un hôpital existant, statut « en attente » jusqu'à validation par ERGI. |
| Abonnements et paiements | Statut, abonnement et paiements dans `ergi_hopitaux` : lecture seule pour l'hôpital, modifiables uniquement depuis la console ERGI. |
| Console ERGI | Fermée à Internet (127.0.0.1 du serveur), seule sur son réseau Docker, tunnel SSH, jeton à usage unique + mot de passe, session courte, anti-CSRF, journal d'audit. |
| Conteneurs (0.9.3) | Sans droits root, système de fichiers en lecture seule, aucun privilège Linux, mémoire limitée ; réseaux propres à VIGIE, aucun réseau partagé avec MbIA ; seul son Caddy est relié au frontal, qui ne voit que les Caddy des applications. |
| Synchronisation (0.9.3) | Envoi par transaction Firestore avec fusion des modifications des autres postes : plus d'écrasement entre postes (`tests/t_conflit.js`). |
| Comptes (0.9.3) | Firebase, hébergement, dépôt et serveur appartiennent à ERGI ; aucune configuration ni compte personnel dans le code. |
| Comptes (0.9.4) | Chaque compte de connexion est rattaché à une fiche du personnel connue de la RH : l'administrateur ne peut pas créer de compte sans fiche : l'administrateur saisit la personne de chaque compte et sa fiche est créée en même temps que le compte (14/12/2026) ; si une fiche du même prénom et du même nom existe déjà, le compte y est rattaché (pas de doublon). |
| Version officielle (0.9.5) | Plus de démonstration : un compte sans mot de passe ne se connecte jamais. Hôpital en attente de validation ERGI : jeton du serveur pour l'administrateur seulement. Mot de passe provisoire à changer dès la connexion (12 caractères, lettres et chiffres, saisi deux fois), jamais écrit dans le journal ; l'administrateur ne connaît jamais le mot de passe final. Droits par rôle : page hors menu refusée, consultation seule (champs grisés, modifications refusées). Badge d'une personne sortie refusé. Limite : les droits sont appliqués par l'application ; le document de l'hôpital reste modifiable par tout compte de l'hôpital. Le contrôle côté serveur est à prévoir. |
| Montée en charge (0.9.6) | Plus de limite de 1 Mo par hôpital (morceaux) ni de pointages coupés à 200 ; anciens pointages archivés en ligne ; plus d'échec silencieux de l'enregistrement local (IndexedDB) ; vérification des mots de passe asynchrone (le service d'authentification n'est plus bloqué pendant un calcul). Essai à 5 000 agents (`tests/t_charge.js`). |
| Reconnaissance faciale (0.9.7) | Les visages restent chiffrés avec une clé non exportable propre à chaque navigateur (aucune clé partagée n'a été ajoutée). Un visage illisible sur une borne est ignoré au lieu de bloquer les autres, et signalé dans le journal pour être réenregistré sur place. |
| Comptes en arborescence (0.9.8) | Seul l'administrateur crée les comptes (page Comptes refusée aux autres rôles, même sans passer par le menu), toujours rattachés à une fiche du personnel (existante, ou créée avec le compte). Les nouveaux rôles (DAF, Contrôle hygiène qualité, ambulancier, brancardier, autres) n'ont que la connexion et la messagerie ; enrôlement, caisse et infirmier ont en plus le parcours patient. Les mots de passe provisoires s'affichent une seule fois et ne sont jamais écrits dans le journal. |
| Dossier patient et caisse (0.9.8) | Le nom du patient est affiché aux services qui le prennent en charge (choix du 14/12/2026, pour éviter les confusions), jamais à la direction ; date de naissance et n° CNAMGS seulement à l'enrôlement, à la caisse et au médecin du patient. L'annulation d'un paiement est demandée par la caisse avec un motif et validée par le DAF seul ; tout est écrit dans le journal. |
| Dossier médical (0.9.8 étape 2) | Contenu médical montré selon le rôle et la salle du patient : médecin du patient ou de sa salle (tout), infirmier de sa salle (paramètres, allergies, ordonnance), laboratoire et imagerie (leurs examens), pharmacie (ordonnance, allergies) ; jamais l'administration, la caisse ni l'enrôlement. Chaque ouverture du dossier médical est tracée (100 dernières par patient). Dictées : enregistrées dans VIGIE, aucun service de transcription extérieur. Pièces jointes : PDF ou images, 2 Mo au plus, type contrôlé. Le micro n'est autorisé qu'à la page VIGIE elle-même (`Permissions-Policy : microphone=(self)`). |
| Transport des patients (0.9.8, 14/12/2026) | Ambulancier et brancardier : ne déplacent que le patient qu'ils ont pris en charge en scannant son bracelet (un seul agent par patient), voient son nom seulement pendant le transport, jamais la facture ni le dossier médical ; sortie refusée tant qu'il reste à payer ; les examens emmenés au laboratoire sont ceux déjà payés à la caisse. Un champ retiré d'un patient est mis à vide (pas supprimé) : l'écriture en ligne fusionne les champs et un champ supprimé revenait (corrigé aussi pour les examens en attente de la caisse). |
| Tickets d'intervention (0.9.8, 14/12/2026) | Chacun voit ses demandes et celles de son service ; un technicien voit la file de son métier ; le DT et l'administrateur voient tout et attribuent (seulement à un compte du Contrôle hygiène qualité) ; le DG lit sans modifier. Seul l'intervenant attribué démarre, met en pause et termine ; seul le demandeur ou son service clôt ou rouvre (motif obligatoire). Textes échappés (test d'injection). |
| Rendez-vous (0.9.8, §3.1) | Pris par l'enrôlement, la secrétaire médicale et le médecin (dans son seul planning) ; arrivée enregistrée par l'enrôlement seulement, le jour même ; DG et administrateur voient des chiffres, jamais le nom des patients. |
| Suivi des traitements, historique (0.9.8, §3.2) | Prises notées par les soignants de la salle du patient (infirmier, hospitalisation) ; historique complet réservé au médecin du patient ; chaque ouverture tracée dans le dossier (`d.acces`) ; textes échappés. |
| Assurances (0.9.8, §3.3) | Organisme choisi par la caisse seulement ; taux réglés par l'administrateur (0 à 100 %) ; une ligne payée ne change plus ; la part de l'assurance suit l'annulation validée par le DAF. |
| Rapports d'activité (0.9.8, §3.4) | Chiffres agrégés sans nom de patient ; DG, administrateur, DAF : tout l'hôpital ; chef de service et major : leur service sans les recettes ; page refusée aux autres rôles même sans passer par le menu ; export CSV protégé contre les formules Excel. |
| Secrets dans Git | `.gitignore` (.env, clés, sauvegardes, documents internes) et contrôle automatique Gitleaks à chaque envoi. |

## Reste à faire

| Point | Risque | Correction prévue |
|---|---|---|
| Paie dans le même document que le reste de l'hôpital | Un compte de l'hôpital averti peut lire la paie hors de l'écran prévu | Document séparé, lisible par `drh`, `dg` et `admin` seulement (le jeton porte déjà le rôle) |
| Dossiers patients (identité, consultation, ordonnances) et fichiers médicaux rangés avec les données de l'hôpital (0.9.8) | Le tri par rôle est fait dans le navigateur : un compte de l'hôpital techniquement averti peut lire les dossiers médicaux hors de l'écran prévu | Avant la mise en service avec de vrais patients : dossiers dans des documents séparés, lisibles seulement par les rôles soignants (règles Firestore par rôle, le jeton porte déjà le rôle), et déclaration à la CNPDCP |
| Droits vérifiés dans le navigateur à l'intérieur d'un hôpital | Un utilisateur averti peut contourner son rôle sur son poste | Règles par rôle, document par document |
| Clé de signature des QR codes rangée avec les données de l'hôpital | Un compte de l'hôpital pourrait fabriquer de faux badges | Document à accès restreint ; renouvelable depuis la console |
| Clé API web Firebase | Non secrète par conception, utilisable depuis un autre site | Restriction aux adresses de VIGIE (console Google Cloud → Identifiants) ; App Check (reCAPTCHA) |
<!-- SUPPRIME 0.9.6 : ligne « Taille d'un hôpital limitée à 1 Mo dans Firestore » (corrigé, voir « En place ») -->

## Règles

- Ne jamais versionner de `.env`, de clé de compte de service Firebase, de sauvegarde d'hôpital ni de document interne.
- La console d'administration ERGI tourne sur le serveur ERGI, fermée à Internet ; on y accède par tunnel SSH, jeton à usage unique et mot de passe.
- Signaler toute faille à la direction d'ERGI SYSTEMS NUMERIC, sans la publier.
- Avant un envoi important, on peut aussi lancer le contrôle des secrets à la main : `gitleaks detect -c .gitleaks.toml` (doit répondre « no leaks found »).
