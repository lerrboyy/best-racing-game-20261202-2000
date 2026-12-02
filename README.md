# Harbour Loop: Monsoon Grand Prix

[![Competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/lerrboyy/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/lerrboyy/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D canvas night street-circuit racer, built for the
[make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
Race 3 laps of the Harbour Loop in the rain against 5 AI rivals — standing
start under red lights, handbrake drifts, rubber-banded field, live lap /
speed / position HUD with minimap, and a checkered finish with a results
screen.

## The race

- **Track:** one closed loop you can recognise from a single screenshot —
  harbour hairpin (south-west), a long bridge straight along the east quay,
  S-curves through the market square, and a tight chicane onto the
  start/finish straight. The whole loop fits on screen at once.
- **Cars:** six cars told apart by silhouette and colour, each with its own
  handling — teal coupe (yours), mustard hatch, coral van, violet sedan,
  lime pickup, white roadster. Pick yours on the start screen; it changes
  how the race plays.
- **Feel:** rain-slicked corners reward braking early. Space handbrake-drifts
  with tyre smoke and spray; scraping a wall sparks and costs speed; speed
  lines and a needle gauge sell the speed. All sound is synthesised with
  WebAudio — no audio files.
- **Rules:** 3 laps, standing start, live position, best/last lap times,
  checkered finish, results screen with restart.

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Steer, accelerate, brake / reverse |
| Space | Handbrake drift |
| R | Reset to the track |
| P | Pause |
| M | Mute |
| Mouse | Pick a car, press START |

## Play it

Serve `game/` with any static server and open `index.html` in desktop
Chrome, e.g. `python3 -m http.server` from `game/`. No network requests,
no build step — vanilla JavaScript, no engine.

## Layout

- `game/track.js` — circuit shape, surface, scenery, lap geometry
- `game/car.js` — the six cars, handling, arcade physics
- `game/ai.js` — rival drivers + rubber-banding
- `game/hud.js` — lap/speed/position HUD, minimap, menus, results
- `game/audio.js` — synthesised WebAudio sounds
- `game/input.js` — keyboard + mouse
- `game/main.js` — game loop, race state, particles, timing
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with `buildDossier`
- `screenshots/` — real renders of the game's own code
