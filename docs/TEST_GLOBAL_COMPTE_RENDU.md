# VIGIE 0.9.8 : test global des trois grands comptes

Compte rendu généré le 14/12/2026 à partir de `tests/t_global.js`.

**Résultat : 86 vérifications réussies sur 86.**

## Comment le test a été fait

- Un hôpital imaginaire, **Centre hospitalier des Palmiers d'Akanda**, créé de zéro.
- Chaque poste travaille sur **son propre ordinateur** (18 navigateurs ouverts en même temps), tous reliés à la même base en ligne (simulée : aucune donnée réelle).
- Les personnes et les patients sont **imaginaires**.
- Chaque vérification regarde le résultat **sur l'ordinateur qui doit le recevoir** (et pas seulement sur celui qui a agi) : c'est ce qui prouve que les comptes communiquent.

## L'équipe imaginaire

| Grand compte | Sous-compte | Personne | Rôle dans le test |
|---|---|---|---|
| Administration | Administrateur | Mme Viviane OKOGO-NDONG | crée l'hôpital, les comptes et les tarifs |
| Administration | DG | Dr Aurélien MBOUMBA | suit l'activité (historique du parcours, sans les noms) |
| Administration | RH (DRH) | Mme Clarisse NTSAME | retrouve les fiches du personnel créées avec les comptes |
| Administration | DAF | M. Gaston MAKAYA | valide une annulation, reçoit la clôture de caisse, répond au DT |
| Administration | Autre : Comptable | Mme Inès LEYOUBOU | connexion et messagerie |
| Parcours du patient | Bureau d'enrôlement | Mme Prudence AKENDENGUE | crée les dossiers des 3 patients |
| Parcours du patient | Caisse | M. Rodrigue OBIANG | encaisse, choisit le tarif CNAMGS, facture les nuits, clôture |
| Parcours du patient | Infirmier | M. Brice NDONG | prend les paramètres de Mme ALLOGO |
| Parcours du patient | Médecin (Médecine générale) | Dr Félicité NDJAVE | consultation, ordonnance, prise de sang |
| Parcours du patient | Médecin (Cardiologie, Professeur) | Pr Octave MAGANGA | radiographie, hospitalisation |
| Parcours du patient | Major (Urgences) | Mme Huguette MOUELE | confirme les lits, demande un bio-nettoyage |
| Parcours du patient | Labo : prise de sang | Mme Laetitia BOUANGA | goutte épaisse, résultats au médecin |
| Parcours du patient | Labo : radiologie | M. Fabrice IVANGA | radiographie du thorax, résultats au médecin |
| Parcours du patient | Hospitalisation | Mme Solange NZIENGUI | déclare les lits, ajoute un soin |
| Parcours du patient | Pharmacie | M. Christian MOUSSOUNDA | chiffre et remet les médicaments |
| Parcours du patient | Ambulancier | M. Jean-Noël KOMBILA | compte créé (fonctions prévues plus tard) |
| Parcours du patient | Brancardier | M. Patrick MOUGOLA | compte créé (fonctions prévues plus tard) |
| Contrôle hygiène qualité | DT (Directeur technique) | M. Ulrich ENGONGA | reçoit les signalements, envoie le plombier, écrit au DAF |
| Contrôle hygiène qualité | Technicien de surface | Mme Rosine MABIKA | bio-nettoyage, signale une fuite |
| Contrôle hygiène qualité | Électricien | M. Désiré NZAMBA | même personne que le frigoriste |
| Contrôle hygiène qualité | Plombier | M. Gildas OYANE | répare la fuite, rend compte au DT |
| Contrôle hygiène qualité | Informaticien | Mlle Sandrine MEBALE | compte créé |
| Contrôle hygiène qualité | Frigoriste | M. Désiré NZAMBA | 2e compte de M. NZAMBA, même fiche du personnel |
| Contrôle hygiène qualité | Autre : Agent de stérilisation | Mme Odile NGOUA | compte créé |

