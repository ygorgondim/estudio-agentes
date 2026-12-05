// Camada sobre a prévia: caixas de seleção (você), de passagem do mouse e dos agentes.
// Permite arrastar elementos e redimensionar pelas alças.
import React, { useEffect, useRef, useState } from 'react';
import { ARRASTAVEL } from './esquema.js';
import { limitar } from './util.js';

const TAMANHO = { texto: ['tamanho'], legenda: ['tamanho'], emoji: ['tamanho'], forma: ['largura', 'altura'] };
const TELA_CHEIA = ['fundo', 'efeito'];

export default function Selecao({ telaRef, projeto, selecionado, selecionar, destaques, editarLocal, editar, interagiu, arrastandoRef }) {
  const [caixas, setCaixas] = useState([]);
  const [hover, setHover] = useState(null);
  const [guias, setGuias] = useState({ v: false, h: false });
  const projetoRef = useRef(projeto);
  projetoRef.current = projeto;
  const ultimo = useRef('');

  const clipeDe = (id) => projetoRef.current.clipes.find((c) => c.id === id);

  // Recalcula as caixas a cada quadro (os elementos se animam)
  useEffect(() => {
    let raf;
    const loop = () => {
      const tela = telaRef.current;
      if (tela) {
        const tr = tela.getBoundingClientRect();
        const alvos = [];
        if (hover && hover !== selecionado) alvos.push({ id: hover, tipo: 'hover' });
        for (const [id, d] of Object.entries(destaques)) alvos.push({ id, tipo: 'agente', cor: d.cor, rotulo: d.nome });
        if (selecionado) alvos.push({ id: selecionado, tipo: 'sel' });
        const out = [];
        for (const a of alvos) {
          const c = clipeDe(a.id);
          if (!c || c.tipo === 'audio') continue;
          let r;
          if (TELA_CHEIA.includes(c.tipo)) {
            if (!tela.querySelector(`[data-clipe="${a.id}"]`)) continue;
            r = tr;
          } else {
            const el = tela.querySelector(`[data-clipe="${a.id}"]`);
            if (!el) continue;
            r = el.getBoundingClientRect();
          }
          out.push({ ...a, nome: c.nome, tipoClipe: c.tipo, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
        }
        const chave = JSON.stringify(out);
        if (chave !== ultimo.current) {
          ultimo.current = chave;
          setCaixas(out);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [selecionado, hover, destaques, telaRef]);

  // Clique, arrasto e passagem do mouse na prévia
  useEffect(() => {
    const tela = telaRef.current;
    if (!tela) return;
    const alvo = (e) => e.target.closest?.('[data-clipe]');

    const down = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      interagiu();
      const el = alvo(e);
      if (!el) return selecionar(null);
      const c = clipeDe(el.dataset.clipe);
      if (!c) return;
      selecionar(c.id);
      const modo = ARRASTAVEL[c.tipo];
      if (!modo) return;
      const r = tela.getBoundingClientRect();
      const sx = e.clientX;
      const sy = e.clientY;
      const x0 = c.props.x ?? 50;
      const y0 = c.props.y ?? (c.tipo === 'legenda' ? 88 : 50);
      let final = null;
      arrastandoRef.current = c.id;
      document.body.classList.add('arrastando-elemento');
      const mover = (ev) => {
        let nx = x0 + ((ev.clientX - sx) / r.width) * 100;
        let ny = y0 + ((ev.clientY - sy) / r.height) * 100;
        const v = modo === 'xy' && Math.abs(nx - 50) < 1.2;
        const h = Math.abs(ny - 50) < 1.2;
        if (v) nx = 50;
        if (h) ny = 50;
        setGuias({ v, h });
        nx = +limitar(nx, -20, 120).toFixed(1);
        ny = +limitar(ny, -20, 120).toFixed(1);
        final = modo === 'xy' ? { x: nx, y: ny } : { y: ny };
        editarLocal(c.id, { props: final });
      };
      const soltar = () => {
        window.removeEventListener('pointermove', mover);
        window.removeEventListener('pointerup', soltar);
        document.body.classList.remove('arrastando-elemento');
        arrastandoRef.current = null;
        setGuias({ v: false, h: false });
        if (final) editar(c.id, { props: final }, { imediato: true });
      };
      window.addEventListener('pointermove', mover);
      window.addEventListener('pointerup', soltar);
    };
    const move = (e) => {
      const el = alvo(e);
      const id = el?.dataset.clipe || null;
      setHover((h) => (h === id ? h : id));
    };
    const sair = () => setHover(null);
    const dbl = (e) => {
      const el = alvo(e);
      const c = el && clipeDe(el.dataset.clipe);
      if (c && (c.tipo === 'texto' || c.tipo === 'legenda')) {
        const t = document.getElementById('campo-texto');
        t?.focus();
        t?.select();
      }
    };
    tela.addEventListener('pointerdown', down, true);
    tela.addEventListener('pointermove', move);
    tela.addEventListener('pointerleave', sair);
    tela.addEventListener('dblclick', dbl);
    return () => {
      tela.removeEventListener('pointerdown', down, true);
      tela.removeEventListener('pointermove', move);
      tela.removeEventListener('pointerleave', sair);
      tela.removeEventListener('dblclick', dbl);
    };
  }, [telaRef, selecionar, editarLocal, editar, interagiu, arrastandoRef]);

  // Redimensionar pelas alças
  const redimensionar = (e, cx) => {
    e.preventDefault();
    e.stopPropagation();
    interagiu();
    const c = clipeDe(cx.id);
    const campos = TAMANHO[c?.tipo];
    if (!campos) return;
    const centro = { x: cx.x + cx.w / 2, y: cx.y + cx.h / 2 };
    const d0 = Math.max(4, Math.hypot(e.clientX - centro.x, e.clientY - centro.y));
    const orig = Object.fromEntries(campos.map((k) => [k, c.props[k] ?? (k === 'altura' ? c.props.largura ?? 300 : { texto: 96, legenda: 48, emoji: 220, forma: 300 }[c.tipo])]));
    let final = null;
    arrastandoRef.current = c.id;
    const mover = (ev) => {
      const f = Math.max(0.05, Math.hypot(ev.clientX - centro.x, ev.clientY - centro.y) / d0);
      final = Object.fromEntries(campos.map((k) => [k, Math.max(4, Math.round(orig[k] * f))]));
      editarLocal(c.id, { props: final });
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      arrastandoRef.current = null;
      if (final) editar(c.id, { props: final }, { imediato: true });
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
  };

  const tr = telaRef.current?.getBoundingClientRect();
  return (
    <div className="camada-selecao">
      {tr && guias.v && <div className="guia guia-v" style={{ left: tr.left + tr.width / 2, top: tr.top, height: tr.height }} />}
      {tr && guias.h && <div className="guia guia-h" style={{ top: tr.top + tr.height / 2, left: tr.left, width: tr.width }} />}
      {caixas.map((cx) => (
        <div
          key={`${cx.tipo}-${cx.id}`}
          className={`caixa caixa-${cx.tipo}`}
          style={{ left: cx.x - 3, top: cx.y - 3, width: cx.w + 6, height: cx.h + 6, '--cor': cx.cor || '#ffffff' }}
        >
          {cx.tipo === 'agente' && (
            <span className="caixa-rotulo" style={{ background: cx.cor }}>
              {cx.rotulo} · {cx.nome}
            </span>
          )}
          {cx.tipo === 'sel' && (
            <>
              <span className="caixa-rotulo sel">{cx.nome}</span>
              {TAMANHO[cx.tipoClipe] && ['no', 'ne', 'so', 'se'].map((p) => <span key={p} className={`alca alca-${p}`} onPointerDown={(e) => redimensionar(e, cx)} />)}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
