// Small textures drawn in code at start-up: icons the Kenney set lacks, stars, material swatches.
import { MATERIALS } from './sim/materials.js';

function bake(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

function roundLine(g, x1, y1, x2, y2, w, color, alpha = 1) {
  g.lineStyle(w, color, alpha);
  g.lineBetween(x1, y1, x2, y2);
  g.fillStyle(color, alpha);
  g.fillCircle(x1, y1, w / 2);
  g.fillCircle(x2, y2, w / 2);
}

export function buildTextures(scene) {
  const I = 128;
  const speaker = (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(18, 46, 26, 36, 5);
    g.fillPoints([{ x: 40, y: 48 }, { x: 70, y: 22 }, { x: 70, y: 106 }, { x: 40, y: 80 }], true);
  };
  bake(scene, 'i_spkOn', I, I, (g) => {
    speaker(g);
    g.lineStyle(9, 0xffffff, 1);
    g.beginPath(); g.arc(70, 64, 22, -0.8, 0.8); g.strokePath();
    g.beginPath(); g.arc(70, 64, 40, -0.85, 0.85); g.strokePath();
  });
  bake(scene, 'i_spkOff', I, I, (g) => {
    speaker(g);
    roundLine(g, 84, 46, 112, 82, 10, 0xffffff);
    roundLine(g, 112, 46, 84, 82, 10, 0xffffff);
  });
  // eraser: a tilted block with a band
  bake(scene, 'i_erase', I, I, (g) => {
    const rot = (pts) => pts.map(([x, y]) => {
      const a = -0.7, c = Math.cos(a), s = Math.sin(a);
      return { x: 64 + x * c - y * s, y: 64 + x * s + y * c };
    });
    g.fillStyle(0xffffff, 1);
    g.fillPoints(rot([[-46, -20], [46, -20], [46, 20], [-46, 20]]), true);
    g.fillStyle(0x000000, 1);
    g.fillPoints(rot([[-8, -20], [0, -20], [0, 20], [-8, 20]]), true);
    roundLine(g, 18, 112, 110, 112, 8, 0xffffff);
  });
  // go: a fat play triangle
  bake(scene, 'i_go', I, I, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillPoints([{ x: 34, y: 20 }, { x: 108, y: 64 }, { x: 34, y: 108 }], true);
  });
  bake(scene, 'i_stop', I, I, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(28, 28, 72, 72, 10);
  });
  // replay: a circular arrow
  bake(scene, 'i_replay', I, I, (g) => {
    g.lineStyle(14, 0xffffff, 1);
    g.beginPath(); g.arc(64, 66, 38, -2.6, 1.9); g.strokePath();
    g.fillStyle(0xffffff, 1);
    g.fillPoints([{ x: 14, y: 30 }, { x: 52, y: 26 }, { x: 30, y: 62 }], true);
  });
  // hint: a rolled blueprint with a pencil line
  bake(scene, 'i_hint', I, I, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(16, 26, 96, 76, 10);
    g.fillStyle(0x000000, 1);
    g.fillRect(26, 36, 76, 56);
    g.lineStyle(7, 0xffffff, 1);
    g.lineBetween(30, 82, 98, 82);
    g.lineBetween(30, 82, 64, 46);
    g.lineBetween(64, 46, 98, 82);
    g.lineBetween(64, 46, 64, 82);
  });
  bake(scene, 'i_trash', I, I, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(22, 24, 84, 14, 4);
    g.fillRoundedRect(50, 12, 28, 14, 4);
    g.fillPoints([{ x: 30, y: 44 }, { x: 98, y: 44 }, { x: 90, y: 116 }, { x: 38, y: 116 }], true);
  });
  bake(scene, 'i_balloon', I, I, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(64, 50, 66, 78);
    g.fillPoints([{ x: 56, y: 88 }, { x: 72, y: 88 }, { x: 64, y: 98 }], true);
    g.lineStyle(5, 0xffffff, 1);
    g.lineBetween(64, 98, 60, 124);
  });
  const star = (g, fill, stroke) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 24 : 54, a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push({ x: 64 + r * Math.cos(a), y: 68 + r * Math.sin(a) });
    }
    g.fillStyle(fill, 1); g.fillPoints(pts, true);
    if (stroke != null) { g.lineStyle(6, stroke, 1); g.strokePoints(pts, true); }
  };
  bake(scene, 'star', I, I, (g) => star(g, 0xffc83d, 0xe0a000));
  bake(scene, 'star_empty', I, I, (g) => star(g, 0xe6dfcf, 0xcfc5ae));
  bake(scene, 'star_dark', I, I, (g) => star(g, 0x0f2f55, 0x6f97c4));
  bake(scene, 'lockbadge', 64, 64, (g) => {
    g.fillStyle(0x2d3142, 1); g.fillCircle(32, 32, 30);
    g.lineStyle(5, 0xffffff, 1);
    g.beginPath(); g.arc(32, 28, 9, Math.PI, 0); g.strokePath();
    g.lineBetween(23, 28, 23, 32); g.lineBetween(41, 28, 41, 32);
    g.fillStyle(0xffffff, 1); g.fillRoundedRect(19, 30, 26, 18, 4);
    g.fillStyle(0x2d3142, 1); g.fillCircle(32, 38, 3);
  });
  // material swatches: what the member looks like in daylight
  for (const key of Object.keys(MATERIALS)) {
    const M = MATERIALS[key];
    bake(scene, `mat_${key}`, I, 64, (g) => {
      if (M.rope) {
        g.lineStyle(10, M.dark, 1); g.lineBetween(10, 44, 118, 20);
        g.lineStyle(6, M.color, 1); g.lineBetween(10, 44, 118, 20);
      } else if (M.spring) {
        g.lineStyle(8, M.color, 1);
        g.beginPath(); g.moveTo(8, 32);
        for (let i = 1; i < 9; i++) g.lineTo(8 + i * 13.5, i % 2 ? 14 : 50);
        g.lineTo(120, 32); g.strokePath();
      } else {
        const h = M.road ? 26 : 18;
        g.fillStyle(M.dark, 1); g.fillRoundedRect(4, 32 - h / 2 - 3, 120, h + 6, 6);
        g.fillStyle(M.color, 1); g.fillRoundedRect(7, 32 - h / 2, 114, h, 4);
        if (M.road) { g.fillStyle(0xffffff, 0.3); g.fillRect(9, 32 - h / 2 + 2, 110, 6); }
      }
      g.fillStyle(0x4a4f5c, 1); g.fillCircle(10, 32, 8); g.fillCircle(118, 32, 8);
    });
  }
}