Identifiants de connexion attribués par VIGIE (les mots de passe provisoires ne figurent pas ici) : adm.comptable, ambulancier, brancardier, caisse, chq.agent, daf, dg, dr.maganga, dr.ndjave, dt, electricien, enrolement, frigoriste, hospit, infirmier, informaticien, labo.sang, major.urgences, pharmacie, plombier, radiologie, rh, surface.

## Les patients imaginaires

| Patient | Profil | Scénario |
|---|---|---|
| Mme Bérénice ALLOGO | 38 ans, assurée CNAMGS n° 204417731 | fièvre : paramètres, consultation, prise de sang au tarif CNAMGS, résultats, pharmacie, sortie |
| M. Thierry MOUNGUENGUI | 65 ans, sans CNAMGS | cardiologie : radiographie au tarif normal, hospitalisation 2 nuits, soin, sortie |
| Mme Murielle IVALA | 25 ans | paiement saisi par erreur « carte » : annulation validée par le DAF, nouvel encaissement |

## Déroulé, étape par étape

### 1. Création de l'hôpital et des comptes (administrateur Mme Viviane OKOGO-NDONG)

1. ✅ Hôpital « Centre hospitalier des Palmiers d'Akanda » créé avec 12 comptes par l'assistant  
   *Commentaire : L'assistant crée le DG, le compte administrateur et chaque compte saisi par son nom ; chaque personne reçoit un mot de passe provisoire.*
2. ✅ Une fiche du personnel par compte, créée par l'assistant (12 personnes)  
   *Commentaire : Aucune personne n'a été choisie dans une liste : chaque fiche du personnel naît avec le compte.*
3. ✅ Page Comptes : la personne se saisit (civilité, prénom, nom), plus de liste « Déjà dans le Personnel »  
   *Commentaire : Nouvelle règle d'Eric : l'administrateur crée une nouvelle personne pour chaque compte.*
4. ✅ Administration : DRH (Mme Clarisse NTSAME) et Comptable (Mme Inès LEYOUBOU) créés, fiche créée avec chaque compte  
   *Commentaire : Identifiants : rh, adm.comptable.*
5. ✅ Contrôle hygiène qualité : DT, technicien de surface, électricien, plombier, informaticienne, agent « autre » créés  
   *Commentaire : Identifiants : dt, surface, electricien, plombier, informaticien, chq.agent.*
6. ✅ Agent polyvalent : M. Désiré NZAMBA électricien ET frigoriste = 2 comptes, 1 seule fiche du personnel  
   *Commentaire : Même prénom et même nom : le 2e compte est rattaché à la fiche existante (pas de doublon dans le Personnel). Message affiché : « fiche existante ».*
7. ✅ Parcours : ambulancier (M. Jean-Noël KOMBILA) et brancardier (M. Patrick MOUGOLA) créés
8. ✅ Compte refusé sans prénom ni nom  
   *Commentaire : Garde-fou : on ne crée pas de compte pour « personne ».*
9. ✅ DG unique : un 2e Directeur général est refusé
10. ✅ Page Comptes : 3 cartes, photo sans texte, texte lisible sous la photo
11. ✅ Total : 24 comptes actifs pour 23 fiches du personnel  
   *Commentaire : Une fiche par personne : M. NZAMBA a 2 comptes sur 1 fiche (24 comptes, 23 fiches).*
12. ✅ Organisation : tarifs des examens enregistrés (Prise de sang 10 000 / 5 000, Radiographie 20 000 / 12 000) ; nuit standard 15 000 F, VIP 30 000 F, soin 5 000 F

### 2. Connexion de chaque compte sur son propre ordinateur

1. ✅ DG — Dr Aurélien MBOUMBA (dg) connecté : page « dash », menu : Tableau de bord | Messages | Parcours patient | Rapports | Paie | Congés | Services | Personnel | Badges | Pointage du service | Paramètres | Caisse et recettes | Interventions  
   *Commentaire : Rôle : dg.*
