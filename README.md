# GALIGA REDUX

An original, from-scratch homage to the 1981 arcade classic *Galaga* — a vertical
formation shooter. **No original assets are used**: every sprite, sound, star and
font glyph is generated procedurally in code. Plays on desktop (keyboard) and
mobile (on-screen joystick + fire button).

### ▶ Play online <a href="https://galiga-redux.vercel.app" target="_blank" rel="noopener noreferrer">HERE</a>

*(Works on phones too — add it to your home screen for fullscreen play. Tip: turn your sound on.)*

<p align="center">
  <a href="https://galiga-redux.vercel.app" target="_blank" rel="noopener noreferrer">
    <img src="screenshot.png" alt="GALIGA REDUX gameplay — the enemy formation with a squadron diving on the player" width="320">
  </a>
</p>

- **Repo:** https://github.com/hgardneriv/galiga-redux

> This is a tribute, not a copy. *Galaga* is a trademark of its respective owner;
> this project is not affiliated with or endorsed by them. The name and all art
> are deliberately original.

---

## Quick start

Zero-dependency static site — just serve the folder:

```bash
cd galiga-redux
python3 -m http.server 8123
# open http://localhost:8123
```

Any static server works. `file://` mostly works but a server is recommended so
audio/touch behave.

## Controls

| Action | Desktop | Mobile |
| ------ | ------- | ------ |
| Move left / right | ← / → or A / D | Joystick (bottom-left) |
| Fire | Space (hold) | FIRE button (bottom-right) |
| Start / continue | Enter | Tap screen or FIRE |

You can have **2 shots on screen at once** (4 as a dual fighter), like the
original — fire timing matters.

---

## Gameplay (what's modelled on the original)

- **The formation** — 40 enemies: 4 boss Galaga, 16 butterflies (Goei), 20 bees
  (Zako), in the classic layout, with a gentle "breathing" sway/scale.
- **Swooping entrances** — enemies stream in along curved Bézier paths and peel
  into their formation slots.
- **Dive-bombing runs** — enemies leave the formation to attack, then loop back
  to the top and re-dock. Bosses can dive with up to two butterfly escorts.
- **The tractor beam / capture** — a boss descends and fires a beam to **capture**
  your fighter. The captured ship rides **piggyback on top of** the captor. Shoot
  the captor (it takes 2 hits) and the freed ship flies down and docks → a
  **dual fighter** (double firepower, wider hitbox). The captive is only
  vulnerable once perched on a settled captor — never mid-abduction.
- **Challenging stages** — every 4th stage from stage 3 (3, 7, 11, …): 8 waves of
  5 fly through on curved paths, never shoot, never collide. Hit all 40 for a
  **PERFECT** +10,000 bonus. Includes 2-hit boss waves.
- **Scoring** — bees 50 / 100 (diving), butterflies 80 / 160, bosses 150 / 400,
  captured-ship rescue 1500, dual-dock 1000. Extra life at 20,000. High score
  persists in `localStorage` (`galiga_hi`).
- Scrolling twinkling **star field**, **stage flags** (bottom-right, denominated
  50/30/20/10/5/1), `1UP` / `HIGH SCORE` HUD, and player-life icons.

---

## Difficulty progression (designed, not incidental)

Early stages are a gentle on-ramp; difficulty climbs steadily. All of it comes
from a single function, **`computeDifficulty(stage)`** (~line 415 in `game.js`),
recomputed each stage into the global `curDiff`. To retune the game, change the
numbers there — nothing else needs to move.

