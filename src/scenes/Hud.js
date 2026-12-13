// Hud: the top bar (pause, the level's title block, the budget ruler, sound) and the bottom
// toolbar (materials, Erase, Undo, Redo, Clear, Hint, Go / Edit, Fast). Built from `layout`,
// rebuilt on resize. Talks to the Game through its "Hud API" methods.
// Style A: the top bar is a manila title block with a printed ruler for the budget; the
// toolbar is a wooden pencil tray holding paper tabs; tips and toasts are sticky notes.
import { Container, Graphics, Rectangle } from 'pixi.js';
import { layout, tap, font } from '../layout.js';
import { app, openOverlay } from '../app.js';
import { LEVELS, PLACES } from '../levels/levels.js';
import { MATERIALS, BALLOON } from '../sim/materials.js';
import { drawMember, drawVehicle } from '../render/draw.js';
import { createWorld } from '../sim/sim.js';
import { VEHICLES } from '../sim/vehicles.js';
import { text, iconButton, soundButton, button, pressable, fitWidth, note, blueChip } from '../ui.js';
import { icon, star } from '../icons.js';
import { tween, killTweensOf, ease } from '../tween.js';
import { getSave, persist, seen, markSeen } from '../save.js';
import { MANILA, MANILA_DARK, TRAY, CARD, CARD_EDGE, UI_INK, UI_DIM, PENCIL, ORANGE, REDPEN, SHADOW, DESK_DARK, NOTE } from '../config.js';
const INK = UI_INK, INK_DIM = UI_DIM;

/** The level's tip as shown (Tap / Click to suit the device, straight quotes). */
export function tipText(tip) {
  return tip.replace(/^(Tap|Click)/, layout.touch ? 'Tap' : 'Click').replace(/[‘’]/g, "'");
}

/** The text of a sticky note: one size everywhere, wrapped to the screen. */
function noteText(msg) {
  return text(msg, font(Math.round(20 * layout.ui), 14), UI_INK, { wrap: Math.min(layout.W - 60, 1100), body: true });
}

/** Height of the sticky note a message needs (the Game keeps that much room for the tip). */
export function noteHeight(msg) {
  const t = noteText(msg);
  const h = t.height + 26;
  t.destroy();
  return h;
}

export class Hud {
  constructor(game) {
    this.g = game;
    this.n = game.n;
    this.level = game.level;
    this.root = new Container();
    app.layers.hud.addChild(this.root);
    this.build();
  }

  destroy() {
    this.root.destroy({ children: true });
  }

