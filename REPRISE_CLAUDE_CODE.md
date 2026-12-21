# SIH 1.1 – état du projet au 20/12/2026 <!-- MODIFIE 1.1 SIH (avant : VIGIE 1.0 (VIGIE 1) – état du projet au 20/12/2026 ( MODIFIE 1.0 (avant : VIGIE 0.9.9 – état du projet au 16/12/2026 ; puis 18/12/2026) )) -->

<!-- AJOUTE 1.0 SIH (20/12/2026) -->
## Version 1.1 : tableau de bord de la direction générale (branche `claude/sih-1.1`, partie de `claude/sih-1.0` au commit 52d9553) <!-- AJOUTE 1.1 SIH (20/12/2026) -->

Demande d'Eric du 20/12/2026 : passer en **version 1.1** et renforcer le tableau de bord du DG avec des indicateurs décisionnels immédiatement exploitables, en temps réel (la valeur se construit au fur et à mesure que les services renseignent les données).

| Fichier | Contenu |
|---|---|
| `src/dg-tableau.js`, `src/dg-tableau.css` (nouveaux) | Tableau « Tableau de bord de la direction générale » en haut de l'accueil du DG (`vDash`), assemblé en dernier par `build.py` (`js22`, `css_dgt`). 11 indicateurs : patients enregistrés, consultations du jour, patients en attente, durée moyenne d'attente (mn), patients hospitalisés, lits disponibles, taux d'occupation, personnel présent, personnel absent, recettes journalières, factures impayées. Recalcul toutes les 5 s (redessiné seulement si une valeur change). Seuils : attente ≥ 30 mn orange, ≥ 60 mn rouge ; occupation ≥ 85 % orange, ≥ 95 % rouge ; impayés après sortie en rouge. Global `DGT` (`calculer`, `html`, `placer`). Lecture seule, rien n'est écrit. L'ancienne tuile « patients enregistrés » du parcours est masquée (reprise dans le tableau). |
| `src/pp.js` | `PP.I.nbLits`, `PP.I.preparer`, `PP.I.compteJour` exposés. Version 1.1. |
| `src/caisse.js` | `CA.resteVenue`, `CA.encaisseRecu`, `CA.recus` exposés (lecture seule). |
| `src/comptes.js`, `src/officiel.js`, `src/organisation.js`, `src/secu.js`, `outils/demo_netlify.py` | Version 1.1 (démo : `1.1-demo`). |
| `tests/t_dg_tableau.js` (nouveau) ; `t_094`, `t_095`, `t_comptes`, `t_ergi`, `t_v1` | Test du tableau (19 contrôles : enrôlement → caisse → médecin → lits → pointage) ; version attendue 1.1. |

**Barre latérale (21/12/2026, demande d'Eric)** : `src/barre-compte.js`, `src/barre-compte.css` (nouveaux, `js23` / `css_bc`, en dernier dans `build.py`). (1) Compte DG : Paie, Congés, Services, Personnel, Badges, Interventions, Rendez-vous, Stocks et commandes, Kinésithérapie et psychologie retirés du menu (décision d'Eric : **masqués seulement**, les pages restent accessibles par leurs liens ; `ROLES.dg.menu` inchangé). (2) Tous les comptes : tout en bas de la barre latérale, noms et prénoms + fonction, boutons « Aide » (gardé, décision d'Eric) et « Se déconnecter » (avant : « Quitter » ; aussi dans l'en-tête sur téléphone). Test `tests/t_barre.js` (17 contrôles). <!-- AJOUTE 1.1 SIH (21/12/2026) -->

