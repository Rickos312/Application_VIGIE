# SIH – Système d'Information Hospitalier <!-- MODIFIE 1.0 SIH (20/12/2026) (avant : # VIGIE) -->

**Système d'Information Hospitalier (SIH)** – système intégré de gestion hospitalière (anciennement VIGIE) : logiciel web édité par **ERGI SYSTEMS NUMERIC** (Libreville, Gabon). <!-- MODIFIE 1.0 SIH (avant : « Veille Intelligente de Gestion des Intervenants et des Équipes ») -->

Le SIH montre en temps réel ce qui se passe dans un établissement de santé : qui travaille, où sont les patients, quels lits sont libres. Il calcule aussi la paie. Il s'utilise dans un navigateur, sur ordinateur, tablette ou téléphone. <!-- MODIFIE 1.0 SIH (avant : « VIGIE montre ») -->

> Version **1.1 – SIH** (20 décembre 2026) : tableau de bord de la direction générale (11 indicateurs en temps réel : patients, attente, lits, personnel, recettes, impayés). Barre latérale : menu du DG allégé ; pour tous, compte connecté (nom, fonction, « Se déconnecter ») tout en bas. <!-- AJOUTE 1.1 SIH (20/12/2026) ; MODIFIE 21/12/2026 : + barre latérale -->
>
> Version **1.0 – VIGIE 1** (18 décembre 2026), patch du parcours du patient : personne en charge, avance sur facture, renseignements cliniques au laboratoire, stocks de la pharmacie et du laboratoire, commandes validées par le DG. <!-- MODIFIE 1.0 (avant : Version 0.9.9, 16 décembre 2026, dossiers patients archivés et module de facturation) --> Dépôt propriété d'ERGI SYSTEMS NUMERIC, à garder privé sur GitHub. Toute diffusion doit être autorisée par la direction.

## Ajout à la 1.0 : kinésithérapeute et psychologue dans le parcours du patient (20 décembre 2026)   <!-- AJOUTE 1.0 (kiné / psy, 20/12/2026) -->