  build() {
    for (const c of this.root.removeChildren()) { killTweensOf(c); c.destroy({ children: true }); }
    this.cells = [];
    this.actions = {};
    this.goPulse = null;
    const { W, H, portrait } = layout;
    const u = layout.ui, B = layout.btn;
    const g = this.g;
    const R = this.root;

    // ---------------- top bar: a strip of the sheet's title block
    // a manila title block across the top, with a soft shadow on the sheet below it
    const top = new Graphics();
    const T = layout.top;
    top.rect(0, T - 2, W, 10).fill({ color: SHADOW, alpha: 0.18 });
    top.rect(0, T - 2, W, 4).fill({ color: SHADOW, alpha: 0.18 });
    top.rect(0, 0, W, T).fill({ color: MANILA });
    // fibres in the card stock, then the printed block rules
    for (let i = 0; i < 18; i++) {
      const y = ((i * 37) % T) + 3, x = (i * 211) % W;
      top.moveTo(x, y).lineTo(x + 60 + (i % 5) * 30, y + 1);
    }
    top.stroke({ width: 1, color: MANILA_DARK, alpha: 0.35 });
    top.moveTo(0, T - 1).lineTo(W, T - 1).stroke({ width: 3, color: MANILA_DARK });
    top.moveTo(0, T - 8).lineTo(W, T - 8).stroke({ width: 1, color: UI_INK, alpha: 0.35 });
    top.eventMode = 'static';
    top.hitArea = new Rectangle(0, 0, W, layout.top);
    top.on('pointerdown', (e) => e.stopPropagation());
    R.addChild(top);
    const row1 = 8 + B / 2;
    const pause = iconButton('pause', () => this.openPause());
    pause.position.set(8 + B / 2, row1);
    this.soundBtn = soundButton(() => this.toast('The site has muted the sound'));
    this.soundBtn.position.set(W - 8 - B / 2, row1);
    R.addChild(pause, this.soundBtn);
    const place = PLACES[this.level.place];
    const titleX = portrait ? W / 2 : 16 + B + 14;
    const anchor = portrait ? [0.5, 0.5] : [0, 0.5];
    this.title = text(`LEVEL ${String(this.n).padStart(2, '0')}  ${this.level.name.toUpperCase()}`, font(Math.round(26 * u), 16), INK, { anchor, spacing: 2 });
    this.title.position.set(titleX, row1 - 11 * u);
    this.sub = text(`${place.toUpperCase()}  /  SHEET ${this.n} OF ${LEVELS.length}`, font(Math.round(16 * u), 11), INK_DIM, { anchor, spacing: 3 });
    this.sub.position.set(titleX, row1 + 16 * u);
    const maxTitle = portrait ? W - 2 * (B + 24) : W * 0.3;
    fitWidth(this.title, maxTitle);
    fitWidth(this.sub, maxTitle);
    R.addChild(this.title, this.sub);

    // the vehicle chip (phones, where the vehicles wait off the screen): what crosses, and how
    // heavy; a tap opens the convoy card (tester round 2: the always-on card was too big)
    const chipOn = portrait || layout.short;
    const chipW = chipOn ? Math.round(150 * u * 0.8) : 0, chipH = Math.round(B * (portrait ? 1.05 : 0.95));
    const titleR = titleX + Math.max(this.title.width, this.sub.width);
    if (chipOn) {
      const chip = this.vehicleChip(chipW, chipH);
      chip.position.set(portrait ? 24 + chipW / 2 : titleR + 24 + chipW / 2, portrait ? B + 16 + 30 * u - 6 : row1);
      R.addChild(chip);
    }
    // budget ruler: right side of the bar in landscape, its own row in portrait
    const left = portrait ? 24 + chipW + 20 : 0;
    const mw = portrait ? W - 24 - left : Math.min(520 * u, W - (titleR + 40 + (chipOn ? chipW + 24 : 0)) - B - 30);
    const mx = portrait ? left : W - 16 - B - 18 - mw;
    const my = portrait ? B + 16 + 30 * u : row1 + 2 * u;
    this.meter = this.makeMeter(mx, my, mw, Math.round(14 * u));
    R.addChild(this.meter);

    // ---------------- bottom toolbar: a wooden pencil tray
    const bh = layout.bottom;
    const by = H - bh;
    const bar = new Graphics();
    bar.rect(0, by - 10, W, 10).fill({ color: SHADOW, alpha: 0.16 });
    bar.rect(0, by, W, bh).fill({ color: TRAY });
    for (let i = 0; i < 6; i++) {
      const y = by + 10 + ((i * 29) % Math.max(20, bh - 20));
      bar.moveTo(0, y);
      for (let x = 0; x <= W; x += 40) bar.lineTo(x, y + Math.sin(x * 0.01 + i) * 3);
    }
    bar.stroke({ width: 1.5, color: DESK_DARK, alpha: 0.35 });
    bar.rect(0, by, W, 6).fill({ color: 0x8a5a33 });
    bar.moveTo(0, by + 6).lineTo(W, by + 6).stroke({ width: 2, color: SHADOW, alpha: 0.4 });
    bar.eventMode = 'static';
    bar.hitArea = new Rectangle(0, by, W, bh);
    bar.on('pointerdown', (e) => e.stopPropagation());
    R.addChild(bar);
    this.buildTools = new Container();
    this.testTools = new Container();
    R.addChild(this.buildTools, this.testTools);

    const cellH = layout.cellH;
    const tools = [...this.level.materials, 'erase'];
    const goW = Math.max(tap(170 * u), 150);
    const small = Math.round(Math.max(tap(74 * u), B + 14));
    const actions = [['undo', 'Undo', 'undo'], ['redo', 'Redo', 'redo'], ['clear', 'Clear', 'trash'], ['hint', 'Hint', 'hint']];
    if (portrait) {
      // row 1: tools across the width; row 2: actions + Go
      const tw = Math.min(tap(118 * u), (W - 16) / tools.length);
      tools.forEach((t, i) => this.toolCell(t, 8 + tw * (i + 0.5) + (W - 16 - tw * tools.length) / 2, by + 8 + cellH / 2, tw - 6, cellH));
      const y2 = by + 14 + cellH * 1.5;
      actions.forEach(([k, l, ic], i) => this.actionCell(k, l, ic, 8 + small * (i + 0.5), y2, small - 6, cellH - 6));
      const gw = Math.min(goW, W - 24 - small * actions.length);
      this.goCell(W - 8 - gw / 2, y2, gw, cellH - 10);
    } else {
      const right = goW + actions.length * small + 24;
      const tw = Math.min(tap(118 * u), (W - right - 24) / tools.length);
      tools.forEach((t, i) => this.toolCell(t, 12 + tw * (i + 0.5), by + 4 + bh / 2, tw - 6, cellH));
      actions.forEach(([k, l, ic], i) => this.actionCell(k, l, ic, W - right + small * (i + 0.5), by + 4 + bh / 2, small - 6, cellH - 6));
      this.goCell(W - 12 - goW / 2, by + 4 + bh / 2, goW, cellH - 12);
    }

    // test mode: Edit on the left, the run readout in the middle, Fast on the right
    // portrait has two rows: the run readout on top, the buttons under it
    const yb = portrait ? by + bh * 0.66 : by + 4 + bh / 2;
    const stopW = Math.max(tap(220 * u), 200);
    const stop = button('Edit bridge', () => g.stop(), { w: stopW, h: cellH - 12, iconName: 'edit' });
    stop.position.set(12 + stopW / 2, yb);
    const fastW = Math.max(tap(170 * u), 150);
    // the speed is remembered, so it only needs setting once (tester round 2: the button
    // appearing where Go was made the first click miss)
    // the speed shows on the button: Speed 1x / 2x / 4x, a tap moves to the next
    this.fastBtn = button('Speed 1x', () => { g.speedMul = g.speedMul === 1 ? 2 : g.speedMul === 2 ? 4 : 1; getSave().settings.speed = g.speedMul; persist(); this.refresh(); }, { w: fastW, h: cellH - 12, iconName: 'fast' });
    this.fastBtn.position.set(W - 12 - fastW / 2, yb);
    this.runLabel = text('', font(Math.round(20 * u), 13), CARD, { spacing: 3 });
    this.runLabel.position.set(portrait ? W / 2 : (12 + stopW + W - 12 - fastW) / 2, portrait ? by + bh * 0.22 : yb);
    this.testTools.addChild(stop, this.fastBtn, this.runLabel);

    // toast + tip line (just under the top bar)
    this.toastC = new Container();
    this.tipC = new Container();
    this.toastC.alpha = 0;
    this.tipC.alpha = 0;
    R.addChild(this.tipC, this.toastC);
    this.refresh();
    this.showTip();
  }

