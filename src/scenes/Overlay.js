// Overlay: cards on top of the game. kinds:
//   result  win ("Bridge held!", stars, Next) or fail ("Bridge collapsed!", Fix it, Replay)
//   pause   Resume, Restart, Levels, settings
//   hint    the blueprint hint: free on early levels, else a rewarded ad
//   intro   a new material's card
// While a card is open the game counts as stopped (cg.gameplayStop) and the world ignores input.
// Midgame ads: only on Next after a win, from FIRST_AD_LEVEL on (cg.js keeps them 3 min apart).
import Phaser from 'phaser';
import cg from '@cg';
import { layout, updateLayout, tap, font } from '../layout.js';
import { LEVELS } from '../levels/levels.js';
import { MATERIALS, BALLOON } from '../sim/materials.js';
import { VEHICLES } from '../sim/vehicles.js';
import { text, button, blocker, card, vstack, starsRow, settingsRows, CARD } from '../ui.js';
import { getSave, persist, recordWin, bestFor } from '../save.js';
import { sfx, haptic } from '../sound.js';
import { FIRST_AD_LEVEL, FREE_HINTS_UNTIL, INK } from '../config.js';

const INK_CSS = '#2d3142';

export class OverlayScene extends Phaser.Scene {
  constructor() {
    super('Overlay');
  }

  init(data) {
    this.data_ = data;
    this.n = data.level;
    this.level = LEVELS[this.n - 1];
  }

  create() {
    this.gameScene = this.scene.get('Game');
    this.gameScene.blocked = true;
    this.gameScene.cancelDrag?.();
    cg.gameplayStop();
    this.recorded = false;
    this.build();
    const onRelayout = () => this.build();
    this.game.events.on('relayout', onRelayout);
    this.events.once('shutdown', () => this.game.events.off('relayout', onRelayout));
  }

  build() {
    this.children.removeAll(true);
    this.tweens.killAll();
    this.cameras.main.setScroll(0, 0);
    this.input.removeAllListeners();
    updateLayout(this);
    blocker(this, this.data_.kind === 'result' && this.data_.win ? 0.35 : 0.55);
    const k = this.data_.kind;
    if (k === 'result') this.result();
    else if (k === 'pause') this.pause();
    else if (k === 'hint') this.hint();
    else if (k === 'intro') this.intro();
  }

  close(after) {
    this.gameScene.blocked = false;
    cg.gameplayStart();
    this.scene.stop();
    after?.();
  }

  /** Leave the level: a new Game scene for level n (or the menu). */
  goTo(scene, data) {
    this.gameScene.blocked = false;
    this.scene.stop('Hud');
    this.scene.stop('Game');
    this.scene.stop();
    this.scene.start(scene, data);
  }

  w() { return Math.min(560, layout.W - 48); }

  // ---------------------------------------------------------------- result

