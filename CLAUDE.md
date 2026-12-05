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

Mostre o editor ao usuário: no app Claude, abra http://localhost:5199 no navegador embutido;
fora dele, `node "<PASTA>/iniciar.mjs"` abre o navegador padrão (se o servidor já está ligado,
ele só abre a página).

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
- **Arquivos do usuário** (música, logo, fotos): traga com
  `node agente.mjs Diretor midia '{"caminho":"<caminho completo>"}'` **antes** de chamar a equipe,
  e passe os nomes devolvidos aos agentes.

Só pergunte algo se faltar uma informação essencial (ex.: o nome da marca). Senão, decida.

### 3. Escrever o roteiro

Antes de chamar os agentes, escreva um roteiro com:
- cenas com início e fim (ex.: 3 cenas de 5s num vídeo de 15s);
- paleta (3 a 5 cores em hex) e o clima;
- todos os textos finais, na língua do usuário, curtos (cabem em `largura`, ver AGENTES.md);
- posições (x, y em %) de cada elemento por cena, para ninguém se sobrepor:
  textos no terço de cima ou de baixo, personagens do outro lado, legendas em y≈88
  (no vertical: legendas em y≈72, nada importante acima de y 8 nem abaixo de y 85);
- efeitos de transição (flash curto na troca de cena) e se há áudio;
- se há cena 3D: cenário, objetos (x, z em metros) e um plano de câmera por cena;
- se há narração: as legendas saem com `legendar` (uma ação só; ver AGENTES.md).

### 4. Criar o vídeo e abrir o trabalho

Como **Diretor**, um comando por vez:
1. `node agente.mjs Diretor criar '{"titulo":"…","duracao":15,"formato":"9:16","kit":"<id>"}'`
   (vídeo novo; `formato` e `kit` são opcionais; ele abre sozinho na tela do usuário)
2. `node agente.mjs Diretor entrar '{"papel":"direção"}'`
3. `node agente.mjs Diretor plano '{"tarefas":["Roteiro","Equipe","Revisão","Entrega"]}'`
4. `node agente.mjs Diretor pensar '{"mensagem":"<a ideia do vídeo em 1 frase>"}'`

### 5. Chamar a equipe (em paralelo)

Lance **3 subagentes ao mesmo tempo** (várias chamadas da ferramenta Agent na mesma mensagem),
cada um com a sua área. Sempre os mesmos nomes, para as cores ficarem estáveis:

| Agente | Área (trilhas) |
|---|---|
| **Arte** | `fundo`, `formas`, `cena3d` |
| **Roteirista** | `texto`, `legendas`, `graficos` |
| **Animador** | `personagens`, `objetos3d`, `camera`, `efeitos`, `audio` |

Sem 3D, ignore as trilhas 3D. Se o vídeo tem kit, diga a cada agente para ler o GUIA.md do kit.

Modelo de briefing (adapte e inclua o roteiro inteiro, com as posições):

> Você é o agente "<Nome>" de um estúdio de vídeo ao vivo. Uma pessoa está ASSISTINDO seu
> cursor trabalhar em tempo real, então trabalhe em passos visíveis.
>
> Comandos: `node "<PASTA>/agente.mjs" <Nome> <acao> '<json>'`. Primeiro leia
> `<PASTA>/AGENTES.md` (guia completo). NÃO edite arquivos; só use `agente.mjs`. O estúdio já
> está ligado e o vídeo "<título>" já está ativo.
> <Se tem kit:> O vídeo usa o kit "<id>": leia também `<caminho do GUIA.md>`. As props que você
> não passar vêm do kit (fontes, cores), então passe só o que muda.
>
> RITMO: um único comando `node .../agente.mjs ...` por chamada do Bash. Nunca encadeie com
> `&&` ou `;` e nunca faça chamadas em paralelo. Use `pensar` (1 frase curta) antes de cada
> grupo de edições. Entre 10 e 18 comandos no total.
>
> SUA ÁREA: só as trilhas <…>. Os outros agentes (<nomes e áreas>) trabalham ao mesmo tempo.
> Não mexa nos clipes deles.
>
> ROTEIRO: <cenas, tempos, cores, textos, posições, o que é seu em cada cena>
>
> PASSOS: `entrar` (papel "<…>") → `plano` (4 a 6 tarefas) → para cada tarefa: `pensar`,
> edições, `feito` → `ver <Nome>` para conferir o trabalho dos outros e ler recados → se algo
> seu atrapalhar alguém, ajuste e use `avisar` → `sair` com um resumo de 1 frase.
> No fim, responda em 2 linhas o que você fez.

Depois que os três terminarem, marque `feito` 1 e 2 do Diretor.

### 6. Revisar

Opcional, mas recomendado para vídeos novos: um subagente **Revisor** (sozinho) que roda
`ver Revisor`, usa `olhar` nos pontos críticos, corrige sobreposições, textos longos demais,
horários desencontrados e erros de digitação com `alterar`, avisa quem for afetado e sai.
Mudanças pequenas o Diretor faz direto.

Por fim, como Diretor: `feito` 3, `pensar` com o resumo, `feito` 4 e `sair`.

### 7. Exportar (se o usuário pediu, ou ofereça)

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
3. Escreva o `GUIA.md`: estrutura dos episódios, câmeras e poses disponíveis, regras da série.
4. Rode `node agente.mjs kits`, crie um vídeo de teste curto com o kit e confira com `olhar`
   e no navegador antes de usar de verdade.
