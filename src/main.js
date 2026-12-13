// main.js: init the CrazyGames layer, then start the PixiJS app.
//
// Flow: loading (font + sounds, inside cg.loadingStart/Stop) -> first visit: Game level 1
// (one click to play) / returning: Menu -> Game / Levels.
//   cg.gameplayStart/Stop  Game (start, and when a card closes) / cards, Menu, Levels
//   midgame ad             Overlay: Next after a win, from level 4 (never after a failure)
//   rewarded ad            Overlay: the blueprint hint (free on levels 1-5)
import { Container, Graphics } from 'pixi.js';
import cg from '@cg';
import { GAME_ID, TITLE_LINES, UI_INK, PENCIL, REDPEN } from './config.js';
import { layout } from './layout.js';
import { app, createApp, go, frame } from './app.js';
import { initSound, loadSounds, syncMusic } from './sound.js';
import { getSave } from './save.js';
import { text } from './ui.js';
import { MenuScene, deskBackground } from './scenes/Menu.js';
import { LevelsScene } from './scenes/Levels.js';
import { GameScene } from './scenes/Game.js';
import { Overlay } from './scenes/Overlay.js';
import './style.css';

async function boot() {
  await cg.init({ gameId: GAME_ID }); // never throws; falls back when the SDK is unavailable
  cg.loadingStart();
  getSave(); // read the save once, after the SDK's Data module is ready
  initSound();

  // the bundled font, so the first text uses it
  if (document.fonts?.load) {
    await Promise.race([document.fonts.load('24px Drafting'), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  }
  await createApp(document.getElementById('game'));
  document.getElementById('boot-msg')?.remove();
  app.scenes = { Menu: MenuScene, Levels: LevelsScene, Game: GameScene };
  app.overlayClass = Overlay;

  // loading screen: a ruler that fills while the sounds decode
  const load = new Container();
  app.layers.scene.addChild(load);
  const drawLoad = (v) => {
    for (const c of load.removeChildren()) c.destroy();
    const { W, H } = layout;
    load.addChild(deskBackground());
    const t = new Container();
    TITLE_LINES.forEach((s, i) => {
      const line = text(s.toUpperCase(), 46, i ? REDPEN : UI_INK, { spacing: 6 });
      line.scale.set(Math.min(1, (W - 60) / line.width));
      line.y = (i - 0.5) * 52;
      t.addChild(line);
    });
    t.position.set(W / 2, H / 2 - 70);
    const bw = Math.min(420, W - 80);
    // a wooden ruler that fills pencil yellow
    const g = new Graphics();
    g.roundRect(W / 2 - bw / 2 - 6, H / 2 + 6, bw + 12, 26, 3).fill({ color: 0xf2dc96 }).stroke({ width: 1.5, color: 0xc7a55e });
    g.rect(W / 2 - bw / 2, H / 2 + 10, bw * v, 18).fill({ color: PENCIL });
    for (let i = 0; i <= 20; i++) g.moveTo(W / 2 - bw / 2 + (bw * i) / 20, H / 2 + 6).lineTo(W / 2 - bw / 2 + (bw * i) / 20, H / 2 + 6 + (i % 10 ? (i % 2 ? 6 : 10) : 16));
    g.stroke({ width: 1.2, color: UI_INK, alpha: 0.75 });
    const l = text('LOADING', 18, UI_INK, { spacing: 5 });
    l.position.set(W / 2, H / 2 + 56);
    load.addChild(t, g, l);
  };
  drawLoad(0);
  await loadSounds(drawLoad);
  load.destroy({ children: true });
  cg.loadingStop();
  syncMusic();

  const s = getSave();
  // New players land straight in level 1 (1 click to play); returning players see the menu.
  if (!s.best.some((b) => b > 0) && !Object.keys(s.bridges).length) go('Game', { level: 1 });
  else go('Menu');

  if (cg.env !== 'crazygames') {
    window.cgDebug = {
      cg,
      app,
      save: getSave,
      // step n frames of 1/60 s and render (the hidden preview pane throttles rAF)
      step(n = 1) {
        for (let i = 0; i < n; i++) frame(1000 / 60);
        app.pixi.renderer.render(app.pixi.stage);
        return app.scene?.name;
      },
      go,
    };
  }
  cg.hasAdblock().then((blocked) => blocked && console.info('Adblock detected; the game keeps working without ads.'));
}

boot();
