# Sécurité de VIGIE

Audit du 1er décembre 2026, version 0.9.1.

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
| En-têtes HTTP | `_headers` : anti-intégration dans un cadre, `nosniff`, HSTS, caméra et géolocalisation limitées au site. |
| Biométrie | Empreinte du visage chiffrée AES-256-GCM avec une clé non exportable, sur l'ordinateur de pointage. Aucune photo conservée. |
| Badges | QR codes signés HMAC-SHA256. |
| Patients | Anonymes : nom effacé 24 h après la sortie, aucune donnée médicale. |
| Secrets dans Git | `.gitignore` (.env, clés, sauvegardes, documents internes) et contrôle automatique Gitleaks à chaque envoi. |

## En cours (étapes 2 et 3)

| Point | Risque | Correction prévue |
|---|---|---|
| Règles Firestore en « mode test » jusqu'au 24/12/2026 | Toute personne qui connaît le projet peut lire ou modifier les données | Firebase Authentication, un compte par utilisateur VIGIE, règles qui limitent chacun à son hôpital, paie lisible par RH et direction seulement |
| Droits vérifiés dans le navigateur | Un utilisateur averti peut contourner son rôle sur son poste | Rôles vérifiés par les règles Firestore |
| Clé de signature des QR codes rangée avec les données | Fabrication de faux badges si la base est lue | Document à accès restreint |
| Clé API web Firebase | Non secrète par conception, mais utilisable depuis un autre site | Restriction aux domaines VIGIE et Firebase App Check |
| Inscription automatisée | Création d'hôpitaux par des robots | App Check (reCAPTCHA) et validation par ERGI dans la console |
| Prix et abonnements | Modifiables dans le navigateur (paiement encore simulé) | Écriture réservée à la console ERGI et au serveur de paiement |

## Règles

- Ne jamais versionner de `.env`, de clé de compte de service Firebase, de sauvegarde d'hôpital ni de document interne.
- La console d'administration ERGI tourne sur le serveur ERGI, fermée à Internet ; on y accède par tunnel SSH, jeton à usage unique et mot de passe.
- Signaler toute faille à la direction d'ERGI SYSTEMS NUMERIC, sans la publier.
- Avant un envoi important, on peut aussi lancer le contrôle des secrets à la main : `gitleaks detect -c .gitleaks.toml` (doit répondre « no leaks found »).
