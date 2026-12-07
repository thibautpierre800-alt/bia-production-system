@echo off
setlocal
title AMCO BIA - installation serveur

rem Clic 1 : double-clic sur ce fichier.
rem Clic 2 : accepter la demande de droits administrateur de Windows.
rem Tout le reste est automatique (voir LISEZ-MOI.txt).

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Ce programme a besoin des droits administrateur.
  echo Windows va demander une confirmation : cliquer "Oui".
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0installer-amco-bia.ps1"
echo.
pause
