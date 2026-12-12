// Drawing in code: terrain, water, members, joints, vehicles, particles. World metres are
// mapped to world px with X = x * PPM, Y = -y * PPM (the sim is y-up, the screen y-down).
// Two looks: 'blue' (the blueprint you build on) and 'day' (the test run).
import { PPM, BLUEPRINT_GRID, ANCHOR } from '../config.js';
import { MATERIALS } from '../sim/materials.js';
import { bodyLength } from '../sim/vehicles.js';
import { groundLines } from '../sim/sim.js';

export const X = (x) => x * PPM;
export const Y = (y) => -y * PPM;

const lerp = (a, b, t) => a + (b - a) * t;
export function mix(c1, c2, t) {
  t = Math.max(0, Math.min(1, t));
  const r = Math.round(lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t));
  const g = Math.round(lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t));
  const b = Math.round(lerp(c1 & 255, c2 & 255, t));
  return (r << 16) | (g << 8) | b;
}

const YELLOW = 0xffd23f, RED = 0xff3b30;
/** Member colour for a stress ratio (0 = no load, 1 = about to break). */
export function stressColor(base, s) {
  if (s <= 0.08) return base;
  if (s < 0.55) return mix(base, YELLOW, (s - 0.08) / 0.47);
  return mix(YELLOW, RED, (s - 0.55) / 0.45);
}

// ------------------------------------------------------------ backdrop

export const SKY = 0x8fd3ff;
export const SKY_LOW = 0xd9f1ff;
export const BLUE_BG = 0x1b4f8a;

/** Distant hills and clouds behind everything (daylight only). bounds in metres. */
export function drawBackdrop(g, b, look) {
  g.clear();
  if (look !== 'day') return;
  // a soft band of light near the horizon
  g.fillStyle(SKY_LOW, 0.55);
  g.fillRect(X(b.x0 - 60), Y(b.waterY + 6), X(b.x1 - b.x0 + 120), PPM * 6);
  // two rows of hills
  const row = (base, amp, step, color, seed) => {
    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(X(b.x0 - 60), Y(b.waterY - 2));
    for (let x = b.x0 - 60; x <= b.x1 + 60; x += step) {
      const h = base + amp * (0.5 + 0.5 * Math.sin(x * 0.21 + seed) * Math.cos(x * 0.07 + seed * 2));
      g.lineTo(X(x), Y(b.waterY + h));
    }
    g.lineTo(X(b.x1 + 60), Y(b.waterY - 2));
    g.closePath();
    g.fillPath();
  };
  row(5, 6, 2, 0xb5dcc8, 1.3);
  row(2.5, 4, 1.5, 0x8cc7a5, 4.1);
  // clouds
  g.fillStyle(0xffffff, 0.9);
  for (const [cx, cy, s] of [[b.x0 + 2, b.y1 + 2.5, 1], [b.x0 + 14, b.y1 + 4, 1.3], [b.x1 - 3, b.y1 + 1.5, 0.9], [b.x1 + 12, b.y1 + 3.5, 1.1]]) {
    g.fillEllipse(X(cx), Y(cy), PPM * 3.2 * s, PPM * 1.1 * s);
    g.fillEllipse(X(cx + 0.9 * s), Y(cy + 0.45 * s), PPM * 2 * s, PPM * 1.2 * s);
    g.fillEllipse(X(cx - 0.9 * s), Y(cy + 0.2 * s), PPM * 1.6 * s, PPM * 0.9 * s);
  }
}

/** The build grid (blueprint only), over the buildable area. */
export function drawGrid(g, level, look) {
  g.clear();
  if (look !== 'blue') return;
  const a = level.area;
  g.lineStyle(1.5, BLUEPRINT_GRID, 0.55);
  for (let x = a.x0; x <= a.x1; x++) g.lineBetween(X(x), Y(a.y0), X(x), Y(a.y1));
  for (let y = a.y0; y <= a.y1; y++) g.lineBetween(X(a.x0), Y(y), X(a.x1), Y(y));
  // grid points: small crosses read as "snap here"
  g.fillStyle(0x9cc4ef, 0.7);
  for (let x = a.x0; x <= a.x1; x++) for (let y = a.y0; y <= a.y1; y++) g.fillRect(X(x) - 2, Y(y) - 2, 4, 4);
  g.lineStyle(3, 0x9cc4ef, 0.6);
  g.strokeRect(X(a.x0), Y(a.y1), X(a.x1 - a.x0), PPM * (a.y1 - a.y0));
}

