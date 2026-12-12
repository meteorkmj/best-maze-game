# Lantern Atlas

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/meteorkmj/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/meteorkmj/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Entry for the make.fun bounty "Make the best maze game"
(https://make.fun/bounty/best-maze-game-20261212-1200), $100 prize
shared by the top 50, deadline 2026-12-13 20:00 Beijing time.
Submitted with the user's confirmation; final signing done by the user.

A maze game you map by walking. Five fogged mazes, one lantern, and an
atlas that fills in as you explore.

- Collect every **star shard ◆** to unlock the exit gate.
- **Lantern oil** burns down as you play. Amber flasks refill it;
  a **flare** (F, 8 oil) reveals the maze around you and a **compass
  thread** (C, 5 oil) lights the next stretch of corridor to your goal.
- **Shades** patrol the corridors and drift toward your lantern.
  A touch steals 12 seconds of oil and hurls you back to the entrance.
- Each level is bigger, darker and hungrier than the last. Score comes
  from shards, exploration, and the oil you have left at the gate.

## Play

Serve `game/` with any static server and open `game/index.html`, or:

```sh
node serve.ts   # http://localhost:8080
```

Move with **WASD / arrow keys**, or **click any cell** to walk there.
F flare · C compass · P pause · R restart level · M sound.

## Layout

- `game/index.html` — the page (1280×800 canvas, no network requests)
- `game/src/config.js` — level table and layout constants
- `game/src/maze.js` — seeded maze generation, BFS pathfinding, item placement
- `game/src/render.js` — fogged maze, lantern glow, atlas minimap, HUD, overlays
- `game/src/audio.js` — WebAudio synth effects (no audio files)
- `game/src/main.js` — game state, movement, shades, tools, input, screenshot scenes
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

Screenshot scenes: `game/index.html?shot=play|deep|clear|title&seed=20261212`.
