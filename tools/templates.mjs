#!/usr/bin/env node
// The "one template" check (tester round 1): would a player who learned one truss shape win
// every level with it? For each level this tries generic templates the player can copy
// without thinking: a straight deck between the two cliff edges with a Warren truss above
// (1 m or 2 m deep) or below (1 m), in beam or steel, then prunes the cheapest passing one
// and compares it with the level's 3-star mark.
//
//   node tools/templates.mjs [from-to] [--prune]
//
// A level is "template-proof" when no template wins, or the best pruned template costs more
// than the 3-star mark (so it earns 2 stars at best, and 3 stars need a different idea).
import { LEVELS } from '../src/levels/levels.js';
import { runTest, parseBridge, bridgeToText } from '../src/sim/sim.js';
import { BridgeModel } from '../src/model/bridge.js';
import { prune, templates } from './lib.mjs';

const args = process.argv.slice(2);
const range = (args.find((a) => /^\d+(-\d+)?$/.test(a)) || '1-40').split('-').map(Number);
const PRUNE = args.includes('--prune');

const valid = (L, text) => {
  const model = new BridgeModel(L, text);
  return model.members.length === parseBridge(text).members.length ? model : null;
};

console.log('#   Name             3*      best template          cost    pruned   verdict');
for (let n = range[0]; n <= (range[1] || range[0]); n++) {
  const L = LEVELS[n - 1];
  let best = null;
  for (const t of templates(L)) {
    const model = valid(L, t.text);
    if (!model) continue;
    const r = runTest(L, parseBridge(t.text));
    if (r.result !== 'win' || r.breaks) continue;
    const c = model.cost();
    if (!best || c < best.cost) best = { ...t, cost: c };
  }
  let pruned = '';
  let verdict = best ? (best.cost <= L.stars[0] ? 'TEMPLATE = 3*' : 'template wins') : 'template-proof';
  if (best && PRUNE) {
    const p = prune(L, best.text) || { cost: best.cost };
    pruned = `$${p.cost}`;
    if (p.cost <= L.stars[0]) verdict = 'TEMPLATE = 3*';
    else verdict = p.cost <= L.stars[1] ? 'template 2*' : 'template 1*';
  }
  console.log(`${String(n).padEnd(4)}${L.name.padEnd(17)}$${String(L.stars[0]).padEnd(7)}${(best ? best.name : '-').padEnd(23)}${(best ? '$' + best.cost : '').padEnd(8)}${pruned.padEnd(9)}${verdict}`);
}
