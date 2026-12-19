# best-flight-game-20261219-1200

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/keigorou1999-arch-ai/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/keigorou1999-arch-ai/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Ice Mail** is a flight game about an Arctic air post. You fly the Tern K-2, a fictional ski plane, for the Halde Air Post across a made-up Svalbard-style island group. Each sortie has a different goal:

| Sortie | Goal | Fuel loaded |
|---|---|---|
| Morning Mail | Fly 8.3 km to the Kvitness plateau strip (160 m up), then land and stop | 26 L |
| Serum Drop | Drop 3 crates on parachutes onto the Mosshamn targets, flying low and slow | 18 L |
| Fjord Survey | Fly through 8 gates in the Ravn Fjord, in order, within 3 minutes | 14 L |
| Last Light Medevac | Land at the 560 m camp strip, then get home before sunset (10 min) | 22 L |

- **The flight model** runs at 120 Hz. Lift depends on angle of attack, and the wing stalls past 15°. Drag grows with lift and flaps, the propeller pulls less as speed builds, and a 17 kt north-westerly wind blows across the islands.
- **Fuel** burns with the throttle setting. The dispatch slip shows, as you fly, how many litres you need to reach the next objective. You can stop on a strip with the engine idling to buy fuel at 15 kr/L, but the clock keeps running.
- **Damage** comes from hard landings, landing off a strip and overspeed. A crash states what happened, for example "Right wingtip struck the ground at 74 kt". Each touchdown is scored on sink rate, speed and distance from the centre line: GREASED, SMOOTH, FIRM or HARD.
- **The instrument panel** has airspeed, attitude, altimeter, heading, vertical speed and fuel/RPM gauges. Below them are readout plates and warning lamps for stall, terrain, low fuel and brakes.

Everything is drawn in code: the terrain, the aircraft, the instruments, the chart and the engine sound (synthesised with Web Audio). The only library is three.js, vendored as a single minified file. No assets are loaded over the network.

## Controls

W/S or ↑/↓ pitch · A/D or ←/→ roll · Q/E rudder · Shift/Ctrl or mouse wheel throttle · F flaps · B ski brakes · Space drop crate · M mouse yoke · C chase/cabin view · P pause

## Run it

```sh
node serve.ts                                   # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # write the hand-in (game/, screenshots/, dossier.json)
```

## Layout

- `game/src/flight.js` — flight model, touchdown judging, crash reasons
- `game/src/terrain.js` — height field, fjord, strip basins, faceted mesh
- `game/src/instruments.js` — the panel gauges
- `game/src/missions.js` — the four sorties, referee and pay sheet
- `game/src/shots.js` — staged screenshot scenes (`?shot=approach|gates|drop|board|debrief`)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
