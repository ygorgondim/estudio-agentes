#!/usr/bin/env node
// Linha de comando que o Claude e os agentes usam para editar vídeos no estúdio.
//   node agente.mjs videos                      lista os vídeos (e qual está ativo / na tela)
//   node agente.mjs ver [SeuNome]               mostra o vídeo ativo (e seus recados)
//   node agente.mjs kits                        lista os kits (estilos de séries) e o que cada um traz
//   node agente.mjs encenar plano.json          o estúdio encena a equipe inteira a partir de um plano (barato)
//   node agente.mjs checar                      confere o vídeo ativo em texto (sobreposições, textos longos…)
//   node agente.mjs folha [t1,t2]               uma imagem com um quadro por cena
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

  if (primeiro === 'encenar') {
    // node agente.mjs encenar plano.json  → o estúdio encena a equipe inteira; espera e mostra só o resumo
    if (!acao) throw Object.assign(new Error('passe o arquivo do plano: node agente.mjs encenar plano.json'), { doServidor: true });
    const fs = await import('node:fs');
    let plano;
    try {
      plano = JSON.parse(fs.readFileSync(path.resolve(acao), 'utf8'));
    } catch (e) {
      throw Object.assign(new Error(`não consegui ler o plano (${e.message})`), { doServidor: true });
    }
    const r = await (await fetch(`${BASE}/api/encenar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plano) })).json();
    if (!r.ok) throw Object.assign(new Error(r.erro), { doServidor: true });
    console.log(`Encenando ${r.total} passos…`);
    let e;
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 1500));
      e = await pegar('/api/encenacao');
      if (e.estado !== 'encenando') break;
    }
    const seg = Math.round(((e.fim || Date.now()) - e.inicio) / 1000);
    console.log(`${e.estado === 'pronto' ? 'Pronto' : 'Parou'} em ${seg}s · ${e.feitos}/${e.total} passos · ${e.erros.length} erro(s)`);
    for (const x of e.erros) console.log(`  ERRO ${x}`);
    if (Object.keys(e.ids || {}).length) console.log(`ids: ${Object.entries(e.ids).map(([k, v]) => `${k}=${v}`).join(' ')}`);
    return;
  }

  if (primeiro === 'janela') {
    // node agente.mjs janela [--de-novo]  → abre o estúdio numa janela de app ao lado (se ainda não houver uma)
    const { abertas } = await pegar('/api/janela');
    if (abertas && !process.argv.includes('--de-novo')) return console.log('A janela do estúdio já está aberta.');
    const { abrirJanela } = await import('./janela.mjs');
    const r = abrirJanela(BASE);
    console.log(r.ok ? `Abri o estúdio numa janela ao lado (${r.navegador}).` : `Não abri a janela: ${r.erro}. Abra ${BASE} no navegador.`);
    return;
  }

  if (primeiro === 'checar') {
    const { video, problemas } = await pegar(`/api/checar${acao ? `?video=${encodeURIComponent(acao)}` : ''}`);
    console.log(problemas.length ? `${problemas.length} problema(s) em "${video}":\n${problemas.map((p) => `  - ${p}`).join('\n')}` : `Nenhum problema encontrado em "${video}".`);
    return;
  }

  if (primeiro === 'folha') {
    // node agente.mjs folha [t1,t2,...]  → uma imagem com um quadro por cena (ou nos tempos dados)
    const tempos = acao ? acao.split(',').map(Number).filter((n) => !Number.isNaN(n)) : null;
    const r = await (await fetch(`${BASE}/api/folha`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tempos }) })).json();
    if (!r.ok) throw Object.assign(new Error(r.erro), { doServidor: true });
    console.log(`Folha de contato (${r.tempos.map((t) => `${t}s`).join(', ')}): ${r.arquivo}`);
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
    const travas = Object.entries(projeto.trilhasEstado || {}).filter(([, e]) => e.travada).map(([t]) => t);
    if (travas.length) console.log(`🔒 Trilhas travadas pelo usuário (não mexa): ${travas.join(', ')}`);
    if (projeto.marcadores?.length) console.log(`Marcadores: ${projeto.marcadores.map((m) => `${fmt(m.t)}${m.nome ? ` "${m.nome}"` : ''}`).join(', ')}`);
    const abertos = (projeto.comentarios || []).filter((c) => !c.resolvido);
    if (abertos.length) {
      console.log(`\n📝 Pedidos e comentários do usuário (atenda e depois rode: resolver '{"id":"<id>","resposta":"..."}'):`);
      for (const c of abertos) console.log(`  [${c.id}] ${c.tipo === 'pedido' ? `pedido${c.para ? ` para ${c.para}` : ''}` : 'nota'}${c.clipe ? ` · clipe ${c.clipe}` : ''}${c.t != null ? ` · em ${fmt(c.t)}` : ''}: ${c.texto}`);
    }
    for (const t of projeto.trilhas) {
      const cs = projeto.clipes.filter((c) => c.trilha === t.id).sort((a, b) => a.inicio - b.inicio);
      console.log(`\n[${t.id}] ${cs.length ? '' : '(vazia)'}`);
      for (const c of cs)
        console.log(`  ${c.id.padEnd(5)} ${fmt(c.inicio)}–${fmt(c.inicio + c.duracao)}  "${c.nome}"  por ${c.autor}${c.oculto ? ' [oculto]' : ''}${c.grupo ? ` [grupo ${c.grupo}]` : ''}  ${JSON.stringify(c.props)}`);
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
