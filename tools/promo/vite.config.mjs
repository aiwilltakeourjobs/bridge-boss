// Builds the cover page (cover.html + cover.js, which import the game's own drawing code)
// into tools/promo/dist, a static folder: npx vite build --config tools/promo/vite.config.mjs
import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: HERE,
  base: './',
  publicDir: false,
  logLevel: 'warn',
  resolve: { alias: [{ find: /^@cg$/, replacement: path.join(HERE, '../../src/cg.js') }] },
  build: { outDir: path.join(HERE, 'dist'), emptyOutDir: true, rollupOptions: { input: path.join(HERE, 'cover.html') } },
});
