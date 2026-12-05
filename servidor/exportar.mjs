// Exporta o projeto para MP4 com o renderizador do Remotion.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, selectComposition } from '@remotion/renderer';
import { PASTA_KITS } from './kits.mjs';

const ENTRADA = path.resolve('src/remotion/index.jsx');
let pacote = null;
let pacoteVersao = 0;

// qualquer mudança no código da composição ou nos kits refaz o pacote
function versaoFontes() {
  let v = 0;
  for (const pasta of [path.resolve('src'), PASTA_KITS]) {
    if (!fs.existsSync(pasta)) continue;
    for (const f of fs.readdirSync(pasta, { recursive: true })) {
      if (/node_modules/.test(String(f))) continue;
      const st = fs.statSync(path.join(pasta, String(f)));
      if (st.isFile()) v = Math.max(v, st.mtimeMs);
    }
  }
  return v;
}
const chromiumOptions = { gl: 'angle' };

// No Windows, caminhos com mais de 260 caracteres não abrem. A pasta do projeto pode ser
// funda, então usamos o "nome curto" (8.3) da pasta do navegador de renderização.
function navegadorCurto() {
  if (process.platform !== 'win32') return undefined;
  const base = path.resolve('node_modules/.remotion/chrome-headless-shell');
  if (!fs.existsSync(base)) return undefined;
  const achado = fs.readdirSync(base, { recursive: true }).find((f) => String(f).toLowerCase().endsWith('chrome-headless-shell.exe'));
  if (!achado) return undefined;
  const exe = path.join(base, String(achado));
  if (exe.length < 240) return exe;
  const pasta = path.dirname(exe);
  const curto = execSync(`for %I in ("${pasta}") do @echo %~sI`, { shell: 'cmd.exe', encoding: 'utf8' }).trim();
  return path.join(curto, path.basename(exe));
}

function nomeArquivo(titulo) {
  const base = String(titulo || 'video')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60);
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${base || 'video'}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.mp4`;
}

export async function exportar(projeto, pasta, aviso, { midiaBase } = {}) {
  let ultimo = -1;
  const progresso = (estado, p, detalhe) => {
    const r = Math.round(p * 100);
    if (r === ultimo && estado === 'renderizando') return;
    ultimo = r;
    aviso({ estado, progresso: p, detalhe });
  };

  aviso({ estado: 'preparando', progresso: 0, detalhe: 'verificando o navegador de renderização' });
  await ensureBrowser({
    onBrowserDownload: () => {
      aviso({ estado: 'preparando', progresso: 0, detalhe: 'baixando o navegador de renderização (só na primeira vez)' });
      return {
        version: null,
        onProgress: ({ percent }) => progresso('preparando', percent, 'baixando o navegador de renderização (só na primeira vez)'),
      };
    },
  });

  const v = versaoFontes();
  if (!pacote || v > pacoteVersao) {
    aviso({ estado: 'empacotando', progresso: 0, detalhe: 'preparando a composição' });
    pacote = await bundle({
      entryPoint: ENTRADA,
      publicDir: path.resolve('public'),
      onProgress: (p) => progresso('empacotando', p / 100, 'preparando a composição'),
    });
    pacoteVersao = v;
  }

  const inputProps = { projeto, midiaBase };
  const browserExecutable = navegadorCurto();
  const composicao = await selectComposition({ serveUrl: pacote, id: 'Video', inputProps, browserExecutable, chromiumOptions, timeoutInMilliseconds: 120000 });
  const arquivo = nomeArquivo(projeto.titulo);
  ultimo = -1;
  await renderMedia({
    composition: composicao,
    serveUrl: pacote,
    codec: 'h264',
    outputLocation: path.join(pasta, arquivo),
    inputProps,
    browserExecutable,
    chromiumOptions,
    timeoutInMilliseconds: 120000,
    concurrency: (projeto.clipes || []).some((c) => c.trilha === 'cena3d' || c.trilha === 'objetos3d') ? 2 : null,
    onProgress: ({ progress }) => progresso('renderizando', progress, 'renderizando quadros'),
  });
  aviso({ estado: 'pronto', progresso: 1, detalhe: 'pronto', arquivo, fim: Date.now() });
}
