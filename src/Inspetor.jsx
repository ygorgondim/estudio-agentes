import React, { useEffect, useState } from 'react';
import { CAMPOS, COR_TRILHA, EXT_AUDIO, EXT_IMAGEM, ICONE_TRILHA, NOME_TIPO, ehAudio, ehImagem } from './esquema.js';
import { escolherArquivo, t1 } from './util.js';

const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : typeof v === 'string' && /^#[0-9a-f]{3}$/i.test(v) ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : '#000000');
const curto = (v) => {
  if (v === undefined || v === null) return '—';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 40 ? `${s.slice(0, 38)}…` : s;
};

function Cor({ valor, mudar, opcional }) {
  if (opcional && (valor === undefined || valor === null))
    return (
      <button className="link" onClick={() => mudar('#000000')}>
        + definir
      </button>
    );
  return (
    <div className="campo-cor">
      <input type="color" value={hex(valor)} onChange={(e) => mudar(e.target.value)} />
      <input type="text" value={valor ?? ''} onChange={(e) => mudar(e.target.value)} spellCheck={false} />
      {opcional && (
        <button className="mini" title="Remover" onClick={() => mudar(null)}>
          ×
        </button>
      )}
    </div>
  );
}

function Faixa({ valor, mudar, op }) {
  const v = valor ?? '';
  return (
    <div className="campo-faixa">
      <input type="range" min={op.min} max={op.max} step={op.passo} value={v === '' ? op.min : v} onChange={(e) => mudar(Number(e.target.value))} />
      <input type="number" min={op.min} max={op.max} step={op.passo} value={v} onChange={(e) => e.target.value !== '' && mudar(Number(e.target.value))} />
    </div>
  );
}