  result() {
    const r = this.data_;
    const L = this.level;
    const g = this.gameScene;
    const w = this.w();
    if (r.win && !r.over && !this.recorded) {
      this.recorded = true;
      const before = getSave().stars.filter((s) => s === 3).length;
      this.rec = recordWin(this.n, r.stars, r.cost);
      if (r.stars === 3 && getSave().stars.filter((s) => s === 3).length > before && this.n % 8 === 0) cg.happytime();
      cg.reportProgress(Math.round((getSave().best.filter((b) => b > 0).length / LEVELS.length) * 100));
      sfx(this, 'win', { volume: 0.7 });
      haptic(30);
    } else if (!this.recorded) {
      this.recorded = true;
      sfx(this, r.win ? 'error' : 'lose', { volume: 0.6 });
    }
    const rows = [];
    if (r.win && !r.over) {
      rows.push(text(this, 0, 0, 'Bridge held!', font(50, 24), '#23a26d', { fontStyle: '700' }));
      const stars = starsRow(this, 0, 0, 0, tap(64, 36), 10);
      const sc = this.add.container(0, 0, stars);
      sc.setSize(stars.length * (stars[0].displayWidth + 10), stars[0].displayHeight);
      rows.push(sc);
      const size = tap(64, 36);
      stars.forEach((s, i) => {
        s.setTexture(i < r.stars ? 'star' : 'star_empty').setDisplaySize(size, size);
        const target = s.scaleX;
        s.setScale(0);
        this.tweens.add({ targets: s, scale: target, delay: 200 + i * 220, duration: 320, ease: 'Back.easeOut', onStart: () => i < r.stars && sfx(this, 'star', { volume: 0.5, rate: 1 + i * 0.12 }) });
      });
      const best = bestFor(this.n);
      rows.push(text(this, 0, 0, `Cost $${r.cost}` + (best && best < r.cost ? `   Best $${best}` : ''), font(28, 16), INK_CSS, { fontStyle: '700' }));
      if (r.stars < 3) rows.push(text(this, 0, 0, `3 stars at $${L.stars[0]} or less.\nTry a cheaper bridge!`, font(22, 15), '#5a6078', { align: 'center' }));
      const last = this.n >= LEVELS.length;
      const next = button(this, 0, 0, last ? 'All levels' : 'Next level', () => this.next(), { color: 'green', width: w - 40, icon: 'i_next' });
      const improve = button(this, 0, 0, 'Improve it', () => this.close(() => g.stop()), { color: 'blue', width: (w - 56) / 2 });
      const levels = button(this, 0, 0, 'Levels', () => this.goTo('Levels', {}), { color: 'grey', width: (w - 56) / 2 });
      rows.push(next, [improve, levels]);
    } else {
      // a snap anywhere means the bridge failed, whatever the vehicle did next
      const reason = !r.win && g.lastFirstBreak ? 'fell' : r.reason;
      const title = r.win ? 'Over budget!' : reason === 'stuck' ? 'Stuck!' : reason === 'flipped' ? 'Flipped over!' : 'Bridge collapsed!';
      rows.push(text(this, 0, 0, title, font(50, 24), '#e2434b', { fontStyle: '700' }));
      const why = r.win
        ? `It held, but it cost $${r.cost}.\nThe budget is $${L.budget}.`
        : reason === 'stuck' ? 'A vehicle couldn’t get across.\nIs the road too steep, or does it have a gap?'
          : reason === 'flipped' ? 'The road twisted too much.\nKeep the deck smooth and level.'
            : 'Red cross = it broke there.\nAdd triangles, ropes or stronger material.';
      rows.push(text(this, 0, 0, why, font(23, 15), '#5a6078', { align: 'center', wordWrap: { width: w - 40 } }));
      const fix = button(this, 0, 0, 'Fix it', () => this.close(() => g.stop()), { color: 'green', width: w - 40, icon: 'i_return' });
      rows.push(fix);
      const pair = [];
      if (!r.win && g.lastFirstBreak) pair.push(button(this, 0, 0, 'Slow-mo', () => this.close(() => g.go({ replay: true })), { color: 'blue', width: (w - 56) / 2, icon: 'i_replay' }));
      if (!getSave().hints[this.n]) pair.push(button(this, 0, 0, 'Hint', () => { this.data_ = { kind: 'hint', level: this.n, from: 'result' }; this.build(); }, { color: 'yellow', width: (w - 56) / 2, icon: 'i_hint' }));
      if (pair.length) rows.push(pair);
    }
    const c = vstack(this, rows, { gap: 18 });
    const cardC = card(this, c, { minW: w });
    cardC.y -= 12;
    this.tweens.add({ targets: cardC, scale: { from: cardC.cardScale * 0.85, to: cardC.cardScale }, alpha: { from: 0, to: 1 }, duration: 220, ease: 'Back.easeOut' });
  }

  async next() {
    if (this.busy) return;
    this.busy = true;
    const n = this.n;
    const go = () => (n >= LEVELS.length ? this.goTo('Levels', {}) : this.goTo('Game', { level: n + 1 }));
    // a midgame ad only here: after a win, from level FIRST_AD_LEVEL on (never after a failure)
    if (n >= FIRST_AD_LEVEL) {
      await cg.midgameAd({ onPause: () => this.game.pause?.(), onResume: () => this.game.resume?.() });
    }
    go();
  }

  // ---------------------------------------------------------------- pause

