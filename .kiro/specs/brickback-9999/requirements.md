# BrickBack 9999 — Requirements

## Introduction

BrickBack 9999 is a web revival of the classic "9999-in-1" handheld brick game
(the yellow handheld with a 10×20 dot-matrix LCD) rebuilt for the browser.
It recreates the look, feel, and sound of the original device — a monochrome
dot-matrix playfield framed by a virtual handheld shell with chunky physical
buttons — and ships four of its signature games: Falling Bricks, Snake,
Racing, and Tank. The app is a single static web application (plain
HTML/CSS/JS, no build step, no external assets) that runs on desktop and
mobile browsers. All code, names, artwork, and sounds are original; only the
generic, well-known game mechanics are recreated.

## Glossary

- **LCD**: the 10-column × 20-row dot-matrix playfield.
- **Cell**: one dot on the LCD; either lit (filled) or unlit (shown as a faint
  ghost outline, like a real LCD segment).
- **Shell**: the virtual handheld casing rendered around the LCD, including
  side info panels and on-screen buttons.
- **Game Module**: one of the four games (Falling Bricks, Snake, Racing, Tank)
  implementing a shared init/update/render/input interface.
- **Tick**: one fixed game-logic step; tick rate increases with Speed.
- **Player**: the person playing in the browser.

## Requirements

### Requirement 1: Handheld shell and LCD display

**User Story:** As a Player, I want the app to look and feel like the classic
handheld, so that the revival is instantly recognisable and nostalgic.

#### Acceptance Criteria

1. THE LCD SHALL render a playfield of exactly 10 columns × 20 rows of cells.
2. THE LCD SHALL render unlit cells as faint ghost outlines and lit cells as
   solid dark blocks, matching a monochrome LCD appearance.
3. THE Shell SHALL display a Score panel, a High Score panel, a Speed
   indicator, and a Level indicator beside the LCD.
4. THE Shell SHALL present the playfield inside a handheld-style casing with
   visible on-screen buttons below the LCD.
5. WHEN the browser viewport changes size, THE Shell SHALL scale to fit while
   preserving the LCD aspect ratio and keeping every button reachable.

### Requirement 2: Game selection menu

**User Story:** As a Player, I want to choose which of the four games to
play, so that one device gives me the full brick-game set.

#### Acceptance Criteria

1. WHEN the app loads, THE Shell SHALL show a game selection menu on the LCD
   listing Falling Bricks, Snake, Racing, and Tank.
2. WHEN the Player presses Up or Down, THE menu SHALL move the selection
   highlight to the adjacent game.
3. WHEN the Player presses Start or the Action button on a highlighted game,
   THE Shell SHALL start that game.
4. WHEN a game ends, THE Shell SHALL return to the game selection menu after
   showing the final score.

### Requirement 3: Falling Bricks game

**User Story:** As a Player, I want to play the falling-block puzzle, so that
I can stack pieces, clear lines, and chase a high score.

#### Acceptance Criteria

1. THE Falling Bricks game SHALL spawn one of the seven standard four-cell
   pieces (I, O, T, S, Z, L, J) at the top-centre of the LCD.
2. WHEN the Player presses Left or Right, THE active piece SHALL move one
   cell in that direction if the target cells are free.
3. WHEN the Player presses the Rotate/Action button, THE active piece SHALL
   rotate 90 degrees if the rotated position is free.
4. WHEN the Player presses Down, THE active piece SHALL move down faster
   (soft drop); WHEN the Player long-presses or double-presses Down, THE
   piece SHALL drop straight to the lowest free position (hard drop).
5. WHEN a piece lands, THE game SHALL lock it into the field and spawn the
   next piece.
6. WHEN one or more rows are completely filled, THE game SHALL clear those
   rows, drop the rows above, and add points (100/300/500/800 for 1/2/3/4
   rows).
7. WHEN cleared lines reach each multiple of 10, THE game SHALL raise the
   Level and increase the falling Speed.
8. IF a newly spawned piece overlaps locked cells, THEN THE game SHALL end
   and display the final score.

### Requirement 4: Snake game

**User Story:** As a Player, I want to play the snake game, so that I can
grow the snake and score by eating food.

#### Acceptance Criteria

1. THE Snake game SHALL start with a snake of length 3 near the centre of the
   LCD and one food cell placed on a free cell.
2. WHEN the Player presses a direction button, THE snake SHALL turn in that
   direction, ignoring a 180-degree reversal into itself.
3. WHEN the snake's head reaches the food cell, THE game SHALL grow the snake
   by one cell, add 10 points, and place new food on a free cell.
4. WHEN every 5 food items are eaten, THE game SHALL increase the Speed.
5. IF the snake's head hits a wall or its own body, THEN THE game SHALL end
   and display the final score.

### Requirement 5: Racing game

**User Story:** As a Player, I want to dodge traffic in the racing game, so
that I can survive longer and score more as speed rises.

