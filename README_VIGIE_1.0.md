# VIGIE 1 – version 1.0 (18 décembre 2026)

<!-- AJOUTE 1.0 (18/12/2026, demande d'Eric) : présentation de la version 1.0, livrée aussi en zip (README_VIGIE_1.0.zip) -->

Application web de gestion hospitalière **VIGIE**, propriété d'**ERGI SYSTEMS NUMERIC**. Dépôt privé : toute diffusion doit être autorisée par la direction.

**Démo en ligne (lien inchangé)** : https://vigie-demo-ergi.netlify.app/__demo
Établissement : *Clinique VIGIE Démo*. Mot de passe commun de la démo : donné séparément par ERGI.

---

## 1. Les nouveautés de la 1.0

### Parcours du patient (patch VIGIE 1)
| Interface | Nouveauté |
|---|---|
| **Enrôlement** | Partie **« Personne en charge »** : nom, prénom, téléphone, e-mail, fonction ou lieu de travail / de domicile. Modifiable depuis le dossier du patient. |
| **Caisse** | **Avance sur facture** (reçu, mode « Déduire de l'avance », solde, « Paiement manquant » en rouge). Annulation d'une avance : caisse → DAF. |
| **Médecin → Laboratoire** | Le labo lit, sans les modifier, les **paramètres**, l'**examen clinique** et les renseignements cliniques écrits par le médecin. |
| **Laboratoire** | Menu **« Réactifs et consommables »** : tarifs, stock, lots, péremptions, anomalies. Les réactifs sont **décomptés à chaque examen**. |
| **Pharmacie** | Menu **« Gestion de stock »** : péremptions, anomalies, consommation (jour / mois / année), médicaments à payer. **Commandes : pharmacie → DAF → DG → réception**. |
| **DAF / DG** | Menu **« Stocks et commandes »** : valeur des stocks, alertes, achats et consommations du mois. |

### Kinésithérapeute et psychologue (ajout du 20/12/2026)   <!-- AJOUTE 1.0 (kiné / psy) -->
| Interface | Nouveauté |
|---|---|
| **Kinésithérapeute** (`kine`) | Patient envoyé par le médecin (zone, nombre de séances), payé à la caisse. Bilan initial, séances, bilan de fin envoyés au médecin prescripteur. Séance au lit pour un patient hospitalisé. |
| **Psychologue** (`psy`) | Accès par le médecin ou direct. Entretien initial (risque suicidaire obligatoire), séances, synthèse au médecin. Risque élevé : alerte urgente. Notes confidentielles. |
| **DG / DAF** | Menu « Kinésithérapie et psychologie » : activité et recettes, sans nom de patient. |

Tarifs (F CFA, sans / avec CNAMGS) : bilan kiné 15 000 / 10 000 ; séance 10 000 / 7 000 ; séance au lit ou à domicile 15 000 / 10 000 ; psychologie (CNAMGS 80 %, tarifs conventionnés) : première consultation 25 000 / 17 000, suivi 20 000 / 13 000, famille ou couple 30 000 / 20 000, bilan psychologique 40 000 / 27 000.   <!-- MODIFIE 1.0 : tarifs conventionnés (décision d'Eric du 20/12/2026) -->

### Décisions financières du DG
- **Erreurs de caisse** (circuit inchangé) : la caisse demande l'annulation d'un paiement, le **DAF** valide.
- **Réductions et annulations de facture** : le **DAF** les demande, le **DG** décide.
  1. Le DAF (« Caisse et recettes », onglet **« Demandes de la DAF »**) cherche la facture et demande de **réduire une ligne** (en montant ou en pourcentage), d'**annuler une ligne** ou d'**annuler toute la facture**. Le **motif est obligatoire**. Un aperçu montre le total avant → après.
  2. Le DG reçoit un **message**, voit la demande dans l'onglet « Demandes de la DAF », puis **valide** ou **refuse** (avis obligatoire pour refuser). Le **DAF et la caisse sont prévenus**. Pour une ligne déjà payée, la caisse reçoit « Remboursez X F au patient ».
  3. Onglet **« Nuits non facturées »** (DG et DAF) : tous les patients hospitalisés dont des nuits restent à facturer, en lecture seule. Le patient est anonymisé ; on voit le service, le nombre de nuits et le montant estimé. Le bouton **« Demander à la caisse »** envoie la demande de facturation.
  4. **Traçabilité** : avant / après pour chaque ligne, demandeur, motif, décideur, avis et dates, plus le journal. Les décisions validées apparaissent dans la **clôture de caisse** et dans les **rapports d'activité** (à l'écran et dans l'export Excel).
- Correction : dans les rapports, un paiement « Déduire de l'avance » n'est plus compté deux fois.

---

## 2. Comptes de la démo
| Compte | Rôle |
|---|---|
| `enrolement` | Création du patient et de la personne en charge |
| `caisse` | Encaissements, avances, remboursements, clôture |
| `dr.mintsa` | Consultation, demande d'examen |
| `labo.sang` | Examens, réactifs et consommables |
| `pharmacie` | Gestion de stock, commandes |
| `daf` | Validation des erreurs de caisse, demandes au DG, transmission des commandes |
| `dg` | Décision sur les réductions et annulations, nuits non facturées, validation des commandes |
| `facturation` | Peut transmettre les commandes au DG |
| `kine` (M. Kevin MAGANGA) | Kinésithérapeute (bilans, séances, séance au lit) |   <!-- AJOUTE 1.0 -->
| `psy` (Mme Laure NZOGHE) | Psychologue (entretien, séances, synthèse) |   <!-- AJOUTE 1.0 -->

Scénarios pas à pas : `SCENARIOS_VIGIE_1.0.md` (scénarios 1 à 5).   <!-- MODIFIE 1.0 : + scénario 5 kiné / psy -->

---

## 3. Tests réalisés pour la 1.0
| Test | Objet | Résultat |
|---|---|---|
| `tests/t_v1.js` | Patch du parcours du patient (scénarios 1 à 3) | 54 / 54 |
| `tests/t_kp.js` | Kinésithérapeute et psychologue (scénario 5) | 46 / 46 |
| `tests/t_dg.js` | Demandes DAF → DG, nuits non facturées, clôture, rapports (scénario 4) | 42 / 42 |
| `t_global` | Parcours complet sur 18 ordinateurs | 86 / 86 |
| `t_095`, `t_comptes`, `t_094`, `t_parcours`, `t_dossier` | Menus, comptes, parcours, dossier médical | 60, 48, 26, 46, 47 : tous OK |
| `t_rapports`, `t_assurances`, `t_tarifs`, `t_secu` | Rapports, assurances, tarifs, sécurité | 23, 31, 37, 31 : tous OK |
| `t_xss`, `t_xss2` | Injections de code | aucune |
| `t_facturation` | Facturation | 41 / 43 : les 2 contrôles de rendez-vous qui échouent dépendent de l'heure et échouaient déjà avant la 1.0 |

Lancer un test : `cd tests && node t_dg.js ../app 8241`.

---

## 4. Pour les développeurs
- Sources : `src/` (`src/base-v0.5.html` est figé ; les changements se font dans `src/build.py`, `src/patches_*.py` et les modules `src/*.js`). Modules de la 1.0 : `src/reeduc.js` (nouveau, kiné / psy), `src/stock.js` (nouveau), `src/caisse.js`, `src/rapports.js`, `src/enrolement.js`, `src/dossier.js`, `src/pp.js`.
- Construire : `cd src && python3 build.py base-v0.5.html ../app/index.html`, puis régénérer `app/EMPREINTES_SHA256.txt` (voir `DEPLOIEMENT.md`).
- Branche Git : `vigie-1.0`. État détaillé et décisions d'Eric : `REPRISE_CLAUDE_CODE.md`.
- Règles : sauvegarde Git avant toute modification, chaque ligne commentée (AJOUTE / SUPPRIME / MODIFIE), aucune clé ni mot de passe dans Git.
