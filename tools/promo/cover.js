// cover.js: one CrazyGames cover, drawn with the game's own code: the blueprint sheet, its
// grid and scenery, the section terrain, members, joints and vehicles, and frames of the
// real simulation. cover.html?c=A|B|C&w=1920&h=1080 (add &tick=N to try another sim frame).
// Rules: the title is the only text; the top-left corner stays clear for the portal's badge.
import { Application, Container, Graphics, Text } from 'pixi.js';
import fontUrl from '../../src/fonts/KenneyFutureNarrow.ttf?url';
import { LEVELS } from '../../src/levels/levels.js';
import { createWorld, stepWorld, parseBridge } from '../../src/sim/sim.js';
import { drawSheet, drawTerrain, drawWater, drawMember, drawJoint, drawVehicle, setDrawTheme, X, Y } from '../../src/render/draw.js';
import { drawTape, drawPencil, drawShadow } from '../../src/render/desk.js';
import { Scenery } from '../../src/render/scenery.js';
import { themeOf } from '../../src/render/themes.js';
import { PPM, INK, RED, AMBER } from '../../src/config.js';

const q = new URLSearchParams(location.search);
const C = q.get('c') || 'A';
const W = +q.get('w') || 1920, H = +q.get('h') || 1080;
const aspect = W / H > 1.3 ? 'landscape' : W / H < 0.8 ? 'portrait' : 'square';

const NAVY = 0x0b1d38, CREAM = 0xf6f0de;
const theme = themeOf(0); // the Creek blueprint: the game's signature blue
setDrawTheme(theme);

// L19 Iron Truss: a 12 m truss under a truck. Its steel swapped for beams, it gives way
// with the truck on the span: a real collapse, frozen.
const LEVEL = LEVELS[18];
const STRONG = LEVEL.ref;
const WEAK = LEVEL.ref.replace(/steel/g, 'beam');

/** Run the real simulation of `bridge` for `ticks` frames. */
function simulate(bridge, ticks) {
  const w = createWorld(LEVEL, parseBridge(bridge));
  for (let i = 0; i < ticks && !w.result; i++) stepWorld(w);
  return w;
}

/** Ticks until the truck's front wheel reaches x (metres), on the strong bridge. */
function ticksToFront(x) {
  const w = createWorld(LEVEL, parseBridge(STRONG));
  for (let i = 0; i < 60 * 20; i++) {
    stepWorld(w);
    const v = w.vehicles[0];
    if (w.x[v.nodes[1]] >= x) return i;
  }
  return 0;
}

// ------------------------------------------------------------------ drawing a world frame

/**
 * One view of the level into `root`: the sheet (no printed border), the sky, the section,
 * water, the bridge and the truck. view: metres { x0, x1, y0, y1 } mapped onto the px rect.
 */
