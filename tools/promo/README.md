# Promo tools: CrazyGames covers

The covers are drawn with the game's own code: the blueprint sheet, grid and scenery, the section terrain, members, joints and vehicles, and frames of the real simulation. The scene is L19 Iron Truss under a truck; for the collapse, the bridge's steel is swapped for beams. The only requirements are the installed Google Chrome (driven headless over the DevTools protocol and muted, no npm packages) and the repo's own Vite.

```bash
npx vite build --config tools/promo/vite.config.mjs        # -> tools/promo/dist (ignored)
python3 -m http.server 8731 --bind 127.0.0.1 --directory tools/promo/dist
node tools/promo/covers.mjs <outDir> [A,B,C] [extra query, e.g. tick=200]
node tools/promo/contact.mjs <outDir> <outDir>/contact-sheet.png
```

`cover.html?c=A|B|C&w=…&h=…` draws one cover; the sizes are 1920×1080, 800×1200 and 800×800. Add `&tick=N` to freeze the sim at another frame.

Rules:
- the only text is the title (THIS BRIDGE in cream, WILL COLLAPSE in red, with COLLAPSE sagging)
- no borders, icons or logos
- the top-left corner stays clear for the portal's badge

The concepts:
- **A, The collapse:** the deck snaps under the truck: red snapped members, a red flash, debris and a splash.
- **B, The crack:** a fine truss in calm white ink with one member cracking red; the truck is about to roll on.
- **C, Plan vs. reality:** one torn sheet: the bridge as drawn, and the same bridge as the truck finds it.

## The final cover (F)

`F` is concept A as chosen, with the title 30% bigger than A's (letters set tighter, `track` -0.1 of the font size) and the truck in the Creek world's warm accent instead of the game's navy, so it reads against the blueprint. Its views sit a little lower than A's, under the bigger title. Render it with `node tools/promo/covers.mjs <dir> F`; the exported finals are copies named `cover-final-<w>x<h>.png`.

## Preview videos

1. `npm run build`, then serve the production build: `python3 -m http.server 8732 --bind 127.0.0.1 --directory dist`.
2. `node tools/promo/record.mjs <clipsDir> <cssW> <cssH> <dsf>` loads each clip's bridge into its level through the save and `window.cgDebug` (present off CrazyGames), presses Go and screencasts the load test in real time, with sound muted (`?muteAudio=true` plus Chrome's `--mute-audio`). Use `1280 720 1.5` for 1920×1080 and `720 1080 1.5` for 1080×1620. The clips are:
   - `1-cross`: L19's reference truss with its truck crossing.
   - `2-collapse`: the same truss with its steel swapped for beams, giving way.
   - `3-big`: L40's reference bridge with all five vehicles.
3. `node tools/promo/cut.mjs <clipsDir> <cover.png> <out.mp4> <W> <H> <crf> <spec>` (copied from nine-liars-one-market) holds the cover as the first frame, then dissolves into the clips. The output is silent, 30 fps, yuv420p, with no speed-up. The 0.1.0 previews use crf 20 and the spec `1-cross:0.6:6.6,2-collapse:0.6:5.2,3-big:5.5:12.0`, which gives 17.6 s.
