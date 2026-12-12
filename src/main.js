// main.js: init the CrazyGames layer, then start the PixiJS app.
//
// Flow: loading (font + sounds, inside cg.loadingStart/Stop) -> first visit: Game level 1
// (one click to play) / returning: Menu -> Game / Levels.
//   cg.gameplayStart/Stop  Game (start, and when a card closes) / cards, Menu, Levels
//   midgame ad             Overlay: Next after a win, from level 4 (never after a failure)
//   rewarded ad            Overlay: the blueprint hint (free on levels 1-5)
import { Container, Graphics } from 'pixi.js';
import cg from '@cg';
import { GAME_ID, TITLE, INK, INK_DIM, CYAN } from './config.js';
import { layout } from './layout.js';
import { app, createApp, go, frame } from './app.js';
import { initSound, loadSounds, syncMusic } from './sound.js';
import { getSave } from './save.js';
import { text } from './ui.js';
import { MenuScene, sheetBackground } from './scenes/Menu.js';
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
    load.addChild(sheetBackground());
    const t = text(TITLE.toUpperCase(), 54, INK, { spacing: 7 });
    t.position.set(W / 2, H / 2 - 50);
    const bw = Math.min(420, W - 80);
    const g = new Graphics();
    g.rect(W / 2 - bw / 2, H / 2 + 10, bw, 18).stroke({ width: 2, color: INK_DIM });
    g.rect(W / 2 - bw / 2 + 4, H / 2 + 14, (bw - 8) * v, 10).fill({ color: CYAN });
    const l = text('LOADING', 18, INK_DIM, { spacing: 5 });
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
