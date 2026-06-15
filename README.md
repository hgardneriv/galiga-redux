# GALIGA REDUX

An original, from-scratch homage to the 1981 arcade classic *Galaga* — a vertical
formation shooter. **No original assets are used**: every sprite, sound, star and
font glyph is generated procedurally in code. Plays on desktop (keyboard) and
mobile (on-screen joystick + fire button).

## Play it locally

It's a zero-dependency static site — just serve the folder:

```bash
cd galiga-redux
python3 -m http.server 8123
# then open http://localhost:8123
```

(Any static server works — `npx serve`, etc. Opening `index.html` via `file://`
mostly works too, but a server is recommended so audio/touch behave.)

## Controls

| Action | Desktop | Mobile |
| ------ | ------- | ------ |
| Move left / right | ← / → or A / D | Joystick (bottom-left) |
| Fire | Space (hold) | FIRE button (bottom-right) |
| Start / continue | Enter | Tap screen or FIRE |

You can have **2 shots on screen at once** (4 as a dual fighter), just like the
original — fire timing matters.

## What's faithful to the original

- **The formation** — 40 enemies: 4 boss Galaga, 16 butterflies (Goei), 20 bees
  (Zako), in the classic layout, with the gentle "breathing" sway.
- **Swooping entrances** — enemies stream in along curved flight paths and peel
  into their formation slots.
- **Dive-bombing runs** — enemies leave the formation to attack, dropping bullets,
  then loop back. Bosses dive with butterfly escorts.
- **The tractor beam** — a boss can descend and fire its beam to **capture** your
  fighter. Destroy that boss while it holds your ship to **rescue** it and gain a
  **dual fighter** (double the firepower). Shoot the captured ship by mistake and
  it's lost.
- **Challenging stages** — every 4th stage from stage 3 (3, 7, 11, …) is a bonus
  round: 8 waves of 5 fly through in patterns, never shooting. Hit all 40 for a
  **PERFECT** 10,000-point bonus.
- **Scoring** — bees 50 / 100 (diving), butterflies 80 / 160, bosses 150 / 400,
  rescue bonus 1500, dual-dock 1000. Extra life at 20,000. High score persists in
  `localStorage`.
- The scrolling twinkling **star field**, the **stage flags** (bottom-right), the
  `1UP` / `HIGH SCORE` HUD and the player-life icons.

This is a tribute, not a copy. *Galaga* is a trademark of its respective owner;
this project is not affiliated with or endorsed by them.

## Tech stack

Plain HTML5 `<canvas>` + vanilla JavaScript + the Web Audio API. No build step,
no framework, no dependencies — which is exactly why it deploys to static hosting
(e.g. Vercel) with no configuration.

## Files

- `index.html` — page shell, canvas, CRT overlay, mobile-control styles
- `game.js` — the entire game (sprites, audio, AI, flight paths, render loop)
- `vercel.json` — minimal static-hosting config

## Deploying to Vercel

When you're ready (it's a static site, so no build is needed):

```bash
npx vercel        # preview deployment
npx vercel --prod # production
```
