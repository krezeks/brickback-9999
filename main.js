'use strict';

/* ==========================================================================
   BrickBack 9999 - engine
   ========================================================================== */

/* ---------- Framebuffer ---------- */
const COLS = 10;
const ROWS = 20;

const Framebuffer = {
  grid: new Uint8Array(COLS * ROWS),

  clear() {
    this.grid.fill(0);
  },

  set(x, y, v) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return;
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
    this.grid[y * COLS + x] = v ? 1 : 0;
  },

  get(x, y) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return 0;
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return 0;
    return this.grid[y * COLS + x];
  },

  /** Draw an array of strings ('#' = lit) at offset (px, py); clipped at edges. */
  blit(pattern, px, py) {
    for (let r = 0; r < pattern.length; r++) {
      const row = pattern[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '#') this.set(px + c, py + r, 1);
      }
    }
  },
};

/* ---------- LCD renderer ---------- */
const Renderer = {
  cells: [],
  hud: {},        // element refs by key
  lastHud: {},    // last written values

  init() {
    const lcd = document.getElementById('lcd');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < COLS * ROWS; i++) {
      const d = document.createElement('div');
      d.className = 'cell';
      frag.appendChild(d);
      this.cells.push(d);
    }
    lcd.appendChild(frag);
    this.lastCells = new Uint8Array(COLS * ROWS);

    this.hud = {
      game: document.getElementById('hud-game'),
      score: document.getElementById('hud-score'),
      high: document.getElementById('hud-high'),
      speed: document.getElementById('hud-speed'),
      level: document.getElementById('hud-level'),
    };
  },

  /** Toggle the `on` class per cell from the framebuffer (only where changed). */
  paint(fb) {
    const g = fb.grid;
    for (let i = 0; i < g.length; i++) {
      if (g[i] !== this.lastCells[i]) {
        this.cells[i].classList.toggle('on', g[i] === 1);
        this.lastCells[i] = g[i];
      }
    }
  },

  /** Write side-panel values via textContent only when they change. */
  updateHud(values) {
    for (const key in this.hud) {
      if (!(key in values)) continue;
      const text = String(values[key]);
      if (this.lastHud[key] !== text) {
        this.hud[key].textContent = text;
        this.lastHud[key] = text;
      }
    }
  },
};

Renderer.init();

/* ---------- Game loop & shell state machine ---------- */
const State = { MENU: 'MENU', PLAYING: 'PLAYING', PAUSED: 'PAUSED', GAMEOVER: 'GAMEOVER' };

const BASE_TICK_MS = 450;
const TICK_STEP_MS = 35;
const MIN_TICK_MS = 80;
const MAX_TICKS_PER_FRAME = 3;
const GAMEOVER_WORD_MS = 800;    // GAME and OVER pages, 800 ms each
const GAMEOVER_SCORE_MS = 2400;  // final score page stays readable
const GAMEOVER_HOLD_MS = 2 * GAMEOVER_WORD_MS + GAMEOVER_SCORE_MS; // 4000 ms

/** Tick interval in ms for a given Speed (1-based). */
function tickInterval(speed) {
  const s = Math.max(1, Math.floor(Number(speed)) || 1);
  return Math.max(MIN_TICK_MS, BASE_TICK_MS - (s - 1) * TICK_STEP_MS);
}

/* ---------- Store (localStorage with in-memory fallback) ---------- */
const HI_KEY_PREFIX = 'brickback9999.hi.';
const MUTE_KEY = 'brickback9999.muted';

const Store = {
  mem: {},   // fallback store, also used when localStorage throws

  get(key) {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) return v;
    } catch (e) { /* unavailable: use memory */ }
    return Object.prototype.hasOwnProperty.call(this.mem, key) ? this.mem[key] : null;
  },

  set(key, value) {
    const s = String(value);
    this.mem[key] = s; // always mirror so reads work if storage fails later
    try { localStorage.setItem(key, s); } catch (e) { /* in-memory only */ }
  },

  getHigh(gameId) {
    const n = parseInt(this.get(HI_KEY_PREFIX + gameId), 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  },

  setHigh(gameId, value) {
    const n = Math.floor(Number(value));
    if (Number.isFinite(n) && n >= 0) this.set(HI_KEY_PREFIX + gameId, n);
  },

  getMuted() { return this.get(MUTE_KEY) === '1'; },
  setMuted(m) { this.set(MUTE_KEY, m ? '1' : '0'); },
};