  // ---------------------------------------------------------------- pieces

  makeMeter(x, y, w, h) {
    const L = this.level;
    const c = new Container();
    const g = new Graphics();
    const fs = font(Math.round(17 * layout.ui), 12);
    const label = text('', fs, INK, { anchor: [0, 1], spacing: 2 });
    label.position.set(x, y - h / 2 - 5);
    const right = text(`BUDGET $${L.budget}`, fs, INK_DIM, { anchor: [1, 1], spacing: 2 });
    right.position.set(x + w, y - h / 2 - 5);
    fitWidth(right, w * 0.45);
    c.addChild(g, label, right);
    const span = L.budget * 1.15;
    const fx = (v) => x + (w * Math.min(v, span)) / span;
    // star marks under the ruler
    const sz = Math.round(h * 1.05);
    for (const [v, n] of [[L.stars[0], 3], [L.stars[1], 2]]) {
      for (let i = 0; i < n; i++) {
        const s = star(sz, true, PENCIL);
        s.position.set(fx(v) - ((n - 1) * sz * 0.8) / 2 + i * sz * 0.8, y + h / 2 + sz * 0.7);
        c.addChild(s);
      }
    }
    c.update = (cost) => {
      g.clear();
      // a printed wooden ruler: the spend is a pencil-yellow band, orange past the 3-star
      // mark, red-pen past the budget; ticks every twentieth of the budget
      g.roundRect(x - 6, y - h / 2 - 4 + 3, w + 12, h + 8, 3).fill({ color: SHADOW, alpha: 0.2 });
      g.roundRect(x - 6, y - h / 2 - 4, w + 12, h + 8, 3).fill({ color: 0xf2dc96 }).stroke({ width: 1.5, color: MANILA_DARK });
      const col = cost <= L.stars[0] ? PENCIL : cost <= L.budget ? ORANGE : REDPEN;
      const fw = Math.min(w, fx(cost) - x);
      if (fw > 0) g.rect(x, y - h / 2, fw, h).fill({ color: col, alpha: 0.85 });
      for (let i = 1; i < 23; i++) {
        const tx = fx((L.budget * i) / 20);
        if (tx >= x + w) break;
        g.moveTo(tx, y - h / 2 - 2).lineTo(tx, y - h / 2 - 2 + (i % 10 === 0 ? h * 0.9 : i % 2 ? h * 0.35 : h * 0.6));
      }
      g.stroke({ width: 1.2, color: UI_INK, alpha: 0.75 });
      for (const v of [L.stars[0], L.stars[1]]) g.moveTo(fx(v), y - h / 2 - 4).lineTo(fx(v), y + h / 2 + 4);
      g.stroke({ width: 2.5, color: UI_INK });
      g.moveTo(fx(L.budget), y - h / 2 - 7).lineTo(fx(L.budget), y + h / 2 + 7).stroke({ width: 4, color: REDPEN });
      label.text = cost > L.budget ? `$${cost}  OVER BUDGET` : `SPENT $${cost}`;
      label.style.fill = cost > L.budget ? REDPEN : UI_INK;
      fitWidth(label, w - right.width - 16);
    };
    return c;
  }

