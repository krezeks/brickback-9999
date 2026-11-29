# BrickBack 9999

A web revival of the classic "9999-in-1" handheld brick game — the yellow
handheld and its 10×20 dot-matrix LCD, rebuilt for the browser.

Four games on one tiny screen, just like the original device:

- **Falling Bricks** — stack the falling pieces, clear lines, level up
- **Snake** — eat, grow, don't bite yourself
- **Racing** — dodge the traffic as the speed climbs
- **Tank** — defend the bottom line against enemy tanks

Wrapped in a virtual handheld shell with chunky on-screen buttons, WebAudio
beep sounds, speed/level progression, and per-game high scores saved in your
browser. No build step, no dependencies — just open `index.html`.

## Controls

| Action        | Keyboard        | On-screen |
| ------------- | --------------- | --------- |
| Move          | Arrows / WASD   | D-pad     |
| Rotate / Fire | Space / ↑       | Big round button |
| Start         | Enter           | START     |
| Pause         | P               | START/PAUSE |
| Sound on/off  | M               | SOUND     |
| Back to menu  | —               | RESET     |

## Run it

Open `index.html` in any modern browser, or serve the folder:

```bash
npx serve .
```

## Built with

Spec-first with [Kiro](https://kiro.dev) — see `.kiro/specs/brickback-9999/`
for the requirements, design, and task plan. Created for the
[Kiroween 2026](https://kiroween.devpost.com) hackathon (Resurrection
category). All code, names, artwork, and sounds are original; only the
generic classic game mechanics are recreated.

## License

MIT — see [LICENSE](LICENSE).
