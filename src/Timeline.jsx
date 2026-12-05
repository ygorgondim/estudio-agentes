import React, { useEffect, useRef, useState } from 'react';
import { COR_TRILHA, ORDEM_VISUAL, TRILHAS_3D } from './esquema.js';
import { Ic } from './Icone.jsx';
import { arred, carregarPicos, distribuir, limitar, t1, tempoVideo, urlMidia } from './util.js';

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
}) {
  const D = projeto.duracao;
  const segAtual = frame / projeto.fps;
  const reguaRef = useRef(null);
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

  const clicarFaixa = (e) => {
    selecionar(null);
    arrastarAgulha(e);
  };

  // Arrastar / cortar clipes
  const iniciarArrasto = (e, c) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    interagiu();
    selecionar(c.id);
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const faixaR = el.parentElement.getBoundingClientRect();
    const modo = e.clientX - r.left < 7 ? 'ini' : r.right - e.clientX < 7 ? 'fim' : 'mover';
    const x0 = e.clientX;
    const { inicio: i0, duracao: d0 } = c;
    const pxSeg = faixaR.width / D;
    const pontos = [0, D, segAtual];
    for (const o of projeto.clipes) if (o.id !== c.id) pontos.push(o.inicio, o.inicio + o.duracao);
    const ima = (t) => {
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
      if (moveu && ultimo) editar(c.id, ultimo, { imediato: true });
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
        <span className="tl-barra-rot">Adicionar</span>
        <button onClick={() => adicionar('texto')}><Ic n="texto" /> Texto</button>
        <button onClick={() => adicionar('legenda')}><Ic n="legendas" /> Legenda</button>
        <button onClick={() => adicionar('emoji')}><Ic n="personagens" /> Personagem</button>
        <button onClick={() => adicionar('imagem')}><Ic n="imagem" /> Imagem</button>
        <button onClick={() => adicionar('forma')}><Ic n="formas" /> Forma</button>
        <button onClick={() => adicionar('fundo')}><Ic n="fundo" /> Fundo</button>
        <button onClick={() => adicionar('efeito')}><Ic n="efeitos" /> Efeito</button>
        <button onClick={() => adicionar('grafico')}><Ic n="graficos" /> Gráfico</button>
        <button onClick={() => adicionar('audio')}><Ic n="audio" /> Áudio</button>
        <span className="tl-barra-sep" />
        <button onClick={() => adicionar('cena3d')} title="Cenário 3D"><Ic n="cena3d" /> Cena 3D</button>
        <button onClick={() => adicionar('objeto3d')} title="Objeto 3D"><Ic n="objetos3d" /> Objeto</button>
        <button onClick={() => adicionar('camera')} title="Movimento de câmera 3D"><Ic n="camera" /> Câmera</button>
        <span className="tl-barra-esp" />
        <button onClick={desfazer} title="Desfazer (Ctrl+Z)"><Ic n="desfazer" /></button>
        <button onClick={refazer} title="Refazer (Ctrl+Shift+Z)"><Ic n="refazer" /></button>
      </div>
      <div className="tl-corpo">
        <div className="tl-conteudo">
          <div className="tl-linha tl-linha-regua">
            <div className="tl-rotulo regua-rotulo">{tempoVideo(segAtual)}</div>
            <div className="regua" ref={reguaRef} onPointerDown={arrastarAgulha}>
              {cenas.map((c, i) => (
                <span key={c.id} className="cena-marca" style={{ left: `${(c.inicio / D) * 100}%`, width: `${(c.duracao / D) * 100}%` }}>
                  <b>{i + 1}</b> {c.nome}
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
                    <button className={`mini ${todosOcultos ? 'off' : ''}`} title={todosOcultos ? 'Mostrar trilha' : 'Ocultar trilha'} disabled={!clipes.length} onClick={() => alternarTrilha(tid, !todosOcultos)}>
                      <Ic n={todosOcultos ? 'ocultar' : 'ver'} tam={13} />
                    </button>
                    <button className="mini" title={`Adicionar em ${trilha.nome}`} onClick={() => adicionar(tipoNovo)}>
                      <Ic n="mais" tam={13} />
                    </button>
                  </span>
                </div>
                <div className="faixa" data-faixa={tid} onPointerDown={clicarFaixa}>
                  {clipes.map((c) => {
                    const d = destaques[c.id];
                    const rm = removendo[c.id];
                    const sel = selecionado === c.id;
                    const p = c.props || {};
                    const fundoClipe =
                      c.tipo === 'fundo'
                        ? `linear-gradient(90deg, rgba(10,10,16,.35), rgba(10,10,16,.35)), linear-gradient(90deg, ${p.cor || '#222'}, ${p.cor2 || p.cor || '#222'})`
                        : COR_TRILHA[tid];
                    return (
                      <div
                        key={c.id}
                        data-clipe={c.id}
                        className={`clipe ${realce?.includes(c.id) ? 'realcado' : ''} ${d ? 'editando' : ''} ${rm ? 'removendo' : ''} ${nascendo[c.id] ? 'nascendo' : ''} ${sel ? 'selecionado' : ''} ${c.oculto ? 'oculto' : ''}`}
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
                      >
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
