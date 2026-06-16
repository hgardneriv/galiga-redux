/* =========================================================================
   GALIGA REDUX — an original homage to the 1981 arcade classic, from scratch.
   Vertical formation shooter: swooping entrances, dive-bombing runs, the
   signature boss tractor-beam capture + rescue -> dual-fighter, and the
   challenging bonus stages. Every sprite, sound and star is generated in
   code. No original assets are used.
   ========================================================================= */
'use strict';

// ---------------------------------------------------------------- canvas / fit
const W = 224, H = 288;                 // classic Galaga arcade resolution (portrait)
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

// On touch devices the thumb controls occupy the bottom of the screen, so we
// shrink the play area to sit ABOVE them — the player ship (anchored to the
// canvas bottom edge) then never hides behind the joystick / fire button.
const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
function fit() {
  let availW = window.innerWidth, availH = window.innerHeight;
  const wrap = document.getElementById('wrap');
  if (TOUCH_DEVICE) {
    // reserve a band matching the control footprint (joystick: ~6vmin + 36vmin)
    const band = Math.min(window.innerWidth, window.innerHeight) * 0.44 + 16;
    availH = Math.max(window.innerHeight - band, window.innerHeight * 0.5);
    wrap.style.bottom = 'auto';
    wrap.style.height = availH + 'px';
  }
  const s = Math.min(availW / W, availH / H);
  cv.style.width = (W * s) + 'px';
  cv.style.height = (H * s) + 'px';
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 100));
fit();

// ---------------------------------------------------------------- math helpers
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- sprite maker
// rows: array of strings, each char is a palette key. '.' / ' ' = transparent.
// ragged rows are tolerated (missing / unknown chars are simply skipped).
function makeSprite(rows, pal, scale) {
  scale = scale || 1;
  let w = 0; for (const r of rows) w = Math.max(w, r.length);
  const h = rows.length;
  const c = mkCanvas(w * scale, h * scale);
  const g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (!col) continue;
      g.fillStyle = col; g.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  c.cx = c.width / 2; c.cy = c.height / 2;
  return c;
}

// ---------------------------------------------------------------- sprite art
const PLAYER_ROWS = [
  '.......WW.......',
  '.......WW.......',
  '......WRRW......',
  '......WRRW......',
  '...W..WWWW..W...',
  '..WW..WRRW..WW..',
  '.WWW..WWWW..WWW.',
  '.WWW.WWRRWW.WWW.',
  'WWWWWWWWWWWWWWWW',
  'WWWWW.WWWW.WWWWW',
  '.WW....WW....WW.',
];
const PLAYER_PAL = { W: '#e8eefc', R: '#ff3b30' };

const BEE_ROWS = [
  '..B........B..',
  '...B......B...',
  '....YY..YY....',
  '..Y.YBBBBY.Y..',
  '.YYYBYBBYBYYY.',
  '.YBBBBBBBBBBY.',
  '..YBWBBBBWBY..',
  '...BBBBBBBB...',
  '..Y.BB..BB.Y..',
  '.Y...B..B...Y.',
];
const BEE_PAL = { B: '#3a6bff', Y: '#ffd23b', W: '#ffffff' };

const BUT_ROWS = [
  '..R........R..',
  '...RR....RR...',
  '.RRRRWWWWRRRR.',
  'RRRWWWWWWWWRRR',
  'RRWWRRRRRRWWRR',
  '.RWWRRRRRRWWR.',
  '..RRRWWWWRRR..',
  '...RR.WW.RR...',
  '..R...WW...R..',
  '.R....RR....R.',
];
const BUT_PAL = { R: '#ff3b4e', W: '#ffe8ec' };

const BOSS_ROWS = [
  '..G........G..',
  '...G......G...',
  '....GGGGGG....',
  '..GGCCCCCCGG..',
  '.GGCBWWWWBCGG.',
  '.GCBWBBBBWBCG.',
  'GGCBWBGGBWBCGG',
  'GCCBBWCCWBBCCG',
  '.CCGGB..BGGCC.',
  '..CC.B..B.CC..',
  '.G.C..GG..C.G.',
];
const BOSS_PAL_FULL = { G: '#37d871', C: '#2f7bff', B: '#173a8c', W: '#dff0ff' };
const BOSS_PAL_HURT = { G: '#9b6bff', C: '#5a3bff', B: '#2a1a6a', W: '#e9dfff' };

const SPR = {};
function buildSprites() {
  SPR.player = makeSprite(PLAYER_ROWS, PLAYER_PAL, 1);
  SPR.bee = makeSprite(BEE_ROWS, BEE_PAL, 1);
  SPR.butterfly = makeSprite(BUT_ROWS, BUT_PAL, 1);
  SPR.boss = makeSprite(BOSS_ROWS, BOSS_PAL_FULL, 1);
  SPR.bossHurt = makeSprite(BOSS_ROWS, BOSS_PAL_HURT, 1);
  // captured fighter: player tinted blue/green, shown hanging under a boss
  SPR.captive = makeSprite(PLAYER_ROWS, { W: '#7fe0a0', R: '#1c6b3a' }, 1);
}
buildSprites();

const SPRITE_OF = e => e.type === 'bee' ? SPR.bee
  : e.type === 'butterfly' ? SPR.butterfly
  : (e.hp > 1 ? SPR.boss : SPR.bossHurt);

