# Pitch Kings

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ghalydongdong/pitch-kings-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ghalydongdong/pitch-kings-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete, original five-a-side football game that plays offline in a desktop browser from its own files. Crimson Strikers (you, red) vs Azure United (blue): two minutes, one winner.

## How to play

- Move with WASD or arrow keys. Hold Shift to sprint — watch the stamina bar (bottom left).
- Space passes to the best-placed teammate; click the pitch to pass toward that spot.
- X shoots at the far goal. Aim for the corners — a central shot is a keeper's ball.
- The keeper reads shots and dives; defenders press and tackle. Score, survive the two minutes, hear the full-time whistle.
- HUD: scoreboard top left/right, match clock top centre (1st/2nd half), shots counter, stamina bar.
- P pauses; Space or click kicks off and starts a rematch after full time.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Local measurement: `node --check` passes on all 7 source modules; full-match simulations (seeds 1–42) end 0-0 to 2-1 with the clock reaching 0:00 and FULL TIME; `MAKEFUN_OUTPUT_DIR=out node main.ts` exits 0, dossier.json 445,161 bytes (< 1.5 MiB); 4 real rendered screenshots 1280x720, 54–90 KB each. Fee $0 (no_entry_fee).

## Layout

- `main.ts` — entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `game/index.html` — the page; `game/src/` — the game, one file per job (`config`, `random`, `world`, `render`, `input`, `shots`, `main`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — real renders of this game's own code

Built for the [make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
