// One tint per world (style B): the sheet's paper, its grid, the scenery line colour, the
// highlight (sun, plotter pen, confetti), the ground hatching, and which extras appear.
// Stress colours (white -> amber -> red) are the same everywhere, so every paper here stays
// a dark blue for them to read against.
import { mix } from './draw.js';

export const THEMES = [
  // Creek: teal-gold dawn, a rising sun, reeds at the water
  { key: 'creek', paper: 0x11566f, scenery: 0xbfeee4, accent: 0xffd27a, hatch: 0x9fd6cf, water: 0x1d6a8a, sky: 'dawn', reeds: true },
  // Canyon: terracotta dusk, a low sun, rust hatching, dry grass
  { key: 'canyon', paper: 0x3a3b6c, scenery: 0xffd2bc, accent: 0xff9a6a, hatch: 0xd9774a, water: 0x2f4d7a, sky: 'dusk', reeds: true, mesas: true },
  // River: bright cyan currents
  { key: 'river', paper: 0x0b5fa3, scenery: 0xbff3ff, accent: 0x7fe9ff, hatch: 0x9fc9ec, water: 0x1a74ad, sky: 'day', reeds: true, currents: true },
  // Badlands: ochre haze and dust
  { key: 'badlands', paper: 0x4a4560, scenery: 0xf5ddb0, accent: 0xe8b04a, hatch: 0xd2a35a, water: 0x3f5577, sky: 'haze', dust: true, mesas: true },
  // Summit: cold white, snow dashes, peaks
  { key: 'summit', paper: 0x33648f, scenery: 0xffffff, accent: 0xe8f6ff, hatch: 0xc9dcef, water: 0x356a97, sky: 'cold', snow: true, peaks: true },
];

export function themeFor(level) {
  const t = THEMES[level?.place ?? 0] || THEMES[0];
  return { ...t, gridMinor: mix(t.paper, 0xffffff, 0.13), gridMajor: mix(t.paper, 0xffffff, 0.24), paperDeep: mix(t.paper, 0x000000, 0.45) };
}
