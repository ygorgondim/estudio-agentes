// Camada 3D do vídeo: um único canvas WebGL com o cenário ativo, os objetos 3D, a câmera
// animada e o acabamento (desfoque de foco, brilho, grão, vinheta, aberração).
//
// Tudo é montado de forma imperativa a partir dos clipes, para que kits possam trazer
// cenários e objetos prontos (veja kits/exemplo/kit.js). Coordenadas em metros, y para cima.
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, continueRender, delayRender, random, useCurrentFrame, useVideoConfig } from 'remotion';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KITS } from './kits.gerado.js';
import { usarFonte } from './fontes.js';

const graus = THREE.MathUtils.degToRad;
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const v3 = (a, padrao = null) => (Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(Number(n))) ? a.map(Number) : padrao ?? null);
const EASE = {
  linear: (k) => k,
  suave: (k) => k * k * (3 - 2 * k),
  entrada: (k) => 1 - Math.pow(1 - k, 3),
  saida: (k) => k * k * k,
  corte: () => 0,
};
const voltaAtras = (k) => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
};
const quicar = (k) => {
  const n = 7.5625, d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
};

// ------------------------------------------------------------------ utilidades para criar coisas
function descartar(obj) {
  obj?.traverse?.((o) => {
    o.geometry?.dispose?.();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      for (const k of Object.keys(m)) if (m[k]?.isTexture) m[k].dispose();
      m.dispose();
    }
  });
}

