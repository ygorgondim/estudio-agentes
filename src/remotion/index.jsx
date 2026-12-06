// Entrada usada só na exportação (renderizador do Remotion).
import React from 'react';
import { AbsoluteFill, Composition, Img, registerRoot } from 'remotion';
import { Video } from '../Video.jsx';

// Folha de contato: os quadros escolhidos lado a lado, numa imagem só (para conferir o vídeo de uma vez).
const Folha = ({ imagens = [], rotulos = [], colunas = 4, largura = 400, altura = 225 }) => (
  <AbsoluteFill style={{ background: '#15151c', padding: 12, display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignContent: 'flex-start' }}>
    {imagens.map((src, i) => (
      <div key={i} style={{ width: largura, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <Img src={src} style={{ width: largura, height: altura, objectFit: 'contain', background: '#000' }} />
        <div style={{ color: '#d1fe17', font: '700 18px sans-serif' }}>{rotulos[i]}</div>
      </div>
    ))}
  </AbsoluteFill>
);

const Raiz = () => (
  <>
    <Composition
      id="Video"
      component={Video}
      durationInFrames={30}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={{ projeto: null }}
      calculateMetadata={({ props }) => ({
        durationInFrames: Math.max(1, Math.round(props.projeto.duracao * props.projeto.fps)),
        fps: props.projeto.fps,
        width: props.projeto.largura,
        height: props.projeto.altura,
      })}
    />
    <Composition
      id="Folha"
      component={Folha}
      durationInFrames={1}
      fps={30}
      width={800}
      height={600}
      defaultProps={{ imagens: [] }}
      calculateMetadata={({ props }) => {
        const n = props.imagens.length || 1;
        const col = Math.min(props.colunas || 4, n);
        const lin = Math.ceil(n / col);
        return { width: 12 + col * (props.largura + 12), height: 12 + lin * (props.altura + 12 + 26) };
      }}
    />
  </>
);

registerRoot(Raiz);
