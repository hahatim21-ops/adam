import { defineConfig } from 'vite';

// base './' so the built site works from any folder (GitHub Pages project sites, Netlify Drop, …)
export default defineConfig({
  base: './',
  server: { port: 5173, host: '127.0.0.1' },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
});
