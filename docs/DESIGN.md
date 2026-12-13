# This Bridge Will Collapse: design

(Working title: Bridge Boss. The repo, the save key `bridge-boss.save` and `GAME_ID` keep that slug, so saves carry over.)

A physics bridge-building puzzle for CrazyGames, built to be played with one thumb on a phone in portrait as well as with a mouse. You build a bridge from planks and ropes on a budget, press **Go**, and vehicles drive across. If the bridge holds, you get stars for how little you spent. If it fails, you watch it snap, replay it in slow motion, fix it and try again.

## 1. The competition on CrazyGames (checked 2026-12-12)

| Game | What it does well | What we do differently |
| --- | --- | --- |
| **Bridge Builder** (FreePDA, Unity, 8.8 from 52k votes) | Free-length metal beams; Space to test, Z to undo; new scenery; hints that build the bridge for you | A grid with snapping joints (precise on touch); stars for budget; hints show a blueprint but you still build it |
| **Bridge Disaster** (new, Dec 2026, 26 levels) | Road, wood, steel and cable; green-to-red strain; slow-motion breaks; disasters; Endless mode | No disasters or feature race. We focus on budget mastery, phone portrait, springs and balloons, and a stress preview while you build |
| **Railway Bridge** (8.3) | Rails, trusses, ropes; train weight classes; sandbox | Road vehicles with different weights, mixed convoys |
| **Construct a Bridge** (2018, 10 levels, many dislikes) | Anchors plus a budget | 40 levels, fair difficulty, modern touch controls |
| **Draw Bridge** / **Draw Bridge Puzzle** (portrait) | One freehand line, quick | A real truss puzzle, still portrait-friendly |

Gaps we fill:

1. **Portrait phone building.** Every truss builder on the site is landscape-only. Ours plays in portrait and landscape and keeps the bridge when you rotate.
2. **Stress preview while building.** The build view tints each beam by the load it carries under its own weight, so you see weak spots before pressing Go.
3. **Budget stars.** The meter shows the 3-star and 2-star marks, and every level has a 3-star solution checked in the tests.
4. **Instant slow-motion replay.** The simulation is deterministic, so a replay is just a re-run of the same test; it costs nothing to store.
5. **Springs and balloons**, which no competitor lists.

### Title check

