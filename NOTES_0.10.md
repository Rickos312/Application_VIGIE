# VIGIE 0.10.0 : ce qui change (18 décembre 2026)

Tout ce qui existait en 0.9.2 reste en place. Les nouveautés s'ajoutent par-dessus : `src/caisse.js` et `src/stock.js` (nouveaux), quelques ajouts dans `src/pp.js` (parcours patient) et `src/pp.css`.

## 1. Caisse : avances et reste à payer

- Chaque patient a une **facture** (n° `F-<numéro du jour>`). Les actes s'y ajoutent **automatiquement** selon les tarifs : consultation (par spécialité), examens, jours d'hospitalisation, médicaments délivrés par la pharmacie. La caisse peut ajouter d'autres actes (pansement, certificat…).
- **Encaissement** par mode de paiement : espèces, Airtel Money, Moov Money, carte bancaire, chèque, virement, assurance ou prise en charge (CNAMGS, mutuelle). La référence est exigée pour le Mobile Money et le chèque.
- **Avance (acompte)** : le patient peut verser une avance à tout moment, même avant le premier acte. La facture affiche « Avance disponible » ou « Reste à payer ». Une avance non utilisée peut être remboursée (opération tracée).
- **Reste à payer** : à la sortie, VIGIE affiche ce qui reste dû. Si le patient part sans payer, son **compte reste ouvert, en rouge, « Paiement manquant »** (onglet Caisse > Paiements manquants), avec le numéro de l'ayant droit, cliquable pour appeler. Le compte n'est pas effacé tant qu'il n'est pas réglé. Si la personne revient sous le même nom, l'accueil est prévenu.
- **Journal de caisse** mensuel (sans nom : numéros de facture et de patient), total par mode, export CSV.
- Qui encaisse : nouveau poste **Caisse**, l'**Admission**, le **DAF**, l'administrateur. Tarifs : DAF et administrateur (Caisse > Tarifs).

## 2. Annuler, supprimer, réduire une facture : seul le DG, sur demande du DAF

