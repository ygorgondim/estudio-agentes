#!/usr/bin/env node
// Prepara o estúdio neste computador (rode uma vez em cada máquina):
//   1. instala as dependências (npm install)
//   2. instala o comando /video no Claude Code (funciona de qualquer pasta)
//   3. cria o atalho "Estúdio de Agentes" na área de trabalho
//
//   npm run instalar
//   node instalar.mjs --pasta "C:\caminho\do\estudio"   (se for usar o estúdio em outra pasta)
//   opções: --sem-npm  --sem-atalho  --sem-comando
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opcao = (n) => args.includes(n);
const iPasta = args.indexOf('--pasta');
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PASTA = path.resolve(iPasta >= 0 ? args[iPasta + 1] : AQUI);
const ok = (m) => console.log(`  ✓ ${m}`);

console.log(`\nEstúdio de Agentes · instalando para a pasta:\n  ${PASTA}\n`);

// 1. dependências
if (!opcao('--sem-npm')) {
  if (fs.existsSync(path.join(AQUI, 'node_modules', 'vite'))) ok('dependências já instaladas');
  else {
    console.log('  instalando dependências (1–2 minutos)…');
    const r = spawnSync('npm install', { cwd: AQUI, stdio: 'inherit', shell: true });
    if (r.status !== 0) process.exit(r.status || 1);
    ok('dependências instaladas');
  }
}

// 2. comando /video do Claude Code
if (!opcao('--sem-comando')) {
  const barra = PASTA.replace(/\\/g, '/');
  const skill = `---
name: video
description: Cria ou edita um vídeo no Estúdio de Agentes, com uma equipe de agentes editando ao vivo (cursores, timeline e prévia em tempo real). Use quando o usuário pedir um vídeo, animação, anúncio ou vinheta, ou mudanças num vídeo do estúdio, mesmo sem dizer /video.
---

# Estúdio de Agentes

O estúdio está instalado em: \`${barra}\`

1. Leia \`${barra}/CLAUDE.md\` e siga a seção **"Como fazer um vídeo"**.
2. Onde ele diz \`<PASTA>\`, use \`${barra}\`. Rode sempre com caminho completo:
   \`node "${barra}/agente.mjs" ...\`
3. Para ligar o estúdio fora daquela pasta: \`node "${barra}/iniciar.mjs" --sem-navegador\` em segundo plano.
   Depois mostre http://localhost:5199 ao usuário (no app Claude, pelo navegador embutido).

Pedido do usuário: $ARGUMENTS
`;
  const destino = path.join(os.homedir(), '.claude', 'skills', 'video');
  fs.mkdirSync(destino, { recursive: true });
  fs.writeFileSync(path.join(destino, 'SKILL.md'), skill);
  ok(`comando /video instalado no Claude Code (${path.join(destino, 'SKILL.md')})`);
}

// 3. atalho na área de trabalho
if (!opcao('--sem-atalho')) {
  if (process.platform === 'win32') {
    const ps = `
$desk = [Environment]::GetFolderPath('Desktop')
$s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desk 'Estúdio de Agentes.lnk'))
$s.TargetPath = '${path.join(PASTA, 'Estudio.cmd').replace(/'/g, "''")}'
$s.WorkingDirectory = '${PASTA.replace(/'/g, "''")}'
$s.IconLocation = '${path.join(PASTA, 'recursos', 'icone.ico').replace(/'/g, "''")}'
$s.Description = 'Liga o Estúdio de Agentes e abre no navegador'
$s.WindowStyle = 7
$s.Save()
Write-Output (Join-Path $desk 'Estúdio de Agentes.lnk')`;
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8' });
    if (r.status === 0) ok('atalho "Estúdio de Agentes" criado na área de trabalho');
    else console.log(`  ! não consegui criar o atalho: ${r.stderr || r.stdout}`);
  } else {
    const desk = path.join(os.homedir(), 'Desktop');
    const link = path.join(desk, 'Estúdio de Agentes.command');
    try {
      fs.chmodSync(path.join(PASTA, 'Estudio.command'), 0o755);
      if (fs.existsSync(link)) fs.unlinkSync(link);
      fs.symlinkSync(path.join(PASTA, 'Estudio.command'), link);
      ok(`atalho criado: ${link}`);
    } catch (e) {
      console.log(`  ! não consegui criar o atalho: ${e.message}`);
    }
  }
}

console.log(`
Pronto! Para usar:
  • Dois cliques em "Estúdio de Agentes" na área de trabalho (ou: npm start nesta pasta)
  • No Claude Code: /video um anúncio de 15s para ...
`);
