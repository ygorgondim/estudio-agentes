// Servidor do estúdio: guarda uma biblioteca de vídeos (cada um na sua pasta), recebe ações
// (agentes e edição manual), aplica no vídeo certo, salva, guarda histórico para o replay
// e transmite tudo ao vivo (SSE).
//
// videos/<slug>/projeto.json      clipes, título, duração
// videos/<slug>/historico.jsonl   tudo o que aconteceu (para o replay)
// videos/<slug>/sessao.json       agentes, planos e recados
// videos/<slug>/midia/            áudios e imagens enviados
// videos/<slug>/exportacoes/      MP4s exportados
import fs from 'node:fs';
import path from 'node:path';
import { encenar, estadoEncenacao } from './encenar.mjs';
import { checar } from './checar.mjs';
import { PASTA_KITS, escanearKits, kit as metaKit, kitValido, listaKits, padroesDoKit, vigiarKits } from './kits.mjs';

const RAIZ = path.resolve('.');
const CONFIG = lerJson(path.join(RAIZ, 'estudio.config.json'), {});
export const PASTA_VIDEOS = path.resolve(RAIZ, process.env.ESTUDIO_VIDEOS || CONFIG.pastaVideos || 'videos');
const ARQ_ESTADO = path.join(PASTA_VIDEOS, '.estudio.json');
fs.mkdirSync(PASTA_VIDEOS, { recursive: true });

export const TRILHAS = [
  { id: 'fundo', nome: 'Fundo', tipo: 'fundo', prefixo: 'bg' },
  { id: 'cena3d', nome: 'Cena 3D', tipo: 'cena3d', prefixo: 'c3d' },
  { id: 'objetos3d', nome: 'Objetos 3D', tipo: 'objeto3d', prefixo: 'ob' },
  { id: 'camera', nome: 'Câmera', tipo: 'camera', prefixo: 'cam' },
  { id: 'formas', nome: 'Formas', tipo: 'forma', prefixo: 'fm' },
  { id: 'personagens', nome: 'Personagens', tipo: 'emoji', prefixo: 'pj' },
  { id: 'texto', nome: 'Texto', tipo: 'texto', prefixo: 'tx' },
  { id: 'graficos', nome: 'Gráficos', tipo: 'grafico', prefixo: 'gr' },
  { id: 'legendas', nome: 'Legendas', tipo: 'legenda', prefixo: 'lg' },
  { id: 'efeitos', nome: 'Efeitos', tipo: 'efeito', prefixo: 'fx' },
  { id: 'audio', nome: 'Áudio', tipo: 'audio', prefixo: 'au' },
];

const CORES = ['#ff5c8a', '#4cc9f0', '#ffd166', '#06d6a0', '#b388ff', '#ff9f1c', '#f15bb5'];
// a equipe fixa tem sempre a mesma cor, em qualquer vídeo
const COR_PAPEL = { Diretor: '#ffd166', Arte: '#ff5c8a', Roteirista: '#4cc9f0', Animador: '#06d6a0', Revisor: '#b388ff', Locutor: '#ff9f1c', Sonoplasta: '#f15bb5', Checador: '#c9a27e' };
const EXT_AUDIO = ['.mp3', '.wav', '.m4a', '.ogg', '.aac'];
const EXT_IMAGEM = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'];
const EXT_MODELO = ['.glb', '.gltf'];
const TIPOS_MIME = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.aac': 'audio/aac',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.md': 'text/markdown; charset=utf-8',
};
const HUMANO = 'Você';
const SLUG_OK = /^[a-z0-9][a-z0-9-]{0,79}$/;

const copia = (o) => JSON.parse(JSON.stringify(o));

function lerJson(arq, padrao) {
  try {
    return JSON.parse(fs.readFileSync(arq, 'utf8'));
  } catch {
    return padrao;
  }
}

// Formatos de tela. As posições dos clipes são em %, então mudar o formato não quebra o layout.
export const FORMATOS = {
  '16:9': { largura: 1920, altura: 1080, nome: 'Horizontal (YouTube)' },
  '9:16': { largura: 1080, altura: 1920, nome: 'Vertical (Reels, TikTok, Shorts)' },
  '1:1': { largura: 1080, altura: 1080, nome: 'Quadrado' },
  '4:5': { largura: 1080, altura: 1350, nome: 'Retrato (feed)' },
};
function formatoValido(f) {
  const id = String(f || '16:9').replace(/x/i, ':').replace(/^vertical$/i, '9:16').replace(/^horizontal$/i, '16:9').replace(/^quadrado$/i, '1:1');
  if (!FORMATOS[id]) throw new Error(`formato inválido "${f}". Use: ${Object.keys(FORMATOS).join(', ')}`);
  return id;
}

function projetoVazio(titulo = 'Sem título', duracao = 20, formato = '16:9', kit = null) {
  const { largura, altura } = FORMATOS[formato];
  return { titulo, duracao, formato, kit, fps: 30, largura, altura, trilhas: TRILHAS, clipes: [], contador: 0, criado: Date.now() };
}

function slugDe(titulo) {
  return (
    String(titulo || 'video')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'video'
  );
}
function slugUnico(titulo) {
  const base = slugDe(titulo);
  let s = base;
  for (let k = 2; fs.existsSync(path.join(PASTA_VIDEOS, s)); k++) s = `${base}-${k}`;
  return s;
}

