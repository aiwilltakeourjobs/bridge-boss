#!/usr/bin/env node
// Set honest 3-star references: for each level, prune its hand-made design AND every copy-paste
// template, and keep the cheapest clean result. Prints refs.js lines for the levels asked.
//
//   node tools/best-ref.mjs 5 8 11-13
import { LEVELS } from '../src/levels/levels.js';
import { prune, templates } from './lib.mjs';

const ns = process.argv.slice(2).flatMap((a) => {
  const [p, q] = a.split('-').map(Number);
  return Array.from({ length: (q || p) - p + 1 }, (_, i) => p + i);
});
for (const n of ns) {
  const L = LEVELS[n - 1];
  const cands = [{ name: 'design', text: L.design }, ...templates(L)];
  let best = null;
  const notes = [];
  for (const c of cands) {
    const p = prune(L, c.text);
    notes.push(`${c.name}: ${p ? '$' + p.cost : 'fails'}`);
    if (p && (!best || p.cost < best.cost)) best = { ...p, from: c.name };
  }
  console.error(`L${n} ${L.name}: ${notes.join(', ')}`);
  if (!best) { console.log(`  // ${n}: NO CLEAN BRIDGE`); continue; }
  console.log(`  // $${best.cost}, peak ${best.peak.toFixed(2)} (from ${best.from})\n  ${n}: '${best.text}',`);
}
