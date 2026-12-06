// Miniaturas dos objetos 3D (do kit, de base e arquivos .glb) para a coluna de assets.
// Um único renderizador desenha cada objeto uma vez, em fila, e guarda a imagem.
import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { acharCenario, acharObjeto, ferramentas } from './Cena3D.jsx';

const TAM = 160;
const cache = new Map(); // chave -> dataURL | null (falhou)
let renderizador = null;
let fila = Promise.resolve();

const padroes = (props = {}) => Object.fromEntries(Object.entries(props).map(([k, v]) => [k, Array.isArray(v) ? v[1] : v]).filter(([, v]) => v !== undefined));

function desenhar(objeto) {
  if (!renderizador) {
    renderizador = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderizador.setSize(TAM, TAM);
    renderizador.outputColorSpace = THREE.SRGBColorSpace;
  }
  const cena = new THREE.Scene();
  cena.add(new THREE.HemisphereLight('#ffffff', '#3a3a48', 1.6));
  const sol = new THREE.DirectionalLight('#ffffff', 2.2);
  sol.position.set(3, 5, 4);
  cena.add(sol);
  cena.add(objeto);
  objeto.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(objeto);
  if (caixa.isEmpty()) return null;
  const centro = caixa.getCenter(new THREE.Vector3());
  const raio = caixa.getBoundingSphere(new THREE.Sphere()).radius || 1;
  const cam = new THREE.PerspectiveCamera(30, 1, raio / 100, raio * 100);
  const dist = raio / Math.sin(THREE.MathUtils.degToRad(15)) * 1.05;
  cam.position.copy(centro).add(new THREE.Vector3(0.55, 0.4, 1).normalize().multiplyScalar(dist));
  cam.lookAt(centro);
  renderizador.setClearColor(0x000000, 0);
  renderizador.render(cena, cam);
  return renderizador.domElement.toDataURL('image/png');
}

async function gerar({ id, arquivo, kit, midiaBase }) {
  let def = null;
  let kitId = kit || null;
  if (!arquivo) {
    const achado = acharObjeto(id, kit);
    if (!achado) return null;
    def = achado.def;
    kitId = achado.kit;
  }
  const ctx = { ...ferramentas(midiaBase, kitId), formato: { largura: 1080, altura: 1080 } };
  let objeto;
  if (arquivo) objeto = await ctx.carregarModelo(ctx.midia(arquivo));
  else {
    const props = padroes(def.props);
    const r = await def.criar({ ...ctx, props });
    objeto = r?.objeto;
    try {
      r?.atualizar?.({ t: 0, tVideo: 0, props, objeto, camera: null });
    } catch {}
  }
  if (!objeto) return null;
  return desenhar(objeto);
}

export function useMiniatura3D(chave, pedido) {
  const [url, setUrl] = useState(() => cache.get(chave));
  useEffect(() => {
    if (cache.has(chave)) return setUrl(cache.get(chave));
    let vivo = true;
    fila = fila.then(async () => {
      if (!cache.has(chave)) {
        try {
          cache.set(chave, await gerar(pedido));
        } catch (e) {
          console.warn('[miniatura 3D]', chave, e.message);
          cache.set(chave, null);
        }
      }
      if (vivo) setUrl(cache.get(chave));
    });
    return () => {
      vivo = false;
    };
  }, [chave]);
  return url;
}

export function Miniatura3D({ chave, pedido, icone }) {
  const url = useMiniatura3D(chave, pedido);
  if (url) return <img src={url} alt="" />;
  return <span className="asset-mini-ic">{icone}</span>;
}

// Etapas do desenho: monta o objeto real e fotografa peça por peça (para a prancheta).
// Câmera fixa no objeto inteiro; a cada etapa aparece mais uma peça (na ordem em que o kit.js as criou).
const TAM_ETAPA = 320;
let rendEtapas = null;
export async function gerarEtapas({ id, kit, midiaBase, cenario }, maxEtapas = 28) {
  const achado = cenario ? acharCenario(id, kit) : acharObjeto(id, kit);
  if (!achado) return null;
  const ctx = { ...ferramentas(midiaBase, achado.kit), formato: { largura: 1080, altura: 1080 } };
  const props = padroes(achado.def.props);
  const r = await achado.def.criar({ ...ctx, props });
  const objeto = r?.objeto;
  if (!objeto) return null;
  try {
    r?.atualizar?.({ t: 0, tVideo: 0, props, objeto, camera: null });
  } catch {}
  if (!rendEtapas) {
    rendEtapas = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    rendEtapas.setSize(TAM_ETAPA * 3, TAM_ETAPA * 2); // mesma proporção do papel da prancheta (3:2)
    rendEtapas.outputColorSpace = THREE.SRGBColorSpace;
  }
  const cena = new THREE.Scene();
  cena.add(new THREE.HemisphereLight('#ffffff', '#3a3a48', 1.6));
  const sol = new THREE.DirectionalLight('#ffffff', 2.2);
  sol.position.set(3, 5, 4);
  cena.add(sol);
  cena.add(objeto);
  objeto.updateMatrixWorld(true);
  const caixa = new THREE.Box3().setFromObject(objeto);
  if (caixa.isEmpty()) return null;
  const centro = caixa.getCenter(new THREE.Vector3());
  const raio = caixa.getBoundingSphere(new THREE.Sphere()).radius || 1;
  // enquadra o desenho inteiro, centralizado, sem cortar (papel 2:1)
  const ASP = 1.5;
  const cam = new THREE.PerspectiveCamera(30, ASP, raio / 100, raio * 100);
  const tg = Math.tan(THREE.MathUtils.degToRad(15));
  const tam = caixa.getSize(new THREE.Vector3());
  if (tam.z < 0.05 * Math.max(tam.x, tam.y)) {
    // desenho chapado (cena 2D): de frente, cabendo na altura e na largura
    const dist = Math.max(tam.y / 2 / tg, tam.x / 2 / (tg * ASP)) * 1.08 + tam.z / 2;
    cam.position.set(centro.x, centro.y, centro.z + dist);
  } else {
    // 3D: vista 3/4; a esfera que envolve o objeto cabe na altura (a menor dimensão do papel)
    const dist = (raio / Math.sin(THREE.MathUtils.degToRad(15))) * 1.05;
    cam.position.copy(centro).add(new THREE.Vector3(0.55, 0.4, 1).normalize().multiplyScalar(dist));
  }
  cam.near = raio / 100;
  cam.far = raio * 100;
  cam.updateProjectionMatrix();
  cam.lookAt(centro);
  rendEtapas.setClearColor(0x000000, 0);

  const pecas = [];
  objeto.traverse((o) => (o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.visible && pecas.push(o));
  if (!pecas.length) return null;
  // agrupa peças para caber em maxEtapas
  const passo = Math.ceil(pecas.length / maxEtapas);
  const fotos = [];
  pecas.forEach((p) => (p.visible = false));
  for (let i = 0; i < pecas.length; i += passo) {
    for (let j = i; j < Math.min(i + passo, pecas.length); j++) pecas[j].visible = true;
    rendEtapas.render(cena, cam);
    fotos.push(rendEtapas.domElement.toDataURL('image/png'));
  }
  return { fotos, pecas: pecas.length };
}
