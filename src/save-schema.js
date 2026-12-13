// Save schema, with no SDK import so the tests can run it in Node.
//
// v1: {
//   v: 1,
//   stars: [0..3] per level (index = level - 1),
//   best: [cost] per level, 0 = never cleared,
//   bridges: { [level]: "road 0,0 2,0; ..." } the bridge you were building (kept on reload/rotate),
//   hints: { [level]: true } blueprint hints unlocked,
//   seen: { [tipKey]: true } one-time tips and material intros,
//   next: level to open from the menu,
//   settings: { sfx, music (0 or 0.5), haptics, speed (test runs at 1, 2 or 4 x) }
// }
export const SAVE_VERSION = 1;
export const MAX_LEVELS = 60; // room for later levels; arrays are trimmed to this

export function fresh() {
  return {
    v: SAVE_VERSION,
    stars: [],
    best: [],
    bridges: {},
    hints: {},
    seen: {},
    next: 1,
    settings: { sfx: true, music: 0.5, haptics: true, speed: 1 },
  };
}

const int = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d);

/** Make any parsed value a valid save (bad fields fall back to defaults). */
export function sanitize(raw) {
  const s = fresh();
  if (!raw || typeof raw !== 'object') return s;
  if (Array.isArray(raw.stars)) s.stars = raw.stars.slice(0, MAX_LEVELS).map((v) => int(v, 0, 3, 0));
  if (Array.isArray(raw.best)) s.best = raw.best.slice(0, MAX_LEVELS).map((v) => int(v, 0, 1e7, 0));
  if (raw.bridges && typeof raw.bridges === 'object') {
    for (const [k, v] of Object.entries(raw.bridges)) {
      const n = Number(k);
      if (Number.isInteger(n) && n >= 1 && n <= MAX_LEVELS && typeof v === 'string' && v.length < 20000) s.bridges[n] = v;
    }
  }
  for (const f of ['hints', 'seen']) {
    if (raw[f] && typeof raw[f] === 'object') for (const k of Object.keys(raw[f]).slice(0, 400)) if (raw[f][k] === true) s[f][k] = true;
  }
  s.next = int(raw.next, 1, MAX_LEVELS, 1);
  const st = raw.settings || {};
  s.settings.sfx = st.sfx !== false;
  s.settings.music = st.music === 0 ? 0 : 0.5;
  s.settings.haptics = st.haptics !== false;
  s.settings.speed = [1, 2, 4].includes(st.speed) ? st.speed : st.fast === true ? 2 : 1;
  return s;
}

/** Read whatever was stored (any version) and return a current save. */
export function migrate(raw) {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  return sanitize(raw);
}