// ---------------------------------------------------------------- estado global
const estado = { ativo: null, aberto: null, ...lerJson(ARQ_ESTADO, {}) }; // ativo: onde os agentes trabalham; aberto: o que está na tela
estado.aberto = null;
const salvarEstado = () => fs.writeFileSync(ARQ_ESTADO, JSON.stringify({ ativo: estado.ativo }, null, 2));
const clientes = new Set();
let janelas = 0;
// SVGs sendo desenhados: a cada salvamento o conteúdo vai para a prancheta (sem histórico)
const vigiasSvg = new Map(); // agente -> {arq, parar}
function pararVigiaSvg(agente) {
  vigiasSvg.get(agente)?.parar();
  vigiasSvg.delete(agente);
}
function vigiarSvg(video, agente, arq) {
  let ultimo = '';
  const mandar = () => {
    let svg = '';
    try {
      svg = fs.readFileSync(arq, 'utf8');
    } catch {
      return;
    }
    if (!svg || svg === ultimo || svg.length > 2_000_000) return;
    ultimo = svg;
    enviar({ tipo: 'desenho', video, agente, svg });
  };
  mandar();
  const ouvir = () => mandar();
  fs.watchFile(arq, { interval: 300 }, ouvir);
  const limite = setTimeout(() => pararVigiaSvg(agente), 15 * 60 * 1000);
  vigiasSvg.set(agente, { arq, parar: () => (fs.unwatchFile(arq, ouvir), clearTimeout(limite)) });
} // janelas de app do estúdio abertas agora (node agente.mjs janela)
const cache = new Map(); // slug -> vídeo carregado
let exportacao = { estado: 'parado' };
let gerandoFolha = false;
let porta = 5199;

function enviar(obj) {
  const linha = `data: ${JSON.stringify(obj)}\n\n`;
  for (const res of clientes) res.write(linha);
}
let timerLista = null;
function avisarLista() {
  clearTimeout(timerLista);
  timerLista = setTimeout(() => enviar({ tipo: 'videos' }), 600);
}

// ---------------------------------------------------------------- vídeos
function caminhos(slug) {
  const dir = path.join(PASTA_VIDEOS, slug);
  return {
    dir,
    arqProjeto: path.join(dir, 'projeto.json'),
    arqHistorico: path.join(dir, 'historico.jsonl'),
    arqSessao: path.join(dir, 'sessao.json'),
    pastaMidia: path.join(dir, 'midia'),
    pastaExport: path.join(dir, 'exportacoes'),
  };
}

function existe(slug) {
  return typeof slug === 'string' && SLUG_OK.test(slug) && fs.existsSync(caminhos(slug).arqProjeto);
}

function obter(slug) {
  if (cache.has(slug)) return cache.get(slug);
  if (!existe(slug)) throw new Error(`o vídeo "${slug}" não existe. Veja a lista com "node agente.mjs videos".`);
  const c = caminhos(slug);
  fs.mkdirSync(c.pastaMidia, { recursive: true });
  fs.mkdirSync(c.pastaExport, { recursive: true });
  const sessao = lerJson(c.arqSessao, { agentes: {}, recados: [] });
  const historico = [];
  try {
    const linhas = fs.readFileSync(c.arqHistorico, 'utf8').trim().split('\n').filter(Boolean);
    for (const l of linhas.slice(-3000)) historico.push(JSON.parse(l));
  } catch {}
  const v = {
    slug,
    ...c,
    projeto: { ...projetoVazio(), ...lerJson(c.arqProjeto, {}), trilhas: TRILHAS },
    agentes: sessao.agentes || {},
    recados: sessao.recados || [],
    historico,
    seq: historico.length ? historico[historico.length - 1].seq : 0,
    desfazer: [],
    refazer: [],
  };
  cache.set(slug, v);
  return v;
}

function criarVideo(titulo, duracao, formato = '16:9', kit = null) {
  const slug = slugUnico(titulo);
  const c = caminhos(slug);
  fs.mkdirSync(c.pastaMidia, { recursive: true });
  fs.mkdirSync(c.pastaExport, { recursive: true });
  fs.writeFileSync(c.arqProjeto, JSON.stringify(projetoVazio(titulo, duracao, formato, kit), null, 2));
  return obter(slug);
}

function duplicarVideo(slug) {
  const v = obter(slug);
  const titulo = `${v.projeto.titulo} (cópia)`;
  const novo = criarVideo(titulo, v.projeto.duracao, v.projeto.formato || '16:9', v.projeto.kit || null);
  for (const f of fs.readdirSync(v.pastaMidia)) fs.copyFileSync(path.join(v.pastaMidia, f), path.join(novo.pastaMidia, f));
  novo.projeto = { ...copia(v.projeto), titulo, criado: Date.now() };
  salvarProjeto(novo);
  return novo;
}

function apagarVideo(slug) {
  const v = obter(slug);
  const lixeira = path.join(PASTA_VIDEOS, '.lixeira');
  fs.mkdirSync(lixeira, { recursive: true });
  fs.renameSync(v.dir, path.join(lixeira, `${slug}-${Date.now()}`));
  cache.delete(slug);
  if (estado.ativo === slug) {
    estado.ativo = null;
    salvarEstado();
  }
}

function listarVideos() {
  const lista = [];
  for (const nome of fs.readdirSync(PASTA_VIDEOS)) {
    if (nome.startsWith('.') || !existe(nome)) continue;
    const c = caminhos(nome);
    const v = cache.get(nome);
    const projeto = v ? v.projeto : lerJson(c.arqProjeto, null);
    if (!projeto) continue;
    const agentes = v ? v.agentes : lerJson(c.arqSessao, { agentes: {} }).agentes || {};
    let exportacoes = [];
    try {
      exportacoes = fs.readdirSync(c.pastaExport).filter((f) => f.endsWith('.mp4')).sort();
    } catch {}
    lista.push({
      slug: nome,
      titulo: projeto.titulo,
      duracao: projeto.duracao,
      formato: projeto.formato || '16:9',
      kit: projeto.kit || null,
      clipes: projeto.clipes?.length || 0,
      atualizado: fs.statSync(c.arqProjeto).mtimeMs,
      criado: projeto.criado || fs.statSync(c.arqProjeto).birthtimeMs,
      agentes: Object.values(agentes).filter((a) => !a.humano).map((a) => ({ nome: a.nome, cor: a.cor, status: a.status })),
      exportacoes,
      projeto: { ...projeto, trilhas: undefined },
    });
  }
  return lista.sort((a, b) => b.atualizado - a.atualizado);
}

