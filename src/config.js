// Per-game settings and the blueprint palette (see docs/DESIGN.md, "Art direction").
export const GAME_ID = 'bridge-boss'; // namespaces the localStorage fallback so games on one origin don't share saves
export const TITLE = 'Bridge Boss';
// Kenney Future Narrow (CC0): a squared, technical face for engineering-drawing labels.
// Arial only fills in a glyph the font lacks.
export const FONT = ['Drafting', 'Arial', 'sans-serif'];

export const PPM = 64; // world pixels per metre (the camera zoom does the rest)
export const FIRST_AD_LEVEL = 4; // no midgame ads before this level, and never after a failure
export const FREE_HINTS_UNTIL = 12; // hints are free (no ad) up to this level: the first two places

// ---- palette: blueprint paper, white ink, one cyan accent, amber + red for stress
export const PAPER = 0x15497f; // the drawing sheet
export const PAPER_DEEP = 0x082a52; // panels, bars, the sheet's edge
export const PAPER_LIGHT = 0x1f5a96;
export const GRID_MINOR = 0x2e649e;
export const GRID_MAJOR = 0x4a80bc;
export const INK = 0xeaf3ff; // white technical ink
export const INK_DIM = 0x9fbfe3; // secondary labels
export const CYAN = 0x67e0ff; // the accent: selection, primary buttons, approved stamp
export const AMBER = 0xffc247; // warnings, stress mid, stars
export const RED = 0xff5a4f; // anchors, failure, stress high, over budget

export const css = (c) => '#' + c.toString(16).padStart(6, '0');
