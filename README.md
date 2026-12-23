# LOWTIDE — the tide redraws the track every lap

[![bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/aditisstillalive/mkfn-kart_lowtide_1223/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/aditisstillalive/mkfn-kart_lowtide_1223/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original kart racer on a tidal flat, entered in the make.fun bounty
[Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

The water level changes every lap. On a low-tide lap the sandbars rise out of the water and turn into
shortcuts; on a high-tide lap they drown and the long way round is the only way. Wet sand slows you,
hard sand grips, and shallow water sprays and drifts long.

## Play

```
node serve.ts        # then open http://localhost:8080
```

Arrows / WASD steer and throttle, Space or Shift to drift (hold through a corner to charge sparks),
X or E to fire the held item, C switches camera (CHASE / LOW behind the kart / TIDE VIEW), R
restarts, Esc pauses. Past the line a FINISH camera turns round to watch the chasers come in.

The race is drawn in 3D with raw WebGL (no libraries, nothing loaded from the network); where WebGL
is unavailable it falls back to a top-down view of the same race. `npm test` runs the rules tests
(laps through checkpoint gates, tide and sandbars, items).

## Hand-in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed, see LICENSE.
