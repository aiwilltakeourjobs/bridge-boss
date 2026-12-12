// The levels. Budgets and star marks come from tools/levels.mjs (reference cost, rounded up).
import { defineLevel as L } from './define.js';

export const PLACES = ['Creek', 'Canyon', 'River', 'Badlands', 'Summit'];

const RAW = [
  { name: 'First Plank', place: 0, gap: 4, rocks: [[[1.5, -6], [2.5, -6], [2.4, -0.4], [2, 0], [1.6, -0.4]]], anchors: [[2, 0]],
    materials: ['road'], tip: 'Drag from a red joint to build a plank.',
    ref: 'road 0,0 2,0; road 2,0 4,0' },
  { name: 'Too Far', place: 0, gap: 6, anchors: [[-1, 3], [7, 3]], materials: ['road', 'rope'],
    ref: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; rope -1,3 2,0; rope 7,3 4,0' },
  { name: 'Triangles', place: 0, gap: 8, materials: ['road', 'beam'],
    ref: 'road 0,0 2,0; road 2,0 4,0; road 4,0 6,0; road 6,0 8,0; beam 0,0 1,1; beam 1,1 2,0; beam 2,0 3,1; beam 3,1 4,0; beam 4,0 5,1; beam 5,1 6,0; beam 6,0 7,1; beam 7,1 8,0; beam 1,1 3,1; beam 3,1 5,1; beam 5,1 7,1' },
];

export const LEVELS = RAW.map((o, i) => L(i + 1, o));
