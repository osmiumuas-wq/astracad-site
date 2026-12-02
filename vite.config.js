import { defineConfig } from 'vite';

// BASE is set by the Pages workflow (project site lives under /<repo>/).
export default defineConfig({
  base: process.env.BASE || '/',
  build: { chunkSizeWarningLimit: 1200 },
});
