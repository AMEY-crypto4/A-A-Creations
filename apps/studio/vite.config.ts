import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: `npm run dev -w @aa/studio` starts the API on 127.0.0.1:4310; run `npx vite` in apps/studio for the UI
// on 127.0.0.1:5173 (it proxies /api to the API). Build output goes to apps/studio/dist, served by the API.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:4310', changeOrigin: true },
      // Site generator previews are served by the API server too.
      '/preview': { target: 'http://127.0.0.1:4310', changeOrigin: true }
    }
  },
  preview: { host: '127.0.0.1', port: 5174, strictPort: true },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    // Never inline fonts or images as data: URLs (keeps the CSP font-src 'self' strict).
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900
  }
});
