// The UI kit, in the language of an engineering drawing: sharp panels with two cut corners
// and a double rule, outlined buttons, uppercase labels with wide letter spacing, stamps.
// Everything is a Pixi Container with `.w` / `.h` (its layout size, centred on its origin).
import { Container, Graphics, Text, Rectangle } from 'pixi.js';
import { FONT, INK, INK_DIM, PAPER_DEEP, CYAN, AMBER, RED, PAPER } from './config.js';
import { layout, tap, font } from './layout.js';
import { icon, star } from './icons.js';
import { tween, killTweensOf, ease } from './tween.js';
import { sfx, isMuted, isSiteMuted, toggleSound, toggleMusic, musicOn } from './sound.js';
import { getSave, persist } from './save.js';

/** Text resolution: the stage is scaled by layout.k, so render text at k * devicePixelRatio. */
const res = () => Math.min(4, Math.max(1, layout.k * (window.devicePixelRatio || 1)));

export function text(str, size, color = INK, opts = {}) {
  const { align = 'center', wrap = 0, spacing = Math.round(size * 0.08), anchor = 0.5, stroke } = opts;
  const t = new Text({
    text: str,
    style: {
      fontFamily: FONT,
      fontSize: size,
      fill: color,
      letterSpacing: spacing,
      align,
      wordWrap: wrap > 0,
      wordWrapWidth: wrap || 100,
      lineHeight: Math.round(size * 1.3),
      ...(stroke ? { stroke } : {}),
    },
    resolution: res(),
  });
  if (Array.isArray(anchor)) t.anchor.set(anchor[0], anchor[1]);
  else t.anchor.set(anchor);
  return t;
}

/** Shrink a Text (or any object) so it is at most maxW wide. */
export function fitWidth(o, maxW) {
  o.scale.set(1);
  if (o.width > maxW) o.scale.set(maxW / o.width);
  return o;
}

/** Points of a w x h box centred on 0, with the top-left and bottom-right corners cut by c. */
export function chamferPts(w, h, c) {
  const x = -w / 2, y = -h / 2;
  return [x + c, y, x + w, y, x + w, y + h - c, x + w - c, y + h, x, y + h, x, y + c];
}

/** A drawing-sheet panel: deep fill, an ink outline and a thin inner rule. */
export function panel(w, h, { fill = PAPER_DEEP, alpha = 0.96, stroke = INK, c = 18, inner = true } = {}) {
  const g = new Graphics();
  g.poly(chamferPts(w, h, c), true).fill({ color: fill, alpha }).stroke({ width: 2.5, color: stroke, alpha: 0.95 });
  if (inner) g.poly(chamferPts(w - 14, h - 14, Math.max(4, c - 5)), true).stroke({ width: 1, color: stroke, alpha: 0.35 });
  return g;
}

const KINDS = {
  primary: { fill: CYAN, fa: 1, stroke: CYAN, text: PAPER_DEEP },
  ghost: { fill: PAPER_DEEP, fa: 0.85, stroke: INK, text: INK },
  warn: { fill: AMBER, fa: 1, stroke: AMBER, text: PAPER_DEEP },
  danger: { fill: PAPER_DEEP, fa: 0.85, stroke: RED, text: RED },
  dim: { fill: PAPER_DEEP, fa: 0.6, stroke: INK_DIM, text: INK_DIM },
};

/** Make a container clickable with press feedback; onClick runs on release inside. */
export function pressable(c, w, h, onClick, { sound = true } = {}) {
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = new Rectangle(-w / 2, -h / 2, w, h);
  c.enabled = true;
  const base = () => c.baseScale ?? 1;
  c.on('pointerdown', (e) => { e.stopPropagation(); if (c.enabled) c.scale.set(base() * 0.95); });
  c.on('pointerupoutside', () => c.scale.set(base()));
  c.on('pointerleave', () => c.scale.set(base()));
  // pointerup is left to bubble, so the world always learns that a finger lifted
  c.on('pointerup', (e) => {
    c.scale.set(base());
    if (!c.enabled) return;
    if (sound) sfx('click', { volume: 0.45 });
    onClick?.(e);
  });
  c.setEnabled = (v) => {
    c.enabled = v;
    c.alpha = v ? 1 : 0.35;
    c.cursor = v ? 'pointer' : 'default';
  };
  return c;
}

