// Ação "legendar": transforma um roteiro (e, se houver, o áudio da narração) em legendas
// sincronizadas, divididas em blocos curtos.
//
// Três jeitos de dar o tempo das palavras, do mais preciso ao mais simples:
//   palavras: [{ texto, inicio, fim }]   tempos exatos (ex.: vindos de uma transcrição)
//   texto + arquivo                       detecta onde há fala no áudio e distribui as palavras
//   texto (+ inicio/fim)                  distribui as palavras igualmente no intervalo
import fs from 'node:fs';
import path from 'node:path';

const FIM_FRASE = /[.!?…]["»”)]?$/;
const PAUSA = /[,;:—–]["»”)]?$/;

// "*duas palavras*" vira "*duas* *palavras*" para os blocos poderem quebrar no meio do destaque
function separarMarcas(texto) {
  return texto.replace(/(^|\s)(?:\*([^*\s][^*]*?)\*|!([^!\s][^!]*?)!)(?=[\s.,;:?!…"»”)]|$)/g, (_m, antes, d, a) => {
    const m = d != null ? '*' : '!';
    return antes + (d ?? a).split(/\s+/).map((w) => `${m}${w}${m}`).join(' ');
  });
}

function semMarcas(w) {
  return w.replace(/[*!]/g, '');
}

function peso(w) {
  const limpa = semMarcas(w).normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
  const silabas = (limpa.match(/[aeiouyáéíóúâêôãõàü]+/gi) || []).length || 1;
  return 0.6 + silabas;
}

function tokens(texto) {
  const linhas = separarMarcas(String(texto)).split(/\n+/);
  const out = [];
  for (const linha of linhas) {
    const ws = linha.trim().split(/\s+/).filter(Boolean);
    ws.forEach((w, i) => out.push({ texto: w, quebraDepois: i === ws.length - 1 }));
  }
  return out;
}

async function partesFaladas(arquivo, limiar) {
  const { getSilentParts } = await import('@remotion/renderer');
  const r = await getSilentParts({ src: arquivo, noiseThresholdInDecibels: limiar, minDurationInSeconds: 0.18, logLevel: 'error' });
  return { partes: r.audibleParts.map((p) => ({ ini: p.startInSeconds, fim: p.endInSeconds })).filter((p) => p.fim - p.ini > 0.05), duracao: r.durationInSeconds };
}

// Espalha as palavras pelo "tempo de fala" (as partes com som, emendadas).
function distribuir(ws, partes, comPausas) {
  const pesos = ws.map((w) => peso(w.texto) + (comPausas ? (FIM_FRASE.test(w.texto) ? 2.2 : PAUSA.test(w.texto) ? 1 : 0) : 0));
  const total = pesos.reduce((a, b) => a + b, 0) || 1;
  const fala = partes.reduce((a, p) => a + (p.fim - p.ini), 0);
  const paraReal = (s) => {
    let resto = s;
    for (const p of partes) {
      const d = p.fim - p.ini;
      if (resto <= d + 1e-9) return { t: p.ini + resto, parte: p };
      resto -= d;
    }
    const ult = partes[partes.length - 1];
    return { t: ult.fim, parte: ult };
  };
  let acc = 0;
  return ws.map((w, i) => {
    const a = paraReal((acc / total) * fala);
    const pesoFala = peso(w.texto);
    const b = paraReal(((acc + pesoFala) / total) * fala);
    acc += pesos[i];
    const fim = b.parte === a.parte ? b.t : a.parte.fim; // não atravessa um silêncio
    return { ...w, inicio: a.t, fim: Math.max(a.t + 0.08, fim) };
  });
}

function blocos(ws, maxPalavras, maxLetras) {
  const out = [];
  let atual = [];
  const fecha = () => atual.length && (out.push(atual), (atual = []));
  ws.forEach((w, i) => {
    const prox = ws[i + 1];
    atual.push(w);
    const letras = atual.reduce((a, x) => a + semMarcas(x.texto).length + 1, 0);
    const gap = prox ? prox.inicio - w.fim : 0;
    if (
      atual.length >= maxPalavras ||
      letras >= maxLetras ||
      w.quebraDepois ||
      FIM_FRASE.test(w.texto) ||
      (PAUSA.test(w.texto) && atual.length >= 2) ||
      gap > 0.35
    )
      fecha();
  });
  fecha();
  return out;
}

export async function legendar(v, corpo) {
  const { projeto } = v;
  const D = projeto.duracao;
  const estilo = corpo.estilo || corpo.props?.estilo || 'viral';
  const maxPalavras = Number(corpo.palavrasPorLegenda) || (estilo === 'viral' ? 3 : 8);
  const maxLetras = Number(corpo.letrasPorLegenda) || (estilo === 'viral' ? 22 : 60);
  let ws;

  // trechos de fala já medidos, com os blocos de legenda escritos à mão:
  // [{ inicio, fim, blocos: ['BATEU A', '*FOME*?'] }]  (cada bloco vira uma legenda)
  if (Array.isArray(corpo.trechos) && corpo.trechos.length) {
    const out = [];
    for (const [i, tr] of corpo.trechos.entries()) {
      const a = Number(tr.inicio ?? tr[0]);
      const b = Number(tr.fim ?? tr[1]);
      const bl = tr.blocos ?? tr[2];
      if (!Number.isFinite(a) || !(b > a) || !Array.isArray(bl) || !bl.length) throw new Error(`trechos[${i}] precisa de { inicio, fim, blocos: [...] }`);
      const tam = bl.map((c) => semMarcas(String(c)).length + 2);
      const tot = tam.reduce((x, y) => x + y, 0);
      let acc = 0;
      bl.forEach((c, k) => {
        out.push({ texto: String(c), inicio: Math.max(0, a + ((b - a) * acc) / tot - 0.06), fimTrecho: b });
        acc += tam[k];
      });
    }
    const extraT = corpo.props && typeof corpo.props === 'object' ? corpo.props : {};
    const estiloT = corpo.estilo || extraT.estilo || 'viral';
    return out
      .map((c, i) => {
        const prox = out[i + 1];
        const fim = Math.min(D, prox ? Math.min(prox.inicio, c.fimTrecho + 0.9) : c.fimTrecho + 0.9);
        const inicio = +Math.min(c.inicio, D - 0.2).toFixed(3);
        return { nome: semMarcas(c.texto).slice(0, 40), inicio, duracao: +Math.max(0.2, fim - inicio).toFixed(3), props: { estilo: estiloT, ...extraT, texto: c.texto } };
      })
      .filter((c) => c.inicio + c.duracao <= D + 1e-6);
  }

  if (Array.isArray(corpo.palavras) && corpo.palavras.length) {
    ws = corpo.palavras.map((p, i) => {
      const texto = String(p.texto ?? p.palavra ?? p.word ?? '').trim();
      const inicio = Number(p.inicio ?? p.start);
      const fim = Number(p.fim ?? p.end);
      if (!texto || !Number.isFinite(inicio) || !Number.isFinite(fim)) throw new Error(`palavras[${i}] precisa de { texto, inicio, fim } (segundos)`);
      return { texto, inicio, fim: Math.max(fim, inicio + 0.05), quebraDepois: !!p.quebra };
    });
  } else {
    const texto = String(corpo.texto || '').trim();
    if (!texto) throw new Error('falta "texto" (o roteiro da narração) ou "palavras" (com tempos)');
    ws = tokens(texto);
    let partes;
    if (corpo.arquivo) {
      const arq = path.join(v.pastaMidia, path.basename(String(corpo.arquivo)));
      if (!fs.existsSync(arq)) throw new Error(`o arquivo "${corpo.arquivo}" não está na mídia deste vídeo (use "midia" para adicionar)`);
      // onde esse áudio toca no vídeo: usa o clipe de áudio na timeline, se existir
      const clipe = projeto.clipes.find((c) => c.tipo === 'audio' && c.props?.arquivo === path.basename(arq));
      const comeco = corpo.inicio != null ? Number(corpo.inicio) : clipe ? clipe.inicio : 0;
      const corte = clipe ? Number(clipe.props.corteInicio || 0) : 0;
      const ate = corpo.fim != null ? Number(corpo.fim) : clipe ? clipe.inicio + clipe.duracao : D;
      let r;
      try {
        r = await partesFaladas(arq, corpo.limiar != null ? Number(corpo.limiar) : -35);
      } catch (e) {
        throw new Error(`não consegui analisar o áudio (${e.message}). Tente sem "arquivo", com "inicio" e "fim".`);
      }
      partes = r.partes
        .map((p) => ({ ini: comeco + p.ini - corte, fim: comeco + p.fim - corte }))
        .map((p) => ({ ini: Math.max(p.ini, comeco), fim: Math.min(p.fim, ate, D) }))
        .filter((p) => p.fim - p.ini > 0.05);
      if (!partes.length) throw new Error('não achei fala nesse áudio (tente "limiar": -45 para áudio baixo)');
      ws = distribuir(ws, partes, false);
    } else {
      const ini = Number(corpo.inicio ?? 0);
      const fim = Number(corpo.fim ?? D);
      if (!(fim > ini)) throw new Error('"fim" precisa ser maior que "inicio"');
      ws = distribuir(ws, [{ ini, fim: Math.min(fim, D) }], true);
    }
  }

  const extra = corpo.props && typeof corpo.props === 'object' ? corpo.props : {};
  const grupos = blocos(ws, maxPalavras, maxLetras);
  return grupos
    .map((g, i) => {
      const prox = grupos[i + 1];
      const inicio = Math.max(0, g[0].inicio);
      let fim = g[g.length - 1].fim + 0.25;
      if (prox) fim = Math.min(Math.max(fim, Math.min(prox[0].inicio, g[g.length - 1].fim + 0.6)), prox[0].inicio);
      fim = Math.min(fim, D);
      const duracao = +Math.max(0.3, fim - inicio).toFixed(3);
      const texto = g.map((w) => w.texto).join(' ');
      return {
        nome: semMarcas(texto).slice(0, 40),
        inicio: +Math.min(inicio, D - 0.3).toFixed(3),
        duracao,
        props: { estilo, ...extra, texto, tempos: g.map((w) => +(w.inicio - inicio).toFixed(2)) },
      };
    })
    .filter((c) => c.inicio + c.duracao <= D + 1e-6);
}
