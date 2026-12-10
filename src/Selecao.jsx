// Camada sobre a prévia: caixas de seleção (você), de passagem do mouse e dos agentes.
// Permite arrastar elementos e redimensionar pelas alças.
import React, { useEffect, useRef, useState } from 'react';
import { ARRASTAVEL } from './esquema.js';
import { limitar } from './util.js';

const TAMANHO = { texto: ['tamanho'], legenda: ['tamanho'], emoji: ['tamanho'], forma: ['largura', 'altura'] };
const TELA_CHEIA = ['fundo', 'efeito'];

const GIRA = ['texto', 'emoji', 'forma', 'grafico'];

export default function Selecao({ telaRef, projeto, selecao = [], abrirMenu, selecionado, selecionar, destaques, editarLocal, editar, interagiu, arrastandoRef }) {
  const [caixas, setCaixas] = useState([]);
  const [hover, setHover] = useState(null);
  const [guias, setGuias] = useState({ xs: [], ys: [] }); // em % da tela
  const selecaoRef = useRef(selecao);
  selecaoRef.current = selecao;
  const travada = (c) => !!projetoRef.current.trilhasEstado?.[c.trilha]?.travada;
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
        for (const id of selecao) if (id !== selecionado) alvos.push({ id, tipo: 'sel2' });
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
  }, [selecionado, selecao, hover, destaques, telaRef]);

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
      // elementos de trilhas travadas não pegam clique (deixa passar para o de baixo)
      const els = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest?.('[data-clipe]')).filter(Boolean);
      const el = els.find((x) => {
        const cc = clipeDe(x.dataset.clipe);
        return cc && !travada(cc);
      });
      if (!el) return e.shiftKey || e.ctrlKey ? undefined : selecionar(null);
      const c = clipeDe(el.dataset.clipe);
      if (!c) return;
      if (e.shiftKey || e.ctrlKey || e.metaKey) return selecionar(c.id, { somar: true });
      selecionar(c.id, { manter: true });
      const modo = ARRASTAVEL[c.tipo];
      if (!modo) return;
      const r = tela.getBoundingClientRect();
      const sx = e.clientX;
      const sy = e.clientY;
      const x0 = c.props.x ?? 50;
      const y0 = c.props.y ?? (c.tipo === 'legenda' ? 88 : 50);
      // os outros selecionados andam junto
      const ids = selecaoRef.current.includes(c.id) ? selecaoRef.current : [c.id];
      const grupo = ids
        .map(clipeDe)
        .filter((o) => o && ARRASTAVEL[o.tipo] && !travada(o))
        .map((o) => ({ o, x: o.props.x ?? 50, y: o.props.y ?? (o.tipo === 'legenda' ? 88 : 50), md: ARRASTAVEL[o.tipo] }));
      // guias inteligentes: centro e bordas da tela + centro e bordas dos outros elementos visíveis
      const meuEl = tela.querySelector(`[data-clipe="${c.id}"]`)?.getBoundingClientRect();
      const meio = meuEl ? { w: (meuEl.width / r.width) * 100, h: (meuEl.height / r.height) * 100 } : { w: 0, h: 0 };
      const alvosX = [50, 5, 95];
      const alvosY = [50, 5, 95];
      for (const o of tela.querySelectorAll('[data-clipe]')) {
        const id = o.dataset.clipe;
        if (ids.includes(id)) continue;
        const oc = clipeDe(id);
        if (!oc || !ARRASTAVEL[oc.tipo]) continue;
        const b = o.getBoundingClientRect();
        const cx = ((b.left + b.width / 2 - r.left) / r.width) * 100;
        const cy = ((b.top + b.height / 2 - r.top) / r.height) * 100;
        alvosX.push(cx, ((b.left - r.left) / r.width) * 100 + meio.w / 2, ((b.right - r.left) / r.width) * 100 - meio.w / 2);
        alvosY.push(cy, ((b.top - r.top) / r.height) * 100 + meio.h / 2, ((b.bottom - r.top) / r.height) * 100 - meio.h / 2);
      }
      const grudar = (v, lista) => {
        let melhor = null;
        for (const a of lista) if (Math.abs(a - v) < 1.0 && (melhor === null || Math.abs(a - v) < Math.abs(melhor - v))) melhor = a;
        return melhor;
      };
      let finais = {};
      arrastandoRef.current = c.id;
      document.body.classList.add('arrastando-elemento');
      const mover = (ev) => {
        let nx = x0 + ((ev.clientX - sx) / r.width) * 100;
        let ny = y0 + ((ev.clientY - sy) / r.height) * 100;
        const gx = ev.altKey || modo !== 'xy' ? null : grudar(nx, alvosX);
        const gy = ev.altKey ? null : grudar(ny, alvosY);
        if (gx !== null) nx = gx;
        if (gy !== null) ny = gy;
        setGuias({ xs: gx !== null ? [gx] : [], ys: gy !== null ? [gy] : [] });
        const dx = nx - x0;
        const dy = ny - y0;
        finais = {};
        for (const g of grupo) {
          const px = +limitar(g.x + dx, -20, 120).toFixed(1);
          const py = +limitar(g.y + dy, -20, 120).toFixed(1);
          finais[g.o.id] = g.md === 'xy' ? { x: px, y: py } : { y: py };
          editarLocal(g.o.id, { props: finais[g.o.id] });
        }
      };
      const soltar = () => {
        window.removeEventListener('pointermove', mover);
        window.removeEventListener('pointerup', soltar);
        document.body.classList.remove('arrastando-elemento');
        arrastandoRef.current = null;
        setGuias({ xs: [], ys: [] });
        for (const [id, props] of Object.entries(finais)) editar(id, { props }, { imediato: true });
        if (!Object.keys(finais).length && selecaoRef.current.length > 1 && !c.grupo) selecionar(c.id);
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
    const ctx = (e) => {
      const el = alvo(e);
      abrirMenu?.(e, el?.dataset.clipe || null);
    };
    tela.addEventListener('dblclick', dbl);
    tela.addEventListener('contextmenu', ctx);
    return () => {
      tela.removeEventListener('contextmenu', ctx);
      tela.removeEventListener('pointerdown', down, true);
      tela.removeEventListener('pointermove', move);
      tela.removeEventListener('pointerleave', sair);
      tela.removeEventListener('dblclick', dbl);
    };
  }, [telaRef, selecionar, editarLocal, editar, interagiu, arrastandoRef, abrirMenu]);

  // Girar pela alça de cima (Shift: de 15 em 15 graus)
  const girar = (e, cx) => {
    e.preventDefault();
    e.stopPropagation();
    interagiu();
    const c = clipeDe(cx.id);
    if (!c) return;
    const centro = { x: cx.x + cx.w / 2, y: cx.y + cx.h / 2 };
    const a0 = Math.atan2(e.clientY - centro.y, e.clientX - centro.x);
    const r0 = c.props.rotacao || 0;
    let final = null;
    arrastandoRef.current = c.id;
    const mover = (ev) => {
      let r = r0 + ((Math.atan2(ev.clientY - centro.y, ev.clientX - centro.x) - a0) * 180) / Math.PI;
      r = ((r + 540) % 360) - 180;
      r = ev.shiftKey ? Math.round(r / 15) * 15 : Math.round(r);
      if (Math.abs(r) < 3) r = 0;
      final = { rotacao: r };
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
      {tr && guias.xs.map((x) => <div key={`x${x}`} className="guia guia-v" style={{ left: tr.left + (x / 100) * tr.width, top: tr.top, height: tr.height }} />)}
      {tr && guias.ys.map((y) => <div key={`y${y}`} className="guia guia-h" style={{ top: tr.top + (y / 100) * tr.height, left: tr.left, width: tr.width }} />)}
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
              {GIRA.includes(cx.tipoClipe) && <span className="alca-girar" title="Girar (Shift: 15°)" onPointerDown={(e) => girar(e, cx)} />}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