// Versões antigas guardavam um único projeto na raiz: move para a biblioteca.
function migrarProjetoAntigo() {
  const antigo = path.join(RAIZ, 'projeto.json');
  const p = fs.existsSync(antigo) ? lerJson(antigo, null) : null;
  if (!p) return;
  const slug = slugUnico(p.titulo);
  const c = caminhos(slug);
  fs.mkdirSync(c.dir, { recursive: true });
  const mover = (de, para) => fs.existsSync(de) && fs.renameSync(de, para);
  mover(antigo, c.arqProjeto);
  mover(path.join(RAIZ, 'historico.jsonl'), c.arqHistorico);
  mover(path.join(RAIZ, 'sessao.json'), c.arqSessao);
  fs.mkdirSync(c.pastaMidia, { recursive: true });
  fs.mkdirSync(c.pastaExport, { recursive: true });
  for (const [de, para] of [
    [path.join(RAIZ, 'public', 'midia'), c.pastaMidia],
    [path.join(RAIZ, 'exportacoes'), c.pastaExport],
  ]) {
    if (!fs.existsSync(de)) continue;
    for (const f of fs.readdirSync(de)) fs.renameSync(path.join(de, f), path.join(para, f));
    try {
      fs.rmdirSync(de);
    } catch {}
  }
  estado.ativo = slug;
  salvarEstado();
  console.log(`[estúdio] projeto antigo movido para ${path.relative(RAIZ, c.dir)}`);
}
migrarProjetoAntigo();
if (estado.ativo && !existe(estado.ativo)) estado.ativo = null;

// ---------------------------------------------------------------- por vídeo
function salvarProjeto(v) {
  fs.writeFileSync(v.arqProjeto, JSON.stringify(v.projeto, null, 2));
}
function salvarSessao(v) {
  fs.writeFileSync(v.arqSessao, JSON.stringify({ agentes: v.agentes, recados: v.recados.slice(-200) }, null, 2));
}

function transmitir(v, evento) {
  v.seq += 1;
  const completo = copia({ ...evento, video: v.slug, seq: v.seq, ts: Date.now(), agentes: v.agentes, projeto: v.projeto });
  const { agentes: _a, ...paraHistorico } = completo;
  v.historico.push(paraHistorico);
  if (v.historico.length > 3000) v.historico.shift();
  fs.appendFileSync(v.arqHistorico, JSON.stringify(paraHistorico) + '\n');
  salvarSessao(v);
  enviar(completo);
  avisarLista();
}

function registrar(v, nome, papel) {
  const { agentes } = v;
  if (!agentes[nome]) {
    const humano = nome === HUMANO;
    const n = Object.values(agentes).filter((a) => !a.humano).length;
    agentes[nome] = { nome, papel: papel || (humano ? 'edição manual' : ''), cor: humano ? '#ffffff' : COR_PAPEL[nome] || CORES[n % CORES.length], status: 'ativo', humano, plano: [] };
  } else {
    if (papel) agentes[nome].papel = papel;
    agentes[nome].status = 'ativo';
  }
  return agentes[nome];
}

const num = (v, nome) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`"${nome}" precisa ser um número`);
  return n;
};

function validarTempo(v, inicio, duracao) {
  if (inicio < 0) throw new Error('"inicio" não pode ser negativo');
  if (duracao <= 0) throw new Error('"duracao" precisa ser maior que zero');
  if (inicio + duracao > v.projeto.duracao + 1e-6)
    throw new Error(`o clipe passa do fim do vídeo (${v.projeto.duracao}s). Ajuste inicio/duracao ou mude a duração com a ação "meta".`);
}

function acharClipe(v, id) {
  const c = v.projeto.clipes.find((x) => x.id === id);
  if (!c) throw new Error(`clipe "${id}" não existe. Use "node agente.mjs ver" para listar os ids.`);
  return c;
}

function listarMidia(v) {
  return fs.readdirSync(v.pastaMidia).filter((f) => [...EXT_AUDIO, ...EXT_IMAGEM, ...EXT_MODELO].includes(path.extname(f).toLowerCase()));
}

function validarMidia(v, props, tipo) {
  const ok = listarMidia(v);
  if (tipo === 'audio') {
    if (!props.arquivo) throw new Error('clipe de áudio precisa de props.arquivo (um arquivo da mídia do vídeo; veja "ver")');
    if (!ok.includes(props.arquivo)) throw new Error(`o arquivo "${props.arquivo}" não está na mídia deste vídeo (use "midia" para adicionar)`);
  }
  if (props.imagem && !ok.includes(props.imagem)) throw new Error(`a imagem "${props.imagem}" não está na mídia deste vídeo (use "midia" para adicionar)`);
  for (const k of ['topo', 'queixo', 'boca']) {
    const arq = props.cabeca?.[k];
    if (arq && !ok.includes(arq)) throw new Error(`a peça da cabeça "${arq}" (cabeca.${k}) não está na mídia deste vídeo (use "midia" para adicionar)`);
  }
  if (tipo === 'objeto3d' && props.objeto === 'modelo' && props.arquivo && !ok.includes(props.arquivo)) throw new Error(`o modelo "${props.arquivo}" não está na mídia deste vídeo (use "midia" para adicionar)`);
}

