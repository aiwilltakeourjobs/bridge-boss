// Hud: the top bar (pause, level name, budget meter, sound) and the bottom toolbar
// (materials, Erase, Undo, Redo, Hint, Go / Stop). Built from `layout`, rebuilt on
// 'relayout'. Talks to the Game scene through its "Hud API" methods.
import Phaser from 'phaser';
import { layout, updateLayout, tap, font } from '../layout.js';
import { LEVELS, PLACES } from '../levels/levels.js';
import { MATERIALS, BALLOON } from '../sim/materials.js';
import { text, iconButton, soundButton } from '../ui.js';
import { getSave, seen, markSeen } from '../save.js';
import { sfx } from '../sound.js';
import { FONT } from '../config.js';

const BAR = 0x0b2545;

export class HudScene extends Phaser.Scene {
  constructor() {
    super('Hud');
  }

  init(data) {
    this.n = data.level;
    this.level = LEVELS[this.n - 1];
  }

  create() {
    this.gameScene = this.scene.get('Game');
    this.build();
    const onRelayout = () => { updateLayout(this); this.build(); };
    this.game.events.on('relayout', onRelayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', onRelayout));
  }

  build() {
    this.children.removeAll(true);
    this.tweens.killAll();
    this.cells = [];
    this.actions = {};
    this.goPulse = null;
    updateLayout(this);
    const { W, H, portrait } = layout;
    const u = layout.ui, B = layout.btn;
    const g = this.gameScene;

    // ---------------- top bar
    const top = this.add.rectangle(0, 0, W, layout.top, BAR, 0.88).setOrigin(0).setInteractive();
    void top;
    const row1 = 8 + B / 2;
    this.pauseBtn = iconButton(this, 8 + B / 2, row1, 'i_pause', () => this.openPause(), { size: B });
    this.soundBtn = soundButton(this, W - 8 - B / 2, row1, B, () => this.toast('The site has muted the sound'));
    const place = PLACES[this.level.place];
    const titleX = portrait ? W / 2 : 16 + B + 12;
    this.title = text(this, titleX, row1 - 11 * u, `Level ${this.n}  ${this.level.name}`, font(26 * u, 16), '#ffffff', { fontStyle: '700' })
      .setOrigin(portrait ? 0.5 : 0, 0.5);
    this.sub = text(this, titleX, row1 + 15 * u, place, font(18 * u, 13), '#9cc4ef').setOrigin(portrait ? 0.5 : 0, 0.5);
    const maxTitle = portrait ? W - 2 * (B + 24) : W * 0.3;
    for (const t of [this.title, this.sub]) if (t.width > maxTitle) t.setScale(maxTitle / t.width);

    // budget meter: right side of the bar in landscape, its own row in portrait
    const mw = portrait ? W - 40 : Math.min(520 * u, W - (titleX + Math.max(this.title.displayWidth, 200 * u) + 40) - B - 30);
    const mx = portrait ? 20 : W - 16 - B - 16 - mw;
    const my = portrait ? B + 16 + 30 * u : row1 + 6 * u;
    this.meter = this.makeMeter(mx, my, mw, Math.round(18 * u));

    // ---------------- bottom toolbar
    const bh = layout.bottom;
    const by = H - bh;
    this.add.rectangle(0, by, W, bh, BAR, 0.92).setOrigin(0).setInteractive();
    this.buildTools = this.add.container(0, 0);
    this.testTools = this.add.container(0, 0);

    const cellH = B + 34 * u;
    const tools = [...this.level.materials, 'erase'];
    // actions: Undo, Redo, Hint, Go
    const goW = Math.max(tap(170 * u), 150);
    const small = Math.round(Math.max(tap(74 * u), B + 14));
    const actions = [['undo', 'Undo', 'i_return'], ['redo', 'Redo', 'i_return'], ['hint', 'Hint', 'i_hint']];
    if (portrait) {
      // row 1: tools across the width; row 2: actions + Go
      const tw = Math.min(tap(118 * u), (W - 16) / tools.length);
      tools.forEach((t, i) => this.toolCell(t, 8 + tw * (i + 0.5) + (W - 16 - tw * tools.length) / 2, by + 6 + cellH / 2, tw - 6, cellH));
      const y2 = by + 12 + cellH * 1.5;
      actions.forEach(([k, l, ic], i) => this.actionCell(k, l, ic, 8 + small * (i + 0.5), y2, small - 6, cellH));
      this.goCell(W - 8 - goW / 2, y2, goW, cellH - 6);
    } else {
      const right = goW + 3 * small + 24;
      const tw = Math.min(tap(118 * u), (W - right - 24) / tools.length);
      tools.forEach((t, i) => this.toolCell(t, 12 + tw * (i + 0.5), by + bh / 2, tw - 6, cellH));
      actions.forEach(([k, l, ic], i) => this.actionCell(k, l, ic, W - right + small * (i + 0.5), by + bh / 2, small - 6, cellH));
      this.goCell(W - 12 - goW / 2, by + bh / 2, goW, cellH - 10);
    }

    // test mode: Stop & edit on the left, speed / replay info in the middle
    const stopW = Math.max(tap(220 * u), 200);
    const stop = this.bigButton(12 + stopW / 2, by + bh / 2, stopW, cellH - 10, 'Edit bridge', 'i_stop', 0x3d74b3, () => g.stop());
    this.testTools.add(stop);
    const fastW = Math.max(tap(170 * u), 150);
    this.fastBtn = this.bigButton(W - 12 - fastW / 2, by + bh / 2, fastW, cellH - 10, 'Fast', 'i_go', 0x16365e, () => {
      g.fast = !g.fast;
      this.refresh();
    });
    this.testTools.add(this.fastBtn);
    this.runLabel = text(this, (12 + stopW + W - 12 - fastW) / 2, by + bh / 2, '', font(22 * u, 15), '#dbe9ff').setOrigin(0.5);
    this.testTools.add(this.runLabel);

    // toast + tip line (just under the top bar)
    this.toastText = text(this, W / 2, layout.top + 34 * u, '', font(22 * u, 15), '#ffffff', { fontStyle: '700', backgroundColor: '#0b2545', padding: { x: 14, y: 8 }, wordWrap: { width: W - 40 } })
      .setAlpha(0).setDepth(10);
    this.tipText = text(this, W / 2, layout.top + 34 * u, '', font(22 * u, 15), '#0b2545', { fontStyle: '700', backgroundColor: '#ffd23f', padding: { x: 14, y: 8 }, wordWrap: { width: W - 40 } })
      .setAlpha(0).setDepth(9);
    this.refresh();
    this.showTip();
  }

  // ---------------------------------------------------------------- pieces

  makeMeter(x, y, w, h) {
    const L = this.level;
    const c = this.add.container(0, 0);
    const g = this.add.graphics();
    const label = text(this, x, y - h / 2 - 4, '', font(19 * layout.ui, 13.5), '#ffffff', { fontStyle: '700' }).setOrigin(0, 1);
    const right = text(this, x + w, y - h / 2 - 4, `Budget $${L.budget}`, font(17 * layout.ui, 13), '#9cc4ef').setOrigin(1, 1);
    c.add([g, label, right]);
    // star marks on the bar
    const marks = [[L.stars[0], 3], [L.stars[1], 2]];
    const fx = (v) => x + (w * Math.min(v, L.budget * 1.15)) / (L.budget * 1.15);
    const sz = Math.round(h * 1.25);
    for (const [v, n] of marks) {
      const mx = fx(v);
      for (let i = 0; i < n; i++) {
        const st = this.add.image(mx - ((n - 1) * sz * 0.55) / 2 + i * sz * 0.55, y + h / 2 + sz * 0.55, 'star').setDisplaySize(sz * 0.8, sz * 0.8);
        c.add(st);
      }
    }
    c.update = (cost) => {
      g.clear();
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(x, y - h / 2, w, h, h / 2);
      const col = cost <= L.stars[0] ? 0x3ddc97 : cost <= L.stars[1] ? 0xffd23f : cost <= L.budget ? 0xff9f43 : 0xff3b30;
      const fw = Math.max(cost > 0 ? h : 0, fx(cost) - x);
      if (fw > 0) { g.fillStyle(col, 1); g.fillRoundedRect(x, y - h / 2, Math.min(w, fw), h, h / 2); }
      g.lineStyle(3, 0xffffff, 0.9);
      for (const [v] of marks) g.lineBetween(fx(v), y - h / 2 - 2, fx(v), y + h / 2 + 2);
      g.lineStyle(4, 0xff3b30, 1);
      g.lineBetween(fx(L.budget), y - h / 2 - 4, fx(L.budget), y + h / 2 + 4);
      label.setText(cost > L.budget ? `$${cost}  over budget!` : `Spent $${cost}`);
      label.setColor(cost > L.budget ? '#ff8a80' : '#ffffff');
    };
    return c;
  }

  /** A selectable material / tool cell: swatch, name and price. */
  toolCell(key, x, y, w, h) {
    const u = layout.ui;
    const M = MATERIALS[key];
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    const name = key === 'erase' ? 'Erase' : key === 'balloon' ? 'Balloon' : M.name;
    const price = key === 'erase' ? '' : key === 'balloon' ? `$${BALLOON.cost}` : `$${M.cost}/m`;
    const iconKey = key === 'erase' ? 'i_erase' : key === 'balloon' ? 'i_balloon' : `mat_${key}`;
    const icon = this.add.image(0, -h * 0.17, iconKey);
    const ih = h * 0.36;
    icon.setDisplaySize(key === 'erase' || key === 'balloon' ? ih : Math.min(w * 0.78, ih * 2), ih);
    if (key === 'balloon') icon.setTint(0xff5d7a);
    const t1 = text(this, 0, h * 0.14, name, font(17 * u, 12.5), '#ffffff', { fontStyle: '700' });
    const t2 = text(this, 0, h * 0.34, price, font(14 * u, 11), '#9cc4ef');
    for (const t of [t1, t2]) if (t.width > w - 6) t.setScale((w - 6) / t.width);
    c.add([bg, icon, t1, t2]);
    const hit = this.add.rectangle(0, 0, w, h, 0, 0).setInteractive({ useHandCursor: true });
    c.add(hit);
    hit.on('pointerup', () => {
      sfx(this, 'click', { volume: 0.5 });
      this.gameScene.setTool(key);
    });
    c.sync = () => {
      const on = this.gameScene.tool === key;
      bg.clear();
      bg.fillStyle(on ? 0x2a6bb0 : 0x16365e, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
      if (on) { bg.lineStyle(4, 0xffd23f, 1); bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 12); }
    };
    this.buildTools.add(c);
    (this.cells ||= []).push(c);
  }

  actionCell(key, label, icon, x, y, w, h) {
    const u = layout.ui;
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    bg.fillStyle(0x16365e, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    const ic = this.add.image(0, -h * 0.12, icon).setDisplaySize(h * 0.42, h * 0.42);
    if (key === 'redo') ic.setFlipX(true);
    const t = text(this, 0, h * 0.3, label, font(16 * u, 12.5), '#ffffff', { fontStyle: '700' });
    if (t.width > w - 6) t.setScale((w - 6) / t.width);
    c.add([bg, ic, t]);
    const hit = this.add.rectangle(0, 0, w, h, 0, 0).setInteractive({ useHandCursor: true });
    c.add(hit);
    hit.on('pointerdown', () => c.enabled && c.setScale(0.94));
    hit.on('pointerout', () => c.setScale(1));
    hit.on('pointerup', () => {
      c.setScale(1);
      if (!c.enabled) return;
      sfx(this, 'click', { volume: 0.5 });
      const g = this.gameScene;
      if (key === 'undo') g.undo();
      else if (key === 'redo') g.redo();
      else if (key === 'hint') this.openHint();
    });
    c.enabled = true;
    c.setEnabled = (v) => { c.enabled = v; c.setAlpha(v ? 1 : 0.4); };
    this.buildTools.add(c);
    (this.actions ||= {})[key] = c;
  }

  goCell(x, y, w, h) {
    const go = this.bigButton(x, y, w, h, 'Go!', 'i_go', 0x23a26d, () => this.gameScene.go());
    this.buildTools.add(go);
    this.goBtn = go;
  }

  bigButton(x, y, w, h, label, icon, color, onClick) {
    const u = layout.ui;
    const c = this.add.container(x, y);
    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 0.25);
    bg.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 16);
    bg.fillStyle(color, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    const t = text(this, 16 * u, -2, label, font(32 * u, 18), '#ffffff', { fontStyle: '700' });
    const ic = this.add.image(t.x - t.width / 2 - 22 * u, -2, icon).setDisplaySize(30 * u, 30 * u);
    c.add([bg, t, ic]);
    c.label = t;
    c.bg = bg;
    const hit = this.add.rectangle(0, 0, w, h, 0, 0).setInteractive({ useHandCursor: true });
    c.add(hit);
    hit.on('pointerdown', () => c.setScale(0.95));
    hit.on('pointerout', () => c.setScale(1));
    hit.on('pointerup', () => { c.setScale(1); sfx(this, 'click', { volume: 0.5 }); onClick(); });
    c.setSize(w, h);
    return c;
  }

  // ---------------------------------------------------------------- state

  /** Called by Game after any change (tool, bridge, mode). */
  refresh() {
    const g = this.gameScene;
    if (!g?.model || !this.meter) return;
    this.meter.update(g.model.cost());
    const build = g.mode === 'build';
    if (!build || g.model.members.length) this.hideTip();
    this.buildTools.setVisible(build);
    this.testTools.setVisible(!build);
    for (const c of this.cells || []) c.sync();
    if (this.actions) {
      this.actions.undo.setEnabled(g.model.canUndo());
      this.actions.redo.setEnabled(g.model.canRedo());
      this.actions.hint.setEnabled(!getSave().hints[this.n]);
    }
    if (this.goPulse) { this.goPulse.stop(); this.goPulse = null; this.goBtn.setScale(1); }
    // Go pulses when a bridge reaches across and nothing has been tested yet
    if (build && g.model.members.length && this.n <= 3 && !g.testedOnce) {
      this.goPulse = this.tweens.add({ targets: this.goBtn, scale: 1.07, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    if (!build) {
      this.runLabel.setText(g.replaying ? 'Slow-mo replay' : '');
      this.fastBtn.label.setText(g.fast ? 'Fast \u00d72' : 'Fast');
      this.fastBtn.bg.setAlpha(g.fast ? 1 : 0.7);
    }
    this.soundBtn?.sync();
  }

  showTip() {
    const g = this.gameScene;
    const tip = this.level.tip;
    if (!tip || g.model.members.length) return;
    const prefix = layout.touch ? 'Tap' : 'Click';
    this.tipText.setText(tip.replace(/^(Tap|Click)/, prefix).replace(/\bDrag\b/, 'Drag')).setAlpha(1);
  }

  hideTip() {
    if (this.tipText?.alpha) this.tweens.add({ targets: this.tipText, alpha: 0, duration: 250 });
  }

  toast(msg) {
    const t = this.toastText;
    if (!t) return;
    this.tweens.killTweensOf(t);
    this.tipText.setAlpha(0);
    t.setText(msg).setAlpha(1);
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 400 });
  }

  // ---------------------------------------------------------------- overlays

  openPause() {
    this.scene.launch('Overlay', { kind: 'pause', level: this.n });
  }

  openHint() {
    if (getSave().hints[this.n]) return;
    this.scene.launch('Overlay', { kind: 'hint', level: this.n });
  }

  showResult(r) {
    this.gameScene.testedOnce = true;
    this.scene.launch('Overlay', { kind: 'result', level: this.n, ...r });
  }

  /** The level's intro card (a new material), once per save. */
  showIntro() {
    const intro = this.level.intro;
    if (!intro || seen(`intro:${intro.key}`)) return;
    markSeen(`intro:${intro.key}`);
    this.gameScene.setTool(intro.key in MATERIALS ? intro.key : this.gameScene.tool);
    this.scene.launch('Overlay', { kind: 'intro', level: this.n });
  }
}

export { FONT };
