# Estúdio de Agentes

Editor de vídeo onde uma equipe de agentes do Claude monta o vídeo **ao vivo**: você vê os
cursores de cada agente, a timeline mudando e a prévia atualizando em tempo real. Depois, dá
para editar tudo à mão e exportar em MP4.

![ícone](recursos/icone.png)

## O que tem

- **Biblioteca de vídeos**: todos os seus vídeos com miniatura; criar, duplicar, apagar (vai para a lixeira).
- **Editor ao vivo**: cursores dos agentes, planos com barra de progresso, recados entre agentes,
  gráfico de atividade e **replay** da edição inteira (1×–8×).
- **Edição manual**: arrastar objetos na prévia, redimensionar pelos cantos, mover e aparar clipes
  na timeline, editar textos, cores, áudio e legendas no painel Propriedades. `Ctrl+Z` desfaz.
- **Exportar**: MP4 1920×1080 (H.264 + áudio).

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

## Sincronizar os vídeos entre computadores

O código vai pelo GitHub; os **vídeos não** (mídia e MP4 pesam). Para ter os mesmos vídeos em
todas as máquinas, aponte a pasta dos vídeos para o OneDrive / Google Drive / Dropbox: copie
`estudio.config.exemplo.json` para `estudio.config.json` e ajuste o caminho:

```json
{ "pastaVideos": "C:/Users/SEU_USUARIO/OneDrive/estudio-videos" }
```

Reinicie o estúdio. Evite editar o mesmo vídeo em dois computadores ao mesmo tempo.

## Atualizar

```
git pull
npm install
```

## Para quem mexe no código

- `servidor/agentes.mjs`: servidor (biblioteca, ações, tempo real via SSE, exportação)
- `src/`: app React (Biblioteca, Editor, Timeline, Inspetor, Seleção) e a composição Remotion (`Video.jsx`)
- `agente.mjs`: linha de comando dos agentes · `AGENTES.md`: guia das ações · `CLAUDE.md`: como o Claude monta a equipe
- `npm run dev`: só o servidor de desenvolvimento, sem abrir o navegador

## Licença do Remotion

O desenho e a exportação dos vídeos usam o [Remotion](https://www.remotion.dev). Ele é gratuito
para pessoas físicas e empresas de até 3 pessoas; empresas maiores precisam de uma
[licença da empresa](https://www.remotion.dev/license).
