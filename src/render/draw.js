// The world, drawn in code as an engineering drawing on blueprint paper (Pixi Graphics).
// World metres map to world px with X = x * PPM, Y = -y * PPM (the sim is y-up, the screen
// y-down). Both modes use the same sheet: 'build' shows the snap grid and the build area,
// 'test' hides them and lets the stress colours glow.
import { PPM, INK, INK_DIM, PAPER, PAPER_DEEP, PAPER_LIGHT, GRID_MINOR, GRID_MAJOR, CYAN, AMBER, RED } from '../config.js';
import { MATERIALS } from '../sim/materials.js';
import { bodyLength } from '../sim/vehicles.js';
import { groundLines } from '../sim/sim.js';

export const X = (x) => x * PPM;
export const Y = (y) => -y * PPM;
const M_ = (m) => m * PPM; // metres -> world px (widths)

const lerp = (a, b, t) => a + (b - a) * t;
export function mix(c1, c2, t) {
  t = Math.max(0, Math.min(1, t));
  const r = Math.round(lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t));
  const g = Math.round(lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t));
  const b = Math.round(lerp(c1 & 255, c2 & 255, t));
  return (r << 16) | (g << 8) | b;
}

// The world's tint for the pieces drawn in its deep shade (deck cores, joints, vehicles) and
// for the build grid. Set by the Game; null is the menu's blueprint blue.
let theme = null;
export function setDrawTheme(t) { theme = t || null; }
export function drawTheme() { return theme; }
const deep = () => theme?.paperDeep ?? PAPER_DEEP;

// tester round 2: pale yellow on ice-blue barely read, so the ramp starts at a saturated lime
const LIME = 0xc4f03c;
/** Member colour for a stress ratio (0 = no load, 1 = about to break): ink -> lime -> amber -> red. */
export function stressColor(base, s) {
  if (s <= 0.08) return base;
  if (s < 0.3) return mix(base, LIME, (s - 0.08) / 0.22);
  if (s < 0.62) return mix(LIME, AMBER, (s - 0.3) / 0.32);
  return mix(AMBER, RED, (s - 0.62) / 0.38);
}

/** Loaded members draw thicker: x1 at rest, up to x1.6 near breaking. */
const thick = (s) => 1 + 0.6 * Math.max(0, Math.min(1, (s - 0.3) / 0.7));

// ------------------------------------------------------------ the sheet

/**
 * The blueprint sheet (style A): paper over the rectangle b (metres) with a 1 m / 5 m grid
 * and a printed double border just inside the edge. The caller clips to the worn outline.
 */
export function drawSheet(g, b, theme, part = 'all') {
  g.clear();
  const paper = theme?.paper ?? PAPER;
  const minor = theme?.gridMinor ?? GRID_MINOR, major = theme?.gridMajor ?? GRID_MAJOR;
  const x0 = b.x0, x1 = b.x1, y0 = b.y0, y1 = b.y1;
  // part: 'paper' (fill and border), 'grid' (the background grid alone, which drifts very
  // slowly for parallax) or 'all'
  if (part !== 'grid') g.rect(X(x0) - 20, Y(y1) - 20, X(x1 - x0) + 40, PPM * (y1 - y0) + 40).fill({ color: paper });
  if (part !== 'paper') drawGridLines(g, b, minor, major);
  if (part === 'grid') return;
  // the printed border of the drawing
  const m = 0.18;
  g.rect(X(x0 + m), Y(y1 - m), X(x1 - x0 - 2 * m), PPM * (y1 - y0 - 2 * m)).stroke({ width: 3, color: INK, alpha: 0.55 });
  g.rect(X(x0 + m + 0.1), Y(y1 - m - 0.1), X(x1 - x0 - 2 * m - 0.2), PPM * (y1 - y0 - 2 * m - 0.2)).stroke({ width: 1.2, color: INK, alpha: 0.3 });
}