  /** A small blueprint swatch with the vehicles that cross and their weight. */
  vehicleChip(w, h) {
    const c = new Container();
    c.addChild(blueChip(w, h));
    const L = this.level;
    const W = createWorld({ ...L }, { members: [], balloons: [] });
    const g = new Graphics();
    W.vehicles.forEach((v) => drawVehicle(g, W, v, 0));
    const b = g.getLocalBounds();
    const s = Math.min((w * 0.84) / b.width, (h * 0.5) / b.height);
    g.scale.set(s);
    g.position.set(-(b.x + b.width / 2) * s, -h * 0.16 - (b.y + b.height / 2) * s);
    const heavy = Math.max(...L.vehicles.map((k) => VEHICLES[k].mass));
    const n = L.vehicles.length;
    const t = text(`${n > 1 ? n + ' x ' : ''}${(heavy / 1000).toFixed(1)} T`, font(Math.round(14 * layout.ui), 10.5), 0xeaf3ff, { spacing: 1 });
    t.position.set(0, h * 0.3);
    fitWidth(t, w - 10);
    c.addChild(g, t);
    pressable(c, w, h, () => this.g.toggleConvoy());
    return c;
  }

  /** A selectable material / tool cell: a drawn sample, the name and the price. */
  toolCell(key, x, y, w, h) {
    const u = layout.ui;
    const M = MATERIALS[key];
    const c = new Container();
    c.position.set(x, y);
    const bg = new Graphics();
    c.addChild(bg);
    const name = key === 'erase' ? 'Erase' : key === 'balloon' ? 'Balloon' : M.name;
    const price = key === 'erase' ? '' : key === 'balloon' ? `$${BALLOON.cost}` : `$${M.cost}/m`;
    let sample;
    // a paper tab; the sample sits on a small blueprint swatch, drawn exactly as on the sheet
    // a short (sideways phone) cell is squat: a smaller swatch, but the price stays (tester
    // round 2: price is the whole game)
    const short = layout.short;
    const sy = -h * (short ? 0.22 : 0.17);
    const chip = blueChip(w * 0.78, h * (short ? 0.34 : 0.36));
    chip.position.set(0, sy);
    c.addChild(chip);
    if (key === 'erase' || key === 'balloon') {
      sample = icon(key, h * 0.26, key === 'balloon' ? 0xffa3b8 : 0xeaf3ff);
    } else {
      sample = new Graphics();
      drawMember(sample, key, -0.8, 0, 0.8, 0, 0, { glow: false });
      sample.scale.set(Math.min((w * 0.6) / 102, (h * 0.26) / 30));
    }
    sample.position.set(0, sy);
    if (short) sample.scale.set(sample.scale.x * 0.85);
    const t1 = text(name.toUpperCase(), font(Math.round(15 * u), 11.5), INK, { spacing: 1 });
    t1.position.set(0, h * (short ? 0.11 : 0.14));
    const t2 = text(price, font(Math.round(13 * u), 10.5), INK_DIM, { spacing: 1 });
    t2.position.set(0, h * (short ? 0.33 : 0.34));
    fitWidth(t1, w - 8);
    fitWidth(t2, w - 8);
    c.addChild(sample, t1, t2);
    pressable(c, w, h, () => this.g.setTool(key));
    c.sync = () => {
      // the chosen tab is pulled up out of the tray, with a pencil-yellow top edge
      const on = this.g.tool === key;
      bg.clear();
      bg.roundRect(-w / 2 + 2, -h / 2 + 6, w, h, 6).fill({ color: SHADOW, alpha: on ? 0.3 : 0.2 });
      bg.roundRect(-w / 2, -h / 2, w, h, 6).fill({ color: on ? 0xffe9a8 : CARD }).stroke({ width: on ? 2.5 : 1.5, color: on ? 0xb7820f : CARD_EDGE });
      if (on) bg.roundRect(-w / 2, -h / 2, w, 10, 4).fill({ color: PENCIL });
      c.y = y - (on ? 7 : 0);
      t1.style.fill = on ? UI_INK : UI_DIM;
    };
    this.buildTools.addChild(c);
    this.cells.push(c);
  }