function drawWorld(root, w, view, rect, opts = {}) {
  const z = Math.min(rect.w / ((view.x1 - view.x0) * PPM), rect.h / ((view.y1 - view.y0) * PPM));
  const world = new Container();
  world.scale.set(z);
  const cx = (view.x0 + view.x1) / 2, cy = (view.y0 + view.y1) / 2;
  world.position.set(rect.x + rect.w / 2 - X(cx) * z, rect.y + rect.h / 2 - Y(cy) * z);
  root.addChild(world);
  // the whole canvas in metres, and a margin: the sheet runs off every edge (no border)
  const m0 = { x: (0 - world.x) / z / PPM, y: -(0 - world.y) / z / PPM };
  const m1 = { x: (W - world.x) / z / PPM, y: -(H - world.y) / z / PPM };
  const sheet = { x0: m0.x - 2, x1: m1.x + 2, y0: m1.y - 2, y1: m0.y + 2 };
  const g = (parent = world) => parent.addChild(new Graphics());
  g().rect(X(sheet.x0), Y(sheet.y1), X(sheet.x1 - sheet.x0), PPM * (sheet.y1 - sheet.y0)).fill({ color: theme.paper });
  drawSheet(g(), sheet, theme, 'grid');
  const sc = new Scenery(LEVEL, theme, view, sheet, false);
  const sky = g();
  sc.sky(sky, 4);
  if (opts.flash) {
    // the red flash of the first break (the game flashes the screen red there)
    const fx = g();
    for (let i = 7; i > 0; i--) fx.circle(X(opts.flash.x), Y(opts.flash.y), PPM * (0.5 + i * 0.75)).fill({ color: RED, alpha: 0.05 });
  }
  drawTerrain(g(), LEVEL, theme);
  const water = g();
  drawWater(water, LEVEL, sheet, 4, theme);
  const segs = w.members.filter((m) => !m.broken).map((m) => [w.x[m.a], w.y[m.a], w.x[m.b], w.y[m.b]]);
  sc.water(water, 4, segs, false);
  const front = g();
  sc.front(front, 4, null);
  // the bridge as the test draws it, stress colours and all
  const br = g();
  for (const m of w.members) {
    if (m.broken) continue;
    let s = opts.calm ? 0 : m.stress;
    if (opts.stress) s = opts.stress(m, s);
    const x1 = w.x[m.a], y1 = w.y[m.a], x2 = w.x[m.b], y2 = w.y[m.b];
    const slack = m.rope ? Math.max(0, m.rest - Math.hypot(x2 - x1, y2 - y1)) : 0;
    drawMember(br, m.mat, x1, y1, x2, y2, s, { slack });
  }
  for (let i = 0; i < w.n; i++) {
    const k = w.kind[i];
    if (k === 'joint' || k === 'anchor') drawJoint(br, w.x[i], w.y[i], k === 'anchor');
  }
  const veh = g();
  // opts.truck: a lighter body than the game's navy, so it reads against the blueprint
  if (opts.truck != null) setDrawTheme({ ...theme, paperDeep: opts.truck });
  w.vehicles.forEach((v) => drawVehicle(veh, w, v, 0.6));
  setDrawTheme(theme);
  const fx = g();
  opts.after?.(fx, w);
  return { world, z, sheet };
}

/** A splash where something hits the water: a crown of drops and rings on the surface. */
function splash(g, x, size = 1) {
  const y = LEVEL.water;
  for (let i = 0; i < 3; i++) g.ellipse(X(x), Y(y), PPM * size * (0.7 + i * 0.55), PPM * size * (0.12 + i * 0.05)).stroke({ width: 4 - i, color: INK, alpha: 0.85 - i * 0.22 });
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.12 + (0.76 * i) / 8);
    const r0 = 0.35 * size, r1 = (1.1 + (i % 3) * 0.35) * size;
    g.moveTo(X(x + Math.cos(a) * r0), Y(y + Math.sin(a) * r0 * 0.6)).lineTo(X(x + Math.cos(a) * r1), Y(y + Math.sin(a) * r1));
  }
  g.stroke({ width: 4, color: INK, cap: 'round', alpha: 0.9 });
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (0.1 + (0.8 * i) / 10), r = (1.5 + ((i * 7) % 5) * 0.18) * size;
    g.circle(X(x + Math.cos(a) * r), Y(y + Math.sin(a) * r * 1.05), PPM * 0.07 * size * (1 + (i % 2))).fill({ color: INK });
  }
}

/** A crack mark across a member: a red zigzag and a pulse ring, like the game's break marks. */
function crack(g, m, w, ring = true) {
  const x1 = w.x[m.a], y1 = w.y[m.a], x2 = w.x[m.b], y2 = w.y[m.b];
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const pts = [-0.42, 0.24, -0.1, -0.24, 0.12, 0.26, 0.38].map((o, i) => [cx + ux * (i - 3) * 0.05 + nx * o * 0.6, cy + uy * (i - 3) * 0.05 + ny * o * 0.6]);
  g.moveTo(X(pts[0][0]), Y(pts[0][1]));
  for (const p of pts.slice(1)) g.lineTo(X(p[0]), Y(p[1]));
  g.stroke({ width: 6, color: CREAM, cap: 'round', join: 'miter' });
  if (ring) for (let i = 0; i < 3; i++) g.circle(X(cx), Y(cy), PPM * (0.55 + i * 0.32)).stroke({ width: 5 - i * 1.4, color: RED, alpha: 0.9 - i * 0.28 });
  return { x: cx, y: cy };
}

/** Speed lines behind a vehicle, in ink. */
function speedLines(g, w, v, n = 4) {
  const [wr] = v.nodes;
  const x = w.x[wr] - 0.9, y = w.y[wr] + 0.35;
  for (let i = 0; i < n; i++) g.moveTo(X(x - 0.2 - (i % 2) * 0.4), Y(y + i * 0.33)).lineTo(X(x - 1.3 - (i % 2) * 0.5), Y(y + i * 0.33));
  g.stroke({ width: 4, color: INK, cap: 'round', alpha: 0.7 });
}

