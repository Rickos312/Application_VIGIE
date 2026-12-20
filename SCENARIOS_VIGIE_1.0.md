# VIGIE 1 (version 1.0) : scénarios de démonstration

<!-- AJOUTE 1.0 (18/12/2026) : scénarios demandés par Eric pour tester le patch du parcours du patient -->

**Démo en ligne (même lien qu'avant)** : https://vigie-demo-ergi.netlify.app/__demo
Établissement : **Clinique VIGIE Démo**. Mot de passe commun : celui de la démo (voir `REPRISE_CLAUDE_CODE.md`).
Astuce : ouvrez chaque compte dans une fenêtre de navigation privée différente (ou un autre navigateur), pour voir les échanges en direct.

| Compte (identifiant) | Rôle dans les scénarios |
|---|---|
| `enrolement` | Création du patient et de la personne en charge |
| `caisse` | Avance sur facture, paiement « Déduire de l'avance » |
| `infirmier` (Mme Rose ONDO) | Prise des paramètres |
| `dr.mintsa` | Examen clinique, demande d'examen avec renseignements cliniques |
| `labo.sang` | Renseignements cliniques, réactifs décomptés, menu « Réactifs et consommables » |
| `pharmacie` | Menu « Gestion de stock », commande de réapprovisionnement |
| `daf` | Examen et transmission des commandes, avances, alertes de stock, demandes de réduction ou d'annulation au DG |
| `dg` | Validation des commandes, vue d'ensemble des stocks, décision sur les réductions et annulations demandées par le DAF, nuits non facturées |
| `facturation` | Peut aussi examiner et transmettre les commandes au DG |
| `kine` (M. Kevin MAGANGA) | Kinésithérapeute (scénario 5) |   <!-- AJOUTE 1.0 -->
| `psy` (Mme Laure NZOGHE) | Psychologue (scénario 5) |   <!-- AJOUTE 1.0 -->

> Les identifiants exacts de l'infirmière et des autres comptes sont listés sur la page `/__demo`.

---

## Scénario 1 : patient hospitalisé qui verse une avance

1. **Enrôlement** : « Nouveau patient ». Remplissez l'identité, puis la nouvelle partie **« Personne en charge »** : nom, prénom, téléphone, e-mail, fonction ou lieu de travail (par exemple « Épouse, enseignante au lycée Léon-Mba »). Enregistrez : le bracelet s'imprime, le patient part à la caisse.
   - Contrôle : si vous ne remplissez que le prénom de la personne en charge, VIGIE demande son nom ; un e-mail mal écrit est refusé.
   - Ouvrez le dossier du patient (recherche) : la personne en charge est affichée, bouton **« Modifier »**.
2. **Caisse** : ouvrez le patient, bouton **« Avance sur facture »**. Saisissez 50 000 F CFA, mode « Mobile money », « Encaisser l'avance ». Le reçu **« Avance sur facture »** s'affiche.
3. Sur la facture : « Avance versée 50 000 · Utilisée 0 · Solde 50 000 ». Dans le choix du mode, choisissez **« Déduire de l'avance (solde 50 000) »** puis « Encaisser » : la consultation est payée sur l'avance, le reçu indique « déduit de l'avance versée » et le solde restant (35 000 pour une consultation à 15 000).
4. Si le patient doit plus que son solde, la facture affiche **« Paiement manquant : … » en rouge**. VIGIE refuse de déduire de l'avance plus que le solde.
5. **Clôture de caisse** : l'avance compte une seule fois (dans le mode où l'argent a été reçu) ; la consultation payée sur l'avance n'est pas recomptée.
6. **DAF**, menu « Caisse et recettes » : nouvelle carte **« Avances sur facture »** (versé, utilisé, solde, reste à payer). Une avance non utilisée peut être annulée : la caisse le demande avec un motif, le DAF valide.

## Scénario 2 : du médecin au laboratoire (renseignements cliniques et réactifs)