/** An outlined (or filled) button with an optional icon left of the label. */
export function button(label, onClick, { w = 320, h = 0, kind = 'ghost', iconName, size = 26 } = {}) {
  const u = layout.ui;
  h = h || tap(Math.round(64 * Math.min(u, 1.3)), 50);
  const c = new Container();
  c.w = w; c.h = h;
  const bg = new Graphics();
  c.addChild(bg);
  const fs = font(Math.round(size * Math.min(u, 1.25)), 15);
  const t = text(label.toUpperCase(), fs, 0xffffff);
  const ic = iconName ? icon(iconName, fs * 1.15, 0xffffff) : null;
  c.addChild(t);
  if (ic) c.addChild(ic);
  c.label_ = t;
  c.setKind = (k) => {
    const K = KINDS[k] || KINDS.ghost;
    c.kind = k;
    bg.clear();
    bg.poly(chamferPts(w, h, Math.min(14, h * 0.25)), true).fill({ color: K.fill, alpha: K.fa }).stroke({ width: 2.5, color: K.stroke });
    t.style.fill = K.text;
    if (ic) ic.tint = K.text;
  };
  c.setLabel = (s) => {
    t.text = s.toUpperCase();
    fitWidth(t, w - (ic ? fs * 2.6 : 0) - 20);
    const gap = ic ? fs * 0.55 : 0;
    const total = (ic ? fs * 1.15 + gap : 0) + t.width;
    if (ic) ic.position.set(-total / 2 + fs * 0.575, 0);
    t.position.set(ic ? -total / 2 + fs * 1.15 + gap + t.width / 2 : 0, fs * 0.04);
  };
  c.setKind(kind);
  c.setLabel(label);
  return pressable(c, w, h, onClick);
}

/** A square icon button (pause, sound, help...). */
export function iconButton(name, onClick, { size = layout.btn, kind = 'ghost' } = {}) {
  const c = new Container();
  c.w = c.h = size;
  const bg = new Graphics();
  c.addChild(bg);
  let ic = null;
  c.setIcon = (n, color) => {
    if (ic) ic.destroy();
    ic = icon(n, size * 0.5, color ?? KINDS[kind].text);
    c.addChild(ic);
  };
  const K = KINDS[kind];
  bg.poly(chamferPts(size, size, size * 0.22), true).fill({ color: K.fill, alpha: K.fa }).stroke({ width: 2.5, color: K.stroke });
  c.setIcon(name);
  return pressable(c, size, size, onClick);
}

/** The speaker button: toggles sound, unless the site muted it. */
export function soundButton(onSiteMuted) {
  const b = iconButton('spkOn', () => {
    if (isSiteMuted()) onSiteMuted?.();
    else toggleSound();
    b.sync();
  });
  b.sync = () => b.setIcon(isMuted() ? 'spkOff' : 'spkOn', isMuted() ? RED : INK);
  b.sync();
  return b;
}

/** Stack rows vertically, centred. A row is an object, a number (a spacer) or an array (side by side). */
export function vstack(rows, { gap = 16, hgap = 16 } = {}) {
  const c = new Container();
  const sizeOf = (o) => ({ w: o.w ?? o.width, h: o.h ?? o.height });
  const measured = rows.filter((r) => r != null && r !== false).map((r) => {
    if (typeof r === 'number') return { spacer: r, w: 0, h: r };
    const items = Array.isArray(r) ? r.filter(Boolean) : [r];
    const sz = items.map(sizeOf);
    return { items, sz, w: sz.reduce((a, b) => a + b.w, 0) + hgap * (items.length - 1), h: Math.max(...sz.map((q) => q.h)) };
  });
  const H = measured.reduce((a, m) => a + m.h, 0) + gap * Math.max(0, measured.length - 1);
  const W = Math.max(0, ...measured.map((m) => m.w));
  let y = -H / 2;
  for (const m of measured) {
    if (!m.spacer) {
      let x = -m.w / 2;
      m.items.forEach((o, i) => {
        // objects are centred on their origin (Text anchor 0.5, our containers)
        o.position.set(x + m.sz[i].w / 2, y + m.h / 2);
        x += m.sz[i].w + hgap;
        c.addChild(o);
      });
    }
    y += m.h + gap;
  }
  c.w = W; c.h = H;
  return c;
}

/** A full-screen layer that swallows input (under cards). */
export function blocker(alpha = 0.55) {
  const g = new Graphics();
  g.rect(0, 0, layout.W, layout.H).fill({ color: PAPER_DEEP, alpha });
  g.eventMode = 'static';
  g.on('pointerdown', (e) => e.stopPropagation());
  g.on('wheel', (e) => e.stopPropagation());
  return g;
}

/**
 * A card: content on a panel, centred on screen and scaled down to fit. `tag` is the small
 * sheet label printed on the panel's top edge, like a drawing's title block.
 */