function texturaEmoji(emoji, tam = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = tam;
  const g = c.getContext('2d');
  g.font = `${tam * 0.82}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, tam / 2, tam * 0.54);
  // recorta a margem vazia, para a figura "pisar" no chão
  const d = g.getImageData(0, 0, tam, tam).data;
  let x0 = tam, y0 = tam, x1 = 0, y1 = 0;
  for (let y = 0; y < tam; y++)
    for (let x = 0; x < tam; x++)
      if (d[(y * tam + x) * 4 + 3] > 20) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 > x0 && y1 > y0) {
    const r = document.createElement('canvas');
    r.width = x1 - x0 + 1;
    r.height = y1 - y0 + 1;
    r.getContext('2d').drawImage(c, x0, y0, r.width, r.height, 0, 0, r.width, r.height);
    const t = new THREE.CanvasTexture(r);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function ferramentas(midiaBase, kitId) {
  const midia = (arq) => midiaBase + encodeURIComponent(arq);
  const origem = /^https?:/.test(midiaBase) ? new URL(midiaBase).origin : '';
  const kitUrl = (p) => `${origem}/kits/${kitId}/${p}`;
  const carregarTextura = async (url) => {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return {
    THREE,
    midia,
    kitUrl,
    random,
    texturaEmoji,
    carregarTextura,
    textura: (arq) => carregarTextura(midia(arq)),
    texturaKit: (p) => carregarTextura(kitUrl(p)),
    carregarModelo: async (url) => (await new GLTFLoader().loadAsync(url)).scene,
  };
}

function material(props, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color: props.cor || '#d9d4c7',
    roughness: props.rugosidade ?? 0.6,
    metalness: props.metalico ?? 0,
    emissive: props.brilho ? props.cor || '#ffffff' : '#000000',
    emissiveIntensity: props.brilho ?? 0,
    transparent: (props.opacidade ?? 1) < 1,
    opacity: props.opacidade ?? 1,
    ...extra,
  });
}
const sombra = (m) => {
  m.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return m;
};

// ------------------------------------------------------------------ cenários e objetos de base
const CEU = {
  vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader:
    'uniform vec3 cTopo; uniform vec3 cHorizonte; uniform vec3 cChao; varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = h > 0.0 ? mix(cHorizonte, cTopo, pow(h, 0.6)) : mix(cHorizonte, cChao, min(1.0, -h * 4.0)); gl_FragColor = vec4(c, 1.0); }',
};

export const CENARIOS_BASE = {
  vazio: {
    nome: 'Vazio (transparente)',
    descricao: 'Sem cenário: só luz. O fundo 2D aparece atrás dos objetos 3D.',
    props: {},
    criar: () => ({ objeto: new THREE.Group(), transparente: true }),
  },
  estudio: {
    nome: 'Estúdio infinito',
    descricao: 'Fundo de uma cor que some no horizonte, chão que recebe sombra. Bom para produtos e objetos.',
    props: { cor: ['cor', '#2b2f3f'], corChao: ['cor', '#3a3f52'] },
    criar: ({ props }) => {
      const g = new THREE.Group();
      const chao = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: props.corChao || props.cor || '#3a3f52', roughness: 0.9 }));
      chao.rotation.x = -Math.PI / 2;
      chao.receiveShadow = true;
      g.add(chao);
      const cor = props.cor || '#2b2f3f';
      return { objeto: g, fundo: cor, nevoa: { cor, perto: 14, longe: 40 }, cameras: { inicial: { pos: [0, 1.6, 6], alvo: [0, 0.8, 0] } } };
    },
  },
  'ceu-aberto': {
    nome: 'Céu aberto',
    descricao: 'Céu em degradê, chão de grama, sol, colinas e árvores simples.',
    props: { corCeu: ['cor', '#5fa8e8'], corHorizonte: ['cor', '#d8ecf7'], corChao: ['cor', '#6b9a3c'], arvores: ['num', 14], colinas: ['bool', true] },
    criar: ({ props }) => {
      const g = new THREE.Group();
      const ceu = new THREE.Mesh(
        new THREE.SphereGeometry(400, 32, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          uniforms: { cTopo: { value: new THREE.Color(props.corCeu || '#5fa8e8') }, cHorizonte: { value: new THREE.Color(props.corHorizonte || '#d8ecf7') }, cChao: { value: new THREE.Color(props.corChao || '#6b9a3c') } },
          ...CEU,
        }),
      );
      g.add(ceu);
      const chao = new THREE.Mesh(new THREE.CircleGeometry(300, 64), new THREE.MeshStandardMaterial({ color: props.corChao || '#6b9a3c', roughness: 1 }));
      chao.rotation.x = -Math.PI / 2;
      chao.receiveShadow = true;
      g.add(chao);
      if (props.colinas !== false) {
        for (let i = 0; i < 7; i++) {
          const r = 18 + random(`col${i}`) * 26;
          const col = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.MeshStandardMaterial({ color: new THREE.Color(props.corChao || '#6b9a3c').multiplyScalar(0.8 + random(`cc${i}`) * 0.3), roughness: 1 }));
          const ang = -1.2 + (i / 6) * 2.4 + random(`ca${i}`) * 0.2;
          col.position.set(Math.sin(ang) * 90, -r * 0.78, -Math.cos(ang) * 90);
          col.scale.y = 0.5;
          g.add(col);
        }
      }
      const n = Math.round(props.arvores ?? 14);
      for (let i = 0; i < n; i++) {
        const arv = new THREE.Group();
        const h = 1.6 + random(`ah${i}`) * 1.6;
        const tronco = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, h * 0.45, 8), new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 1 }));
        tronco.position.y = h * 0.22;
        const copa = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.38, 0), new THREE.MeshStandardMaterial({ color: new THREE.Color('#3f7a35').offsetHSL(random(`ac${i}`) * 0.06 - 0.03, 0, random(`al${i}`) * 0.1 - 0.05), roughness: 0.9, flatShading: true }));
        copa.position.y = h * 0.62;
        arv.add(tronco, copa);
        const ang = random(`aa${i}`) * Math.PI * 2;
        const dist = 9 + random(`ad${i}`) * 30;
        arv.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 6);
        g.add(sombra(arv));
      }
      return { objeto: g, nevoa: { cor: props.corHorizonte || '#d8ecf7', perto: 30, longe: 160 }, sol: { pos: [8, 12, 6], cor: '#fff3df', intensidade: 2.6 }, cameras: { inicial: { pos: [0, 1.6, 7], alvo: [0, 1, 0] } } };
    },
  },
};

function primitiva(geo) {
  return ({ props }) => {
    const m = new THREE.Mesh(geo(props), material(props));
    m.castShadow = m.receiveShadow = true;
    return { objeto: m };
  };
}

export const OBJETOS_BASE = {
  caixa: { nome: 'Caixa', props: { largura: ['num', 1], altura: ['num', 1], profundidade: ['num', 1] }, criar: primitiva((p) => new THREE.BoxGeometry(p.largura ?? 1, p.altura ?? 1, p.profundidade ?? 1).translate(0, (p.altura ?? 1) / 2, 0)) },
  esfera: { nome: 'Esfera', props: { raio: ['num', 0.5] }, criar: primitiva((p) => new THREE.SphereGeometry(p.raio ?? 0.5, 48, 24).translate(0, p.raio ?? 0.5, 0)) },
  cilindro: { nome: 'Cilindro', props: { raio: ['num', 0.4], altura: ['num', 1] }, criar: primitiva((p) => new THREE.CylinderGeometry(p.raio ?? 0.4, p.raio ?? 0.4, p.altura ?? 1, 40).translate(0, (p.altura ?? 1) / 2, 0)) },
  cone: { nome: 'Cone', props: { raio: ['num', 0.5], altura: ['num', 1] }, criar: primitiva((p) => new THREE.ConeGeometry(p.raio ?? 0.5, p.altura ?? 1, 40).translate(0, (p.altura ?? 1) / 2, 0)) },
  rosca: { nome: 'Rosca', props: { raio: ['num', 0.5] }, criar: primitiva((p) => new THREE.TorusGeometry(p.raio ?? 0.5, (p.raio ?? 0.5) * 0.35, 24, 64).translate(0, (p.raio ?? 0.5) * 1.35, 0)) },
  plano: { nome: 'Placa', props: { largura: ['num', 2], altura: ['num', 1] }, criar: primitiva((p) => new THREE.PlaneGeometry(p.largura ?? 2, p.altura ?? 1).translate(0, (p.altura ?? 1) / 2, 0)) },
  recorte: {
    nome: 'Recorte 2D (imagem ou emoji em pé na cena)',
    props: { imagem: ['midia-imagem'], emoji: ['linha', '🧍'], altura: ['num', 1.7], olharCamera: ['bool', true], balanco: ['num', 0], iluminado: ['bool', false] },
    criar: async ({ props, textura }) => {
      const tex = props.imagem ? await textura(props.imagem) : texturaEmoji(props.emoji || '🧍');
      const asp = tex.image ? tex.image.width / tex.image.height : 1;
      const h = props.altura ?? 1.7;
      const geo = new THREE.PlaneGeometry(h * asp, h).translate(0, h / 2, 0);
      const Mat = props.iluminado ? THREE.MeshStandardMaterial : THREE.MeshBasicMaterial;
      // cor um pouco abaixo de 1 para o branco do recorte não "estourar" no bloom
      const m = new THREE.Mesh(geo, new Mat({ map: tex, color: props.iluminado ? '#ffffff' : '#dcdcdc', alphaTest: 0.4, side: THREE.DoubleSide, transparent: false }));
      m.castShadow = true;
      m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4 });
      return { objeto: m, olharCamera: props.olharCamera !== false };
    },
  },
  modelo: {
    nome: 'Modelo 3D (.glb da mídia)',
    props: { arquivo: ['midia-modelo'], altura: ['num', 0] },
    criar: async ({ props, midia, carregarModelo }) => {
      if (!props.arquivo) return { objeto: new THREE.Group() };
      const cena = await carregarModelo(midia(props.arquivo));
      if (props.altura) {
        const caixa = new THREE.Box3().setFromObject(cena);
        const h = caixa.max.y - caixa.min.y || 1;
        cena.scale.multiplyScalar(props.altura / h);
        const c2 = new THREE.Box3().setFromObject(cena);
        cena.position.y -= c2.min.y;
      }
      return { objeto: sombra(cena) };
    },
  },
};

// ------------------------------------------------------------------ registro (base + kits)
function doKit(tipo, id, kitPadrao) {
  if (!id) return null;
  if (id.includes(':')) {
    const [k, nome] = id.split(':');
    const def = KITS[k]?.[tipo]?.[nome];
    return def ? { def, kit: k } : null;
  }
  const base = tipo === 'cenarios' ? CENARIOS_BASE : OBJETOS_BASE;
  if (base[id]) return { def: base[id], kit: null };
  if (kitPadrao && KITS[kitPadrao]?.[tipo]?.[id]) return { def: KITS[kitPadrao][tipo][id], kit: kitPadrao };
  for (const [k, mod] of Object.entries(KITS)) if (mod?.[tipo]?.[id]) return { def: mod[tipo][id], kit: k };
  return null;
}
export const acharCenario = (id, kit) => doKit('cenarios', id, kit);
export const acharObjeto = (id, kit) => doKit('objetos', id, kit);

// lista para o painel de propriedades: [{ id, nome, kit }]
export function opcoes3d(tipo, kitAtual) {
  const base = tipo === 'cenarios' ? CENARIOS_BASE : OBJETOS_BASE;
  const out = Object.entries(base).map(([id, d]) => ({ id, nome: d.nome || id, kit: null, props: d.props || {} }));
  for (const [k, mod] of Object.entries(KITS)) {
    for (const [id, d] of Object.entries(mod?.[tipo] || {})) {
      const nomeId = kitAtual === k && !base[id] ? id : `${k}:${id}`;
      out.push({ id: nomeId, nome: `${d.nome || id} · ${mod.nome || k}`, kit: k, props: d.props || {} });
    }
  }
  return out;
}

// ------------------------------------------------------------------ acabamento (pós)
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTempo: { value: 0 }, uGrao: { value: 0 }, uVinheta: { value: 0 }, uAberracao: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTempo, uGrao, uVinheta, uAberracao; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTempo * 17.13) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float d = length(c);
      vec4 col = texture2D(tDiffuse, vUv);
      if (uAberracao > 0.0) { vec2 o = c * uAberracao * d * 2.0; col.r = texture2D(tDiffuse, vUv + o).r; col.b = texture2D(tDiffuse, vUv - o).b; }
      col.rgb *= 1.0 - uVinheta * smoothstep(0.25, 0.85, d);
      col.rgb += (hash(vUv * 1000.0) - 0.5) * uGrao * (0.4 + col.rgb);
      gl_FragColor = col;
    }`,
};

