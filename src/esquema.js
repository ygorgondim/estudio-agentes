// Trilhas, campos editáveis por tipo de clipe e valores padrão de novos clipes.
export const ORDEM_VISUAL = ['efeitos', 'legendas', 'graficos', 'texto', 'personagens', 'formas', 'camera', 'objetos3d', 'cena3d', 'fundo', 'audio']; // de cima para baixo
export const TRILHAS_3D = ['cena3d', 'objetos3d', 'camera'];
export const COR_TRILHA = { fundo: '#34385e', cena3d: '#2f5a3e', objetos3d: '#5a3f6b', camera: '#6b3232', formas: '#245e61', personagens: '#6b4426', texto: '#4e3884', graficos: '#6b5a1f', legendas: '#3f5f2a', efeitos: '#6e2a4d', audio: '#1f4d6b' };
export const ICONE_TRILHA = { fundo: '▦', cena3d: '⛰', objetos3d: '⬢', camera: '⌖', formas: '◆', personagens: '☺', texto: 'T', graficos: '①', legendas: '❝', efeitos: '✦', audio: '♪' };
export const NOME_TIPO = { fundo: 'fundo', forma: 'forma', emoji: 'personagem', texto: 'texto', legenda: 'legenda', efeito: 'efeito', audio: 'áudio', grafico: 'gráfico', cena3d: 'cenário 3D', objeto3d: 'objeto 3D', camera: 'câmera' };
export const ARRASTAVEL = { forma: 'xy', emoji: 'xy', texto: 'xy', legenda: 'y', grafico: 'xy' };

