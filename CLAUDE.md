# Estúdio de Agentes

Editor de vídeo onde uma equipe de agentes do Claude edita ao vivo (cursores, timeline e prévia
em tempo real). O usuário assiste no navegador em http://localhost:5199 e pode editar à mão depois.

- `agente.mjs`: linha de comando que edita os vídeos. **Toda edição passa por ela.**
- `AGENTES.md`: ações e propriedades (leia antes de editar).
- `videos/<slug>/`: cada vídeo (projeto, histórico, mídia, MP4s). Não edite esses arquivos à mão.
- `kits/<id>/`: o estilo de uma série de vídeos (`kit.js` + `GUIA.md`). Veja **Kits** no fim.
- `servidor/`, `src/`: o próprio app (só mexa se o usuário pedir mudanças no app).

Fale com o usuário em português do Brasil, a menos que ele use outra língua.

## Como fazer um vídeo

Use quando o usuário pedir um vídeo novo ("faz um vídeo de 15s sobre…") ou mudanças num vídeo
que já existe. Nos comandos abaixo, `<PASTA>` é a pasta onde está este arquivo. Se a sessão
estiver em outra pasta, use caminhos completos: `node "<PASTA>/agente.mjs" ...`.

### 1. Ligar o estúdio

Rode `node "<PASTA>/agente.mjs" videos`. Se der "não consegui falar com o estúdio":
- no app Claude (aba Code) com a sessão nesta pasta: `preview_start` com o nome `estudio`;
- em qualquer outro caso: rode `node "<PASTA>/iniciar.mjs" --sem-navegador` **em segundo plano**
  (run_in_background) e repita `videos` até responder (instala as dependências na primeira vez).

Para economizar: não leia arquivos do estúdio além deste, do AGENTES.md e do GUIA do kit; não
exporte nem olhe quadros para revisar (use `checar` e, se preciso, uma `folha`).

Mostre o editor ao usuário **logo no começo**: `node "<PASTA>/agente.mjs" janela` abre o estúdio
numa janela de app (Edge/Chrome, sem abas, como um PWA) na metade direita da tela; se ela já
está aberta, não abre outra. Só se esse comando falhar: no app Claude, abra http://localhost:5199
no navegador embutido; fora dele, `node "<PASTA>/iniciar.mjs"`.

### 2. Entender o pedido

- **Vídeo novo**: defina título, duração (padrão 15s; máximo 600s) e formato: `16:9`
  (padrão), `9:16` (Reels, TikTok, Shorts, "vertical", "viral"), `1:1` ou `4:5` (feed).
- **Série com kit**: rode `node agente.mjs kits`. Se o pedido é de uma série que já tem kit
  (pelo nome, pelo tema ou porque o usuário disse), use `"kit":"<id>"` no `criar` e **leia o
  GUIA.md do kit** antes do roteiro: ele manda na estrutura, nas cores e nos personagens.
  Se o usuário está começando uma série nova com estilo próprio, ofereça criar um kit (veja **Kits**).
- **Vídeo existente**: `videos` mostra os vídeos. "Este vídeo" / "o que está aberto" é o marcado
  `NA TELA`. Torne-o ativo: `node agente.mjs Diretor abrir '{"video":"<slug>"}'`. Rode
  `ver Diretor` para ver os clipes antes de planejar. Mudanças pequenas (trocar um texto, uma cor)
  você faz sozinho como Diretor, sem montar equipe.
- **Imagens SVG que você mesmo desenha** (logo, ícone, ilustração): antes de escrever, rode
  `node agente.mjs Arte desenhar '{"nome":"Logo","tipo":"svg","caminho":"<caminho completo do .svg>","partes":[...]}'`,
  escreva o arquivo **em 2 a 4 etapas** (formas grandes primeiro, detalhes depois; cada etapa
  salva o arquivo inteiro), termine com `desenhar '{"pronto":true}'` e traga com `midia`.
- **Arquivos do usuário** (música, narração, logo, fotos): traga com
  `node agente.mjs Diretor midia '{"caminho":"<caminho completo>"}'` **antes** de chamar a equipe,
  e passe os nomes devolvidos aos agentes.
- **Áudio: de onde vem.** Na maioria das vezes o usuário traz a narração e as faixas, ou elas já
  estão nos assets (a "Mídia disponível" do `ver`, e os assets do kit, que o `kits` lista com o
  caminho). Use sempre o que já existe. **Só gere voz, efeitos ou música com o ElevenLabs se o
  usuário pedir isso neste pedido** ("gera a narração", "cria os efeitos", "usa voz do ElevenLabs").
  Quem gera é o Diretor, com as ferramentas do ElevenLabs desta sessão: gere, salve o arquivo,
  traga com `midia` e só então chame o Locutor/Sonoplasta. Gerar gasta créditos do usuário.

