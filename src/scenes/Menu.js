// Menu (returning players): title on the blueprint, Play (the next level), Levels, Settings.
import Phaser from 'phaser';
import cg from '@cg';
import { layout, updateLayout, tap, font } from '../layout.js';
import { LEVELS } from '../levels/levels.js';
import { text, button, soundButton, vstack, card, blocker, settingsRows, iconButton } from '../ui.js';
import { getSave, totalStars, MAX_STARS, maxOpenLevel } from '../save.js';
import { TITLE, BLUEPRINT, BLUEPRINT_GRID } from '../config.js';
import { drawMember, drawJoint } from '../render/draw.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    cg.gameplayStop();
    this.build();
    const onRelayout = () => this.build();
    this.game.events.on('relayout', onRelayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', onRelayout));
  }

  build() {
    this.children.removeAll(true);
    updateLayout(this);
    const { W, H } = layout;
    this.cameras.main.setBackgroundColor(BLUEPRINT);
    // grid paper + a truss drawing across the screen
    const g = this.add.graphics();
    g.lineStyle(1.5, BLUEPRINT_GRID, 0.5);
    const step = Math.round(Math.min(W, H) / 12);
    for (let x = 0; x < W; x += step) g.lineBetween(x, 0, x, H);
    for (let y = 0; y < H; y += step) g.lineBetween(0, y, W, y);
    const tg = this.add.graphics();
    const n = Math.ceil(W / (step * 2)) + 1;
    tg.setScale(step / 64);
    for (let i = 0; i < n; i++) {
      const x0 = i * 2;
      drawMember(tg, 'road', x0, 0, x0 + 2, 0, 'blue', 0);
      drawMember(tg, 'beam', x0, 0, x0 + 1, 1, 'blue', i === 3 ? 0.5 : 0);
      drawMember(tg, 'beam', x0 + 1, 1, x0 + 2, 0, 'blue', i === 3 ? 0.9 : 0);
      drawMember(tg, 'beam', x0 + 1, 1, x0 + 3, 1, 'blue', 0);
    }
    for (let i = 0; i <= n * 2; i++) drawJoint(tg, i, 0, 'blue', false);

    const w = Math.min(560, W - 48);
    const next = maxOpenLevel();
    const title = text(this, 0, 0, TITLE, font(84, 34), '#ffffff', { fontStyle: '700', stroke: '#0b2545', strokeThickness: 10 });
    if (title.width > W - 40) title.setScale((W - 40) / title.width);
    const sub = text(this, 0, 0, 'Build it cheap. Watch it hold.', font(28, 16), '#ffd23f', { fontStyle: '700' });
    const stars = text(this, 0, 0, `★ ${totalStars()} / ${MAX_STARS}`, font(26, 16), '#ffffff', { fontStyle: '700' });
    const play = button(this, 0, 0, `Play level ${Math.min(next, LEVELS.length)}`, () => this.scene.start('Game', { level: Math.min(getSave().next, next) }), { color: 'green', width: w * 0.8, icon: 'i_go', size: 34 });
    const levels = button(this, 0, 0, 'Levels', () => this.scene.start('Levels'), { color: 'blue', width: w * 0.8, icon: 'i_menuGrid' });
    const stack = vstack(this, [title, sub, 10, stars, play, levels], { gap: 18 });
    stack.setPosition(W / 2, H * 0.42);
    // the truss sits under the buttons (its top chord is one grid step above
    // its deck), never through them
    const bottom = stack.y + stack.height / 2;
    tg.setPosition(0, Math.max(H * 0.78, bottom + step + 20));
    if (tg.y > H - 8) tg.setVisible(false);
    const B = layout.btn;
    soundButton(this, W - 8 - B / 2, 8 + B / 2, B, () => this.toast());
    iconButton(this, W - 16 - B * 1.5, 8 + B / 2, 'i_question', () => this.settings(), { size: B });
  }

  toast() {}

  settings() {
    const w = Math.min(520, layout.W - 48);
    const layer = this.add.container(0, 0);
    const bl = blocker(this);
    const rows = [text(this, 0, 0, 'Settings', font(40, 21), '#2d3142', { fontStyle: '700' }), ...settingsRows(this, w - 40, { onChange: () => {} })];
    rows.push(text(this, 0, 0, 'Physics bridge puzzle. Made with Phaser.\nButtons and icons: Kenney (CC0). Font: Fredoka (OFL).\nSounds and music: made for this game.', font(17, 12.5), '#5a6078', { align: 'center' }));
    rows.push(button(this, 0, 0, 'Close', () => this.build(), { color: 'green', width: w - 40 }));
    const c = card(this, vstack(this, rows, { gap: 14 }), { minW: w, scroll: true });
    layer.add([bl, c]);
  }
}
