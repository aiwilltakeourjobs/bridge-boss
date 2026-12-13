// Overlay: cards on top of the scene. kinds:
//   result    win (APPROVED stamp, stars, Next) or fail (FAILED stamp, Fix it, Slow-mo, Hint)
//   pause     Resume, Clear, Levels, settings, Main menu
//   hint      the blueprint hint: free on early levels, else a rewarded ad
//   intro     a new material's card
//   settings  the menu's settings and credits
// While a card is open the game counts as stopped (cg.gameplayStop) and the world ignores input.
// Midgame ads: only on Next after a win, from FIRST_AD_LEVEL on, AD_EVERY levels apart (and cg.js
// keeps them 3 min apart).
import { Container, Graphics } from 'pixi.js';
import cg from '@cg';
import { layout, tap, font } from '../layout.js';
import { app, go, closeOverlay, setPaused } from '../app.js';
import { LEVELS } from '../levels/levels.js';
import { MATERIALS, BALLOON } from '../sim/materials.js';
import { VEHICLES } from '../sim/vehicles.js';
import { drawMember } from '../render/draw.js';
import { text, button, blocker, card, vstack, starsRow, settingsRows, stamp, popIn, rule, fitWidth, blueChip } from '../ui.js';
import { icon } from '../icons.js';
import { tween, ease } from '../tween.js';
import { getSave, persist, recordWin, bestFor } from '../save.js';
import { sfx, haptic } from '../sound.js';
// cards are paper: graphite text, blue-pen figures, orange / red-pen warnings, a green stamp
import { FIRST_AD_LEVEL, AD_EVERY, FREE_HINTS_UNTIL, UI_INK as INK, UI_DIM as INK_DIM, BLUE_PEN as CYAN, ORANGE as AMBER, REDPEN as RED, GREEN_INK, TITLE } from '../config.js';

let lastAdLevel = null; // the level after which the last midgame ad showed (this session)

export class Overlay {
  constructor(kind, data) {
    this.kind = kind;
    this.data = data;
    this.n = data.level;
    this.level = LEVELS[this.n - 1];
    this.recorded = false;
    this.root = new Container();
    app.layers.overlay.addChild(this.root);
    app.scene?.cancelDrag?.();
    cg.gameplayStop();
    this.build();
  }

  destroy() {
    this.root.destroy({ children: true });
  }

  relayout() {
    this.build(false);
  }

  get game() {
    return app.scene?.name === 'Game' ? app.scene : null;
  }

  build(animate = true) {
    for (const c of this.root.removeChildren()) c.destroy({ children: true });
    this.root.addChild(blocker(this.kind === 'result' && this.data.win ? 0.3 : 0.5));
    this.stampC = null;
    const c = this[this.kind]();
    this.root.addChild(c);
    if (animate) {
      popIn(c);
      // the stamp comes down once the card has landed, with a little jolt of the card
      this.stampC?.land(230, () => {
        const y = c.y;
        tween(c, { y: y + 5 }, { duration: 60, yoyo: true, repeat: 1, ease: ease.out, onComplete: () => (c.y = y) });
      });
    }
  }

  /** Close the card and go back to the scene (which restarts gameplay). */
  close(after) {
    closeOverlay();
    after?.();
  }

  /** Leave the level for another scene. */
  goTo(name, data) {
    go(name, data);
  }

  w() { return Math.min(600, layout.W - 48); }

  onKey(e) {
    if (e.code === 'Escape' && (this.kind === 'pause' || this.kind === 'intro' || this.kind === 'settings')) this.close();
  }

  body(str, w, color = INK_DIM) {
    return text(str, font(21, 14), color, { wrap: w, spacing: 1 });
  }

  // ---------------------------------------------------------------- result

