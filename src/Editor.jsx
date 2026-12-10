import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player } from '@remotion/player';
import { Video } from './Video.jsx';
import Timeline from './Timeline.jsx';
import Inspetor from './Inspetor.jsx';
import Selecao from './Selecao.jsx';
import { Atividade, PainelAgentes, Registro } from './Paineis.jsx';
import PainelCodigo from './Codigo.jsx';
import { Ic } from './Icone.jsx';
import { PainelAssets, PainelVoz } from './Assets.jsx';
import { Prancheta } from './Prancheta.jsx';
import { Thumbnail } from '@remotion/player';
import { estiloDe } from './Inspetor.jsx';
import { ARRASTAVEL, EXT_AUDIO, EXT_IMAGEM, EXT_MODELO, NOME_TIPO, NOVOS } from './esquema.js';

const FORMATOS = { '16:9': 'horizontal', '9:16': 'vertical', '1:1': 'quadrado', '4:5': 'retrato' };
import { HUMANO, acao, arred, baseMidia, carregarPicos, enviarArquivo, escolherArquivo, esperar, lerPref, limitar, salvarPref, t1, tempoVideo, urlExport, usarVideo } from './util.js';

const jitter = () => (Math.random() - 0.5) * 10;
const EDITA = ['adicionar', 'alterar', 'remover'];

function diffs(antes, depois) {
  const out = [];
  if (!antes) return out;
  for (const k of ['inicio', 'duracao', 'nome', 'oculto', 'grupo']) if (JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) out.push({ campo: k, antes: antes[k], depois: depois[k] });
  const chaves = new Set([...Object.keys(antes.props || {}), ...Object.keys(depois.props || {})]);
  for (const k of chaves) if (JSON.stringify(antes.props?.[k]) !== JSON.stringify(depois.props?.[k])) out.push({ campo: k, antes: antes.props?.[k], depois: depois.props?.[k] });
  return out;
}

function descrever(ev) {
  const c = ev.clipe;
  switch (ev.acao) {
    case 'entrar':
      return `entrou no projeto${ev.papel ? ` como ${ev.papel}` : ''}`;
    case 'pensar':
      return ev.mensagem;
    case 'desenhar':
      return ev.pronto ? `terminou o desenho${ev.nome ? ` de ${ev.nome}` : ''}` : `começou a desenhar ${ev.desenho === 'cenario' ? 'o cenário' : ev.desenho === 'personagem' ? 'o personagem' : ev.desenho === 'svg' ? 'a imagem' : 'o objeto'} ${ev.nome}`;
    case 'plano':
      return `montou um plano com ${ev.plano?.length} tarefas`;
    case 'feito':
      return `concluiu: ${ev.plano?.[ev.n - 1]?.texto || `tarefa ${ev.n}`}`;
    case 'avisar':
      return `para ${ev.para}: ${ev.mensagem}`;
    case 'olhar':
      return ev.id ? `examinando ${ev.id}` : `examinando ${t1(ev.tempo || 0)}`;
    case 'criar':
    case 'novo':
      return `criou o vídeo "${ev.titulo ?? ev.projeto?.titulo ?? ''}" (${ev.duracao ?? ev.projeto?.duracao ?? '?'}s)`;
    case 'meta':
      return `ajustou o vídeo: "${ev.titulo ?? ev.projeto?.titulo ?? ''}", ${ev.duracao ?? ev.projeto?.duracao ?? '?'}s${ev.formato ? ` · ${ev.formato}` : ''}${ev.kit ? ` · kit ${ev.kit}` : ''}`;
    case 'legendar':
      return `legendou a narração: ${ev.n} legendas (${t1(ev.de || 0)}–${t1(ev.ate || 0)})`;
    case 'adicionar':
      return `adicionou ${NOME_TIPO[c.tipo]} "${c.nome}" em ${c.trilha} · ${t1(c.inicio)}–${t1(c.inicio + c.duracao)}`;
    case 'alterar': {
      const d = diffs(ev.antes, c).map((x) => x.campo);
      return `alterou "${c.nome}" (${c.id}): ${d.join(', ') || 'sem mudanças'}`;
    }
    case 'remover':
      return `removeu "${c?.nome}" (${ev.id})`;
    case 'midia':
      return `trouxe a mídia ${ev.arquivo}`;
    case 'desfazer':
      return 'desfez a última mudança';
    case 'refazer':
      return 'refez a mudança';
    case 'sair':
      return `terminou${ev.mensagem ? `: ${ev.mensagem}` : ''}`;
    default:
      return ev.acao;
  }
}

const ROTULO_EXPORT = { preparando: 'Preparando', empacotando: 'Preparando a composição', renderizando: 'Renderizando', pronto: 'Pronto!', erro: 'Erro na exportação' };

