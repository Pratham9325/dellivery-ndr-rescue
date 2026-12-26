@echo off
setlocal
cd /d "%~dp0"
title Dellivery NDR Rescue - 29 local tests
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22.13.1 or 24 LTS, then reopen this file.
  pause
  exit /b 1
)
echo Running the 29 offline tests. This will not contact the live TMS.
node --test
set "RESULT=%ERRORLEVEL%"
echo.
echo Expected summary: 29 tests, 29 passed, 0 failed.
pause
exit /b %RESULT%