| Concern | Field(s) | Behaviour |
| --- | --- | --- |
| Formation assembles faster | `entrySpeed`, `entryStagger`, `entryGroupGap` | enemies fly in faster & with less gap each stage (so you can't clear before setup) |
| Dives get faster/more | `diveSpeed`, `maxDivers` (1→3), `cadence` | more, faster divers as stages climb |
| Corner safe-zones early | `edgePad` (dives), `bulletPad` (shots) | stages 1-2 keep dives/shots out of the corners; the safe band shrinks to ~0 by ~stage 10 |
| Shooting fades in | `canShoot` (stage ≥ 2), `shooterFrac`, `shotsPerDive`, `aimError`, `bulletSpeed` | **stage 1 silent**; from stage 2 only a *fraction* of divers fire, each a *single sloppy* shot; shooter count, shot count and accuracy all ramp up |
| Challenge speed | `challengeSpeed` | fly-through speed nudges up each challenge stage |

Capture rules (in `pickDivers`, ~line 551): **never in stage 1**; from stage 2 on,
**at most one capture attempt per stage** (`captureUsedThisStage` latch), always by
a boss, never against a dual fighter, and only one captive can exist at a time.

Tuning tips:
- "Too hard at stage N" → lower `diveSpeed`/`maxDivers`/`shooterFrac` ramps, or
  raise the stage thresholds.
- "Captures too rare/common" → the `Math.random() < 0.55` roll in the capture
  branch of `pickDivers`.
- "Challenge too easy/hard" → `buildChallengePath` (path shape/off-centre bias),
  the `types` array in `setupChallenge` (how many 2-hit boss waves), and
  `challengeSpeed`.

---

## Architecture (`game.js`, single file, ~1200 lines)

Plain HTML5 `<canvas>` (internal resolution **224×288**, the arcade portrait
size, CSS-scaled to fit) + vanilla JS + Web Audio. No build, no deps. One
`requestAnimationFrame` loop → `update(dt)` then `draw(time)`.

**Code map** (section banners are `// ----` comments in the file):
- **canvas / fit** — `fit()` scales the canvas. On touch devices it reserves a
  bottom band (`TOUCH_DEVICE`) so the play area sits **above** the thumb controls.
- **sprite maker / art** — `makeSprite(rows, pal, scale)` turns char-grid strings
  + a palette into an offscreen canvas. All sprites in `SPR` (player, bee,
  butterfly, boss, bossHurt, captive).
- **audio engine** — `audioInit`, `tone`, `noise`, and the `SFX` map. Created
  lazily on first input (autoplay policy). The `webkitAudioContext` reference is
  an intentional Safari/iOS fallback (the lone TS lint warning — leave it).
- **starfield** — `STARS`, `updateStars`, `drawStars`.
- **pixel text** — `FONT` (5×7 bitmap glyphs) + `text(str,x,y,scale,color,align)`.
  Banners auto-fit their scale so long strings don't overflow 224px.
- **flight paths** — `cubic`/`sampleChain` (Bézier → point list), entrance
  generators (`ENTRANCES`), `buildDivePath` (clamped to `edgePad`),
  `buildChallengePath` (off-centre, side-alternating), `followPath`.
- **game state** — globals + `computeDifficulty` + `makeFormation` (the 40-slot
  layout) + `newPlayer`.
- **stage setup** — `startStage` (resets per-stage flags, picks normal vs
  challenge), `setupNormal`, `setupChallenge`. Enemies are queued in
  `spawnQueue` with staggered times and added to the live `enemies` array by
  `pumpSpawns` when their time comes (they start in `wait` only conceptually —
  do NOT also push them into `enemies` at build time; that was an early dup bug).
- **diving AI** — `pickDivers` (capture vs escort-dive vs ordinary divers),
  `launchDive` (tags each diver as a shooter or not).
- **capture sequence** — `startCapture` → `beginCapturePull` → lift → rescue.
- **update/render** — `update(dt)` per-state, `updateEnemies`/`updateBullets`/
  `updateRescuers`/`updateExplosions`/`reconcileCaptureState`, then `draw`.

**Game state machine** (global `state`): `title` → `play` → (`dead` |
`stageclear` | `challengeresult`) → … → `gameover`. Stage banners flash during
`play`.

**Enemy state machine** (per-enemy `e.state`):
`wait` → `enter` (flying entrance) → `dock` (gliding to slot) → `form` (breathing
in formation) → `dive` (attack run) → `reenter`/`dock`. Challenge enemies use
`fly` (harmless flythrough). Capture states: `capDive` → `beam` → `lifting` →
`capReturn`.

**Capture sequence in detail** (the trickiest part — guard it carefully):
1. `startCapture(boss)` — boss dives to hover above the player; `captureActive=true`.
2. `beam` state emits the cone; if the player is inside it, `beginCapturePull`
   sets `player.captured=true`, `player.alive=false`, creates `boss.captiveShip`.
3. `lifting` — the captive rises to perch on top of the boss; on completion
   `loseLifeAfterCapture()` costs a life and respawns the player.
4. `capReturn` — boss carries the captive back to formation (`form`).
5. Rescue: shoot the captor (body is hit **before** the piggyback captive in
   `updateBullets`, so a rising shot frees rather than destroys the ship). The
   freed ship becomes a `rescuers[]` entry that flies down and docks → `dual`.
6. **Safety nets:** `checkStageEnd` waits for `rescuers` to finish docking (so a
   last-enemy rescue isn't discarded); `reconcileCaptureState()` runs every frame
   and clears any orphaned capture state / hands the player their next ship, so
   the sequence can never permanently hang.

---

## Testing (headless, with screenshots)

There is no test runner in the repo; verification is done ad-hoc with Playwright
driving a headless Chromium against the local server. Pattern used during
development:

1. Serve locally: `python3 -m http.server 8123`.
2. Install Playwright in a scratch dir (`/tmp`) and `npx playwright install chromium`.
3. Drive the page, read pixels, screenshot, assert.

**Debug-hook convention:** internal state (`state`, `enemies`, `player`,
`curDiff`, …) is NOT exposed on `window` in the shipped build. To inspect/drive
it, temporarily add a `window.__G = { ... }` object right after the final
`requestAnimationFrame(frame);` with getters/helpers you need (e.g. `goStage(n)`,
`forceCapture()`, `diffFor(s)`), run the test, then **remove the hook before
committing**. Top-level `let`/`const` are not global properties, which is why the
hook is needed. Always finish with a smoke test that asserts `typeof window.__G
=== 'undefined'` and no console/page errors.

Minimal example:

```js
import pkg from '/tmp/node_modules/playwright/index.js';
const { chromium, devices } = pkg;
const b = await chromium.launch();
const p = await b.newPage({ viewport:{width:448,height:576}, deviceScaleFactor:2 });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8123/index.html', { waitUntil:'networkidle' });
await p.keyboard.press('Enter');           // start
await p.waitForTimeout(2000);
await p.screenshot({ path:'/tmp/shot.png' });
await b.close();
```

For mobile checks use `chromium.devices['iPhone 13']` contexts; synthesize touch
on `#stick`/`#fire` via `TouchEvent` in `page.evaluate`.

---

## Deploying

Static site, no build. The repo is linked to a Vercel project under the
**`hgardnerivs-projects`** team (CLI auth required). Standard release flow:

```bash
git add -A && git commit -m "…"          # (end commits with the Co-Authored-By trailer)
git push                                   # GitHub: origin/main

vercel deploy --prod --yes --scope hgardnerivs-projects
```

Notes:
- The team `--scope` is required (non-interactive deploys won't pick a default).
- `galiga-redux.vercel.app` is the production alias; verify after deploy with
  `curl -s -o /dev/null -w "%{http_code}" https://galiga-redux.vercel.app/`.
- `game.js` is served with `Cache-Control: must-revalidate` (see `vercel.json`),
  so a normal reload picks up new builds; hard-refresh if a phone cached it.
- `.vercel/` (project link/IDs) is gitignored — do not commit it. No secrets
  exist in this project.

## Files

- `index.html` — page shell, canvas, CRT overlay, mobile-control CSS.
- `game.js` — the entire game (sprites, audio, AI, flight paths, render loop).
- `vercel.json` — minimal static-hosting config + cache header.
- `.gitignore` — ignores `.vercel`, `node_modules`, logs, `.DS_Store`.

## Known gotchas / history

- **Mobile controls** are DOM overlays (`#touch`/`#stick`/`#fire`) created in JS,
  shown only during play via `style.display='block'` — must be `'block'`, not
  `''` (which falls back to the stylesheet's `display:none`). The play area is
  shrunk above a reserved control band on touch devices.
- **Capture hang** (fixed): if the captive was cleared mid-abduction the boss
  froze forever. Fixed by making the captive unshootable mid-lift, completing the
  lift on a timer, and the `reconcileCaptureState()` watchdog. Keep these intact.
- **Spawn dup** (fixed): formation enemies must live only in `spawnQueue` until
  `pumpSpawns` adds them once — don't also seed them into `enemies`.
- The single TypeScript lint warning about `webkitAudioContext` is expected and
  intentional (cross-browser audio fallback).
