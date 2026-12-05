// Entrada usada só na exportação (renderizador do Remotion).
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { Video } from '../Video.jsx';

const Raiz = () => (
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
);

registerRoot(Raiz);
