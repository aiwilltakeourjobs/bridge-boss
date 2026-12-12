// Game: the world (camera, terrain, bridge, vehicles) and both modes.
//   build: drag from a joint to add a member, Erase tool / right-click to remove, pan + zoom.
//   test:  the deterministic sim runs at a fixed 60 Hz tick, drawn every frame.
// The Hud (toolbar, budget meter) is drawn on top and calls the methods marked "Hud API".
// The bridge lives in BridgeModel and is saved after every edit, so a reload or a rotation
// never loses it.
import { Container, Graphics } from 'pixi.js';
import cg from '@cg';
import { PPM, INK, CYAN, RED, AMBER, PAPER_DEEP } from '../config.js';
import { layout, font } from '../layout.js';
import { app, openOverlay } from '../app.js';
import { LEVELS } from '../levels/levels.js';
import { BridgeModel, memberLength } from '../model/bridge.js';
import { MATERIALS, memberCost } from '../sim/materials.js';
import { createWorld, stepWorld, parseBridge, memberId, TICK } from '../sim/sim.js';
import { X, Y, drawSheet, drawGrid, drawTerrain, drawWater, drawMember, drawJoint, drawBalloon, drawVehicle, drawDimension, Particles } from '../render/draw.js';
import { getSave, saveBridge } from '../save.js';
import { sfx, haptic, duckMusic } from '../sound.js';
import { text, panel } from '../ui.js';
import { after, tween } from '../tween.js';
import { Hud } from './Hud.js';

const PREVIEW_TICKS = 100; // self-weight stress preview: ~1.7 s of sim without vehicles

export class GameScene {
  constructor(data) {
    this.n = Math.max(1, Math.min(LEVELS.length, data?.level || 1));
    this.level = LEVELS[this.n - 1];
    const s = getSave();
    this.model = new BridgeModel(this.level, s.bridges[this.n] || '');
    this.mode = 'build';
    this.tool = this.level.materials[0];
    this.broken = new Set(); // member ids that broke in the last test (marked in the build view)
    this.preview = new Map(); // member id -> self-weight stress
    this.zoomMul = 1;
    this.pan = { x: 0, y: 0 };
    this.t = 0;
    this.particles = new Particles();
    this.fast = false;
    s.next = this.n;

    this.root = new Container();
    app.layers.scene.addChild(this.root);
    this.world = new Container();
    this.root.addChild(this.world);
    const add = () => this.world.addChild(new Graphics());
    this.gSheet = add();
    this.gGrid = add();
    this.gTerrain = add();
    this.gGhost = add();
    this.gBridge = add();
    this.gVeh = add();
    this.gWater = add();
    this.gFx = add();
    this.gDrag = add();
    // screen-space labels (they keep their size whatever the zoom)
    this.labels = new Container();
    this.root.addChild(this.labels);
    this.flashG = new Graphics();
    this.root.addChild(this.flashG);

    this.computeBounds();
    this.redrawStatic();
    this.applyCamera();
    this.refreshPreview();
    this.setupInput();

    this.hud = new Hud(this);
    cg.setContext({ level: this.n });
    cg.gameplayStart();
    // the level's intro card (new material, first-time tips) once per save
    after(250, () => this.hud?.showIntro());
  }

  destroy() {
    this.teardownInput();
    this.hud?.destroy();
    this.hud = null;
    cg.clearContext();
  }

  /** The Overlay closed (Resume, Got it, Fix it...). */
  overlayClosed() {
    cg.gameplayStart();
    this.hud?.refresh();
  }

  // ------------------------------------------------------------ camera

  computeBounds() {
    const L = this.level, a = L.area;
    // portrait: fit the building area only (vehicles drive in from the edge), so the grid is
    // as big as the phone allows; landscape has the room to show the first vehicle waiting
    const tall = layout.portrait;
    this.bounds = {
      x0: tall ? a.x0 - 0.6 : Math.min(a.x0 - 1, L.start - 4.2),
      x1: tall ? a.x1 + 0.6 : Math.max(a.x1 + 1, L.finish + 0.5),
      y0: L.water - 0.7,
      y1: a.y1 + 0.5,
    };
  }

  fitZoom() {
    const b = this.bounds, v = layout.view;
    return Math.min(v.w / ((b.x1 - b.x0) * PPM), v.h / ((b.y1 - b.y0) * PPM));
  }