const Shell = {
  state: State.MENU,
  /** Single place where state transitions happen; logs real changes. */
  setState(next) {
    if (next === this.state) return;
    console.log(`[state] ${this.state} -> ${next}`);
    this.state = next;
  },
  games: {},          // id -> game module
  order: [],          // registration order (menu order)
  game: null,         // the single active game module
  score: 0,
  highScores: {},     // in-memory cache; persisted through Store
  acc: 0,
  last: 0,
  overTimer: 0,
  events: [],         // queued discrete input events (rotate, action, ...)
  held: new Set(),    // currently held directions

  /** Hooks for later tasks (menu / pause / game-over screens, storage). */
  hooks: {
    drawMenu: null,       // (fb) => void
    drawPause: null,      // (fb) => void
    drawGameOver: null,   // (fb, score, elapsedMs) => void
    loadHigh: (id) => Store.getHigh(id),        // (gameId) => number
    saveHigh: (id, v) => Store.setHigh(id, v),  // (gameId, value) => void
  },

  register(game) {
    this.games[game.id] = game;
    if (!this.order.includes(game.id)) this.order.push(game.id);
  },

  getHigh(id) {
    if (this.hooks.loadHigh) {
      const v = Number(this.hooks.loadHigh(id));
      if (Number.isFinite(v)) return v;
    }
    return this.highScores[id] || 0;
  },

  setHigh(id, v) {
    this.highScores[id] = v;
    if (this.hooks.saveHigh) this.hooks.saveHigh(id, v);
  },

  /** MENU -> PLAYING */
  start(id) {
    const game = this.games[id];
    if (!game || this.state !== State.MENU) return false;
    this.game = game;
    this.score = 0;
    this.acc = 0;
    this.events.length = 0;
    game.init(this);
    this.setState(State.PLAYING);
    Sound.play('startJingle');
    this.refreshHud();
    return true;
  },

  /** Games call this to report points; score never decreases. */
  addScore(n) {
    if (!(n > 0)) return;
    this.score += n;
    this.refreshHud();
  },

  /** PLAYING -> PAUSED */
  pause() {
    if (this.state !== State.PLAYING) return;
    this.setState(State.PAUSED);
    Input.releaseAll();
    this.events.length = 0;
    console.log('[shell] pause');
  },

  /** PAUSED -> PLAYING */
  resume() {
    if (this.state !== State.PAUSED) return;
    this.setState(State.PLAYING);
    this.events.length = 0;
    this.acc = 0;
    this.last = 0; // avoid a time jump on the next frame
    console.log('[shell] resume');
  },

  /** Shell-level input events: Start/Pause toggle and Reset/Menu. */
  onEvent(evt) {
    const playing = this.state === State.PLAYING || this.state === State.PAUSED;
    if (evt.type === 'pause' || (evt.type === 'start' && playing)) {
      this.togglePause();
    } else if (evt.type === 'menu') {
      this.toMenu();
    }
  },

  togglePause() {
    if (this.state === State.PLAYING) this.pause();
    else if (this.state === State.PAUSED) this.resume();
  },

  /** PLAYING/PAUSED -> GAMEOVER; saves the high score if beaten. */
  endGame() {
    if (this.state !== State.PLAYING && this.state !== State.PAUSED) return;
    const id = this.game.id;
    if (this.score > this.getHigh(id)) this.setHigh(id, this.score);
    this.setState(State.GAMEOVER);
    Sound.play('overJingle');
    this.overTimer = GAMEOVER_HOLD_MS;
    this.refreshHud();
  },

  /** Any state -> MENU (Reset/Menu button, or after game over). */
  toMenu() {
    if (this.state === State.PLAYING || this.state === State.PAUSED) {
      // Reset/Menu: no confirmation, no game-over screen; keep a beaten record.
      const id = this.game.id;
      if (this.score > this.getHigh(id)) this.setHigh(id, this.score);
      console.log('[shell] reset');
    }
    this.setState(State.MENU);
    Input.releaseAll();
    this.game = null;
    this.score = 0;
    this.events.length = 0;
    this.held.clear();
    this.refreshHud();
  },

  refreshHud() {
    const g = this.game;
    const hud = g ? g.getHUD() : {};
    Renderer.updateHud({
      game: g ? g.name
        : (this.state === State.MENU && typeof Menu !== 'undefined' ? Menu.current().name : 'BRICKBACK 9999'),
      score: this.score,
      high: g ? this.getHigh(g.id) : 0,
      speed: g ? hud.speed || 1 : 1,
      level: g ? hud.level || 1 : 1,
    });
  },

  currentInterval() {
    const hud = this.game ? this.game.getHUD() : null;
    return tickInterval(hud && hud.speed);
  },

  /** One animation frame. `now` is a rAF timestamp in ms. */
  frame(now) {
    const dt = this.last ? Math.min(now - this.last, 1000) : 0;
    this.last = now;

    if (this.state === State.PLAYING) Input.update(now);

    // Games flagged `liveInput` react to input every frame, not only on ticks.
    if (this.state === State.PLAYING && this.game.liveInput) {
      const live = this.events.splice(0);
      for (const e of live) this.game.onInput(e, this.held);
      if (live.length === 0) this.game.onInput(null, this.held);
    }

    if (this.state === State.PLAYING) {
      const interval = this.currentInterval();
      this.acc += dt;
      let ticks = 0;
      while (this.acc >= interval && ticks < MAX_TICKS_PER_FRAME &&
             this.state === State.PLAYING) {
        const evts = this.events.splice(0);
        for (const e of evts) this.game.onInput(e, this.held);
        if (evts.length === 0) this.game.onInput(null, this.held);
        this.game.tick();
        this.acc -= interval;
        ticks++;
      }
      if (ticks === MAX_TICKS_PER_FRAME) this.acc = Math.min(this.acc, interval);
      if (this.state === State.PLAYING) this.refreshHud();
    } else if (this.state === State.GAMEOVER) {
      this.overTimer -= dt;
      if (this.overTimer <= 0) this.toMenu();
    }

    this.render();
    requestAnimationFrame((t) => this.frame(t));
  },

  render() {
    const fb = Framebuffer;
    fb.clear();
    switch (this.state) {
      case State.MENU:
        if (this.hooks.drawMenu) this.hooks.drawMenu(fb);
        break;
      case State.PLAYING:
        this.game.draw(fb);
        break;
      case State.PAUSED:
        this.game.draw(fb);
        if (this.hooks.drawPause) this.hooks.drawPause(fb);
        break;
      case State.GAMEOVER:
        if (this.hooks.drawGameOver) this.hooks.drawGameOver(fb, this.score, GAMEOVER_HOLD_MS - this.overTimer);
        else this.game.draw(fb);
        break;
    }
    Renderer.paint(fb);
  },

  run() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      this.last = 0;
    });
    this.refreshHud();
    requestAnimationFrame((t) => this.frame(t));
  },
};

