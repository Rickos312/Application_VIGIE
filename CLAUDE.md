# Règles du dépôt VIGIE (ERGI SYSTEMS NUMERIC)

- **Sauvegarde obligatoire avant toute modification** : avant de modifier, supprimer ou remplacer du code, créer systématiquement un commit Git de sauvegarde (et le pousser), pour que la version précédente soit toujours préservée. Règle obligatoire, même si elle n'est pas rappelée.
- Commenter chaque ligne de code ajoutée ou supprimée (AJOUTE / SUPPRIME / MODIFIE) et mettre à jour la documentation en même temps.
- `src/base-v0.5.html` est figé : les changements passent par `src/build.py`, `src/patches_094.py` ou les modules (`src/*.js`). Après une modification de `src/`, régénérer `app/index.html` et `app/EMPREINTES_SHA256.txt` (voir DEPLOIEMENT.md, « Au quotidien »).
- Aucune clé, aucun mot de passe ni fichier `.env` dans Git.
- État du projet, décisions d'Eric et reste à faire de la 0.9.8 : voir `REPRISE_CLAUDE_CODE.md`.