<!-- AJOUTE 1.0 (demande d'Eric du 20/12/2026) : module src/reeduc.js (nouveau) ; src/pp.js, src/caisse.js, src/comptes.js, src/transport.js, src/organisation.js, src/dossier.js, src/rdv.js ; test tests/t_kp.js -->
- **Deux nouveaux postes du parcours** (comptes `kine` et `psy`, sous-comptes de « Parcours du patient ») et deux salles « Kinésithérapie » et « Psychologie » (type examen, activées par défaut, désactivables dans Organisation).   <!-- AJOUTE 1.0 -->
- **Kinésithérapeute** : sur prescription du médecin (zone à traiter, nombre de séances), après paiement à la caisse. Dossier de kinésithérapie : renseignements du médecin en lecture seule (lecture tracée), bilan initial (douleur 0–10, force 0–5, mobilité, marche, objectifs, plan), séances (douleur avant / après), bilan de fin. Les bilans partent au médecin prescripteur (« Résultats reçus »). Séance au lit pour un patient hospitalisé, facturée.   <!-- AJOUTE 1.0 -->
- **Psychologue** : accès par orientation du médecin **ou** direct (enrôlement, caisse). Entretien initial (risque suicidaire obligatoire, PHQ-9 et GAD-7 facultatifs), séances, synthèse au médecin. **Risque élevé : message urgent au médecin** (à tous les médecins en accès direct). Notes de séance lisibles par le seul psychologue.   <!-- AJOUTE 1.0 -->
- **Tarifs** (F CFA, sans / avec CNAMGS) : bilan kiné 15 000 / 10 000, séance 10 000 / 7 000, séance au lit ou à domicile 15 000 / 10 000 ; psychologie (prise en charge CNAMGS 80 %, tarifs conventionnés décidés le 20/12/2026) : première consultation 25 000 / 17 000, suivi 20 000 / 13 000, famille ou couple 30 000 / 20 000, bilan psychologique 40 000 / 27 000. Modifiables dans Organisation > Tarifs.   <!-- AJOUTE 1.0 -->
- DG et DAF : menu **« Kinésithérapie et psychologie »** (chiffres sans nom de patient). Rendez-vous : le kiné et le psy ont leur planning. Rapports : services « Kinésithérapie » et « Psychologie ».   <!-- AJOUTE 1.0 -->
- Guide pratique d'utilisation de la 1.0 : document Claude « VIGIE 1.0 – Guide pratique d'utilisation ». Scénario 5 de `SCENARIOS_VIGIE_1.0.md`. Test : `tests/t_kp.js` (46 contrôles).   <!-- AJOUTE 1.0 -->

## Nouveautés de la 1.0 – VIGIE 1 : patch du parcours du patient (18 décembre 2026)   <!-- AJOUTE 1.0 -->

<!-- AJOUTE 1.0 (demande d'Eric du 18/12/2026) : modules src/stock.js (nouveau), src/enrolement.js, src/caisse.js, src/dossier.js, src/pp.js ; test tests/t_v1.js -->
- **Enrôlement** : partie **« Personne en charge »** dans la création du patient (nom, prénom, téléphone, e-mail, fonction ou lieu de travail / de domicile). Facultative ; si elle est remplie, le nom et un téléphone ou un e-mail sont demandés. Visible et modifiable depuis le dossier du patient (enrôlement), visible par la caisse et le médecin du patient.   <!-- AJOUTE 1.0 -->
- **Caisse : avance sur facture**. Bouton « Avance sur facture » sur la facture, même avant les prestations : reçu « Avance sur facture », argent compté dans la caisse du jour. Ensuite, mode **« Déduire de l'avance »** à l'encaissement (sans nouvel argent, jamais compté deux fois). Facture : avance versée, utilisée, solde, et **« Paiement manquant »** en rouge si le reste dépasse le solde. Annulation d'une avance non utilisée : demandée par la caisse, validée par le DAF. Page DAF : carte « Avances sur facture ».   <!-- AJOUTE 1.0 -->
- **Médecin → laboratoire / imagerie** : le service qui fait l'examen lit (sans modifier) les **renseignements cliniques** : allergies, derniers paramètres (tension, température, poids, glycémie…), examen clinique du médecin (motif, examen clinique, diagnostic) et un champ « Renseignements cliniques pour le service » rempli par le médecin en demandant l'examen. Lecture tracée.   <!-- AJOUTE 1.0 -->
- **Laboratoire : menu « Réactifs et consommables »** : liste des tarifs et du stock (produits actifs / consommables), prix d'achat, lots, péremptions, anomalies, consommation, commandes. **Chaque réactif utilisé pour un examen est décompté du stock** (saisie des résultats ; envoi bloqué si le stock est insuffisant). L'imagerie a la même page.   <!-- AJOUTE 1.0 -->
- **Pharmacie : menu « Gestion de stock »** : stock et tarifs (médicaments, réactifs, consommables), **suivi des dates de péremption** (alerte à 90 jours, lots périmés non délivrables et retirés), **anomalies** (casse, écart d'inventaire, produit défectueux, vol…), consommation par jour, mois et année (coût d'achat et valeur au tarif), achats, **médicaments restant à payer** (caisse).   <!-- AJOUTE 1.0 -->
- **Commandes de réapprovisionnement** : la pharmacie ou le laboratoire prépare la commande (articles en rupture ou sous le seuil pré-remplis) → la **DAF** (ou la facturation) l'examine et la transmet → le **DG valide** ou refuse → le service réceptionne (lot et péremption) et le stock augmente. Bon de commande imprimable, message automatique à chaque étape. DAF et DG : menu **« Stocks et commandes »** (valeur des stocks, alertes, consommations et achats du mois, anomalies).   <!-- AJOUTE 1.0 -->
- **Réductions et annulations de facture : demandées par le DAF, décidées par le DG** (les erreurs de caisse restent : caisse → DAF). Le DAF, dans « Caisse et recettes », onglet « Demandes de la DAF », demande de réduire une ligne (montant ou pourcentage), d'annuler une ligne ou toute la facture, avec un motif obligatoire. Le DG reçoit un message, valide ou refuse (avis obligatoire pour refuser) ; le DAF et la caisse sont prévenus. Ligne payée : remboursement indiqué à la caisse et déduit de la caisse. Tout est tracé (avant / après par ligne, demandeur, décideur, avis, journal) et apparaît dans la clôture de caisse et les rapports d'activité (écran et Excel).   <!-- AJOUTE 1.0 -->
- **Nuits non facturées** : onglet de « Caisse et recettes » pour le DG et le DAF, en lecture seule (patient anonymisé, service, nuits, montant estimé), avec « Demander à la caisse » de les facturer.   <!-- AJOUTE 1.0 -->
- Rapports d'activité : un paiement « Déduire de l'avance » n'est plus compté deux fois dans les recettes.   <!-- AJOUTE 1.0 -->
- Présentation de la version : `README_VIGIE_1.0.md` (aussi en zip : `README_VIGIE_1.0.zip`).   <!-- AJOUTE 1.0 -->
- Scénarios de démonstration : `SCENARIOS_VIGIE_1.0.md` (scénario 4 : décisions du DG). Tests : `tests/t_v1.js`, `tests/t_dg.js`.   <!-- MODIFIE 1.0 -->

## Nouveautés de la 0.9.9 : dossiers patients archivés et facturation (16 décembre 2026)

<!-- AJOUTE 0.9.9 (demande d'Eric du 16/12/2026) : module src/archives.js, test tests/t_facturation.js -->
**CNAMGS à 80 % et deux assurances par venue** (demande d'Eric du 16/12/2026, `src/caisse.js`) :   <!-- AJOUTE 0.9.9 -->
- la **CNAMGS est un organisme de la liste des assurances**, en tête, à **80 %** (taux modifiable par l'administrateur dans Parcours patient > Organisation ; nom non modifiable) ;   <!-- AJOUTE 0.9.9 -->
- la caisse **coche une ou deux assurances** (par exemple CNAMGS + une complémentaire), chacune avec son n° (le n° CNAMGS de la fiche est pré-rempli ; un n° saisi est reporté dans la fiche) ;   <!-- AJOUTE 0.9.9 -->
- **calcul de chaque prestation** (consultation, examens, nuits, soins, médicaments) : si la CNAMGS est cochée, la ligne est au **tarif avec CNAMGS** et la CNAMGS en paie 80 % ; la complémentaire paie son taux **de ce qui reste** ; le patient paie le solde. Exemple : prise de sang au tarif CNAMGS 5 000 F → CNAMGS 4 000 F, AXA 70 % de 1 000 F = 700 F, patient 300 F ;   <!-- AJOUTE 0.9.9 -->
- le **tarif suit l'assurance** : plus de choix « sans / avec CNAMGS » à la main sur chaque ligne ; les lignes déjà payées ne changent jamais ;   <!-- AJOUTE 0.9.9 -->
- facture, reçu, annulation, clôture de caisse, page du DAF (« Part des assurances à réclamer par organisme », CNAMGS comprise), rapports d'activité et module Facturation suivent ce calcul.   <!-- AJOUTE 0.9.9 -->

**Correction (messagerie)** : les messages automatiques de niveau « info » (rendez-vous, résultats, transport, facturation) bloquaient l'affichage de la page Messages ; ils s'affichent désormais comme des messages normaux (`src/patches_099.py`). Défaut trouvé par le test en conditions réelles sur la démo de test.   <!-- AJOUTE 0.9.9 -->

**Dossier patient archivé, consultable à 3 endroits** (menu **Dossiers patients**). Une venue est « En cours » jusqu'à la sortie du patient, puis « Archivée ».

| Qui | Ce qu'il voit | Ce qu'il peut faire |
|---|---|---|
| **Médecin traitant** | Le dossier médical complet de ses patients, toutes les venues : paramètres, consultations (motif, examen clinique, diagnostic, CIM-10, conduite à tenir), examens demandés et résultats (laboratoire, radiologie, scanner, IRM, pièces jointes), ordonnances, hospitalisation, traitements donnés, sortie | Imprimer le dossier ; **donner un rendez-vous** ; ouvrir le dossier médical de la dernière venue |
| **DAF** | Le dossier du patient avec toute la facturation : actes réalisés, facture ligne par ligne (tarif, parts CNAMGS et assurance, part du patient), reçus, restes dus | Imprimer ; ouvrir le dossier de facturation de chaque venue |
| **Responsable de facturation** (nouveau compte, grand compte Administration) | Comme le DAF | Comme le DAF |

Secret médical : le DAF et le responsable de facturation voient les **actes** (consultation, examen, ordonnance, hospitalisation) mais pas leur contenu clinique (diagnostics, résultats, comptes rendus).

**Module Facturation** (menu **Facturation**, DAF et responsable de facturation) :

- tableau de bord : total des prestations, encaissé, impayés, à réclamer à la CNAMGS et aux assurances ;
- un dossier de facturation par venue ; filtres : à compiler, avec manquants, impayés, à signer, signés, envoyés ; recherche par nom, identifiant, n° CNAMGS ou médecin ;
- **manquants** détectés par VIGIE (reste à payer, résultat d'examen absent, médicaments de l'ordonnance non chiffrés, nuits non facturées, n° CNAMGS ou n° d'adhérent absent, compte rendu de consultation absent) et manquants notés à la main, puis « Réglé » ;
- le responsable de facturation **compile** le dossier (avertissement s'il reste des manquants) ; le **DAF le signe** (signature électronique : nom, date, empreinte de contrôle de la facture ; une facture modifiée après la signature est signalée et doit être recompilée) puis **l'envoie** à qui de droit : CNAMGS, assurance, médecin traitant, direction générale, patient, autre. Le médecin traitant et la direction reçoivent un message dans VIGIE ; les autres envois sont notés (courrier, remise en main propre, e-mail) avec le dossier imprimé ;
- relance de la caisse pour un reste à payer ; impression du dossier de facturation, signature comprise ;
- chaque action est écrite dans l'historique du dossier et dans le journal ; chaque ouverture est tracée dans le dossier du patient.

**Rendez-vous** : on les prend à l'**enrôlement**, chez l'**infirmière** et chez le **médecin** (le médecin dans son propre planning). Bouton **Donner un rendez-vous** dans la fiche du patient (parcours), dans le dossier médical et dans le dossier patient archivé : le patient est déjà choisi, on choisit le médecin, le jour et un créneau libre.

## Nouveautés de la 0.9.8 : comptes en arborescence (12 décembre 2026)

<!-- AJOUTE 0.9.8 -->
Une seule page **Comptes** (Paramètres > Gérer les comptes, ou Administration > Ouvrir la création des comptes) remplace les trois anciens formulaires de création (Comptes de l'équipe, Organisation du parcours, Administration), supprimés du code. Module `src/comptes.js`, modifications du code d'origine `src/patches_098.py`, test `tests/t_comptes.js`.

| Grand compte | Sous-comptes |
|---|---|
| Administration | DG, RH, DAF, Autre |
| Parcours du patient | Bureau d'enrôlement, Caisse, Médecin, Major, Infirmier, Labo, Hospitalisation, Pharmacie, Ambulancier, Brancardier, Autre |
| Contrôle hygiène qualité | DT, Technicien de surface, Électricien, Plomberie, Informaticien, Frigoriste, Autre |

**Règles**
- Seul l'**administrateur** crée les comptes. Son propre compte est créé à l'étape 1 de la création de l'hôpital ; il n'apparaît pas dans l'arborescence.
- Chaque compte est rattaché à une personne du fichier du personnel (règle de la 0.9.4). <!-- MODIFIE 14/12/2026 --> Pour **chaque compte**, l'administrateur saisit la personne (civilité, prénom, nom) : sa fiche du personnel est créée en même temps que le compte (service et fonction du poste), et la RH la complète ensuite. Le choix d'une personne dans la liste du Personnel est supprimé. Si une fiche porte déjà exactement ce prénom et ce nom, le compte y est rattaché (jamais de doublon de fiche). La RH garde la main sur la fiche : la page Comptes ne change ni le service ni la fonction d'une fiche existante.
- Cartes des 3 grands comptes : photo sans texte par-dessus ; titre, nombre de comptes, description et sous-comptes sous la photo.
- Un seul compte DG actif à la fois.
- **Autre** : l'intitulé du poste est saisi à la main, avec son service.

**Informations propres à certains sous-comptes**

| Sous-compte | Informations | Ce qu'il fait dans VIGIE 0.9.8 |
|---|---|---|
| Médecin | Grade (Professeur ou Généraliste), spécialité, quote-part (25 000 F pour un Professeur, 15 000 F pour un Généraliste par défaut, réglables sur la page et modifiables pour chaque médecin) | Sans service. Sa spécialité lui donne sa salle de consultation ; si elle n'existe pas dans le parcours, elle est ajoutée. |
| Labo | Prise de sang, radiologie, scanner ou IRM | Prise de sang : salle du laboratoire ; radiologie, scanner, IRM : salle de l'imagerie. |
| Major, Infirmier | Service, obligatoire | Le major garde ses droits (présence, borne, congés, lits) ; l'infirmier voit l'hospitalisation et les lits. |
| Bureau d'enrôlement | — | Salle d'accueil (création du patient) et salle d'admission (sortie). |
| Caisse | — | Salle d'admission (formalités et caisse), en attendant une case Caisse. |
| Hospitalisation, Pharmacie | — | Comme avant. |
| Responsable de facturation (Administration) | — | <!-- AJOUTE 0.9.9 --> Pages « Facturation » et « Dossiers patients » : compile les dossiers de facturation, note les manquants, relance la caisse ; le DAF signe et envoie. |
| DAF, Ambulancier, Brancardier, Contrôle hygiène qualité, Autre | — | Connexion et messagerie ; leurs fonctions propres viendront plus tard. |

**Création de l'hôpital** : l'assistant garde 3 étapes (Votre hôpital, Les comptes, Vérification).
- Étape 2 : les 3 grands comptes s'affichent sur des photos VIGIE ; un clic ouvre les sous-comptes, où l'on saisit le nom des personnes ; un bouton ramène aux 3 grands comptes. Le DG est obligatoire.
- À la fin, on **entre directement dans l'hôpital** : plus de choix de formule ni de paiement. L'hôpital reste en attente jusqu'à sa validation par ERGI SYSTEMS NUMERIC (contrôle fait par le serveur, inchangé) ; l'abonnement est enregistré par ERGI dans sa console.
- La fenêtre **Accès de votre équipe** donne les mots de passe provisoires, rangés par grand compte et par sous-compte ; elle est imprimable. Chacun choisit son mot de passe à la première connexion.

**Supprimé du code** : l'ancien tableau de l'étape 2 (DG, RH, chefs de service, majors), la case « Parcours patient complet », les pages de formule et de paiement, la page « Comptes de l'équipe » (`vEquipe`, `ajouterCompte`), la carte « Créer un compte » de l'Administration (`VG.ajouter`) et celle de l'organisation du parcours (`PP.creerCompte`).

**Anciens postes** : on ne crée plus de chef de service, de secrétariat médical, d'accueil ni d'admission. Les comptes existants de ces postes se connectent toujours ; la page Comptes les liste à part.

### Étape 1 (14 décembre 2026) : enrôlement, caisse, bracelet et double scan

<!-- AJOUTE 0.9.8 -->
Modules `src/enrolement.js` et `src/caisse.js`, test `tests/t_patient.js` (circuit complet sur 6 postes).

**Enrôlement** : un seul poste et une seule case du parcours regroupent l'accueil et le bureau d'admission (refonte du 14/12/2026). Plus de case Admission ni de choix « deux services séparés » ; les anciens comptes Accueil et Admission se connectent toujours et travaillent dans la case Enrôlement. La sortie se fait aussi par l'enrôlement.

**Fiche patient** (bouton « Nouveau patient (fiche) » dans la case Enrôlement)
- Fiche patient : sexe, nom, prénom, date et lieu de naissance, profession, n° CNAMGS, téléphone, e-mail, type de consultation (Généraliste ou Professeur), médecin attribué avec le coût de sa prestation (quote-part).
- « Enregistrer et générer le QR code » : VIGIE crée à la fois **le bonhomme**, **le bracelet** (code-barres de l'identifiant, nom, date de naissance) et **le parcours** ; **le patient part aussitôt à la caisse**.
- Bracelet : code-barres Code 128, lisible par toutes les douchettes et par la caméra des téléphones et tablettes ; impression au format bracelet (200 × 25 mm).

  | 01 | 03 97 | CHUL | 14 12 26 | 001 |
  |---|---|---|---|---|
  | sexe (01 masculin, 02 féminin) | mois et année de naissance | code de l'hôpital | date d'enregistrement | numéro du jour |

  Le numéro du jour vient du compteur partagé du parcours : deux patients n'ont jamais le même identifiant. Le code de l'hôpital (initiales par défaut) se règle dans Parcours patient > Organisation.
- Doublon refusé (même n° CNAMGS, ou même nom, prénom et date de naissance). Recherche par identifiant, n° CNAMGS, téléphone ou nom ; dossier avec toutes les venues ; nouvelle venue d'un patient déjà connu.
- Patient sans fiche (urgence, identité inconnue) : saisie rapide dans la salle d'accueil ; « Compléter sa fiche » ensuite.
- Le nom du patient est visible de tous les services qui le prennent en charge ; sa date de naissance et son n° CNAMGS, seulement de l'enrôlement, de la caisse et de son médecin. Le contenu médical suit les droits décrits à l'étape 2.

**Le dossier suit le bonhomme** : chaque déplacement est noté dans la venue du patient (trajet).

**Double scan du bracelet, à chaque déplacement** (demande du 14/12/2026)
- Le **trajet** commence quand le service précédent envoie le bonhomme (plus de scan « à la sortie »).
- **1er scan** sur la borne du service suivant : **arrivée** (fin du trajet, début de l'attente).
- **2e scan** : **prise en charge** (fin de l'attente). Le bouton « Prendre en charge » reste en secours ; une arrivée sans scan est alors comptée à la prise en charge.
- Même principe pour la caisse, les paramètres, la consultation, le laboratoire, l'imagerie, l'hospitalisation, la pharmacie et le retour à l'enrôlement pour la sortie.
- **Mode borne** (bouton du parcours) : écran plein laissé ouvert dans le bureau du service, avec une douchette USB ou la caméra d'une tablette ou d'un téléphone. Chaque scan est traité tout seul (couleur et son : arrivée, prise en charge, déjà pris en charge, pas pour ce service, bracelet inconnu) ; listes « En route vers vous » et « Arrivés, en attente ».
- Le dossier garde, pour chaque service : heure d'envoi, trajet, heure d'arrivée (scan), attente, prise en charge.

**Caisse** (nouvelle case Caisse du parcours)
- Facture de la venue : consultation (enrôlement), examens (le médecin coche « le patient passe d'abord à la caisse », puis la caisse l'envoie au labo sans redemander les examens), médicaments (chiffrés par la pharmacie, remis seulement après paiement), nuits et soins d'hospitalisation. Tarif vide : « tarif à fixer ».
- Les 4 fonctions :
  1. **Encaisser** (espèces, mobile money, carte, chèque, prise en charge CNAMGS) avec un **reçu** numéroté et imprimable à chaque paiement.
  2. **Annuler** un paiement saisi par erreur : le caissier demande avec un motif, le **DAF** valide ou refuse ; tout est dans le journal. La ligne redevient à payer.
  3. **Clôturer la caisse** du jour : totaux par mode de paiement, annulations déduites, espèces attendues et comptées, écart ; nouvelle session.
  4. **Règle des nuits** (réglage) : une nuit à chaque minuit passé dans le lit, ou par tranche de 24 h commencée ; lit standard ou VIP ; une nuit n'est jamais facturée deux fois.
- Le service concerné est prévenu à chaque paiement : « Payé » sur le patient dans sa salle et message automatique (médecin, laboratoire, imagerie, pharmacie, hospitalisation ; bureau d'enrôlement quand tout est payé avant la sortie). Sortie avec un reste à payer : renvoi à la caisse ou sortie avec reste dû enregistré.
- Page **Caisse et recettes** du DAF (le DG la consulte) : annulations à valider, recettes du jour par service, **examens payés du jour (sans / avec CNAMGS, part CNAMGS à réclamer)**, session en cours, clôtures, derniers reçus, restes dus.
- **Tarifs** (Parcours patient > Organisation, administrateur) : examens (**deux tarifs : sans CNAMGS et avec CNAMGS**), nuit en lit standard et VIP, soin infirmier, règle des nuits, code de l'hôpital.
- <!-- AJOUTE 14/12/2026 --> **Tarif des examens sans / avec CNAMGS** : quand le médecin demande un examen, le patient revient à la caisse. La caisse voit chaque examen demandé et le médecin qui l'a demandé, avec le n° CNAMGS du patient, et choisit le tarif (« sans CNAMGS » par défaut, « avec CNAMGS » sur présentation de la carte). Le tarif choisi est écrit sur la ligne de la facture (dossier du patient), sur le reçu (avec la part CNAMGS non payée par le patient), dans le journal, à la clôture de caisse (tableau Examens) et sur la page du DAF. Une ligne payée ne change plus de tarif ; une annulation validée retire l'examen du bilan. Tarifs proposés par défaut (F CFA, sans / avec) : prise de sang 10 000 / 5 000, radiographie 20 000 / 12 000, échographie 25 000 / 18 000, scanner 35 000 / 26 500, IRM 45 000 / 38 000. Test : `tests/t_tarifs.js`.
- <!-- AJOUTE 14/12/2026 --> **Nuits et soins sans / avec prise en charge** : comme les examens, chaque nuit et chaque soin infirmier d'hospitalisation a deux tarifs ; la caisse choisit sur la ligne de la facture (« sans prise en charge » par défaut). Tarifs par défaut (F CFA, sans / avec) : nuit en lit standard 15 000 / 10 000, nuit en lit VIP 25 000 / 18 000, soin infirmier 5 000 / 3 000 (modifiables dans Parcours patient > Organisation). Le tarif et la part CNAMGS sont sur la facture, le reçu, la clôture de caisse (tableau Hospitalisation), le message au DAF et la page du DAF. Test : `tests/t_tarifs.js`.
- <!-- AJOUTE 14/12/2026 --> **Ambulancier et brancardier** (`src/transport.js`) : page « Parcours patient » avec le panneau Brancardage / Ambulance. **1er scan du bracelet** : fiche de transport, « Envoyer vers » (liste de toutes les étapes du parcours du patient, et la sortie), moyen (brancard, fauteuil roulant, lit, à pied ; ambulance pour l'ambulancier) ; le patient est envoyé aussitôt (« en route » chez le service, message automatique). **2e scan** : arrivée, **temps de trajet** enregistré (dossier du patient, journal des transports, journal de l'hôpital) ; le service voit le patient « arrivé, en attente ». L'agent ne déplace que le patient qu'il transporte, voit son nom seulement pendant le transport (vérification d'identité), jamais la facture ni le dossier médical ; un patient déjà pris en charge par un autre agent est refusé ; sortie refusée s'il reste à payer ; examens payés à la caisse emmenés au laboratoire sans être refacturés. Test : `tests/t_transport.js`.
- <!-- AJOUTE 14/12/2026 --> **Tickets d'intervention du Contrôle hygiène qualité** (`src/tickets.js`, page « Interventions » dans le menu de tous les comptes, page d'arrivée du Contrôle hygiène qualité). Inspiré de GLPI, Jira Service Management et Zendesk, en simple : un service **demande** (objet, lieu, métier : électricité, plomberie, froid, informatique, hygiène, autre ; priorité urgente / haute / normale / basse avec délais cibles) ; le ticket arrive dans la **file du métier** et chez le DT ; un technicien le **prend** (ou le DT l'**attribue**), **démarre** l'intervention (compteur), peut la mettre en **pause** (motif ; le temps ne court plus) et la **termine** avec un compte rendu obligatoire ; le **demandeur** (ou son service) confirme : **satisfait** → ticket clos avec une note de 1 à 5, **pas satisfait** → ticket rouvert et renvoyé au technicien. Compteurs : délai d'intervention, temps de réalisation (pauses déduites), durée totale, retard par rapport aux délais cibles. Tableau de bord : ouverts, en cours, en retard, à confirmer, délai et temps moyens, satisfaction moyenne. Le DG voit tout en lecture. Messages automatiques à chaque étape. Test : `tests/t_tickets.js`.
- <!-- AJOUTE 14/12/2026, cahier des charges §3.1 --> **Rendez-vous et plannings** (`src/rdv.js`, page « Rendez-vous ») : planning de consultation de chaque médecin (jours, heures, durée d'un créneau ; 08:00–16:00, 20 min par défaut) ; rendez-vous pris par l'enrôlement, la secrétaire médicale ou le médecin lui-même (dans son planning) ; patient connu ou nouveau (nom, téléphone) ; le médecin est prévenu ; le jour venu, l'enrôlement enregistre l'arrivée (venue créée, patient envoyé à la caisse), l'absence ou l'annulation (motif). DG et administrateur : chiffres sans nom de patient.
- <!-- AJOUTE 14/12/2026, §3.2 --> **Suivi des traitements et historique complet** (`src/traitements.js`) : l'infirmier ou le service d'hospitalisation du patient coche chaque prise de l'ordonnance « Donné » ou « Non donné » avec un motif (refus, patient absent, à jeun, rupture de stock, contre-indication, autre) ; le médecin du patient ouvre l'« Historique complet » : toutes les venues dans l'ordre chronologique (arrivée, déplacements, transports, paramètres, consultations, examens, résultats, ordonnances, traitements, sortie), imprimable ; chaque ouverture est tracée dans le dossier.
- <!-- AJOUTE 14/12/2026, §3.3 --> **Assurances et mutuelles** (`src/caisse.js`) : l'administrateur règle les organismes et leur taux (ASCOMA, Gras Savoye, AXA, NSIA, Ogar à 80 % proposés ; ajout, désactivation) dans Parcours patient > Organisation ; la caisse rattache la venue à un organisme et note le n° d'adhérent (proposé à la venue suivante) ; la part de l'organisme est déduite de chaque ligne à payer, après le tarif CNAMGS (complémentaire) ; facture, reçu, clôture de caisse et page du DAF (« Part des assurances à réclamer par organisme »).
- <!-- AJOUTE 14/12/2026, §3.4 --> **Rapports d'activité et tableaux de bord** (`src/rapports.js`, page « Rapports d'activité ») : par jour, semaine (lundi → dimanche) ou mois : patients (venues, nouveaux dossiers, hommes / femmes, sorties par issue), consultations par médecin et par service, examens par type, hospitalisations (entrées, journées, durée moyenne, taux d'occupation des lits), recettes (par service, par mode, part CNAMGS et part des assurances à réclamer). Imprimable, export Excel (CSV). DG, administrateur et DAF : tout l'hôpital ; chef de service et major : leur service, sans les recettes. Aucun nom de patient.

**Données de santé** : le dossier (nom, naissance, n° CNAMGS) est enregistré avec les données de l'hôpital. Le nom est visible des services qui prennent en charge le patient (pas de la direction) ; date de naissance et n° CNAMGS, seulement de l'enrôlement, de la caisse et du médecin. Avant la mise en ligne : déclaration à la CNPDCP (à faire). Le journal des accès au dossier médical est en place depuis l'étape 2.

### Démonstration en ligne (Netlify)

<!-- AJOUTE 0.9.8 -->
Dossier `demo-netlify/` : la même application, avec une base de démonstration partagée entre les postes (fonction Netlify `netlify/functions/fs.mjs`, stockage Netlify Blobs) à la place de Firebase. Hôpital fictif « Clinique VIGIE Démo », 27 comptes : un compte pour chaque poste de la page Comptes (dont RH, postes « Autre », scanner, IRM, ambulancier, brancardier et Contrôle hygiène qualité depuis le 14/12/2026), mot de passe commun ; page `/__demo` (comptes, parcours à tester, remise à zéro). Données fictives seulement.

```bash
python3 outils/demo_netlify.py                       # assemble demo-netlify/site depuis app/
cd tests && node demo_graine.js ../app && cd ..      # base de départ (hôpital fictif, comptes, tarifs)
cd demo-netlify && npx netlify-cli deploy --prod     # mise en ligne (compte Netlify d'ERGI)
```

### Étape 2 (14 décembre 2026) : dossier médical

<!-- AJOUTE 0.9.8 étape 2 -->
Module `src/dossier.js`, test `tests/t_dossier.js` (circuit enrôlement → caisse → paramètres → médecin → caisse → laboratoire → médecin → pharmacie).

Le dossier ouvert à l'enrôlement suit le patient ; chaque service l'enrichit.

**Prise des paramètres** (nouvelle case du parcours, entre la caisse et la consultation)
- La caisse envoie d'abord le patient à la « Prise des paramètres » quand l'hôpital a un compte Infirmier et que les paramètres ne sont pas encore pris ; sinon directement au médecin.
- L'infirmier saisit tension, pouls, température, fréquence respiratoire, saturation, poids, taille (IMC calculé), glycémie, douleur et ses observations. Une valeur impossible est refusée, une valeur inhabituelle s'affiche en orange.
- Puis « Envoyer vers Consultation… ». Le médecin peut aussi prendre les paramètres ; l'infirmier les reprend en hospitalisation.

**Dossier médical** (bouton « Dossier médical » du médecin)
- À gauche, la synthèse : allergies (en rouge), antécédents (médicaux, chirurgicaux, gynéco-obstétricaux, familiaux, traitements, mode de vie), derniers paramètres, autres consultations de la venue, venues précédentes.
- À droite, la consultation : motif, histoire de la maladie, examen clinique, diagnostic avec code CIM-10 facultatif, conduite à tenir. La saisie est gardée quand on ouvre une autre fenêtre (antécédents, dictée, ordonnance).
- **Examens et résultats** : examens demandés (en glissant le patient sur le laboratoire ou l'imagerie) et résultats reçus.
- **Ordonnance** : en-tête pré-rempli (logo, nom et coordonnées de l'établissement, service, médecin, grade, spécialité, **N° d'Ordre**, patient, âge, poids, allergies, date, numéro d'ordonnance), lignes médicament, posologie, durée, quantité, mentions ; enregistrée dans le dossier et imprimée.
- **Dictaphone** : le médecin enregistre sa voix (10 minutes au plus), l'écoute, puis la joint au dossier. L'audio reste dans VIGIE : aucun service de transcription extérieur.

**N° d'Ordre des médecins** : champ du compte Médecin (création de l'hôpital et page Comptes) ; pour un médecin déjà créé, bouton « N° d'Ordre » sur la page Comptes (administrateur).

**Résultats du laboratoire et de l'imagerie** : « Saisir les résultats » (un résultat par examen, compte rendu, fichiers PDF, JPG, PNG ou WEBP de 2 Mo au plus ; pas de DICOM). Ils partent au médecin prescripteur : message automatique, encadré « Résultats reçus » dans son parcours, jeton « Résultats » sur le patient.

**Pharmacie** : « Chiffrer les médicaments » affiche la dernière ordonnance et les allergies, et pré-remplit les lignes (médicament et quantité) ; la pharmacie ajoute les prix.

**Fichiers** (dictées, comptes rendus) : enregistrés en ligne avec les données de l'hôpital, en documents de 700 Ko, et gardés sur le poste (IndexedDB). Coupure de connexion : le fichier reste sur le poste et part automatiquement au retour du réseau.

**Qui voit quoi** : le médecin du patient (ou de sa salle) voit tout le dossier médical ; l'infirmier de sa salle, les paramètres, les allergies et l'ordonnance ; le laboratoire et l'imagerie, leurs examens ; la pharmacie, l'ordonnance et les allergies. L'administration, la caisse et l'enrôlement ne voient rien du contenu médical. Chaque ouverture du dossier médical est tracée (qui, quand).

## Nouveautés de la 0.9.7 : reconnaissance faciale (7 décembre 2026)

<!-- AJOUTE 0.9.7 -->
| Problème (jusqu'à la 0.9.6) | Correction (0.9.7) |
|---|---|
| Chaque visage est chiffré avec une clé propre au navigateur qui l'a enregistré. Un seul visage enregistré sur un autre appareil (ou après effacement des données du navigateur) faisait échouer le déchiffrement de tous : la borne passait au QR code pour tout le monde, avec le message trompeur « module de reconnaissance faciale indisponible ». | Chaque visage est déchiffré séparément : les visages illisibles sont ignorés, les autres restent reconnus. Le journal liste les agents dont le visage est à réenregistrer **sur cette borne**. Si aucun visage du service n'est lisible, la borne affiche la vraie raison. Test : `tests/t_097.js`. |

À retenir : **enregistrez les visages sur la borne qui servira au pointage**. Un visage enregistré sur un autre ordinateur ne peut pas y être lu (protection des données biométriques).

## Nouveautés de la 0.9.6 : montée en charge (3 décembre 2026)

<!-- AJOUTE 0.9.6 -->
Objectif : des hôpitaux de plusieurs milliers d'agents (essai automatique à 5 000 agents : `VIGIE_N=5000 node t_charge.js ../app`).

| Problème (jusqu'à la 0.9.5) | Correction (0.9.6) |
|---|---|
| Tout l'hôpital dans **un seul document Firestore limité à 1 Mo** : envoi refusé au-delà d'environ 2 000 agents ; dès 900 Ko, seuls les 200 derniers pointages partaient en ligne | Hôpital découpé en **morceaux** d'environ 60 Ko (`src/charge.js`) : un noyau (comptes, établissement, réglages, journal, index) et des documents `hopitaux/<id>--m--…`. Seuls les morceaux modifiés sont envoyés |
| Chaque ordinateur **retéléchargeait tout l'hôpital toutes les 15 s** | Un petit document « signal » annonce les changements : rien n'est téléchargé tant que rien ne change, puis seulement les morceaux modifiés |
| Pointages conservés sans fin (10 000 par jour pour 5 000 agents) | Pointages de plus de 14 jours (retards : 400 jours) **archivés en ligne** (`hopitaux/<id>--arch--…`) ; la paie n'en a pas besoin |
| localStorage limité à 5 Mo : **au-delà de 150 à 200 photos, l'enregistrement local échouait sans message** | Les gros hôpitaux sont enregistrés dans **IndexedDB** (plusieurs centaines de Mo) |
| Statut de chaque agent calculé en parcourant tous les pointages : 3,6 s par affichage pour 5 000 agents | **Index des pointages par agent** : 6 ms pour 5 000 agents, tableau de bord en 0,45 s |
| Service d'authentification : calcul du mot de passe bloquant (10 à 20 connexions par seconde au plus) | Calcul **asynchrone** sur tous les processeurs du serveur |

Compatibilité : les hôpitaux enregistrés avant la 0.9.6 sont lus tels quels et passent au nouveau format au premier envoi. Le service d'authentification et la console ERGI lisent les comptes dans le noyau, comme avant ; la console rebâtit l'hôpital complet (`console/morceaux.js`).

## Complément du 3 décembre 2026 : légal, Google et visiteurs

<!-- AJOUTE 03/12/2026 -->
- **Mentions légales** : nouvelle page `app/mentions-legales.html` (éditeur, RCCM, siège, directeur de la publication, hébergeurs, propriété intellectuelle OAPI, données personnelles loi n° 001/2011 / CNPDCP, droit OHADA). Lien « Mentions légales » dans tous les pieds de page.
- **Google** : description, image d'aperçu des liens partagés (`apercu.jpg`), icônes (`favicon-32.png`, `apple-touch-icon.png`, `icone-512.png`), `robots.txt` et `sitemap.xml`. Les photos ont un texte alternatif.
- **Visiteurs** : page d'erreur `404.html` aux couleurs de VIGIE (Nginx ne renvoie plus l'accueil pour une adresse inconnue) ; bouton « Se connecter » de l'accueil plus lisible.
- Test : `tests/t_legal.js`.

## Nouveautés de la 0.9.5 : version officielle (2 décembre 2026)

<!-- AJOUTE 0.9.5 -->
- **Fin de la démonstration.** Il n'y a plus d'hôpital de démonstration :
  - plus de comptes ni de données fictifs ;
  - plus de bouton de rechargement ;
  - le mot de passe « demo » n'ouvre plus rien.
  L'écran de connexion garde seulement le nom de l'hôpital, l'identifiant, le mot de passe, « Se connecter » et « Mot de passe oublié ? ».
- **Paiement** (supprimé en 0.9.8 : plus de formule ni de paiement à la création de l'hôpital).
  - Plus aucune mention de démonstration.
  - L'hôpital est activé « après validation par ERGI SYSTEMS NUMERIC ».
  - En attendant, seul l'administrateur peut se connecter, avec un bandeau ; les autres comptes sont refusés par le serveur.
- **Mots de passe.**
  - Un mot de passe provisoire doit être changé dès la première connexion : 12 caractères au moins, lettres et chiffres, saisi deux fois.
  - « Changer mon mot de passe » est proposé à chaque compte.
  - « Mot de passe oublié ? » renvoie vers l'administrateur VIGIE de l'établissement.
  - Les mots de passe provisoires créés par l'administrateur ou par ERGI sont tous à changer.
  - Le journal ne contient jamais de mot de passe.
- **Droits par rôle.**
  - Chaque compte ne voit que ses pages. Une page absente du menu est refusée, même par un autre chemin.
  - Les pages en consultation seule affichent un bandeau ; leurs champs sont grisés et leurs boutons de modification masqués.
  - L'administrateur n'a plus Rapports, Paie ni Congés. Le directeur consulte tout sans rien modifier. La RH n'a plus Paramètres, Parcours ni Administration.
- **Borne.**
  - « Pointage par le responsable » remplace la simulation. Le pointage est marqué « pointé par [nom du compte] ».
  - Plus d'empreinte digitale.
  - Une borne peut couvrir plusieurs services, par exemple « Borne de l'administration ».
  - La RH pointe seulement les services administratifs.
  - Case « Dispensé de pointage » dans la fiche du directeur général, réservée à la RH.
- **Départs.**
  - Aucune fiche ni aucun compte avec un historique n'est supprimé.
  - La RH enregistre la date et le motif de sortie. Le compte est alors désactivé à cette date, et le badge refusé à la borne.
  - L'administrateur désactive un compte avec un motif et peut le réactiver.
  - Un filtre « Anciens comptes / personnel sorti » montre les comptes désactivés et les personnes sorties.
  - Seul un compte jamais utilisé peut être supprimé.
- **Messagerie.**
  - Séparateurs « Aujourd'hui », « Hier », le jour, ou la date complète.
  - Heure d'envoi à côté de chaque message.
  - Au survol, ou par appui long sur téléphone, la date et l'heure complètes et, pour l'expéditeur, qui a lu et quand.
- **Couleurs de présence.**
  - Orange « En retard » tant que les heures ne sont pas faites.
  - Puis vert « Présent » pendant le « délai avant passage en heures sup » (30 min, réglable dans Paramètres).
  - Puis jaune « Heures sup ».
  - Puis rouge « À relever ».
  - Les heures sup sont comptées depuis la fin des heures de l'équipe.
- **Code en couleurs** : commentaires en vert, sécurité en rouge, code en gris (voir « Lire le code en couleurs »).

## Nouveautés de la 0.9.4 (2 décembre 2026)

- **Heure réelle** : l'heure simulée (curseur et bouton « Maintenant ») est supprimée. VIGIE n'utilise que la date et l'heure de l'ordinateur ; le tableau de bord se met à jour chaque minute, et les pointages des jours précédents ne comptent plus pour aujourd'hui.
- **Service, fonction, poste et statut** : quatre informations distinctes dans la fiche du personnel. Service = lieu de travail ; fonction = métier ou spécialité ; poste = responsabilité hiérarchique ; statut = titulaire, contractuel, vacataire, interne, externe / stagiaire (« interne » et « externe » ne sont plus des fonctions). Exemple : Dr Paul MBA, service Cardiologie, fonction Cardiologue, poste Chef de service. Nouvelles listes : 55 services en 4 pôles, 75 fonctions, 7 postes. Les anciennes fiches sont converties automatiquement (« Infirmier·ère interne » → fonction Infirmier diplômé d'État, statut Interne).
- **Tout compte est rattaché à une personne connue de la RH** : chaque compte (DG, DRH et administrateur compris) est lié à une fiche du personnel. Pour créer un compte, l'administrateur saisit la personne (civilité, prénom, nom) : sa fiche est créée en même temps que le compte, ou le compte est rattaché à la fiche existante du même prénom et du même nom (14/12/2026 : le choix dans la liste du Personnel est supprimé). Les comptes des hôpitaux existants reçoivent leur fiche automatiquement.
- **Création de l'hôpital** : comptes du DG, de la DRH, des chefs de service, des majors et de l'administrateur, chacun avec sa fiche (nom, service, fonction, poste). Case **« Parcours patient complet »** : cochée, VIGIE crée aussi les comptes de l'accueil, des admissions, du secrétariat médical, des consultations, du laboratoire, de l'imagerie, de la pharmacie et de l'hospitalisation. *Remplacée en 0.9.8 par les 3 grands comptes.*

## Fonctions

| Module | Ce qu'il fait |
|---|---|
| Personnel | Fiches, services, équipes, import Excel ou CSV, badges avec QR code signé |
| Pointage | Borne avec reconnaissance du visage (empreinte chiffrée, aucune photo conservée), puis QR code du badge |
| Présence | Tableau de bord en direct : présents, retards, heures sup, relèves, sous-effectifs par service |
| Absences et rapports RH | Registre pour la paie, retards, absents récurrents, exports CSV |
| Parcours patient | Enrôlement (fiche, identifiant, bracelet à code-barres), caisse, consultation, examens, hospitalisation, pharmacie, sortie ; double scan du bracelet (trajet, attente) et mode borne ; temps d'attente avec alertes |
| Dossier médical | Paramètres (infirmier, avant le médecin), antécédents et allergies, consultation structurée (CIM-10), dictaphone joint au dossier, ordonnance imprimable avec en-tête et N° d'Ordre, résultats du laboratoire et de l'imagerie (comptes rendus, fichiers de 2 Mo au plus) envoyés au médecin prescripteur |
| Caisse | Facture, reçus, annulations validées par le DAF, clôture de caisse, règle des nuits, tarifs, page Caisse et recettes |
| Lits | Chaque service déclare ses lits, le major confirme ; libres en vert, occupés en rouge |
| Paie et congés | Bulletins calculés à partir des heures pointées (CNSS, CNAMGS, IRPP, TCS), avances, livre de paie, congés |
| Messagerie | Messages entre postes, avec priorité |
| Administration | Comptes en arborescence (Administration, Parcours du patient, Contrôle hygiène qualité), sauvegarde, synchronisation, journal des connexions |

## Mise en ligne

VIGIE tourne sur le **VPS d'ERGI** (Hostinger), en conteneurs Docker, **indépendante de MbIA** (son propre Caddy, ses propres réseaux, sa propre console) ; un frontal neutre aiguille les ports 80/443 entre les applications. Guide complet, étape par étape : **[DEPLOIEMENT.md](DEPLOIEMENT.md)**. Chaque envoi sur la branche `main` lance les tests puis le déploiement automatique (`.github/workflows/deploiement.yml`).

## Organisation du dépôt

```
app/                Application assemblée (publiée par le conteneur vigie-web) : index.html, models/, vendor/
                    + pages et fichiers publics écrits à la main (03/12/2026) : mentions-legales.html, 404.html, robots.txt, sitemap.xml, icônes, apercu.jpg
src/                Sources des modules et script d'assemblage de app/index.html (0.9.4 : patches_094.py, organisation.js ; 0.9.5 : patches_095.py, officiel.js ; 0.9.6 : patches_096.py, charge.js ; 0.9.7 : patches_097.py ; 0.9.8 : patches_098.py, comptes.js, enrolement.js, caisse.js, dossier.js)
tests/              Tests automatiques (Playwright) : non-régression, parcours, paie, synchronisation, XSS, sécurité
test-local/         Environnement de test local : VIGIE sans Firebase, base imitée partagée entre postes, panneau de test (voir test-local/LISEZMOI.md) <!-- AJOUTE 0.9.8 -->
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
- **Données** : Firebase Cloud Firestore, **projet d'ERGI**. Chaque établissement a son document (depuis la 0.9.6 : un noyau et des morceaux, voir « Nouveautés de la 0.9.6 ») ; les ordinateurs d'un même hôpital partagent ses données. Depuis la 0.9.3, les modifications faites en même temps sur plusieurs postes sont **fusionnées** (transaction Firestore + fusion à trois voies) au lieu de s'écraser : plus de pointage perdu aux changements d'équipe (`tests/t_conflit.js`).
- **Authentification** : `console/vigie-auth.js` vérifie les mots de passe et remet un jeton Firebase par hôpital ; il est servi à la même adresse que VIGIE, sous `/auth`.
- **Bibliothèques locales** (`app/vendor/`, aucun chargement depuis un CDN) : face-api (reconnaissance faciale), jsQR, read-excel-file, SDK Firebase 10.14.1.
- **Hébergement** : VPS ERGI, conteneurs Docker sans droits root et en lecture seule ; HTTPS par le Caddy de VIGIE (certificats Let's Encrypt automatiques) ; aucun réseau partagé avec MbIA.

## Construire `app/index.html`

```bash
cd src
python3 build.py base-v0.5.html ../app/index.html
```

`base-v0.5.html` est la version 0.5 figée : on ne le modifie jamais. Ses changements passent par `build.py` (SDK Firebase en local, configuration, envoi par transaction) et par les remplacements de `src/patches_094.py` à `src/patches_098.py`, chacun vérifié (le texte remplacé doit exister une seule fois) et commenté. Les modules `src/*.js` s'ajoutent ensuite, dans cet ordre : `pp.js`, `rh.js`, `accueil.js`, `secu.js`, `sync.js`, `organisation.js` (comptes rattachés au fichier du personnel), `officiel.js`, `charge.js`, `comptes.js` (comptes en arborescence), puis `enrolement.js`, `caisse.js` et `dossier.js`, branchés sur le parcours par les points d'accroche `PP.H` de `pp.js`. <!-- MODIFIE 0.9.8 -->

## Essayer VIGIE sur son ordinateur

<!-- AJOUTE 0.9.8 -->
`cd test-local && node serveur-test.js`, puis ouvrir http://localhost:8080/. Base imitée (aucune donnée en ligne), partagée par tous les onglets et ordinateurs du réseau ; panneau de test sur http://localhost:8080/__test (validation ERGI, remise à zéro). Mode d'emploi et scénario de test : [test-local/LISEZMOI.md](test-local/LISEZMOI.md).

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
node t_095.js       ../app       # version officielle : mots de passe, droits, borne, départs, couleurs (0.9.5 ; paiement supprimé en 0.9.8)
node t_legal.js     ../app       # légal, Google, page 404 (0.9.5, 03/12/2026)
node t_097.js       ../app       # reconnaissance faciale : un visage illisible ne bloque plus la borne (0.9.7)
node t_charge.js    ../app       # montée en charge : 3 000 agents, morceaux, archives, IndexedDB (0.9.6) ; VIGIE_N=5000 pour 5 000 agents
node t_comptes.js   ../app       # comptes en arborescence : 3 grands comptes, sous-comptes, médecin, labo, droits, anciens formulaires supprimés (0.9.8)
node t_patient.js   ../app       # enrôlement, identifiant, bracelet (code-barres relu), double scan, mode borne, trajet, caisse (reçu, annulation, clôture, nuits), DAF (0.9.8)
node t_dossier.js   ../app       # dossier médical : paramètres, consultation, dictaphone, ordonnance, N° d'Ordre, résultats, pharmacie, droits (0.9.8 étape 2)
node t_tarifs.js    ../app       # examens, nuits et soins : tarif sans / avec prise en charge choisi par la caisse, reçu, clôture, page du DAF (0.9.8)
node t_transport.js ../app      # ambulancier et brancardier : 1er scan = prise en charge et « Envoyer vers », 2e scan = arrivée et temps de trajet, droits (0.9.8)
node t_tickets.js   ../app       # tickets d'intervention : demande, file du métier, attribution, compteur, pause, compte rendu, clôture par le demandeur, droits (0.9.8)
node t_rdv.js       ../app       # AJOUTE (§3.1) : plannings, rendez-vous, arrivée, absence, annulation, droits
node t_traitements.js ../app     # AJOUTE (§3.2) : prises données / non données, historique complet, droits
node t_assurances.js ../app      # AJOUTE (§3.3) : organismes, part assurance / patient, reçu, annulation, clôture, DAF
node t_rapports.js  ../app       # AJOUTE (§3.4) : rapports jour / semaine / mois, export CSV, DG, DAF, major, droits
node t_facturation.js ../app     # AJOUTE (0.9.9) : dossiers patients archivés (médecin, DAF, facturation), manquants, compilation, signature, envoi, impression, rendez-vous depuis le dossier, droits
node t_global.js    ../app 8199 compte_rendu.json   # AJOUTE 14/12/2026 : test global des 3 grands comptes (24 comptes, 18 ordinateurs, 3 patients, messagerie) ; compte rendu : outils/compte_rendu_global.py
```

Firestore est imité dans les tests : aucune donnée réelle n'est utilisée.

## Sécurité

Voir [SECURITY.md](SECURITY.md) : mesures en place, points en cours et règles à respecter.

## Contact

ERGI SYSTEMS NUMERIC · Libreville, Gabon · service-client@ergisystems.com · www.ergisystems.com
