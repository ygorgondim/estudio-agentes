// Carrega fontes do Google Fonts (ou de um kit) sob demanda e segura o render do Remotion
// até a fonte estar pronta, para a exportação não sair com a fonte errada.
import { useEffect, useState } from 'react';
import { continueRender, delayRender } from 'remotion';

const DO_SISTEMA = new Set(['inter', 'segoe ui', 'system-ui', 'arial', 'helvetica', 'georgia', 'times new roman', 'courier new', 'sans-serif', 'serif', 'monospace', 'impact']);
const carregando = new Map(); // familia -> Promise
const locais = new Map(); // familia -> url (fontes de kits)

export const FONTES_SUGERIDAS = ['Inter', 'Montserrat', 'Barlow Condensed', 'Anton', 'Bebas Neue', 'Oswald', 'Poppins', 'Archivo Black', 'Bangers', 'Permanent Marker', 'Playfair Display', 'JetBrains Mono'];

export function registrarFonteLocal(familia, url) {
  locais.set(familia, url);
}

function carregar(familia) {
  if (carregando.has(familia)) return carregando.get(familia);
  const p = (async () => {
    if (typeof document === 'undefined') return;
    const local = locais.get(familia);
    if (local) {
      const f = new FontFace(familia, `url(${local})`);
      await f.load();
      document.fonts.add(f);
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(familia).replace(/%20/g, '+')}:wght@400;500;600;700;800;900&display=block`;
    await new Promise((ok) => {
      link.onload = ok;
      link.onerror = ok;
      document.head.appendChild(link);
    });
    await Promise.all([400, 700, 800, 900].map((w) => document.fonts.load(`${w} 40px "${familia}"`).catch(() => {})));
  })();
  // sem internet: não trava o vídeo, usa a fonte reserva
  const comLimite = Promise.race([p, new Promise((ok) => setTimeout(ok, 8000))]).catch(() => {});
  carregando.set(familia, comLimite);
  return comLimite;
}

export function familiaCss(fonte) {
  if (!fonte) return null;
  return `'${fonte}', 'Inter', 'Segoe UI', system-ui, sans-serif`;
}

// Usa dentro de componentes da composição: usarFonte('Montserrat')
export function usarFonte(fonte) {
  const precisa = !!fonte && !DO_SISTEMA.has(String(fonte).toLowerCase());
  const [h] = useState(() => (precisa && !carregando.has(fonte) ? delayRender(`fonte ${fonte}`, { timeoutInMilliseconds: 20000 }) : null));
  useEffect(() => {
    if (!precisa) return;
    carregar(fonte).then(() => h != null && continueRender(h));
  }, [fonte]);
  return familiaCss(fonte);
}