/* ---------- Sound synth (WebAudio beeps, no audio files) ---------- */
const Sound = {
  ctx: null,
  failed: false,   // AudioContext unavailable -> silently disabled
  muted: false,
  volume: 0.06,

  /** Named effects: arrays of [freqHz, durMs] steps played back to back. */
  EFFECTS: {
    move:        [[330, 25]],
    rotate:      [[520, 35]],
    lock:        [[180, 70]],
    clear:       [[660, 60], [880, 60], [1100, 90]],
    eat:         [[760, 45], [1010, 55]],
    shoot:       [[900, 30], [500, 40]],
    hit:         [[240, 60], [140, 110]],
    startJingle: [[523, 90], [659, 90], [784, 90], [1047, 160]],
    overJingle:  [[392, 140], [330, 140], [262, 140], [196, 300]],
  },

  init() {
    this.muted = Store.getMuted();
  },

  /** Create (once) and resume the AudioContext; call from a user gesture. */
  unlock() {
    if (this.failed) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { this.failed = true; return null; }
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      return this.ctx;
    } catch (e) {
      this.failed = true;
      return null;
    }
  },

  /** Play one square-wave beep, optionally delayed by `delayMs`. */
  beep(freq, durMs, type = 'square', delayMs = 0) {
    if (this.muted || this.failed || !this.ctx) return;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + delayMs / 1000;
      const t1 = t0 + durMs / 1000;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(this.volume, t0);
      gain.gain.setValueAtTime(this.volume, Math.max(t0, t1 - 0.01));
      gain.gain.linearRampToValueAtTime(0, t1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    } catch (e) {
      this.failed = true;
    }
  },

  /** Play a named effect; unknown names and any failure are ignored. */
  play(name) {
    const steps = this.EFFECTS[name];
    if (!steps) return;
    let offset = 0;
    for (const [f, d] of steps) {
      this.beep(f, d, 'square', offset);
      offset += d + 10;
    }
  },

  setMuted(m) {
    this.muted = !!m;
    Store.setMuted(this.muted);
    console.log(`[sound] ${this.muted ? 'muted' : 'on'}`);
    if (!this.muted) this.play('move'); // audible confirmation
  },

  toggle() {
    this.unlock();
    this.setMuted(!this.muted);
  },
};

Sound.init();

/* ---------- Input manager ---------- */
const REPEAT_FIRST_MS = 170;
const REPEAT_EVERY_MS = 70;
const MAX_QUEUED_EVENTS = 32;

/**
 * Keyboard and on-screen buttons both feed Shell.held (directions currently
 * down) and Shell.events (discrete events). Event shapes:
 *   { type: 'dir', dir: 'up'|'down'|'left'|'right' }   press or auto-repeat
 *   { type: 'rotate' } / { type: 'action' }             Rotate/Action pressed
 *   { type: 'start' | 'pause' | 'sound' | 'menu' }
 * Rotate/Action emits both `rotate` and `action`; each game reacts to the one
 * it uses. Shell-level events are also passed to `Input.onEvent` (if set) as
 * they happen, so pause/menu work while the game loop is not ticking.
 */
const Input = {
  DIRS: ['up', 'down', 'left', 'right'],
  KEY_MAP: {
    ArrowUp: ['dir:up', 'rotate'],
    ArrowDown: ['dir:down'],
    ArrowLeft: ['dir:left'],
    ArrowRight: ['dir:right'],
    w: ['dir:up'],
    s: ['dir:down'],
    a: ['dir:left'],
    d: ['dir:right'],
    ' ': ['rotate'],
    Enter: ['start'],
    p: ['pause'],
    m: ['sound'],
  },
  BUTTON_MAP: {
    up: ['dir:up'],
    down: ['dir:down'],
    left: ['dir:left'],
    right: ['dir:right'],
    rotate: ['rotate'],
    start: ['start'],
    sound: ['sound'],
    menu: ['menu'],
  },
  sources: new Map(),   // source id (key / pointer) -> direction it holds
  repeatAt: new Map(),  // direction -> time of next synthesised repeat
  onEvent: null,        // (evt) => void, for shell-level handling

  emit(evt) {
    // Only a running game consumes queued events; paused/menu input must not
    // leak into the game on resume or start.
    if (Shell.state === State.PLAYING) {
      if (Shell.events.length >= MAX_QUEUED_EVENTS) Shell.events.shift();
      Shell.events.push(evt);
    }
    if (evt.type === 'sound') Sound.toggle();
    Shell.onEvent(evt);
    if (this.onEvent) this.onEvent(evt);
  },

  /** Handle a list of mapped actions for a press. */
  press(sourceId, actions) {
    Sound.unlock(); // first user gesture creates/resumes the AudioContext
    console.log(`[input] ${actions.join('+')}`); // presses only, no repeats
    for (const a of actions) {
      if (a.startsWith('dir:')) {
        const dir = a.slice(4);
        this.sources.set(sourceId, dir);
        if (Shell.state === State.PLAYING && !Shell.held.has(dir)) {
          Shell.held.add(dir);
          this.repeatAt.set(dir, performance.now() + REPEAT_FIRST_MS);
        }
        this.emit({ type: 'dir', dir });
      } else if (a === 'rotate') {
        // viaDir marks the rotate/action that ArrowUp adds to its dir press.
        const viaDir = actions.some((x) => x.startsWith('dir:'));
        this.emit({ type: 'rotate', viaDir });
        this.emit({ type: 'action', viaDir });
      } else {
        this.emit({ type: a });
      }
    }
  },

  release(sourceId) {
    const dir = this.sources.get(sourceId);
    if (dir === undefined) return;
    this.sources.delete(sourceId);
    // Direction stays held while another source still holds it.
    for (const d of this.sources.values()) if (d === dir) return;
    Shell.held.delete(dir);
    this.repeatAt.delete(dir);
  },

  releaseAll() {
    this.sources.clear();
    this.repeatAt.clear();
    Shell.held.clear();
  },

  /** Synthesise auto-repeat events into the queue; call once per frame. */
  update(now) {
    for (const dir of this.DIRS) {
      if (!Shell.held.has(dir)) {
        this.repeatAt.delete(dir); // cleared elsewhere (e.g. pause)
        continue;
      }
      if (!this.repeatAt.has(dir)) this.repeatAt.set(dir, now + REPEAT_FIRST_MS);
      let next = this.repeatAt.get(dir);
      if (now >= next) {
        this.emit({ type: 'dir', dir });
        next += REPEAT_EVERY_MS;
        if (next <= now) next = now + REPEAT_EVERY_MS;
        this.repeatAt.set(dir, next);
      }
    }
  },

  init() {
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const actions = this.KEY_MAP[key];
      if (!actions) return;
      e.preventDefault();
      if (e.repeat) return; // repeat is synthesised, not taken from the OS
      this.press('key:' + key, actions);
    });

    document.addEventListener('keyup', (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.release('key:' + key);
    });

    window.addEventListener('blur', () => this.releaseAll());

    for (const btn of document.querySelectorAll('[data-btn]')) {
      const actions = this.BUTTON_MAP[btn.dataset.btn];
      if (!actions) continue;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (btn.setPointerCapture) {
          try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
        this.press('ptr:' + e.pointerId, actions);
      });
      const up = (e) => this.release('ptr:' + e.pointerId);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  },
};

