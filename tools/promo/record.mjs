// record.mjs: capture the preview-video clips from the real build with Chrome's screencast.
// Build and serve dist/ first (npm run build; python3 -m http.server 8732 --bind 127.0.0.1
// --directory dist), then: node tools/promo/record.mjs <outDir> <cssW> <cssH> <dsf>
// Each clip loads a bridge into a level through the save and window.cgDebug (present off
// CrazyGames), presses Go and screencasts the load test in real time: no speed-up, sound
// muted (?muteAudio=true and Chrome --mute-audio). cut.mjs turns the clips into the video.
import { launch, sleep } from './cdp.mjs';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { REFS } from '../../src/levels/refs.js';
const [out, cw, ch, dsf] = process.argv.slice(2);
const W = +cw, H = +ch, S = +dsf;
const URL = process.env.GAME_URL || 'http://127.0.0.1:8732/?muteAudio=true';

// [clip, level, bridge, seconds of test to record]
const CLIPS = [
  ['1-cross', 19, REFS[19], 8], // Iron Truss: the truck crosses, APPROVED
  ['2-collapse', 19, REFS[19].replace(/steel/g, 'beam'), 6], // the same truss in beams: it gives way
  ['3-big', 40, REFS[40], 19], // The Big One: five vehicles over the last bridge
];

function recorder(b, p) {
  let dir = null, frames = [], t0 = 0;
  b.listeners.add((m) => {
    if (m.method !== 'Page.screencastFrame' || m.sessionId !== p.sessionId) return;
    p.s('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {});
    if (!dir) return;
    const file = `${dir}/f${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(file, Buffer.from(m.params.data, 'base64'));
    frames.push({ file, t: m.params.metadata.timestamp });
  });
  return {
    async start(name) {
      dir = `${out}/${name}`;
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      frames = [];
      t0 = Date.now() / 1000;
      await p.s('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: Math.round(W * S), maxHeight: Math.round(H * S), everyNthFrame: 1 });
    },
    async stop() {
      const tEnd = Date.now() / 1000;
      await p.s('Page.stopScreencast');
      writeFileSync(`${dir}/frames.json`, JSON.stringify({ t0, tEnd, frames }));
      console.log(dir, frames.length, 'frames', (tEnd - t0).toFixed(2) + 's');
      dir = null;
    },
  };
}

const b = await launch();
try {
  const p = await b.page(W, H);
  await p.s('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: S, mobile: false });
  const errors = [];
  b.listeners.add((m) => {
    if (m.sessionId !== p.sessionId) return;
    if (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')) errors.push(JSON.stringify(m.params).slice(0, 300));
  });
  const rec = recorder(b, p);
  for (const [name, level, bridge, secs] of CLIPS) {
    // a fresh page per clip
    await p.goto(URL);
    for (let i = 0; i < 150 && !(await p.eval('!!window.cgDebug')); i++) await sleep(100);
    await sleep(600);
    // a returning player's save: earlier sheets done, this bridge on the board
    await p.eval(`(() => { const s = cgDebug.save(); for (let i = 0; i < 40; i++) s.best[i] = s.best[i] || 3; s.bridges[${level}] = ${JSON.stringify(bridge)}; cgDebug.go('Game', { level: ${level} }); return 1; })()`);
    await sleep(2600); // the sheet settles and the stress preview runs
    await rec.start(name);
    await sleep(250);
    await p.eval('cgDebug.app.scene.go(); 1');
    await sleep(secs * 1000);
    await rec.stop();
    console.log('  still on the game page:', await p.eval('!!window.cgDebug'));
  }
  console.log('console errors:', errors.length ? errors.join('\n') : 'none');
} finally { b.close(); }