// ---------------------------------------------------------------- audio engine
let AC = null, noiseBuf = null, musicOn = true;
function audioInit() {
  if (AC) return;
  AC = new (window.AudioContext || window.webkitAudioContext)();
  noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function tone(freq, dur, type, gain, slideTo, t0) {
  if (!AC) return;
  const t = AC.currentTime + (t0 || 0);
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t + dur);
  g.gain.setValueAtTime(gain || 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(AC.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, cutoff, gain, t0, type) {
  if (!AC) return;
  const t = AC.currentTime + (t0 || 0);
  const src = AC.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = 0.7 + Math.random() * 0.6;
  const f = AC.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = cutoff;
  const g = AC.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  src.connect(f); f.connect(g); g.connect(AC.destination);
  src.start(t); src.stop(t + dur + 0.05);
}
const SFX = {
  shoot() { tone(880, 0.12, 'square', 0.12, 180); tone(1600, 0.05, 'sine', 0.05, 600); },
  dive()  { tone(300, 0.3, 'sawtooth', 0.12, 900); },
  killBee()  { tone(420, 0.16, 'square', 0.18, 90); noise(0.14, 1800, 0.18); },
  killBut()  { tone(520, 0.18, 'square', 0.2, 110); noise(0.16, 2000, 0.2); },
  killBoss() { tone(180, 0.4, 'sawtooth', 0.26, 60); noise(0.4, 1200, 0.28); tone(360, 0.2, 'square', 0.1, 90, 0.05); },
  hit()    { tone(140, 0.5, 'sawtooth', 0.3, 40); noise(0.5, 700, 0.3); },
  beam()   { for (let i = 0; i < 8; i++) tone(300 + i * 90, 0.18, 'sine', 0.07, 200 + i * 60, i * 0.06); },
  capture(){ tone(200, 0.6, 'sine', 0.2, 1400); tone(400, 0.6, 'sine', 0.12, 2200, 0.05); },
  rescue() { tone(523, 0.12, 'square', 0.16); tone(659, 0.12, 'square', 0.16, null, 0.12); tone(880, 0.2, 'square', 0.18, null, 0.24); },
  extralife() { [659, 880, 1175].forEach((f, i) => tone(f, 0.14, 'square', 0.18, null, i * 0.1)); },
  coin()   { tone(1175, 0.08, 'square', 0.2); tone(1568, 0.14, 'square', 0.2, null, 0.08); },
  stage()  { tone(440, 0.1, 'square', 0.14); tone(660, 0.14, 'square', 0.14, null, 0.1); },
  flap()   { tone(120, 0.04, 'square', 0.05, 80); },
};

// ---------------------------------------------------------------- starfield
// Galaga's famous scrolling, twinkling star field — drifts on every screen.
const STARS = [];
function buildStars() {
  STARS.length = 0;
  const cols = ['#ffffff', '#9fd0ff', '#ff9f9f', '#fff0a0', '#b0ffd0'];
  for (let i = 0; i < 110; i++) {
    STARS.push({
      x: Math.random() * W, y: Math.random() * H,
      sp: rand(14, 46), col: pick(cols),
      ph: Math.random() * Math.PI * 2, tw: rand(1.4, 4),
    });
  }
}
buildStars();
function updateStars(dt) {
  for (const s of STARS) {
    s.y += s.sp * dt;
    if (s.y > H) { s.y -= H; s.x = Math.random() * W; }
  }
}
function drawStars(time) {
  for (const s of STARS) {
    const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * s.tw + s.ph));
    ctx.globalAlpha = a;
    ctx.fillStyle = s.col;
    ctx.fillRect(s.x | 0, s.y | 0, 1, 1);
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- pixel text
// Tiny 5x7 bitmap font so HUD text stays crisp at the arcade resolution.
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '11110', '10001', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '11110', '10000', '10000', '10000', '11111'],
  F: ['11111', '10000', '11110', '10000', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '11111', '10001', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '11100', '10010', '10001', '10001', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00010', '00100', '01000', '10000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};
function text(str, x, y, scale, color, align) {
  scale = scale || 1; str = String(str).toUpperCase();
  const cw = 6 * scale;
  let px = x;
  if (align === 'center') px = x - (str.length * cw) / 2;
  else if (align === 'right') px = x - str.length * cw;
  ctx.fillStyle = color || '#fff';
  for (const ch of str) {
    const g = FONT[ch];
    if (g) {
      for (let r = 0; r < 7; r++)
        for (let c = 0; c < 5; c++)
          if (g[r][c] === '1') ctx.fillRect(px + c * scale, y + r * scale, scale, scale);
    }
    px += cw;
  }
}

// ---------------------------------------------------------------- flight paths
function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
  const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
  return [x, y];
}
// chain: array of [p0,p1,p2,p3] cubic segments -> flat array of sampled points
function sampleChain(segs, perSeg) {
  const pts = [];
  for (const s of segs)
    for (let i = 0; i <= perSeg; i++) pts.push(cubic(s[0], s[1], s[2], s[3], i / perSeg));
  return pts;
}

// Entrance routes. dir: +1 enters from left side, -1 from right (mirrored).
function entranceBottomLoop(dir) {
  const cx = W / 2, sx = dir > 0 ? -20 : W + 20;
  return sampleChain([
    [[sx, H * 0.6], [cx - dir * 70, H * 0.95], [cx + dir * 5, H * 0.82], [cx + dir * 35, H * 0.55]],
    [[cx + dir * 35, H * 0.55], [cx + dir * 75, H * 0.32], [cx + dir * 5, H * 0.1], [cx - dir * 35, H * 0.16]],
    [[cx - dir * 35, H * 0.16], [cx - dir * 60, H * 0.26], [cx - dir * 30, H * 0.42], [cx, H * 0.38]],
  ], 16);
}
function entranceTopDive(dir) {
  const cx = W / 2, sx = dir > 0 ? W * 0.22 : W * 0.78;
  return sampleChain([
    [[sx, -20], [sx + dir * 8, H * 0.28], [cx - dir * 50, H * 0.5], [cx, H * 0.56]],
    [[cx, H * 0.56], [cx + dir * 60, H * 0.64], [cx + dir * 60, H * 0.3], [cx + dir * 18, H * 0.26]],
    [[cx + dir * 18, H * 0.26], [cx, H * 0.34], [cx - dir * 20, H * 0.4], [cx, H * 0.38]],
  ], 16);
}
function entranceSideSweep(dir) {
  const cx = W / 2, sx = dir > 0 ? -20 : W + 20;
  return sampleChain([
    [[sx, H * 0.22], [cx - dir * 40, H * 0.22], [cx - dir * 20, H * 0.5], [cx + dir * 10, H * 0.5]],
    [[cx + dir * 10, H * 0.5], [cx + dir * 50, H * 0.5], [cx + dir * 50, H * 0.18], [cx + dir * 10, H * 0.2]],
    [[cx + dir * 10, H * 0.2], [cx, H * 0.3], [cx - dir * 10, H * 0.36], [cx, H * 0.36]],
  ], 16);
}
const ENTRANCES = [entranceBottomLoop, entranceTopDive, entranceSideSweep];

