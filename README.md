# Spike Beach

An original 2v2 arcade beach volleyball game for the browser, built with React Three Fiber and Rapier physics.

## Play

```bash
npm install
npm run dev        # http://localhost:5173
```

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` / arrows | Move. While hitting, they aim: `W` deep, `S` short (tip), `A`/`D` down the line |
| `J` / `Space` | Pass, set, or spike (spike when in the air). On serve: toss, then jump-serve |
| `K` | Jump: block at the net, or spike approach |
| `L` / `Shift` | Dive |
| `Esc` | Pause |

Gamepads work too: stick to move, A to hit, B to dive, X/Y to jump.

**How a rally works:** the ball shows a **yellow ring** where it will land. Run there and press `J` just before it arrives.
Your partner sets you near the net, where a **white pad** appears. Press `K` when it flashes **green**, then `J` at the top of your jump.
Every touch gets a timing grade (`PERFECT` / `GOOD` / `EARLY` / `LATE`) that sets the ball's speed and accuracy.
Scoring is rally-point, first to 7/11/15/21, and you must win by 2.

## How it's built

| Piece | Tool | Where |
| --- | --- | --- |
| Athletes (jointed rig, swappable hair and visor, per-team colours), ball, palms, umbrellas, ref stand, net posts, surfboards, coolers | **Blender 5.3**, scripted with bpy and run headless, exported to GLB | [tools/blender/build_assets.py](tools/blender/build_assets.py) → `public/models/`, source `.blend` in `assets/source/` |
| Ball physics: net, tape, poles, block hands, sand contact events | **@react-three/rapier**. Physics is stepped manually in lockstep with the game logic, so AI timing and trajectory prediction match the real ball exactly | [src/scene/GameLoop.jsx](src/scene/GameLoop.jsx), [src/game/physicsMath.js](src/game/physicsMath.js) |
| Hit sparks, spike bursts, sand puffs, perfect-touch bursts, confetti | **pixelfx** sprite sheets (recoloured to sand and sky blue) played as billboards | `public/fx/`, [src/scene/FX.jsx](src/scene/FX.jsx) |
| All SFX, music loop, ocean ambience | Synthesized with numpy and mastered with **librosa** (trim, onset detection for zero-latency hits, RMS normalisation, beat tracking that drives the crowd bounce) | [tools/audio/make_sfx.py](tools/audio/make_sfx.py) → `public/audio/` |
| "How to play" clip on the title screen | **Manim**, drawn with the game's real ballistic arcs | [tools/manim/howto.py](tools/manim/howto.py) → `public/howto.mp4` |

To rebuild the assets:

```bash
npm run assets:models   # needs Blender 5.3 at the default install path
npm run assets:audio    # needs numpy, scipy, librosa (and ffmpeg for the mp3)
npm run assets:howto    # needs manim
```
