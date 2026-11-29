# BrickBack 9999 — Implementation Plan

- [x] 1. Scaffold the static app and handheld shell
  - Create `index.html` with the handheld casing: LCD area, side panels
    (Score, High Score, Speed, Level, game name), and on-screen buttons
    (Up, Down, Left, Right, Rotate/Action, Start/Pause, Sound, Reset/Menu)
  - Create `styles.css` with the handheld look: yellow-style casing (original
    colour scheme), LCD background, 200-cell grid styling with solid "on"
    cells and faint ghost "off" cells, buttons at least 48×48 px
  - Create an empty `main.js` wired into `index.html`
  - _Requirements: 1.1, 1.3, 1.4, 7.5, 11.1_

- [x] 2. Implement the framebuffer and LCD renderer
  - Framebuffer as `Uint8Array(200)` with `clear`, `set`, `get`, `blit`
    (pattern strings, `#` = lit, clipped at edges)
  - Renderer builds 200 cell divs once and toggles the `on` class per frame
  - Side-panel updater that writes Score/High/Speed/Level only on change
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 3. Implement the game loop and shell state machine
  - `requestAnimationFrame` loop with tick accumulator; tick interval derived
    from Speed (Speed 1 ≈ 450 ms, −35 ms per step, floor 80 ms); clamp to max
    3 ticks per frame
  - States MENU → PLAYING ⇄ PAUSED → GAMEOVER → MENU; auto-pause on
    `visibilitychange`
  - HUD bookkeeping: score events from games, high-score check at game over
  - _Requirements: 9.1, 9.2, 9.3, 10.1_

- [x] 4. Implement the input manager
  - Keyboard mapping: arrows/WASD = directions, Space/ArrowUp = Rotate,
    Enter = Start, P = Pause, M = Sound
  - Pointer events on on-screen buttons feeding the same held-set + event
    queue as the keyboard
  - Held-direction auto-repeat (first repeat 170 ms, then every 70 ms)
  - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [x] 5. Implement the WebAudio sound synth
  - Lazily created AudioContext, resumed on first user gesture
  - `beep(freq, dur)` plus named effects: move, rotate, lock, clear, eat,
    shoot, hit, start jingle, game-over jingle
  - Mute toggle persisted in localStorage; sound failures never break the game
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 6. Implement storage for high scores
  - localStorage keys `brickback9999.hi.<gameId>` and `brickback9999.muted`
  - try/catch wrapper with in-memory fallback
  - _Requirements: 10.2, 10.3, 10.4_

- [x] 7. Implement the pixel font and the game selection menu
  - Minimal 3×5 pixel font for A–Z and 0–9 drawn into the framebuffer
  - Menu listing the four games with a blinking selection marker; Up/Down to
    choose, Start/Action to launch; PAUSE and GAME OVER screens using the font
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 9.1_

- [x] 8. Implement Falling Bricks
  - Seven four-cell pieces with rotation tables; spawn top-centre
  - Move/rotate with collision validation; soft drop; hard drop on
    double-tap/long-press Down; lock and spawn next
  - Line clear with 100/300/500/800 scoring; level/speed up every 10 lines
  - Game over when spawn is blocked
  - _Requirements: 3.1–3.8_

- [x] 9. Implement Snake
  - Snake as coordinate array; direction control with reversal ignored
  - Food on a free cell; grow +10 pts on eat; speed up every 5 food
  - Wall/self collision ends the game
  - _Requirements: 4.1–4.5_

- [x] 10. Implement Racing
  - Road with dashed side guides; player car 3×4 original pattern at bottom
  - Rivals spawn at top and scroll down; spawn interval shrinks as speed rises
  - +10 pts per rival passed; overlap with player ends the game
  - _Requirements: 5.1–5.5_

- [x] 11. Implement Tank
  - Player tank 3×3 with 4 facings, 3 lives, bottom-centre start
  - Enemies (max 4) spawn at top with simple movement AI and occasional fire
    (max 3 enemy bullets); player bullets max 2 active
  - +100 pts per kill; level up every 5 kills; player hit loses a life with
    blink + respawn; 0 lives ends the game
  - _Requirements: 6.1–6.6_

- [x] 12. Wire pause, reset, and game-over flow for all games
  - Start/Pause toggles pause with LCD pause screen; Reset/Menu returns to
    the menu without confirmation; game over shows final score, saves high
    score, then returns to menu
  - _Requirements: 9.1, 9.2, 9.4, 10.1_

- [x] 13. Responsive and mobile polish
  - Shell scales to viewport preserving LCD aspect ratio; portrait phone
    layout keeps buttons reachable with thumbs
  - Prevent page scroll/zoom gestures on the game area (`touch-action: none`)
  - _Requirements: 1.5, 7.5, 11.3_

- [x] 14. Final QA pass
  - Playtest each game end-to-end: start, scoring, speed-up, pause/resume,
    game over, high score persists after reload
  - Keyboard-only and touch-only passes; offline reload check
  - _Requirements: 11.2, 11.3_

- [ ]* 15. Optional: debug overlay
  - `?debug` query flag showing active game, tick interval, and FPS
  - _Requirements: — (developer aid only)_