function nomeMidiaLivre(v, original) {
  const ext = path.extname(original).toLowerCase();
  if (![...EXT_AUDIO, ...EXT_IMAGEM, ...EXT_MODELO].includes(ext)) throw new Error(`tipo não suportado (${ext || 'sem extensão'}). Áudio: ${EXT_AUDIO.join(' ')} · Imagem: ${EXT_IMAGEM.join(' ')} · Modelo 3D: ${EXT_MODELO.join(' ')}`);
  const base =
    path
      .basename(original, path.extname(original))
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'arquivo';
  let nome = `${base}${ext}`;
  for (let k = 2; fs.existsSync(path.join(v.pastaMidia, nome)); k++) nome = `${base}-${k}${ext}`;
  return { nome, tipo: EXT_AUDIO.includes(ext) ? 'audio' : EXT_MODELO.includes(ext) ? 'modelo' : 'imagem' };
}

// Toda mudança no projeto passa aqui: guarda o estado anterior para desfazer.
let agenteAtual = null;
let acaoAtual = null;
function mudar(v, fn) {
  const antes = copia(v.projeto);
  // marca a versão guardada (para o histórico visual)
  Object.defineProperty(antes, '_versao', { value: { ts: Date.now(), por: agenteAtual, acao: acaoAtual }, enumerable: false, writable: true });
  const r = fn();
  v.desfazer.push(antes);
  if (v.desfazer.length > 150) v.desfazer.shift();
  v.refazer.length = 0;
  salvarProjeto(v);
  return r;
}

function travada(v, trilha, agente) {
  if (agente !== HUMANO && v.projeto.trilhasEstado?.[trilha]?.travada) throw new Error(`a trilha "${trilha}" está travada pelo usuário; não mexa nela`);
}

const ARQ_ESTILOS = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.estudio-agentes', 'estilos.json');
function lerEstilos() {
  try {
    return JSON.parse(fs.readFileSync(ARQ_ESTILOS, 'utf8'));
  } catch {
    return [];
  }
}

function semVideo() {
  return new Error('nenhum vídeo ativo. Crie um com a ação "criar" ou escolha um com "abrir" (lista: "node agente.mjs videos").');
}

