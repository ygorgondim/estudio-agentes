// Raiz do app: escolhe entre a biblioteca de vídeos (#/) e o editor de um vídeo (#/v/<slug>).
import React, { useCallback, useEffect, useState } from 'react';
import Editor from './Editor.jsx';
import Biblioteca from './Biblioteca.jsx';
import { HUMANO, lerPref } from './util.js';

const lerRota = () => {
  const m = /^#\/v\/([^/?#]+)/.exec(window.location.hash);
  return m ? decodeURIComponent(m[1]) : null;
};
export const abrirVideo = (slug) => {
  window.location.hash = slug ? `#/v/${encodeURIComponent(slug)}` : '#/';
};

export default function App() {
  const [rota, setRota] = useState(lerRota);
  const [dados, setDados] = useState(null); // { videos, ativo, pasta, exportacao }
  const [conectado, setConectado] = useState(false);

  const carregar = useCallback(async () => {
    const r = await (await fetch('/api/videos')).json();
    setDados(r);
    return r;
  }, []);

  useEffect(() => {
    const f = () => setRota(lerRota());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  // conta ao servidor o que está aberto na tela
  useEffect(() => {
    fetch('/api/videos/tela', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ video: rota }) }).catch(() => {});
    document.title = rota ? `${dados?.videos.find((v) => v.slug === rota)?.titulo || rota} · estúdio·agentes` : 'estúdio·agentes';
  }, [rota, dados]);

  useEffect(() => {
    carregar();
    const es = new EventSource(`/api/eventos${/[?&]janela=1/.test(location.search) || matchMedia('(display-mode: standalone)').matches ? '?janela=1' : ''}`);
    es.onopen = () => {
      setConectado(true);
      carregar();
    };
    es.onerror = () => setConectado(false);
    es.onmessage = (m) => {
      const ev = JSON.parse(m.data);
      if (ev.tipo === 'videos') carregar();
      else if (ev.tipo === 'exportacao') setDados((d) => d && { ...d, exportacao: ev });
      else if (ev.tipo === 'ativo') {
        setDados((d) => d && { ...d, ativo: ev.video });
        carregar();
        // um agente criou ou abriu outro vídeo para trabalhar: a tela vai junto, para acompanhar ao vivo
        // (preferência própria; não confundir com "Seguir agentes" do editor, que só move a agulha)
        const naTela = decodeURIComponent((location.hash.match(/^#\/v\/([^/?]+)/) || [])[1] || '');
        if (ev.por !== HUMANO && ev.video && ev.video !== naTela && lerPref('abrirNovos', true)) abrirVideo(ev.video);
      }
    };
    return () => es.close();
  }, [carregar]);

  if (rota) return <Editor key={rota} video={rota} ativo={dados?.ativo} voltar={() => abrirVideo(null)} />;
  return <Biblioteca dados={dados} conectado={conectado} recarregar={carregar} abrir={abrirVideo} />;
}
