// Level select: 40 levels in five places of eight, with stars. Levels open in order.
import Phaser from 'phaser';
import cg from '@cg';
import { layout, updateLayout, tap, font } from '../layout.js';
import { LEVELS, PLACES } from '../levels/levels.js';
import { text, iconButton, enableScroll } from '../ui.js';
import { starsFor, maxOpenLevel, totalStars, MAX_STARS, getSave } from '../save.js';
import { sfx } from '../sound.js';
import { BLUEPRINT } from '../config.js';

export class LevelsScene extends Phaser.Scene {
  constructor() {
    super('Levels');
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
    this.input.removeAllListeners();
    this.cameras.main.setScroll(0, 0);
    updateLayout(this);
    const { W, H } = layout;
    this.cameras.main.setBackgroundColor(BLUEPRINT);
    const B = layout.btn;
    const head = this.add.container(0, 0).setScrollFactor(0).setDepth(5);
    head.add(this.add.rectangle(0, 0, W, B + 16, 0x0b2545, 0.95).setOrigin(0));
    head.add(iconButton(this, 8 + B / 2, 8 + B / 2, 'i_home', () => this.scene.start('Menu'), { size: B }));
    head.add(text(this, W / 2, 8 + B / 2, `Levels   ★ ${totalStars()} / ${MAX_STARS}`, font(32, 18), '#ffffff', { fontStyle: '700' }));

    const open = maxOpenLevel();
    const cols = 8;
    const cell = Math.min(tap(120, 56), (W - 40) / Math.min(cols, Math.floor((W - 40) / tap(84, 50))));
    const perRow = Math.max(4, Math.min(cols, Math.floor((W - 40) / cell)));
    let y = B + 40;
    let current = null;
    for (let p = 0; p < PLACES.length; p++) {
      const list = LEVELS.filter((l) => l.place === p);
      if (!list.length) continue;
      text(this, W / 2, y + 14, PLACES[p], font(28, 16), '#ffd23f', { fontStyle: '700' });
      y += 44;
      const rowW = perRow * cell;
      list.forEach((L, i) => {
        const cx = (W - rowW) / 2 + cell * ((i % perRow) + 0.5);
        const cy = y + cell * (Math.floor(i / perRow) + 0.5);
        const locked = L.n > open;
        const s = this.tile(cx, cy, cell - 10, L.n, locked, starsFor(L.n), L.n === Math.min(getSave().next, open));
        if (L.n === Math.min(getSave().next, open)) current = s;
      });
      y += Math.ceil(list.length / perRow) * cell + 18;
    }
    const max = enableScroll(this, y + 20);
    if (current && max > 0) this.cameras.main.scrollY = Math.max(0, Math.min(max, current.y - H / 2));
  }

  tile(x, y, s, n, locked, stars, current) {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(-s / 2, -s / 2 + 5, s, s, 14);
    g.fillStyle(locked ? 0x16365e : current ? 0xffd23f : 0xfbf6ea, 1);
    g.fillRoundedRect(-s / 2, -s / 2, s, s, 14);
    c.add(g);
    if (locked) {
      c.add(this.add.image(0, -4, 'lockbadge').setDisplaySize(s * 0.4, s * 0.4).setAlpha(0.8));
    } else {
      c.add(text(this, 0, -s * 0.12, String(n), font(s * 0.36, 16), '#2d3142', { fontStyle: '700' }));
      for (let i = 0; i < 3; i++) {
        c.add(this.add.image((i - 1) * s * 0.24, s * 0.26, i < stars ? 'star' : 'star_empty').setDisplaySize(s * 0.24, s * 0.24));
      }
      const hit = this.add.rectangle(0, 0, s, s, 0, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        if (this.dragScroll) return;
        sfx(this, 'click', { volume: 0.5 });
        this.scene.start('Game', { level: n });
      });
      c.add(hit);
    }
    return c;
  }
}