2. ✅ DAF — M. Gaston MAKAYA (daf) connecté : page « fin », menu : Messages | Caisse et recettes | Interventions  
   *Commentaire : Rôle : daf.*
3. ✅ RH — Mme Clarisse NTSAME (rh) connecté : page « dash », menu : Tableau de bord | Messages | Rapports | Paie | Congés | Services | Personnel | Badges | Pointage du service | Interventions  
   *Commentaire : Rôle : drh.*
4. ✅ Comptable — Mme Inès LEYOUBOU (adm.comptable) connecté : page « msg », menu : Messages | Interventions  
   *Commentaire : Rôle : adm_autre.*
5. ✅ Enrôlement — Mme Prudence AKENDENGUE (enrolement) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : enrolement.*
6. ✅ Caisse — M. Rodrigue OBIANG (caisse) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : caisse.*
7. ✅ Infirmier — M. Brice NDONG (infirmier) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : infirmier.*
8. ✅ Médecin MG — Dr Félicité NDJAVE (dr.ndjave) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : medecin.*
9. ✅ Cardiologue — Pr Octave MAGANGA (dr.maganga) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : medecin.*
10. ✅ Labo — Mme Laetitia BOUANGA (labo.sang) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : examen.*
11. ✅ Radiologie — M. Fabrice IVANGA (radiologie) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : examen.*
12. ✅ Hospitalisation — Mme Solange NZIENGUI (hospit) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : hospit.*
13. ✅ Major — Mme Huguette MOUELE (major.urgences) connecté : page « dash », menu : Tableau de bord | Messages | Parcours patient | Congés | Services | Pointage du service | Interventions  
   *Commentaire : Rôle : major.*
14. ✅ Pharmacie — M. Christian MOUSSOUNDA (pharmacie) connecté : page « parc », menu : Parcours patient | Messages | Interventions  
   *Commentaire : Rôle : pharma.*
15. ✅ DT — M. Ulrich ENGONGA (dt) connecté : page « tic », menu : Messages | Interventions  
   *Commentaire : Rôle : chq_dt.*
16. ✅ Surface — Mme Rosine MABIKA (surface) connecté : page « tic », menu : Messages | Interventions  
   *Commentaire : Rôle : chq_surface.*
17. ✅ Plombier — M. Gildas OYANE (plombier) connecté : page « tic », menu : Messages | Interventions  
   *Commentaire : Rôle : chq_plomb.*

### 3. Patiente A : Mme Bérénice ALLOGO, assurée CNAMGS (enrôlement → caisse → paramètres → médecin → caisse → labo → médecin → pharmacie → caisse → sortie)

1. ✅ Enrôlement (Mme AKENDENGUE) : dossier créé, n° CNAMGS noté, patiente envoyée à la caisse  
   *Commentaire : Dossier 021188CHPA141226001.*
2. ✅ Caisse (M. OBIANG) voit arriver Mme ALLOGO sur son ordinateur, avec sa facture  
   *Commentaire : Interopérabilité enrôlement → caisse en temps réel.*
3. ✅ Caisse : consultation payée, reçu, patiente orientée vers la prise des paramètres
4. ✅ Caisse : pas d'accès au dossier médical  
   *Commentaire : Secret médical : la caisse ne voit que la facture.*
5. ✅ Infirmier (M. NDONG) : paramètres saisis (39,1 °C, 64 kg, TA 11/7) dans le dossier
6. ✅ Médecin (Dr NDJAVE) reçoit la patiente avec ses paramètres (39,1 °C)  
   *Commentaire : Interopérabilité infirmier → médecin.*
