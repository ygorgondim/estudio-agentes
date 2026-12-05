// Aba "Código": o vídeo aberto escrito como JSX legível, gerado do projeto e atualizado ao vivo.
// As linhas que um agente mexe acendem na cor dele e aparecem sendo digitadas.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ORDEM_VISUAL } from './esquema.js';
import { Ic } from './Icone.jsx';

const TAG = { fundo: 'Fundo', forma: 'Forma', emoji: 'Personagem', texto: 'Texto', legenda: 'Legenda', efeito: 'Efeito', audio: 'Audio', cena3d: 'Cena3D', objeto3d: 'Objeto3D', camera: 'Camera' };
const TAG_GRAFICO = { passos: 'Passos', rotulo: 'Rotulo', contador: 'Contador' };
const NOME_TRILHA = { fundo: 'Fundo', cena3d: 'Cenário 3D', objetos3d: 'Objetos 3D', camera: 'Câmera', formas: 'Formas', personagens: 'Personagens', texto: 'Texto', graficos: 'Gráficos', legendas: 'Legendas', efeitos: 'Efeitos', audio: 'Áudio' };
const LARGURA = 58;

const num = (v) => String(Math.round(v * 1000) / 1000);

// valor de prop → tokens  ([classe, texto])
function valor(v) {
  if (typeof v === 'number') return [['p', '{'], ['n', num(v)], ['p', '}']];
  if (typeof v === 'boolean') return [['p', '{'], ['k', String(v)], ['p', '}']];
  if (typeof v === 'string') return /["\n]/.test(v) ? [['p', '{'], ['s', JSON.stringify(v)], ['p', '}']] : [['s', `"${v}"`]];
  return [['p', '{'], ...literal(v), ['p', '}']];
}
function literal(v) {
  if (v === null || v === undefined) return [['k', 'null']];
  if (typeof v === 'number') return [['n', num(v)]];
  if (typeof v === 'boolean') return [['k', String(v)]];
  if (typeof v === 'string') return [['s', JSON.stringify(v)]];
  if (Array.isArray(v)) {
    const out = [['p', '[']];
    v.forEach((x, i) => out.push(...(i ? [['p', ', ']] : []), ...literal(x)));
    return [...out, ['p', ']']];
  }
  const out = [['p', '{ ']];
  Object.entries(v).forEach(([k, x], i) => out.push(...(i ? [['p', ', ']] : []), ['a', k], ['p', ': '], ...literal(x)));
  return [...out, ['p', ' }']];
}
const largura = (toks) => toks.reduce((a, [, t]) => a + t.length, 0);

function linhasDoClipe(c) {
  const p = { ...(c.props || {}) };
  const tag = c.tipo === 'grafico' ? TAG_GRAFICO[p.grafico] || 'Grafico' : c.tipo === 'emoji' && p.imagem ? 'Imagem' : TAG[c.tipo] || 'Clipe';
  if (c.tipo === 'grafico') delete p.grafico;
  let filhos = null;
  if ((c.tipo === 'texto' || c.tipo === 'legenda') && typeof p.texto === 'string') {
    filhos = p.texto.split('\n');
    delete p.texto;
  }
  const attrs = [
    [['a', 'id'], ['p', '='], ['s', `"${c.id}"`]],
    [['a', 'de'], ['p', '='], ...valor(+c.inicio.toFixed(2))],
    [['a', 'ate'], ['p', '='], ...valor(+(c.inicio + c.duracao).toFixed(2))],
  ];
  if (c.oculto) attrs.push([['a', 'oculto']]);
  for (const [k, v] of Object.entries(p)) {
    if (v === null || v === undefined || v === '') continue;
    attrs.push(v === true ? [['a', k]] : [['a', k], ['p', '='], ...valor(v)]);
  }
  const abre = [['p', '  <'], ['t', tag]];
  const fecha = filhos ? [['p', '>']] : [['p', ' />']];
  const umaLinha = [...abre, ...attrs.flatMap((a) => [['p', ' '], ...a]), ...fecha];
  const out = [];
  if (largura(umaLinha) <= LARGURA) out.push(umaLinha);
  else {
    // tag com várias props: uma prop por linha (e as curtas juntas)
    out.push([...abre, ['p', ' '], ...attrs[0], ['p', ' '], ...attrs[1], ['p', ' '], ...attrs[2]]);
    let atual = [['p', '   ']];
    for (const a of attrs.slice(3)) {
      if (largura(atual) + largura(a) + 1 > LARGURA && atual.length > 1) {
        out.push(atual);
        atual = [['p', '   ']];
      }
      atual.push(['p', ' '], ...a);
    }
    if (atual.length > 1) out.push(atual);
    out.push([['p', filhos ? '  >' : '  />']]);
  }
  if (filhos) {
    for (const f of filhos) out.push([['p', '    '], ['x', f || ' ']]);
    out.push([['p', '  </'], ['t', tag], ['p', '>']]);
  }
  return out;
}

export function gerarCodigo(projeto) {
  const L = [];
  const add = (toks, clipe = null) => L.push({ toks, clipe, texto: toks.map((t) => t[1]).join('') });
  add([['c', `// ${projeto.titulo || 'Vídeo'} · ${projeto.largura}×${projeto.altura} · ${projeto.fps} fps`]]);
  add([['c', '// gerado do projeto; muda ao vivo quando alguém edita']]);
  const cab = [['p', '<'], ['t', 'Video'], ['p', ' '], ['a', 'duracao'], ['p', '='], ...valor(projeto.duracao), ['p', ' '], ['a', 'formato'], ['p', '='], ['s', `"${projeto.formato || '16:9'}"`]];
  if (projeto.kit) cab.push(['p', ' '], ['a', 'kit'], ['p', '='], ['s', `"${projeto.kit}"`]);
  add([...cab, ['p', '>']]);
  // de baixo para cima, na ordem em que as camadas são desenhadas
  for (const tid of [...ORDEM_VISUAL].reverse()) {
    const clipes = projeto.clipes.filter((c) => c.trilha === tid).sort((a, b) => a.inicio - b.inicio || a.id.localeCompare(b.id));
    if (!clipes.length) continue;
    add([['p', ' ']]);
    add([['c', `  {/* ── ${NOME_TRILHA[tid] || tid} ── */}`]]);
    for (const c of clipes) for (const toks of linhasDoClipe(c)) add(toks, c.id);
  }
  add([['p', '</'], ['t', 'Video'], ['p', '>']]);
  // chave estável por linha: id do clipe + posição dentro dele
  const cont = {};
  for (const l of L) {
    const base = l.clipe || '_';
    cont[base] = (cont[base] || 0) + 1;
    l.chave = `${base}:${cont[base]}`;
  }
  return L;
}

function PainelCodigo({ projeto, destaques, removendo, selecionado, selecionar, tempo, seguir, fechar }) {
  const linhas = useMemo(() => gerarCodigo(projeto), [projeto]);
  const anterior = useRef(null);
  const versoes = useRef({});
  const caixa = useRef(null);
  const [copiado, setCopiado] = useState(false);

  // marca as linhas que mudaram desde o último projeto (para a animação de digitar)
  const marcadas = useMemo(() => {
    const prev = anterior.current;
    const v = versoes.current;
    if (prev) for (const l of linhas) if (prev.get(l.chave) !== l.texto) v[l.chave] = (v[l.chave] || 0) + 1;
    anterior.current = new Map(linhas.map((l) => [l.chave, l.texto]));
    return { ...v };
  }, [linhas]);

  // segue o agente: rola até o clipe que ele está mexendo
  const editandoAgora = Object.keys(destaques).join(',');
  useEffect(() => {
    if (!seguir || !caixa.current) return;
    const id = Object.keys(destaques).pop();
    if (!id) return;
    const el = caixa.current.querySelector(`[data-cl="${id}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [editandoAgora]);
  useEffect(() => {
    if (!selecionado || !caixa.current) return;
    const el = caixa.current.querySelector(`[data-cl="${selecionado}"]`);
    if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selecionado]);

  const ativos = useMemo(() => new Set(projeto.clipes.filter((c) => tempo >= c.inicio && tempo < c.inicio + c.duracao && !c.oculto).map((c) => c.id)), [projeto, tempo]);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(linhas.map((l) => l.texto).join('\n'));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1400);
    } catch {}
  };

  let ultimoClipe = null;
  return (
    <div className="codigo">
      <div className="codigo-topo">
        <span className="codigo-arq">Filme.jsx</span>
        <span className="codigo-n">{linhas.length} linhas</span>
        <span className="tl-barra-esp" />
        <button onClick={copiar} title="Copiar o código">
          {copiado ? <><Ic n="feito" tam={11} /> copiado</> : <><Ic n="duplicar" tam={11} /> copiar</>}
        </button>
        <button onClick={fechar} title="Esconder o código">
          <Ic n="fechar" tam={12} />
        </button>
      </div>
      <div className="codigo-corpo" ref={caixa}>
        {linhas.map((l, i) => {
          const d = l.clipe && destaques[l.clipe];
          const rm = l.clipe && removendo[l.clipe];
          const primeira = l.clipe && l.clipe !== ultimoClipe;
          ultimoClipe = l.clipe;
          const v = marcadas[l.chave] || 0;
          const cls = ['cod-l', v ? 'mudou' : '', d ? 'por-agente' : '', rm ? 'saindo' : '', l.clipe && l.clipe === selecionado ? 'sel' : '', l.clipe && ativos.has(l.clipe) ? 'ativo' : ''].join(' ');
          return (
            <div
              key={`${l.chave}#${v}`}
              className={cls}
              style={d ? { '--cor': d.cor } : rm ? { '--cor': rm } : undefined}
              data-cl={primeira ? l.clipe : undefined}
              onClick={l.clipe ? () => selecionar(l.clipe) : undefined}
            >
              <span className="cod-n">{i + 1}</span>
              <span className="cod-t">
                {l.toks.map(([c, t], k) => (
                  <span key={k} className={`k-${c}`}>
                    {t}
                  </span>
                ))}
              </span>
              {d && primeira && <span className="cod-quem">{d.nome}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default memo(PainelCodigo);
