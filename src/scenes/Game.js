// Game: the world (camera, terrain, bridge, vehicles) and both modes.
//   build: drag from a joint to add a member, Erase tool / right-click to remove; two fingers
//          (or right/middle mouse drag) move the view, pinch / wheel zoom.
//   test:  the deterministic sim runs at a fixed 60 Hz tick, drawn every frame.
// The Hud (toolbar, budget meter) is drawn on top and calls the methods marked "Hud API".
// The bridge lives in BridgeModel and is saved after every edit, so a reload or a rotation
// never loses it.
import { Container, Graphics, Matrix, RenderTexture, Sprite } from 'pixi.js';
import cg from '@cg';
import { PPM, INK, INK_DIM, CYAN, RED, AMBER, PAPER_DEEP, PAPER, PENCIL } from '../config.js';
import { drawDesk, drawProps, drawTape, drawShadow, sheetOutline } from '../render/desk.js';
import { Scenery } from '../render/scenery.js';
import { themeFor } from '../render/themes.js';
import { motion } from '../motion.js';
import { layout, font } from '../layout.js';
import { app, openOverlay } from '../app.js';
import { LEVELS } from '../levels/levels.js';
import { BridgeModel, memberLength } from '../model/bridge.js';
import { MATERIALS, memberCost } from '../sim/materials.js';
import { createWorld, stepWorld, parseBridge, memberId, TICK } from '../sim/sim.js';
import { weakSpots, keyMembers, overbuilt } from '../hints.js';
import { VEHICLES } from '../sim/vehicles.js';
import { setDrawTheme, X, Y, drawSheet, drawGrid, drawTerrain, drawWater, drawMember, drawJoint, drawBalloon, drawVehicle, drawDimension, Particles } from '../render/draw.js';
import { getSave, saveBridge } from '../save.js';
import { sfx, haptic, duckMusic } from '../sound.js';
import { text, panel, fitWidth } from '../ui.js';
import { after, tween } from '../tween.js';
import { Hud, tipText, noteHeight } from './Hud.js';

const PREVIEW_TICKS = 100;

/**
 * Does a road (planks or steel deck) join cliff edge a to cliff edge b? Null if so, else where
 * the road from a stops (its furthest point) and b.
 */
function roadGapOf(members, a, b) {
  const k = (x, y) => `${x},${y}`;
  const adj = new Map();
  for (const m of members) {
    if (!MATERIALS[m.m]?.road) continue;
    const p = k(m.x1, m.y1), q = k(m.x2, m.y2);
    if (!adj.has(p)) adj.set(p, []);
    if (!adj.has(q)) adj.set(q, []);
    adj.get(p).push([m.x2, m.y2]);
    adj.get(q).push([m.x1, m.y1]);
  }
  let far = { x: a[0], y: a[1] };
  const seen = new Set([k(a[0], a[1])]);
  const todo = [[a[0], a[1]]];
  while (todo.length) {
    const [x, y] = todo.pop();
    if (x === b[0] && y === b[1]) return null;
    if (x > far.x) far = { x, y };
    for (const [nx, ny] of adj.get(k(x, y)) || []) {
      if (!seen.has(k(nx, ny))) { seen.add(k(nx, ny)); todo.push([nx, ny]); }
    }
  }
  return { from: far, to: { x: b[0], y: b[1] } };
}

