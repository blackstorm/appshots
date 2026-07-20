import { defineConfig } from 'vite';

const host = process.env.TAURI_DEV_HOST;

/**
 * Vite 8 + Tauri 2.
 * App logic stays as classic (non-module) scripts under public/ so globals
 * (state, languageFlags, …) keep working. Vite owns HTML/CSS + HMR and
 * copies public/ → dist/ as-is.
 */
export default defineConfig({
  clearScreen: false,
  // Tauri expects a fixed port; fail if taken instead of silently switching.
  server: {
    port: 5173,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 5174,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Tauri uses Chromium/WebKit — no need for legacy transpilation.
    target: 'esnext',
    minify: false,
    sourcemap: true,
  },
});