Définitions : *patients en attente* = patients dont l'étape en cours n'est pas encore prise en charge (hors accueil et hospitalisation) ; *durée moyenne d'attente* = moyenne, sur la journée, du temps entre l'arrivée dans une salle et la prise en charge (attentes en cours comprises) ; *patients hospitalisés* = en lit ou en attente de lit ; *personnel présent* = en poste (à l'heure, en retard, heures sup, à relever) ; *personnel absent* = absents non justifiés + absences justifiées ; *recettes journalières* = argent encaissé aujourd'hui (comme « Caisse et recettes ») ; *factures impayées* = venues avec un reste à payer.

Démo en ligne de la 1.1 : nouveau site Netlify `sih-v11-ergi` (la 1.0 reste sur `sih-v1-ergi`).

## Nom « SIH » et nouvelle page d'accueil (branche `claude/sih-1.0`, partie de `vigie-1.0` au commit 7b8b9f1)

Demande d'Eric du 20/12/2026 : remplacer le nom affiché « VIGIE » par **« Système d'Information Hospitalier (SIH) »** (logo conservé, slogan « Système intégré de gestion hospitalière ») et réorganiser la page d'accueil en 10 écrans image + texte : présentation globale, parcours du patient, dossier patient informatisé, consultations et prescriptions, laboratoire et imagerie, hospitalisation et lits, facturation et recouvrement, ressources humaines et paie, moyens techniques et maintenance, pilotage de la direction générale.

| Fichier | Contenu |
|---|---|
| `src/accueil-sih.js`, `src/accueil-sih.css` (nouveaux) | Page d'accueil (global `SIH` : `SIH.voir(k)`, `SIH.aller(d)`, `SIH.ecrans`), assemblée en dernier par `build.py` (`js21`, `css_sih`). Remplace l'affichage de `vLanding` après l'ancienne présentation (le pop-up d'accueil reste). Photos existantes (`IMG(n)`) ; `window.SIH_PHOTOS` permet d'en ajouter. |
| `src/renommer_sih.py` (nouveau) | Appelé à la fin de `build.py` : « VIGIE » affiché → « SIH » avec la grammaire (dans le SIH, au SIH, du SIH, Le SIH suit…). Conservés : `VIGIE_xxx`, `window.VIGIE_*`, `const VIGIE` (logo), format des badges QR `VIGIE1` / `VIGIE2`, clés `vigie.*`, images base64. `renommer_mentions` pour `app/mentions-legales.html`. |
| `app/mentions-legales.html`, `app/404.html`, `demo-netlify/netlify/functions/fs.mjs` (page `/__demo`), `README.md` | Nom SIH. Mentions légales : la marque « VIGIE » reste protégée à côté de « SIH » ; mise à jour au 20/12/2026. |

Netlify : sites renommés `sih-test-ergi` (ex `vigie-test-ergi`) et `sih-demo-ergi` (ex `vigie-demo-ergi`) le 20/12/2026.
Décisions prises sans Eric (à confirmer) : marque VIGIE gardée dans les mentions légales ; adresse `vigie.ergisystems.com`, noms techniques et nom du dépôt inchangés ; image `app/apercu.jpg` (logo + slogan VIGIE) à refaire.

<!-- AJOUTE 1.0 -->
## Fait dans la 1.0 (branche `vigie-1.0`, partie de `vigie-0.9.9` au commit dcef586, sauvegarde f282057)

Demande d'Eric du 18/12/2026 : « Patch nouvelles fonctionnalités dans le parcours du patient » sur 5 interfaces, passage en VIGIE 1.

**Ajout du 18/12/2026 (2e demande)** : réductions et annulations de facture demandées par le DAF, décidées par le DG (`src/caisse.js` : `CA.demandeDG`, `CA.demandeDGOk`, `CA.decisionDG`, `S.caisse.ajust` ; ligne réduite `l.reducDG` réappliquée après `assurLigne`, ligne payée réduite `l.reducPaye`, ligne annulée `etat:'annule'` + `l.annDG` ; remboursement enregistré comme annulation validée avec `dg:<id>`). Onglets « Recettes / Demandes de la DAF / Nuits non facturées » de « Caisse et recettes » (`CA.ongletFin`) ; nuits non facturées `CA.nuitsNonFacturees`, relance `CA.relancerNuits` (`S.caisse.relNuits`). Clôture : champ `aj`. Rapports (`src/rapports.js`) : `r.rec.dg` à l'écran et dans l'export ; correction du double comptage des paiements « Déduire de l'avance ». Décision d'Eric : erreurs de caisse = caisse → DAF ; réductions / annulations du DAF = DG. Test : `tests/t_dg.js` (42 contrôles).

