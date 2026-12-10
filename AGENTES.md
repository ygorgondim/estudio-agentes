# Guia para agentes do estúdio

Os vídeos são editados **só** pela linha de comando `agente.mjs`. Cada comando aparece ao vivo
no editor: o seu cursor vai até o clipe, faz a mudança e a prévia atualiza.

O estúdio guarda vários vídeos. Os comandos agem sobre o **vídeo ativo** (o último criado ou
aberto com `criar`/`abrir`). Quem coordena a equipe cria ou abre o vídeo antes de chamar os agentes.

Rode na pasta do projeto, **um comando por chamada do Bash**. Nunca faça várias chamadas
de ferramenta ao mesmo tempo e nunca encadeie comandos com `&&` ou `;`. Quem assiste
precisa ver cada passo.

```
node agente.mjs videos                                # lista os vídeos (ATIVO e NA TELA)
node agente.mjs ver <SeuNome>                         # vídeo ativo: formato, kit, ids dos clipes, seu plano e RECADOS
node agente.mjs kits                                  # kits instalados (cenários, objetos e padrões de cada um)
node agente.mjs <SeuNome> <acao> '<json>'             # executa uma ação no vídeo ativo
node agente.mjs exportar [slug]                       # gera o MP4 (só quem coordena, no fim)
```

**Se o vídeo tem um kit**, o `ver` mostra o caminho do GUIA dele: leia antes de editar. O kit
traz o estilo da série (fontes, cores, cenários 3D, personagens) e preenche sozinho as props
que você não passar.

## Ações

| ação | json | o que faz |
|---|---|---|
| `criar` | `{"titulo","duracao","formato"?,"kit"?}` | cria um vídeo novo vazio e o torna ativo (só quem coordena) |
| `abrir` | `{"video":"slug"}` | torna ativo um vídeo que já existe (só quem coordena) |
| `midia` | `{"caminho":"C:/.../musica.mp3"}` | copia áudio, imagem ou modelo 3D (.glb) para a mídia do vídeo; devolve o nome do arquivo |
| `entrar` | `{"papel":"..."}` | apresenta você no painel (faça primeiro) |
| `plano` | `{"tarefas":["...","..."]}` | publica sua lista de tarefas (aparece com barra de progresso) |
| `feito` | `{"n":1}` | marca a tarefa n (começa em 1) do seu plano como concluída |
| `pensar` | `{"mensagem":"..."}` | balão de pensamento no seu cursor (curto, 1 frase) |
| `avisar` | `{"para":"Nome","mensagem":"..."}` | manda um recado para outro agente (ele vê no `ver`) |
| `desenhar` | `{"nome":"Robô","id":"robo","tipo":"personagem","partes":["corpo","cabeça"]}` | só visual: abre uma prancheta no editor com o desenho **real** do objeto/personagem/cenário do kit (`tipo`: `objeto`, `personagem` ou `cenario`; `id` é a chave em `objetos`/`cenarios` do kit.js). Antes de existir mostra um rascunho; a cada vez que o `kit.js` é salvo, ela remonta o objeto peça por peça com as peças novas. Termine com `{"pronto":true}` |
| `desenhar` (SVG) | `{"nome":"Logo","tipo":"svg","caminho":"C:/…/logo.svg","partes":["forma","olhos"]}` | igual, para uma imagem SVG que você está escrevendo: o estúdio vigia o arquivo em `caminho` e, a cada salvamento, desenha na prancheta só os traços novos. Depois traga o SVG pronto com `midia` |
| `olhar` | `{"id":"tx3"}` ou `{"tempo":4.5}` | leva o cursor até um clipe ou momento, sem mudar nada |
| `adicionar` | `{"trilha","inicio","duracao","nome","props"}` | cria um clipe; devolve o `id` |
| `alterar` | `{"id", "inicio"?, "duracao"?, "nome"?, "props"?, "grupo"?}` | muda um clipe (props são mescladas; `null` apaga uma prop; `grupo` junta clipes que andam juntos no editor) |
| `remover` | `{"id"}` | apaga um clipe |
| `legendar` | veja **Legendas automáticas** | cria as legendas do vídeo inteiro de uma vez |
| `meta` | `{"titulo"?, "duracao"?, "formato"?, "kit"?, "marcadores"?}` | título, duração (s), formato e kit do vídeo; `marcadores` = `[{"t":2.5,"nome":"batida"}]` (a lista inteira) |
| `resolver` | `{"id","resposta"?}` | marca como atendido um pedido/comentário do usuário (os abertos aparecem no `ver`) |
| `desfazer` / `refazer` | `{}` | desfaz / refaz a última mudança no vídeo |
| `sair` | `{"mensagem":"..."}` | marca você como concluído |

