#!/bin/bash
# Mac/Linux: dois cliques para ligar o estúdio (feche a janela do Terminal para desligar).
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "O Node.js não está instalado. Baixe a versão LTS em https://nodejs.org e abra de novo."
  read -r -p "Enter para sair"
  exit 1
fi
node iniciar.mjs