function Midia({ valor, mudar, tipo, midia, enviarMidia }) {
  const lista = midia.filter(tipo === 'audio' ? ehAudio : ehImagem);
  return (
    <div className="campo-midia">
      <select value={valor || ''} onChange={(e) => mudar(e.target.value || null)}>
        <option value="">{tipo === 'audio' ? '— escolha —' : 'nenhuma'}</option>
        {lista.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      <button
        className="mini largo"
        onClick={async () => {
          const f = await escolherArquivo(tipo === 'audio' ? EXT_AUDIO : EXT_IMAGEM);
          if (f) {
            const nome = await enviarMidia(f);
            if (nome) mudar(nome);
          }
        }}
      >
        Enviar…
      </button>
    </div>
  );
}

export default function Inspetor({ clipe, D, midia, editar, remover, duplicar, irPara, ultimaMudanca, agentes, enviarMidia }) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  if (!clipe) return <p className="vazio">Clique num clipe da timeline ou num elemento da prévia para editar. Sem nada selecionado, aqui aparece o último clipe que um agente mexeu.</p>;

  const p = clipe.props || {};
  const mudarProp = (k, v) => editar(clipe.id, { props: { [k]: v } });
  const campos = CAMPOS[clipe.tipo] || [];
  const um = ultimaMudanca;

  return (
    <div className="inspetor">
      <div className="props-cab">
        <span className="chip" style={{ background: COR_TRILHA[clipe.trilha] }}>
          {ICONE_TRILHA[clipe.trilha]} {clipe.id}
        </span>
        <input className="nome-clipe" value={clipe.nome} onChange={(e) => editar(clipe.id, { nome: e.target.value })} spellCheck={false} />
      </div>

      {um && (
        <div className="mudanca" style={{ '--cor': agentes[um.agente]?.cor || '#fff' }}>
          <div className="mudanca-cab">
            <b style={{ color: agentes[um.agente]?.cor }}>{um.agente}</b> {um.criado ? `criou este ${NOME_TIPO[clipe.tipo]}` : 'mudou'}
            <span>· há {Math.max(1, Math.round((agora - um.ts) / 1000))}s</span>
          </div>
          {um.diffs.map((d) => (
            <div key={d.campo} className="diff">
              <span className="diff-campo">{d.campo}</span>
              <s>{curto(d.antes)}</s>
              <span className="seta">→</span>
              <span className="diff-novo">{curto(d.depois)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grupo">
        <label className="campo">
          <span>Início (s)</span>
          <input type="number" step={0.1} min={0} max={D} value={clipe.inicio} onChange={(e) => e.target.value !== '' && editar(clipe.id, { inicio: Math.max(0, Math.min(D - clipe.duracao, Number(e.target.value))) })} />
        </label>
        <label className="campo">
          <span>Duração (s)</span>
          <input type="number" step={0.1} min={0.1} max={D} value={clipe.duracao} onChange={(e) => e.target.value !== '' && editar(clipe.id, { duracao: Math.max(0.1, Math.min(D - clipe.inicio, Number(e.target.value))) })} />
        </label>
      </div>

      {campos.map(([k, rotulo, tipo, op]) => {
        if (clipe.tipo === 'emoji' && k === 'emoji' && p.imagem) return null;
        const v = p[k];
        let ctrl;
        if (tipo === 'textarea') ctrl = <textarea id="campo-texto" rows={2} value={v ?? ''} onChange={(e) => mudarProp(k, e.target.value)} spellCheck={false} />;
        else if (tipo === 'linha') ctrl = <input type="text" value={v ?? ''} onChange={(e) => mudarProp(k, e.target.value)} />;
        else if (tipo === 'cor' || tipo === 'cor?') ctrl = <Cor valor={v} opcional={tipo === 'cor?'} mudar={(x) => mudarProp(k, x)} />;
        else if (tipo === 'faixa') ctrl = <Faixa valor={v} op={op} mudar={(x) => mudarProp(k, x)} />;
        else if (tipo === 'num') ctrl = <input type="number" min={op?.min} step={op?.passo} value={v ?? 0} onChange={(e) => e.target.value !== '' && mudarProp(k, Number(e.target.value))} />;
        else if (tipo === 'bool') ctrl = <input type="checkbox" checked={!!v} onChange={(e) => mudarProp(k, e.target.checked)} />;
        else if (tipo === 'sel')
          ctrl = (
            <select value={v ?? ''} onChange={(e) => mudarProp(k, typeof op[0] === 'number' ? Number(e.target.value) : e.target.value)}>
              {v === undefined && <option value="">padrão</option>}
              {op.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          );
        else if (tipo === 'midia-imagem' || tipo === 'midia-audio') ctrl = <Midia valor={v} tipo={tipo === 'midia-audio' ? 'audio' : 'imagem'} midia={midia} enviarMidia={enviarMidia} mudar={(x) => mudarProp(k, x)} />;
        else if (tipo === 'destaque')
          ctrl = v ? (
            <div className="campo-cor">
              <input type="text" placeholder="palavra" value={v.palavra || ''} onChange={(e) => mudarProp(k, { ...v, palavra: e.target.value })} />
              <input type="color" value={hex(v.cor)} onChange={(e) => mudarProp(k, { ...v, cor: e.target.value })} />
              <button className="mini" onClick={() => mudarProp(k, null)}>
                ×
              </button>
            </div>
          ) : (
            <button className="link" onClick={() => mudarProp(k, { palavra: String(p.texto || '').split(/\s+/)[0] || '', cor: '#ffd166' })}>
              + destacar uma palavra
            </button>
          );
        return (
          <label key={k} className={`campo ${tipo === 'textarea' ? 'campo-largo' : ''}`}>
            <span>{rotulo}</span>
            {ctrl}
          </label>
        );
      })}

      <div className="acoes-clipe">
        <button onClick={() => irPara(clipe.inicio + Math.min(0.8, clipe.duracao / 2))}>Ir para</button>
        <button onClick={() => editar(clipe.id, { oculto: !clipe.oculto }, { imediato: true })}>{clipe.oculto ? 'Mostrar' : 'Ocultar'}</button>
        <button onClick={() => duplicar(clipe)}>Duplicar</button>
        <button className="perigo" onClick={() => remover(clipe.id)}>
          Excluir
        </button>
      </div>
      <p className="dica">
        {t1(clipe.inicio)}–{t1(clipe.inicio + clipe.duracao)} · por {clipe.autor}
      </p>
    </div>
  );
}
