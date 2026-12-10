// Composição Remotion: desenha o vídeo a partir do projeto (clipes por trilha).
// Cada elemento visível leva data-clipe="<id>" para o editor poder selecioná-lo.
import React, { createContext, useContext } from 'react';
import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, interpolateColors, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { registrarFonteLocal, usarFonte } from './fontes.js';
import { KITS } from './kits.gerado.js';
import { Camada3D } from './Cena3D.jsx';

const ORDEM = ['fundo', 'cena3d', 'objetos3d', 'camera', 'formas', 'personagens', 'texto', 'graficos', 'legendas', 'efeitos'];
const TRILHAS_3D = ['cena3d', 'objetos3d', 'camera'];
const DESTAQUE_PADRAO = '#FFD23F';
const ALERTA_PADRAO = '#FF4D4D';

// Marcação nos textos: *palavra* = cor de destaque, !palavra! = cor de alerta.
// Só conta quando a marca começa no início ou depois de um espaço ("Cuidado!" continua normal).
const RE_MARCA = /(^|\s)(?:\*([^*\s][^*]*?)\*|!([^!\s][^!]*?)!)(?=[\s.,;:?!…"»”)]|$)/g;
export function partesMarcadas(texto) {
  const out = [];
  let ultimo = 0;
  texto = String(texto);
  texto.replace(RE_MARCA, (m, antes, dest, alerta, pos) => {
    const ini = pos + antes.length;
    if (ini > ultimo) out.push({ t: texto.slice(ultimo, ini) });
    out.push({ t: dest ?? alerta, tipo: dest != null ? 'destaque' : 'alerta' });
    ultimo = pos + m.length;
    return m;
  });
  if (ultimo < texto.length) out.push({ t: texto.slice(ultimo) });
  return out;
}
function TextoMarcado({ texto, corDestaque = DESTAQUE_PADRAO, corAlerta = ALERTA_PADRAO }) {
  return partesMarcadas(texto).map((p, i) => (p.tipo ? <span key={i} style={{ color: p.tipo === 'destaque' ? corDestaque : corAlerta }}>{p.t}</span> : <React.Fragment key={i}>{p.t}</React.Fragment>));
}
const FONTE = "'Inter', 'Segoe UI', system-ui, sans-serif";
// Endereço da pasta de mídia do vídeo (no editor: /v/<slug>/midia/; na exportação: http://localhost:<porta>/v/<slug>/midia/)
const BaseMidia = createContext('/midia/');
const useMidia = () => {
  const base = useContext(BaseMidia);
  return (arq) => base + encodeURIComponent(arq);
};

function useEntradaSaida(duracaoFrames, animacao) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bouncy = animacao === 'pop';
  const entrada = spring({ frame, fps, config: bouncy ? { damping: 9, stiffness: 160 } : { damping: 200 }, durationInFrames: bouncy ? undefined : 18 });
  const saida = interpolate(frame, [duracaoFrames - 8, duracaoFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return { frame, fps, entrada, saida };
}

function transformDe(animacao, entrada, frame, fps) {
  switch (animacao) {
    case 'subir':
      return { opacity: entrada, transform: `translateY(${(1 - entrada) * 60}px)` };
    case 'descer':
      return { opacity: entrada, transform: `translateY(${(entrada - 1) * 60}px)` };
    case 'pop':
      return { opacity: Math.min(1, entrada * 2), transform: `scale(${entrada})` };
    case 'deslizar':
      return { opacity: entrada, transform: `translateX(${(1 - entrada) * -240}px)` };
    case 'flutuar':
      return { opacity: entrada, transform: `translateY(${Math.sin((frame / fps) * Math.PI) * 18}px)` };
    case 'girar':
      return { opacity: entrada, transform: `rotate(${(1 - entrada) * -180}deg) scale(${entrada})` };
    case 'nenhuma':
      return {};
    case 'fade':
    default:
      return { opacity: entrada };
  }
}

// ---------- keyframes, transformação geral e transições (valem para qualquer clipe) ----------
export const CURVAS = {
  linear: (p) => p,
  suave: Easing.inOut(Easing.cubic),
  entrada: Easing.in(Easing.cubic),
  saida: Easing.out(Easing.cubic),
  elastico: Easing.out(Easing.elastic(1.2)),
  salto: Easing.out(Easing.bounce),
  degrau: (p) => (p < 1 ? 0 : 1),
};
const ehCor = (v) => typeof v === 'string' && /^(#|rgb|hsl)/i.test(v);
// props.chaves = { campo: [{ t (s, desde o início do clipe), v, curva }] }
export function valorNaChave(lista, t) {
  const ks = [...lista].sort((a, b) => a.t - b.t);
  if (!ks.length) return undefined;
  if (t <= ks[0].t) return ks[0].v;
  const ult = ks[ks.length - 1];
  if (t >= ult.t) return ult.v;
  let i = 0;
  while (ks[i + 1].t < t) i++;
  const a = ks[i];
  const b = ks[i + 1];
  const p = (CURVAS[a.curva] || CURVAS.suave)(Math.min(1, Math.max(0, (t - a.t) / Math.max(1e-6, b.t - a.t))));
  if (typeof a.v === 'number' && typeof b.v === 'number') return a.v + (b.v - a.v) * p;
  if (ehCor(a.v) && ehCor(b.v)) return interpolateColors(p, [0, 1], [a.v, b.v]);
  return p < 0.5 ? a.v : b.v;
}
export function propsNoTempo(props, t) {
  const ch = props?.chaves;
  if (!ch || typeof ch !== 'object') return props || {};
  const out = { ...props };
  for (const [k, lista] of Object.entries(ch)) if (Array.isArray(lista) && lista.length) out[k] = valorNaChave(lista, t);
  return out;
}

const Transformacao = createContext(null);

// transição de entrada/saída: props.transEntrada / transSaida = fade | deslizar | subir | zoom | flash | glitch | desfoque; transDur em s
export const TRANSICOES = ['fade', 'deslizar', 'subir', 'zoom', 'flash', 'glitch', 'desfoque'];
function estiloTransicao(tipo, k, frame) {
  // k: 0 = escondido, 1 = normal
  const i = 1 - k;
  switch (tipo) {
    case 'fade':
      return { op: k };
    case 'deslizar':
      return { op: Math.min(1, k * 1.5), tr: `translateX(${i * -320}px)` };
    case 'subir':
      return { op: Math.min(1, k * 1.5), tr: `translateY(${i * 160}px)` };
    case 'zoom':
      return { op: k, tr: `scale(${0.4 + 0.6 * k})` };
    case 'desfoque':
      return { op: k, filtro: `blur(${i * 24}px)` };
    case 'glitch': {
      const j = i > 0.02 ? (random(`g${frame}`) - 0.5) * 80 * i : 0;
      return { op: k > 0.05 ? 1 : 0, tr: `translateX(${j}px) skewX(${j * 0.2}deg)`, filtro: i > 0.02 ? `hue-rotate(${i * 180}deg) saturate(${1 + i * 3})` : undefined };
    }
    case 'flash':
      return { op: k > 0.5 ? 1 : 0, flash: Math.max(0, 1 - Math.abs(k - 0.5) * 2) };
    default:
      return {};
  }
}

function Posicionado({ x = 50, y = 50, children, style }) {
  const tf = useContext(Transformacao);
  let transform = 'translate(-50%, -50%)';
  let opacity = style?.opacity;
  let filter;
  if (tf) {
    if (tf.tr) transform += ` ${tf.tr}`;
    if (tf.rotacao) transform += ` rotate(${tf.rotacao}deg)`;
    if (tf.escala != null && tf.escala !== 1) transform += ` scale(${tf.escala})`;
    if (tf.op != null) opacity = (opacity ?? 1) * tf.op;
    filter = tf.filtro;
  }
  return <div style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, ...style, transform, opacity, filter }}>{children}</div>;
}

// Envolve cada clipe: aplica keyframes, rotação/escala/opacidade gerais e transições
function Clipe({ c, C, dur }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const props = propsNoTempo(c.props || {}, frame / fps);
  const td = Math.max(1, Math.round((props.transDur ?? 0.5) * fps));
  let tr = {};
  if (props.transEntrada && frame < td) tr = estiloTransicao(props.transEntrada, frame / td, frame);
  else if (props.transSaida && frame > dur - td) tr = estiloTransicao(props.transSaida, Math.max(0, (dur - frame) / td), frame);
  const geral = c.tipo !== 'forma'; // a forma já tem rotação e opacidade próprias
  const tf = {
    rotacao: geral ? props.rotacao : 0,
    escala: props.escala,
    op: (geral && props.opacidade != null ? props.opacidade : 1) * (tr.op ?? 1),
    tr: tr.tr,
    filtro: tr.filtro,
  };
  const telaCheia = c.tipo === 'fundo' || c.tipo === 'efeito';
  const conteudo = <C id={c.id} props={props} duracaoFrames={dur} inicio={c.inicio} />;
  return (
    <>
      {telaCheia ? (
        <AbsoluteFill style={{ pointerEvents: 'none', opacity: tf.op, transform: [tf.tr, tf.escala != null && tf.escala !== 1 ? `scale(${tf.escala})` : ''].filter(Boolean).join(' ') || undefined, filter: tf.filtro }}>{conteudo}</AbsoluteFill>
      ) : (
        <Transformacao.Provider value={tf}>{conteudo}</Transformacao.Provider>
      )}
      {tr.flash > 0 && <AbsoluteFill style={{ background: '#fff', opacity: tr.flash, pointerEvents: 'none' }} />}
    </>
  );
}

function Fundo({ id, props }) {
  const frame = useCurrentFrame();
  const midia = useMidia();
  const { cor = '#101018', cor2, angulo = 135, brilho = false, imagem } = props;
  const bg = cor2 ? `linear-gradient(${angulo}deg, ${cor}, ${cor2})` : cor;
  const desloc = Math.sin(frame / 45) * 8;
  return (
    <AbsoluteFill data-clipe={id} style={{ background: bg, pointerEvents: 'none' }}>
      {imagem && <Img src={midia(imagem)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      {brilho && <AbsoluteFill style={{ background: `radial-gradient(circle at ${50 + desloc}% ${40 - desloc}%, rgba(255,255,255,0.28), transparent 55%)` }} />}
    </AbsoluteFill>
  );
}

function Forma({ id, props, duracaoFrames }) {
  const { forma = 'circulo', cor = '#ffffff', x = 50, y = 50, largura = 300, altura, rotacao = 0, opacidade = 1, animacao = 'pop', borda } = props;
  const { frame, fps, entrada, saida } = useEntradaSaida(duracaoFrames, animacao);
  const h = altura ?? largura;
  const raio = forma === 'circulo' ? '50%' : forma === 'pilula' ? h / 2 : props.raio ?? 24;
  return (
    <Posicionado x={x} y={y} style={{ opacity: saida * opacidade }}>
      <div style={transformDe(animacao, entrada, frame, fps)}>
        <div
          data-clipe={id}
          style={{ width: largura, height: h, borderRadius: raio, background: borda ? 'transparent' : cor, border: borda ? `${borda}px solid ${cor}` : undefined, transform: `rotate(${rotacao}deg)` }}
        />
      </div>
    </Posicionado>
  );
}

// Boca falando: fala = { desde (s, tempo do VÍDEO do 1º nível), fps (níveis por segundo), niveis ("0"–"9" por amostra), passo (quadros de boca por segundo, padrão 12: movimento de recorte) }
function aberturaDaBoca(fala, t) {
  if (!fala?.niveis) return 0;
  const passo = fala.passo ?? 12;
  const tq = Math.floor(t * passo + 1e-6) / passo;
  const i = Math.round((tq - (fala.desde ?? 0)) * (fala.fps ?? 30));
  const v = parseInt(fala.niveis[i] ?? '0', 36);
  return Number.isFinite(v) ? Math.min(1, v / 9) : 0;
}

// Cabeça em peças sobre o corpo: cabeca = { topo, queixo, boca?, x, y (centro, % da LARGURA do corpo), largura (% do corpo), giro (graus), abre (% da largura da cabeça que o queixo desce com a boca toda aberta) }
// As três imagens têm a mesma tela e já vêm alinhadas; o queixo desce conforme a fala.
function Cabeca({ cabeca, tamanho, nivel, frame }) {
  const midia = useMidia();
  const { topo, queixo, boca, x = 50, y = 25, largura = 40, giro = 0, abre = 6 } = cabeca;
  const w = (tamanho * largura) / 100;
  const desce = (abre / 100) * w * nivel;
  const mexe = Math.sin(frame / 19) * 1.1;
  const camada = { position: 'absolute', left: 0, top: 0, width: '100%', display: 'block' };
  return (
    <div style={{ position: 'absolute', left: `${x}%`, top: (tamanho * y) / 100, width: w, transform: `translate(-50%, -50%) rotate(${giro + mexe}deg)`, transformOrigin: '50% 70%' }}>
      {boca && <Img src={midia(boca)} style={camada} />}
      {queixo && <Img src={midia(queixo)} style={{ ...camada, transform: `translateY(${desce}px)` }} />}
      <Img src={midia(topo)} style={{ position: 'relative', width: '100%', display: 'block', filter: 'drop-shadow(0 3px 2px rgba(0,0,0,0.35))' }} />
    </div>
  );
}

function Personagem({ id, props, duracaoFrames, inicio = 0 }) {
  const { emoji = '⭐', imagem, tamanho = 220, x = 50, y = 50, animacao = 'pop', cabeca, fala, corte = false, balanco: amplitude = 3, espelhar = false, contorno } = props;
  const midia = useMidia();
  const { frame, fps, entrada, saida } = useEntradaSaida(duracaoFrames, animacao);
  const balanco = animacao === 'flutuar' ? 0 : Math.sin(frame / 12) * amplitude;
  const nivel = cabeca ? aberturaDaBoca(fala, inicio + frame / fps) : 0;
  // contorno: borda de papel recortado (px), feita com sombras duras em volta da silhueta
  const borda = contorno ? [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([a, b]) => `drop-shadow(${(a * contorno).toFixed(1)}px ${(b * contorno).toFixed(1)}px 0 #F3F1EC)`).join(' ') + ' ' : '';
  return (
    <Posicionado x={x} y={y} style={{ opacity: corte ? 1 : saida }}>
      <div style={transformDe(animacao, entrada, frame, fps)}>
        <div data-clipe={id} style={{ transform: `rotate(${balanco}deg)${espelhar ? ' scaleX(-1)' : ''}`, filter: `${borda}drop-shadow(0 18px 30px rgba(0,0,0,0.35))` }}>
          {imagem ? (
            cabeca ? (
              <div style={{ position: 'relative', width: tamanho }}>
                <Img src={midia(imagem)} style={{ width: tamanho, display: 'block' }} />
                <Cabeca cabeca={cabeca} tamanho={tamanho} nivel={nivel} frame={frame} />
              </div>
            ) : (
              <Img src={midia(imagem)} style={{ width: tamanho, display: 'block' }} />
            )
          ) : (
            <div style={{ fontSize: tamanho, lineHeight: 1 }}>{emoji}</div>
          )}
        </div>
      </div>
    </Posicionado>
  );
}

function Texto({ id, props, duracaoFrames }) {
  const { width: W } = useVideoConfig();
  const { texto = 'Texto', cor = '#ffffff', tamanho = 96, peso = 800, x = 50, y = 50, animacao = 'subir', alinhamento = 'center', largura = Math.round(W * 0.8), fundo, destaque, fonte, maiusculas, contorno, corDestaque, corAlerta } = props;
  const familia = usarFonte(fonte);
  const { frame, fps, entrada, saida } = useEntradaSaida(duracaoFrames, animacao);
  let conteudo = String(texto);
  let anim = transformDe(animacao, entrada, frame, fps);
  if (animacao === 'digitar') {
    const n = Math.floor(interpolate(frame, [0, Math.max(1, conteudo.length * 1.6)], [0, conteudo.length], { extrapolateRight: 'clamp' }));
    conteudo = conteudo.slice(0, n);
    anim = {};
  }
  let render = <TextoMarcado texto={conteudo} corDestaque={corDestaque} corAlerta={corAlerta} />;
  if (destaque && destaque.palavra && conteudo.includes(destaque.palavra)) {
    const [a, ...resto] = conteudo.split(destaque.palavra);
    render = (
      <>
        {a}
        <span style={{ color: destaque.cor || '#ffd166' }}>{destaque.palavra}</span>
        {resto.join(destaque.palavra)}
      </>
    );
  }
  return (
    <Posicionado x={x} y={y} style={{ opacity: saida, width: largura }}>
      <div style={{ ...anim, textAlign: alinhamento }}>
        <div
          data-clipe={id}
          style={{
            display: 'inline-block',
            fontFamily: familia || FONTE,
            fontSize: tamanho,
            fontWeight: peso,
            color: cor,
            textAlign: alinhamento,
            lineHeight: 1.08,
            letterSpacing: familia ? '0' : '-0.02em',
            whiteSpace: 'pre-wrap',
            textTransform: maiusculas ? 'uppercase' : undefined,
            ...(contorno ? { WebkitTextStroke: `${Math.max(2, tamanho * 0.09)}px ${contorno === true ? '#000' : contorno}`, paintOrder: 'stroke fill' } : {}),
            ...(fundo ? { background: fundo, padding: '0.25em 0.5em', borderRadius: '0.4em' } : {}),
          }}
        >
          {conteudo ? render : '​'}
        </div>
      </div>
    </Posicionado>
  );
}

function Legenda(props) {
  return (props.props.estilo || 'caixa') === 'viral' ? <LegendaViral {...props} /> : <LegendaCaixa {...props} />;
}

function LegendaCaixa({ id, props, duracaoFrames }) {
  const { width: W } = useVideoConfig();
  const { texto = 'Legenda', cor = '#ffffff', fundo = 'rgba(0,0,0,0.65)', tamanho = 48, y = 88, peso = 600, fonte, corDestaque, corAlerta } = props;
  const familia = usarFonte(fonte);
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, 5, duracaoFrames - 5, duracaoFrames], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <Posicionado x={50} y={y} style={{ opacity: o, width: Math.round(W * 0.9), textAlign: 'center' }}>
      <span
        data-clipe={id}
        style={{ display: 'inline-block', fontFamily: familia || FONTE, fontSize: tamanho, fontWeight: peso, color: cor, background: fundo, padding: '0.2em 0.55em', borderRadius: 10, lineHeight: 1.3, whiteSpace: 'pre-wrap' }}
      >
        {texto ? <TextoMarcado texto={texto} corDestaque={corDestaque} corAlerta={corAlerta} /> : '​'}
      </span>
    </Posicionado>
  );
}

// Legenda de vídeo curto: palavras grandes, contorno grosso, pop na entrada e a palavra falada em destaque.
function LegendaViral({ id, props, duracaoFrames }) {
  const { width: W, height: H, fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const base = Math.min(W, H);
  const {
    texto = 'Legenda',
    cor = '#ffffff',
    tamanho = Math.round(base * 0.085),
    y = H > W ? 72 : 80,
    peso = 900,
    fonte = 'Montserrat',
    maiusculas = true,
    contorno = '#000000',
    sombra = true,
    corDestaque = DESTAQUE_PADRAO,
    corAlerta = ALERTA_PADRAO,
    corFalada,
    revelar = false,
    tempos,
    fundo,
    largura = Math.round(W * 0.86),
  } = props;
  const familia = usarFonte(fonte);
  const t = frame / fps;
  const pop = spring({ frame, fps, config: { damping: 12, stiffness: 220, mass: 0.6 } });
  const saida = interpolate(frame, [duracaoFrames - 3, duracaoFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // palavras com marcação, na ordem
  const palavras = [];
  for (const p of partesMarcadas(String(texto))) for (const w of p.t.split(/(\s+)/)) if (w) palavras.push({ w, tipo: p.tipo, espaco: /^\s+$/.test(w) });
  let n = -1;
  const ativa = Array.isArray(tempos) ? tempos.reduce((a, ti, i) => (t >= ti ? i : a), 0) : -1;
  return (
    <Posicionado x={50} y={y} style={{ width: largura, textAlign: 'center', opacity: saida }}>
      <div
        data-clipe={id}
        style={{
          display: 'inline-block',
          fontFamily: familia || FONTE,
          fontSize: tamanho,
          fontWeight: peso,
          lineHeight: 1.05,
          color: cor,
          textTransform: maiusculas ? 'uppercase' : undefined,
          transform: `scale(${0.82 + 0.18 * pop})`,
          ...(contorno ? { WebkitTextStroke: `${Math.max(3, tamanho * 0.12)}px ${contorno}`, paintOrder: 'stroke fill' } : {}),
          textShadow: sombra ? `0 ${tamanho * 0.08}px ${tamanho * 0.2}px rgba(0,0,0,0.55)` : undefined,
          ...(fundo ? { background: fundo, padding: '0.12em 0.4em', borderRadius: '0.2em' } : {}),
          whiteSpace: 'pre-wrap',
        }}
      >
        {palavras.map((p, i) => {
          if (p.espaco) return <React.Fragment key={i}> </React.Fragment>;
          n += 1;
          const k = n;
          const falada = ativa === k;
          const ti = Array.isArray(tempos) ? tempos[k] ?? 0 : 0;
          const visivel = !revelar || !Array.isArray(tempos) || t >= ti;
          const corP = p.tipo === 'destaque' ? corDestaque : p.tipo === 'alerta' ? corAlerta : falada && corFalada ? corFalada : undefined;
          const s = falada && Array.isArray(tempos) && tempos.length > 1 ? 1.06 : 1;
          return (
            <span key={i} style={{ display: 'inline-block', margin: '0 0.09em', color: corP, opacity: visivel ? 1 : 0, transform: `scale(${s})`, transformOrigin: '50% 80%' }}>
              {p.w}
            </span>
          );
        })}
      </div>
    </Posicionado>
  );
}

// Gráficos: contador de passos, rótulo com linha apontando algo e contador numérico.
function Grafico(p) {
  const g = p.props.grafico || 'passos';
  if (g === 'rotulo') return <Rotulo {...p} />;
  if (g === 'contador') return <Contador {...p} />;
  return <Passos {...p} />;
}

function Passos({ id, props, duracaoFrames }) {
  const { width: W, height: H } = useVideoConfig();
  const base = Math.min(W, H);
  const { total = 5, atual = 1, rotulo = 'PASSO', x = 50, y = H > W ? 9 : 10, cor = '#ffffff', corAtiva = DESTAQUE_PADRAO, tamanho = Math.round(base * 0.045), fonte = 'Montserrat', mostrarNumero = true, estilo = 'barras' } = props;
  const familia = usarFonte(fonte);
  if (estilo === 'circulos') return <PassosCirculos id={id} props={props} duracaoFrames={duracaoFrames} />;
  const { frame, fps, entrada, saida } = useEntradaSaida(duracaoFrames, 'descer');
  const enche = interpolate(frame, [6, 22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const n = Math.max(1, Math.min(20, Math.round(total)));
  const larg = tamanho * 1.6;
  return (
    <Posicionado x={x} y={y} style={{ opacity: saida }}>
      <div data-clipe={id} style={{ ...transformDe('descer', entrada, frame, fps), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: tamanho * 0.3, fontFamily: familia || FONTE }}>
        {mostrarNumero && (
          <div style={{ fontSize: tamanho, fontWeight: 800, color: cor, letterSpacing: '0.06em', textShadow: '0 3px 12px rgba(0,0,0,0.5)', whiteSpace: 'nowrap' }}>
            {rotulo ? `${rotulo} ` : ''}
            <span style={{ color: corAtiva }}>{atual}</span>
            <span style={{ opacity: 0.7 }}>/{n}</span>
          </div>
        )}
        <div style={{ display: 'flex', gap: tamanho * 0.22 }}>
          {Array.from({ length: n }).map((_, i) => {
            const k = i + 1;
            const f = k < atual ? 1 : k === atual ? enche : 0;
            return (
              <div key={i} style={{ width: larg, height: tamanho * 0.26, borderRadius: tamanho, background: 'rgba(255,255,255,0.25)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.35)' }}>
                <div style={{ width: `${f * 100}%`, height: '100%', background: k === atual ? corAtiva : cor }} />
              </div>
            );
          })}
        </div>
      </div>
    </Posicionado>
  );
}

// contador em círculos: feitos com ✓, o atual em destaque e um título curto embaixo
function PassosCirculos({ id, props, duracaoFrames }) {
  const { width: W, height: H, fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const u = Math.min(W, H) / 1080;
  const { total = 5, atual = 1, titulo, x = 50, y = H > W ? 13.5 : 12, corAtiva = DESTAQUE_PADRAO, corFeito = '#FFC14D', fonte = 'Montserrat', fonteTitulo, corTitulo, escala = 1, entrada = true } = props;
  const familia = usarFonte(fonte);
  const famTitulo = usarFonte(fonteTitulo || fonte);
  const n = Math.max(1, Math.min(12, Math.round(total)));
  const r = 44 * u * escala;
  const gap = 118 * u * escala;
  const saida = interpolate(frame, [duracaoFrames - 6, duracaoFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const voltaAtras = (k) => { k = Math.min(1, Math.max(0, k)); const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const t = frame / fps;
  const la = Math.min(1, Math.max(0, (t - 0.15) / 0.2));
  return (
    <Posicionado x={x} y={y} style={{ opacity: saida }}>
      <div data-clipe={id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 * u * escala }}>
        <div style={{ display: 'flex', gap: gap - 2 * r }}>
          {Array.from({ length: n }).map((_, i) => {
            const k = i + 1;
            const atualK = k === atual;
            const feito = k < atual;
            const a = entrada ? voltaAtras((t - 0.05 * i) / 0.35) : 1;
            const pop = atualK ? 1 + 0.18 * Math.max(0, 1 - t / 0.25) : 1;
            return (
              <div
                key={i}
                style={{
                  width: 2 * r,
                  height: 2 * r,
                  borderRadius: '50%',
                  transform: `scale(${a * pop})`,
                  background: atualK ? corAtiva : feito ? `${corFeito}e6` : 'rgba(10,18,32,.55)',
                  border: `${4 * u}px solid ${atualK ? corAtiva : feito ? corFeito : 'rgba(255,255,255,.7)'}`,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: familia || FONTE,
                  fontWeight: 800,
                  fontSize: 52 * u * escala,
                  color: atualK || feito ? '#1a0d02' : '#fff',
                  boxShadow: '0 4px 16px rgba(0,0,0,.5)',
                }}
              >
                {feito ? '✓' : k}
              </div>
            );
          })}
        </div>
        {titulo && (
          <div style={{ opacity: la, fontFamily: famTitulo || FONTE, fontWeight: 500, fontSize: 30 * u * escala, letterSpacing: '0.12em', color: corTitulo || corFeito, textShadow: '0 2px 12px rgba(0,0,0,.7)', whiteSpace: 'nowrap', textTransform: 'uppercase' }}>{titulo}</div>
        )}
      </div>
    </Posicionado>
  );
}

function Rotulo({ id, props, duracaoFrames }) {
  const { width: W, height: H } = useVideoConfig();
  const base = Math.min(W, H);
  const { texto = 'Rótulo', x = 70, y = 30, alvoX = 50, alvoY = 50, cor = DESTAQUE_PADRAO, corTexto = '#111111', fundo, borda, tamanho = Math.round(base * 0.04), fonte = 'Montserrat', maiusculas = true, ponto = true } = props;
  const familia = usarFonte(fonte);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const linha = interpolate(frame, [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const pop = spring({ frame: frame - 6, fps, config: { damping: 11, stiffness: 200 } });
  const saida = interpolate(frame, [duracaoFrames - 6, duracaoFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ax = (alvoX / 100) * W;
  const ay = (alvoY / 100) * H;
  const tx = (x / 100) * W;
  const ty = (y / 100) * H;
  const comp = Math.hypot(tx - ax, ty - ay);
  const pulso = 1 + 0.25 * Math.sin(frame / 5);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', opacity: saida }}>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <line x1={ax} y1={ay} x2={tx} y2={ty} stroke={cor} strokeWidth={Math.max(3, base * 0.004)} strokeDasharray={comp} strokeDashoffset={comp * (1 - linha)} strokeLinecap="round" />
        {ponto && <circle cx={ax} cy={ay} r={base * 0.011 * pulso} fill={cor} stroke="#000" strokeOpacity={0.35} strokeWidth={2} />}
      </svg>
      <div style={{ position: 'absolute', left: tx, top: ty, transform: `translate(-50%, -50%) scale(${pop})` }}>
        <div
          data-clipe={id}
          style={{
            pointerEvents: 'auto',
            fontFamily: familia || FONTE,
            fontSize: tamanho,
            fontWeight: 800,
            color: corTexto,
            background: fundo || cor,
            padding: '0.25em 0.6em',
            borderRadius: borda ? '1em' : '0.35em',
            border: borda ? `${Math.max(2, tamanho * 0.05)}px solid ${borda}` : undefined,
            whiteSpace: 'nowrap',
            letterSpacing: '0.03em',
            textTransform: maiusculas ? 'uppercase' : undefined,
            boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
          }}
        >
          {texto}
        </div>
      </div>
    </AbsoluteFill>
  );
}

function Contador({ id, props, duracaoFrames }) {
  const { width: W, height: H } = useVideoConfig();
  const { de = 0, ate = 100, casas = 0, prefixo = '', sufixo = '', x = 50, y = 50, cor = '#ffffff', tamanho = Math.round(Math.min(W, H) * 0.14), fonte = 'Montserrat', peso = 900, duracaoConta } = props;
  const familia = usarFonte(fonte);
  const { frame, fps, entrada, saida } = useEntradaSaida(duracaoFrames, 'pop');
  const fimConta = Math.max(2, Math.round((duracaoConta ?? Math.min(1.5, (duracaoFrames / fps) * 0.7)) * fps));
  const k = interpolate(frame, [0, fimConta], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: (v) => 1 - Math.pow(1 - v, 3) });
  const valor = (de + (ate - de) * k).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  return (
    <Posicionado x={x} y={y} style={{ opacity: saida }}>
      <div data-clipe={id} style={{ ...transformDe('pop', entrada, frame, fps), fontFamily: familia || FONTE, fontSize: tamanho, fontWeight: peso, color: cor, whiteSpace: 'nowrap', textShadow: '0 6px 24px rgba(0,0,0,0.45)', fontVariantNumeric: 'tabular-nums' }}>
        {prefixo}
        {valor}
        {sufixo}
      </div>
    </Posicionado>
  );
}

function Efeito({ id, props }) {
  const frame = useCurrentFrame();
  const { efeito = 'flash', cor = '#ffffff', quantidade = 80, intensidade } = props;
  const { width: W, height: H } = useVideoConfig();
  const base = { pointerEvents: 'none' };
  if (efeito === 'grao') {
    const k = intensidade ?? 0.12;
    return (
      <AbsoluteFill data-clipe={id} style={{ ...base, opacity: Math.min(1, k * 2.5), mixBlendMode: 'overlay' }}>
        <svg width={W} height={H}>
          <filter id={`grao-${id}`}>
            <feTurbulence type="fractalNoise" baseFrequency={0.85} numOctaves={2} seed={frame % 97} stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#grao-${id})`} />
        </svg>
      </AbsoluteFill>
    );
  }
  if (efeito === 'barras') {
    const h = interpolate(frame, [0, 12], [0, (intensidade ?? 0.1) * H], { extrapolateRight: 'clamp' });
    return (
      <AbsoluteFill data-clipe={id} style={base}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h, background: cor === '#ffffff' ? '#000' : cor }} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, background: cor === '#ffffff' ? '#000' : cor }} />
      </AbsoluteFill>
    );
  }
  if (efeito === 'flash') {
    const o = interpolate(frame, [0, 3, 14], [0, 0.9, 0], { extrapolateRight: 'clamp' });
    return <AbsoluteFill data-clipe={id} style={{ ...base, background: cor, opacity: o }} />;
  }
  if (efeito === 'vinheta') {
    return <AbsoluteFill data-clipe={id} style={{ ...base, background: `radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,${intensidade ?? 0.65}) 100%)` }} />;
  }
  if (efeito === 'confete') {
    const cores = props.cores || ['#ff5c8a', '#4cc9f0', '#ffd166', '#06d6a0', '#b388ff'];
    return (
      <AbsoluteFill data-clipe={id} style={{ ...base, overflow: 'hidden' }}>
        {Array.from({ length: quantidade }).map((_, i) => {
          const sx = random(`x${i}`) * 100;
          const vel = 6 + random(`v${i}`) * 10;
          const atraso = random(`d${i}`) * 20;
          const yy = -5 + (frame - atraso) * vel * 0.12;
          const rot = (frame + atraso) * (random(`r${i}`) * 12 - 6);
          const sw = Math.sin((frame + i * 7) / 9) * 3;
          return (
            <div
              key={i}
              style={{ position: 'absolute', left: `${sx + sw}%`, top: `${yy}%`, width: 18, height: 30, background: cores[i % cores.length], transform: `rotate(${rot}deg)`, borderRadius: 4, opacity: frame < atraso ? 0 : 1 }}
            />
          );
        })}
      </AbsoluteFill>
    );
  }
  if (efeito === 'brilhos') {
    return (
      <AbsoluteFill data-clipe={id} style={base}>
        {Array.from({ length: Math.round(quantidade / 4) }).map((_, i) => {
          const s = Math.max(0, Math.sin((frame + random(`b${i}`) * 60) / 20));
          return (
            <div key={i} style={{ position: 'absolute', left: `${random(`bx${i}`) * 100}%`, top: `${random(`by${i}`) * 100}%`, fontSize: 40, opacity: s, transform: `scale(${s})`, color: cor }}>
              ✦
            </div>
          );
        })}
      </AbsoluteFill>
    );
  }
  return null;
}

function ClipeAudio({ props, duracaoFrames }) {
  const { fps } = useVideoConfig();
  const midia = useMidia();
  const { arquivo, volume = 1, fadeIn = 0, fadeOut = 0, corteInicio = 0, mudo = false } = props;
  if (!arquivo) return null;
  const fi = Math.round(fadeIn * fps);
  const fo = Math.round(fadeOut * fps);
  return (
    <Audio
      src={midia(arquivo)}
      trimBefore={Math.round(corteInicio * fps) || undefined}
      volume={(f) => {
        if (mudo) return 0;
        let v = volume;
        if (fi > 0) v *= Math.min(1, f / fi);
        if (fo > 0) v *= Math.min(1, Math.max(0, (duracaoFrames - f) / fo));
        return v;
      }}
    />
  );
}

const COMPONENTES = { fundo: Fundo, forma: Forma, emoji: Personagem, texto: Texto, legenda: Legenda, efeito: Efeito, audio: ClipeAudio, grafico: Grafico };

// fontes com arquivo dentro dos kits: kit.fontes = [{ familia, arquivo }]
function registrarFontesDosKits(midiaBase) {
  const origem = /^https?:/.test(midiaBase) ? new URL(midiaBase).origin : '';
  for (const [id, k] of Object.entries(KITS)) for (const f of k?.fontes || []) if (f?.arquivo && f.familia) registrarFonteLocal(f.familia, `${origem}/kits/${id}/${f.arquivo}`);
}

export function Video({ projeto, midiaBase = '/midia/', semAudio = false, miniatura = false }) {
  const { fps } = useVideoConfig();
  registrarFontesDosKits(midiaBase);
  const ordem = (t) => (t === 'audio' ? 99 : ORDEM.indexOf(t));
  const frameAtual = useCurrentFrame();
  const mudas = projeto?.trilhasEstado || {};
  const visiveis = (projeto?.clipes || []).filter((c) => !c.oculto && !(c.tipo === 'audio' && (semAudio || mudas[c.trilha]?.muda)));
  // 3D: os keyframes são resolvidos aqui (a camada 3D lê as props direto)
  const clipes3d = visiveis
    .filter((c) => TRILHAS_3D.includes(c.trilha))
    .map((c) => (c.props?.chaves ? { ...c, props: propsNoTempo(c.props, frameAtual / fps - c.inicio) } : c));
  const clipes = visiveis.filter((c) => !TRILHAS_3D.includes(c.trilha)).sort((a, b) => ordem(a.trilha) - ordem(b.trilha) || a.inicio - b.inicio);
  const iFundo = clipes.filter((c) => c.trilha === 'fundo').length;
  const camada3d = clipes3d.some((c) => c.trilha === 'cena3d' || c.trilha === 'objetos3d') ? <Camada3D key="__3d" clipes={clipes3d} projeto={projeto} midiaBase={midiaBase} miniatura={miniatura} /> : null;
  return (
    <BaseMidia.Provider value={midiaBase}>
    <AbsoluteFill style={{ background: '#0b0b10', fontFamily: FONTE }}>
      {clipes.slice(0, iFundo).map((c) => desenhar(c, fps))}
      {camada3d}
      {clipes.slice(iFundo).map((c) => desenhar(c, fps))}
    </AbsoluteFill>
    </BaseMidia.Provider>
  );
}

function desenhar(c, fps) {
  const C = COMPONENTES[c.tipo];
  if (!C) return null;
  const de = Math.round(c.inicio * fps);
  const dur = Math.max(1, Math.round(c.duracao * fps));
  return (
    <Sequence key={c.id} from={de} durationInFrames={dur} name={c.nome} layout="none">
      <Clipe c={c} C={C} dur={dur} />
    </Sequence>
  );
}
