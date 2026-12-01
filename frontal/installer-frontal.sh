#!/usr/bin/env bash
# =====================================================================
#  FRONTAL du VPS ERGI - installation et bascule (une seule fois)
#  ERGI SYSTEMS NUMERIC
#
#  sudo bash frontal/installer-frontal.sh            installer le frontal / mettre a jour les adresses
#  sudo bash frontal/installer-frontal.sh --retour   tout remettre comme avant (MbIA reprend 80/443)
#
#  Ce que fait le script :
#   1. copie le frontal dans /opt/frontal et genere la liste des adresses ;
#   2. cree les reseaux frontal-mbia et frontal-vigie (un par application) ;
#   3. MbIA : dans son docker-compose.yml (copie de sauvegarde d'abord), met en
#      commentaire les lignes "ports" de son Caddy et ajoute le reseau
#      frontal-mbia ; chaque ligne retiree ou ajoutee est annotee ;
#   4. bascule : le Caddy de MbIA libere 80/443, le frontal les prend
#      (coupure de quelques secondes pour MbIA) ;
#   5. verifie que MbIA repond toujours ; sinon, remet tout comme avant.
#  La configuration de MbIA (Caddyfile, api, base) n'est pas modifiee.
# =====================================================================
set -euo pipefail

ICI="$(cd "$(dirname "$0")" && pwd)"
CIBLE=/opt/frontal
MODE="${1:-installer}"

rouge(){ printf '\033[31m%s\033[0m\n' "$*"; }
err(){ echo; rouge "ERREUR : $*" >&2; exit 1; }
ok(){ echo "  ✓ $*"; }
info(){ echo "  · $*"; }
titre(){ echo; echo "== $*"; }

[ "$(id -u)" -eq 0 ] || err "lancez avec sudo : sudo bash frontal/installer-frontal.sh"
command -v docker >/dev/null && docker info >/dev/null 2>&1 || err "Docker ne repond pas."
command -v python3 >/dev/null || err "python3 manque (apt-get install -y python3)."

mkdir -p "$CIBLE"
[ -f "$CIBLE/.env" ] || cp "$ICI/.env.exemple" "$CIBLE/.env"
set -a; . "$CIBLE/.env"; set +a
MBIA_CADDY="${MBIA_CADDY:-mbia-caddy-1}"
[ -n "${VIGIE_DOMAINE:-}" ] || err "VIGIE_DOMAINE vide dans $CIBLE/.env"

# ---- ou se trouve le docker-compose.yml de MbIA ? (etiquettes posees par Docker Compose)
docker inspect "$MBIA_CADDY" >/dev/null 2>&1 || err "conteneur Caddy de MbIA '$MBIA_CADDY' introuvable (MBIA_CADDY dans $CIBLE/.env)."
lbl(){ docker inspect "$MBIA_CADDY" --format "{{index .Config.Labels \"$1\"}}"; }
MBIA_DOSSIER="$(lbl com.docker.compose.project.working_dir)"
MBIA_FICHIER="$(lbl com.docker.compose.project.config_files | cut -d, -f1)"
MBIA_SERVICE="$(lbl com.docker.compose.service)"
MBIA_PROJET="$(lbl com.docker.compose.project)"
[ -f "$MBIA_FICHIER" ] || err "docker-compose.yml de MbIA introuvable ($MBIA_FICHIER)."
SAUVEGARDE="$MBIA_FICHIER.avant-frontal"
mbia_compose(){ (cd "$MBIA_DOSSIER" && docker compose -p "$MBIA_PROJET" -f "$MBIA_FICHIER" "$@"); }
# une adresse de MbIA (pour verifier qu'elle repond apres la bascule), lue dans son Caddyfile
CF="$(docker inspect "$MBIA_CADDY" --format '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}')"
# MODIFIE : l'adresse peut etre ecrite en clair (mbia.exemple.com) ou par une variable ({$DOMAIN}) ;
# dans ce cas sa valeur est lue dans l'environnement du conteneur Caddy de MbIA. MBIA_ADRESSE (.env) l'impose.
MBIA_ADRESSE="${MBIA_ADRESSE:-}"
if [ -z "$MBIA_ADRESSE" ] && [ -f "$CF" ]; then
  PREMIERE="$(grep -vE '^[[:space:]]*(#|$)' "$CF" | grep -E '^[^[:space:]{(]|^\{\$' | grep -vE '^\{[[:space:]]*$' | head -1 | awk '{print $1}' | sed 's/,$//')"
  case "$PREMIERE" in
    '{$'*'}'*) VAR="$(echo "$PREMIERE" | sed -E 's/^\{\$([A-Za-z0-9_]+)(:[^}]*)?\}.*/\1/')"
               MBIA_ADRESSE="$(docker inspect "$MBIA_CADDY" --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n "s/^$VAR=//p" | head -1)" ;;
    *) MBIA_ADRESSE="$(echo "$PREMIERE" | sed -E 's#^https?://##; s#[:/].*$##')" ;;
  esac
  [[ "$MBIA_ADRESSE" =~ ^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]] && [ "$MBIA_ADRESSE" != "$VIGIE_DOMAINE" ] || MBIA_ADRESSE=""