// ------------------------------------------------------------------ the title

/**
 * The title in the game's drafting font with a heavy navy outline: THIS BRIDGE in cream, WILL
 * COLLAPSE in stress red, the letters of COLLAPSE sagging like a failing deck. lines: rows of
 * words; every row shares one font size, and the whole block is fitted into box.
 */
function title(root, box, lines, opts = {}) {
  const size = 200, outline = Math.round(size * 0.2);
  // track: the gap added between letters, space: a word gap (both in font sizes)
  const { track = 0.07, space = 0.42, scale = null, dry = false, maxRight = 0.985 } = opts;
  const mk = (ch, color) => {
    const t = new Text({ text: ch, style: { fontFamily: 'Drafting', fontSize: size, fill: color, stroke: { color: NAVY, width: outline, join: 'round' }, dropShadow: { color: NAVY, alpha: 0.7, distance: Math.round(size * 0.07), angle: Math.PI / 2, blur: 0 } } });
    t.anchor.set(0.5, 0.5);
    return t;
  };
  const block = new Container();
  const rows = [];
  let y = 0;
  for (const row of lines) {
    const c = new Container();
    let x = 0;
    const letters = [];
    for (const ch of row) {
      if (ch === ' ') { x += size * space; letters.push(null); continue; }
      const red = row !== 'THIS BRIDGE' && !row.startsWith('THIS');
      const t = mk(ch, red ? RED : CREAM);
      const adv = t.width - outline * 0.95 + size * track;
      t.x = x + adv / 2; t.y = size * 0.6;
      x += adv;
      c.addChild(t);
      letters.push(t);
    }
    // the sag: the word COLLAPSE dips toward its middle and tilts outwards from it
    const i0 = row.indexOf('COLLAPSE');
    if (i0 >= 0) for (let i = 0; i < 8; i++) {
      const t = letters[i0 + i];
      const k = i / 7, d = Math.sin(k * Math.PI);
      t.y += d * size * 0.16;
      t.rotation = (k - 0.5) * 0.24;
    }
    c.w = x;
    c.y = y;
    y += size * 1.12;
    rows.push(c);
    block.addChild(c);
  }
  const bw = Math.max(...rows.map((r) => r.w));
  for (const r of rows) r.x = (bw - r.w) / 2;
  const bh = y + size * 0.15;
  const fit = Math.min(box.w / bw, box.h / bh);
  if (dry) return { k: fit, bw, bh };
  const k = scale ?? fit;
  block.scale.set(k);
  // centred on the box; a scaled-up title keeps the box's top and stays inside the right edge
  let bx = box.x + (box.w - bw * k) / 2, by = box.y + (box.h - bh * k) / 2;
  if (scale != null) {
    by = box.y + (box.h - bh * fit) / 2;
    bx = Math.min(bx, W * maxRight - bw * k);
  }
  block.position.set(bx, by);
  root.addChild(block);
  window.titleRect = { x: bx / W, y: by / H, w: (bw * k) / W, h: (bh * k) / H, k };
  return block;
}

// ------------------------------------------------------------------ layouts

const px = (r) => ({ x: r.x * W, y: r.y * H, w: r.w * W, h: r.h * H });
const TWO = ['THIS BRIDGE', 'WILL COLLAPSE'], THREE = ['THIS BRIDGE', 'WILL', 'COLLAPSE'];
// the title per aspect: a box clear of the top-left badge, and its rows
const TITLE = {
  landscape: { box: { x: 0.19, y: 0.035, w: 0.78, h: 0.35 }, lines: TWO },
  portrait: { box: { x: 0.08, y: 0.075, w: 0.84, h: 0.33 }, lines: THREE },
  square: { box: { x: 0.15, y: 0.06, w: 0.82, h: 0.3 }, lines: TWO },
};
// the final (F): the title's growth over A, its tighter tracking, the truck's lighter body
const TITLE_GROW = 1.3, TRACK = +(q.get('track') ?? -0.1);
const TRUCK = q.get('truck') ? parseInt(q.get('truck'), 16) : 0xffd27a;
/** A view (metres) centred on (cx, cy), `span` wide, its height from the rect's shape. */
const viewOf = (rect, cx, cy, span) => {
  const h = (span * rect.h) / rect.w;
  return { x0: cx - span / 2, x1: cx + span / 2, y0: cy - h / 2, y1: cy + h / 2 };
};

