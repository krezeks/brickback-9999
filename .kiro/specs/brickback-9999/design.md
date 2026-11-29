# BrickBack 9999 — Design

## Overview

BrickBack 9999 is a dependency-free static web app that emulates the classic
9999-in-1 brick-game handheld. A single logical framebuffer — a 10×20 grid of
cells — is the only rendering target for every game. Games never touch the
DOM; they draw into the framebuffer, and one renderer paints the framebuffer
as LCD cells (solid block for lit, faint ghost outline for unlit). This keeps
the four games small, uniform, and faithful to the original device, where
every game really did share one dot-matrix screen.

Files (no build step):

- `index.html` — shell markup: casing, LCD, side panels, buttons.
- `styles.css` — handheld styling, LCD cell rendering, responsive scaling.
- `main.js` — engine (framebuffer, renderer, loop, input, sound, storage)
  plus the four game modules, organised in clearly separated sections.

## Architecture

```
            ┌─────────────┐   input events   ┌──────────────┐
 Keyboard ─►│             │─────────────────►│ Active Game  │
 Touch    ─►│ Input Mgr   │                  │ Module       │
            └─────────────┘                  └──────┬───────┘
                                                    │ draw cells
 ┌─────────────┐   beep(event)  ┌──────────────┐   ▼
 │ Sound Synth │◄───────────────│ Game Loop    │ ┌──────────────┐
 └─────────────┘                │ (rAF + tick) │►│ Framebuffer  │
 ┌─────────────┐   hi-scores    └──────────────┘ │ 10×20 grid   │
 │ Storage     │◄─────────────── score events    └──────┬───────┘
 └─────────────┘                                       │ paint
                                                ┌──────▼───────┐
                                                │ LCD Renderer │
                                                └──────────────┘
```

State machine (Shell): `MENU → PLAYING ⇄ PAUSED → GAMEOVER → MENU`.
Only one game module is active at a time.

## Components and Interfaces

### Framebuffer
- `grid`: `Uint8Array(200)`, index `y * 10 + x`, values 0 (unlit) / 1 (lit).
- `clear()`, `set(x, y, v)`, `get(x, y)`, `blit(pattern, px, py)` — draws a
  small 2D pattern (array of strings, `#` = lit) at an offset, clipping at
  edges.

### LCD Renderer
- Builds 200 cell `<div>`s once inside the LCD element; each frame, toggles a
  `on` class per cell from the framebuffer. No canvas — DOM cells give the
  crisp segmented-LCD look with CSS (rounded dots, ghost outlines) for free.
- Side panels (Score, High, Speed, Level, game name) updated via textContent
  only when values change.

### Game Loop
- `requestAnimationFrame` loop with a tick accumulator: each game declares
  its current tick interval (ms) derived from Speed (e.g. Speed 1 ≈ 450 ms,
  each Speed step ≈ −35 ms, floor 80 ms).
- Input is sampled per tick for movement, but button presses are also queued
  as discrete events (rotate, fire, pause) so taps are never lost between
  ticks.
- Rendering happens every animation frame; logic only on ticks.

### Input Manager
- Sources: keyboard (arrows/WASD, Space, Enter, P, M) and pointer events on
  the on-screen buttons.
- Exposes `held` set (for held-direction repeat) and an event queue
  (`rotate`, `action`, `start`, `pause`, `sound`, `menu`).
- Held direction auto-repeat: first repeat after 170 ms, then every 70 ms,
  synthesised into the same queue the games read.

### Sound Synth
- One lazily created `AudioContext` (created/resumed on first user gesture).
- `beep(freq, durMs, type='square')` and named effects: `move`, `rotate`,
  `lock`, `clear`, `eat`, `shoot`, `hit`, `startJingle`, `overJingle` —
  each a fixed frequency/duration (or short sequence) evoking the original
  piezo buzzer.
- Master mute flag persisted in localStorage.

### Storage
- Keys: `brickback9999.hi.<gameId>` (number), `brickback9999.muted` (0/1).
- All access wrapped in try/catch; falls back to in-memory values.

