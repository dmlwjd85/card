import { defineConfig } from 'vite';

// 배포 주소가 https://dmlwjd85.github.io/card/ 이므로 기본 경로는 /card/ 이다.
export default defineConfig({
  base: '/card/',
  build: { outDir: 'dist', emptyOutDir: true },
});
