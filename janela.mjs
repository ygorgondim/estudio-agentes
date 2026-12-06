// Abre o estúdio numa janela de app (sem abas nem barra de endereço, como um PWA), na metade
// direita da tela, usando o Edge ou o Chrome em modo --app. Perfil próprio, para a janela abrir
// sempre no mesmo lugar e não se misturar com o navegador do dia a dia.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function acharNavegador() {
  const env = process.env;
  const cands =
    process.platform === 'win32'
      ? [
          path.join(env['ProgramFiles(x86)'] || 'C:\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(env.ProgramFiles || 'C:\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(env.ProgramFiles || 'C:\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(env['ProgramFiles(x86)'] || 'C:\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ]
      : process.platform === 'darwin'
        ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium']
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  return cands.find((c) => c && fs.existsSync(c)) || null;
}

// área útil da tela principal (sem a barra de tarefas)
function areaDaTela() {
  if (process.platform === 'win32') {
    const r = spawnSync(
      'powershell',
      ['-NoProfile', '-Command', 'Add-Type -AssemblyName System.Windows.Forms; $a=[System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; "$($a.X) $($a.Y) $($a.Width) $($a.Height)"'],
      { encoding: 'utf8', timeout: 8000 },
    );
    const n = String(r.stdout || '').trim().split(/\s+/).map(Number);
    if (n.length === 4 && n.every(Number.isFinite) && n[2] > 0) return { x: n[0], y: n[1], w: n[2], h: n[3] };
  }
  return { x: 0, y: 0, w: 1920, h: 1040 };
}

export function abrirJanela(endereco, { lado = 'direita', fracao = 0.5 } = {}) {
  const nav = acharNavegador();
  if (!nav) return { ok: false, erro: 'não achei Edge nem Chrome para abrir a janela' };
  const a = areaDaTela();
  // a escala do Windows (125%, 150%) já vem aplicada na área; o navegador usa os mesmos pixels lógicos
  const w = Math.round(a.w * fracao);
  const x = lado === 'esquerda' ? a.x : a.x + a.w - w;
  const perfil = path.join(os.homedir(), '.estudio-agentes', 'janela');
  fs.mkdirSync(perfil, { recursive: true });
  const url = `${endereco}${endereco.includes('?') ? '&' : '?'}janela=1`;
  spawn(nav, [`--app=${url}`, `--user-data-dir=${perfil}`, `--window-position=${x},${a.y}`, `--window-size=${w},${a.h}`, '--no-first-run', '--no-default-browser-check'], {
    detached: true,
    stdio: 'ignore',
  }).unref();
  return { ok: true, navegador: path.basename(nav), x, largura: w };
}