fi
[ -n "$MBIA_ADRESSE" ] || [ "$MODE" = "--retour" ] || err "adresse de MbIA introuvable : indiquez-la dans $CIBLE/.env (MBIA_ADRESSE=...) pour que le script puisse verifier MbIA apres la bascule."

verifier_mbia(){
  [ -n "$MBIA_ADRESSE" ] || { info "adresse de MbIA inconnue : verifiez-la dans un navigateur"; return 0; }
  for i in $(seq 1 15); do
    c="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 5 --resolve "$MBIA_ADRESSE:443:127.0.0.1" "https://$MBIA_ADRESSE/" || true)"
    [ "$c" != "000" ] && { ok "MbIA repond (https://$MBIA_ADRESSE -> $c)"; return 0; }
    sleep 2
  done
  return 1
}

retour(){
  titre "Retour a la situation d'avant le frontal"
  (cd "$CIBLE" && docker compose down 2>/dev/null) || true
  if [ -f "$SAUVEGARDE" ]; then cp -p "$SAUVEGARDE" "$MBIA_FICHIER"; ok "docker-compose.yml de MbIA restaure a l'identique"; fi
  mbia_compose up -d "$MBIA_SERVICE" >/dev/null 2>&1 && ok "Caddy de MbIA a nouveau sur les ports 80/443"
  docker network disconnect frontal-mbia "$MBIA_CADDY" >/dev/null 2>&1 || true
  # AJOUTE : on attend que MbIA reponde a nouveau (quelques secondes de redemarrage)
  verifier_mbia || rouge "MbIA ne repond pas encore : verifiez avec  docker ps  et  docker logs $MBIA_CADDY"
}
if [ "$MODE" = "--retour" ]; then retour; exit 0; fi

