// The bridge you are building: members between grid points, balloons on joints, undo/redo.
// No Phaser here, so the tests and the level tools use the same rules as the game.
import { MATERIALS, BALLOON, memberCost } from '../sim/materials.js';
import { parseBridge, bridgeToText, groundLines } from '../sim/sim.js';

const k = (x, y) => `${x},${y}`;
const len = (m) => Math.hypot(m.x2 - m.x1, m.y2 - m.y1);

/** Is (x, y) inside solid ground (a bank or a rock)? Points on the surface count as solid too. */
export function solidAt(level, x, y) {
  const lines = groundLines(level);
  // banks: below the surface line (the left bank is solid left of its last point, the right
  // bank right of its first point)
  const surfaceBelow = (line, px) => {
    let best = -Infinity;
    for (let i = 0; i < line.length - 1; i++) {
      const [x1, y1] = line[i], [x2, y2] = line[i + 1];
      if (px < Math.min(x1, x2) || px > Math.max(x1, x2)) continue;
      const yy = x1 === x2 ? Math.max(y1, y2) : y1 + ((y2 - y1) * (px - x1)) / (x2 - x1);
      best = Math.max(best, yy);
    }
    return best;
  };
  const [L, R] = lines;
  if (x <= L[L.length - 1][0] && y <= surfaceBelow(L, x)) return true;
  if (x >= R[0][0] && y <= surfaceBelow(R, x)) return true;
  for (const rock of level.terrain.rocks || []) if (inPoly(rock, x, y)) return true;
  return false;
}

