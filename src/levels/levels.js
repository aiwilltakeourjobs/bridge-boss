// The levels. Budgets and star marks come from each reference bridge (define.js): 3 stars at
// the reference cost rounded up to $50. `npm test` checks every reference passes with nothing
// breaking; `node tools/levels.mjs` prints the table.
import { defineLevel as L } from './define.js';
import { REFS } from './refs.js';

export const PLACES = ['Creek', 'Canyon', 'River', 'Badlands', 'Summit'];

// ---------------------------------------------------------------- helpers for reference bridges
const J = (...parts) => parts.flat().filter(Boolean).join('; ');
/** A polyline of members: line('road', [0,0], [2,0], [4,0]) */
const line = (m, ...pts) => pts.slice(1).map((p, i) => `${m} ${pts[i][0]},${pts[i][1]} ${p[0]},${p[1]}`);
/** Members from one point to many: fan('rope', [-1,3], [2,0], [4,0]) */
const fan = (m, a, ...pts) => pts.map((p) => `${m} ${a[0]},${a[1]} ${p[0]},${p[1]}`);
/** A straight deck from x0 to x1 at height y in 2 m planks. */
const deck = (x0, x1, y = 0, m = 'road') => {
  const pts = [];
  for (let x = x0; x < x1; x += 2) pts.push([x, y]);
  pts.push([x1, y]);
  return line(m, ...pts);
};
/** Warren truss on a deck from x0 to x1 (2 m panels): apexes h above (h < 0: below). */
const warren = (x0, x1, y, m = 'beam', h = 1, chord = true) => {
  const out = [];
  for (let x = x0; x < x1; x += 2) {
    out.push(`${m} ${x},${y} ${x + 1},${y + h}`, `${m} ${x + 1},${y + h} ${x + 2},${y}`);
    if (chord && x + 3 < x1) out.push(`${m} ${x + 1},${y + h} ${x + 3},${y + h}`);
  }
  return out;
};

/** A truss on any deck: apex i sits over deck segment i (triangles D_i A_i D_i+1, plus a top chord). */
const truss = (m, deckPts, apexPts, chord = true) => {
  const out = [];
  apexPts.forEach((a, i) => {
    out.push(...fan(m, a, deckPts[i], deckPts[i + 1]));
    if (chord && apexPts[i + 1]) out.push(...line(m, a, apexPts[i + 1]));
  });
  return out;
};

/** An under-truss for a drop zone: apexes below the deck, springs on the diagonals in the
 * first two panels (where vehicles land), `m` elsewhere. ends: [x0, x1] of the deck it carries. */
const drop = (apexes, [x0, x1], m = 'beam', chord = m) => {
  const out = [];
  apexes.forEach(([ax, ay], i) => {
    const left = ax - 1, right = ax + 1;
    if (left >= x0) out.push(`${m} ${left},0 ${ax},${ay}`);
    if (right <= x1) out.push(`${i < 2 ? 'spring' : m} ${ax},${ay} ${right},0`);
    if (apexes[i + 1]) out.push(`${chord} ${ax},${ay} ${apexes[i + 1][0]},${apexes[i + 1][1]}`);
  });
  return out;
};

const rock = (x, top, w = 1.2) => [[x - w, top - 30], [x + w, top - 30], [x + w * 0.6, top - 0.4], [x, top], [x - w * 0.6, top - 0.4]];

