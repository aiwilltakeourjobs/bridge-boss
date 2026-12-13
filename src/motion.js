// Motion preferences for the living scenery (style B):
//   reduced  the player asked for less motion (prefers-reduced-motion): scenery holds still,
//            no draw-ins, no plotter sweep, no shake, no parallax, cards fade instead of slide
//   lite     a low-end device (few cores or little memory) or ?lite=1: fewer scenery pieces,
//            no water reflection, scenery redrawn every other frame
export const motion = { reduced: false, lite: false };

const q = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
motion.reduced = !!q?.matches || params.get('reducedMotion') === 'true';
q?.addEventListener?.('change', (e) => { motion.reduced = e.matches; });
const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 8;
const mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 8;
motion.lite = cores <= 4 || mem <= 2 || params.get('lite') === '1';