Input.init();

/* ---------- Pixel font (3x5, A-Z and 0-9) ---------- */
const Font = {
  W: 3,
  H: 5,
  GAP: 1,
  GLYPHS: {},  // filled below: 5 rows of 3 chars per glyph, '#' = lit
};

Font.GLYPHS = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'], J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'], N: ['###', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'], P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.##', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '##.'],
};

/** Pixel width of `text` (unknown chars and spaces still take a cell). */
Font.width = function (text) {
  return text.length ? text.length * (this.W + this.GAP) - this.GAP : 0;
};

/** Draw `text` with its top-left at (x, y). Unknown characters are blank. */
Font.draw = function (fb, text, x, y) {
  const s = String(text).toUpperCase();
  for (let i = 0; i < s.length; i++) {
    const g = this.GLYPHS[s[i]];
    if (g) fb.blit(g, x + i * (this.W + this.GAP), y);
  }
};

/** Draw `text` horizontally centred on the LCD. */
Font.drawCentered = function (fb, text, y) {
  this.draw(fb, text, Math.floor((COLS - this.width(String(text))) / 2), y);
};

/* ---------- Game selection menu, PAUSE and GAME OVER screens ---------- */
// The LCD is only 10 cells wide, so each game gets a two-letter code on the
// LCD; the full name is shown in the side panel for the highlighted game.
const Menu = {
  ITEMS: [
    { id: 'bricks', name: 'FALLING BRICKS', code: 'FB' },
    { id: 'snake',  name: 'SNAKE',          code: 'SN' },
    { id: 'race',   name: 'RACING',         code: 'RC' },
    { id: 'tank',   name: 'TANK',           code: 'TK' },
  ],
  ROW_STEP: 5,
  BLINK_MS: 400,
  MARKER: ['#.', '##', '#.'],
  selected: 0,
  skipAction: false,

  current() { return this.ITEMS[this.selected]; },

  move(delta) {
    const n = this.ITEMS.length;
    this.selected = (this.selected + delta + n) % n;
    console.log(`[menu] select ${this.current().id}`);
    Shell.refreshHud();
  },

  launch() {
    const item = this.current();
    if (Shell.start(item.id)) {
      console.log(`[menu] launch ${item.id}`);
    } else {
      // Games register themselves (Tasks 8-11); until then nothing to start.
      console.log(`[menu] launch ${item.id} (not available yet)`);
    }
  },

  onEvent(evt) {
    if (Shell.state !== State.MENU) return;
    if (evt.type === 'dir' && (evt.dir === 'up' || evt.dir === 'down')) {
      this.move(evt.dir === 'up' ? -1 : 1);
      // ArrowUp also emits rotate+action in the same press: swallow those.
      this.skipAction = true;
      Promise.resolve().then(() => { this.skipAction = false; });
    } else if (evt.type === 'start' || (evt.type === 'action' && !this.skipAction)) {
      this.launch();
    }
  },

  draw(fb) {
    const blinkOn = Math.floor(performance.now() / this.BLINK_MS) % 2 === 0;
    this.ITEMS.forEach((item, i) => {
      const y = i * this.ROW_STEP;
      Font.draw(fb, item.code, 3, y);
      if (i === this.selected && blinkOn) fb.blit(this.MARKER, 0, y + 1);
    });
  },

  drawPause(fb) {
    fb.clear();
    Font.draw(fb, 'PA', 1, 3);
    Font.draw(fb, 'US', 1, 9);
    Font.drawCentered(fb, 'E', 15);
  },

  /** GAME (800 ms), OVER (800 ms), then the final score (last 6 digits) for 2.4 s. */
  drawGameOver(fb, score, elapsed) {
    fb.clear();
    const page = Math.min(2, Math.floor(elapsed / GAMEOVER_WORD_MS));
    if (page === 0) {
      Font.draw(fb, 'GA', 1, 4);
      Font.draw(fb, 'ME', 1, 10);
    } else if (page === 1) {
      Font.draw(fb, 'OV', 1, 4);
      Font.draw(fb, 'ER', 1, 10);
    } else {
      const digits = String(Math.max(0, Math.floor(score))).slice(-6).padStart(6, '0');
      for (let r = 0; r < 3; r++) Font.draw(fb, digits.slice(r * 2, r * 2 + 2), 1, 1 + r * 6);
    }
  },
};