  result() {
    const r = this.data;
    const L = this.level;
    const g = this.game;
    const w = this.w();
    const iw = w - 40;
    if (r.win && !r.over && !this.recorded) {
      this.recorded = true;
      const before = getSave().stars.filter((s) => s === 3).length;
      recordWin(this.n, r.stars, r.cost);
      if (r.stars === 3 && getSave().stars.filter((s) => s === 3).length > before && this.n % 8 === 0) cg.happytime();
      cg.reportProgress(Math.round((getSave().best.filter((b) => b > 0).length / LEVELS.length) * 100));
      sfx('win', { volume: 0.7 });
      haptic(30);
    } else if (!this.recorded) {
      this.recorded = true;
      sfx(r.win ? 'error' : 'lose', { volume: 0.6 });
    }
    const rows = [];
    const big = font(46, 24);
    if (r.win && !r.over) {
      rows.push((this.stampC = stamp('APPROVED', GREEN_INK, big)));
      const size = tap(60, 34);
      const stars = starsRow(3, r.stars, size, 14);
      // every star is on the card from the first frame (a 3-star result must never first read
      // as 1 star); the earned ones then pop in turn
      stars.stars.forEach((s, i) => {
        if (i >= r.stars) return;
        s.scale.set(0.75);
        tween(s, { 'scale.x': 1, 'scale.y': 1 }, { delay: 60 + i * 110, duration: 220, ease: ease.back, onStart: () => sfx('star', { volume: 0.5, rate: 1 + i * 0.12 }) });
      });
      rows.push(stars);
      rows.push(this.table([
        ['COST', `$${r.cost}`],
        ['BUDGET', `$${L.budget}`],
        ['3 STARS AT', `$${L.stars[0]} OR LESS`],
        ...(bestFor(this.n) && bestFor(this.n) < r.cost ? [['YOUR BEST', `$${bestFor(this.n)}`]] : []),
      ], iw));
      if (r.snapped) rows.push(this.body('Something snapped on the way: 1 star at most. Make it hold.', iw, RED));
      else if (r.stars < 3) rows.push(this.body('Try a cheaper bridge for 3 stars.', iw));
      const last = this.n >= LEVELS.length;
      rows.push(button(last ? 'All levels' : 'Next level', () => this.next(), { w: iw, kind: 'primary', iconName: 'next' }));
      rows.push([
        button('Improve it', () => this.close(() => { g?.stop(); g?.showImprove(); }), { w: (iw - 16) / 2, iconName: 'edit' }),
        button('Levels', () => this.goTo('Levels'), { w: (iw - 16) / 2, iconName: 'grid' }),
      ]);
    } else {
      // a snap anywhere means the bridge failed, whatever the vehicle did next
      const reason = !r.win && g?.lastFirstBreak ? 'fell' : r.reason;
      const title = r.win ? 'Over budget' : reason === 'stuck' ? 'Vehicle stuck' : reason === 'flipped' ? 'Vehicle flipped' : 'Bridge collapsed';
      rows.push((this.stampC = stamp(r.win ? 'OVER BUDGET' : 'FAILED', r.win ? AMBER : RED, big)));
      rows.push(text(title.toUpperCase(), font(28, 17), INK, { spacing: 3 }));
      const why = r.win
        ? `It held, but it cost $${r.cost}. The budget is $${L.budget}.`
        : reason === 'stuck' ? "A vehicle couldn't get across. Is the road too steep, or does it have a gap?"
          : reason === 'flipped' ? 'The road twisted too much. Keep the deck smooth and level.'
            : 'A red cross marks each break. Add triangles, ropes or stronger material.';
      rows.push(this.body(why, iw));
      rows.push(button('Fix it', () => this.close(() => g?.stop()), { w: iw, kind: 'primary', iconName: 'edit' }));
      const pair = [];
      const half = (iw - 16) / 2;
      if (!r.win && g?.lastFirstBreak) pair.push(button('Slow-mo', () => this.close(() => g.go({ replay: true })), { w: half, iconName: 'replay' }));
      pair.push(button('Hint', () => {
        if (getSave().hints[this.n]) return this.close(() => { g?.stop(); g?.showHint(); });
        this.kind = 'hint'; this.data = { level: this.n, from: 'result' }; this.build();
      }, { w: half, kind: 'warn', iconName: 'hint' }));
      if (pair.length) rows.push(pair);
    }
    return card(vstack(rows, { gap: 18 }), { minW: w, tag: `Sheet ${this.n} / test report` });
  }

