// main.js: init the CrazyGames layer, then start Phaser.
//
// Scenes: Boot -> Preload -> (first visit) Game level 1   (returning) Menu -> Game / Levels
// Game is the world (camera, build + test). Hud runs on top of it (meter, toolbar) and Overlay
// on top of that (results, pause, hint, intro cards).
//   cg.loadingStart/Stop   Preload
//   cg.gameplayStart/Stop  Game (create, and when an Overlay closes) / Overlay, Menu, Levels
//   midgame ad             Overlay: Next after a win, from level 4 (never after a failure)
//   rewarded ad            Overlay: the blueprint hint (free on levels 1-5)
import Phaser from 'phaser';
import cg from '@cg';
import { GAME_ID } from './config.js';
import { sizeFor } from './layout.js';
import { initSound } from './sound.js';
import { getSave } from './save.js';
import { BootScene } from './scenes/Boot.js';
import { PreloadScene } from './scenes/Preload.js';
import { MenuScene } from './scenes/Menu.js';
import { LevelsScene } from './scenes/Levels.js';
import { GameScene } from './scenes/Game.js';
import { HudScene } from './scenes/Hud.js';
import { OverlayScene } from './scenes/Overlay.js';
import './style.css';

async function boot() {
  await cg.init({ gameId: GAME_ID }); // never throws; falls back when the SDK is unavailable
  getSave(); // read the save once, after the SDK's Data module is ready

  const host = document.getElementById('game');
  const viewport = () => {
    const r = host.getBoundingClientRect();
    return sizeFor(r.width || window.innerWidth, r.height || window.innerHeight);
  };
  const start = viewport();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#1b4f8a',
    banner: false,
    disableContextMenu: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: start.w, height: start.h },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 3, keyboard: { capture: [32] } },
    scene: [BootScene, PreloadScene, MenuScene, LevelsScene, GameScene, HudScene, OverlayScene],
  });
  initSound(game);

  // Resize / rotation: give the canvas the viewport's new shape, then let every running scene
  // lay itself out again ('relayout'). The bridge and the camera's zoom are kept.
  let pending = 0;
  const onResize = () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      const next = viewport();
      const s = game.scale;
      s.getParentBounds();
      if (Math.abs(next.w - s.width) > 2 || Math.abs(next.h - s.height) > 2) s.setGameSize(next.w, next.h);
      else s.refresh();
      game.events.emit('relayout');
    }, 120);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  if (cg.env !== 'crazygames') window.cgDebug = { cg, game };
  cg.hasAdblock().then((blocked) => blocked && console.info('Adblock detected; the game keeps working without ads.'));
}

boot();