/* ---------- Falling Bricks ---------- */
const Bricks = {
  id: 'bricks',
  name: 'FALLING BRICKS',
  liveInput: true,   // input handled every frame; tick() only applies gravity

  DOUBLE_TAP_MS: 300,
  LONG_PRESS_MS: 350,
  LINE_POINTS: [0, 100, 300, 500, 800],
  LINES_PER_LEVEL: 10,

  /** Base shapes in an NxN box ('#' = filled); rotations are derived once. */
  SHAPES: {
    I: ['####', '....', '....', '....'],
    O: ['##', '##'],
    T: ['.#.', '###', '...'],
    S: ['.##', '##.', '...'],
    Z: ['##.', '.##', '...'],
    L: ['..#', '###', '...'],
    J: ['#..', '###', '...'],
  },
  ORDER: ['I', 'O', 'T', 'S', 'Z', 'L', 'J'],
  ROT: null,   // ROT[name][rotation] = [[x, y] x4]

  field: null,   // ROWS arrays of COLS cells (0/1)
  piece: null,   // { name, rot, x, y }
  lines: 0,
  level: 1,
  lastDownPress: -Infinity,
  downHeldSince: 0,
  downReleased: true,
  hardLatch: false,

  buildRotations() {
    this.ROT = {};
    for (const name of this.ORDER) {
      const n = this.SHAPES[name].length;
      let grid = this.SHAPES[name].map((r) => r.split('').map((c) => c === '#'));
      const rots = [];
      for (let r = 0; r < 4; r++) {
        const cells = [];
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (grid[y][x]) cells.push([x, y]);
        rots.push(cells);
        // rotate 90 degrees clockwise
        grid = grid[0].map((_, x) => grid.map((row) => row[x]).reverse());
      }
      this.ROT[name] = rots;
    }
  },

  init() {
    if (!this.ROT) this.buildRotations();
    this.field = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    this.lines = 0;
    this.level = 1;
    this.lastDownPress = -Infinity;
    this.downReleased = true;
    this.hardLatch = false;
    this.spawn();
  },

  cellsOf(p) {
    return this.ROT[p.name][p.rot].map(([cx, cy]) => [p.x + cx, p.y + cy]);
  },

  /** True when every cell of `p` is inside the field and unlocked. */
  fits(p) {
    for (const [x, y] of this.cellsOf(p)) {
      if (x < 0 || x >= COLS || y >= ROWS) return false;
      if (y >= 0 && this.field[y][x]) return false;
    }
    return true;
  },

  spawn() {
    const name = this.ORDER[Math.floor(Math.random() * this.ORDER.length)];
    const n = this.SHAPES[name].length;
    const p = { name, rot: 0, x: Math.floor((COLS - n) / 2), y: 0 };
    if (!this.fits(p)) {
      this.piece = p;
      console.log(`[bricks] game over score=${Shell.score}`);
      Shell.endGame();
      return false;
    }
    this.piece = p;
    return true;
  },

  tryMove(dx, dy) {
    const p = this.piece;
    const moved = { ...p, x: p.x + dx, y: p.y + dy };
    if (!this.fits(moved)) return false;
    this.piece = moved;
    return true;
  },

  tryRotate() {
    const p = this.piece;
    const rot = (p.rot + 1) % 4;
    for (const dx of [0, -1, 1, -2, 2]) {
      const cand = { ...p, rot, x: p.x + dx };
      if (this.fits(cand)) { this.piece = cand; return true; }
    }
    return false;
  },

  lock() {
    for (const [x, y] of this.cellsOf(this.piece)) {
      if (y >= 0 && y < ROWS) this.field[y][x] = 1;
    }
    console.log(`[bricks] lock ${this.piece.name}`);
    const cleared = this.clearLines();
    if (cleared > 0) {
      Sound.play('clear');
      Shell.addScore(this.LINE_POINTS[cleared]);
      const before = this.level;
      this.lines += cleared;
      this.level = 1 + Math.floor(this.lines / this.LINES_PER_LEVEL);
      console.log(`[bricks] clear ${cleared} lines=${this.lines} level=${this.level}`);
      if (this.level !== before) console.log(`[bricks] level up -> ${this.level}`);
    } else {
      Sound.play('lock');
    }
    this.spawn();
  },

  clearLines() {
    const kept = this.field.filter((row) => !row.every((c) => c));
    const n = ROWS - kept.length;
    for (let i = 0; i < n; i++) kept.unshift(new Array(COLS).fill(0));
    this.field = kept;
    return n;
  },

  hardDrop() {
    while (this.tryMove(0, 1)) { /* fall to lowest free position */ }
    this.lock();
  },

  onInput(evt, held) {
    if (!this.piece) return;
    const now = performance.now();

    // Track Down press/release edges to tell a double-tap from auto-repeat.
    if (!held.has('down')) {
      this.downReleased = true;
      this.hardLatch = false;
      this.downHeldSince = 0;
    } else if (!this.downHeldSince) {
      this.downHeldSince = now;
    }

    if (evt) {
      if (evt.type === 'dir' && evt.dir === 'left') {
        if (this.tryMove(-1, 0)) Sound.play('move');
      } else if (evt.type === 'dir' && evt.dir === 'right') {
        if (this.tryMove(1, 0)) Sound.play('move');
      } else if (evt.type === 'rotate') {
        if (this.tryRotate()) Sound.play('rotate');
      } else if (evt.type === 'dir' && evt.dir === 'down' && !this.hardLatch) {
        const fresh = this.downReleased;
        this.downReleased = false;
        if (fresh && now - this.lastDownPress <= this.DOUBLE_TAP_MS) {
          this.lastDownPress = -Infinity;
          this.hardLatch = true;
          this.hardDrop();
          return;
        }
        if (fresh) this.lastDownPress = now;
        if (this.tryMove(0, 1)) Sound.play('move');
      }
      // `action` is ignored: Rotate is handled via `rotate` only.
    }

    // Long-press Down: hard drop once per hold.
    if (held.has('down') && !this.hardLatch && this.downHeldSince &&
        now - this.downHeldSince >= this.LONG_PRESS_MS) {
      this.hardLatch = true;
      this.hardDrop();
    }
  },

  tick() {
    if (!this.piece) return;
    if (!this.tryMove(0, 1)) this.lock();
  },

  draw(fb) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) if (this.field[y][x]) fb.set(x, y, 1);
    }
    if (this.piece && Shell.state !== State.GAMEOVER) {
      for (const [x, y] of this.cellsOf(this.piece)) fb.set(x, y, 1);
    }
  },

  getHUD() {
    return { score: Shell.score, speed: this.level, level: this.level };
  },
};

