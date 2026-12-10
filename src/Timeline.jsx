import React, { useEffect, useRef, useState } from 'react';
import { COR_TRILHA, ORDEM_VISUAL, TRILHAS_3D } from './esquema.js';
import { Ic } from './Icone.jsx';
import { arred, carregarPicos, distribuir, limitar, t1, tempoVideo, urlMidia } from './util.js';
import { TRANSICOES } from './Video.jsx';

const NOME_TRANS = { fade: 'Fade', deslizar: 'Deslizar', subir: 'Subir', zoom: 'Zoom', flash: 'Flash', glitch: 'Glitch', desfoque: 'Desfoque' };

const ALTURA_LANE = 26;

function OndaAudio({ arquivo, corteInicio = 0, duracao, volume = 1 }) {
  const [dados, setDados] = useState(null);
  useEffect(() => {
    let vivo = true;
    carregarPicos(arquivo)
      .then((d) => vivo && setDados(d))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [arquivo]);
  if (!dados) return null;
  const N = dados.picos.length;
  const i0 = Math.floor((corteInicio / dados.duracao) * N);
  const i1 = Math.floor(((corteInicio + duracao) / dados.duracao) * N);
  const total = Math.max(1, i1 - i0);
  const barras = Math.min(240, total);
  const passo = total / barras;
  let d = '';
  for (let b = 0; b < barras; b++) {
    const idx = Math.floor(i0 + b * passo);
    if (idx >= N) break;
    const h = Math.max(2, dados.picos[idx] * 90 * Math.min(1.4, volume));
    d += `M${b + 0.5} ${50 - h / 2}V${50 + h / 2}`;
  }
  return (
    <svg className="onda-audio" viewBox={`0 0 ${barras} 100`} preserveAspectRatio="none">
      <path d={d} stroke="#9fd8ff" strokeWidth="0.55" opacity="0.8" />
    </svg>
  );
}

const GRUPOS_ADD = [
  { titulo: 'Básico', itens: [['texto', 'texto', 'Texto'], ['legenda', 'legendas', 'Legenda'], ['emoji', 'personagens', 'Personagem'], ['imagem', 'imagem', 'Imagem'], ['audio', 'audio', 'Áudio']] },
  { titulo: 'Visual', itens: [['forma', 'formas', 'Forma'], ['fundo', 'fundo', 'Fundo'], ['efeito', 'efeitos', 'Efeito'], ['grafico', 'graficos', 'Gráfico']] },
  { titulo: '3D', itens: [['cena3d', 'cena3d', 'Cena 3D'], ['objeto3d', 'objetos3d', 'Objeto'], ['camera', 'camera', 'Câmera']] },
];

export default function Timeline({
  projeto,
  frame,
  irPara,
  selecionado,
  selecionar,
  editarLocal,
  editar,
  arrastandoRef,
  destaques,
  removendo,
  nascendo,
  fantasmas,
  agentes,
  adicionar,
  alternarTrilha,
  interagiu,
  desfazer,
  refazer,
  realce,
  soltarAsset,
  dividir,
  aparar,
  duplicar,
  remover,
  selecao = [],
  selecionarLista,
  abrirMenu,
  alternarMarcador,
  removerMarcador,
  estadoTrilha,
  comentar,
  salvarComentarios,
  aplicarTransicao,
  abrirVersoes,
  agrupar,
}) {
  const D = projeto.duracao;
  const segAtual = frame / projeto.fps;
  const reguaRef = useRef(null);
  const corpoRef = useRef(null);
  const [menuAdd, setMenuAdd] = useState(false);
  const [menuTrans, setMenuTrans] = useState(false);
  const [laco, setLaco] = useState(null); // retângulo de seleção
  const [pino, setPino] = useState(null); // comentário aberto
  const travadas = Object.fromEntries(Object.entries(projeto.trilhasEstado || {}).map(([k, v]) => [k, v]));
  const marcadores = projeto.marcadores || [];
  const comentarios = projeto.comentarios || [];
  const [imaLigado, setImaLigado] = useState(true);
  const [zoom, setZoom] = useState(1);
  const sel = selecionado ? projeto.clipes.find((c) => c.id === selecionado) : null;
  // Ctrl + rolagem = zoom (listener nativo, para poder impedir o zoom da página)
  useEffect(() => {
    const el = corpoRef.current;
    if (!el) return;
    const roda = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoom((z) => limitar(+(z * (e.deltaY < 0 ? 1.2 : 1 / 1.2)).toFixed(2), 1, 12));
    };
    el.addEventListener('wheel', roda, { passive: false });
    return () => el.removeEventListener('wheel', roda);
  }, []);
  const [largura, setLargura] = useState(800);

  useEffect(() => {
    if (!reguaRef.current) return;
    const ro = new ResizeObserver(([e]) => setLargura(e.contentRect.width));
    ro.observe(reguaRef.current);
    return () => ro.disconnect();
  }, []);

  const passo = [0.5, 1, 2, 5, 10, 15, 30, 60].find((p) => (largura / D) * p >= 38) || 60;
  const tem3d = projeto.clipes.some((c) => TRILHAS_3D.includes(c.trilha));
  const cenas = projeto.clipes.filter((c) => c.trilha === 'fundo').sort((a, b) => a.inicio - b.inicio);

  // Arrastar a agulha (régua, cabeça da agulha ou área vazia das faixas)
  const arrastarAgulha = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    interagiu();
    const r = reguaRef.current.getBoundingClientRect();
    const mover = (ev) => irPara(limitar(((ev.clientX - r.left) / r.width) * D, 0, D));
    mover(e);
    document.body.classList.add('arrastando-agulha');
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      document.body.classList.remove('arrastando-agulha');
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };

  // área vazia: clique leva a agulha; arrastar desenha um laço que seleciona os clipes tocados
  const clicarFaixa = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    interagiu();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const somar = e.shiftKey || e.ctrlKey || e.metaKey;
    let laçando = false;
    const mover = (ev) => {
      if (!laçando && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      laçando = true;
      setLaco({ x: Math.min(x0, ev.clientX), y: Math.min(y0, ev.clientY), w: Math.abs(ev.clientX - x0), h: Math.abs(ev.clientY - y0) });
    };
    const soltar = (ev) => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      setLaco(null);
      if (!laçando) {
        if (!somar) selecionar(null);
        const r = reguaRef.current.getBoundingClientRect();
        irPara(limitar(((ev.clientX - r.left) / r.width) * D, 0, D));
        return;
      }
      const a = { l: Math.min(x0, ev.clientX), r: Math.max(x0, ev.clientX), t: Math.min(y0, ev.clientY), b: Math.max(y0, ev.clientY) };
      const ids = [...document.querySelectorAll('.timeline .clipe[data-clipe]')]
        .filter((el) => {
          const b = el.getBoundingClientRect();
          return b.right > a.l && b.left < a.r && b.bottom > a.t && b.top < a.b;
        })
        .map((el) => el.dataset.clipe)
        .filter((id) => {
          const c = projeto.clipes.find((x) => x.id === id);
          return c && !travadas[c.trilha]?.travada;
        });
      selecionarLista(ids, somar);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };

  // Arrastar / cortar clipes
  const iniciarArrasto = (e, c) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    interagiu();
    if (e.shiftKey || e.ctrlKey || e.metaKey) return selecionar(c.id, { somar: true });
    selecionar(c.id, { manter: true });
    if (travadas[c.trilha]?.travada) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const faixaR = el.parentElement.getBoundingClientRect();
    const modo = e.clientX - r.left < 7 ? 'ini' : r.right - e.clientX < 7 ? 'fim' : 'mover';
    const x0 = e.clientX;
    const { inicio: i0, duracao: d0 } = c;
    const pxSeg = faixaR.width / D;
    // em grupo: move junto os outros selecionados (fora das trilhas travadas)
    const juntos = selecao.includes(c.id) ? projeto.clipes.filter((o) => o.id !== c.id && selecao.includes(o.id) && !travadas[o.trilha]?.travada) : [];
    const pontos = [0, D, segAtual, ...marcadores.map((m) => m.t)];
    for (const o of projeto.clipes) if (o.id !== c.id && !juntos.includes(o)) pontos.push(o.inicio, o.inicio + o.duracao);
    const minIni = Math.min(0, ...juntos.map((o) => o.inicio - i0)); // deslocamento mínimo relativo
    const lim = { de: -Math.min(i0, ...juntos.map((o) => o.inicio)), ate: D - Math.max(i0 + d0, ...juntos.map((o) => o.inicio + o.duracao)) };
    void minIni;
    let ultimosJuntos = {};
    const ima = (t) => {
      if (!imaLigado) return { t: arred(t, 0.05), preso: false };
      for (const p of pontos) if (Math.abs(p - t) * pxSeg < 7) return { t: p, preso: true };
      return { t: arred(t, 0.05), preso: false };
    };
    let moveu = false;
    let ultimo = null;
    arrastandoRef.current = c.id;
    document.body.classList.add(modo === 'mover' ? 'arrastando-clipe' : 'cortando-clipe');
    const mover = (ev) => {
      if (!moveu && Math.abs(ev.clientX - x0) < 3) return;
      moveu = true;
      const dt = (ev.clientX - x0) / pxSeg;
      let ini = i0;
      let dur = d0;
      if (modo === 'mover') {
        ini = limitar(i0 + dt, 0, D - d0);
        const a = ima(ini);
        const b = ima(ini + d0);
        ini = a.preso ? a.t : b.preso ? b.t - d0 : a.t;
        ini = limitar(ini, 0, D - d0);
        if (juntos.length) {
          const desl = limitar(ini - i0, lim.de, lim.ate);
          ini = i0 + desl;
          ultimosJuntos = {};
          for (const o of juntos) {
            ultimosJuntos[o.id] = { inicio: +(o.inicio + desl).toFixed(3) };
            editarLocal(o.id, ultimosJuntos[o.id]);
          }
        }
      } else if (modo === 'ini') {
        ini = ima(limitar(i0 + dt, 0, i0 + d0 - 0.1)).t;
        dur = i0 + d0 - ini;
      } else {
        dur = ima(limitar(i0 + d0 + dt, i0 + 0.1, D)).t - i0;
      }
      ultimo = { inicio: +ini.toFixed(3), duracao: +dur.toFixed(3) };
      if (c.tipo === 'audio' && modo === 'ini') ultimo.props = { corteInicio: +Math.max(0, (c.props.corteInicio || 0) + (ini - i0)).toFixed(3) };
      editarLocal(c.id, ultimo);
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      document.body.classList.remove('arrastando-clipe', 'cortando-clipe');
      arrastandoRef.current = null;
      if (moveu && ultimo) {
        editar(c.id, ultimo, { imediato: true });
        for (const [id, m] of Object.entries(ultimosJuntos)) editar(id, m, { imediato: true });
      } else if (!moveu && selecao.length > 1 && selecao.includes(c.id) && !c.grupo) selecionar(c.id);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };

  const cursorClipe = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.cursor = e.clientX - r.left < 7 || r.right - e.clientX < 7 ? 'ew-resize' : 'grab';
  };

  return (
    <section
      className={`timeline ${realce ? 'com-realce' : ''}`}
      onDragOver={(e) => e.dataTransfer.types.includes('application/x-asset') && e.preventDefault()}
      onDrop={(e) => {
        const r = reguaRef.current?.getBoundingClientRect();
        const t = r && e.clientX >= r.left ? limitar(((e.clientX - r.left) / r.width) * D, 0, D) : undefined;
        soltarAsset?.(e, t);
      }}
    >
      <div className="tl-barra">
        <div className="menu-adicionar">
          <button className="btn-adicionar" onClick={() => setMenuAdd((m) => !m)}>
            <Ic n="mais" /> Adicionar <Ic n="abrir_menu" tam={12} />
          </button>
          {menuAdd && (
            <>
              <div className="menu-fundo" onPointerDown={() => setMenuAdd(false)} />
              <div className="menu-pop menu-add">
                {GRUPOS_ADD.map((g) => (
                  <div key={g.titulo}>
                    <div className="menu-titulo">{g.titulo}</div>
                    <div className="grade-add">
                      {g.itens.map(([tipo, ic, nome]) => (
                        <button key={tipo} onClick={() => (adicionar(tipo), setMenuAdd(false))}>
                          <Ic n={ic} tam={18} />
                          {nome}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <span className="tl-barra-sep" />
        <button disabled={!sel} onClick={() => dividir(sel)} title="Dividir na agulha (S ou Ctrl+B)"><Ic n="dividir" /></button>
        <button disabled={!sel} onClick={() => aparar(sel, 'esq')} title="Apagar à esquerda da agulha (Q)"><Ic n="aparar_esq" /></button>
        <button disabled={!sel} onClick={() => aparar(sel, 'dir')} title="Apagar à direita da agulha (W)"><Ic n="aparar_dir" /></button>
        <button disabled={!sel} onClick={() => duplicar(sel)} title="Duplicar (Ctrl+D)"><Ic n="duplicar" /></button>
        <button disabled={!sel} onClick={() => remover(sel.id)} title="Excluir (Delete)"><Ic n="apagar" /></button>
        <button disabled={selecao.length < 2} onClick={() => agrupar()} title="Agrupar selecionados (Ctrl+G)"><Ic n="agrupar" /></button>
        <div className="menu-adicionar">
          <button onClick={() => setMenuTrans((m) => !m)} title="Transições: arraste uma para o começo ou o fim de um clipe"><Ic n="transicao" /></button>
          {menuTrans && (
            <>
              <div className="menu-fundo" onPointerDown={() => setMenuTrans(false)} />
              <div className="menu-pop menu-add menu-trans">
                <div className="menu-titulo">Transições · arraste até um clipe</div>
                <div className="grade-add">
                  {TRANSICOES.map((t) => (
                    <button
                      key={t}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-transicao', t);
                        setTimeout(() => setMenuTrans(false), 0);
                      }}
                      onClick={() => {
                        if (sel) aplicarTransicao(sel.id, t, 'entrada');
                        setMenuTrans(false);
                      }}
                      title={sel ? 'Clique: aplica na entrada do selecionado · ou arraste' : 'Arraste até o começo ou o fim de um clipe'}
                    >
                      <span className={`trans-amostra trans-${t}`} />
                      {NOME_TRANS[t]}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
        <span className="tl-barra-sep" />
        <button onClick={() => alternarMarcador()} title="Marcador na agulha (M) · [ e ] pulam entre marcadores"><Ic n="marcador" /></button>
        <button onClick={() => comentar()} title="Comentar neste tempo (Shift+C)"><Ic n="comentar" /></button>
        <button onClick={abrirVersoes} title="Versões: voltar a um ponto anterior"><Ic n="versoes" /></button>
        <span className="tl-barra-sep" />
        <button onClick={desfazer} title="Desfazer (Ctrl+Z)"><Ic n="desfazer" /></button>
        <button onClick={refazer} title="Refazer (Ctrl+Shift+Z)"><Ic n="refazer" /></button>
        <span className="tl-barra-esp" />
        <button className={imaLigado ? 'ligado' : ''} onClick={() => setImaLigado((x) => !x)} title={`Ímã: ${imaLigado ? 'ligado' : 'desligado'} (gruda nas bordas dos clipes e na agulha)`}><Ic n="ima" /></button>
        <span className="tl-barra-sep" />
        <button onClick={() => setZoom((z) => Math.max(1, +(z / 1.5).toFixed(2)))} disabled={zoom <= 1} title="Afastar (Ctrl + rolagem)"><Ic n="zoom_menos" /></button>
        <input className="tl-zoom" type="range" min={1} max={12} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} title="Zoom da timeline" />
        <button onClick={() => setZoom((z) => Math.min(12, +(z * 1.5).toFixed(2)))} disabled={zoom >= 12} title="Aproximar (Ctrl + rolagem)"><Ic n="zoom_mais" /></button>
      </div>
      <div
        className="tl-corpo"
        ref={corpoRef}
      >
        <div className="tl-conteudo" style={{ width: zoom > 1 ? `calc(150px + (100% - 150px) * ${zoom})` : undefined }}>
          <div className="tl-linha tl-linha-regua">
            <div className="tl-rotulo regua-rotulo">{tempoVideo(segAtual)}</div>
            <div className="regua" ref={reguaRef} onPointerDown={arrastarAgulha}>
              {cenas.map((c, i) => (
                <span key={c.id} className="cena-marca" style={{ left: `${(c.inicio / D) * 100}%`, width: `${(c.duracao / D) * 100}%` }}>
                  <b>{i + 1}</b> {c.nome}
                </span>
              ))}
              {marcadores.map((m) => (
                <span
                  key={`m${m.t}`}
                  className="marcador"
                  style={{ left: `${(m.t / D) * 100}%`, '--cor': m.cor || '#ffcf4a' }}
                  title={`${m.nome || 'Marcador'} · ${t1(m.t)} (clique: ir · botão direito: apagar)`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    irPara(m.t);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    removerMarcador(m);
                  }}
                />
              ))}
              {comentarios
                .filter((c) => c.t != null)
                .map((c) => (
                  <span
                    key={c.id}
                    className={`pino ${c.tipo} ${c.resolvido ? 'resolvido' : ''}`}
                    style={{ left: `${(c.t / D) * 100}%` }}
                    title={`${c.tipo === 'pedido' ? `Pedido${c.para ? ` para ${c.para}` : ''}` : 'Comentário'}: ${c.texto}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      setPino({ id: c.id, x: r.left, y: r.bottom });
                      irPara(c.t);
                    }}
                  >
                    {c.tipo === 'pedido' ? <Ic n="pedir" tam={10} /> : <Ic n="comentar" tam={10} />}
                  </span>
                ))}
              {Array.from({ length: Math.floor(D / passo) + 1 }).map((_, i) => (
                <span key={i} className="marca-t" style={{ left: `${((i * passo) / D) * 100}%` }}>
                  {Number.isInteger(i * passo) ? `${i * passo}s` : `${(i * passo).toFixed(1)}s`}
                </span>
              ))}
            </div>
          </div>

          {ORDEM_VISUAL.map((tid) => {
            const trilha = projeto.trilhas.find((t) => t.id === tid);
            if (!trilha) return null;
            // trilhas 3D só aparecem quando o vídeo usa 3D
            if (TRILHAS_3D.includes(tid) && !tem3d) return null;
            const clipes = projeto.clipes.filter((c) => c.trilha === tid);
            const { lane, total } = distribuir(clipes);
            const todosOcultos = clipes.length > 0 && clipes.every((c) => c.oculto);
            const tipoNovo = { formas: 'forma', personagens: 'emoji', texto: 'texto', legendas: 'legenda', efeitos: 'efeito', fundo: 'fundo', audio: 'audio', graficos: 'grafico', cena3d: 'cena3d', objetos3d: 'objeto3d', camera: 'camera' }[tid];
            return (
              <div className="tl-linha" key={tid} style={{ height: total * ALTURA_LANE + 6 }}>
                <div className="tl-rotulo">
                  <span className="ic" style={{ background: COR_TRILHA[tid] }}>
                    <Ic n={tid} tam={12} />
                  </span>
                  <span className="tl-nome">{trilha.nome}</span>
                  <span className="tl-acoes">
                    <button className={`mini ${travadas[tid]?.travada ? 'on-travada' : ''}`} title={travadas[tid]?.travada ? 'Destravar trilha' : 'Travar trilha (ninguém mexe, nem os agentes)'} onClick={() => estadoTrilha(tid, 'travada')}>
                      <Ic n={travadas[tid]?.travada ? 'travar' : 'destravar'} tam={13} />
                    </button>
                    {tid === 'audio' && (
                      <button className={`mini ${travadas[tid]?.muda ? 'off' : ''}`} title={travadas[tid]?.muda ? 'Ligar o som da trilha' : 'Silenciar a trilha'} onClick={() => estadoTrilha(tid, 'muda')}>
                        <Ic n={travadas[tid]?.muda ? 'mudo' : 'som'} tam={13} />
                      </button>
                    )}
                    <button className={`mini ${todosOcultos ? 'off' : ''}`} title={todosOcultos ? 'Mostrar trilha' : 'Ocultar trilha'} disabled={!clipes.length} onClick={() => alternarTrilha(tid, !todosOcultos)}>
                      <Ic n={todosOcultos ? 'ocultar' : 'ver'} tam={13} />
                    </button>
                    <button className="mini" title={`Adicionar em ${trilha.nome}`} onClick={() => adicionar(tipoNovo)}>
                      <Ic n="mais" tam={13} />
                    </button>
                  </span>
                </div>
                <div className={`faixa ${travadas[tid]?.travada ? 'travada' : ''} ${travadas[tid]?.muda ? 'muda' : ''}`} data-faixa={tid} onPointerDown={clicarFaixa} onContextMenu={(e) => abrirMenu(e, null)}>
                  {clipes.map((c) => {
                    const d = destaques[c.id];
                    const rm = removendo[c.id];
                    const sel = selecao.includes(c.id) || selecionado === c.id;
                    const p = c.props || {};
                    const tempos = [...new Set(Object.values(p.chaves || {}).flatMap((l) => (Array.isArray(l) ? l.map((k) => k.t) : [])))];
                    const fundoClipe =
                      c.tipo === 'fundo'
                        ? `linear-gradient(90deg, rgba(10,10,16,.35), rgba(10,10,16,.35)), linear-gradient(90deg, ${p.cor || '#222'}, ${p.cor2 || p.cor || '#222'})`
                        : COR_TRILHA[tid];
                    return (
                      <div
                        key={c.id}
                        data-clipe={c.id}
                        className={`clipe ${realce?.includes(c.id) ? 'realcado' : ''} ${d ? 'editando' : ''} ${rm ? 'removendo' : ''} ${nascendo[c.id] ? 'nascendo' : ''} ${sel ? 'selecionado' : ''} ${c.oculto ? 'oculto' : ''} ${c.grupo ? 'em-grupo' : ''} ${selecionado === c.id && selecao.length > 1 ? 'principal' : ''}`}
                        style={{
                          left: `${(c.inicio / D) * 100}%`,
                          width: `${(c.duracao / D) * 100}%`,
                          top: lane[c.id] * ALTURA_LANE + 3,
                          height: ALTURA_LANE - 4,
                          background: fundoClipe,
                          '--cor-agente': d?.cor || rm || 'transparent',
                        }}
                        title={`${c.id} · ${c.nome} · ${t1(c.inicio)}–${t1(c.inicio + c.duracao)} · por ${c.autor}`}
                        onPointerDown={(e) => iniciarArrasto(e, c)}
                        onPointerMove={cursorClipe}
                        onDoubleClick={() => irPara(c.inicio + Math.min(0.8, c.duracao / 2))}
                        onContextMenu={(e) => {
                          e.stopPropagation();
                          abrirMenu(e, c.id);
                        }}
                        onDragOver={(e) => e.dataTransfer.types.includes('application/x-transicao') && e.preventDefault()}
                        onDrop={(e) => {
                          const t = e.dataTransfer.getData('application/x-transicao');
                          if (!t) return;
                          e.preventDefault();
                          e.stopPropagation();
                          const r = e.currentTarget.getBoundingClientRect();
                          aplicarTransicao(c.id, t, e.clientX - r.left < r.width / 2 ? 'entrada' : 'saida');
                        }}
                      >
                        {p.transEntrada && <span className="trans-marca ini" title={`Entrada: ${p.transEntrada}`} style={{ width: `${Math.min(50, ((p.transDur ?? 0.5) / c.duracao) * 100)}%` }} />}
                        {p.transSaida && <span className="trans-marca fim" title={`Saída: ${p.transSaida}`} style={{ width: `${Math.min(50, ((p.transDur ?? 0.5) / c.duracao) * 100)}%` }} />}
                        {tempos.map((t) => (
                          <span key={t} className="chave-marca" style={{ left: `${(t / c.duracao) * 100}%` }} title={`keyframe em ${t1(c.inicio + t)}`} />
                        ))}
                        {c.tipo === 'audio' && p.arquivo && <OndaAudio arquivo={p.arquivo} corteInicio={p.corteInicio || 0} duracao={c.duracao} volume={p.mudo ? 0.05 : p.volume ?? 1} />}
                        {c.tipo === 'emoji' && (p.imagem ? <img className="mini-img" src={urlMidia(p.imagem)} alt="" /> : <span className="emoji-clip">{p.emoji}</span>)}
                        <span className="clipe-nome">
                          {c.nome}
                          {(c.tipo === 'texto' || c.tipo === 'legenda') && p.texto && <em> · {String(p.texto).replace(/\n/g, ' ')}</em>}
                        </span>
                        <span className="clipe-autor" style={{ background: agentes[c.autor]?.cor }} title={`por ${c.autor}`} />
                        {d && (
                          <span className="tag-agente" style={{ background: d.cor }}>
                            {d.nome}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {Object.entries(fantasmas)
                    .filter(([, g]) => g.trilha === tid)
                    .map(([nome, g]) => (
                      <div
                        key={`g-${nome}`}
                        className="clipe fantasma"
                        style={{ left: `${(g.inicio / D) * 100}%`, width: `${(g.duracao / D) * 100}%`, borderColor: g.cor, top: 3, height: ALTURA_LANE - 4 }}
                      >
                        <span className="clipe-nome">{g.nome}</span>
                      </div>
                    ))}
                </div>
              </div>
            );
          })}

          {laco && <div className="laco" style={{ left: laco.x, top: laco.y, width: laco.w, height: laco.h }} />}
          {pino &&
            (() => {
              const c = comentarios.find((x) => x.id === pino.id);
              if (!c) return null;
              const mudar = (patch) => salvarComentarios(comentarios.map((x) => (x.id === c.id ? { ...x, ...patch } : x)));
              return (
                <>
                  <div className="menu-fundo" onPointerDown={() => setPino(null)} />
                  <div className="menu-pop pino-pop" style={{ left: Math.min(pino.x, window.innerWidth - 300), top: pino.y + 4 }}>
                    <div className="menu-titulo">
                      {c.tipo === 'pedido' ? `Pedido${c.para ? ` para ${c.para}` : ''}` : 'Comentário'} · {t1(c.t)} · {c.autor}
                      {c.clipe ? ` · ${c.clipe}` : ''}
                    </div>
                    <p className="pino-texto">{c.texto}</p>
                    {c.resposta && <p className="pino-resposta">↳ {c.resposta}</p>}
                    <div className="pino-acoes">
                      <button className="botao" onClick={() => mudar({ resolvido: !c.resolvido })}>{c.resolvido ? 'Reabrir' : 'Resolver'}</button>
                      <button className="botao" onClick={() => (salvarComentarios(comentarios.filter((x) => x.id !== c.id)), setPino(null))}>Apagar</button>
                    </div>
                  </div>
                </>
              );
            })()}
          <div className="agulha-camada">
            <div className="agulha" style={{ left: `${(segAtual / D) * 100}%` }}>
              <div className="agulha-cabeca" onPointerDown={arrastarAgulha} title="Arraste para navegar" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