// the final's views sit lower than A's, under the bigger title
const FINAL_VIEW = {
  landscape: (r) => viewOf(r, 4.6, -0.6, 17.5),
  portrait: (r) => viewOf(r, 4.3, -1.1, 10.5),
  square: (r) => viewOf(r, 4.4, -1.2, 12.5),
};

function pencil(root, x, y, len, rot) {
  // a pencil lying across a corner, off the edge: the drafting desk, without a border
  const g = root.addChild(new Graphics());
  const s = Math.min(W, H) / 1080;
  drawPencil(g, x * W, y * H, len * s, rot);
}

function tape(root) {
  const g = root.addChild(new Graphics());
  const s = Math.min(W, H) / 1080;
  drawTape(g, W - 60 * s, 46 * s, 220 * s, 64 * s, 0.75, 2);
}

/** A torn edge through pts (px): the paper fringe in cream with a soft shadow beside it. */
function tear(root, pts) {
  const e = root.addChild(new Graphics());
  for (let i = 3; i > 0; i--) {
    e.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) e.lineTo(p[0], p[1]);
    e.stroke({ width: Math.max(6, W / 240) + i * 8, color: NAVY, alpha: 0.12, join: 'round' });
  }
  e.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) e.lineTo(p[0], p[1]);
  e.stroke({ width: Math.max(6, W / 240), color: CREAM, join: 'miter' });
}
const jag = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, (i % 2 ? 1 : -1) * (7 + ((i * 37) % 9)) * Math.max(0.7, Math.min(W, H) / 900)));

/** Members that snapped hang as halves: red, like the game's break marks. */
const redHalves = (m, s) => (m.half ? 1 : Math.max(s, s > 0.55 ? 1 : s));

function collapseFx(g, w) {
  // debris falling and the splash under the truck
  const v = w.vehicles[0];
  const tx = (w.x[v.nodes[0]] + w.x[v.nodes[1]]) / 2;
  [tx - 1.4, tx + 0.9, tx + 2.2].forEach((x, i) => {
    const y = LEVEL.water + 1.0 + ((i * 5) % 3) * 0.8;
    g.moveTo(X(x - 0.35), Y(y + 0.2)).lineTo(X(x + 0.35), Y(y - 0.15)).stroke({ width: 9, color: INK, cap: 'round' });
    g.moveTo(X(x - 0.22), Y(y + 0.75)).lineTo(X(x - 0.22), Y(y + 1.3)).moveTo(X(x + 0.2), Y(y + 0.7)).lineTo(X(x + 0.2), Y(y + 1.1)).stroke({ width: 3, color: INK, alpha: 0.6, cap: 'round' });
  });
  splash(g, tx + 0.3, 1.3);
}

