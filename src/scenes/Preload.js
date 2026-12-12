import Phaser from 'phaser';
import cg from '@cg';
import { text } from '../ui.js';
import { buildTextures } from '../textures.js';
import { getSave } from '../save.js';
import { syncMusic } from '../sound.js';
import { TITLE } from '../config.js';

const SOUNDS = ['build1', 'build2', 'build3', 'click', 'crunch', 'erase', 'error', 'go', 'lose', 'snap_rope', 'snap_steel', 'snap_wood', 'splash', 'star', 'win'];
const ICONS = ['pause', 'audioOn', 'audioOff', 'musicOn', 'musicOff', 'return', 'next', 'home', 'menuGrid', 'locked', 'question', 'checkmark', 'zoomDefault'];

// Preload: every asset (under 1 MB) with a progress bar, inside cg.loadingStart/Stop.
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    cg.loadingStart();
    const { width, height } = this.scale;
    text(this, width / 2, height / 2 - 60, TITLE, 44, '#ffffff', { fontStyle: '700' });
    this.add.rectangle(width / 2, height / 2 + 10, 408, 28).setStrokeStyle(3, 0xffffff, 0.6);
    const bar = this.add.rectangle(width / 2 - 200, height / 2 + 10, 400, 20, 0xffd23f).setOrigin(0, 0.5);
    bar.scaleX = 0;
    this.load.on('progress', (v) => (bar.scaleX = v));
    this.load.on('loaderror', (file) => console.error('Failed to load', file.key, file.src));

    this.load.setPath('assets/');
    for (const c of ['blue', 'green', 'yellow', 'grey']) this.load.image(`btn_${c}`, `ui/btn_${c}.png`);
    for (const c of ['blue', 'yellow', 'grey']) this.load.image(`round_${c}`, `ui/round_${c}.png`);
    for (const k of ICONS) this.load.image(`i_${k}`, `icons/${k}.png`);
    for (const k of SOUNDS) this.load.audio(k, [`audio/${k}.ogg`, `audio/${k}.m4a`]);
    this.load.audio('music', ['music/workshop.m4a', 'music/workshop.mp3']);
  }

  create() {
    buildTextures(this);
    cg.loadingStop();
    syncMusic();
    const first = this.registry.get('firstScene'); // dev-only capture modes
    if (first) return this.scene.start(first);
    const s = getSave();
    // New players land straight in level 1 (1 click to play); returning players see the menu.
    if (!s.best.some((b) => b > 0) && !Object.keys(s.bridges).length) this.scene.start('Game', { level: 1 });
    else this.scene.start('Menu');
  }
}