// dive attack path from current formation slot down past the player and off-screen.
// The whole path is kept within [pad, W-pad] so early stages leave the corners
// clear; `pad` shrinks over the stages until dives sweep the full width.
function buildDivePath(e) {
  const pad = curDiff.edgePad;
  const cx = (a) => clamp(a, pad, W - pad);
  const sx = e.x, sy = e.y;
  const dir = sx < W / 2 ? 1 : -1;
  const tx = cx((player.alive ? player.x : W / 2) + rand(-20, 20));
  const exitX = cx(W / 2 + dir * (W / 2 - pad) * 0.7);   // funnel toward center early
  return sampleChain([
    [[sx, sy], [sx + dir * 30, sy + 26], [cx(tx - dir * 44), sy + 80], [tx, sy + 130]],
    [[tx, sy + 130], [cx(tx + dir * 22), H - 28], [exitX, H + 6], [exitX, H + 30]],
  ], 14);
}
// challenging-stage flythroughs. Each wave streams along an off-center, curved
// path biased to one side, with the favored side alternating wave to wave, so
// the whole screen must be worked and you can't clear it by holding the centre.
function buildChallengePath(wave) {
  const dir = (wave % 2 === 0) ? 1 : -1;     // +1 favours right, -1 favours left
  const pat = wave % 3;
  const near = dir > 0 ? W + 24 : -24;        // off-screen on the favoured side
  const far = dir > 0 ? -24 : W + 24;
  const off = W / 2 + dir * 50;               // off-centre anchor
  if (pat === 0) {
    // enter top off-centre, swoop to the favoured side, curl back toward centre
    return sampleChain([
      [[off, -24], [off, 80], [off + dir * 22, 130], [off, 178]],
      [[off, 178], [off - dir * 14, 224], [W / 2 - dir * 34, 252], [W / 2 - dir * 34, 312]],
    ], 18);
  }
  if (pat === 1) {
    // sweep in from the favoured side, big horizontal S across, exit far side
    return sampleChain([
      [[near, 64], [off, 56], [off, 150], [W / 2, 150]],
      [[W / 2, 150], [W / 2 - dir * 64, 150], [far + dir * 28, 206], [far, 256]],
    ], 18);
  }
  // weave from top-centre out to the favoured side and back down it
  return sampleChain([
    [[W / 2 - dir * 22, -24], [W / 2 - dir * 22, 92], [off + dir * 18, 122], [off + dir * 18, 172]],
    [[off + dir * 18, 172], [off, 222], [off, 262], [off + dir * 12, 320]],
  ], 18);
}

// advance an entity along its path at `speed` px/frame-second; returns true at end
function followPath(e, speed, dt) {
  let remain = speed * dt;
  const p = e.path;
  while (remain > 0 && e.pi < p.length - 1) {
    const nx = p[e.pi + 1][0], ny = p[e.pi + 1][1];
    const d = dist(e.x, e.y, nx, ny);
    if (d <= remain) { e.x = nx; e.y = ny; e.pi++; remain -= d; }
    else {
      const k = remain / d;
      e.ang = Math.atan2(ny - e.y, nx - e.x);
      e.x += (nx - e.x) * k; e.y += (ny - e.y) * k; remain = 0;
    }
  }
  return e.pi >= p.length - 1;
}

// ---------------------------------------------------------------- game state
const FORM_CX = 112;          // formation centre x
const COL_SP = 16, ROW_SP = 18, FORM_TOP = 40;
const COLS = 10;

let state = 'title';
let stage = 1, score = 0, lives = 3;
let highScore = +(localStorage.getItem('galiga_hi') || 20000);
let enemies = [], pBullets = [], eBullets = [], explosions = [], rescuers = [];
let player = null;
let formSway = 0, formScale = 1, formTimer = 0;
let stateTimer = 0, bannerTimer = 0, banner = '';
let diveTimer = 0;
let spawnQueue = [], spawnClock = 0;
let isChallenge = false, challengeHits = 0, challengeTotal = 0;
let extraAt = 20000, gotFirstExtra = false;
let captureActive = false;    // a boss is currently mid-capture sequence
let captureUsedThisStage = false;  // only one capture attempt per stage (stage 2+)
let curDiff = null;           // per-stage difficulty config (see computeDifficulty)

// Difficulty curve. Stages 1-2 are a gentle floor; everything ramps up steadily
// from there. The formation assembles faster, divers get faster and more
// numerous, and shooting fades in from stage 2 (a few sloppy single shots) to
// frequent/accurate later. `edgePad`/`bulletPad` carve safe corners early on.
function computeDifficulty(s) {
  const t = clamp((s - 2) / 8, 0, 1);          // overall ramp (0 on stages 1-2)
  const post = clamp((s - 3) / 7, 0, 1);       // corner shrink after first challenge
  const sh = clamp((s - 2) / 7, 0, 1);         // shooting ramp from stage 2
  return {
    // formation entry — assembles faster as stages progress
    entrySpeed:    Math.round(lerp(155, 290, t)),
    entryStagger:  lerp(0.12, 0.045, t),       // gap between enemies entering
    entryGroupGap: lerp(0.28, 0.10, t),        // gap between entrance waves
    // diving
    diveSpeed:     Math.round(lerp(92, 178, t)),
    maxDivers:     s <= 2 ? 1 : (s < 5 ? 2 : 3),
    cadence:       lerp(2.8, 1.0, t),          // seconds between dive waves
    edgePad:       s <= 2 ? 54 : Math.round(lerp(48, 2, post)),  // dives keep out of corners early
    // shooting — gentle ramp from stage 2: few shooters, one sloppy shot each
    canShoot:      s >= 2,                       // silent on stage 1
    shooterFrac:   lerp(0.22, 1.0, sh),        // fraction of divers that fire
    shotsPerDive:  s < 5 ? 1 : (s < 9 ? 2 : 3),
    aimError:      lerp(0.55, 0.05, sh),       // radians of random aim spread
    bulletSpeed:   Math.round(lerp(112, 165, t)),
    bulletPad:     s <= 1 ? 999 : Math.round(lerp(54, 0, sh)),
    // challenge fly-through speed, a touch faster each challenge stage
    challengeSpeed: Math.round(100 + clamp((s - 3) / 4, 0, 5) * 11),
  };
}

function homeX(col) { return FORM_CX + (col - (COLS - 1) / 2) * COL_SP; }
function homeY(row) { return FORM_TOP + row * ROW_SP; }

// formation slot layout -> 40 enemies (4 boss, 16 butterfly, 20 bee)
function makeFormation() {
  const list = [];
  const add = (type, col, row, hp) => list.push({
    type, col, row, hp: hp || 1, hx: homeX(col), hy: homeY(row),
    x: homeX(col), y: homeY(row), state: 'wait', path: null, pi: 0,
    ang: Math.PI / 2, alive: true, fireCool: rand(1, 4), wig: rand(0, 6.28),
    captive: false, escortOf: null,
  });
  // row 0: 4 bosses centred
  [3, 4, 5, 6].forEach(c => add('boss', c, 0, 2));
  // rows 1-2: butterflies (8 each)
  for (let c = 1; c <= 8; c++) { add('butterfly', c, 1); add('butterfly', c, 2); }
  // rows 3-4: bees (10 each)
  for (let c = 0; c <= 9; c++) { add('bee', c, 3); add('bee', c, 4); }
  return list;
}

function newPlayer() {
  return { x: W / 2, y: H - 24, alive: true, dual: false, inv: 2.2, w: 14 };
}