- Ni la caisse, ni l'admission, ni l'administrateur ne peuvent annuler une facture, supprimer un acte ou réduire un montant.
- Le **DAF** (nouveau poste « Direction administrative et financière ») ouvre la facture et fait une **demande motivée** : annuler la facture, supprimer un acte, réduire un acte ou le total.
- Le **DG** voit les demandes dans sa page Caisse (« Demandes du DAF »), sans nom de patient. Il **accepte** (la modification s'applique aussitôt) ou **refuse** (commentaire obligatoire). Le DAF voit la décision. Tout est inscrit au journal de caisse.

## 3. Renseignements cliniques du médecin vers le laboratoire et l'imagerie

- En envoyant un patient au laboratoire ou à l'imagerie (radiologie, échographie, scanner, IRM), le médecin coche les examens et peut écrire des **renseignements cliniques** : signes, hypothèse, traitement en cours, remarques.
- Bouton « Renseignements cliniques » dans la fiche du patient en consultation pour en envoyer à tout moment.
- Le service d'examens voit une pastille « Renseignements cliniques » sur le patient et les lit en cliquant dessus.
- Visibles **seulement** des médecins, du service d'examens destinataire et de l'administrateur. Jamais dans l'historique ; effacés avec le patient.

## 4. Ayant droit à l'enrôlement

- À la création du patient (accueil) : **téléphone du patient** et **ayant droit** (nom, lien, deuxième numéro à contacter).
- Si l'ayant droit manque, l'accueil est prévenu ; il peut créer quand même (urgence) et le compléter plus tard (accueil, admission, caisse, hospitalisation).
- Le numéro de l'ayant droit doit être différent de celui du patient.
- Visible de l'accueil, de l'admission, de la caisse, du DAF, des médecins et de l'hospitalisation.

## 5. Stock : pharmacie et laboratoire (et imagerie)

- Menu **Stock** pour la pharmacie, le laboratoire, l'imagerie, l'administrateur, le DAF et le DG (lecture seule pour le DG).
- Catégories : pharmacie : **médicaments (principes actifs), produits réactifs, consommables** ; laboratoire et imagerie : **produits actifs (réactifs), consommables (non actifs)**.
- Fiche article : prix de vente, prix d'achat, unité, seuil d'alerte, lot, péremption, article actif ou retiré.
- Mouvements tracés : **entrée** (réception fournisseur), **sortie** (consommation, perte, péremption, retour), **inventaire**, **délivrance au patient**.
- Pharmacie : « Délivrer des produits » depuis la fiche du patient ; le stock baisse et la facture est complétée. Laboratoire : « Produits utilisés » (non facturés par défaut).
- Alertes : ruptures, stock sous le seuil, périmés, périment dans 90 jours. Les produits périmés ne sont plus proposés à la délivrance.
- Indicateurs : articles actifs par catégorie, ruptures, valeur du stock. Export CSV.
- Les quantités changent par **transaction** : deux postes qui délivrent en même temps ne s'écrasent pas, et un stock ne peut pas devenir négatif.

## Données en ligne (Firestore)

Nouveaux documents, tous sous le préfixe de l'hôpital (déjà couverts par `firestore.rules`, rien à changer) :

| Document | Contenu |
|---|---|
| `hopitaux/<hop>--parcours--<clé>` | (existant) patients du moment ; en plus : téléphone, ayant droit, renseignements cliniques, facture |
| `hopitaux/<hop>--caisse--<clé>--<AAAA-MM>` | journal de caisse du mois, sans nom |
| `hopitaux/<hop>--stock--<clé>` | articles en stock |
| `hopitaux/<hop>--stock-mvt--<clé>--<AAAA-MM>` | mouvements de stock du mois (n° du patient, jamais son nom) |
| `hopitaux/<hop>` | (existant) en plus : tarifs |

## Points à décider ensemble

1. **Numéro de version** : j'ai noté **0.10.0** (la suite de 0.9.2). Si tu préfères 1.0, c'est un seul mot à changer.
2. **Confidentialité réelle des renseignements cliniques** : l'écran les réserve aux médecins et aux examens, mais ils sont dans le même document que le parcours. Techniquement, tout compte de l'hôpital connecté peut donc les lire dans la base (même limite que la paie, voir `BASCULE_ETAPE2.md`). Pour une vraie séparation : un document à part, lisible seulement des rôles `medecin`, `examen` et `admin` (le jeton porte déjà le rôle). À faire avant de vendre la fonction comme « dossier médical ».
3. **Rôle de l'administrateur** : il peut encaisser et régler les tarifs, mais pas annuler ni réduire. À garder ?
4. **Facturation automatique** : actuellement, seuls les actes qui ont un tarif sont ajoutés. Sans tarif, rien n'est facturé automatiquement.
5. **Ayant droit obligatoire ou non** : aujourd'hui fortement recommandé (fenêtre d'alerte) mais pas bloquant, pour les urgences.
6. **Imagerie** : elle a aussi son stock (produits de contraste, films, gel). À retirer si inutile.

## Tests

`tests/t_caisse.js` (61 contrôles, 9 navigateurs) : tarifs, comptes Caisse et DAF, ayant droit, avance Mobile Money, facturation automatique, renseignements cliniques visibles du seul laboratoire, stock du laboratoire et de la pharmacie, délivrance et facture, stock insuffisant, articles périmés, sortie sans payer, compte ouvert conservé, alerte à l'accueil, demandes du DAF, décisions du DG, remboursement, journal sans nom, actualisation de la page.

Tous les tests existants passent (`t_regression`, `t_parcours`, `t_rh`, `t_xss`, `t_xss2`, `t_secu`, `t_ergi`, `t_auth`). `t_parcours` a été adapté : l'accueil renseigne maintenant l'ayant droit.
