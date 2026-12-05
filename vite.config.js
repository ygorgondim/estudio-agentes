import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { servidorDeAgentes } from './servidor/agentes.mjs';
import { PASTA_KITS } from './servidor/kits.mjs';

export default defineConfig({
  plugins: [react(), servidorDeAgentes()],
  server: {
    // a pasta de kits pode ficar fora do estúdio (ex.: no OneDrive), veja "pastaKits" no README
    fs: { allow: ['.', PASTA_KITS] },
    watch: { ignored: ['**/videos/**', '**/projeto.json', '**/historico.jsonl', '**/sessao.json', '**/exportacoes/**', '**/public/midia/**'] },
  },
});
