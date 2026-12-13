// Main menu: a blueprint sheet taped to the desk (style A) with the title, Play and Levels,
// and a truss drawn with its span dimension under the buttons; desk props in the free space.
import { Container, Graphics } from 'pixi.js';
import cg from '@cg';
import { layout, font } from '../layout.js';
import { app, go, openOverlay } from '../app.js';
import { LEVELS, PLACES } from '../levels/levels.js';
import { worldSwatch } from './Overlay.js';
import { drawMember, drawJoint, drawDimension, setDrawTheme } from '../render/draw.js';
import { text, button, iconButton, soundButton, vstack, fitWidth, pressable } from '../ui.js';
import { star, icon } from '../icons.js';
import { getSave, maxOpenLevel, totalStars, MAX_STARS, starsFor } from '../save.js';
import { TITLE_LINES, RED, INK, INK_DIM, CYAN, AMBER, GRID_MINOR, GRID_MAJOR, PAPER, PPM, PENCIL } from '../config.js';
import { drawDesk, drawProps, drawTape, drawShadow, sheetOutline } from '../render/desk.js';

/** The wooden desk behind the menu screens (screen space, full size). */
export function deskBackground(seed = 4) {
  const g = new Graphics();
  drawDesk(g, 0, 0, layout.W, layout.H, { seed, board: Math.round(layout.H / 5) });
  return g;
}

/**
 * A blueprint sheet taped to the desk: x, y, w, h in screen px, with a grid, a printed
 * border, worn edges, a shadow and four strips of tape. `.step` is its grid size.
 */
export function tapedSheet(x, y, w, h, seed = 2) {
  const g = new Graphics();
  const pts = sheetOutline(x, y, x + w, y + h, { wear: 3, step: 60, seed });
  drawShadow(g, pts, 9, 6);
  g.poly(pts, true).fill({ color: PAPER });
  const step = Math.round(Math.min(w, h) / 12);
  for (let gx = x + step, i = 1; gx < x + w; gx += step, i++) if (i % 5) g.moveTo(gx, y + 2).lineTo(gx, y + h - 2);
  for (let gy = y + step, i = 1; gy < y + h; gy += step, i++) if (i % 5) g.moveTo(x + 2, gy).lineTo(x + w - 2, gy);
  g.stroke({ width: 1, color: GRID_MINOR, alpha: 0.5 });
  for (let gx = x + step * 5; gx < x + w; gx += step * 5) g.moveTo(gx, y + 2).lineTo(gx, y + h - 2);
  for (let gy = y + step * 5; gy < y + h; gy += step * 5) g.moveTo(x + 2, gy).lineTo(x + w - 2, gy);
  g.stroke({ width: 1.5, color: GRID_MAJOR, alpha: 0.5 });
  const m = 12;
  g.rect(x + m, y + m, w - 2 * m, h - 2 * m).stroke({ width: 2.5, color: INK, alpha: 0.7 });
  g.rect(x + m + 6, y + m + 6, w - 2 * m - 12, h - 2 * m - 12).stroke({ width: 1, color: INK, alpha: 0.3 });
  for (const [tx, ty, r, k] of [[x + 16, y + 16, -0.75, 1], [x + w - 16, y + 16, 0.75, 2], [x + 16, y + h - 16, 0.75, 3], [x + w - 16, y + h - 16, -0.75, 4]]) drawTape(g, tx, ty, 110, 34, r, seed * 10 + k);
  g.step = step;
  return g;
}

export class MenuScene {
  constructor() {
    cg.gameplayStop();
    this.root = new Container();
    app.layers.scene.addChild(this.root);
    this.build();
  }

  destroy() {}

  relayout() {
    this.build();
  }

