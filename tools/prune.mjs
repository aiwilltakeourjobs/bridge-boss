#!/usr/bin/env node
// Find a cheaper reference bridge: start from a level's ref (or a bridge given as text), then
// greedily drop members and balloons, or swap a member for a cheaper material, as long as the
// test still passes with nothing breaking and every member under MAX_STRESS of its limit.
//
//   node tools/prune.mjs <level> ["bridge text"]
//
// Prints the cheapest bridge found and its cost. Used to set honest 3-star marks: if this
// tool can find it, a player can too.
import { LEVELS } from '../src/levels/levels.js';
import { runTest, parseBridge, bridgeToText } from '../src/sim/sim.js';
import { BridgeModel } from '../src/model/bridge.js';

const MAX_STRESS = 0.88;
const CHEAPER = { steel: ['beam'], deck: ['road'], cable: ['rope'], beam: [], road: [], rope: [], spring: ['beam'] };

const n = +process.argv[2];
const L = LEVELS[n - 1];
if (!L) { console.error('usage: node tools/prune.mjs <level> ["bridge text"]'); process.exit(1); }
const start = process.argv[3] || L.ref;

const cost = (b) => new BridgeModel(L, bridgeToText(b)).cost();
function ok(b) {
  const model = new BridgeModel(L, bridgeToText(b));
  if (model.members.length !== b.members.length || model.balloons.length !== b.balloons.length) return false;
  const r = runTest(L, b);
  return r.result === 'win' && r.breaks === 0 && r.peak <= MAX_STRESS;
}

let best = parseBridge(start);
if (!ok(best)) {
  const r = runTest(L, best);
  console.error(`the starting bridge does not pass cleanly: ${r.result}/${r.reason}, breaks ${r.breaks}, peak ${r.peak.toFixed(2)}`);
  process.exit(2);
}
let bestCost = cost(best);
console.error(`start $${bestCost}`);
for (let improved = true; improved;) {
  improved = false;
  // try the most expensive changes first
  const moves = [];
  best.members.forEach((m, i) => {
    moves.push({ kind: 'drop', i });
    for (const c of CHEAPER[m.m] || []) if (L.materials.includes(c)) moves.push({ kind: 'swap', i, to: c });
  });
  best.balloons.forEach((_, i) => moves.push({ kind: 'pop', i }));
  const tried = moves.map((mv) => {
    const b = { members: best.members.map((m) => ({ ...m })), balloons: best.balloons.map((p) => p.slice()) };
    if (mv.kind === 'drop') b.members.splice(mv.i, 1);
    else if (mv.kind === 'swap') b.members[mv.i].m = mv.to;
    else b.balloons.splice(mv.i, 1);
    return { b, c: cost(b) };
  }).sort((p, q) => p.c - q.c);
  for (const t of tried) {
    if (t.c >= bestCost) break;
    if (ok(t.b)) {
      best = t.b;
      bestCost = t.c;
      improved = true;
      console.error(`  $${bestCost}`);
      break;
    }
  }
}
const r = runTest(L, best);
console.log(`level ${n} ${L.name}: $${bestCost} (peak ${r.peak.toFixed(2)}, ${r.time.toFixed(1)} s)`);
console.log(bridgeToText(best));
