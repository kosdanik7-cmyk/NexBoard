import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  logLevel: 'info',
  plugins: [
    react(),
  ],
  build: {
    // Terser costs a little more at build time but removes materially more
    // code than the default transform. That trade keeps the complete canvas
    // toolset below the production mobile-download budgets.
    minify: 'terser',
    terserOptions: {
      compress: { passes: 2, pure_getters: true },
      format: { comments: false },
    },
    // Recharts is a deliberately lazy feature chunk supporting the complete
    // graph catalogue. The measured budget is tracked in reports/bundle-size.
    chunkSizeWarningLimit: 550,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules[\\/]react(?:-dom|-router|-router-dom)?[\\/]/.test(id) || /node_modules[\\/]scheduler[\\/]/.test(id)) return 'vendor-react';
          return undefined;
        },
        // Stable entry names let an older cached HTML shell recover during a
        // release. Lazy chunks remain content-hashed for long-lived caching.
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: (assetInfo) => assetInfo.names?.some((name) => name.endsWith('.css'))
          ? 'assets/app.css'
          : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
