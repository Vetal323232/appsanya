@echo off
cd /d "%~dp0"
if not exist node_modules\qrcode call npm ci --omit=dev
start "" http://127.0.0.1:3210/
node server.js
if errorlevel 1 pause
