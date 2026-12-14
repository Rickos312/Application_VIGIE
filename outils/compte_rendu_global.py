# AJOUTE (14/12/2026) : met en forme le compte rendu du test global des trois grands comptes (tests/t_global.js)
# Usage : python3 outils/compte_rendu_global.py compte_rendu.json docs/TEST_GLOBAL_COMPTE_RENDU.md
# Aucun mot de passe n'est écrit dans le compte rendu (seulement les identifiants de connexion fictifs).
import json, sys, datetime

src, dest = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding='utf-8'))

# Équipe imaginaire : grand compte, sous-compte, personne, rôle dans les scénarios
EQUIPE = [
    ('Administration', 'Administrateur', 'Mme Viviane OKOGO-NDONG', 'crée l\'hôpital, les comptes et les tarifs'),
    ('Administration', 'DG', 'Dr Aurélien MBOUMBA', 'suit l\'activité (historique du parcours, sans les noms)'),
    ('Administration', 'RH (DRH)', 'Mme Clarisse NTSAME', 'retrouve les fiches du personnel créées avec les comptes'),
    ('Administration', 'DAF', 'M. Gaston MAKAYA', 'valide une annulation, reçoit la clôture de caisse, répond au DT'),
    ('Administration', 'Autre : Comptable', 'Mme Inès LEYOUBOU', 'connexion et messagerie'),
    ('Parcours du patient', 'Bureau d\'enrôlement', 'Mme Prudence AKENDENGUE', 'crée les dossiers des 3 patients'),
    ('Parcours du patient', 'Caisse', 'M. Rodrigue OBIANG', 'encaisse, choisit le tarif CNAMGS, facture les nuits, clôture'),
    ('Parcours du patient', 'Infirmier', 'M. Brice NDONG', 'prend les paramètres de Mme ALLOGO'),
    ('Parcours du patient', 'Médecin (Médecine générale)', 'Dr Félicité NDJAVE', 'consultation, ordonnance, prise de sang'),
    ('Parcours du patient', 'Médecin (Cardiologie, Professeur)', 'Pr Octave MAGANGA', 'radiographie, hospitalisation'),
    ('Parcours du patient', 'Major (Urgences)', 'Mme Huguette MOUELE', 'confirme les lits, demande un bio-nettoyage'),
    ('Parcours du patient', 'Labo : prise de sang', 'Mme Laetitia BOUANGA', 'goutte épaisse, résultats au médecin'),
    ('Parcours du patient', 'Labo : radiologie', 'M. Fabrice IVANGA', 'radiographie du thorax, résultats au médecin'),
    ('Parcours du patient', 'Hospitalisation', 'Mme Solange NZIENGUI', 'déclare les lits, ajoute un soin'),
    ('Parcours du patient', 'Pharmacie', 'M. Christian MOUSSOUNDA', 'chiffre et remet les médicaments'),
    ('Parcours du patient', 'Ambulancier', 'M. Jean-Noël KOMBILA', 'compte créé (fonctions prévues plus tard)'),
    ('Parcours du patient', 'Brancardier', 'M. Patrick MOUGOLA', 'compte créé (fonctions prévues plus tard)'),
    ('Contrôle hygiène qualité', 'DT (Directeur technique)', 'M. Ulrich ENGONGA', 'reçoit les signalements, envoie le plombier, écrit au DAF'),
    ('Contrôle hygiène qualité', 'Technicien de surface', 'Mme Rosine MABIKA', 'bio-nettoyage, signale une fuite'),
    ('Contrôle hygiène qualité', 'Électricien', 'M. Désiré NZAMBA', 'même personne que le frigoriste'),
    ('Contrôle hygiène qualité', 'Plombier', 'M. Gildas OYANE', 'répare la fuite, rend compte au DT'),
    ('Contrôle hygiène qualité', 'Informaticien', 'Mlle Sandrine MEBALE', 'compte créé'),
    ('Contrôle hygiène qualité', 'Frigoriste', 'M. Désiré NZAMBA', '2e compte de M. NZAMBA, même fiche du personnel'),
    ('Contrôle hygiène qualité', 'Autre : Agent de stérilisation', 'Mme Odile NGOUA', 'compte créé'),
]
PATIENTS = [
    ('Mme Bérénice ALLOGO', '38 ans, assurée CNAMGS n° 204417731', 'fièvre : paramètres, consultation, prise de sang au tarif CNAMGS, résultats, pharmacie, sortie'),
    ('M. Thierry MOUNGUENGUI', '65 ans, sans CNAMGS', 'cardiologie : radiographie au tarif normal, hospitalisation 2 nuits, soin, sortie'),
    ('Mme Murielle IVALA', '25 ans', 'paiement saisi par erreur « carte » : annulation validée par le DAF, nouvel encaissement'),
]
OBS = [
    ('Aucun défaut bloquant', 'Tous les échanges entre comptes fonctionnent : chaque action d\'un poste est reçue par le poste suivant, et rien n\'est perdu.'),
    # MODIFIE (14/12/2026) : points réglés après le 1er compte rendu (réponses d'Eric)
    ('Prix des nuits d\'hospitalisation (réglé)', 'Les nuits et les soins ont maintenant un prix par défaut, avec deux tarifs comme les examens (sans / avec prise en charge) : '
     'nuit standard 15 000 / 10 000 F, nuit VIP 25 000 / 18 000 F, soin infirmier 5 000 / 3 000 F. Plus de nuit à 0 F (`tests/t_tarifs.js`).'),
    ('Délai de quelques secondes entre services (validé par Eric)', 'Un patient envoyé à la caisse y apparaît 1 à 3 secondes avant les dernières lignes de sa facture (ex. le soin ajouté par l\'hospitalisation). '
     'Si la caisse encaisse dans ce délai, la ligne arrivée ensuite reste « à payer » et la sortie est bloquée jusqu\'au paiement : aucune perte d\'argent, mais un 2e passage en caisse. '
     'Suggestion : afficher « facture en cours de mise à jour » tant que le dossier n\'est pas arrivé.'),
    ('DG', 'Le DG voit la page « Parcours patient » en consultation seule (historique anonyme : nombres et temps d\'attente), pas les salles avec les noms. C\'est le fonctionnement prévu (confirmé par Eric).'),
    ('Ambulancier, brancardier, Contrôle hygiène qualité (réglé)', 'L\'ambulancier et le brancardier scannent le bracelet : 1er scan = prise en charge et « Envoyer vers » (toutes les étapes du parcours), '
     '2e scan = arrivée et temps de trajet (`tests/t_transport.js`). Le Contrôle hygiène qualité traite des tickets d\'intervention avec compteur de temps, clos par le demandeur satisfait '
     '(`tests/t_tickets.js`). Dans ce test global, les signalements passent encore aussi par la messagerie. Seul le compte « Autre » de l\'Administration (Comptable) reste à la messagerie.'),
]