function inPoly(poly, x, y) {
  // on the edge counts as inside
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    const cross = (xj - xi) * (y - yi) - (yj - yi) * (x - xi);
    if (cross === 0 && x >= Math.min(xi, xj) && x <= Math.max(xi, xj) && y >= Math.min(yi, yj) && y <= Math.max(yi, yj)) return true;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export class BridgeModel {
  constructor(level, text = '') {
    this.level = level;
    this.anchors = new Set(level.anchors.map(([x, y]) => k(x, y)));
    this.load(text);
    this.undoStack = [];
    this.redoStack = [];
  }

  load(text) {
    const b = parseBridge(text);
    // drop anything the rules don't allow (an old save after a level change)
    this.members = [];
    this.balloons = [];
    for (const m of b.members) if (this.check(m.x1, m.y1, m.x2, m.y2, m.m, true).ok) this.members.push(m);
    for (const [x, y] of b.balloons) if (this.isJoint(x, y) && !this.isAnchor(x, y)) this.balloons.push([x, y]);
  }

  text() {
    return bridgeToText({ members: this.members, balloons: this.balloons });
  }

  isAnchor(x, y) { return this.anchors.has(k(x, y)); }

  isJoint(x, y) {
    if (this.isAnchor(x, y)) return true;
    return this.members.some((m) => (m.x1 === x && m.y1 === y) || (m.x2 === x && m.y2 === y));
  }

  /** Every joint: anchors first, then member ends. [{x, y, anchor}] */
  joints() {
    const seen = new Map();
    for (const [x, y] of this.level.anchors) seen.set(k(x, y), { x, y, anchor: true });
    for (const m of this.members) {
      for (const [x, y] of [[m.x1, m.y1], [m.x2, m.y2]]) if (!seen.has(k(x, y))) seen.set(k(x, y), { x, y, anchor: false });
    }
    return [...seen.values()];
  }

  findMember(x1, y1, x2, y2) {
    return this.members.findIndex((m) => (m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1));
  }

  cost() {
    let c = 0;
    for (const m of this.members) c += memberCost(m.m, len(m));
    return c + this.balloons.length * BALLOON.cost;
  }

  inArea(x, y) {
    const a = this.level.area;
    return x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;
  }

  /**
   * Can a member of `mat` go from (x1,y1) to (x2,y2)? `loading`: skip the "must start at a
   * joint" rule (members come back in any order). Returns { ok, why }.
   */
  check(x1, y1, x2, y2, mat, loading = false) {
    const M = MATERIALS[mat];
    if (!M || !this.level.materials.includes(mat)) return { ok: false, why: 'material' };
    if (x1 === x2 && y1 === y2) return { ok: false, why: 'zero' };
    const l = Math.hypot(x2 - x1, y2 - y1);
    if (l > M.maxLen + 1e-9) return { ok: false, why: 'long' };
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      if (this.isAnchor(x, y)) continue;
      if (!this.inArea(x, y)) return { ok: false, why: 'area' };
      if (solidAt(this.level, x, y)) return { ok: false, why: 'ground' };
    }
    if (!loading && !this.isJoint(x1, y1)) return { ok: false, why: 'start' };
    // never on top of another member: a member along part of an existing one (same line,
    // overlapping) is refused (tester round 3: stacked decks, a beam "deleting" planks)
    if (!loading && this.overlaps(x1, y1, x2, y2, mat)) return { ok: false, why: 'overlap' };
    return { ok: true, why: '' };
  }

  /**
   * Drawing over a member swaps its material only within its kind (road for road, strut for
   * strut, rope for rope): a beam drawn over a plank never silently removes the road
   * (tester round 3).
   */
  canSwap(from, to) {
    const kind = (k) => (MATERIALS[k]?.road ? 'road' : MATERIALS[k]?.rope ? 'rope' : 'strut');
    return kind(from) === kind(to);
  }

  /**
   * Does a member of `mat` from (x1,y1) to (x2,y2) run along part of a member that isn't the
   * same two joints? A rope or cable may run beside a strut (a stay along a truss's end
   * diagonal); nothing may lie along a road, and struts never stack.
   */
  overlaps(x1, y1, x2, y2, mat) {
    const dx = x2 - x1, dy = y2 - y1, ll = dx * dx + dy * dy;
    const rope = (k) => !!MATERIALS[k]?.rope, road = (k) => !!MATERIALS[k]?.road;
    for (const m of this.members) {
      if (mat && rope(mat) !== rope(m.m) && !road(mat) && !road(m.m)) continue;
      if ((m.x1 === x1 && m.y1 === y1 && m.x2 === x2 && m.y2 === y2) || (m.x1 === x2 && m.y1 === y2 && m.x2 === x1 && m.y2 === y1)) continue;
      // both ends of m on the new line?
      const c1 = (m.x1 - x1) * dy - (m.y1 - y1) * dx, c2 = (m.x2 - x1) * dy - (m.y2 - y1) * dx;
      if (Math.abs(c1) > 1e-9 || Math.abs(c2) > 1e-9) continue;
      const t1 = ((m.x1 - x1) * dx + (m.y1 - y1) * dy) / ll, t2 = ((m.x2 - x1) * dx + (m.y2 - y1) * dy) / ll;
      if (Math.min(Math.max(t1, t2), 1) - Math.max(Math.min(t1, t2), 0) > 1e-9) return true;
    }
    return false;
  }

  snapshot() {
    this.undoStack.push(this.text());
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  /** Add (or re-material) a member. Returns { ok, why, replaced }. */
  add(x1, y1, x2, y2, mat, { snap = true } = {}) {
    const c = this.check(x1, y1, x2, y2, mat);
    if (!c.ok) return c;
    const i = this.findMember(x1, y1, x2, y2);
    if (i >= 0 && this.members[i].m === mat) return { ok: false, why: 'same' };
    if (i >= 0 && !this.canSwap(this.members[i].m, mat)) return { ok: false, why: 'overlap' };
    if (snap) this.snapshot();
    if (i >= 0) {
      this.members[i] = { ...this.members[i], m: mat };
      return { ok: true, replaced: true };
    }
    this.members.push({ x1, y1, x2, y2, m: mat });
    return { ok: true };
  }

  /**
   * A drag longer than one member: equal members along the line through `pts` (grid points,
   * the first a joint), as one undo step. Returns { ok, why, added }.
   */
  addPath(pts, mat) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const c = this.pieceOk(a, b, mat, i > 0);
      if (!c.ok) return c;
    }
    const before = this.text();
    let added = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      if (this.add(a.x, a.y, b.x, b.y, mat, { snap: false }).ok) added++;
    }
    if (!added) return { ok: false, why: 'same' };
    this.undoStack.push(before);
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack.length = 0;
    return { ok: true, added };
  }

  /**
   * The grid points of the shortest run of equal members of `mat` from (x1,y1) to (x2,y2) when
   * one member can't reach (null if no run fits the grid, the area and the ground).
   */
  path(x1, y1, x2, y2, mat) {
    const M = MATERIALS[mat];
    // runs are for road only: a run of beams would hide floppy mid-joints (tester round 3)
    if (!M?.road) return null;
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy);
    const most = Math.max(Math.abs(dx), Math.abs(dy));
    for (let n = 2; n <= Math.min(10, most); n++) {
      if (dx % n || dy % n || l / n > M.maxLen + 1e-9) continue;
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push({ x: x1 + (dx / n) * i, y: y1 + (dy / n) * i });
      let ok = true;
      for (let i = 0; i < n && ok; i++) ok = this.pieceOk(pts[i], pts[i + 1], mat, true).ok;
      if (ok) return pts;
    }
    return null;
  }

  /** One piece of a run: the build rules, no overlap, and no swap across kinds. */
  pieceOk(a, b, mat, loading) {
    const c = this.check(a.x, a.y, b.x, b.y, mat, loading);
    if (!c.ok) return c;
    const i = this.findMember(a.x, a.y, b.x, b.y);
    if (i >= 0 ? !this.canSwap(this.members[i].m, mat) : this.overlaps(a.x, a.y, b.x, b.y, mat)) return { ok: false, why: 'overlap' };
    return c;
  }

  removeMember(i) {
    this.snapshot();
    this.members.splice(i, 1);
    // a balloon on a joint that is gone goes too
    this.balloons = this.balloons.filter(([x, y]) => this.isJoint(x, y));
  }

  toggleBalloon(x, y) {
    if (!this.isJoint(x, y) || this.isAnchor(x, y)) return { ok: false, why: 'joint' };
    this.snapshot();
    const i = this.balloons.findIndex(([bx, by]) => bx === x && by === y);
    if (i >= 0) this.balloons.splice(i, 1);
    else this.balloons.push([x, y]);
    return { ok: true, added: i < 0 };
  }

  clear() {
    if (!this.members.length && !this.balloons.length) return false;
    this.snapshot();
    this.members = [];
    this.balloons = [];
    return true;
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.text());
    this.load(this.undoStack.pop());
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.text());
    this.load(this.redoStack.pop());
    return true;
  }

  /**
   * The grid point to end a member at, for a drag from joint (sx, sy) towards (wx, wy) in
   * world metres: the nearest buildable point within the material's reach. Null if none.
   */
  snapEnd(sx, sy, wx, wy, mat) {
    const M = MATERIALS[mat];
    let dx = wx - sx, dy = wy - sy;
    const d = Math.hypot(dx, dy);
    if (d > M.maxLen) { dx *= M.maxLen / d; dy *= M.maxLen / d; }
    const tx = sx + dx, ty = sy + dy;
    let best = null, bestD = Infinity;
    const r = Math.ceil(M.maxLen);
    for (let x = Math.floor(tx) - 1; x <= Math.ceil(tx) + 1; x++) {
      for (let y = Math.floor(ty) - 1; y <= Math.ceil(ty) + 1; y++) {
        if (Math.abs(x - sx) > r || Math.abs(y - sy) > r) continue;
        if (!this.check(sx, sy, x, y, mat, true).ok) continue;
        const dd = (x - wx) ** 2 + (y - wy) ** 2;
        if (dd < bestD) { bestD = dd; best = { x, y }; }
      }
    }
    return best;
  }
}

export { len as memberLength };
