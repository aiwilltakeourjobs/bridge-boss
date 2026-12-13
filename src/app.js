// The app shell on PixiJS: one canvas, three layers (scene, hud, overlay), a scene switcher,
// the main loop and resize handling.
//
//   scene    Menu | Levels | Game (the Game owns its Hud, drawn in the hud layer)
//   overlay  cards on top of anything: result, pause, hint, intro, settings
//
// The loop runs on Pixi's ticker, but all game time (sim, tweens, timers) advances through
// frame(dt), so an ad can freeze it and a test harness can step it (window.cgDebug.step).
import { Application, Container, Rectangle } from 'pixi.js';
import { layout, updateLayout } from './layout.js';
import { tick as tickTweens, clearAll as clearTweens } from './tween.js';
import { DESK_DARK } from './config.js';

export const app = {
  pixi: null,
  root: null,
  layers: null,
  scene: null,
  overlay: null,
  paused: false,
  scenes: {},
  overlayClass: null,
  time: 0,
};

export async function createApp(host) {
  const pixi = new Application();
  const r = host.getBoundingClientRect();
  await pixi.init({
    width: Math.max(1, r.width || window.innerWidth),
    height: Math.max(1, r.height || window.innerHeight),
    background: DESK_DARK,
    antialias: true,
    resolution: Math.min(2, window.devicePixelRatio || 1),
    autoDensity: true,
    preference: 'webgl',
  });
  host.appendChild(pixi.canvas);
  pixi.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  app.pixi = pixi;
  app.root = pixi.stage;
  app.layers = { scene: new Container(), hud: new Container(), overlay: new Container() };
  app.root.addChild(app.layers.scene, app.layers.hud, app.layers.overlay);
  app.root.eventMode = 'static';
  resize();

  pixi.ticker.add((t) => frame(t.deltaMS));

  let pending = 0;
  const onResize = () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      resize();
      app.scene?.relayout?.();
      app.overlay?.relayout?.();
    }, 120);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  // a hidden tab draws nothing: stop the ticker (idle scenery included), restart on return
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pixi.ticker.stop();
    else if (!app.paused) pixi.ticker.start();
  });
  window.addEventListener('keydown', (e) => {
    if (app.overlay) app.overlay.onKey?.(e);
    else app.scene?.onKey?.(e);
  });
  return app;
}

function resize() {
  const host = app.pixi.canvas.parentElement;
  const r = host.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width || window.innerWidth));
  const h = Math.max(1, Math.round(r.height || window.innerHeight));
  app.pixi.renderer.resize(w, h);
  updateLayout(w, h);
  app.root.scale.set(layout.k);
  app.root.hitArea = new Rectangle(0, 0, layout.W, layout.H);
}

/** Advance game time by ms (the ticker calls this every frame). */
export function frame(ms) {
  if (app.paused) return;
  const dt = Math.min(0.1, ms / 1000);
  app.time += dt;
  tickTweens(dt);
  app.scene?.update?.(dt);
  app.overlay?.update?.(dt);
}

/** Switch scene. The overlay (if any) closes. */
export function go(name, data = {}) {
  closeOverlay(false);
  if (app.scene) {
    app.scene.destroy();
    app.layers.scene.removeChildren().forEach((c) => c.destroy({ children: true }));
    app.layers.hud.removeChildren().forEach((c) => c.destroy({ children: true }));
  }
  clearTweens();
  const S = app.scenes[name];
  app.scene = new S(data);
  app.scene.name = name;
}

/** Open a card over the current scene. */
export function openOverlay(kind, data = {}) {
  closeOverlay(false);
  app.overlay = new app.overlayClass(kind, data);
  // the HUD fades behind a card, so its title never shows through (tester round 1)
  app.layers.hud.alpha = 0.12;
  return app.overlay;
}

export function closeOverlay(notify = true) {
  const o = app.overlay;
  if (!o) return;
  app.overlay = null;
  app.layers.hud.alpha = 1;
  o.destroy();
  app.layers.overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  if (notify) app.scene?.overlayClosed?.(o);
}

/** Pause/resume all game time (ads). */
export function setPaused(v) {
  app.paused = v;
  if (v) app.pixi.ticker.stop();
  else app.pixi.ticker.start();
}
