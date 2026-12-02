import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  server: { host: true },
  build: { target: 'es2020', chunkSizeWarningLimit: 1500, rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
} as any);
