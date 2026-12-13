import { defineConfig } from 'vitest/config';

// 배포 주소가 https://dmlwjd85.github.io/card/geosang/ 이므로 기본 경로는 /card/geosang/ 이다.
export default defineConfig({
  base: '/card/geosang/',
  server: { port: 5175 },
  preview: { port: 4175 },
  build: { outDir: 'dist', emptyOutDir: true, copyPublicDir: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 60000,
  },
});
