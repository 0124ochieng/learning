@echo off
rem Opens the studio. The server stops by itself a few minutes after you close the tab.
cd /d "%~dp0"
start "" /min node studio\server.mjs
timeout /t 2 /nobreak >nul
start "" http://localhost:4600/
