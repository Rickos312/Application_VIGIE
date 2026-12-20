# =====================================================================
#  VIGIE - image du site web (application statique)
#  ERGI SYSTEMS NUMERIC
#
#  Nginx "unprivileged" : tourne SANS les droits root (utilisateur nginx, port 8080).
#  Version figee pour des deploiements identiques d'une fois sur l'autre.
#  Construite depuis la racine du depot :  docker compose build web
# =====================================================================
FROM nginxinc/nginx-unprivileged:1.27-alpine

# Configuration Firebase du projet ERGI (valeurs du fichier .env, publiques par conception :
# la protection vient des regles Firestore et du service d'authentification)
ARG FIREBASE_API_KEY
ARG FIREBASE_AUTH_DOMAIN
ARG FIREBASE_PROJECT_ID
ARG FIREBASE_STORAGE_BUCKET=""
ARG FIREBASE_MESSAGING_SENDER_ID=""
ARG FIREBASE_APP_ID
ARG VIGIE_VERSION=dev

LABEL org.opencontainers.image.title="VIGIE - site" \
      org.opencontainers.image.vendor="ERGI SYSTEMS NUMERIC" \
      org.opencontainers.image.version="${VIGIE_VERSION}"

# Les fichiers appartiennent a root : Nginx peut les LIRE mais jamais les modifier.
USER root

COPY deploiement/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploiement/web/entetes-securite.conf /etc/nginx/entetes-securite.conf
COPY app/ /usr/share/nginx/html/

RUN set -eu; cd /usr/share/nginx/html; \
    # 1. integrite : les fichiers doivent correspondre aux empreintes du depot
    grep -v -E '(_headers|config\.js)$' EMPREINTES_SHA256.txt | sha256sum -c -s; \
    rm -f _headers EMPREINTES_SHA256.txt; \
    # 2. config.js : configuration propre a ce serveur (aucune valeur ecrite en dur dans le code)
    for v in "$FIREBASE_API_KEY" "$FIREBASE_AUTH_DOMAIN" "$FIREBASE_PROJECT_ID" "$FIREBASE_APP_ID"; do \
      [ -n "$v" ] || { echo "ERREUR : configuration Firebase incomplete (fichier .env)" >&2; exit 1; }; done; \
    for v in "$FIREBASE_API_KEY" "$FIREBASE_AUTH_DOMAIN" "$FIREBASE_PROJECT_ID" "$FIREBASE_STORAGE_BUCKET" "$FIREBASE_MESSAGING_SENDER_ID" "$FIREBASE_APP_ID"; do \
      echo "$v" | grep -qE '^[A-Za-z0-9:._-]*$' || { echo "ERREUR : valeur Firebase invalide : $v" >&2; exit 1; }; done; \
    printf 'window.VIGIE_CONFIG = {"version":"%s","authUrl":"/auth","firebase":{"apiKey":"%s","authDomain":"%s","projectId":"%s","storageBucket":"%s","messagingSenderId":"%s","appId":"%s"}};\n' \
      "$VIGIE_VERSION" "$FIREBASE_API_KEY" "$FIREBASE_AUTH_DOMAIN" "$FIREBASE_PROJECT_ID" "$FIREBASE_STORAGE_BUCKET" "$FIREBASE_MESSAGING_SENDER_ID" "$FIREBASE_APP_ID" > config.js; \
    # 3. pre-compression : Nginx sert les .gz directement au lieu de recompresser 2,4 Mo a chaque visite
    for f in $(find . -type f \( -name '*.html' -o -name '*.js' -o -name '*.json' -o -name '*.css' \)); do gzip -9 -k -n -f "$f"; done; \
    test -s index.html.gz; \
    chmod -R a+rX,go-w /usr/share/nginx/html /etc/nginx/conf.d /etc/nginx/entetes-securite.conf

USER 101
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/sante || exit 1
