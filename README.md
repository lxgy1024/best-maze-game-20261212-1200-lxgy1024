# Lantern Labyrinth

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/lxgy1024/best-maze-game-20261212-1200-lxgy1024/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/lxgy1024/best-maze-game-20261212-1200-lxgy1024/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A complete, original maze game in plain HTML/CSS/JS — no libraries, no network.
Eight seeded depths of fogged, looping labyrinths. You are the lantern keeper:
find the brass keys, unlock the glowing EXIT gate, and climb out before the
sentries, spike plates and your own shrinking lantern light finish you.

## How to play

- **Move** — arrow keys / WASD, swipe, the on-screen d-pad, or click any
  corridor cell and the keeper walks the shortest route there.
- **Goal** — take every brass key on the depth (two from depth 4), then step
  into the EXIT gate. Clear depth 8 to win.
- **Lantern** — oil burns down and your light radius shrinks; ember shards
  (+50) and oil flasks (+25) feed it back.
- **Map** — the side map fills in cell by cell as you walk, with the EXIT
  beacon always marked; a compass points to the next key, then the gate.
- **Hazards** — sentries patrol corridors and chase when the corridor
  distance is short; spike plates flash then rise; rune rings (depth 3+)
  fold you across the maze. You have 3 hearts.
- **Counted run** — time, steps, shards, keys, hearts and score are always
  on the HUD; clearing a depth pays 300 plus time and map-explored bonuses.
- **Keys** — P pause · R restart · M mute · H help. Sound is synthesized
  WebAudio; best score is kept in localStorage.

## Run it

Serve `game/` with any static server (or `node serve.ts`, then open
http://localhost:8080). Deterministic screenshot scenes:
`game/index.html?shot=start|play|deep|end&seed=1`.

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to
`/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
vendored make.fun library.

## Layout

- `game/src/maze.js` — seeded maze generation (backtracker + braiding), BFS paths
- `game/src/world.js` — depths, sentry AI, traps, portals, oil, scoring
- `game/src/render.js` — canvas maze, fog, minimap, HUD, screens
- `game/src/input.js` — keyboard, mouse routing, touch swipe and d-pad
- `game/src/audio.js` — WebAudio synth bleeps
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — screen state machine and game loop

MIT licensed; see `LICENSE`.
