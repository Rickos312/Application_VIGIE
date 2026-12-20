# AJOUTE 1.0 SIH (20/12/2026) : fichier nouveau, appele par build.py et pour app/mentions-legales.html
"""Remplace le nom affiché « VIGIE » par « SIH » (Système d'Information Hospitalier)
dans un index.html construit, sans toucher aux noms techniques :
VIGIE_xxx (fonctions), VIGIE1 / VIGIE2 (format des badges QR), const VIGIE (logo),
clés « vigie. » en minuscules, ni aux images en base64.
"""
import re

GRAMMAIRE = [
    ("<b>VIGIE</b> suit", "Le <b>SIH</b> suit"),
    ("Bienvenue dans VIGIE", "Bienvenue dans le SIH"),
    ("Bienvenue sur VIGIE", "Bienvenue sur le SIH"),
    ("VIGIE – Veille des équipes hospitalières", "SIH – Système d'Information Hospitalier"),
    ("Veille des équipes hospitalières", "Système d'Information Hospitalier"),
    (">Veille des équipes<", ">Système d'Information Hospitalier<"),
    ("'VIGIE_' +", "'SIH_' +"),
    ("abonnement VIGIE", "abonnement SIH"),
    ("V<b>eille</b> · I<b>ntelligente</b> · G<b>estion</b> · I<b>ntervenants</b> · É<b>quipes</b>",
     "S<b>ystème</b> · I<b>nformation</b> · H<b>ospitalier</b>"),
    ("<p>Présence, affectations, badges et contrôle d'accès des équipes soignantes, en temps réel.</p>",
     "<p>Suivi des patients, coordination des soins, ressources humaines et pilotage de la performance hospitalière, sur une seule plateforme.</p>"),
    ("utiliser VIGIE", "utiliser le SIH"),
]
PREPOSITIONS = [(r"\bdans VIGIE\b", "dans le SIH"), (r"(?<=\s)à VIGIE\b", "au SIH"),
                (r"\b([dD])e VIGIE\b", r"\1u SIH"), (r"\bavec VIGIE\b", "avec le SIH"),
                (r"\bpour VIGIE\b", "pour le SIH"), (r"\bque VIGIE\b", "que le SIH"),
                (r"\bpar VIGIE\b", "par le SIH"), (r"\b([Oo])uvrez VIGIE\b", r"\1uvrez le SIH"),   # MODIFIE 1.0 SIH : aussi « ouvrez » (page /__demo)
                (r"\bOuvrir VIGIE\b", "Ouvrir le SIH"),   # AJOUTE 1.0 SIH : page /__demo
                (r"\bsur VIGIE\b", "sur le SIH")]
VERBES = r"(suit|prévient|conserve|reprend|récupère|rouvre|va|le signale|est|garde|vérifie)"   # MODIFIE 1.0 SIH : + garde, vérifie (page /__demo)

def renommer(h):
    # 1. images et longues chaînes base64 mises de côté
    caches = []
    def cacher(m):
        caches.append(m.group(0)); return '\x00%d\x00' % (len(caches) - 1)
    h = re.sub(r"[A-Za-z0-9+/=]{300,}", cacher, h)
    # 2. noms techniques protégés
    h = h.replace('const VIGIE =', '\x01CONSTV\x01')
    for a, b in GRAMMAIRE: h = h.replace(a, b)
    for a, b in PREPOSITIONS: h = re.sub(a, b, h)
    # 3. « VIGIE suit… » : sujet de la phrase -> « Le SIH suit » / « le SIH suit »
    def sujet(m):
        avant = m.group(1)
        debut = avant == '' or avant[-1] in '"\'>`' or avant.rstrip()[-1:] in '.!?'
        return avant + ('Le' if debut else 'le') + ' SIH ' + m.group(2)
    h = re.sub(r"(^|[\s\S]{0,3}?)(?<![\w.])VIGIE " + VERBES + r"\b",
               lambda m: sujet(m), h, flags=re.M)
    # 4. le reste : mot isolé VIGIE (pas VIGIE_, VIGIE1, window.VIGIE…)
    h = re.sub(r"(?<![\w.])VIGIE(?![\w])", "SIH", h)
    h = h.replace('\x01CONSTV\x01', 'const VIGIE =')
    h = re.sub(r"\x00(\d+)\x00", lambda m: caches[int(m.group(1))], h)
    return h

def renommer_mentions(h):
    """Page mentions-legales.html : même renommage ; la marque VIGIE reste protégée à côté du nom SIH."""
    h = renommer(h)
    a = "la marque et le nom « SIH »"
    assert h.count(a) == 1, a
    h = h.replace("Dernière mise à jour : 3 décembre 2026", "Dernière mise à jour : 20 décembre 2026")
    return h.replace(a, "les marques et noms « VIGIE » et « SIH – Système d'Information Hospitalier »")

if __name__ == '__main__':
    import sys
    s = open(sys.argv[1], encoding='utf-8').read()
    f = renommer_mentions if 'mentions' in sys.argv[1] else renommer
    open(sys.argv[2], 'w', encoding='utf-8').write(f(s))
