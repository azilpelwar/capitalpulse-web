import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  envPrefix: 'REACT_APP_',
  build: {
    // `build/` is what gets deployed. The pre-push hook builds somewhere else,
    // so a push can never replace a build that is waiting to be uploaded.
    outDir: process.env.BUILD_OUT_DIR || 'build',
    emptyOutDir: true,
  },
  server: {
    port: 3000,
    strictPort: true,
  },
  preview: {
    port: 3000,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Creating jsdom costs more than most test files, so only component tests
    // (.tsx) get it. A .ts test that needs the DOM starts with the comment
    // `// @vitest-environment jsdom`.
    projects: [
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.{test,spec}.{tsx,jsx}'],
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.{test,spec}.{ts,js}'],
        },
      },
    ],
  },
});

