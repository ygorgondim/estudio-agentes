// Exporta o projeto para MP4 com o renderizador do Remotion.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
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

// Folha de contato: um quadro por momento (padrão: o meio de cada cena), numa imagem só.
// Bem mais barato de conferir que exportar o vídeo e olhar os quadros um a um.
export function momentosPadrao(projeto) {
  const marcos = (projeto.clipes || [])
    .filter((c) => !c.oculto && ['fundo', 'cena3d', 'camera'].includes(c.tipo))
    .map((c) => c.inicio)
    .concat([0, projeto.duracao])
    .map((t) => Math.round(t * 10) / 10);
  const cortes = [...new Set(marcos)].sort((a, b) => a - b).filter((t, i, l) => i === 0 || t - l[i - 1] >= 0.8);
  let tempos = [];
  for (let i = 0; i < cortes.length - 1; i++) tempos.push((cortes[i] + cortes[i + 1]) / 2);
  if (tempos.length < 3) tempos = [1, 2, 3, 4, 5, 6].map((k) => (projeto.duracao * (k - 0.5)) / 6);
  if (tempos.length > 8) tempos = tempos.filter((_, i) => i % Math.ceil(tempos.length / 8) === 0);
  return tempos.map((t) => Math.round(t * 10) / 10);
}

export async function folhaDeContato(projeto, pasta, { midiaBase, urlPasta, tempos } = {}) {
  await ensureBrowser();
  const v = versaoFontes();
  if (!pacote || v > pacoteVersao) {
    pacote = await bundle({ entryPoint: ENTRADA, publicDir: path.resolve('public') });
    pacoteVersao = v;
  }
  const browserExecutable = navegadorCurto();
  const lista = (tempos?.length ? tempos : momentosPadrao(projeto)).filter((t) => t >= 0 && t < projeto.duracao).slice(0, 12);
  const inputProps = { projeto, midiaBase };
  const comp = await selectComposition({ serveUrl: pacote, id: 'Video', inputProps, browserExecutable, chromiumOptions, timeoutInMilliseconds: 120000 });
  const largura = projeto.altura > projeto.largura ? 216 : 400;
  const escala = largura / projeto.largura;
  const altura = Math.round(projeto.altura * escala);
  const marca = Date.now();
  const arquivos = [];
  for (const [i, t] of lista.entries()) {
    const nome = `.folha-${marca}-${i}.jpeg`;
    await renderStill({ composition: comp, serveUrl: pacote, output: path.join(pasta, nome), inputProps, frame: Math.min(comp.durationInFrames - 1, Math.round(t * projeto.fps)), imageFormat: 'jpeg', jpegQuality: 70, scale: escala, browserExecutable, chromiumOptions, timeoutInMilliseconds: 120000 });
    arquivos.push(nome);
  }
  const props = { imagens: arquivos.map((n) => urlPasta + encodeURIComponent(n)), rotulos: lista.map((t) => `${t.toFixed(1)}s`), colunas: projeto.altura > projeto.largura ? 6 : 4, largura, altura };
  const compF = await selectComposition({ serveUrl: pacote, id: 'Folha', inputProps: props, browserExecutable, chromiumOptions });
  const saida = path.join(pasta, 'folha-de-contato.jpeg');
  await renderStill({ composition: compF, serveUrl: pacote, output: saida, inputProps: props, imageFormat: 'jpeg', jpegQuality: 75, browserExecutable, chromiumOptions });
  for (const n of arquivos) fs.rmSync(path.join(pasta, n), { force: true });
  return { arquivo: saida, tempos: lista };
}