### Game Module interface (all four games)
```js
{
  id: 'bricks' | 'snake' | 'race' | 'tank',
  name: 'FALLING BRICKS',
  init(state),            // reset field, score=0, level=1, speed=base
  onInput(evt, held),     // react to queued events + held directions
  tick(),                 // advance one logic step
  draw(fb),               // paint current state into framebuffer
  getHUD()                // { score, speed, level }
}
```
The Shell owns score/high-score bookkeeping via events the games emit
(`addScore(n)`), so persistence lives in one place.

## Game designs

### Falling Bricks
- Field 10×20. Pieces defined as 4×4 rotation tables for I, O, T, S, Z, L, J.
- Gravity per tick; soft drop = tick every frame while Down held; hard drop
  on double-tap Down or long-press (≥350 ms).
- Line clear: scan rows bottom-up, splice full rows, unshift empties; score
  100/300/500/800 × level multiplier 1; level up every 10 lines → speed +1.
- Game over when spawn cells blocked.

### Snake
- Snake = array of {x, y}, head first. Direction vector; reversal ignored.
- Food placed uniformly on a free cell (rejection sampling, max 200 tries,
  then first free cell scan).
- Grow on eat (+10 pts); speed +1 every 5 food. Death on wall/self contact.

### Racing
- Road = full 10-wide LCD; lane guides drawn as dashed side columns.
- Player car = 3×4 pattern (original pixel design) anchored at rows 16–19,
  x moves 1 cell per input (clamped 0–7 for pattern width 3 → use offset).
- Rivals: same-size car patterns spawned at top at random x, scroll down one
  cell per tick; spawn interval shrinks as speed rises. +10 pts per rival
  passed. Collision = pattern overlap with player box → game over.

### Tank
- Player tank = 3×3 pattern with 4 facing variants, bottom-centre start,
  3 lives.
- Enemies: up to 4 tanks (3×3) spawning at top, moving down/random with
  simple per-tick AI (advance toward bottom, occasional lateral move), firing
  occasionally (max 3 enemy bullets).
- Bullets = single cells moving 1 cell/tick (player up, enemy down); player
  max 2 active. Bullet–tank overlap destroys; enemy kill +100 pts, level up
  every 5 kills (spawn rate up). Player hit → lose life, brief blink +
  respawn; 0 lives → game over.

### Menu
- Rendered on the LCD itself: game names as tiny 3×5 pixel-font text drawn
  into the framebuffer (a minimal 3×5 font map for A–Z, 0–9 is included),
  selection shown by a blinking `►` marker / inverted row.
- The same pixel font renders "PAUSE" and "GAME OVER" screens.

## Data Models

- Framebuffer: `Uint8Array(200)` (see above).
- HUD state: `{ gameId, score, hiScore, speed, level, lives? }`.
- Persisted: per-game high scores + mute flag (localStorage, see Storage).

## Correctness Properties

1. The framebuffer index is always within 0–199; all `set` calls clip
   out-of-bounds coordinates instead of throwing.
2. A falling piece never overlaps a locked cell after any move/rotation —
   moves are validated before being applied.
3. Food/enemy spawns only ever land on free cells.
4. Score is monotonically non-decreasing within a run; high score is only
   ever replaced by a larger value.
5. Exactly one game module is active at any time; the loop ticks only in
   PLAYING state.

## Error Handling

- localStorage exceptions (private mode, quota) → caught, in-memory fallback.
- AudioContext creation failure → sound silently disabled, game continues.
- Tab hidden → auto-pause (visibilitychange), preventing huge tick jumps;
  the accumulator is also clamped to at most 3 ticks per frame.

## Testing Strategy

- Manual playtest checklist per game: start, score, speed-up, pause/resume,
  game over, high score saved after reload.
- Resize/orientation check on a phone viewport (portrait) and desktop.
- Keyboard-only and touch-only passes.
- Offline check: load once, go offline, reload — game still playable.
- Optional: a tiny `?debug` overlay showing tick rate and active game.
