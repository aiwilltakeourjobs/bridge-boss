// A tiny tween + timer system driven by the game loop's own clock (app.js calls tick(dt)),
// so pausing for an ad freezes it and a test harness can step it frame by frame.
const tweens = new Set();
const timers = new Set();

export const ease = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  back: (t) => {
    const c = 1.70158;
    const u = t - 1;
    return 1 + (c + 1) * u * u * u + c * u * u;
  },
  sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
};

/**
 * Animate numeric props of `target` (dot paths like 'scale.x' allowed).
 * props: { alpha: 1 } or { alpha: { from: 0, to: 1 } }.
 */
export function tween(target, props, { duration = 300, delay = 0, ease: e = ease.out, yoyo = false, repeat = 0, onStart, onComplete } = {}) {
  const parts = Object.entries(props).map(([path, v]) => {
    const keys = path.split('.');
    const obj = () => keys.slice(0, -1).reduce((o, k) => o[k], target);
    const last = keys[keys.length - 1];
    const from = typeof v === 'object' ? v.from : null;
    const to = typeof v === 'object' ? v.to : v;
    return { obj, last, from, to };
  });
  const tw = { target, parts, duration: duration / 1000, delay: delay / 1000, e, yoyo, repeat, t: 0, started: false, onStart, onComplete, dir: 1 };
  tweens.add(tw);
  return {
    stop: () => tweens.delete(tw),
  };
}

export function killTweensOf(target) {
  for (const tw of tweens) if (tw.target === target) tweens.delete(tw);
}

/** Call fn after ms of game time. Returns a cancel function. */
export function after(ms, fn) {
  const t = { left: ms / 1000, fn };
  timers.add(t);
  return () => timers.delete(t);
}

export function clearAll() {
  tweens.clear();
  timers.clear();
}

export function tick(dt) {
  for (const t of [...timers]) {
    t.left -= dt;
    if (t.left <= 0) {
      timers.delete(t);
      t.fn();
    }
  }
  for (const tw of [...tweens]) {
    if (tw.target.destroyed) { tweens.delete(tw); continue; }
    if (tw.delay > 0) { tw.delay -= dt; if (tw.delay > 0) continue; }
    if (!tw.started) {
      tw.started = true;
      for (const p of tw.parts) {
        const o = p.obj();
        if (p.from == null) p.from = o[p.last];
        else o[p.last] = p.from;
      }
      tw.onStart?.();
    }
    tw.t += dt / Math.max(1e-6, tw.duration);
    const done = tw.t >= 1;
    const k = tw.e(Math.min(1, tw.t));
    for (const p of tw.parts) {
      const a = tw.dir > 0 ? p.from : p.to, b = tw.dir > 0 ? p.to : p.from;
      p.obj()[p.last] = a + (b - a) * k;
    }
    if (done) {
      if (tw.yoyo && tw.dir > 0) { tw.dir = -1; tw.t = 0; continue; }
      if (tw.repeat !== 0) {
        if (tw.repeat > 0) tw.repeat--;
        tw.dir = 1;
        tw.t = 0;
        continue;
      }
      tweens.delete(tw);
      tw.onComplete?.();
    }
  }
}
