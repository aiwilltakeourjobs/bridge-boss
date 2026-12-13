// Line-art icons drawn in code, like pen strokes on a drawing: no image files.
// icon(name, size, color) returns a Graphics centred on (0, 0) inside a size x size box.
import { Graphics } from 'pixi.js';
import { INK, UI_INK } from './config.js';

const P = (s, pts) => pts.flatMap(([x, y]) => [x * s, y * s]);

export function icon(name, size, color = INK) {
  const g = new Graphics();
  const s = size / 2; // unit = half the box
  const w = Math.max(2, size * 0.1);
  const line = { width: w, color, cap: 'round', join: 'round' };
  const fill = { color };
  switch (name) {
    case 'pause':
      g.rect(-0.5 * s, -0.6 * s, 0.32 * s, 1.2 * s).fill(fill);
      g.rect(0.18 * s, -0.6 * s, 0.32 * s, 1.2 * s).fill(fill);
      break;
    case 'go':
      g.poly(P(s, [[-0.45, -0.65], [0.65, 0], [-0.45, 0.65]]), true).fill(fill);
      break;
    case 'fast':
      g.poly(P(s, [[-0.75, -0.55], [0.05, 0], [-0.75, 0.55]]), true).fill(fill);
      g.poly(P(s, [[-0.05, -0.55], [0.75, 0], [-0.05, 0.55]]), true).fill(fill);
      break;
    case 'stop':
      g.rect(-0.5 * s, -0.5 * s, s, s).fill(fill);
      break;
    case 'edit': // a pencil
      g.poly(P(s, [[-0.7, 0.7], [-0.55, 0.25], [0.35, -0.65], [0.65, -0.35], [-0.25, 0.55]]), true).stroke(line);
      g.moveTo(0.2 * s, -0.5 * s).lineTo(0.5 * s, -0.2 * s).stroke(line);
      break;
    case 'undo':
    case 'redo': {
      const f = name === 'redo' ? -1 : 1;
      g.moveTo(-0.55 * s * f, -0.15 * s).lineTo(0.25 * s * f, -0.15 * s)
        .arc(0.25 * s * f, 0.2 * s, 0.35 * s, -Math.PI / 2, Math.PI / 2, f < 0)
        .lineTo(-0.2 * s * f, 0.55 * s).stroke(line);
      g.poly(P(s, [[-0.75 * f, -0.15], [-0.35 * f, -0.5], [-0.35 * f, 0.2]]), true).fill(fill);
      break;
    }
    case 'hint': // a rolled drawing with a truss on it
      g.rect(-0.75 * s, -0.55 * s, 1.5 * s, 1.1 * s).stroke(line);
      g.moveTo(-0.5 * s, 0.3 * s).lineTo(0.5 * s, 0.3 * s).moveTo(-0.5 * s, 0.3 * s).lineTo(0, -0.3 * s)
        .lineTo(0.5 * s, 0.3 * s).moveTo(0, -0.3 * s).lineTo(0, 0.3 * s).stroke({ ...line, width: w * 0.75 });
      break;
    case 'erase': {
      const a = -0.75, c = Math.cos(a), si = Math.sin(a);
      const rot = (pts) => pts.map(([x, y]) => [x * c - y * si, x * si + y * c - 0.1]);
      g.poly(P(s, rot([[-0.7, -0.3], [0.7, -0.3], [0.7, 0.3], [-0.7, 0.3]])), true).stroke(line);
      g.poly(P(s, rot([[-0.7, -0.3], [-0.1, -0.3], [-0.1, 0.3], [-0.7, 0.3]])), true).fill(fill);
      g.moveTo(-0.2 * s, 0.75 * s).lineTo(0.75 * s, 0.75 * s).stroke(line);
      break;
    }
    case 'trash':
      g.moveTo(-0.65 * s, -0.5 * s).lineTo(0.65 * s, -0.5 * s).stroke(line);
      g.moveTo(-0.2 * s, -0.5 * s).lineTo(-0.2 * s, -0.7 * s).lineTo(0.2 * s, -0.7 * s).lineTo(0.2 * s, -0.5 * s).stroke(line);
      g.poly(P(s, [[-0.5, -0.5], [-0.4, 0.7], [0.4, 0.7], [0.5, -0.5]]), false).stroke(line);
      g.moveTo(0, -0.25 * s).lineTo(0, 0.45 * s).stroke({ ...line, width: w * 0.7 });
      break;
    case 'home':
      g.poly(P(s, [[-0.7, -0.05], [0, -0.7], [0.7, -0.05]]), false).stroke(line);
      g.poly(P(s, [[-0.5, -0.2], [-0.5, 0.65], [0.5, 0.65], [0.5, -0.2]]), false).stroke(line);
      g.rect(-0.15 * s, 0.2 * s, 0.3 * s, 0.45 * s).fill(fill);
      break;
    case 'grid':
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.rect((-0.7 + i * 0.5) * s, (-0.7 + j * 0.5) * s, 0.36 * s, 0.36 * s).fill(fill);
      break;
    case 'next':
      g.poly(P(s, [[-0.6, -0.6], [0.3, 0], [-0.6, 0.6]]), true).fill(fill);
      g.rect(0.35 * s, -0.6 * s, 0.25 * s, 1.2 * s).fill(fill);
      break;
    case 'replay':
      g.arc(0, 0.05 * s, 0.6 * s, -2.4, 2.0).stroke(line);
      g.poly(P(s, [[-0.85, -0.65], [-0.2, -0.65], [-0.55, -0.1]]), true).fill(fill);
      break;
    case 'question':
      g.arc(0, -0.25 * s, 0.38 * s, Math.PI, Math.PI * 2.35).stroke(line);
      g.moveTo(0.1 * s, 0.1 * s).lineTo(0, 0.3 * s).stroke(line);
      g.circle(0, 0.65 * s, w * 0.7).fill(fill);
      break;
    case 'gear': {
      // eight teeth round a ring, a hole in the middle
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
        const r = i % 2 ? 0.52 : 0.78;
        pts.push([Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r], [Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r]);
      }
      g.poly(P(s, pts), true).fill(fill);
      g.circle(0, 0, 0.24 * s).cut();
      break;
    }
    case 'lock':
      g.rect(-0.55 * s, -0.1 * s, 1.1 * s, 0.85 * s).stroke(line);
      g.arc(0, -0.15 * s, 0.35 * s, Math.PI, Math.PI * 2).stroke(line);
      g.circle(0, 0.3 * s, w * 0.8).fill(fill);
      break;
    case 'balloon':
      g.ellipse(0, -0.25 * s, 0.48 * s, 0.58 * s).stroke(line);
      g.moveTo(0, 0.33 * s).bezierCurveTo(-0.2 * s, 0.5 * s, 0.2 * s, 0.6 * s, 0, 0.8 * s).stroke({ ...line, width: w * 0.6 });
      break;
    case 'spkOn':
    case 'spkOff':
      g.poly(P(s, [[-0.75, -0.25], [-0.4, -0.25], [0, -0.6], [0, 0.6], [-0.4, 0.25], [-0.75, 0.25]]), true).fill(fill);
      if (name === 'spkOn') {
        g.arc(0.05 * s, 0, 0.35 * s, -0.8, 0.8).stroke(line);
        g.arc(0.05 * s, 0, 0.65 * s, -0.85, 0.85).stroke(line);
      } else {
        g.moveTo(0.25 * s, -0.3 * s).lineTo(0.75 * s, 0.3 * s).moveTo(0.75 * s, -0.3 * s).lineTo(0.25 * s, 0.3 * s).stroke(line);
      }
      break;
    case 'check':
      g.poly(P(s, [[-0.6, 0], [-0.15, 0.45], [0.65, -0.45]]), false).stroke({ ...line, width: w * 1.3 });
      break;
    case 'close':
      g.moveTo(-0.5 * s, -0.5 * s).lineTo(0.5 * s, 0.5 * s).moveTo(0.5 * s, -0.5 * s).lineTo(-0.5 * s, 0.5 * s).stroke(line);
      break;
    default:
      g.circle(0, 0, 0.5 * s).stroke(line);
  }
  return g;
}

/** A five-point star: filled (earned) or outlined (not yet). */
export function star(size, filled, color) {
  const g = new Graphics();
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = (i % 2 ? 0.42 : 1) * size / 2;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.poly(pts, true);
  if (filled) g.fill({ color }).stroke({ width: Math.max(1.5, size * 0.06), color: UI_INK, join: 'round', alpha: 0.85 });
  else g.stroke({ width: Math.max(1.5, size * 0.07), color, join: 'round', alpha: 0.8 });
  return g;
}
