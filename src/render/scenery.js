// Living scenery inside the sheet (style B, chosen after tester round 1), all line art in the
// world's tint (see themes.js), always quieter than the bridge so stress colours stay clear:
//   sky    a sun (dawn, dusk, day, haze), far mesas or snowy peaks, dashed clouds drifting,
//          chevron birds gliding, snow dashes or dust haze
//   front  reeds and grass swaying on the banks, exhaust puffs from the waiting vehicle
//   water  a wobbling dashed reflection of the bridge, a fish that jumps now and then,
//          river currents
// Drawing only: nothing here touches the simulation. `t` is scenery time in seconds; with
// reduced motion the caller passes a fixed t, so everything holds still.
import { X, Y } from './draw.js';
import { rng } from './desk.js';
import { bodyLength } from '../sim/vehicles.js';

const TAU = Math.PI * 2;

/** Height of a polyline (metres) at x, or null outside it. */
function lineY(line, x) {
  for (let i = 0; i < line.length - 1; i++) {
    const [x1, y1] = line[i], [x2, y2] = line[i + 1];
    if (x >= Math.min(x1, x2) && x <= Math.max(x1, x2) && x1 !== x2) return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
  }
  return null;
}

function dashed(g, ax, ay, bx, by, on, off, phase = 0) {
  const L = Math.hypot(bx - ax, by - ay);
  if (L < 1e-6) return;
  const ux = (bx - ax) / L, uy = (by - ay) / L, p = on + off;
  for (let d = -((phase % p) + p) % p; d < L; d += p) {
    const s = Math.max(0, d), e = Math.min(L, d + on);
    if (e > s) g.moveTo(ax + ux * s, ay + uy * s).lineTo(ax + ux * e, ay + uy * e);
  }
}

/** A dashed arc (px): `n` dashes between angles a0..a1. */
function dashedArc(g, cx, cy, r, a0, a1, n) {
  const step = (a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const s = a0 + step * i, e = s + step * 0.62;
    g.moveTo(cx + Math.cos(s) * r, cy + Math.sin(s) * r).arc(cx, cy, r, s, e);
  }
}

