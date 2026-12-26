import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages serves the app from /industrial-ball-mill-3d/.
// The relative base works there, on any other sub-path and with "npm run preview".
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 1300,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/three/')) return 'three';
          if (id.includes('@react-three')) return 'r3f';
          if (/recharts|d3-|victory/.test(id)) return 'charts';
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
