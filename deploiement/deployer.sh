#!/usr/bin/env bash
# =====================================================================
#  VIGIE - installation / mise a jour sur le VPS ERGI (Docker)
#  ERGI SYSTEMS NUMERIC
#
#  A lancer depuis le dossier du depot sur le serveur (par defaut /opt/vigie) :
#     sudo bash deploiement/deployer.sh            installer ou mettre a jour
#     sudo bash deploiement/deployer.sh --verifier verifier sans rien changer
#     sudo bash deploiement/deployer.sh --retour   revenir a la version precedente
#
#  VIGIE est independante de MbIA : ce script ne lit ni ne modifie RIEN de MbIA.
#  Il ne touche qu'aux conteneurs, reseaux et volumes de VIGIE.
#
#  Ce que fait le script, dans l'ordre (il s'arrete a la premiere erreur) :
#   1. verifie Docker, le fichier .env et la cle de service Firebase ;
#   2. cree le reseau "frontal-vigie" s'il n'existe pas encore ;
#   3. construit les images, garde la version precedente pour un retour arriere,
#      demarre les conteneurs et attend qu'ils soient en bonne sante ;
#   4. verifie que VIGIE repond par le frontal s'il est installe.
#
#  SUPPRIME (independance) : les anciennes etapes qui reliaient VIGIE au Caddy de
#  MbIA (reseau vigie-proxy, bloc ajoute au Caddyfile de MbIA, rechargement du
#  Caddy de MbIA). VIGIE a maintenant son propre Caddy (conteneur vigie-caddy).
# =====================================================================
set -euo pipefail

RACINE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RACINE"
MODE="${1:-deployer}"

rouge(){ printf '\033[31m%s\033[0m\n' "$*"; }
err(){ echo; rouge "ERREUR : $*" >&2; exit 1; }
ok(){ echo "  ✓ $*"; }
info(){ echo "  · $*"; }
titre(){ echo; echo "== $*"; }

[ "$(id -u)" -eq 0 ] || err "lancez avec sudo : sudo bash deploiement/deployer.sh"

# ---------------------------------------------------------------- 1. verifications
titre "1. Verifications"
command -v docker >/dev/null || err "Docker n'est pas installe."
docker info >/dev/null 2>&1 || err "Docker ne repond pas (systemctl status docker)."
docker compose version >/dev/null 2>&1 || err "Le module 'docker compose' manque."
ok "Docker $(docker version --format '{{.Server.Version}}') et Compose $(docker compose version --short)"

[ -f .env ] || err "fichier .env absent : cp .env.exemple .env puis completez-le (DEPLOIEMENT.md, etape 3)."
chmod 600 .env
set -a; . ./.env; set +a
for v in VIGIE_DOMAINE EMAIL_HTTPS FIREBASE_API_KEY FIREBASE_AUTH_DOMAIN FIREBASE_PROJECT_ID FIREBASE_APP_ID; do   # MODIFIE : + EMAIL_HTTPS (certificats du Caddy de VIGIE)
  [ -n "${!v:-}" ] || err "$v est vide dans .env"