7. ✅ Médecin : consultation (CIM-10 B54) et ordonnance enregistrées, ordonnance imprimée avec le N° d'Ordre GAB-2077
8. ✅ Médecin demande une prise de sang (goutte épaisse) : la patiente repart à la caisse  
   *Commentaire : L'examen est facturé avant d'être fait.*
9. ✅ Le médecin ne peut pas choisir le tarif CNAMGS (réservé à la caisse)  
   *Commentaire : Cloisonnement des fonctions.*
10. ✅ Caisse voit l'examen demandé, le prescripteur et le n° CNAMGS  
   *Commentaire : Interopérabilité médecin → caisse.*
11. ✅ Caisse : tarif « avec CNAMGS » choisi : 5 000 F payés, 5 000 F à réclamer à la CNAMGS ; envoi au laboratoire
12. ✅ Laboratoire (Mme BOUANGA) : ni diagnostic ni ordonnance visibles  
   *Commentaire : Le labo ne voit que l'examen à faire.*
13. ✅ Laboratoire : résultats + PDF envoyés au médecin prescripteur, message automatique « Résultats disponibles »
14. ✅ Médecin : résultats reçus sur son ordinateur et lus dans le dossier  
   *Commentaire : Interopérabilité labo → médecin.*
15. ✅ Pharmacie (M. MOUSSOUNDA) : lignes pré-remplies par l'ordonnance du médecin  
   *Commentaire : Interopérabilité médecin → pharmacie.*
16. ✅ Pharmacie : médicaments chiffrés (24 × 250 + 9 × 100 = 6 900 F), patiente envoyée à la caisse
17. ✅ Pharmacie : remise refusée tant que ce n'est pas payé  
   *Commentaire : Règle : médicaments remis après paiement.*
18. ✅ Caisse encaisse les médicaments, la pharmacie les remet  
   *Commentaire : Interopérabilité pharmacie ↔ caisse.*
19. ✅ Mme ALLOGO sort : facture soldée (reste 0 F)  
   *Commentaire : Parcours A complet.*

### 4. Patient B : M. Thierry MOUNGUENGUI, sans CNAMGS (cardiologie → radiographie → hospitalisation → nuits → sortie)

1. ✅ Enrôlement puis caisse : consultation de cardiologie payée (tarif du Professeur)  
   *Commentaire : Le patient est envoyé directement au cardiologue (paramètres non pris : choix de la caisse).*
2. ✅ Cardiologue (Pr MAGANGA) demande une radiographie du thorax (salle x:img) : retour à la caisse  
   *Commentaire : Examens proposés au labo : Prise de sang, Bilan sanguin, Analyse d'urine, Test rapide (paludisme, glycémie) ; à l'imagerie : Radiographie, Échographie, Scanner, IRM.*
3. ✅ Caisse : patient sans CNAMGS, tarif normal 20 000 F payé par carte
4. ✅ Radiologie (M. IVANGA) voit le patient « Payé » avec l'examen « Radiographie »
5. ✅ Résultats de la radiographie reçus par le cardiologue  
   *Commentaire : Interopérabilité radiologie → médecin.*
6. ✅ Hospitalisation (Mme NZIENGUI) déclare 6 lits ; la major (Mme MOUELE) les confirme  
   *Commentaire : Interopérabilité hospitalisation ↔ major.*
7. ✅ Cardiologue hospitalise M. MOUNGUENGUI dans un lit confirmé
8. ✅ L'hospitalisation voit le patient dans son lit
9. ✅ Le soin ajouté par l'hospitalisation arrive sur la facture de la caisse  
   *Commentaire : Le patient apparaît à la caisse 1 à 3 secondes avant que la ligne de soin n'arrive : la caisse doit attendre que la facture soit à jour. Si elle encaisse trop tôt, rien n'est perdu : le soin reste « à payer » et la sortie est bloquée tant qu'il n'est pas réglé (essai fait à part).*
10. ✅ Caisse : soin infirmier (7 500 F) et 2 nuit(s) d'hospitalisation facturés puis payés  
   *Commentaire : Interopérabilité hospitalisation → caisse.*
