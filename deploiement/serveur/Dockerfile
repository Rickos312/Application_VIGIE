# =====================================================================
#  VIGIE - image du serveur ERGI : service d'authentification + console
#  ERGI SYSTEMS NUMERIC
#
#  Une seule image, deux conteneurs (voir docker-compose.yml) :
#    vigie-auth     node vigie-auth.js              (publie par Caddy sous /auth)
#    vigie-console  node vigie-console.js serveur   (127.0.0.1:8730, tunnel SSH)
#  Tourne avec l'utilisateur "node" (sans droits root).
# =====================================================================
FROM node:22-alpine

ENV NODE_ENV=production \
    VIGIE_CONSOLE_DATA=/data

WORKDIR /app

# dependances d'abord (mises en cache tant que package-lock.json ne change pas)
COPY console/package.json console/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY console/ ./

# dossier des donnees (cle, mots de passe haches, journaux, sauvegardes) : volume Docker
RUN mkdir -p /data && chown node:node /data && chmod 700 /data

USER node
VOLUME ["/data"]

CMD ["node", "vigie-auth.js"]