// ------------------------------------------------------------ terrain and water

function polyPath(g, pts) {
  g.beginPath();
  g.moveTo(X(pts[0][0]), Y(pts[0][1]));
  for (let i = 1; i < pts.length; i++) g.lineTo(X(pts[i][0]), Y(pts[i][1]));
  g.closePath();
}

/** Banks, rocks and stone pillars under raised anchors. */
export function drawTerrain(g, level, look) {
  g.clear();
  const lines = groundLines(level);
  const floor = level.water - 30;
  const fills = [
    [...lines[0], [lines[0][lines[0].length - 1][0], floor], [lines[0][0][0], floor]],
    [...lines[1], [lines[1][lines[1].length - 1][0], floor], [lines[1][0][0], floor]],
  ];
  const day = look === 'day';
  // the far wall of the gorge, behind everything in the gap
  if (day) {
    const lx = lines[0][lines[0].length - 1][0], rx = lines[1][0][0];
    const top = Math.min(lines[0][lines[0].length - 1][1], lines[1][0][1]) - 0.5;
    g.fillStyle(0xc49a6c, 1);
    g.beginPath();
    g.moveTo(X(lx), Y(level.water - 2));
    g.lineTo(X(lx), Y(top));
    for (let x = lx + 0.5; x < rx; x += 0.5) g.lineTo(X(x), Y(top - 0.35 - 0.3 * Math.abs(Math.sin(x * 1.7))));
    g.lineTo(X(rx), Y(top));
    g.lineTo(X(rx), Y(level.water - 2));
    g.closePath();
    g.fillPath();
    g.fillStyle(0xb08560, 1);
    for (let y = top - 1.6; y > level.water; y -= 1.4) g.fillRect(X(lx), Y(y), X(rx - lx), 5);
  }
  // pillars under anchors that float above the ground (stone towers behind the road)
  for (const [ax, ay] of level.anchors) {
    const top = surfaceAt(lines, ax);
    if (ay <= top + 0.05) continue;
    const bottom = top > -1e8 ? top : level.water - 1;
    if (day) {
      g.fillStyle(0x9aa3ad, 1);
      g.fillRect(X(ax - 0.28), Y(ay + 0.1), PPM * 0.56, PPM * (ay + 0.1 - bottom));
      g.fillStyle(0x7d8792, 1);
      for (let y = bottom; y < ay; y += 0.6) g.fillRect(X(ax - 0.28), Y(y + 0.05), PPM * 0.56, 3);
      g.lineStyle(3, 0x5d6670, 1);
      g.strokeRect(X(ax - 0.28), Y(ay + 0.1), PPM * 0.56, PPM * (ay + 0.1 - bottom));
    } else {
      g.lineStyle(2, 0xdbe9ff, 0.8);
      g.strokeRect(X(ax - 0.28), Y(ay + 0.1), PPM * 0.56, PPM * (ay + 0.1 - bottom));
    }
  }
  const shapes = [...fills, ...(level.terrain.rocks || [])];
  for (let i = 0; i < shapes.length; i++) {
    const pts = shapes[i];
    if (day) {
      g.fillStyle(i < 2 ? 0x9b6a43 : 0x8a8f98, 1);
      polyPath(g, pts);
      g.fillPath();
      g.lineStyle(4, i < 2 ? 0x6e4a2f : 0x5d6670, 1);
      polyPath(g, pts);
      g.strokePath();
    } else {
      g.fillStyle(0x163f70, 1);
      polyPath(g, pts);
      g.fillPath();
      g.lineStyle(3, 0xdbe9ff, 0.9);
      polyPath(g, pts);
      g.strokePath();
    }
  }
  // grass / road strip along the bank tops
  for (const line of lines.slice(0, 2)) {
    for (let i = 0; i < line.length - 1; i++) {
      const [x1, y1] = line[i], [x2, y2] = line[i + 1];
      if (x1 === x2) continue; // cliff face
      if (day) {
        g.lineStyle(10, 0x6cc04a, 1);
        g.lineBetween(X(x1), Y(y1) + 3, X(x2), Y(y2) + 3);
        g.lineStyle(4, 0x4e9a35, 1);
        g.lineBetween(X(x1), Y(y1) + 9, X(x2), Y(y2) + 9);
      } else {
        g.lineStyle(4, 0xffffff, 0.9);
        g.lineBetween(X(x1), Y(y1), X(x2), Y(y2));
      }
    }
  }
}

