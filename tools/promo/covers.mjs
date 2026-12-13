// covers.mjs <outDir> [concepts]: render every concept at the three CrazyGames sizes.
// Build the page first (npx vite build --config tools/promo/vite.config.mjs), then serve it:
//   python3 -m http.server 8731 --bind 127.0.0.1 --directory tools/promo/dist
import { launch, sleep } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2] || 'covers';
const concepts = (process.argv[3] || 'A,B,C').split(',');
const extra = process.argv[4] ? `&${process.argv[4]}` : '';
const SIZES = [['landscape', 1920, 1080], ['portrait', 800, 1200], ['square', 800, 800]];
mkdirSync(out, { recursive: true });
const b = await launch();
try {
  for (const c of concepts) for (const [name, w, h] of SIZES) {
    const p = await b.page(w, h);
    const logs = [];
    b.listeners.add((m) => { if (m.sessionId === p.sessionId && (m.method === 'Runtime.exceptionThrown' || m.method === 'Runtime.consoleAPICalled')) logs.push(JSON.stringify(m.params).slice(0, 400)); });
    await p.goto(`http://127.0.0.1:8731/cover.html?c=${c}&w=${w}&h=${h}${extra}`);
    for (let i = 0; i < 100 && !(await p.eval('!!window.coverReady || !!window.coverError')); i++) await sleep(100);
    const err = await p.eval('window.coverError || ""');
    if (err || logs.length) console.log(c, name, err, logs.join('\n'));
    await sleep(200);
    const file = `${out}/cover-${c}-${name}.png`;
    writeFileSync(file, await p.shot());
    console.log(file);
  }
} finally { b.close(); }