async function main() {
  const face = new FontFace('Drafting', `url(${fontUrl})`);
  document.fonts.add(await face.load());
  const app = new Application();
  await app.init({ width: W, height: H, background: theme.paper, antialias: true, preference: 'webgl', preserveDrawingBuffer: true, resolution: 1 });
  document.body.appendChild(app.canvas);
  const root = app.stage;
  const tick = q.get('tick');
  const T = TITLE[aspect];
  let titleBox = T.box, lines = T.lines;
  const full = { x: 0, y: 0, w: W, h: H };

  if (C === 'A' || C === 'F') {
    // A: the moment of collapse: the deck snaps under the truck, red members, a splash.
    // F, the final: A with a lighter truck and a title 30% bigger, its letters set tighter.
    const w = simulate(WEAK, tick ? +tick : 195);
    const v = C === 'F' ? FINAL_VIEW[aspect](full) : { landscape: viewOf(full, 4.6, -1.0, 17), portrait: viewOf(full, 4.3, -2.6, 10.5), square: viewOf(full, 4.4, -1.9, 12.5) }[aspect];
    drawWorld(root, w, v, full, { flash: w.firstBreak, stress: redHalves, after: collapseFx, truck: C === 'F' ? TRUCK : null });
    pencil(root, 0.86, 0.95, 520, -0.42);
  } else if (C === 'B') {
    // B: a fine truss in calm white ink with one member cracking red; the truck is about to
    // roll on
    const w = simulate(STRONG, tick ? +tick : ticksToFront(-0.3));
    let pick = null, best = 1e9;
    for (const m of w.members) {
      if (m.broken || m.half || m.mat === 'road') continue;
      const mx = (w.x[m.a] + w.x[m.b]) / 2, my = (w.y[m.a] + w.y[m.b]) / 2;
      const d = Math.abs(mx - 7) + Math.abs(my + 0.9) * 2;
      if (d < best) { best = d; pick = m; }
    }
    // the scene sits low, so the truck on the bank stays under the title
    const v = { landscape: viewOf(full, 3.9, 1.0, 22), portrait: viewOf(full, 3.6, 2.3, 13), square: viewOf(full, 4.3, 1.5, 16) }[aspect];
    drawWorld(root, w, v, full, {
      stress: (m) => (m === pick ? 1 : 0),
      after: (g, ww) => { crack(g, pick, ww); speedLines(g, ww, ww.vehicles[0], 3); },
    });
    pencil(root, 0.86, 0.95, 520, -0.42);
  } else {
    // C: plan vs reality. The same bridge as drawn (calm) and as the truck finds it, on two
    // halves of one torn sheet.
    const before = simulate(STRONG, ticksToFront(-0.6));
    const after = simulate(WEAK, tick ? +tick : 195);
    let ra, rb, pts;
    if (aspect === 'portrait') {
      // plan on top, the title across the middle, the collapse below
      ra = { x: 0, y: 0, w: W, h: H * 0.4 };
      rb = { x: 0, y: H * 0.6, w: W, h: H * 0.4 };
      titleBox = { x: 0.07, y: 0.395, w: 0.86, h: 0.25 };
      pts = jag(18, (t, j) => [t * W, H * 0.4 + j]);
      const pts2 = jag(18, (t, j) => [t * W, H * 0.62 + j]);
      const top = root.addChild(new Container()), bot = root.addChild(new Container());
      drawWorld(top, before, viewOf(ra, 5.3, -0.4, 15), ra, { calm: true });
      // the band between: a strip of the sheet, darker, for the title
      const mid = root.addChild(new Graphics()).rect(0, H * 0.4, W, H * 0.22).fill({ color: NAVY, alpha: 0.35 });
      drawWorld(bot, after, viewOf(rb, 4.4, -2.6, 10.5), rb, { flash: after.firstBreak, stress: redHalves, after: collapseFx });
      bot.mask = root.addChild(new Graphics().poly([...pts2.flat(), W, H, 0, H], true).fill({ color: 0xffffff }));
      top.mask = root.addChild(new Graphics().poly([0, 0, W, 0, ...pts.slice().reverse().flat()], true).fill({ color: 0xffffff }));
      tear(root, pts); tear(root, pts2);
    } else {
      const ty = T.box.y + T.box.h - 0.02;
      ra = { x: 0, y: H * ty, w: W * 0.5, h: H * (1 - ty) };
      rb = { x: W * 0.5, y: H * ty, w: W * 0.5, h: H * (1 - ty) };
      const left = root.addChild(new Container()), right = root.addChild(new Container());
      drawWorld(left, before, viewOf(ra, 5.2, -1.2, aspect === 'landscape' ? 14.5 : 14), ra, { calm: true });
      drawWorld(right, after, viewOf(rb, 4.4, -2.0, aspect === 'landscape' ? 11 : 10), rb, { flash: after.firstBreak, stress: redHalves, after: collapseFx });
      pts = jag(24, (t, j) => [W * 0.5 + j, t * H]);
      right.mask = root.addChild(new Graphics().poly([...pts.flat(), W, H, W, 0], true).fill({ color: 0xffffff }));
      tear(root, pts);
      pencil(root, 0.88, 0.96, 480, -0.42);
    }
  }
  tape(root);
  if (C === 'F') {
    const base = title(root, px(titleBox), lines, { dry: true }).k;
    title(root, px(titleBox), lines, { track: TRACK, space: 0.34, scale: base * TITLE_GROW });
  } else title(root, px(titleBox), lines);
  app.render();
  window.coverReady = true;
}
main().catch((e) => { console.error(e); window.coverError = String(e?.stack || e); });
