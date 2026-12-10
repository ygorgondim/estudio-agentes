// Conferência em texto: acha os problemas comuns de um vídeo sem renderizar nada.
// Devolve uma lista curta de problemas (vazia = tudo certo).
const DESTAQUE = /[*!]/g;

function linhas(texto) {
  return String(texto ?? '').replace(DESTAQUE, '').split('\n');
}

// caixa aproximada (em pixels do vídeo) de um clipe visual, ou null
function caixa(c, W, H) {
  const p = c.props || {};
  const base = Math.min(W, H);
  const centro = (x, y, w, h) => ({ x0: (x / 100) * W - w / 2, x1: (x / 100) * W + w / 2, y0: (y / 100) * H - h / 2, y1: (y / 100) * H + h / 2 });
  if (c.tipo === 'texto') {
    const tam = p.tamanho ?? 96;
    const ls = linhas(p.texto ?? 'Texto');
    const larg = p.largura ?? Math.round(W * 0.8);
    const maior = Math.max(...ls.map((l) => l.length));
    const w = Math.min(larg, maior * 0.6 * tam);
    // linhas que não cabem quebram: conta as linhas reais
    const reais = ls.reduce((a, l) => a + Math.max(1, Math.ceil((l.length * 0.6 * tam) / larg)), 0);
    return centro(p.x ?? 50, p.y ?? 50, w, reais * tam * 1.15);
  }
  if (c.tipo === 'emoji') {
    const t = p.tamanho ?? 220;
    return centro(p.x ?? 50, p.y ?? 50, t, t);
  }
  if (c.tipo === 'legenda') {
    const viral = (p.estilo || 'viral') === 'viral';
    const tam = p.tamanho ?? (viral ? Math.round(base * 0.085) : 48);
    const ls = linhas(p.texto ?? '');
    const w = Math.min(W * 0.9, Math.max(...ls.map((l) => l.length)) * 0.6 * tam);
    return centro(50, p.y ?? (viral ? (H > W ? 72 : 80) : 88), w, ls.length * tam * 1.2);
  }
  if (c.tipo === 'grafico') {
    const tam = p.tamanho ?? Math.round(base * 0.045);
    if (p.grafico === 'passos') return centro(p.x ?? 50, p.y ?? (H > W ? 9 : 10), Math.min(W * 0.9, tam * 12), tam * 2.2);
    if (p.grafico === 'rotulo') return centro(p.x ?? 70, p.y ?? 30, String(p.texto || '').length * 0.65 * tam + tam, tam * 1.8);
    if (p.grafico === 'contador') {
      const t = p.tamanho ?? Math.round(base * 0.14);
      return centro(p.x ?? 50, p.y ?? 50, (String(p.ate ?? 100).length + String(p.prefixo || '').length + String(p.sufixo || '').length) * 0.6 * t, t * 1.1);
    }
  }
  return null;
}

const sobrepoe = (a, b) => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return 0;
  const menor = Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0)) || 1;
  return (w * h) / menor;
};
const juntos = (a, b) => Math.min(a.inicio + a.duracao, b.inicio + b.duracao) - Math.max(a.inicio, b.inicio) > 0.15;
const s = (t) => `${(+t).toFixed(1)}s`;
const rot = (c) => `${c.id} "${c.nome}"`;

