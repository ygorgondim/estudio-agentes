// O SVG que a IA está escrevendo, mostrado ao vivo na prancheta: a cada salvamento, só os
// elementos novos "se desenham" (traço correndo na cor do agente e depois o preenchimento).
import React, { useEffect, useRef, useState } from 'react';

const FORMAS = 'path,line,polyline,polygon,circle,ellipse,rect';

function limpar(texto) {
  const doc = new DOMParser().parseFromString(texto, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return null;
  svg.querySelectorAll('script,foreignObject,iframe').forEach((e) => e.remove());
  svg.querySelectorAll('*').forEach((e) => {
    for (const a of [...e.attributes]) {
      if (/^on/i.test(a.name) || (/href$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) e.removeAttribute(a.name);
    }
  });
  // cabe inteiro e centralizado no papel
  const w = parseFloat(svg.getAttribute('width'));
  const h = parseFloat(svg.getAttribute('height'));
  if (!svg.getAttribute('viewBox') && w && h) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  return document.importNode(svg, true);
}

export function SvgVivo({ svg, cor }) {
  const caixa = useRef(null);
  const vistos = useRef(0);
  const [conta, setConta] = useState({ feitos: 0, total: 0, erro: false });

  useEffect(() => {
    const el = caixa.current;
    if (!el || !svg) return;
    const novo = limpar(svg);
    if (!novo) return setConta((c) => ({ ...c, erro: true })); // salvamento pela metade: espera o próximo
    el.replaceChildren(novo);
    const formas = [...novo.querySelectorAll(`${FORMAS},text`)];
    const vb = novo.viewBox?.baseVal;
    const traco = Math.max(1, (vb?.width || 300) / 160);
    const inicio = Math.min(vistos.current, formas.length);
    formas.slice(inicio).forEach((f, i) => {
      const atraso = i * 140;
      if (f.nodeName === 'text') {
        f.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: atraso, fill: 'backwards' });
        return;
      }
      let len = 300;
      try {
        len = f.getTotalLength() || 300;
      } catch {}
      f.animate(
        [
          { stroke: cor, strokeWidth: traco, strokeDasharray: len, strokeDashoffset: len, fillOpacity: 0 },
          { stroke: cor, strokeWidth: traco, strokeDasharray: len, strokeDashoffset: 0, fillOpacity: 0, offset: 0.7 },
          { strokeDasharray: len, strokeDashoffset: 0, fillOpacity: 1 },
        ],
        { duration: 1000, delay: atraso, fill: 'backwards', easing: 'ease-in-out' },
      );
    });
    vistos.current = formas.length;
    setConta({ feitos: formas.length, total: formas.length, erro: false });
  }, [svg]);

  return (
    <>
      <div className="pr-svg" ref={caixa} />
      {conta.total > 0 && <span className="pr-contador">{conta.total} traços</span>}
    </>
  );
}
