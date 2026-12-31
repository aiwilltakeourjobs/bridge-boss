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
import { LEVELS, PLACES } from '../levels/levels.js';
import { PPM } from '../config.js';
import { MATERIALS, BALLOON } from '../sim/materials.js';
import { VEHICLES } from '../sim/vehicles.js';
import { drawMember, drawJoint, drawVehicle, setDrawTheme } from '../render/draw.js';
import { themeOf, THEMES } from '../render/themes.js';
import { text, button, blocker, card, vstack, starsRow, settingsRows, stamp, popIn, rule, fitWidth, blueChip } from '../ui.js';
import { icon, star } from '../icons.js';
import { tween, ease } from '../tween.js';
import { getSave, persist, recordWin, bestFor, starsFor, seen, markSeen } from '../save.js';
import { sfx, haptic } from '../sound.js';
// cards are paper: graphite text, blue-pen figures, orange / red-pen warnings, a green stamp
import { FIRST_AD_LEVEL, AD_EVERY, FREE_HINTS_UNTIL, UI_INK as INK, UI_DIM as INK_DIM, BLUE_PEN as CYAN, ORANGE as AMBER, REDPEN as RED, GREEN_INK, TITLE } from '../config.js';

/** A strip of a world's sheet: its tint, grid, and a line of its scenery (world card, level select). */
export function worldSwatch(place, w, h) {
  const t = themeOf(place);
  const c = new Container();
  c.addChild(blueChip(w, h, t));
  const g = new Graphics();
  const base = h * 0.18;
  // ground: two banks and the water between
  g.moveTo(-w / 2 + 6, base).lineTo(-w * 0.18, base).lineTo(-w * 0.18, h / 2 - 6).moveTo(w * 0.18, h / 2 - 6).lineTo(w * 0.18, base).lineTo(w / 2 - 6, base);
  g.stroke({ width: 2.5, color: 0xeaf3ff, alpha: 0.9 });
  for (let x = -w * 0.18 + 4; x < w * 0.18 - 4; x += 14) g.moveTo(x, h * 0.36).lineTo(x + 7, h * 0.36 - 2);
  g.stroke({ width: 2, color: t.scenery, alpha: 0.6 });
  // the sky: a sun, then the world's own shapes
  g.circle(w * 0.3, -h * 0.18, h * 0.13).stroke({ width: 2, color: t.accent, alpha: 0.8 });
  if (t.mesas) g.moveTo(-w * 0.45, base).lineTo(-w * 0.38, -h * 0.12).lineTo(-w * 0.26, -h * 0.12).lineTo(-w * 0.21, base).stroke({ width: 2, color: t.scenery, alpha: 0.55 });
  if (t.peaks) g.moveTo(-w * 0.46, base).lineTo(-w * 0.34, -h * 0.3).lineTo(-w * 0.25, -h * 0.05).lineTo(-w * 0.2, base).stroke({ width: 2, color: t.scenery, alpha: 0.6 });
  if (t.reeds) for (let i = 0; i < 4; i++) g.moveTo(w * 0.24 + i * 6, base).lineTo(w * 0.24 + i * 6 + (i % 2 ? 3 : -3), base - h * 0.13);
  if (t.reeds) g.stroke({ width: 1.5, color: t.scenery, alpha: 0.6 });
  if (t.snow || t.dust) for (let i = 0; i < 9; i++) g.circle(-w * 0.1 + ((i * 53) % Math.round(w * 0.5)), -h * 0.32 + ((i * 29) % Math.round(h * 0.4)), 1.6).fill({ color: t.scenery, alpha: 0.6 });
  // and a bridge across in white ink
  g.moveTo(-w * 0.18, base).lineTo(w * 0.18, base).stroke({ width: 3, color: 0xeaf3ff });
  for (let i = 0; i < 4; i++) {
    const x0 = -w * 0.18 + (i * w * 0.36) / 4, x1 = x0 + (w * 0.36) / 4;
    g.moveTo(x0, base).lineTo((x0 + x1) / 2, base - h * 0.16).lineTo(x1, base);
  }
  g.stroke({ width: 1.8, color: 0xbfe6ff });
  c.addChild(g);
  c.w = w; c.h = h;
  return c;
}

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
    if (e.code === 'Escape' && (this.kind === 'pause' || this.kind === 'intro' || this.kind === 'settings' || this.kind === 'help')) this.close();
  }

  body(str, w, color = INK_DIM) {
    return text(str, font(21, 14), color, { wrap: w, body: true });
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
        // after 3 stars: the leanest bridge we know of, as the next target (tester round 3)
        ...(r.stars === 3 ? [['BEST KNOWN', r.cost < L.refCost ? 'YOU BEAT IT' : r.cost === L.refCost ? 'MATCHED' : `$${L.refCost}`]] : []),
      ], iw));
      if (r.snapped) rows.push(this.body('Something snapped on the way: 1 star at most. Make it hold.', iw, RED));
      else if (r.hinted) rows.push(this.body('Built with hints: 2 stars at most. Try it on your own for 3.', iw, AMBER));
      else if (r.stars < 3) rows.push(this.body(`$${r.cost - L.stars[0]} over 3 stars. Try a cheaper bridge.`, iw, AMBER));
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
        if (getSave().hints[this.n] && (cg.web || this.n <= FREE_HINTS_UNTIL)) return this.close(() => { g?.stop(); g?.showHint(); });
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
      // the card goes first, so the ad never sits on top of it (tester round 3)
      this.root.visible = false;
      const status = await cg.midgameAd({ onPause: () => setPaused(true), onResume: () => setPaused(false) });
      this.root.visible = true;
      if (status === 'finished' || status === 'error') lastAdLevel = n;
    }
    if (n >= LEVELS.length) return this.goTo('Levels');
    // the last sheet of a world: its signed-off page first, once (tester round 2)
    const L = this.level, nextL = LEVELS[n];
    if (nextL.place !== L.place && !seen(`world:${L.place}`)) {
      markSeen(`world:${L.place}`);
      this.busy = false;
      this.kind = 'world';
      this.data = { level: n, place: L.place };
      return this.build();
    }
    this.goTo('Game', { level: n + 1 });
  }

  // ---------------------------------------------------------------- world signed off

  /** A world's last sheet is done: a SIGNED OFF stamp, its stars, and the next world's sheet. */
  world() {
    const w = this.w(), iw = w - 40;
    const p = this.data.place;
    const list = LEVELS.filter((l) => l.place === p);
    const got = list.reduce((a, l) => a + starsFor(l.n), 0);
    const rows = [];
    rows.push(text(`${String(p + 1).padStart(2, '0')}  ${PLACES[p].toUpperCase()}`, font(34, 20), INK, { spacing: 5 }));
    rows.push((this.stampC = stamp('SIGNED OFF', GREEN_INK, font(46, 24))));
    const size = tap(44, 26);
    const st = starsRow(1, 1, size, 0);
    const line = new Container();
    const tt = text(`${got} / ${list.length * 3}`, font(26, 16), INK, { anchor: [0, 0.5], spacing: 2 });
    st.position.set(-tt.width / 2 - 6, 0);
    tt.position.set(-tt.width / 2 + size * 0.6, 2);
    line.addChild(st, tt);
    line.w = tt.width + size + 12; line.h = size;
    rows.push(line);
    // the next world's sheet, in its own tint, with a scrap of its scenery
    const q = p + 1;
    if (PLACES[q]) {
      rows.push(rule(iw));
      rows.push(text(`NEXT: ${PLACES[q].toUpperCase()}`, font(20, 13), INK_DIM, { spacing: 4 }));
      rows.push(worldSwatch(q, Math.min(iw, 420), tap(110, 62)));
    }
    const first = LEVELS.find((l) => l.place === q);
    rows.push(button(first ? `Start ${PLACES[q]}` : 'All levels', () => (first ? this.goTo('Game', { level: first.n }) : this.goTo('Levels')), { w: iw, kind: 'primary', iconName: 'next' }));
    rows.push(button('Levels', () => this.goTo('Levels'), { w: iw, iconName: 'grid' }));
    return card(vstack(rows, { gap: 16 }), { minW: w, tag: `Set ${String(p + 1).padStart(2, '0')} / signed off` });
  }

  // ---------------------------------------------------------------- help

  /** How to play, in three drawn steps (the menu's "?"). */
  help() {
    const w = Math.min(620, layout.W - 48), iw = w - 40;
    const cw = tap(150, 84), ch = Math.round(cw * 0.56);
    const step = (draw, line1, line2) => {
      const chip = new Container();
      chip.addChild(blueChip(cw, ch, null));
      const g = new Graphics();
      draw(g);
      const b = g.getLocalBounds();
      const s = Math.min((cw * 0.84) / b.width, (ch * 0.78) / b.height);
      g.scale.set(s);
      g.position.set(-(b.x + b.width / 2) * s, -(b.y + b.height / 2) * s);
      chip.addChild(g);
      chip.w = cw; chip.h = ch;
      const tw = iw - cw - 20;
      const t = vstack([text(line1, font(22, 14), INK, { spacing: 2, wrap: tw, align: 'left' }), text(line2, font(18, 12.5), INK_DIM, { wrap: tw, body: true, align: 'left' })], { gap: 4 });
      for (const ch2 of t.children) { ch2.anchor?.set(0, 0.5); ch2.x = -tw / 2; }
      t.w = tw;
      return [chip, t];
    };
    const rows = [text('HOW TO PLAY', font(36, 20), INK, { spacing: 4 })];
    rows.push(step((g) => {
      drawMember(g, 'road', 0, 0, 2, 0, 0, { glow: false });
      drawMember(g, 'beam', 0, 0, 1, 1, 0, { glow: false });
      drawJoint(g, 0, 0, true); drawJoint(g, 2, 0, false); drawJoint(g, 1, 1, false);
      g.moveTo(1.2 * PPM, -1.2 * PPM).lineTo(1.9 * PPM, -0.5 * PPM).stroke({ width: 6, color: 0x67e0ff, cap: 'round' });
      g.poly([1.95 * PPM, -0.45 * PPM, 1.6 * PPM, -0.5 * PPM, 1.9 * PPM, -0.8 * PPM], true).fill({ color: 0x67e0ff });
    }, 'BUILD', layout.touch || layout.portrait || layout.short ? 'Drag from a joint. Pinch to zoom.' : 'Drag from a joint. Right-click erases.'));
    rows.push(step((g) => {
      drawMember(g, 'road', -1, 0, 1, 0, 0.2);
      drawMember(g, 'road', 1, 0, 3, 0, 0.75);
      drawJoint(g, -1, 0, true); drawJoint(g, 1, 0, false); drawJoint(g, 3, 0, true);
      const W = { x: [0.2, 2.2], y: [0.4, 0.4] };
      drawVehicle(g, W, { nodes: [0, 1], spec: VEHICLES.car }, 0);
    }, 'TEST', 'Press Go. Members glow green, amber, then red as they strain.'));
    rows.push(step((g) => {
      for (let i = 0; i < 3; i++) {
        const sg = star(PPM * 0.9, true, 0xf6b928);
        sg.position.set(i * PPM, 0);
        g.addChild(sg);
      }
      g.rect(-0.5 * PPM, 0.75 * PPM, 3 * PPM, 0.25 * PPM).fill({ color: 0xf6b928, alpha: 0.8 });
    }, 'SAVE MONEY', 'It holds: approved. The cheaper it is, the more stars.'));
    rows.push(button('Got it', () => this.close(), { w: iw, kind: 'primary', iconName: 'check' }));
    return card(vstack(rows, { gap: 18 }), { minW: w, tag: 'How to play' });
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
    // phones show touch gestures even where the browser reports a mouse (tester round 3)
    const help = layout.touch || layout.portrait || layout.short
      ? 'Drag from a joint to build. Pinch with two fingers to zoom, drag with two fingers to move the view. Erase tool: tap a member to remove it.'
      : 'Drag from a joint to build. Right-click removes, right- or middle-drag moves the view, wheel zooms. Keys: 1-7 materials, E erase, Z undo, Y redo, Space go.';
    const settings = [...settingsRows(col, { onChange: () => g?.hud?.soundBtn?.sync() }), text(help, font(16, 12), INK_DIM, { wrap: col, body: true })];
    const title = text('PAUSED', font(40, 22), INK, { spacing: 6 });
    const rows = wide
      ? [title, [vstack(actions, { gap: 14 }), vstack(settings, { gap: 12 })]]
      : [title, ...actions, rule(iw), ...settings];
    return card(vstack(rows, { gap: 16, hgap: 40 }), { minW: w, tag: `Sheet ${this.n} / paused` });
  }

  // ---------------------------------------------------------------- hint

  hint() {
    const w = this.w(), iw = w - 40;
    const free = cg.web || this.n <= FREE_HINTS_UNTIL; // the web version has no ads to ask for
    const rows = [
      text('HINT', font(36, 20), INK, { spacing: 4 }),
      this.body(free
        ? 'Marks the weak spots of your bridge in red, and shows one key member to build. Tap Hint again for another (two or more hints: 2 stars at most).'
        : 'Marks the weak spots of your bridge in red, and shows one key member to build. Each hint is one ad (two or more hints: 2 stars at most).', iw),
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
    rows.push(text(`${TITLE}: a physics bridge puzzle. Made with PixiJS. Font: Kenney Future Narrow (CC0). Sounds, music and art: made for this game.`, font(16, 12), INK_DIM, { wrap: iw, body: true }));
    rows.push(button('Close', () => this.close(), { w: iw, kind: 'primary', iconName: 'check' }));
    return card(vstack(rows, { gap: 14 }), { minW: w, tag: 'Settings' });
  }
}

export { fitWidth };