**Ajout du 20/12/2026 (3e demande) : kinésithérapeute et psychologue** (sauvegarde avant modification : commit a0787a5, tag `sauvegarde-1.0-avant-kine-psy`). Rôles `kine` et `psy` (sous-comptes de « Parcours du patient », `src/comptes.js`) ; salles `x:kine` et `x:psy` de type examen (`src/pp.js` : `EX_KINE`, `EX_PSY`, `c.kine` / `c.psy`, `c.exKine` / `c.exPsy`), facturées par `ligneExamen` avec `svc` selon `CA.SVC_EX` (`src/caisse.js`, `CA.ligneActe`). Prescription kiné : `v.dem[].kp = {zone, nb}` (`src/dossier.js`). Module `src/reeduc.js` (global `KP`) : dossier de lecture (tracé dans `d.acces`), `d.kine = {bilans, seances, fins}`, `d.psy = {entretiens, seances, syntheses}` ; bilans et synthèses envoyés au médecin prescripteur dans `v.res` (`pour`) ; risque suicidaire élevé → message urgent ; notes psy visibles par le seul rôle psy ; séance au lit facturée ; pages `kin`, `psyp`, `kps` (DG, DAF). Rendez-vous : praticiens kiné et psy (`src/rdv.js`). Test : `tests/t_kp.js` (46 contrôles) ; `t_095` et `t_comptes` mis à jour (menu DG/DAF, 13 sous-comptes). Démo : comptes `kine` (M. Kevin MAGANGA) et `psy` (Mme Laure NZOGHE) ajoutés sans remise à zéro par `node outils/demo_kine_psy.js <adresse>`. Guide pratique : document Claude « VIGIE 1.0 – Guide pratique d'utilisation ».
Décisions d'Eric (20/12/2026) : tarifs du tableau proposé ; psychologie prise en charge CNAMGS à 80 % ; psy accessible par le médecin et en accès direct ; on reste en version 1.0. Tarifs psy conventionnés (décision d'Eric du 20/12/2026, proposition acceptée) : avec CNAMGS 17 000 / 13 000 / 20 000 / 27 000 (sans : 25 000 / 20 000 / 30 000 / 40 000). Décisions prises sans Eric (à confirmer) : salles kiné et psy activées par défaut ; en accès direct, l'alerte de risque élevé va à tous les médecins.

| Fichier | Contenu |
|---|---|
| `src/enrolement.js` | Partie « Personne en charge » (`d.charge = {nom, prenom, tel, mail, fn}`), facultative ; contrôles (`erreurCharge`) ; affichage et modification dans le dossier (`EN.charge`, `EN.chargeOk`). |
| `src/caisse.js` | Avance sur facture : `v.avances = [{n, t, mt, mode, par, annulDem, annule}]`, reçu `r.avance`, mode `AV = 'Avance du patient'` (« Déduire de l'avance », non compté dans les modes d'argent), solde (`soldeAv`), « Paiement manquant » en rouge, annulation d'avance validée par le DAF, carte « Avances sur facture » (page DAF). |
| `src/dossier.js`, `src/pp.js` | Droit `clinique` du service d'examen : allergies, derniers paramètres, examen clinique (motif, examen, diagnostic) en lecture seule (`DM.cliniqueLabo`, lecture tracée) ; champ « Renseignements cliniques pour le service » dans la demande d'examen (`v.dem[].rc`). |
| `src/stock.js` (nouveau) | Stocks pharmacie / laboratoire / imagerie (`S.stock = {arts, lots, mvts, cmds, anoms}`, quantité = somme des mouvements), péremptions (alerte 90 j, lots périmés non délivrables), anomalies, consommation jour/mois/année, médicaments restant à payer, réactifs décomptés à la saisie des résultats, commandes service → DAF/facturation → DG → réception. Menus `stp` (pharmacie), `stl` (laboratoire), `stk` (DAF, DG, facturation). |
| `tests/t_v1.js` (nouveau) | 54 contrôles : les 5 interfaces et les 3 scénarios de `SCENARIOS_VIGIE_1.0.md`. Tests mis à jour : `t_094`, `t_095`, `t_comptes`, `t_ergi` (version 1.0, menus DG et DAF), `t_dossier` (le laboratoire voit désormais les renseignements cliniques). |
| `outils/catalogue_demo.json`, `outils/demo_stock.js` (nouveaux) | Catalogue de démonstration (pharmacie, laboratoire) ; `node outils/demo_stock.js <adresse>` l'ajoute à une démo en ligne sans remise à zéro ; `tests/demo_graine.js` l'ajoute à la base de départ. |