const RAW = [
  // ================================================================ Creek
  {
    name: 'First Plank', place: 0, gap: 4, rocks: [rock(2, 0, 0.8)], anchors: [[2, 0]],
    materials: ['road'], tip: 'Drag from a red joint to build a plank.',
    ref: J(deck(0, 4)),
  },
  {
    name: 'Hang On', place: 0, gap: 6, anchors: [[-1, 3], [7, 3]], materials: ['road', 'rope'],
    tip: 'Planks sag on their own. Tie every deck joint up to a tower with Rope.',
    intro: { key: 'rope', title: 'New: Rope', text: 'Cheap and long. It holds things up but goes slack if pushed. Tie your deck to something high.' },
    ref: J(deck(0, 6), fan('rope', [-1, 3], [2, 0]), fan('rope', [7, 3], [4, 0])),
  },
  {
    name: 'Tall Tower', place: 0, gap: 10, anchors: [[-1, 3], [5, 4], [11, 3]], materials: ['road', 'rope'],
    ref: J(deck(0, 10), fan('rope', [-1, 3], [2, 0]), fan('rope', [5, 4], [4, 0], [6, 0]), fan('rope', [11, 3], [8, 0])),
  },
  {
    name: 'Triangles', place: 0, gap: 6, materials: ['road', 'beam'],
    tip: 'No towers here. Triangles of Beams don’t bend.',
    intro: { key: 'beam', title: 'New: Beam', text: 'A wooden support. Cars pass through beams: they only drive on planks (the striped road). Put beams in triangles to hold the planks up.' },
    ref: J(deck(0, 6), warren(0, 6, 0, 'beam', 1)),
  },
  {
    name: 'Stepping Stone', place: 0, gap: 8, rocks: [rock(4, -2, 0.8)], anchors: [[4, -2]], materials: ['road', 'beam'],
    tip: 'A rock in the river: prop the road up from it.',
    ref: J(deck(0, 8), warren(0, 8, 0, 'beam', 1), fan('beam', [4, -2], [3, -1], [5, -1], [4, 0]), fan('beam', [3, -1], [2, 0], [4, 0]), fan('beam', [5, -1], [4, 0], [6, 0])),
  },
  {
    // tester round 3: a non-gamer walled here (10 m). Now 8 m, and the tip names the trick
    name: 'Underneath', place: 0, gap: 8, anchors: [[0, -1], [8, -1]], materials: ['road', 'beam'],
    tip: 'Supports can go under the road too: prop it up from the low red joints.',
    ref: J(deck(0, 8), fan('beam', [0, -1], [2, 0], [1, -1]), fan('beam', [8, -1], [6, 0], [7, -1]), line('beam', [2, 0], [3, -1], [4, 0], [5, -1], [6, 0]), line('beam', [1, -1], [3, -1], [5, -1], [7, -1]), fan('beam', [1, -1], [2, 0]), fan('beam', [7, -1], [6, 0])),
  },
  {
    name: 'Choose Wisely', place: 0, gap: 10, anchors: [[-1, 4], [11, 4]], materials: ['road', 'rope', 'beam'],
    ref: J(deck(0, 10), fan('rope', [-1, 4], [2, 0], [4, 0]), fan('rope', [11, 4], [6, 0], [8, 0])),
  },
  {
    name: 'Convoy', place: 0, gap: 12, anchors: [[-1, 4], [12, -2]], vehicles: ['car', 'car'],
    materials: ['road', 'rope', 'beam'],
    tip: 'A tower on one side, a low ledge on the other. Use both.',
    ref: J(deck(0, 12), fan('rope', [-1, 4], [2, 0], [4, 0]), warren(0, 12, 0, 'beam', 1), fan('beam', [12, -2], [11, -1], [10, -1]), fan('beam', [11, -1], [10, 0], [12, 0]), fan('beam', [10, -1], [8, 0], [10, 0]), line('beam', [10, -1], [8, -1], [6, 0]), fan('beam', [8, -1], [8, 0])),
  },

  // ================================================================ Canyon
  {
    name: 'Downhill', place: 1, left: 2, right: -2, gap: 8, rocks: [rock(4, -2, 0.8)], anchors: [[4, -2]], materials: ['road', 'beam'],
    tip: 'The banks are at different heights: build a sloping road. The rock can help.',
    ref: J(line('road', [0, 2], [2, 1], [4, 0], [6, -1], [8, -2]), truss('beam', [[0, 2], [2, 1], [4, 0], [6, -1], [8, -2]], [[1, 3], [3, 2], [5, 1], [7, 0]]), fan('beam', [4, -2], [4, 0], [3, -1], [5, -1]), fan('beam', [3, -1], [2, 1], [4, 0]), fan('beam', [5, -1], [6, -1], [4, 0])),
  },
  {
    name: 'Uphill', place: 1, left: -1, right: 1, gap: 8, anchors: [[-1, 2], [9, 4]], materials: ['road', 'rope', 'beam'],
    tip: 'Towers on both banks: ropes are cheaper than trusses.',
    ref: J(line('road', [0, -1], [2, 0], [4, 0], [6, 1], [8, 1]), truss('beam', [[0, -1], [2, 0], [4, 0], [6, 1], [8, 1]], [[1, 1], [3, 1], [5, 2], [7, 2]]), fan('rope', [-1, 2], [2, 0], [4, 0]), fan('rope', [9, 4], [4, 0], [6, 1])),
  },
  {
    name: 'Steel', place: 1, gap: 12, vehicles: ['van'], materials: ['road', 'beam', 'steel'], area: { y0: 0, y1: 1 },
    tip: 'Only 1 m of room above the road. Beams are too weak this flat; steel isn\u2019t.',
    intro: { key: 'steel', title: 'New: Steel', text: 'Four times as strong as a beam and reaches further. Heavier and pricier, so use it where it counts. Here comes a van, heavier than a car.' },
    ref: J(deck(0, 12), warren(0, 12, 0, 'steel', 1)),
  },
  {
    // round 3: an arch, not another under-deck truss: the anchors sit deep in the canyon walls
    name: 'Deep Canyon', place: 1, gap: 10, water: -9, anchors: [[0, -4], [10, -4]], vehicles: ['van'], materials: ['road', 'beam', 'steel'],
    tip: 'Anchors deep in the walls: an arch underneath pushes the road up.',
    ref: J(deck(0, 10), line('beam', [0, -4], [1, -2], [3, -1], [5, -1], [7, -1], [9, -2], [10, -4]), fan('beam', [1, -2], [0, 0], [2, 0]), fan('beam', [3, -1], [2, 0], [4, 0]), fan('beam', [5, -1], [4, 0], [6, 0]), fan('beam', [7, -1], [6, 0], [8, 0]), fan('beam', [9, -2], [8, 0], [10, 0])),
  },
  {
    name: 'Pillar', place: 1, gap: 14, rocks: [rock(7, -2, 1)], anchors: [[7, -2]], vehicles: ['van', 'van'], area: { y1: 1 },
    materials: ['road', 'beam', 'steel', 'rope'],
    tip: 'Two vans and a low ceiling: rest the middle of your bridge on the pillar.',
    ref: J(deck(0, 14), warren(0, 6, 0, 'steel', 1), warren(8, 14, 0, 'steel', 1), fan('steel', [7, -2], [6, 0], [8, 0], [7, 0]), fan('beam', [6, 0], [7, 1]), fan('beam', [7, 1], [8, 0])),
  },
  {
    name: 'Sky Hook', place: 1, gap: 12, anchors: [[6, 5]], vehicles: ['van'], materials: ['road', 'rope', 'steel'],
    ref: J(deck(0, 12), fan('rope', [6, 5], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0])),
  },
  {
    name: 'Van Pack', place: 1, gap: 12, anchors: [[-1, 4], [13, 4]], vehicles: ['van', 'van'], materials: ['road', 'rope', 'beam', 'steel'],
    ref: J(deck(0, 12), fan('rope', [-1, 4], [2, 0], [4, 0]), fan('rope', [13, 4], [8, 0], [10, 0]), warren(4, 8, 0, 'beam', 1)),
  },
  {
    name: 'Canyon Run', place: 1, gap: 16, water: -7, rocks: [rock(5, -2, 0.9), rock(11, -2, 0.9)], anchors: [[5, -2], [11, -2]],
    vehicles: ['van', 'car', 'van'], materials: ['road', 'rope', 'beam', 'steel'],
    ref: J(deck(0, 16), fan('beam', [5, -2], [4, 0], [6, 0]), fan('beam', [11, -2], [10, 0], [12, 0]), warren(0, 4, 0, 'beam', 1), warren(6, 10, 0, 'beam', 1), warren(12, 16, 0, 'beam', 1)),
  },

  // ================================================================ River
  {
    name: 'Heavy Load', place: 2, gap: 8, vehicles: ['truck'], materials: ['road', 'deck', 'beam', 'steel'],
    intro: { key: 'deck', title: 'New: Steel deck', text: 'A road for heavy trucks. Plank roads crack under a truck’s wheels.' },
    ref: J(deck(0, 8, 0, 'deck'), warren(0, 8, 0, 'steel', 1)),
  },
  {
    name: 'Bus Stop', place: 2, gap: 10, anchors: [[-1, 4], [11, 4]], vehicles: ['bus'], materials: ['road', 'deck', 'rope', 'steel'],
    intro: { key: 'bus', title: 'New: Bus', text: 'Long and heavy. It spreads its weight over more of your bridge.' },
    ref: J(deck(0, 10, 0, 'deck'), fan('rope', [-1, 4], [2, 0], [4, 0]), fan('rope', [11, 4], [6, 0], [8, 0])),
  },
  {
    name: 'Iron Truss', place: 2, gap: 12, vehicles: ['truck'], materials: ['road', 'deck', 'beam', 'steel'],
    ref: J(deck(0, 12, 0, 'deck'), warren(0, 12, 0, 'steel', 2)),
  },
  {
    name: 'Mixed Traffic', place: 2, gap: 10, anchors: [[-1, 4], [11, 4]], vehicles: ['car', 'truck', 'car'], materials: ['road', 'deck', 'rope', 'steel'],
    ref: J(deck(0, 10, 0, 'deck'), warren(0, 10, 0, 'steel', 2)),
  },
  {
    name: 'Cable Car', place: 2, gap: 16, anchors: [[-1, 7], [17, 7]], vehicles: ['car', 'van'], materials: ['road', 'deck', 'cable', 'steel'],
    intro: { key: 'cable', title: 'New: Cable', text: 'Steel rope: very strong and up to 12.5 m long. Hang a long road from tall towers.' },
    ref: J(deck(0, 16), fan('cable', [-1, 7], [2, 0], [4, 0], [6, 0], [8, 0]), fan('cable', [17, 7], [8, 0], [10, 0], [12, 0], [14, 0])),
  },
  {
    name: 'Suspension', place: 2, gap: 18, water: -6, anchors: [[-1, 8], [19, 8]], vehicles: ['bus'], materials: ['road', 'deck', 'cable', 'steel'],
    ref: J(deck(0, 18, 0, 'deck'), fan('cable', [-1, 8], [2, 0], [4, 0], [6, 0], [8, 0]), fan('cable', [19, 8], [10, 0], [12, 0], [14, 0], [16, 0])),
  },
  {
    name: 'Harbour', place: 2, gap: 16, anchors: [[8, 8]], vehicles: ['truck', 'bus'], materials: ['road', 'deck', 'cable', 'steel'],
    ref: J(deck(0, 16, 0, 'deck'), fan('cable', [8, 8], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0], [12, 0], [14, 0])),
  },
  {
    name: 'Rush Hour', place: 2, gap: 18, anchors: [[-1, 7], [19, 7]], vehicles: ['car', 'van', 'bus', 'truck'], materials: ['road', 'deck', 'cable', 'steel', 'beam'],
    ref: J(deck(0, 18, 0, 'deck'), fan('cable', [-1, 7], [2, 0], [4, 0], [6, 0], [8, 0]), fan('cable', [19, 7], [10, 0], [12, 0], [14, 0], [16, 0]), fan('steel', [8, 0], [9, 1], [10, 0]), fan('steel', [9, 1], [7, 1]), fan('steel', [7, 1], [6, 0], [8, 0]), fan('steel', [9, 1], [11, 1]), fan('steel', [11, 1], [10, 0], [12, 0])),
  },
  // ================================================================ Badlands
  {
    name: 'Drop Zone', place: 3, L: [[-16, 1.5], [0, 1.5]], noEdge: true, anchors: [[0, 0], [10, 0]], gap: 10,
    materials: ['road', 'beam', 'spring', 'steel'],
    tip: 'Cars drop onto your bridge here. Springs soak up the landing.',
    intro: { key: 'spring', title: 'New: Spring', text: 'Soft and unbreakable. It gives a little instead of snapping, so a hard landing doesn’t crack your bridge.' },
    ref: J(deck(0, 10), drop([[1, -1], [3, -1], [5, -1], [7, -1], [9, -1]], [0, 10], 'beam', 'steel')),
  },
  {
    name: 'Soft Landing', place: 3, L: [[-16, 1.5], [0, 1.5]], noEdge: true, anchors: [[0, 0], [12, 0]], gap: 12, vehicles: ['van'],
    materials: ['road', 'deck', 'beam', 'spring', 'steel'],
    tip: 'A van lands hard. Where it lands, the road needs to be tougher.',
    ref: J(deck(0, 12), drop([[1, -1], [3, -1], [5, -1], [7, -1], [9, -1], [11, -1]], [0, 12], 'steel')),
  },
  {
    name: 'Bumpy Ride', place: 3, L: [[-16, 1.5], [0, 1.5]], noEdge: true, anchors: [[0, 0], [10, 1]], gap: 10, right: 1,
    materials: ['road', 'beam', 'spring', 'steel'],
    ref: J(line('road', [0, 0], [2, 0], [4, 0], [6, 0], [8, 1], [10, 1]), truss('beam', [[0, 0], [2, 0], [4, 0], [6, 0], [8, 1], [10, 1]], [[1, -1], [3, -1], [5, -1], [7, -1], [9, 0]]).map((m, i) => (i === 1 || i === 4 ? m.replace('beam', 'spring') : m))),
  },
  {
    name: 'Two Drops', place: 3, L: [[-16, 1.5], [0, 1.5]], noEdge: true, anchors: [[0, 0], [14, 0]], gap: 14, vehicles: ['car', 'car'],
    materials: ['road', 'beam', 'spring', 'steel', 'rope'],
    ref: J(deck(0, 14), drop([[1, -1], [3, -1], [5, -1], [7, -1], [9, -1], [11, -1], [13, -1]], [0, 14], 'steel')),
  },
  {
    name: 'Up and Away', place: 3, gap: 10, materials: ['road', 'rope', 'balloon'],
    tip: 'Nothing to tie to? Tie balloons to your road. Too many lift it right up!',
    intro: { key: 'balloon', title: 'New: Balloon', text: 'Tie one to a joint you built and it pulls up. Two can hold a road. Too many and the road flies.' },
    ref: J(deck(0, 10), 'balloon 4,0', 'balloon 6,0'),
  },
  {
    name: 'Floating', place: 3, gap: 14, materials: ['road', 'rope', 'beam', 'balloon'],
    ref: J(deck(0, 14), 'balloon 4,0', 'balloon 6,0', 'balloon 8,0', 'balloon 10,0'),
  },
  {
    name: 'Lift Off', place: 3, gap: 12, anchors: [[-1, 3], [13, 3]], vehicles: ['van'], materials: ['road', 'rope', 'beam', 'balloon'],
    ref: J(deck(0, 12), fan('rope', [-1, 3], [2, 0]), fan('rope', [13, 3], [10, 0]), 'balloon 4,0', 'balloon 6,0', 'balloon 8,0'),
  },
  {
    name: 'Badlands Finale', place: 3, L: [[-16, 1.5], [0, 1.5]], noEdge: true, anchors: [[0, 0], [16, 0]], gap: 16, vehicles: ['car', 'van'],
    materials: ['road', 'deck', 'spring', 'steel', 'balloon'],
    ref: J(deck(0, 16), drop([[1, -1], [3, -1], [5, -1]], [0, 6]), 'balloon 8,0', 'balloon 10,0', 'balloon 12,0', 'balloon 14,0'),
  },

  // ================================================================ Summit
  {
    name: 'High Road', place: 4, left: 3, right: 3, gap: 14, water: -4, anchors: [[0, 0], [14, 0]], materials: ['road', 'beam', 'steel', 'cable'],
    vehicles: ['van'],
    ref: J(deck(0, 14, 3), warren(0, 14, 3, 'beam', -1), fan('steel', [0, 0], [1, 2]), fan('steel', [14, 0], [13, 2]), fan('steel', [1, 2], [3, 2])),
  },
  {
    name: 'Twin Peaks', place: 4, gap: 16, rocks: [rock(5, 0, 0.8), rock(11, 0, 0.8)], anchors: [[5, 0], [11, 0]], vehicles: ['van', 'bus'],
    materials: ['road', 'deck', 'beam', 'steel', 'rope'],
    ref: J(deck(0, 4, 0, 'deck'), line('deck', [4, 0], [5, 0], [6, 0]), deck(6, 10, 0, 'deck'), line('deck', [10, 0], [11, 0], [12, 0]), deck(12, 16, 0, 'deck'), warren(0, 4, 0, 'beam', 1), warren(6, 10, 0, 'beam', 1), warren(12, 16, 0, 'beam', 1)),
  },
  {
    name: 'Freight', place: 4, gap: 12, water: -8, anchors: [[0, -3], [12, -3]], vehicles: ['truck', 'truck'], materials: ['road', 'deck', 'beam', 'steel', 'cable'],
    tip: 'Two trucks. Low anchors on the cliff faces: an arch under the road carries weight well.',
    ref: J(deck(0, 12, 0, 'deck'), line('steel', [0, -3], [1, -2], [3, -1], [5, -1], [7, -1], [9, -1], [11, -2], [12, -3]), fan('steel', [1, -2], [0, 0], [2, 0]), fan('steel', [3, -1], [2, 0], [4, 0]), fan('steel', [5, -1], [4, 0], [6, 0]), fan('steel', [7, -1], [6, 0], [8, 0]), fan('steel', [9, -1], [8, 0], [10, 0]), fan('steel', [11, -2], [10, 0], [12, 0])),
  },
  {
    name: 'Sky Bridge', place: 4, gap: 18, anchors: [[-1, 6], [19, 6]], vehicles: ['car', 'van'], materials: ['road', 'cable', 'beam', 'balloon'],
    ref: J(deck(0, 18), fan('cable', [-1, 6], [2, 0], [4, 0], [6, 0]), fan('cable', [19, 6], [12, 0], [14, 0], [16, 0]), 'balloon 8,0', 'balloon 10,0'),
  },
  {
    name: 'Steep', place: 4, left: -2, right: 2, gap: 10, vehicles: ['van'], materials: ['road', 'beam', 'steel'],
    ref: J(line('road', [0, -2], [2, -1], [4, 0], [6, 1], [8, 2], [10, 2]), truss('steel', [[0, -2], [2, -1], [4, 0], [6, 1], [8, 2], [10, 2]], [[1, 0], [3, 1], [5, 2], [7, 3], [9, 3]])),
  },
  {
    name: 'Long Way Round', place: 4, gap: 20, anchors: [[10, 6]], rocks: [rock(10, -3, 0.8)], vehicles: ['bus'], materials: ['road', 'deck', 'cable', 'steel'],
    ref: J(deck(0, 20, 0, 'deck'), fan('cable', [10, 6], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0], [12, 0], [14, 0], [16, 0], [18, 0])),
  },
  {
    name: 'Everything', place: 4, L: [[-16, 1.5], [0, 1.5]], noEdge: true, anchors: [[0, 0], [16, 0], [16, 6]], gap: 16, vehicles: ['car', 'truck'],
    materials: ['road', 'deck', 'spring', 'steel', 'cable', 'balloon'],
    ref: J(deck(0, 16, 0, 'deck'), drop([[1, -1], [3, -1], [5, -1]], [0, 6], 'steel'), fan('cable', [16, 6], [6, 0], [8, 0], [10, 0], [12, 0], [14, 0])),
  },
  {
    name: 'Bridge Boss', place: 4, gap: 20, anchors: [[-1, 7], [21, 7]], vehicles: ['car', 'van', 'bus', 'truck', 'car'],
    materials: ['road', 'deck', 'cable', 'steel', 'beam'],
    ref: J(deck(0, 20, 0, 'deck'), fan('cable', [-1, 7], [2, 0], [4, 0], [6, 0], [8, 0], [10, 0]), fan('cable', [21, 7], [10, 0], [12, 0], [14, 0], [16, 0], [18, 0])),
  },
];

// `ref` in RAW is the hand-made design (`design`); the 3-star reference is its pruned version.
export const LEVELS = RAW.map((o, i) => L(i + 1, { ...o, design: o.ref, ref: REFS[i + 1] || o.ref }));