Tempos em segundos. Um clipe não pode passar do fim do vídeo.

**Formatos:** `16:9` (1920×1080, padrão), `9:16` (1080×1920, Reels/TikTok/Shorts), `1:1`
(1080×1080), `4:5` (1080×1350). Se o vídeo tem kit, o formato padrão vem do kit.

## Modo encenado (o jeito barato)

Quem coordena manda o vídeo inteiro num plano só e o estúdio encena a equipe: entra cada
agente, publica o plano, mostra os balões e faz as edições com pausas naturais, os agentes da
mesma fase ao mesmo tempo.

```
node agente.mjs encenar plano.json     # espera terminar; mostra o resumo, os erros e os ids
node agente.mjs checar [slug]          # conferência em texto do vídeo
node agente.mjs folha [1.5,4,9]        # uma imagem com um quadro por cena (ou nos tempos dados)
```

```json
{
  "velocidade": 1,
  "fases": [
    { "Locutor": { "papel": "voz", "passos": [ ["adicionar", {"trilha":"audio", "...":"..."}] ] } },
    { "Arte": { "papel": "fundos", "resumo": "fundos prontos", "passos": [
        ["tarefa", "Fundo cena 1"],
        "Gradiente escuro para o título",
        ["adicionar", {"ref":"f1","trilha":"fundo","inicio":0,"duracao":5,"nome":"Fundo cena 1","props":{"cor":"#111"}}],
        ["avisar", {"para":"Roteirista","mensagem":"fundo escuro: use texto claro"}]
      ]},
      "Roteirista": { "papel": "textos", "passos": [
        ["tarefa", "Título"],
        ["adicionar", {"ref":"t1","trilha":"texto","inicio":0.3,"duracao":4,"nome":"Título","props":{"texto":"Olá"}}],
        ["alterar", {"id":"@t1","props":{"animacao":"pop"}}]
      ]}
    }
  ]
}
```

- Cada passo é `["acao", {json}]`, com as mesmas ações da tabela acima.
- Texto solto vira `pensar`.
- `["tarefa","..."]` monta o plano do agente. A tarefa anterior é marcada como feita quando a próxima começa.
- `entrar`, `plano` e `sair` são automáticos (`resumo` vira a mensagem do `sair`).
- `"ref"` num `adicionar` dá um apelido ao clipe; use `"@apelido"` em vez do id depois.
- Cada fase espera a anterior.
- Um passo com erro não para a encenação: ele aparece no resumo para você corrigir com um comando avulso.

## Fluxo de um agente (modo equipe real)

1. `entrar` → `plano` com 4 a 8 tarefas curtas.
2. Para cada tarefa: `pensar` (intenção) → edições → `feito`.
3. Quando algo seu afetar outro agente (posição, horário, cor), use `avisar`.
4. Rode `ver <SeuNome>` de vez em quando: se houver recado, responda/ajuste.
5. `sair` no final.

## Trilhas e propriedades

`x` e `y` são **porcentagem** da tela (0–100, centro = 50,50); tamanhos em pixels da tela do
vídeo (veja o formato no `ver`). Camadas, de baixo para cima: fundo, cena 3D (cena3d,
objetos3d, camera), formas, personagens, texto, graficos, legendas, efeitos.

- **fundo**: `cor`, `cor2` (gradiente), `angulo` (graus), `brilho` (true/false), `imagem` (arquivo da mídia do vídeo)
- **formas**: `forma` (`circulo` | `retangulo` | `pilula`), `cor`, `x`, `y`, `largura`, `altura`,
  `rotacao`, `opacidade` (0–1), `borda` (px: só contorno), `raio`, `animacao`
- **personagens**: `emoji` (um emoji) ou `imagem` (arquivo de mídia), `tamanho`, `x`, `y`, `animacao`.
  Extras: `balanco` (graus do balanço, padrão 3; 0 parado), `espelhar` (true), `contorno` (px de borda de
  papel recortado em volta), `corte` (true: some seco no fim, sem fade; para trocar de pose sem piscar).
  **Personagem que fala** (boneco de recorte com boca): `imagem` é o corpo e `cabeca` =
  `{"topo","queixo","boca","x","y","largura","giro","abre"}` (três imagens da mídia com a mesma tela, já
  alinhadas; `x`/`y` = centro da cabeça em % da LARGURA do corpo; `largura` em % do corpo; `abre` = quanto o
  queixo desce, em % da largura da cabeça). `fala` = `{"desde","fps","niveis"}`: `desde` é o tempo do vídeo
  (s) do 1º nível e `niveis` uma string de dígitos 0–9 (boca fechada → aberta), `fps` por segundo; a boca
  anda a 12 quadros/s (`passo`). Os níveis saem da narração (volume da voz por amostra).
