@echo off
setlocal
cd /d "%~dp0"
title Dellivery NDR Rescue
where node >nul 2>nul
if errorlevel 1 goto neednode
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22 || (major===22 && minor>=13) ? 0 : 1)"
if errorlevel 1 goto neednode
if not exist ".env" copy /Y ".env.example" ".env" >nul
set "OPEN_RESCUE_BROWSER=1"
echo Starting Rescue Desk. Keep this window open. Press Ctrl+C to stop.
node server.mjs
if errorlevel 1 pause
exit /b
:neednode
echo Please install Node.js 24 LTS or Node.js 22.13 or newer from https://nodejs.org/
echo Then reopen this file.
pause
exit /b 1
