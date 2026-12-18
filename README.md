# VIGIE

**Veille Intelligente de Gestion des Intervenants et des Équipes** : logiciel web de gestion hospitalière édité par **ERGI SYSTEMS NUMERIC** (Libreville, Gabon).

VIGIE montre en temps réel ce qui se passe dans un établissement de santé : qui travaille, où sont les patients, quels lits sont libres. Il calcule aussi la paie. Il s'utilise dans un navigateur, sur ordinateur, tablette ou téléphone.

> Version **0.10.0** (18 décembre 2026, voir [NOTES_0.10.md](NOTES_0.10.md)). Dépôt privé, propriété d'ERGI SYSTEMS NUMERIC. Toute diffusion doit être autorisée par la direction.

## Fonctions

| Module | Ce qu'il fait |
|---|---|
| Personnel | Fiches, services, équipes, import Excel ou CSV, badges avec QR code signé |
| Pointage | Borne avec reconnaissance du visage (empreinte chiffrée, aucune photo conservée), puis QR code du badge |
| Présence | Tableau de bord en direct : présents, retards, heures sup, relèves, sous-effectifs par service |
| Absences et rapports RH | Registre pour la paie, retards, absents récurrents, exports CSV |
| Parcours patient | Accueil, admission, consultation, examens, hospitalisation, pharmacie, sortie ; temps d'attente avec alertes ; téléphone et ayant droit du patient ; renseignements cliniques du médecin vers le laboratoire et l'imagerie ; tout est effacé 24 h après la sortie (sauf compte ouvert) |
| Caisse | Facture par patient (actes ajoutés selon les tarifs), paiements et **avances** par mode (espèces, Airtel Money, Moov Money, carte…), reste à payer, comptes ouverts « Paiement manquant », journal de caisse ; annuler, supprimer, réduire : **seul le DG, sur demande du DAF** |
| Stock | Pharmacie (médicaments, produits réactifs, consommables), laboratoire et imagerie (produits actifs, consommables) : prix, entrées, sorties, inventaires, délivrance au patient, alertes de rupture et de péremption |
| Lits | Chaque service déclare ses lits, le major confirme ; libres en vert, occupés en rouge |
| Paie et congés | Bulletins calculés à partir des heures pointées (CNSS, CNAMGS, IRPP, TCS), avances, livre de paie, congés |
| Messagerie | Messages entre postes, avec priorité |
| Administration | Comptes et rôles, sauvegarde, synchronisation, journal des connexions |

## Organisation du dépôt

```
app/      Site à déployer tel quel (Cloudflare) : index.html, models/, vendor/, _headers
src/      Sources des modules et script d'assemblage de app/index.html
tests/    Tests automatiques (Playwright) : non-régression, parcours, paie, XSS, sécurité
console/  Console Admin ERGI VIGIE et service d'authentification VIGIE (voir console/README.md)
firestore.rules     Règles de la base : chaque hôpital n'accède qu'à ses propres données
BASCULE_ETAPE2.md   Procédure de mise en service des règles (avant le 24/12/2026)
```

`app/` ne doit contenir **que** le logiciel : tout ce dossier est publié. Les documents internes (documentation technique, sauvegardes, exports) n'ont rien à faire dans ce dépôt.

## Architecture

- **Application web statique** : `app/index.html` contient l'interface et la logique (modules `VG` synchronisation et messagerie, `PP` parcours patient et lits, `CA` caisse, `SK` stock, `RH` paie et congés, sécurité).
- **Données** : Firebase Cloud Firestore (projet `vigie-7309b`). Chaque établissement a son document ; les ordinateurs d'un même hôpital partagent ses données.
- **Bibliothèques locales** (`app/vendor/`, aucun chargement depuis un CDN) : face-api (reconnaissance faciale), jsQR, read-excel-file, SDK Firebase 10.14.1.
- **Hébergement** : Cloudflare. Le fichier `app/_headers` ajoute les en-têtes de sécurité.

## Construire `app/index.html`

```bash
cd src
python3 build.py base-v0.5.html ../app/index.html
```

`base-v0.5.html` est la version 0.5 figée. Les modules s'y ajoutent sans modifier son code, à une exception près : le chargement du SDK Firebase, qui passe en local.

## Tests

```bash
npm i playwright && npx playwright install chromium
cd tests
node t_regression.js ../app      # pages de la 0.5, aucune erreur
node t_parcours.js  ../app       # parcours patient sur 9 navigateurs
node t_caisse.js    ../app       # 0.10 : caisse, avances, impayés, décisions du DG, ayant droit, renseignements cliniques, stock
node t_rh.js        ../app       # paie et congés, bulletin calculé à la main
node t_xss.js       ../app       # injection de code dans toutes les données
node t_secu.js      ../app       # mots de passe, blocage, fichiers, CSV, CSP
node t_ergi.js      ../app       # liaison avec la console ERGI : suspension, bandeaux, commandes, erreurs
node t_auth.js      ../app       # base verrouillée : règles Firestore + service d'authentification ERGI
```

Firestore est imité dans les tests : aucune donnée réelle n'est utilisée.

## Sécurité

Voir [SECURITY.md](SECURITY.md) : mesures en place, points en cours et règles à respecter.

## Contact

ERGI SYSTEMS NUMERIC · Libreville, Gabon · service-client@ergisystems.com · www.ergisystems.com
