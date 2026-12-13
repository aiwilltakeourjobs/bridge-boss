// The drafting table (style A): a honey-wood desk drawn in code, a blueprint sheet with worn
// edges, taped corners and a soft shadow, and a few desk props (pencil, eraser, coffee ring)
// for empty space. All screen- or world-space Graphics, no images.
import { Graphics } from 'pixi.js';
import { DESK, DESK_DARK, DESK_LIGHT, SHADOW, PENCIL, UI_INK, REDPEN } from '../config.js';

/** A small seeded random generator, so the desk looks the same on every redraw. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wood boards with grain over x, y, w, h (px). `board`: board height. */
export function drawDesk(g, x, y, w, h, { seed = 7, board = 170, color = DESK } = {}) {
  const r = rng(seed);
  g.rect(x, y, w, h).fill({ color });
  const n = Math.ceil(h / board) + 1;
  for (let i = 0; i < n; i++) {
    const by = y + i * board - (seed % 37);
    // each board a slightly different shade
    const shade = r();
    g.rect(x, by, w, board).fill({ color: shade < 0.5 ? DESK_DARK : DESK_LIGHT, alpha: 0.05 + 0.08 * Math.abs(shade - 0.5) });
    // grain: long wavy lines
    for (let k = 0; k < 7; k++) {
      const gy = by + 10 + r() * (board - 20);
      const amp = 2 + r() * 5, f = 0.004 + r() * 0.006, ph = r() * 6;
      g.moveTo(x, gy);
      for (let gx = x; gx <= x + w; gx += 24) g.lineTo(gx, gy + Math.sin(gx * f + ph) * amp);
      g.stroke({ width: 1 + r() * 1.5, color: DESK_DARK, alpha: 0.12 + r() * 0.12 });
    }
    // a knot now and then
    if (r() < 0.45) {
      const kx = x + r() * w, ky = by + board * (0.3 + r() * 0.4), kr = 8 + r() * 10;
      for (let q = 0; q < 3; q++) g.ellipse(kx, ky, kr * (1 + q * 0.7) * 1.8, kr * (1 + q * 0.7) * 0.6).stroke({ width: 1.2, color: DESK_DARK, alpha: 0.18 - q * 0.04 });
    }
    // the seam between boards
    g.moveTo(x, by).lineTo(x + w, by).stroke({ width: 2, color: DESK_DARK, alpha: 0.4 });
    g.moveTo(x, by + 2).lineTo(x + w, by + 2).stroke({ width: 1, color: DESK_LIGHT, alpha: 0.35 });
  }
  return g;
}

/**
 * The outline of a sheet with slightly worn edges: x0..x1, y0..y1 in px (y down), `wear`
 * px of jitter, `step` px between edge points. Returns a flat point list for poly().
 */
export function sheetOutline(x0, y0, x1, y1, { wear = 2.5, step = 40, seed = 3 } = {}) {
  const r = rng(seed);
  const pts = [];
  const edge = (ax, ay, bx, by) => {
    const L = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(L / step));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const j = i === 0 ? 0 : (r() - 0.5) * wear * 2;
      const nx = -(by - ay) / L, ny = (bx - ax) / L;
      pts.push(ax + (bx - ax) * t + nx * j, ay + (by - ay) * t + ny * j);
    }
  };
  // a corner is slightly rounded off (a worn sheet)
  const c = wear * 1.5;
  edge(x0 + c, y0, x1 - c, y0);
  edge(x1, y0 + c, x1, y1 - c);
  edge(x1 - c, y1, x0 + c, y1);
  edge(x0, y1 - c, x0, y0 + c);
  return pts;
}

/** A soft drop shadow under a sheet outline: a few offset copies, fading out. */
export function drawShadow(g, pts, off, spread) {
  for (let i = 3; i >= 1; i--) {
    const k = i / 3;
    const moved = pts.map((v, j) => v + (j % 2 ? off * 1.3 : off * 0.7) + (j % 2 ? 1 : 1) * 0);
    g.poly(grow(moved, spread * k), true).fill({ color: SHADOW, alpha: 0.12 });
  }
  return g;
}

/** Grow a convex-ish outline outwards from its centre by d px. */
function grow(pts, d) {
  let cx = 0, cy = 0;
  const n = pts.length / 2;
  for (let i = 0; i < pts.length; i += 2) { cx += pts[i]; cy += pts[i + 1]; }
  cx /= n; cy /= n;
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    const dx = pts[i] - cx, dy = pts[i + 1] - cy, L = Math.hypot(dx, dy) || 1;
    out.push(pts[i] + (dx / L) * d, pts[i + 1] + (dy / L) * d);
  }
  return out;
}

