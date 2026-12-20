# =====================================================================
#  VIGIE 0.9.9 (16/12/2026) - modifications du code d'origine (base-v0.5.html)   # AJOUTE 0.9.9 (fichier entier)
#  ERGI SYSTEMS NUMERIC
#
#  Meme principe que patches_094.py : remplacement de texte verifie
#  (le texte d'origine doit etre present exactement une fois).
#
#   1. Messagerie : un message automatique de niveau inconnu (« info »,
#      envoye par les modules rendez-vous, dossier, transport, facturation)
#      est affiche comme un message normal. Avant : la page Messages
#      s'arretait sur une erreur (NIV['info'] n'existe pas).
#      Defaut trouve par le test en conditions reelles sur la demo de test.
# =====================================================================


def remplacer(h, old, new, n=1):   # AJOUTE 0.9.9
    """Remplace old par new ; old doit apparaitre exactement n fois."""   # AJOUTE 0.9.9
    assert h.count(old) == n, 'patch 0.9.9 : texte introuvable ou ambigu (%d) : %r' % (h.count(old), old[:90])   # AJOUTE 0.9.9
    return h.replace(old, new)   # AJOUTE 0.9.9


def appliquer(h):   # AJOUTE 0.9.9
    # ---------- 1. niveau d'un message : uniquement normal, prio ou urgent
    # SUPPRIME 0.9.9 : function niveau(m){ return m.niv || (m.urgent ? 'urgent' : 'normal'); }
    h = remplacer(h, "  function niveau(m){ return m.niv || (m.urgent ? 'urgent' : 'normal'); }",
        "  function niveau(m){ var n = m.niv || (m.urgent ? 'urgent' : 'normal'); return NIV[n] ? n : 'normal'; }   // MODIFIE 0.9.9 : niveau inconnu (« info » des messages automatiques) = normal")   # AJOUTE 0.9.9
    return h   # AJOUTE 0.9.9