function surfaceAt(lines, x) {
  let best = -1e9;
  for (const line of lines.slice(0, 2)) {
    for (let i = 0; i < line.length - 1; i++) {
      const [x1, y1] = line[i], [x2, y2] = line[i + 1];
      if (x < Math.min(x1, x2) || x > Math.max(x1, x2) || x1 === x2) continue;
      best = Math.max(best, y1 + ((y2 - y1) * (x - x1)) / (x2 - x1));
    }
  }
  return best;
}

/** Water with moving ripples. t: seconds. */
export function drawWater(g, level, b, look, t) {
  g.clear();
  const top = level.water;
  const x0 = b.x0 - 60, x1 = b.x1 + 60;
  if (look === 'day') {
    g.fillStyle(0x2f86c9, 0.92);
    g.fillRect(X(x0), Y(top), X(x1 - x0), PPM * 40);
    g.fillStyle(0x58a9e3, 1);
    g.fillRect(X(x0), Y(top), X(x1 - x0), 8);
    g.lineStyle(3, 0xbfe4ff, 0.7);
    for (let i = 0; i < 26; i++) {
      const wx = x0 + ((i * 7.3 + t * 0.6) % (x1 - x0));
      const wy = top - 0.6 - (i % 4) * 0.7;
      g.lineBetween(X(wx), Y(wy), X(wx + 0.9), Y(wy));
    }
  } else {
    g.lineStyle(3, 0x9cc4ef, 0.8);
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      for (let x = x0; x <= x1; x += 0.5) {
        const y = top - i * 0.6 + 0.12 * Math.sin(x * 1.3 + t * 2 + i);
        if (x === x0) g.moveTo(X(x), Y(y));
        else g.lineTo(X(x), Y(y));
      }
      g.strokePath();
    }
  }
}

// ------------------------------------------------------------ bridge

/** One member from (x1,y1) to (x2,y2) in metres. s: stress ratio. opts: { ghost, slack, alpha, blueColor } */
export function drawMember(g, mat, x1, y1, x2, y2, look, s = 0, opts = {}) {
  const M = MATERIALS[mat];
  const alpha = opts.alpha ?? 1;
  const ax = X(x1), ay = Y(y1), bx = X(x2), by = Y(y2);
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  if (look === 'blue' || opts.ghost) {
    const base = opts.ghost ? 0xffffff : M.blue;
    const c = opts.ghost ? base : stressColor(base, s);
    const w = Math.max(4, M.width * PPM * (M.road ? 0.75 : 0.9));
    if (M.rope && !opts.ghost) {
      g.lineStyle(Math.max(3, w), c, alpha);
      dashed(g, ax, ay, bx, by, 10, 6);
    } else if (M.spring) {
      zigzag(g, ax, ay, bx, by, nx, ny, PPM * 0.16, Math.max(3, w * 0.5), c, alpha);
    } else {
      g.lineStyle(w, c, alpha);
      g.lineBetween(ax, ay, bx, by);
      if (M.road) {
        g.lineStyle(2, BLUE_BG, alpha * 0.9);
        g.lineBetween(ax + nx * w * 0.18, ay + ny * w * 0.18, bx + nx * w * 0.18, by + ny * w * 0.18);
      }
    }
    return;
  }
  // daylight
  const col = stressColor(M.color, s);
  const dark = stressColor(M.dark, s * 0.8);
  if (M.rope) {
    const w = Math.max(2.5, M.width * PPM);
    g.lineStyle(w + 2, dark, alpha);
    if (opts.slack > 0.02) sag(g, ax, ay, bx, by, opts.slack * PPM * 0.6);
    else g.lineBetween(ax, ay, bx, by);
    g.lineStyle(w, col, alpha);
    if (opts.slack > 0.02) sag(g, ax, ay, bx, by, opts.slack * PPM * 0.6);
    else g.lineBetween(ax, ay, bx, by);
    return;
  }
  if (M.spring) {
    zigzag(g, ax, ay, bx, by, nx, ny, PPM * 0.18, 4, col, alpha);
    return;
  }
  const hw = (M.width * PPM) / 2;
  g.fillStyle(dark, alpha);
  quad(g, ax, ay, bx, by, nx, ny, hw + 2);
  g.fillStyle(col, alpha);
  quad(g, ax, ay, bx, by, nx, ny, hw - 1);
  if (M.road) {
    // the running surface: a lighter strip on top
    g.fillStyle(mix(col, 0xffffff, 0.25), alpha);
    const ox = nx * hw * 0.45, oy = ny * hw * 0.45;
    quad(g, ax - ox, ay - oy, bx - ox, by - oy, nx, ny, hw * 0.32);
  } else if (mat === 'steel') {
    // rivets
    g.fillStyle(dark, alpha);
    const n = Math.max(2, Math.round(L / (PPM * 0.5)));
    for (let i = 1; i < n; i++) g.fillCircle(ax + (dx * i) / n, ay + (dy * i) / n, 2.5);
  }
}