- **Pedidos do estúdio** ("atende os pedidos", "vê o que eu marquei"): rode `ver Diretor`; a seção
  📝 lista os pedidos e comentários que o usuário deixou na timeline (clipe, tempo, para quem). Atenda
  cada um como o agente pedido e rode `node agente.mjs <Agente> resolver '{"id":"…","resposta":"…"}'`.
  Respeite as trilhas 🔒 travadas e use os marcadores para alinhar cortes.

Só pergunte algo se faltar uma informação essencial (ex.: o nome da marca). Senão, decida.

### 3. Escrever o roteiro

Planeje (na sua cabeça ou direto no plano do passo 5; não precisa mostrar ao usuário):
- cenas com início e fim (ex.: 3 cenas de 5s num vídeo de 15s);
- paleta (3 a 5 cores em hex) e o clima;
- todos os textos finais, na língua do usuário, curtos (cabem em `largura`, ver AGENTES.md);
- posições (x, y em %) de cada elemento por cena, para ninguém se sobrepor:
  textos no terço de cima ou de baixo, personagens do outro lado, legendas em y≈88
  (no vertical: legendas em y≈72, nada importante acima de y 8 nem abaixo de y 85);
- efeitos de transição (flash curto na troca de cena) e quais áudios existem (nomes dos arquivos);
- se há cena 3D: cenário, objetos (x, z em metros) e um plano de câmera por cena;
- se há narração: as legendas saem com `legendar` (uma ação só; ver AGENTES.md).

### 4. Criar o vídeo

Como **Diretor**:
1. `node agente.mjs Diretor criar '{"titulo":"…","duracao":15,"formato":"9:16","kit":"<id>"}'`
   (vídeo novo; `formato` e `kit` são opcionais; ele abre sozinho na tela do usuário)
2. Se há narração: traga a voz com `midia` e rode você mesmo
   `node agente.mjs Locutor legendar '{"texto":"<roteiro>","arquivo":"<voz>"}'`, depois `ver`
   para pegar os tempos das legendas e **acertar as cenas pela voz** antes do plano.

### 5. Encenar a equipe (padrão: barato)

**Não use subagentes.** Você planeja o vídeo inteiro e o estúdio *encena* a equipe: os
cursores de Arte, Roteirista, Animador etc. entram, pensam e montam os clipes na tela, em
paralelo, sem nenhuma IA a mais rodando. O usuário vê a equipe trabalhando; quem pensou foi você.

1. Escreva o plano num arquivo JSON na sua pasta de rascunho (não em `videos/`), no formato
   de **Modo encenado** do AGENTES.md: fases, e em cada fase os agentes com `papel` e `passos`.
2. Distribua o trabalho pelos papéis (cada um com cor fixa no editor):

   | Agente | Trilhas |
   |---|---|
   | **Locutor** | `audio` (só a voz) e `legendas` (fase 1, se há narração) |
   | **Arte** | `fundo`, `formas`, `cena3d` |
   | **Roteirista** | `texto`, `graficos` (e `legendas` se não há Locutor) |
   | **Animador** | `personagens`, `objetos3d`, `camera`, `efeitos` |
   | **Sonoplasta** | `audio` (efeitos e música, nunca a voz), se há sons nos assets ou o usuário pediu |
   | **Checador** | só `pensar`/`avisar` sobre fatos arriscados (vídeos com dicas, saúde, dados, preços) |
   | **Revisor** | correções finais com `alterar` (opcional, última fase) |

   Cada agente: 2 a 5 `tarefa`s, um `pensar` curto antes de cada grupo de edições, uns
   `avisar` entre eles quando faz sentido. Use `ref`/`@ref` para alterar um clipe criado antes.
3. `node agente.mjs encenar <plano.json>`: espera terminar e mostra só o resumo e os erros.
   Se houver erro, corrija com comandos avulsos (`node agente.mjs Arte alterar '…'`); não
   reencene tudo.

Áudio: use só o que existe ("Mídia disponível" do `ver` e os assets do kit, trazidos com
`midia` antes do plano). Só gere voz, efeitos ou música com o ElevenLabs se o usuário pediu.