  get zoom() { return this.world.scale.x; }

  applyCamera() {
    const b = this.bounds, v = layout.view;
    const z = this.fitZoom() * this.zoomMul;
    // keep the view centre inside the level
    const maxX = ((b.x1 - b.x0) * PPM * (1 - 1 / this.zoomMul)) / 2;
    const maxY = ((b.y1 - b.y0) * PPM * (1 - 1 / this.zoomMul)) / 2 + PPM;
    this.pan.x = Math.max(-maxX, Math.min(maxX, this.pan.x));
    this.pan.y = Math.max(-maxY, Math.min(maxY, this.pan.y));
    const cx = X((b.x0 + b.x1) / 2) + this.pan.x, cy = Y((b.y0 + b.y1) / 2) + this.pan.y;
    this.world.scale.set(z);
    this.camX = v.x + v.w / 2 - cx * z;
    this.camY = v.y + v.h / 2 - cy * z;
    this.world.position.set(this.camX, this.camY);
    this.dirty = true;
  }

  relayout() {
    this.computeBounds();
    this.applyCamera();
    this.redrawStatic();
    this.hud?.build();
  }

  /** Metres under a point in game px. */
  toWorld(p) {
    const z = this.zoom;
    return { x: (p.x - this.camX) / z / PPM, y: -(p.y - this.camY) / z / PPM };
  }

  /** Game px of a world point in metres. */
  toScreen(x, y) {
    return { x: this.camX + X(x) * this.zoom, y: this.camY + Y(y) * this.zoom };
  }

  /** Metres covered by `css` CSS px on screen (for touch targets). */
  metresFor(css) {
    return css / layout.k / this.zoom / PPM;
  }

  redrawStatic() {
    drawSheet(this.gSheet, this.bounds);
    drawGrid(this.gGrid, this.level, this.mode === 'build');
    drawTerrain(this.gTerrain, this.level);
    this.drawGhost();
    this.dirty = true;
  }

  drawGhost() {
    this.gGhost.clear();
    if (this.mode !== 'build' || !getSave().hints[this.n]) return;
    for (const m of parseBridge(this.level.hint).members) drawMember(this.gGhost, m.m, m.x1, m.y1, m.x2, m.y2, 0, { ghost: true, alpha: 0.4 });
  }

  // ------------------------------------------------------------ input

  setupInput() {
    const r = app.root;
    this.drag = null;
    this.pinch = null;
    this.pointers = new Map();
    this.h = {
      down: (e) => this.onDown(e),
      move: (e) => this.onMove(e),
      up: (e) => this.onUp(e),
      wheel: (e) => {
        if (e.target !== r || this.blocked) return;
        this.zoomAt(this.gp(e), e.deltaY > 0 ? 1 / 1.15 : 1.15);
      },
    };
    r.on('pointerdown', this.h.down);
    r.on('globalpointermove', this.h.move);
    r.on('pointerup', this.h.up);
    r.on('pointerupoutside', this.h.up);
    r.on('wheel', this.h.wheel);
    // a cancelled touch (a system gesture, a call) must not leave a finger in the pinch set
    this.h.cancel = (e) => { this.pointers.delete(e.pointerId); if (this.pointers.size < 2) this.pinch = null; if (this.drag?.id === e.pointerId) this.cancelDrag(); };
    app.pixi.canvas.addEventListener('pointercancel', this.h.cancel);
  }

  teardownInput() {
    const r = app.root;
    r.off('pointerdown', this.h.down);
    r.off('globalpointermove', this.h.move);
    r.off('pointerup', this.h.up);
    r.off('pointerupoutside', this.h.up);
    r.off('wheel', this.h.wheel);
    app.pixi.canvas.removeEventListener('pointercancel', this.h.cancel);
  }

  /** Game px of a pointer event. */
  gp(e) {
    return { x: e.global.x / layout.k, y: e.global.y / layout.k };
  }

  get blocked() {
    return !!app.overlay;
  }

