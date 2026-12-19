import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
  },
  test: {
    root: '.',
    include: ['engine/tests/**/*.test.ts', 'server/tests/**/*.test.ts', 'client/tests/**/*.test.ts'],
  },
} as never);