  build() {
    for (const c of this.root.removeChildren()) c.destroy({ children: true });
    setDrawTheme(null);
    const { W, H } = layout;
    this.root.addChild(deskBackground());
    // the sheet: nearly the whole screen in landscape; on a phone it leaves desk above and
    // below for props
    const portrait = layout.portrait;
    const sx = portrait ? 22 : 36, sw = W - 2 * sx;
    const sy = portrait ? Math.round(H * 0.15) : 30, sh = portrait ? Math.round(H * 0.7) : H - 60;
    const bg = tapedSheet(sx, sy, sw, sh);
    this.root.addChild(bg);
    if (portrait) {
      const props = new Graphics();
      drawProps(props, 20, 10, W - 40, sy - 24, 3);
      // one set of props only (tester round 2: a second set in the same pose read as copy-paste)
      this.root.addChildAt(props, 1);
    }

    const w = Math.min(560, W - 64);
    const next = Math.min(maxOpenLevel(), LEVELS.length);
    // the title on two lines: THIS BRIDGE in ink, WILL COLLAPSE in stress red
    const ts = portrait ? font(84, 34) : font(66, 30); // two lines: smaller in landscape, so the worlds still fit
    const t1 = text(TITLE_LINES[0].toUpperCase(), ts, INK, { spacing: Math.round(ts * 0.12) });
    const t2 = text(TITLE_LINES[1].toUpperCase(), ts, RED, { spacing: Math.round(ts * 0.12) });
    const titleW = Math.min(sw - 90, sw * 0.8); // never edge to edge (tester round 2)
    const tk = Math.min(1, titleW / Math.max(t1.width, t2.width));
    t1.scale.set(tk); t2.scale.set(tk);
    const title = new Container();
    t1.y = -t1.height * 0.55; t2.y = t2.height * 0.55;
    title.addChild(t1, t2);
    title.w = Math.max(t1.width, t2.width); title.h = t1.height * 2.1;
    const sub = text('BUILD IT CHEAP. WATCH IT HOLD.', font(24, 14), CYAN, { spacing: 4 });
    fitWidth(sub, sw * 0.8);
    const starLine = new Container();
    const st = star(font(26, 15), true, PENCIL);
    const stt = text(`${totalStars()} / ${MAX_STARS}`, font(24, 15), INK, { anchor: [0, 0.5], spacing: 2 });
    st.position.set(-stt.width / 2 - 8, 0);
    stt.position.set(-stt.width / 2 + 12, 2);
    starLine.addChild(st, stt);
    starLine.w = stt.width + 30; starLine.h = font(26, 15);
    const level = Math.min(getSave().next, next) || 1;
    const play = button(`Play level ${level}`, () => go('Game', { level }), { w: w * 0.8, kind: 'primary', iconName: 'go', size: 30 });
    const levels = button('Levels', () => go('Levels'), { w: w * 0.8, iconName: 'grid' });
    const stack = vstack([title, sub, 10, starLine, play, levels], { gap: 18 });
    // the two-line title keeps clear of the sheet's top edge
    stack.position.set(W / 2, Math.max(portrait ? sy + sh * 0.4 : H * 0.42, sy + 28 + stack.h / 2));
    this.root.addChild(stack);

    // the five worlds, previewed under the buttons (tester round 3): each a little sheet in
    // its own tint, with its stars, or a lock until its first level opens. A tap opens the
    // level list at that world.
    const step = bg.step;
    const bottom = stack.y + stack.h / 2;
    const room = sy + sh - 22 - (bottom + 22);
    const tw = Math.min(150, (sw - 40 - 4 * 12) / 5), th = Math.min(tw * 0.62, room - font(16, 11) - 14);
    if (th >= 46) {
      const row = new Container();
      const open = next;
      PLACES.forEach((name, p) => {
        const list = LEVELS.filter((L) => L.place === p);
        const locked = list[0].n > open;
        const got = list.reduce((a, L) => a + starsFor(L.n), 0);
        const c = new Container();
        const sw0 = worldSwatch(p, tw, th);
        sw0.alpha = locked ? 0.45 : 1;
        c.addChild(sw0);
        if (locked) {
          const lk = icon('lock', th * 0.38, INK);
          c.addChild(lk);
        }
        const lbl = text(name.toUpperCase(), font(16, 11), INK, { spacing: 2 });
        fitWidth(lbl, tw);
        lbl.position.set(0, th / 2 + 12);
        c.addChild(lbl);
        if (!locked) {
          const sc = new Container();
          const s0 = star(font(14, 10), got > 0, PENCIL);
          const st0 = text(`${got}/${list.length * 3}`, font(14, 10), INK_DIM, { anchor: [0, 0.5] });
          s0.position.set(-st0.width / 2 - 6, 0);
          st0.position.set(-st0.width / 2 + 4, 1);
          sc.addChild(s0, st0);
          sc.position.set(0, th / 2 + 12 + font(16, 11));
          c.addChild(sc);
        }
        c.position.set((p - 2) * (tw + 12), 0);
        pressable(c, tw, th + 30, () => go('Levels', { world: p }));
        if (locked) c.setEnabled(false), (c.alpha = 1);
        row.addChild(c);
      });
      row.position.set(W / 2, bottom + 22 + th / 2 + Math.max(0, (room - th - 34) / 2));
      this.root.addChild(row);
    }
    const ty = Math.max(sy + sh * 0.8, bottom + step * 1.6);
    if (th < 46 && ty + step * 0.8 < sy + sh - 24) {
      const tg = new Graphics();
      const n = Math.max(2, Math.floor((sw - 60) / (step * 2)));
      const x0 = (W - n * step * 2) / 2;
      tg.position.set(x0, ty);
      tg.scale.set(step / PPM);
      for (let i = 0; i < n; i++) {
        const a = i * 2;
        const hot = i === Math.floor(n / 2);
        drawMember(tg, 'road', a, 0, a + 2, 0, 0, { glow: false });
        drawMember(tg, 'beam', a, 0, a + 1, 1, hot ? 0.5 : 0);
        drawMember(tg, 'beam', a + 1, 1, a + 2, 0, hot ? 0.95 : 0);
        if (i < n - 1) drawMember(tg, 'beam', a + 1, 1, a + 3, 1, 0);
      }
      for (let i = 0; i <= n * 2; i += 2) drawJoint(tg, i, 0, i === 0 || i === n * 2);
      for (let i = 1; i < n * 2; i += 2) drawJoint(tg, i, 1, false);
      const d = drawDimension(tg, 0, 0, n * 2 * PPM, 0, PPM * 0.75, INK_DIM, 2.5);
      this.root.addChild(tg);
      const lbl = text(`SPAN ${n * 2}.0 M`, font(16, 11), INK_DIM, { spacing: 3 });
      lbl.position.set(x0 + d.x * tg.scale.x, ty + d.y * tg.scale.y + 4);
      if (lbl.y + 10 < sy + sh - 20) this.root.addChild(lbl);
    }

    const B = layout.btn;
    this.soundBtn = soundButton(() => {});
    const by = portrait ? Math.max(16 + B / 2, sy / 2) : 24 + B / 2;
    this.soundBtn.position.set(W - 24 - B / 2, by);
    // a gear for Settings, and "?" for how to play (tester round 2: "?" opened Settings)
    const gear = iconButton('gear', () => openOverlay('settings', { level: 1 }));
    gear.position.set(W - 32 - B * 1.5, by);
    const help = iconButton('question', () => openOverlay('help', { level: 1 }));
    help.position.set(W - 40 - B * 2.5, by);
    this.root.addChild(this.soundBtn, gear, help);
  }
}
