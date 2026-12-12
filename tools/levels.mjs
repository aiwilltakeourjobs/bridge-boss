#!/usr/bin/env node
// Level table: reference cost, star marks, budget, materials, vehicles, and how the reference run goes.
//   node tools/levels.mjs
import { LEVELS, PLACES } from '../src/levels/levels.js';
import { runTest, parseBridge } from '../src/sim/sim.js';
import { BridgeModel } from '../src/model/bridge.js';

const rows = [['#', 'Name', 'Place', 'Ref $', '3★', '2★', 'Budget', 'Result', 'Time', 'Peak', 'Materials', 'Vehicles']];
const [lo, hi] = (process.argv[2] || `1-${LEVELS.length}`).split('-').map(Number);
for (const L of LEVELS.filter((l) => l.n >= lo && l.n <= (hi || lo))) {
  const b = parseBridge(L.ref);
  const model = new BridgeModel(L, L.ref);
  if (model.members.length !== b.members.length) {
    const ok = new Set(model.members.map((m) => `${m.m} ${m.x1},${m.y1} ${m.x2},${m.y2}`));
    console.log(`level ${L.n}: invalid members:`, b.members.filter((m) => !ok.has(`${m.m} ${m.x1},${m.y1} ${m.x2},${m.y2}`)).map((m) => `${m.m} ${m.x1},${m.y1} ${m.x2},${m.y2} (${model.check(m.x1, m.y1, m.x2, m.y2, m.m, true).why})`).join(', '));
  }
  const r = runTest(L, b);
  rows.push([L.n, L.name, PLACES[L.place], L.refCost, L.stars[0], L.stars[1], L.budget, r.result + (r.result === 'win' ? (r.breaks ? `!${r.breaks}brk` : '') : `/${r.reason}`), r.time.toFixed(1), r.peak.toFixed(2), L.materials.join(' '), L.vehicles.join(' ')]);
}
const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
for (const r of rows) console.log(r.map((c, i) => String(c).padEnd(w[i])).join('  '));
