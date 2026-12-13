// The UI kit. Since the restyle after tester round 1 (style A, "drafting table") the UI is
// paperwork and desk objects around the blueprint sheet: cream index cards with ruled lines,
// chunky paper / pencil-yellow buttons with a shadow, rubber stamps that land with an ink
// splash, sticky notes. Labels on the sheet itself (drag tags, marks) keep the blueprint
// panel. Everything is a Pixi Container with `.w` / `.h` (its layout size, centred on its origin).
import { Container, Graphics, Text, Rectangle } from 'pixi.js';
import { FONT, BODY_FONT, INK, PAPER_DEEP, PAPER, GRID_MINOR, CARD, CARD_EDGE, CARD_RULE, CARD_MARGIN, NOTE, UI_INK, UI_DIM, PENCIL, ORANGE, REDPEN, GREEN_INK, SHADOW } from './config.js';
import { rng } from './render/desk.js';
import { drawTheme } from './render/draw.js';
import { motion } from './motion.js';
import { layout, tap, font } from './layout.js';
import { icon, star } from './icons.js';
import { tween, killTweensOf, ease } from './tween.js';
import { sfx, isMuted, isSiteMuted, toggleSound, toggleMusic, musicOn } from './sound.js';
import { getSave, persist } from './save.js';

/** Text resolution: the stage is scaled by layout.k, so render text at k * devicePixelRatio. */
const res = () => Math.min(4, Math.max(1, layout.k * (window.devicePixelRatio || 1)));

/**
 * A Text. `body: true` sets a sentence in the system sans (a touch larger, no tracking);
 * labels and titles keep the drafting capitals.
 */