function drawGridLines(g, b, minor, major) {
  const x0 = b.x0, x1 = b.x1, y0 = b.y0, y1 = b.y1;
  for (let x = Math.ceil(x0); x <= x1; x++) if (x % 5) g.moveTo(X(x), Y(y0)).lineTo(X(x), Y(y1));
  for (let y = Math.ceil(y0); y <= y1; y++) if (y % 5) g.moveTo(X(x0), Y(y)).lineTo(X(x1), Y(y));
  g.stroke({ width: 1.2, color: minor, alpha: 0.45 });
  for (let x = Math.ceil(x0 / 5) * 5; x <= x1; x += 5) g.moveTo(X(x), Y(y0)).lineTo(X(x), Y(y1));
  for (let y = Math.ceil(y0 / 5) * 5; y <= y1; y += 5) g.moveTo(X(x0), Y(y)).lineTo(X(x1), Y(y));
  g.stroke({ width: 2, color: major, alpha: 0.45 });
}

/** The build area (build mode only): brighter grid, snap crosses, a dashed border. */
export function drawGrid(g, level, show) {
  g.clear();
  if (!show) return;
  const a = level.area;
  for (let x = a.x0; x <= a.x1; x++) g.moveTo(X(x), Y(a.y0)).lineTo(X(x), Y(a.y1));
  for (let y = a.y0; y <= a.y1; y++) g.moveTo(X(a.x0), Y(y)).lineTo(X(a.x1), Y(y));
  g.stroke({ width: 1.5, color: theme?.buildGrid ?? GRID_MAJOR, alpha: 0.7 });
  const c = M_(0.07);
  for (let x = a.x0; x <= a.x1; x++) for (let y = a.y0; y <= a.y1; y++) {
    g.moveTo(X(x) - c, Y(y)).lineTo(X(x) + c, Y(y)).moveTo(X(x), Y(y) - c).lineTo(X(x), Y(y) + c);
  }
  g.stroke({ width: 2, color: INK_DIM, alpha: 0.75 });
  dashedRect(g, X(a.x0), Y(a.y1), X(a.x1), Y(a.y0), M_(0.3), M_(0.15));
  g.stroke({ width: 2.5, color: CYAN, alpha: 0.55 });
}

function dashedRect(g, x0, y0, x1, y1, on, off) {
  dashed(g, x0, y0, x1, y0, on, off);
  dashed(g, x1, y0, x1, y1, on, off);
  dashed(g, x1, y1, x0, y1, on, off);
  dashed(g, x0, y1, x0, y0, on, off);
}

function dashed(g, ax, ay, bx, by, on, off) {
  const L = Math.hypot(bx - ax, by - ay);
  if (L < 1e-6) return;
  const ux = (bx - ax) / L, uy = (by - ay) / L;
  for (let d = 0; d < L; d += on + off) {
    const e = Math.min(L, d + on);
    g.moveTo(ax + ux * d, ay + uy * d).lineTo(ax + ux * e, ay + uy * e);
  }
}

// ------------------------------------------------------------ terrain and water

/**
 * 45-degree section hatching inside a polygon (world px), the drawing convention for cut
 * ground. Adds segments to the current path; the caller strokes.
 */
function hatch(g, pts, step) {
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of pts) { lo = Math.min(lo, y + x); hi = Math.max(hi, y + x); }
  // lines x + y = c (screen y is down, so they rise to the right)
  for (let c = Math.ceil(lo / step) * step; c <= hi; c += step) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i], [qx, qy] = pts[(i + 1) % pts.length];
      const a = px + py - c, b = qx + qy - c;
      if ((a < 0) === (b < 0)) continue;
      const t = a / (a - b);
      xs.push(px + (qx - px) * t);
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) g.moveTo(xs[i], c - xs[i]).lineTo(xs[i + 1], c - xs[i + 1]);
  }
}

/** The cut-off bottom of a section: a zigzag "break line". */
function breakLine(g, x0, x1, y) {
  const n = Math.max(2, Math.round((x1 - x0) / M_(1.2)));
  g.moveTo(x0, y);
  for (let i = 1; i <= n; i++) {
    const xa = x0 + ((i - 0.62) * (x1 - x0)) / n, xb = x0 + ((i - 0.38) * (x1 - x0)) / n;
    g.lineTo(xa, y).lineTo(xa + M_(0.12), y - M_(0.25)).lineTo(xb - M_(0.12), y + M_(0.25)).lineTo(xb, y);
  }
  g.lineTo(x1, y);
}