function quad(g, ax, ay, bx, by, nx, ny, hw) {
  g.beginPath();
  g.moveTo(ax + nx * hw, ay + ny * hw);
  g.lineTo(bx + nx * hw, by + ny * hw);
  g.lineTo(bx - nx * hw, by - ny * hw);
  g.lineTo(ax - nx * hw, ay - ny * hw);
  g.closePath();
  g.fillPath();
}

function dashed(g, ax, ay, bx, by, on, off) {
  const L = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / L, uy = (by - ay) / L;
  for (let d = 0; d < L; d += on + off) {
    const e = Math.min(L, d + on);
    g.lineBetween(ax + ux * d, ay + uy * d, ax + ux * e, ay + uy * e);
  }
}

function sag(g, ax, ay, bx, by, depth) {
  g.beginPath();
  g.moveTo(ax, ay);
  const n = 10;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const s = 4 * t * (1 - t) * depth;
    g.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t + s);
  }
  g.strokePath();
}

function zigzag(g, ax, ay, bx, by, nx, ny, amp, w, c, alpha) {
  g.lineStyle(w, c, alpha);
  g.beginPath();
  g.moveTo(ax, ay);
  const n = 10;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const side = i % 2 ? 1 : -1;
    g.lineTo(ax + (bx - ax) * t + nx * amp * side, ay + (by - ay) * t + ny * amp * side);
  }
  g.lineTo(bx, by);
  g.strokePath();
}

/** A joint: a bolt (day) or a ring (blueprint). Anchors are red. */
export function drawJoint(g, x, y, look, anchor, r = 0.16) {
  const px = X(x), py = Y(y);
  if (anchor) {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(px, py, PPM * r * 1.55);
    g.fillStyle(ANCHOR, 1);
    g.fillCircle(px, py, PPM * r * 1.15);
    return;
  }
  if (look === 'blue') {
    g.fillStyle(0x1b4f8a, 1);
    g.fillCircle(px, py, PPM * r);
    g.lineStyle(3, 0xffffff, 1);
    g.strokeCircle(px, py, PPM * r);
  } else {
    g.fillStyle(0x4a4f5c, 1);
    g.fillCircle(px, py, PPM * r * 0.95);
    g.fillStyle(0xd6dbe3, 1);
    g.fillCircle(px, py, PPM * r * 0.5);
  }
}

/** A balloon tied to (x, y). bob: a small sway. */
export function drawBalloon(g, x, y, look, bob = 0) {
  const px = X(x), py = Y(y);
  const bx = px + bob * 6, by = py - PPM * 1.5;
  g.lineStyle(2, look === 'blue' ? 0xffffff : 0x5a5a5a, 0.9);
  g.lineBetween(px, py, bx, by + PPM * 0.42);
  g.fillStyle(look === 'blue' ? 0xff9fb2 : 0xff5d7a, 1);
  g.fillEllipse(bx, by, PPM * 0.72, PPM * 0.86);
  g.fillStyle(0xffffff, 0.45);
  g.fillEllipse(bx - PPM * 0.14, by - PPM * 0.18, PPM * 0.18, PPM * 0.26);
}

// ------------------------------------------------------------ vehicles

