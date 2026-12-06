# Estúdio de Agentes

Editor de vídeo onde uma equipe de agentes do Claude monta o vídeo **ao vivo**: você vê os
cursores de cada agente, a timeline mudando e a prévia atualizando em tempo real. Depois, dá
para editar tudo à mão e exportar em MP4.

![ícone](recursos/icone.png)

## O que tem

- **Biblioteca de vídeos**: todos os seus vídeos com miniatura; criar, duplicar, apagar (vai para a lixeira).
- **Editor ao vivo**: cursores dos agentes, planos com barra de progresso, recados entre agentes,
  gráfico de atividade e **replay** da edição inteira (1×–8×).
- **Código ao vivo**: aba `</> Código` com o vídeo escrito como JSX; as linhas que um agente mexe acendem na cor dele e aparecem sendo digitadas.
- **Assets e voz**: coluna da esquerda com personagens, imagens, objetos 3D, cenários, sons e fontes do vídeo (quantas vezes cada um é usado; passe o mouse para ver onde; clique ou arraste para adicionar) e a narração com a forma de onda e o progresso.
- **Edição manual**: arrastar objetos na prévia, redimensionar pelos cantos, mover e aparar clipes
  na timeline, editar textos, cores, áudio e legendas no painel Propriedades. `Ctrl+Z` desfaz.
- **Formatos**: 16:9 (1920×1080), vertical 9:16 (Reels, TikTok, Shorts), 1:1 e 4:5.
- **Legendas automáticas**: estilo viral (palavras grandes, pop, palavra falada em destaque),
  sincronizadas pelo áudio da narração ou por trechos marcados. `*palavra*` destaca, `!palavra!` alerta.
- **Gráficos**: contador de passos/dicas, rótulos com linha apontando algo, números contando.
- **Cena 3D**: cenários, objetos (primitivas, recortes 2D em pé, modelos .glb), câmera com
  movimentos (órbita, câmera na mão, trocas de plano), etiquetas presas aos objetos e
  acabamento de cinema (desfoque, bloom, grão, vinheta). Mistura 2D e 3D no mesmo vídeo.
- **Kits**: o estilo de cada série de vídeos (fontes, cores, cenários, personagens) num pacote
  que o estúdio reconhece sozinho. Veja abaixo.
- **Exportar**: MP4 (H.264 + áudio) no formato do vídeo.

## Instalar num computador