export function checar(projeto, midia = []) {
  const W = projeto.largura;
  const H = projeto.altura;
  const vertical = H > W;
  const visiveis = projeto.clipes.filter((c) => !c.oculto);
  const out = [];

  // 1. cabe na tela / área segura
  const caixas = new Map();
  for (const c of visiveis) {
    const b = caixa(c, W, H);
    if (!b) continue;
    caixas.set(c.id, b);
    const p = c.props || {};
    if (c.tipo === 'texto') {
      const tam = p.tamanho ?? 96;
      const larg = p.largura ?? Math.round(W * 0.8);
      const maior = linhas(p.texto).reduce((a, l) => (l.length > a.length ? l : a), '');
      if (maior.length * 0.6 * tam > larg * 1.02 && !/\s/.test(maior.trim())) out.push(`${rot(c)}: a palavra "${maior.trim()}" não cabe em largura ${larg}px (tamanho ${tam}); diminua o tamanho ou aumente a largura`);
      else if (maior.length * 0.6 * tam > larg * 1.02) out.push(`${rot(c)}: a linha "${maior.trim().slice(0, 30)}" passa da largura (${Math.round(maior.length * 0.6 * tam)}px > ${larg}px) e vai quebrar; quebre com \\n ou diminua o tamanho`);
    }
    if (b.x0 < -2 || b.x1 > W + 2 || b.y0 < -2 || b.y1 > H + 2) out.push(`${rot(c)}: sai da tela (${c.tipo} em x ${p.x ?? 50}, y ${p.y ?? 50})`);
    else if (vertical && c.tipo !== 'legenda' && (b.y0 < H * 0.06 || b.y1 > H * 0.87)) out.push(`${rot(c)}: invade a faixa dos botões dos apps (no vertical, deixe livre acima de y 6% e abaixo de 87%)`);
    if (vertical && c.tipo === 'legenda' && b.y1 > H * 0.87) out.push(`${rot(c)}: legenda baixa demais para o vertical (use y≈70–75)`);
  }

  // 2. sobreposições (só entre camadas de conteúdo; formas e fundos são de enfeite)
  const lista = visiveis.filter((c) => caixas.has(c.id));
  const vistos = new Set();
  for (let i = 0; i < lista.length; i++)
    for (let j = i + 1; j < lista.length; j++) {
      const a = lista[i];
      const b = lista[j];
      if (!juntos(a, b)) continue;
      if (a.tipo === 'legenda' && b.tipo === 'legenda') continue; // tratado abaixo
      const f = sobrepoe(caixas.get(a.id), caixas.get(b.id));
      const chave = [a.id, b.id].sort().join('|');
      if (f > 0.2 && !vistos.has(chave)) {
        vistos.add(chave);
        out.push(`${rot(a)} e ${rot(b)} se sobrepõem (${Math.round(f * 100)}%) entre ${s(Math.max(a.inicio, b.inicio))} e ${s(Math.min(a.inicio + a.duracao, b.inicio + b.duracao))}`);
      }
    }

  // 3. tempo
  const leg = visiveis.filter((c) => c.tipo === 'legenda').sort((a, b) => a.inicio - b.inicio);
  for (let i = 1; i < leg.length; i++) if (leg[i].inicio < leg[i - 1].inicio + leg[i - 1].duracao - 0.05) out.push(`legendas ${leg[i - 1].id} e ${leg[i].id} aparecem ao mesmo tempo (${s(leg[i].inicio)})`);
  for (const c of visiveis) {
    if (c.duracao < 0.3 && !['efeito', 'audio'].includes(c.tipo)) out.push(`${rot(c)}: dura só ${s(c.duracao)}`);
    if (c.tipo === 'texto' && linhas(c.props?.texto).join(' ').split(/\s+/).length / Math.max(c.duracao, 0.1) > 4.5) out.push(`${rot(c)}: texto longo para ${s(c.duracao)} na tela (dê mais tempo ou encurte)`);
  }
  const fundos = visiveis.filter((c) => c.tipo === 'fundo' || c.tipo === 'cena3d').sort((a, b) => a.inicio - b.inicio);
  if (!fundos.length) out.push('o vídeo não tem fundo nem cenário 3D');
  else {
    let fim = 0;
    for (const f of fundos) {
      if (f.inicio > fim + 0.05) out.push(`sem fundo entre ${s(fim)} e ${s(f.inicio)}`);
      fim = Math.max(fim, f.inicio + f.duracao);
    }
    if (fim < projeto.duracao - 0.05) out.push(`sem fundo entre ${s(fim)} e ${s(projeto.duracao)}`);
  }
  const fimConteudo = Math.max(0, ...visiveis.filter((c) => !['fundo', 'cena3d', 'audio', 'efeito', 'camera'].includes(c.tipo)).map((c) => c.inicio + c.duracao));
  const temConteudo = visiveis.some((c) => !['fundo', 'cena3d', 'audio', 'efeito', 'camera'].includes(c.tipo));
  if (temConteudo && fimConteudo < projeto.duracao - 1.5) out.push(`nada acontece depois de ${s(fimConteudo)} (o vídeo vai até ${s(projeto.duracao)})`);

  // 4. mídia
  for (const c of visiveis) {
    const arq = c.props?.arquivo || c.props?.imagem;
    if (arq && !midia.includes(arq)) out.push(`${rot(c)}: o arquivo "${arq}" não está na mídia do vídeo`);
    for (const k of ['topo', 'queixo', 'boca']) {
      const peca = c.props?.cabeca?.[k];
      if (peca && !midia.includes(peca)) out.push(`${rot(c)}: a peça da cabeça "${peca}" não está na mídia do vídeo`);
    }
  }
  const sons = visiveis.filter((c) => c.tipo === 'audio');
  for (let i = 0; i < sons.length; i++)
    for (let j = i + 1; j < sons.length; j++)
      if (Math.abs(sons[i].inicio - sons[j].inicio) < 0.05 && sons[i].duracao < 2 && sons[j].duracao < 2) out.push(`efeitos sonoros ${sons[i].id} e ${sons[j].id} tocam no mesmo instante (${s(sons[i].inicio)})`);

  return out;
}