11. ✅ M. MOUNGUENGUI sort, lit libéré  
   *Commentaire : Parcours B complet.*

### 5. Caisse et DAF : annulation, clôture, bilan des examens et part CNAMGS

1. ✅ Caisse : 3e patiente (Mme Murielle IVALA), paiement saisi par erreur « carte », annulation demandée au DAF
2. ✅ DAF (M. MAKAYA) voit la demande sur sa page et la valide  
   *Commentaire : Interopérabilité caisse → DAF → caisse.*
3. ✅ Caisse : la ligne redevient à payer, nouvel encaissement en espèces
4. ✅ Clôture de caisse : net 124400 F, 8 reçus, 1 annulation, écart 0 F  
   *Commentaire : Espèces attendues : 99 400 F*
5. ✅ Clôture : bilan des examens — Prise de sang avec CNAMGS : 1 × 5000 F (part CNAMGS 5000 F) ; Radiographie sans CNAMGS : 1 × 20000 F (part CNAMGS 0 F)
6. ✅ DAF : page « Caisse et recettes » avec « Examens payés aujourd'hui » et la part CNAMGS à réclamer  
   *Commentaire : Interopérabilité caisse → DAF (fermeture de caisse).*
7. ✅ DAF : message automatique de clôture reçu (examens et part CNAMGS)

### 6. Administration : RH, DG et comptable

1. ✅ RH (Mme NTSAME) retrouve dans le Personnel les fiches créées avec les comptes (Dr NDJAVE, M. ENGONGA, M. NZAMBA…)  
   *Commentaire : Les fiches sont à compléter par la RH (date de naissance, contrat…).*
