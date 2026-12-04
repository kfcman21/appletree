import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  cacheDir: 'vite_cache',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          xlsx: ['xlsx']
        }
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true
      }
    }
  }
});