Shell.register(Bricks);

/* ---------- Snake ---------- */
const Snake = {
  id: 'snake',
  name: 'SNAKE',

  FOOD_POINTS: 10,
  FOOD_PER_SPEED: 5,
  START_LENGTH: 3,
  VECTORS: { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] },

  body: null,      // [{x, y}], head first
  dir: 'right',    // direction of the last completed move
  nextDir: 'right',// direction requested for the next move
  food: null,      // {x, y}
  eaten: 0,
  speed: 1,

  init() {
    const hx = Math.floor(COLS / 2);
    const hy = Math.floor(ROWS / 2);
    this.body = [];
    for (let i = 0; i < this.START_LENGTH; i++) this.body.push({ x: hx - i, y: hy });
    this.dir = 'right';
    this.nextDir = 'right';
    this.eaten = 0;
    this.speed = 1;
    this.food = null;
    this.placeFood();
  },

  isOccupied(x, y) {
    return this.body.some((s) => s.x === x && s.y === y);
  },

  /** Put food on a free cell: random tries first, then a linear scan. */
  placeFood() {
    for (let i = 0; i < 200; i++) {
      const x = Math.floor(Math.random() * COLS);
      const y = Math.floor(Math.random() * ROWS);
      if (!this.isOccupied(x, y)) { this.food = { x, y }; return true; }
    }
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!this.isOccupied(x, y)) { this.food = { x, y }; return true; }
      }
    }
    this.food = null; // board full
    return false;
  },

  onInput(evt) {
    if (!evt || evt.type !== 'dir') return; // rotate/action from ArrowUp ignored
    const v = this.VECTORS[evt.dir];
    const cur = this.VECTORS[this.dir];
    // Ignore a 180-degree reversal relative to the last completed move.
    if (v[0] === -cur[0] && v[1] === -cur[1]) return;
    this.nextDir = evt.dir;
  },

  tick() {
    if (!this.body) return;
    this.dir = this.nextDir;
    const [dx, dy] = this.VECTORS[this.dir];
    const head = this.body[0];
    const nx = head.x + dx;
    const ny = head.y + dy;

    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return this.die('wall');

    const eating = !!this.food && nx === this.food.x && ny === this.food.y;
    // The tail cell is vacated this tick unless the snake grows.
    const checkLen = eating ? this.body.length : this.body.length - 1;
    for (let i = 0; i < checkLen; i++) {
      if (this.body[i].x === nx && this.body[i].y === ny) return this.die('self');
    }

    this.body.unshift({ x: nx, y: ny });
    if (!eating) { this.body.pop(); return; }

    this.eaten++;
    Shell.addScore(this.FOOD_POINTS);
    Sound.play('eat');
    console.log(`[snake] eat food=${this.eaten} length=${this.body.length}`);
    const newSpeed = 1 + Math.floor(this.eaten / this.FOOD_PER_SPEED);
    if (newSpeed !== this.speed) {
      this.speed = newSpeed;
      console.log(`[snake] speed up -> ${this.speed}`);
    }
    if (!this.placeFood()) this.die('full');
  },

  die(reason) {
    console.log(`[snake] game over (${reason}) score=${Shell.score}`);
    Shell.endGame();
  },

  draw(fb) {
    if (!this.body) return;
    for (const s of this.body) fb.set(s.x, s.y, 1);
    if (this.food) {
      // Blink the food so it reads differently from the body.
      if (Math.floor(performance.now() / 250) % 2 === 0) fb.set(this.food.x, this.food.y, 1);
    }
  },

  getHUD() {
    return { score: Shell.score, speed: this.speed, level: this.speed };
  },
};

Shell.register(Snake);