- **texto**: `texto` (`\n` quebra linha), `cor`, `tamanho`, `peso` (400–900), `x`, `y`,
  `largura`, `alinhamento`, `animacao`, `fundo` (cor de tarja), `fonte` (Google Fonts, ex.
  `"Anton"`), `maiusculas`, `contorno` (cor), `corDestaque`, `corAlerta`, `destaque` (`{"palavra":"...","cor":"#..."}`).
  Cada caractere ocupa ~0,6 × tamanho px; a linha mais longa precisa caber em `largura`
  (padrão: 80% da largura da tela).
- **legendas**: `texto`, `estilo` (`caixa` = tarja embaixo; `viral` = palavras grandes, pop,
  palavra falada em destaque), `cor`, `tamanho`, `y`, `peso`, `fonte`, `fundo`,
  `corDestaque`, `corAlerta`. Só no viral: `contorno` (cor, ou `false`), `sombra`,
  `maiusculas`, `corFalada`, `revelar` (aparece palavra a palavra), `tempos` (início de cada palavra, s, relativo ao clipe).
- **graficos**: `grafico` escolhe o tipo:
  - `passos` (contador de dicas): `total`, `atual`, `estilo` (`barras` | `circulos`),
    `rotulo` (barras, ex. "PASSO"), `titulo` (círculos, texto curto embaixo), `cor`,
    `corAtiva`, `corFeito`, `x`, `y`, `tamanho`, `fonte`
  - `rotulo` (etiqueta com linha apontando algo): `texto`, `x`, `y` (etiqueta), `alvoX`,
    `alvoY` (para onde aponta), `cor`, `corTexto`, `fundo`, `borda`, `tamanho`, `fonte`
  - `contador` (número contando): `de`, `ate`, `casas`, `prefixo`, `sufixo`, `duracaoConta`, `x`, `y`, `cor`, `tamanho`, `fonte`
- **efeitos**: `efeito` (`flash` | `vinheta` | `confete` | `brilhos` | `grao` | `barras` de cinema),
  `cor`, `quantidade`, `intensidade` (0–1: grão, vinheta, barras), `cores` (lista, confete)
- **audio**: `arquivo` (precisa existir em "Mídia disponível" do `ver`; traga com a ação `midia`), `volume` (0–2), `fadeIn`, `fadeOut` (s),
  `corteInicio` (s: pula o começo do arquivo), `mudo`

`animacao` (entrada): `fade`, `subir`, `descer`, `pop`, `deslizar`, `flutuar`, `girar`,
`digitar` (só texto), `nenhuma`. Todo clipe some com um fade curto no fim.

**Em qualquer clipe visual:** `rotacao` (graus), `escala` (1 = normal), `opacidade` (0–1);
`transEntrada` / `transSaida` (`fade`, `deslizar`, `subir`, `zoom`, `flash`, `glitch`, `desfoque`) e
`transDur` (s, padrão 0.5). Para trocar de cena com transição, ponha a mesma em `transSaida` de um
clipe e `transEntrada` do seguinte.

**Keyframes:** `chaves` anima qualquer prop numérica ou de cor ao longo do clipe:
`"chaves":{"x":[{"t":0,"v":20},{"t":2,"v":80,"curva":"suave"}]}` (`t` em s desde o início
do clipe; a `curva` vale do keyframe até o próximo: `linear`, `suave`, `entrada`, `saida`, `elastico`,
`salto`, `degrau`). Vale também para props de objetos 3D e câmera (`x`, `z`, `rotacao`…).

**O que o usuário marca no editor** (aparece no `ver`): trilhas travadas (🔒, não mexa: a ação dá
erro), marcadores (batidas, trocas de cena: alinhe os cortes neles) e pedidos/comentários presos a
um clipe ou tempo. Atenda cada pedido e rode `resolver` com uma resposta curta.

**Marcação nos textos e legendas:** `*palavra*` sai na `corDestaque` e `!palavra!` na
`corAlerta`. Vale para várias palavras e pontuação dentro: `*SÓ HOJE!*`, `!CUIDADO.!`.

## Cena 3D

Três trilhas trabalham juntas e aparecem atrás das formas, textos e legendas:

- **cena3d**: o cenário. `cenario` (base: `vazio` transparente, `estudio`, `ceu-aberto`; ou um
  cenário de kit, ex. `palco` do kit de exemplo), as props próprias do cenário (veja `kits`) e o acabamento:
  `desfoque` (0–1), `foco` (m), `bloom` (0–2), `grao` (0–0.2), `vinheta`, `aberracao`, `exposicao`.
