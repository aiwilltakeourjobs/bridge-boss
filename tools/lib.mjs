// Shared by the level tools: pruning a bridge to its cheapest clean version, and the generic
// "template" bridges a player might copy from level to level.
import { runTest, parseBridge, bridgeToText } from '../src/sim/sim.js';
import { BridgeModel } from '../src/model/bridge.js';

export const MAX_STRESS = 0.88;
const CHEAPER = { steel: ['beam'], deck: ['road'], cable: ['rope'], beam: [], road: [], rope: [], spring: ['beam'] };

export const costOf = (L, b) => new BridgeModel(L, typeof b === 'string' ? b : bridgeToText(b)).cost();

/** Valid to build, wins, nothing breaks, every member under MAX_STRESS. */
export function clean(L, b) {
  if (typeof b === 'string') b = parseBridge(b);
  const model = new BridgeModel(L, bridgeToText(b));
  if (model.members.length !== b.members.length || model.balloons.length !== b.balloons.length) return false;
  // buildable in the game: no member along part of another
  const all = model.members;
  for (let i = 0; i < all.length; i++) {
    model.members = all.filter((_, j) => j !== i);
    const overlap = model.overlaps(all[i].x1, all[i].y1, all[i].x2, all[i].y2, all[i].m);
    model.members = all;
    if (overlap) return false;
  }
  const r = runTest(L, b);
  return r.result === 'win' && r.breaks === 0 && r.peak <= MAX_STRESS;
}

/** Greedy: drop members/balloons or swap to a cheaper material while the bridge stays clean. */
export function prune(L, text, log = () => {}) {
  let best = parseBridge(text);
  if (!clean(L, best)) return null;
  let bestCost = costOf(L, best);
  for (let improved = true; improved;) {
    improved = false;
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
      return { b, c: costOf(L, b) };
    }).sort((p, q) => p.c - q.c);
    for (const t of tried) {
      if (t.c >= bestCost) break;
      if (clean(L, t.b)) { best = t.b; bestCost = t.c; improved = true; log(bestCost); break; }
    }
  }
  return { text: bridgeToText(best), cost: bestCost, peak: runTest(L, best).peak };
}

/**
 * Copy-paste templates: a straight deck between the cliff edges with a Warren truss above
 * (1 or 2 m deep) or below (1 m), in beam or steel. Only for level banks of equal height.
 */
export function templates(L) {
  const lEdge = L.terrain.left[L.terrain.left.length - 2], rEdge = L.terrain.right[1];
  if (lEdge[1] !== rEdge[1]) return [];
  const y = lEdge[1], x0 = lEdge[0], x1 = rEdge[0];
  if ((x1 - x0) % 2) return [];
  const road = L.vehicles.includes('truck') && L.materials.includes('deck') ? 'deck' : 'road';
  const out = [];
  for (const m of ['beam', 'steel']) {
    if (!L.materials.includes(m)) continue;
    for (const h of [1, 2, -1]) {
      const parts = [];
      for (let x = x0; x < x1; x += 2) {
        parts.push(`${road} ${x},${y} ${x + 2},${y}`);
        parts.push(`${m} ${x},${y} ${x + 1},${y + h}`, `${m} ${x + 1},${y + h} ${x + 2},${y}`);
        if (x + 3 < x1) parts.push(`${m} ${x + 1},${y + h} ${x + 3},${y + h}`);
      }
      out.push({ name: `${m} h${h}`, text: parts.join('; ') });
    }
  }
  return out;
}
