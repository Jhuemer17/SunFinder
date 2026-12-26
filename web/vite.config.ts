import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { mockApi } from './dev/mockApiPlugin.ts';
import { serviceWorker } from './dev/serviceWorkerPlugin.ts';

export default defineConfig(({ mode }) => ({
  define: {
    __BUILD__: JSON.stringify(new Date().toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' })),
  },
  plugins: [react(), serviceWorker(), ...(mode === 'mock' ? [mockApi()] : [])],
  build: {
    outDir: '../src/SunFinder.Api/wwwroot',
    emptyOutDir: true,
    target: 'es2022',
    // Die CSP erlaubt keine data:-Adressen
    assetsInlineLimit: 0,
  },
  server: {
    // Impressum und Datenschutz liegen in ../docs
    fs: { allow: ['.', '../docs'] },
    proxy: mode === 'mock' ? undefined : { '/api': 'http://localhost:5000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.test.{ts,tsx}', 'dev/**/*.test.ts'],
    restoreMocks: true,
  },
}));