/* ---------- Racing ---------- */
const Racing = {
  id: 'race',
  name: 'RACING',
  liveInput: true,   // lane changes apply immediately; tick() scrolls traffic

  CAR_W: 3,
  CAR_H: 4,
  MIN_X: 1,          // columns 0 and COLS-1 are the dashed side guides
  MAX_X: COLS - 1 - 3,
  PLAYER_Y: ROWS - 4,
  PASS_POINTS: 10,
  TICKS_PER_SPEED: 30,
  CAR: ['.#.', '###', '.#.', '#.#'],
  RIVAL: ['#.#', '.#.', '###', '.#.'],

  px: 0,
  rivals: null,      // [{x, y}] y = top row, starts above the LCD
  ticks: 0,
  sinceSpawn: 0,
  passed: 0,
  speed: 1,
  scroll: 0,

  init() {
    this.px = Math.floor((COLS - this.CAR_W) / 2);
    this.rivals = [];
    this.ticks = 0;
    this.sinceSpawn = this.spawnInterval(); // first rival appears right away
    this.passed = 0;
    this.speed = 1;
    this.scroll = 0;
  },

  /** Ticks between spawns; shrinks as speed rises, never below the floor. */
  spawnInterval() {
    return Math.max(6, 11 - this.speed);
  },

  collides() {
    for (const r of this.rivals) {
      if (r.x < this.px + this.CAR_W && r.x + this.CAR_W > this.px &&
          r.y < this.PLAYER_Y + this.CAR_H && r.y + this.CAR_H > this.PLAYER_Y) return true;
    }
    return false;
  },

  onInput(evt) {
    if (!this.rivals || !evt || evt.type !== 'dir') return;
    const dx = evt.dir === 'left' ? -1 : evt.dir === 'right' ? 1 : 0;
    if (!dx) return;
    const nx = Math.min(this.MAX_X, Math.max(this.MIN_X, this.px + dx));
    if (nx === this.px) return;
    this.px = nx;
    Sound.play('move');
    if (this.collides()) this.crash();
  },

  tick() {
    if (!this.rivals) return;
    this.ticks++;
    this.scroll = (this.scroll + 1) % 4;

    for (const r of this.rivals) r.y++;
    if (this.collides()) return this.crash();

    // Rivals whose top row has passed the bottom edge are gone: score them.
    const before = this.rivals.length;
    this.rivals = this.rivals.filter((r) => r.y < ROWS);
    const gone = before - this.rivals.length;
    if (gone > 0) {
      this.passed += gone;
      Shell.addScore(this.PASS_POINTS * gone);
      console.log(`[race] rival passed total=${this.passed}`);
    }

    if (++this.sinceSpawn >= this.spawnInterval()) {
      this.sinceSpawn = 0;
      const x = this.MIN_X + Math.floor(Math.random() * (this.MAX_X - this.MIN_X + 1));
      this.rivals.push({ x, y: -this.CAR_H });
    }

    const newSpeed = 1 + Math.floor(this.ticks / this.TICKS_PER_SPEED);
    if (newSpeed !== this.speed) {
      this.speed = newSpeed;
      console.log(`[race] speed up -> ${this.speed}`);
    }
  },

  crash() {
    console.log(`[race] game over score=${Shell.score}`);
    Shell.endGame();
  },

  draw(fb) {
    if (!this.rivals) return;
    // Dashed side guides, scrolling with the road.
    for (let y = 0; y < ROWS; y++) {
      if ((y + this.scroll) % 4 < 2) { fb.set(0, y, 1); fb.set(COLS - 1, y, 1); }
    }
    for (const r of this.rivals) fb.blit(this.RIVAL, r.x, r.y);
    fb.blit(this.CAR, this.px, this.PLAYER_Y);
  },

  getHUD() {
    return { score: Shell.score, speed: this.speed, level: this.speed };
  },
};

Shell.register(Racing);