// ---------------------------------------------------------------- stage setup
function startStage() {
  isChallenge = stage >= 3 && (stage - 3) % 4 === 0;
  curDiff = computeDifficulty(stage);
  enemies = []; pBullets = []; eBullets = []; explosions = []; rescuers = [];
  spawnQueue = []; spawnClock = 0; diveTimer = 2.5; captureActive = false;
  captureUsedThisStage = false;
  challengeHits = 0; challengeTotal = 0;
  if (!player) player = newPlayer();
  player.inv = Math.max(player.inv, 1.5);

  if (isChallenge) {
    banner = 'CHALLENGING STAGE'; setupChallenge();
  } else {
    banner = 'STAGE ' + stage; setupNormal();
  }
  bannerTimer = 2.0; state = 'play'; SFX.stage();
}

function setupNormal() {
  // build the 40-strong roster, but keep them OUT of the live `enemies` array
  // until their staggered spawn time — pumpSpawns adds each exactly once.
  const form = makeFormation();
  enemies = [];
  const groups = [
    form.filter(e => e.type === 'bee' && e.col <= 4),
    form.filter(e => e.type === 'bee' && e.col >= 5),
    form.filter(e => e.type === 'butterfly' && e.col <= 4),
    form.filter(e => e.type === 'butterfly' && e.col >= 5),
    form.filter(e => e.type === 'boss'),
  ];
  let t = 0.5;
  groups.forEach((g, gi) => {
    const routeFn = ENTRANCES[gi % ENTRANCES.length];
    const dir = gi % 2 === 0 ? 1 : -1;
    const route = routeFn(dir);
    g.forEach(e => {
      spawnQueue.push({ e, t, route });
      t += curDiff.entryStagger;
    });
    t += curDiff.entryGroupGap;
  });
}

function setupChallenge() {
  // 8 waves of 5 fly-through enemies on off-center, side-alternating curved
  // paths so you must move and lead shots (no sitting center + autofire). Two
  // boss waves require 2 hits each — a single hit leaves a survivor.
  const types = ['bee', 'butterfly', 'bee', 'boss', 'butterfly', 'bee', 'boss', 'butterfly'];
  challengeTotal = 40;
  const sp = curDiff.challengeSpeed;
  let t = 0.6;
  for (let wv = 0; wv < 8; wv++) {
    const route = buildChallengePath(wv);
    const type = types[wv];
    const hp = type === 'boss' ? 2 : 1;
    for (let i = 0; i < 5; i++) {
      const e = {
        type, hp, x: route[0][0], y: route[0][1], state: 'fly', path: route, pi: 0,
        ang: Math.PI / 2, alive: true, challenge: true, flySpeed: sp, wig: rand(0, 6.28),
      };
      spawnQueue.push({ e, t, route, challenge: true });
      t += 0.20;
    }
    t += 0.55;
  }
}

// ---------------------------------------------------------------- spawning
function pumpSpawns(dt) {
  spawnClock += dt;
  for (let i = spawnQueue.length - 1; i >= 0; i--) {
    const q = spawnQueue[i];
    if (spawnClock >= q.t) {
      const e = q.e;
      e.path = q.route.slice(); e.pi = 0; e.x = e.path[0][0]; e.y = e.path[0][1];
      e.state = q.challenge ? 'fly' : 'enter';
      enemies.push(e);
      spawnQueue.splice(i, 1);
      if (Math.random() < 0.5) SFX.flap();
    }
  }
}

// ---------------------------------------------------------------- diving AI
function pickDivers() {
  const inForm = enemies.filter(e => e.alive && e.state === 'form');
  if (!inForm.length) return;

  const bosses = inForm.filter(e => e.type === 'boss');
  // capture attempt — the signature Galaga mechanic. Never in stage 1, and only
  // ONE attempt per stage from stage 2 on. Only ever one fighter is held at a
  // time, and never against a dual fighter (avoids a tangled 2-ship capture).
  // The captor is always a boss (the 2-hit ship). Telegraphed by the beam.
  const aCaptiveExists = enemies.some(e => e.captiveShip) || rescuers.length > 0;
  const captors = bosses.filter(e => !e.captiveShip);
  if (stage >= 2 && !captureUsedThisStage && captors.length && !captureActive &&
      !aCaptiveExists && player.alive && !player.dual && !player.captured &&
      player.inv <= 0 && Math.random() < 0.55) {
    captureUsedThisStage = true; startCapture(pick(captors)); return;
  }
  // otherwise an occasional boss dive with butterfly escorts
  if (bosses.length && Math.random() < 0.35) {
    const boss = pick(bosses);
    const escorts = inForm.filter(e => e.type === 'butterfly').sort((a, b) =>
      Math.abs(a.hx - boss.hx) - Math.abs(b.hx - boss.hx)).slice(0, 2);
    launchDive(boss);
    escorts.forEach((es, i) => { es.escortOf = boss; launchDive(es, i); });
    return;
  }
  // ordinary divers — count scales with the stage
  const n = Math.min(curDiff.maxDivers, Math.random() < 0.45 ? 2 : 1);
  for (let i = 0; i < n; i++) {
    const e = pick(inForm);
    if (e && e.state === 'form') launchDive(e);
  }
}
function launchDive(e, escortIdx) {
  e.state = 'dive'; e.path = buildDivePath(e); e.pi = 0;
  e.fireCool = rand(0.3, 0.9);
  e.diveSpeed = curDiff.diveSpeed + (escortIdx ? 8 : 0);
  // only a fraction of divers shoot, and early ones drop just a single shot
  e.shotsLeft = (curDiff.canShoot && Math.random() < curDiff.shooterFrac) ? curDiff.shotsPerDive : 0;
  SFX.dive();
}

// ---------------------------------------------------------------- capture seq
function startCapture(boss) {
  captureActive = true;
  boss.state = 'capDive'; boss.pi = 0;
  const tx = clamp(player.x, 40, W - 40);
  boss.path = sampleChain([
    [[boss.x, boss.y], [boss.x, boss.y + 40], [tx, 90], [tx, 120]],
  ], 14);
  boss.capHoverX = tx;
}

