// Level select: 40 sheets in five places of eight, with stars. Levels open in order.
// Drag or wheel to scroll; a tap opens a level.
import { Container, Graphics, Rectangle } from 'pixi.js';
import cg from '@cg';
import { layout, tap, font } from '../layout.js';
import { app, go } from '../app.js';
import { LEVELS, PLACES } from '../levels/levels.js';
import { text, iconButton, pressable, chamferPts } from '../ui.js';
import { icon, star } from '../icons.js';
import { starsFor, maxOpenLevel, totalStars, MAX_STARS, getSave } from '../save.js';
import { sheetBackground } from './Menu.js';
import { INK, INK_DIM, CYAN, AMBER, PAPER, PAPER_DEEP } from '../config.js';

export class LevelsScene {
  constructor() {
    cg.gameplayStop();
    this.root = new Container();
    app.layers.scene.addChild(this.root);
    this.scrollY = null;
    this.h = {
      down: (e) => { if (e.target === app.root || e.target?.isTile) this.drag = { y: e.global.y / layout.k, s: this.scrollY, moved: false }; },
      move: (e) => {
        if (!this.drag) return;
        if (e.pointerType === 'mouse' && !e.buttons) { this.drag = null; return; }
        const dy = e.global.y / layout.k - this.drag.y;
        if (Math.abs(dy) > 10) this.drag.moved = true;
        if (this.drag.moved) this.setScroll(this.drag.s - dy);
      },
      up: () => { setTimeout(() => (this.drag = null), 0); },
      wheel: (e) => this.setScroll(this.scrollY + e.deltaY),
    };
    const r = app.root;
    r.on('pointerdown', this.h.down);
    r.on('globalpointermove', this.h.move);
    r.on('pointerup', this.h.up);
    r.on('pointerupoutside', this.h.up);
    r.on('wheel', this.h.wheel);
    this.build();
  }

  destroy() {
    const r = app.root;
    r.off('pointerdown', this.h.down);
    r.off('globalpointermove', this.h.move);
    r.off('pointerup', this.h.up);
    r.off('pointerupoutside', this.h.up);
    r.off('wheel', this.h.wheel);
  }

  relayout() {
    this.build();
  }

  setScroll(y) {
    this.scrollY = Math.max(0, Math.min(this.maxScroll || 0, y));
    this.list.y = -this.scrollY;
  }

  build() {
    for (const c of this.root.removeChildren()) c.destroy({ children: true });
    const { W, H } = layout;
    this.root.addChild(sheetBackground(false));
    const B = layout.btn;
    this.list = new Container();
    this.root.addChild(this.list);

    const open = maxOpenLevel();
    const cur = Math.min(getSave().next, open);
    // eight sheets per place: one row of 8, or two rows of 4 (never a lone tile)
    const perRow = Math.floor((W - 40) / tap(84, 52)) >= 8 ? 8 : 4;
    const cell = Math.min(tap(perRow === 8 ? 120 : 150, 58), (W - 40) / perRow);
    let y = B + 40;
    let current = null;
    for (let p = 0; p < PLACES.length; p++) {
      const list = LEVELS.filter((l) => l.place === p);
      if (!list.length) continue;
      const rowW = perRow * cell;
      const head = text(`${String(p + 1).padStart(2, '0')}  ${PLACES[p].toUpperCase()}`, font(24, 15), CYAN, { anchor: [0, 0.5], spacing: 4 });
      head.position.set((W - rowW) / 2 + 5, y + 14);
      const ln = new Graphics();
      ln.moveTo(head.x + head.width + 16, y + 14).lineTo((W + rowW) / 2 - 5, y + 14).stroke({ width: 1.5, color: CYAN, alpha: 0.5 });
      this.list.addChild(head, ln);
      y += 44;
      list.forEach((L, i) => {
        const cx = (W - rowW) / 2 + cell * ((i % perRow) + 0.5);
        const cy = y + cell * (Math.floor(i / perRow) + 0.5);
        const t = this.tile(cx, cy, cell - 10, L.n, L.n > open, starsFor(L.n), L.n === cur);
        if (L.n === cur) current = t;
      });
      y += Math.ceil(list.length / perRow) * cell + 22;
    }
    this.maxScroll = Math.max(0, y + 20 - H);

    // the header bar on top of the list
    const head = new Graphics();
    head.rect(0, 0, W, B + 16).fill({ color: PAPER_DEEP, alpha: 0.96 });
    head.moveTo(0, B + 15).lineTo(W, B + 15).stroke({ width: 2.5, color: INK, alpha: 0.9 });
    head.eventMode = 'static';
    head.hitArea = new Rectangle(0, 0, W, B + 16);
    head.on('pointerdown', (e) => e.stopPropagation());
    this.root.addChild(head);
    const home = iconButton('home', () => go('Menu'));
    home.position.set(8 + B / 2, 8 + B / 2);
    // LEVELS   * 6 / 120, centred as one row
    const title = text('LEVELS', font(30, 18), INK, { anchor: [0, 0.5], spacing: 6 });
    const ss = font(26, 15);
    const st = star(ss, true, AMBER);
    const stt = text(`${totalStars()} / ${MAX_STARS}`, font(24, 15), INK, { anchor: [0, 0.5], spacing: 2 });
    const gap = ss * 1.2;
    const total = title.width + gap + ss + 8 + stt.width;
    let hx = W / 2 - total / 2;
    title.position.set(hx, 8 + B / 2); hx += title.width + gap;
    st.position.set(hx + ss / 2, 8 + B / 2); hx += ss + 8;
    stt.position.set(hx, 8 + B / 2 + 2);
    this.root.addChild(home, title, st, stt);

    if (this.scrollY == null) this.scrollY = current ? current.y - H / 2 : 0;
    this.setScroll(this.scrollY);
  }

  tile(x, y, s, n, locked, stars, current) {
    const c = new Container();
    c.position.set(x, y);
    const g = new Graphics();
    const pts = chamferPts(s, s, s * 0.16);
    if (locked) {
      g.poly(pts, true).fill({ color: PAPER_DEEP, alpha: 0.5 }).stroke({ width: 1.5, color: INK_DIM, alpha: 0.6 });
      c.addChild(g);
      const l = icon('lock', s * 0.36, INK_DIM);
      l.position.set(0, -2);
      l.alpha = 0.8;
      c.addChild(l);
      this.list.addChild(c);
      return c;
    }
    g.poly(pts, true).fill({ color: current ? CYAN : PAPER_DEEP, alpha: current ? 0.18 : 0.85 }).stroke({ width: current ? 3.5 : 2, color: current ? CYAN : INK });
    c.addChild(g);
    const num = text(String(n).padStart(2, '0'), font(Math.round(s * 0.34), 16), current ? CYAN : INK, { spacing: 2 });
    num.position.set(0, -s * 0.1);
    c.addChild(num);
    for (let i = 0; i < 3; i++) {
      const sg = star(s * 0.2, i < stars, AMBER);
      sg.position.set((i - 1) * s * 0.24, s * 0.27);
      c.addChild(sg);
    }
    c.isTile = true;
    pressable(c, s, s, () => {
      const moved = this.drag?.moved;
      this.drag = null;
      if (!moved) go('Game', { level: n });
    });
    // let a drag that starts on a tile scroll the list
    c.on('pointerdown', (e) => this.h.down({ ...e, global: e.global, target: c }));
    this.list.addChild(c);
    return c;
  }
}