/* ---------- Tank ---------- */
const Tank = {
  id: 'tank',
  name: 'TANK',
  liveInput: true,   // move/fire apply immediately; tick() moves bullets and AI

  SIZE: 3,
  MAX_X: COLS - 3,
  MAX_Y: ROWS - 3,
  LIVES: 3,
  MAX_ENEMIES: 4,
  MAX_ENEMY_BULLETS: 3,
  MAX_PLAYER_BULLETS: 2,
  KILL_POINTS: 100,
  KILLS_PER_LEVEL: 5,
  INVULN_TICKS: 8,
  VEC: { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] },
  PATTERNS: {
    up: ['.#.', '###', '###'],
    down: ['###', '###', '.#.'],
    left: ['.##', '###', '.##'],
    right: ['##.', '###', '##.'],
  },

  p: null,           // {x, y, dir}
  lives: 0,
  invuln: 0,
  enemies: null,     // [{x, y, dir}]
  pBullets: null,    // [{x, y, dx, dy}]
  eBullets: null,
  kills: 0,
  level: 1,
  ticks: 0,
  sinceSpawn: 0,
  prevEvts: null,    // last two events seen, to recognise ArrowUp's extra action

  init() {
    this.lives = this.LIVES;
    this.kills = 0;
    this.level = 1;
    this.ticks = 0;
    this.sinceSpawn = this.spawnInterval();
    this.enemies = [];
    this.pBullets = [];
    this.eBullets = [];
    this.prevEvts = [];
    this.respawn();
    this.invuln = 0;
  },

  respawn() {
    this.p = { x: Math.floor((COLS - this.SIZE) / 2), y: this.MAX_Y, dir: 'up' };
    this.invuln = this.INVULN_TICKS;
  },

  spawnInterval() {
    return Math.max(3, 9 - this.level);
  },

  boxHit(t, x, y) {
    return x >= t.x && x < t.x + this.SIZE && y >= t.y && y < t.y + this.SIZE;
  },

  boxesOverlap(ax, ay, bx, by) {
    return ax < bx + this.SIZE && ax + this.SIZE > bx &&
           ay < by + this.SIZE && ay + this.SIZE > by;
  },

  /** True when a tank at (x, y) would overlap another tank (except `self`). */
  blocked(x, y, self) {
    if (self !== this.p && this.boxesOverlap(x, y, this.p.x, this.p.y)) return true;
    for (const e of this.enemies) {
      if (e !== self && this.boxesOverlap(x, y, e.x, e.y)) return true;
    }
    return false;
  },

  onInput(evt) {
    if (!this.p) return;
    if (!evt) { this.prevEvts = []; return; }
    const prev = this.prevEvts;
    prev.push(evt.type === 'dir' ? 'dir:' + evt.dir : evt.type);
    if (prev.length > 3) prev.shift();

    if (evt.type === 'dir') {
      const [dx, dy] = this.VEC[evt.dir];
      this.p.dir = evt.dir;
      const nx = Math.min(this.MAX_X, Math.max(0, this.p.x + dx));
      const ny = Math.min(this.MAX_Y, Math.max(0, this.p.y + dy));
      if ((nx !== this.p.x || ny !== this.p.y) &&
          (this.invuln > 0 || !this.blocked(nx, ny, this.p))) {
        this.p.x = nx;
        this.p.y = ny;
        Sound.play('move');
      }
    } else if (evt.type === 'action') {
      // ArrowUp emits dir:up, rotate, action; that action is not a fire press.
      if (evt.viaDir) return;
      this.fire();
    }
  },

  fire() {
    if (this.pBullets.length >= this.MAX_PLAYER_BULLETS) return;
    const { x, y, dir } = this.p;
    const [dx, dy] = this.VEC[dir];
    const bx = x + 1 + dx * 2;
    const by = y + 1 + dy * 2;
    if (bx < 0 || bx >= COLS || by < 0 || by >= ROWS) return;
    Sound.play('shoot');
    const b = { x: bx, y: by, dx, dy };
    if (!this.hitEnemy(b)) this.pBullets.push(b);
  },

  /** Resolve a player bullet against enemies; returns true if it was spent. */
  hitEnemy(b) {
    const i = this.enemies.findIndex((e) => this.boxHit(e, b.x, b.y));
    if (i < 0) return false;
    this.enemies.splice(i, 1);
    this.kills++;
    Sound.play('hit');
    Shell.addScore(this.KILL_POINTS);
    console.log(`[tank] kill total=${this.kills}`);
    const lvl = 1 + Math.floor(this.kills / this.KILLS_PER_LEVEL);
    if (lvl !== this.level) {
      this.level = lvl;
      console.log(`[tank] level up -> ${this.level}`);
    }
    return true;
  },

  tick() {
    if (!this.p) return;
    this.ticks++;
    if (this.invuln > 0) this.invuln--;

    // Player bullets (swept in 1-cell steps, so no tunnelling).
    const keep = [];
    for (const b of this.pBullets) {
      b.x += b.dx;
      b.y += b.dy;
      if (b.x < 0 || b.x >= COLS || b.y < 0 || b.y >= ROWS) continue;
      if (this.hitEnemy(b)) continue;
      keep.push(b);
    }
    this.pBullets = keep;

    // Enemy bullets.
    const ekeep = [];
    for (const b of this.eBullets) {
      b.y += 1;
      if (b.y >= ROWS) continue;
      if (this.invuln === 0 && this.boxHit(this.p, b.x, b.y)) {
        this.playerHit();
        return;
      }
      ekeep.push(b);
    }
    this.eBullets = ekeep;

    this.moveEnemies();

    if (++this.sinceSpawn >= this.spawnInterval() && this.enemies.length < this.MAX_ENEMIES) {
      this.spawnEnemy();
    }
  },

  spawnEnemy() {
    const xs = [];
    for (let x = 0; x <= this.MAX_X; x++) if (!this.blocked(x, 0, null)) xs.push(x);
    if (xs.length === 0) return;
    this.sinceSpawn = 0;
    const x = xs[Math.floor(Math.random() * xs.length)];
    this.enemies.push({ x, y: 0, dir: 'down' });
  },

  moveEnemies() {
    for (const e of this.enemies) {
      // Mostly advance toward the bottom; sometimes sidestep.
      if (Math.random() < 0.3) {
        const dx = Math.random() < 0.5 ? -1 : 1;
        const nx = e.x + dx;
        if (nx >= 0 && nx <= this.MAX_X && !this.blocked(nx, e.y, e)) e.x = nx;
      } else if (e.y < this.MAX_Y && !this.blocked(e.x, e.y + 1, e)) {
        e.y++;
      }
      if (this.eBullets.length < this.MAX_ENEMY_BULLETS && Math.random() < 0.15 &&
          e.y + this.SIZE < ROWS) {
        this.eBullets.push({ x: e.x + 1, y: e.y + this.SIZE });
      }
    }
  },

  playerHit() {
    this.lives--;
    Sound.play('hit');
    console.log(`[tank] life lost, lives=${this.lives}`);
    this.eBullets = [];
    this.pBullets = [];
    if (this.lives <= 0) {
      console.log(`[tank] game over score=${Shell.score}`);
      Shell.endGame();
      return;
    }
    this.respawn();
  },

  draw(fb) {
    if (!this.p) return;
    for (const e of this.enemies) fb.blit(this.PATTERNS.down, e.x, e.y);
    // Blink while invulnerable after a hit.
    if (this.invuln === 0 || this.invuln % 2 === 0) {
      fb.blit(this.PATTERNS[this.p.dir], this.p.x, this.p.y);
    }
    for (const b of this.pBullets) fb.set(b.x, b.y, 1);
    for (const b of this.eBullets) fb.set(b.x, b.y, 1);
  },

  getHUD() {
    return { score: Shell.score, speed: this.level, level: this.level, lives: this.lives };
  },
};

Shell.register(Tank);

Input.onEvent = (evt) => Menu.onEvent(evt);
Shell.hooks.drawMenu = (fb) => Menu.draw(fb);
Shell.hooks.drawPause = (fb) => Menu.drawPause(fb);
Shell.hooks.drawGameOver = (fb, score) => Menu.drawGameOver(fb, score);

Shell.run();

// Live debug handle for the browser console.
window.__brickback = {
  get state() { return Shell.state; },
  get tickInterval() { return Shell.currentInterval(); },
  get score() { return Shell.score; },
  get muted() { return Sound.muted; },
  sound: Sound,
  storage: Store,
};