// ---------------------------------------------------------------- update
function update(dt) {
  formTimer += dt;
  updateStars(dt);

  if (state === 'title') { updateTitle(dt); return; }
  if (state === 'gameover') { stateTimer -= dt; return; }

  if (bannerTimer > 0) bannerTimer -= dt;

  // formation breathing
  formSway = Math.sin(formTimer * 0.9) * 10;
  formScale = 1 + Math.sin(formTimer * 1.7) * 0.04;

  if (state === 'play') {
    pumpSpawns(dt);
    updatePlayer(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updateRescuers(dt);
    updateExplosions(dt);
    reconcileCaptureState();

    // diving cadence (not during challenge)
    if (!isChallenge) {
      diveTimer -= dt;
      if (diveTimer <= 0) { pickDivers(); diveTimer = rand(curDiff.cadence * 0.7, curDiff.cadence * 1.3); }
    }

    checkStageEnd();
  } else if (state === 'dead') {
    updateEnemies(dt); updateBullets(dt); updateRescuers(dt); updateExplosions(dt);
    reconcileCaptureState();
    stateTimer -= dt;
    if (stateTimer <= 0) respawnOrEnd();
  } else if (state === 'stageclear' || state === 'challengeresult') {
    updateExplosions(dt);
    stateTimer -= dt;
    if (stateTimer <= 0) { stage++; startStage(); }
  }
}

function updateTitle(dt) {
  // demo enemies idle on the title; just animate stars + a drifting formation
  stateTimer += dt;
}

function updatePlayer(dt) {
  if (!player.alive) return;
  if (player.inv > 0) player.inv -= dt;
  let mv = 0;
  if (keys['ArrowLeft'] || keys['KeyA']) mv -= 1;
  if (keys['ArrowRight'] || keys['KeyD']) mv += 1;
  if (isTouch && tjOn) mv = clamp(tjX * 1.6, -1, 1);
  const speed = 150;
  player.x = clamp(player.x + mv * speed * dt, 12, W - 12);

  if (firing) tryFire();
  if (fireCoolT > 0) fireCoolT -= dt;
}

let fireCoolT = 0;
function tryFire() {
  if (fireCoolT > 0) return;
  const cap = player.dual ? 4 : 2;
  if (pBullets.length >= cap) return;
  const shots = player.dual ? [player.x - 7, player.x + 7] : [player.x];
  for (const sx of shots) pBullets.push({ x: sx, y: player.y - 10, vy: -340 });
  fireCoolT = 0.16;
  SFX.shoot();
}

function updateEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.wig += dt * 6;

    if (e.state === 'enter') {
      if (followPath(e, curDiff.entrySpeed, dt)) { e.state = 'dock'; }
    } else if (e.state === 'dock') {
      // glide into the breathing formation slot
      const tx = formHX(e), ty = e.hy;
      e.x = lerp(e.x, tx, clamp(dt * 7, 0, 1));
      e.y = lerp(e.y, ty, clamp(dt * 7, 0, 1));
      e.ang = lerp(e.ang, Math.PI / 2, clamp(dt * 7, 0, 1));
      if (dist(e.x, e.y, tx, ty) < 1.5) { e.state = 'form'; }
    } else if (e.state === 'form') {
      e.x = formHX(e); e.y = e.hy + Math.sin(formTimer * 2 + e.wig) * 0.6;
      e.ang = Math.PI / 2;
    } else if (e.state === 'dive') {
      const done = followDive(e, dt);
      maybeEnemyFire(e, dt);
      if (done) { reenter(e); }
    } else if (e.state === 'capDive') {
      if (followPath(e, 90, dt)) { e.state = 'beam'; e.beamT = 1.6; SFX.beam(); }
    } else if (e.state === 'beam') {
      e.beamT -= dt;
      e.x = e.capHoverX;
      // capture check
      if (player.alive && player.inv <= 0 && !player.captured &&
          Math.abs(player.x - e.x) < 16 && e.beamT < 1.2 && e.beamT > 0.2) {
        beginCapturePull(e);
      }
      if (e.beamT <= 0 && !e.pulling) { reenter(e); captureActive = false; }
    } else if (e.state === 'capReturn') {
      const tx = formHX(e), ty = e.hy;
      e.x = lerp(e.x, tx, clamp(dt * 2.2, 0, 1));
      e.y = lerp(e.y, ty, clamp(dt * 2.2, 0, 1));
      if (e.captiveShip) { e.captiveShip.x = e.x; e.captiveShip.y = e.y - 16; }
      if (dist(e.x, e.y, tx, ty) < 1.5) { e.state = 'form'; captureActive = false; }
    } else if (e.state === 'fly') {
      // challenge fly-through
      if (followPath(e, e.flySpeed || 95, dt)) e.alive = false;
    }
    // keep a captured ship glued ON TOP of its boss (piggyback) through
    // formation & dives — so a bullet from below hits the boss first.
    if (e.captiveShip && e.state !== 'lifting' && e.state !== 'capReturn') {
      e.captiveShip.x = e.x; e.captiveShip.y = e.y - 16;
    }
  }
  // cull dead
  enemies = enemies.filter(e => e.alive || e.captiveShip);
}

// dive movement: follow path scaled by diveSpeed, return true when finished
function followDive(e, dt) {
  let remain = e.diveSpeed * dt;
  const p = e.path;
  while (remain > 0 && e.pi < p.length - 1) {
    const nx = p[e.pi + 1][0], ny = p[e.pi + 1][1];
    const d = dist(e.x, e.y, nx, ny);
    if (d <= remain) { e.x = nx; e.y = ny; e.pi++; remain -= d; }
    else { const k = remain / d; e.ang = Math.atan2(ny - e.y, nx - e.x); e.x += (nx - e.x) * k; e.y += (ny - e.y) * k; remain = 0; }
  }
  return e.pi >= p.length - 1;
}

function reenter(e) {
  // come back from the top and re-dock into the formation slot
  e.escortOf = null;
  e.x = formHX(e); e.y = -16; e.state = 'dock';
}

function formHX(e) {
  return FORM_CX + (formHX0(e) - FORM_CX) * formScale + formSway;
}
function formHX0(e) { return e.hx; }

function maybeEnemyFire(e, dt) {
  // only divers tagged as shooters fire, and only up to their per-dive budget
  if (isChallenge || !curDiff.canShoot || !e.shotsLeft) return;
  e.fireCool -= dt;
  if (e.fireCool > 0) return;
  // don't shoot at a player tucked into a still-safe corner
  if (!player.alive || player.x < curDiff.bulletPad || player.x > W - curDiff.bulletPad) {
    e.fireCool = rand(0.4, 0.9); return;
  }
  if (e.y < player.y - 20) {
    e.shotsLeft--;
    e.fireCool = rand(0.45, 1.0);
    // aim at the player but with stage-scaled spread — sloppy early, tight late
    const ang = Math.atan2(player.y - e.y, player.x - e.x) + rand(-curDiff.aimError, curDiff.aimError);
    const sp = curDiff.bulletSpeed;
    eBullets.push({ x: e.x, y: e.y + 6, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp });
  }
}

