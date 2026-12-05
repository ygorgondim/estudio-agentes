import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { servidorDeAgentes } from './servidor/agentes.mjs';

export default defineConfig({
  plugins: [react(), servidorDeAgentes()],
  server: {
    watch: { ignored: ['**/videos/**', '**/projeto.json', '**/historico.jsonl', '**/sessao.json', '**/exportacoes/**', '**/public/midia/**'] },
  },
});
