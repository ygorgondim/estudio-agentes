// Composição Remotion: desenha o vídeo a partir do projeto (clipes por trilha).
// Cada elemento visível leva data-clipe="<id>" para o editor poder selecioná-lo.
import React, { createContext, useContext } from 'react';
import { AbsoluteFill, Audio, Img, Sequence, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';

const ORDEM = ['fundo', 'formas', 'personagens', 'texto', 'legendas', 'efeitos'];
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

function Posicionado({ x = 50, y = 50, children, style }) {
  return <div style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', ...style }}>{children}</div>;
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

function Personagem({ id, props, duracaoFrames }) {
  const { emoji = '⭐', imagem, tamanho = 220, x = 50, y = 50, animacao = 'pop' } = props;
  const midia = useMidia();
  const { frame, fps, entrada, saida } = useEntradaSaida(duracaoFrames, animacao);
  const balanco = animacao === 'flutuar' ? 0 : Math.sin(frame / 12) * 3;
  return (
    <Posicionado x={x} y={y} style={{ opacity: saida }}>
      <div style={transformDe(animacao, entrada, frame, fps)}>
        <div data-clipe={id} style={{ transform: `rotate(${balanco}deg)`, filter: 'drop-shadow(0 18px 30px rgba(0,0,0,0.35))' }}>
          {imagem ? <Img src={midia(imagem)} style={{ width: tamanho, display: 'block' }} /> : <div style={{ fontSize: tamanho, lineHeight: 1 }}>{emoji}</div>}
        </div>
      </div>
    </Posicionado>
  );
}

function Texto({ id, props, duracaoFrames }) {
  const { texto = 'Texto', cor = '#ffffff', tamanho = 96, peso = 800, x = 50, y = 50, animacao = 'subir', alinhamento = 'center', largura = 1500, fundo, destaque } = props;
  const { frame, fps, entrada, saida } = useEntradaSaida(duracaoFrames, animacao);
  let conteudo = String(texto);
  let anim = transformDe(animacao, entrada, frame, fps);
  if (animacao === 'digitar') {
    const n = Math.floor(interpolate(frame, [0, Math.max(1, conteudo.length * 1.6)], [0, conteudo.length], { extrapolateRight: 'clamp' }));
    conteudo = conteudo.slice(0, n);
    anim = {};
  }
  let render = conteudo;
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
            fontFamily: FONTE,
            fontSize: tamanho,
            fontWeight: peso,
            color: cor,
            textAlign: alinhamento,
            lineHeight: 1.08,
            letterSpacing: '-0.02em',
            whiteSpace: 'pre-wrap',
            ...(fundo ? { background: fundo, padding: '0.25em 0.5em', borderRadius: '0.4em' } : {}),
          }}
        >
          {render || '​'}
        </div>
      </div>
    </Posicionado>
  );
}

function Legenda({ id, props, duracaoFrames }) {
  const { texto = 'Legenda', cor = '#ffffff', fundo = 'rgba(0,0,0,0.65)', tamanho = 48, y = 88, peso = 600 } = props;
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, 5, duracaoFrames - 5, duracaoFrames], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <Posicionado x={50} y={y} style={{ opacity: o, width: 1700, textAlign: 'center' }}>
      <span
        data-clipe={id}
        style={{ display: 'inline-block', fontFamily: FONTE, fontSize: tamanho, fontWeight: peso, color: cor, background: fundo, padding: '0.2em 0.55em', borderRadius: 10, lineHeight: 1.3, whiteSpace: 'pre-wrap' }}
      >
        {texto || '​'}
      </span>
    </Posicionado>
  );
}

function Efeito({ id, props }) {
  const frame = useCurrentFrame();
  const { efeito = 'flash', cor = '#ffffff', quantidade = 80 } = props;
  const base = { pointerEvents: 'none' };
  if (efeito === 'flash') {
    const o = interpolate(frame, [0, 3, 14], [0, 0.9, 0], { extrapolateRight: 'clamp' });
    return <AbsoluteFill data-clipe={id} style={{ ...base, background: cor, opacity: o }} />;
  }
  if (efeito === 'vinheta') {
    return <AbsoluteFill data-clipe={id} style={{ ...base, background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.65) 100%)' }} />;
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

const COMPONENTES = { fundo: Fundo, forma: Forma, emoji: Personagem, texto: Texto, legenda: Legenda, efeito: Efeito, audio: ClipeAudio };

export function Video({ projeto, midiaBase = '/midia/', semAudio = false }) {
  const { fps } = useVideoConfig();
  const ordem = (t) => (t === 'audio' ? 99 : ORDEM.indexOf(t));
  const clipes = [...(projeto?.clipes || [])].filter((c) => !c.oculto && !(semAudio && c.tipo === 'audio')).sort((a, b) => ordem(a.trilha) - ordem(b.trilha) || a.inicio - b.inicio);
  return (
    <BaseMidia.Provider value={midiaBase}>
    <AbsoluteFill style={{ background: '#0b0b10', fontFamily: FONTE }}>
      {clipes.map((c) => {
        const C = COMPONENTES[c.tipo];
        if (!C) return null;
        const de = Math.round(c.inicio * fps);
        const dur = Math.max(1, Math.round(c.duracao * fps));
        return (
          <Sequence key={c.id} from={de} durationInFrames={dur} name={c.nome} layout="none">
            <C id={c.id} props={c.props || {}} duracaoFrames={dur} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
    </BaseMidia.Provider>
  );
}
