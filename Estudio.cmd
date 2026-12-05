@echo off
title Estudio de Agentes (feche esta janela para desligar)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo O Node.js nao esta instalado. Baixe a versao LTS em https://nodejs.org e abra de novo.
  pause
  exit /b 1
)
node iniciar.mjs
if errorlevel 1 pause
