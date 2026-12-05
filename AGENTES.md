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
node agente.mjs ver <SeuNome>                         # vídeo ativo, ids dos clipes, seu plano e RECADOS para você
node agente.mjs <SeuNome> <acao> '<json>'             # executa uma ação no vídeo ativo
node agente.mjs exportar [slug]                       # gera o MP4 (só quem coordena, no fim)
```

## Ações

| ação | json | o que faz |
|---|---|---|
| `criar` | `{"titulo":"...","duracao":15}` | cria um vídeo novo vazio e o torna ativo (só quem coordena) |
| `abrir` | `{"video":"slug"}` | torna ativo um vídeo que já existe (só quem coordena) |
| `midia` | `{"caminho":"C:/.../musica.mp3"}` | copia um áudio/imagem do computador para a mídia do vídeo; devolve o nome do arquivo |
| `entrar` | `{"papel":"..."}` | apresenta você no painel (faça primeiro) |
| `plano` | `{"tarefas":["...","..."]}` | publica sua lista de tarefas (aparece com barra de progresso) |
| `feito` | `{"n":1}` | marca a tarefa n (começa em 1) do seu plano como concluída |
| `pensar` | `{"mensagem":"..."}` | balão de pensamento no seu cursor (curto, 1 frase) |
| `avisar` | `{"para":"Nome","mensagem":"..."}` | manda um recado para outro agente (ele vê no `ver`) |
| `olhar` | `{"id":"tx3"}` ou `{"tempo":4.5}` | leva o cursor até um clipe ou momento, sem mudar nada |
| `adicionar` | `{"trilha","inicio","duracao","nome","props"}` | cria um clipe; devolve o `id` |
| `alterar` | `{"id", "inicio"?, "duracao"?, "nome"?, "props"?}` | muda um clipe (props são mescladas; `null` apaga uma prop) |
| `remover` | `{"id"}` | apaga um clipe |
| `meta` | `{"titulo"?, "duracao"?}` | título / duração total do vídeo (segundos) |
| `desfazer` / `refazer` | `{}` | desfaz / refaz a última mudança no vídeo |
| `sair` | `{"mensagem":"..."}` | marca você como concluído |

Tempos em segundos. Um clipe não pode passar do fim do vídeo.

## Fluxo recomendado

1. `entrar` → `plano` com 4 a 8 tarefas curtas.
2. Para cada tarefa: `pensar` (intenção) → edições → `feito`.
3. Quando algo seu afetar outro agente (posição, horário, cor), use `avisar`.
4. Rode `ver <SeuNome>` de vez em quando: se houver recado, responda/ajuste.
5. `sair` no final.

## Trilhas e propriedades

Tela 1920×1080. `x` e `y` são **porcentagem** da tela (0–100, centro = 50,50);
tamanhos em pixels. Camadas, de baixo para cima: fundo, formas, personagens, texto, legendas, efeitos.

- **fundo**: `cor`, `cor2` (gradiente), `angulo` (graus), `brilho` (true/false), `imagem` (arquivo da mídia do vídeo)
- **formas**: `forma` (`circulo` | `retangulo` | `pilula`), `cor`, `x`, `y`, `largura`, `altura`,
  `rotacao`, `opacidade` (0–1), `borda` (px: só contorno), `raio`, `animacao`
- **personagens**: `emoji` (um emoji) ou `imagem` (arquivo de mídia), `tamanho`, `x`, `y`, `animacao`
- **texto**: `texto` (`\n` quebra linha), `cor`, `tamanho`, `peso` (400–900), `x`, `y`,
  `largura`, `alinhamento`, `animacao`, `fundo` (cor de tarja), `destaque` (`{"palavra":"...","cor":"#..."}`)
  Cada caractere ocupa ~0,6 × tamanho px; a linha mais longa precisa caber em `largura` (padrão 1500).
- **legendas**: `texto`, `cor`, `fundo`, `tamanho` (padrão 48), `y` (padrão 88), `peso`. Sempre centralizada embaixo.
- **efeitos**: `efeito` (`flash` | `vinheta` | `confete` | `brilhos`), `cor`, `quantidade`, `cores` (lista, confete)
- **audio**: `arquivo` (precisa existir em "Mídia disponível" do `ver`; traga com a ação `midia`), `volume` (0–2), `fadeIn`, `fadeOut` (s),
  `corteInicio` (s: pula o começo do arquivo), `mudo`

`animacao` (entrada): `fade`, `subir`, `descer`, `pop`, `deslizar`, `flutuar`, `girar`,
`digitar` (só texto), `nenhuma`. Todo clipe some com um fade curto no fim.

## Boas práticas

- Dê `nome` claro aos clipes ("Título cena 1", "Fundo cena 2").
- Mexa só nos seus clipes, a menos que sua tarefa diga outra coisa. A pessoa também pode
  editar à mão (aparece como "Você"); respeite o que ela mudou.
- Se um comando der erro, leia a mensagem e corrija; não repita igual.
