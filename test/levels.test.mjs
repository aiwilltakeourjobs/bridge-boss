// Level design guards from tester round 1: one copied truss must not earn 3 stars everywhere,
// and the steel tutorial must need steel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels/levels.js';
import { runTest, parseBridge } from '../src/sim/sim.js';
import { BridgeModel } from '../src/model/bridge.js';
import { templates } from '../tools/lib.mjs';

// the beam tutorial (4) teaches exactly this truss; 17 introduces the steel deck
const TEACHES_THE_TRUSS = new Set([4, 17]);

test('a copied beam truss earns 3 stars only where it is the lesson', () => {
  const threeStar = [];
  for (const L of LEVELS) {
    for (const t of templates(L).filter((t) => t.name.startsWith('beam'))) {
      const model = new BridgeModel(L, t.text);
      if (model.members.length !== parseBridge(t.text).members.length) continue;
      const r = runTest(L, parseBridge(t.text));
      if (r.result === 'win' && !r.breaks && model.cost() <= L.stars[0] && !TEACHES_THE_TRUSS.has(L.n)) threeStar.push(`${L.n} ${t.name} $${model.cost()}`);
    }
  }
  assert.deepEqual(threeStar, []);
});

test('the steel tutorial needs steel: no beam-only template passes level 11', () => {
  const L = LEVELS[10];
  assert.equal(L.intro?.key, 'steel');
  for (const t of templates(L).filter((t) => t.name.startsWith('beam'))) {
    const model = new BridgeModel(L, t.text);
    if (model.members.length !== parseBridge(t.text).members.length) continue;
    assert.notEqual(runTest(L, parseBridge(t.text)).result, 'win', t.name);
  }
  assert.ok(L.ref.includes('steel'), 'the 3-star reference uses steel');
});
