import React, { useEffect, useState } from 'react';
import { COR_TRILHA, EXT_AUDIO, EXT_IMAGEM, EXT_MODELO, NOME_TIPO, camposDe, ehAudio, ehImagem, ehModelo } from './esquema.js';
import { escolherArquivo, t1 } from './util.js';
import { FONTES_SUGERIDAS } from './fontes.js';
import { opcoes3d } from './Cena3D.jsx';
import { Ic } from './Icone.jsx';
import { CURVAS, TRANSICOES, valorNaChave } from './Video.jsx';

// campos que aceitam keyframe (◆)
const ANIMAVEL = ['faixa', 'cor', 'cor?', 'num'];
const GERAIS = [
  ['rotacao', 'Rotação', 'faixa', { min: -180, max: 180, passo: 1 }],
  ['escala', 'Escala', 'faixa', { min: 0, max: 4, passo: 0.01 }],
  ['opacidade', 'Opacidade', 'faixa', { min: 0, max: 1, passo: 0.01 }],
];
const TRANS = [
  ['transEntrada', 'Transição de entrada', 'sel', TRANSICOES],
  ['transSaida', 'Transição de saída', 'sel', TRANSICOES],
  ['transDur', 'Duração da transição (s)', 'faixa', { min: 0.1, max: 2, passo: 0.05 }],
];
// estilo = tudo menos conteúdo e posição
const FORA_DO_ESTILO = ['texto', 'x', 'y', 'arquivo', 'imagem', 'emoji', 'chaves', 'cabeca', 'fala', 'corteInicio', 'itens', 'dados', 'objeto', 'cenario'];
export const estiloDe = (props) => Object.fromEntries(Object.entries(props || {}).filter(([k]) => !FORA_DO_ESTILO.includes(k)));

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

function Xyz({ valor, mudar }) {
  const v = Array.isArray(valor) ? valor : null;
  if (!v)
    return (
      <button className="link" onClick={() => mudar([0, 1.5, 5])}>
        + definir
      </button>
    );
  return (
    <div className="campo-xyz">
      {['x', 'y', 'z'].map((eixo, i) => (
        <input key={eixo} type="number" step={0.1} title={eixo} value={v[i]} onChange={(e) => e.target.value !== '' && mudar(v.map((n, j) => (j === i ? Number(e.target.value) : n)))} />
      ))}
      <button className="mini" title="Remover" onClick={() => mudar(null)}>
        ×
      </button>
    </div>
  );
}

