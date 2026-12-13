// Level builder: turns a compact description into the full level object the sim and the
// game use. Coordinates are metres on the 1 m grid, y up. The left cliff edge is usually x=0.
//
//   gap        width of the gap (right cliff edge at x = gap), or give L / R yourself
//   left/right bank heights (default 0)
//   L, R       custom bank top lines: L from the far left to the cliff edge, R from the cliff
//              edge to the far right
//   rocks      solid polygons in the gap (vehicles can hit them)
//   anchors    extra anchor joints (the two cliff edges are always anchors unless noEdge)
//   water      water level (default 5 m under the lower bank)
//   vehicles   e.g. ['car', 'car', 'truck'] (they drive in that order)
//   materials  the toolbar for this level
//   budget     the cap; stars: [3-star mark, 2-star mark]
//   ref        reference solution (checked by npm test: it passes and costs <= the 3-star mark)
import { memberCost, BALLOON } from '../sim/materials.js';

/** Cost of a bridge given as text (same rule as the game's meter). */
export function bridgeCost(text) {
  let c = 0;
  for (const part of String(text || '').split(';')) {
    const t = part.trim().split(/\s+/);
    if (!t[0]) continue;
    if (t[0] === 'balloon') { c += BALLOON.cost; continue; }
    const [x1, y1] = t[1].split(',').map(Number), [x2, y2] = t[2].split(',').map(Number);
    c += memberCost(t[0], Math.hypot(x2 - x1, y2 - y1));
  }
  return c;
}

const up = (v, step) => Math.ceil(v / step) * step;

export function defineLevel(n, o) {
  const yl = o.left ?? 0, yr = o.right ?? 0;
  const gap = o.gap ?? 8;
  const water = o.water ?? Math.min(yl, yr) - 5;
  const floor = water - 6;
  const Ltop = o.L ?? [[-16, yl], [0, yl]];
  const Rtop = o.R ?? [[gap, yr], [gap + 16, yr]];
  const lEdge = Ltop[Ltop.length - 1], rEdge = Rtop[0];
  const terrain = {
    left: [...Ltop, [lEdge[0], floor]],
    right: [[rEdge[0], floor], ...Rtop],
    rocks: o.rocks || [],
  };
  const anchors = [];
  const addA = (p) => { if (!anchors.some((a) => a[0] === p[0] && a[1] === p[1])) anchors.push([p[0], p[1]]); };
  if (!o.noEdge) { addA(lEdge); addA(rEdge); }
  for (const a of o.anchors || []) addA(a);
  const ax = anchors.map((a) => a[0]), ay = anchors.map((a) => a[1]);
  const area = {
    x0: Math.min(lEdge[0], ...ax) - (o.padX ?? 1),
    x1: Math.max(rEdge[0], ...ax) + (o.padX ?? 1),
    y0: water + 0,
    y1: Math.max(yl, yr, ...ay) + (o.headroom ?? 3),
    ...(o.area || {}),
  };
  return {
    n,
    name: o.name,
    place: o.place,
    tip: o.tip || '',
    terrain,
    water,
    anchors,
    area,
    start: lEdge[0] - 3.2,
    finish: rEdge[0] + 1.5, // a vehicle is across once it is 1.5 m past the far edge (the report pops then)
    vehicles: o.vehicles || ['car'],
    materials: o.materials || ['road'],
    // 3 stars: the reference bridge's cost rounded up to $50; 2 stars and the budget above it.
    // `slack` (default by place) sets how far the budget sits above the 3-star mark.
    ...(() => {
      // world 1 rounds the 3-star mark up to $50 (generous); from world 2 on, to $10, so 3
      // stars means a lean bridge (tester round 3: 3 stars on 9 of 15 levels first try)
      const three = o.three ?? up(bridgeCost(o.ref), (o.place ?? 0) >= 1 ? 10 : 50);
      const slack = o.slack ?? [1.7, 1.55, 1.45, 1.4, 1.3][o.place ?? 0];
      // the budget (1 star) stays forgiving: it comes from the $50-rounded mark everywhere
      const budget = o.budget ?? up(up(bridgeCost(o.ref), 50) * slack, 100);
      const two = o.two ?? up((three + budget) / 2, 50);
      return { budget, stars: [three, Math.min(two, budget)], refCost: bridgeCost(o.ref) };
    })(),
    ref: o.ref || '',
    design: o.design || '', // the hand-made bridge the 3-star reference was pruned from
    hint: o.hint || o.ref || '',
    intro: o.intro || null,
  };
}

/** Helpers for writing reference bridges. */
export const deck = (x0, x1, y = 0, step = 2, m = 'road') => {
  const p = [];
  for (let x = x0; x < x1; x += step) p.push(`${m} ${x},${y} ${Math.min(x + step, x1)},${y}`);
  return p;
};
