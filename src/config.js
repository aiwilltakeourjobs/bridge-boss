// Per-game settings.
export const GAME_ID = 'bridge-boss'; // namespaces the localStorage fallback so games on one origin don't share saves
export const TITLE = 'Bridge Boss';
export const FONT = 'Fredoka, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const PPM = 64; // world pixels per metre (the camera zoom does the rest)
export const FIRST_AD_LEVEL = 4; // no midgame ads before this level, and never after a failure
export const FREE_HINTS_UNTIL = 5; // the blueprint hint is free (no ad) up to this level

// colours
export const BLUEPRINT = 0x1b4f8a; // build view background
export const BLUEPRINT_GRID = 0x3d74b3;
export const INK = 0x2d3142; // dark text on cards
export const ANCHOR = 0xe2434b;
