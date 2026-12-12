// Bridge physics: a deterministic, fixed-step XPBD solver ("small steps": many substeps,
// one constraint pass each). No Phaser, no DOM: the game, the tests and the level tools run
// this same file.
//
// Why not Matter.js: pinned trusses need many stiff distance constraints. Matter's
// constraints are springy, so long decks sag and bounce, and it reports no constraint
// force, which the stress colours and breaking need. XPBD gives a force for every member
// (lambda / h^2) and stays stable at any stiffness.
//
// Determinism: the same level + the same bridge always gives the same run, to the bit,
// in every browser. The step only uses + - * / and Math.sqrt (all exactly rounded in
// IEEE 754, unlike sin/cos/atan2), a fixed timestep, no randomness and no clock, and
// a canonical order: joints sorted by position and members by their joints, so the
// order you built things in never matters.
//
// Coordinates: metres, y up. The level grid is 1 m.
import { MATERIALS, BALLOON, JOINT_MASS } from './materials.js';
import { VEHICLES, bodyLength } from './vehicles.js';

export const TICK = 1 / 60; // one simulation tick (s)
export const SUB = 24; // substeps per tick
const H = TICK / SUB;
const H2 = H * H;
const GRAVITY = 9.8;
const DAMP = 1 - 0.35 * H; // light air damping per substep
const VEHICLE_ALPHA = 2e-8; // vehicle body links: stiff with a little give
const SUSPENSION_ALPHA = 2.5e-6; // roof to wheel: soft, gives a bounce
const STUCK_SECONDS = 4;
const TYRE_STIFFNESS = 170; // N/m per kg of vehicle: a car's tyre gives ~3 cm under its weight
const TYRE_DAMPING = 0.25;
const MEMBER_DAMPING = 0.12;
const FORCE_SMOOTH = 0.5; // weight of the previous tick in a member's force // share of the relative axial velocity removed per substep
const SETTLE_TICKS = 60; // the bridge settles under its own weight before the clock starts
export const MAX_SECONDS = 70;

const key = (x, y) => `${x},${y}`;

/**
 * A bridge as the player builds it: members between grid points and balloons on joints.
 *   { members: [{ x1, y1, x2, y2, m }], balloons: [[x, y]] }
 * As text (levels, saves, tests): "road 0,0 2,0; rope 2,0 4,3; balloon 4,0".
 */
export function parseBridge(text) {
  const out = { members: [], balloons: [] };
  for (const part of String(text || '').split(';')) {
    const t = part.trim().split(/\s+/);
    if (!t[0]) continue;
    const pt = (s) => s.split(',').map(Number);
    if (t[0] === 'balloon') out.balloons.push(pt(t[1]));
    else {
      const [x1, y1] = pt(t[1]);
      const [x2, y2] = pt(t[2]);
      out.members.push({ x1, y1, x2, y2, m: t[0] });
    }
  }
  return out;
}

export function bridgeToText(b) {
  const parts = b.members.map((m) => `${m.m} ${m.x1},${m.y1} ${m.x2},${m.y2}`);
  for (const [x, y] of b.balloons) parts.push(`balloon ${x},${y}`);
  return parts.join('; ');
}

/** Ground polyline for the left / right bank, extended far beyond the screen. */
export function groundLines(level) {
  const L = level.terrain.left.slice();
  const R = level.terrain.right.slice();
  L.unshift([L[0][0] - 120, L[0][1]]);
  R.push([R[R.length - 1][0] + 60, R[R.length - 1][1]]);
  const lines = [L, R];
  for (const rock of level.terrain.rocks || []) lines.push([...rock, rock[0]]);
  return lines;
}

/** Height of the left bank at x (for placing vehicles). */
function groundY(line, x) {
  for (let i = 0; i < line.length - 1; i++) {
    const [x1, y1] = line[i];
    const [x2, y2] = line[i + 1];
    if (x >= x1 && x <= x2 && x2 > x1) return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
  }
  return line[0][1];
}

