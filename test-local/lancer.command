#!/bin/bash
# VIGIE - environnement de test local (Mac / Linux) : double-cliquez sur ce fichier, ou lancez  bash lancer.command
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then echo "Node.js n'est pas installé : https://nodejs.org (version 18 ou plus)"; read -p "Entrée pour fermer"; exit 1; fi
( sleep 2; open "http://localhost:${PORT:-8080}/" 2>/dev/null || xdg-open "http://localhost:${PORT:-8080}/" 2>/dev/null ) &
node serveur-test.js "$@"