function Midia({ valor, mudar, tipo, midia, enviarMidia }) {
  const lista = midia.filter(tipo === 'audio' ? ehAudio : tipo === 'modelo' ? ehModelo : ehImagem);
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
          const f = await escolherArquivo(tipo === 'audio' ? EXT_AUDIO : tipo === 'modelo' ? EXT_MODELO : EXT_IMAGEM);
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

export default function Inspetor({ clipe, D, midia, editar, remover, duplicar, irPara, ultimaMudanca, agentes, enviarMidia, projeto, tempo = 0, nSel = 1, estilos = [], salvarEstilo, pedir }) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  if (!clipe) return <p className="vazio">Clique num clipe da timeline ou num elemento da prévia para editar. Sem nada selecionado, aqui aparece o último clipe que um agente mexeu.</p>;

  const p = clipe.props || {};
  const tl = +(tempo - clipe.inicio).toFixed(3); // tempo dentro do clipe
  const dentroClipe = tl >= 0 && tl <= clipe.duracao;
  const chaves = p.chaves || {};
  const tol = 0.5 / (projeto?.fps || 30);
  const chaveAqui = (k) => (chaves[k] || []).find((x) => Math.abs(x.t - tl) < tol);
  const gravarChaves = (k, lista) => {
    const nc = { ...chaves };
    if (lista && lista.length) nc[k] = lista.sort((a, b) => a.t - b.t);
    else delete nc[k];
    const patch = { chaves: Object.keys(nc).length ? nc : null };
    if (!lista?.length && chaves[k]?.length) patch[k] = chaves[k][0].v; // ao tirar o último, fica o valor
    editar(clipe.id, { props: patch });
  };
  // com keyframes, mudar o valor grava/atualiza a chave no tempo atual
  const mudarProp = (k, v) => {
    if (chaves[k]?.length && dentroClipe && v !== null) {
      const resto = chaves[k].filter((x) => Math.abs(x.t - tl) >= tol);
      const ant = chaveAqui(k);
      return gravarChaves(k, [...resto, { t: tl, v, curva: ant?.curva || 'suave' }]);
    }
    editar(clipe.id, { props: { [k]: v } });
  };
  const valorDe = (k) => {
    if (!chaves[k]?.length) return p[k];
    const v = valorNaChave(chaves[k], tl);
    return typeof v === 'number' ? Math.round(v * 100) / 100 : v;
  };
  const alternarChave = (k, atual) => {
    if (!dentroClipe) return;
    const ex = chaveAqui(k);
    if (ex) gravarChaves(k, chaves[k].filter((x) => x !== ex));
    else gravarChaves(k, [...(chaves[k] || []), { t: tl, v: atual, curva: 'suave' }]);
  };
  const pularChave = (k, dir) => {
    const ts = (chaves[k] || []).map((x) => x.t).sort((a, b) => a - b);
    const alvo = dir > 0 ? ts.find((t) => t > tl + tol) : [...ts].reverse().find((t) => t < tl - tol);
    if (alvo != null) irPara(clipe.inicio + alvo);
  };
  const ehTela = ['audio', 'cena3d', 'objeto3d', 'camera'].includes(clipe.tipo);
  const extras = clipe.tipo === 'audio' ? [] : [...(ehTela ? [] : GERAIS.filter(([k]) => !(clipe.tipo === 'forma' && k !== 'escala'))), ...TRANS];
  const meusEstilos = estilos.filter((e) => e.tipo === clipe.tipo);
  const kit = projeto?.kit || null;
  const registro3d = ['cena3d', 'objeto3d', 'camera'].includes(clipe.tipo) ? { cenarios: opcoes3d('cenarios', kit), objetos: opcoes3d('objetos', kit) } : null;
  const campos0 = camposDe(clipe, registro3d);
  const campos = [...campos0, ...extras.filter(([k]) => !campos0.some((c) => c[0] === k))];
  // sugestões para "ponto" da câmera: câmeras nomeadas não são conhecidas aqui; ids dos objetos 3D sim
  const pontos = clipe.tipo === 'camera' ? (projeto?.clipes || []).filter((c) => c.trilha === 'objetos3d').map((c) => c.id) : [];
  const um = ultimaMudanca;

  return (
    <div className="inspetor">
      <div className="props-cab">
        <span className="chip" style={{ background: COR_TRILHA[clipe.trilha] }}>
          <Ic n={clipe.trilha} tam={12} /> {clipe.id}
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
              <Ic n="seta" tam={11} className="seta" />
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

      {nSel > 1 && <div className="aviso-multi">{nSel} clipes selecionados: as mudanças aqui valem para todos os do mesmo tipo.</div>}

      {campos.map(([k, rotulo, tipo, op, padrao]) => {
        if (clipe.tipo === 'emoji' && k === 'emoji' && p.imagem) return null;
        const v = valorDe(k);
        let ctrl;
        if (tipo === 'textarea') ctrl = <textarea id="campo-texto" rows={2} value={v ?? ''} onChange={(e) => mudarProp(k, e.target.value)} spellCheck={false} />;
        else if (tipo === 'linha') ctrl = <input type="text" value={v ?? ''} placeholder={padrao != null ? String(padrao) : ''} onChange={(e) => mudarProp(k, e.target.value)} />;
        else if (tipo === 'fonte' || tipo === 'ponto')
          ctrl = (
            <>
              <input type="text" list={`lista-${tipo}`} value={v ?? ''} placeholder={tipo === 'fonte' ? 'padrão' : 'ex.: inicial, perto, ob3'} onChange={(e) => mudarProp(k, e.target.value || null)} />
              <datalist id={`lista-${tipo}`}>
                {(tipo === 'fonte' ? FONTES_SUGERIDAS : pontos).map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            </>
          );
        else if (tipo === 'sel-cenario' || tipo === 'sel-objeto') {
          const ops = tipo === 'sel-cenario' ? registro3d.cenarios : registro3d.objetos;
          ctrl = (
            <select value={v ?? (tipo === 'sel-cenario' ? 'estudio' : 'caixa')} onChange={(e) => mudarProp(k, e.target.value)}>
              {!ops.some((o) => o.id === v) && v && <option value={v}>{v} (não encontrado)</option>}
              {ops.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </select>
          );
        } else if (tipo === 'xyz') ctrl = <Xyz valor={v} mudar={(x) => mudarProp(k, x)} />;
        else if (tipo === 'cor' || tipo === 'cor?') ctrl = <Cor valor={v ?? padrao} opcional={tipo === 'cor?'} mudar={(x) => mudarProp(k, x)} />;
        else if (tipo === 'faixa') ctrl = <Faixa valor={v} op={op} mudar={(x) => mudarProp(k, x)} />;
        else if (tipo === 'num') ctrl = <input type="number" min={op?.min} step={op?.passo} value={v ?? ''} placeholder={padrao != null ? String(padrao) : 'padrão'} onChange={(e) => mudarProp(k, e.target.value === '' ? null : Number(e.target.value))} />;
        else if (tipo === 'bool') ctrl = <input type="checkbox" checked={v ?? !!padrao} onChange={(e) => mudarProp(k, e.target.checked)} />;
        else if (tipo === 'sel')
          ctrl = (
            <select value={v ?? ''} onChange={(e) => mudarProp(k, e.target.value === '' ? null : typeof op[0] === 'number' ? Number(e.target.value) : e.target.value)}>
              {(v === undefined || k.startsWith('trans')) && <option value="">{k.startsWith('trans') ? 'nenhuma' : 'padrão'}</option>}
              {op.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          );
        else if (tipo === 'midia-imagem' || tipo === 'midia-audio' || tipo === 'midia-modelo')
          ctrl = <Midia valor={v} tipo={tipo.slice(6)} midia={midia} enviarMidia={enviarMidia} mudar={(x) => mudarProp(k, x)} />;
        else if (tipo === 'cor' && v === undefined && padrao) ctrl = <Cor valor={padrao} mudar={(x) => mudarProp(k, x)} />;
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
        const animavel = ANIMAVEL.includes(tipo);
        const temChaves = chaves[k]?.length > 0;
        const aqui = animavel && chaveAqui(k);
        return (
          <label key={k} className={`campo ${tipo === 'textarea' || tipo === 'xyz' ? 'campo-largo' : ''} ${temChaves ? 'com-chaves' : ''}`}>
            <span>
              {rotulo}
              {animavel && (
                <span className="chaves-ctrl" onClick={(e) => e.preventDefault()}>
                  {temChaves && <button className="mini" title="Keyframe anterior" onClick={() => pularChave(k, -1)}>‹</button>}
                  <button
                    className={`losango ${aqui ? 'cheio' : temChaves ? 'meio' : ''}`}
                    disabled={!dentroClipe}
                    title={aqui ? 'Tirar o keyframe deste tempo' : 'Gravar keyframe neste tempo (anima este valor)'}
                    onClick={() => alternarChave(k, v ?? padrao ?? op?.min ?? 0)}
                  >
                    ◆
                  </button>
                  {temChaves && <button className="mini" title="Próximo keyframe" onClick={() => pularChave(k, 1)}>›</button>}
                  {aqui && (
                    <select className="curva" value={aqui.curva || 'suave'} title="Curva até o próximo keyframe" onChange={(e) => gravarChaves(k, chaves[k].map((x) => (x === aqui ? { ...x, curva: e.target.value } : x)))}>
                      {Object.keys(CURVAS).map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  )}
                </span>
              )}
            </span>
            {ctrl}
          </label>
        );
      })}

      {clipe.tipo !== 'audio' && (
        <div className="estilos">
          <div className="estilos-cab">
            <span>Estilos salvos</span>
            <button className="link" onClick={() => {
              const nome = prompt('Nome do estilo:', clipe.nome);
              if (nome) salvarEstilo?.({ nome, tipo: clipe.tipo, props: estiloDe(p) });
            }}>+ salvar este estilo</button>
          </div>
          {meusEstilos.length > 0 && (
            <div className="estilos-lista">
              {meusEstilos.map((e) => (
                <span key={e.nome} className="estilo-chip">
                  <button onClick={() => editar(clipe.id, { props: e.props }, { imediato: true })} title="Aplicar este estilo">{e.nome}</button>
                  <button className="mini" title="Apagar estilo" onClick={() => salvarEstilo?.(e, true)}>×</button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="acoes-clipe">
        <button onClick={() => pedir?.(clipe)} title="Pedir a um agente para mexer neste clipe">Pedir ao agente…</button>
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