export function createWorld(level, bridge) {
  const W = {
    level,
    n: 0, x: [], y: [], px: [], py: [], vx: [], vy: [], w: [], mass: [], lift: [], fixed: [], kind: [],
    anchorKey: new Map(),
    members: [], links: [], wheels: [], vehicles: [], statics: [], balloons: [],
    time: 0, ticks: 0, events: [], result: null, reason: '', firstBreak: null,
  };
  const addNode = (x, y, fixed, kind) => {
    const i = W.n++;
    W.x.push(x); W.y.push(y); W.px.push(x); W.py.push(y); W.vx.push(0); W.vy.push(0);
    W.w.push(0); W.mass.push(0); W.lift.push(0); W.fixed.push(fixed); W.kind.push(kind);
    return i;
  };

  // --- joints: anchors + every member end, in canonical (x, y) order ----------------------
  const anchors = new Set(level.anchors.map(([x, y]) => key(x, y)));
  const pts = new Map();
  for (const [x, y] of level.anchors) pts.set(key(x, y), [x, y]);
  for (const m of bridge.members) {
    pts.set(key(m.x1, m.y1), [m.x1, m.y1]);
    pts.set(key(m.x2, m.y2), [m.x2, m.y2]);
  }
  const sorted = [...pts.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const idx = new Map();
  for (const [x, y] of sorted) {
    const k = key(x, y);
    idx.set(k, addNode(x, y, anchors.has(k), anchors.has(k) ? 'anchor' : 'joint'));
  }

  // --- members, canonical order ----------------------------------------------------------
  const ms = bridge.members.map((m) => {
    let a = idx.get(key(m.x1, m.y1)), b = idx.get(key(m.x2, m.y2));
    if (a > b) [a, b] = [b, a];
    return { a, b, mat: m.m, id: memberId(m) };
  }).sort((p, q) => p.a - q.a || p.b - q.b);
  for (const m of ms) addMember(W, m.a, m.b, m.mat, false, m.id);

  for (const [x, y] of bridge.balloons || []) {
    const i = idx.get(key(x, y));
    if (i !== undefined && !W.fixed[i]) { W.lift[i] += BALLOON.lift; W.balloons.push(i); }
  }
  recomputeMasses(W);

  // --- static ground ---------------------------------------------------------------------
  const lines = groundLines(level);
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) W.statics.push([line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]]);
  }

  settle(W);

  // --- vehicles: a queue on the left bank, the first one's front wheel at level.start ----
  let front = level.start;
  for (const spec of level.vehicles) {
    const v = VEHICLES[spec];
    const rearX = front - v.wheelbase;
    const yR = groundY(lines[0], rearX) + v.wheel + 0.02;
    const yF = groundY(lines[0], front) + v.wheel + 0.02;
    const wr = addNode(rearX, yR, false, 'wheel');
    const wf = addNode(front, yF, false, 'wheel');
    const tr = addNode(rearX - 0.1, yR + v.roof, false, 'body');
    const tf = addNode(front + 0.1, yF + v.roof, false, 'body');
    const part = [0.3, 0.3, 0.2, 0.2];
    [wr, wf, tr, tf].forEach((i, j) => { W.mass[i] = v.mass * part[j]; W.w[i] = 1 / W.mass[i]; });
    const link = (a, b, alpha) => W.links.push({ a, b, rest: dist(W, a, b), alpha: alpha / H2 });
    link(wr, wf, VEHICLE_ALPHA); link(tr, tf, VEHICLE_ALPHA);
    link(wr, tf, VEHICLE_ALPHA); link(wf, tr, VEHICLE_ALPHA);
    link(wr, tr, SUSPENSION_ALPHA); link(wf, tf, SUSPENSION_ALPHA);
    const veh = { type: spec, spec: v, nodes: [wr, wf, tr, tf], best: rearX, bestAt: 0, done: false, fallen: false, wheelAngle: 0 };
    W.vehicles.push(veh);
    const tyre = 1 / (v.mass * TYRE_STIFFNESS) / H2; // a soft tyre spreads bumps over a few substeps
    W.wheels.push({ node: wr, r: v.wheel, veh, contact: false, nx: 0, ny: 1, seg: -1, s: 0, alpha: tyre });
    W.wheels.push({ node: wf, r: v.wheel, veh, contact: false, nx: 0, ny: 1, seg: -1, s: 0, alpha: tyre });
    front = rearX - v.wheel - 0.4 - v.gap - (bodyLength(v) - v.wheelbase) / 2;
  }
  return W;
}

