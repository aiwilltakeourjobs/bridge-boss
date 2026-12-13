// Physics determinism, the build rules, and every level's reference solution.
//   npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWorld, stepWorld, runTest, parseBridge, bridgeToText, fingerprint } from '../src/sim/sim.js';
import { BridgeModel } from '../src/model/bridge.js';
import { LEVELS } from '../src/levels/levels.js';
import { bridgeCost } from '../src/levels/define.js';
import { MATERIALS } from '../src/sim/materials.js';
import { sanitize, migrate, fresh } from '../src/save-schema.js';

const shuffle = (arr, seed) => {
  const a = arr.slice();
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const flip = (m) => ({ x1: m.x2, y1: m.y2, x2: m.x1, y2: m.y1, m: m.m });

function trace(level, bridge, ticks) {
  const W = createWorld(level, bridge);
  const out = [];
  for (let i = 0; i < ticks; i++) {
    stepWorld(W);
    if (i % 60 === 59) out.push(fingerprint(W));
  }
  return { out, W };
}

test('the same bridge gives the same run, to the bit', () => {
  for (const L of LEVELS) {
    const b = parseBridge(L.ref);
    const a = trace(L, b, 600).out;
    const c = trace(L, b, 600).out;
    assert.deepEqual(a, c, `level ${L.n} differs between two runs`);
  }
});

test('build order and member direction never change the result', () => {
  for (const L of LEVELS) {
    const b = parseBridge(L.ref);
    const ref = trace(L, b, 600).out;
    for (const seed of [1, 7, 99]) {
      const mixed = { members: shuffle(b.members, seed).map((m, i) => (i % 2 ? flip(m) : m)), balloons: shuffle(b.balloons, seed) };
      assert.deepEqual(trace(L, mixed, 600).out, ref, `level ${L.n}: order ${seed} changed the run`);
    }
  }
});

test('the step uses no trig, randomness or clock (cross-browser determinism)', () => {
  const src = fs.readFileSync(new URL('../src/sim/sim.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  for (const bad of ['Math.sin', 'Math.cos', 'Math.tan', 'Math.atan', 'Math.exp', 'Math.log', 'Math.pow', 'Math.random', 'Date.', 'performance.']) {
    assert.ok(!src.includes(bad), `sim.js uses ${bad}`);
  }
});

test('every level has a reference bridge that passes and earns 3 stars', () => {
  for (const L of LEVELS) {
    assert.ok(L.ref, `level ${L.n} has no reference bridge`);
    const model = new BridgeModel(L, L.ref);
    const b = parseBridge(L.ref);
    assert.equal(model.members.length, b.members.length, `level ${L.n}: the reference breaks the build rules`);
    assert.equal(model.balloons.length, b.balloons.length, `level ${L.n}: a reference balloon breaks the rules`);
    const cost = bridgeCost(L.ref);
    assert.equal(cost, model.cost());
    assert.ok(cost <= L.stars[0], `level ${L.n}: reference costs $${cost}, 3 stars at $${L.stars[0]}`);
    assert.ok(L.stars[0] <= L.stars[1] && L.stars[1] <= L.budget, `level ${L.n}: star marks out of order`);
    const r = runTest(L, b);
    assert.equal(r.result, 'win', `level ${L.n} (${L.name}): reference ${r.result} (${r.reason}) at ${r.time.toFixed(1)} s`);
    assert.equal(r.breaks, 0, `level ${L.n}: reference passes but something snapped`);
    // fair, not hair-trigger: the reference has some margin everywhere
    assert.ok(r.peak <= 0.9, `level ${L.n}: reference peaks at ${r.peak.toFixed(2)} of a member's limit`);
    assert.equal(L.hint, L.ref, `level ${L.n}: the hint must show the 3-star reference`);
  }
});

test('an empty bridge always fails (no level is free)', () => {
  for (const L of LEVELS) {
    const r = runTest(L, { members: [], balloons: [] }, { maxSeconds: 25 });
    assert.equal(r.result, 'fail', `level ${L.n} can be passed with nothing`);
  }
});

test('there are 40 levels, in five places of eight', () => {
  assert.equal(LEVELS.length, 40);
  for (let p = 0; p < 5; p++) assert.equal(LEVELS.filter((l) => l.place === p).length, 8);
});

test('levels only use known materials and stay buildable', () => {
  for (const L of LEVELS) {
    for (const m of L.materials) assert.ok(MATERIALS[m] || m === 'balloon', `level ${L.n}: unknown material ${m}`);
    assert.ok(L.materials.length <= 6, `level ${L.n}: too many tools for a phone toolbar`);
  }
});

test('build rules: reach, ground, start joint, undo/redo', () => {
  const L = LEVELS[0];
  const m = new BridgeModel(L, '');
  assert.equal(m.add(0, 0, 3, 0, 'road').why, 'long');
  assert.equal(m.add(1, 2, 2, 2, 'road').why, 'start');
  assert.equal(m.add(0, 0, -1, -1, 'road').why, 'ground');
  assert.ok(m.add(0, 0, 2, 0, 'road').ok);
  assert.ok(m.add(2, 0, 4, 0, 'road').ok);
  assert.equal(m.cost(), 400);
  assert.ok(m.undo());
  assert.equal(m.members.length, 1);
  assert.ok(m.redo());
  assert.equal(m.members.length, 2);
  assert.equal(bridgeToText(parseBridge(m.text())), m.text());
  // snapping: a drag past the reach ends at the furthest allowed grid point
  assert.deepEqual(m.snapEnd(0, 0, 3.4, 0.1, 'road'), { x: 2, y: 0 });
});

test('long drags: a run of equal members along the line, one undo step', () => {
  const L = LEVELS[1]; // Hang On: a 6 m gap
  const m = new BridgeModel(L, '');
  // 6 m of plank: three 2 m pieces; a 2:1 slope stays a straight slope
  assert.deepEqual(m.path(0, 0, 6, 0, 'road').map((p) => p.x), [0, 2, 4, 6]);
  assert.deepEqual(m.path(0, 0, 4, 2, 'road'), [{ x: 0, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 2 }]);
  // no equal split on the grid (3 x 1 m is too steep a split: 3,1 has no common divisor)
  assert.equal(m.path(0, 0, 3, 1, 'road'), null);
  // a run through the ground is refused
  assert.equal(m.path(0, 0, -4, -2, 'road'), null);
  assert.ok(m.addPath(m.path(0, 0, 6, 0, 'road'), 'road').ok);
  assert.equal(m.members.length, 3);
  assert.ok(m.undo());
  assert.equal(m.members.length, 0);
});

test('no stacked members: a member along part of another is refused', () => {
  const m = new BridgeModel(LEVELS[1], '');
  assert.ok(m.add(0, 0, 2, 0, 'road').ok);
  assert.equal(m.add(0, 0, 1, 0, 'rope').why, 'overlap');
  assert.ok(m.add(2, 0, 4, 0, 'road').ok);
  assert.equal(m.add(0, 0, 4, 0, 'rope').why, 'overlap'); // along both planks
  assert.equal(m.add(2, 0, 0, 0, 'road').why, 'same');
  assert.equal(m.add(2, 0, 0, 0, 'rope').why, 'overlap'); // a rope never replaces road
  // a run of planks over planks with other joints is refused, not stacked
  const d = new BridgeModel(LEVELS[1], 'road 0,0 1,0; road 1,0 2,0; road 2,0 3,0; road 3,0 4,0; road 4,0 5,0; road 5,0 6,0');
  const run = d.path(0, 0, 6, 0, 'road'); // only the existing 1 m joints fit, so nothing new
  assert.equal(run.length, 7);
  assert.equal(d.addPath(run, 'road').why, 'same');
  assert.equal(d.members.length, 6);
  const t = new BridgeModel(LEVELS[10], 'road 0,0 2,0; beam 0,0 1,1');
  assert.ok(t.add(0, 0, 1, 1, 'steel').ok); // a strut swaps for a strut
  assert.equal(new BridgeModel(LEVELS[3], '').path(0, 0, 4, 0, 'beam'), null); // no runs of beams
});

test('saves: junk in, valid save out', () => {
  assert.deepEqual(migrate(null), fresh());
  assert.deepEqual(migrate('not json'), fresh());
  const s = sanitize({ stars: [3, 9, -1, 'x'], best: [400, 'a'], bridges: { 1: 'road 0,0 2,0', 99: 'x', foo: 1 }, next: 500, settings: { sfx: false, music: 0 } });
  assert.deepEqual(s.stars, [3, 3, 0, 0]);
  assert.deepEqual(s.best, [400, 0]);
  assert.deepEqual(Object.keys(s.bridges), ['1']);
  assert.equal(s.settings.sfx, false);
  assert.equal(s.settings.music, 0);
});

test('performance: a typical test runs well under real time', () => {
  const L = LEVELS[LEVELS.length - 1];
  const t0 = performance.now();
  const r = runTest(L, parseBridge(L.ref));
  const ms = performance.now() - t0;
  const perTick = ms / r.ticks;
  // a phone is maybe 5-8x slower than this machine; a tick must fit in a 16 ms frame with lots of room
  assert.ok(perTick < 0.5, `${perTick.toFixed(3)} ms per tick`);
});