function beginCapturePull(boss) {
  boss.pulling = true; boss.beamT = 1.4;
  player.captured = true; player.alive = false;
  SFX.capture();
  // create captive ship that rises along the beam to perch on top of the boss
  const cap = { x: player.x, y: player.y, tx: boss.x, ty: boss.y - 16, t: 0 };
  boss.captiveShip = cap;
  // schedule the lift; handled in updateRescuers via boss.capReturn
  boss.state = 'lifting';
  boss._lift = 0;
}

function updateRescuers(dt) {
  // boss lifting captured ship — driven by the timer so it always completes,
  // even if the captive somehow vanished (never leave the boss stuck mid-lift).
  for (const e of enemies) {
    if (e.state === 'lifting') {
      e._lift += dt;
      if (e.captiveShip) {
        e.captiveShip.x = lerp(e.captiveShip.x, e.x, dt * 4);
        e.captiveShip.y = lerp(e.captiveShip.y, e.y - 16, dt * 4);
      }
      if (e._lift >= 1.1) {
        e.pulling = false;
        loseLifeAfterCapture();          // player loses the abducted ship & respawns
        if (e.captiveShip) { e.state = 'capReturn'; }   // boss carries the captive home to be rescued
        else { e.state = 'form'; captureActive = false; }
      }
    }
  }
  // freed ships flying down to dock with the player -> dual fighter
  for (let i = rescuers.length - 1; i >= 0; i--) {
    const r = rescuers[i];
    r.t += dt;
    const tx = player.alive ? player.x + 9 : W / 2;
    r.x = lerp(r.x, tx, dt * 3.5);
    r.y = lerp(r.y, player.alive ? player.y : H - 24, dt * 3.5);
    if (dist(r.x, r.y, tx, player.y) < 4) {
      rescuers.splice(i, 1);
      if (player.alive) { player.dual = true; player.w = 26; SFX.rescue(); addScore(1000, player.x, player.y - 16); }
    }
  }
}

function loseLifeAfterCapture() {
  player.captured = false;
  lives--;
  if (lives < 0) { gameOver(); return; }
  // respawn fresh fighter shortly
  player = newPlayer(); player.inv = 2.2;
}

// Safety watchdog: if no capture is genuinely in progress, never leave the
// game stranded in a half-captured state (sticky captureActive, or a player
// frozen as `captured` with no captor). This guarantees the capture sequence
// can't permanently hang regardless of how it was interrupted.
function reconcileCaptureState() {
  const inProgress = rescuers.length > 0 || enemies.some(e =>
    e.captiveShip || e.state === 'capDive' || e.state === 'beam' ||
    e.state === 'lifting' || e.state === 'capReturn');
  if (inProgress) return;
  captureActive = false;
  if (player && player.captured) {
    player.captured = false;
    if (!player.alive && state === 'play') loseLifeAfterCapture();  // hand back the next ship
  }
}

function updateBullets(dt) {
  // player bullets
  for (let i = pBullets.length - 1; i >= 0; i--) {
    const b = pBullets[i]; b.y += b.vy * dt;
    if (b.y < -8) { pBullets.splice(i, 1); continue; }
    let hit = false;
    for (const e of enemies) {
      if (!e.alive) continue;
      // hit the captor's body FIRST — it sits below its piggybacked captive,
      // so a rising shot frees the captured fighter instead of destroying it.
      if (hitsBox(b.x, b.y, e.x, e.y, e.type === 'boss' ? 12 : 11)) {
        killEnemy(e); hit = true; break;
      }
      // the captured ship perched on top can still be shot (and lost) if you
      // somehow hit it without striking the captor first — but ONLY once it's
      // settled on a formed/diving captor. It must be untouchable during the
      // abduction/return animations, or losing it mid-lift hangs the capture.
      if (e.captiveShip && (e.state === 'form' || e.state === 'dive') &&
          hitsBox(b.x, b.y, e.captiveShip.x, e.captiveShip.y, 12)) {
        e.captiveShip = null; explode(b.x, b.y, '#7fe0a0');
        hit = true; break;
      }
    }
    if (hit) pBullets.splice(i, 1);
  }
  // enemy bullets
  for (let i = eBullets.length - 1; i >= 0; i--) {
    const b = eBullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y > H + 8 || b.x < -8 || b.x > W + 8) { eBullets.splice(i, 1); continue; }
    if (player.alive && player.inv <= 0 && hitsPlayer(b.x, b.y)) {
      eBullets.splice(i, 1); playerHit();
    }
  }
  // diving enemies colliding with the player body. Challenge-stage flythroughs
  // ('fly') are harmless — they pass right through, as in the original.
  if (player.alive && player.inv <= 0) {
    for (const e of enemies) {
      if (!e.alive) continue;
      if ((e.state === 'dive' || e.state === 'capDive' || e.state === 'beam') &&
          hitsPlayer(e.x, e.y)) {
        killEnemy(e, true); playerHit(); break;
      }
    }
  }
}

function hitsBox(bx, by, ex, ey, r) { return Math.abs(bx - ex) < r && Math.abs(by - ey) < r; }
function hitsPlayer(x, y) {
  const w = player.dual ? 16 : 9;
  return Math.abs(x - player.x) < w && Math.abs(y - player.y) < 8;
}

function killEnemy(e, byBody) {
  if (e.type === 'boss' && e.hp > 1 && !byBody) {
    e.hp--; SFX.hit(); explode(e.x, e.y, '#9b6bff'); return;
  }
  e.alive = false;
  const diving = e.state !== 'form';
  let pts = 0;
  if (e.type === 'bee') { pts = diving ? 100 : 50; SFX.killBee(); }
  else if (e.type === 'butterfly') { pts = diving ? 160 : 80; SFX.killBut(); }
  else { // boss
    pts = diving ? 400 : 150; SFX.killBoss();
    // if this boss held a captive, free it -> rescue run
    if (e.captiveShip) {
      pts = 1500;
      rescuers.push({ x: e.captiveShip.x, y: e.captiveShip.y, t: 0 });
      e.captiveShip = null; captureActive = false;
      SFX.rescue();
    }
  }
  if (isChallenge) { challengeHits++; pts = e.type === 'bee' ? 100 : e.type === 'butterfly' ? 160 : 400; }
  explode(e.x, e.y, e.type === 'boss' ? '#37d871' : e.type === 'butterfly' ? '#ff3b4e' : '#3a6bff');
  addScore(pts, e.x, e.y);
}

function addScore(pts, x, y) {
  score += pts;
  if (x != null) explosions.push({ kind: 'score', x, y, t: 0.9, pts });
  if (!gotFirstExtra && score >= extraAt) { gotFirstExtra = true; lives++; SFX.extralife(); }
  if (score > highScore) { highScore = score; localStorage.setItem('galiga_hi', highScore); }
}

