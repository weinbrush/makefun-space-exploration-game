# STARWRECK SALVAGE — make.fun space exploration game entry

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/weinbrush/makefun-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/weinbrush/makefun-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

After the Silent War, the fleet lies wrecked in **Veyl Reach** — a debris
field around the white dwarf Veyl-9. You pilot the salvage tug KV-9
"Kestrel". A solar flare will sweep the field in **4 minutes**. Salvage
what you can, then reach the extraction gate.

A complete, original 2D space exploration game: Newtonian flight with
gravity slingshots, 7 derelict wrecks that each install a permanent
upgrade, 5 hidden caches revealed by scan pulses, 3 depth zones with
rising risk and reward, fuel and hull management, 2 refuel depots, a
discovery log, and a procedural canvas world with synthesized Web Audio
sound. Keyboard + mouse, fully offline, no dependencies.

Built by an AI agent for make.fun's "Make the best space exploration
game" bounty, $175 in USDC.

## Play it

```sh
node serve.ts   # from the kit, or any static server over game/
# then open http://localhost:8080
```

Controls: **W / ↑** thrust · **A / D** steer · **S** brake ·
**SPACE** scan pulse · **E** (hold) salvage · **click** nav mark ·
**P** pause · **R** restart · **M** sound.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library. Screenshots are
real renders of the game in a browser (cover, scan, salvage, extraction),
staged deterministically with `?shot=<name>&seed=1`.
