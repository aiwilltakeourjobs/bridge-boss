// Game: the world (camera, terrain, bridge, vehicles) and both modes.
//   build: drag from a joint to add a member, Erase tool / right-click to remove, pan + zoom.
//   test:  the deterministic sim runs at a fixed 60 Hz tick, drawn every frame.
// The Hud scene (toolbar, budget meter) runs on top and calls the methods marked "Hud API".
// The bridge lives in BridgeModel and is saved after every edit, so a reload or a rotation
// never loses it.
import Phaser from 'phaser';
import cg from '@cg';
import { PPM, BLUEPRINT } from '../config.js';
import { layout, updateLayout, font } from '../layout.js';
import { LEVELS } from '../levels/levels.js';
import { BridgeModel, memberLength } from '../model/bridge.js';
import { MATERIALS, memberCost } from '../sim/materials.js';
import { createWorld, stepWorld, parseBridge, memberId, TICK } from '../sim/sim.js';
import { X, Y, SKY, drawBackdrop, drawGrid, drawTerrain, drawWater, drawMember, drawJoint, drawBalloon, drawVehicle, Particles } from '../render/draw.js';
import { getSave, saveBridge } from '../save.js';
import { sfx, haptic, duckMusic } from '../sound.js';
import { text } from '../ui.js';

