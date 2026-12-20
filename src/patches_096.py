# =====================================================================
#  VIGIE 0.9.6 (03/12/2026) - montee en charge (grands hopitaux)
#  ERGI SYSTEMS NUMERIC
#
#  Modifications du code d'origine (base-v0.5.html, fige) par remplacements
#  de texte verifies, comme pour la 0.9.4 et la 0.9.5. Le reste est dans
#  src/charge.js (morceaux en ligne, archives, IndexedDB).
#
#   1. Lecture en ligne : par morceaux, et seulement s'il y a du nouveau (signal)
#   2. Plus de pointages perdus : suppression de la coupe a 200 pointages au-dela de 900 Ko
#   3. Statut des agents : index des pointages par agent (au lieu de tout parcourir pour chacun)
#   4. Enregistrement local : IndexedDB quand localStorage (5 Mo) est plein
#   5. Suppression de l'hopital : morceaux et archives effaces aussi
# =====================================================================

from patches_094 import remplacer  # AJOUTE : meme fonction verifiee que la 0.9.4


def appliquer(h):  # AJOUTE : applique toutes les modifications 0.9.6
    # ---------------------------------------------------------------- 1. lecture par morceaux
    h = remplacer(h, "  async function lireDistant(id){\n",  # SUPPRIME : lecture d'un seul document (limite de 1 Mo)
                  "  async function lireDistant(id, siChange){\n"  # MODIFIE : siChange = ne rien telecharger si rien n'a change
                  "    if(window.VIGIE_charge) return await avecDelai(VIGIE_charge.lire(await firestore(), id, siChange), 120000);   // AJOUTE 0.9.6 : noyau + morceaux modifies (charge.js)\n")
    h = remplacer(h, "var id = normaliser(S.etab.nom), d = await lireDistant(id);",  # SUPPRIME : tout l'hopital telecharge toutes les 15 s
                  "var id = normaliser(S.etab.nom), d = await lireDistant(id, true);   // MODIFIE 0.9.6 : seulement si le signal annonce un changement")
    # ---------------------------------------------------------------- 2. plus de coupe des donnees envoyees
    h = remplacer(h, "    if(s.length > 900000 && c.pointages && c.pointages.length > 200){ c.pointages = c.pointages.slice(-200); s = JSON.stringify(c); }\n",  # SUPPRIME : seuls les 200 derniers pointages partaient en ligne
                  "    // SUPPRIME 0.9.6 : coupe a 200 pointages au-dela de 900 Ko (l'envoi en morceaux n'a plus cette limite ; les anciens pointages sont archives)\n")
    h = remplacer(h, "    if(s.length > 900000){ c.journal = (c.journal || []).slice(0, 50); s = JSON.stringify(c); }\n",  # SUPPRIME : journal coupe a 50 lignes
                  "    // SUPPRIME 0.9.6 : coupe du journal a 50 lignes (le journal reste limite a 400 lignes ci-dessus)\n")
    # ---------------------------------------------------------------- 3. index des pointages par agent
    h = remplacer(h, "  const v = L.map(x => x.ts ? Object.assign({}, x, {t:Math.floor((x.ts - z) / 60000)}) : x).filter(x => x.t >= -1440);\n",  # SUPPRIME : tous les pointages recopies a chaque nouveau pointage
                  "  const v = L.filter(x => !x.ts || x.ts >= z - 1728e5).map(x => x.ts ? Object.assign({}, x, {t:Math.floor((x.ts - z) / 60000)}) : x).filter(x => x.t >= -1440);   // MODIFIE 0.9.6 : seulement les 2 derniers jours sont recopies\n")
    h = remplacer(h, "  ptsJour.c = {s:L, n:L.length, z, d:L[L.length - 1], v}; return v;\n}",  # AJOUTE : fonction d'index apres ptsJour
                  "  ptsJour.c = {s:L, n:L.length, z, d:L[L.length - 1], v}; return v;\n}\n"
                  "/* AJOUTE 0.9.6 : pointages du jour d'un agent, par un index (avant : tous les pointages parcourus pour chaque agent,\n"
                  "   soit 3,6 s par affichage pour 5 000 agents ; maintenant quelques millisecondes) */\n"
                  "function ptsDe(pid){   // AJOUTE\n"
                  "  ptsJour(); const c = ptsJour.c;   // AJOUTE : index refait seulement quand les pointages changent\n"
                  "  if(!c.ix){ c.ix = new Map(); for(const x of c.v){ let a = c.ix.get(x.pid); if(!a){ a = []; c.ix.set(x.pid, a); } a.push(x); } }   // AJOUTE : agent -> ses pointages\n"
                  "  return c.ix.get(pid) || [];   // AJOUTE\n"
                  "}")
    h = remplacer(h, "const pts = ptsJour().filter(x => x.pid === p.id && x.t <= T).sort((a, b) => a.t - b.t);",  # SUPPRIME : parcours de tous les pointages
                  "const pts = ptsDe(p.id).filter(x => x.t <= T).sort((a, b) => a.t - b.t);   // MODIFIE 0.9.6 : index par agent")
    h = remplacer(h, "const pts = ptsJour().filter(x => x.pid === id).sort((a, b) => a.t - b.t);",  # SUPPRIME : parcours de tous les pointages
                  "const pts = ptsDe(id).slice().sort((a, b) => a.t - b.t);   // MODIFIE 0.9.6 : index par agent (copie avant tri)")
    # ---------------------------------------------------------------- 4. enregistrement local
    h = remplacer(h, "function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) { /* stockage indisponible : on continue en mémoire */ } }",  # SUPPRIME : echec silencieux au-dela de 5 Mo
                  "function save(){ if(window.VIGIE_local){ VIGIE_local.ecrire(KEY, S); return; } try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) { /* stockage indisponible : on continue en mémoire */ } }   // MODIFIE 0.9.6 : IndexedDB si localStorage est plein (charge.js)")
    # ---------------------------------------------------------------- 5. suppression de l'hopital
    h = remplacer(h, "      await avecDelai(c.fs.setDoc(c.fs.doc(c.db, 'hopitaux', id), {nom:nom, supprime:true, maj:maj}), 15000);\n",
                  "      await avecDelai(c.fs.setDoc(c.fs.doc(c.db, 'hopitaux', id), {nom:nom, supprime:true, maj:maj}), 15000);\n"
                  "      if(window.VIGIE_charge) try{ await avecDelai(VIGIE_charge.effacer(c, id), 60000); }catch(e){}   // AJOUTE 0.9.6 : morceaux et archives effaces aussi\n")
    return h  # AJOUTE : code modifie
