import React, { useEffect, useMemo, useRef } from 'react';
import { relogio } from './util.js';
import { ICONE_ACAO, Ic } from './Icone.jsx';

export function PainelAgentes({ lista, atividade, planos, edicoes, recados, replay }) {
  return (
    <aside className="painel agentes">
      <h3>Agentes</h3>
      {lista.length === 0 && <p className="vazio">Nenhum agente ainda. Eles aparecem aqui quando começam a editar.</p>}
      {lista.map((a) => {
        const at = atividade[a.nome] || {};
        const estado = at.estado || (replay ? 'ocioso' : a.status === 'concluido' ? 'concluido' : 'ocioso');
        const plano = planos[a.nome] || [];
        const feitas = plano.filter((t) => t.feito).length;
        const proxima = plano.findIndex((t) => !t.feito);
        const rec = recados[a.nome];
        return (
          <div key={a.nome} className={`agente ${estado} ${rec ? 'com-recado' : ''}`} data-agente={a.nome} style={{ '--cor': a.cor }}>
            <span className="avatar" style={{ background: a.cor }}>
              {a.nome[0]}
            </span>
            <div className="agente-info">
              <div className="agente-nome">
                {a.nome} <span className={`estado e-${estado}`}>{estado}</span>
              </div>
              {a.papel && <div className="agente-papel">{a.papel}</div>}
              {at.texto && <div className="agente-texto">{at.texto}</div>}
              {rec && (
                <div className="agente-recado" key={rec.ts}>
                  <Ic n="recado" tam={12} /> recado de <b>{rec.de}</b>: {rec.mensagem}
                </div>
              )}
              {plano.length > 0 && (
                <div className="plano">
                  <div className="plano-barra">
                    <span style={{ width: `${(feitas / plano.length) * 100}%`, background: a.cor }} />
                  </div>
                  <div className="plano-cont">
                    plano · {feitas}/{plano.length}
                  </div>
                  <ol>
                    {plano.map((t, i) => (
                      <li key={i} className={t.feito ? 'feita' : i === proxima ? 'proxima' : ''}>
                        <span className="chk">{t.feito ? <Ic n="feito" tam={11} /> : i === proxima ? <Ic n="proxima" tam={11} /> : '·'}</span>
                        {t.texto}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <div className="agente-edicoes">{edicoes[a.nome] || 0} edições</div>
            </div>
          </div>
        );
      })}
    </aside>
  );
}

export function Registro({ log, agentes }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log]);
  return (
    <div className="log" ref={ref}>
      {log.length === 0 && <p className="vazio">As ações aparecem aqui conforme acontecem.</p>}
      {log.map((l) => (
        <div key={l.seq} className={`linha l-${l.acao}`}>
          <span className="hora">{relogio(l.ts)}</span>
          <span className="quem" style={{ color: agentes[l.agente]?.cor }}>
            {l.agente}
          </span>
          <span className="oque">
            {ICONE_ACAO[l.acao] && <Ic n={ICONE_ACAO[l.acao]} tam={12} className="oque-ic" />}
            {l.texto}
          </span>
        </div>
      ))}
    </div>
  );
}

const ESTADO_ACAO = {
  pensar: 'pensando',
  plano: 'planejando',
  feito: 'planejando',
  olhar: 'examinando',
  avisar: 'conversando',
  adicionar: 'editando',
  alterar: 'editando',
  remover: 'editando',
  novo: 'editando',
  meta: 'editando',
  desfazer: 'editando',
  refazer: 'editando',
  entrar: 'chegando',
  desenhar: 'desenhando',
};
const COR_ESTADO = { pensando: '#ffd166', planejando: '#b388ff', examinando: '#4cc9f0', conversando: '#f15bb5', chegando: '#8b8ba0', desenhando: '#ff9f43' };
const EDITA = ['adicionar', 'alterar', 'remover'];

export function Atividade({ log, agentes }) {
  const dados = useMemo(() => {
    const porAgente = {};
    for (const l of log) (porAgente[l.agente] ||= []).push(l);
    const ts = log.map((l) => l.ts);
    if (!ts.length) return null;
    const t0 = Math.min(...ts);
    const t1 = Math.max(...ts) + 3000;
    const linhas = Object.entries(porAgente).map(([nome, evs]) => {
      const segs = [];
      let ativo = 0;
      evs.forEach((e, i) => {
        if (e.acao === 'sair') return;
        const fim = Math.min(evs[i + 1]?.ts ?? e.ts + 3000, e.ts + 8000);
        const estado = ESTADO_ACAO[e.acao] || 'editando';
        segs.push({ ini: e.ts, fim, estado });
        ativo += fim - e.ts;
      });
      return { nome, segs, ativo, edicoes: evs.filter((e) => EDITA.includes(e.acao)).length, pensamentos: evs.filter((e) => e.acao === 'pensar').length, recados: evs.filter((e) => e.acao === 'avisar').length };
    });
    // quanto tempo houve 2+ agentes trabalhando ao mesmo tempo
    let paralelo = 0;
    for (let t = t0; t < t1; t += 500) {
      const n = linhas.filter((l) => l.segs.some((s) => s.ini <= t && t < s.fim)).length;
      if (n >= 2) paralelo += 500;
    }
    return { t0, t1, linhas, paralelo };
  }, [log]);

  if (!dados) return <p className="vazio">O gráfico aparece quando os agentes começam a trabalhar.</p>;
  const { t0, t1, linhas, paralelo } = dados;
  const W = 1000;
  const x = (t) => ((t - t0) / (t1 - t0)) * W;
  const seg = (ms) => `${Math.round(ms / 1000)}s`;
  return (
    <div className="atividade">
      <div className="ativ-resumo">
        <span>
          duração <b>{seg(t1 - t0)}</b>
        </span>
        <span>
          em paralelo <b>{seg(paralelo)}</b>
        </span>
      </div>
      {linhas.map((l) => (
        <div key={l.nome} className="ativ-linha">
          <div className="ativ-nome" style={{ color: agentes[l.nome]?.cor }}>
            {l.nome}
          </div>
          <svg viewBox={`0 0 ${W} 10`} preserveAspectRatio="none" className="ativ-svg">
            <rect x="0" y="0" width={W} height="10" fill="#1d1d28" />
            {l.segs.map((s, i) => (
              <rect key={i} x={x(s.ini)} y="0" width={Math.max(2, x(s.fim) - x(s.ini))} height="10" fill={s.estado === 'editando' ? agentes[l.nome]?.cor || '#fff' : COR_ESTADO[s.estado]} />
            ))}
          </svg>
          <div className="ativ-num">
            {l.edicoes} edições · <Ic n="pensar" tam={11} /> {l.pensamentos} · <Ic n="recado" tam={11} /> {l.recados} · ativo {seg(l.ativo)}
          </div>
        </div>
      ))}
      <div className="ativ-legenda">
        <span>
          <i style={{ background: '#fff' }} /> editando (cor do agente)
        </span>
        {Object.entries(COR_ESTADO).map(([k, c]) => (
          <span key={k}>
            <i style={{ background: c }} /> {k}
          </span>
        ))}
      </div>
    </div>
  );
}