/** Banks, rocks and pillars under raised anchors, drawn as hatched cross-sections. */
export function drawTerrain(g, level, theme) {
  g.clear();
  const lines = groundLines(level);
  // the section is cut off below the water line (and below the deepest ground point)
  const floor = Math.min(level.water - 2.4, ...lines.slice(0, 2).flat().map((p) => p[1] - 0.6));
  const px = (p) => [X(p[0]), Y(p[1])];
  const bank = (line) => [...line, [line[line.length - 1][0], floor], [line[0][0], floor]].map(px);
  const shapes = [bank(lines[0]), bank(lines[1]), ...(level.terrain.rocks || []).map((r) => r.map(px))];
  // pillars under anchors that float above the ground
  for (const [ax, ay] of level.anchors) {
    const top = surfaceAt(lines, ax);
    if (ay <= top + 0.05) continue;
    const bottom = top > -1e8 ? top : floor;
    shapes.push([[X(ax - 0.3), Y(ay + 0.1)], [X(ax + 0.3), Y(ay + 0.1)], [X(ax + 0.3), Y(bottom)], [X(ax - 0.3), Y(bottom)]]);
  }
  for (const s of shapes) g.poly(s.flat(), true).fill({ color: theme?.paperDeep ?? PAPER_DEEP, alpha: 0.75 });
  for (const s of shapes) hatch(g, s, M_(0.32));
  g.stroke({ width: 1.5, color: theme?.hatch ?? INK_DIM, alpha: 0.5 });
  // outlines: the ground surface heavy, the cut-off bottom as a break line
  for (const s of shapes) {
    g.moveTo(s[0][0], s[0][1]);
    for (let i = 1; i < s.length; i++) g.lineTo(s[i][0], s[i][1]);
    g.closePath();
  }
  g.stroke({ width: 2.5, color: INK, alpha: 0.85, join: 'round' });
  for (const line of lines.slice(0, 2)) {
    g.moveTo(X(line[0][0]), Y(line[0][1]));
    for (let i = 1; i < line.length; i++) g.lineTo(X(line[i][0]), Y(line[i][1]));
  }
  g.stroke({ width: 5, color: INK, join: 'round', cap: 'round' });
  for (const line of lines.slice(0, 2)) breakLine(g, X(line[0][0]) - M_(1), X(line[line.length - 1][0]), Y(floor));
  g.stroke({ width: 2, color: INK, alpha: 0.7 });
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

/** Water: a tinted band with moving wave lines and a water-level mark. t: seconds. */
export function drawWater(g, level, b, t, theme) {
  g.clear();
  const top = level.water;
  const x0 = b.x0 - 2, x1 = b.x1 + 2;
  g.rect(X(x0), Y(top), X(x1 - x0), PPM * 40).fill({ color: theme?.water ?? PAPER_LIGHT, alpha: 0.6 });
  for (let i = 0; i < 3; i++) {
    const amp = 0.08 - i * 0.02;
    for (let x = x0; x <= x1; x += 0.5) {
      const y = top - i * 0.55 + amp * Math.sin(x * 1.3 + t * (1.6 - i * 0.3) + i * 2);
      if (x === x0) g.moveTo(X(x), Y(y));
      else g.lineTo(X(x), Y(y));
    }
    g.stroke({ width: i ? 1.5 : 2.5, color: INK, alpha: i ? 0.35 : 0.8 });
  }
  // the water-level symbol: an inverted triangle on the surface with two short lines under it
  const lines = groundLines(level);
  const wx = (lines[0][lines[0].length - 1][0] + lines[1][0][0]) / 2;
  const s = 0.32;
  g.poly([X(wx - s), Y(top + s * 1.1), X(wx + s), Y(top + s * 1.1), X(wx), Y(top + 0.02)], true).stroke({ width: 2, color: INK, alpha: 0.8 });
  g.moveTo(X(wx - s * 0.8), Y(top - 0.18)).lineTo(X(wx + s * 0.8), Y(top - 0.18))
    .moveTo(X(wx - s * 0.45), Y(top - 0.34)).lineTo(X(wx + s * 0.45), Y(top - 0.34)).stroke({ width: 2, color: INK, alpha: 0.6 });
}

// ------------------------------------------------------------ bridge

/**
 * One member from (x1,y1) to (x2,y2) in metres. s: stress ratio 0..1.
 * opts: { ghost, slack, alpha, glow }.
 */
export function drawMember(g, mat, x1, y1, x2, y2, s = 0, opts = {}) {
  const M = MATERIALS[mat];
  const alpha = opts.alpha ?? 1;
  // a member being drawn in, like a pen stroke: only the first `progress` of it so far
  if (opts.progress != null && opts.progress < 1) {
    const k = Math.max(0.02, opts.progress);
    x2 = x1 + (x2 - x1) * k; y2 = y1 + (y2 - y1) * k;
  }
  const ax = X(x1), ay = Y(y1), bx = X(x2), by = Y(y2);
  const dx = bx - ax, dy = by - ay;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  if (opts.ghost) {
    // construction lines: thin, dashed, long dash + short dash
    dashed(g, ax, ay, bx, by, M_(0.35), M_(0.14));
    g.stroke({ width: M_(opts.width ?? 0.05), color: opts.color ?? INK, alpha: alpha, cap: 'round' });
    return;
  }
  const c = stressColor(M.blue, s);
  const k = thick(s);
  // glow: a soft wide stroke under a member that works hard
  if (s > 0.3 && opts.glow !== false) {
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: M_(M.road ? 0.62 : 0.4), color: c, alpha: alpha * (0.1 + 0.3 * Math.min(1, s)), cap: 'round' });
  }
  if (M.road) {
    // a deck in section: two edges, a filled core, end ticks; steel deck adds cross-hatching
    const hw = M_(mat === 'deck' ? 0.15 : 0.12);
    g.poly([ax + nx * hw, ay + ny * hw, bx + nx * hw, by + ny * hw, bx - nx * hw, by - ny * hw, ax - nx * hw, ay - ny * hw], true)
      .fill({ color: deep(), alpha: alpha * 0.95 });
    g.moveTo(ax + nx * hw, ay + ny * hw).lineTo(bx + nx * hw, by + ny * hw)
      .moveTo(ax - nx * hw, ay - ny * hw).lineTo(bx - nx * hw, by - ny * hw);
    if (mat === 'deck') {
      const n = Math.max(2, Math.round(L / M_(0.28)));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        g.moveTo(ax + dx * t - nx * hw, ay + dy * t - ny * hw).lineTo(ax + dx * t + ux * hw * 1.4 + nx * hw, ay + dy * t + uy * hw * 1.4 + ny * hw);
      }
    }
    g.stroke({ width: M_(0.05) * k, color: c, alpha, cap: 'butt' });
    // the drivable surface: a dashed centre line, like a road marking (tester round 1: which
    // members are road wasn't clear)
    dashed(g, ax + ux * M_(0.12), ay + uy * M_(0.12), bx, by, M_(0.2), M_(0.16));
    g.stroke({ width: M_(0.04), color: c, alpha: alpha * 0.85 });
    return;
  }
  if (M.spring) {
    const amp = M_(0.15);
    g.moveTo(ax, ay);
    const n = 10;
    for (let i = 1; i < n; i++) {
      const t = i / n, side = i % 2 ? 1 : -1;
      g.lineTo(ax + dx * t + nx * amp * side, ay + dy * t + ny * amp * side);
    }
    g.lineTo(bx, by).stroke({ width: M_(0.05) * k, color: c, alpha, join: 'round' });
    return;
  }
  if (M.rope) {
    const w = M_(mat === 'cable' ? 0.06 : 0.045) * k;
    if (opts.slack > 0.02) {
      // a slack rope sags (a parabola is close enough to a catenary here)
      const depth = opts.slack * PPM * 0.6;
      g.moveTo(ax, ay);
      for (let i = 1; i <= 12; i++) {
        const t = i / 12;
        g.lineTo(ax + dx * t, ay + dy * t + 4 * t * (1 - t) * depth);
      }
      g.stroke({ width: w, color: c, alpha });
    } else if (mat === 'cable') {
      g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: w, color: c, alpha });
    } else {
      dashed(g, ax, ay, bx, by, M_(0.22), M_(0.1));
      g.stroke({ width: w, color: c, alpha });
    }
    return;
  }
  if (mat === 'steel') {
    // a steel member: two flanges with a light web between
    const hw = M_(0.08);
    g.poly([ax + nx * hw, ay + ny * hw, bx + nx * hw, by + ny * hw, bx - nx * hw, by - ny * hw, ax - nx * hw, ay - ny * hw], true)
      .fill({ color: c, alpha: alpha * 0.28 });
    g.moveTo(ax + nx * hw, ay + ny * hw).lineTo(bx + nx * hw, by + ny * hw)
      .moveTo(ax - nx * hw, ay - ny * hw).lineTo(bx - nx * hw, by - ny * hw)
      .stroke({ width: M_(0.04) * k, color: c, alpha });
    return;
  }
  // timber beam: one firm line
  g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: M_(0.09) * k, color: c, alpha, cap: 'round' });
}