/** Draw a vehicle from its four particles (metres) and its spec. */
export function drawVehicle(g, W, veh, angle) {
  const [wr, wf, tr, tf] = veh.nodes;
  const v = veh.spec;
  const rx = W.x[wr], ry = W.y[wr], fx = W.x[wf], fy = W.y[wf];
  let ux = fx - rx, uy = fy - ry;
  const L = Math.hypot(ux, uy) || 1;
  ux /= L; uy /= L;
  const nx = -uy, ny = ux; // up, in metres
  // local frame: origin at the middle between the wheels
  const ox = (rx + fx) / 2, oy = (ry + fy) / 2;
  const P = (lx, ly) => [X(ox + ux * lx + nx * ly), Y(oy + uy * lx + ny * ly)];
  const half = bodyLength(v) / 2;
  const top = v.roof + 0.15;
  const body = bodyShape(v.key, half, top);
  g.fillStyle(0x000000, 0.18);
  shape(g, body.map(([a, b]) => P(a + 0.05, b - 0.08)));
  g.fillStyle(v.color, 1);
  shape(g, body.map(([a, b]) => P(a, b)));
  // windows
  g.fillStyle(0xd9f3ff, 1);
  for (const win of windows(v.key, half, top)) shape(g, win.map(([a, b]) => P(a, b)));
  // wheels
  for (const [wx, wy] of [[rx, ry], [fx, fy]]) {
    const cx = X(wx), cy = Y(wy), r = v.wheel * PPM;
    g.fillStyle(0x2b2d33, 1);
    g.fillCircle(cx, cy, r);
    g.fillStyle(0xc9ced6, 1);
    g.fillCircle(cx, cy, r * 0.48);
    g.lineStyle(3, 0x2b2d33, 1);
    for (let i = 0; i < 3; i++) {
      // spokes: rotation drawn with trig is fine here, it never feeds back into the sim
      const a = angle + (i * Math.PI * 2) / 3;
      g.lineBetween(cx, cy, cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45);
    }
  }
  // nodes tr/tf are only used for physics; the body is drawn from the wheel axis so it stays crisp
  void tr; void tf;
}

function shape(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fillPath();
}

function bodyShape(key, half, top) {
  const b = 0.05; // body bottom just above the axle line
  if (key === 'car') return [[-half, b], [half, b], [half, top * 0.48], [half * 0.45, top * 0.55], [half * 0.2, top], [-half * 0.55, top], [-half * 0.8, top * 0.55], [-half, top * 0.5]];
  if (key === 'van') return [[-half, b], [half, b], [half, top * 0.55], [half * 0.7, top], [-half, top]];
  if (key === 'bus') return [[-half, b], [half, b], [half, top * 0.9], [half * 0.9, top], [-half, top]];
  // truck: cab at the front, box at the back
  return [[-half, b], [half, b], [half, top * 0.62], [half * 0.82, top * 0.7], [half * 0.55, top * 0.7], [half * 0.55, top], [-half, top]];
}

function windows(key, half, top) {
  if (key === 'car') return [[[half * 0.38, top * 0.6], [half * 0.18, top * 0.92], [-half * 0.12, top * 0.92], [-half * 0.12, top * 0.6]], [[-half * 0.2, top * 0.6], [-half * 0.2, top * 0.92], [-half * 0.5, top * 0.92], [-half * 0.68, top * 0.6]]];
  if (key === 'van') return [[[half * 0.62, top * 0.6], [half * 0.5, top * 0.88], [half * 0.15, top * 0.88], [half * 0.15, top * 0.6]]];
  if (key === 'bus') {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const x0 = -half * 0.85 + i * half * 0.36;
      out.push([[x0, top * 0.55], [x0 + half * 0.28, top * 0.55], [x0 + half * 0.28, top * 0.85], [x0, top * 0.85]]);
    }
    return out;
  }
  return [[[half * 0.8, top * 0.58], [half * 0.65, top * 0.66], [half * 0.62, top * 0.88], [half * 0.92, top * 0.66]]];
}

// ------------------------------------------------------------ particles (visual only)

export class Particles {
  constructor() {
    this.list = [];
  }
  burst(x, y, n, opt) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opt.speed ?? 3) * (0.4 + Math.random() * 0.8);
      this.list.push({
        x, y,
        vx: Math.cos(a) * sp + (opt.vx ?? 0),
        vy: Math.sin(a) * sp * (opt.up ?? 1) + (opt.vy ?? 0),
        life: (opt.life ?? 0.9) * (0.6 + Math.random() * 0.6),
        age: 0,
        size: (opt.size ?? 0.12) * (0.6 + Math.random() * 0.8),
        color: Array.isArray(opt.color) ? opt.color[i % opt.color.length] : opt.color,
        grav: opt.grav ?? 9.8,
        rect: !!opt.rect,
        spin: (Math.random() - 0.5) * 12,
      });
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(g) {
    for (const p of this.list) {
      const a = 1 - p.age / p.life;
      g.fillStyle(p.color, Math.min(1, a * 1.5));
      if (p.rect) {
        const s = p.size * PPM;
        g.fillRect(X(p.x) - s / 2, Y(p.y) - s / 4, s, s / 2);
      } else g.fillCircle(X(p.x), Y(p.y), p.size * PPM);
    }
  }
}
