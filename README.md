# Senja Archipelago Mail Run

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/ALENSALIM/senja-archipelago-mail-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/ALENSALIM/senja-archipelago-mail-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original, complete flight game for the [make.fun](https://make.fun) "best
flight game" bounty. You pilot a bright red-and-cream floatplane delivering
mail across a tropical archipelago at golden hour — *senja* is Indonesian for
dusk.

## The delivery

- Take off from the marked **water runway** beside Home Island's stilt village
  and lighthouse, then fly through **8 glowing mail rings** (alternating gold
  and teal) arcing island to island: Palm Cay, Twin Peaks, Coral Isle, smoking
  Mount Senja, Lagoon Isle and South Atoll. A beacon column of light and a
  bobbing mail sack always mark the next ring.
- After the last ring, splash down gently on the water runway to finish.
  Landing grades — **Smooth / Firm / Splashy** — earn up to three stars.
- A real flight model: throttle, pitch, roll and rudder, a gentle **stall**
  with nose drop and warning when too slow, crash detection on terrain and
  fast or steep water impacts, and safe splashdowns you can take off from
  again.
- **Chase camera** by default; **C** toggles a **cockpit view** with a lit
  instrument panel — airspeed, artificial horizon, altitude and climb gauges
  with live needles, a compass tape and a throttle bar. The HUD always shows
  altitude, speed, heading, rings collected, timer and a minimap.
- Title screen with route map and controls, pause, mute, restart, win and
  crash screens. WebAudio synth only: engine hum tied to throttle, wind, ring
  chime arpeggios, splash and a success fanfare — no audio files.

## Controls

| Keys | Action |
| --- | --- |
| W / S or Shift / Ctrl | Throttle up / down |
| ↑ / ↓ | Pitch |
| ← / → or A / D | Roll |
| Q / E | Rudder |
| C | Chase / cockpit camera |
| P or Esc | Pause |
| M | Mute |
| R | Restart |
| Mouse drag | Look around |

## Running it

Open `game/index.html` in a desktop browser — plain static files, no network,
no libraries. The world is a low-poly 3D scene rendered in raw WebGL with a
2D canvas overlay for the HUD and cockpit. Add `?seed=<n>` for a different
seeded layout of palms and clouds.

`main.ts` (Node 22) packages the game and screenshots and writes the dossier
with the vendored make.fun library in `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