/** A joint: a hollow pin. Anchors: a red pin with a centre mark. */
export function drawJoint(g, x, y, anchor, r = 0.13) {
  const px = X(x), py = Y(y);
  if (anchor) {
    g.circle(px, py, M_(r * 1.45)).fill({ color: RED }).stroke({ width: M_(0.04), color: INK });
    const c = M_(r * 0.8);
    g.moveTo(px - c, py).lineTo(px + c, py).moveTo(px, py - c).lineTo(px, py + c).stroke({ width: M_(0.03), color: INK });
    return;
  }
  g.circle(px, py, M_(r)).fill({ color: deep() }).stroke({ width: M_(0.04), color: INK });
}

/** A balloon tied to (x, y). bob: a small sway. */
export function drawBalloon(g, x, y, bob = 0) {
  const px = X(x), py = Y(y);
  const bx = px + bob * 6, by = py - PPM * 1.5;
  g.moveTo(px, py).bezierCurveTo(px, py - PPM * 0.5, bx, by + PPM * 0.8, bx, by + PPM * 0.43).stroke({ width: M_(0.03), color: INK, alpha: 0.85 });
  g.ellipse(bx, by, PPM * 0.36, PPM * 0.43).fill({ color: deep(), alpha: 0.9 }).stroke({ width: M_(0.05), color: 0xffa3b8 });
  g.moveTo(bx - PPM * 0.2, by - PPM * 0.05).arc(bx, by, PPM * 0.2, Math.PI, Math.PI * 1.45).stroke({ width: M_(0.03), color: 0xffa3b8, alpha: 0.8 });
}