Precisa de:
- [Node.js](https://nodejs.org) 20 ou mais novo (versão LTS)
- [Git](https://git-scm.com)
- [Claude Code](https://claude.com/claude-code) (app Claude, aba Code, ou o `claude` no terminal)

Depois, num terminal (PowerShell no Windows, Terminal no Mac):

```
cd ~/Documents
git clone https://github.com/ygorgondim/estudio-agentes.git
cd estudio-agentes
npm run instalar
```

O `instalar` faz três coisas: instala as dependências, cria o comando **/video** no Claude Code
e põe o atalho **Estúdio de Agentes** na área de trabalho.

## Usar

1. **Ligar**: dois cliques no atalho *Estúdio de Agentes* (ou `npm start` na pasta). O navegador
   abre em http://localhost:5199. Para desligar, feche a janela do estúdio.
2. **Pedir um vídeo**: no Claude Code, de qualquer pasta:
   ```
   /video um anúncio de 15s para a pizzaria Forno Vivo, promoção de terça, com legendas
   ```
   O vídeo abre sozinho no navegador e você vê a equipe trabalhando.
3. **Mudar um vídeo**: abra o vídeo no estúdio e peça
   `/video no vídeo que está aberto, troque o título para ...`. Ou edite à mão.
4. **Exportar**: botão **⇩ Exportar** no editor (ou peça ao Claude). O MP4 fica em
   `videos/<nome-do-video>/exportacoes/`. A primeira exportação em cada computador baixa o
   renderizador (~300 MB) e demora alguns minutos.

Para usar suas músicas, logos e fotos: botões **Áudio**/**Imagem** no editor, ou diga o caminho
do arquivo no pedido ao Claude.

## A equipe

| Agente | O que faz |
|---|---|
| **Diretor** | escreve o roteiro, chama a equipe, faz ajustes pequenos e exporta |
| **Checador** | confere se as informações do roteiro estão certas e seguras (não edita) |
| **Locutor** | põe a narração e gera as legendas sincronizadas com a voz |
| **Arte** | fundo, formas e cenário 3D |
| **Roteirista** | textos e gráficos (e legendas, quando não há narração) |
| **Animador** | personagens, objetos 3D, câmera e efeitos visuais |
| **Sonoplasta** | efeitos sonoros e música, com o volume baixando onde há voz |
| **Revisor** | corrige sobreposições, textos longos e horários no fim |

Só entra quem o vídeo precisa. Locutor e Sonoplasta usam os áudios que você trouxe ou que já
estão nos assets; geram voz ou som com o ElevenLabs **só se você pedir**.

**Modo encenado (padrão):** para gastar pouco, só o Diretor pensa. Ele escreve o vídeo inteiro
num plano e o estúdio encena a equipe na tela (`node agente.mjs encenar plano.json`). A conferência
é em texto (`checar`) e, se precisar, numa única imagem com um quadro por cena (`folha`), sem
exportar. Para ter subagentes de verdade, cada um com sua IA, peça "equipe real".

## Kits: o estilo de cada série

Se você faz uma série de vídeos com cara própria, empacote o estilo num **kit**: uma pasta
`kits/<nome>/` com um `kit.js` (formato, paleta, fontes, padrões das legendas e gráficos,
cenários e personagens 3D, e também sons, imagens e modelos da série) e um `GUIA.md` (como são os episódios). O estúdio reconhece kits
novos sozinho, sem reiniciar; ao criar um vídeo, escolha o kit e tudo já sai no estilo da série.

- `kits/exemplo/` é um kit comentado para copiar.
- O jeito mais fácil: mostre ao Claude um vídeo ou projeto da série e peça
  `/video cria um kit para a minha série X`.
- `node agente.mjs kits` lista os kits carregados (e mostra erros).
- **Seus kits não vão para o GitHub**: o `.gitignore` só inclui o `kits/exemplo`. Para levá-los
  a outros computadores, aponte a pasta de kits para a nuvem (abaixo).

## Sincronizar os vídeos entre computadores

O código vai pelo GitHub; os **vídeos não** (mídia e MP4 pesam). Para ter os mesmos vídeos em
todas as máquinas, aponte a pasta dos vídeos para o OneDrive / Google Drive / Dropbox: copie
`estudio.config.exemplo.json` para `estudio.config.json` e ajuste o caminho:

```json
{
  "pastaVideos": "C:/Users/SEU_USUARIO/OneDrive/estudio-videos",
  "pastaKits": "C:/Users/SEU_USUARIO/OneDrive/estudio-kits"
}
```

Reinicie o estúdio. Evite editar o mesmo vídeo em dois computadores ao mesmo tempo.

## Atualizar

```
git pull
npm install
```

## Para quem mexe no código

- `servidor/agentes.mjs`: servidor (biblioteca, ações, tempo real via SSE, exportação) · `kits.mjs`: kits · `legendar.mjs`: legendas automáticas
- `src/`: app React (Biblioteca, Editor, Timeline, Inspetor, Seleção), a composição Remotion (`Video.jsx`) e a cena 3D (`Cena3D.jsx`, three.js)
- `agente.mjs`: linha de comando dos agentes · `AGENTES.md`: guia das ações · `CLAUDE.md`: como o Claude monta a equipe
- `npm run dev`: só o servidor de desenvolvimento, sem abrir o navegador

## Licença do Remotion

O desenho e a exportação dos vídeos usam o [Remotion](https://www.remotion.dev). Ele é gratuito
para pessoas físicas e empresas de até 3 pessoas; empresas maiores precisam de uma
[licença da empresa](https://www.remotion.dev/license).