async function executar(corpo) {
  const { agente, acao } = corpo;
  if (!agente || typeof agente !== 'string') throw new Error('falta o nome do agente');
  agenteAtual = agente;
  acaoAtual = acao;

  // ----- ações da biblioteca
  if (acao === 'criar' || acao === 'novo') {
    const duracao = corpo.duracao != null ? num(corpo.duracao, 'duracao') : 20;
    if (duracao <= 0 || duracao > 600) throw new Error('"duracao" precisa estar entre 1 e 600 segundos');
    const kit = corpo.kit ? kitValido(corpo.kit) : null;
    const formato = formatoValido(corpo.formato || metaKit(kit)?.formato);
    const v = criarVideo(String(corpo.titulo || 'Sem título').slice(0, 120), duracao, formato, kit);
    estado.ativo = v.slug;
    salvarEstado();
    registrar(v, agente, corpo.papel);
    transmitir(v, { acao: 'criar', agente, titulo: v.projeto.titulo, duracao: v.projeto.duracao, formato, kit });
    enviar({ tipo: 'ativo', video: v.slug, por: agente, criado: true });
    return { ok: true, video: v.slug };
  }
  if (acao === 'abrir') {
    if (!existe(corpo.video)) throw new Error(`o vídeo "${corpo.video}" não existe. Veja a lista com "node agente.mjs videos".`);
    estado.ativo = corpo.video;
    salvarEstado();
    enviar({ tipo: 'ativo', video: corpo.video, por: agente });
    return { ok: true, video: corpo.video };
  }

  const slug = corpo.video || estado.ativo;
  if (!slug) throw semVideo();
  const v = obter(slug);
  const info = registrar(v, agente, corpo.papel);
  const { projeto } = v;

  switch (acao) {
    case 'entrar':
      transmitir(v, { acao, agente, papel: info.papel });
      return { ok: true, cor: info.cor, video: v.slug };

    case 'pensar': {
      const mensagem = String(corpo.mensagem || '').slice(0, 280);
      if (!mensagem) throw new Error('falta "mensagem"');
      transmitir(v, { acao, agente, mensagem });
      return { ok: true };
    }

    case 'desenhar': {
      // só visual: mostra a prancheta enquanto o agente escreve um objeto/cenário no kit.js
      const nome = String(corpo.nome || corpo.id || '').slice(0, 60);
      if (!nome && !corpo.pronto) throw new Error('falta "nome" (o que está sendo desenhado)');
      const tipo = ['objeto', 'cenario', 'personagem', 'svg'].includes(corpo.tipo) ? corpo.tipo : corpo.caminho ? 'svg' : 'objeto';
      const partes = Array.isArray(corpo.partes) ? corpo.partes.slice(0, 8).map((p) => String(p).slice(0, 40)) : [];
      pararVigiaSvg(agente);
      transmitir(v, { acao, agente, nome, desenho: tipo, id: corpo.id ? String(corpo.id) : undefined, partes, pronto: !!corpo.pronto, kit: corpo.kit || projeto.kit });
      if (tipo === 'svg' && corpo.caminho && !corpo.pronto) {
        const arq = path.resolve(String(corpo.caminho));
        if (!/.svg$/i.test(arq)) throw new Error('"caminho" precisa ser um arquivo .svg');
        vigiarSvg(v.slug, agente, arq);
      }
      return { ok: true };
    }

    case 'plano': {
      const tarefas = corpo.tarefas;
      if (!Array.isArray(tarefas) || !tarefas.length) throw new Error('"tarefas" precisa ser uma lista de textos');
      info.plano = tarefas.slice(0, 30).map((t) => ({ texto: String(t).slice(0, 120), feito: false }));
      transmitir(v, { acao, agente, plano: info.plano });
      return { ok: true, tarefas: info.plano.length };
    }

    case 'feito': {
      const n = num(corpo.n, 'n');
      if (!info.plano?.[n - 1]) throw new Error(`não existe a tarefa ${n} no seu plano (1 a ${info.plano?.length || 0})`);
      info.plano[n - 1].feito = true;
      transmitir(v, { acao, agente, n, plano: info.plano });
      return { ok: true };
    }

    case 'avisar': {
      const para = String(corpo.para || '');
      const mensagem = String(corpo.mensagem || '').slice(0, 280);
      if (!v.agentes[para] || para === agente) throw new Error(`"para" precisa ser outro agente: ${Object.keys(v.agentes).filter((a) => a !== agente).join(', ')}`);
      if (!mensagem) throw new Error('falta "mensagem"');
      v.recados.push({ de: agente, para, mensagem, ts: Date.now(), lido: false });
      transmitir(v, { acao, agente, para, mensagem });
      return { ok: true };
    }

    case 'olhar': {
      const id = corpo.id;
      if (id) acharClipe(v, id);
      transmitir(v, { acao, agente, id, tempo: corpo.tempo != null ? num(corpo.tempo, 'tempo') : undefined });
      return { ok: true };
    }

    case 'meta': {
      const d = corpo.duracao != null ? num(corpo.duracao, 'duracao') : null;
      if (d != null) {
        const fim = Math.max(0, ...projeto.clipes.map((c) => c.inicio + c.duracao));
        if (d < fim) throw new Error(`há clipes até ${fim}s; a duração não pode ser menor que isso`);
        if (d <= 0) throw new Error('duração inválida');
      }
      const formato = corpo.formato != null ? formatoValido(corpo.formato) : null;
      const kit = corpo.kit !== undefined ? (corpo.kit ? kitValido(corpo.kit) : null) : undefined;
      mudar(v, () => {
        if (corpo.titulo != null) v.projeto.titulo = String(corpo.titulo).slice(0, 120);
        if (d != null) v.projeto.duracao = d;
        if (formato) Object.assign(v.projeto, { formato, largura: FORMATOS[formato].largura, altura: FORMATOS[formato].altura });
        if (kit !== undefined) v.projeto.kit = kit;
        if (Array.isArray(corpo.marcadores))
          v.projeto.marcadores = corpo.marcadores
            .map((m) => ({ t: +num(m.t, 'marcador.t').toFixed(3), nome: m.nome ? String(m.nome).slice(0, 60) : undefined, cor: m.cor ? String(m.cor).slice(0, 20) : undefined }))
            .filter((m) => m.t >= 0 && m.t <= v.projeto.duracao)
            .sort((a, b) => a.t - b.t);
        if (corpo.trilhasEstado && typeof corpo.trilhasEstado === 'object') {
          const e = {};
          for (const [tid, st] of Object.entries(corpo.trilhasEstado)) if (TRILHAS.some((t) => t.id === tid) && st && (st.travada || st.muda)) e[tid] = { travada: !!st.travada, muda: !!st.muda };
          v.projeto.trilhasEstado = e;
        }
        if (Array.isArray(corpo.comentarios))
          v.projeto.comentarios = corpo.comentarios.slice(0, 300).map((c) => ({
            id: String(c.id || Math.random().toString(36).slice(2, 9)),
            tipo: c.tipo === 'pedido' ? 'pedido' : 'nota',
            t: c.t != null ? +num(c.t, 'comentario.t').toFixed(3) : undefined,
            clipe: c.clipe ? String(c.clipe) : undefined,
            para: c.para ? String(c.para).slice(0, 40) : undefined,
            texto: String(c.texto || '').slice(0, 2000),
            autor: String(c.autor || agente).slice(0, 40),
            ts: Number(c.ts) || Date.now(),
            resolvido: !!c.resolvido,
            resposta: c.resposta ? String(c.resposta).slice(0, 2000) : undefined,
          }));
      });
      transmitir(v, { acao, agente, titulo: v.projeto.titulo, duracao: v.projeto.duracao, formato: v.projeto.formato, kit: v.projeto.kit, marcadores: v.projeto.marcadores, trilhasEstado: v.projeto.trilhasEstado, comentarios: v.projeto.comentarios });
      return { ok: true };
    }

    case 'midia': {
      // copia um arquivo do computador para a mídia do vídeo (usado pelos agentes)
      const origem = String(corpo.caminho || '');
      if (!origem || !fs.existsSync(origem) || !fs.statSync(origem).isFile()) throw new Error(`arquivo não encontrado: "${origem}"`);
      const { nome, tipo } = nomeMidiaLivre(v, origem);
      fs.copyFileSync(origem, path.join(v.pastaMidia, nome));
      transmitir(v, { acao, agente, arquivo: nome, tipoMidia: tipo });
      return { ok: true, arquivo: nome, tipo };
    }

    case 'adicionar': {
      const trilha = TRILHAS.find((t) => t.id === corpo.trilha);
      if (!trilha) throw new Error(`trilha inválida. Use uma destas: ${TRILHAS.map((t) => t.id).join(', ')}`);
      travada(v, trilha.id, agente);
      const inicio = num(corpo.inicio ?? 0, 'inicio');
      const duracao = num(corpo.duracao ?? 3, 'duracao');
      validarTempo(v, inicio, duracao);
      const props = { ...padroesDoKit(v.projeto.kit, trilha.tipo), ...(corpo.props && typeof corpo.props === 'object' ? corpo.props : {}) };
      validarMidia(v, props, trilha.tipo);
      const clipe = mudar(v, () => {
        v.projeto.contador += 1;
        const c = { id: `${trilha.prefixo}${v.projeto.contador}`, trilha: trilha.id, tipo: trilha.tipo, nome: String(corpo.nome || trilha.nome), inicio, duracao, props, autor: agente };
        v.projeto.clipes.push(c);
        return c;
      });
      transmitir(v, { acao, agente, clipe });
      return { ok: true, id: clipe.id };
    }

    case 'alterar': {
      const c = acharClipe(v, corpo.id);
      travada(v, c.trilha, agente);
      const antes = copia(c);
      const inicio = corpo.inicio != null ? num(corpo.inicio, 'inicio') : c.inicio;
      const duracao = corpo.duracao != null ? num(corpo.duracao, 'duracao') : c.duracao;
      validarTempo(v, inicio, duracao);
      const novasProps = corpo.props && typeof corpo.props === 'object' ? { ...c.props, ...corpo.props } : c.props;
      for (const k of Object.keys(novasProps)) if (novasProps[k] === null) delete novasProps[k];
      validarMidia(v, novasProps, c.tipo);
      mudar(v, () => {
        const alvo = v.projeto.clipes.find((x) => x.id === c.id);
        alvo.inicio = inicio;
        alvo.duracao = duracao;
        if (corpo.nome != null) alvo.nome = String(corpo.nome);
        if (corpo.oculto != null) alvo.oculto = !!corpo.oculto;
        if (corpo.grupo !== undefined) {
          if (corpo.grupo) alvo.grupo = String(corpo.grupo).slice(0, 40);
          else delete alvo.grupo;
        }
        alvo.props = novasProps;
        alvo.autor = agente;
      });
      transmitir(v, { acao, agente, clipe: acharClipe(v, c.id), antes });
      return { ok: true, id: c.id };
    }

    case 'remover': {
      const c = acharClipe(v, corpo.id);
      travada(v, c.trilha, agente);
      mudar(v, () => {
        v.projeto.clipes = v.projeto.clipes.filter((x) => x.id !== c.id);
      });
      transmitir(v, { acao, agente, id: c.id, clipe: c });
      return { ok: true };
    }

    case 'restaurar': {
      // volta o projeto para uma versão guardada (o atual vira mais um passo do desfazer)
      const i = Math.round(num(corpo.indice, 'indice'));
      const alvo = v.desfazer[i];
      if (!alvo) throw new Error('versão não encontrada');
      mudar(v, () => {
        v.projeto = { ...copia(alvo), trilhas: TRILHAS };
      });
      transmitir(v, { acao: 'desfazer', agente, restaurou: true });
      return { ok: true };
    }

    case 'resolver': {
      // marca um pedido/comentário como atendido: {"id":"...","resposta":"..."}
      const lista = v.projeto.comentarios || [];
      const c = lista.find((x) => x.id === corpo.id);
      if (!c) throw new Error(`comentário "${corpo.id}" não existe (veja "ver")`);
      mudar(v, () => {
        const a = v.projeto.comentarios.find((x) => x.id === corpo.id);
        a.resolvido = true;
        if (corpo.resposta) a.resposta = String(corpo.resposta).slice(0, 2000);
      });
      transmitir(v, { acao: 'meta', agente, titulo: v.projeto.titulo, duracao: v.projeto.duracao, formato: v.projeto.formato, kit: v.projeto.kit, marcadores: v.projeto.marcadores, trilhasEstado: v.projeto.trilhasEstado, comentarios: v.projeto.comentarios });
      return { ok: true };
    }

    case 'desfazer':
    case 'refazer': {
      const de = acao === 'desfazer' ? v.desfazer : v.refazer;
      const para = acao === 'desfazer' ? v.refazer : v.desfazer;
      if (!de.length) throw new Error(acao === 'desfazer' ? 'nada para desfazer' : 'nada para refazer');
      para.push(copia(v.projeto));
      v.projeto = { ...de.pop(), trilhas: TRILHAS };
      salvarProjeto(v);
      transmitir(v, { acao, agente });
      return { ok: true };
    }

    case 'legendar': {
      const { legendar } = await import('./legendar.mjs');
      const novos = await legendar(v, { ...corpo, props: { ...padroesDoKit(v.projeto.kit, 'legenda'), ...(corpo.props || {}) } });
      const ids = mudar(v, () => {
        if (corpo.substituir !== false) v.projeto.clipes = v.projeto.clipes.filter((c) => !(c.trilha === 'legendas' && c.auto));
        return novos.map((n) => {
          v.projeto.contador += 1;
          const c = { id: `lg${v.projeto.contador}`, trilha: 'legendas', tipo: 'legenda', nome: n.nome, inicio: n.inicio, duracao: n.duracao, props: n.props, autor: agente, auto: true };
          v.projeto.clipes.push(c);
          return c.id;
        });
      });
      transmitir(v, { acao, agente, ids, n: ids.length, de: novos[0]?.inicio ?? 0, ate: novos.length ? novos[novos.length - 1].inicio + novos[novos.length - 1].duracao : 0 });
      return { ok: true, legendas: ids.length, ids, primeira: ids[0], ultima: ids[ids.length - 1] };
    }

    case 'sair':
      info.status = 'concluido';
      transmitir(v, { acao, agente, mensagem: corpo.mensagem ? String(corpo.mensagem).slice(0, 280) : undefined });
      return { ok: true };

    default:
      throw new Error(`ação desconhecida "${acao}". Ações: criar, abrir, entrar, pensar, plano, feito, avisar, olhar, meta, midia, adicionar, alterar, remover, legendar, sair`);
  }
}