// ------------------------------------------------------------ vehicles

const ACCENT = { car: CYAN, van: 0x9fd0ff, bus: AMBER, truck: 0xb8ffd2 };

/** Draw a vehicle from its wheel particles (metres) and its spec, as a line drawing. */
export function drawVehicle(g, W, veh, angle) {
  const [wr, wf] = veh.nodes;
  const v = veh.spec;
  const rx = W.x[wr], ry = W.y[wr], fx = W.x[wf], fy = W.y[wf];
  let ux = fx - rx, uy = fy - ry;
  const L = Math.hypot(ux, uy) || 1;
  ux /= L; uy /= L;
  const nx = -uy, ny = ux; // up, in metres
  const ox = (rx + fx) / 2, oy = (ry + fy) / 2;
  const P = (lx, ly) => [X(ox + ux * lx + nx * ly), Y(oy + uy * lx + ny * ly)];
  const half = bodyLength(v) / 2;
  const top = v.roof + 0.15;
  const accent = ACCENT[v.key] || CYAN;
  const body = bodyShape(v.key, half, top).map(([a, b]) => P(a, b)).flat();
  g.poly(body, true).fill({ color: deep(), alpha: 0.92 }).stroke({ width: M_(0.05), color: INK, join: 'round' });
  for (const win of windows(v.key, half, top)) g.poly(win.map(([a, b]) => P(a, b)).flat(), true).stroke({ width: M_(0.03), color: INK, alpha: 0.75, join: 'round' });
  // an accent stripe along the body
  const [s0x, s0y] = P(-half + 0.1, top * 0.32), [s1x, s1y] = P(half - 0.1, top * 0.32);
  g.moveTo(s0x, s0y).lineTo(s1x, s1y).stroke({ width: M_(0.06), color: accent });
  // wheels: rim, hub, spokes (trig is fine here: drawing never feeds back into the sim)
  for (const [wx, wy] of [[rx, ry], [fx, fy]]) {
    const cx = X(wx), cy = Y(wy), r = v.wheel * PPM;
    g.circle(cx, cy, r).fill({ color: deep() }).stroke({ width: M_(0.05), color: INK });
    g.circle(cx, cy, r * 0.32).stroke({ width: M_(0.03), color: INK });
    for (let i = 0; i < 3; i++) {
      const a = angle + (i * Math.PI * 2) / 3;
      g.moveTo(cx + Math.cos(a) * r * 0.32, cy + Math.sin(a) * r * 0.32).lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85);
    }
    g.stroke({ width: M_(0.03), color: INK, alpha: 0.8 });
  }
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

