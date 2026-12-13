// contact.mjs <coversDir> <out.png> [names]: cover concepts side by side, each with its three sizes.
import { launch, sleep } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const [dir, out, namesArg] = process.argv.slice(2);
const names = (namesArg || 'A,B,C').split(',');
const LABELS = { A: 'A: The collapse', B: 'B: The crack', C: 'C: Plan vs. reality', F: 'Final (A, tweaked)' };
const abs = resolve(dir);
const font = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/fonts/KenneyFutureNarrow.ttf');
const col = (c) => `<div class="col"><h2>${LABELS[c] || c}</h2>
  <img class="l" src="file://${abs}/cover-${c}-landscape.png">
  <div class="row"><img class="p" src="file://${abs}/cover-${c}-portrait.png"><img class="s" src="file://${abs}/cover-${c}-square.png"></div>
  <div class="row small"><span>at 200 px:</span><img class="t" src="file://${abs}/cover-${c}-landscape.png"><img class="tp" src="file://${abs}/cover-${c}-portrait.png"></div></div>`;
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:D;src:url('file://${font}')}
body{margin:0;background:#d8c7a4;font-family:D;color:#1d2433}
.wrap{display:flex;gap:40px;padding:30px 40px 40px}
.col{width:960px} h2{font-size:56px;margin:0 0 16px;font-weight:normal;letter-spacing:3px}
img{display:block;box-shadow:0 3px 10px rgba(0,0,0,.3)} .l{width:960px;height:540px}
.row{display:flex;gap:20px;margin-top:20px;align-items:flex-start} .p{height:600px;width:400px} .s{height:540px;width:540px}
.small{align-items:center;font-size:30px} .t{width:200px;height:113px} .tp{width:133px;height:200px}
</style><div class="wrap">${names.map(col).join('')}</div>`;
const htmlFile = resolve(dir, 'contact.html');
writeFileSync(htmlFile, html);
const b = await launch();
try {
  const p = await b.page(80 + names.length * 960 + (names.length - 1) * 40, 1560);
  await p.goto('file://' + htmlFile);
  await p.eval('document.fonts.ready.then(()=>1)');
  await sleep(500);
  writeFileSync(out, await p.shot());
} finally { b.close(); }
