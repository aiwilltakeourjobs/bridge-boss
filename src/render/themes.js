// One tint per world (style B): the sheet's paper, its grid, the scenery line colour, the
// highlight (sun, plotter pen, confetti), the ground hatching, and which extras appear.
// Tester round 2: the tints were all in the blue family, so play read as "mostly blue". Now
// each world is its own sheet: blueprint Creek, terracotta Canyon, teal River, sepia
// Badlands, slate Summit. Every paper stays dark, so white ink and the stress colours
// (white -> lime -> amber -> red, thicker as they load) read on all of them.
import { mix } from './draw.js';

export const THEMES = [
  // Creek: a blueprint at dawn, a rising sun, reeds at the water
  { key: 'creek', paper: 0x11566f, scenery: 0xbfeee4, accent: 0xffd27a, hatch: 0x9fd6cf, water: 0x1d6a8a, sky: 'dawn', reeds: true },
  // Canyon: a terracotta sheet at dusk, a low sun, rust hatching, dry grass
  // round 3: a brighter terracotta (it melted into the wooden desk), on a cool slate desk
  { key: 'canyon', paper: 0x8c4630, scenery: 0xffe6cf, accent: 0xffc27a, hatch: 0xf0b08a, water: 0x3c5873, sky: 'dusk', reeds: true, mesas: true, desk: 0x5d6670 },
  // River: a teal sheet with bright currents
  { key: 'river', desk: 0x8a6a4c, paper: 0x0c5a5c, scenery: 0xc4f7ef, accent: 0x7ff0e0, hatch: 0x93d6cc, water: 0x12797b, sky: 'day', reeds: true, currents: true },
  // Badlands: a sepia sheet, ochre haze and dust
  { key: 'badlands', desk: 0x5f6873, paper: 0x5e4a30, scenery: 0xf3dfb5, accent: 0xe8b04a, hatch: 0xcfa76a, water: 0x4a5a6c, sky: 'haze', dust: true, mesas: true },
  // Summit: a cold slate sheet, snow dashes, peaks
  { key: 'summit', paper: 0x2f4f6e, scenery: 0xffffff, accent: 0xe8f6ff, hatch: 0xc9dcef, water: 0x3b6a92, sky: 'cold', snow: true, peaks: true },
];

/** A world's theme with its derived shades (grid lines a notch brighter than before). */
export function themeOf(place) {
  const t = THEMES[place ?? 0] || THEMES[0];
  return {
    ...t,
    gridMinor: mix(t.paper, t.scenery, 0.2), // grid lines in the world's own light ink (cream on terracotta)
    gridMajor: mix(t.paper, t.scenery, 0.32),
    buildGrid: mix(t.paper, t.scenery, 0.42),
    paperDeep: mix(t.paper, 0x000000, 0.45),
  };
}

export function themeFor(level) {
  return themeOf(level?.place ?? 0);
}