  actionCell(key, label, iconName, x, y, w, h) {
    const u = layout.ui;
    const c = new Container();
    c.position.set(x, y);
    const bg = new Graphics();
    bg.roundRect(-w / 2 + 2, -h / 2 + 5, w, h, 6).fill({ color: SHADOW, alpha: 0.2 });
    bg.roundRect(-w / 2, -h / 2, w, h, 6).fill({ color: CARD }).stroke({ width: 1.5, color: CARD_EDGE });
    const ic = icon(iconName, h * 0.36, INK);
    ic.position.set(0, -h * 0.12);
    const t = text(label.toUpperCase(), font(Math.round(14 * u), 11.5), INK, { spacing: 1 });
    t.position.set(0, h * 0.3);
    fitWidth(t, w - 6);
    c.addChild(bg, ic, t);
    pressable(c, w, h, () => {
      if (key === 'undo') this.g.undo();
      else if (key === 'redo') this.g.redo();
      else if (key === 'hint') this.openHint();
      else if (key === 'clear') this.clearPress();
    });
    this.buildTools.addChild(c);
    this.actions[key] = c;
  }

  goCell(x, y, w, h) {
    const go = button('Go!', () => this.g.go(), { w, h, kind: 'primary', iconName: 'go', size: 32 });
    go.position.set(x, y);
    this.buildTools.addChild(go);
    this.goBtn = go;
  }

  // ---------------------------------------------------------------- state