  /** Two-column rows like a drawing's parts list. */
  table(rows, w) {
    const c = new Container();
    const fs = font(20, 13);
    const lh = Math.round(fs * 1.7);
    const g = new Graphics();
    c.addChild(g);
    rows.forEach(([k, v], i) => {
      const y = (i - (rows.length - 1) / 2) * lh;
      const a = text(k, fs, INK_DIM, { anchor: [0, 0.5], spacing: 2 });
      a.position.set(-w / 2 + 12, y);
      const b = text(v, fs, INK, { anchor: [1, 0.5], spacing: 2 });
      b.position.set(w / 2 - 12, y);
      c.addChild(a, b);
      g.moveTo(-w / 2, y + lh / 2).lineTo(w / 2, y + lh / 2);
    });
    g.moveTo(-w / 2, -rows.length * lh / 2).lineTo(w / 2, -rows.length * lh / 2);
    g.stroke({ width: 1, color: INK_DIM, alpha: 0.5 });
    c.w = w; c.h = rows.length * lh;
    return c;
  }

  async next() {
    if (this.busy) return;
    this.busy = true;
    const n = this.n;
    // a midgame ad only here: after a win, from level FIRST_AD_LEVEL on (never after a failure),
    // and at least AD_EVERY levels after the last one shown (cg.js also keeps them 3 min apart)
    if (n >= FIRST_AD_LEVEL && (lastAdLevel == null || n - lastAdLevel >= AD_EVERY)) {
      const status = await cg.midgameAd({ onPause: () => setPaused(true), onResume: () => setPaused(false) });
      if (status === 'finished' || status === 'error') lastAdLevel = n;
    }
    if (n >= LEVELS.length) this.goTo('Levels');
    else this.goTo('Game', { level: n + 1 });
  }

  // ---------------------------------------------------------------- pause

  pause() {
    const g = this.game;
    const wide = !layout.portrait; // landscape: two columns, so nothing has to shrink
    const w = wide ? Math.min(1040, layout.W - 48) : this.w();
    const iw = w - 40;
    const col = wide ? (iw - 40) / 2 : iw;
    const half = (col - 16) / 2;
    const actions = [
      button('Resume', () => this.close(), { w: col, kind: 'primary', iconName: 'go' }),
      [
        button('Clear', () => this.close(() => { if (g.mode !== 'build') g.stop(); g.clearAll(); }), { w: half, kind: 'danger', iconName: 'trash' }),
        button('Levels', () => this.goTo('Levels'), { w: half, iconName: 'grid' }),
      ],
      button('Main menu', () => this.goTo('Menu'), { w: col, kind: 'dim', iconName: 'home' }),
    ];
    const help = layout.touch
      ? 'Drag from a joint to build. Two fingers: pinch to zoom and drag to move the view.'
      : 'Drag from a joint to build. Right-click removes, right- or middle-drag moves the view, wheel zooms. Keys: 1-7 materials, E erase, Z undo, Y redo, Space go.';
    const settings = [...settingsRows(col, { onChange: () => g?.hud?.soundBtn?.sync() }), text(help, font(16, 12), INK_DIM, { wrap: col, spacing: 1 })];
    const title = text('PAUSED', font(40, 22), INK, { spacing: 6 });
    const rows = wide
      ? [title, [vstack(actions, { gap: 14 }), vstack(settings, { gap: 12 })]]
      : [title, ...actions, rule(iw), ...settings];
    return card(vstack(rows, { gap: 16, hgap: 40 }), { minW: w, tag: `Sheet ${this.n} / paused` });
  }

  // ---------------------------------------------------------------- hint