- **"Bridge Boss"** is the title of an obscure 2017 Amazon Appstore bridge game (DADBODGOD, 2 reviews). It is not on CrazyGames, Poki, itch.io, Google Play, the App Store or Steam. It works as a working title; the user chooses the final name.
- Free alternatives: **"Budget Bridge"** and **"Plank & Rope"**.
- Avoid: "Snap Bridge" (Nikon's SnapBridge app), "Hold The Bridge" (a Playgama game), and "Bridge It Cheap" (too close to the Steam game "Bridge It").

## 2. Core loop

1. **Look:** a gap, some anchor points (red joints), the vehicles waiting, and the budget.
2. **Build:** drag from a joint to draw a member, which snaps to the 1 m grid and is limited to its material's length. Tap **Erase** and then a member to remove it. **Undo** and **Redo** are always available. The meter shows money spent against the 3★, 2★ and budget marks.
3. **Go:** the build grid fades, a LOAD TEST readout starts, and the vehicles drive across. Members glow from white ink through amber to red as they take load. Overloaded members snap in the middle, and the halves swing from their joints.
4. **Result:**
   - **Win:** an APPROVED stamp, stars, a cost table and Next.
   - **Fail:** a FAILED stamp with the reason ("Bridge collapsed"), **Slow-mo** replay and **Fix it**. The bridge is kept, and the members that broke are marked in the build view.

A test takes 5–15 s and a retry is one tap, which keeps the loop tight.

## 3. Materials (introduced one at a time)

| Material | Drivable | Notes | From |
| --- | --- | --- | --- |
| Plank | yes | Wooden deck, max 2.25 m | L1 |
| Rope | no | Tension only, cheap, long (6.5 m); goes slack when pushed | L3 |
| Beam | no | Wooden support (tension and compression) for triangles | L5 |
| Steel | no | 4× stronger than a beam, heavier, reaches 3.25 m | L11 |
| Steel deck | yes | For trucks and buses | L17 |
| Cable | no | Strong steel rope, reaches 12.5 m: suspension bridges | L21 |
| Spring | no | Soft and unbreakable: absorbs vehicles dropping in, lets a deck flex | L26 |
| Balloon | (on a joint) | Lifts a joint, for gaps with no anchors | L30 |

Vehicles: **Car** (900 kg), **Van** (1.5 t), **Bus** (2.6 t, long), **Truck** (4.2 t). Convoys mix them.

## 4. Levels and difficulty curve

40 levels in 5 places of 8. Each place adds one new idea, then mixes it with the old ones.

1. **Creek (1–8):** plank, rope, beam; cars. L1 has a centre rock (two planks, the win comes within 20 s). L2 is a gap too wide for a plank chain: the first collapse, on purpose. L3 adds ropes from a cliff, L5 beams (triangles), L6–8 longer spans and budget pressure.
2. **Canyon (9–16):** uneven banks and ramps (L9–10, cars); vans and steel from L11, deeper gaps and towers.
3. **River (17–24):** steel deck and trucks (L17), buses, cable from L21, long suspension spans.
4. **Badlands (25–32):** drops (vehicles land on the bridge from a ledge) and springs (L26); balloons from L30 for gaps with no anchors.
5. **Summit (33–40):** everything mixed: mixed convoys, long spans, tight budgets.

Difficulty rules (from the tester lessons):

- **Honest:** every level has a reference solution checked in `npm test` that passes and costs no more than its 3★ mark. The 3★ mark is the reference cost rounded up to the next $50, so matching our design earns 3 stars.
- **Early challenge:** L2 is meant to fail once, so the player sees the collapse (the fun) within the first minute; L5 asks for the first real truss.
- **No spikes:** each new material gets a level where it is the obvious tool, before it is mixed with others. The steel intro (L11) has 1 m of headroom, so a beam truss can't pass and steel is needed; Deep Canyon (L12) has low anchors that invite a cheap prop from below.
- **No one-size template (tester round 1):** one 1 m Warren truss used to earn 3 stars on most levels. `tools/templates.mjs` tries the copy-paste trusses (beam or steel, 1 m or 2 m above, 1 m below) on every level, and `tools/best-ref.mjs` sets each 3★ reference from the cheapest of the pruned design and the pruned templates. Levels now vary: a stepping-stone rock (L5), a tower and a low ledge (L8), a rock on the slope (L9), towers on both banks (L10), a low ceiling (L11, L13), low arch anchors (L12, L35). `npm test` fails if a copied beam truss earns 3 stars anywhere except the truss lesson (L4) and the deck lesson (L17).
- **Budget:** the cap (★) is about 1.6× the 3★ mark early on, falling to about 1.3× in Summit. Over budget you can still test, but the level doesn't count.

## 5. First 60 seconds

- **0 s:** a new player loads straight into Level 1 (no menu, 1 click to play), in the blueprint view. A pulsing hand drags from the left anchor to the rock, with "Drag from a red joint to build a plank". Buttons are labelled: "Plank", "Undo", "Erase", "Go".
- **~10 s:** two planks are placed and **Go** pulses. The car rolls across, an APPROVED stamp, 3 stars and a burst of ink.
- **~25 s:** Level 2 is a wider gap with no rock. Planks across sag, and Go gives a slow-motion snap and a splash: a FAILED stamp, "Bridge collapsed", with a "Fix it" tip ("Too long to hold itself. Ropes from the cliff can hold it up").
- **~40 s:** Level 3 (ropes) shows the rope tool, and the player wins with a cheap rope bridge, 3 stars.

## 6. Physics (why our own solver)

- **Solver:** XPBD ("small steps"): 24 substeps per 1/60 s tick, one constraint pass each.
- **Force readout:** each member's force comes straight from the solver (λ/h²). A member breaks when its average force over a tick passes its tension or compression limit. It then snaps in the middle, and both halves stay pinned to their joints.
- **Vehicles:** four particles: two wheels plus a braced body with soft suspension. Only wheels collide, with planks, steel deck and the ground. Drive is a speed-limited push along the contact surface, and the bridge takes the reaction.
- **Determinism:**
  - only `+ - * /` and `Math.sqrt` in the step, which are exactly rounded in every browser
  - a fixed step and no randomness
  - canonical order: joints sorted by position, members by their joints
  - So the same bridge always gives the same result, on every device, and replays are re-runs. `npm test` checks this.
- **Why not Matter.js:** its constraints are springy for stiff trusses and expose no constraint force, so we couldn't colour or break members by load.
- **Cost:** about 0.03 ms per tick for a typical bridge on a laptop. A 15 s test runs headless in about 30 ms, and that is how the stress preview and the tests run.

## 7. Controls

| | Touch | Mouse / keyboard |
| --- | --- | --- |
| Build | drag from a joint | drag from a joint |
| Erase | Erase tool, then tap | Erase tool or right-click |
| Pan / zoom | two fingers: drag / pinch | right- or middle-drag / wheel |
| Undo / redo | buttons | buttons, Z / Y |
| Materials | toolbar | toolbar, 1–7 |
| Go / stop | button | button, Space |

Joints and members have touch targets of at least 44 CSS px (a drag starts from the nearest joint within 44 CSS px on touch). A one-finger press away from any joint never moves the view: the joints flash and a toast says where to start (tester round 1). While you drag, a tag above your finger reads "2.24 m · $134". Past the material's reach the member turns red and the tag says the limit, instead of being cut short. The end prefers an existing joint near the finger, then the grid point that keeps the drag's angle. A ring pulses at both ends when a member connects, and an amber ring marks a loose end (a joint with one member). Clear (tap twice) removes the whole bridge; Undo brings it back.

## 8. Saves, SDK, ads

- **Save** (`bridge-boss.save`, through `cg.save`, so it uses the SDK Data module on CrazyGames):
  - stars per level and best cost
  - the current bridge for each level (so a reload or rotation keeps it)
  - settings and seen tips
- **gameplayStart:** while building or testing.
- **gameplayStop:** on menus, pause and results.
- **loadingStart/Stop:** around the font and sound loading.
- **happytime:** the first time you get 3 stars in a place.
- **Midgame ad:** only on Next after a **win**, from Level 4 on, at most once every 3 minutes. Never after a failure.
- **Rewarded ad:** **Hint**. It is a nudge, not the answer (tester round 1). It marks the members of your bridge that fail in a test in red, and shows one key member of a 3★ bridge as a dashed line over your build. Each further press on that level shows one more, free. Hints are free on L1–12. **Improve it** on the win card marks in amber the pricey members that carried under 35% of their limit, with their cost and load.
- **Mute:** a speaker icon with a red cross when muted; the site's `muteAudio` always wins.

## 9. Engine and art direction

### Engine: PixiJS, not Phaser

Our first two games (Core Breaker, TTT Till AI Loses) are Phaser games with the Kenney UI pack, Fredoka and cream rounded cards, so they look like siblings. Bridge Boss must not, so it is built on **PixiJS 8** (a WebGL 2D renderer) with the template's plain HTML5 shell: `cg.js`, the SDK hooks, saves and ads are unchanged.

- **Physics stays our own XPBD solver** (§6), not Planck.js or Matter.js. It is plain JS and was never tied to Phaser. It gives a force per member, which is what the stress colours and breaking need. Box2D-style revolute-joint chains (Planck) go soft on long trusses, and you have to poll reaction forces to break them. The solver uses no trig, so every browser gives bit-identical results; Planck's `Math.sin`/`cos` may differ between engines. The 40 reference bridges in the tests prove every level, so switching would mean retuning them all.
- **App shell** (`src/app.js`): one canvas, three layers (scene, HUD, cards), a scene switcher, and our own game clock (`src/tween.js`). Ads freeze the clock and a test harness can step it.
- The bundle is about 0.4 MB of JS, against 1.6 MB with Phaser.

### Art direction: "drafting table"

The whole game is an engineering drawing on blueprint paper. That fits a bridge builder, and nothing like it is in our catalogue.

- **Paper:** Prussian-blue sheet (`#15497F`) with a 1 m minor grid and a 5 m major grid. Bars and panels use the deeper edge blue (`#082A52`).
- **Ink:** everything is white technical line art (`#EAF3FF`), with secondary labels in pale blue. There is one accent, **cyan** (`#67E0FF`), for selection, primary buttons and the APPROVED stamp. **Amber** (`#FFC247`) marks stars and warnings, and **red** (`#FF5A4F`) marks anchors, failures and overload.
- **Drawing conventions instead of cartoon art:**
  - ground is a cut section with 45° hatching and a zigzag break line where it is cut off
  - water is a tinted band with wave lines and the ▽ water-level mark
  - decks are drawn in section (two edges, a filled core; steel deck adds cross-hatching)
  - beams are single firm lines; steel members show two flanges and a web
  - ropes are dashed, cables are solid, springs are zigzags
  - joints are hollow pins; anchors are red pins with a centre mark
  - vehicles are outline drawings with a coloured stripe and spoked wheels
  - while you drag, a **dimension line** with arrowheads measures the new member, with a "PLANK 2.0 M $200" label
- **Stress glows:** a member under load gets a soft halo in its stress colour: ink, then amber, then red. Snaps throw spinning ink splinters.
- **The desk (style A, chosen after tester round 1):** the user found the all-blue screen "very blue, very unpleasant". The deep blue now appears only on the sheet: a clear rectangle with slightly worn edges, taped corners and a soft shadow, lying on a honey-wood desk drawn in code (`src/render/desk.js`). The world is clipped to the sheet, so vehicles drive in from and off its edges. Free desk space, such as above the sheet on a phone held upright, gets props: a pencil, an eraser, a coffee ring.
- **UI as desk objects:**
  - the top bar is a **manila title block** ("LEVEL 12 DEEP CANYON / CANYON / SHEET 12 OF 40") with a **printed wooden ruler** for the budget: pencil yellow while within the 3★ mark, safety orange above it, red pen over the budget
  - the toolbar is a **wooden pencil tray** holding **paper tabs**; each tab shows its material on a small blueprint swatch, and the chosen tab is pulled up with a pencil-yellow edge
  - reports, pause and hint are **cream index cards** with ruled lines and a red header line that slide onto the sheet
  - the **rubber stamp** (APPROVED in green ink, FAILED in red pen, OVER BUDGET in orange) drops onto the card with weight and an ink splash
  - tips and toasts are **sticky notes**
  - buttons are chunky paper or pencil-yellow keys with a darker lip and a shadow
  - the main menu is a taped sheet; the level select is index cards under manila place tabs
- **Living scenery (style B, `src/render/scenery.js`):** line art in the world's tint, always lighter and thinner than the bridge.
  - water lines scroll, and a dashed reflection of the bridge wobbles in the river
  - a line-art fish jumps every few seconds
  - dashed clouds drift, chevron birds glide, reeds and grass sway on the banks
  - the waiting vehicle idles with dashed exhaust puffs
  - a new member draws in like a pen stroke (150 ms), and joints pulse when they connect
  - a plotter carriage sweeps the ground and grid in when a level loads
  - the background grid drifts very slowly (parallax)
  - a win gets a short camera close-up that follows the last vehicle, plus confetti shaped like dimension ticks
- **World tints (`src/render/themes.js`):**
  - Creek: teal-gold dawn, with a rising sun and reeds
  - Canyon: terracotta dusk, with a low striped sun, far mesas and rust hatching
  - River: bright cyan currents
  - Badlands: ochre haze and drifting dust
  - Summit: cold white, with peaks and snow dashes

  Every paper stays a dark blue so that white, amber and red stress colours read the same everywhere.
- **Comfort and speed (`src/motion.js`):**
  - With `prefers-reduced-motion` the scenery holds still, and there is no draw-in, plotter sweep, shake, parallax or close-up. Cards fade instead of sliding.
  - On a low-end device (4 cores or fewer, or 2 GB of memory or less), or with `?lite=1`, there are fewer clouds, birds and reeds and no reflection, and the scenery redraws every other frame.
  - A hidden tab stops the ticker. Scenery makes no sound.
- **Palette outside the sheet** (`src/config.js`): desk `#C98F55`, card `#F8F1DE`, manila `#EBD197`, graphite text `#2B2F36`; warm accents pencil `#F6B928`, orange `#F26A21`, red pen `#D2303C`. Stress colours on the sheet (white, then amber, then red) are unchanged, and the sheet stays dark enough for them to read.
- **Font:** Kenney Future Narrow (CC0), a squared, technical face. It is not Fredoka or any rounded font, and none of our shipped games use it.
- **Icons:** line-art icons drawn in code (`src/icons.js`), with no image files.

## 10. Assets (no new downloads)

- **Art and icons:** drawn in code (`src/render/draw.js`, `src/icons.js`, `src/ui.js`).
- **Font:** Kenney Future Narrow (CC0), from the Kenney UI Pack: Sci-fi that was already on disk from the Core Breaker prep (no new download). A short licence note ships with it.
- **Sound:** every effect and the music loop ("Workshop", 38 s, marimba, plucked bass, shaker) is synthesised by `tools/gen-sounds.mjs`. The user asked that this game not reuse our other games' sounds, so none are shared.
- Everything is logged in `CREDITS.md`. No CraftPix.

## 11. Open questions (defaults taken)

1. **Final name?** Decided 2026-12-13: **This Bridge Will Collapse**.
2. **Can you test over budget?** Default: yes, but the level doesn't count. It's more fun than refusing to build.
3. **Should hints cost stars?** Default: no. A hint only shows weak spots and one member at a time, and you still have to build it.
4. **Daily challenge, unlockable vehicles?** Default: not in v1. Revisit after Basic Launch metrics.
5. **Orientation on CrazyGames:** default Both (portrait and landscape).
