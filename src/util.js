export const HUMANO = 'Você';

// Vídeo aberto no editor (as chamadas abaixo agem sobre ele)
let VIDEO = null;
export const usarVideo = (slug) => (VIDEO = slug);
export const baseMidia = (slug = VIDEO) => `/v/${encodeURIComponent(slug)}/midia/`;
export const urlMidia = (arq, slug = VIDEO) => baseMidia(slug) + encodeURIComponent(arq);
export const urlExport = (arq, slug = VIDEO) => `/v/${encodeURIComponent(slug)}/exportacoes/${encodeURIComponent(arq)}`;
export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
export const t1 = (s) => `${Number(s).toFixed(1)}s`;
export const relogio = (ts) => new Date(ts).toLocaleTimeString('pt-BR', { hour12: false });
export const tempoVideo = (seg) => {
  const m = Math.floor(seg / 60);
  const s = Math.floor(seg % 60);
  const c = Math.floor((seg % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
};
export const arred = (v, passo = 0.1) => Math.round(v / passo) * passo;
export const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

export async function acao(corpo) {
  const r = await fetch('/api/acao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agente: HUMANO, video: VIDEO, ...corpo }) });
  const res = await r.json();
  if (!res.ok) throw new Error(res.erro);
  return res;
}

export async function enviarArquivo(arquivo) {
  const r = await fetch(`/api/upload?video=${encodeURIComponent(VIDEO)}&nome=${encodeURIComponent(arquivo.name)}`, { method: 'POST', body: arquivo });
  const res = await r.json();
  if (!res.ok) throw new Error(res.erro);
  return res;
}

export function escolherArquivo(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}

// Lanes: distribui clipes sobrepostos em sub-linhas.
export function distribuir(clipes) {
  const ord = [...clipes].sort((a, b) => a.inicio - b.inicio || a.id.localeCompare(b.id));
  const fins = [];
  const lane = {};
  for (const c of ord) {
    let i = fins.findIndex((f) => f <= c.inicio + 1e-6);
    if (i === -1) {
      i = fins.length;
      fins.push(0);
    }
    fins[i] = c.inicio + c.duracao;
    lane[c.id] = i;
  }
  return { lane, total: Math.max(1, fins.length) };
}

// Picos de áudio para desenhar a onda (com cache).
const cachePicos = {};
export function carregarPicos(arquivo) {
  const url = urlMidia(arquivo);
  if (!cachePicos[url]) {
    cachePicos[url] = (async () => {
      const buf = await (await fetch(url)).arrayBuffer();
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const audio = await ctx.decodeAudioData(buf);
      ctx.close();
      const dados = audio.getChannelData(0);
      const N = 3000;
      const bloco = Math.max(1, Math.floor(dados.length / N));
      const picos = new Float32Array(N);
      let max = 0;
      for (let i = 0; i < N; i++) {
        let m = 0;
        for (let j = i * bloco; j < Math.min(dados.length, (i + 1) * bloco); j++) m = Math.max(m, Math.abs(dados[j]));
        picos[i] = m;
        max = Math.max(max, m);
      }
      if (max > 0) for (let i = 0; i < N; i++) picos[i] /= max;
      return { picos, duracao: audio.duration };
    })();
  }
  return cachePicos[url];
}

// Preferências guardadas no navegador
export const lerPref = (k, padrao) => {
  try {
    const v = localStorage.getItem(`estudio.${k}`);
    return v === null ? padrao : JSON.parse(v);
  } catch {
    return padrao;
  }
};
export const salvarPref = (k, v) => {
  try {
    localStorage.setItem(`estudio.${k}`, JSON.stringify(v));
  } catch {}
};

const rel = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
export function haQuanto(ts) {
  const s = (ts - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 45) return 'agora';
  if (a < 3600) return rel.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rel.format(Math.round(s / 3600), 'hour');
  if (a < 86400 * 30) return rel.format(Math.round(s / 86400), 'day');
  return new Date(ts).toLocaleDateString('pt-BR');
}