- **objetos3d**: `objeto` (base: `caixa`, `esfera`, `cilindro`, `cone`, `rosca`, `plano`,
  `recorte` (imagem ou emoji em pé, sempre virado para a câmera), `modelo` (`arquivo` .glb
  trazido com `midia`); ou um objeto de kit). Posição em metros: `x`, `y` (altura; 0 = chão),
  `z`; `rotY`, `rotX`, `rotZ` (graus), `escala`, `cor`, `animacao` (`surgir`, `cair`, `girar`,
  `flutuar`, `nenhuma`), `etiqueta` (texto preso ao objeto), `etiquetaCor`, `etiquetaDx`, `etiquetaDy`.
- **camera**: um clipe por plano. `ponto` (câmera nomeada do cenário, ex. `geral`, ou o id de
  um objeto para enquadrá-lo) ou `pos` `[x,y,z]` + `alvo` `[x,y,z]`; `fov`. Para mover durante o
  clipe: `ponto2` ou `pos2`/`alvo2`, `fov2`, `movimento` (`suave`, `linear`, `entrada`, `saida`,
  `corte`). Extras: `orbita` (graus girando em volta do alvo), `tremor` (0–1, câmera na mão),
  `rolagem` (graus). Sem clipe de câmera, vale a câmera `inicial` do cenário.

Use `olhar` com `{"tempo":...}` para conferir enquadramentos. A cena 3D aparece quando há
clipe em `cena3d` ou `objetos3d` (sem cenário, o fundo fica transparente sobre a trilha fundo).

## Legendas automáticas (`legendar`)

Cria todas as legendas de uma vez, em blocos curtos (estilo `viral` por padrão: até 3
palavras), e apaga as legendas automáticas anteriores. Três jeitos, do mais preciso ao mais simples:

```
{"trechos":[{"inicio":0.3,"fim":1.8,"blocos":["BATEU A","*FOME*?"]}, ...]}
{"texto":"roteiro da narração inteiro","arquivo":"narracao.mp3"}     # acha a fala no áudio
{"texto":"roteiro","inicio":0,"fim":15}                             # espalha por igual
```

Também aceita `palavras` (`[{texto,inicio,fim}]`, de uma transcrição), `estilo`,
`palavrasPorLegenda`, `letrasPorLegenda`, `limiar` (dB, áudio baixo: -45) e `props`
(aplicadas a todas, ex. `{"y":70}`). Quebre o roteiro em linhas para forçar quebras de bloco.

## Áudio

- **Use os arquivos que existem**: a "Mídia disponível" do `ver` e os assets do kit (o `kits`
  mostra o caminho de cada som; traga com `midia`). Não gere voz, efeitos nem música, a menos
  que o seu briefing diga que o usuário pediu.
- **Voz** (Locutor): uma faixa só, `volume` 1. Depois rode `legendar` com o `arquivo` dela.
- **Música** (Sonoplasta): `volume` 0.15–0.3 onde há voz (até 0.6 sem voz), `fadeIn` e
  `fadeOut` de 0.5–1s. Para baixar só num trecho, divida em dois clipes com `corteInicio`.
- **Efeitos** (Sonoplasta): clipes curtos (0.3–1.5s) nas trocas de cena e nos destaques; não
  ponha dois efeitos no mesmo instante.

## Kits

Um kit é o estilo de uma série de vídeos: uma pasta em `kits/<id>/` com `kit.js` (formato,
paleta, fontes, padrões das props, cenários e objetos 3D próprios) e um `GUIA.md`. O estúdio
reconhece kits novos sozinho. Num vídeo com kit:

- props que você não passa vêm dos padrões do kit (ex.: a fonte e as cores das legendas);
- sons, imagens e modelos guardados na pasta do kit são o banco de assets da série (o `kits` lista
  com o caminho);
- os cenários e objetos do kit aparecem pelo `id` (ex. `{"objeto":"letreiro"}`);
- o `GUIA.md` diz a estrutura dos episódios e o que nunca fazer.

## Boas práticas

- Dê `nome` claro aos clipes ("Título cena 1", "Fundo cena 2").
- Mexa só nos seus clipes, a menos que sua tarefa diga outra coisa. A pessoa também pode
  editar à mão (aparece como "Você"); respeite o que ela mudou.
- No vertical (9:16), deixe livres a faixa de cima (~0–8%) e a de baixo (~85–100%): os apps
  põem botões ali. Legendas em y≈70–75.
- Se um comando der erro, leia a mensagem e corrija; não repita igual.