/**
 * Let the bridge sag into place under its own weight, heavily damped, before anything moves:
 * a test starts from rest instead of from the drawn (weightless) shape. Nothing breaks
 * here; a bridge too weak for its own weight breaks on the first real tick instead.
 */
function settle(W) {
  if (!W.members.length) return;
  const keep = W.members.map((m) => m.damp);
  for (const m of W.members) m.damp = 0.5;
  for (let t = 0; t < SETTLE_TICKS; t++) {
    for (const m of W.members) m.fsum = 0;
    for (let s = 0; s < SUB; s++) {
      substep(W);
      for (let i = 0; i < W.n; i++) { W.vx[i] *= 0.99; W.vy[i] *= 0.99; } // about critical for the slow modes
    }
  }
  W.members.forEach((m, i) => { m.damp = keep[i]; m.force = m.fsum / SUB; m.fsum = 0; });
  for (let i = 0; i < W.n; i++) { W.vx[i] = 0; W.vy[i] = 0; W.px[i] = W.x[i]; W.py[i] = W.y[i]; }
}

function dist(W, a, b) {
  const dx = W.x[b] - W.x[a], dy = W.y[b] - W.y[a];
  return Math.sqrt(dx * dx + dy * dy);
}

/** A member's id: its two grid points, in a fixed order (the same whichever end you started from). */
export function memberId(m) {
  const p = `${m.x1},${m.y1}`, q = `${m.x2},${m.y2}`;
  return m.x1 < m.x2 || (m.x1 === m.x2 && m.y1 < m.y2) ? `${p} ${q}` : `${q} ${p}`;
}

function addMember(W, a, b, mat, half, id = '') {
  const M = MATERIALS[mat];
  const rest = dist(W, a, b);
  W.members.push({
    a, b, mat, rest, half, id,
    alpha: (M.compliance * rest) / H2,
    road: !!M.road, rope: !!M.rope, spring: !!M.spring, damp: M.damping ?? MEMBER_DAMPING,
    fsum: 0, force: 0, stress: 0, broken: false, csum: 0, wheel: 0, wheelLoad: M.wheelLoad || Infinity,
  });
}

function recomputeMasses(W) {
  for (let i = 0; i < W.n; i++) {
    if (W.kind[i] === 'wheel' || W.kind[i] === 'body') continue;
    W.mass[i] = W.kind[i] === 'half' ? 1 : JOINT_MASS;
  }
  for (const m of W.members) {
    if (m.broken) continue;
    const half = (MATERIALS[m.mat].density * m.rest) / 2;
    W.mass[m.a] += half;
    W.mass[m.b] += half;
  }
  for (let i = 0; i < W.n; i++) {
    if (W.kind[i] === 'wheel' || W.kind[i] === 'body') continue;
    W.w[i] = W.fixed[i] ? 0 : 1 / W.mass[i];
  }
}

/** Advance one tick (1/60 s). Sets W.result to 'win' or 'fail' when the run is decided. */
export function stepWorld(W) {
  W.events.length = 0;
  for (const m of W.members) { m.fsum = 0; m.csum = 0; }
  for (let s = 0; s < SUB; s++) substep(W);

  // forces, stress, breaking (decided on the tick's average force, so one hard bump is felt
  // but a single substep spike is not)
  const breaking = [];
  for (let i = 0; i < W.members.length; i++) {
    const m = W.members[i];
    if (m.broken) continue;
    const M = MATERIALS[m.mat];
    // > 0 tension, < 0 compression; smoothed over a few ticks so a sustained load breaks a
    // member but a one-tick knock does not
    m.force = m.force * FORCE_SMOOTH + (m.fsum / SUB) * (1 - FORCE_SMOOTH);
    m.stress = m.force >= 0 ? m.force / M.tension : -m.force / M.compression;
    if (m.rope && m.force <= 0) m.stress = 0;
    // wheel load on a deck member (smoothed the same way)
    m.wheel = m.wheel * FORCE_SMOOTH + (m.csum / SUB) * (1 - FORCE_SMOOTH);
    if (m.wheel / m.wheelLoad > m.stress) m.stress = m.wheel / m.wheelLoad;
    if (m.stress > 1) breaking.push(i);
  }
  for (const i of breaking) breakMember(W, i);

  W.time += TICK;
  W.ticks++;
  judge(W);
}

