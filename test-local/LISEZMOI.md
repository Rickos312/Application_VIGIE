# VIGIE · Environnement de test local

<!-- AJOUTE 0.9.8 -->
VIGIE tourne sur votre ordinateur, **sans Firebase ni serveur ERGI**. Une base imitée, gardée par un petit serveur, remplace Firebase : tous les onglets et tous les ordinateurs du réseau qui ouvrent l'adresse partagent les mêmes données, comme les postes d'un hôpital. Aucune donnée ne part sur Internet.

> À utiliser pour les essais seulement, jamais en production.

## Lancer

Il faut **Node.js 18 ou plus** (https://nodejs.org). Aucun module à installer.

| Système | Comment |
|---|---|
| Mac | Double-cliquez sur `lancer.command` (la première fois : clic droit > Ouvrir) |
| Windows | Double-cliquez sur `lancer.bat` |
| Terminal | `cd test-local && node serveur-test.js` |

Le navigateur s'ouvre sur **http://localhost:8080/**. La fenêtre du serveur affiche aussi l'adresse à ouvrir depuis les autres ordinateurs du même réseau (par exemple `http://192.168.1.20:8080/`).

- Autre port : `PORT=8090 node serveur-test.js`
- Repartir d'une base vide : `node serveur-test.js --vider`
- Arrêter : `Ctrl + C` dans la fenêtre du serveur

La base est enregistrée dans `donnees-test.json` (dans ce dossier, jamais dans Git) : elle survit à un redémarrage.

## Panneau de test

**http://localhost:8080/__test** :
- **État ERGI de l'hôpital** : Valider (actif), En attente, Suspendre. Cela remplace la console ERGI. En attente, seul l'administrateur entre ; suspendu, écran de blocage. Rechargez VIGIE après un changement.
- **Effacer toute la base de test.**

Un hôpital créé ici n'a pas d'état ERGI : il fonctionne comme un hôpital validé, tant que vous ne le mettez pas « En attente » dans le panneau.

## Scénario de test de la 0.9.8 (comptes en arborescence)

1. **Créer l'hôpital** : « Créer mon hôpital ». Étape 1 : nom, directeur, votre nom (administrateur) et votre mot de passe.
2. **Étape 2** : cliquez sur chaque grand compte, ajoutez des personnes dans les sous-comptes. Essayez un Médecin (grade, spécialité, quote-part), un Labo (scanner), un Major (service obligatoire), un « Autre » (intitulé).
3. **Étape 3** : vérifiez le récapitulatif, puis « Créer mon hôpital ». Vous entrez directement (pas de formule ni de paiement). **Imprimez ou notez** la liste des accès, rangée par grand compte.
4. **Page Comptes** (Paramètres > Gérer les comptes) : créez un compte pour une personne du fichier du personnel. La personne doit d'abord avoir une fiche (onglet Personnel, compte RH).
5. **Autre poste** : ouvrez une **fenêtre de navigation privée** (ou un autre navigateur, ou un autre ordinateur), connectez-vous avec un compte de la liste. VIGIE demande de choisir un mot de passe personnel.
   - DAF, Contrôle hygiène qualité, ambulancier, brancardier : messagerie seulement.
   - Bureau d'enrôlement, caisse, médecin, labo, hospitalisation, pharmacie : parcours patient.
6. **Parcours patient** : l'administrateur organise le parcours (Parcours patient > Organisation), le bureau d'enrôlement crée un patient, la caisse le reçoit, etc.
7. **Validation ERGI** : dans le panneau de test, mettez l'hôpital « En attente », rechargez : seul l'administrateur entre.

## Scénario de test : enrôlement et caisse

1. **Administrateur** : Parcours patient > Organisation > carte « Caisse : tarifs » : prix des examens, nuits (standard, VIP), soin, règle des nuits, code de l'hôpital.
2. **Enrôlement** (fenêtre privée) : dans la case Enrôlement, « Nouveau patient (fiche) », remplissez la fiche, choisissez le médecin (le coût s'affiche), « Enregistrer et générer le QR code ». Le patient part aussitôt à la caisse ; notez l'identifiant (ex. 01 0397 CHUL 141226 001) et imprimez le badge.
3. **Bracelet** : à la caisse, « Mode borne », puis scannez le bracelet (douchette, caméra, ou tapez l'identifiant sans espaces et Entrée) : 1er scan = arrivée (fin du trajet), 2e scan = prise en charge (fin de l'attente). Même principe dans chaque service.
4. **Caisse** (autre fenêtre privée ou autre navigateur) : cliquez sur le patient, « Encaisser » : le reçu s'affiche. Puis « Envoyer vers Consultation… ».
5. **Médecin** : le patient arrive « Payé ». Glissez-le vers le laboratoire : la case « passer d'abord à la caisse » est cochée.
6. **Caisse** : encaissez l'examen, cliquez « Annuler » sur la ligne payée, donnez un motif.
7. **DAF** : page « Caisse et recettes » : validez l'annulation. La caisse encaisse à nouveau, envoie au laboratoire, puis « Clôture de caisse ».
8. **Dossier** : « Rechercher un patient » (enrôlement ou caisse) : dossier, venues, trajet (marche, attente) et facture.

## Bon à savoir

- Deux comptes dans le même navigateur : utilisez une fenêtre privée ou un autre navigateur, sinon les sessions se mélangent.
- **Caméra (borne)** : la reconnaissance faciale marche sur `http://localhost`. Depuis un autre ordinateur (adresse `http://192.168…`), le navigateur refuse la caméra hors HTTPS : la borne passe au QR code du badge.
- **Mot de passe** : sans serveur ERGI, VIGIE vérifie le mot de passe sur le poste. Le blocage après plusieurs échecs reste actif.
- **Remise à zéro complète** : effacez la base (panneau de test), puis les données du site dans chaque navigateur, car VIGIE garde une copie sur chaque poste.
- L'application testée est `app/index.html`. Après une modification de `src/`, reconstruisez-la (`cd src && python3 build.py base-v0.5.html ../app/index.html`) puis rechargez la page.

## Scénario de test : dossier médical (étape 2)

Il faut en plus un compte **Infirmier**, un compte **Laboratoire** et un compte **Pharmacie** (page Comptes > Parcours du patient). Ajoutez le **N° d'Ordre** du médecin : page Comptes > Médecin > bouton « N° d'Ordre ».

1. **Enrôlement** puis **Caisse** : comme le scénario précédent. Après le paiement, la caisse propose « Envoyer vers Prise des paramètres ».
2. **Infirmier** : cliquez sur le patient, « Prendre les paramètres » (essayez 38.6 °C : la fièvre s'affiche en orange), puis « Envoyer vers Consultation… ».
3. **Médecin** : « Prendre en charge », puis « Dossier médical ».
   - Antécédents > Modifier : saisissez une allergie.
   - Remplissez la consultation (motif, diagnostic, code CIM-10).
   - Nouvelle dictée : REC, parlez, STOP, écoutez, « Joindre au dossier ». Le navigateur demande le micro : autorisez-le. Le micro fonctionne sur `http://localhost:8080` ; depuis une autre machine du réseau (adresse 192.168…), il faut https.
   - Nouvelle ordonnance : 2 médicaments, « Enregistrer et imprimer » (l'aperçu d'impression montre l'en-tête).
   - Fermez, puis glissez le patient sur le laboratoire et cochez un examen (il passe d'abord à la caisse).
4. **Caisse** : encaissez l'examen, envoyez au laboratoire.
5. **Laboratoire** : « Saisir les résultats » : valeur, compte rendu et un PDF de moins de 2 Mo. Renvoyez le patient au médecin.
6. **Médecin** : encadré « Résultats reçus » ; ouvrez le dossier médical : résultats et fichier. Envoyez le patient à la pharmacie.
7. **Pharmacie** : « Chiffrer les médicaments » : l'ordonnance et les allergies s'affichent, les lignes sont pré-remplies.
8. **Contrôle** : depuis la caisse ou l'administrateur, aucun contenu médical n'est visible.
