import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base so built assets work seamlessly on GitHub Pages under any repo or fork path
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
