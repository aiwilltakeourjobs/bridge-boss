// Per-game settings and the blueprint palette (see docs/DESIGN.md, "Art direction").
export const GAME_ID = 'bridge-boss'; // namespaces the localStorage fallback so games on one origin don't share saves
export const TITLE = 'This Bridge Will Collapse';
// the title set on two lines (menu and loading screen); the repo, save key and GAME_ID keep the old slug
export const TITLE_LINES = ['This Bridge', 'Will Collapse'];
// Kenney Future Narrow (CC0): a squared, technical face for engineering-drawing labels.
// Arial only fills in a glyph the font lacks.
export const FONT = ['Drafting', 'Arial', 'sans-serif'];
// Body copy (cards, tips, toasts): the drafting face has capitals only, and letter-spaced
// capitals are tiring in paragraphs (tester round 2), so sentences use the system's own
// sans in sentence case. No font file: whatever the device has.
export const BODY_FONT = ['Avenir Next', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'];

export const PPM = 64; // world pixels per metre (the camera zoom does the rest)
export const FIRST_AD_LEVEL = 4; // no midgame ads before this level, and never after a failure
export const AD_EVERY = 5; // at least this many levels between midgame ads (tester round 2: L10, 12, 14 in a row)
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

// ---- the desk around the sheet (style A, chosen after tester round 1): warm wood, paperwork
// in cream and manila, graphite ink, and warm accents. The world inside the sheet keeps the
// blueprint palette above; everything outside it uses these.
export const DESK = 0xc98f55; // honey wood
export const DESK_DARK = 0x9b6332; // seams, grain
export const DESK_LIGHT = 0xdcaa70; // highlights in the grain
export const TRAY = 0x6e4322; // the pencil tray under the tools
export const CARD = 0xf8f1de; // index cards, paper tabs
export const CARD_EDGE = 0xcdbf9f;
export const CARD_RULE = 0xa9c7e3; // ruled lines on a card
export const CARD_MARGIN = 0xe0726c; // the red header line of an index card
export const MANILA = 0xebd197; // the title block
export const MANILA_DARK = 0xc7a55e;
export const NOTE = 0xffe07a; // sticky notes (tips, toasts)
export const UI_INK = 0x2b2f36; // graphite: text and icons on paper
export const UI_DIM = 0x7a6f5c; // secondary text on paper
export const PENCIL = 0xf6b928; // pencil yellow: primary buttons, stars, budget in hand
export const ORANGE = 0xf26a21; // safety orange: warnings, over the 3-star mark
export const REDPEN = 0xd2303c; // red pen: failure, over budget
export const GREEN_INK = 0x2e7d4f; // the APPROVED stamp
export const BLUE_PEN = 0x2a5c9a; // figures on a card
export const SHADOW = 0x24160a;

export const css = (c) => '#' + c.toString(16).padStart(6, '0');
