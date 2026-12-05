#!/usr/bin/env node
// Linha de comando que o Claude e os agentes usam para editar vídeos no estúdio.
//   node agente.mjs videos                      lista os vídeos (e qual está ativo / na tela)
//   node agente.mjs ver [SeuNome]               mostra o vídeo ativo (e seus recados)
//   node agente.mjs kits                        lista os kits (estilos de séries) e o que cada um traz
//   node agente.mjs <Agente> <acao> '<json>'    executa uma ação no vídeo ativo
// Exemplo:
//   node agente.mjs Diretor criar '{"titulo":"Promo de sexta","duracao":15}'
//   node agente.mjs Roteirista adicionar '{"trilha":"texto","inicio":1,"duracao":3,"nome":"Título","props":{"texto":"Olá"}}'
// Guia completo: AGENTES.md (ações) e CLAUDE.md (como montar a equipe).
import path from 'node:path';

const BASE = process.env.ESTUDIO_URL || 'http://localhost:5199';
const [, , primeiro, acao, json] = process.argv;

const fmt = (s) => `${Number(s).toFixed(1)}s`;

async function pegar(rota) {
  const r = await fetch(`${BASE}${rota}`);
  const j = await r.json();
  if (j.ok === false) throw Object.assign(new Error(j.erro), { doServidor: true });
  return j;
}

function mostrarKit(k, doVideo) {
  console.log(`
${doVideo ? 'Kit deste vídeo' : 'Kit'}: ${k.id} · "${k.nome}"${k.erro ? `  [ERRO: ${k.erro}]` : ''}`);
  if (k.descricao) console.log(`  ${k.descricao}`);
  if (k.formato) console.log(`  formato: ${k.formato}`);
  if (k.paleta) console.log(`  paleta: ${k.paleta.join(' ')}`);
  if (k.guia) console.log(`  GUIA (leia antes de editar): ${k.guia}`);
  const props = (p) => Object.entries(p || {}).map(([n, d]) => `${n}: ${d}`).join('; ');
  for (const c of k.cenarios || []) console.log(`  cenário "${c.id}": ${c.nome}${c.descricao ? ` · ${c.descricao}` : ''}${Object.keys(c.props).length ? `
      props: ${props(c.props)}` : ''}`);
  for (const o of k.objetos || []) console.log(`  objeto "${o.id}": ${o.nome}${o.descricao ? ` · ${o.descricao}` : ''}${Object.keys(o.props).length ? `
      props: ${props(o.props)}` : ''}`);
  const midias = k.midias || [];
  if (midias.length) {
    console.log(`  assets do kit (traga para o vídeo com a ação "midia" e o caminho):`);
    for (const t of ['som', 'imagem', 'modelo']) for (const m of midias.filter((x) => x.tipo === t)) console.log(`    ${t.padEnd(6)} ${m.caminho}`);
  }
  if (k.padroes && Object.keys(k.padroes).length) console.log(`  padrões automáticos: ${Object.entries(k.padroes).map(([t, p]) => `${t} ${JSON.stringify(p)}`).join(' · ')}`);
}

