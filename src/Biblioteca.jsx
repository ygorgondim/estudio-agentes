// Tela inicial: todos os vídeos, com miniatura, e ações de criar, duplicar e apagar.
import React, { useEffect, useState } from 'react';
import { Thumbnail } from '@remotion/player';
import { Video } from './Video.jsx';
import { Ic } from './Icone.jsx';
import { baseMidia, haQuanto, lerPref, salvarPref, urlExport } from './util.js';

async function post(rota, corpo) {
  const r = await (await fetch(rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).json();
  if (!r.ok) throw new Error(r.erro);
  return r;
}

function Miniatura({ v }) {
  const p = v.projeto;
  if (!p?.clipes?.length) return <div className="mini-vazia">vídeo vazio</div>;
  const total = Math.max(1, Math.round(p.duracao * p.fps));
  return (
    <Thumbnail
      component={Video}
      inputProps={{ projeto: p, midiaBase: baseMidia(v.slug), semAudio: true, miniatura: true }}
      compositionWidth={p.largura}
      compositionHeight={p.altura}
      durationInFrames={total}
      fps={p.fps}
      frameToDisplay={Math.min(total - 1, Math.round(p.fps * Math.min(2.5, p.duracao * 0.3)))}
      style={p.largura / p.altura < 16 / 9 - 0.01 ? { height: '100%', width: 'auto', aspectRatio: `${p.largura} / ${p.altura}` } : { width: '100%', height: '100%' }}
    />
  );
}

function Cartao({ v, ativo, exportando, abrir, avisar, pedirApagar }) {
  const trabalhando = v.agentes.filter((a) => a.status !== 'concluido');
  const ultimo = v.exportacoes[v.exportacoes.length - 1];

  const duplicar = async (e) => {
    e.stopPropagation();
    try {
      await post('/api/videos/duplicar', { video: v.slug });
      avisar(`"${v.titulo}" duplicado.`);
    } catch (err) {
      avisar(err.message);
    }
  };
  const apagar = (e) => {
    e.stopPropagation();
    pedirApagar(v);
  };

  return (
    <div className={`cartao ${ativo ? 'ativo' : ''}`} onClick={() => abrir(v.slug)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && abrir(v.slug)}>
      <div className="cartao-mini">
        <Miniatura v={v} />
        <span className="cartao-dur">{v.duracao}s</span>
        {ativo && <span className="cartao-selo"><Ic n="robo" tam={12} /> agentes aqui</span>}
        {exportando && <span className="cartao-selo exp">exportando…</span>}
      </div>
      <div className="cartao-info">
        <div className="cartao-titulo" title={v.titulo}>
          {v.titulo}
        </div>
        <div className="cartao-meta">
          {v.formato && v.formato !== '16:9' ? `${v.formato} · ` : ''}
          {v.kit ? `kit ${v.kit} · ` : ''}
          {v.clipes} clipes · editado {haQuanto(v.atualizado)}
        </div>
        <div className="cartao-rodape">
          <div className="cartao-agentes">
            {v.agentes.slice(0, 6).map((a) => (
              <span key={a.nome} className={`bolinha ${a.status === 'concluido' ? 'apagada' : ''}`} style={{ background: a.cor }} title={`${a.nome}${a.status === 'concluido' ? ' (terminou)' : ''}`}>
                {a.nome[0]}
              </span>
            ))}
            {trabalhando.length > 0 && <span className="trabalhando"><i className="ponto-vivo" /> {trabalhando.length} trabalhando</span>}
          </div>
          <div className="cartao-acoes">
            {ultimo && (
              <a className="mini-botao" href={`${urlExport(ultimo, v.slug)}?baixar`} download={ultimo} onClick={(e) => e.stopPropagation()} title={`Baixar ${ultimo}`}>
                <Ic n="baixar" tam={12} /> MP4{v.exportacoes.length > 1 ? ` (${v.exportacoes.length})` : ''}
              </a>
            )}
            <button className="mini-botao" onClick={duplicar} title="Duplicar">
              <Ic n="duplicar" tam={13} />
            </button>
            <button className="mini-botao" onClick={apagar} title="Apagar (vai para a lixeira)">
              <Ic n="apagar" tam={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const FORMATOS = [
  ['16:9', 'Horizontal 16:9', 'YouTube, apresentações'],
  ['9:16', 'Vertical 9:16', 'Reels, TikTok, Shorts'],
  ['1:1', 'Quadrado 1:1', 'feed'],
  ['4:5', 'Retrato 4:5', 'feed'],
];

function NovoVideo({ fechar, abrir, avisar }) {
  const [titulo, setTitulo] = useState('');
  const [duracao, setDuracao] = useState(15);
  const [formato, setFormato] = useState('16:9');
  const [kit, setKit] = useState('');
  const [kits, setKits] = useState([]);
  useEffect(() => {
    fetch('/api/kits')
      .then((r) => r.json())
      .then((r) => setKits((r.kits || []).filter((k) => !k.erro)))
      .catch(() => {});
  }, []);
  const escolherKit = (id) => {
    setKit(id);
    const k = kits.find((x) => x.id === id);
    if (k?.formato) setFormato(k.formato);
  };
  const criar = async (e) => {
    e.preventDefault();
    try {
      const r = await post('/api/videos/criar', { titulo: titulo.trim() || 'Sem título', duracao: Number(duracao) || 15, formato, kit: kit || undefined });
      fechar();
      abrir(r.video);
    } catch (err) {
      avisar(err.message);
    }
  };
  return (
    <div className="modal-fundo" onPointerDown={(e) => e.target === e.currentTarget && fechar()}>
      <form className="modal" onSubmit={criar}>
        <h2>Novo vídeo</h2>
        <p className="modal-sub">Começa vazio, para editar à mão. Para os agentes criarem, peça ao Claude (veja abaixo).</p>
        <label className="campo-novo">
          Título
          <input autoFocus value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Promoção de sexta" />
        </label>
        <label className="campo-novo">
          Duração (segundos)
          <input type="number" min={1} max={600} value={duracao} onChange={(e) => setDuracao(e.target.value)} />
        </label>
        <div className="campo-novo">
          Formato
          <div className="formatos">
            {FORMATOS.map(([id, nome, uso]) => {
              const [a, b] = id.split(':').map(Number);
              return (
                <button type="button" key={id} className={`formato ${formato === id ? 'on' : ''}`} onClick={() => setFormato(id)} title={uso}>
                  <i style={{ aspectRatio: `${a} / ${b}`, [a >= b ? 'width' : 'height']: 34 }} />
                  <span>{nome}</span>
                </button>
              );
            })}
          </div>
        </div>
        {kits.length > 0 && (
          <label className="campo-novo">
            Kit da série
            <select value={kit} onChange={(e) => escolherKit(e.target.value)}>
              <option value="">nenhum</option>
              {kits.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nome}
                </option>
              ))}
            </select>
            {kit && <small className="kit-desc">{kits.find((k) => k.id === kit)?.descricao}</small>}
          </label>
        )}
        <div className="modal-acoes">
          <button type="button" className="botao" onClick={fechar}>
            Cancelar
          </button>
          <button type="submit" className="botao primario">
            Criar e abrir
          </button>
        </div>
      </form>
    </div>
  );
}

export default function Biblioteca({ dados, conectado, abrir }) {
  const [novo, setNovo] = useState(false);
  const [apagando, setApagando] = useState(null);
  const confirmarApagar = async () => {
    const v = apagando;
    setApagando(null);
    try {
      await post('/api/videos/apagar', { video: v.slug });
      avisar(`"${v.titulo}" foi para a lixeira.`);
    } catch (err) {
      avisar(err.message);
    }
  };
  const [toast, setToast] = useState(null);
  const [busca, setBusca] = useState('');
  const [seguir, setSeguir] = useState(() => lerPref('abrirNovos', true));
  useEffect(() => salvarPref('abrirNovos', seguir), [seguir]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  const avisar = (msg) => setToast({ msg, ts: Date.now() });

  const videos = (dados?.videos || []).filter((v) => !busca || v.titulo.toLowerCase().includes(busca.toLowerCase()));
  const exp = dados?.exportacao;
  const expAndando = exp && ['preparando', 'empacotando', 'renderizando'].includes(exp.estado);

  return (
    <div className="app biblioteca">
      <header className="topo">
        <div className="marca">
          <Ic n="claquete" tam={17} className="logo" /> estúdio<span className="ponto">·</span>agentes
        </div>
        <div className="titulo-projeto">
          <b>Seus vídeos</b>
          <span>{dados ? `${dados.videos.length} vídeo${dados.videos.length === 1 ? '' : 's'}` : 'carregando…'}</span>
        </div>
        <div className="topo-dir">
          <input className="busca" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <label className="alternar" title="Quando o Claude criar um vídeo ou passar a trabalhar em outro, ele abre sozinho para você assistir">
            <input type="checkbox" checked={seguir} onChange={(e) => setSeguir(e.target.checked)} /> Abrir vídeos novos dos agentes
          </label>
          <span className={`ao-vivo ${conectado ? 'on' : ''}`}><i className="ponto-vivo" /> {conectado ? 'ao vivo' : 'desconectado'}</span>
          <button className="botao primario" onClick={() => setNovo(true)}>
            <Ic n="mais" tam={15} /> Novo vídeo
          </button>
        </div>
      </header>

      <main className="lib-corpo">
        {dados && dados.videos.length === 0 && (
          <div className="lib-vazia">
            <div className="lib-vazia-icone"><Ic n="claquete" tam={44} /></div>
            <h2>Nenhum vídeo ainda</h2>
            <p>Crie um vazio com “Novo vídeo” ou peça ao Claude para montar um com a equipe de agentes.</p>
          </div>
        )}
        <div className="grade">
          {videos.map((v) => (
            <Cartao key={v.slug} v={v} ativo={dados.ativo === v.slug} exportando={expAndando && exp.video === v.slug} abrir={abrir} avisar={avisar} pedirApagar={setApagando} />
          ))}
        </div>

        <section className="lib-dica">
          <h3>Como pedir um vídeo ao Claude</h3>
          <p>
            No Claude Code, digite <code>/video</code> seguido do que você quer. Por exemplo: <code>/video um anúncio de 15s para uma padaria, com legendas</code>. O
            vídeo aparece aqui e abre sozinho para você ver os agentes trabalhando.
          </p>
          <p>
            Para mexer num vídeo que já existe, abra-o aqui e peça: <code>/video no vídeo que está aberto, troque a cor do título</code>.
          </p>
          {dados?.pasta && (
            <p className="lib-pasta">
              Pasta dos vídeos: <code>{dados.pasta}</code>
            </p>
          )}
        </section>
      </main>

      {apagando && (
        <div className="modal-fundo" onPointerDown={(e) => e.target === e.currentTarget && setApagando(null)}>
          <div className="modal">
            <h2>Apagar “{apagando.titulo}”?</h2>
            <p className="modal-sub">
              O vídeo vai para a lixeira (<code>videos/.lixeira</code>), com a mídia e os MP4s. Dá para recuperar movendo a pasta de volta para <code>videos/</code>.
            </p>
            <div className="modal-acoes">
              <button className="botao" autoFocus onClick={() => setApagando(null)}>
                Cancelar
              </button>
              <button className="botao perigo" onClick={confirmarApagar}>
                Apagar
              </button>
            </div>
          </div>
        </div>
      )}
      {novo && <NovoVideo fechar={() => setNovo(false)} abrir={abrir} avisar={avisar} />}
      {toast && (
        <div className="toast" key={toast.ts}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
