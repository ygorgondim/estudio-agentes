// Modo encenado: o Diretor manda o vídeo inteiro num plano só e o estúdio "encena" a equipe
// (cursores, balões, planos e edições com pausas naturais), sem nenhum agente de IA rodando.
//
// Plano:
// {
//   "velocidade": 1,                       // 2 = duas vezes mais rápido
//   "fases": [                             // cada fase espera a anterior; dentro dela os agentes trabalham juntos
//     { "Locutor":  { "papel": "voz e legendas", "passos": [ ... ] } },
//     { "Arte":     { "papel": "...", "passos": [ ... ] },
//       "Roteirista": { ... } }
//   ]
// }
// Passo: ["acao", {json}]  (as mesmas ações do agente.mjs). Atalhos:
//   "texto solto"                   → pensar
//   ["tarefa", "Nome da tarefa"]    → entra no plano do agente; o próximo "tarefa" (e o fim) marca a anterior como feita
//   {"ref":"titulo1"} no json do adicionar → depois use "@titulo1" no lugar do id
// entrar, plano e sair são automáticos.

const PAUSA = { pensar: 1500, plano: 900, feito: 500, entrar: 700, sair: 600, olhar: 900, avisar: 1100, legendar: 1500, midia: 700, desenhar: 2500 };
const PAUSA_EDICAO = 1000;

let atual = { estado: 'parado' };
export const estadoEncenacao = () => atual;

const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

function trocarRefs(v, refs) {
  if (typeof v === 'string' && v.startsWith('@') && refs[v.slice(1)]) return refs[v.slice(1)];
  if (Array.isArray(v)) return v.map((x) => trocarRefs(x, refs));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocarRefs(x, refs)]));
  return v;
}

function normalizar(passo) {
  if (typeof passo === 'string') return ['pensar', { mensagem: passo }];
  if (Array.isArray(passo) && typeof passo[0] === 'string') return [passo[0], passo[1] ?? {}];
  throw new Error(`passo inválido: ${JSON.stringify(passo).slice(0, 80)}`);
}

export function validarPlano(plano) {
  const fases = Array.isArray(plano?.fases) ? plano.fases : plano?.agentes ? [plano.agentes] : null;
  if (!fases?.length) throw new Error('o plano precisa de "fases": [{ "Agente": {"papel","passos":[...]}, ... }, ...]');
  let total = 0;
  for (const f of fases)
    for (const [nome, a] of Object.entries(f)) {
      if (!Array.isArray(a?.passos)) throw new Error(`o agente "${nome}" precisa de "passos": [...]`);
      a.passos.forEach(normalizar);
      total += a.passos.length;
    }
  return { fases, total };
}

export function encenar(plano, executar) {
  if (atual.estado === 'encenando') throw new Error('já existe uma encenação em andamento');
  const { fases, total } = validarPlano(plano);
  const vel = Math.max(0.25, Math.min(8, Number(plano.velocidade) || 1));
  const refs = {};
  const st = (atual = { estado: 'encenando', feitos: 0, total, erros: [], ids: refs, inicio: Date.now() });

  async function rodarAgente(nome, a) {
    const tarefas = a.passos.map(normalizar).filter(([acao]) => acao === 'tarefa').map(([, t]) => String(t.texto ?? t));
    const fazer = async (acao, json) => {
      const corpo = trocarRefs({ ...json }, refs);
      const ref = corpo.ref;
      delete corpo.ref;
      try {
        const r = await executar({ ...corpo, agente: nome, acao });
        if (ref && r?.id) refs[ref] = r.id;
        return r;
      } catch (e) {
        st.erros.push(`${nome} ${acao}${ref ? ` (${ref})` : ''}: ${e.message}`);
      } finally {
        await dormir((PAUSA[acao] ?? PAUSA_EDICAO) / vel);
      }
    };
    await fazer('entrar', { papel: a.papel || '' });
    if (tarefas.length) await fazer('plano', { tarefas });
    let n = 0;
    for (const p of a.passos) {
      const [acao, json] = normalizar(p);
      if (acao === 'tarefa') {
        if (n) await fazer('feito', { n });
        n += 1;
      } else await fazer(acao, typeof json === 'object' ? json : {});
      st.feitos += 1;
    }
    if (n) await fazer('feito', { n });
    await fazer('sair', { mensagem: a.resumo || 'terminei minha parte' });
  }

  (async () => {
    for (const fase of fases) {
      // começos levemente desencontrados, como gente de verdade
      await Promise.all(Object.entries(fase).map(async ([nome, a], i) => {
        await dormir((i * 450) / vel);
        await rodarAgente(nome, a);
      }));
    }
    st.estado = 'pronto';
    st.fim = Date.now();
  })().catch((e) => {
    st.estado = 'erro';
    st.erros.push(e.message);
  });
  return { ok: true, total };
}