export function card(content, { minW = 520, pad = 34, tag = '' } = {}) {
  const c = new Container();
  const w = Math.max(minW, content.w + pad * 2), h = content.h + pad * 2 + (tag ? 18 : 0);
  c.addChild(panel(w, h));
  if (tag) {
    const t = text(tag.toUpperCase(), font(15, 11), INK_DIM, { anchor: [0, 0.5], spacing: 3 });
    const bg = new Graphics();
    bg.rect(-6, -t.height / 2 - 2, t.width + 12, t.height + 4).fill({ color: PAPER_DEEP });
    const tc = new Container();
    tc.addChild(bg, t);
    tc.position.set(-w / 2 + 34, -h / 2);
    c.addChild(tc);
  }
  content.position.set(0, tag ? 9 : 0);
  c.addChild(content);
  const s = Math.min(1, (layout.W - 24) / w, (layout.H - 24) / h);
  c.scale.set(s);
  c.baseScale = s;
  c.position.set(layout.W / 2, layout.H / 2);
  c.w = w * s; c.h = h * s;
  return c;
}

/** Pop a card in. */
export function popIn(c) {
  const s = c.baseScale ?? 1;
  c.alpha = 0;
  c.scale.set(s * 0.92);
  tween(c, { alpha: 1, 'scale.x': s, 'scale.y': s }, { duration: 200, ease: ease.back });
}

/** A rubber stamp: rotated double box with a word in it (APPROVED / FAILED). */
export function stamp(word, color, size) {
  const c = new Container();
  const t = text(word, size, color, { spacing: Math.round(size * 0.18) });
  const w = t.width + size * 1.1, h = size * 1.7;
  const g = new Graphics();
  g.rect(-w / 2, -h / 2, w, h).stroke({ width: Math.max(3, size * 0.09), color });
  g.rect(-w / 2 + size * 0.18, -h / 2 + size * 0.18, w - size * 0.36, h - size * 0.36).stroke({ width: Math.max(1.5, size * 0.04), color });
  c.addChild(g, t);
  c.rotation = -0.07;
  c.w = w * 1.02; c.h = h * 1.15;
  return c;
}

/** n stars in a row, `filled` of them earned. */
export function starsRow(n, filled, size, gap = 10) {
  const c = new Container();
  const list = [];
  for (let i = 0; i < n; i++) {
    const s = star(size, i < filled, AMBER);
    s.position.set((i - (n - 1) / 2) * (size + gap), 0);
    c.addChild(s);
    list.push(s);
  }
  c.w = n * size + (n - 1) * gap; c.h = size;
  c.stars = list;
  return c;
}

/** A label + an on/off switch drawn as a slider in a slot. */
export function switchRow(label, get, flip, enabled, w) {
  const u = Math.min(layout.ui, 1.3);
  const h = tap(Math.round(52 * u), 46);
  const c = new Container();
  c.w = w; c.h = h;
  const t = text(label.toUpperCase(), font(Math.round(21 * u), 13), INK, { anchor: [0, 0.5] });
  t.position.set(-w / 2, 0);
  fitWidth(t, w - h * 2.2);
  const sw = new Graphics();
  sw.position.set(w / 2 - h * 0.9, 0);
  c.addChild(t, sw);
  const draw = () => {
    const on = get();
    const tw = h * 1.6, th = h * 0.56;
    sw.clear();
    sw.rect(-tw / 2, -th / 2, tw, th).fill({ color: on ? CYAN : PAPER, alpha: on ? 0.25 : 0.6 }).stroke({ width: 2, color: on ? CYAN : INK_DIM });
    const kx = on ? tw / 2 - th / 2 : -tw / 2 + th / 2;
    sw.rect(kx - th / 2 + 4, -th / 2 + 4, th - 8, th - 8).fill({ color: on ? CYAN : INK_DIM });
    c.alpha = enabled() ? 1 : 0.45;
  };
  draw();
  pressable(c, w, h, () => { if (enabled()) { flip(); draw(); } });
  c.redraw = draw;
  return c;
}

/** The settings switches, for the menu's settings and Pause. onChange() refreshes the caller. */
export function settingsRows(w, { onChange = () => {} } = {}) {
  const st = getSave().settings;
  const site = isSiteMuted();
  return [
    [site ? 'Sound (site muted)' : 'Sound', () => !isMuted(), () => { toggleSound(); onChange('sound'); }, () => !site],
    [site ? 'Music (site muted)' : 'Music', () => !site && musicOn(), () => { toggleMusic(); onChange('music'); }, () => !site],
    ['Vibration', () => st.haptics, () => { st.haptics = !st.haptics; persist(); onChange('haptics'); }, () => true],
  ].map(([l, g, f, e]) => switchRow(l, g, f, e, w));
}

/** A thin horizontal rule with tick ends, used as a separator in cards. */
export function rule(w, color = INK_DIM) {
  const g = new Graphics();
  g.moveTo(-w / 2, 0).lineTo(w / 2, 0).moveTo(-w / 2, -5).lineTo(-w / 2, 5).moveTo(w / 2, -5).lineTo(w / 2, 5).stroke({ width: 1.5, color, alpha: 0.7 });
  g.w = w; g.h = 10;
  return g;
}

export { killTweensOf, tween };