# ---------------------------------------------------------------- 1. fichiers du frontal
titre "1. Fichiers du frontal ($CIBLE)"
cp "$ICI/docker-compose.yml" "$ICI/haproxy.cfg" "$CIBLE/"
# liste des adresses : VIGIE_DOMAINE (et ADRESSES_VIGIE_EN_PLUS, separees par des espaces) -> VIGIE ; tout le reste -> MbIA
: > "$CIBLE/sni.map"; : > "$CIBLE/http.map"
for d in $VIGIE_DOMAINE ${ADRESSES_VIGIE_EN_PLUS:-}; do
  [[ "$d" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || err "adresse invalide : $d"
  echo "$d vigie_https" >> "$CIBLE/sni.map"; echo "$d vigie_http" >> "$CIBLE/http.map"
done
ok "adresses de VIGIE : $(cut -d' ' -f1 "$CIBLE/sni.map" | tr '\n' ' ')(toutes les autres -> MbIA)"
ok "adresse de MbIA verifiee apres la bascule : $MBIA_ADRESSE"

# ---------------------------------------------------------------- 2. reseaux
titre "2. Reseaux (un par application)"
for r in frontal-mbia frontal-vigie; do
  docker network inspect "$r" >/dev/null 2>&1 && ok "reseau $r present" || { docker network create "$r" >/dev/null; ok "reseau $r cree"; }
done

# ---------------------------------------------------------------- 3. MbIA : ports -> frontal
titre "3. MbIA : son Caddy confie les ports 80/443 au frontal"
if grep -q 'frontal-mbia' "$MBIA_FICHIER"; then
  ok "docker-compose.yml de MbIA deja prepare ($MBIA_FICHIER)"
else
  cp -p "$MBIA_FICHIER" "$SAUVEGARDE"
  python3 - "$MBIA_FICHIER" "$MBIA_SERVICE" <<'PY'
import re, sys
f, svc = sys.argv[1], sys.argv[2]
L = open(f, encoding='utf-8').read().split('\n')
ind = lambda s: len(s) - len(s.lstrip(' '))
utile = lambda s: s.strip() and not s.strip().startswith('#')
i_srv = next(i for i, l in enumerate(L) if re.match(r'^services:\s*$', l))
i_svc = next(i for i in range(i_srv + 1, len(L)) if re.match(r'^\s+' + re.escape(svc) + r':\s*$', L[i]))
n_svc = ind(L[i_svc])
fin = next((i for i in range(i_svc + 1, len(L)) if utile(L[i]) and ind(L[i]) <= n_svc), len(L))
enfants = [i for i in range(i_svc + 1, fin) if utile(L[i])]
n_cle = ind(L[enfants[0]])
T = '# SUPPRIME (frontal) : '
# a) les lignes "ports" du Caddy de MbIA sont mises en commentaire (le frontal prend 80/443)
i_p = next((i for i in range(i_svc + 1, fin) if utile(L[i]) and ind(L[i]) == n_cle and re.match(r'^\s*ports:', L[i])), None)
if i_p is not None:
    j = i_p + 1
    while j < fin and (not L[j].strip() or ind(L[j]) > n_cle or (L[j].strip().startswith('-') and ind(L[j]) >= n_cle)):
        if L[j].strip() and not L[j].strip().startswith('#'): L[j] = ' ' * ind(L[j]) + T + L[j].strip()
        j += 1
    L[i_p] = ' ' * n_cle + T + L[i_p].strip() + '   # les ports 80/443 du serveur sont desormais tenus par le frontal (/opt/frontal)'
# b) le reseau frontal-mbia est ajoute au Caddy de MbIA
A = '   # AJOUTE (frontal) : '
i_n = next((i for i in range(i_svc + 1, fin) if utile(L[i]) and ind(L[i]) == n_cle and re.match(r'^\s*networks:', L[i])), None)
if i_n is None:
    bloc = [' ' * n_cle + 'networks:' + A + 'le Caddy de MbIA reste sur son reseau habituel et rejoint le frontal',
            ' ' * (n_cle + 2) + '- default' + A + "reseau habituel de MbIA (api, base de donnees)",
            ' ' * (n_cle + 2) + '- frontal-mbia' + A + 'lien avec le frontal, et lui seul']
    k = fin
    while k > i_svc + 1 and not utile(L[k - 1]): k -= 1
    L[k:k] = bloc
else:
    s = L[i_n].strip()
    m = re.match(r'networks:\s*\[(.*)\]', s)
    if m:
        L[i_n] = ' ' * n_cle + 'networks: [' + m.group(1).strip() + ', frontal-mbia]' + A + 'frontal-mbia'
    else:
        j = i_n + 1
        while j < fin and (not L[j].strip() or ind(L[j]) > n_cle): j += 1
        enf = [k for k in range(i_n + 1, j) if utile(L[k])]
        n2 = ind(L[enf[0]]) if enf else n_cle + 2
        liste = enf and L[enf[0]].strip().startswith('-')
        L.insert(enf[-1] + 1 if enf else i_n + 1, ' ' * n2 + ('- frontal-mbia' if liste else 'frontal-mbia: {}') + A + 'lien avec le frontal, et lui seul')
# c) declaration du reseau frontal-mbia (cree par installer-frontal.sh)
decl = ['  frontal-mbia:' + A + 'reseau partage avec le frontal uniquement',
        '    name: frontal-mbia',
        '    external: true']
i_net = next((i for i, l in enumerate(L) if re.match(r'^networks:\s*$', l)), None)
if i_net is None:
    while L and not L[-1].strip(): L.pop()
    L += ['', 'networks:' + A + 'reseaux de MbIA', '  default: {}' + A + 'reseau habituel de MbIA (inchange)'] + decl + ['']
else:
    j = i_net + 1
    while j < len(L) and (not L[j].strip() or ind(L[j]) > 0 or L[j].startswith('#')): j += 1
    while j > i_net + 1 and not L[j - 1].strip(): j -= 1
    L[j:j] = decl
open(f, 'w', encoding='utf-8').write('\n'.join(L))
PY
  if ! mbia_compose config -q 2>/tmp/frontal-mbia.log; then
    cat /tmp/frontal-mbia.log | tail -5; cp -p "$SAUVEGARDE" "$MBIA_FICHIER"
    err "la nouvelle configuration de MbIA est refusee par Docker : fichier restaure, rien n'a change."
  fi
  ok "docker-compose.yml de MbIA prepare et valide (sauvegarde : $SAUVEGARDE)"
  info "modifications annotees « SUPPRIME (frontal) » et « AJOUTE (frontal) » dans le fichier"
fi

# ---------------------------------------------------------------- 4. bascule
titre "4. Bascule des ports 80/443 vers le frontal"
(cd "$CIBLE" && docker compose config -q) || err "configuration du frontal invalide"
(cd "$CIBLE" && docker compose pull -q) 2>/dev/null || docker image inspect haproxy:3.0-alpine >/dev/null 2>&1 || err "impossible de telecharger l'image du frontal (haproxy:3.0-alpine)"
if docker ps --format '{{.Names}}' | grep -qx frontal-haproxy; then
  (cd "$CIBLE" && docker compose up -d --force-recreate) >/dev/null
  ok "frontal mis a jour (liste des adresses rechargee)"
else
  info "coupure de quelques secondes pour MbIA..."
  mbia_compose up -d "$MBIA_SERVICE" >/dev/null 2>&1 || { retour; err "le Caddy de MbIA n'a pas redemarre : tout a ete remis comme avant."; }
  if ! (cd "$CIBLE" && docker compose up -d) >/tmp/frontal-up.log 2>&1; then
    tail -5 /tmp/frontal-up.log; retour; err "le frontal n'a pas demarre : tout a ete remis comme avant."
  fi
  ok "le frontal tient les ports 80/443"
fi

# ---------------------------------------------------------------- 5. verifications
titre "5. Verifications"
verifier_mbia || { retour; err "MbIA ne repond plus par le frontal : tout a ete remis comme avant."; }
# AJOUTE : le Caddy de VIGIE est (re)demarre maintenant que le frontal tient 80/443,
# pour qu'il demande son certificat HTTPS tout de suite (et non chez l'ancien detenteur des ports).
VIGIE_DIR="$(cd "$ICI/.." && pwd)"
if docker ps -a --format '{{.Names}}' | grep -qx vigie-web && [ -f "$VIGIE_DIR/docker-compose.yml" ]; then
  # (le conteneur attend 4 s au demarrage, le temps que le frontal le trouve : voir docker-compose.yml de VIGIE)
  (cd "$VIGIE_DIR" && docker compose up -d --force-recreate caddy >/dev/null 2>&1) || true
  info "certificat HTTPS de VIGIE en cours d'obtention (jusqu'a 1 minute)..."
  c=000
  for i in $(seq 1 30); do
    c="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "https://$VIGIE_DOMAINE/sante" || true)"
    [ "$c" = 200 ] && break; sleep 3
  done
  if [ "$c" = 200 ]; then ok "VIGIE repond en HTTPS avec un certificat valide (https://$VIGIE_DOMAINE)"
  else info "VIGIE n'a pas encore son certificat : verifiez le DNS (A $VIGIE_DOMAINE), puis : cd $VIGIE_DIR && docker compose logs caddy --tail 30"; fi
else
  info "VIGIE n'est pas encore deployee : sudo bash $VIGIE_DIR/deploiement/deployer.sh"
fi
echo
echo "Termine. Frontal : /opt/frontal   |   Journal : docker logs frontal-haproxy --tail 50"
echo "Retour a la situation d'avant : sudo bash $ICI/installer-frontal.sh --retour"
