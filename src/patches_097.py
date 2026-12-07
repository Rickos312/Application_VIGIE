# =====================================================================
#  VIGIE 0.9.7 (07/12/2026) - reconnaissance faciale : un visage illisible ne bloque plus la borne
#  ERGI SYSTEMS NUMERIC
#
#  Modifications du code d'origine (base-v0.5.html, fige) par remplacements
#  de texte verifies, comme pour les versions 0.9.4 a 0.9.6.
#
#  Probleme : chaque visage est chiffre avec une cle propre au navigateur qui l'a
#  enregistre (cle non exportable, IndexedDB). Un visage enregistre sur un autre
#  appareil, ou apres un effacement des donnees du navigateur, ne peut pas etre
#  dechiffre par la borne. Avant : un seul visage illisible faisait echouer tout le
#  dechiffrement (Promise.all) et la borne passait au QR code pour tout le monde,
#  avec le message trompeur « module de reconnaissance faciale indisponible ».
#
#   1. Chaque visage est dechiffre separement : les visages illisibles sont ignores
#   2. Messages distincts : module non charge / visages illisibles sur ce poste
#   3. Journal : liste des agents dont le visage est a reenregistrer sur ce poste
# =====================================================================

from patches_094 import remplacer  # AJOUTE : meme fonction verifiee que la 0.9.4


def appliquer(h):  # AJOUTE : applique toutes les modifications 0.9.7
    h = remplacer(h,
        # SUPPRIME : dechiffrement de tous les visages d'un bloc (un seul echec = tout echoue)
        "  try { await chargerVisage(); VERIF.modeles = await Promise.all(candidats.map(async p => ({p, d: await dechiffrerModele(S.bio[p.id])}))); }\n"
        "  catch(e){ return passerQR('Le module de reconnaissance faciale est indisponible'); }\n",
        # AJOUTE 0.9.7 : chargement du module et dechiffrement separes, visage par visage
        "  try { await chargerVisage(); }   // MODIFIE 0.9.7 : le chargement du module est verifie seul\n"
        "  catch(e){ return passerQR('Le module de reconnaissance faciale n\\'a pas pu être chargé (connexion ou fichiers manquants)'); }   // MODIFIE 0.9.7 : message precis\n"
        "  const lus = await Promise.all(candidats.map(async p => { try { return {p, d: await dechiffrerModele(S.bio[p.id])}; } catch(e){ return {p, d:null}; } }));   // AJOUTE 0.9.7 : un echec ne bloque plus les autres\n"
        "  VERIF.modeles = lus.filter(m => m.d);   // AJOUTE 0.9.7 : seuls les visages lisibles sur ce poste sont compares\n"
        "  const illisibles = lus.filter(m => !m.d).map(m => m.p);   // AJOUTE 0.9.7 : visages enregistres sur un autre appareil\n"
        "  if(illisibles.length){   // AJOUTE 0.9.7\n"
        "    const cle = illisibles.map(p => p.id).sort().join(',');   // AJOUTE 0.9.7 : une seule ligne de journal par liste (pas a chaque passage)\n"
        "    if(window._bioIllisibles !== cle){ window._bioIllisibles = cle;   // AJOUTE 0.9.7\n"
        "      S.journal.unshift({t:new Date().toISOString(), txt:`Reconnaissance faciale : ${illisibles.length} visage(s) enregistré(s) sur un autre appareil, illisible(s) sur cette borne, à réenregistrer ici : ${illisibles.slice(0, 20).map(p => p.prenom + ' ' + p.nom).join(', ')}${illisibles.length > 20 ? '…' : ''}`}); save(); }   // AJOUTE 0.9.7\n"
        "  }\n"
        "  if(!VERIF.modeles.some(m => m.p.serviceId === BORNE.sid)){   // AJOUTE 0.9.7 : aucun visage lisible pour ce service\n"
        "    return passerQR('Les visages de ce service ont été enregistrés sur un autre appareil (ou les données du navigateur ont été effacées) : réenregistrez-les sur cette borne');   // AJOUTE 0.9.7\n"
        "  }\n")
    return h