function substep(W) {
  const { x, y, px, py, vx, vy, w, lift } = W;
  const n = W.n;
  // integrate
  for (let i = 0; i < n; i++) {
    if (w[i] === 0) continue;
    vy[i] -= GRAVITY * H;
    if (lift[i] !== 0) vy[i] += lift[i] * w[i] * H;
    px[i] = x[i]; py[i] = y[i];
    x[i] += vx[i] * H;
    y[i] += vy[i] * H;
  }
  // bridge members
  const ms = W.members;
  for (let k = 0; k < ms.length; k++) {
    const m = ms[k];
    if (m.broken) continue;
    const a = m.a, b = m.b;
    const dx = x[b] - x[a], dy = y[b] - y[a];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-9) continue;
    const C = len - m.rest;
    if (m.rope && C <= 0) continue;
    const wsum = w[a] + w[b];
    if (wsum === 0) continue;
    const dl = -C / (wsum + m.alpha);
    const nx = dx / len, ny = dy / len;
    x[a] -= nx * w[a] * dl; y[a] -= ny * w[a] * dl;
    x[b] += nx * w[b] * dl; y[b] += ny * w[b] * dl;
    m.fsum -= dl / H2;
  }
  // vehicle links
  for (const l of W.links) {
    const a = l.a, b = l.b;
    const dx = x[b] - x[a], dy = y[b] - y[a];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-9) continue;
    const dl = -(len - l.rest) / (w[a] + w[b] + l.alpha);
    const nx = dx / len, ny = dy / len;
    x[a] -= nx * w[a] * dl; y[a] -= ny * w[a] * dl;
    x[b] += nx * w[b] * dl; y[b] += ny * w[b] * dl;
  }
  // wheels against the road (plank / steel deck members) and the ground
  for (const wh of W.wheels) collideWheel(W, wh);

  // velocities
  for (let i = 0; i < n; i++) {
    if (w[i] === 0) continue;
    vx[i] = ((x[i] - px[i]) / H) * DAMP;
    vy[i] = ((y[i] - py[i]) / H) * DAMP;
  }
  // axial damping on every member (springs damp more): kills the ringing a stiff truss
  // would otherwise keep up, so forces read like a real bridge's and not like a bell's
  for (const m of ms) {
    if (m.broken) continue;
    const a = m.a, b = m.b;
    const wsum = w[a] + w[b];
    if (wsum === 0) continue;
    const dx = x[b] - x[a], dy = y[b] - y[a];
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-9) continue;
    if (m.rope && len < m.rest) continue; // a slack rope doesn't damp anything
    const nx = dx / len, ny = dy / len;
    const rel = (vx[b] - vx[a]) * nx + (vy[b] - vy[a]) * ny;
    const j = (rel * m.damp) / wsum;
    vx[a] += nx * j * w[a]; vy[a] += ny * j * w[a];
    vx[b] -= nx * j * w[b]; vy[b] -= ny * j * w[b];
  }
  // tyre damping: soak up the bounce along the contact normal
  for (const wh of W.wheels) {
    if (!wh.contact) continue;
    const i = wh.node;
    let svx = 0, svy = 0, wa = 0, wb = 0, m = null;
    if (wh.seg >= 0) {
      m = W.members[wh.seg];
      svx = vx[m.a] * (1 - wh.s) + vx[m.b] * wh.s;
      svy = vy[m.a] * (1 - wh.s) + vy[m.b] * wh.s;
      wa = w[m.a] * (1 - wh.s); wb = w[m.b] * wh.s;
    }
    const rel = (vx[i] - svx) * wh.nx + (vy[i] - svy) * wh.ny;
    const wsum = w[i] + wa * (1 - wh.s) + wb * wh.s;
    const j = (rel * TYRE_DAMPING) / wsum;
    vx[i] -= wh.nx * j * w[i]; vy[i] -= wh.ny * j * w[i];
    if (m) {
      vx[m.a] += wh.nx * j * wa; vy[m.a] += wh.ny * j * wa;
      vx[m.b] += wh.nx * j * wb; vy[m.b] += wh.ny * j * wb;
    }
  }
  // drive: wheels in contact push the vehicle along the surface, and the surface back
  for (const wh of W.wheels) {
    if (!wh.contact) continue;
    const v = wh.veh;
    const i = wh.node;
    const tx = wh.ny, ty = -wh.nx; // along the surface, towards +x
    const vt = vx[i] * tx + vy[i] * ty;
    let dv = v.spec.speed - vt;
    const lim = v.spec.accel * H;
    if (dv > lim) dv = lim;
    else if (dv < -lim) dv = -lim;
    // the impulse a whole vehicle needs for dv, shared by its two wheels
    const J = (v.spec.mass * dv) / 2;
    vx[i] += tx * J * w[i]; vy[i] += ty * J * w[i];
    if (wh.seg >= 0) {
      const m = W.members[wh.seg];
      const s = wh.s;
      vx[m.a] -= tx * J * (1 - s) * w[m.a]; vy[m.a] -= ty * J * (1 - s) * w[m.a];
      vx[m.b] -= tx * J * s * w[m.b]; vy[m.b] -= ty * J * s * w[m.b];
    }
  }
}