/** Add a dashed circle to g's path (the caller strokes). */
function dashedCircle(g, cx, cy, r, on, off) {
  const step = (on + off) / r, da = on / r;
  for (let a = 0; a < Math.PI * 2 - 1e-6; a += step) {
    g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r).arc(cx, cy, r, a, Math.min(a + da, Math.PI * 2));
  }
} // self-weight stress preview: ~1.7 s of sim without vehicles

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
    this.pulses = []; // rings where a member just connected
    this.flashJoints = 0; // joints flash after a press that missed them
    this.weak = []; // hint: ids of members that break or work too hard in a test of this bridge
    this.hintCount = 0; // Hint presses on this level
    this.hintKeys = []; // key members of a 3-star bridge shown so far (one more per Hint); fixed, so a mark never jumps while you edit
    this.over = []; // Improve it: pricey members that carried little load
    this.runPeaks = new Map(); // member id -> peak stress in the current / last test
    this.follow = true; // portrait test: the camera follows the lead vehicle
    this.speedMul = s.settings.speed || 1; // test speed 1x / 2x / 4x, remembered (tester round 2)
    s.next = this.n;

    this.root = new Container();
    app.layers.scene.addChild(this.root);
    // style A: the world is a blueprint sheet taped to a wooden desk. The desk is screen
    // space; the sheet (shadow, paper, tape) moves with the camera, and everything drawn on
    // it is clipped to its worn outline, so vehicles drive in from and off its edges.
    this.deskG = new Graphics();
    this.propsG = new Graphics();
    this.root.addChild(this.deskG, this.propsG);
    this.world = new Container();
    this.root.addChild(this.world);
    this.shadowG = new Graphics();
    // the paper is its own render group, so the touch magnifier can draw it again into a
    // texture; the clip to the sheet's outline sits on a wrapper round it
    this.paper = new Container({ isRenderGroup: true });
    this.paperClip = new Container();
    this.paperClip.addChild(this.paper);
    this.paperMask = new Graphics();
    this.tapeG = new Graphics();
    this.world.addChild(this.shadowG, this.paperClip, this.paperMask, this.tapeG);
    this.paperClip.mask = this.paperMask;
    // style B: each world has its own tint; the scenery lives on the sheet behind the bridge
    this.theme = themeFor(this.level);
    setDrawTheme(this.theme);
    const add = (parent = this.paper) => parent.addChild(new Graphics());
    this.gSheet = add();
    // the "plotter" layer: drawn in by a sweeping pen when the level loads
    this.plot = new Container();
    this.paper.addChild(this.plot);
    this.gSheetGrid = add(this.plot); // the background grid, drifting very slowly (parallax)
    this.gSky = add(this.plot);
    this.gGrid = add(this.plot);
    this.gTerrain = add(this.plot);
    this.gFront = add(this.plot); // reeds, exhaust
    this.plotMask = add();
    this.plotT = motion.reduced ? 1 : 0;
    if (this.plotT < 1) this.plot.mask = this.plotMask;
    this.drawIns = new Map(); // member id -> seconds since placed (pen-stroke draw-in)
    this.celebrate = null;
    this.frameN = 0;
    this.gBridge = add();
    this.gHint = add(); // hints and marks draw ON TOP of the build (tester round 1)
    this.gVeh = add();
    this.gWater = add();
    this.gFx = add();
    this.gDrag = add();
    this.marks = new Container(); // labels of hint / Improve marks (world space, counter-scaled)
    this.paper.addChild(this.marks);
    // screen-space labels (they keep their size whatever the zoom)
    this.labels = new Container();
    this.root.addChild(this.labels);
    this.convoy = new Container(); // phones: what is coming across (opened from the HUD's vehicle chip)
    this.root.addChild(this.convoy);
    this.flashG = new Graphics();
    this.root.addChild(this.flashG);

    this.computeBounds();
    this.redrawStatic();
    this.applyCamera();
    this.drawConvoy();
    this.drawDesk();
    this.refreshPreview();
    this.setupInput();
    this.startIntro();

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
    // `bounds` sets the zoom, `panBounds` how far the view can move. Landscape fits the whole
    // road, vehicles waiting included. Portrait fits the building area tightly, so the grid is
    // as big as the phone allows, and lets the view pan out to the vehicles: a test run
    // follows the lead vehicle in from the bank (tester round 1).
    // A phone on its side (a short view) is tight too, and also fits from just under the
    // banks rather than the river bed: the view can pan down to the water.
    const wide = { x0: Math.min(a.x0 - 1, L.start - 4.2), x1: Math.max(a.x1 + 1, L.finish + 2.5) };
    const short = layout.short; // a phone on its side
    const tight = layout.portrait || short;
    this.bounds = {
      x0: tight ? a.x0 - 0.3 : wide.x0,
      x1: tight ? a.x1 + 0.3 : wide.x1,
      // the water line shows, except that a sideways phone fits from just under the lowest
      // anchor, so the gap gets the room (tester round 3: the gap was ~120 px wide)
      y0: short ? Math.max(L.water - 0.45, Math.min(...L.anchors.map((p) => p[1])) - 3) : L.water - (tight ? 0.45 : 0.7),
      // the vehicle on the bank fits too, roof included (tester round 2: L11's van was cut off)
      y1: Math.max(a.y1 + (tight ? 0.3 : 0.5), L.terrain.left[L.terrain.left.length - 2][1] + (tight ? 2.4 : 2.8)),
    };
    this.panBounds = { x0: Math.min(this.bounds.x0, wide.x0), x1: Math.max(this.bounds.x1, wide.x1), y0: Math.min(this.bounds.y0, L.water - 0.7), y1: this.bounds.y1 };
    // the tip slot (tester round 2: tips covered the car and the very metre they described):
    // the camera keeps a band at the top of the view clear of the building area, for the
    // level's tip and the toasts
    this.slot = L.tip ? noteHeight(tipText(L.tip)) + 30 : 0;
    // the paper: a little beyond everything the camera can show, down past the cut ground.
    // On a phone the sheet fills the whole view (no desk band above it, tester round 2).
    const pb = this.panBounds;
    const v = layout.view, z0 = this.fitZoom();
    const { vh, bh, shift } = this.fitSpace(z0);
    const viewTop = this.bounds.y0 + (this.slot + vh / 2 + bh / 2 + shift) / (PPM * z0);
    this.sheet = { x0: pb.x0 - 0.25, x1: pb.x1 + 0.25, y0: L.water - 7.5, y1: Math.max(pb.y1 + 0.3, viewTop + 0.6) };
    if (tight) {
      // and reaches past both sides of the view, so no edge of it shows
      const half = v.w / 2 / (PPM * z0) + 0.6, mid = (this.bounds.x0 + this.bounds.x1) / 2;
      this.sheet.x0 = Math.min(this.sheet.x0, mid - half);
      this.sheet.x1 = Math.max(this.sheet.x1, mid + half);
    }
    this.frameZ = 0;
    this.scenery = new Scenery(L, this.theme, this.bounds, this.sheet, motion.lite);
    // a phone held upright: a wide, shallow level leaves a band of empty sky, so the camera
    // starts zoomed in as far as keeps every anchor in view (tester round 3), up to x1.35
    const was = this.autoZoom || 1;
    this.autoZoom = 1;
    if (layout.portrait) {
      const ax = L.anchors.map((p) => p[0]);
      const need = Math.max(...ax) - Math.min(...ax) + 1.2;
      const byWidth = (this.bounds.x1 - this.bounds.x0) / need;
      const byHeight = (vh * 0.62) / bh;
      this.autoZoom = Math.max(1, Math.min(1.35, byWidth, byHeight));
    }
    if (Math.abs(this.zoomMul - was) < 1e-6) this.zoomMul = this.autoZoom;
  }

  /** The sheet's worn outline in world px. */
  sheetPts() {
    const S = this.sheet;
    return sheetOutline(X(S.x0), Y(S.y1), X(S.x1), Y(S.y0), { wear: PPM * 0.05, step: PPM * 0.9, seed: this.n });
  }

  /** Shadow and tape: sized in screen px, so redrawn when the zoom changes. */
  drawFrame(z) {
    this.frameZ = z;
    const pts = this.sheetPts();
    this.shadowG.clear();
    drawShadow(this.shadowG, pts, 7 / z, 5 / z);
    this.paperMask.clear().poly(pts, true).fill({ color: 0xffffff });
    const S = this.sheet, t = this.tapeG;
    t.clear();
    const tw = 120 / z, th = 36 / z, ins = 22 / z;
    drawTape(t, X(S.x0) + ins, Y(S.y1) + ins, tw, th, -0.75, 1);
    drawTape(t, X(S.x1) - ins, Y(S.y1) + ins, tw, th, 0.75, 2);
    drawTape(t, X(S.x0) + ins, Y(S.y0) - ins, tw, th, 0.75, 3);
    drawTape(t, X(S.x1) - ins, Y(S.y0) - ins, tw, th, -0.75, 4);
  }

  /** The desk (screen space). On a phone the sheet covers the whole view, so no props. */
  drawDesk() {
    this.deskG.clear();
    // non-blue worlds sit on a cooler, darker desk so the sheet stands out (tester round 3)
    drawDesk(this.deskG, 0, 0, layout.W, layout.H, { seed: 11, board: Math.round(layout.H / 5), color: this.theme.desk });
    this.propsG.clear();
  }

  /** Zoom that fits the bounds into the view under the tip slot. */
  fitZoom() {
    const b = this.bounds, v = layout.view;
    return Math.min(v.w / ((b.x1 - b.x0) * PPM), (v.h - (this.slot || 0)) / ((b.y1 - b.y0) * PPM));
  }

  /**
   * At zoom z: the view's height under the tip slot, the bounds' height on screen, and how far
   * the bounds sit below the middle of that space. A phone held upright sits the building
   * area low, near the thumbs and the toolbar, with the sky above it.
   */
  fitSpace(z) {
    const b = this.bounds, v = layout.view;
    const vh = v.h - (this.slot || 0);
    const bh = (b.y1 - b.y0) * PPM * z;
    const spare = vh - bh;
    // round 3: the board is pulled up to the middle (it sat on the toolbar under a band of
    // empty sky); the ground and river fill the space under it
    const shift = layout.portrait && spare > 0 ? Math.max(0, spare * 0.1) : 0;
    return { vh, bh, shift };
  }

  get zoom() { return this.world.scale.x; }

  applyCamera() {
    const b = this.bounds, v = layout.view;
    const z = this.fitZoom() * this.zoomMul;
    // keep the view inside the pan bounds (centred where the view is bigger than them)
    const pb = this.panBounds || b;
    const mid = X((b.x0 + b.x1) / 2);
    const lo = X(pb.x0) + v.w / 2 / z - mid, hi = X(pb.x1) - v.w / 2 / z - mid;
    this.pan.x = lo > hi ? 0 : Math.max(lo, Math.min(hi, this.pan.x));
    const midY = Y((b.y0 + b.y1) / 2);
    const loY = Y(pb.y1) + v.h / 2 / z - midY - PPM, hiY = Y(pb.y0) - v.h / 2 / z - midY + PPM;
    this.pan.y = loY > hiY ? 0 : Math.max(loY, Math.min(hiY, this.pan.y));
    const cx = X((b.x0 + b.x1) / 2) + this.pan.x, cy = Y((b.y0 + b.y1) / 2) + this.pan.y;
    this.world.scale.set(z);
    // the bounds' middle sits in the middle of the view under the tip slot (lower on a phone)
    const { vh, shift } = this.fitSpace(z); // at the zoom in use, so a zoomed-in view stays above the toolbar
    this.camX = v.x + v.w / 2 - cx * z;
    this.camY = v.y + (this.slot || 0) + vh / 2 + shift - cy * z;
    // labels of marks keep their screen size
    for (const c of this.marks.children) c.scale.set(1 / z);
    if (Math.abs(z - this.frameZ) > 1e-6) this.drawFrame(z);
    this.world.position.set(this.camX, this.camY);
    this.dirty = true;
  }

  relayout() {
    this.computeBounds();
    this.applyCamera();
    this.redrawStatic();
    this.drawConvoy();
    this.drawDesk();
    this.hud?.build();
  }

  /** Hud API: the vehicle chip was tapped. Opens (or closes) the convoy card. */
  toggleConvoy(open = !this.convoyOpen) {
    this.convoyOpen = open && this.mode === 'build';
    this.cancelConvoy?.();
    this.cancelConvoy = this.convoyOpen ? after(4500, () => this.toggleConvoy(false)) : null;
    this.drawConvoy();
  }

  /**
   * A phone (where the vehicles wait off the screen): the vehicles that will cross, drawn large
   * on a scrap of blueprint with their names and weights. Opened from the vehicle chip in the
   * HUD (tester round 2: the always-on card took 40% of the screen).
   */
  drawConvoy() {
    for (const c of this.convoy.removeChildren()) c.destroy({ children: true });
    this.convoyH = 0;
    this.convoy.visible = this.mode === 'build' && !!this.convoyOpen;
    if (!this.convoy.visible) return;
    const room = Math.min(layout.view.h * 0.45, 340);
    const W = createWorld({ ...this.level }, { members: [], balloons: [] });
    const g = new Graphics();
    W.vehicles.forEach((v) => drawVehicle(g, W, v, 0));
    const b = g.getLocalBounds();
    const pw = Math.min(layout.W - 48, 640);
    const ph = room;
    const counts = {};
    for (const k of this.level.vehicles) counts[k] = (counts[k] || 0) + 1;
    const names = Object.entries(counts).map(([k, n]) => `${n > 1 ? n + ' x ' : ''}${VEHICLES[k].name} ${(VEHICLES[k].mass / 1000).toFixed(1)} T`).join(' + ');
    const t = text(`CROSSING: ${names.toUpperCase()}`, font(20, 13), INK_DIM, { spacing: 2 });
    const s = Math.min((pw * 0.72) / b.width, (ph - t.height - 56) / b.height, 1.4);
    g.scale.set(s);
    g.position.set(-(b.x + b.width / 2) * s, -(b.y + b.height / 2) * s - t.height / 2);
    // an arrow along the road to show which way they go
    const a = new Graphics();
    const ay = (b.y + b.height) * s + g.position.y + 12, ax = (b.width * s) / 2;
    a.moveTo(-ax, ay).lineTo(ax, ay).moveTo(ax - 16, ay - 9).lineTo(ax, ay).lineTo(ax - 16, ay + 9).stroke({ width: 3, color: INK_DIM, alpha: 0.8 });
    t.position.set(0, ay + 12 + t.height / 2);
    fitWidth(t, pw - 20);
    // a scrap of blueprint taped to the desk
    const scrapH = Math.min(ph, b.height * s + t.height + 70);
    const scrap = new Graphics();
    const sp = sheetOutline(-pw / 2, -scrapH / 2, pw / 2, scrapH / 2, { wear: 2.5, step: 50, seed: 9 });
    drawShadow(scrap, sp, 6, 4);
    scrap.poly(sp, true).fill({ color: this.theme?.paper ?? PAPER });
    drawTape(scrap, -pw / 2 + 18, -scrapH / 2 + 14, 90, 28, -0.6, 7);
    drawTape(scrap, pw / 2 - 18, -scrapH / 2 + 14, 90, 28, 0.6, 8);
    const inner = new Container();
    inner.addChild(g, a, t);
    inner.y = -((-b.height * s / 2 - t.height / 2) + (t.y + t.height / 2)) / 2; // centre the content on the scrap
    this.convoy.addChild(scrap, inner);
    this.convoy.rotation = 0.012;
    this.convoyH = scrapH;
    // under the tip slot when there is room for it (a phone held upright), else over the tip
    const tipShowing = this.hud?.tipC?.alpha > 0.5;
    const under = tipShowing && layout.view.h - this.slot > scrapH * 2.2;
    if (tipShowing && !under) this.hud.hideTip();
    this.convoy.position.set(layout.W / 2, layout.view.y + (under ? this.slot : 0) + 16 + scrapH / 2);
    this.convoy.alpha = 0;
    tween(this.convoy, { alpha: 1 }, { duration: 160 });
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
    drawSheet(this.gSheet, this.sheet, this.theme, 'paper');
    const S = this.sheet;
    drawSheet(this.gSheetGrid, { x0: S.x0 - 2, x1: S.x1 + 2, y0: S.y0 - 2, y1: S.y1 + 2 }, this.theme, 'grid');
    drawGrid(this.gGrid, this.level, this.mode === 'build');
    drawTerrain(this.gTerrain, this.level, this.theme);
    this.dirty = true;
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

  // Input rules (tester round 1: a missed drag used to pan the camera):
  //   build, one finger / left button: drag from the nearest joint (generous radius); a press
  //     nowhere near a joint does nothing but flash the joints
  //   two fingers: pinch to zoom and drag to pan, together
  //   mouse: wheel zooms, right- or middle-drag pans, a right-click (no drag) erases
  //   test mode: one finger / any button pans (nothing to build)
  onDown(e) {
    // only presses on empty space reach the world (buttons and bars stop propagation)
    if (e.target !== app.root || this.blocked) { this.drag = null; return; }
    if (this.convoyOpen) this.toggleConvoy(false);
    this.intro = null; // a touch ends the opening glide where it is
    const p = this.gp(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: this.zoomMul, w: this.toWorld(mid) };
      this.cancelDrag();
      return;
    }
    const w = this.toWorld(p);
    const base = { id: e.pointerId, sx: p.x, sy: p.y, moved: false, px: this.pan.x, py: this.pan.y };
    if (this.mode !== 'build' || e.button === 1) { this.drag = { ...base, kind: 'pan' }; return; }
    if (e.button === 2) { this.drag = { ...base, kind: 'rpan', w }; return; }
    if (this.tool === 'erase') { this.drag = { ...base, kind: 'erase', w }; return; }
    if (this.tool === 'balloon') { this.drag = { ...base, kind: 'balloon', w }; return; }
    // a press near a joint starts from it (tester round 2: near misses only got a toast)
    const j = this.jointAt(w, e.pointerType === 'mouse' ? 34 : 46, 0.7);
    if (j) {
      this.drag = { ...base, kind: 'build', j, end: null };
      this.hud?.hideTip();
      if (!this.keyLabelOff) { this.keyLabelOff = true; this.dirty = true; }
      haptic(6);
      this.drawDrag(p);
    } else this.drag = { ...base, kind: 'miss' };
  }

  onMove(e) {
    const p = this.gp(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    if (this.pinch) {
      if (this.pointers.size < 2) return;
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // zoom, then move the camera so the world point first under the fingers stays under them
      this.zoomMul = Math.max(1, Math.min(4, this.pinch.z * (d / this.pinch.d)));
      this.follow = false;
      this.applyCamera();
      this.placeWorldPointAt(this.pinch.w, mid);
      return;
    }
    const dr = this.drag;
    if (!dr || dr.id !== e.pointerId) {
      if (!this.drag && this.mode === 'build' && e.pointerType === 'mouse' && !this.blocked) this.hover(p, e.target === app.root);
      return;
    }
    if (Math.hypot(p.x - dr.sx, p.y - dr.sy) > 8) dr.moved = true;
    if ((dr.kind === 'pan' || dr.kind === 'rpan') && dr.moved) {
      const z = this.zoom;
      this.pan.x = dr.px - (p.x - dr.sx) / z;
      this.pan.y = dr.py - (p.y - dr.sy) / z;
      this.follow = false;
      this.applyCamera();
    } else if (dr.kind === 'build') {
      dr.p = p;
      dr.end = this.dragTarget(dr.j, this.toWorld(p));
      this.drawDrag(p);
    }
  }

  /**
   * Where a member dragged from joint j towards w would end: the nearest grid point, valid or
   * not (no silent clipping to the material's reach). { x, y, ok, why } or null (on j itself).
   */
  dragTarget(j, w) {
    let x, y;
    // an existing joint near the finger wins (that's the usual intent: connect to it)
    const near = this.jointAt(w, layout.touch ? 30 : 20);
    if (near && !(near.x === j.x && near.y === j.y)) ({ x, y } = near);
    else {
      // otherwise the grid point that best keeps the drag's direction: of the four grid points
      // around the finger, score distance to the finger plus the sideways offset from the
      // joint-to-finger line, so a slope drawn at 2:1 lands on 2:1 instead of jumping to 1:1
      const dx = w.x - j.x, dy = w.y - j.y, d = Math.hypot(dx, dy) || 1;
      let best = Infinity;
      for (const gx of [Math.floor(w.x), Math.ceil(w.x)]) for (const gy of [Math.floor(w.y), Math.ceil(w.y)]) {
        const off = Math.abs((gx - j.x) * dy - (gy - j.y) * dx) / d;
        const sc = Math.hypot(gx - w.x, gy - w.y) + 0.8 * off;
        if (sc < best) { best = sc; x = gx; y = gy; }
      }
    }
    if (x === j.x && y === j.y) return null;
    let c = this.model.check(j.x, j.y, x, y, this.tool, true);
    // the preview shows what the release will do: a member along another, or over one of
    // another kind, is refused in red (tester round 3)
    if (c.ok) {
      const i = this.model.findMember(j.x, j.y, x, y);
      if ((i >= 0 && !this.model.canSwap(this.model.members[i].m, this.tool)) || (i < 0 && this.model.overlaps(j.x, j.y, x, y, this.tool))) c = { ok: false, why: 'overlap' };
    }
    // too long for one member: a run of equal members along the drag (tester round 2: long
    // decks came out as uneven pieces, and a sloped road as a hump)
    if (!c.ok && c.why === 'long') {
      const path = this.model.path(j.x, j.y, x, y, this.tool);
      if (path) return { x, y, ok: true, why: '', path };
    }
    return { x, y, ok: c.ok, why: c.why };
  }

  /** Move the camera so world point w (metres) sits under p (game px). */
  placeWorldPointAt(w, p) {
    const now = this.toWorld(p);
    this.pan.x += (w.x - now.x) * PPM;
    this.pan.y -= (w.y - now.y) * PPM;
    this.applyCamera();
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
      if (dr.end?.ok) this.addMember(dr.j, dr.end);
      else if (dr.end) this.reject(dr.j, dr.end, dr.end.why);
      else if (!dr.moved) this.hud?.toast(`Drag from a joint to build a ${MATERIALS[this.tool].name.toLowerCase()}`);
    } else if (dr.kind === 'miss') {
      if (!dr.moved) this.hud?.toast('Start on a joint: drag from a red or white circle');
      else this.hud?.toast('Start your drag on a joint. Two fingers move the view.');
      this.flashJoints = 0.6;
      this.dirty = true;
    } else if ((dr.kind === 'erase' || dr.kind === 'rpan') && !dr.moved) {
      this.eraseAt(dr.w);
    } else if (dr.kind === 'balloon' && !dr.moved) {
      const j = this.jointAt(dr.w);
      if (!j || j.anchor) return this.hud?.toast('Tap a joint you built to tie a balloon to it');
      const r = this.model.toggleBalloon(j.x, j.y);
      if (r.ok) {
        sfx(r.added ? 'build2' : 'erase', { volume: 0.6 });
        this.pulse(j.x, j.y);
        this.changed();
      } else if (r.why) this.hud?.toast(this.whyText(r.why));
    }
  }

  clearDrag() {
    this.gDrag.clear();
    if (this.loupe) this.loupe.visible = false;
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

  /** The joint nearest to w within `css` CSS px (and at least 0.5 m). */
  jointAt(w, css = 26, min = 0.5) {
    const r = Math.max(min, this.metresFor(css));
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
    const pts = end.path || [j, end];
    const r = end.path ? this.model.addPath(pts, this.tool) : this.model.add(j.x, j.y, end.x, end.y, this.tool);
    if (!r.ok) {
      if (r.why !== 'same') this.reject(j, end, r.why);
      return;
    }
    sfx(`build${1 + Math.floor(Math.random() * 3)}`, { volume: 0.6 });
    haptic(8);
    for (let i = 0; i < pts.length - 1; i++) {
      // each piece of a run draws in after the one before it
      if (!motion.reduced) this.drawIns.set(memberId({ x1: pts[i].x, y1: pts[i].y, x2: pts[i + 1].x, y2: pts[i + 1].y }), -0.08 * i);
    }
    this.changed();
    for (const q of pts) this.pulse(q.x, q.y);
    if (this.model.cost() > this.level.budget) this.hud?.toast("Over budget: you can test it, but it won't count");
  }

  /**
   * A drag that can't be built: the red ghost stays a moment and blinks where it was, the
   * phone buzzes, and the reason shows in the tip slot (tester round 2: drags failed silently).
   */
  reject(j, end, why) {
    sfx('error', { volume: 0.5 });
    haptic([18, 40, 18]);
    this.rejectFx = { x1: j.x, y1: j.y, x2: end.x, y2: end.y, m: this.tool, t: 0 };
    this.hud?.toast(this.whyText(why), 2800); // long enough to read (tester round 3 missed it)
  }

  whyText(why) {
    return {
      long: `Too long: a ${MATERIALS[this.tool]?.name.toLowerCase() || 'member'} reaches ${MATERIALS[this.tool]?.maxLen ?? ''} m at most. Inside the circle it fits`,
      ground: "You can't build inside the ground",
      area: 'Outside the building area',
      start: 'Start from a joint',
      material: 'Not available here',
      overlap: 'Already built there: erase that member first',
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
    // marks from the last test or hint describe the old bridge: they go (tester round 2)
    this.broken.clear();
    this.firstBroken = null;
    this.needSupport = [];
    this.weak = [];
    this.over = [];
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
    if (this.mode === 'build' && this.model.clear()) {
      sfx('erase', { volume: 0.6 });
      this.weak = [];
      this.changed();
      this.hud?.toast('Bridge cleared. Undo brings it back.');
    }
  }

  // Hud API: a hint is unlocked (free or after the ad); every press shows the weak spots of
  // the bridge as it is now and one more key member of a 3-star bridge
  showHint() {
    if (this.mode !== 'build') this.stop();
    this.hintCount++;
    this.keyLabelOff = false;
    this.weak = weakSpots(this.level, this.model.text());
    const keys = keyMembers(this.level, this.model.text());
    const shown = new Set(this.hintKeys.map((k) => `${k.id}|${k.m}`));
    // the next key member is one the player hasn't built at all (no member between those two
    // joints), preferring one that touches a member that breaks (tester round 3)
    const byId = new Map(this.model.members.map((m) => [memberId(m), m]));
    const weakJoints = new Set(this.weak.flatMap((id) => { const m = byId.get(id); return m ? [`${m.x1},${m.y1}`, `${m.x2},${m.y2}`] : []; }));
    const fresh = keys.filter((k) => !shown.has(`${k.id}|${k.m}`) && this.model.findMember(k.x1, k.y1, k.x2, k.y2) < 0);
    const next = fresh.find((k) => weakJoints.has(`${k.x1},${k.y1}`) || weakJoints.has(`${k.x2},${k.y2}`))
      || fresh[0] || keys.find((k) => !shown.has(`${k.id}|${k.m}`));
    if (next) this.hintKeys.push(next);
    const parts = [];
    if (this.weak.length) parts.push('Red: breaks in a test');
    if (keys.length) parts.push('Dashed: build this');
    else parts.push('You have every key member. Remove what the cars never touch');
    this.hud?.toast(parts.join('. ') + '.', 3600);
    // the build fades for a moment so the hint reads on a full bridge (tester round 2)
    this.hintFade = motion.reduced ? 2.5 : 3.6;
    sfx('star', { volume: 0.5 });
    this.dirty = true;
  }

  // Hud API (Improve it): mark the pricey members that carried little load in the last test
  showImprove() {
    this.over = overbuilt(this.model.members, this.runPeaks);
    this.dirty = true;
    if (this.over.length) {
      const save = this.over.reduce((a, o) => a + o.cost, 0);
      this.hud?.toast(`Amber: $${save} of lazy members. Remove or swap them.`, 3600);
    } else this.hud?.toast('Every member works hard. For 3 stars, try another shape.', 3600);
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
    // no road joins the banks: say so, and show where it stops (tester round 2: the run used
    // to start anyway and fail with "bridge collapsed")
    const gap = replay ? null : this.roadGap();
    if (gap) {
      sfx('error', { volume: 0.5 });
      haptic([18, 40, 18]);
      this.gapFx = { ...gap, t: 0 };
      this.hud?.toast('No road reaches the far bank yet. Join the planks up to the red joint.', 2600);
      return;
    }
    this.cancelDrag();
    this.mode = 'test';
    this.replaying = replay;
    // hint ghosts, red crosses and Improve tags belong to the build view: none float over
    // the test or the replay (tester round 2)
    this.gHint.clear();
    for (const c of this.marks.removeChildren()) c.destroy({ children: true });
    this.W = createWorld(this.level, parseBridge(this.model.text()));
    this.acc = 0;
    this.speed = 1;
    this.slowUntil = 0;
    this.disp = [];
    this.wheelAngle = this.W.vehicles.map(() => 0);
    this.runPeaks = new Map();
    this.over = [];
    this.follow = true;
    this.resultAt = 0;
    this.firstSnapSeen = false;
    // replays run at normal speed up to just before the first snap, then slow down
    this.slowFrom = replay && this.lastFirstBreak ? this.lastFirstBreak.time - 0.6 : Infinity;
    if (!replay) sfx('go', { volume: 0.6 });
    this.redrawStatic();
    this.toggleConvoy(false);
    this.flash(INK, 0.25);
    this.hud?.refresh();
  }

  /** Where the road stops short of the far bank (null if it gets there, or the level's own
   *  3-star bridge doesn't join the banks with road: cars drop in, balloons...). */
  roadGap() {
    const t = this.level.terrain;
    const a = t.left[t.left.length - 2], b = t.right[1];
    if (this.roadRule == null) this.roadRule = !roadGapOf(parseBridge(this.level.ref).members, a, b);
    return this.roadRule ? roadGapOf(this.model.members, a, b) : null;
  }

  /**
   * After a failed test: which member broke first, and the road joints at its ends (or at
   * any broken plank's ends) that nothing but road held up: the likely cause.
   */
  markCause() {
    const W = this.W, m = this.model;
    const fb = W.firstBreak;
    let best = null, bd = Infinity;
    if (fb) for (const mem of m.members) {
      const id = memberId(mem);
      if (!this.broken.has(id)) continue;
      const d = Math.hypot((mem.x1 + mem.x2) / 2 - fb.x, (mem.y1 + mem.y2) / 2 - fb.y);
      if (d < bd) { bd = d; best = id; }
    }
    this.firstBroken = best;
    const held = new Set(), anchors = new Set(this.level.anchors.map(([x, y]) => `${x},${y}`));
    for (const mem of m.members) if (!MATERIALS[mem.m]?.road) for (const k of [`${mem.x1},${mem.y1}`, `${mem.x2},${mem.y2}`]) held.add(k);
    for (const [x, y] of m.balloons) held.add(`${x},${y}`);
    const need = new Map();
    for (const mem of m.members) {
      if (!this.broken.has(memberId(mem)) || !MATERIALS[mem.m]?.road) continue;
      for (const [x, y] of [[mem.x1, mem.y1], [mem.x2, mem.y2]]) {
        const k = `${x},${y}`;
        if (!held.has(k) && !anchors.has(k)) need.set(k, [x, y]);
      }
    }
    this.needSupport = [...need.values()];
  }

  // Hud API: back to building (the bridge is unchanged)
  stop() {
    if (this.mode !== 'test') return;
    if (this.W?.result === 'fail' || this.W?.firstBreak) {
      this.broken = new Set(this.W.members.filter((m) => m.broken && !m.half).map((m) => m.id));
      this.markCause();
    }
    this.mode = 'build';
    this.W = null;
    this.cancelResult?.();
    if (this.celebrate) {
      // back to the camera the player had before the win close-up
      this.zoomMul = this.celebrate.zoomMul;
      this.pan.x = this.celebrate.px; this.pan.y = this.celebrate.py;
      this.celebrate = null;
      this.applyCamera();
    }
    if ((layout.portrait || layout.short) && this.zoomMul <= (this.autoZoom || 1) + 1e-6) { this.pan.x = 0; this.applyCamera(); }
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
    // members drawn in like a pen stroke (~150 ms)
    if (this.drawIns.size) {
      for (const [id, a] of this.drawIns) { if (a + dt >= 0.15) this.drawIns.delete(id); else this.drawIns.set(id, a + dt); }
      // (a run's later pieces start below zero: they wait their turn)
      this.dirty = true;
    }
    this.edgePan(dt);
    this.introPan(dt);
    if (this.mode === 'test') { this.followVehicle(dt); this.celebrateCam(dt); this.drawTest(); }
    else if (this.dirty || this.particles.list.length || this.level.n === 1 || this.needSupport?.length) this.drawBuild();
    this.drawScenery(dt);
    this.gFx.clear();
    this.particles.draw(this.gFx);
    this.drawPulses(dt);
    this.drawPlotter(dt);
    if (this.hintFade > 0) {
      this.hintFade = this.mode === 'build' ? this.hintFade - dt : 0;
      this.gBridge.alpha = this.hintFade > 0 ? 0.4 + 0.6 * Math.max(0, 1 - this.hintFade / 0.4) * (this.hintFade < 0.4 ? 1 : 0) : 1;
    }
    // screen shake after a snap (not with reduced motion)
    if (this.shakeT > 0 && motion.reduced) this.shakeT = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = Math.max(0, this.shakeT) * 40;
      this.world.position.set(this.camX + (Math.random() - 0.5) * a, this.camY + (Math.random() - 0.5) * a);
    } else this.world.position.set(this.camX, this.camY);
    this.hud?.update(dt);
  }

  /**
   * Scenery and water, every frame (every other frame on a low-end device). With reduced
   * motion the scenery is drawn at a fixed time, so it holds still.
   */
  drawScenery(dt) {
    this.frameN++;
    if (motion.lite && this.frameN % 2 && this.frameN > 2) return;
    const st = motion.reduced ? 4 : this.t;
    const sc = this.scenery;
    this.gSky.clear();
    sc.sky(this.gSky, st);
    this.gFront.clear();
    sc.front(this.gFront, st, this.mode === 'build' && !motion.reduced ? this.waiting : null);
    drawWater(this.gWater, this.level, this.sheet, st, this.theme);
    let segs;
    if (this.mode === 'test' && this.W) {
      const W = this.W;
      segs = W.members.filter((m) => !m.broken).map((m) => [W.x[m.a], W.y[m.a], W.x[m.b], W.y[m.b]]);
    } else segs = this.model.members.map((m) => [m.x1, m.y1, m.x2, m.y2]);
    sc.water(this.gWater, st, segs, !motion.reduced);
    // the background grid drifts very slowly, and a touch against camera moves (parallax)
    if (!motion.reduced) this.gSheetGrid.position.set(Math.sin(st * 0.05) * 9 - this.pan.x * 0.05, Math.cos(st * 0.037) * 6 - this.pan.y * 0.05);
  }

  /**
   * A phone frames the gap tightly, so the car waiting on the left bank is out of view: the
   * level opens on the car and the bank, then glides over to the gap (tester round 3).
   */
  startIntro() {
    this.intro = null;
    if (!(layout.portrait || layout.short) || motion.reduced || this.mode !== 'build') return;
    const z = this.fitZoom() * this.zoomMul, v = layout.view, b = this.bounds;
    // the view's left edge just behind the car (about 2.8 m behind its front wheel)
    const want = X(this.level.start - 3.2) + v.w / 2 / z - X((b.x0 + b.x1) / 2);
    this.pan.x = want;
    this.applyCamera();
    if (this.pan.x > -1) { this.pan.x = 0; this.applyCamera(); return; } // the car already shows
    this.intro = { t: 0, from: this.pan.x };
  }

  introPan(dt) {
    const it = this.intro;
    if (!it || app.overlay) return; // waits under an intro card, so the glide is seen
    it.t += dt;
    const k = Math.min(1, Math.max(0, (it.t - 0.9) / 1.0));
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    this.pan.x = it.from * (1 - e);
    this.applyCamera();
    if (k >= 1) this.intro = null;
  }

  /** A build drag held near the left or right edge of the view moves the view that way. */
  edgePan(dt) {
    const dr = this.drag;
    if (!dr || dr.kind !== 'build' || !dr.p) return;
    const edge = 70, v = layout.view;
    const d = dr.p.x < v.x + edge ? -1 : dr.p.x > v.x + v.w - edge ? 1 : 0;
    if (!d) return;
    const before = this.pan.x;
    this.pan.x += (d * 380 * dt) / this.zoom;
    this.applyCamera();
    if (this.pan.x !== before) {
      dr.end = this.dragTarget(dr.j, this.toWorld(dr.p));
      this.drawDrag(dr.p);
    }
  }

  /** The plotter sweep when a level loads: a pen carriage draws the ground and grid in. */
  drawPlotter(dt) {
    if (this.plotT >= 1) return;
    this.plotT = Math.min(1, this.plotT + dt / 0.9);
    const k = 1 - (1 - this.plotT) * (1 - this.plotT);
    const left = this.toWorld({ x: 0, y: 0 }), right = this.toWorld({ x: layout.W, y: layout.H });
    const rx = left.x + (right.x - left.x) * k;
    const S = this.sheet;
    this.plotMask.clear().rect(X(S.x0 - 1), Y(S.y1 + 1), X(rx - S.x0 + 1), PPM * (S.y1 - S.y0 + 2)).fill({ color: 0xffffff });
    // the carriage: a rail across the view and a pen head zigzagging along it
    const g = this.gFx, top = Math.min(S.y1, left.y), bot = Math.max(S.y0, right.y);
    const py = bot + (top - bot) * (0.5 + 0.45 * Math.sin(this.plotT * 40));
    g.moveTo(X(rx), Y(top)).lineTo(X(rx), Y(bot)).stroke({ width: 3, color: this.theme.accent, alpha: 0.6 });
    g.circle(X(rx), Y(py), PPM * 0.14).fill({ color: this.theme.accent }).stroke({ width: 2, color: PAPER_DEEP });
    const a = Math.max(0, Math.min(1, this.plotT * 1.6 - 0.6));
    this.gBridge.alpha = a;
    this.gVeh.alpha = a;
    if (this.plotT >= 1) {
      this.plot.mask = null;
      this.plotMask.clear();
      this.gBridge.alpha = this.gVeh.alpha = 1;
    }
  }

  /** After a win: a short close-up that follows the last vehicle off the bridge. */
  celebrateCam(dt) {
    const c = this.celebrate;
    if (!c || motion.reduced || !this.W) return;
    c.t += dt;
    if (c.t > 2.4) return;
    const W = this.W;
    const v = W.vehicles[W.vehicles.length - 1];
    const vx = (W.x[v.nodes[0]] + W.x[v.nodes[1]]) / 2, vy = (W.y[v.nodes[0]] + W.y[v.nodes[1]]) / 2;
    const k = Math.min(1, dt * 2.5);
    this.zoomMul += (Math.min(4, c.zoomMul * 1.15) - this.zoomMul) * k;
    const b = this.bounds;
    this.pan.x += (X(vx) - X((b.x0 + b.x1) / 2) - this.pan.x) * k;
    this.pan.y += (Y(vy + 0.8) - Y((b.y0 + b.y1) / 2) - this.pan.y) * k * 0.5;
    this.applyCamera();
  }

  /** Phones (tight framing): keep the lead vehicle in view while it drives in and across. */
  followVehicle(dt) {
    if (!(layout.portrait || layout.short) || !this.follow || !this.W) return;
    const W = this.W;
    const v = W.vehicles.find((q) => !q.done) || W.vehicles[W.vehicles.length - 1];
    if (!v) return;
    const [wr, wf] = v.nodes;
    const vx = (W.x[wr] + W.x[wf]) / 2;
    const b = this.bounds;
    const target = X(vx) - X((b.x0 + b.x1) / 2);
    const k = Math.min(1, dt * 4);
    const before = this.pan.x;
    this.pan.x += (target - this.pan.x) * k;
    if (Math.abs(this.pan.x - before) > 0.01) this.applyCamera();
  }

  /** Rings where a member just connected, and joints flashing after a missed press. */
  pulse(x, y, color = CYAN, size = 1) {
    this.pulses.push({ x, y, t: 0, color, size });
  }

  drawPulses(dt) {
    const g = this.gFx;
    this.pulses = this.pulses.filter((p) => (p.t += dt) < 0.45);
    for (const p of this.pulses) {
      const k = p.t / 0.45;
      g.circle(X(p.x), Y(p.y), PPM * (0.18 + 0.45 * k) * (p.size || 1)).stroke({ width: 5, color: p.color ?? CYAN, alpha: 1 - k });
    }
    const gf = this.gapFx;
    if (gf) {
      gf.t += dt;
      if (gf.t > 1.6 || this.mode !== 'build') this.gapFx = null;
      else {
        const a = Math.sin(gf.t * 14) > -0.3 ? 1 : 0.3;
        drawMember(g, 'road', gf.from.x, gf.from.y, gf.to.x, gf.to.y, 0, { ghost: true, color: RED, width: 0.1, alpha: a });
        g.circle(X(gf.to.x), Y(gf.to.y), PPM * (0.3 + 0.1 * Math.sin(gf.t * 9))).stroke({ width: 5, color: RED, alpha: a });
        g.circle(X(gf.from.x), Y(gf.from.y), PPM * 0.3).stroke({ width: 5, color: RED, alpha: a });
      }
    }
    const rj = this.rejectFx;
    if (rj) {
      rj.t += dt;
      if (rj.t > 0.75 || this.mode !== 'build') this.rejectFx = null;
      else {
        const a = (Math.sin(rj.t * 26) > -0.2 ? 1 : 0.25) * (1 - rj.t / 0.75);
        drawMember(g, rj.m, rj.x1, rj.y1, rj.x2, rj.y2, 0, { ghost: true, color: RED, width: 0.11, alpha: a });
        g.circle(X(rj.x2), Y(rj.y2), PPM * 0.3).stroke({ width: 5, color: RED, alpha: a });
      }
    }
    if (this.flashJoints > 0 && this.mode === 'build') {
      this.flashJoints -= dt;
      const a = Math.max(0, Math.sin(this.flashJoints * 18)) * 0.9;
      for (const j of this.model.joints()) g.circle(X(j.x), Y(j.y), PPM * 0.38).stroke({ width: 4, color: CYAN, alpha: a });
    }
  }

  runTicks(dt) {
    const W = this.W;
    // slow motion: around the first snap of a run, and from just before it in a replay
    let speed = 1;
    if (this.t < this.slowUntil) speed = 0.3;
    if (W.time >= this.slowFrom) speed = 0.3;
    if (speed === 1) speed = this.speedMul;
    this.speed = speed;
    this.acc += dt * speed;
    let steps = 0;
    const most = 2 * Math.max(2, this.speedMul);
    while (this.acc >= TICK && steps < most) {
      this.acc -= TICK;
      steps++;
      // keep simulating a little after the result (cars drive off, pieces fall), then rest
      if (W.result && W.time > this.resultAt + 3.5) break;
      stepWorld(W);
      for (const m of W.members) if (!m.half && !m.broken && m.stress > (this.runPeaks.get(m.id) || 0)) this.runPeaks.set(m.id, m.stress);
      this.spinWheels();
      for (const e of W.events) this.onEvent(e);
      if (W.result && !this.resultAt) this.onResult();
    }
    if (steps === most) this.acc = 0; // a slow frame: drop the backlog rather than fast-forward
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
      this.pulse(e.x, e.y, RED, 1.4);
      if (!this.firstSnapSeen) {
        // the first break is a moment: a slow-motion beat, a red flash and a bigger shake
        // (tester round 3: collapses were small and quiet)
        this.firstSnapSeen = true;
        if (!this.replaying) this.slowUntil = this.t + 1.1;
        if (!motion.reduced) { this.flash(RED, 0.16); this.shakeT = 0.32; }
        this.pulse(e.x, e.y, RED, 2.6);
      }
    } else if (e.type === 'splash') {
      sfx('splash', { volume: 0.8 }, 120);
      this.pulse(e.x, this.level.water, INK, 2.2);
      this.pulse(e.x, this.level.water, INK, 3.4);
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
      // dimension-tick confetti over the far bank and the middle of the bridge
      const colors = [PENCIL, this.theme.accent, INK, CYAN];
      const n = motion.reduced ? 10 : 34;
      this.particles.burst(L.finish - 1, L.area.y1 - 1, n, { color: colors, speed: 6, up: 1.4, vy: 4, life: 1.8, size: 0.24, tick: true, grav: 5 });
      if (!motion.reduced) this.particles.burst((L.area.x0 + L.area.x1) / 2, L.area.y1 - 0.5, 24, { color: colors, speed: 5, up: 1.4, vy: 3, life: 1.6, size: 0.22, tick: true, grav: 5 });
      this.follow = false;
      this.celebrate = { t: 0, zoomMul: this.zoomMul, px: this.pan.x, py: this.pan.y };
    }
    duckMusic(2200);
    this.cancelResult = after(win ? 700 : 1700, () => {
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
    // the vehicles got across, but something snapped on the way: one star at most (tester
    // round 2: an unsupported ramp that cracked under the car took 3 stars on L9)
    const snapped = win && !!W.firstBreak;
    let stars = win && !over ? (snapped ? 1 : cost <= L.stars[0] ? 3 : cost <= L.stars[1] ? 2 : 1) : 0;
    // more than one hinted member: 2 stars at most, and the card says so (tester round 3:
    // hints handed over the whole 3-star answer)
    const hinted = this.hintKeys.length >= 2 && stars === 3;
    if (hinted) stars = 2;
    this.testedOnce = true;
    openOverlay('result', { level: this.n, win, over, stars, cost, snapped, hinted, reason: W.reason, replay: this.replaying });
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
      const age = this.drawIns.get(id);
      drawMember(g, mem.m, mem.x1, mem.y1, mem.x2, mem.y2, s, { glow: false, progress: age == null ? 1 : Math.max(0, age) / 0.15 });
      if (this.broken.has(id)) {
        // broke in the last test: a red cross at the middle; the first to go, bigger and ringed
        const first = id === this.firstBroken;
        const cx = X((mem.x1 + mem.x2) / 2), cy = Y((mem.y1 + mem.y2) / 2), r = PPM * (first ? 0.26 : 0.16);
        g.moveTo(cx - r, cy - r).lineTo(cx + r, cy + r).moveTo(cx - r, cy + r).lineTo(cx + r, cy - r).stroke({ width: first ? 7 : 4, color: RED, cap: 'round', alpha: first ? 1 : 0.7 });
        if (first) g.circle(cx, cy, PPM * 0.45).stroke({ width: 4, color: RED });
      }
    }
    // loose ends: a joint with only one member holds nothing up (tester round 1: make
    // unbraced members obvious). An amber ring and a dashed tail.
    const degree = new Map();
    for (const mem of m.members) for (const k of [`${mem.x1},${mem.y1}`, `${mem.x2},${mem.y2}`]) degree.set(k, (degree.get(k) || 0) + 1);
    for (const j of m.joints()) {
      drawJoint(g, j.x, j.y, j.anchor);
      if (!j.anchor && degree.get(`${j.x},${j.y}`) === 1 && !m.balloons.some(([bx, by]) => bx === j.x && by === j.y)) {
        g.circle(X(j.x), Y(j.y), PPM * 0.3).stroke({ width: 4, color: AMBER, alpha: 0.95 });
      }
    }
    for (const [x, y] of m.balloons) drawBalloon(g, x, y, 0);
    // the cause, not the symptom (tester round 3): a road joint nothing held up pulses amber
    for (const [x, y] of this.needSupport || []) {
      const k = (this.t * 1.1) % 1;
      g.circle(X(x), Y(y), PPM * (0.25 + 0.35 * k)).stroke({ width: 5, color: AMBER, alpha: 1 - k });
      g.circle(X(x), Y(y), PPM * 0.22).stroke({ width: 3, color: AMBER });
    }
    this.drawMarks();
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
    const M = MATERIALS[this.tool];
    // the reach of one member: a dashed circle round the start (anything inside fits in one
    // piece; past it the drag lays a run of equal pieces where the grid allows)
    dashedCircle(g, X(dr.j.x), Y(dr.j.y), M.maxLen * PPM, PPM * 0.22, PPM * 0.14);
    g.stroke({ width: 2.5 / Math.max(0.4, this.zoom), color: CYAN, alpha: 0.45 });
    g.circle(X(dr.j.x), Y(dr.j.y), PPM * 0.34).stroke({ width: 4, color: CYAN });
    if (!dr.end) { this.drawLoupe(p, this.toWorld(p)); return; }
    const mem = { x1: dr.j.x, y1: dr.j.y, x2: dr.end.x, y2: dr.end.y, m: this.tool };
    const ok = dr.end.ok;
    const col = ok ? CYAN : RED;
    const pts = dr.end.path || [dr.j, dr.end];
    if (ok) {
      for (let i = 0; i < pts.length - 1; i++) drawMember(g, this.tool, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, 0, { alpha: 0.9 });
      for (let i = 1; i < pts.length - 1; i++) g.circle(X(pts[i].x), Y(pts[i].y), PPM * 0.15).stroke({ width: 3, color: CYAN });
    } else drawMember(g, this.tool, mem.x1, mem.y1, mem.x2, mem.y2, 0, { ghost: true, color: RED, width: 0.09 });
    // the end: a ring, filled when it lands on a joint that is already there
    const onJoint = this.model.isJoint(dr.end.x, dr.end.y);
    if (onJoint && ok) g.circle(X(dr.end.x), Y(dr.end.y), PPM * 0.24).fill({ color: CYAN, alpha: 0.5 });
    g.circle(X(dr.end.x), Y(dr.end.y), PPM * 0.3).stroke({ width: 4, color: col });
    // a dimension line along the new member, as on a drawing
    const off = (mem.x2 >= mem.x1 ? -1 : 1) * PPM * 0.55;
    drawDimension(g, X(mem.x1), Y(mem.y1), X(mem.x2), Y(mem.y2), off, col, 2.5 / Math.max(0.4, this.zoom));
    // the live tag: length and price (a run: how many pieces of what length)
    const n = pts.length - 1;
    const len = memberLength(mem);
    const one = len / n;
    const exists = n === 1 && this.model.findMember(mem.x1, mem.y1, mem.x2, mem.y2) >= 0;
    const price = memberCost(this.tool, one) * n;
    const label = ok
      ? `${n > 1 ? n + ' x ' : ''}${one.toFixed(2)} m · $${price}${exists ? ' · replace' : ''}`
      : dr.end.why === 'long' ? `${len.toFixed(2)} m · max ${M.maxLen} m` : this.whyText(dr.end.why);
    const t = text(label.toUpperCase(), font(22, 14), PAPER_DEEP, { spacing: 2 });
    const bg = panel(t.width + 26, t.height + 14, { fill: col, alpha: 1, stroke: col, c: 8, inner: false });
    const c = new Container();
    c.addChild(bg, t);
    const s = this.toScreen(dr.end.x, dr.end.y);
    if (this.drawLoupe(p, dr.end)) {
      // on touch the tag hangs under the magnifier, both clear of the thumb
      c.position.set(this.loupe.x, this.loupe.y + this.loupe.r + c.height / 2 + 8);
    } else {
      c.position.set(s.x, s.y - 44);
    }
    c.x = Math.max(c.width / 2 + 6, Math.min(layout.W - c.width / 2 - 6, c.x));
    c.y = Math.max(layout.top + c.height / 2 + 6, c.y);
    this.labels.addChild(c);
  }

  /**
   * Touch: a magnifier above the finger showing the sheet round the drag's end at twice the
   * zoom, so the thumb never hides the joint it is aiming for (tester round 2). Returns
   * whether it is showing.
   */
  drawLoupe(p, w) {
    if (!layout.touch) return false;
    const r = Math.round(78 / layout.k), D = r * 2;
    if (!this.loupe || this.loupe.r !== r) {
      this.loupe?.destroy({ children: true });
      this.loupeRT?.destroy(true);
      this.loupeRT = RenderTexture.create({ width: D, height: D, resolution: Math.min(2, layout.k * (window.devicePixelRatio || 1)) });
      const L = new Container();
      const sp = new Sprite(this.loupeRT);
      sp.anchor.set(0.5);
      const mask = new Graphics().circle(0, 0, r).fill({ color: 0xffffff });
      sp.mask = mask;
      const rim = new Graphics();
      rim.circle(3, 6, r + 4).fill({ color: 0x000000, alpha: 0.25 });
      rim.circle(0, 0, r + 4).fill({ color: PAPER_DEEP });
      const ring = new Graphics();
      ring.circle(0, 0, r).stroke({ width: 4, color: INK });
      ring.moveTo(-10, 0).lineTo(10, 0).moveTo(0, -10).lineTo(0, 10).stroke({ width: 2, color: INK, alpha: 0.7 });
      L.addChild(rim, sp, mask, ring);
      L.r = r;
      this.loupe = L;
      this.root.addChild(L);
    }
    const L = this.loupe;
    L.visible = true;
    const z2 = this.zoom * 2;
    const m = new Matrix().scale(z2, z2).translate(r - X(w.x) * z2, r - Y(w.y) * z2);
    app.pixi.renderer.render({ container: this.paper, target: this.loupeRT, clear: true, transform: m });
    // above the finger; below it when the finger is near the top of the screen
    const lift = r + 70 / layout.k;
    const above = p.y - lift - r > layout.top;
    L.position.set(Math.max(r + 8, Math.min(layout.W - r - 8, p.x)), above ? p.y - lift : p.y + lift);
    return true;
  }

  /** Hint and Improve marks, drawn over the bridge. */
  drawMarks() {
    const g = this.gHint;
    g.clear();
    for (const c of this.marks.removeChildren()) c.destroy({ children: true });
    if (this.mode !== 'build') return;
    const byId = new Map(this.model.members.map((m) => [memberId(m), m]));
    const tag = (str, x, y, fill, ink = PAPER_DEEP) => {
      const t = text(str, font(17, 12), ink, { spacing: 1 });
      const c = new Container();
      c.addChild(panel(t.width + 16, t.height + 8, { fill, alpha: 0.95, stroke: fill, c: 6, inner: false }), t);
      c.position.set(X(x), Y(y));
      c.scale.set(1 / this.zoom);
      this.marks.addChild(c);
    };
    // weak spots (still built): a red band over the member
    for (const id of this.weak) {
      const m = byId.get(id);
      if (!m) continue;
      g.moveTo(X(m.x1), Y(m.y1)).lineTo(X(m.x2), Y(m.y2)).stroke({ width: PPM * 0.34, color: RED, alpha: 0.45, cap: 'round' });
    }
    // key members of a 3-star bridge, one more per Hint press; each goes once it is built
    if (this.hintKeys.length && getSave().hints[this.n]) {
      const have = new Set(this.model.members.map((m) => `${memberId(m)}|${m.m}`));
      const keys = this.hintKeys.filter((k) => !have.has(`${k.id}|${k.m}`));
      keys.forEach((k) => {
        drawMember(g, k.m, k.x1, k.y1, k.x2, k.y2, 0, { ghost: true, color: CYAN, width: 0.08 });
        g.circle(X(k.x1), Y(k.y1), PPM * 0.16).stroke({ width: 3, color: CYAN }).circle(X(k.x2), Y(k.y2), PPM * 0.16).stroke({ width: 3, color: CYAN });
      });
      // the newest one is named, beside it on the side away from the road (never over the
      // deck or a vehicle, tester round 2)
      const k = keys[keys.length - 1];
      // the label goes once you start building (tester round 3: it covered joints)
      if (k && k === this.hintKeys[this.hintKeys.length - 1] && !this.keyLabelOff) {
        const p = this.besideMember(k);
        tag(`KEY: ${MATERIALS[k.m].name.toUpperCase()}`, p.x, p.y, CYAN);
      }
    }
    // Improve it: pricey members that did little in the last test
    for (const o of this.over) {
      const m = byId.get(o.id);
      if (!m) continue;
      g.moveTo(X(m.x1), Y(m.y1)).lineTo(X(m.x2), Y(m.y2)).stroke({ width: PPM * 0.3, color: AMBER, alpha: 0.5, cap: 'round' });
      tag(`$${o.cost} · ${Math.round(o.s * 100)}%`, (m.x1 + m.x2) / 2, (m.y1 + m.y2) / 2 + 0.4, AMBER);
    }
  }

  /** A point 0.8 m to one side of member k: above it when it is over the road, else below. */
  besideMember(k) {
    const road = this.roadY();
    const mx = (k.x1 + k.x2) / 2, my = (k.y1 + k.y2) / 2;
    const dx = k.x2 - k.x1, dy = k.y2 - k.y1, l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    const up = my >= road - 0.05;
    if ((up && ny < 0) || (!up && ny > 0) || (Math.abs(ny) < 0.2 && nx * (mx - (this.level.area.x0 + this.level.area.x1) / 2) < 0)) { nx = -nx; ny = -ny; }
    return { x: mx + nx * 0.8, y: my + ny * 0.8 };
  }

  /** The road's height: the higher cliff edge. */
  roadY() {
    const t = this.level.terrain;
    return Math.max(t.left[t.left.length - 2][1], t.right[1][1]);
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
