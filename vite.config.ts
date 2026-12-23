import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Tests get the same time zone and language on every machine, or a push that
// passes in one country fails in another. To try another time zone:
// `TZ=Asia/Kolkata npm test`. Test workers read both when they start.
if (process.env.VITEST) {
  process.env.TZ ||= 'UTC';
  process.env.LC_ALL = 'en_US.UTF-8';
}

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