function collideWheel(W, wh) {
  const { x, y, w } = W;
  const i = wh.node;
  const r = wh.r;
  wh.contact = false;
  wh.seg = -1;
  let deepest = 0;
  // road members
  const ms = W.members;
  for (let k = 0; k < ms.length; k++) {
    const m = ms[k];
    if (m.broken || !m.road) continue;
    const a = m.a, b = m.b;
    const ex = x[b] - x[a], ey = y[b] - y[a];
    const ll = ex * ex + ey * ey;
    if (ll < 1e-12) continue;
    let s = ((x[i] - x[a]) * ex + (y[i] - y[a]) * ey) / ll;
    if (s < 0) s = 0; else if (s > 1) s = 1;
    const cx = x[a] + ex * s, cy = y[a] + ey * s;
    const dx = x[i] - cx, dy = y[i] - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) continue;
    const d = Math.sqrt(d2);
    let nx, ny;
    if (d > 1e-9) { nx = dx / d; ny = dy / d; } else { const L = Math.sqrt(ll); nx = -ey / L; ny = ex / L; }
    const pen = r - d;
    const wa = w[a] * (1 - s), wb = w[b] * s;
    const wsum = w[i] + wa * (1 - s) + wb * s;
    if (wsum === 0) continue;
    const lam = pen / (wsum + wh.alpha);
    x[i] += nx * w[i] * lam; y[i] += ny * w[i] * lam;
    x[a] -= nx * wa * lam; y[a] -= ny * wa * lam;
    x[b] -= nx * wb * lam; y[b] -= ny * wb * lam;
    m.csum += lam / H2;
    if (ny > 0.2 && pen > deepest - 1e-6) {
      deepest = pen; wh.contact = true; wh.nx = nx; wh.ny = ny; wh.seg = k; wh.s = s;
    }
  }
  // ground
  for (const sg of W.statics) {
    const ex = sg[2] - sg[0], ey = sg[3] - sg[1];
    const ll = ex * ex + ey * ey;
    let s = ((x[i] - sg[0]) * ex + (y[i] - sg[1]) * ey) / ll;
    if (s < 0) s = 0; else if (s > 1) s = 1;
    const cx = sg[0] + ex * s, cy = sg[1] + ey * s;
    const dx = x[i] - cx, dy = y[i] - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) continue;
    const d = Math.sqrt(d2);
    let nx, ny;
    if (d > 1e-9) { nx = dx / d; ny = dy / d; } else { const L = Math.sqrt(ll); nx = -ey / L; ny = ex / L; }
    const pen = r - d;
    const lam = pen / (w[i] + wh.alpha);
    x[i] += nx * w[i] * lam; y[i] += ny * w[i] * lam;
    if (ny > 0.2 && pen > deepest - 1e-6) {
      deepest = pen; wh.contact = true; wh.nx = nx; wh.ny = ny; wh.seg = -1;
    }
  }
}

