// Hints and "Improve it" (tester round 1): nudges, not the answer.
//   weakSpots   run the player's bridge once (headless) and list the members that broke or
//               worked above 90% of their limit
//   keyMembers  the members of the 3-star reference that work hardest, that the player has
//               not built yet, most important first. A hint shows one at a time.
//   overbuilt   after a win: the pricey members that carried little load, for Improve it
import { createWorld, stepWorld, parseBridge, memberId, MAX_SECONDS } from './sim/sim.js';
import { memberCost } from './sim/materials.js';
import { memberLength } from './model/bridge.js';

/** Peak stress per member id over a whole test, and which members broke. */
export function memberPeaks(level, text, maxSeconds = MAX_SECONDS) {
  const W = createWorld(level, parseBridge(text));
  const peaks = new Map(), broken = new Set();
  let endAt = -1;
  while (W.time < maxSeconds) {
    stepWorld(W);
    for (const m of W.members) {
      if (m.half) continue;
      if (m.broken) { broken.add(m.id); continue; }
      if (m.stress > (peaks.get(m.id) || 0)) peaks.set(m.id, m.stress);
    }
    if (W.result && endAt < 0) endAt = W.ticks + 30;
    if (endAt >= 0 && W.ticks >= endAt) break;
  }
  return { peaks, broken, result: W.result || 'fail' };
}

/** Member ids of the player's bridge that broke or worked at > 90%, worst first. */
export function weakSpots(level, text, maxSeconds = 25) {
  if (!parseBridge(text).members.length) return [];
  const { peaks, broken } = memberPeaks(level, text, maxSeconds);
  const out = [...broken].map((id) => ({ id, s: 2 }));
  for (const [id, s] of peaks) if (s > 0.9 && !broken.has(id)) out.push({ id, s });
  return out.sort((a, b) => b.s - a.s).map((o) => o.id);
}

const refCache = new Map();
/** Reference members the player hasn't built, hardest-working first. */
export function keyMembers(level, text) {
  if (!refCache.has(level.n)) {
    const { peaks } = memberPeaks(level, level.hint);
    const list = parseBridge(level.hint).members.map((m) => ({ ...m, id: memberId(m), s: peaks.get(memberId(m)) || 0 }));
    // load-bearing first; ties by cost so a long cheap rope doesn't hide a short steel strut
    list.sort((a, b) => b.s - a.s || memberCost(b.m, memberLength(b)) - memberCost(a.m, memberLength(a)));
    refCache.set(level.n, list);
  }
  const have = new Set(parseBridge(text).members.map((m) => `${memberId(m)}|${m.m}`));
  return refCache.get(level.n).filter((m) => !have.has(`${m.id}|${m.m}`));
}

/**
 * Members that carried little load for their price in the last test: peak under 35% of the
 * limit, the most money wasted first. Up to `max`.
 */
export function overbuilt(members, peaks, max = 4) {
  const out = [];
  for (const m of members) {
    const id = memberId(m);
    if (!peaks.has(id)) continue;
    const s = peaks.get(id);
    if (s >= 0.35) continue;
    const cost = memberCost(m.m, memberLength(m));
    out.push({ id, m, cost, s, waste: cost * (1 - s) });
  }
  return out.sort((a, b) => b.waste - a.waste).slice(0, max);
}
