// Coluna da esquerda: os assets do vídeo (o que existe e onde é usado) e a voz/áudio com a
// forma de onda e o progresso de reprodução.
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { KITS } from './kits.gerado.js';
import { CENARIOS_BASE, OBJETOS_BASE } from './Cena3D.jsx';
import { carregarPicos, tempoVideo, urlMidia } from './util.js';
import { Ic } from './Icone.jsx';

const EH_IMAGEM = /\.(png|jpe?g|webp|gif|svg)$/i;
const EH_AUDIO = /\.(mp3|wav|m4a|ogg|aac)$/i;
const EH_MODELO = /\.(glb|gltf)$/i;
const EH_VOZ = /voz|narra|locu|voice|fala|vo[-_ ]/i;
const semExt = (f) => f.replace(/\.[^.]+$/, '');

// ---------------------------------------------------------------- onda (SVG) com progresso
function Onda({ arquivo, de = 0, dur, progresso = null, altura = 36, cor = '#7bd88f' }) {
  const [dados, setDados] = useState(null);
  useEffect(() => {
    let vivo = true;
    carregarPicos(arquivo)
      .then((d) => vivo && setDados(d))
      .catch(() => vivo && setDados(false));
    return () => {
      vivo = false;
    };
  }, [arquivo]);
  const caminho = useMemo(() => {
    if (!dados) return '';
    const N = dados.picos.length;
    const fim = dur ? Math.min(dados.duracao, de + dur) : dados.duracao;
    const i0 = Math.floor((de / dados.duracao) * N);
    const i1 = Math.max(i0 + 1, Math.floor((fim / dados.duracao) * N));
    const barras = 120;
    let d = '';
    for (let b = 0; b < barras; b++) {
      const a = Math.floor(i0 + ((i1 - i0) * b) / barras);
      const z = Math.floor(i0 + ((i1 - i0) * (b + 1)) / barras);
      let m = 0;
      for (let i = a; i <= Math.min(z, N - 1); i++) m = Math.max(m, dados.picos[i]);
      const h = Math.max(4, m * 92);
      d += `M${b * 2 + 1} ${50 - h / 2}V${50 + h / 2}`;
    }
    return d;
  }, [dados, de, dur]);
  if (dados === false) return <div className="onda-voz-vazia">não deu para ler o áudio</div>;
  if (!dados) return <div className="onda-voz-vazia">lendo…</div>;
  const p = progresso == null ? null : Math.max(0, Math.min(1, progresso));
  return (
    <div className="onda-voz" style={{ height: altura }}>
      <svg viewBox="0 0 240 100" preserveAspectRatio="none">
        <path d={caminho} stroke={cor} strokeWidth="1.3" strokeLinecap="round" opacity="0.32" />
      </svg>
      {p != null && (
        <svg viewBox="0 0 240 100" preserveAspectRatio="none" style={{ clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` }}>
          <path d={caminho} stroke={cor} strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      )}
      {p != null && p > 0 && p < 1 && <i className="onda-voz-agulha" style={{ left: `${p * 100}%` }} />}
    </div>
  );
}

// ---------------------------------------------------------------- voz e áudio
function PainelVozBase({ projeto, tempo, tocando, irPara }) {
  const faixas = useMemo(() => {
    const aud = projeto.clipes.filter((c) => c.tipo === 'audio' && c.props?.arquivo);
    // a voz primeiro (pelo nome do clipe ou do arquivo), depois por ordem de entrada
    return aud
      .map((c) => ({ c, voz: EH_VOZ.test(`${c.nome} ${c.props.arquivo}`) }))
      .sort((a, b) => b.voz - a.voz || a.c.inicio - b.c.inicio);
  }, [projeto]);
  const [aberto, setAberto] = useState(true);
  if (!faixas.length)
    return (
      <div className="bloco voz vazia">
        <h3>Voz e áudio</h3>
        <p className="vazio">Sem áudio. Traga uma narração ou música (botão Áudio na timeline ou peça ao Claude).</p>
      </div>
    );
  const clicar = (e, c) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mover = (ev) => irPara(c.inicio + Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * c.duracao);
    mover(e);
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };
  const mostrar = aberto ? faixas : faixas.slice(0, 1);
  return (
    <div className="bloco voz">
      <h3>
        Voz e áudio <span className="cont">{faixas.length}</span>
        {faixas.length > 1 && (
          <button className="mini-link" onClick={() => setAberto((a) => !a)}>
            {aberto ? 'só a principal' : 'mostrar todos'}
          </button>
        )}
      </h3>
      {mostrar.map(({ c, voz }, i) => {
        const dentro = tempo >= c.inicio && tempo < c.inicio + c.duracao;
        const prog = (tempo - c.inicio) / c.duracao;
        const principal = i === 0;
        return (
          <div key={c.id} className={`faixa-voz ${principal ? 'principal' : ''} ${dentro && tocando ? 'tocando' : ''}`}>
            <div className="faixa-voz-topo">
              <span className="eq">
                <i />
                <i />
                <i />
              </span>
              <b title={c.props.arquivo}>{c.nome || semExt(c.props.arquivo)}</b>
              {voz && <span className="selo-voz">voz</span>}
              {c.props.mudo && <span className="selo-voz mudo">mudo</span>}
            </div>
            <div className="faixa-voz-onda" onPointerDown={(e) => clicar(e, c)} title="Clique ou arraste para ir a esse ponto">
              <Onda arquivo={c.props.arquivo} de={c.props.corteInicio || 0} dur={c.duracao} progresso={prog} altura={principal ? 46 : 26} cor={voz ? '#7bd88f' : '#9fd8ff'} />
            </div>
            <div className="faixa-voz-tempo">
              <span>{tempoVideo(Math.max(0, Math.min(c.duracao, tempo - c.inicio)))}</span>
              <span>
                {c.inicio > 0 ? `entra em ${c.inicio.toFixed(1)}s · ` : ''}
                {tempoVideo(c.duracao)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export const PainelVoz = memo(PainelVozBase);

// ---------------------------------------------------------------- assets
function usos(projeto) {
  const m = {};
  const add = (k, id) => (m[k] = m[k] || []).push(id);
  for (const c of projeto.clipes) {
    const p = c.props || {};
    if (p.imagem) add(`arq:${p.imagem}`, c.id);
    if (p.arquivo) add(`arq:${p.arquivo}`, c.id);
    if (c.tipo === 'emoji' && !p.imagem && p.emoji) add(`emoji:${p.emoji}`, c.id);
    if (c.tipo === 'objeto3d') {
      add(`obj:${p.objeto || 'caixa'}`, c.id);
      if (p.objeto === 'recorte' && !p.imagem && p.emoji) add(`emoji:${p.emoji}`, c.id);
    }
    if (c.tipo === 'cena3d') add(`cen:${p.cenario || 'estudio'}`, c.id);
    for (const f of [p.fonte, p.fonteTitulo]) if (f) add(`fonte:${f}`, c.id);
  }
  return m;
}

function Item({ chave, ids, destaques, novo, realcar, abrir, adicionar, arrastavel, children, titulo, className = '' }) {
  const agente = ids.map((id) => destaques[id]).find(Boolean);
  return (
    <div
      className={`asset ${className} ${ids.length ? 'usado' : ''} ${agente ? 'por-agente' : ''} ${novo ? 'novo' : ''}`}
      style={agente ? { '--cor': agente.cor } : undefined}
      title={`${titulo}\n${ids.length ? `usado em ${ids.length} clipe${ids.length > 1 ? 's' : ''} (clique para ir)` : 'não usado ainda (clique ou arraste para adicionar)'}`}
      onMouseEnter={() => realcar(ids.length ? ids : null)}
      onMouseLeave={() => realcar(null)}
      onClick={() => (ids.length ? abrir(ids) : adicionar())}
      draggable={arrastavel}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-asset', chave);
        e.dataTransfer.effectAllowed = 'copy';
      }}
    >
      {children}
      {ids.length > 0 && <span className="asset-n">{ids.length}</span>}
      {agente && <span className="asset-quem">{agente.nome}</span>}
    </div>
  );
}

function PainelAssetsBase({ projeto, midia, destaques, realcar, abrir, adicionarAsset, enviar }) {
  const u = useMemo(() => usos(projeto), [projeto]);
  const conhecidos = useRef(null);
  const [novos, setNovos] = useState({});
  useEffect(() => {
    if (conhecidos.current) {
      const chegaram = midia.filter((f) => !conhecidos.current.has(f));
      if (chegaram.length) {
        setNovos((n) => ({ ...n, ...Object.fromEntries(chegaram.map((f) => [f, true])) }));
        setTimeout(() => setNovos((n) => Object.fromEntries(Object.entries(n).filter(([f]) => !chegaram.includes(f)))), 2500);
      }
    }
    conhecidos.current = new Set(midia);
  }, [midia]);

  const kit = projeto.kit ? KITS[projeto.kit] : null;
  const imagens = midia.filter((f) => EH_IMAGEM.test(f));
  const sons = midia.filter((f) => EH_AUDIO.test(f));
  const modelos = midia.filter((f) => EH_MODELO.test(f));
  const emojis = Object.keys(u).filter((k) => k.startsWith('emoji:')).map((k) => k.slice(6));
  const nomeObj = (id) => kit?.objetos?.[id]?.nome || OBJETOS_BASE[id]?.nome || id.split(':').pop();
  const nomeCen = (id) => kit?.cenarios?.[id]?.nome || CENARIOS_BASE[id]?.nome || id.split(':').pop();
  const objetos = [...new Set([...Object.keys(kit?.objetos || {}), ...Object.keys(u).filter((k) => k.startsWith('obj:')).map((k) => k.slice(4))])].filter((id) => id !== 'modelo' && id !== 'recorte');
  const cenarios = [...new Set([...Object.keys(kit?.cenarios || {}), ...Object.keys(u).filter((k) => k.startsWith('cen:')).map((k) => k.slice(4))])];
  const fontes = [...new Set([...(kit?.fontes || []).map((f) => (typeof f === 'string' ? f : f.familia)), ...Object.keys(u).filter((k) => k.startsWith('fonte:')).map((k) => k.slice(6))])].filter(Boolean);
  const comum = { destaques, realcar, abrir };
  const ids = (k) => u[k] || [];
  const total = imagens.length + sons.length + modelos.length + emojis.length + objetos.length + cenarios.length + fontes.length;

  return (
    <div className="painel assets">
      <div className="assets-topo">
        <span className="assets-n">{total} itens</span>
        <button className="botao mini-botao" onClick={enviar} title="Trazer imagem, áudio ou modelo 3D do computador">
          <Ic n="enviar" tam={12} /> Enviar
        </button>
      </div>
      {total === 0 && <p className="vazio">Nada por aqui ainda. Imagens, sons, objetos 3D e fontes do vídeo aparecem nesta coluna.</p>}

      {(imagens.length > 0 || emojis.length > 0) && (
        <section>
          <h4>
            Personagens e imagens <span>{imagens.length + emojis.length}</span>
          </h4>
          <div className="assets-grade">
            {imagens.map((f) => (
              <Item key={f} chave={`img:${f}`} ids={ids(`arq:${f}`)} novo={novos[f]} titulo={f} arrastavel adicionar={() => adicionarAsset(`img:${f}`)} {...comum}>
                <img src={urlMidia(f)} alt="" loading="lazy" />
              </Item>
            ))}
            {emojis.map((e) => (
              <Item key={e} chave={`emoji:${e}`} ids={ids(`emoji:${e}`)} titulo={`emoji ${e}`} arrastavel adicionar={() => adicionarAsset(`emoji:${e}`)} {...comum}>
                <span className="asset-emoji">{e}</span>
              </Item>
            ))}
          </div>
        </section>
      )}

      {(objetos.length > 0 || modelos.length > 0) && (
        <section>
          <h4>
            Objetos 3D <span>{objetos.length + modelos.length}</span>
          </h4>
          <div className="assets-lista">
            {objetos.map((id) => (
              <Item key={id} chave={`obj:${id}`} ids={ids(`obj:${id}`)} titulo={nomeObj(id)} arrastavel adicionar={() => adicionarAsset(`obj:${id}`)} className="linha-asset" {...comum}>
                <span className="asset-ic"><Ic n="objetos3d" tam={13} /></span>
                <span className="asset-nome">{nomeObj(id)}</span>
                {kit?.objetos?.[id] && <span className="asset-tag">kit</span>}
              </Item>
            ))}
            {modelos.map((f) => (
              <Item key={f} chave={`glb:${f}`} ids={ids(`arq:${f}`)} novo={novos[f]} titulo={f} arrastavel adicionar={() => adicionarAsset(`glb:${f}`)} className="linha-asset" {...comum}>
                <span className="asset-ic"><Ic n="modelo" tam={13} /></span>
                <span className="asset-nome">{semExt(f)}</span>
                <span className="asset-tag">glb</span>
              </Item>
            ))}
          </div>
        </section>
      )}

      {cenarios.length > 0 && (
        <section>
          <h4>
            Cenários <span>{cenarios.length}</span>
          </h4>
          <div className="assets-lista">
            {cenarios.map((id) => (
              <Item key={id} chave={`cen:${id}`} ids={ids(`cen:${id}`)} titulo={nomeCen(id)} arrastavel adicionar={() => adicionarAsset(`cen:${id}`)} className="linha-asset" {...comum}>
                <span className="asset-ic"><Ic n="cena3d" tam={13} /></span>
                <span className="asset-nome">{nomeCen(id)}</span>
              </Item>
            ))}
          </div>
        </section>
      )}

      {sons.length > 0 && (
        <section>
          <h4>
            Sons <span>{sons.length}</span>
          </h4>
          <div className="assets-lista">
            {sons.map((f) => (
              <Item key={f} chave={`som:${f}`} ids={ids(`arq:${f}`)} novo={novos[f]} titulo={f} arrastavel adicionar={() => adicionarAsset(`som:${f}`)} className="linha-asset som" {...comum}>
                <span className="asset-ic"><Ic n="audio" tam={13} /></span>
                <span className="asset-nome">{semExt(f)}</span>
                <span className="asset-onda">
                  <Onda arquivo={f} altura={16} cor={EH_VOZ.test(f) ? '#7bd88f' : '#9fd8ff'} />
                </span>
              </Item>
            ))}
          </div>
        </section>
      )}

      {fontes.length > 0 && (
        <section>
          <h4>
            Fontes <span>{fontes.length}</span>
          </h4>
          <div className="assets-lista">
            {fontes.map((f) => (
              <Item key={f} chave={`fonte:${f}`} ids={ids(`fonte:${f}`)} titulo={`${f} (clique para ir aos clipes; arraste para a prévia para aplicar no texto selecionado)`} arrastavel adicionar={() => adicionarAsset(`fonte:${f}`)} className="linha-asset" {...comum}>
                <span className="asset-fonte" style={{ fontFamily: `'${f}', Inter, sans-serif` }}>
                  Aa
                </span>
                <span className="asset-nome">{f}</span>
              </Item>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
export const PainelAssets = memo(PainelAssetsBase);