// ------------------------------------------------------------------ o mundo (dentro do canvas)
const TRANSFORMACAO = new Set(['x', 'y', 'z', 'rotX', 'rotY', 'rotZ', 'escala', 'animacao', 'etiqueta', 'etiquetaDx', 'etiquetaDy', 'etiquetaCor', 'balanco', 'olharCamera', 'velocidade']);
const POS = new Set(['desfoque', 'foco', 'bloom', 'grao', 'vinheta', 'aberracao', 'exposicao']);
const chaveDe = (c, fora) => c.tipo + JSON.stringify(Object.entries(c.props || {}).filter(([k]) => !fora.has(k)).sort());

function Mundo({ clipes, projeto, midiaBase, overlay }) {
  const frame = useCurrentFrame();
  const { fps, width: W, height: H } = useVideoConfig();
  const { gl, scene, camera, invalidate, advance } = useThree();
  const st = useRef(null);
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const clipesRef = useRef(clipes);
  clipesRef.current = clipes;

  if (!st.current) {
    const raiz = new THREE.Group();
    scene.add(raiz);
    const hemi = new THREE.HemisphereLight('#dfe9ff', '#5a5040', 0.9);
    const sol = new THREE.DirectionalLight('#ffffff', 2);
    sol.position.set(5, 9, 6);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.5, far: 60 });
    sol.shadow.bias = -0.0004;
    scene.add(hemi, sol, sol.target);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    const composer = new EffectComposer(gl, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }));
    composer.setPixelRatio(1);
    composer.setSize(W, H);
    const render = new RenderPass(scene, camera);
    render.clearAlpha = 0;
    const bokeh = new BokehPass(scene, camera, { focus: 6, aperture: 0.002, maxblur: 0.01 });
    const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.55, 0.86);
    const grade = new ShaderPass(GRADE);
    composer.addPass(render);
    composer.addPass(bokeh);
    composer.addPass(bloom);
    composer.addPass(grade);
    composer.addPass(new OutputPass());
    st.current = { raiz, hemi, sol, composer, bokeh, bloom, grade, entradas: new Map(), pendentes: 0, etiquetas: new Map() };
  }

  // monta / desmonta objetos conforme os clipes mudam
  useLayoutEffect(() => {
    const s = st.current;
    const vivos = new Set();
    for (const c of clipes) {
      if (c.trilha !== 'cena3d' && c.trilha !== 'objetos3d') continue;
      vivos.add(c.id);
      const fora = c.trilha === 'cena3d' ? POS : TRANSFORMACAO;
      const chave = chaveDe(c, fora);
      const e = s.entradas.get(c.id);
      if (e && e.chave === chave) {
        e.clipe = c;
        continue;
      }
      if (e) remover(s, c.id);
      montar(s, c, chave);
    }
    for (const id of [...s.entradas.keys()]) if (!vivos.has(id)) remover(s, id);
    invalidate();
  }, [clipes]);

  function remover(s, id) {
    const e = s.entradas.get(id);
    if (!e) return;
    s.raiz.remove(e.grupo);
    try {
      e.inst?.destruir?.();
    } catch {}
    descartar(e.grupo);
    s.entradas.delete(id);
    const et = s.etiquetas.get(id);
    if (et) {
      et.remove();
      s.etiquetas.delete(id);
    }
  }

  function montar(s, c, chave) {
    const ehCena = c.trilha === 'cena3d';
    const id = ehCena ? c.props?.cenario || 'estudio' : c.props?.objeto || 'caixa';
    const achado = ehCena ? acharCenario(id, projeto.kit) : acharObjeto(id, projeto.kit);
    const grupo = new THREE.Group();
    grupo.visible = false;
    s.raiz.add(grupo);
    const e = { clipe: c, chave, grupo, inst: null, ehCena, erro: null };
    s.entradas.set(c.id, e);
    if (!achado) {
      e.erro = `${ehCena ? 'cenário' : 'objeto'} "${id}" não encontrado`;
      console.warn('[3D]', e.erro);
      return;
    }
    const ctx = { ...ferramentas(midiaBase, achado.kit), props: c.props || {}, formato: { largura: W, altura: H } };
    let r;
    try {
      r = achado.def.criar(ctx);
    } catch (err) {
      e.erro = err.message;
      console.error('[3D]', id, err);
      return;
    }
    const pronto = (inst) => {
      if (!s.entradas.has(c.id) || s.entradas.get(c.id) !== e) {
        descartar(inst?.objeto);
        return;
      }
      e.inst = inst || {};
      if (inst?.objeto) grupo.add(inst.objeto);
      invalidate();
    };
    // na exportação o quadro já foi desenhado quando algo assíncrono termina: redesenha antes de liberar
    const prontoAssincrono = (inst) => {
      pronto(inst);
      try {
        advance(performance.now());
      } catch {}
    };
    if (r && typeof r.then === 'function') {
      const h = delayRender(`3D: ${id}`, { timeoutInMilliseconds: 60000 });
      r.then(prontoAssincrono)
        .catch((err) => {
          e.erro = err.message;
          console.error('[3D]', id, err);
        })
        .finally(() => continueRender(h));
    } else pronto(r);
  }

  useEffect(() => invalidate(), [frame]);

  useEffect(
    () => () => {
      const s = st.current;
      for (const id of [...s.entradas.keys()]) remover(s, id);
      s.composer.dispose?.();
    },
    [],
  );

  // a cada frame: visibilidade, animação, câmera, acabamento e render
  useFrame(() => {
    const s = st.current;
    const f = frameRef.current;
    const t = f / fps;
    const lista = clipesRef.current;
    const dentro = (c) => t >= c.inicio - 1e-6 && t < c.inicio + c.duracao - 1e-6;

    // cenário ativo: o último que começou e ainda não acabou
    let cena = null;
    for (const c of lista) if (c.trilha === 'cena3d' && dentro(c) && (!cena || c.inicio >= cena.inicio)) cena = c;
    const eCena = cena ? s.entradas.get(cena.id) : null;
    const instCena = eCena?.inst || {};
    for (const e of s.entradas.values()) if (e.ehCena) e.grupo.visible = e === eCena;
    const pc = cena?.props || {};

    const chaveAmb = JSON.stringify([instCena.fundo, instCena.nevoa]);
    if (s.chaveAmb !== chaveAmb) {
      s.chaveAmb = chaveAmb;
      scene.background = instCena.fundo ? new THREE.Color(instCena.fundo) : null;
      const nv = instCena.nevoa;
      scene.fog = nv ? (nv.densidade ? new THREE.FogExp2(nv.cor, nv.densidade) : new THREE.Fog(nv.cor, nv.perto ?? 15, nv.longe ?? 60)) : null;
    }
    const luzPropria = !!instCena.semLuzPadrao;
    s.hemi.intensity = luzPropria ? 0 : instCena.hemi ?? 0.9;
    s.sol.intensity = luzPropria ? 0 : instCena.sol?.intensidade ?? 2;
    if (instCena.sol?.pos) s.sol.position.set(...instCena.sol.pos);
    if (instCena.sol?.cor) s.sol.color.set(instCena.sol.cor);
    gl.toneMappingExposure = pc.exposicao ?? instCena.exposicao ?? 1.05;

    // câmera
    const cam = cameraEm(t, lista, instCena, s, H > W);
    camera.position.set(...cam.pos);
    camera.lookAt(...cam.alvo);
    if (cam.rolagem) camera.rotateZ(graus(cam.rolagem));
    camera.fov = cam.fov;
    camera.near = 0.05;
    camera.far = 1000;
    camera.updateProjectionMatrix();
    const distFoco = new THREE.Vector3(...cam.pos).distanceTo(new THREE.Vector3(...cam.alvo));

    // objetos
    for (const e of s.entradas.values()) {
      if (e.ehCena) continue;
      const c = e.clipe;
      const vis = dentro(c);
      e.grupo.visible = vis && !!e.inst;
      if (!vis || !e.inst) continue;
      const p = c.props || {};
      const tl = t - c.inicio;
      const k = lim(tl / 0.55, 0, 1);
      const ks = lim((c.inicio + c.duracao - t) / 0.3, 0, 1);
      let esc = p.escala ?? 1;
      let y = p.y ?? 0;
      let rotY = graus(p.rotY ?? 0);
      const anim = p.animacao || 'surgir';
      if (anim === 'surgir') esc *= Math.max(0.0001, voltaAtras(k)) * (ks < 1 ? 0.2 + 0.8 * ks : 1);
      if (anim === 'cair') y += (1 - quicar(k)) * 4;
      if (anim === 'girar') rotY += tl * graus(90) * (p.velocidade ?? 1);
      if (anim === 'flutuar') y += 0.12 + Math.sin(tl * 2.2 * (p.velocidade ?? 1)) * 0.1;
      e.grupo.position.set(p.x ?? 0, y, p.z ?? 0);
      e.grupo.scale.setScalar(esc);
      if (e.inst.olharCamera || p.olharCamera) rotY = Math.atan2(camera.position.x - e.grupo.position.x, camera.position.z - e.grupo.position.z) + graus(p.rotY ?? 0);
      e.grupo.rotation.set(graus(p.rotX ?? 0), rotY, graus(p.rotZ ?? 0) + (p.balanco ? Math.sin(tl * 3) * graus(p.balanco) : 0));
    }
    // atualizações próprias (kits)
    for (const e of s.entradas.values()) {
      if (!e.inst?.atualizar || !e.grupo.visible) continue;
      try {
        e.inst.atualizar({ t: t - e.clipe.inicio, tVideo: t, frame: f, fps, props: e.clipe.props || {}, camera, THREE, objeto: e.inst.objeto, ancoras: ancorasDe(s) });
      } catch (err) {
        if (!e.avisado) console.error('[3D] atualizar', err);
        e.avisado = true;
      }
    }

    // acabamento
    const transparente = !!instCena.transparente || !cena;
    const desf = pc.desfoque ?? instCena.pos?.desfoque ?? 0;
    s.bokeh.enabled = desf > 0;
    s.bokeh.uniforms.focus.value = pc.foco ?? distFoco;
    s.bokeh.uniforms.aperture.value = desf * 0.006;
    s.bokeh.uniforms.maxblur.value = 0.004 + desf * 0.016;
    const bl = pc.bloom ?? instCena.pos?.bloom ?? 0.35;
    s.bloom.enabled = bl > 0 && !transparente;
    s.bloom.strength = bl;
    s.grade.uniforms.uTempo.value = f;
    s.grade.uniforms.uGrao.value = pc.grao ?? instCena.pos?.grao ?? 0.03;
    s.grade.uniforms.uVinheta.value = pc.vinheta ?? instCena.pos?.vinheta ?? 0.3;
    s.grade.uniforms.uAberracao.value = (pc.aberracao ?? instCena.pos?.aberracao ?? 0) * 0.01;

    s.composer.render();
    etiquetas(s, t, camera);
  }, 1);

  function ancorasDe(s) {
    const out = {};
    for (const [id, e] of s.entradas) if (!e.ehCena) out[id] = e.grupo.position.toArray();
    return out;
  }

  function cameraEm(t, lista, instCena, s, vertical) {
    const cams = lista.filter((c) => c.trilha === 'camera').sort((a, b) => a.inicio - b.inicio);
    const padrao = { pos: [0, 1.6, 6], alvo: [0, 1, 0], fov: vertical ? 50 : 40, ...(instCena.cameras?.inicial || {}) };
    padrao.fov = padrao.fov ?? (vertical ? 50 : 40);
    const resolver = (ponto) => {
      if (!ponto) return null;
      const nomeada = instCena.cameras?.[ponto];
      if (nomeada) return { fov: padrao.fov, ...nomeada };
      const e = s.entradas.get(ponto);
      if (e && !e.ehCena) {
        const p = e.clipe.props || {};
        const o = [p.x ?? 0, (p.y ?? 0) + 0.8 * (p.escala ?? 1), p.z ?? 0];
        const d = 3.2 * (p.escala ?? 1);
        return { pos: [o[0] + d * 0.35, o[1] + d * 0.25, o[2] + d], alvo: o };
      }
      return null;
    };
    const ini = (c) => {
      const p = c.props || {};
      const r = resolver(p.ponto) || {};
      return { pos: v3(p.pos, r.pos), alvo: v3(p.alvo, r.alvo), fov: p.fov ?? r.fov };
    };
    let estado = { ...padrao };
    let atual = null;
    for (const c of cams) {
      if (c.inicio > t + 1e-6) break;
      const p = c.props || {};
      const a = ini(c);
      const A = { pos: a.pos || estado.pos, alvo: a.alvo || estado.alvo, fov: a.fov ?? estado.fov };
      const r2 = resolver(p.ponto2) || {};
      const B = { pos: v3(p.pos2, r2.pos) || A.pos, alvo: v3(p.alvo2, r2.alvo) || A.alvo, fov: p.fov2 ?? r2.fov ?? A.fov };
      const fim = c.inicio + c.duracao;
      const k = (EASE[p.movimento] || EASE.suave)(lim((Math.min(t, fim) - c.inicio) / c.duracao, 0, 1));
      const mix = (u, w) => u.map((x, i) => x + (w[i] - x) * k);
      estado = { pos: mix(A.pos, B.pos), alvo: mix(A.alvo, B.alvo), fov: A.fov + (B.fov - A.fov) * k };
      if (p.orbita) {
        const ang = graus(p.orbita) * k;
        const [ax, , az] = estado.alvo;
        const dx = estado.pos[0] - ax;
        const dz = estado.pos[2] - az;
        estado.pos = [ax + dx * Math.cos(ang) + dz * Math.sin(ang), estado.pos[1], az - dx * Math.sin(ang) + dz * Math.cos(ang)];
      }
      atual = c;
    }
    if (atual?.props?.tremor) {
      const a = atual.props.tremor * 0.05;
      const n = (sd) => Math.sin(t * 13.1 + sd) * 0.6 + Math.sin(t * 7.3 + sd * 2) * 0.4;
      estado.pos = estado.pos.map((x, i) => x + n(i * 10) * a);
      estado.rolagem = n(99) * atual.props.tremor * 0.8;
    }
    if (atual?.props?.rolagem) estado.rolagem = (estado.rolagem || 0) + atual.props.rolagem;
    return estado;
  }

  // etiquetas 2D presas a objetos 3D (desenhadas por cima do canvas)
  function etiquetas(s, t, cam) {
    const raiz = overlay.current;
    if (!raiz) return;
    for (const [id, e] of s.entradas) {
      const p = e.clipe.props || {};
      let el = s.etiquetas.get(id);
      if (e.ehCena || !p.etiqueta || !e.grupo.visible) {
        if (el) el.style.display = 'none';
        continue;
      }
      if (!el) {
        el = document.createElement('div');
        el.innerHTML = `<svg style="position:absolute;left:0;top:0;overflow:visible" width="${W}" height="${H}"><line stroke-linecap="round"/><circle/></svg><div class="et"></div>`;
        el.style.cssText = 'position:absolute;inset:0;pointer-events:none';
        raiz.appendChild(el);
        s.etiquetas.set(id, el);
      }
      el.style.display = '';
      const caixa = new THREE.Box3().setFromObject(e.grupo);
      const topo = new THREE.Vector3((caixa.min.x + caixa.max.x) / 2, caixa.max.y, (caixa.min.z + caixa.max.z) / 2);
      if (!Number.isFinite(topo.y)) topo.copy(e.grupo.position);
      const v = topo.project(cam);
      const ax = (v.x * 0.5 + 0.5) * W;
      const ay = (-v.y * 0.5 + 0.5) * H;
      const dx = p.etiquetaDx ?? (ax > W * 0.5 ? -12 : 12);
      let tx = ax + (dx / 100) * W;
      let ty = ay + ((p.etiquetaDy ?? -8) / 100) * H;
      const tl = t - e.clipe.inicio;
      const kl = lim((tl - 0.3) / 0.35, 0, 1);
      const kp = voltaAtras(lim((tl - 0.5) / 0.35, 0, 1));
      const cor = p.etiquetaCor || '#FFD23F';
      const base = Math.min(W, H);
      const linha = el.querySelector('line');
      linha.setAttribute('x1', ax);
      linha.setAttribute('y1', ay);
      linha.setAttribute('x2', ax + (tx - ax) * kl);
      linha.setAttribute('y2', ay + (ty - ay) * kl);
      linha.setAttribute('stroke', cor);
      linha.setAttribute('stroke-width', Math.max(3, base * 0.004));
      const ponto = el.querySelector('circle');
      ponto.setAttribute('cx', ax);
      ponto.setAttribute('cy', ay);
      ponto.setAttribute('r', kl > 0 ? base * 0.009 : 0);
      ponto.setAttribute('fill', cor);
      const et = el.querySelector('.et');
      et.textContent = p.etiqueta;
      // aplica o estilo, mede a etiqueta e a mantém inteira dentro do quadro (dos dois lados)
      const paraDireita = tx >= ax;
      et.style.cssText = `position:absolute;left:0;top:0;transform:translate(${paraDireita ? '0' : '-100%'},-50%) scale(${kp});transform-origin:${paraDireita ? 'left' : 'right'} center;background:${cor};color:#111;font:800 ${Math.round(base * 0.036)}px var(--fonte-etiqueta, 'Montserrat', 'Inter', sans-serif);padding:.25em .6em;border-radius:.35em;white-space:nowrap;text-transform:uppercase;letter-spacing:.03em;box-shadow:0 6px 20px rgba(0,0,0,.4)`;
      const larg = et.offsetWidth || 0;
      const margem = W * 0.04;
      tx = paraDireita ? lim(tx, margem, W - margem - larg) : lim(tx, margem + larg, W - margem);
      ty = lim(ty, H * 0.06, H * 0.94);
      linha.setAttribute('x2', ax + (tx - ax) * kl);
      linha.setAttribute('y2', ay + (ty - ay) * kl);
      et.style.left = `${tx}px`;
      et.style.top = `${ty}px`;
    }
  }

  return null;
}

// ------------------------------------------------------------------ camada usada pelo Video.jsx
export function Camada3D({ clipes, projeto, midiaBase, miniatura }) {
  const { width: W, height: H } = useVideoConfig();
  const overlay = useRef(null);
  const familia = usarFonte(projeto?.fonteEtiquetas || 'Montserrat');
  if (miniatura) {
    // miniaturas da biblioteca não abrem um WebGL cada (o navegador tem limite)
    return (
      <AbsoluteFill style={{ background: 'linear-gradient(180deg,#5fa8e8,#d8ecf7 60%,#6b9a3c 60%)', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: Math.min(W, H) * 0.12, fontWeight: 900, color: '#fff', textShadow: '0 4px 20px #0006' }}>3D</div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', '--fonte-etiqueta': familia || undefined }}>
      <ThreeCanvas width={W} height={H} dpr={1} frameloop="demand" gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }} camera={{ fov: 40, position: [0, 1.6, 6] }} shadows>
        <Mundo clipes={clipes} projeto={projeto} midiaBase={midiaBase} overlay={overlay} />
      </ThreeCanvas>
      <div ref={overlay} style={{ position: 'absolute', inset: 0 }} />
    </AbsoluteFill>
  );
}