export function text(str, size, color = INK, opts = {}) {
  const { align = 'center', wrap = 0, anchor = 0.5, stroke, body = false } = opts;
  if (body) size = Math.round(size * 1.08);
  const spacing = body ? 0 : opts.spacing ?? Math.round(size * 0.08);
  const t = new Text({
    text: str,
    style: {
      fontFamily: body ? BODY_FONT : FONT,
      fontWeight: body ? '600' : 'normal',
      fontSize: size,
      fill: color,
      letterSpacing: spacing,
      align,
      wordWrap: wrap > 0,
      wordWrapWidth: wrap || 100,
      lineHeight: Math.round(size * (body ? 1.32 : 1.3)),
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

/** Paper on the desk: a rounded card with a soft shadow under it. */
export function paperPanel(w, h, { fill = CARD, edge = CARD_EDGE, r = 8, shadow = 6, alpha = 1 } = {}) {
  const g = new Graphics();
  if (shadow) {
    g.roundRect(-w / 2 + shadow * 0.4, -h / 2 + shadow, w, h, r).fill({ color: SHADOW, alpha: 0.18 });
    g.roundRect(-w / 2 + shadow * 0.2, -h / 2 + shadow * 0.5, w, h, r).fill({ color: SHADOW, alpha: 0.14 });
  }
  g.roundRect(-w / 2, -h / 2, w, h, r).fill({ color: fill, alpha }).stroke({ width: 1.5, color: edge });
  return g;
}

/** A small blueprint swatch (for line-art samples on paper: tools, intro cards). */
export function blueChip(w, h, t = drawTheme()) {
  // a swatch of the current world's sheet (the menu's blueprint blue outside a level)
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, 6).fill({ color: t?.paper ?? PAPER });
  const step = Math.max(8, Math.round(h / 5));
  for (let x = -w / 2 + step; x < w / 2; x += step) g.moveTo(x, -h / 2 + 2).lineTo(x, h / 2 - 2);
  for (let y = -h / 2 + step; y < h / 2; y += step) g.moveTo(-w / 2 + 2, y).lineTo(w / 2 - 2, y);
  g.stroke({ width: 1, color: t?.gridMinor ?? GRID_MINOR, alpha: 0.6 });
  g.roundRect(-w / 2, -h / 2, w, h, 6).stroke({ width: 1.5, color: t?.paperDeep ?? PAPER_DEEP });
  return g;
}

/** A sticky note (tips, toasts): yellow paper, slightly turned, with a shadow. */
export function note(w, h, { fill = NOTE, rot = -0.012 } = {}) {
  const g = paperPanel(w, h, { fill, edge: 0xd9b85a, r: 3, shadow: 5 });
  g.rotation = rot;
  return g;
}

// fill, edge (outline), lip (the darker strip under a button that gives it weight), text
const KINDS = {
  primary: { fill: PENCIL, edge: 0xb7820f, lip: 0xb7820f, text: UI_INK },
  ghost: { fill: CARD, edge: CARD_EDGE, lip: 0xb8a985, text: UI_INK },
  warn: { fill: ORANGE, edge: 0xb54710, lip: 0xb54710, text: 0xffffff },
  danger: { fill: CARD, edge: REDPEN, lip: 0xa82430, text: REDPEN },
  dim: { fill: 0xe7dcc2, edge: 0xc4b89a, lip: 0xa99b7c, text: UI_DIM },
};
/** Draw a button body: a shadow, a lip and a rounded face. */
function buttonBody(bg, w, h, K) {
  const r = Math.min(12, h * 0.22);
  bg.clear();
  bg.roundRect(-w / 2 + 2, -h / 2 + 6, w, h, r).fill({ color: SHADOW, alpha: 0.22 });
  bg.roundRect(-w / 2, -h / 2 + 4, w, h, r).fill({ color: K.lip });
  bg.roundRect(-w / 2, -h / 2, w, h, r).fill({ color: K.fill }).stroke({ width: 1.5, color: K.edge });
  bg.moveTo(-w / 2 + r, -h / 2 + 3).lineTo(w / 2 - r, -h / 2 + 3).stroke({ width: 2, color: 0xffffff, alpha: 0.35 });
}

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
    buttonBody(bg, w, h, K);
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
  buttonBody(bg, size, size, KINDS[kind]);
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
  b.sync = () => b.setIcon(isMuted() ? 'spkOff' : 'spkOn', isMuted() ? REDPEN : UI_INK);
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
  g.rect(0, 0, layout.W, layout.H).fill({ color: SHADOW, alpha: alpha * 0.85 });
  g.eventMode = 'static';
  g.on('pointerdown', (e) => e.stopPropagation());
  g.on('wheel', (e) => e.stopPropagation());
  return g;
}

/**
 * A card: a cream index card with ruled lines and a red header line, centred on screen and
 * scaled down to fit. `tag` is printed small in the header, like a filing label.
 */
export function card(content, { minW = 520, pad = 34, tag = '' } = {}) {
  const c = new Container();
  const head = tag ? 30 : 0;
  const w = Math.max(minW, content.w + pad * 2), h = content.h + pad * 2 + head;
  const g = paperPanel(w, h, { r: 6, shadow: 10 });
  // ruled lines under the header, then the red header line
  const top = -h / 2 + 18 + head;
  for (let y = top + 34; y < h / 2 - 10; y += 34) g.moveTo(-w / 2 + 12, y).lineTo(w / 2 - 12, y);
  g.stroke({ width: 1, color: CARD_RULE, alpha: 0.55 });
  g.moveTo(-w / 2 + 8, top).lineTo(w / 2 - 8, top).stroke({ width: 2, color: CARD_MARGIN, alpha: 0.8 });
  c.addChild(g);
  if (tag) {
    const t = text(tag.toUpperCase(), font(15, 11), UI_DIM, { anchor: [0, 0.5], spacing: 3 });
    t.position.set(-w / 2 + 26, -h / 2 + 8 + head / 2);
    c.addChild(t);
  }
  content.position.set(0, head / 2 + 4);
  c.addChild(content);
  const s = Math.min(1, (layout.W - 24) / w, (layout.H - 24) / h);
  c.scale.set(s);
  c.baseScale = s;
  c.position.set(layout.W / 2, layout.H / 2);
  c.w = w * s; c.h = h * s;
  return c;
}

/** Slide a card onto the sheet from below, settling with a slight turn. */
export function popIn(c) {
  const s = c.baseScale ?? 1;
  const y = c.y;
  c.alpha = 0;
  if (motion.reduced) { c.rotation = -0.008; tween(c, { alpha: 1 }, { duration: 160 }); return; }
  // a short slide, so a quick first tap lands on the button where it will rest (tester
  // round 3: the fail card swallowed the first tap)
  c.y = y + 24;
  c.rotation = -0.03;
  c.scale.set(s);
  tween(c, { alpha: 1, y, rotation: -0.008 }, { duration: 180, ease: ease.back });
}

/**
 * A rubber stamp: a turned double box with a word in it (APPROVED / FAILED), in ink. Call
 * .land() to bring it down with weight: it drops from above, then the ink splashes.
 */
export function stamp(word, color, size) {
  const c = new Container();
  const t = text(word, size, color, { spacing: Math.round(size * 0.18) });
  const w = t.width + size * 1.1, h = size * 1.7;
  const g = new Graphics();
  g.roundRect(-w / 2, -h / 2, w, h, size * 0.12).stroke({ width: Math.max(3, size * 0.1), color });
  g.roundRect(-w / 2 + size * 0.18, -h / 2 + size * 0.18, w - size * 0.36, h - size * 0.36, size * 0.08).stroke({ width: Math.max(1.5, size * 0.04), color });
  // worn rubber: a few paper-coloured nicks across the frame
  const R = rng(word.length * 31);
  for (let i = 0; i < 7; i++) {
    const x = (R() - 0.5) * w, y = (R() < 0.5 ? -1 : 1) * h / 2;
    g.circle(x, y, size * (0.04 + R() * 0.05)).fill({ color: CARD, alpha: 0.9 });
  }
  const splash = new Graphics();
  splash.alpha = 0;
  for (let i = 0; i < 16; i++) {
    const a = R() * Math.PI * 2, d = 0.55 + R() * 0.35;
    splash.circle(Math.cos(a) * w * d * 0.62, Math.sin(a) * h * d * 0.75, size * (0.03 + R() * 0.07)).fill({ color, alpha: 0.75 });
  }
  t.alpha = 0.92;
  c.addChild(splash, g, t);
  c.rotation = -0.07;
  c.w = w * 1.02; c.h = h * 1.15;
  c.land = (delay = 120, onHit) => {
    if (motion.reduced) { splash.alpha = 1; return; }
    c.alpha = 0;
    c.scale.set(1.9);
    tween(c, { alpha: 1, 'scale.x': 1, 'scale.y': 1 }, {
      delay, duration: 170, ease: ease.in,
      onComplete: () => {
        splash.alpha = 1;
        splash.scale.set(0.7);
        tween(splash, { 'scale.x': 1, 'scale.y': 1 }, { duration: 160, ease: ease.out });
        onHit?.();
      },
    });
  };
  return c;
}

/** n stars in a row, `filled` of them earned. */
export function starsRow(n, filled, size, gap = 10) {
  const c = new Container();
  const list = [];
  for (let i = 0; i < n; i++) {
    const s = star(size, i < filled, i < filled ? PENCIL : UI_DIM);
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
  const t = text(label.toUpperCase(), font(Math.round(21 * u), 13), UI_INK, { anchor: [0, 0.5] });
  t.position.set(-w / 2, 0);
  fitWidth(t, w - h * 2.2);
  const sw = new Graphics();
  sw.position.set(w / 2 - h * 0.9, 0);
  c.addChild(t, sw);
  const draw = () => {
    const on = get();
    const tw = h * 1.6, th = h * 0.56;
    sw.clear();
    sw.roundRect(-tw / 2, -th / 2, tw, th, th / 2).fill({ color: on ? PENCIL : 0xe2d6ba }).stroke({ width: 2, color: on ? 0xb7820f : CARD_EDGE });
    const kx = on ? tw / 2 - th / 2 : -tw / 2 + th / 2;
    sw.circle(kx, 2, th / 2 - 3).fill({ color: SHADOW, alpha: 0.2 });
    sw.circle(kx, 0, th / 2 - 4).fill({ color: 0xffffff }).stroke({ width: 1.5, color: on ? 0xb7820f : UI_DIM });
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
export function rule(w, color = UI_DIM) {
  const g = new Graphics();
  g.moveTo(-w / 2, 0).lineTo(w / 2, 0).moveTo(-w / 2, -5).lineTo(-w / 2, 5).moveTo(w / 2, -5).lineTo(w / 2, 5).stroke({ width: 1.5, color, alpha: 0.7 });
  g.w = w; g.h = 10;
  return g;
}

export { killTweensOf, tween };