const ANIM = ['fade', 'subir', 'descer', 'pop', 'deslizar', 'flutuar', 'girar', 'nenhuma'];
const pct = { min: -10, max: 110, passo: 0.5 };
const MARCAS = [
  ['corDestaque', 'Cor do *destaque*', 'cor?'],
  ['corAlerta', 'Cor do !alerta!', 'cor?'],
];
const fonte = ['fonte', 'Fonte', 'fonte'];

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
    fonte,
    ['maiusculas', 'Maiúsculas', 'bool'],
    ['contorno', 'Contorno', 'cor?'],
    ...MARCAS,
    ['destaque', 'Destaque', 'destaque'],
  ],
  legenda: [
    ['texto', 'Legenda', 'textarea'],
    ['estilo', 'Estilo', 'sel', ['caixa', 'viral']],
    ['cor', 'Cor', 'cor'],
    ['tamanho', 'Tamanho', 'faixa', { min: 20, max: 200, passo: 1 }],
    ['peso', 'Peso', 'sel', [400, 500, 600, 700, 800, 900]],
    ['y', 'Altura Y %', 'faixa', { min: 5, max: 98, passo: 0.5 }],
    fonte,
    ...MARCAS,
    ['fundo', 'Fundo', 'cor?'],
    ['contorno', 'Contorno (viral)', 'cor?'],
    ['corFalada', 'Cor da palavra falada (viral)', 'cor?'],
    ['revelar', 'Revelar palavra a palavra (viral)', 'bool'],
    ['maiusculas', 'Maiúsculas (viral)', 'bool'],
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
    ['efeito', 'Efeito', 'sel', ['flash', 'vinheta', 'confete', 'brilhos', 'grao', 'barras']],
    ['cor', 'Cor', 'cor'],
    ['quantidade', 'Quantidade', 'faixa', { min: 4, max: 200, passo: 1 }],
    ['intensidade', 'Intensidade (grão, vinheta, barras)', 'faixa', { min: 0, max: 1, passo: 0.01 }],
  ],
  // gráfico: os campos dependem do tipo (veja camposDe)
  grafico: [['grafico', 'Gráfico', 'sel', ['passos', 'rotulo', 'contador']]],
  'grafico:passos': [
    ['estilo', 'Estilo', 'sel', ['barras', 'circulos']],
    ['total', 'Total de passos', 'num', { min: 1, passo: 1 }],
    ['atual', 'Passo atual', 'num', { min: 1, passo: 1 }],
    ['rotulo', 'Rótulo (barras)', 'linha'],
    ['titulo', 'Título embaixo (círculos)', 'linha'],
    ['corFeito', 'Cor dos feitos (círculos)', 'cor?'],
    ['x', 'Posição X %', 'faixa', pct],
    ['y', 'Posição Y %', 'faixa', pct],
    ['cor', 'Cor', 'cor'],
    ['corAtiva', 'Cor do passo atual', 'cor'],
    ['tamanho', 'Tamanho', 'faixa', { min: 12, max: 200, passo: 1 }],
    fonte,
  ],
  'grafico:rotulo': [
    ['texto', 'Texto', 'linha'],
    ['x', 'Etiqueta X %', 'faixa', pct],
    ['y', 'Etiqueta Y %', 'faixa', pct],
    ['alvoX', 'Aponta para X %', 'faixa', pct],
    ['alvoY', 'Aponta para Y %', 'faixa', pct],
    ['cor', 'Cor', 'cor'],
    ['corTexto', 'Cor do texto', 'cor'],
    ['fundo', 'Fundo da etiqueta', 'cor?'],
    ['borda', 'Borda', 'cor?'],
    ['tamanho', 'Tamanho', 'faixa', { min: 12, max: 160, passo: 1 }],
    fonte,
    ['maiusculas', 'Maiúsculas', 'bool'],
  ],
  'grafico:contador': [
    ['de', 'De', 'num', { passo: 1 }],
    ['ate', 'Até', 'num', { passo: 1 }],
    ['casas', 'Casas decimais', 'num', { min: 0, passo: 1 }],
    ['prefixo', 'Antes', 'linha'],
    ['sufixo', 'Depois', 'linha'],
    ['duracaoConta', 'Tempo contando (s)', 'num', { min: 0.1, passo: 0.1 }],
    ['x', 'Posição X %', 'faixa', pct],
    ['y', 'Posição Y %', 'faixa', pct],
    ['cor', 'Cor', 'cor'],
    ['tamanho', 'Tamanho', 'faixa', { min: 20, max: 400, passo: 1 }],
    fonte,
  ],
  // 3D: o primeiro campo escolhe o cenário/objeto; os campos próprios dele vêm do registro (veja camposDe)
  cena3d: [['cenario', 'Cenário', 'sel-cenario']],
  'cena3d:pos': [
    ['desfoque', 'Desfoque de foco', 'faixa', { min: 0, max: 1, passo: 0.01 }],
    ['foco', 'Distância do foco (m)', 'num', { min: 0.1, passo: 0.1 }],
    ['bloom', 'Brilho (bloom)', 'faixa', { min: 0, max: 2, passo: 0.01 }],
    ['grao', 'Grão', 'faixa', { min: 0, max: 0.2, passo: 0.005 }],
    ['vinheta', 'Vinheta', 'faixa', { min: 0, max: 1, passo: 0.01 }],
    ['aberracao', 'Aberração cromática', 'faixa', { min: 0, max: 1, passo: 0.01 }],
    ['exposicao', 'Exposição', 'faixa', { min: 0.2, max: 3, passo: 0.01 }],
  ],
  objeto3d: [['objeto', 'Objeto', 'sel-objeto']],
  'objeto3d:transf': [
    ['x', 'X (m)', 'num', { passo: 0.1 }],
    ['y', 'Y (m, altura)', 'num', { passo: 0.1 }],
    ['z', 'Z (m)', 'num', { passo: 0.1 }],
    ['rotY', 'Girar (°)', 'faixa', { min: -180, max: 180, passo: 1 }],
    ['rotX', 'Inclinar X (°)', 'faixa', { min: -180, max: 180, passo: 1 }],
    ['rotZ', 'Inclinar Z (°)', 'faixa', { min: -180, max: 180, passo: 1 }],
    ['escala', 'Escala', 'faixa', { min: 0.05, max: 10, passo: 0.05 }],
    ['animacao', 'Entrada', 'sel', ['surgir', 'cair', 'girar', 'flutuar', 'nenhuma']],
    ['cor', 'Cor', 'cor?'],
    ['etiqueta', 'Etiqueta', 'linha'],
    ['etiquetaCor', 'Cor da etiqueta', 'cor?'],
    ['etiquetaDx', 'Etiqueta: deslocar X %', 'faixa', { min: -50, max: 50, passo: 0.5 }],
    ['etiquetaDy', 'Etiqueta: deslocar Y %', 'faixa', { min: -50, max: 50, passo: 0.5 }],
  ],
  camera: [
    ['ponto', 'Começa em (câmera do cenário ou id de objeto)', 'ponto'],
    ['pos', 'Posição', 'xyz'],
    ['alvo', 'Olha para', 'xyz'],
    ['fov', 'Abertura (fov)', 'faixa', { min: 10, max: 100, passo: 1 }],
    ['ponto2', 'Termina em', 'ponto'],
    ['pos2', 'Posição final', 'xyz'],
    ['alvo2', 'Olha para (final)', 'xyz'],
    ['fov2', 'Abertura final', 'faixa', { min: 10, max: 100, passo: 1 }],
    ['movimento', 'Movimento', 'sel', ['suave', 'linear', 'entrada', 'saida', 'corte']],
    ['orbita', 'Orbitar (°)', 'faixa', { min: -360, max: 360, passo: 1 }],
    ['tremor', 'Câmera na mão', 'faixa', { min: 0, max: 1, passo: 0.01 }],
    ['rolagem', 'Inclinar (°)', 'faixa', { min: -45, max: 45, passo: 0.5 }],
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
export const EXT_MODELO = '.glb,.gltf';
export const ehAudio = (f) => /\.(mp3|wav|m4a|ogg|aac)$/i.test(f);
export const ehImagem = (f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f);
export const ehModelo = (f) => /\.(glb|gltf)$/i.test(f);

// props de cenários/objetos 3D vêm como { chave: [tipo, padrão] } → campos do painel
function camposDoRegistro(props = {}) {
  return Object.entries(props).map(([k, d]) => {
    const [tipo, padrao] = Array.isArray(d) ? d : [typeof d === 'number' ? 'num' : typeof d === 'boolean' ? 'bool' : 'linha', d];
    if (Array.isArray(tipo)) return [k, k, 'sel', tipo];
    const t = { texto: 'textarea', numero: 'num', string: 'linha', number: 'num', boolean: 'bool' }[tipo] || tipo;
    return [k, k, t, t === 'num' ? { passo: 0.1 } : undefined, padrao];
  });
}

// Lista de campos do painel para um clipe (alguns tipos dependem das props)
export function camposDe(clipe, registro3d) {
  const p = clipe.props || {};
  if (clipe.tipo === 'grafico') return [...CAMPOS.grafico, ...(CAMPOS[`grafico:${p.grafico || 'passos'}`] || [])];
  if (clipe.tipo === 'cena3d') {
    const def = registro3d?.cenarios.find((c) => c.id === (p.cenario || 'estudio'));
    return [...CAMPOS.cena3d, ...camposDoRegistro(def?.props), ...CAMPOS['cena3d:pos']];
  }
  if (clipe.tipo === 'objeto3d') {
    const def = registro3d?.objetos.find((c) => c.id === (p.objeto || 'caixa'));
    const proprios = camposDoRegistro(def?.props);
    return [...CAMPOS.objeto3d, ...proprios, ...CAMPOS['objeto3d:transf'].filter(([k]) => !proprios.some(([j]) => j === k))];
  }
  return CAMPOS[clipe.tipo] || [];
}

export const NOVOS = {
  texto: { trilha: 'texto', nome: 'Texto', props: { texto: 'Novo texto', cor: '#ffffff', tamanho: 96, peso: 800, x: 50, y: 50, animacao: 'subir' } },
  forma: { trilha: 'formas', nome: 'Forma', props: { forma: 'circulo', cor: '#ffd166', x: 50, y: 50, largura: 240, animacao: 'pop' } },
  emoji: { trilha: 'personagens', nome: 'Personagem', props: { emoji: '⭐', tamanho: 220, x: 50, y: 50, animacao: 'pop' } },
  fundo: { trilha: 'fundo', nome: 'Fundo', props: { cor: '#1b1b2f', cor2: '#3a3a6a', angulo: 135 } },
  legenda: { trilha: 'legendas', nome: 'Legenda', props: { texto: 'Legenda' } },
  efeito: { trilha: 'efeitos', nome: 'Efeito', props: { efeito: 'brilhos', cor: '#ffffff', quantidade: 60 } },
  grafico: { trilha: 'graficos', nome: 'Passos', props: { grafico: 'passos', total: 5, atual: 1 } },
  cena3d: { trilha: 'cena3d', nome: 'Cenário 3D', props: {} },
  objeto3d: { trilha: 'objetos3d', nome: 'Objeto 3D', props: { objeto: 'caixa', cor: '#ff7a1a', x: 0, y: 0, z: 0 } },
  camera: { trilha: 'camera', nome: 'Câmera', props: { pos: [0, 1.6, 6], alvo: [0, 1, 0], pos2: [2.5, 1.4, 4.5], movimento: 'suave' } },
};