  /** Called by Game after any change (tool, bridge, mode). */
  refresh() {
    const g = this.g;
    if (!this.meter) return;
    this.meter.update(g.model.cost());
    const build = g.mode === 'build';
    if (!build || g.model.members.length) this.hideTip();
    this.buildTools.visible = build;
    this.testTools.visible = !build;
    for (const c of this.cells) c.sync();
    this.actions.undo.setEnabled(g.model.canUndo());
    this.actions.redo.setEnabled(g.model.canRedo());
    this.actions.clear.setEnabled(g.model.members.length > 0 || g.model.balloons.length > 0);
    if (this.goPulse) { this.goPulse.stop(); this.goPulse = null; this.goBtn.scale.set(1); }
    // Go pulses when a bridge reaches across and nothing has been tested yet
    if (build && g.model.members.length && this.n <= 3 && !g.testedOnce) {
      this.goPulse = tween(this.goBtn, { 'scale.x': 1.07, 'scale.y': 1.07 }, { duration: 520, yoyo: true, repeat: -1, ease: ease.sine });
    }
    if (!build) {
      this.fastBtn.setLabel(`Speed ${g.speedMul}x`);
      this.fastBtn.setKind(g.speedMul > 1 ? 'primary' : 'ghost');
    }
    this.soundBtn?.sync();
  }

  /** Per frame: the run readout. */
  update() {
    const g = this.g;
    if (g.mode !== 'test' || !g.W) return;
    const t = g.W.time.toFixed(1).padStart(4, '0');
    const s = g.speed < 1 ? '  SLOW-MO' : g.speed > 1 ? `  ${g.speed}X` : '';
    const txt = `${g.replaying ? 'REPLAY' : 'LOAD TEST'}  T+${t} S${s}`;
    if (this.runLabel.text !== txt) this.runLabel.text = txt;
  }

  /** A strip under the top bar with a message: the level tip (amber) or a toast (ink). */
  /** A sticky note under the top bar with a message: the level tip (yellow) or a toast (cream). */
  strip(c, msg, fill) {
    for (const ch of c.removeChildren()) ch.destroy();
    const { W } = layout;
    const t = noteText(msg);
    const n = note(t.width + 40, t.height + 26, { fill });
    t.rotation = n.rotation;
    c.addChild(n, t);
    c.position.set(W / 2, layout.top + 18 + (t.height + 26) / 2);
  }

  showTip() {
    const tip = this.level.tip;
    if (!tip || this.g.model.members.length) return;
    this.strip(this.tipC, tipText(tip), NOTE);
    this.tipC.alpha = 1;
    this.tipC.hiding = false;
  }

  hideTip() {
    if (this.tipC?.alpha && !this.tipC.hiding) {
      this.tipC.hiding = true;
      tween(this.tipC, { alpha: 0 }, { duration: 250 });
    }
  }

  /** A note in the tip slot. It always wins over the tip (tester round 2). */
  toast(msg, ms = 1800) {
    const c = this.toastC;
    if (!c) return;
    killTweensOf(c);
    killTweensOf(this.tipC);
    this.tipC.alpha = 0;
    this.tipC.hiding = true;
    this.strip(c, msg, CARD);
    c.alpha = 1;
    tween(c, { alpha: 0 }, { delay: ms, duration: 400 });
  }

  // ---------------------------------------------------------------- overlays

  openPause() {
    if (!app.overlay) openOverlay('pause', { level: this.n });
  }

  openHint() {
    if (app.overlay) return;
    // unlocked on this level (free or by an ad): every press shows one more nudge
    if (getSave().hints[this.n]) return this.g.showHint();
    openOverlay('hint', { level: this.n });
  }

  /** Clear: a second tap within 2.5 s removes the whole bridge (Undo brings it back). */
  clearPress() {
    const now = performance.now();
    if (this.clearArmed && now - this.clearArmed < 2500) {
      this.clearArmed = 0;
      this.g.clearAll();
      return;
    }
    this.clearArmed = now;
    this.toast('Tap Clear again to remove the whole bridge');
  }

  /** The level's intro card (a new material), once per save. */
  showIntro() {
    const intro = this.level.intro;
    if (!intro || seen(`intro:${intro.key}`) || app.overlay) return;
    markSeen(`intro:${intro.key}`);
    if (intro.key in MATERIALS || intro.key === 'balloon') this.g.setTool(intro.key);
    openOverlay('intro', { level: this.n });
  }
}