1. **Caisse** : envoyez le patient à la prise des paramètres. **Infirmière** : saisissez les paramètres (par exemple température 39,2 °C, tension 150/95, poids 82 kg, glycémie 2,4 g/L), puis envoyez au médecin.
2. **Médecin** : prenez le patient, ouvrez le dossier médical, remplissez le motif, **l'examen clinique** et le diagnostic, enregistrez. Glissez le patient vers le laboratoire : la fenêtre des examens a un nouveau champ **« Renseignements cliniques pour le service »** (par exemple « Diabétique connu, à jeun depuis 8 h »).
3. **Laboratoire** (`labo.sang`) : ouvrez le patient. Le bloc **« Renseignements cliniques »** montre, en lecture seule, les allergies, les paramètres, l'examen clinique, le diagnostic et les renseignements du médecin. Le laboratoire ne peut ni les modifier ni ouvrir tout le dossier médical.
4. « Saisir les résultats » : en bas, **« Réactifs et consommables utilisés »**. Choisissez par exemple 2 bandelettes de glycémie et 1 tube EDTA, puis « Envoyer au médecin ». Le stock baisse aussitôt. Si la quantité dépasse le stock, l'envoi est bloqué.
5. Menu **« Réactifs et consommables »** : onglet « Liste des tarifs et du stock » (produits actifs / consommables, prix d'achat, tarif, stock, seuil, péremption), « Péremptions » (le réactif NFS du catalogue de démo périme dans moins de 30 jours), « Consommation » (aujourd'hui, ce mois, cette année), « Anomalies » (signalez par exemple un flacon cassé : le stock baisse, la DAF et le DG sont prévenus).

## Scénario 3 : la pharmacie commande, la DAF transmet, le DG valide

1. **Pharmacie**, menu **« Gestion de stock »** : en haut, la valeur du stock, les ruptures, les lots périmés et les **médicaments restant à payer** (chiffrés par la pharmacie et pas encore payés à la caisse).
   - Onglet « Péremptions » : le Métronidazole du catalogue de démo est **périmé** ; il ne peut plus être délivré. Bouton « Retirer du stock ».
   - Bouton « Sortie » sur le Paracétamol, motif « Délivré au patient » : le stock baisse ; sous le seuil, la DAF est prévenue.
   - Bouton « Anomalie » sur les gants : « Écart d'inventaire », quantité 2.
2. **« Nouvelle commande »** : les articles en rupture ou sous le seuil sont déjà remplis. Ajoutez une observation, puis « Envoyer à la DAF ».
3. **DAF** (ou **facturation**), menu **« Stocks et commandes »** : la commande est « À examiner par la DAF ». Ouvrez-la, écrivez un avis (« Budget disponible »), **« Transmettre au DG »**. Le bon de commande est imprimable.
4. **DG**, menu « Stocks et commandes » : « 1 commande(s) attendent votre validation ». Ouvrez-la : l'avis de la DAF est dans l'historique. **« Valider la commande »** (ou « Refuser » avec un motif).
5. **Pharmacie** : la commande est « Validée par le DG ». Bouton « Réceptionner » : quantité reçue, lot, date de péremption (obligatoire pour les médicaments). Le stock augmente ; la DAF est prévenue.
6. **DAF / DG** : les cartes Pharmacie et Laboratoire montrent la valeur du stock, la consommation et les achats du mois, les ruptures, les péremptions et les anomalies ouvertes.

Contrôles de sécurité à essayer : la pharmacie ne peut pas valider sa propre commande ; la DAF ne peut pas valider à la place du DG ; la caisse et les médecins n'ont pas accès aux pages de stock.

---