Décisions prises sans Eric (à confirmer) : la personne en charge est facultative ; l'avance ne peut pas couvrir partiellement une ligne (le mode « Déduire de l'avance » exige un solde suffisant pour toute la sélection) ; la facturation peut, comme la DAF, transmettre une commande au DG ; seul le DG valide.
Remarque : `t_facturation` a 2 contrôles de rendez-vous qui échouent selon l'heure, déjà dans la 0.9.9 (vérifié sur le build dcef586).
La branche `vigie-0.10` (partie par erreur de `main` 0.9.2) est abandonnée : ne pas la fusionner.


<!-- AJOUTE 0.9.9 -->
## Fait dans la 0.9.9 (branche `vigie-0.9.9`, partie de `vigie-0.9.8-comptes` au commit 0eac827)

- AJOUTE 0.9.9 (demande du 16/12/2026, après-midi) : CNAMGS à 80 % dans la liste des assurances (`id:'cnamgs'`), deux assurances par venue (`v.assur` principale, `v.assur2` complémentaire), calcul par ligne dans `assurLigne` (`l.parts`, `l.partC` part CNAMGS, `l.partA`/`l.org` complémentaires, `l.mt0` base). Une ligne avec `l.parts` suit le nouveau calcul ; sans `l.parts` (payée avant), l'ancien (écart des deux tarifs). `CA.tarif` ne change plus rien (le tarif suit la CNAMGS cochée). À confirmer par Eric : base des 80 % = tarif avec CNAMGS (sinon : une ligne à changer dans `assurLigne`) ; complémentaire sur le reste (ticket modérateur).