function breakMember(W, k) {
  const m = W.members[k];
  m.broken = true;
  const { x, y, vx, vy } = W;
  const mx = (x[m.a] + x[m.b]) / 2, my = (y[m.a] + y[m.b]) / 2;
  W.events.push({ type: 'break', x: mx, y: my, mat: m.mat, member: k });
  if (!W.firstBreak) W.firstBreak = { x: mx, y: my, time: W.time };
  if (!m.half) {
    // the member snaps in the middle; each half stays pinned to its joint and swings down
    const mvx = (vx[m.a] + vx[m.b]) / 2, mvy = (vy[m.a] + vy[m.b]) / 2;
    for (const end of [m.a, m.b]) {
      const h = pushNode(W, mx, my, mvx, mvy);
      addMember(W, end, h, m.mat, true, m.id);
    }
  }
  recomputeMasses(W);
}

function pushNode(W, x, y, vx, vy) {
  const i = W.n++;
  W.x.push(x); W.y.push(y); W.px.push(x); W.py.push(y); W.vx.push(vx); W.vy.push(vy);
  W.w.push(1); W.mass.push(1); W.lift.push(0); W.fixed.push(false); W.kind.push('half');
  return i;
}

function judge(W) {
  if (W.result) return;
  const L = W.level;
  let allDone = true;
  for (const v of W.vehicles) {
    const [wr, wf, tr, tf] = v.nodes;
    const minY = Math.min(W.y[wr], W.y[wf], W.y[tr], W.y[tf]);
    if (!v.fallen && minY < L.water) {
      v.fallen = true;
      W.events.push({ type: 'splash', x: W.x[wr], y: L.water, vehicle: v.type });
      W.result = 'fail';
      W.reason = 'fell';
    }
    if (!v.done && W.x[wr] > L.finish) {
      v.done = true;
      W.events.push({ type: 'arrive', vehicle: v.type });
    }
    if (!v.done) allDone = false;
    if (W.x[wr] > v.best + 0.05) { v.best = W.x[wr]; v.bestAt = W.time; }
    else if (!v.done && W.time - v.bestAt > STUCK_SECONDS) { W.result = 'fail'; W.reason = 'stuck'; }
    // upside down: roof below the wheels for a moment
    const roofY = (W.y[tr] + W.y[tf]) / 2, wheelY = (W.y[wr] + W.y[wf]) / 2;
    if (!v.done && roofY < wheelY - 0.3) { W.result = 'fail'; W.reason = 'flipped'; }
  }
  if (!W.result && allDone) W.result = 'win';
  if (!W.result && W.time > MAX_SECONDS) { W.result = 'fail'; W.reason = 'stuck'; }
}

/** Run a whole test headless. Returns { result, reason, time, breaks, peak, ticks }. */
export function runTest(level, bridge, { maxSeconds = MAX_SECONDS, extraSeconds = 0 } = {}) {
  const W = createWorld(level, typeof bridge === 'string' ? parseBridge(bridge) : bridge);
  let breaks = 0, peak = 0, endAt = -1;
  while (W.time < maxSeconds) {
    stepWorld(W);
    for (const e of W.events) if (e.type === 'break') breaks++;
    for (const m of W.members) if (!m.broken && m.stress > peak) peak = m.stress;
    if (W.result && endAt < 0) endAt = W.ticks + Math.round(extraSeconds / TICK);
    if (endAt >= 0 && W.ticks >= endAt) break;
  }
  return { result: W.result || 'fail', reason: W.reason || 'stuck', time: W.time, breaks, peak, ticks: W.ticks, world: W };
}

/** A compact fingerprint of the world state, for determinism tests. */
export function fingerprint(W) {
  let h = 0;
  for (let i = 0; i < W.n; i++) {
    h = (h * 31 + Math.round(W.x[i] * 1e6)) | 0;
    h = (h * 31 + Math.round(W.y[i] * 1e6)) | 0;
  }
  return `${W.ticks}:${W.n}:${h >>> 0}`;
}