  pause() {
    const w = this.w();
    const g = this.gameScene;
    const rows = [text(this, 0, 0, 'Paused', font(44, 22), INK_CSS, { fontStyle: '700' })];
    rows.push(button(this, 0, 0, 'Resume', () => this.close(), { color: 'green', width: w - 40, icon: 'i_go' }));
    rows.push([
      button(this, 0, 0, 'Clear bridge', () => this.close(() => g.mode === 'build' ? g.clearAll() : (g.stop(), g.clearAll())), { color: 'yellow', width: (w - 56) / 2, icon: 'i_trash' }),
      button(this, 0, 0, 'Levels', () => this.goTo('Levels', {}), { color: 'blue', width: (w - 56) / 2, icon: 'i_menuGrid' }),
    ]);
    rows.push(...settingsRows(this, w - 40, { onChange: () => this.scene.get('Hud')?.soundBtn?.sync() }));
    rows.push(button(this, 0, 0, 'Main menu', () => this.goTo('Menu', {}), { color: 'grey', width: w - 40, icon: 'i_home' }));
    const help = layout.touch
      ? 'Drag from a joint to build. Pinch to zoom, drag empty space to move.'
      : 'Drag from a joint to build. Right-click removes. Wheel zooms, drag empty space to move.\nKeys: 1-7 materials, E erase, Z undo, Y redo, Space go.';
    rows.push(text(this, 0, 0, help, font(18, 13), '#5a6078', { align: 'center', wordWrap: { width: w - 40 } }));
    card(this, vstack(this, rows, { gap: 14 }), { minW: w, scroll: true });
  }

  // ---------------------------------------------------------------- hint

  hint() {
    const w = this.w();
    const free = this.n <= FREE_HINTS_UNTIL;
    const rows = [
      text(this, 0, 0, 'Blueprint hint', font(42, 22), INK_CSS, { fontStyle: '700' }),
      text(this, 0, 0, 'See the outline of a bridge that works and costs 3 stars. You still build it yourself.', font(22, 15), '#5a6078', { align: 'center', wordWrap: { width: w - 40 } }),
    ];
    const unlock = () => {
      getSave().hints[this.n] = true;
      persist();
      const g = this.gameScene;
      g.drawGhost();
      this.scene.get('Hud')?.refresh();
      this.close(() => (g.mode === 'test' ? g.stop() : null));
      sfx(this, 'star', { volume: 0.5 });
    };
    if (free) {
      rows.push(button(this, 0, 0, 'Show me (free)', unlock, { color: 'green', width: w - 40, icon: 'i_hint' }));
    } else {
      const status = text(this, 0, 0, '', font(18, 13), '#e2434b');
      const watch = button(this, 0, 0, 'Watch an ad', async () => {
        if (this.busy) return;
        this.busy = true;
        watch.setEnabled(false);
        const ok = await cg.rewardedAd({
          onPause: () => this.game.pause?.(),
          onResume: () => this.game.resume?.(),
          onLateReward: () => { getSave().hints[this.n] = true; persist(); this.gameScene.drawGhost(); },
        });
        this.busy = false;
        if (ok) unlock();
        else { status.setText('No ad available right now. Try again later.'); watch.setEnabled(true); }
      }, { color: 'green', width: w - 40, icon: 'i_go' });
      rows.push(watch, status);
    }
    rows.push(button(this, 0, 0, 'No thanks', () => this.close(), { color: 'grey', width: w - 40 }));
    card(this, vstack(this, rows, { gap: 16 }), { minW: w });
  }

  // ---------------------------------------------------------------- intro

  intro() {
    const w = this.w();
    const it = this.level.intro;
    const rows = [text(this, 0, 0, it.title, font(40, 21), INK_CSS, { fontStyle: '700' })];
    if (MATERIALS[it.key]) {
      const M = MATERIALS[it.key];
      const sw = this.add.image(0, 0, `mat_${it.key}`).setDisplaySize(tap(160, 90), tap(80, 45));
      rows.push(sw);
      rows.push(text(this, 0, 0, `$${M.cost} per metre  ·  up to ${M.maxLen.toFixed(1).replace('.0', '')} m long`, font(20, 14), '#5a6078'));
    } else if (it.key === 'balloon') {
      rows.push(this.add.image(0, 0, 'i_balloon').setDisplaySize(tap(80, 45), tap(80, 45)).setTint(0xff5d7a));
      rows.push(text(this, 0, 0, `$${BALLOON.cost} each`, font(20, 14), '#5a6078'));
    } else if (VEHICLES[it.key]) {
      rows.push(text(this, 0, 0, `${VEHICLES[it.key].name}: ${(VEHICLES[it.key].mass / 1000).toFixed(1)} t`, font(24, 15), '#5a6078'));
    }
    rows.push(text(this, 0, 0, it.text, font(22, 15), '#2d3142', { align: 'center', wordWrap: { width: w - 40 } }));
    rows.push(button(this, 0, 0, 'Got it', () => this.close(), { color: 'green', width: w - 40 }));
    card(this, vstack(this, rows, { gap: 16 }), { minW: w, color: CARD });
  }
}

export { INK };
