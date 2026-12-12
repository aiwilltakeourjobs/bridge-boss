# Credits

Every third-party file that ships in `public/` (or is bundled from `src/`) is listed here. We ship only the files the game uses, never whole packs.

| File(s) | Source | Author | License |
| --- | --- | --- | --- |
| `public/assets/ui/btn_{blue,green,yellow,grey}.png`, `round_{blue,yellow,grey}.png` (button_rectangle_depth_flat / button_round_depth_flat) | [UI Pack 2.0](https://kenney.nl/assets/ui-pack) | Kenney (kenney.nl) | CC0 1.0 |
| `public/assets/icons/pause, audioOn, audioOff, musicOn, musicOff, return, next, home, menuGrid, locked, question, checkmark, zoomDefault .png` (White, 2x) | [Game Icons](https://kenney.nl/assets/game-icons) | Kenney | CC0 1.0 |
| `src/fonts/Fredoka.ttf` (bundled by Vite into `dist/bundle/`); licence shipped as `public/assets/fonts/OFL-Fredoka.txt` | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/fredoka) | The Fredoka Project Authors | SIL Open Font License 1.1 |

Made for this game (no third-party source, CC0 like the rest of our own work):

- **All sounds and the music loop** ("Workshop"): synthesised by `tools/gen-sounds.mjs` (run `node tools/gen-sounds.mjs` to rebuild `public/assets/audio/` and `public/assets/music/`). None of them are shared with our other games.
- **All game art**: terrain, water, bridges, vehicles, balloons, stars, material swatches and the extra icons (speaker, eraser, go, stop, replay, hint, trash, balloon) are drawn in code (`src/render/draw.js`, `src/textures.js`).

Kenney packs: "This content is free to use in personal, educational and commercial projects" (CC0). Thanks, Kenney!
