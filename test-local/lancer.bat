@echo off
rem VIGIE - environnement de test local (Windows) : double-cliquez sur ce fichier
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n'est pas installe : https://nodejs.org ^(version 18 ou plus^) & pause & exit /b 1)
start "" "http://localhost:8080/"
node serveur-test.js %*
pause