<!-- AJOUTE 1.0 (18/12/2026, 2e demande d'Eric) : réductions et annulations demandées par le DAF, décidées par le DG -->
## Scénario 4 : le DAF demande une réduction ou une annulation, le DG décide

Les **erreurs de caisse** gardent leur circuit : la caisse demande l'annulation d'un paiement, le DAF valide. Les **réductions et annulations de facture** demandées par le DAF sont réservées au **DG**.

1. **Caisse** : ouvrez la facture d'un patient, encaissez une partie des lignes (par exemple la consultation).
2. **DAF**, menu **« Caisse et recettes »**, onglet **« Demandes de la DAF »** : cherchez le patient (nom, identifiant ou n° du jour), bouton **« Demander au DG »**.
   - Portée : **toute la facture** ou **une ligne** ; action : **Réduire** (en **montant** ou en **pourcentage**) ou **Annuler** ; **motif obligatoire**. L'aperçu montre le total avant → après et ce qu'il faudra rembourser si la ligne est déjà payée.
3. **DG** : il reçoit un message. Menu « Caisse et recettes », onglet **« Demandes de la DAF (n) »** : patient identifié sans nom, objet, avant → après, motif. **« Valider »** ou **« Refuser »** (avis obligatoire pour refuser).
4. **DAF et caisse** reçoivent la décision. Ligne pas encore payée : le montant dû baisse (« Réduction DG ») ou la ligne est barrée (« Annulée par le DG »). Ligne déjà payée : message « Remboursez X F au patient » ; le remboursement est déduit de la caisse.
5. **Caisse**, « Clôture de caisse » : rubrique **« Réductions et annulations validées par le DG »** (avant, après, remboursé, demandé par, validé par).
6. **DG / DAF**, menu **« Rapports d'activité »** : ligne des réductions, annulations et remboursements validés par le DG ; rubrique « Décisions du DG » dans l'export Excel.
7. **Nuits non facturées** : onglet **« Nuits non facturées »** de « Caisse et recettes » (DG et DAF). Liste en lecture seule de tous les patients hospitalisés dont des nuits ne sont pas encore facturées : identifiant (sans nom), service, entrée, nombre de nuits, montant estimé. Bouton **« Demander à la caisse »** (un patient) ou **« Demander à la caisse de tout facturer »** : la caisse reçoit un message, puis facture avec « Facturer les nuits ».

Contrôles de sécurité : la caisse et le DG ne peuvent pas faire la demande ; le DAF ne peut pas valider ; une ligne déjà en demande ne peut pas recevoir une 2e demande.

---

<!-- AJOUTE 1.0 (20/12/2026, demande d'Eric) : kinésithérapeute et psychologue -->
## Scénario 5 : kinésithérapeute et psychologue

**A. Kinésithérapie sur prescription**
1. **Médecin** (`dr.mintsa`) : prenez un patient en consultation, puis glissez-le sur **« Kinésithérapie »**. Cochez « Bilan initial de kinésithérapie », indiquez la zone (par exemple « Genou droit, suite d'entorse ») et le nombre de séances (10). « Envoyer au kinésithérapeute ».
2. **Caisse** : encaissez l'acte (15 000 sans CNAMGS, 10 000 avec CNAMGS dont 8 000 à la CNAMGS). Le kiné est prévenu.
3. **Kiné** (`kine`) : cliquez sur le patient, « Prendre en charge », **« Dossier de kinésithérapie »**. Lisez les renseignements du médecin (lecture seule). Remplissez le **bilan initial** (zone obligatoire, douleur 0–10, force 0–5, plan), puis une **séance** (« Séance n° 1 / 10 », douleur avant / après), puis le **bilan de fin**.
4. **Médecin** : dossier médical, « Résultats reçus » : le bilan initial et le bilan de fin du kiné.
5. Patient hospitalisé : **kiné**, menu « Kinésithérapie », « Séance au lit » : l'acte « au lit ou à domicile » est ajouté à sa facture.

**B. Psychologie en accès direct, avec CNAMGS**
1. **Enrôlement** : créez un patient assuré CNAMGS et envoyez-le à **« Psychologie »** (ou via la caisse).
2. **Caisse** : « Première consultation psychologique », tarif conventionné 17 000 : CNAMGS 13 600 (80 %), patient 3 400 (sans CNAMGS : 25 000).   <!-- MODIFIE 1.0 : tarif conventionné -->
3. **Psy** (`psy`) : « Dossier psychologique », **entretien initial**. Sans risque suicidaire choisi, VIGIE refuse d'enregistrer. Choisissez « Élevé » : les médecins reçoivent un **message urgent**.
4. Ajoutez une séance avec des notes : connectez-vous en médecin, les notes ne sont pas visibles. Rédigez la **synthèse pour le médecin** : elle arrive dans ses « Résultats reçus ».

**C. Direction** : `dg` ou `daf`, menu **« Kinésithérapie et psychologie »** : nombre de patients, séances et recettes, sans nom.

---

**Tests automatiques** : `tests/t_v1.js` rejoue les scénarios 1 à 3 (54 contrôles), `tests/t_dg.js` le scénario 4 (42 contrôles) et `tests/t_kp.js` le scénario 5 (46 contrôles).   <!-- MODIFIE 1.0 : + t_dg.js ; MODIFIE 20/12/2026 : + t_kp.js -->
