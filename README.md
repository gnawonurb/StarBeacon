# StarBeacon

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/gnawonurb/StarBeacon/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/gnawonurb/StarBeacon/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**StarBeacon （星渊灯塔）** — you are the last lighthouse keeper. The beacon network across the star map has gone dark, all six beacons at once. Pilot your lantern-ship through the dark, gather light dust, and relight every lighthouse before your light runs out. Each lighthouse holds a log entry from the keepers who came before; together they explain why the network went dark — and where the next light is hiding.

## How it plays

- **Thrust and drift** — WASD / arrow keys fly the lantern-ship. It keeps its velocity when the engines cut, so every burn is a commitment.
- **Light dust is fuel and health** — the number in the top-left HUD. Your lamp burns it every second; flying through glowing dust motes gathers more. Run out and you are lost in the dark.
- **The Veil** — purple dark zones drink your light fast. Cross them only when you must.
- **Scan** — SPACE (or click) sends out a pulse that marks the nearest dark beacon and its distance. A scan answers.
- **Relight** — fly close to a dark beacon and hold E. The light blooms, the beacon's log pops up, and its hint points at the next one.
- **Win** — light all six beacons and the network burns again. The far side of the map is richer: the dust fields out there shine brighter, so going further pays.

## Run it

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080 in a desktop browser
```

No build step, no network requests — everything the game loads is a file under `game/`. Sound is WebAudio bleeps only (M toggles music).

## Files

- `game/src/world.js` — the seeded star map: planets, dust fields, dark zones, beacons
- `game/src/ship.js` — thrust / drift physics
- `game/src/render.js` — all drawing, shared by the browser game and the screenshot renderer
- `game/src/main.js` — the game loop, the light economy, scan and relight rules
- `game/src/shots.js` — the four staged screenshots, built from real game states
- `game/src/log.js` — the six found-log entries
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — WebAudio bleeps and the music pad
- `game/src/random.js` — the seeded RNG behind the map

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