async function main() {
  if (!primeiro || primeiro === 'ajuda' || primeiro === '--help') {
    console.log(
      "Uso:\n  node agente.mjs videos\n  node agente.mjs ver [SeuNome]\n  node agente.mjs kits\n  node agente.mjs exportar [slug]\n  node agente.mjs <Agente> <acao> '<json>'\nVeja AGENTES.md para as ações e propriedades.",
    );
    return;
  }

  if (primeiro === 'videos') {
    const { videos, ativo, aberto, pasta } = await pegar('/api/videos');
    console.log(`Pasta: ${pasta}`);
    if (!videos.length) console.log('Nenhum vídeo ainda. Crie um com: node agente.mjs <SeuNome> criar \'{"titulo":"...","duracao":15}\'');
    for (const v of videos) {
      const marcas = [v.slug === ativo ? 'ATIVO (agentes)' : '', v.slug === aberto ? 'NA TELA' : ''].filter(Boolean).join(', ');
      console.log(`  ${v.slug.padEnd(36)} "${v.titulo}" · ${v.duracao}s · ${v.clipes} clipes${marcas ? `  ← ${marcas}` : ''}`);
    }
    if (aberto && aberto !== ativo) console.log(`\nO usuário está vendo "${aberto}". Para editar esse: node agente.mjs <SeuNome> abrir '{"video":"${aberto}"}'`);
    return;
  }

  if (primeiro === 'kits') {
    const { kits, pasta } = await pegar('/api/kits');
    console.log(`Pasta dos kits: ${pasta}`);
    if (!kits.length) console.log('Nenhum kit. Copie kits/exemplo para kits/<nome-da-serie> para criar um.');
    for (const k of kits) mostrarKit(k);
    return;
  }

  if (primeiro === 'exportar') {
    // node agente.mjs exportar [slug]  → gera o MP4 e espera terminar
    const slug = acao || (await pegar('/api/videos')).ativo;
    if (!slug) throw Object.assign(new Error('nenhum vídeo ativo; passe o slug: node agente.mjs exportar <slug>'), { doServidor: true });
    const r = await (await fetch(`${BASE}/api/exportar?video=${encodeURIComponent(slug)}`, { method: 'POST' })).json();
    if (!r.ok) throw Object.assign(new Error(r.erro), { doServidor: true });
    console.log(`Exportando "${slug}"…`);
    let ultimo = '';
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 2000));
      const { exportacao: e } = await pegar('/api/videos');
      const linha = `${e.estado} ${Math.round((e.progresso || 0) * 100)}%`;
      if (linha !== ultimo) console.log(`  ${linha}`);
      ultimo = linha;
      if (e.estado === 'erro') throw Object.assign(new Error(e.erro), { doServidor: true });
      // o servidor reiniciou no meio (ex.: um arquivo do app mudou): a exportação se perdeu
      if (e.estado === 'parado') throw Object.assign(new Error('a exportação parou (o estúdio reiniciou no meio). Rode o exportar de novo.'), { doServidor: true });
      if (e.estado === 'pronto') {
        const { videos, pasta } = await pegar('/api/videos');
        if (!videos.some((v) => v.slug === slug)) break;
        console.log(`Pronto: ${path.join(pasta, slug, 'exportacoes', e.arquivo)}`);
        console.log(`Link para baixar: ${BASE}/v/${slug}/exportacoes/${encodeURIComponent(e.arquivo)}?baixar`);
        break;
      }
    }
    return;
  }

  if (primeiro === 'ver') {
    const quem = acao; // node agente.mjs ver <SeuNome>  → também mostra seus recados
    const { video, projeto, agentes, recados, midia, kit, kits } = await pegar(`/api/estado${quem ? `?agente=${encodeURIComponent(quem)}` : ''}`);
    console.log(`Vídeo ativo: ${video}`);
    console.log(`Projeto: "${projeto.titulo}" · ${projeto.duracao}s · formato ${projeto.formato || '16:9'} (${projeto.largura}x${projeto.altura}) @ ${projeto.fps}fps · kit: ${projeto.kit || 'nenhum'}`);
    if (kit) mostrarKit(kit, true);
    else if (kits?.length) console.log(`Kits disponíveis: ${kits.map((k) => k.id).join(', ')} (use "meta" com {"kit":"<id>"} para usar um)`);
    console.log(`Agentes: ${Object.values(agentes).map((a) => `${a.nome}${a.papel ? ` (${a.papel})` : ''}${a.status === 'concluido' ? ' [concluído]' : ''}`).join(', ') || 'nenhum'}`);
    console.log(`Mídia disponível: ${midia.length ? midia.join(', ') : 'nenhuma'}`);
    if (quem) {
      const plano = agentes[quem]?.plano || [];
      if (plano.length) console.log(`Seu plano: ${plano.map((t, i) => `${i + 1}.${t.feito ? '✓' : ' '} ${t.texto}`).join(' | ')}`);
      console.log(recados.length ? `\n📩 Recados novos para você:\n${recados.map((m) => `  de ${m.de}: ${m.mensagem}`).join('\n')}` : '\n📩 Nenhum recado novo.');
    }
    for (const t of projeto.trilhas) {
      const cs = projeto.clipes.filter((c) => c.trilha === t.id).sort((a, b) => a.inicio - b.inicio);
      console.log(`\n[${t.id}] ${cs.length ? '' : '(vazia)'}`);
      for (const c of cs)
        console.log(`  ${c.id.padEnd(5)} ${fmt(c.inicio)}–${fmt(c.inicio + c.duracao)}  "${c.nome}"  por ${c.autor}${c.oculto ? ' [oculto]' : ''}  ${JSON.stringify(c.props)}`);
    }
    return;
  }

  let corpo = {};
  if (json) {
    try {
      corpo = JSON.parse(json);
    } catch {
      console.error('Erro: o terceiro argumento precisa ser JSON válido (entre aspas simples).');
      process.exit(1);
    }
  }
  if (acao === 'midia' && corpo.caminho) corpo.caminho = path.resolve(corpo.caminho);
  const r = await fetch(`${BASE}/api/acao`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...corpo, agente: primeiro, acao }),
  });
  const res = await r.json();
  if (!res.ok) {
    console.error(`Erro: ${res.erro}`);
    process.exit(1);
  }
  console.log(JSON.stringify(res));
}

main().catch((e) => {
  if (e.doServidor) console.error(`Erro: ${e.message}`);
  else console.error(`Erro: não consegui falar com o estúdio em ${BASE} (${e.message}). Ligue-o com "npm start" na pasta do estúdio.`);
  process.exit(1);
});
