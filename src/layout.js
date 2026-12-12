// Responsive layout (same approach as our other games).
//
// The canvas takes the shape of the viewport: its short side is always SHORT game px and the
// long side follows the aspect ratio (clamped), so there is no letterboxing on phones, tablets
// or desktop, in either orientation. A 16:9 landscape screen gets exactly 1280x720.
//
// `k` is CSS px per game px; tap() and font() turn a CSS size into game px, so a button is
// >= 46 CSS px and text >= ~14 CSS px whatever the screen. Scenes read `layout` and re-run
// their layout on the game event 'relayout' (resize / rotation).
export const SHORT = 720;
const LONG_MIN = 960, LONG_MAX = 1560;

export const layout = {
  W: 1280, H: 720, portrait: false, k: 1, ui: 1,
  top: 70, bottom: 100,
  view: { x: 0, y: 70, w: 1280, h: 550 }, // where the world shows between the HUD bars
  touch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
};

/** Game size for a CSS viewport of w x h. */
export function sizeFor(w, h) {
  if (!(w > 0 && h > 0)) return { w: 1280, h: 720 };
  const long = (a) => Math.round(Math.min(LONG_MAX, Math.max(LONG_MIN, SHORT * a)));
  return w >= h ? { w: long(w / h), h: SHORT } : { w: SHORT, h: long(h / w) };
}

/** CSS px per game px for the scene's current display size. */
export function kOf(scene) {
  const s = scene.scale;
  return s.displaySize.width / s.width || 1;
}

/** Game px for a touch target of at least `css` CSS px (default 46), never below `base`. */
export const tap = (base, css = 46) => Math.ceil(Math.max(base, css / layout.k));
/** Game px for a font of at least `css` CSS px, never below `base`. */
export const font = (base, css = 14) => Math.ceil(Math.max(base, css / layout.k));

/** Recompute the layout for the scene's current size. */
export function updateLayout(scene) {
  const W = scene.scale.width, H = scene.scale.height;
  const k = kOf(scene);
  Object.assign(layout, { W, H, k, portrait: H > W });
  layout.ui = Math.min(1.9, Math.max(1, 46 / (56 * k)));
  if (layout.touch && Math.min(W, H) * k >= 700) layout.ui = Math.max(layout.ui, 1.2);
  const u = layout.ui;
  const B = Math.round(56 * u); // button size
  layout.btn = B;
  // top: one row (landscape) or title row + budget row (portrait)
  layout.top = layout.portrait ? Math.round(B + 60 * u + 20) : Math.round(B + 16);
  // bottom toolbar: one row of tools (landscape) or materials row + actions row (portrait)
  layout.bottom = layout.portrait ? Math.round(2 * (B + 34 * u) + 18) : Math.round(B + 34 * u + 14);
  layout.view = { x: 0, y: layout.top, w: W, h: H - layout.top - layout.bottom };
  return layout;
}
