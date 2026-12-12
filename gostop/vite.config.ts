import { defineConfig } from 'vite';
export default defineConfig({
  base: '/bgw/gostop/',
  server: {
    fs: { allow: ['.', '../shared/resume-kit.js'] },
    proxy: { '/bgw/gostop/ws': { target: 'ws://127.0.0.1:3000', ws: true } },
  },
  build: { copyPublicDir: true },
});
