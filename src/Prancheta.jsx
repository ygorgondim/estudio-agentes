// Prancheta: aparece quando um agente está desenhando um objeto, personagem ou cenário do kit.
// É só visual (o desenho de verdade é o código do kit.js); quando o kit recarrega, mostra o resultado.
import React, { useEffect, useState } from 'react';
import { gerarEtapas } from './Miniatura3D.jsx';
import { SvgVivo } from './SvgVivo.jsx';
import { baseMidia } from './util.js';

// rabiscos de rascunho por tipo (coordenadas num papel de 300×150)
const RABISCOS = {
  personagem: [
    'M150 28 a18 18 0 1 0 0.1 0', // cabeça
    'M150 64 L150 108', // tronco
    'M150 74 L124 94 M150 74 L176 94', // braços
    'M150 108 L132 138 M150 108 L168 138', // pernas
    'M143 42 l0 0 M157 42 l0 0 M143 52 q7 5 14 0', // rosto
  ],
  objeto: [
    'M110 60 L150 40 L190 60 L150 80 Z', // tampa
    'M110 60 L110 110 L150 130 L150 80', // lado
    'M190 60 L190 110 L150 130', // outro lado
    'M128 92 l12 6 M168 98 l12 -6', // detalhes
  ],
  cenario: [
    'M10 120 L290 120', // chão
    'M30 120 L30 70 L70 50 L110 70 L110 120', // casa
    'M60 120 L60 95 L80 95 L80 120', // porta
    'M150 120 L150 40 L200 40 L200 120 M160 55 h10 M180 55 h10 M160 75 h10 M180 75 h10', // prédio
    'M235 120 L235 95 M235 95 a18 18 0 1 1 0.1 0', // árvore
    'M240 28 a10 10 0 1 0 0.1 0', // sol
  ],
};

export function Prancheta({ agente, cor, nome, tipo = 'objeto', id, kit, partes = [], inicio, pronto, versao = 0, svg, x, y, fechar }) {
  // o desenho real: o objeto do kit.js montado peça por peça; refaz a cada vez que o kit é salvo
  const [etapas, setEtapas] = useState(null);
  const [quadro, setQuadro] = useState(0);
  const vistas = React.useRef(0);
  useEffect(() => {
    if (!id) return;
    let vivo = true;
    gerarEtapas({ id, kit, midiaBase: baseMidia(), cenario: tipo === 'cenario' })
      .then((r) => {
        if (!vivo || !r) return;
        setEtapas(r);
        // ao salvar de novo, começa de onde parou: só as peças novas "aparecem desenhando"
        setQuadro(Math.min(vistas.current, r.fotos.length - 1));
      })
      .catch((e) => console.warn('[prancheta]', e.message));
    return () => {
      vivo = false;
    };
  }, [id, kit, versao]);
  useEffect(() => {
    if (!etapas || quadro >= etapas.fotos.length - 1) return;
    const t = setTimeout(() => {
      setQuadro((q) => q + 1);
      vistas.current = Math.max(vistas.current, quadro + 2);
    }, 260);
    return () => clearTimeout(t);
  }, [etapas, quadro]);

  const [agora, setAgora] = useState(Date.now());
  const [saindo, setSaindo] = useState(false);
  useEffect(() => {
    if (pronto) return;
    const t = setInterval(() => setAgora(Date.now()), 400);
    return () => clearInterval(t);
  }, [pronto]);
  useEffect(() => {
    if (!pronto) return;
    const a = setTimeout(() => setSaindo(true), 5500);
    const b = setTimeout(fechar, 6100);
    return () => (clearTimeout(a), clearTimeout(b));
  }, [pronto]);
  // segurança: se ninguém avisar que terminou, some depois de 3 min
  useEffect(() => {
    const t = setTimeout(fechar, 180000);
    return () => clearTimeout(t);
  }, []);

  const tracos = RABISCOS[tipo] || RABISCOS.objeto;
  // as partes vão sendo marcadas; a última fica "desenhando" até o kit ficar pronto
  // com objeto real, cada salvamento do kit conclui uma parte; sem ele, avança com o tempo
  const feitas = pronto ? partes.length : Math.min(partes.length - 1, id || tipo === 'svg' ? versao : Math.floor((agora - inicio) / 1800));
  const ciclo = Math.floor((agora - inicio) / (tracos.length * 700 + 1500)); // redesenha em loop
  const mostrarModelo = !!etapas;
  const mostrarSvg = tipo === 'svg' && !!svg;

  return (
    <div className={`prancheta ${saindo ? 'saindo' : ''}`} style={{ left: x, top: y, '--cor': cor }}>
      <div className="pr-topo">
        ✏️ <b>{agente}</b> {pronto ? 'terminou' : 'está desenhando'} {tipo === 'cenario' ? 'o cenário' : tipo === 'personagem' ? 'o personagem' : tipo === 'svg' ? 'a imagem' : 'o objeto'}
      </div>
      <div className="pr-nome">{nome}</div>
      <div className={`pr-papel ${mostrarModelo ? 'pronto' : ''} ${mostrarSvg ? 'svg' : ''}`}>
        {mostrarSvg ? (
          <SvgVivo svg={svg} cor={cor} />
        ) : mostrarModelo ? (
          <>
            <img src={etapas.fotos[quadro]} alt="" key={quadro === etapas.fotos.length - 1 ? 'fim' : 'meio'} />
            {!pronto && <span className="pr-contador">{Math.min(etapas.pecas, Math.round(((quadro + 1) / etapas.fotos.length) * etapas.pecas))}/{etapas.pecas} peças</span>}
          </>
        ) : (
          <svg viewBox="0 0 300 150" key={pronto ? 'fim' : ciclo}>
            {tracos.map((d, i) => (
              <path key={i} d={d} className={`pr-traco ${i === tracos.length - 1 ? 'cor' : ''}`} style={{ animationDelay: `${i * 0.7}s` }} />
            ))}
          </svg>
        )}
        {pronto ? <span className="pr-carimbo">PRONTO</span> : null}
      </div>
      {partes.length > 0 && (
        <ul className="pr-partes">
          {partes.map((p, i) => (
            <li key={i} className={i < feitas || pronto ? 'feita' : i === feitas ? 'agora' : ''}>
              {i < feitas || pronto ? '✓ ' : ''}
              {p}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
