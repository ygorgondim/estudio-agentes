// Kits: pacotes de estilo e cenários para uma série de vídeos (um por pasta em kits/).
// Cada kit tem kit.js (export default { nome, formato, padroes, cenarios, objetos, ... })
// e, opcional, GUIA.md com instruções para os agentes.
//
// O servidor reconhece kits novos sozinho: vigia a pasta, relê os metadados e gera
// src/kits.gerado.js (o registro que a composição importa, no editor e na exportação).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = path.resolve('.');
const CONFIG = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(RAIZ, 'estudio.config.json'), 'utf8'));
  } catch {
    return {};
  }
})();
export const PASTA_KITS = path.resolve(RAIZ, process.env.ESTUDIO_KITS || CONFIG.pastaKits || 'kits');
const ARQ_REGISTRO = path.join(RAIZ, 'src', 'kits.gerado.js');
const ID_OK = /^[a-z0-9][a-z0-9-]{0,59}$/;
const EXT_SOM = ['.mp3', '.wav', '.m4a', '.ogg', '.aac'];
const EXT_IMG = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'];
const EXT_3D = ['.glb', '.gltf'];

let kits = {}; // id -> metadados
let aoMudar = () => {};

const resumoProps = (props = {}) =>
  Object.fromEntries(
    Object.entries(props).map(([k, v]) => {
      const [tipo, padrao] = Array.isArray(v) ? v : [typeof v, v];
      return [k, padrao === undefined ? tipo : `${tipo} (padrão ${JSON.stringify(padrao)})`];
    }),
  );

async function lerKit(id) {
  const dir = path.join(PASTA_KITS, id);
  const arq = path.join(dir, 'kit.js');
  const versao = fs.statSync(arq).mtimeMs;
  const mod = await import(`${pathToFileURL(arq).href}?v=${versao}`);
  const k = mod.default || {};
  const lista = (o) => Object.entries(o || {}).map(([cid, d]) => ({ id: cid, nome: d.nome || cid, descricao: d.descricao || '', props: resumoProps(d.props) }));
  const guia = path.join(dir, 'GUIA.md');
  // sons, imagens e modelos guardados no kit (o banco de assets da série)
  const midias = [];
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const rel = String(f);
    const ext = path.extname(rel).toLowerCase();
    const tipo = EXT_SOM.includes(ext) ? 'som' : EXT_IMG.includes(ext) ? 'imagem' : EXT_3D.includes(ext) ? 'modelo' : null;
    if (tipo && !/node_modules/.test(rel)) midias.push({ arquivo: rel.split(path.sep).join('/'), caminho: path.join(dir, rel), tipo });
  }
  return {
    id,
    nome: k.nome || id,
    descricao: k.descricao || '',
    formato: k.formato || null,
    paleta: k.paleta || null,
    fontes: k.fontes || [],
    padroes: k.padroes || {},
    cenarios: lista(k.cenarios),
    objetos: lista(k.objetos),
    cameras: k.cameras || null,
    guia: fs.existsSync(guia) ? guia : null,
    midias,
    pasta: dir,
    arquivo: arq,
  };
}

function gerarRegistro(ids) {
  const rel = (p) => {
    const r = path.relative(path.dirname(ARQ_REGISTRO), p).replace(/\\/g, '/');
    return r.startsWith('.') ? r : `./${r}`;
  };
  const linhas = ['// Gerado pelo servidor a partir da pasta de kits. Não edite.'];
  ids.forEach((id, i) => linhas.push(`import k${i} from '${rel(path.join(PASTA_KITS, id, 'kit.js'))}';`));
  linhas.push(`export const KITS = {${ids.map((id, i) => ` '${id}': k${i}`).join(',')} };`, '');
  const novo = linhas.join('\n');
  let atual = '';
  try {
    atual = fs.readFileSync(ARQ_REGISTRO, 'utf8');
  } catch {}
  if (novo !== atual) fs.writeFileSync(ARQ_REGISTRO, novo);
}

export async function escanearKits() {
  fs.mkdirSync(PASTA_KITS, { recursive: true });
  const novos = {};
  const ids = fs
    .readdirSync(PASTA_KITS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && ID_OK.test(d.name) && fs.existsSync(path.join(PASTA_KITS, d.name, 'kit.js')))
    .map((d) => d.name)
    .sort();
  const ok = [];
  for (const id of ids) {
    try {
      novos[id] = await lerKit(id);
      ok.push(id);
    } catch (e) {
      console.error(`[estúdio] kit "${id}" com erro: ${e.message}`);
      novos[id] = { id, nome: id, erro: e.message, cenarios: [], objetos: [], padroes: {} };
    }
  }
  kits = novos;
  gerarRegistro(ok);
  return kits;
}

// já na carga: o registro existe antes do Vite procurar os imports (metadados vêm depois)
try {
  fs.mkdirSync(PASTA_KITS, { recursive: true });
  gerarRegistro(
    fs
      .readdirSync(PASTA_KITS, { withFileTypes: true })
      .filter((d) => d.isDirectory() && ID_OK.test(d.name) && fs.existsSync(path.join(PASTA_KITS, d.name, 'kit.js')))
      .map((d) => d.name)
      .sort(),
  );
} catch (e) {
  console.error(`[estúdio] kits: ${e.message}`);
}

export function vigiarKits(cb) {
  aoMudar = cb;
  let timer = null;
  try {
    fs.watch(PASTA_KITS, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await escanearKits();
        aoMudar(kits);
      }, 400);
    });
  } catch (e) {
    console.error(`[estúdio] não consegui vigiar a pasta de kits: ${e.message}`);
  }
}

export const listaKits = () => Object.values(kits);
export const kit = (id) => kits[id] || null;

export function kitValido(id) {
  const k = String(id || '');
  if (!kits[k]) {
    const ha = Object.keys(kits);
    throw new Error(`kit "${k}" não existe. ${ha.length ? `Kits: ${ha.join(', ')}` : 'Nenhum kit instalado (pasta kits/).'}`);
  }
  if (kits[k].erro) throw new Error(`o kit "${k}" tem um erro: ${kits[k].erro}`);
  return k;
}

// props padrão do kit para um tipo de clipe (ex.: legenda com a fonte e as cores da série)
export function padroesDoKit(id, tipo) {
  return (id && kits[id]?.padroes?.[tipo]) || {};
}