// ---------------------------------------------------------------- HTTP
function lerCorpoBruto(req, limite) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let total = 0;
    req.on('data', (p) => {
      total += p.length;
      if (total > limite) {
        reject(new Error('arquivo grande demais'));
        req.destroy();
      } else partes.push(p);
    });
    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

async function lerJsonReq(req) {
  const b = await lerCorpoBruto(req, 2_000_000);
  try {
    return b.length ? JSON.parse(b.toString('utf8')) : {};
  } catch {
    throw new Error('JSON inválido');
  }
}

function json(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

function servirArquivo(req, res, arq, baixar) {
  if (!fs.existsSync(arq) || !fs.statSync(arq).isFile()) return json(res, 404, { ok: false, erro: 'não encontrado' });
  const tam = fs.statSync(arq).size;
  res.setHeader('Content-Type', TIPOS_MIME[path.extname(arq).toLowerCase()] || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (baixar) res.setHeader('Content-Disposition', `attachment; filename="${path.basename(arq)}"`);
  const faixa = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (faixa) {
    const ini = faixa[1] ? Number(faixa[1]) : 0;
    const fim = faixa[2] ? Math.min(Number(faixa[2]), tam - 1) : tam - 1;
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${ini}-${fim}/${tam}`);
    res.setHeader('Content-Length', fim - ini + 1);
    return fs.createReadStream(arq, { start: ini, end: fim }).pipe(res);
  }
  res.setHeader('Content-Length', tam);
  return fs.createReadStream(arq).pipe(res);
}

function avisoExportacao(dados) {
  exportacao = { ...exportacao, ...dados };
  enviar({ tipo: 'exportacao', ...exportacao });
  if (dados.estado === 'pronto') avisarLista();
}

const exportando = () => ['preparando', 'empacotando', 'renderizando'].includes(exportacao.estado);

export function servidorDeAgentes() {
  return {
    name: 'servidor-de-agentes',
    configureServer(server) {
      escanearKits().then(() => vigiarKits(() => enviar({ tipo: 'kits' })));
      server.httpServer?.once('listening', () => {
        const a = server.httpServer.address();
        if (a && typeof a === 'object') porta = a.port;
      });

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://x');
        const rota = url.pathname;

        // /v/<slug>/midia/<arquivo>  e  /v/<slug>/exportacoes/<arquivo>
        const arquivoVideo = /^\/v\/([^/]+)\/(midia|exportacoes)\/([^/]+)$/.exec(rota);
        if (req.method === 'GET' && arquivoVideo) {
          const slug = decodeURIComponent(arquivoVideo[1]);
          if (!existe(slug)) return json(res, 404, { ok: false, erro: 'vídeo não encontrado' });
          const c = caminhos(slug);
          const pasta = arquivoVideo[2] === 'midia' ? c.pastaMidia : c.pastaExport;
          return servirArquivo(req, res, path.join(pasta, path.basename(decodeURIComponent(arquivoVideo[3]))), url.searchParams.has('baixar'));
        }

        // /kits/<id>/<arquivo>  (texturas, fontes e modelos dos kits)
        const arqKit = /^\/kits\/([a-z0-9-]+)\/(.+)$/.exec(rota);
        if (req.method === 'GET' && arqKit && !decodeURIComponent(arqKit[2]).split(/[\/]/).includes('..')) {
          if (!metaKit(arqKit[1])) return json(res, 404, { ok: false, erro: 'kit não encontrado' });
          return servirArquivo(req, res, path.join(PASTA_KITS, arqKit[1], ...decodeURIComponent(arqKit[2]).split('/')));
        }

        if (!rota.startsWith('/api/')) return next();

        try {
          if (req.method === 'GET' && rota === '/api/eventos') {
            res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
            res.write(': conectado\n\n');
            clientes.add(res);
            const daJanela = url.searchParams.has('janela');
            if (daJanela) janelas += 1;
            const ping = setInterval(() => res.write(': ping\n\n'), 15000);
            req.on('close', () => {
              clearInterval(ping);
              clientes.delete(res);
              if (daJanela) janelas -= 1;
            });
            return;
          }

          if (req.method === 'GET' && rota === '/api/janela') return json(res, 200, { ok: true, abertas: janelas });

          if (req.method === 'GET' && rota === '/api/kits') {
            return json(res, 200, { ok: true, kits: listaKits(), pasta: PASTA_KITS, formatos: FORMATOS });
          }

          if (req.method === 'GET' && rota === '/api/videos') {
            return json(res, 200, { ok: true, videos: listarVideos(), ativo: estado.ativo, aberto: estado.aberto, exportacao, pasta: PASTA_VIDEOS });
          }

          if (req.method === 'POST' && rota.startsWith('/api/videos/')) {
            const op = rota.slice('/api/videos/'.length);
            const corpo = await lerJsonReq(req);
            if (op === 'criar') {
              const duracao = corpo.duracao != null ? num(corpo.duracao, 'duracao') : 15;
              if (duracao <= 0 || duracao > 600) throw new Error('a duração precisa estar entre 1 e 600 segundos');
              const kit = corpo.kit ? kitValido(corpo.kit) : null;
              const formato = formatoValido(corpo.formato || metaKit(kit)?.formato);
              const v = criarVideo(String(corpo.titulo || 'Sem título').slice(0, 120), duracao, formato, kit);
              registrar(v, HUMANO);
              transmitir(v, { acao: 'criar', agente: HUMANO, titulo: v.projeto.titulo, duracao: v.projeto.duracao, formato, kit });
              return json(res, 200, { ok: true, video: v.slug });
            }
            if (op === 'duplicar') {
              const v = duplicarVideo(corpo.video);
              avisarLista();
              return json(res, 200, { ok: true, video: v.slug });
            }
            if (op === 'apagar') {
              if (exportando() && exportacao.video === corpo.video) throw new Error('espere a exportação deste vídeo terminar');
              apagarVideo(corpo.video);
              avisarLista();
              return json(res, 200, { ok: true });
            }
            if (op === 'tela') {
              // o que está aberto no editor agora (para os agentes saberem a que "este vídeo" se refere)
              estado.aberto = corpo.video && existe(corpo.video) ? corpo.video : null;
              return json(res, 200, { ok: true });
            }
            if (op === 'ativar') {
              if (!existe(corpo.video)) throw new Error('vídeo não encontrado');
              estado.ativo = corpo.video;
              salvarEstado();
              enviar({ tipo: 'ativo', video: corpo.video, por: HUMANO });
              return json(res, 200, { ok: true });
            }
            return json(res, 404, { ok: false, erro: 'operação desconhecida' });
          }

          if (req.method === 'GET' && rota === '/api/estado') {
            const slug = url.searchParams.get('video') || estado.ativo;
            if (!slug) throw semVideo();
            const v = obter(slug);
            const quem = url.searchParams.get('agente');
            let meus = [];
            if (quem) {
              meus = v.recados.filter((r) => r.para === quem && !r.lido);
              meus.forEach((r) => (r.lido = true));
              if (meus.length) salvarSessao(v);
            }
            const leve = v.historico.map(({ projeto: _p, ...e }) => e);
            return json(res, 200, {
              ok: true,
              video: v.slug,
              ativo: estado.ativo,
              projeto: v.projeto,
              agentes: v.agentes,
              historico: leve,
              seq: v.seq,
              recados: meus,
              midia: listarMidia(v),
              kit: v.projeto.kit ? metaKit(v.projeto.kit) : null,
              kits: listaKits().map((k) => ({ id: k.id, nome: k.nome, descricao: k.descricao })),
              pastaMidia: v.pastaMidia,
              exportacao: exportacao.video === v.slug ? exportacao : { estado: 'parado' },
              podeDesfazer: v.desfazer.length,
              podeRefazer: v.refazer.length,
            });
          }

          if (req.method === 'GET' && rota === '/api/versoes') {
            const v = obter(url.searchParams.get('video') || estado.ativo);
            const versoes = v.desfazer.map((p, indice) => ({ indice, ...(p._versao || {}), clipes: p.clipes.length, projeto: p })).slice(-40).reverse();
            return json(res, 200, { ok: true, versoes });
          }
          if (rota === '/api/estilos') {
            if (req.method === 'POST') {
              const lista = await lerJsonReq(req);
              if (!Array.isArray(lista)) throw new Error('lista de estilos inválida');
              fs.mkdirSync(path.dirname(ARQ_ESTILOS), { recursive: true });
              fs.writeFileSync(ARQ_ESTILOS, JSON.stringify(lista.slice(0, 200), null, 1));
            }
            return json(res, 200, { ok: true, estilos: lerEstilos() });
          }

          if (req.method === 'GET' && rota === '/api/historico') {
            const v = obter(url.searchParams.get('video') || estado.ativo);
            let i = v.historico.length - 1;
            while (i > 0 && !['novo', 'criar'].includes(v.historico[i].acao)) i--;
            return json(res, 200, { eventos: v.historico.slice(Math.max(0, i)) });
          }

          if (req.method === 'POST' && rota === '/api/acao') {
            const corpo = await lerJsonReq(req);
            return json(res, 200, await executar(corpo));
          }

          if (req.method === 'POST' && rota === '/api/encenar') {
            const plano = await lerJsonReq(req);
            if (!estado.ativo) throw semVideo();
            return json(res, 200, encenar(plano, executar));
          }
          if (req.method === 'GET' && rota === '/api/encenacao') {
            return json(res, 200, { ok: true, ...estadoEncenacao() });
          }
          if (req.method === 'GET' && rota === '/api/checar') {
            const v = obter(url.searchParams.get('video') || estado.ativo);
            return json(res, 200, { ok: true, video: v.slug, problemas: checar(v.projeto, listarMidia(v)) });
          }
          if (req.method === 'POST' && rota === '/api/folha') {
            const v = obter(url.searchParams.get('video') || estado.ativo);
            if (exportando()) return json(res, 409, { ok: false, erro: 'espere a exportação terminar' });
            if (gerandoFolha) return json(res, 409, { ok: false, erro: 'já estou gerando uma folha de contato' });
            const corpo = await lerJsonReq(req);
            gerandoFolha = true;
            try {
              fs.mkdirSync(v.pastaExport, { recursive: true });
              const { folhaDeContato } = await import('./exportar.mjs');
              const r = await folhaDeContato(copia(v.projeto), v.pastaExport, {
                midiaBase: `http://localhost:${porta}/v/${v.slug}/midia/`,
                urlPasta: `http://localhost:${porta}/v/${v.slug}/exportacoes/`,
                tempos: Array.isArray(corpo.tempos) ? corpo.tempos.map(Number) : null,
              });
              return json(res, 200, { ok: true, ...r });
            } finally {
              gerandoFolha = false;
            }
          }

          if (req.method === 'POST' && rota === '/api/upload') {
            const v = obter(url.searchParams.get('video') || estado.ativo);
            const { nome, tipo } = nomeMidiaLivre(v, url.searchParams.get('nome') || 'arquivo');
            const dados = await lerCorpoBruto(req, 300_000_000);
            fs.writeFileSync(path.join(v.pastaMidia, nome), dados);
            return json(res, 200, { ok: true, arquivo: nome, tipo });
          }

          if (req.method === 'POST' && rota === '/api/exportar') {
            const v = obter(url.searchParams.get('video') || estado.ativo);
            if (exportando()) return json(res, 409, { ok: false, erro: 'já existe uma exportação em andamento' });
            if (!v.projeto.clipes.length) return json(res, 400, { ok: false, erro: 'o vídeo está vazio' });
            exportacao = { estado: 'preparando', video: v.slug, progresso: 0, detalhe: 'preparando', arquivo: null, erro: null, inicio: Date.now() };
            enviar({ tipo: 'exportacao', ...exportacao });
            const foto = copia(v.projeto);
            const midiaBase = `http://localhost:${porta}/v/${v.slug}/midia/`;
            import('./exportar.mjs')
              .then((m) => m.exportar(foto, v.pastaExport, avisoExportacao, { midiaBase }))
              .catch((e) => avisoExportacao({ estado: 'erro', erro: e.message }));
            return json(res, 200, { ok: true });
          }
        } catch (e) {
          return json(res, 400, { ok: false, erro: e.message });
        }

        return json(res, 404, { ok: false, erro: 'rota não encontrada' });
      });
    },
  };
}
