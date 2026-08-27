@echo off
cd /d "%~dp0"
start "" http://localhost:5195
node server.js
pause