// ------------------------------------------------------------ dimension lines

/**
 * A dimension line between two points (world px), offset sideways by `off` px: extension
 * lines, a measure line with arrowheads. Returns the label position (the caller adds text).
 */
export function drawDimension(g, ax, ay, bx, by, off, color = INK, width = 2) {
  const L = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux;
  const pa = [ax + nx * off, ay + ny * off], pb = [bx + nx * off, by + ny * off];
  const ext = Math.sign(off) * 8;
  g.moveTo(ax + nx * Math.sign(off) * 4, ay + ny * Math.sign(off) * 4).lineTo(pa[0] + nx * ext, pa[1] + ny * ext)
    .moveTo(bx + nx * Math.sign(off) * 4, by + ny * Math.sign(off) * 4).lineTo(pb[0] + nx * ext, pb[1] + ny * ext)
    .moveTo(pa[0], pa[1]).lineTo(pb[0], pb[1]).stroke({ width, color, alpha: 0.9 });
  const ah = Math.min(14, L / 4), aw = ah * 0.4;
  g.poly([pa[0], pa[1], pa[0] + ux * ah + nx * aw, pa[1] + uy * ah + ny * aw, pa[0] + ux * ah - nx * aw, pa[1] + uy * ah - ny * aw], true).fill({ color });
  g.poly([pb[0], pb[1], pb[0] - ux * ah + nx * aw, pb[1] - uy * ah + ny * aw, pb[0] - ux * ah - nx * aw, pb[1] - uy * ah - ny * aw], true).fill({ color });
  return { x: (pa[0] + pb[0]) / 2 + nx * 14 * Math.sign(off), y: (pa[1] + pb[1]) / 2 + ny * 14 * Math.sign(off), angle: Math.atan2(uy, ux) };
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
        stick: !!opt.stick,
        tick: !!opt.tick,
        rot: Math.random() * 6.28,
        spin: (Math.random() - 0.5) * 14,
      });
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(g) {
    for (const p of this.list) {
      const a = Math.min(1, (1 - p.age / p.life) * 1.5);
      const cx = X(p.x), cy = Y(p.y), s = p.size * PPM;
      if (p.tick) {
        // confetti shaped like a dimension mark: a short line with an end tick at each end
        const dx = Math.cos(p.rot) * s, dy = Math.sin(p.rot) * s, ex = -dy * 0.45, ey = dx * 0.45;
        g.moveTo(cx - dx, cy - dy).lineTo(cx + dx, cy + dy)
          .moveTo(cx - dx - ex, cy - dy - ey).lineTo(cx - dx + ex, cy - dy + ey)
          .moveTo(cx + dx - ex, cy + dy - ey).lineTo(cx + dx + ex, cy + dy + ey)
          .stroke({ width: M_(0.035), color: p.color, alpha: a, cap: 'round' });
      } else if (p.stick) {
        // splinters: short spinning line fragments
        const dx = Math.cos(p.rot) * s, dy = Math.sin(p.rot) * s;
        g.moveTo(cx - dx, cy - dy).lineTo(cx + dx, cy + dy).stroke({ width: M_(0.045), color: p.color, alpha: a, cap: 'round' });
      } else {
        g.circle(cx, cy, s * 0.6).stroke({ width: M_(0.03), color: p.color, alpha: a });
      }
    }
  }
}

export { PAPER };