/** A strip of masking tape centred on (x, y), w x h px, rotated by rot, with torn ends. */
export function drawTape(g, x, y, w, h, rot, seed = 1) {
  const r = rng(seed);
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const pts = [];
  const teeth = 5;
  for (let i = 0; i <= teeth; i++) pts.push(...P(-w / 2 + (r() - 0.5) * h * 0.25, -h / 2 + (h * i) / teeth));
  for (let i = 0; i <= teeth; i++) pts.push(...P(w / 2 + (r() - 0.5) * h * 0.25, h / 2 - (h * i) / teeth));
  g.poly(pts, true).fill({ color: 0xf3e7c3, alpha: 0.82 });
  g.poly(pts, true).stroke({ width: 1, color: 0xb9a676, alpha: 0.5 });
  return g;
}

/** A yellow pencil lying at (x, y), `len` px long, rotated by rot. */
export function drawPencil(g, x, y, len, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const t = len * 0.06; // half thickness
  const poly = (list, fill, alpha = 1) => g.poly(list.flatMap(([u, v]) => P(u, v)), true).fill({ color: fill, alpha });
  // shadow
  g.poly([[-len / 2, -t], [len / 2 - len * 0.12, -t], [len / 2, 0], [len / 2 - len * 0.12, t], [-len / 2, t]].flatMap(([u, v]) => P(u + t * 0.6, v + t * 1.2)), true).fill({ color: SHADOW, alpha: 0.25 });
  poly([[-len / 2 + len * 0.08, -t], [len / 2 - len * 0.12, -t], [len / 2 - len * 0.12, t], [-len / 2 + len * 0.08, t]], PENCIL);
  poly([[-len / 2 + len * 0.08, -t * 0.25], [len / 2 - len * 0.12, -t * 0.25], [len / 2 - len * 0.12, t * 0.2], [-len / 2 + len * 0.08, t * 0.2]], 0xd99a12, 0.55);
  poly([[len / 2 - len * 0.12, -t], [len / 2, 0], [len / 2 - len * 0.12, t]], 0xf0cfa0);
  poly([[len / 2 - len * 0.035, -t * 0.3], [len / 2, 0], [len / 2 - len * 0.035, t * 0.3]], UI_INK);
  poly([[-len / 2 + len * 0.03, -t], [-len / 2 + len * 0.08, -t], [-len / 2 + len * 0.08, t], [-len / 2 + len * 0.03, t]], 0xb8b8b0);
  poly([[-len / 2, -t * 0.95], [-len / 2 + len * 0.03, -t], [-len / 2 + len * 0.03, t], [-len / 2, t * 0.95]], 0xe8909a);
  return g;
}

/** A coffee-cup ring stain centred on (x, y), radius r. */
export function drawCoffeeRing(g, x, y, r, seed = 2) {
  const R = rng(seed);
  for (let i = 0; i < 2; i++) {
    const a0 = R() * 6, a1 = a0 + 4.2 + R() * 1.8;
    g.moveTo(x + Math.cos(a0) * r * (1 - i * 0.05), y + Math.sin(a0) * r * (1 - i * 0.05));
    g.arc(x, y, r * (1 - i * 0.05), a0, a1).stroke({ width: r * (0.07 - i * 0.03), color: 0x6b3d1c, alpha: 0.22 - i * 0.06 });
  }
  return g;
}

/** A pink eraser at (x, y), w px wide, rotated. */
export function drawEraser(g, x, y, w, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  const h = w * 0.42;
  const box = (u0, v0, u1, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)].flat();
  g.poly(box(-w / 2 + 4, -h / 2 + 6, w / 2 + 4, h / 2 + 6), true).fill({ color: SHADOW, alpha: 0.22 });
  g.poly(box(-w / 2, -h / 2, w / 2, h / 2), true).fill({ color: 0xec8e98 });
  g.poly(box(-w * 0.1, -h / 2, w * 0.3, h / 2), true).fill({ color: 0x3f6fb0 });
  g.poly(box(-w / 2, -h / 2, w / 2, h / 2), true).stroke({ width: 1.5, color: REDPEN, alpha: 0.3 });
  return g;
}

/**
 * Desk props for an empty rectangle (screen px): a pencil, a coffee ring, an eraser, picked
 * by what fits. Deterministic for a given seed.
 */
export function drawProps(g, x, y, w, h, seed = 5) {
  const r = rng(seed);
  if (w < 120 || h < 60) return g;
  const big = Math.min(w, h * 3);
  if (h > 140) drawCoffeeRing(g, x + w * (0.72 + r() * 0.12), y + h * (0.35 + r() * 0.2), Math.min(h * 0.32, w * 0.16), seed);
  drawPencil(g, x + w * 0.38, y + h * (0.55 + r() * 0.2), Math.min(big * 0.55, 360), -0.25 + r() * 0.2);
  if (w > 360 && h > 90) drawEraser(g, x + w * 0.12, y + h * 0.3, Math.min(70, w * 0.12), 0.3 + r() * 0.3);
  return g;
}

export { Graphics };