  onDown(e) {
    // only presses on empty space reach the world (buttons and bars stop propagation)
    if (e.target !== app.root || this.blocked) { this.drag = null; return; }
    const p = this.gp(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: this.zoomMul };
      this.cancelDrag();
      return;
    }
    const w = this.toWorld(p);
    const base = { id: e.pointerId, sx: p.x, sy: p.y, moved: false, px: this.pan.x, py: this.pan.y };
    if (this.mode !== 'build') { this.drag = { ...base, kind: 'pan' }; return; }
    if (e.button === 2 || this.tool === 'erase') { this.drag = { ...base, kind: 'erase', w }; return; }
    if (this.tool === 'balloon') { this.drag = { ...base, kind: 'balloon', w }; return; }
    const j = this.jointAt(w);
    if (j) {
      this.drag = { ...base, kind: 'build', j, end: null };
      this.hud?.hideTip();
      haptic(6);
    } else this.drag = { ...base, kind: 'pan' };
  }

  onMove(e) {
    const p = this.gp(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    if (this.pinch) {
      if (this.pointers.size < 2) return;
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.setZoomMul(this.pinch.z * (d / this.pinch.d), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return;
    }
    const dr = this.drag;
    if (!dr || dr.id !== e.pointerId) {
      if (!this.drag && this.mode === 'build' && e.pointerType === 'mouse' && !this.blocked) this.hover(p, e.target === app.root);
      return;
    }
    if (Math.hypot(p.x - dr.sx, p.y - dr.sy) > 8) dr.moved = true;
    if (dr.kind === 'pan' && dr.moved) {
      const z = this.zoom;
      this.pan.x = dr.px - (p.x - dr.sx) / z;
      this.pan.y = dr.py - (p.y - dr.sy) / z;
      this.applyCamera();
    } else if (dr.kind === 'build') {
      const w = this.toWorld(p);
      dr.end = this.model.snapEnd(dr.j.x, dr.j.y, w.x, w.y, this.tool);
      if (dr.end && dr.end.x === dr.j.x && dr.end.y === dr.j.y) dr.end = null;
      this.drawDrag(p);
    }
  }

  onUp(e) {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size === 0) this.pinch = null;
      this.drag = null;
      return;
    }
    const dr = this.drag;
    if (!dr || dr.id !== e.pointerId) return;
    this.drag = null;
    this.clearDrag();
    if (this.mode !== 'build' || this.blocked) return;
    if (dr.kind === 'build') {
      if (dr.end) this.addMember(dr.j, dr.end);
      else if (!dr.moved) this.hud?.toast(`Drag from a joint to build a ${MATERIALS[this.tool].name.toLowerCase()}`);
    } else if (dr.kind === 'erase' && !dr.moved) {
      this.eraseAt(dr.w);
    } else if (dr.kind === 'balloon' && !dr.moved) {
      const j = this.jointAt(dr.w);
      if (!j || j.anchor) return this.hud?.toast('Tap a joint you built to tie a balloon to it');
      const r = this.model.toggleBalloon(j.x, j.y);
      if (r.ok) {
        sfx(r.added ? 'build2' : 'erase', { volume: 0.6 });
        this.changed();
      } else if (r.why) this.hud?.toast(this.whyText(r.why));
    }
  }

  clearDrag() {
    this.gDrag.clear();
    this.labels.removeChildren().forEach((c) => c.destroy());
    this.hoverKey = null;
  }

  cancelDrag() {
    this.drag = null;
    this.clearDrag();
  }

  hover(p, onWorld) {
    if (!onWorld) { if (this.hoverKey) this.clearDrag(); return; }
    const w = this.toWorld(p);
    const j = this.tool === 'erase' ? null : this.jointAt(w);
    const m = this.tool === 'erase' ? this.memberAt(w) : -1;
    const key = j ? `${j.x},${j.y}` : m >= 0 ? `m${m}` : '';
    if (key === this.hoverKey) return;
    this.clearDrag();
    this.hoverKey = key;
    const g = this.gDrag;
    if (j) {
      g.circle(X(j.x), Y(j.y), PPM * 0.34).stroke({ width: 4, color: CYAN });
    } else if (m >= 0) {
      const mm = this.model.members[m];
      g.moveTo(X(mm.x1), Y(mm.y1)).lineTo(X(mm.x2), Y(mm.y2)).stroke({ width: PPM * 0.3, color: RED, alpha: 0.5, cap: 'round' });
    }
  }

  zoomAt(p, f) {
    this.setZoomMul(this.zoomMul * f, p);
  }

  /** Zoom keeping the world point under `p` (game px) where it is. */
  setZoomMul(mul, p) {
    const before = p ? this.toWorld(p) : null;
    this.zoomMul = Math.max(1, Math.min(4, mul));
    this.applyCamera();
    if (before) {
      const after_ = this.toWorld(p);
      this.pan.x += (before.x - after_.x) * PPM;
      this.pan.y -= (before.y - after_.y) * PPM;
      this.applyCamera();
    }
  }

  onKey(e) {
    if (this.blocked) return;
    const k = e.code;
    if (k === 'Space') { e.preventDefault(); return this.mode === 'build' ? this.go() : this.stop(); }
    if (k === 'Escape' || k === 'KeyP') return this.hud?.openPause();
    if (this.mode !== 'build') return;
    if (k === 'KeyZ' && e.shiftKey) return this.redo();
    if (k === 'KeyZ') return this.undo();
    if (k === 'KeyY') return this.redo();
    if (k === 'KeyE') return this.setTool('erase');
    const d = /^Digit([1-9])$/.exec(k);
    if (d) {
      const t = this.level.materials[+d[1] - 1];
      if (t) this.setTool(t);
    }
  }

  // ------------------------------------------------------------ build

  jointAt(w) {
    const r = Math.max(0.55, this.metresFor(26));
    let best = null, bd = r * r;
    for (const j of this.model.joints()) {
      const d = (j.x - w.x) ** 2 + (j.y - w.y) ** 2;
      if (d < bd) { bd = d; best = j; }
    }
    return best;
  }

  memberAt(w) {
    const r = Math.max(0.4, this.metresFor(22));
    let best = -1, bd = r;
    this.model.members.forEach((m, i) => {
      const ex = m.x2 - m.x1, ey = m.y2 - m.y1;
      const ll = ex * ex + ey * ey;
      let s = ((w.x - m.x1) * ex + (w.y - m.y1) * ey) / ll;
      s = Math.max(0, Math.min(1, s));
      const d = Math.hypot(w.x - (m.x1 + ex * s), w.y - (m.y1 + ey * s));
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  addMember(j, end) {
    const r = this.model.add(j.x, j.y, end.x, end.y, this.tool);
    if (!r.ok) {
      if (r.why !== 'same') { sfx('error', { volume: 0.5 }); this.hud?.toast(this.whyText(r.why)); }
      return;
    }
    sfx(`build${1 + Math.floor(Math.random() * 3)}`, { volume: 0.6 });
    haptic(8);
    this.changed();
    this.particles.burst(end.x, end.y, 6, { color: INK, speed: 1.5, life: 0.35, size: 0.08, grav: 0 });
    if (this.model.cost() > this.level.budget) this.hud?.toast("Over budget: you can test it, but it won't count");
  }

  whyText(why) {
    return {
      long: 'Too long for this material',
      ground: "You can't build inside the ground",
      area: 'Outside the building area',
      start: 'Start from a joint',
      material: 'Not available here',
      anchor: 'Tie balloons to joints you built',
    }[why] || "Can't build there";
  }

  eraseAt(w) {
    const i = this.memberAt(w);
    // balloons first: a tap on a joint with a balloon pops the balloon
    const j = this.jointAt(w);
    if (j && this.model.balloons.some(([x, y]) => x === j.x && y === j.y)) {
      this.model.toggleBalloon(j.x, j.y);
      sfx('erase', { volume: 0.6 });
      return this.changed();
    }
    if (i < 0) return;
    const m = this.model.members[i];
    this.model.removeMember(i);
    sfx('erase', { volume: 0.6 });
    this.particles.burst((m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2, 8, { color: MATERIALS[m.m].blue, speed: 2, life: 0.4, size: 0.12, stick: true });
    this.changed();
  }

  /** After every edit: save, refresh the stress preview, the meter and the buttons. */
  changed() {
    saveBridge(this.n, this.model.text());
    this.broken.clear();
    this.refreshPreview();
    this.dirty = true;
    this.hud?.refresh();
  }

  // Hud API -----------------------------------------------------
  setTool(t) {
    if (this.mode !== 'build') return;
    this.tool = t;
    this.hoverKey = null;
    this.hud?.refresh();
  }

  undo() {
    if (this.mode === 'build' && this.model.undo()) { sfx('erase', { volume: 0.4 }); this.changed(); }
  }

  redo() {
    if (this.mode === 'build' && this.model.redo()) { sfx('build1', { volume: 0.4 }); this.changed(); }
  }

  clearAll() {
    if (this.mode === 'build' && this.model.clear()) { sfx('erase', { volume: 0.6 }); this.changed(); }
  }

  /** Run the bridge without vehicles for a moment: how hard each member works under its own weight. */
  refreshPreview() {
    this.preview.clear();
    if (!this.model.members.length) return;
    const W = createWorld({ ...this.level, vehicles: [] }, parseBridge(this.model.text()));
    const peak = new Map();
    for (let i = 0; i < PREVIEW_TICKS; i++) {
      stepWorld(W);
      if (i < 30) continue; // let it settle first
      for (const m of W.members) {
        if (m.half) continue;
        const v = m.broken ? 1.2 : m.stress;
        if (v > (peak.get(m.id) || 0)) peak.set(m.id, v);
      }
    }
    this.preview = peak;
  }

  // ------------------------------------------------------------ test run

  // Hud API: start a test
  go({ replay = false } = {}) {
    if (this.mode === 'test' && !replay) return;
    if (!this.model.members.length && !this.model.balloons.length) {
      this.hud?.toast('Build a bridge first: drag from a red joint');
      sfx('error', { volume: 0.5 });
      return;
    }
    this.cancelDrag();
    this.mode = 'test';
    this.replaying = replay;
    this.W = createWorld(this.level, parseBridge(this.model.text()));
    this.acc = 0;
    this.speed = 1;
    this.slowUntil = 0;
    this.disp = [];
    this.wheelAngle = this.W.vehicles.map(() => 0);
    this.resultAt = 0;
    this.firstSnapSeen = false;
    // replays run at normal speed up to just before the first snap, then slow down
    this.slowFrom = replay && this.lastFirstBreak ? this.lastFirstBreak.time - 0.6 : Infinity;
    if (!replay) sfx('go', { volume: 0.6 });
    this.redrawStatic();
    this.flash(INK, 0.25);
    this.hud?.refresh();
  }

  // Hud API: back to building (the bridge is unchanged)
  stop() {
    if (this.mode !== 'test') return;
    if (this.W?.result === 'fail' || this.W?.firstBreak) {
      this.broken = new Set(this.W.members.filter((m) => m.broken && !m.half).map((m) => m.id));
    }
    this.mode = 'build';
    this.W = null;
    this.cancelResult?.();
    this.particles.list.length = 0;
    this.gVeh.clear();
    this.redrawStatic();
    this.hud?.refresh();
  }

  flash(color, alpha) {
    const g = this.flashG;
    g.clear();
    g.rect(0, 0, layout.W, layout.H).fill({ color });
    g.alpha = alpha;
    tween(g, { alpha: 0 }, { duration: 220 });
  }

  update(dt) {
    this.t += dt;
    // a card (pause, hint) freezes the test; the result card lets it play out behind
    const frozen = app.overlay && app.overlay.kind !== 'result';
    if (this.mode === 'test' && this.W && !frozen) this.runTicks(dt);
    this.particles.update(dt * (this.speed || 1));
    drawWater(this.gWater, this.level, this.bounds, this.t);
    if (this.mode === 'test') this.drawTest();
    else if (this.dirty || this.particles.list.length || this.level.n === 1) this.drawBuild();
    this.gFx.clear();
    this.particles.draw(this.gFx);
    // screen shake after a snap
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = Math.max(0, this.shakeT) * 40;
      this.world.position.set(this.camX + (Math.random() - 0.5) * a, this.camY + (Math.random() - 0.5) * a);
    } else this.world.position.set(this.camX, this.camY);
    this.hud?.update(dt);
  }

  runTicks(dt) {
    const W = this.W;
    // slow motion: around the first snap of a run, and from just before it in a replay
    let speed = 1;
    if (this.t < this.slowUntil) speed = 0.3;
    if (W.time >= this.slowFrom) speed = 0.3;
    if (speed === 1 && this.fast) speed = 2;
    this.speed = speed;
    this.acc += dt * speed;
    let steps = 0;
    while (this.acc >= TICK && steps < 4) {
      this.acc -= TICK;
      steps++;
      // keep simulating a little after the result (cars drive off, pieces fall), then rest
      if (W.result && W.time > this.resultAt + 3.5) break;
      stepWorld(W);
      this.spinWheels();
      for (const e of W.events) this.onEvent(e);
      if (W.result && !this.resultAt) this.onResult();
    }
    if (steps === 4) this.acc = 0; // a slow frame: drop the backlog rather than fast-forward
  }

  spinWheels() {
    const W = this.W;
    W.vehicles.forEach((v, i) => {
      const [wr, wf] = v.nodes;
      const ux = W.x[wf] - W.x[wr], uy = W.y[wf] - W.y[wr];
      const L = Math.hypot(ux, uy) || 1;
      const vt = (W.vx[wr] * ux + W.vy[wr] * uy) / L;
      this.wheelAngle[i] += (vt * TICK) / v.spec.wheel;
    });
  }

  onEvent(e) {
    if (e.type === 'break') {
      const M = MATERIALS[e.mat];
      const snd = M.rope ? 'snap_rope' : e.mat === 'steel' || e.mat === 'deck' ? 'snap_steel' : 'snap_wood';
      sfx(snd, { volume: 0.8, rate: 0.9 + Math.random() * 0.2 }, 70);
      if (!M.rope) sfx('crunch', { volume: 0.35 }, 150);
      this.particles.burst(e.x, e.y, M.rope ? 6 : 14, { color: [M.blue, AMBER, RED], speed: 3.5, life: 0.9, size: 0.16, stick: true });
      this.shakeT = 0.16;
      haptic(20);
      if (!this.firstSnapSeen) {
        this.firstSnapSeen = true;
        if (!this.replaying) this.slowUntil = this.t + 1.1;
      }
    } else if (e.type === 'splash') {
      sfx('splash', { volume: 0.8 }, 120);
      this.particles.burst(e.x, e.y + 0.2, 22, { color: INK, speed: 5, up: 1.6, vy: 3, life: 1.1, size: 0.14 });
    } else if (e.type === 'arrive') {
      sfx('star', { volume: 0.35 }, 200);
    }
  }

  onResult() {
    const W = this.W;
    this.resultAt = W.time;
    this.lastFirstBreak = W.firstBreak;
    const win = W.result === 'win';
    if (win) {
      const L = this.level;
      this.particles.burst(L.finish - 1, L.area.y1 - 1, 30, { color: [CYAN, AMBER, INK], speed: 6, up: 1.4, vy: 4, life: 1.6, size: 0.2, stick: true, grav: 6 });
    }
    duckMusic(2200);
    this.cancelResult = after(win ? 900 : 1700, () => {
      this.cancelResult = null;
      if (this.mode !== 'test' || this.W !== W) return;
      this.finish(W);
    });
  }

  finish(W) {
    const cost = this.model.cost();
    const L = this.level;
    const win = W.result === 'win';
    const over = cost > L.budget;
    const stars = win && !over ? (cost <= L.stars[0] ? 3 : cost <= L.stars[1] ? 2 : 1) : 0;
    this.testedOnce = true;
    openOverlay('result', { level: this.n, win, over, stars, cost, reason: W.reason, replay: this.replaying });
  }

  // ------------------------------------------------------------ drawing

  drawBuild() {
    this.dirty = false;
    const g = this.gBridge;
    g.clear();
    const m = this.model;
    for (const mem of m.members) {
      const id = memberId(mem);
      // the preview only colours members working hard under their own weight (> 25%), so a
      // sound bridge stays calm ink-white and a weak spot stands out
      const raw = this.preview.get(id) || 0;
      const s = raw > 1 ? 1 : Math.max(0, (raw - 0.25) / 0.75);
      drawMember(g, mem.m, mem.x1, mem.y1, mem.x2, mem.y2, s, { glow: false });
      if (this.broken.has(id)) {
        // broke in the last test: a red cross at the middle
        const cx = X((mem.x1 + mem.x2) / 2), cy = Y((mem.y1 + mem.y2) / 2), r = PPM * 0.22;
        g.moveTo(cx - r, cy - r).lineTo(cx + r, cy + r).moveTo(cx - r, cy + r).lineTo(cx + r, cy - r).stroke({ width: 6, color: RED, cap: 'round' });
      }
    }
    for (const j of m.joints()) drawJoint(g, j.x, j.y, j.anchor);
    for (const [x, y] of m.balloons) drawBalloon(g, x, y, 0);
    // the level-1 hand: a pulsing ring on the left anchor until the first plank is down
    if (this.level.n === 1 && !m.members.length) {
      const k = (this.t * 1.2) % 1;
      const a = this.level.anchors[0];
      g.circle(X(a[0]), Y(a[1]), PPM * (0.3 + 0.5 * k)).stroke({ width: 5, color: CYAN, alpha: 1 - k });
      const ex = 2, t = Math.min(1, (this.t * 0.8) % 1.4);
      g.moveTo(X(a[0]), Y(a[1])).lineTo(X(a[0] + ex * t), Y(a[1])).stroke({ width: 5, color: CYAN, alpha: 0.85 });
      g.circle(X(a[0] + ex * t), Y(a[1]), PPM * 0.16).fill({ color: CYAN });
      this.dirty = true;
    }
    // vehicles waiting on the bank, drawn from a fresh world (cheap)
    if (!this.waiting) this.waiting = createWorld({ ...this.level }, { members: [], balloons: [] });
    this.gVeh.clear();
    this.waiting.vehicles.forEach((v) => drawVehicle(this.gVeh, this.waiting, v, 0));
  }

  drawDrag(p) {
    const g = this.gDrag;
    g.clear();
    this.labels.removeChildren().forEach((c) => c.destroy());
    const dr = this.drag;
    g.circle(X(dr.j.x), Y(dr.j.y), PPM * 0.34).stroke({ width: 4, color: CYAN });
    if (!dr.end) {
      const w = this.toWorld(p);
      g.moveTo(X(dr.j.x), Y(dr.j.y)).lineTo(X(w.x), Y(w.y)).stroke({ width: 3, color: INK, alpha: 0.35 });
      return;
    }
    const M = MATERIALS[this.tool];
    const mem = { x1: dr.j.x, y1: dr.j.y, x2: dr.end.x, y2: dr.end.y, m: this.tool };
    drawMember(g, this.tool, mem.x1, mem.y1, mem.x2, mem.y2, 0, { alpha: 0.9 });
    g.circle(X(dr.end.x), Y(dr.end.y), PPM * 0.3).stroke({ width: 4, color: CYAN });
    // a dimension line along the new member, as on a drawing
    const off = (mem.x2 >= mem.x1 ? -1 : 1) * PPM * 0.55;
    drawDimension(g, X(mem.x1), Y(mem.y1), X(mem.x2), Y(mem.y2), off, CYAN, 2.5 / Math.max(0.4, this.zoom));
    const len = memberLength(mem);
    const exists = this.model.findMember(mem.x1, mem.y1, mem.x2, mem.y2) >= 0;
    const price = memberCost(this.tool, len);
    const label = `${M.name}  ${len.toFixed(1)} m  $${price}${exists ? '  (replace)' : ''}`.toUpperCase();
    const t = text(label, font(22, 14), PAPER_DEEP, { spacing: 2 });
    const bg = panel(t.width + 26, t.height + 14, { fill: CYAN, alpha: 1, stroke: CYAN, c: 8, inner: false });
    const c = new Container();
    c.addChild(bg, t);
    // above the finger / cursor
    const s = this.toScreen(dr.end.x, dr.end.y);
    c.position.set(Math.max(c.width / 2 + 6, Math.min(layout.W - c.width / 2 - 6, s.x)), Math.max(layout.top + 30, s.y - (layout.touch ? 80 : 44)));
    this.labels.addChild(c);
  }

  drawTest() {
    const W = this.W;
    const g = this.gBridge;
    g.clear();
    // members: smoothed stress so colours read calmly
    for (let i = 0; i < W.members.length; i++) {
      const m = W.members[i];
      if (m.broken) continue;
      const prev = this.disp[i] || 0;
      const s = Math.max(m.stress, prev * 0.92);
      this.disp[i] = s;
      const x1 = W.x[m.a], y1 = W.y[m.a], x2 = W.x[m.b], y2 = W.y[m.b];
      const slack = m.rope ? Math.max(0, m.rest - Math.hypot(x2 - x1, y2 - y1)) : 0;
      drawMember(g, m.mat, x1, y1, x2, y2, s, { slack });
    }
    for (let i = 0; i < W.n; i++) {
      const k = W.kind[i];
      if (k === 'joint' || k === 'anchor') drawJoint(g, W.x[i], W.y[i], k === 'anchor');
    }
    for (const i of W.balloons) drawBalloon(g, W.x[i], W.y[i], Math.sin(this.t * 2 + i) * 0.5);
    this.gVeh.clear();
    W.vehicles.forEach((v, i) => drawVehicle(this.gVeh, W, v, this.wheelAngle[i]));
  }
}