export default function Editor({ video, voltar, ativo }) {
  usarVideo(video);
  // ---------- estado ----------
  const [projeto, _setProjeto] = useState(null);
  const projetoRef = useRef(null);
  const setProjeto = useCallback((fn) => {
    const novo = typeof fn === 'function' ? fn(projetoRef.current) : fn;
    projetoRef.current = novo;
    _setProjeto(novo);
  }, []);
  const [agentes, setAgentes] = useState({});
  const agentesRef = useRef({});
  const [atividade, setAtividade] = useState({});
  const [log, setLog] = useState([]);
  const [cursores, _setCursores] = useState({});
  const cursoresRef = useRef({});
  const [fantasmas, setFantasmas] = useState({});
  const [destaques, setDestaques] = useState({});
  const [removendo, setRemovendo] = useState({});
  const [nascendo, setNascendo] = useState({});
  const [foco, setFoco] = useState(null);
  const [mudancas, setMudancas] = useState({});
  const [planos, setPlanos] = useState({});
  const [recadosVis, setRecadosVis] = useState({});
  const [linhasRecado, setLinhasRecado] = useState([]);
  const [pranchetas, setPranchetas] = useState({});
  const [menuAgentes, setMenuAgentes] = useState(false);
  const [menuProps, setMenuProps] = useState(false);
  const [selecao, _setSelecao] = useState([]); // todos os selecionados (o "selecionado" é o principal)
  const selecaoRef = useRef([]);
  const [menuCtx, setMenuCtx] = useState(null); // menu do botão direito {x, y, id}
  const [pedido, setPedido] = useState(null); // diálogo "pedir ao agente" {clipe, para, texto}
  const [versoes, setVersoes] = useState(null); // painel de versões
  const [estilos, setEstilos] = useState([]);
  const [taxa, setTaxa] = useState(1); // J/K/L
  const [registroMin, setRegistroMin] = useState(() => lerPref('registroMin', false));
  useEffect(() => salvarPref('registroMin', registroMin), [registroMin]);
  const svgDesenho = useRef({}); // agente → SVG mais recente que chegou antes da prancheta abrir // agente → o que está desenhando (objeto/cenário do kit)
  const [conectado, setConectado] = useState(false);
  const [seguir, setSeguir] = useState(() => lerPref('seguir', true));
  const seguirRef = useRef(seguir);
  const [frame, setFrame] = useState(0);
  const [tocando, setTocando] = useState(false);
  const [selecionado, _setSelecionado] = useState(null);
  const selecionadoRef = useRef(null);
  const [midia, setMidia] = useState([]);
  const [aba, setAba] = useState('registro');
  const [abaEsq, setAbaEsq] = useState(() => lerPref('abaEsq', 'agentes'));
  const [mostrarCodigo, setMostrarCodigo] = useState(() => lerPref('codigo', true));
  const [realce, setRealce] = useState(null); // clipes que usam o asset sob o mouse
  useEffect(() => salvarPref('abaEsq', abaEsq), [abaEsq]);
  useEffect(() => salvarPref('codigo', mostrarCodigo), [mostrarCodigo]);
  const fecharCodigo = useCallback(() => setMostrarCodigo(false), []);
  const [replay, setReplay] = useState({ ativo: false, vel: 1, pos: 0, total: 0 });
  const [vistos, setVistos] = useState(null); // agentes já vistos no replay
  const [exportacao, setExportacao] = useState({ estado: 'parado' });
  const [painelExport, setPainelExport] = useState(false);
  const [toast, setToast] = useState(null);
  const [tituloEd, setTituloEd] = useState(null);
  const [erroCarga, setErroCarga] = useState(null);
  const propsVideo = useMemo(() => ({ projeto, midiaBase: baseMidia(video) }), [projeto, video]);
  const [kits, setKits] = useState([]);
  useEffect(() => {
    fetch('/api/kits')
      .then((r) => r.json())
      .then((r) => setKits((r.kits || []).filter((k) => !k.erro)))
      .catch(() => {});
  }, []);

  const playerRef = useRef(null);
  const telaRef = useRef(null);
  const filas = useRef({});
  const geracao = useRef(0);
  const ultimoSnapshot = useRef(null);
  const timerReconc = useRef(null);
  const arrastandoRef = useRef(null);
  const ultimaInteracao = useRef(0);
  const ultimaEdicaoLocal = useRef(0);
  const pendentes = useRef({});
  const timersEnvio = useRef({});
  const modoReplay = useRef(null); // velocidade do replay ou null
  const replayTimers = useRef([]);

  useEffect(() => {
    seguirRef.current = seguir;
    salvarPref('seguir', seguir);
  }, [seguir]);
  // grupos: selecionar um clipe do grupo seleciona o grupo todo
  const comGrupo = (ids) => {
    const cl = projetoRef.current?.clipes || [];
    const gs = new Set(cl.filter((c) => ids.includes(c.id) && c.grupo).map((c) => c.grupo));
    return [...new Set([...ids, ...cl.filter((c) => c.grupo && gs.has(c.grupo)).map((c) => c.id)])];
  };
  const definirSelecao = useCallback((lista, principal) => {
    selecaoRef.current = lista;
    _setSelecao(lista);
    const p = principal !== undefined ? principal : lista[lista.length - 1] ?? null;
    selecionadoRef.current = p;
    _setSelecionado(p);
  }, []);
  // somar: Shift/Ctrl (liga/desliga); manter: clicou num que já está na seleção (para arrastar todos)
  const setSelecionado = useCallback((id, { somar = false, manter = false } = {}) => {
    if (id == null) return definirSelecao([], null);
    const atual = selecaoRef.current;
    if (manter && atual.includes(id)) return definirSelecao(atual, id);
    if (somar) {
      if (atual.includes(id)) {
        const tirar = comGrupo([id]);
        const resto = atual.filter((x) => !tirar.includes(x));
        return definirSelecao(resto);
      }
      return definirSelecao([...new Set([...atual, ...comGrupo([id])])], id);
    }
    definirSelecao(comGrupo([id]), id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definirSelecao]);
  const selecionarLista = useCallback((ids, somar = false) => definirSelecao(comGrupo(somar ? [...new Set([...selecaoRef.current, ...ids])] : ids)), [definirSelecao]);
  const clipesSel = () => {
    const p = projetoRef.current;
    return p ? selecaoRef.current.map((id) => p.clipes.find((c) => c.id === id)).filter(Boolean) : [];
  };
  const trilhaTravada = (tid) => !!projetoRef.current?.trilhasEstado?.[tid]?.travada;
  const interagiu = useCallback(() => {
    ultimaInteracao.current = Date.now();
  }, []);
  const avisar = useCallback((msg) => {
    setToast({ msg, ts: Date.now() });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const setCursor = useCallback((nome, patch) => {
    cursoresRef.current = { ...cursoresRef.current, [nome]: { ...(cursoresRef.current[nome] || {}), ...patch } };
    _setCursores(cursoresRef.current);
  }, []);

  const addLog = useCallback((ev) => {
    setLog((l) => (l.some((x) => x.seq === ev.seq) ? l : [...l.slice(-499), { seq: ev.seq, ts: ev.ts, agente: ev.agente, acao: ev.acao, texto: descrever(ev) }]));
  }, []);

  // ---------- edição manual ----------
  const aplicarMudanca = (c, m) => {
    const n = { ...c };
    for (const k of ['inicio', 'duracao', 'nome', 'oculto']) if (m[k] !== undefined) n[k] = m[k];
    if (m.props) {
      const p = { ...c.props, ...m.props };
      for (const k of Object.keys(p)) if (p[k] === null) delete p[k];
      n.props = p;
    }
    return n;
  };
  const editarLocal = useCallback(
    (id, m) => {
      ultimaEdicaoLocal.current = Date.now();
      setProjeto((p) => ({ ...p, clipes: p.clipes.map((c) => (c.id === id ? aplicarMudanca(c, m) : c)) }));
    },
    [setProjeto],
  );
  const recarregarEstado = useCallback(async () => {
    const est = await (await fetch(`/api/estado?video=${encodeURIComponent(video)}`)).json();
    if (!est.ok) throw new Error(est.erro);
    setProjeto(est.projeto);
    ultimoSnapshot.current = est.projeto;
    agentesRef.current = est.agentes;
    setAgentes(est.agentes);
    setLog(est.historico.map((ev) => ({ seq: ev.seq, ts: ev.ts, agente: ev.agente, acao: ev.acao, texto: descrever(ev) })));
    setPlanos(Object.fromEntries(Object.values(est.agentes).map((a) => [a.nome, a.plano || []])));
    setMidia(est.midia);
    if (est.exportacao) setExportacao(est.exportacao);
    return est;
  }, [setProjeto]);
  const enviarPendente = useCallback(
    async (id) => {
      const m = pendentes.current[id];
      delete pendentes.current[id];
      if (!m) return;
      try {
        await acao({ acao: 'alterar', id, ...m });
      } catch (e) {
        avisar(e.message);
        recarregarEstado();
      }
    },
    [avisar, recarregarEstado],
  );
  const editar = useCallback(
    (id, m, { imediato = false } = {}) => {
      editarLocal(id, m);
      const a = pendentes.current[id] || {};
      const junto = { ...a, ...m };
      if (a.props || m.props) junto.props = { ...(a.props || {}), ...(m.props || {}) };
      pendentes.current[id] = junto;
      clearTimeout(timersEnvio.current[id]);
      timersEnvio.current[id] = setTimeout(() => enviarPendente(id), imediato ? 0 : 350);
    },
    [editarLocal, enviarPendente],
  );
  // inspetor com vários selecionados: props valem para todos do mesmo tipo
  const editarSel = useCallback(
    (id, m, op) => {
      const p = projetoRef.current;
      const base = p.clipes.find((c) => c.id === id);
      const outros = m.props && selecaoRef.current.length > 1 ? selecaoRef.current.filter((x) => x !== id).map((x) => p.clipes.find((c) => c.id === x)).filter((c) => c && c.tipo === base?.tipo) : [];
      editar(id, m, op);
      for (const c of outros) editar(c.id, { props: m.props }, op);
    },
    [editar],
  );
  const enviarMidia = useCallback(
    async (arquivo) => {
      try {
        avisar(`Enviando ${arquivo.name}…`);
        const r = await enviarArquivo(arquivo);
        setMidia((m) => [...new Set([...m, r.arquivo])]);
        avisar(`${arquivo.name} enviado.`);
        return r.arquivo;
      } catch (e) {
        avisar(e.message);
        return null;
      }
    },
    [avisar],
  );

  // ---------- posições na tela ----------
  const posFaixa = (trilha, t) => {
    const el = document.querySelector(`[data-faixa="${trilha}"]`);
    const D = projetoRef.current?.duracao || 20;
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight - 100 };
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    return { x: r.left + (Math.min(t, D) / D) * r.width, y: r.top + 14 };
  };
  const posClipe = (id, trilha, inicio) => {
    const el = document.querySelector(`.timeline [data-clipe="${id}"]`);
    if (!el) return posFaixa(trilha, inicio || 0);
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    return { x: r.left + Math.min(r.width / 2, 46), y: r.top + r.height / 2 };
  };
  const posPreview = (clipe) => {
    const tela = telaRef.current;
    if (!tela) return null;
    const r = tela.getBoundingClientRect();
    if (clipe) {
      const el = tela.querySelector(`[data-clipe="${clipe.id}"]`);
      if (el && clipe.tipo !== 'fundo' && clipe.tipo !== 'efeito') {
        const e = el.getBoundingClientRect();
        return { x: e.left + e.width / 2, y: e.top + e.height / 2 };
      }
    }
    const p = clipe?.props || {};
    const semPos = !clipe || clipe.tipo === 'fundo' || clipe.tipo === 'efeito';
    return { x: r.left + ((semPos ? 50 : p.x ?? 50) / 100) * r.width, y: r.top + ((semPos ? 50 : p.y ?? 50) / 100) * r.height };
  };
  const posAgente = (nome) => {
    const el = document.querySelector(`[data-agente="${CSS.escape(nome)}"]`);
    if (!el) return { x: 140, y: 140 };
    const r = el.getBoundingClientRect();
    return { x: r.right - 24, y: r.top + 20 };
  };

  const mover = async (nome, alvo, vel = 1, extra = {}) => {
    if (!alvo) return;
    const x = alvo.x + jitter();
    const y = alvo.y + jitter();
    if (!cursoresRef.current[nome]?.visivel) {
      const ini = posAgente(nome);
      setCursor(nome, { x: ini.x, y: ini.y, dur: 0, visivel: true });
      await esperar(40);
    }
    const de = cursoresRef.current[nome];
    const dur = Math.round(Math.min(950, Math.max(280, Math.hypot(x - de.x, y - de.y) * 0.75)) * vel);
    setCursor(nome, { x, y, dur, ...extra });
    await esperar(dur + 50);
  };
  const clicar = async (nome, vel = 1) => {
    setCursor(nome, { clique: Date.now() });
    await esperar(220 * vel);
  };

  const irPara = useCallback((seg) => {
    const p = projetoRef.current;
    if (!p || !playerRef.current) return;
    const f = Math.max(0, Math.min(Math.round(seg * p.fps), Math.round(p.duracao * p.fps) - 1));
    playerRef.current.pause();
    playerRef.current.seekTo(f);
    setFrame(f);
  }, []);
  const seguirClipe = (c) => {
    if (!seguirRef.current || !c || arrastandoRef.current) return;
    if (!modoReplay.current && Date.now() - ultimaInteracao.current < 4000) return;
    irPara(c.inicio + Math.min(1.0, c.duracao / 2));
  };

  const destacar = (id, agente) => {
    const cor = agentesRef.current[agente]?.cor || '#fff';
    const marca = Date.now() + Math.random();
    setDestaques((d) => ({ ...d, [id]: { cor, nome: agente, marca } }));
    setTimeout(() => setDestaques((d) => (d[id]?.marca === marca ? (({ [id]: _, ...r }) => r)(d) : d)), 2400);
  };
  const status = (nome, estado, texto) => setAtividade((a) => ({ ...a, [nome]: { estado, texto: texto ?? a[nome]?.texto } }));

  // ---------- aplicar ação no estado mostrado ----------
  const aplicar = (ev) => {
    if (ev._gen !== undefined && ev._gen !== geracao.current) return;
    switch (ev.acao) {
      case 'adicionar':
      case 'alterar':
        setProjeto((p) => {
          const existe = p.clipes.some((c) => c.id === ev.clipe.id);
          return { ...p, clipes: existe ? p.clipes.map((c) => (c.id === ev.clipe.id ? ev.clipe : c)) : [...p.clipes, ev.clipe] };
        });
        break;
      case 'remover':
        setProjeto((p) => ({ ...p, clipes: p.clipes.filter((c) => c.id !== ev.id) }));
        if (selecaoRef.current.includes(ev.id)) definirSelecao(selecaoRef.current.filter((x) => x !== ev.id));
        break;
      case 'criar':
      case 'novo':
      case 'meta':
      case 'legendar':
      case 'desfazer':
      case 'refazer':
        setProjeto(ev.projeto);
        break;
      default:
    }
  };
  const registrarMudanca = (ev) => {
    if (ev.acao === 'adicionar') setMudancas((m) => ({ ...m, [ev.clipe.id]: { agente: ev.agente, ts: ev.ts, criado: true, diffs: [] } }));
    if (ev.acao === 'alterar') setMudancas((m) => ({ ...m, [ev.clipe.id]: { agente: ev.agente, ts: ev.ts, diffs: diffs(ev.antes, ev.clipe) } }));
  };
  const valido = (ev) => ev._gen === undefined || ev._gen === geracao.current;

  // ---------- animação de cada ação de agente ----------
  const animar = async (ev, vel) => {
    const { agente, acao: ac } = ev;
    const c = ev.clipe;
    if (ac !== 'pensar' && ac !== 'avisar') setCursor(agente, { bolha: null });

    switch (ac) {
      case 'entrar': {
        status(agente, 'ativo', 'entrou');
        await esperar(30);
        const ini = posAgente(agente);
        setCursor(agente, { x: ini.x, y: ini.y, dur: 0, visivel: true });
        await esperar(60);
        await mover(agente, posPreview(null), vel);
        break;
      }
      case 'pensar': {
        status(agente, 'pensando', ev.mensagem);
        if (!cursoresRef.current[agente]?.visivel) await mover(agente, posPreview(null), vel);
        setCursor(agente, { bolha: ev.mensagem, bolhaMarca: ev.seq, bolhaTipo: 'pensar' });
        const s = ev.seq;
        setTimeout(() => cursoresRef.current[agente]?.bolhaMarca === s && setCursor(agente, { bolha: null }), 7000 * vel);
        await esperar(Math.min(1800, 600 + ev.mensagem.length * 15) * vel);
        break;
      }
      case 'desenhar': {
        if (ev.pronto) {
          setPranchetas((p) => (p[agente] ? { ...p, [agente]: { ...p[agente], pronto: Date.now() } } : p));
          status(agente, 'ativo', `desenhou ${ev.nome || ''}`);
          break;
        }
        status(agente, 'desenhando', `desenhando ${ev.nome}`);
        const tela = telaRef.current?.getBoundingClientRect();
        const n = Object.keys(pranchetas).length;
        // prancheta grande, centralizada na tela (os outros agentes esperam durante o desenho)
        const x = Math.max(12, window.innerWidth / 2 - 260) + n * 24;
        const y = Math.max(12, (tela ? tela.top : 60) + 4) + n * 24;
        setPranchetas((p) => ({ ...p, [agente]: { nome: ev.nome, tipo: ev.desenho, id: ev.id, kit: ev.kit, partes: ev.partes || [], inicio: Date.now(), pronto: 0, versao: 0, svg: svgDesenho.current[agente], x, y } }));
        await esperar(60);
        // o cursor fica na barra de cima da prancheta, sem cobrir o desenho
        await mover(agente, { x: x + 450, y: y + 14 }, vel);
        break;
      }
      case 'plano': {
        status(agente, 'planejando', `plano com ${ev.plano.length} tarefas`);
        await mover(agente, posAgente(agente), vel);
        await clicar(agente, vel);
        if (valido(ev)) setPlanos((p) => ({ ...p, [agente]: ev.plano }));
        setCursor(agente, { bolha: `Plano: ${ev.plano.length} tarefas`, bolhaMarca: ev.seq, bolhaTipo: 'plano' });
        await esperar(700 * vel);
        break;
      }
      case 'feito': {
        if (valido(ev)) setPlanos((p) => ({ ...p, [agente]: ev.plano }));
        status(agente, 'planejando', `concluiu: ${ev.plano?.[ev.n - 1]?.texto || ''}`);
        break;
      }
      case 'avisar': {
        status(agente, 'conversando', `recado para ${ev.para}`);
        if (!cursoresRef.current[agente]?.visivel) await mover(agente, posPreview(null), vel);
        setCursor(agente, { bolha: `${ev.para}: ${ev.mensagem}`, bolhaMarca: ev.seq, bolhaTipo: 'recado' });
        if (valido(ev)) {
          const id = ev.seq;
          setLinhasRecado((l) => [...l, { id, de: agente, para: ev.para }]);
          setTimeout(() => setLinhasRecado((l) => l.filter((x) => x.id !== id)), 3800 * vel);
          setRecadosVis((r) => ({ ...r, [ev.para]: { de: agente, mensagem: ev.mensagem, ts: ev.ts } }));
          setTimeout(() => setRecadosVis((r) => (r[ev.para]?.ts === ev.ts ? (({ [ev.para]: _, ...x }) => x)(r) : r)), 9000 * vel);
        }
        const s = ev.seq;
        setTimeout(() => cursoresRef.current[agente]?.bolhaMarca === s && setCursor(agente, { bolha: null }), 6000 * vel);
        await esperar(1400 * vel);
        break;
      }
      case 'olhar': {
        status(agente, 'examinando');
        if (ev.id) {
          const cl = projetoRef.current.clipes.find((x) => x.id === ev.id);
          await mover(agente, posClipe(ev.id, cl?.trilha, cl?.inicio), vel);
          seguirClipe(cl);
          if (cl) {
            await esperar(80);
            await mover(agente, posPreview(cl), vel);
          }
        } else {
          const r = document.querySelector('.regua')?.getBoundingClientRect();
          if (r) await mover(agente, { x: r.left + (ev.tempo / projetoRef.current.duracao) * r.width, y: r.top + r.height / 2 }, vel);
          if (seguirRef.current && (modoReplay.current || Date.now() - ultimaInteracao.current > 4000)) irPara(ev.tempo || 0);
        }
        break;
      }
      case 'legendar': {
        status(agente, 'editando', `legendando (${ev.n} legendas)`);
        await mover(agente, posFaixa('legendas', ev.de || 0), vel);
        await clicar(agente, vel);
        setCursor(agente, { arrastando: true });
        await mover(agente, posFaixa('legendas', ev.ate || 0), vel * 1.5);
        setCursor(agente, { arrastando: false });
        aplicar(ev);
        if (seguirRef.current && (modoReplay.current || Date.now() - ultimaInteracao.current > 4000)) irPara((ev.de || 0) + 0.3);
        break;
      }
      case 'criar':
      case 'novo':
      case 'meta':
      case 'desfazer':
      case 'refazer': {
        status(agente, 'editando', 'ajustando o projeto');
        const r = document.querySelector('.titulo-projeto')?.getBoundingClientRect();
        if (r) {
          await mover(agente, { x: r.left + 60, y: r.top + r.height / 2 }, vel);
          await clicar(agente, vel);
        }
        aplicar(ev);
        break;
      }
      case 'adicionar': {
        status(agente, 'editando', `adicionando "${c.nome}"`);
        const cor = agentesRef.current[agente]?.cor;
        await mover(agente, posFaixa(c.trilha, c.inicio), vel);
        await clicar(agente, vel);
        const passos = 10;
        const fim = posFaixa(c.trilha, c.inicio + c.duracao);
        setCursor(agente, { x: fim.x, y: fim.y, dur: Math.round(480 * vel), arrastando: true });
        for (let i = 1; i <= passos; i++) {
          setFantasmas((f) => ({ ...f, [agente]: { trilha: c.trilha, inicio: c.inicio, duracao: (c.duracao * i) / passos, cor, nome: c.nome } }));
          await esperar((480 * vel) / passos);
        }
        setCursor(agente, { arrastando: false });
        setFantasmas((f) => (({ [agente]: _, ...r }) => r)(f));
        aplicar(ev);
        if (!valido(ev)) break;
        registrarMudanca(ev);
        setNascendo((n) => ({ ...n, [c.id]: true }));
        setTimeout(() => setNascendo((n) => (({ [c.id]: _, ...r }) => r)(n)), 600);
        destacar(c.id, agente);
        setFoco({ id: c.id, agente });
        seguirClipe(c);
        if (c.tipo !== 'fundo' && c.tipo !== 'efeito' && c.tipo !== 'audio') {
          await esperar(80);
          await mover(agente, posPreview(c), vel);
          await clicar(agente, vel);
        }
        break;
      }
      case 'alterar': {
        status(agente, 'editando', `ajustando "${c.nome}"`);
        const a = ev.antes || c;
        await mover(agente, posClipe(c.id, a.trilha, a.inicio), vel);
        await clicar(agente, vel);
        destacar(c.id, agente);
        const mudouTempo = a.inicio !== c.inicio || a.duracao !== c.duracao;
        if (mudouTempo) {
          setCursor(agente, { arrastando: true });
          await mover(agente, posFaixa(c.trilha, c.inicio + Math.min(c.duracao / 2, 0.5)), vel);
          setCursor(agente, { arrastando: false });
        }
        aplicar(ev);
        if (!valido(ev)) break;
        registrarMudanca(ev);
        setFoco({ id: c.id, agente });
        seguirClipe(c);
        if (c.tipo !== 'fundo' && c.tipo !== 'efeito' && c.tipo !== 'audio') {
          await esperar(80);
          await mover(agente, posPreview(c), vel);
          await clicar(agente, vel);
        }
        break;
      }
      case 'remover': {
        status(agente, 'editando', `removendo "${c?.nome}"`);
        await mover(agente, posClipe(ev.id, c?.trilha, c?.inicio), vel);
        await clicar(agente, vel);
        setRemovendo((r) => ({ ...r, [ev.id]: agentesRef.current[agente]?.cor || '#fff' }));
        await esperar(420 * vel);
        aplicar(ev);
        setRemovendo((r) => (({ [ev.id]: _, ...resto }) => resto)(r));
        break;
      }
      case 'sair': {
        status(agente, 'concluido', ev.mensagem || 'terminou');
        await mover(agente, posAgente(agente), vel);
        setCursor(agente, { visivel: false, bolha: null });
        break;
      }
      default:
        aplicar(ev);
    }
    if (valido(ev)) addLog(ev);
  };

  const reconciliar = useCallback(() => {
    clearTimeout(timerReconc.current);
    timerReconc.current = setTimeout(() => {
      if (modoReplay.current) return;
      const ocupado = Object.values(filas.current).some((f) => f.rodando || f.fila.length);
      const editando = Object.keys(pendentes.current).length || arrastandoRef.current || Date.now() - ultimaEdicaoLocal.current < 1500;
      if (ocupado || editando) return reconciliar();
      if (ultimoSnapshot.current) setProjeto(ultimoSnapshot.current);
    }, 900);
  }, [setProjeto]);

  const rodar = async (nome, gen) => {
    const f = filas.current[nome];
    f.rodando = true;
    while (f.fila.length && gen === geracao.current) {
      const ev = f.fila.shift();
      const base = ev._replay ? 1 / ev._replay : 1;
      const vel = base * (f.fila.length > 4 ? 0.25 : f.fila.length > 1 ? 0.6 : 1);
      try {
        await animar(ev, vel);
      } catch (e) {
        console.error(e);
        aplicar(ev);
      }
    }
    f.rodando = false;
    if (gen !== geracao.current) return;
    setAtividade((a) => (a[nome]?.estado === 'concluido' ? a : { ...a, [nome]: { ...a[nome], estado: 'ocioso' } }));
    reconciliar();
  };

  const enfileirar = (ev) => {
    const gen = geracao.current;
    ev._gen = gen;
    const f = (filas.current[ev.agente] ||= { fila: [], rodando: false });
    f.fila.push(ev);
    if (!f.rodando) rodar(ev.agente, gen);
  };

  // Ações feitas por você (edição manual): aplicam na hora, sem cursor animado
  const processarHumano = (ev) => {
    addLog(ev);
    registrarMudanca(ev);
    const id = ev.clipe?.id || ev.id;
    if (ev.acao === 'alterar' && (pendentes.current[id] || arrastandoRef.current === id || Date.now() - ultimaEdicaoLocal.current < 700)) {
      // já está aplicado localmente; evita "voltar" o que você está digitando
    } else aplicar(ev);
    if (['criar', 'novo', 'desfazer', 'refazer', 'legendar'].includes(ev.acao)) pendentes.current = {};
    reconciliar();
  };

  const receber = (ev) => {
    if (ev.tipo === 'exportacao') {
      if (ev.video === video) setExportacao(ev);
      return;
    }
    if (ev.tipo === 'desenho') {
      if (ev.video !== video) return;
      const novo = !svgDesenho.current[ev.agente];
      svgDesenho.current[ev.agente] = ev.svg;
      setPranchetas((p) => (p[ev.agente] ? { ...p, [ev.agente]: { ...p[ev.agente], svg: ev.svg, versao: (p[ev.agente].versao || 0) + (novo && !p[ev.agente].svg ? 0 : 1) } } : p));
      return;
    }
    if (ev.tipo === 'kits') {
      // o kit salvo foi recarregado: as pranchetas redesenham o objeto com as peças novas
      setPranchetas((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v, versao: (v.versao || 0) + 1 }])));
      fetch('/api/kits')
        .then((r) => r.json())
        .then((r) => setKits((r.kits || []).filter((k) => !k.erro)))
        .catch(() => {});
      return;
    }
    if (ev.tipo || ev.video !== video) return; // outros vídeos / avisos da biblioteca
    if (ev.acao === 'desenhar' && !ev.pronto) delete svgDesenho.current[ev.agente];
    if (ev.acao === 'midia') setMidia((m) => [...new Set([...m, ev.arquivo])]);
    ultimoSnapshot.current = ev.projeto;
    agentesRef.current = ev.agentes;
    setAgentes(ev.agentes);
    if (modoReplay.current) return; // ao vivo fica guardado; replay em andamento
    if (ev.agente === HUMANO) return processarHumano(ev);
    enfileirar(ev);
  };

  // ---------- replay ----------
  const limparVisual = () => {
    geracao.current += 1;
    for (const f of Object.values(filas.current)) f.fila.length = 0;
    filas.current = {};
    cursoresRef.current = {};
    _setCursores({});
    setFantasmas({});
    setDestaques({});
    setRemovendo({});
    setLinhasRecado([]);
    setRecadosVis({});
    setAtividade({});
  };
  const pararReplay = useCallback(async () => {
    replayTimers.current.forEach(clearTimeout);
    replayTimers.current = [];
    modoReplay.current = null;
    limparVisual();
    setVistos(null);
    setReplay((r) => ({ ...r, ativo: false }));
    await recarregarEstado();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recarregarEstado]);

  const iniciarReplay = async (vel) => {
    if (modoReplay.current) return;
    const { eventos } = await (await fetch(`/api/historico?video=${encodeURIComponent(video)}`)).json();
    if (eventos.length < 2) return avisar('Ainda não há edição para reassistir.');
    modoReplay.current = vel;
    limparVisual();
    setSelecionado(null);
    setLog([]);
    setPlanos({});
    setMudancas({});
    setFoco(null);
    setVistos([]);
    const p0 = eventos[0];
    // começa do projeto vazio (se o histórico começa num "novo") ou do estado após o 1º evento
    setProjeto(p0.projeto);
    setReplay({ ativo: true, vel, pos: 0, total: eventos.length });
    let t = 400;
    let prev = eventos[0].ts;
    eventos.forEach((ev, i) => {
      t += Math.min(ev.ts - prev, 2500) / vel;
      prev = ev.ts;
      replayTimers.current.push(
        setTimeout(() => {
          setReplay((r) => ({ ...r, pos: i + 1 }));
          setVistos((v) => (v && !v.includes(ev.agente) ? [...v, ev.agente] : v));
          const e = { ...ev, _replay: vel };
          if (e.agente === HUMANO) {
            e._gen = geracao.current;
            addLog(e);
            aplicar(e);
          } else enfileirar(e);
        }, t),
      );
    });
    // termina quando todas as filas esvaziarem
    const fim = setTimeout(function checar() {
      const ocupado = Object.values(filas.current).some((f) => f.rodando || f.fila.length);
      if (ocupado) replayTimers.current.push(setTimeout(checar, 400));
      else replayTimers.current.push(setTimeout(pararReplay, 2500));
    }, t + 200);
    replayTimers.current.push(fim);
  };

  // ---------- conexão ----------
  useEffect(() => {
    let es;
    let vivo = true;
    (async () => {
      try {
        await recarregarEstado();
      } catch (e) {
        setErroCarga(e.message);
        return;
      }
      if (!vivo) return;
      es = new EventSource(`/api/eventos${/[?&]janela=1/.test(location.search) || matchMedia('(display-mode: standalone)').matches ? '?janela=1' : ''}`);
      es.onopen = () => setConectado(true);
      es.onerror = () => setConectado(false);
      es.onmessage = (m) => receber(JSON.parse(m.data));
    })();
    return () => {
      vivo = false;
      es?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- player ----------
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const onFrame = (e) => setFrame(e.detail.frame);
    const onPlay = () => setTocando(true);
    const onPause = () => setTocando(false);
    p.addEventListener('frameupdate', onFrame);
    p.addEventListener('seeked', onFrame);
    p.addEventListener('play', onPlay);
    p.addEventListener('pause', onPause);
    return () => {
      p.removeEventListener('frameupdate', onFrame);
      p.removeEventListener('seeked', onFrame);
      p.removeEventListener('play', onPlay);
      p.removeEventListener('pause', onPause);
    };
  }, [projeto !== null]);

  // ---------- comandos ----------
  const criarClipe = async (corpo, ini, dur) => {
    try {
      const r = await acao({ acao: 'adicionar', ...corpo, inicio: +ini.toFixed(2), duracao: +dur.toFixed(2) });
      setSelecionado(r.id);
      return r.id;
    } catch (e) {
      avisar(e.message);
    }
  };
  const corpoAudio = async (nome, ini, D) => {
    let durArq = D;
    try {
      durArq = (await carregarPicos(nome)).duracao;
    } catch {}
    let dur = Math.min(durArq, D - ini);
    if (dur < 0.3) {
      ini = 0;
      dur = Math.min(durArq, D);
    }
    return { ini, dur, corpo: { trilha: 'audio', nome: nome.replace(/.[^.]+$/, ''), props: { arquivo: nome, volume: 1, fadeIn: 0, fadeOut: 0.5, corteInicio: 0 } } };
  };
  // asset da coluna da esquerda → clipe novo (no ponto atual ou onde foi solto na timeline)
  const adicionarAsset = async (chave, tempo) => {
    interagiu();
    const p = projetoRef.current;
    const D = p.duracao;
    let ini = arred(tempo ?? frame / p.fps, 0.1);
    let dur = Math.min(3, D - ini);
    if (dur < 0.5) {
      ini = Math.max(0, D - 3);
      dur = Math.min(3, D);
    }
    const i = chave.indexOf(':');
    const tipo = chave.slice(0, i);
    const valor = chave.slice(i + 1);
    let corpo;
    if (tipo === 'img') corpo = { trilha: 'personagens', nome: valor.replace(/.[^.]+$/, ''), props: { imagem: valor, tamanho: 500, x: 50, y: 50, animacao: 'fade' } };
    else if (tipo === 'emoji') corpo = { trilha: 'personagens', nome: 'Personagem', props: { emoji: valor, tamanho: 260, x: 50, y: 50, animacao: 'pop' } };
    else if (tipo === 'som') ({ ini, dur, corpo } = await corpoAudio(valor, ini, D));
    else if (tipo === 'glb') corpo = { trilha: 'objetos3d', nome: valor.replace(/.[^.]+$/, ''), props: { objeto: 'modelo', arquivo: valor, x: 0, y: 0, z: 0 } };
    else if (tipo === 'obj') corpo = { trilha: 'objetos3d', nome: valor, props: { objeto: valor, x: 0, y: 0, z: 0 } };
    else if (tipo === 'cen') {
      corpo = { trilha: 'cena3d', nome: 'Cenário', props: { cenario: valor } };
      dur = D - ini;
    } else if (tipo === 'fonte') {
      // fonte: aplica no texto/legenda selecionado; sem seleção, cria um texto com ela
      const sel = p.clipes.find((c) => c.id === selecionadoRef.current);
      if (sel && (sel.tipo === 'texto' || sel.tipo === 'legenda' || sel.tipo === 'grafico')) return editar(sel.id, { props: { fonte: valor } }, { imediato: true });
      corpo = { ...NOVOS.texto, props: { ...NOVOS.texto.props, fonte: valor, texto: valor } };
    }
    if (corpo) await criarClipe(corpo, ini, dur);
  };
  const abrirAsset = useCallback((ids) => {
    const c = projetoRef.current.clipes.find((x) => x.id === ids[0]);
    if (!c) return;
    setSelecionado(c.id);
    irPara(c.inicio + Math.min(0.8, c.duracao / 2));
  }, []);
  const enviarAsset = useCallback(async () => {
    const f = await escolherArquivo([EXT_IMAGEM, EXT_AUDIO, EXT_MODELO].join(','));
    if (f) enviarMidia(f);
  }, [enviarMidia]);
  const soltarAsset = (e, tempo) => {
    const chave = e.dataTransfer.getData('application/x-asset');
    if (!chave) return;
    e.preventDefault();
    adicionarAsset(chave, tempo);
  };
  const adicionarRef = useRef(adicionarAsset);
  adicionarRef.current = adicionarAsset;
  const adicionarAssetEstavel = useCallback((chave, tempo) => adicionarRef.current(chave, tempo), []);

  const adicionar = async (tipo) => {
    interagiu();
    const p = projetoRef.current;
    const D = p.duracao;
    let ini = arred(frame / p.fps, 0.1);
    let dur = Math.min(3, D - ini);
    if (dur < 0.5) {
      ini = Math.max(0, D - 3);
      dur = Math.min(3, D);
    }
    let corpo;
    if (tipo === 'audio' || tipo === 'imagem') {
      const f = await escolherArquivo(tipo === 'audio' ? EXT_AUDIO : EXT_IMAGEM);
      if (!f) return;
      const nome = await enviarMidia(f);
      if (!nome) return;
      const rotulo = f.name.replace(/\.[^.]+$/, '');
      if (tipo === 'audio') {
        let durArq = D;
        try {
          durArq = (await carregarPicos(nome)).duracao;
        } catch {}
        dur = Math.min(durArq, D - ini);
        if (dur < 0.3) {
          ini = 0;
          dur = Math.min(durArq, D);
        }
        corpo = { trilha: 'audio', nome: rotulo, props: { arquivo: nome, volume: 1, fadeIn: 0, fadeOut: 0.5, corteInicio: 0 } };
      } else corpo = { trilha: 'personagens', nome: rotulo, props: { imagem: nome, tamanho: 500, x: 50, y: 50, animacao: 'fade' } };
    } else {
      const n = NOVOS[tipo];
      corpo = { ...n, props: { ...n.props } };
    }
    try {
      const r = await acao({ acao: 'adicionar', ...corpo, inicio: +ini.toFixed(2), duracao: +dur.toFixed(2) });
      setSelecionado(r.id);
    } catch (e) {
      avisar(e.message);
    }
  };
  const remover = async (id) => {
    try {
      setSelecionado(null);
      await acao({ acao: 'remover', id });
    } catch (e) {
      avisar(e.message);
    }
  };
  const duplicar = async (c) => {
    const D = projetoRef.current.duracao;
    const depois = c.inicio + c.duracao + c.duracao <= D + 1e-6;
    const props = { ...c.props };
    if (!depois && ARRASTAVEL[c.tipo] === 'xy') {
      props.x = (props.x ?? 50) + 4;
      props.y = (props.y ?? 50) + 4;
    }
    try {
      const r = await acao({ acao: 'adicionar', trilha: c.trilha, nome: `${c.nome} (cópia)`, inicio: depois ? c.inicio + c.duracao : c.inicio, duracao: c.duracao, props });
      setSelecionado(r.id);
    } catch (e) {
      avisar(e.message);
    }
  };
  const removerSel = async () => {
    const lista = clipesSel().filter((c) => !trilhaTravada(c.trilha));
    definirSelecao([]);
    for (const c of lista) await remover(c.id);
  };
  const duplicarSel = async () => {
    const lista = clipesSel();
    if (lista.length <= 1) return lista[0] && duplicar(lista[0]);
    await colarClipes(lista.map(copiaClipe), Math.max(...lista.map((c) => c.inicio + c.duracao)), true);
  };
  // ---------- copiar / colar ----------
  const copiaClipe = (c) => ({ trilha: c.trilha, tipo: c.tipo, nome: c.nome, inicio: c.inicio, duracao: c.duracao, props: JSON.parse(JSON.stringify(c.props || {})), grupo: c.grupo });
  const copiar = (cortar = false) => {
    const lista = clipesSel();
    if (!lista.length) return;
    salvarPref('area', { origem: video, clipes: lista.map(copiaClipe) });
    avisar(`${lista.length} clipe(s) ${cortar ? 'recortado(s)' : 'copiado(s)'}.`);
    if (cortar) removerSel();
  };
  // cola na agulha mantendo as distâncias entre os clipes (vale entre vídeos)
  const colarClipes = async (lista, em, manterGrupo = false) => {
    const p = projetoRef.current;
    const t0 = Math.min(...lista.map((c) => c.inicio));
    const novos = [];
    const grupos = {};
    for (const c of lista) {
      if (trilhaTravada(c.trilha)) continue;
      let ini = +(em + (c.inicio - t0)).toFixed(3);
      const dur = Math.min(c.duracao, p.duracao);
      if (ini + dur > p.duracao) ini = Math.max(0, +(p.duracao - dur).toFixed(3));
      try {
        const r = await acao({ acao: 'adicionar', trilha: c.trilha, nome: c.nome, inicio: ini, duracao: dur, props: c.props });
        novos.push(r.id);
        if (c.grupo && manterGrupo !== false) (grupos[c.grupo] ||= []).push(r.id);
      } catch (e) {
        avisar(e.message.includes('não está na mídia') ? `${e.message} (o arquivo é de outro vídeo)` : e.message);
      }
    }
    for (const ids of Object.values(grupos)) {
      const g = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      for (const id of ids) await acao({ acao: 'alterar', id, grupo: g }).catch(() => {});
    }
    if (novos.length) definirSelecao(novos);
  };
  const colar = () => {
    const a = lerPref('area', null);
    if (!a?.clipes?.length) return avisar('Nada copiado ainda.');
    colarClipes(a.clipes, agora());
  };
  const colarEstilo = () => {
    const a = lerPref('area', null);
    const fonte = a?.clipes?.[0];
    const alvos = clipesSel();
    if (!fonte || !alvos.length) return avisar('Copie um clipe e selecione onde colar o estilo.');
    const est = estiloDe(fonte.props);
    let n = 0;
    for (const c of alvos) if (c.tipo === fonte.tipo || ['texto', 'legenda'].includes(c.tipo) === ['texto', 'legenda'].includes(fonte.tipo)) (editar(c.id, { props: est }, { imediato: true }), n++);
    avisar(n ? `Estilo colado em ${n} clipe(s).` : 'O estilo copiado é de outro tipo de clipe.');
  };
  // ---------- grupos ----------
  const agrupar = async (desfazerGrupo = false) => {
    const lista = clipesSel();
    if (!desfazerGrupo && lista.length < 2) return avisar('Selecione 2 ou mais clipes para agrupar (Shift + clique).');
    const g = desfazerGrupo ? null : `g${Date.now().toString(36)}`;
    for (const c of lista) await acao({ acao: 'alterar', id: c.id, grupo: g }).catch((e) => avisar(e.message));
    avisar(desfazerGrupo ? 'Grupo desfeito.' : `${lista.length} clipes agrupados.`);
  };
  // ---------- marcadores, trilhas, comentários ----------
  const marcadores = () => projetoRef.current?.marcadores || [];
  const alternarMarcador = (t = agora()) => {
    const lista = marcadores();
    const perto = lista.find((m) => Math.abs(m.t - t) < 0.05);
    salvarMeta({ marcadores: perto ? lista.filter((m) => m !== perto) : [...lista, { t: +t.toFixed(3) }] });
  };
  const removerMarcador = (m) => salvarMeta({ marcadores: marcadores().filter((x) => x.t !== m.t) });
  const estadoTrilha = (tid, campo) => {
    const e = { ...(projetoRef.current?.trilhasEstado || {}) };
    e[tid] = { ...(e[tid] || {}), [campo]: !e[tid]?.[campo] };
    salvarMeta({ trilhasEstado: e });
  };
  const comentarios = () => projetoRef.current?.comentarios || [];
  const salvarComentarios = (lista) => salvarMeta({ comentarios: lista });
  const comentar = (t = agora()) => {
    const texto = prompt(`Comentário em ${t1(t)}:`);
    if (texto) salvarComentarios([...comentarios(), { id: Math.random().toString(36).slice(2, 9), tipo: 'nota', t: +t.toFixed(3), texto, autor: HUMANO, ts: Date.now() }]);
  };
  const enviarPedido = () => {
    if (!pedido?.texto?.trim()) return;
    const c = pedido.clipe;
    salvarComentarios([...comentarios(), { id: Math.random().toString(36).slice(2, 9), tipo: 'pedido', clipe: c?.id, t: c ? c.inicio : +agora().toFixed(3), para: pedido.para || undefined, texto: pedido.texto.trim(), autor: HUMANO, ts: Date.now() }]);
    setPedido(null);
    avisar('Pedido salvo na timeline. No chat do Claude, diga: "atende os pedidos do estúdio".');
  };
  // ---------- estilos salvos ----------
  useEffect(() => {
    fetch('/api/estilos')
      .then((r) => r.json())
      .then((r) => setEstilos(r.estilos || []))
      .catch(() => {});
  }, []);
  const salvarEstilo = async (e, apagar = false) => {
    const lista = [...estilos.filter((x) => !(x.nome === e.nome && x.tipo === e.tipo)), ...(apagar ? [] : [e])];
    setEstilos(lista);
    await fetch('/api/estilos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lista) }).catch(() => {});
    if (!apagar) avisar(`Estilo "${e.nome}" salvo (vale para todos os vídeos).`);
  };
  // ---------- versões ----------
  const abrirVersoes = async () => {
    setVersoes({ carregando: true, lista: [] });
    const r = await (await fetch(`/api/versoes?video=${encodeURIComponent(video)}`)).json();
    setVersoes({ lista: r.versoes || [] });
  };
  const restaurar = async (indice) => {
    try {
      await acao({ acao: 'restaurar', indice });
      setVersoes(null);
      avisar('Versão restaurada (Ctrl+Z volta).');
    } catch (e) {
      avisar(e.message);
    }
  };
  // ---------- transições (arrastadas para um clipe) ----------
  const aplicarTransicao = (id, tipo, lado) => {
    const p = projetoRef.current;
    const c = p.clipes.find((x) => x.id === id);
    if (!c) return;
    if (lado === 'entrada') {
      editar(c.id, { props: { transEntrada: tipo } }, { imediato: true });
      const ant = p.clipes.find((o) => o.trilha === c.trilha && o.id !== c.id && Math.abs(o.inicio + o.duracao - c.inicio) < 0.06);
      if (ant) editar(ant.id, { props: { transSaida: tipo } }, { imediato: true });
    } else {
      editar(c.id, { props: { transSaida: tipo } }, { imediato: true });
      const prox = p.clipes.find((o) => o.trilha === c.trilha && o.id !== c.id && Math.abs(c.inicio + c.duracao - o.inicio) < 0.06);
      if (prox) editar(prox.id, { props: { transEntrada: tipo } }, { imediato: true });
    }
    avisar(`Transição "${tipo}" aplicada.`);
  };
  // ---------- arquivos soltos do computador ----------
  const soltarArquivos = async (e) => {
    const fs = [...(e.dataTransfer?.files || [])];
    if (!fs.length) return;
    e.preventDefault();
    const tl = document.querySelector('.timeline .regua')?.getBoundingClientRect();
    const naTimeline = e.target.closest?.('.timeline');
    const naTela = e.target.closest?.('.palco');
    for (const f of fs) {
      const nome = await enviarMidia(f);
      if (!nome || !(naTimeline || naTela)) continue;
      const t = naTimeline && tl ? limitar(((e.clientX - tl.left) / tl.width) * projetoRef.current.duracao, 0, projetoRef.current.duracao) : undefined;
      const ext = nome.slice(nome.lastIndexOf('.')).toLowerCase();
      const chave = EXT_AUDIO.includes(ext) ? `som:${nome}` : EXT_IMAGEM.includes(ext) ? `img:${nome}` : EXT_MODELO.includes(ext) ? `glb:${nome}` : null;
      if (chave) await adicionarAsset(chave, t);
    }
  };

  // ---------- ferramentas de edição (como num editor de vídeo) ----------
  const agora = () => (playerRef.current?.getCurrentFrame() ?? 0) / projetoRef.current.fps;
  const dentro = (c, t) => t > c.inicio + 0.05 && t < c.inicio + c.duracao - 0.05;
  // divide o clipe na agulha: o original fica com a parte da esquerda, a cópia com a da direita
  const dividir = async (c) => {
    const t = +agora().toFixed(3);
    if (!c || !dentro(c, t)) return avisar('Leve a agulha para dentro do clipe selecionado para dividir.');
    const props = { ...c.props };
    if (c.tipo === 'audio') props.corteInicio = +((c.props.corteInicio || 0) + (t - c.inicio)).toFixed(3);
    try {
      await acao({ acao: 'alterar', id: c.id, duracao: +(t - c.inicio).toFixed(3) });
      const r = await acao({ acao: 'adicionar', trilha: c.trilha, nome: c.nome, inicio: t, duracao: +(c.inicio + c.duracao - t).toFixed(3), props });
      setSelecionado(r.id);
    } catch (e) {
      avisar(e.message);
    }
  };
  // apaga a parte do clipe antes (esquerda) ou depois (direita) da agulha
  const aparar = async (c, lado) => {
    const t = +agora().toFixed(3);
    if (!c || !dentro(c, t)) return avisar('Leve a agulha para dentro do clipe selecionado para aparar.');
    try {
      if (lado === 'esq') {
        const m = { inicio: t, duracao: +(c.inicio + c.duracao - t).toFixed(3) };
        if (c.tipo === 'audio') m.props = { corteInicio: +((c.props.corteInicio || 0) + (t - c.inicio)).toFixed(3) };
        await acao({ acao: 'alterar', id: c.id, ...m });
      } else await acao({ acao: 'alterar', id: c.id, duracao: +(t - c.inicio).toFixed(3) });
    } catch (e) {
      avisar(e.message);
    }
  };
  const alternarTrilha = async (tid, ocultar) => {
    for (const c of projetoRef.current.clipes.filter((x) => x.trilha === tid)) {
      try {
        await acao({ acao: 'alterar', id: c.id, oculto: ocultar });
      } catch (e) {
        avisar(e.message);
      }
    }
  };
  const desfazer = async () => {
    try {
      await acao({ acao: 'desfazer' });
    } catch (e) {
      avisar(e.message);
    }
  };
  const refazer = async () => {
    try {
      await acao({ acao: 'refazer' });
    } catch (e) {
      avisar(e.message);
    }
  };
  const salvarMeta = async (m) => {
    // marcadores, trilhas e comentários aparecem na hora (o servidor confirma depois)
    const local = Object.fromEntries(Object.entries(m).filter(([k]) => ['marcadores', 'trilhasEstado', 'comentarios'].includes(k)));
    if (Object.keys(local).length) {
      ultimaEdicaoLocal.current = Date.now();
      setProjeto((p) => ({ ...p, ...local }));
    }
    try {
      await acao({ acao: 'meta', ...m });
    } catch (e) {
      avisar(e.message);
    }
  };
  const exportar = async () => {
    setPainelExport(true);
    if (['preparando', 'empacotando', 'renderizando'].includes(exportacao.estado)) return;
    const r = await (await fetch(`/api/exportar?video=${encodeURIComponent(video)}`, { method: 'POST' })).json();
    if (!r.ok) avisar(r.erro);
  };
  const trazerAgentes = async () => {
    await fetch('/api/videos/ativar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ video }) });
    avisar('Pronto: os próximos comandos dos agentes vão para este vídeo.');
  };

  // ---------- teclado ----------
  useEffect(() => {
    const tecla = (e) => {
      const emCampo = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === 'z' && !emCampo) {
        e.preventDefault();
        return e.shiftKey ? refazer() : desfazer();
      }
      if (ctrl && e.key.toLowerCase() === 'y' && !emCampo) {
        e.preventDefault();
        return refazer();
      }
      if (emCampo || modoReplay.current) return;
      const sel = selecionadoRef.current && projetoRef.current?.clipes.find((c) => c.id === selecionadoRef.current);
      const k = e.key.toLowerCase();
      const fps = projetoRef.current?.fps || 30;
      if (e.code === 'Space') {
        e.preventDefault();
        setTaxa(1);
        playerRef.current?.toggle();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        e.preventDefault();
        removerSel();
      } else if (ctrl && k === 'd' && sel) {
        e.preventDefault();
        duplicarSel();
      } else if (ctrl && k === 'a') {
        e.preventDefault();
        selecionarLista(projetoRef.current.clipes.filter((c) => !trilhaTravada(c.trilha)).map((c) => c.id));
      } else if (ctrl && k === 'c' && sel) {
        e.preventDefault();
        copiar();
      } else if (ctrl && k === 'x' && sel) {
        e.preventDefault();
        copiar(true);
      } else if (ctrl && k === 'v') {
        e.preventDefault();
        if (e.shiftKey || e.altKey) colarEstilo();
        else colar();
      } else if (ctrl && k === 'g') {
        e.preventDefault();
        agrupar(e.shiftKey);
      } else if (!ctrl && k === 'm') alternarMarcador();
      else if (!ctrl && k === 'c' && e.shiftKey) comentar();
      else if (!ctrl && k === 'k') {
        playerRef.current?.pause();
        setTaxa(1);
      } else if (!ctrl && (k === 'l' || k === 'j')) {
        const pra = k === 'l' ? 1 : -1;
        setTaxa((t) => {
          const n = Math.sign(t) === pra && playerRef.current?.isPlaying() ? Math.min(4, Math.abs(t) * 2) * pra : pra;
          return n;
        });
        playerRef.current?.play();
      } else if (!ctrl && (e.key === ',' || e.key === '.')) {
        const atual = playerRef.current?.getCurrentFrame() ?? 0;
        irPara((atual + (e.key === ',' ? -1 : 1)) / fps);
      } else if (!ctrl && (e.key === '[' || e.key === ']')) {
        // pula para o marcador anterior / próximo
        const t = agora();
        const ms = (projetoRef.current?.marcadores || []).map((m) => m.t);
        const alvo = e.key === ']' ? ms.find((x) => x > t + 0.02) : [...ms].reverse().find((x) => x < t - 0.02);
        if (alvo != null) irPara(alvo);
      } else if (sel && ((ctrl && e.key.toLowerCase() === 'b') || (!ctrl && e.key.toLowerCase() === 's'))) {
        e.preventDefault();
        dividir(sel);
      } else if (sel && !ctrl && e.key.toLowerCase() === 'q') aparar(sel, 'esq');
      else if (sel && !ctrl && e.key.toLowerCase() === 'w') aparar(sel, 'dir');
      else if (e.key === 'Escape') setSelecionado(null);
      else if (e.key === 'Home') irPara(0);
      else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const modo = sel && ARRASTAVEL[sel.tipo];
        if (modo) {
          const d = e.shiftKey ? 5 : 0.5;
          const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
          const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
          for (const c of clipesSel()) {
            const md = ARRASTAVEL[c.tipo];
            if (!md || trilhaTravada(c.trilha)) continue;
            const props = {};
            if (md === 'xy') props.x = +limitar((c.props.x ?? 50) + dx, -20, 120).toFixed(1);
            props.y = +limitar((c.props.y ?? (c.tipo === 'legenda' ? 88 : 50)) + dy, -20, 120).toFixed(1);
            editar(c.id, { props });
          }
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const p = projetoRef.current;
          const passo = e.shiftKey ? p.fps : 1;
          const atual = playerRef.current?.getCurrentFrame() ?? 0;
          irPara((atual + (e.key === 'ArrowLeft' ? -passo : passo)) / p.fps);
        }
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editar, irPara]);

  const edicoes = useMemo(() => {
    const n = {};
    for (const l of log) if (EDITA.includes(l.acao)) n[l.agente] = (n[l.agente] || 0) + 1;
    return n;
  }, [log]);

  if (erroCarga)
    return (
      <div className="carregando">
        {erroCarga} <button className="botao" onClick={voltar}><Ic n="voltar" /> Voltar aos vídeos</button>
      </div>
    );
  if (!projeto) return <div className="carregando">Abrindo o vídeo…</div>;

  const D = projeto.duracao;
  const totalFrames = Math.max(1, Math.round(D * projeto.fps));
  const segAtual = frame / projeto.fps;
  const listaAgentes = Object.values(agentes).filter((a) => !a.humano && (!vistos || vistos.includes(a.nome)));
  const ativos = Object.values(agentes).filter((a) => !a.humano && a.status !== 'concluido');
  const equipe = Object.values(agentes).filter((a) => !a.humano);
  const idInspetor = selecionado || foco?.id;
  const clipeInspetor = idInspetor && projeto.clipes.find((c) => c.id === idInspetor);
  const exportando = ['preparando', 'empacotando', 'renderizando'].includes(exportacao.estado);

  // linhas de recado entre cursores
  const pontoDe = (nome) => {
    const c = cursores[nome];
    if (c?.visivel) return { x: c.x, y: c.y };
    const el = document.querySelector(`[data-agente="${CSS.escape(nome)}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.right - 20, y: r.top + 20 };
  };

  const sel1 = selecionado && projeto.clipes.find((c) => c.id === selecionado);
  const itensMenu = menuCtx
    ? menuCtx.id
      ? [
          ['Pedir ao agente…', 'pedir', () => setPedido({ clipe: sel1, para: 'Revisor', texto: '' })],
          null,
          ['Copiar', 'duplicar', () => copiar(), 'Ctrl+C'],
          ['Recortar', 'dividir', () => copiar(true), 'Ctrl+X'],
          ['Colar', 'colar', colar, 'Ctrl+V'],
          ['Colar estilo', 'estilo', colarEstilo, 'Ctrl+Shift+V'],
          null,
          ['Dividir na agulha', 'dividir', () => sel1 && dividir(sel1), 'S'],
          ['Duplicar', 'duplicar', duplicarSel, 'Ctrl+D'],
          selecao.length > 1 ? ['Agrupar', 'agrupar', () => agrupar(), 'Ctrl+G'] : null,
          sel1?.grupo ? ['Desagrupar', 'desagrupar', () => agrupar(true), 'Ctrl+Shift+G'] : null,
          ['Comentar aqui', 'comentar', () => comentar(), 'Shift+C'],
          null,
          ['Excluir', 'apagar', removerSel, 'Delete'],
        ]
      : [
          ['Colar', 'colar', colar, 'Ctrl+V'],
          ['Marcador aqui', 'marcador', () => alternarMarcador(), 'M'],
          ['Comentar aqui', 'comentar', () => comentar(), 'Shift+C'],
          ['Pedir ao agente…', 'pedir', () => setPedido({ clipe: null, para: '', texto: '' })],
        ]
    : [];

  return (
    <div
      className="app"
      onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={(e) => e.dataTransfer.files?.length && soltarArquivos(e)}
    >
      <header className="topo">
        <button className="botao voltar" onClick={voltar} title="Todos os vídeos">
          <Ic n="voltar" /> Vídeos
        </button>
        <input
          className="titulo-input"
          value={tituloEd ?? projeto.titulo}
          title={`${projeto.titulo} · ${projeto.clipes.length} clipes`}
          onChange={(e) => setTituloEd(e.target.value)}
          onBlur={() => {
            if (tituloEd !== null && tituloEd !== projeto.titulo) salvarMeta({ titulo: tituloEd });
            setTituloEd(null);
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
          spellCheck={false}
        />
        {/* duração, formato e kit ficam dentro do botão Propriedades */}
        <div className="menu-agentes">
          <button className="botao" onClick={() => setMenuProps((m) => !m)} title={`${D}s · ${projeto.formato || '16:9'} · ${projeto.largura}×${projeto.altura}${projeto.kit ? ` · kit ${kits.find((k) => k.id === projeto.kit)?.nome || projeto.kit}` : ''}`}>
            <Ic n="ajustes" /> Propriedades
          </button>
          {menuProps && (
            <>
              <div className="menu-fundo" onPointerDown={() => setMenuProps(false)} />
              <div className="menu-pop menu-props">
                <div className="menu-titulo">Propriedades do vídeo</div>
                <label className="campo-prop">
                  <span>Duração</span>
                  <span className="campo-dur">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      defaultValue={D}
                      key={D}
                      onBlur={(e) => Number(e.target.value) !== D && salvarMeta({ duracao: Number(e.target.value) })}
                      onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
                    />
                    s
                  </span>
                </label>
                <label className="campo-prop">
                  <span>Formato</span>
                  <select value={projeto.formato || '16:9'} onChange={(e) => salvarMeta({ formato: e.target.value })}>
                    {Object.entries(FORMATOS).map(([id, nome]) => (
                      <option key={id} value={id}>
                        {id} · {nome}
                      </option>
                    ))}
                  </select>
                </label>
                {(kits.length > 0 || projeto.kit) && (
                  <label className="campo-prop">
                    <span>Kit</span>
                    <select value={projeto.kit || ''} onChange={(e) => salvarMeta({ kit: e.target.value || null })}>
                      <option value="">sem kit</option>
                      {kits.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nome}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="menu-info">
                  {projeto.largura}×{projeto.altura} · {projeto.fps} fps · {projeto.clipes.length} clipes
                </div>
              </div>
            </>
          )}
        </div>
        <div className="topo-dir">
          <div className="menu-agentes">
            <button
              className={`botao botao-agentes ${ativo === video ? 'aqui' : 'longe'}`}
              onClick={() => setMenuAgentes((m) => !m)}
              title={ativo === video ? 'Os comandos dos agentes vão para este vídeo' : 'Os agentes estão trabalhando em outro vídeo'}
            >
              {equipe.length ? (
                <span className="pilha-agentes">
                  {equipe.map((a) => (
                    <span key={a.nome} className={`bolinha ${a.status === 'concluido' ? 'cinza' : ''}`} style={a.status === 'concluido' ? undefined : { background: a.cor }}>
                      {a.nome[0]}
                    </span>
                  ))}
                </span>
              ) : (
                <Ic n="robo" />
              )}
              <i className="ponto-aqui" />
            </button>
            {menuAgentes && (
              <>
                <div className="menu-fundo" onPointerDown={() => setMenuAgentes(false)} />
                <div className="menu-pop">
                  <div className="menu-titulo">Agentes neste vídeo</div>
                  {equipe.length === 0 && <div className="menu-vazio">Nenhum agente entrou ainda.</div>}
                  {equipe.map((a) => {
                    const on = a.status !== 'concluido';
                    return (
                      <div key={a.nome} className={`menu-agente ${on ? '' : 'off'}`}>
                        <span className={`bolinha ${on ? '' : 'cinza'}`} style={on ? { background: a.cor } : undefined}>
                          {a.nome[0]}
                        </span>
                        <span className="menu-nome">
                          {a.nome}
                          {a.papel && <small>{a.papel}</small>}
                        </span>
                        <span className="menu-estado">{on ? 'ativo' : 'terminou'}</span>
                      </div>
                    );
                  })}
                  <div className="menu-rodape">
                    {ativo === video ? (
                      <span className="selo-ativo">
                        <Ic n="robo" /> Os comandos dos agentes vêm para cá
                      </span>
                    ) : (
                      <button className="botao primario" onClick={() => (trazerAgentes(), setMenuAgentes(false))} title="Faz os próximos comandos dos agentes editarem este vídeo">
                        <Ic n="robo" /> Trazer agentes para cá
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="grupo-replay">
            {!replay.ativo ? (
              <>
                <button className="botao" onClick={() => iniciarReplay(replay.vel)} title="Reassistir toda a edição desde o início do projeto">
                  <Ic n="replay" /> Replay
                </button>
                <select value={replay.vel} title="Velocidade do replay" onChange={(e) => setReplay((r) => ({ ...r, vel: Number(e.target.value) }))}>
                  {[1, 2, 4, 8].map((v) => (
                    <option key={v} value={v}>
                      {v}×
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <button className="botao ativo" onClick={pararReplay}>
                <Ic n="parar" tam={12} /> Parar replay
              </button>
            )}
          </div>
          <button className={`botao alternar-botao ${seguir ? 'ligado' : ''}`} onClick={() => setSeguir((x) => !x)} title="Seguir agentes: a agulha da timeline vai até onde cada agente está mexendo">
            <Ic n="ver" /> Seguir
          </button>
          <span className={`ao-vivo ${conectado ? 'on' : ''}`} title={conectado ? 'Ao vivo: conectado ao estúdio' : 'Desconectado do estúdio'}>
            <i className="ponto-vivo" />
          </span>
          <button className="botao primario" onClick={exportar}>
            {exportando ? `Exportando ${Math.round((exportacao.progresso || 0) * 100)}%` : <><Ic n="baixar" /> Exportar</>}
          </button>
        </div>
      </header>

      <main className="meio">
        <div className="coluna-esq">
          <div className="abas abas-esq">
            <button className={abaEsq === 'agentes' ? 'on' : ''} onClick={() => setAbaEsq('agentes')}>
              Agentes {ativos.length > 0 && <span className="cont vivo">{ativos.length}</span>}
            </button>
            <button className={abaEsq === 'assets' ? 'on' : ''} onClick={() => setAbaEsq('assets')}>
              Assets <span className="cont">{midia.length}</span>
            </button>
          </div>
          {abaEsq === 'agentes' ? (
            <PainelAgentes lista={listaAgentes} atividade={atividade} planos={planos} edicoes={edicoes} recados={recadosVis} replay={replay.ativo} />
          ) : (
            <PainelAssets projeto={projeto} midia={midia} destaques={destaques} realcar={setRealce} abrir={abrirAsset} adicionarAsset={adicionarAssetEstavel} enviar={enviarAsset} />
          )}
          <PainelVoz projeto={projeto} tempo={Math.round(segAtual * 20) / 20} tocando={tocando} irPara={irPara} />
        </div>

        <section className="centro">
          <div className="centro-topo">
          <div className="palco" onDragOver={(e) => e.dataTransfer.types.includes('application/x-asset') && e.preventDefault()} onDrop={(e) => soltarAsset(e)}>
            <div className={`tela ${replay.ativo ? 'em-replay' : ''}`} ref={telaRef} style={{ '--ar': projeto.largura / projeto.altura }}>
              <Player
                ref={playerRef}
                component={Video}
                inputProps={propsVideo}
                durationInFrames={totalFrames}
                fps={projeto.fps}
                compositionWidth={projeto.largura}
                compositionHeight={projeto.altura}
                style={{ width: '100%', height: '100%' }}
                loop
                clickToPlay={false}
                doubleClickToFullscreen={false}
                spaceKeyToPlayOrPause={false}
                playbackRate={taxa}
                acknowledgeRemotionLicense
              />
              {replay.ativo && (
                <div className="faixa-replay">
                  <span className="rec"><Ic n="gravando" tam={12} /> REPLAY {replay.vel}×</span>
                  <span>
                    ação {replay.pos} de {replay.total}
                  </span>
                  <span className="replay-barra">
                    <i style={{ width: `${(replay.pos / Math.max(1, replay.total)) * 100}%` }} />
                  </span>
                </div>
              )}
            </div>
          </div>
          {mostrarCodigo && (
            <PainelCodigo
              projeto={projeto}
              destaques={destaques}
              removendo={removendo}
              selecionado={selecionado}
              selecionar={setSelecionado}
              tempo={Math.round(segAtual * 10) / 10}
              seguir={seguir}
              fechar={fecharCodigo}
            />
          )}
          </div>
          <div className="transporte">
            <button onClick={() => irPara(0)} title="Início (Home)">
              <Ic n="inicio" tam={15} />
            </button>
            <button className="play" onClick={() => playerRef.current?.toggle()} title="Tocar / pausar (espaço)">
              {tocando ? <Ic n="pausar" tam={16} fill="currentColor" /> : <Ic n="tocar" tam={16} fill="currentColor" />}
            </button>
            <span className="tempo">
              {tempoVideo(segAtual)} <em>/ {tempoVideo(D)}</em>
            </span>
            <span className="frame">frame {frame}</span>
            {taxa !== 1 && <span className="taxa">{taxa > 0 ? '▶' : '◀'} {Math.abs(taxa)}×</span>}
            <button className={`botao-codigo ${mostrarCodigo ? 'on' : ''}`} onClick={() => setMostrarCodigo((v) => !v)} title="Mostrar o vídeo como código">
              <Ic n="codigo" /> Código
            </button>
          </div>
        </section>

        <aside className="painel direita">
          <div className={`bloco registro ${registroMin ? 'minimizado' : ''}`}>
            <div className="abas">
              <button className={aba === 'registro' ? 'on' : ''} onClick={() => (setAba('registro'), setRegistroMin(false))}>
                Registro <span className="cont">{log.length}</span>
              </button>
              <button className={aba === 'atividade' ? 'on' : ''} onClick={() => (setAba('atividade'), setRegistroMin(false))}>
                Atividade
              </button>
              <button className="minimizar" onClick={() => setRegistroMin((m) => !m)} title={registroMin ? 'Mostrar o registro' : 'Minimizar o registro (mais espaço para as propriedades)'}>
                <Ic n="abrir_menu" tam={14} style={{ transform: registroMin ? 'rotate(180deg)' : 'none' }} />
              </button>
            </div>
            {!registroMin && (aba === 'registro' ? <Registro log={log} agentes={agentes} /> : <Atividade log={log} agentes={agentes} />)}
          </div>
          <div className="bloco props">
            <h3>{selecionado ? 'Propriedades · selecionado' : 'Propriedades'}</h3>
            <Inspetor
              clipe={clipeInspetor}
              D={D}
              midia={midia}
              editar={editarSel}
              remover={(id) => (selecaoRef.current.length > 1 ? removerSel() : remover(id))}
              duplicar={() => duplicarSel()}
              irPara={irPara}
              tempo={segAtual}
              nSel={selecao.length}
              estilos={estilos}
              salvarEstilo={salvarEstilo}
              pedir={(c) => setPedido({ clipe: c, para: 'Revisor', texto: '' })}
              ultimaMudanca={clipeInspetor && mudancas[clipeInspetor.id]}
              projeto={projeto}
              agentes={agentes}
              enviarMidia={enviarMidia}
            />
          </div>
        </aside>
      </main>

      <Timeline
        selecao={selecao}
        selecionarLista={selecionarLista}
        abrirMenu={(e, id) => {
          e.preventDefault();
          if (id && !selecaoRef.current.includes(id)) setSelecionado(id);
          setMenuCtx({ x: e.clientX, y: e.clientY, id });
        }}
        alternarMarcador={alternarMarcador}
        removerMarcador={removerMarcador}
        estadoTrilha={estadoTrilha}
        comentar={comentar}
        salvarComentarios={salvarComentarios}
        aplicarTransicao={aplicarTransicao}
        abrirVersoes={abrirVersoes}
        agrupar={agrupar}
        dividir={dividir}
        aparar={aparar}
        duplicar={duplicar}
        remover={remover}
        projeto={projeto}
        frame={frame}
        irPara={irPara}
        selecionado={selecionado}
        selecionar={setSelecionado}
        editarLocal={editarLocal}
        editar={editar}
        arrastandoRef={arrastandoRef}
        destaques={destaques}
        removendo={removendo}
        nascendo={nascendo}
        fantasmas={fantasmas}
        agentes={agentes}
        adicionar={adicionar}
        alternarTrilha={alternarTrilha}
        interagiu={interagiu}
        desfazer={desfazer}
        refazer={refazer}
        realce={realce}
        soltarAsset={soltarAsset}
      />

      <Selecao
        telaRef={telaRef}
        projeto={projeto}
        selecao={selecao}
        abrirMenu={(e, id) => {
          e.preventDefault();
          if (id && !selecaoRef.current.includes(id)) setSelecionado(id);
          setMenuCtx({ x: e.clientX, y: e.clientY, id });
        }}
        selecionado={selecionado}
        selecionar={setSelecionado}
        destaques={destaques}
        editarLocal={editarLocal}
        editar={editar}
        interagiu={interagiu}
        arrastandoRef={arrastandoRef}
      />

      <div className="camada-cursores">
        <svg className="linhas-recado">
          {linhasRecado.map((l) => {
            const a = pontoDe(l.de);
            const b = pontoDe(l.para);
            if (!a || !b) return null;
            const cor = agentes[l.de]?.cor || '#fff';
            const mx = (a.x + b.x) / 2;
            const my = Math.min(a.y, b.y) - 60;
            return (
              <g key={l.id}>
                <path d={`M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}`} stroke={cor} strokeWidth="2.5" fill="none" className="linha-recado" />
                <circle cx={b.x} cy={b.y} r="7" fill={cor} className="alvo-recado" />
              </g>
            );
          })}
        </svg>
        {Object.entries(pranchetas).map(([nome, p]) => (
          <Prancheta key={nome + p.inicio} agente={nome} cor={agentes[nome]?.cor || '#fff'} {...p} fechar={() => setPranchetas((x) => (x[nome]?.inicio === p.inicio ? (({ [nome]: _, ...r }) => r)(x) : x))} />
        ))}
        {Object.entries(cursores).map(([nome, c]) => {
          const cor = agentes[nome]?.cor || '#fff';
          return (
            <div
              key={nome}
              className={`cursor ${c.arrastando ? 'arrastando' : ''}`}
              style={{ transform: `translate(${c.x}px, ${c.y}px)`, transitionDuration: `${c.dur ?? 0}ms`, opacity: c.visivel ? 1 : 0, '--cor': cor }}
            >
              {c.clique && <span key={c.clique} className="onda" />}
              <svg width="24" height="24" viewBox="0 0 24 24">
                {/* cursor do Fluent UI Icons (Microsoft, licença MIT): miolo na cor do agente + contorno escuro */}
                <path d="M5.5 3.48349C5.5 2.23523 6.93571 1.5331 7.92098 2.29951L21.4353 12.8119C22.5626 13.6887 21.9425 15.4958 20.5143 15.4958H13.6619C13.1574 15.4958 12.6806 15.7267 12.3676 16.1224L8.17661 21.4226C7.2945 22.5382 5.5 21.9145 5.5 20.4923L5.5 3.48349Z" fill={cor} />
                <path d="M5.5 3.48349C5.5 2.23523 6.93571 1.5331 7.92098 2.29951L21.4353 12.8119C22.5626 13.6887 21.9425 15.4958 20.5143 15.4958H13.6619C13.1574 15.4958 12.6806 15.7267 12.3676 16.1224L8.17661 21.4226C7.2945 22.5382 5.5 21.9145 5.5 20.4923L5.5 3.48349ZM20.5143 13.9958L7 3.48349L7 20.4923L11.191 15.192C11.7884 14.4365 12.6987 13.9958 13.6619 13.9958H20.5143Z" fill="#0b0b10" />
              </svg>
              <span className="cursor-nome">{nome}</span>
              {c.bolha && (
                <span className={`cursor-bolha ${c.bolhaTipo === 'recado' ? 'recado' : ''}`}>
                  {c.bolhaTipo && <Ic n={c.bolhaTipo} tam={12} className="bolha-ic" />}
                  {c.bolha}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {painelExport && (
        <div className="modal-fundo" onPointerDown={(e) => e.target === e.currentTarget && !exportando && setPainelExport(false)}>
          <div className="modal">
            <h2>Exportar vídeo</h2>
            <p className="modal-sub">
              MP4 (H.264) · {projeto.largura}×{projeto.altura} · {projeto.fps} fps · {D}s
            </p>
            {exportacao.estado === 'parado' && <p className="vazio">Iniciando…</p>}
            {exportando && (
              <>
                <div className="exp-etapa">
                  {ROTULO_EXPORT[exportacao.estado]} <span>{exportacao.detalhe}</span>
                </div>
                <div className="exp-barra">
                  <i style={{ width: `${Math.round((exportacao.progresso || 0) * 100)}%` }} />
                </div>
                <div className="exp-num">{Math.round((exportacao.progresso || 0) * 100)}%</div>
                <p className="dica">Pode continuar editando; a exportação usa o projeto como estava quando você clicou.</p>
              </>
            )}
            {exportacao.estado === 'erro' && <p className="erro">{exportacao.erro}</p>}
            {exportacao.estado === 'pronto' && exportacao.arquivo && (
              <>
                <video className="exp-video" src={urlExport(exportacao.arquivo)} controls />
                <p className="dica">
                  Salvo em <b>videos/{video}/exportacoes/{exportacao.arquivo}</b>
                  {exportacao.fim && exportacao.inicio ? ` · levou ${Math.round((exportacao.fim - exportacao.inicio) / 1000)}s` : ''}
                </p>
              </>
            )}
            <div className="modal-acoes">
              {exportacao.estado === 'pronto' && (
                <a className="botao primario" href={`${urlExport(exportacao.arquivo)}?baixar`} download={exportacao.arquivo}>
                  <Ic n="baixar" /> Baixar MP4
                </a>
              )}
              {(exportacao.estado === 'pronto' || exportacao.estado === 'erro') && (
                <button
                  className="botao"
                  onClick={async () => {
                    const r = await (await fetch(`/api/exportar?video=${encodeURIComponent(video)}`, { method: 'POST' })).json();
                    if (!r.ok) avisar(r.erro);
                  }}
                >
                  Exportar de novo
                </button>
              )}
              <button className="botao" onClick={() => setPainelExport(false)}>
                {exportando ? 'Esconder' : 'Fechar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {menuCtx && (
        <>
          <div className="menu-fundo" onPointerDown={() => setMenuCtx(null)} onContextMenu={(e) => (e.preventDefault(), setMenuCtx(null))} />
          <div className="menu-pop menu-ctx" style={{ left: Math.min(menuCtx.x, window.innerWidth - 230), top: Math.min(menuCtx.y, window.innerHeight - 40 - itensMenu.length * 30) }}>
            {itensMenu.map((it, i) =>
              it === null ? (
                <hr key={i} />
              ) : (
                it && (
                  <button key={it[0]} onClick={() => (setMenuCtx(null), it[2]())}>
                    <Ic n={it[1]} /> {it[0]}
                    {it[3] && <kbd>{it[3]}</kbd>}
                  </button>
                )
              ),
            )}
          </div>
        </>
      )}

      {pedido && (
        <div className="modal-fundo" onPointerDown={(e) => e.target === e.currentTarget && setPedido(null)}>
          <div className="modal modal-pedido">
            <h2>Pedir ao agente</h2>
            <p className="modal-sub">{pedido.clipe ? `Sobre o clipe ${pedido.clipe.id} · "${pedido.clipe.nome}"` : `Sobre o vídeo, em ${t1(segAtual)}`}</p>
            <label className="campo-prop">
              <span>Para</span>
              <select value={pedido.para} onChange={(e) => setPedido({ ...pedido, para: e.target.value })}>
                <option value="">qualquer agente</option>
                {['Revisor', 'Arte', 'Roteirista', 'Animador', 'Sonoplasta', 'Locutor'].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <textarea autoFocus rows={4} placeholder="ex.: deixe este texto mais curto e com mais destaque" value={pedido.texto} onChange={(e) => setPedido({ ...pedido, texto: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && enviarPedido()} />
            <p className="dica">O pedido fica marcado na timeline. Depois diga ao Claude, no chat: “atende os pedidos do estúdio”.</p>
            <div className="modal-acoes">
              <button className="botao primario" onClick={enviarPedido} disabled={!pedido.texto.trim()}>
                <Ic n="pedir" /> Salvar pedido
              </button>
              <button className="botao" onClick={() => setPedido(null)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}

      {versoes && (
        <div className="modal-fundo" onPointerDown={(e) => e.target === e.currentTarget && setVersoes(null)}>
          <div className="modal modal-versoes">
            <h2>Versões</h2>
            <p className="modal-sub">Cada edição guarda a versão anterior (desta sessão do estúdio). Clique para voltar a ela.</p>
            {versoes.carregando && <p className="vazio">Carregando…</p>}
            {!versoes.carregando && !versoes.lista.length && <p className="vazio">Nenhuma versão anterior ainda.</p>}
            <div className="grade-versoes">
              {versoes.lista.map((v) => (
                <button key={v.indice} className="versao" onClick={() => restaurar(v.indice)} title="Voltar a esta versão">
                  <div className="versao-mini" style={{ aspectRatio: `${v.projeto.largura} / ${v.projeto.altura}` }}>
                    <Thumbnail
                      component={Video}
                      inputProps={{ projeto: v.projeto, midiaBase: baseMidia(video), semAudio: true, miniatura: true }}
                      compositionWidth={v.projeto.largura}
                      compositionHeight={v.projeto.altura}
                      frameToDisplay={Math.min(Math.round(segAtual * v.projeto.fps), Math.round(v.projeto.duracao * v.projeto.fps) - 1)}
                      durationInFrames={Math.max(1, Math.round(v.projeto.duracao * v.projeto.fps))}
                      fps={v.projeto.fps}
                      style={{ width: '100%', height: '100%' }}
                      acknowledgeRemotionLicense
                    />
                  </div>
                  <span className="versao-info">
                    <b style={{ color: agentes[v.por]?.cor }}>{v.por || '—'}</b> {v.acao || ''}
                    <em>{v.ts ? new Date(v.ts).toLocaleTimeString('pt-BR', { hour12: false }) : ''} · {v.clipes} clipes</em>
                  </span>
                </button>
              ))}
            </div>
            <div className="modal-acoes">
              <button className="botao" onClick={() => setVersoes(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" key={toast.ts}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