- AJOUTE 0.9.9 : `src/patches_099.py` corrige la messagerie (niveau « info » inconnu de `NIV`, la page Messages s'arrêtait). Contrôle ajouté dans `tests/t_facturation.js` (43 contrôles). Démo de test mise à jour sans remise à zéro, compte `facturation` ajouté par l'administrateur ; test en conditions réelles : script `outils/test_demo_099.js`.

| Fichier | Contenu |
|---|---|
| `src/archives.js` (nouveau) | Dossier patient archivé à 3 endroits (menu « Dossiers patients ») : médecin traitant (dossier médical complet, impression, rendez-vous), DAF et responsable de facturation (actes, facture, reçus, sans contenu clinique). Module « Facturation » : tableau de bord, filtres, manquants automatiques et manuels, compilation (responsable de facturation), signature électronique avec empreinte de contrôle et envoi (DAF), relance de la caisse, impression. Données : `v.fac` dans chaque venue. |
| `src/comptes.js` | Sous-compte « Responsable de facturation » (rôle `facturation`, grand compte Administration, identifiant `facturation`). |
| `src/rdv.js` | Prise de rendez-vous ouverte à l'infirmière ; `RV.pour(did)` : rendez-vous donné depuis la fiche du patient, le dossier médical ou le dossier archivé. |
| `src/build.py` | + `archives.js` (chargé en dernier). |
| `src/officiel.js`, `src/organisation.js`, `src/pp.js` | Version affichée 0.9.9. |
| `tests/t_facturation.js` (nouveau) | 42 vérifications ; tests de version mis à jour (`t_094`, `t_095`, `t_comptes`, `t_ergi`). |

Décisions d'Eric (16/12/2026) : dossier patient archivé chez le médecin traitant (complet), chez le DAF et à la facturation ; module de facturation du DAF consultable par le DAF et le responsable de facturation, qui compile ; le DAF signe et envoie à qui de droit ; impression chez le DAF et chez le médecin ; rendez-vous pris à l'enrôlement, chez l'infirmière et chez le médecin.
Choix à faire confirmer par Eric : contenu clinique (diagnostics, résultats) masqué au DAF et à la facturation (secret médical) ; la secrétaire médicale (poste « Autre » du parcours) garde la prise de rendez-vous de la 0.9.8.


Branche `vigie-0.9.8-comptes`, partie de `deploiement-vps-docker` (0.9.7, commit d411a39, étiquette `sauvegarde-0.9.7-avant-0.9.8`). Les commits de cette branche ne sont **pas encore sur GitHub**.

## Fait dans la 0.9.8

| Commit | Contenu |
|---|---|
| 5a064ad | Comptes en arborescence : Administration, Parcours du patient, Contrôle hygiène qualité (`src/comptes.js`, `src/patches_098.py`) |
| 0b96dfe | Environnement de test local (`test-local/`) |
| 81de76f | Étape 1 : fiche patient, identifiant (sexe + MMAA + code hôpital + JJMMAA + n° du jour), caisse (reçu, annulation validée par le DAF, clôture, règle des nuits), information des services (`src/enrolement.js`, `src/caisse.js`) |
| 9c1b0b1 | Étape 2 : dossier médical (paramètres infirmiers, consultation structurée, dictaphone joint au dossier, ordonnance avec en-tête et N° d'Ordre, résultats labo/imagerie 2 Mo sans DICOM) (`src/dossier.js`) |
| 2a2c600 | Nom du patient visible des services qui le prennent en charge (pas de la direction) ; texte de l'encadré du parcours ; défilement automatique pendant le glisser |
| eeead64 | Refonte : un seul poste et une seule case « Enrôlement » (accueil + bureau d'admission) ; formulaire dans la case ; envoi automatique à la caisse |
| 671f9f7 | Bracelet à code-barres Code 128 (`app/vendor/JsBarcode.code128.min.js`, `app/vendor/zxing.min.js`) ; double scan à chaque déplacement (1er = arrivée, 2e = prise en charge ; trajet compté depuis l'envoi) ; mode borne |
| b2cb3eb | Démonstration en ligne Netlify (`demo-netlify/`, `outils/demo_netlify.py`, `tests/demo_graine.js`) |

| (Claude Code) | Deux tarifs par examen (sans / avec CNAMGS) choisis par la caisse ; tarif écrit dans la facture du dossier, le reçu, la clôture et la page du DAF, avec la part CNAMGS à réclamer (`src/caisse.js`, `tests/t_tarifs.js`) |

| (Claude Code) | Page Comptes : chaque compte est créé en saisissant la personne (fiche du personnel créée avec le compte ; même prénom et même nom : rattaché à la fiche existante) ; choix « Déjà dans le Personnel » supprimé ; cartes des grands comptes : photo sans texte, texte sous la photo (`src/comptes.js`, `tests/t_comptes.js`) |
| (Claude Code) | <!-- AJOUTE 14/12/2026 --> Test global des 3 grands comptes : `tests/t_global.js` (24 comptes imaginaires, 18 ordinateurs, 3 patients, messagerie entre services), 86/86 ; compte rendu commenté `docs/TEST_GLOBAL_COMPTE_RENDU.md` (outil `outils/compte_rendu_global.py`). Observations : prix des nuits sans valeur par défaut (0 F si non saisi) ; quelques secondes de délai avant que la dernière ligne de facture arrive à la caisse |

| (Claude Code) | <!-- AJOUTE 14/12/2026 --> Nuits et soins sans / avec prise en charge (15 000 / 10 000, VIP 25 000 / 18 000, soin 5 000 / 3 000) ; ambulancier et brancardier : scan du bracelet, « Envoyer vers » toutes les étapes, temps de trajet (`src/transport.js`, `tests/t_transport.js`) ; tickets d'intervention du Contrôle hygiène qualité avec compteur et clôture par le demandeur (`src/tickets.js`, `tests/t_tickets.js`) |

| (Claude Code) | <!-- AJOUTE 14/12/2026 --> **Cahier des charges §3** (CH de Libreville), sans changer de version : 3.1 rendez-vous et plannings (`src/rdv.js`) ; 3.2 suivi des traitements et historique complet (`src/traitements.js`) ; 3.3 assurances et mutuelles (`src/caisse.js`) ; 3.4 rapports d'activité et tableaux de bord (`src/rapports.js`, clé de menu `act`, la clé `rap` étant la page « Rapports » RH) |

Tests : les 25 fichiers `tests/t_*.js` passent (14/12/2026 : `t_rdv` 31, `t_traitements` 18, `t_assurances` 27, `t_rapports` 23, `t_comptes` 48, `t_tarifs` 35, `t_transport` 32, `t_tickets` 43, `t_patient` 49, `t_dossier` 47, `t_095` 60, `t_global` 86 vérifications ; `t_parcours` sans erreur).

## Décisions d'Eric (à respecter)

- Enrôlement = accueil + bureau d'admission, une seule case ; il crée le dossier (bonhomme + bracelet + parcours) et envoie le patient à la caisse dès l'enregistrement.
- Bracelet : code-barres seul (pas de QR), lisible par douchette et caméra de téléphone ou tablette.
- Chaque déplacement : trajet depuis l'envoi ; 1er scan sur la borne = arrivée ; 2e scan = prise en charge. Pas de scan à la sortie.
- Nom du patient visible de tous les services qui le prennent en charge ; date de naissance et n° CNAMGS : enrôlement, caisse et médecin seulement ; contenu médical selon les 5 étapes de l'encadré du parcours.
- Dictaphone : enregistrement audio joint au dossier, aucun service de transcription extérieur.
- Pièces jointes de résultats : 2 Mo au plus, pas de DICOM.
- Ne jamais changer la maquette (disposition, couleurs) sans demande.
- Examens : deux tarifs (sans / avec CNAMGS), choisis par la caisse à chaque examen ; « sans CNAMGS » par défaut.
- Comptes : l'administrateur crée une nouvelle personne pour chaque compte (la fiche du personnel est créée avec le compte) ; l'option de choisir une personne déjà dans le Personnel est supprimée (décision d'Eric, 14/12/2026).
- Nuits et soins : deux tarifs (sans / avec prise en charge) comme les examens ; standard 15 000 / 10 000, VIP 25 000 / 18 000, soin infirmier 5 000 / 3 000 (14/12/2026).
- Ambulancier, brancardier : 1er scan du bracelet = prise en charge et « Envoyer vers » (toutes les étapes du parcours), 2e scan = arrivée, temps de trajet compté (14/12/2026).
- Contrôle hygiène qualité : tickets d'intervention ; le ticket est clos par le demandeur (personne ou service) quand il est satisfait (14/12/2026).
- Cahier des charges §3 (14/12/2026) : toutes les assurances (ASCOMA, Gras Savoye, AXA, NSIA, Ogar, 80 % modifiable) en complément de la CNAMGS ; rendez-vous pris par l'enrôlement, la secrétaire médicale et le médecin lui-même.
- Version : rester en 0.9.8 tant qu'Eric n'a pas fini ses vérifications sur la démo. <!-- MODIFIE 0.9.9 : Eric a demandé le passage à la 0.9.9 le 16/12/2026 -->
- Version 1.0 (VIGIE 1) demandée par Eric le 18/12/2026 ; mise à jour de la démo sur le lien existant (pas de nouveau site Netlify). <!-- AJOUTE 1.0 -->

## Démonstration en ligne

- Site Netlify `vigie-demo-ergi` (équipe ergi-systems-numeric-pme) : https://vigie-demo-ergi.netlify.app/__demo
- Établissement « Clinique VIGIE Démo », mot de passe commun `VigieDemo2026`, comptes dans `demo-netlify/netlify/functions/comptes-demo.json`.
- Remise en ligne après une modification de `src/` : `python3 outils/demo_netlify.py`, puis `node tests/demo_graine.js app` si la base de départ doit changer, puis déploiement du dossier `demo-netlify/`.
- AJOUTE 1.0 : stocks de démonstration sur la démo en ligne sans remise à zéro : `node outils/demo_stock.js https://vigie-demo-ergi.netlify.app/`.
- AJOUTE 1.0 (20/12/2026) : comptes kiné et psy sur la démo en ligne : `node outils/demo_kine_psy.js https://vigie-demo-ergi.netlify.app/`. Les tarifs enregistrés dans la base de la démo l'emportent sur `TARIFS_DEFAUT` : les tarifs psy conventionnés y ont été saisis par l'administrateur (Organisation > Tarifs, le 20/12/2026).

## Reste à faire

1. Pousser la branche `vigie-0.9.8-comptes` sur GitHub et la fusionner selon DEPLOIEMENT.md.
2. Avant de vrais patients : ranger les dossiers patients et les fichiers médicaux dans des documents séparés, lisibles seulement par les rôles soignants (règles Firestore par rôle) ; déclaration CNPDCP (voir SECURITY.md, « Reste à faire »).
3. Déploiement VPS : `deploiement/web/entetes-securite.conf` autorise désormais le micro (`microphone=(self)`) ; vérifier l'en-tête après déploiement (DEPLOIEMENT.md, étape 5 du passage à la 0.9.8).
4. Vérifier sur appareils réels : lecture du bracelet par douchette USB, par caméra d'iPhone (ZXing) et d'Android (BarcodeDetector) ; impression sur imprimante à bracelets.