done
[[ "$VIGIE_DOMAINE" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || err "VIGIE_DOMAINE invalide : $VIGIE_DOMAINE"
VERSION="${VIGIE_VERSION:-0.9.6}"   # MODIFIE 0.9.6 (avant : 0.9.5)
ok ".env complet (adresse : $VIGIE_DOMAINE, projet Firebase : $FIREBASE_PROJECT_ID)"

CLE=secrets/cle-service-firebase.json
[ -f "$CLE" ] || err "cle de service Firebase absente : $CLE (DEPLOIEMENT.md, etape 3)."
python3 - "$CLE" "$FIREBASE_PROJECT_ID" <<'PY' || err "la cle $CLE n'est pas une cle de compte de service du projet $FIREBASE_PROJECT_ID"
import json, sys
k = json.load(open(sys.argv[1]))
assert k.get('type') == 'service_account' and k.get('private_key') and k.get('client_email')
assert k.get('project_id') == sys.argv[2], 'projet different : %s' % k.get('project_id')
PY
chown 1000:1000 secrets "$CLE"; chmod 700 secrets; chmod 400 "$CLE"   # lisible seulement par l'utilisateur des conteneurs
ok "cle de service Firebase valide (projet $FIREBASE_PROJECT_ID, lecture seule)"

# AJOUTE (independance) : le port local de la console ne doit pas etre deja pris (par MbIA ou autre)
PORT_CONSOLE="${VIGIE_CONSOLE_PORT:-8730}"
if ss -ltnH "sport = :$PORT_CONSOLE" 2>/dev/null | grep -q . && ! docker ps --format '{{.Names}}' | grep -qx vigie-console; then
  err "le port local $PORT_CONSOLE est deja utilise : choisissez VIGIE_CONSOLE_PORT dans .env"
fi
ok "console ERGI de VIGIE : port local $PORT_CONSOLE"

if [ "$MODE" = "--verifier" ]; then
  titre "Etat actuel"; docker compose ps; exit 0
fi

# ---------------------------------------------------------------- retour arriere
if [ "$MODE" = "--retour" ]; then
  titre "Retour a la version precedente"
  for img in vigie-web vigie-serveur; do
    docker image inspect "$img:precedent" >/dev/null 2>&1 || err "aucune version precedente de $img"
    docker tag "$img:precedent" "$img:$VERSION"
  done
  docker compose up -d --no-build --remove-orphans
  ok "version precedente remise en service"; exit 0
fi

# ---------------------------------------------------------------- 2. reseau du frontal
# MODIFIE : etait "reseau partage avec Caddy (vigie-proxy) + bloc dans le Caddyfile de MbIA".
# Maintenant : seulement le reseau frontal-vigie (VIGIE <-> frontal), cree s'il manque.
titre "2. Reseau frontal-vigie"
docker network inspect frontal-vigie >/dev/null 2>&1 && ok "reseau frontal-vigie present" || { docker network create frontal-vigie >/dev/null; ok "reseau frontal-vigie cree"; }

# ---------------------------------------------------------------- 3. images et conteneurs
titre "3. Construction et demarrage de VIGIE $VERSION"
for img in vigie-web vigie-serveur; do
  docker image inspect "$img:$VERSION" >/dev/null 2>&1 && docker tag "$img:$VERSION" "$img:precedent" || true
done
docker compose build --pull 2>/dev/null || docker compose build   # --pull : derniers correctifs des images de base ; sans, si le registre est indisponible
# AJOUTE : le Caddy de VIGIE ne demarre que si le frontal tient deja les ports 80/443.
# Sinon, Let's Encrypt frapperait chez l'application qui tient encore ces ports et la
# demande de certificat echouerait (et compterait dans les limites de Let's Encrypt).
if docker ps --format '{{.Names}}' | grep -qx frontal-haproxy; then FRONTAL=oui; else FRONTAL=non; fi
if [ "$FRONTAL" = oui ]; then
  docker compose up -d --remove-orphans
else
  docker compose up -d --remove-orphans web auth console
  docker compose stop caddy >/dev/null 2>&1 || true
fi
info "attente du demarrage..."
for i in $(seq 1 45); do
  W="$(docker inspect -f '{{.State.Health.Status}}' vigie-web 2>/dev/null || true)"
  A="$(docker inspect -f '{{.State.Health.Status}}' vigie-auth 2>/dev/null || true)"
  [ "$W" = healthy ] && [ "$A" = healthy ] && break; sleep 2
done
[ "$W" = healthy ] || { docker compose logs --tail 30 web; err "le site (vigie-web) ne demarre pas. Retour possible : sudo bash deploiement/deployer.sh --retour"; }
[ "$A" = healthy ] || { docker compose logs --tail 30 auth; err "le service d'authentification (vigie-auth) ne demarre pas. Retour possible : sudo bash deploiement/deployer.sh --retour"; }
ok "vigie-web et vigie-auth en bonne sante"
# AJOUTE (independance) : le Caddy propre a VIGIE (demarre seulement quand le frontal est en place)
if [ "$FRONTAL" = oui ]; then
  for i in $(seq 1 15); do docker inspect -f '{{.State.Running}}' vigie-caddy 2>/dev/null | grep -q true && break; sleep 2; done
  docker inspect -f '{{.State.Running}}' vigie-caddy 2>/dev/null | grep -q true && ok "vigie-caddy (HTTPS de VIGIE) demarre" || { docker compose logs --tail 30 caddy; err "le Caddy de VIGIE ne demarre pas."; }
else
  info "vigie-caddy (HTTPS) sera demarre par installer-frontal.sh, une fois le frontal en place"
fi
sleep 2
if docker logs vigie-console 2>&1 | tail -1 | grep -q 'en attente'; then
  info "console ERGI en attente de son mot de passe : docker compose exec -it console node vigie-console.js mot-de-passe  (DEPLOIEMENT.md, etape 7)"
elif docker inspect -f '{{.State.Running}}' vigie-console 2>/dev/null | grep -q true; then
  ok "vigie-console demarree (127.0.0.1:$PORT_CONSOLE, tunnel SSH)"
else
  info "vigie-console arretee : docker compose logs console"
fi

# ---------------------------------------------------------------- 4. verification
# MODIFIE : on ne recharge plus le Caddy de MbIA ; on verifie VIGIE par le frontal s'il est installe.
titre "4. Publication en HTTPS"
if docker ps --format '{{.Names}}' | grep -qx frontal-haproxy; then
  ok "frontal present (frontal-haproxy) : il transmet $VIGIE_DOMAINE a vigie-caddy"
  if curl -fsS -o /dev/null --max-time 15 "https://$VIGIE_DOMAINE/sante" 2>/dev/null; then
    ok "https://$VIGIE_DOMAINE repond (certificat HTTPS valide)"
  else
    info "https://$VIGIE_DOMAINE ne repond pas encore : verifiez l'enregistrement DNS (A $VIGIE_DOMAINE -> IP du VPS)."
    info "le Caddy de VIGIE obtient le certificat des que le DNS est en place ; journal : docker compose logs caddy"
  fi
else
  rouge "Frontal pas encore installe : VIGIE tourne mais n'est pas encore visible sur Internet."
  echo "  installez-le une fois : sudo bash $RACINE/frontal/installer-frontal.sh  (DEPLOIEMENT.md, etape 5)"
fi
docker image prune -f >/dev/null 2>&1 || true

echo
echo "Termine. VIGIE : https://$VIGIE_DOMAINE"
echo "Etat : docker compose ps   |   Journaux : docker compose logs -f   |   Retour arriere : sudo bash deploiement/deployer.sh --retour"
