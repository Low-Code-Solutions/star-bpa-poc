/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local work (BPA-43 Q11): the Vite dev server proxies /api to bpa-app, so the session and XSRF-TOKEN cookies stay same-origin.
// Path aliases (BPA-47, ADR 0017): @/ is src/, @tests/ is tests/; tsconfig.json carries the same two.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@tests': fileURLToPath(new URL('./tests', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8081',
      // BPA-127 (decision of Ahsan, 30 Nov 2026): the dashboard figures with no endpoint yet come from WireMock (compose port 8089), demo only.
      '/mock': { target: 'http://localhost:8089', rewrite: (path) => path.replace(/^\/mock/, '') },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    env: { VITE_DASHBOARD_MOCK: 'true' }, // BPA-127: the dashboard tests read the WireMock figures through a fetch stub
  },
});
