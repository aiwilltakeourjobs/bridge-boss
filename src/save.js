// Save data through cg.save/cg.load: SDK.data on CrazyGames, localStorage elsewhere.
// The schema (fresh / migrate / sanitize) is in save-schema.js.
import cg from '@cg';
import { LEVELS } from './levels/levels.js';
import { fresh, migrate } from './save-schema.js';

export const SAVE_KEY = 'bridge-boss.save';
let data = null;

export function getSave() {
  if (!data) data = migrate(cg.load(SAVE_KEY, null));
  return data;
}

let frozen = false;
/** Dev-only capture modes: play with the save in memory and never write it back. */
export const freezeSave = () => (frozen = true);

export function persist() {
  if (!frozen) cg.save(SAVE_KEY, data);
}

export const starsFor = (level) => getSave().stars[level - 1] || 0;
export const bestFor = (level) => getSave().best[level - 1] || 0;
export const cleared = (level) => bestFor(level) > 0;

export function totalStars() {
  return getSave().stars.reduce((a, b) => a + (b || 0), 0);
}
export const MAX_STARS = LEVELS.length * 3;

/** Record a cleared level. Returns { newBest, starsBefore }. */
export function recordWin(level, stars, cost) {
  const s = getSave();
  const before = s.stars[level - 1] || 0;
  const best = s.best[level - 1] || 0;
  while (s.stars.length < level) s.stars.push(0);
  while (s.best.length < level) s.best.push(0);
  s.stars[level - 1] = Math.max(before, stars);
  // the best is the cheapest run at the most stars: a cheap 1-star run that snapped never
  // stands as "your best" over a 3-star bridge (tester round 3)
  if (!best || stars > before) s.best[level - 1] = cost;
  else if (stars === before) s.best[level - 1] = Math.min(best, cost);
  s.next = Math.min(LEVELS.length, Math.max(s.next, level + 1));
  persist();
  return { newBest: !best || cost < best, starsBefore: before };
}

/** Levels are played in order: every cleared level, plus the next one. */
export function maxOpenLevel() {
  const s = getSave();
  let n = 1;
  while (n < LEVELS.length && (s.best[n - 1] || 0) > 0) n++;
  return n;
}

export function saveBridge(level, text) {
  const s = getSave();
  if (text) s.bridges[level] = text;
  else delete s.bridges[level];
  persist();
}

export function seen(key) {
  return !!getSave().seen[key];
}
export function markSeen(key) {
  getSave().seen[key] = true;
  persist();
}

export function resetSave() {
  data = fresh();
  persist();
}
