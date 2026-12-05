#!/usr/bin/env node
// Liga o estúdio e abre no navegador.
//   node iniciar.mjs                  liga (se ainda não estiver ligado) e abre http://localhost:5199
//   node iniciar.mjs --sem-navegador  só liga
// Na primeira vez, instala as dependências (npm install).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = path.dirname(fileURLToPath(import.meta.url));
const PORTA = 5199;
const ENDERECO = `http://localhost:${PORTA}`;
const semNavegador = process.argv.includes('--sem-navegador');
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function ligado() {
  try {
    const r = await fetch(`${ENDERECO}/api/videos`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

function abrirNavegador() {
  if (semNavegador) return;
  const [cmd, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', ENDERECO]] : process.platform === 'darwin' ? ['open', [ENDERECO]] : ['xdg-open', [ENDERECO]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
}

if (await ligado()) {
  console.log(`O estúdio já está ligado em ${ENDERECO}`);
  abrirNavegador();
  process.exit(0);
}

const [maior] = process.versions.node.split('.').map(Number);
if (maior < 20) {
  console.error(`O estúdio precisa do Node.js 20 ou mais novo (você tem ${process.versions.node}). Baixe em https://nodejs.org`);
  process.exit(1);
}

if (!fs.existsSync(path.join(PASTA, 'node_modules', 'vite'))) {
  console.log('Instalando as dependências (só na primeira vez, leva 1–2 minutos)…');
  const r = spawnSync('npm install', { cwd: PASTA, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status || 1);
}

console.log('Ligando o estúdio…');
const vite = spawn(process.execPath, [path.join(PASTA, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORTA), '--strictPort'], {
  cwd: PASTA,
  stdio: 'inherit',
});
vite.on('exit', (code) => process.exit(code ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => vite.kill());

for (let i = 0; i < 120; i++) {
  await esperar(500);
  if (await ligado()) {
    console.log(`\n  Estúdio pronto em ${ENDERECO}  (deixe esta janela aberta; feche para desligar)\n`);
    abrirNavegador();
    break;
  }
}