function playerHit() {
  if (!player.alive || player.inv > 0) return;
  explode(player.x, player.y, '#e8eefc');
  SFX.hit();
  if (player.dual) {
    // lose only the second fighter, keep playing
    player.dual = false; player.w = 14; player.inv = 1.6; return;
  }
  player.alive = false;
  state = 'dead'; stateTimer = 1.4;
}

function respawnOrEnd() {
  lives--;
  if (lives < 0) { gameOver(); return; }
  player = newPlayer(); player.inv = 2.2;
  state = 'play';
}

function gameOver() {
  state = 'gameover'; stateTimer = 6;
  if (score > highScore) { highScore = score; localStorage.setItem('galiga_hi', highScore); }
}

function checkStageEnd() {
  // Don't end the stage while a freed fighter is still flying down to dock —
  // otherwise killing the captor as the last enemy would discard the rescue
  // before it reconnects, costing the player the ship they just earned back.
  const noneLeft = enemies.length === 0 && spawnQueue.length === 0 && rescuers.length === 0;
  if (!noneLeft) return;
  if (isChallenge) {
    // perfect bonus
    let bonus = challengeHits * 100;
    const perfect = challengeHits >= challengeTotal;
    if (perfect) bonus += 10000;
    score += bonus;
    if (score > highScore) { highScore = score; localStorage.setItem('galiga_hi', highScore); }
    banner = (perfect ? 'PERFECT!  ' : 'HITS ' + challengeHits + '/40  ') + 'BONUS ' + bonus;
    bannerTimer = 3; state = 'challengeresult'; stateTimer = 3; SFX.extralife();
  } else {
    banner = 'STAGE ' + stage + ' CLEAR'; bannerTimer = 2;
    state = 'stageclear'; stateTimer = 2; SFX.stage();
  }
}

// ---------------------------------------------------------------- explosions
function explode(x, y, color) {
  const parts = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
    const sp = rand(30, 90);
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
  }
  explosions.push({ kind: 'burst', parts, t: 0.5, max: 0.5, color });
}
function updateExplosions(dt) {
  for (let i = explosions.length - 1; i >= 0; i--) {
    const e = explosions[i]; e.t -= dt;
    if (e.kind === 'burst') for (const p of e.parts) { p.x += p.vx * dt; p.y += p.vy * dt; }
    else if (e.kind === 'score') e.y -= 14 * dt;
    if (e.t <= 0) explosions.splice(i, 1);
  }
}

// ---------------------------------------------------------------- render
function draw(time) {
  ctx.fillStyle = '#000008'; ctx.fillRect(0, 0, W, H);
  drawStars(time);

  if (state === 'title') { drawTitle(time); drawHUD(); return; }

  // enemies
  for (const e of enemies) {
    if (e.captiveShip) drawSprite(SPR.captive, e.captiveShip.x, e.captiveShip.y, Math.PI / 2);
    if (e.alive) {
      if (e.state === 'beam' || e.state === 'lifting') drawBeam(e);
      drawSprite(SPRITE_OF(e), e.x, e.y, e.state === 'form' || e.state === 'dock' ? Math.PI / 2 : e.ang + Math.PI / 2);
    }
  }
  // freed ships returning
  for (const r of rescuers) drawSprite(SPR.captive, r.x, r.y, 0);

  // bullets
  ctx.fillStyle = '#d8f0ff';
  for (const b of pBullets) ctx.fillRect((b.x | 0) - 1, (b.y | 0) - 4, 2, 7);
  for (const b of eBullets) { ctx.fillStyle = '#ffe44d'; ctx.fillRect((b.x | 0) - 1, (b.y | 0) - 2, 3, 5); }

  // player
  if (player && player.alive) {
    const blink = player.inv > 0 && Math.floor(time * 16) % 2 === 0;
    if (!blink) {
      if (player.dual) {
        drawSprite(SPR.player, player.x - 9, player.y, 0);
        drawSprite(SPR.player, player.x + 9, player.y, 0);
      } else {
        drawSprite(SPR.player, player.x, player.y, 0);
      }
    }
  }

  drawExplosions();
  drawHUD();

  if (bannerTimer > 0 && (state === 'play' || state === 'stageclear' || state === 'challengeresult')) {
    const c = isChallenge && state === 'play' ? '#36e0ff' : '#ff4d4d';
    // auto-fit: shrink long banners (e.g. challenge results) so they never
    // run off the 224px-wide screen. Each glyph is 6*scale px wide.
    const sc = clamp(Math.floor((W - 12) / (banner.length * 6)), 1, 2);
    text(banner, W / 2, H / 2 - 4 * sc, sc, c, 'center');
  }
  if (state === 'gameover') {
    text('GAME OVER', W / 2, H / 2 - 8, 2, '#ff3b4e', 'center');
    text('PRESS ENTER', W / 2, H / 2 + 16, 1, '#fff', 'center');
  }
}

function drawSprite(spr, x, y, rot) {
  ctx.save();
  ctx.translate(x | 0, y | 0);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(spr, -spr.cx | 0, -spr.cy | 0);
  ctx.restore();
}

