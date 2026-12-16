import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Builds the Material UI settings page from ui-src/ into ui/dist/, which the bot serves.
export default defineConfig({
  root: 'ui-src',
  plugins: [react()],
  build: { outDir: '../ui/dist', emptyOutDir: true },
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } }
});