2. ✅ RH : M. Désiré NZAMBA n'a qu'une seule fiche (électricien et frigoriste)
3. ✅ DG (Dr MBOUMBA) : page « Parcours patient » en consultation seule (historique anonyme), sans les salles  
   *Commentaire : Choix de l'application : le DG suit l'activité (nombre de patients, temps d'attente) sans voir les noms ni déplacer les patients.*
4. ✅ DG : historique du jour (3 patients)
5. ✅ DG : aucun accès au contenu des dossiers médicaux  
   *Commentaire : Secret médical.*
6. ✅ Comptable (Mme LEYOUBOU) : connexion et messagerie (fonctions propres prévues dans une prochaine version)

### 7. Contrôle hygiène qualité : signalements entre services par la messagerie

1. ✅ Major (Mme MOUELE) → Technicien de surface (Mme MABIKA) : demande de bio-nettoyage reçue  
   *Commentaire : Parcours du patient → Contrôle hygiène qualité.*
2. ✅ Technicien de surface → DT (M. ENGONGA) : signalement de fuite reçu
3. ✅ DT → Plombier (M. OYANE) : ordre d'intervention reçu
4. ✅ Plombier → DT : compte rendu d'intervention reçu
5. ✅ DT → DAF : demande de régularisation d'achat reçue  
   *Commentaire : Contrôle hygiène qualité → Administration.*
6. ✅ DAF → DT : réponse reçue  
   *Commentaire : Administration → Contrôle hygiène qualité.*
7. ✅ Technicien de surface : page de travail = Interventions (tickets d'intervention)  
   *Commentaire : Depuis le 14/12/2026, les comptes du Contrôle hygiène qualité arrivent sur leurs tickets.*

### 8. Cloisonnement : chaque compte reste dans son rôle

1. ✅ Technicien de surface : pas de parcours patient, pas de dossier médical
2. ✅ DAF : page Comptes refusée
3. ✅ Plombier : page Comptes refusée
4. ✅ Pharmacie : pas de diagnostic dans le dossier
5. ✅ Administrateur : aucun droit sur le dossier médical
6. ✅ Journal de l'hôpital : comptes, paiements, tarifs, annulation, clôture tracés

### Bilan technique

1. ✅ Aucune erreur JavaScript sur les 18 ordinateurs ()

## Interopérabilité vérifiée

| De | Vers | Ce qui passe |
|---|---|---|
| Enrôlement | Caisse | patient, facture de consultation, n° CNAMGS |
| Caisse | Infirmier | patient payé, envoyé à la prise des paramètres |
| Infirmier | Médecin | paramètres (température, tension, poids…) |
| Médecin | Caisse | examen demandé, prescripteur ; la caisse choisit le tarif sans / avec CNAMGS |
| Caisse | Laboratoire / Radiologie | patient « Payé » avec l'examen |
| Laboratoire / Radiologie | Médecin | résultats, fichier PDF, message automatique |
| Médecin | Pharmacie | ordonnance (lignes pré-remplies) |
| Pharmacie | Caisse | médicaments chiffrés ; remise après paiement seulement |
| Hospitalisation | Major | lits déclarés à confirmer |
| Médecin | Hospitalisation | patient installé dans un lit confirmé |
| Hospitalisation | Caisse | soin et nuits à facturer |
| Caisse | DAF | demande d'annulation, clôture, bilan des examens et part CNAMGS |
| DAF | Caisse | annulation validée |
| Administrateur (Comptes) | RH | fiches du personnel créées avec les comptes |
| Major | Technicien de surface | demande de bio-nettoyage (messagerie) |
| Technicien de surface | DT | signalement d'une fuite (messagerie) |
| DT | Plombier | ordre d'intervention ; compte rendu en retour |
| DT | DAF | régularisation d'un achat ; réponse du DAF |

## Observations

- **Aucun défaut bloquant** : Tous les échanges entre comptes fonctionnent : chaque action d'un poste est reçue par le poste suivant, et rien n'est perdu.
- **Prix des nuits d'hospitalisation (réglé)** : Les nuits et les soins ont maintenant un prix par défaut, avec deux tarifs comme les examens (sans / avec prise en charge) : nuit standard 15 000 / 10 000 F, nuit VIP 25 000 / 18 000 F, soin infirmier 5 000 / 3 000 F. Plus de nuit à 0 F (`tests/t_tarifs.js`).
- **Délai de quelques secondes entre services (validé par Eric)** : Un patient envoyé à la caisse y apparaît 1 à 3 secondes avant les dernières lignes de sa facture (ex. le soin ajouté par l'hospitalisation). Si la caisse encaisse dans ce délai, la ligne arrivée ensuite reste « à payer » et la sortie est bloquée jusqu'au paiement : aucune perte d'argent, mais un 2e passage en caisse. Suggestion : afficher « facture en cours de mise à jour » tant que le dossier n'est pas arrivé.
- **DG** : Le DG voit la page « Parcours patient » en consultation seule (historique anonyme : nombres et temps d'attente), pas les salles avec les noms. C'est le fonctionnement prévu (confirmé par Eric).
- **Ambulancier, brancardier, Contrôle hygiène qualité (réglé)** : L'ambulancier et le brancardier scannent le bracelet : 1er scan = prise en charge et « Envoyer vers » (toutes les étapes du parcours), 2e scan = arrivée et temps de trajet (`tests/t_transport.js`). Le Contrôle hygiène qualité traite des tickets d'intervention avec compteur de temps, clos par le demandeur satisfait (`tests/t_tickets.js`). Dans ce test global, les signalements passent encore aussi par la messagerie. Seul le compte « Autre » de l'Administration (Comptable) reste à la messagerie.

## Relancer le test

```bash
cd tests && NODE_PATH=$(npm root -g) node t_global.js ../app 8199 /tmp/compte_rendu.json
```

```bash
python3 outils/compte_rendu_global.py /tmp/compte_rendu.json docs/TEST_GLOBAL_COMPTE_RENDU.md
```
