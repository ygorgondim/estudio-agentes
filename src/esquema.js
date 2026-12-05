// Trilhas, campos editáveis por tipo de clipe e valores padrão de novos clipes.
export const ORDEM_VISUAL = ['efeitos', 'legendas', 'texto', 'personagens', 'formas', 'fundo', 'audio']; // de cima para baixo
export const COR_TRILHA = { fundo: '#34385e', formas: '#245e61', personagens: '#6b4426', texto: '#4e3884', legendas: '#3f5f2a', efeitos: '#6e2a4d', audio: '#1f4d6b' };
export const ICONE_TRILHA = { fundo: '▦', formas: '◆', personagens: '☺', texto: 'T', legendas: '❝', efeitos: '✦', audio: '♪' };
export const NOME_TIPO = { fundo: 'fundo', forma: 'forma', emoji: 'personagem', texto: 'texto', legenda: 'legenda', efeito: 'efeito', audio: 'áudio' };
export const ARRASTAVEL = { forma: 'xy', emoji: 'xy', texto: 'xy', legenda: 'y' };

const ANIM = ['fade', 'subir', 'descer', 'pop', 'deslizar', 'flutuar', 'girar', 'nenhuma'];
const pct = { min: -10, max: 110, passo: 0.5 };

// [chave, rótulo, tipo, opções]
export const CAMPOS = {
  texto: [
    ['texto', 'Texto', 'textarea'],
    ['cor', 'Cor', 'cor'],
    ['tamanho', 'Tamanho', 'faixa', { min: 12, max: 320, passo: 1 }],
    ['peso', 'Peso', 'sel', [400, 500, 600, 700, 800, 900]],
    ['alinhamento', 'Alinhamento', 'sel', ['left', 'center', 'right']],
    ['x', 'Posição X %', 'faixa', pct],
    ['y', 'Posição Y %', 'faixa', pct],
    ['largura', 'Largura máx.', 'faixa', { min: 200, max: 1900, passo: 10 }],
    ['animacao', 'Animação', 'sel', [...ANIM, 'digitar']],
    ['fundo', 'Tarja', 'cor?'],
    ['destaque', 'Destaque', 'destaque'],
  ],
  legenda: [
    ['texto', 'Legenda', 'textarea'],
    ['cor', 'Cor', 'cor'],
    ['fundo', 'Fundo', 'cor?'],
    ['tamanho', 'Tamanho', 'faixa', { min: 20, max: 120, passo: 1 }],
    ['peso', 'Peso', 'sel', [400, 500, 600, 700, 800]],
    ['y', 'Altura Y %', 'faixa', { min: 5, max: 98, passo: 0.5 }],
  ],
  forma: [
    ['forma', 'Forma', 'sel', ['circulo', 'retangulo', 'pilula']],
    ['cor', 'Cor', 'cor'],
    ['x', 'Posição X %', 'faixa', pct],
    ['y', 'Posição Y %', 'faixa', pct],
    ['largura', 'Largura', 'faixa', { min: 4, max: 2000, passo: 1 }],
    ['altura', 'Altura', 'faixa', { min: 4, max: 2000, passo: 1 }],
    ['rotacao', 'Rotação', 'faixa', { min: -180, max: 180, passo: 1 }],
    ['opacidade', 'Opacidade', 'faixa', { min: 0, max: 1, passo: 0.01 }],
    ['borda', 'Só contorno (px)', 'faixa', { min: 0, max: 40, passo: 1 }],
    ['animacao', 'Animação', 'sel', ANIM],
  ],
  emoji: [
    ['emoji', 'Emoji', 'linha'],
    ['imagem', 'Imagem', 'midia-imagem'],
    ['tamanho', 'Tamanho', 'faixa', { min: 20, max: 1200, passo: 1 }],
    ['x', 'Posição X %', 'faixa', pct],
    ['y', 'Posição Y %', 'faixa', pct],
    ['animacao', 'Animação', 'sel', ANIM],
  ],
  fundo: [
    ['cor', 'Cor', 'cor'],
    ['cor2', 'Cor 2 (gradiente)', 'cor?'],
    ['angulo', 'Ângulo', 'faixa', { min: 0, max: 360, passo: 1 }],
    ['brilho', 'Luz animada', 'bool'],
    ['imagem', 'Imagem de fundo', 'midia-imagem'],
  ],
  efeito: [
    ['efeito', 'Efeito', 'sel', ['flash', 'vinheta', 'confete', 'brilhos']],
    ['cor', 'Cor', 'cor'],
    ['quantidade', 'Quantidade', 'faixa', { min: 4, max: 200, passo: 1 }],
  ],
  audio: [
    ['arquivo', 'Arquivo', 'midia-audio'],
    ['volume', 'Volume', 'faixa', { min: 0, max: 2, passo: 0.05 }],
    ['fadeIn', 'Fade de entrada (s)', 'faixa', { min: 0, max: 5, passo: 0.1 }],
    ['fadeOut', 'Fade de saída (s)', 'faixa', { min: 0, max: 5, passo: 0.1 }],
    ['corteInicio', 'Começar o áudio em (s)', 'num', { min: 0, passo: 0.1 }],
    ['mudo', 'Mudo', 'bool'],
  ],
};

export const EXT_AUDIO = '.mp3,.wav,.m4a,.ogg,.aac';
export const EXT_IMAGEM = '.png,.jpg,.jpeg,.webp,.gif,.svg';
export const ehAudio = (f) => /\.(mp3|wav|m4a|ogg|aac)$/i.test(f);
export const ehImagem = (f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f);

export const NOVOS = {
  texto: { trilha: 'texto', nome: 'Texto', props: { texto: 'Novo texto', cor: '#ffffff', tamanho: 96, peso: 800, x: 50, y: 50, animacao: 'subir' } },
  forma: { trilha: 'formas', nome: 'Forma', props: { forma: 'circulo', cor: '#ffd166', x: 50, y: 50, largura: 240, animacao: 'pop' } },
  emoji: { trilha: 'personagens', nome: 'Personagem', props: { emoji: '⭐', tamanho: 220, x: 50, y: 50, animacao: 'pop' } },
  fundo: { trilha: 'fundo', nome: 'Fundo', props: { cor: '#1b1b2f', cor2: '#3a3a6a', angulo: 135 } },
  legenda: { trilha: 'legendas', nome: 'Legenda', props: { texto: 'Legenda', tamanho: 48, y: 88 } },
  efeito: { trilha: 'efeitos', nome: 'Efeito', props: { efeito: 'brilhos', cor: '#ffffff', quantidade: 60 } },
};