**Modo equipe real** (só se o usuário pedir "agentes de verdade", "subagentes" ou "equipe
real"): cada papel vira um subagente (ferramenta Agent) que usa `agente.mjs` comando a
comando. Custa muito mais tokens. Briefing: o roteiro inteiro com posições, a área de cada um,
"um comando por chamada do Bash, 10 a 18 comandos, `entrar`, `plano`, `pensar`, `feito`, `sair`".

### 6. Conferir (barato primeiro)

1. `node agente.mjs checar`: conferência em texto (sobreposições, textos que não cabem, área
   segura do vertical, legendas encavaladas, buracos sem fundo, mídia que falta). Corrija o que
   aparecer com `alterar` e rode de novo.
2. Só se precisar ver: `node agente.mjs folha` gera **uma** imagem com um quadro por cena
   (ou `folha 1.5,4,9` para tempos escolhidos). Leia essa imagem uma vez.
3. **Nunca exporte para revisar** nem olhe quadros um a um: a prévia é igual à exportação.

### 7. Exportar (só se o usuário pediu, ou ofereça)

`node "<PASTA>/agente.mjs" exportar` gera o MP4 do vídeo ativo e mostra onde salvou
(`videos/<slug>/exportacoes/`). A primeira exportação num computador baixa o renderizador
(~300 MB) e demora alguns minutos; as seguintes levam ~20–60s (com cena 3D, mais: rode em
segundo plano).

### 8. Responder ao usuário

Diga em poucas linhas: o que foi feito, o link `http://localhost:5199/#/v/<slug>`, e o caminho
do MP4 se exportou. Lembre que dá para editar à mão no editor (arrastar, mudar textos, Ctrl+Z).

## Regras

- Nunca edite `videos/**` direto: sempre via `agente.mjs` (senão o editor não vê a mudança).
- Respeite edições do usuário (autor "Você"): não desfaça o que ele mudou à mão.
- Se um comando der erro, leia a mensagem e corrija; não repita igual.
- Para mudar o próprio app (`src/`, `servidor/`), trabalhe normalmente com os arquivos e teste
  no navegador.

## Kits (estilo de uma série)

Um kit guarda o que se repete numa série de vídeos: formato, paleta, fontes, padrões das props
(ex.: estilo das legendas), cenários e objetos 3D próprios (personagens, cenários) e um GUIA
para os agentes. Cada kit é uma pasta `kits/<id>/` (id em minúsculas, com hífens). O servidor
vigia a pasta e reconhece kits novos ou alterados sozinho; `node agente.mjs kits` lista o que
carregou (e mostra o erro, se um kit quebrar).

**Os kits do usuário não vão para o GitHub** (o `.gitignore` só deixa passar `kits/exemplo`).
Para guardar os kits em outro lugar (ex.: OneDrive), use `"pastaKits"` no `estudio.config.json`.

### Criar um kit para uma série nova

Quando o usuário mostrar um projeto ou uma série com estilo próprio ("meus vídeos de X são
assim…", uma pasta com um projeto antigo, referências):

1. Estude o material: formato, fontes, cores, como são as legendas, o contador, os rótulos,
   personagens e cenários, a estrutura dos episódios.
2. Copie `kits/exemplo/` para `kits/<id>/` e adapte o `kit.js` (o exemplo é comentado):
   - `nome`, `descricao`, `formato`, `paleta`, `fontes` (Google Fonts pelo nome; arquivos
     locais em `fontes: [{familia, arquivo}]`, com o arquivo na pasta do kit);
   - `padroes`: props por tipo de clipe (`legenda`, `texto`, `grafico`, `cena3d`, `objeto3d`…);
   - `cenarios` / `objetos`: `{ nome, descricao, props: {chave: [tipo, padrão]}, criar(ctx) }`.
     `criar` recebe `{THREE, props, ...}` e devolve `{ objeto, atualizar?(ctx), cameras?, fundo?,
     nevoa?, sol?, pos? }`; `atualizar` roda a cada quadro com `{t, tVideo, props, camera, objeto}`.
     **Sem `import`** no `kit.js`: tudo vem pelo `ctx`. Anime só em função de `t` (nada de
     `Math.random` solto ou relógio), para a exportação sair igual à prévia.
   **Mostre o desenho no estúdio, em tempo real (sem custo):** para cada objeto, personagem ou
   cenário: rode `node agente.mjs Arte desenhar '{"nome":"Robô","id":"robo","tipo":"personagem","partes":["corpo","cabeça","braços"]}'`,
   depois escreva-o no `kit.js` **em 2 a 4 edições** (a base primeiro e salve; depois os
   detalhes, uma parte por edição). A cada salvamento a prancheta mostra o objeto real ganhando
   as peças novas. No fim: `node agente.mjs Arte desenhar '{"pronto":true}'`.
3. Escreva o `GUIA.md`: estrutura dos episódios, câmeras e poses disponíveis, regras da série.
4. Rode `node agente.mjs kits`, crie um vídeo de teste curto com o kit e confira com `olhar`
   e no navegador antes de usar de verdade.
