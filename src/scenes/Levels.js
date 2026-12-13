// Level select: 40 cards in five places of eight, with stars. Levels open in order.
// Drag or wheel to scroll; a tap opens a level.
import { Container, Graphics, Rectangle } from 'pixi.js';
import cg from '@cg';
import { layout, tap, font } from '../layout.js';
import { app, go } from '../app.js';
import { LEVELS, PLACES } from '../levels/levels.js';
import { text, iconButton, pressable } from '../ui.js';
import { icon, star } from '../icons.js';
import { starsFor, maxOpenLevel, totalStars, MAX_STARS, getSave } from '../save.js';
import { deskBackground } from './Menu.js';
import { setDrawTheme } from '../render/draw.js';
import { worldSwatch } from './Overlay.js';
import { UI_INK, UI_DIM, PENCIL, CARD, CARD_EDGE, CARD_MARGIN, MANILA, MANILA_DARK, SHADOW } from '../config.js';

// style A: the levels are index cards on the desk under a manila header

export class LevelsScene {
  constructor(data) {
    this.world = data?.world; // opened from a world on the menu: scroll to it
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
    setDrawTheme(null);
    const { W, H } = layout;
    this.root.addChild(deskBackground(9));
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
      // a manila divider tab for each place
      const head = text(`${String(p + 1).padStart(2, '0')}  ${PLACES[p].toUpperCase()}`, font(24, 15), UI_INK, { anchor: [0, 0.5], spacing: 4 });
      head.position.set((W - rowW) / 2 + 22, y + 14);
      const ln = new Graphics();
      ln.roundRect((W - rowW) / 2 + 2, y + 14 - head.height / 2 - 8 + 3, head.width + 40, head.height + 16, 6).fill({ color: SHADOW, alpha: 0.2 });
      ln.roundRect((W - rowW) / 2, y + 14 - head.height / 2 - 8, head.width + 40, head.height + 16, 6).fill({ color: MANILA }).stroke({ width: 1.5, color: MANILA_DARK });
      // beside the tab, a strip of the world's sheet with its scenery (tester round 2)
      const bx0 = head.x + head.width + 30, bx1 = (W + rowW) / 2 + 12;
      const band = worldSwatch(p, bx1 - bx0, head.height + 16);
      band.position.set((bx0 + bx1) / 2, y + 14);
      band.alpha = list[0].n > open ? 0.6 : 1;
      this.list.addChild(ln, band, head);
      y += 44;
      if (p === this.world) this.worldY = y - 60;
      // each world's row sits on a strip of its own sheet: its tint and scenery (tester round 2)
      const rowsH = Math.ceil(list.length / perRow) * cell;
      const strip = worldSwatch(p, rowW + 24, rowsH + 16);
      strip.position.set(W / 2, y + rowsH / 2);
      strip.alpha = list[0].n > open ? 0.6 : 1;
      this.list.addChild(strip);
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
    head.rect(0, B + 14, W, 8).fill({ color: SHADOW, alpha: 0.18 });
    head.rect(0, 0, W, B + 16).fill({ color: MANILA });
    head.moveTo(0, B + 15).lineTo(W, B + 15).stroke({ width: 3, color: MANILA_DARK });
    head.eventMode = 'static';
    head.hitArea = new Rectangle(0, 0, W, B + 16);
    head.on('pointerdown', (e) => e.stopPropagation());
    this.root.addChild(head);
    const home = iconButton('home', () => go('Menu'));
    home.position.set(8 + B / 2, 8 + B / 2);
    // LEVELS   * 6 / 120, centred as one row
    const title = text('LEVELS', font(30, 18), UI_INK, { anchor: [0, 0.5], spacing: 6 });
    const ss = font(26, 15);
    const st = star(ss, true, PENCIL);
    const stt = text(`${totalStars()} / ${MAX_STARS}`, font(24, 15), UI_INK, { anchor: [0, 0.5], spacing: 2 });
    const gap = ss * 1.2;
    const total = title.width + gap + ss + 8 + stt.width;
    let hx = W / 2 - total / 2;
    title.position.set(hx, 8 + B / 2); hx += title.width + gap;
    st.position.set(hx + ss / 2, 8 + B / 2); hx += ss + 8;
    stt.position.set(hx, 8 + B / 2 + 2);
    this.root.addChild(home, title, st, stt);

    if (this.scrollY == null) this.scrollY = this.worldY != null ? this.worldY - B - 16 : current ? current.y - H / 2 : 0;
    this.setScroll(this.scrollY);
  }

  tile(x, y, s, n, locked, stars, current) {
    const c = new Container();
    c.position.set(x, y);
    const g = new Graphics();
    // an index card, a touch turned; the current one is pencil yellow
    c.rotation = ((n * 7) % 5 - 2) * 0.008;
    g.roundRect(-s / 2 + 2, -s / 2 + 5, s, s, 6).fill({ color: SHADOW, alpha: locked ? 0.12 : 0.22 });
    if (locked) {
      g.roundRect(-s / 2, -s / 2, s, s, 6).fill({ color: 0xe2d6ba }).stroke({ width: 1.5, color: CARD_EDGE });
      c.addChild(g);
      const l = icon('lock', s * 0.36, UI_DIM);
      l.position.set(0, -2);
      l.alpha = 0.8;
      c.addChild(l);
      this.list.addChild(c);
      return c;
    }
    g.roundRect(-s / 2, -s / 2, s, s, 6).fill({ color: current ? PENCIL : CARD }).stroke({ width: current ? 2.5 : 1.5, color: current ? 0xb7820f : CARD_EDGE });
    g.moveTo(-s / 2 + 6, -s / 2 + s * 0.2).lineTo(s / 2 - 6, -s / 2 + s * 0.2).stroke({ width: 1.5, color: CARD_MARGIN, alpha: current ? 0.4 : 0.7 });
    c.addChild(g);
    const num = text(String(n).padStart(2, '0'), font(Math.round(s * 0.34), 16), UI_INK, { spacing: 2 });
    num.position.set(0, -s * 0.1);
    c.addChild(num);
    for (let i = 0; i < 3; i++) {
      const sg = star(s * 0.2, i < stars, i < stars ? (current ? 0xffffff : PENCIL) : UI_DIM);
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
