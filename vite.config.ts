import { resolve } from 'node:path';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { PreRenderedChunk } from 'rollup';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: 'public',
  build: {
    emptyOutDir: true,
    minify: false,
    outDir: 'dist',
    target: 'chrome120',
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/service-worker.ts'),
        blocked: resolve(__dirname, 'blocked.html'),
        'content-script': resolve(__dirname, 'src/content/main.ts'),
        options: resolve(__dirname, 'options.html'),
        popup: resolve(__dirname, 'popup.html')
      },
      output: {
        entryFileNames: (chunkInfo: PreRenderedChunk) => {
          if (chunkInfo.name === 'background') {
            return 'background/service-worker.js';
          }

          if (chunkInfo.name === 'content-script') {
            return 'content-script.js';
          }

          return 'assets/[name]-[hash].js';
        },
        assetFileNames: 'assets/[name]-[hash][extname]',
        chunkFileNames: 'assets/[name]-[hash].js'
      }
    }
  }
});
