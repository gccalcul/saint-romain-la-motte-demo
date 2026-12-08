@echo off
setlocal
title Saint-Romain-la-Motte - Restauration locale
cd /d "%~dp0"
if not exist "setup-windows.ps1" (
  echo Extrayez tout le ZIP avant de lancer ce fichier.
  pause
  exit /b 1
)
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-windows.ps1"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" pause
exit /b %RESULT%
