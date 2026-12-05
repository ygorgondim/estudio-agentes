// Kit de exemplo: mostra como empacotar o estilo de uma série de vídeos.
// Copie esta pasta para kits/<nome-da-sua-serie>/ e mude o que quiser; o estúdio reconhece
// o kit novo sozinho (sem reiniciar). Só este kit de exemplo vai para o repositório: os seus
// ficam neste computador (ou na pasta "pastaKits" do estudio.config.json).
//
// Regras:
//  - JavaScript puro (sem JSX e sem import de pacotes): o THREE chega pronto em criar({ THREE }).
//  - criar() devolve { objeto } (ou uma Promise disso, para carregar texturas e modelos).
//  - atualizar(ctx) roda a cada quadro enquanto o clipe aparece: ctx = { t, tVideo, frame, fps, props, camera, THREE, objeto }.
//  - Coordenadas em metros, y para cima. A câmera padrão olha para (0, 1, 0).

const NEON_1 = '#ff3fa4';
const NEON_2 = '#38e8ff';

export default {
  nome: 'Exemplo · Neon',
  descricao: 'Vídeo vertical com palco escuro, luzes neon e legendas grandes. Serve de modelo para criar kits.',
  formato: '9:16',
  paleta: ['#0d0b1e', NEON_1, NEON_2, '#ffe066', '#ffffff'],

  // fontes do Google Fonts pelo nome, ou arquivos dentro do kit: { familia: 'Minha', arquivo: 'fontes/minha.woff2' }
  fontes: ['Bebas Neue'],

  // props padrão por tipo de clipe: entram sozinhas quando um agente adiciona um clipe neste vídeo
  padroes: {
    legenda: { estilo: 'viral', fonte: 'Bebas Neue', peso: 400, corDestaque: NEON_2, corAlerta: NEON_1, contorno: '#000000' },
    texto: { fonte: 'Bebas Neue', peso: 400 },
    grafico: { fonte: 'Bebas Neue', corAtiva: NEON_1 },
    cena3d: { cenario: 'palco' },
  },

  cenarios: {
    palco: {
      nome: 'Palco neon',
      descricao: 'Chão escuro com grade neon e duas luzes coloridas girando.',
      props: { cor1: ['cor', NEON_1], cor2: ['cor', NEON_2], grade: ['bool', true] },
      criar({ THREE, props }) {
        const g = new THREE.Group();
        const chao = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#0d0b1e', roughness: 0.55, metalness: 0.4 }));
        chao.rotation.x = -Math.PI / 2;
        chao.receiveShadow = true;
        g.add(chao);
        if (props.grade !== false) {
          const grade = new THREE.GridHelper(80, 80, props.cor2 || NEON_2, props.cor1 || NEON_1);
          grade.position.y = 0.002;
          grade.material.transparent = true;
          grade.material.opacity = 0.35;
          g.add(grade);
        }
        const l1 = new THREE.PointLight(props.cor1 || NEON_1, 14, 18);
        const l2 = new THREE.PointLight(props.cor2 || NEON_2, 14, 18);
        g.add(l1, l2);
        return {
          objeto: g,
          fundo: '#07061a',
          nevoa: { cor: '#07061a', perto: 8, longe: 30 },
          hemi: 0.25, // luz ambiente fraca: as luzes neon fazem o resto
          sol: { intensidade: 0.6, pos: [3, 8, 5] },
          pos: { bloom: 0.9, grao: 0.04, vinheta: 0.45 }, // acabamento padrão deste cenário
          cameras: {
            inicial: { pos: [0, 1.5, 6], alvo: [0, 1, 0] },
            perto: { pos: [0.6, 1.3, 3], alvo: [0, 1.1, 0], fov: 40 },
            topo: { pos: [0, 7, 5], alvo: [0, 0, 0], fov: 55 },
          },
          atualizar({ tVideo }) {
            // giram atrás e dos lados do palco (z ≤ 1), para não estourar perto da câmera
            l1.position.set(Math.cos(tVideo) * 4, 3.5, -1.5 + Math.sin(tVideo) * 2.5);
            l2.position.set(Math.cos(tVideo + Math.PI) * 4, 3.5, -1.5 + Math.sin(tVideo + Math.PI) * 2.5);
          },
        };
      },
    },
  },

  objetos: {
    letreiro: {
      nome: 'Letreiro neon',
      descricao: 'Placa com texto que brilha (use bloom no cenário).',
      props: { texto: ['linha', 'ABERTO'], cor: ['cor', NEON_1], largura: ['num', 2.4] },
      criar({ THREE, props }) {
        const W = props.largura ?? 2.4;
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 384;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.font = '700 220px "Bebas Neue", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = props.cor || NEON_1;
        ctx.shadowColor = props.cor || NEON_1;
        ctx.shadowBlur = 40;
        ctx.fillText(String(props.texto || 'ABERTO').toUpperCase(), c.width / 2, c.height / 2 + 10);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const placa = new THREE.Mesh(
          new THREE.PlaneGeometry(W, W * 0.375).translate(0, W * 0.1875 + 0.6, 0),
          new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 2.2, roughness: 0.4 }),
        );
        const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 12).translate(0, 0.3, 0), new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.8, roughness: 0.3 }));
        const g = new THREE.Group();
        g.add(placa, haste);
        return {
          objeto: g,
          atualizar({ t }) {
            // pisca de neon velho nos primeiros instantes
            placa.material.emissiveIntensity = t < 0.6 && Math.sin(t * 60) > 0.3 ? 0.3 : 2.2;
          },
        };
      },
    },
  },
};
