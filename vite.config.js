import { defineConfig } from 'vite';
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const host = process.env.TAURI_DEV_HOST;

const FRAMES_DIR = 'public/img/frames';
const MANIFEST = join(FRAMES_DIR, 'manifest.json');

/**
 * Scan public/img/frames/*.png and emit a manifest consumed by app.js.
 * Runs on dev-server start (regenerated each launch) and before every build,
 * so dropping a new shell PNG into the folder is enough — no code changes.
 */
function typeFrameManifest() {
  const generate = () => {
    mkdirSync(FRAMES_DIR, { recursive: true });
    const files = readdirSync(FRAMES_DIR)
      .filter(f => f.toLowerCase().endsWith('.png'))
      .sort();
    writeFileSync(MANIFEST, JSON.stringify({ frames: files }, null, 2) + '\n');
  };
  return {
    name: 'type-frame-manifest',
    buildStart() {
      generate();
    },
    configureServer(server) {
      // Regenerate when shells are added/removed while dev server runs
      server.watcher.add(FRAMES_DIR);
      server.watcher.on('add', f => { if (f.includes('img/frames') && f.endsWith('.png')) generate(); });
      server.watcher.on('unlink', f => { if (f.includes('img/frames') && f.endsWith('.png')) generate(); });
    },
  };
}

/**
 * Vite 8 + Tauri 2.
 * App logic stays as classic (non-module) scripts under public/ so globals
 * (state, languageFlags, …) keep working. Vite owns HTML/CSS + HMR and
 * copies public/ → dist/ as-is.
 */
export default defineConfig({
  clearScreen: false,
  plugins: [typeFrameManifest()],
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
