import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three',
              test: /node_modules[\\/]three/,
            },
            {
              name: 'gsap',
              test: /node_modules[\\/](gsap|@gsap)/,
            },
            {
              name: 'framer-motion',
              test: /node_modules[\\/]framer-motion/,
            },
            {
              name: 'originkit',
              test: /src[\\/]components[\\/]originkit/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    globals: false,
    clearMocks: true,
    restoreMocks: true,
  },
});
