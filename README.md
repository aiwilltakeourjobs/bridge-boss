# This Bridge Will Collapse

**[▶ Play it free in your browser](https://aiwilltakeourjobs.github.io/bridge-boss/)**

A physics bridge-building puzzle for [CrazyGames](https://www.crazygames.com), drawn as a blueprint and built on PixiJS: build a bridge from planks and ropes on a budget, press **Go**, and watch the vehicles cross (or the bridge snap). Plays with touch in portrait and landscape, and with mouse and keyboard.

- Design: [`docs/DESIGN.md`](docs/DESIGN.md)
- Credits and licences: [`CREDITS.md`](CREDITS.md)

```bash
npm install
npm run dev          # http://127.0.0.1:8080 (CrazyGames SDK in 'local' mode, demo ads); add ?muteAudio=true
npm test             # physics determinism, build rules, every level's reference solution, saves
npm run build        # dist/ + release/this-bridge-will-collapse-<version>.zip, with the CrazyGames upload checks
node tools/levels.mjs        # level table: reference cost, star marks, budget, test time
node tools/gen-sounds.mjs    # rebuild every sound and the music loop (needs ffmpeg)
```

## Layout

```
src/sim/          deterministic XPBD physics (no engine, no DOM): materials, vehicles, sim
src/model/        the bridge you build: snapping, reach, budget, undo/redo
src/levels/       level builder (define.js) and the levels with their reference bridges
src/render/       the world drawn as an engineering drawing (PixiJS Graphics): sections, decks, vehicles, dimensions
src/app.js        PixiJS app shell: layers, scene switcher, game clock, resize
src/ui.js         UI kit: chamfered panels, outlined buttons, stamps, rulers; src/icons.js line-art icons
src/scenes/       Menu, Levels, Game (world), Hud (toolbar, ruler), Overlay (cards)
src/cg.js         the CrazyGames SDK v3 wrapper from crazygames-template
test/             node --test suites
tools/            level table, sound generator
```

## Why our own physics

See `docs/DESIGN.md` §6. In short: Matter.js constraints are springy for stiff trusses and expose no member force; a small XPBD solver gives a force per member (stress colours, breaking), stays stable, and is bit-for-bit deterministic across browsers, so the same bridge always gives the same result and the tests can prove every level is solvable.

## CrazyGames

The SDK wrapper, ad rules, build checks and submission checklist come from [`crazygames-template`](https://github.com/aiwilltakeourjobs/crazygames-template); its README has the details.

## Web version

https://aiwilltakeourjobs.github.io/bridge-boss/ is this repo's `main` branch, built with `npm run build:web`: the same game without the CrazyGames SDK, ads or tracking. Progress is saved in the player's own browser.

To update it, merge a pull request to `main`; `.github/workflows/pages.yml` builds and publishes it in a minute or two. To see it first on your own computer: `npm run preview -- --web`.
