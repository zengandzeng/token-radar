# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zengandzeng/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zengandzeng/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that ranks pre-token DeFi protocols by the value a token would carry if one launched today, and shows a reader how to farm each one. An entry for make.fun's token-radar-01 bounty: build the best token launch radar.

## What it does

`main.ts` reads the sealed DefiLlama snapshot (`/input/snapshot.json`, 758 protocols as of 2026-11-14), scores every pre-token protocol, and writes:

- `board.json` — the ranked board (198 rows: all 40 watchlist protocols plus every other rankable pre-token protocol), with the fitted curve, its validation, and the launch odds in the top-level `model` block
- `data.js` — the same board in compact form for the dashboard
- `dashboard/` — a static page (no network): sortable and filterable board, a detail view per protocol with its value breakdown and farm plan, a live-token view, and a model page
- `screenshots/` — the board, a detail view, and a filtered view
- `dossier.json` — written with the vendored make.fun library

## The model (`radar-9`)

The implied value follows only from the snapshot's own figures. Nothing is hardcoded by name:

```
log(mcap) = a + b * log(TVL)                  (least squares, fitted on every run)
implied   = exp(a + b * log(TVL))
expected  = implied * growth * maturity * breadth * odds
```

- The curve is fitted on the token protocols that already trade (CEX and Bridge rows left out). On this snapshot the fit is `log(mcap) = 8.15 + 0.45 * log(TVL)` (R² 0.13, 113 comps).
- Growth is the seven-day TVL change, clamped to −60%…+120% and weighted at 0.4.
- Maturity rises from 0.55× to 1.00× over three years with no token; an unknown age counts as 365 days.
- Breadth adds 1% per extra chain, capped at 1.08×.
- Launch odds are the cohort's own rate: the share of dated protocols in the same age bucket that already record a token (25% under 180 days, rising to 82% past 1,100 days).

Wrapped, staked and bridged products of tokens that already trade are left out of the board: they are not launches waiting to happen. A protocol is said to record no token, never to have none.

## Run it

```
node main.ts
```

The grader mounts the sealed snapshot at `/input/snapshot.json` and reads the board from `/output/board.json`. To run it locally against a snapshot file:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

Node 22.18+ (or newer), standard library only — no install, no network. Each run takes about a second and writes identical bytes twice.

## License

MIT — see LICENSE.