L = []
w = L.append
w('# VIGIE 0.9.8 : test global des trois grands comptes')
w('')
w('Compte rendu généré le ' + datetime.date.today().strftime('%d/%m/%Y') + ' à partir de `tests/t_global.js`.')
w('')
w('**Résultat : ' + str(d['total'] - d['echecs']) + ' vérifications réussies sur ' + str(d['total']) + '.**')
w('')
w('## Comment le test a été fait')
w('')
w('- Un hôpital imaginaire, **' + d['hop'] + '**, créé de zéro.')
w('- Chaque poste travaille sur **son propre ordinateur** (18 navigateurs ouverts en même temps), tous reliés à la même base en ligne (simulée : aucune donnée réelle).')
w('- Les personnes et les patients sont **imaginaires**.')
w('- Chaque vérification regarde le résultat **sur l\'ordinateur qui doit le recevoir** (et pas seulement sur celui qui a agi) : c\'est ce qui prouve que les comptes communiquent.')
w('')
w('## L\'équipe imaginaire')
w('')
w('| Grand compte | Sous-compte | Personne | Rôle dans le test |')
w('|---|---|---|---|')
for g, s, n, r in EQUIPE: w('| ' + ' | '.join([g, s, n, r]) + ' |')
w('')
w('Identifiants de connexion attribués par VIGIE (les mots de passe provisoires ne figurent pas ici) : ' +
  ', '.join(sorted(set(list(d.get('logins', {}).values()) + [v['login'] for v in d.get('comptes', {}).values() if v.get('login')])) ) + '.')
w('')
w('## Les patients imaginaires')
w('')
w('| Patient | Profil | Scénario |')
w('|---|---|---|')
for p in PATIENTS: w('| ' + ' | '.join(p) + ' |')
w('')
w('## Déroulé, étape par étape')
for e in d['etapes']:
    w('')
    w('### ' + e['titre'])
    w('')
    for i, v in enumerate(e['v'], 1):
        w(str(i) + '. ' + ('✅' if v['ok'] else '❌') + ' ' + v['t'] + ('  \n   *Commentaire : ' + v['com'] + '*' if v['com'] else ''))
w('')
w('## Interopérabilité vérifiée')
w('')
w('| De | Vers | Ce qui passe |')
w('|---|---|---|')
for r in [
    ('Enrôlement', 'Caisse', 'patient, facture de consultation, n° CNAMGS'),
    ('Caisse', 'Infirmier', 'patient payé, envoyé à la prise des paramètres'),
    ('Infirmier', 'Médecin', 'paramètres (température, tension, poids…)'),
    ('Médecin', 'Caisse', 'examen demandé, prescripteur ; la caisse choisit le tarif sans / avec CNAMGS'),
    ('Caisse', 'Laboratoire / Radiologie', 'patient « Payé » avec l\'examen'),
    ('Laboratoire / Radiologie', 'Médecin', 'résultats, fichier PDF, message automatique'),
    ('Médecin', 'Pharmacie', 'ordonnance (lignes pré-remplies)'),
    ('Pharmacie', 'Caisse', 'médicaments chiffrés ; remise après paiement seulement'),
    ('Hospitalisation', 'Major', 'lits déclarés à confirmer'),
    ('Médecin', 'Hospitalisation', 'patient installé dans un lit confirmé'),
    ('Hospitalisation', 'Caisse', 'soin et nuits à facturer'),
    ('Caisse', 'DAF', 'demande d\'annulation, clôture, bilan des examens et part CNAMGS'),
    ('DAF', 'Caisse', 'annulation validée'),
    ('Administrateur (Comptes)', 'RH', 'fiches du personnel créées avec les comptes'),
    ('Major', 'Technicien de surface', 'demande de bio-nettoyage (messagerie)'),
    ('Technicien de surface', 'DT', 'signalement d\'une fuite (messagerie)'),
    ('DT', 'Plombier', 'ordre d\'intervention ; compte rendu en retour'),
    ('DT', 'DAF', 'régularisation d\'un achat ; réponse du DAF'),
]: w('| ' + ' | '.join(r) + ' |')
w('')
w('## Observations')
w('')
for t, x in OBS: w('- **' + t + '** : ' + x)
w('')
w('## Relancer le test')
w('')
w('```bash')
w('cd tests && NODE_PATH=$(npm root -g) node t_global.js ../app 8199 /tmp/compte_rendu.json')
w('```')
w('')
w('```bash')
w('python3 outils/compte_rendu_global.py /tmp/compte_rendu.json docs/TEST_GLOBAL_COMPTE_RENDU.md')
w('```')
open(dest, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('Compte rendu écrit : ' + dest)
