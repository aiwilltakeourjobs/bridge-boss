#!/usr/bin/env node
// Level table: reference cost, star marks, budget, materials, vehicles, and how the reference run goes.
//   node tools/levels.mjs
import { LEVELS, PLACES } from '../src/levels/levels.js';
import { runTest, parseBridge } from '../src/sim/sim.js';

const rows = [['#', 'Name', 'Place', 'Ref $', '3★', '2★', 'Budget', 'Result', 'Time', 'Peak', 'Materials', 'Vehicles']];
for (const L of LEVELS) {
  const r = runTest(L, parseBridge(L.ref));
  rows.push([L.n, L.name, PLACES[L.place], L.refCost, L.stars[0], L.stars[1], L.budget, r.result + (r.result === 'win' ? '' : `/${r.reason}`), r.time.toFixed(1), r.peak.toFixed(2), L.materials.join(' '), L.vehicles.join(' ')]);
}
const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
for (const r of rows) console.log(r.map((c, i) => String(c).padEnd(w[i])).join('  '));