  hint() {
    const w = this.w(), iw = w - 40;
    const free = this.n <= FREE_HINTS_UNTIL;
    const rows = [
      text('HINT', font(36, 20), INK, { spacing: 4 }),
      this.body('Marks the weak spots of your bridge in red, and shows one key member of a 3-star bridge. Tap Hint again for another, free, on this level.', iw),
    ];
    const unlock = () => {
      getSave().hints[this.n] = true;
      persist();
      const g = this.game;
      this.close(() => { g?.showHint(); g?.hud?.refresh(); });
      sfx('star', { volume: 0.5 });
    };
    if (free) {
      rows.push(button('Show me (free)', unlock, { w: iw, kind: 'primary', iconName: 'hint' }));
    } else {
      const status = text('', font(17, 12), RED, { spacing: 1 });
      const watch = button('Watch an ad', async () => {
        if (this.busy) return;
        this.busy = true;
        watch.setEnabled(false);
        const ok = await cg.rewardedAd({
          onPause: () => setPaused(true),
          onResume: () => setPaused(false),
          onLateReward: () => { getSave().hints[this.n] = true; persist(); this.game?.hud?.refresh(); },
        });
        this.busy = false;
        if (app.overlay !== this) return;
        if (ok) unlock();
        else { status.text = 'NO AD AVAILABLE RIGHT NOW. TRY AGAIN LATER.'; watch.setEnabled(true); }
      }, { w: iw, kind: 'primary', iconName: 'go' });
      rows.push(watch, status);
    }
    rows.push(button('No thanks', () => this.close(), { w: iw, kind: 'dim' }));
    return card(vstack(rows, { gap: 16 }), { minW: w, tag: `Sheet ${this.n} / hint` });
  }

  // ---------------------------------------------------------------- intro

  intro() {
    const w = this.w(), iw = w - 40;
    const it = this.level.intro;
    const rows = [text(it.title.toUpperCase(), font(34, 20), INK, { spacing: 4 })];
    if (MATERIALS[it.key]) {
      const M = MATERIALS[it.key];
      // the material drawn as on the sheet, on a small blueprint swatch
      const sample = new Graphics();
      drawMember(sample, it.key, -1.5, 0, 1.5, 0, 0, { glow: false });
      const s = Math.min(1.2, (iw * 0.6) / 192);
      sample.scale.set(s);
      const chip = new Container();
      chip.addChild(blueChip(192 * s + 48, 40 * s + 36), sample);
      chip.w = 192 * s + 48; chip.h = 40 * s + 36;
      rows.push(chip);
      rows.push(text(`$${M.cost} PER METRE  /  UP TO ${M.maxLen.toFixed(1).replace('.0', '')} M LONG`, font(18, 12), CYAN, { spacing: 2 }));
    } else if (it.key === 'balloon') {
      const b = icon('balloon', tap(80, 45), 0xffa3b8);
      b.w = b.h = tap(80, 45);
      rows.push(b);
      rows.push(text(`$${BALLOON.cost} EACH`, font(18, 12), CYAN, { spacing: 2 }));
    } else if (VEHICLES[it.key]) {
      rows.push(text(`${VEHICLES[it.key].name.toUpperCase()}: ${(VEHICLES[it.key].mass / 1000).toFixed(1)} T`, font(22, 14), CYAN, { spacing: 2 }));
    }
    rows.push(this.body(it.text.replace(/[‘’]/g, "'"), iw, INK));
    rows.push(button('Got it', () => this.close(), { w: iw, kind: 'primary', iconName: 'check' }));
    return card(vstack(rows, { gap: 16 }), { minW: w, tag: `Sheet ${this.n} / new` });
  }

  // ---------------------------------------------------------------- settings (menu)

  settings() {
    const w = Math.min(560, layout.W - 48), iw = w - 40;
    const rows = [text('SETTINGS', font(36, 20), INK, { spacing: 5 }), ...settingsRows(iw, { onChange: () => app.scene?.soundBtn?.sync() })];
    rows.push(rule(iw));
    rows.push(text(`${TITLE.toUpperCase()}: a physics bridge puzzle. Made with PixiJS. Font: Kenney Future Narrow (CC0). Sounds, music and art: made for this game.`, font(16, 12), INK_DIM, { wrap: iw, spacing: 1 }));
    rows.push(button('Close', () => this.close(), { w: iw, kind: 'primary', iconName: 'check' }));
    return card(vstack(rows, { gap: 14 }), { minW: w, tag: 'Settings' });
  }
}

export { fitWidth };