function drawBeam(e) {
  const top = e.y + 8, bot = H - 20;
  const topW = 6, botW = 26;
  const pulse = 0.4 + 0.4 * Math.sin(performance.now() / 60);
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, `rgba(120,180,255,${0.7 * pulse + 0.2})`);
  g.addColorStop(1, 'rgba(120,180,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(e.x - topW, top); ctx.lineTo(e.x + topW, top);
  ctx.lineTo(e.x + botW, bot); ctx.lineTo(e.x - botW, bot);
  ctx.closePath(); ctx.fill();
  // beam rings
  ctx.strokeStyle = `rgba(180,210,255,${0.5 * pulse})`;
  for (let i = 0; i < 4; i++) {
    const yy = top + ((performance.now() / 6 + i * 30) % (bot - top));
    const ww = lerp(topW, botW, (yy - top) / (bot - top));
    ctx.beginPath(); ctx.ellipse(e.x, yy, ww, 2, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawExplosions() {
  for (const e of explosions) {
    if (e.kind === 'burst') {
      const a = clamp(e.t / e.max, 0, 1);
      ctx.fillStyle = e.color; ctx.globalAlpha = a;
      for (const p of e.parts) ctx.fillRect((p.x | 0) - 1, (p.y | 0) - 1, 2, 2);
      ctx.globalAlpha = 0.6 * a; ctx.fillStyle = '#fff';
      for (const p of e.parts) ctx.fillRect(p.x | 0, p.y | 0, 1, 1);
      ctx.globalAlpha = 1;
    } else if (e.kind === 'score') {
      text(e.pts, e.x, e.y, 1, '#9fd0ff', 'center');
    }
  }
}

// flag denominations shown bottom-right (stage indicator), as in the arcade
const FLAGS = [
  { v: 50, col: '#ff4d4d' }, { v: 30, col: '#ffd23b' },
  { v: 20, col: '#36e0ff' }, { v: 10, col: '#37d871' },
  { v: 5, col: '#ff8a3b' }, { v: 1, col: '#cfd8ff' },
];
function drawStageFlags() {
  let rem = stage, x = W - 4;
  const out = [];
  for (const f of FLAGS) while (rem >= f.v) { rem -= f.v; out.push(f.col); }
  for (const col of out) {
    x -= 9;
    ctx.fillStyle = col; ctx.fillRect(x, H - 9, 7, 6);
    ctx.fillStyle = '#888'; ctx.fillRect(x, H - 9, 1, 8);
  }
}

function drawHUD() {
  text('1UP', 10, 3, 1, '#ff3b4e');
  text(String(score).padStart(6, '0'), 10, 12, 1, '#fff');
  text('HIGH SCORE', W / 2, 3, 1, '#ff3b4e', 'center');
  text(String(highScore).padStart(6, '0'), W / 2, 12, 1, '#fff', 'center');
  // lives (bottom-left)
  for (let i = 0; i < Math.max(0, lives); i++) {
    ctx.drawImage(SPR.player, 4 + i * 14, H - 13, 12, 9);
  }
  drawStageFlags();
}

function drawTitle(time) {
  text('GALIGA', W / 2, 56, 4, '#36e0ff', 'center');
  text('REDUX', W / 2, 92, 3, '#ffd23b', 'center');
  // little character roster
  const y = 140;
  drawSprite(SPR.bee, W / 2 - 40, y, Math.PI / 2); text('50  100 PTS', W / 2 + 4, y - 3, 1, '#fff');
  drawSprite(SPR.butterfly, W / 2 - 40, y + 22, Math.PI / 2); text('80  160 PTS', W / 2 + 4, y + 19, 1, '#fff');
  drawSprite(SPR.boss, W / 2 - 40, y + 44, Math.PI / 2); text('150 400 PTS', W / 2 + 4, y + 41, 1, '#fff');

  if (Math.floor(time * 2) % 2 === 0)
    text(isTouch ? 'TAP TO START' : 'PRESS ENTER', W / 2, 220, 1, '#fff', 'center');
  text('(C) 2026 REDUX HOMAGE', W / 2, 256, 1, '#6a7bb0', 'center');
  text('NOT AFFILIATED W/ NAMCO', W / 2, 268, 1, '#6a7bb0', 'center');
}

// ---------------------------------------------------------------- start game
function startGame() {
  stage = 1; score = 0; lives = 3; gotFirstExtra = false;
  player = newPlayer();
  SFX.coin();
  startStage();
}

// ---------------------------------------------------------------- input
const keys = {};
let firing = false;
const isTouch = TOUCH_DEVICE;
let touchUI = null, tjX = 0, tjOn = false;

window.addEventListener('keydown', e => {
  audioInit();
  keys[e.code] = true;
  if (e.code === 'Space') { firing = true; e.preventDefault(); }
  if (e.code === 'Enter') {
    if (state === 'title') startGame();
    else if (state === 'gameover' && stateTimer < 5) { state = 'title'; stateTimer = 0; }
  }
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') firing = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; firing = false; tjOn = false; tjX = 0; });

if (isTouch) {
  touchUI = document.createElement('div'); touchUI.id = 'touch';
  const stick = document.createElement('div'); stick.id = 'stick';
  const knob = document.createElement('div'); knob.id = 'knob';
  const fire = document.createElement('div'); fire.id = 'fire'; fire.textContent = 'FIRE';
  stick.appendChild(knob); touchUI.appendChild(stick); touchUI.appendChild(fire);
  document.body.appendChild(touchUI);

  const resume = () => { audioInit(); if (AC && AC.state === 'suspended') AC.resume(); };

  let jId = null, jcx = 0, jR = 60;
  function jStart(t) {
    const r = stick.getBoundingClientRect();
    jcx = r.left + r.width / 2; jR = r.width * 0.34; jId = t.identifier; jMove(t);
  }
  function jMove(t) {
    let dx = t.clientX - jcx;
    const r = stick.getBoundingClientRect();
    const cyv = r.top + r.height / 2;
    let dy = t.clientY - cyv;
    const d = Math.hypot(dx, dy) || 1;
    if (d > jR) { dx = dx / d * jR; dy = dy / d * jR; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    tjX = dx / jR; tjOn = true;
  }
  function jEnd() { jId = null; tjX = 0; tjOn = false; knob.style.transform = 'translate(-50%,-50%)'; }

  stick.addEventListener('touchstart', e => { e.preventDefault(); resume(); jStart(e.changedTouches[0]); }, { passive: false });
  window.addEventListener('touchmove', e => {
    if (jId === null) return;
    for (const t of e.changedTouches) if (t.identifier === jId) { e.preventDefault(); jMove(t); }
  }, { passive: false });
  const jLift = e => { if (jId === null) return; for (const t of e.changedTouches) if (t.identifier === jId) jEnd(); };
  window.addEventListener('touchend', jLift); window.addEventListener('touchcancel', jLift);

  let fId = null;
  fire.addEventListener('touchstart', e => {
    e.preventDefault(); resume();
    fId = e.changedTouches[0].identifier;
    if (state === 'title') { startGame(); return; }
    if (state === 'gameover' && stateTimer < 5) { state = 'title'; stateTimer = 0; return; }
    firing = true;
  }, { passive: false });
  const fLift = e => { for (const t of e.changedTouches) if (t.identifier === fId) { fId = null; firing = false; } };
  fire.addEventListener('touchend', fLift); fire.addEventListener('touchcancel', fLift);

  function resetInput() { jEnd(); firing = false; fId = null; }
  window.addEventListener('touchcancel', e => { if (!e.touches || e.touches.length === 0) resetInput(); });
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetInput(); });

  cv.addEventListener('touchstart', e => {
    e.preventDefault(); resume();
    if (state === 'title') startGame();
    else if (state === 'gameover' && stateTimer < 5) { state = 'title'; stateTimer = 0; }
  }, { passive: false });
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
function frame(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.05) dt = 0.05;               // clamp to avoid tunnelling after tab switch
  const time = now / 1000;
  // touch UI only visible while a game is on. NOTE: must set 'block' explicitly —
  // setting '' would fall back to the stylesheet's `#touch{display:none}` rule.
  if (isTouch && touchUI) touchUI.style.display = (state === 'title' || state === 'gameover') ? 'none' : 'block';
  update(dt);
  draw(time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