export class Scenery {
  /**
   * level, theme (themes.js), view: the camera bounds (metres) to place things in, sheet: the
   * paper's rectangle, lite: fewer pieces.
   */
  constructor(level, theme, view, sheet, lite = false) {
    this.L = level;
    this.th = theme;
    this.view = view;
    this.sheet = sheet;
    this.lite = lite;
    const r = rng(level.n * 131 + 7);
    this.leftTop = level.terrain.left.slice(0, -1);
    this.rightTop = level.terrain.right.slice(1);
    this.lEdge = this.leftTop[this.leftTop.length - 1];
    this.rEdge = this.rightTop[0];
    const bankTop = Math.max(this.lEdge[1], this.rEdge[1], ...level.anchors.map((a) => a[1]));
    this.skyLo = bankTop + 1.6;
    this.skyHi = Math.max(this.skyLo + 1, view.y1 - 0.5);
    const vx0 = view.x0, vx1 = view.x1, vw = vx1 - vx0;
    this.clouds = Array.from({ length: lite ? 1 : 3 }, (_, i) => ({
      x: vx0 + vw * ((i + 0.3 + r() * 0.4) / (lite ? 1 : 3)),
      y: this.skyLo + (this.skyHi - this.skyLo) * (0.35 + r() * 0.6),
      w: 1.5 + r() * 1.3,
      speed: 0.07 + r() * 0.06,
      bumps: 3 + Math.floor(r() * 2),
    }));
    this.birds = Array.from({ length: lite ? 1 : 2 }, () => ({
      x: vx0 + r() * vw, y: this.skyLo + (this.skyHi - this.skyLo) * (0.2 + r() * 0.5),
      speed: 0.5 + r() * 0.35, ph: r() * TAU, size: 0.22 + r() * 0.1,
    }));
    // reeds / grass on both banks, clear of the cliff edge where the road starts
    this.reeds = [];
    if (theme.reeds) {
      const n = lite ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const lx = this.lEdge[0] - 1.2 - r() * 4.5, rx = this.rEdge[0] + 1.2 + r() * 4.5;
        for (const [x, line] of [[lx, this.leftTop], [rx, this.rightTop]]) {
          const y = lineY(line, x);
          if (y != null) this.reeds.push({ x, y, h: 0.35 + r() * 0.3, ph: r() * TAU, blades: 3 + Math.floor(r() * 2) });
        }
      }
      // a few at the water's edge by each cliff
      for (const x of [this.lEdge[0] + 0.25, this.rEdge[0] - 0.25]) this.reeds.push({ x, y: level.water, h: 0.55 + r() * 0.3, ph: r() * TAU, blades: 4 });
    }
    this.flakes = theme.snow ? Array.from({ length: lite ? 14 : 34 }, () => ({ x: r(), y: r(), s: 0.25 + r() * 0.5, len: 0.12 + r() * 0.1 })) : [];
    this.dust = theme.dust ? Array.from({ length: lite ? 3 : 6 }, () => ({ y: level.water + 1 + r() * (this.skyLo - level.water), x: r(), w: 1.5 + r() * 3, speed: 0.15 + r() * 0.25 })) : [];
    // far landforms, fixed per level
    this.far = [];
    if (theme.mesas || theme.peaks) {
      let x = vx0 - 1;
      while (x < vx1 + 1) {
        const w = 2.5 + r() * 3.5, h = 0.8 + r() * 1.6;
        this.far.push({ x, w, h });
        x += w * (0.7 + r() * 0.5);
      }
    }
    this.fishAt = 3 + r() * 4; // next jump
    this.fishX = 0;
    this.r = r;
  }

  /** Sky: behind the ground. */
  sky(g, t) {
    const th = this.th, c = th.scenery;
    const base = this.skyLo - 1.1;
    // far mesas / peaks along the horizon, dashed
    for (const f of this.far) {
      if (th.peaks) {
        const px = f.x + f.w / 2, py = base + f.h * 1.5;
        dashed(g, X(f.x), Y(base), X(px), Y(py), 10, 7);
        dashed(g, X(px), Y(py), X(f.x + f.w), Y(base), 10, 7);
        // a snow cap
        g.moveTo(X(px - f.w * 0.14), Y(py - f.h * 0.42)).lineTo(X(px - f.w * 0.05), Y(py - f.h * 0.3)).lineTo(X(px + 0.02), Y(py - f.h * 0.45)).lineTo(X(px + f.w * 0.13), Y(py - f.h * 0.42));
      } else {
        const top = base + f.h;
        dashed(g, X(f.x), Y(base), X(f.x + f.w * 0.18), Y(top), 10, 7);
        dashed(g, X(f.x + f.w * 0.18), Y(top), X(f.x + f.w * 0.78), Y(top), 10, 7);
        dashed(g, X(f.x + f.w * 0.78), Y(top), X(f.x + f.w), Y(base), 10, 7);
      }
    }
    if (this.far.length) g.stroke({ width: 2.5, color: c, alpha: 0.4 });
    // the sun
    if (th.sky !== 'cold') {
      const v = this.view;
      // over a bank, clear of the gap where the player builds
      const sx = th.sky === 'dusk' ? Math.min(v.x0 + 2.5, this.lEdge[0] - 1) : Math.max(v.x1 - 2.2, this.rEdge[0] + 1.2);
      const sy = th.sky === 'day' ? this.skyHi - 0.6 : this.skyLo + 0.3;
      const R = th.sky === 'day' ? 0.5 : 0.75;
      g.circle(X(sx), Y(sy), R * 64).stroke({ width: 3, color: th.accent, alpha: 0.6 });
      if (th.sky === 'dusk' || th.sky === 'haze') {
        for (let i = 1; i <= 3; i++) {
          const yy = sy - R + i * R * 0.45, hw = Math.sqrt(Math.max(0, R * R - (yy - sy) ** 2));
          g.moveTo(X(sx - hw), Y(yy)).lineTo(X(sx + hw), Y(yy));
        }
        g.stroke({ width: 2, color: th.accent, alpha: 0.45 });
      }
      if (th.sky === 'haze') dashedArc(g, X(sx), Y(sy), R * 64 * 1.45, 0, TAU, 14), g.stroke({ width: 2, color: th.accent, alpha: 0.3 });
      else {
        const spin = t * 0.08;
        for (let i = 0; i < 10; i++) {
          const a = spin + (i * TAU) / 10;
          g.moveTo(X(sx) + Math.cos(a) * R * 64 * 1.3, Y(sy) + Math.sin(a) * R * 64 * 1.3).lineTo(X(sx) + Math.cos(a) * R * 64 * 1.65, Y(sy) + Math.sin(a) * R * 64 * 1.65);
        }
        g.stroke({ width: 2.5, color: th.accent, alpha: 0.55, cap: 'round' });
      }
    }
    // clouds: dashed outlines drifting right, wrapping round the view
    const v = this.view, span = v.x1 - v.x0 + 6;
    for (const cl of this.clouds) {
      const x = v.x0 - 3 + ((((cl.x - v.x0 + 3 + t * cl.speed) % span) + span) % span);
      const cx = X(x), cy = Y(cl.y), w = cl.w * 64;
      const n = cl.bumps;
      for (let i = 0; i < n; i++) {
        const bx = cx - w / 2 + (w * (i + 0.5)) / n;
        const br = (w / n) * (0.62 + (i % 2) * 0.22);
        dashedArc(g, bx, cy, br, Math.PI, TAU, 4);
      }
      dashed(g, cx - w / 2 - 6, cy, cx + w / 2 + 6, cy, 9, 7);
    }
    g.stroke({ width: 2.5, color: c, alpha: 0.5, cap: 'round' });
    // birds: chevrons gliding left to right, flapping now and then
    for (const b of this.birds) {
      const x = v.x0 - 2 + ((((b.x - v.x0 + t * b.speed) % span) + span) % span);
      const y = b.y + Math.sin(t * 0.7 + b.ph) * 0.15;
      const flap = Math.max(0, Math.sin(t * 5 + b.ph)) * 0.6;
      const s = b.size;
      g.moveTo(X(x - s), Y(y + s * (0.35 + flap))).lineTo(X(x), Y(y)).lineTo(X(x + s), Y(y + s * (0.35 + flap)));
    }
    if (this.birds.length) g.stroke({ width: 2.5, color: c, alpha: 0.6, join: 'round', cap: 'round' });
    // snow dashes falling, or dust haze drifting
    if (this.flakes.length) {
      const top = this.skyHi + 0.5, bot = this.L.water, H = top - bot, W = v.x1 - v.x0;
      for (const f of this.flakes) {
        const y = top - (((f.y * H + t * f.s * 0.6) % H) + H) % H;
        const x = v.x0 + (((f.x * W + t * f.s * 0.25 + Math.sin(t + f.y * 9) * 0.15) % W) + W) % W;
        g.moveTo(X(x), Y(y)).lineTo(X(x + f.len * 0.4), Y(y - f.len));
      }
      g.stroke({ width: 3, color: c, alpha: 0.65, cap: 'round' });
    }
    if (this.dust.length) {
      const W = v.x1 - v.x0 + 6;
      for (const d of this.dust) {
        const x = v.x0 - 3 + ((((d.x * W + t * d.speed) % W) + W) % W);
        dashed(g, X(x - d.w / 2), Y(d.y), X(x + d.w / 2), Y(d.y), 14, 12, t * 20);
      }
      g.stroke({ width: 3, color: th.accent, alpha: 0.42, cap: 'round' });
    }
  }

  /** In front of the ground: reeds and grass, and puffs from the vehicle waiting to cross. */
  front(g, t, waiting) {
    const c = this.th.scenery;
    for (const rd of this.reeds) {
      const sway = Math.sin(t * 1.4 + rd.ph) * 0.09;
      for (let i = 0; i < rd.blades; i++) {
        const off = (i - (rd.blades - 1) / 2) * 0.07;
        const h = rd.h * (0.75 + ((i * 37) % 10) / 40);
        const tipX = rd.x + off * 2.2 + sway * (1 + i * 0.2), tipY = rd.y + h;
        g.moveTo(X(rd.x + off), Y(rd.y)).quadraticCurveTo(X(rd.x + off + sway * 0.3), Y(rd.y + h * 0.6), X(tipX), Y(tipY));
      }
    }
    if (this.reeds.length) g.stroke({ width: 2, color: c, alpha: 0.55, cap: 'round' });
    // exhaust: dashed puffs drifting back and up from the first waiting vehicle
    const W = waiting;
    const v = W?.vehicles?.[0];
    if (v) {
      const [wr, wf] = v.nodes;
      const mx = (W.x[wr] + W.x[wf]) / 2, my = (W.y[wr] + W.y[wf]) / 2;
      const rear = mx - bodyLength(v.spec) / 2;
      for (let k = 0; k < 3; k++) {
        const p = (t * 0.9 + k / 3) % 1;
        const x = rear - 0.15 - p * 0.9, y = my + 0.12 + p * 0.55, r = (0.07 + p * 0.17) * 64;
        dashedArc(g, X(x), Y(y), r, 0, TAU, 5);
        g.stroke({ width: 2, color: c, alpha: (1 - p) * 0.55 });
      }
    }
  }

  /**
   * On the water: river currents, a dashed wobbling reflection of the bridge (segments in
   * metres), and the fish.
   */
  water(g, t, segments, animate = true) {
    const th = this.th, w = this.L.water, c = th.scenery;
    const gx0 = this.lEdge[0], gx1 = this.rEdge[0];
    if (th.currents) {
      for (let i = 0; i < 3; i++) {
        const y = w - 0.7 - i * 0.75;
        dashed(g, X(this.view.x0 - 2), Y(y), X(this.view.x1 + 2), Y(y), 22 + i * 6, 30, -t * (36 - i * 8));
      }
      g.stroke({ width: 2, color: th.accent, alpha: 0.35, cap: 'round' });
    }
    if (segments?.length && !this.lite) {
      for (const [x1, y1, x2, y2] of segments) {
        if (y1 < w && y2 < w) continue;
        let ax = x1, bx = x2;
        if (Math.max(ax, bx) < gx0 || Math.min(ax, bx) > gx1) continue;
        ax = Math.max(gx0, Math.min(gx1, ax));
        bx = Math.max(gx0, Math.min(gx1, bx));
        const ry1 = 2 * w - Math.max(y1, w), ry2 = 2 * w - Math.max(y2, w);
        const wob1 = Math.sin(ry1 * 5 + t * 2.4) * 0.07, wob2 = Math.sin(ry2 * 5 + t * 2.4) * 0.07;
        dashed(g, X(ax + wob1), Y(ry1), X(bx + wob2), Y(ry2), 9, 8);
      }
      g.stroke({ width: 2.5, color: c, alpha: 0.2, cap: 'round' });
    }
    // the fish: a line-art arc out of the water every few seconds, between the cliffs
    if (!animate) return;
    if (t > this.fishAt + 1.2) {
      this.fishAt = t + 5 + this.r() * 6;
      this.fishX = gx0 + 1 + this.r() * Math.max(0.5, gx1 - gx0 - 2);
    }
    const p = (t - this.fishAt) / 1.1;
    if (p >= 0 && p <= 1 && this.fishX) {
      const x = this.fishX + (p - 0.5) * 1.5, y = w - 0.15 + 4 * 0.85 * p * (1 - p);
      const ang = Math.atan2(-(4 * 0.85 * (1 - 2 * p)) / 1.5, 1); // screen y is down
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const P = (u, v) => [X(x) + (u * ca - v * sa) * 64, Y(y) + (u * sa + v * ca) * 64];
      const body = [];
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * TAU;
        body.push(...P(Math.cos(a) * 0.2, Math.sin(a) * 0.075));
      }
      g.poly(body, true).fill({ color: th.paper, alpha: 0.9 });
      g.poly(body, true);
      g.poly([...P(-0.18, 0), ...P(-0.32, -0.08), ...P(-0.32, 0.08)], true);
      g.stroke({ width: 2, color: c, alpha: 0.8, join: 'round' });
      g.circle(...P(0.11, -0.02), 2).fill({ color: c });
      // splash rings where it leaves and enters
      for (const [sx, q] of [[this.fishX - 0.75, p], [this.fishX + 0.75, 1 - p]]) {
        if (q > 0.3) continue;
        const k = q / 0.3;
        g.ellipse(X(sx), Y(w), (0.15 + (1 - k) * 0.25) * 64, (0.04 + (1 - k) * 0.05) * 64);
        g.stroke({ width: 2, color: c, alpha: k * 0.7 });
      }
    }
  }
}
