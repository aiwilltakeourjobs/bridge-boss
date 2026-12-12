# Credits

Every third-party file that ships in `public/` (or is bundled from `src/`) is listed here. We ship only the files the game uses, never whole packs.

| File(s) | Source | Author | License |
| --- | --- | --- | --- |
| `src/fonts/KenneyFutureNarrow.ttf` (bundled by Vite into `dist/bundle/`); licence note shipped as `public/assets/fonts/LICENSE-KenneyFuture.txt` | [UI Pack: Sci-fi 2.0](https://kenney.nl/assets/ui-pack-sci-fi), `Font/Kenney Future Narrow.ttf` (already on disk from an earlier prep, no new download) | Kenney (kenney.nl) | CC0 1.0 |
| PixiJS 8.19.0 (npm, bundled) | [pixijs.com](https://pixijs.com) | PixiJS team | MIT |

Made for this game (no third-party source, CC0 like the rest of our own work):

- **All sounds and the music loop** ("Workshop"): synthesised by `tools/gen-sounds.mjs` (run `node tools/gen-sounds.mjs` to rebuild `public/assets/audio/` and `public/assets/music/`). None of them are shared with our other games.
- **All art and icons:** terrain sections, water, bridges, vehicles, balloons, stars, stamps, panels and every icon are drawn in code (`src/render/draw.js`, `src/icons.js`, `src/ui.js`). No image files.

Kenney: "This content is free to use in personal, educational and commercial projects" (CC0). Thanks, Kenney!