#### Acceptance Criteria

1. THE Racing game SHALL render a road occupying the LCD width with the
   Player's car fixed near the bottom, and rival cars entering from the top.
2. WHEN the Player presses Left or Right, THE car SHALL shift one lane/cell
   in that direction within the road bounds.
3. THE game SHALL scroll rival cars downward at the current Speed and SHALL
   increase Speed the longer the Player survives.
4. WHEN a rival car passes the bottom edge, THE game SHALL add points.
5. IF the Player's car overlaps a rival car, THEN THE game SHALL end and
   display the final score.

### Requirement 6: Tank game

**User Story:** As a Player, I want to battle enemy tanks, so that I can
shoot targets and defend myself on the tiny battlefield.

#### Acceptance Criteria

1. THE Tank game SHALL place the Player's tank at the bottom-centre of the
   LCD and spawn enemy tanks at the top.
2. WHEN the Player presses a direction button, THE tank SHALL move one cell
   and face that direction.
3. WHEN the Player presses the Action button, THE tank SHALL fire a bullet in
   its facing direction, with at most 2 Player bullets active at once.
4. WHEN a Player bullet hits an enemy tank, THE game SHALL destroy that tank
   and add 100 points.
5. WHEN an enemy tank is destroyed or leaves, THE game SHALL spawn
   replacements so the battle continues, with spawn rate rising by Level.
6. IF an enemy bullet or an enemy tank touches the Player's tank, THEN THE
   game SHALL lose one of 3 lives; IF lives reach 0, THEN THE game SHALL end
   and display the final score.

### Requirement 7: Controls — on-screen buttons and keyboard

**User Story:** As a Player, I want both chunky on-screen buttons and
keyboard controls, so that I can play on my phone or my computer.

#### Acceptance Criteria

1. THE Shell SHALL provide on-screen buttons for Up, Down, Left, Right,
   Rotate/Action, Start/Pause, Sound, and Reset/Menu.
2. WHEN the Player taps or clicks an on-screen button, THE Shell SHALL
   deliver the same input as the matching keyboard key.
3. THE Shell SHALL map keyboard Arrow Keys and WASD to directions, Space or
   Arrow Up to Rotate/Action, P to Pause, M to Sound, and Enter to Start.
4. WHEN a direction button is held, THE input SHALL repeat at a steady rate
   so pieces and characters can be moved across the field with one hold.
5. THE on-screen buttons SHALL be large enough to tap reliably on a phone
   screen (at least 48×48 CSS pixels).

### Requirement 8: Sound — WebAudio beeps

**User Story:** As a Player, I want the classic beep sounds, so that the
games feel like the original device.

#### Acceptance Criteria

1. THE app SHALL generate all sounds with the WebAudio API (oscillator
   beeps); no audio files SHALL be loaded.
2. WHEN the Player moves, rotates, locks a piece, clears a line, eats food,
   shoots, or destroys a target, THE app SHALL play a short distinct beep for
   that event.
3. WHEN a game starts and when a game ends, THE app SHALL play a short
   multi-beep jingle.
4. WHEN the Player presses the Sound button or M, THE app SHALL toggle all
   sound on or off and remember the choice.
5. THE app SHALL start audio only after the Player's first interaction, to
   satisfy browser autoplay policies.

### Requirement 9: Pause and game state

**User Story:** As a Player, I want to pause and resume, so that I can stop
and continue a game at any time.

#### Acceptance Criteria

1. WHEN the Player presses Start/Pause or P during a game, THE game SHALL
   pause and show a pause indication on the LCD.
2. WHEN the Player presses Start/Pause or P while paused, THE game SHALL
   resume from the paused state.
3. WHEN the browser tab becomes hidden during a game, THE game SHALL pause
   automatically.
4. WHEN the Player presses Reset/Menu during a game, THE Shell SHALL ask for
   no confirmation, end the game, and return to the menu.

### Requirement 10: High scores persistence

**User Story:** As a Player, I want my best scores saved, so that I can try
to beat them next time.

#### Acceptance Criteria

1. WHEN a game ends, IF the final score exceeds the stored high score for
   that game, THEN THE app SHALL save it as the new high score.
2. THE app SHALL store high scores per game in the browser's localStorage.
3. WHEN the app loads, THE Shell SHALL read stored high scores and show the
   current game's high score in the High Score panel.
4. IF localStorage is unavailable, THEN THE app SHALL continue to work with
   in-memory high scores only.

### Requirement 11: Static, dependency-free delivery

**User Story:** As a Player, I want the app to load instantly anywhere, so
that I can play from any static hosting or straight from the repo.

#### Acceptance Criteria

1. THE app SHALL consist only of static HTML, CSS, and JavaScript files with
   no build step and no external network dependencies.
2. THE app SHALL be fully playable with the network disconnected after first
   load.
3. THE app SHALL run in current Chrome, Edge, Firefox, and Safari on desktop
   and mobile.
