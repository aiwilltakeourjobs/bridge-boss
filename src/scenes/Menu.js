// Main menu: a drawing sheet with a border and title block, the title, Play and Levels,
// and a truss drawn with its span dimension under the buttons.
import { Container, Graphics } from 'pixi.js';
import cg from '@cg';
import { layout, font } from '../layout.js';
import { app, go, openOverlay } from '../app.js';
import { LEVELS } from '../levels/levels.js';
import { drawMember, drawJoint, drawDimension } from '../render/draw.js';
import { text, button, iconButton, soundButton, vstack, fitWidth } from '../ui.js';
import { star } from '../icons.js';
import { getSave, maxOpenLevel, totalStars, MAX_STARS } from '../save.js';
import { TITLE, INK, INK_DIM, CYAN, AMBER, GRID_MINOR, GRID_MAJOR, PAPER, PPM } from '../config.js';

/** The blueprint sheet behind menu screens: grid, border, margin ticks. */
export function sheetBackground(withBorder = true) {
  const { W, H } = layout;
  const g = new Graphics();
  g.rect(0, 0, W, H).fill({ color: PAPER });
  const step = Math.round(Math.min(W, H) / 14);
  for (let x = 0, i = 0; x <= W; x += step, i++) if (i % 5) g.moveTo(x, 0).lineTo(x, H);
  for (let y = 0, i = 0; y <= H; y += step, i++) if (i % 5) g.moveTo(0, y).lineTo(W, y);
  g.stroke({ width: 1, color: GRID_MINOR, alpha: 0.5 });
  for (let x = 0; x <= W; x += step * 5) g.moveTo(x, 0).lineTo(x, H);
  for (let y = 0; y <= H; y += step * 5) g.moveTo(0, y).lineTo(W, y);
  g.stroke({ width: 1.5, color: GRID_MAJOR, alpha: 0.5 });
  if (withBorder) {
    const m = 12;
    g.rect(m, m, W - 2 * m, H - 2 * m).stroke({ width: 2.5, color: INK, alpha: 0.8 });
    g.rect(m + 6, m + 6, W - 2 * m - 12, H - 2 * m - 12).stroke({ width: 1, color: INK, alpha: 0.35 });
  }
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
    const { W, H } = layout;
    const bg = sheetBackground();
    this.root.addChild(bg);

    const w = Math.min(560, W - 64);
    const next = Math.min(maxOpenLevel(), LEVELS.length);
    const title = text(TITLE.toUpperCase(), font(92, 34), INK, { spacing: Math.round(font(92, 34) * 0.12) });
    fitWidth(title, W - 64);
    const sub = text('BUILD IT CHEAP. WATCH IT HOLD.', font(24, 14), CYAN, { spacing: 4 });
    const starLine = new Container();
    const st = star(font(26, 15), true, AMBER);
    const stt = text(`${totalStars()} / ${MAX_STARS}`, font(24, 15), INK, { anchor: [0, 0.5], spacing: 2 });
    st.position.set(-stt.width / 2 - 8, 0);
    stt.position.set(-stt.width / 2 + 12, 2);
    starLine.addChild(st, stt);
    starLine.w = stt.width + 30; starLine.h = font(26, 15);
    const level = Math.min(getSave().next, next) || 1;
    const play = button(`Play level ${level}`, () => go('Game', { level }), { w: w * 0.8, kind: 'primary', iconName: 'go', size: 30 });
    const levels = button('Levels', () => go('Levels'), { w: w * 0.8, iconName: 'grid' });
    const stack = vstack([title, sub, 10, starLine, play, levels], { gap: 18 });
    stack.position.set(W / 2, H * 0.42);
    this.root.addChild(stack);

    // a Warren truss with its span dimension, under the buttons (never through them)
    const step = bg.step;
    const bottom = stack.y + stack.h / 2;
    const ty = Math.max(H * 0.8, bottom + step * 1.6);
    if (ty + step * 0.8 < H - 16) {
      const tg = new Graphics();
      const n = Math.ceil(W / (step * 2)) - 1;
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
      if (lbl.y + 10 < H - 20) this.root.addChild(lbl);
    }

    const B = layout.btn;
    this.soundBtn = soundButton(() => {});
    this.soundBtn.position.set(W - 24 - B / 2, 24 + B / 2);
    const help = iconButton('question', () => openOverlay('settings', { level: 1 }));
    help.position.set(W - 32 - B * 1.5, 24 + B / 2);
    this.root.addChild(this.soundBtn, help);
  }
}