const PREVIEW_TICKS = 100; // self-weight stress preview: ~1.7 s of sim without vehicles

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    this.n = Math.max(1, Math.min(LEVELS.length, data?.level || 1));
    this.level = LEVELS[this.n - 1];
  }

  create() {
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
    s.next = this.n;

    const add = (d) => this.add.graphics().setDepth(d);
    this.gBack = add(0);
    this.gGrid = add(1);
    this.gTerrain = add(2);
    this.gGhost = add(3);
    this.gBridge = add(4);
    this.gVeh = add(5);
    this.gWater = add(6);
    this.gFx = add(7);
    this.gDrag = add(8);
    this.dragLabel = text(this, 0, 0, '', font(22, 15), '#ffffff', { fontStyle: '700', backgroundColor: '#0b2545', padding: { x: 10, y: 6 } })
      .setDepth(9).setVisible(false);

    updateLayout(this);
    this.computeBounds();
    this.setLook('blue');
    this.applyCamera();
    this.refreshPreview();
    this.setupInput();

    this.scene.launch('Hud', { level: this.n });
    this.hud = this.scene.get('Hud');
    this.overlay = this.scene.get('Overlay');

    const onRelayout = () => this.relayout();
    this.game.events.on('relayout', onRelayout);
    this.events.once('shutdown', () => {
      this.game.events.off('relayout', onRelayout);
      this.scene.stop('Hud');
      cg.clearContext();
    });
    cg.setContext({ level: this.n });
    cg.gameplayStart();
    // the level's intro card (new material, first-time tips) once per save
    this.time.delayedCall(250, () => this.hud?.showIntro?.());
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
      waterY: L.water,
    };
  }

  fitZoom() {
    const b = this.bounds, v = layout.view;
    return Math.min(v.w / ((b.x1 - b.x0) * PPM), v.h / ((b.y1 - b.y0) * PPM));
  }

  applyCamera() {
    const cam = this.cameras.main;
    const b = this.bounds, v = layout.view;
    const z = this.fitZoom() * this.zoomMul;
    // keep the view centre inside the level
    const maxX = ((b.x1 - b.x0) * PPM * (1 - 1 / this.zoomMul)) / 2;
    const maxY = ((b.y1 - b.y0) * PPM * (1 - 1 / this.zoomMul)) / 2 + PPM;
    this.pan.x = Phaser.Math.Clamp(this.pan.x, -maxX, maxX);
    this.pan.y = Phaser.Math.Clamp(this.pan.y, -maxY, maxY);
    const cx = X((b.x0 + b.x1) / 2) + this.pan.x, cy = Y((b.y0 + b.y1) / 2) + this.pan.y;
    cam.setZoom(z);
    cam.centerOn(cx - (v.x + v.w / 2 - layout.W / 2) / z, cy - (v.y + v.h / 2 - layout.H / 2) / z);
    this.dirty = true;
  }

  relayout() {
    updateLayout(this);
    this.computeBounds();
    this.cameras.main.setSize(layout.W, layout.H);
    this.applyCamera();
    this.dragLabel.setFontSize(font(22, 15));
    this.redrawStatic();
  }

  /** Metres under a screen point. */
  toWorld(p) {
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    return { x: w.x / PPM, y: -w.y / PPM };
  }

  /** Metres covered by `css` CSS px on screen (for touch targets). */
  metresFor(css) {
    return css / layout.k / this.cameras.main.zoom / PPM;
  }

  // ------------------------------------------------------------ looks

  setLook(look) {
    this.look = look;
    this.cameras.main.setBackgroundColor(look === 'day' ? SKY : BLUEPRINT);
    this.redrawStatic();
  }

  redrawStatic() {
    drawBackdrop(this.gBack, this.bounds, this.look);
    drawGrid(this.gGrid, this.level, this.look);
    drawTerrain(this.gTerrain, this.level, this.look);
    this.drawGhost();
    this.dirty = true;
  }

  drawGhost() {
    this.gGhost.clear();
    if (this.look !== 'blue' || !getSave().hints[this.n]) return;
    for (const m of parseBridge(this.level.hint).members) {
      drawMember(this.gGhost, m.m, m.x1, m.y1, m.x2, m.y2, 'blue', 0, { ghost: true, alpha: 0.28 });
    }
  }

  // ------------------------------------------------------------ input

  setupInput() {
    const inp = this.input;
    inp.setGlobalTopOnly(false); // see overHud
    inp.mouse?.disableContextMenu();
    this.drag = null;
    this.pinch = null;

    inp.on('pointerdown', (p) => this.onDown(p));
    inp.on('pointermove', (p) => this.onMove(p));
    inp.on('pointerup', (p) => this.onUp(p));
    inp.on('pointerupoutside', (p) => this.onUp(p));
    inp.on('wheel', (p, _o, _dx, dy) => {
      if (this.overHud(p)) return;
      this.zoomAt(p, dy > 0 ? 1 / 1.15 : 1.15);
    });
    inp.keyboard?.on('keydown', (e) => this.onKey(e));
  }

  /** True when the pointer is on a HUD object that is showing (bars, buttons, cards). */
  overHud(p) {
    const scenes = [this.hud, this.overlay].filter((h) => h && h.sys.isActive());
    const shown = (o) => { for (let q = o; q; q = q.parentContainer) if (!q.visible || q.alpha === 0) return false; return true; };
    return scenes.some((h) => h.input.hitTestPointer(p).some(shown));
  }

  downs() {
    return [this.input.pointer1, this.input.pointer2].filter((q) => q && q.isDown);
  }

  onDown(p) {
    if (this.overHud(p) || this.blocked) { this.drag = null; return; }
    const ds = this.downs();
    if (ds.length >= 2) {
      const [a, b] = ds;
      this.pinch = { d: Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y), z: this.zoomMul };
      this.cancelDrag();
      return;
    }
    const w = this.toWorld(p);
    const base = { id: p.id, sx: p.x, sy: p.y, moved: false, px: this.pan.x, py: this.pan.y };
    if (this.mode !== 'build') { this.drag = { ...base, kind: 'pan' }; return; }
    if (p.rightButtonDown()) { this.drag = { ...base, kind: 'erase', w }; return; }
    if (this.tool === 'erase') { this.drag = { ...base, kind: 'erase', w }; return; }
    if (this.tool === 'balloon') { this.drag = { ...base, kind: 'balloon', w }; return; }
    const j = this.jointAt(w);
    if (j) {
      this.drag = { ...base, kind: 'build', j, end: null };
      this.hud?.hideTip?.();
      haptic(6);
    } else this.drag = { ...base, kind: 'pan' };
  }

  onMove(p) {
    if (this.pinch) {
      const ds = this.downs();
      if (ds.length < 2) return;
      const [a, b] = ds;
      const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      this.setZoomMul(this.pinch.z * (d / this.pinch.d), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return;
    }
    const dr = this.drag;
    if (!dr || dr.id !== p.id) {
      if (!p.isDown && this.mode === 'build') this.hover(p);
      return;
    }
    if (Math.hypot(p.x - dr.sx, p.y - dr.sy) > 8) dr.moved = true;
    if (dr.kind === 'pan' && dr.moved) {
      const z = this.cameras.main.zoom;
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

  onUp(p) {
    if (this.pinch) {
      if (this.downs().length === 0) this.pinch = null;
      this.drag = null;
      return;
    }
    const dr = this.drag;
    if (!dr || dr.id !== p.id) return;
    this.drag = null;
    this.gDrag.clear();
    this.dragLabel.setVisible(false);
    if (this.mode !== 'build') return;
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
        sfx(this, r.added ? 'build2' : 'erase', { volume: 0.6 });
        this.changed();
      }
    }
  }

  cancelDrag() {
    this.drag = null;
    this.gDrag.clear();
    this.dragLabel.setVisible(false);
  }

  hover(p) {
    if (layout.touch || this.overHud(p)) { if (this.hoverJ) { this.hoverJ = null; this.gDrag.clear(); } return; }
    const w = this.toWorld(p);
    const j = this.tool === 'erase' ? null : this.jointAt(w);
    const m = this.tool === 'erase' ? this.memberAt(w) : -1;
    const key = j ? `${j.x},${j.y}` : m >= 0 ? `m${m}` : '';
    if (key === this.hoverKey) return;
    this.hoverKey = key;
    this.gDrag.clear();
    if (j) {
      this.gDrag.lineStyle(4, 0xffd23f, 1);
      this.gDrag.strokeCircle(X(j.x), Y(j.y), PPM * 0.34);
    } else if (m >= 0) {
      const mm = this.model.members[m];
      this.gDrag.lineStyle(PPM * 0.3, 0xff5a5a, 0.55);
      this.gDrag.lineBetween(X(mm.x1), Y(mm.y1), X(mm.x2), Y(mm.y2));
    }
  }

  zoomAt(p, f) {
    this.setZoomMul(this.zoomMul * f, p);
  }

  /** Zoom keeping the world point under `p` (screen) where it is. */
  setZoomMul(mul, p) {
    const before = p ? this.cameras.main.getWorldPoint(p.x, p.y) : null;
    this.zoomMul = Phaser.Math.Clamp(mul, 1, 4);
    this.applyCamera();
    if (before) {
      const after = this.cameras.main.getWorldPoint(p.x, p.y);
      this.pan.x += before.x - after.x;
      this.pan.y += before.y - after.y;
      this.applyCamera();
    }
  }

  onKey(e) {
    if (this.blocked || this.overlay?.sys.isActive()) return;
    const k = e.code;
    if (k === 'Space') { e.preventDefault?.(); return this.mode === 'build' ? this.go() : this.stop(); }
    if (k === 'Escape' || k === 'KeyP') return this.hud?.openPause();
    if (this.mode !== 'build') return;
    if (k === 'KeyZ' && e.shiftKey) return this.redo();
    if (k === 'KeyZ') return this.undo();
    if (k === 'KeyY') return this.redo();
    if (k === 'KeyE') return this.setTool('erase');
    const d = /^Digit([1-9])$/.exec(k);
    if (d) {
      const tools = this.tools();
      const t = tools[+d[1] - 1];
      if (t) this.setTool(t);
    }
  }

  // ------------------------------------------------------------ build

  tools() {
    return this.level.materials.slice();
  }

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
      if (r.why !== 'same') { sfx(this, 'error', { volume: 0.5 }); this.hud?.toast(this.whyText(r.why)); }
      return;
    }
    sfx(this, `build${1 + Math.floor(Math.random() * 3)}`, { volume: 0.6 });
    haptic(8);
    this.changed();
    // a puff of sawdust at the new joint
    this.particles.burst(end.x, end.y, 6, { color: 0xffffff, speed: 1.5, life: 0.35, size: 0.06, grav: 0 });
    if (this.model.cost() > this.level.budget) this.hud?.toast('Over budget: you can test it, but it won’t count');
  }

  whyText(why) {
    return {
      long: 'Too long for this material',
      ground: 'You can’t build inside the ground',
      area: 'Outside the building area',
      start: 'Start from a joint',
      material: 'Not available here',
    }[why] || 'Can’t build there';
  }

  eraseAt(w) {
    const i = this.memberAt(w);
    // balloons first: a tap on a joint with a balloon pops the balloon
    const j = this.jointAt(w);
    if (j && this.model.balloons.some(([x, y]) => x === j.x && y === j.y)) {
      this.model.toggleBalloon(j.x, j.y);
      sfx(this, 'erase', { volume: 0.6 });
      return this.changed();
    }
    if (i < 0) return;
    const m = this.model.members[i];
    this.model.removeMember(i);
    sfx(this, 'erase', { volume: 0.6 });
    this.particles.burst((m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2, 8, { color: MATERIALS[m.m].blue, speed: 2, life: 0.4, size: 0.07 });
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
    if (this.mode === 'build' && this.model.undo()) { sfx(this, 'erase', { volume: 0.4 }); this.changed(); }
  }

  redo() {
    if (this.mode === 'build' && this.model.redo()) { sfx(this, 'build1', { volume: 0.4 }); this.changed(); }
  }

  clearAll() {
    if (this.mode === 'build' && this.model.clear()) { sfx(this, 'erase', { volume: 0.6 }); this.changed(); }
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
      sfx(this, 'error', { volume: 0.5 });
      return;
    }
    this.cancelDrag();
    this.mode = 'test';
    this.replaying = replay;
    this.W = createWorld(this.level, parseBridge(this.model.text()));
    this.acc = 0;
    this.speed = 1;
    this.slowUntil = 0;
    this.endTimer = null;
    this.disp = [];
    this.wheelAngle = this.W.vehicles.map(() => 0);
    this.resultShown = false;
    this.resultAt = 0;
    this.firstSnapSeen = false;
    // replays run at normal speed up to just before the first snap, then slow down
    this.slowFrom = replay && this.lastFirstBreak ? this.lastFirstBreak.time - 0.6 : Infinity;
    if (!replay) sfx(this, 'go', { volume: 0.6 });
    this.setLook('day');
    this.flash(0xffffff, 180);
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
    this.particles.list.length = 0;
    this.gVeh.clear();
    this.setLook('blue');
    this.hud?.refresh();
    this.time.timeScale = 1;
  }

  flash(color, ms) {
    this.cameras.main.flash(ms, (color >> 16) & 255, (color >> 8) & 255, color & 255);
  }

  update(_time, delta) {
    const dt = Math.min(0.1, delta / 1000);
    this.t += dt;
    if (this.mode === 'test' && this.W) this.runTicks(dt);
    this.particles.update(dt * (this.speed || 1));
    drawWater(this.gWater, this.level, this.bounds, this.look, this.t);
    if (this.mode === 'test') this.drawTest();
    else if (this.dirty || this.particles.list.length || this.level.n === 1) this.drawBuild();
    this.gFx.clear();
    this.particles.draw(this.gFx);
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
      let ux = W.x[wf] - W.x[wr], uy = W.y[wf] - W.y[wr];
      const L = Math.hypot(ux, uy) || 1;
      const vt = (W.vx[wr] * ux + W.vy[wr] * uy) / L;
      this.wheelAngle[i] += (vt * TICK) / v.spec.wheel;
    });
  }

  onEvent(e) {
    if (e.type === 'break') {
      const M = MATERIALS[e.mat];
      const snd = M.rope ? 'snap_rope' : e.mat === 'steel' || e.mat === 'deck' ? 'snap_steel' : 'snap_wood';
      sfx(this, snd, { volume: 0.8, rate: 0.9 + Math.random() * 0.2 }, 70);
      if (!M.rope) sfx(this, 'crunch', { volume: 0.35 }, 150);
      this.particles.burst(e.x, e.y, M.rope ? 6 : 14, { color: [M.color, M.dark, 0xffffff], speed: 3.5, life: 0.9, size: 0.12, rect: true });
      this.cameras.main.shake(140, 0.004);
      haptic(20);
      if (!this.firstSnapSeen) {
        this.firstSnapSeen = true;
        if (!this.replaying) this.slowUntil = this.t + 1.1;
      }
    } else if (e.type === 'splash') {
      sfx(this, 'splash', { volume: 0.8 }, 120);
      this.particles.burst(e.x, e.y + 0.2, 26, { color: [0xbfe4ff, 0xffffff, 0x58a9e3], speed: 5, up: 1.6, vy: 3, life: 1.1, size: 0.13 });
    } else if (e.type === 'arrive') {
      sfx(this, 'star', { volume: 0.35 }, 200);
    }
  }

  onResult() {
    const W = this.W;
    this.resultAt = W.time;
    this.lastFirstBreak = W.firstBreak;
    const win = W.result === 'win';
    if (win) {
      // confetti over the far bank
      const L = this.level;
      this.particles.burst(L.finish - 1, L.area.y1 - 1, 40, { color: [0xffd23f, 0xff5f7e, 0x4fc3f7, 0x3ddc97, 0xc792ea], speed: 6, up: 1.4, vy: 4, life: 1.8, size: 0.1, rect: true, grav: 6 });
    }
    duckMusic(2200);
    this.time.delayedCall(win ? 900 : 1700, () => {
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
    this.resultShown = true;
    this.hud?.showResult({ win, over, stars, cost, reason: W.reason, replay: this.replaying });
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
      // sound bridge stays calm blue-white and a weak spot stands out
      const raw = this.preview.get(id) || 0;
      const s = raw > 1 ? 1 : Math.max(0, (raw - 0.25) / 0.75);
      drawMember(g, mem.m, mem.x1, mem.y1, mem.x2, mem.y2, 'blue', s);
      if (this.broken.has(id)) {
        // broke in the last test: a red cross at the middle
        const cx = X((mem.x1 + mem.x2) / 2), cy = Y((mem.y1 + mem.y2) / 2), r = PPM * 0.22;
        g.lineStyle(6, 0xff3b30, 1);
        g.lineBetween(cx - r, cy - r, cx + r, cy + r);
        g.lineBetween(cx - r, cy + r, cx + r, cy - r);
      }
    }
    for (const j of m.joints()) drawJoint(g, j.x, j.y, 'blue', j.anchor);
    for (const [x, y] of m.balloons) drawBalloon(g, x, y, 'blue', 0);
    // the level-1 hand: a pulsing ring on the left anchor until the first plank is down
    if (this.level.n === 1 && !m.members.length) {
      const k = (this.t * 1.2) % 1;
      const a = this.level.anchors[0];
      g.lineStyle(5, 0xffd23f, 1 - k);
      g.strokeCircle(X(a[0]), Y(a[1]), PPM * (0.3 + 0.5 * k));
      const ex = 2, t = Math.min(1, (this.t * 0.8) % 1.4);
      g.lineStyle(5, 0xffd23f, 0.85);
      g.lineBetween(X(a[0]), Y(a[1]), X(a[0] + ex * t), Y(a[1]));
      g.fillStyle(0xffd23f, 1);
      g.fillCircle(X(a[0] + ex * t), Y(a[1]), PPM * 0.16);
    }
    // vehicles waiting on the bank, drawn from a fresh world (cheap)
    if (!this.waiting) this.waiting = createWorld({ ...this.level }, { members: [], balloons: [] });
    this.gVeh.clear();
    this.waiting.vehicles.forEach((v) => drawVehicle(this.gVeh, this.waiting, v, 0));
  }

  drawDrag(p) {
    const g = this.gDrag;
    g.clear();
    const dr = this.drag;
    const z = this.cameras.main.zoom;
    g.lineStyle(4, 0xffd23f, 1);
    g.strokeCircle(X(dr.j.x), Y(dr.j.y), PPM * 0.34);
    if (!dr.end) {
      this.dragLabel.setVisible(false);
      const w = this.toWorld(p);
      g.lineStyle(3, 0xffffff, 0.35);
      g.lineBetween(X(dr.j.x), Y(dr.j.y), X(w.x), Y(w.y));
      return;
    }
    const M = MATERIALS[this.tool];
    const mem = { x1: dr.j.x, y1: dr.j.y, x2: dr.end.x, y2: dr.end.y, m: this.tool };
    drawMember(g, this.tool, mem.x1, mem.y1, mem.x2, mem.y2, 'blue', 0, { alpha: 0.9 });
    g.lineStyle(4, 0xffd23f, 1);
    g.strokeCircle(X(dr.end.x), Y(dr.end.y), PPM * 0.3);
    const len = memberLength(mem);
    const exists = this.model.findMember(mem.x1, mem.y1, mem.x2, mem.y2) >= 0;
    const price = memberCost(this.tool, len);
    this.dragLabel.setText(`${M.name} ${len.toFixed(1)} m  $${price}${exists ? ' (replace)' : ''}`);
    // above the finger / cursor, scaled to stay the same size on screen
    this.dragLabel.setScale(1 / z).setOrigin(0.5, 1).setVisible(true);
    this.dragLabel.setPosition(X(dr.end.x), Y(dr.end.y) - (layout.touch ? 70 : 34) / z);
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
      drawMember(g, m.mat, x1, y1, x2, y2, 'day', s, { slack });
    }
    for (let i = 0; i < W.n; i++) {
      const k = W.kind[i];
      if (k === 'joint' || k === 'anchor') drawJoint(g, W.x[i], W.y[i], 'day', k === 'anchor');
    }
    for (const i of W.balloons) drawBalloon(g, W.x[i], W.y[i], 'day', Math.sin(this.t * 2 + i) * 0.5);
    this.gVeh.clear();
    W.vehicles.forEach((v, i) => drawVehicle(this.gVeh, W, v, this.wheelAngle[i]));
  }
}
