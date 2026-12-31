# The game contract

A game is `games/<id>/game.js`: one function, `game(ctx)`, that returns an object. Nothing else may be in the file.

```js
function game(ctx) {
  var kit = ctx.kit; // pure helpers (below)
  return {
    width: 240,                      // the game's own units, 64 to 480; the runtime scales it to fit
    height: 320,                     // 64 to 640
    controls: ["left", "right", "a"], // the touch buttons: any of left, up, down, right, a, b; or "stick" (below)
    action: "Jump",                  // the label of the "a" button (12 characters)
    // action2: "Fire",              // and of the "b" button, for a game that has one
    help: "Left and right move, Jump jumps.",
    pointer: false,                  // true for a game that reads taps, drags or swipes on the board (below)
    // bot: function (s, rand) {...}  // optional: a player written in code, for a demo and as proof (below)
    letters: false,                  // true for a game that takes typed letters (below)
    start: function (rand, saved, info) { // saved: what it kept last time; info.day: today (below)
      return { score: 0, over: false, x: 120 };
    },
    step: function (s, input, rand) { // 60 times a second
      if (input.left) s.x -= 2;
      if (input.hit.a) s.score += 1; // hit: pressed since the last step
      return s;
    },
    draw: function (s) {
      return [kit.shape.rect(0, 0, 240, 320, "bg"), kit.shape.circle(s.x, 300, 8, "a1")];
    },
  };
}
```

## Input

`input` has `left`, `right`, `up`, `down` and `a` (true while held) and `hit` (the same keys, true only on the step
after they were pressed). The keyboard maps arrows and WASD to directions, and space, Enter, X and Z to `a`. P and
Escape pause; the runtime handles that, the game never sees it.

### A second button and a stick

A game that needs more asks for it in `controls`. A game that does not is played exactly as before.

```js
controls: ["stick", "a", "b"], action: "Jump", action2: "Fire",
...
s.x += input.stick.x * 2;            // -1 (left) to 1 (right)
s.y += input.stick.y * 2;            // -1 (up) to 1 (down), as on the board
if (input.hit.b) fire(s);
```

- **`"b"`** is a second action button, labelled `action2` (12 characters): `input.b` and `input.hit.b`. On a keyboard it
  is X or E; Space, Enter and Z stay `a`. It cannot go with `letters: true`, which takes those keys.
- **`"stick"`** puts an analog stick for the thumb in place of the direction buttons, so list it without `left`,
  `right`, `up` and `down`. `input.stick` is `{ x, y }`, never longer than 1. The arrows and WASD drive it at full tilt.
  Pushed half way or more it also holds `input.left`, `right`, `up` or `down`, so a menu that reads those works too.
- **Drag to look.** With `pointer: true`, `kit.pointer.drag(input.pointer)` is how far the finger or the mouse moved
  since the last step, `{ x, y }` in the game's units: `s.yaw += kit.pointer.drag(input.pointer).x * 0.01`. A finger on
  the board counts while another holds the stick or a button.
- **Everyone can play it.** A keyboard has no way to drag: let the stick or a button turn the player as well, as the
  [walk template](../templates/walk/) does.
- The checker presses `b` and pushes the stick every way in a game that asks for them.

### Taps, drags and swipes

A game that returns `pointer: true` also gets the player's finger, mouse or pen on the board. `input.pointer` is
`{ x, y, down, hit, up, fromX, fromY, lastX, lastY }`: where it is, in the game's own units (0 to `width`, 0 to `height`), whether
it is held down, whether it was pressed (`hit`) or let go (`up`) since the last step, where the press began, and where it was on the last step. Every game gets the object; it only
changes for a game that asks.

```js
var way = kit.pointer.swipe(input.pointer);      // "left", "right", "up", "down", "tap" or ""
if (input.pointer.hit && kit.pointer.inside(input.pointer, button)) press();   // button is { x, y, w, h }
```

- `kit.pointer.swipe(pointer, min)` says what a press turned out to be on the step it ends. `min` is how far a swipe
  travels (12 units).
- Keep the keys working too: a game that can only be played with a pointer cannot be played with a keyboard or the
  touch buttons. [Stone Garden](../games/stone-garden/) takes swipes and arrows; [The Last Lamp](../games/last-lamp/)
  takes taps and up, down and Choose.
- The checker taps and drags all over the board of a game with `pointer: true`.

### Letters

A game that returns `letters: true` takes letters from the keyboard. `input.typed` is the letter typed since the last
step, in capitals (`"A"` to `"Z"`), or `""`; when several come at once they wait their turn, one a step.
`input.hit.back` is Backspace. Arrows, Space and Enter still work as before; P, WASD, X and Z become letters, so
Escape pauses such a game.

```js
if (input.typed) s.word += input.typed;
if (input.hit.back) s.word = s.word.slice(0, -1);
if (input.hit.a) submit(s);                                // Enter
```

- Phones have no keyboard, so the runtime shows one on screen under the board (three rows and Erase) for a game with
  letters, wherever a layout puts the pad. A game that draws its own letters to tap returns `keyboard: false` as well,
  and gets no keyboard of the runtime's: the [word template](../templates/word/) does that.
- The checker types letters and Backspace at a game with `letters: true`.

## State and the HUD components

The state is yours, with a few fields the runtime reads and shows around the board:

| Field | Shown as |
| --- | --- |
| `score` (required) | Score, and Best (the highest this session) |
| `over` (required) | `true` ends the game: the runtime shows the final score and Play again |
| `won` | `true` with `over` says "You win" instead of "Game over" |
| `level` | Level |
| `lives` | Lives, as marks |
| `time` | A timer in m:ss (seconds; `kit.secondsLeft` gives it from a countdown). It turns to the accent colour under 5 s |
| `progress` | A progress bar, 0 to 1 |
| `status` | A line under the HUD (48 characters), such as "Wave 2" |

| `save` | Not shown: what the game wants kept for the next time (below) |

Pause, Restart and Back to the directory are buttons the runtime always shows.

### Saved progress

A game can keep a little between sessions: the level reached, a setting, the endings found. Put it in `state.save`,
and the next game gets it back as the second argument of `start`:

```js
start: function (rand, saved) {
  var level = saved && typeof saved === "object" && saved.level >= 1 && saved.level <= LEVELS ? Math.floor(saved.level) : 1;
  ...
},
step: function (s, input) {
  ...
  if (cleared) { s.level++; s.save = { level: s.level }; }
}
```

- `state.save` holds numbers, `true`, `false` and `null` only, in lists and in objects whose names are up to 16
  letters, digits and `_`, at most 2,000 characters as JSON. No text: a host may show what a card keeps to its AI
  model, and a game must not be able to write it a message. Keep a choice as a number, not as its words. The runtime
  looks at it twice a second and when the game ends, and hands it to the page only when it has changed.
- Where it is kept is the page's business, not the game's: in ChatGPT it is the card's widget state, which belongs to
  that one card in that one conversation; on a web page it is the browser's own storage when the frame is allowed
  any. It may be gone the next time, so a game must start well without it.
- **Check what comes back.** `saved` may be `null`, or from an older version of your game. The checker starts your
  game from its own save and from data it does not know, and a game that stops on either is refused.
- The best score is kept by the runtime already. Examples: [Stone Garden](../games/stone-garden/) (the garden
  reached) and [Four Lanterns](../games/four-lanterns/) (the round reached).

## Drawing

`draw(state)` returns at most 4,000 shapes, painted in order:

| Shape | Values |
| --- | --- |
| `["rect", x, y, w, h, colour, radius?]` | a box, with rounded corners when `radius` is given |
| `["circle", x, y, r, colour]` | |
| `["poly", colour, x1, y1, x2, y2, x3, y3, ...]` | a filled polygon, three points or more |
| `["line", x1, y1, x2, y2, colour, width]` | |
| `["text", x, y, text, colour, size, align?]` | `align` is left, right or center (default); 60 characters |
| `["glow", x, y, r, colour, strength?]` | a soft light: the colour at its heart, fading to nothing at `r`. `strength` is 0 to 1 |
| `["grad", x, y, w, h, top, bottom, radius?]` | a box that fades from one colour at the top to another at the bottom: a sky, water, a panel |
| `["image", name, x, y, w, h, opacity?, sx?, sy?, sw?, sh?]` | one of the game's own pictures (`images/<name>.png`, below), stretched to the box; with the last four, only that part of it (a sprite sheet) |
| `["three", x, y, w, h, frame]` | a 3D scene in that box, made by `kit.three.view` ([3D by WebGL](#3d-by-webgl), below); two a frame at most |

A colour is a hex colour (`#ffcf5a`, `#ffcf5a80`) or a theme colour by name: `bg`, `card`, `card2`, `line`, `fg`,
`muted`, `a1`, `a2`, `ink`. Theme colours follow the player's light or dark mode; `ctx.mode` says which, for your own
hex colours. A `grad` or a `glow` takes either kind, mixed as you like: a theme colour is looked up first, in the mode
the player is in, and the fade runs between the two colours that gives. So a `grad` from `bg` to `a1` changes with the
theme and with light and dark mode, and is the same on the board and in the first picture. To fade to nothing, end on
the same hex colour with `00` after it (`#ffcf5a` to `#ffcf5a00`); a theme colour cannot be made see-through.
`kit.shape` builds every shape: `shape.glow(x, y, r, colour, strength)`, `shape.grad(x, y, w, h, top, bottom,
radius)`, `shape.image(name, x, y, w, h, alpha, part)`.

### Scenes: skies, light and weather

`kit.scene` turns a few numbers into the background of a scene, the same on every replay:

| Call | Gives |
| --- | --- |
| `scene.sky(w, h, top, bottom)` | A sky that fades from one colour to another |
| `scene.stars(w, h, count, t, colour, seed)` | Stars that twinkle with the time `t` (120 at most) |
| `scene.ridge(w, top, bottom, colour, scroll, { height, length, seed })` | A line of hills as one shape. Pass the camera's x times 0.2, 0.5 and 0.8 as `scroll` for three ridges and they move at three speeds: parallax |
| `scene.rain(w, h, count, t, { colour, slant, length, speed, seed })` | Falling rain (150 lines at most) |
| `scene.dark(w, h, amount, colour)` | Darkness over the board, 0 to 1: night, a cave, a storm |
| `scene.light(x, y, r, colour, strength)` | A lamp, a fire, a moon: a halo with a brighter heart. Draw it after `scene.dark` and it lights the dark |

### Pictures

A game may bring pictures: painted backgrounds, characters, sprite sheets. They live in `games/<id>/images/`
([below](#word-lists-levels-daily-puzzles-and-pictures) for the rules and limits) and are drawn by file name without
the ending:

```js
out.push(kit.shape.image("canyon", 0, 0, 240, 320));                              // images/canyon.webp, the whole board
out.push(kit.shape.image("hero", s.x, s.y, 24, 24, 1, { x: 48 * s.frame, y: 0, w: 48, h: 48 })); // one frame of a sheet
```

- A picture that has not finished decoding is skipped for that frame, so put a `grad` or a `rect` under a background.
- Draw pictures for one size and both modes, or bring two (`sky-dark`, `sky-light`) and pick by `ctx.mode`.
- **Pre-rendering.** `npm run art -- <id>` draws every `artwork/<id>/<name>.svg` once, in a headless browser, and
  writes `games/<id>/images/<name>.webp`. The source may use everything SVG has (gradients, blurs, lighting filters,
  noise), which the shapes above cannot do; only the finished picture ships. It needs Playwright on your machine.

## The kit

`ctx.kit` (framework/kit.js) has pure helpers: `clamp`, `lerp`, `dist`, `overlap(a, b)` and `circleBox(cx, cy, r, box)`
for collisions, `grid(w, h, fill)`, `int(rand, lo, hi)`, `pick(rand, list)`, `shuffle(rand, list)`, `steps(seconds)`,
countdowns (`timer(s, key, seconds)`, `tick(s, key)`, `secondsLeft(s, key)`), and `shape.*` builders including
`shape.bar` (a progress bar on the board) and `shape.banner` (a message panel), `ease` (the curves of a tween:
`in`, `out`, `inOut`, `back`, `bounce`, each from 0 to 1), `fx` and `sfx`, effects and sounds (below), `pointer`
(above), and five larger parts, each with its own section below: `physics` and `tiles` (platformers and top-down
games), `pixel` (sprites written as text), `rules` (grid puzzles as rewrite rules), `story` (interactive fiction)
and `d3` (3D). Smaller parts, in the table below: `music`, `tween`, `path`, `cells`, `think`, `cards`, `balls`
and `ui`; 2.4 adds `days`, `words` and `part` (word lists, levels and daily puzzles, below). 2.5 adds `scene` and `bot`.
2.6 adds `three`: 3D painted by WebGL, with models from Blender. 2.7 gives `d3` a sky, lamps, glowing meshes and shadows, and 2.8 groups, camera moves, taps and bodies. 2.9 adds `chat`: games that talk with the assistant. 3 adds the stick, the second button and `pointer.drag`. `kit.version` is 3.

| Part | For | What it gives |
| --- | --- | --- |
| `music(s, tune, { tempo, wave, volume, loop })` | A tune under the game | Notes as text, played on a loop by the runtime ([below](#effects-and-sounds)) |
| `tween.to(s, name, from, to, seconds, ease)`, `.step(s)`, `.at(s, name)`, `.done(s, name)`, `.clear(s, name)` | Things that glide: a falling piece, a sliding card, a menu | A value that moves between two numbers along a `kit.ease` curve, kept in `s.tweens` (64 at most) |
| `path.find(w, h, from, to, blocked, { diagonal })` | Enemies that chase, units that walk where you tap | The shortest way over a grid as a list of cells, or `null` (A*; grids of 6,400 cells at most) |
| `path.reach(w, h, from, blocked, max)`, `path.line`, `path.sight` | Many chasers, move ranges, line of sight | Steps from a cell to every cell; the cells on a straight line; whether anything stands between two cells |
| `cells.runs(grid, min)`, `.flood(grid, x, y)`, `.fall(grid)`, `.around(grid, x, y, diagonal)` | Matching and falling-block games | Rows of three or more, joined cells of one kind, gravity for a grid, neighbours |
| `think.best(position, player, game, { depth, rand })` | An opponent for a board game | The best move by looking ahead (minimax with pruning, 20,000 positions at most a call) |
| `cards.deck()`, `.name(card, long)`, `.red(card)`, `.draw(card, x, y, w, h, { down, lit })` | Card games | The 52 cards (shuffle with `kit.shuffle`), and a card as shapes: face, back or empty place |
| `balls.ball(x, y, r, { vx, vy, m, still })`, `balls.step(list, { gravity, bounce, drag, bounds, boxes })`, `balls.rest(list)` | Pool, marbles, pegs, bubbles | Round bodies that bounce off walls, boxes and each other with their weight; the hits of each step |
| `ui.column`, `ui.grid`, `ui.pick(s, input, boxes, { cols })`, `ui.buttons(boxes, labels, pick)` | Menus, level pickers, boards of squares | Boxes laid out for you, chosen with the arrows and the action key or with a tap, drawn as buttons |

### An opponent that thinks ahead

Describe a game of turns for two as four functions, and `kit.think.best` plays it:

```js
var RULES = {
  moves: function (pos, who) { return [/* every move `who` (1 or 2) can make */]; },
  play: function (pos, move, who) { return /* a NEW position: never change `pos` */; },
  over: function (pos) { return /* true when the game has ended */; },
  score: function (pos, who) { return /* how good `pos` is for `who`: a win scores very high */; },
};
var best = kit.think.best(s.pos, 2, RULES, { depth: 4, rand: rand });   // { move, score }
if (best.move !== null) s.pos = RULES.play(s.pos, best.move, 2);
```

`depth` is the number of turns it looks ahead, which is also the difficulty: 1 is a beginner, and a game as small as
three in a row is never lost at 9. A call stops after 20,000 positions, so a step stays quick; list the likeliest
moves first (the middle of the board, captures) and it sees further within that. Keep the position small and plain:
it is copied at every move. Examples: [Four Lanterns](../games/four-lanterns/) and the `board` template.

Those parts borrow the words of engines people know (Phaser's Arcade Physics, PICO-8, PuzzleScript, Ink), so a game
made for one of them can be ported, by hand or by an AI agent, without learning a new idea. They are not those
engines: they are arithmetic on plain data, which is what lets the checker replay a game and a chat run it safely.

## Effects and sounds

Both are kept in the state (`s.effects`, which the kit makes and looks after), so a game stays a pure function. Three
calls switch them on:

```js
function step(s, input, rand) {
  kit.fx.step(s);                                   // once, at the start of every step: ages the effects
  if (caught) {
    kit.fx.pop(s, x, y, "+100", { colour: "#ffe066" });
    kit.fx.burst(s, x, y, { colour: "#ffe066", count: 12 });
    kit.sfx(s, "coin");
  }
  return s;
}
function draw(s) {
  return kit.fx.draw(s, shapes);                    // the frame, with the effects on top
}
```

| Call | What it does |
| --- | --- |
| `fx.pop(s, x, y, text, { colour, size, seconds, rise })` | Text that rises and fades (24 characters) |
| `fx.burst(s, x, y, { colour or colours, count, speed, size, gravity, seconds, angle, spread })` | Particles that fly out: all round, or within `spread` radians of `angle` (up is `-Math.PI / 2`). At most 40 |
| `fx.shake(s, strength, seconds)` | The whole board shakes, `strength` pixels at first (at most 12). The runtime skips it for players who ask for less motion |
| `fx.flash(s, colour, seconds)` | A faint colour over the board that fades out |
| `sfx(s, name, { pitch })` | A sound: `blip`, `coin`, `hit`, `power`, `jump`, `shoot`, `boom`, `win`, `lose` or `tick` (`kit.sounds`). `pitch` is 0.5 to 2; at most 4 sounds a step |

- Use hex colours for effects: they fade out. A theme colour (`a1`) works too, but stays solid until it ends.
- At most 48 effects run at once; the oldest make way. Particles count towards the 4,000 shapes of a frame.
- The runtime makes the sounds itself, so there are no audio files. Nothing plays before the player starts the game,
  and the sound button next to Pause turns it off. Never rely on sound alone to tell the player something.
- Full examples: [Comet Watch](../games/comet-watch/) and the arcade template.

**Music.** `kit.music(s, "E4 G4 A4:2 - C5", { tempo: 96 })` asks for a tune, which the runtime plays over and over
with the same synth. A note is a letter from A to G, an optional `#` or `b`, an octave from 1 to 7 and an optional
`:beats` (`A4:2` lasts two beats, `C5:0.5` half of one); `-` is a rest. Pass up to three tunes as a list for a melody,
a bass line and a third voice (256 notes each). Options: `tempo` (40 to 240 beats a minute, 120), `wave`
(`triangle`, `square`, `sawtooth` or `sine`), `volume` (0 to 1) and `loop` (`false` plays it once). Call it in
`start`, or in `step` when the mood changes: asking for the tune that is playing changes nothing, and
`kit.music(s, null)` stops it. The sound button turns music off with the sounds, and it stops when the game is paused
or over. Keep it quiet (a `volume` near 0.3) and write your own tune: a melody from a film or another game is someone
else's work.

**Drums and voices.** In a tune, `kick`, `snare` and `hat` are drum hits (`"kick hat snare hat"`, with `:beats` as
for notes), and a voice that starts with `~square` (or `~sine`, `~sawtooth`, `~triangle`) plays in that wave whatever
the tune's own is: `kit.music(s, ["~square E4 G4 A4:2", "~triangle A2:4", "kick hat snare hat"])`.

## Platformers: bodies, tile maps and sprites

`kit.physics` and `kit.tiles` are the bodies and tile maps of Phaser's Arcade Physics, as plain data. A body is an
object in the state; a map is rows of characters. Speeds are in units a second.

```js
var map = kit.tiles.map(["      ", "   ## ", "######"], 16, "#");      // rows, tile size, the solid characters
s.hero = kit.physics.body(24, 0, 10, 12, { gravity: 1400, maxFall: 520 });

s.hero.vx = (input.right - input.left) * 110;
if (input.hit.a && s.hero.on.down) s.hero.vy = -440;                // on.down: standing on something
kit.physics.step(s.hero, map);                                      // gravity, movement, stopping at solid tiles
```

| Call | What it does |
| --- | --- |
| `physics.body(x, y, w, h, { gravity, maxFall, bounce })` | A box with `vx`, `vy` and `on: { left, right, up, down }` |
| `physics.step(body, map)` | One step. The map is optional. The sides of a map are walls; a body can fall out of the bottom |
| `physics.hits(body, boxes)` | The boxes of a list that the body overlaps |
| `tiles.map(rows, size, solid)` | A map; `map.w` and `map.h` are its size in units. Keep it in the state when it changes |
| `tiles.at(map, cx, cy)` | The character at a cell (`" "` outside) |
| `tiles.find(map, ch)` | Where a character is: `[{ x, y, cx, cy }]`. For spawn points |
| `tiles.touching(box, map)` | The tiles a box touches: `[{ ch, x, y, cx, cy }]`. For thorns, doors and pickups |
| `tiles.view(map, camX, camY, w, h, paint)` | The shapes of the tiles a camera sees: `paint(ch, x, y, cx, cy)` returns one tile's shapes |
| `tiles.cast(map, x, y, angle, max)`, `tiles.sees(map, x1, y1, x2, y2)` | A ray to the first wall, and whether one spot can be seen from another |
| `tiles.maze(rand, across, down, { loops })` | The rows of a new maze, for `tiles.map` |
| `tiles.look(map, eye, options)` | The map seen from inside, with pictures, lamps and shadows ([first person](#a-maze-from-the-inside), below) |

`kit.pixel` draws sprites written as text, the way of PICO-8:

```js
var HERO = kit.pixel.sprite(["..gg..", ".gwkg.", "gggggg"], { g: "#4fc46f", w: "#ffffff", k: "#16202a" });
shapes = shapes.concat(kit.pixel.draw(HERO, x, y, { flip: facingLeft, scale: 2 }));
```

A sprite becomes one `rect` for every run of a colour along a row, so a 12 by 12 sprite is some 30 shapes: plenty of
room in a frame's 4,000, but draw big backgrounds with `rect` and `poly`. Make sprites once, outside `draw`.

Start from the template: `npm run new -- my-game --template platformer`. [Moss Hopper](../games/moss-hopper/) is a
full example, with a camera that follows, levels laid out from `rand`, and creatures to land on.

## Grid puzzles as rules

`kit.rules` plays puzzles written as rewrite rules, the way of [PuzzleScript](https://www.puzzlescript.net/): the
objects, the rules, the win condition and the levels are data, and the kit plays the turns.

```js
var puzzle = kit.rules.compile({
  layers: [["target"], ["player", "wall", "crate"]],           // bottom first; a layer holds one object a cell
  legend: { "#": "wall", ".": "", "P": "player", "*": "crate", "O": "target", "@": "crate target" },
  rules: ["[ > player | crate ] -> [ > player | > crate ] blip"],
  win: ["all target on crate"],
  levels: [["#####", "#P*O#", "#####"]],
});
s.board = kit.rules.load(puzzle, 0);                            // plain data, for the state
var turn = kit.rules.move(puzzle, s.board, "right");           // { moved, won, sounds }
kit.rules.undo(s.board);
kit.rules.each(s.board, function (name, cx, cy) { /* draw it */ });
```

A turn: the player's objects are told to move, the rules run from the top (each until it changes nothing), everything
that wants to move and can does, then the `late` rules run. What a rule can say:

| In a rule | Meaning |
| --- | --- |
| `[ a \| b ]` | A cell with `a` next to a cell with `b`, tried in all four directions |
| `[ a b ]` | A cell that holds both (they must be in different layers) |
| `>`, `<`, `^`, `v` before an object | It is moving forward, backward, or to either side of the pattern's direction |
| `up`, `down`, `left`, `right`, `action`, `moving`, `stationary` | The same, for a fixed direction, the action key, any movement, or none |
| `no a` | The cell does not hold `a` (on the right: take it away) |
| Right of `->` | What the cells become: objects not named again are removed, new ones appear, arrows set movement. An object named with no arrow keeps its movement, unless the left side asked for one: then it stops |
| `[ a ] [ b ] -> ...` | Several patterns: the first is tried everywhere, the others are conditions, matched where they first fit |
| `up`, `horizontal`, `vertical`... before the rule | Only try those directions |
| `late` before the rule | Run after things have moved |
| `cancel`, `win`, or a sound's name after the rule | Undo the whole turn, win the level, or ask for a sound (`turn.sounds`) |

Also: `groups: { pushable: ["crate", "barrel"] }` names several objects at once, `player` names the player's object
(or group) when it is not `player`, and win conditions read `all A on B`, `some A`, `some A on B`, `no A` and
`no A on B`. `kit.rules.count(puzzle, board, name)` counts cells. `compile` throws an error that says which rule,
level or name is wrong, so `npm run check` reports it.

This is a subset. Not here: `...` in patterns, `random`, `rigid`, `again`, rule groups and loops, `message`, real-time
turns and PuzzleScript's own text format for objects and levels. Port a game by writing its objects, rules and levels
as above and drawing the objects yourself.

Start from the template: `npm run new -- my-game --template rules`. [Stone Garden](../games/stone-garden/) is a full
example; the tests solve each of its levels.

## Interactive stories

`kit.story` reads a story written in a subset of [Ink](https://www.inklestudios.com/ink/), as a list of lines:

```js
var story = kit.story.parse([
  "VAR coins = 2",
  "=== gate ===",                                  // a knot
  "The gate is shut. {coins > 1: Your purse is heavy.|You are broke.}",
  "* [Knock] You knock twice.",                    // * is offered once
  "  Nobody answers.",                             //   lines under a choice follow it
  "+ {coins >= 2} [Pay the keeper ({coins} coins)]", // + is offered every time; {condition} first
  "  ~ coins = coins - 2",
  "  -> hall",                                     // a divert
  "=== hall ===",
  "Inside at last. -> END",
]);
s.tale = kit.story.begin(story);                   // { text: [paragraphs], choices: [{ label }], vars, ended }
kit.story.choose(story, s.tale, 0);
var page = kit.story.view(s.tale, { x: 12, y: 12, w: 276, h: 380 }, { pick: s.pick });   // { shapes, boxes }
```

- **Knots** `=== name ===`; the first is where the story starts. **Diverts** `-> name` and `-> END`, on a line of
  their own or at the end of one, and `{condition: -> name}` to go only when the condition holds.
- **Choices** `*` (once) and `+` (every time), with `[the label]`; words after the `]` and the lines below follow the
  choice. A choice without `[ ]` is said aloud when taken. A choice whose lines end without a divert comes back to
  the same knot's remaining choices. The story ends at `-> END` or when no choice is left.
- **Variables** `VAR name = 0` before the first knot and `~ name = name + 1` anywhere. Numbers only; `true` is 1.
- **In text and conditions:** `{name}` shows a value, `{condition: this|that}` picks words, and a knot's name counts
  the visits to it. Conditions use `+ - * / %`, `== != < <= > >=`, `and`, `or`, `not` and brackets.
- `story.view` lays a tale out as a page (text at the top, choices as buttons at the bottom) and returns the buttons'
  boxes for `kit.pointer.inside`; `story.wrap(text, chars)` breaks text into lines for your own layout.
- Not here: nested choices and gathers, stitches, tunnels and threads, lists, functions, sequences and tags.
  `parse` throws an error that says which line it could not read.

Start from the template: `npm run new -- my-game --template story`. [The Last Lamp](../games/last-lamp/) is a full
example; the tests walk every path through it.

## 3D games

A 3D game is still a pure function that returns shapes. `ctx.kit.d3` is a small software renderer: build a scene
from meshes, sprites and lines, point a camera at it, and `kit.d3.render(camera, scene, options)` returns what is in
view as plain shapes (`poly` for faces), shaded by a light, faded into fog and sorted from far to near. Nothing changes in the runtime, the card or the
checks, so a 3D game plays in ChatGPT, Claude and the browser like any other, and its first frame is a picture.

```js
var cam = kit.d3.camera({ x: 0, y: 3, z: -6, pitch: -0.3, fov: 65, far: 60, width: 240, height: 320 });
var faces = kit.d3.render(cam, [
  kit.d3.plane(0, 0, 20, 8, 60, "#2b3556", { layer: -1, rows: 12 }),   // the floor, painted before the rest
  kit.d3.box(s.x, 0.5, 0, 1, 1, 1, "#5fd4ff"),        // the player
  kit.d3.sphere(0, 0.6, 12, 0.4, "#ffd84a", { detail: 1 }),
  kit.d3.sprite(0, 1.7, 12, { text: "+5", size: 0.7, colour: "#ffd84a" }),   // a label over it
], { fog: "#34406e", fogStart: 20, fogEnd: 58 });
return kit.d3.sky(cam, { sky: "#0b1024", horizon: "#34406e", ground: "#141a2e" }).concat(faces);
```

- **Axes:** x to the right, y up, z away from a camera with yaw 0. A camera has x, y, z, `yaw` (turn right),
  `pitch` (look up), `roll` (lean, the way a mesh with that `roll` does: below 0 to the right), `fov` in degrees, `near`, `far` and the board's `width` and `height`. `horizon` is how far down
  the board the point straight ahead is (half the height unless given).
- **Meshes**, each centred on x, y, z, with options `yaw`, `pitch`, `roll`, `scale` and `colours` (one per face):
  `box(x, y, z, w, h, d, colour)`, `pyramid(x, y, z, w, h, d, colour)`, `cylinder(x, y, z, r, h, colour, { sides, top })`
  (a cone with `top: 0`), `sphere(x, y, z, r, colour, { detail })`, `plane(x, y, z, w, d, colour, { rows })` (flat on the ground),
  `ring(x, y, z, r, thickness, colour)` (an upright hoop), and `mesh(points, faces, colour, options)` for your own
  models (`twoSided: true` for flat ones, `convex: true` for closed convex solids).
- **Sprites:** `sprite(x, y, z, what, { px, layer })` is a flat thing that always faces the camera, scaled by its
  distance and sorted in among the faces. `what` is a circle `{ circle: radius, colour }`, a soft light
  `{ glow: radius, colour, strength }` (fog dims it), a label `{ text, size, colour, align }` or one of the game's pictures
  `{ image: name, w, h, opacity, sx, sy, sw, sh }`. Sizes are in the world's units; `px: true` keeps them in board units
  at any distance. A label that would be smaller than 4 on the board is left out. Fog does not reach pictures.
- **Lines:** `line(x1, y1, z1, x2, y2, z2, colour, width, { px, layer })`, cut where it passes behind the camera.
- **Sky:** `sky(camera, { sky, horizon, ground })` is the backdrop, as one or two `grad` shapes to put before what
  `render` returns. It follows the camera's pitch and `horizon`. Give the horizon the colour of the fog and the far end
  of the scene melts into it. Theme colours work here too. With a camera that rolls it is up to 48 narrow `poly` bands
  instead, because a `grad` cannot lean; hex colours still fade, theme colours change halfway in one go.
- **Lamps:** `lamp(x, y, z, colour, reach, power)` is a light at a point that fades to nothing at `reach` (8 unless
  given; `power` 1). Pass a list as render's `lamps`; the four nearest the camera light the scene, on top of `light` and
  `ambient`. A face gets one colour, so a face much wider than the lamp reaches (a floor in one piece) is left unlit.
- **Glowing and round things:** `emissive: true` on a mesh paints it at full brightness whatever the light (a lamp,
  lava, a pickup); only fog changes it. It lights nothing by itself: add a `lamp` and a `glow` sprite at its place.
  `smooth: true` wraps the light round a mesh, so the faces of a ball or a cylinder darken gently all the way to the far
  side instead of stopping halfway. It costs no extra shapes.
- **Shadows:** `shadow(mesh or group, { ground, strength, colour, layer })` is a soft dark blob on the ground under a mesh, a
  little wider than the mesh and fainter the higher it is; `shadow(x, y, z, r, options)` puts one under a thing of radius `r` where you say, at height
  `y`. It is on layer -0.5: put the floor on layer -1 or lower, or the floor covers it. Two faces each.
- **Groups:** `group(children, { x, y, z, yaw, pitch, roll, scale, layer })` moves things as one: a car with its wheels, a
  character with its arms. `children` is a mesh, a sprite, a line, another group or a list of them, each placed around
  the group's own middle. Groups nest, `scale` is one number above 0, and `layer` is added to the children's. Sprites and
  lines grow with the scale, and sprites stay upright on the board.
- **Build once, draw often:** a mesh is never changed by drawing it. Make scenery that stands still once, outside `draw`, and pass
  the same meshes to `render` every time; make a model once around 0, 0, 0 and put it in a `group` wherever it is needed.
  A wood of 60 trees (1,800 shapes) made that way took a third less time a frame than one rebuilt in every `draw`.
- **Camera moves:** each returns a new camera and leaves the old one alone, so keep the camera in the state and move it in
  `step`. `lookAt(camera, x, y, z)` turns it to a point. `follow(camera, target, { distance, height, lag })` puts it behind a
  target `{ x, y, z, yaw }` and looks at it; `lag` (0 to 1) is how much of the way is left after a step, so 0.9 trails
  gently. `orbit(camera, target, yaw, pitch, distance)` goes round a target; a `pitch` below 0 looks down on it.
- **Taps:** `ray(camera, x, y)` is the line through a spot on the board, `[x, y, z, dx, dy, dz]`. `hit(ray, things)` is what
  it meets first in a list of meshes and groups, `{ index, mesh, distance, x, y, z }` or null: `index` is the place in your
  list, so a tap on a wheel gives the car. `ground(ray, y)` is where it meets the ground, `[x, z]` or null. Give `hit` boxes a
  little bigger than small things, so a finger finds them.
- **Bodies:** `overlap(a, b)` is for boxes `{ x, y, z, w, h, d }` and balls `{ x, y, z, r }`, centred like meshes and not
  turned. `body(x, y, z, w, h, d, { gravity, maxFall, bounce })` is a box with a speed (`vx`, `vy`, `vz`, in units a second; y goes up);
  `step(body, ground)` moves it by one step and lands it on `ground`: a height, or a function `(x, z)` that returns one (null
  for a hole). `body.on.down` says whether it stands. Only the ground stops a body: use `overlap` for walls.

```js
var WHEEL = kit.d3.cylinder(0, 0, 0, 0.3, 0.2, "#222222", { roll: Math.PI / 2 });        // once, outside draw
var car = kit.d3.group([HULL, kit.d3.group(WHEEL, { x: -0.6, z: 0.5, pitch: s.rolled })], { x: s.x, y: 0.5, z: s.z, yaw: s.yaw });
s.cam = kit.d3.follow(s.cam, { x: s.x, y: 0.5, z: s.z, yaw: s.yaw }, { distance: 6, height: 3, lag: 0.9 });   // in step
if (input.pointer.hit) {
  var ray = kit.d3.ray(s.cam, input.pointer.x, input.pointer.y);
  var tapped = kit.d3.hit(ray, s.gems.map(gemBox)), spot = kit.d3.ground(ray, 0);
}
```

- **What paints over what:** things are sorted by layer, then by the average distance of their points. `layer` (0
  unless given) works on every mesh, sprite and line: a lower one is painted first, so a floor with `layer: -1` never
  covers what stands on it. Without a layer, give a long floor `rows`: it is cut into strips along z, each sorted and
  fogged at its own distance. Things at the same distance keep the order you list them in.
- **What still goes wrong:** there is no depth buffer, so meshes that pass through each other, three that overlap in a
  ring, and a big face beside a small one can paint in the wrong order. Keep things apart, cut big faces up, or use
  layers. For scenes that need more, see [3D by WebGL](#3d-by-webgl).
- **render options:** `light` (the way light comes from, `[x, y, z]`), `ambient` (0 to 1), `fog` (a hex colour),
  `fogStart`, `fogEnd`, `lamps`, `maxFaces` (at most 3,000), `stats` (an object that gets the counts `asked`, `culled` and
  `painted` added to it). Shading, lamps and fog need hex colours (see-through ones too); a theme colour is painted
  flat.
- **Also:** `project(camera, x, y, z)` gives `[x, y, depth]` on the board (or null behind the camera), for shadows,
  labels and markers; `tint(colour, t)` and `mix(a, b, t)` for hex colours.
- **Budget:** a frame is still at most 4,000 shapes. Low-poly scenes of a few hundred faces play smoothly on a phone;
  `npm run check` reports the most shapes a frame used, the most faces, sprites and lines a frame asked for, and how
  many of those were culled. What is out of view is dropped and uses none of the budget: a mesh by the ball around it,
  before its points are worked out, then face by face.

Start from a 3D template: `npm run new -- my-game --template 3d` (a lane runner) or `--template walk` (first person: a stick, drag to look and two buttons) or `--template rover` (groups, a follow
camera, things to tap, a body that hops). [Canyon Glide](../games/canyon-glide/) is a full
example.

### A maze from the inside

`kit.tiles.look` draws a `kit.tiles` map the way someone standing in it sees it. Rays find the walls in view, and each
wall is painted where it stands, with a picture on it, lit by lamps that throw real shadows. However big the map, only
what can be seen costs anything: the template's night maze is some 1,200 shapes and about three milliseconds a frame on a
laptop.

```js
var map = kit.tiles.map(["#######", "#  #  #", "#     D", "#######"], 10, "#D");   // rows, tile size, what is a wall
s.hero = kit.physics.body(13, 13, 4, 4);                                             // the walker, seen from above

s.angle += (input.right - input.left) * 0.045;                                       // 0 looks right along the map, turning right adds
s.hero.vx = Math.cos(s.angle) * input.up * 26;
s.hero.vy = Math.sin(s.angle) * input.up * 26;
kit.physics.step(s.hero, map);                                                       // stops at the walls, slides along them

var x = s.hero.x + 2, y = s.hero.y + 2;
return kit.tiles.look(map, { x: x, y: y, angle: s.angle }, {
  width: 320, height: 240, fov: 75, tall: 6,
  colours: { "#": "#4f9a5c", D: "#7c4e28" }, pictures: { "#": BRICKS },              // BRICKS = kit.pixel.sprite(rows, colours)
  ambient: "#3a4a86", lamps: [{ x: x, y: y, colour: "#ffb45a", reach: 40 }],         // moonlight, and a lantern in the hand
  sky: "#070b1f", stars: 150, floor: "#1a1b2e", ground: { " ": "#8d87a6" }, shine: 0.4,
  fog: "#141a3c", fogStart: 10, fogEnd: 90,
  things: [{ x: 45, y: 25, see: kit.d3.sprite(0, 3, 0, { circle: 0.5, colour: "#fff08a" }) }],
});
```

**The eye** is `{ x, y, angle, height }` in the map's units. `height` is how high it is over the floor: half a wall
unless given. Everything below is optional.

| Option | What it does |
| --- | --- |
| `width`, `height`, `fov`, `horizon` | The board and the camera, as in `d3.camera` |
| `tall`, `heights` | How high the walls are (a tile unless given), and the heights of some: `{ "-": 2 }`. A wall lower than the eye is looked over, and its flat top shows. An eye above them all sees the whole maze; where that is a lot of walls, those far away are painted in fewer pieces, and none is left out. Walls lower than a tile is wide leave sky and floor in view beside a wall, so players keep their bearings |
| `colours` | A colour for each character, or a function of what a ray would hit there (as `tiles.cast` returns it) |
| `pictures` | A `kit.pixel` sprite for each character, or such a function: a tile wide and a wall high, with the wall's colour where it is see-through. Far away it blends into fewer, bigger squares, so it does not flicker |
| `open` | A function that says how far a tile has slid aside, 0 to 1: doors and gates |
| `ambient` | The light that is everywhere: 0 to 1, or a hex colour. 1 unless there are lamps, then 0.25 |
| `lamps` | `[{ x, y, high, colour, reach, power }]`. A wall in the way throws a shadow; a wall lower than the lamp does not. The nearest twelve that reach something in view count. Put one at the eye for a lantern or a torch |
| `fog`, `fogStart`, `fogEnd` | A hex colour that everything fades into, from one tile away to eight unless given. Floor and lamps beyond the end are left out, which keeps wide maps quick |
| `floor`, `ground` | The floor's colour, and what lies on it tile by tile: a colour or a `kit.pixel` sprite for each character, or a function of `ch, cx, cy` |
| `shine` | 0 to 1: a wet or polished floor, with the walls and the glows of things upside down in it |
| `sky`, `stars`, `far` | The sky's colour, how many stars are in it (400 at most), and what is too far away to walk to: `[{ angle, high, see }]`, both in radians, `see` made as for something 100 away. A moon over the exit is a compass |
| `things` | What stands among the walls: `[{ x, y, see }]`, where `see` is a `kit.d3` sprite, mesh or group (or a list of them) made round 0, 0, 0, a spot on the floor. The lamps light them too. Each is sorted by its middle, so keep it smaller than a tile and off the walls |

- Light, shading and fog need hex colours; a theme colour (`"a1"`) is painted as it is. Walls above and below a tile are
  painted darker than those at its sides, so corners show.
- A lamp only lights. To see where the light comes from, put a thing there with a `glow`.
- **`tiles.maze(rand, across, down, { loops })`** makes the rows for a new maze every game: rooms with one way between any
  two, and as many extra openings as `loops` says, so that whoever is chased has a way round. `#` is a wall and a space a
  path; the room at column 0, row 0 is the cell 1, 1, the next one along 3, 1.
- **`tiles.cast(map, x, y, angle, max)`** is one ray on its own: `{ ch, cx, cy, x, y, distance, side, along }`, or `null`
  when it meets no wall within `max` or leaves the map. For shots and for what the player points at.
- **`tiles.sees(map, x1, y1, x2, y2)`** is whether no wall stands between two spots: for whoever hunts the player.
- A door to walk through is a wall in the map that is looked at and open in the one that is walked: make two maps from
  the same rows. The template does, and slides it aside with `open`.

Start from the template: `npm run new -- my-game --template maze`.

## 3D by WebGL

`ctx.kit.three` is real 3D: light worked out for every pixel, shadows, shine, pictures wrapped on shapes, fog, and
scenes of thousands of triangles at full speed. It uses the words of Three.js (geometry, material, mesh, camera,
light), but a game still only **describes** the scene as data. `kit.three.view(...)` returns one shape, `["three", x,
y, w, h, frame]`, and the runtime paints it with WebGL. A game never gets a canvas, a WebGL context or a shader, so
it stays a pure function: checked, replayable and safe in a chat like every other game.

```js
var T = ctx.kit.three;
var FLOOR = T.plane(20, 20), BALL = T.sphere(0.5, 3);                 // geometries and materials: once, outside draw
var GOLD = T.material({ colour: "#ffd84a", shine: 1 });

function draw(s) {
  var meshes = [T.mesh(FLOOR, "#39406b"), T.mesh(BALL, GOLD, { x: s.x, y: 0.5, z: s.z })];   // meshes: every draw
  var cam = T.camera({ x: 0, y: 8, z: -10, look: [s.x, 0, s.z], fov: 50 });
  return [
    T.view(0, 0, 240, 320, cam, meshes, {
      sky: ["#0d1230", "#3a2a5c"], fog: "#3a2a5c", fogStart: 16, fogEnd: 34,
      sun: { from: [-0.5, 0.85, -0.35], shadow: true }, lamps: [T.lamp(s.x, 1.4, s.z, "#5fd4ff", 4, 0.6)],
    }),
    ["text", 8, 14, "Score " + s.score, "fg", 11, "left"],             // 2D shapes go under and over the view as usual
  ];
}
```

| Call | Gives |
| --- | --- |
| `box(w, h, d)`, `sphere(r, detail)`, `cylinder(r, h, { top, sides, open })`, `cone(r, h, sides)`, `plane(w, d, { cols, rows })`, `torus(r, tube, { around, sides })` | A geometry, centred on its own middle. The same sizes give the same geometry, so the painter keeps one copy |
| `terrain(cols, rows, size, heights, { colour, facet })` | Land from a grid of heights (a function or a list), coloured by height |
| `geometry(points, faces, { smooth, convex, colours, uvs })` | A geometry of your own: points, and faces that go clockwise seen from outside (or `convex: true`), with a colour for each face |
| `obj(text, { mtl, colours, object, scale, centre, floor, smooth, or })` | A model from Blender or any 3D program ([below](#models-from-blender)) |
| `facet(geometry)` | The same geometry with flat faces and hard edges: the low-poly look |
| `material({ colour, shine, glow, map, repeat, alpha, twoSided, unlit })` | What a surface is like. `map` is one of the game's pictures by name, wrapped on the shape. A plain colour will do in its place |
| `mesh(geometry, material, { x, y, z, yaw, pitch, roll, scale, up, spin, face })` | A geometry with a material, somewhere in the world. `scale` is a number or `[x, y, z]`. `up: [x, y, z]` stands it on a slope or a ball, and `face: [x, y, z]` turns its front that way |
| `lamp(x, y, z, colour, reach, power)` | A light at a point: a lantern, a fire, a headlight. The four nearest the camera are lit |
| `camera({ x, y, z, look, up, yaw, pitch, fov, near, far })` | A camera that looks at `look: [x, y, z]`, or is turned by `yaw` and `pitch`. `up` tells it which way is up: for going round a ball |
| `view(x, y, w, h, camera, meshes, { sky, fog, fogStart, fogEnd, ambient, sun, lamps })` | The shape for the list `draw` returns. `sun` is `{ from: [x, y, z], colour, power, shadow }` or `false`; `shadow: { x, y, z, size }` says which piece of ground gets shadows (follow the player with it) |
| `project(view, x, y, z)` | Where a point of the world is on the board, `[x, y, depth]`: for labels, markers and 2D glows over the scene |
| `ray(view, x, y)`, `ground(view, x, y, height)` | A tap turned into the world: the camera's line through that spot, and where it meets the ground (`[x, z]`) |
| `tint(colour, t)`, `mix(a, b, t)`, `max` | Hex colours lighter, darker and blended; the limits below |

- **Axes** are those of `kit.d3`: x to the right, y up, z away from a camera with yaw 0. Sizes are your own units.
- **Where there is no WebGL** (an old device, a host that turns it off, a lost context) the runtime paints the same
  view as flat faces, far to near, lit by the same lights and faded by the same fog, without shadows, shine or
  pictures. Faces are sorted, not tested pixel by pixel, so keep surfaces from cutting through each other (make land
  and water one skin, as [Beacon Moon](../games/beacon-moon/) does) and the fallback looks right too. A game's first
  frame is a picture made the same way, until the board is on the page and WebGL takes over.
  `GamesRuntime.player(el, { webgl: false })` asks for the flat faces on purpose.
- **Limits:** a frame holds at most two views, 500 meshes and 20,000 triangles; a geometry at most 65,535 points.
  The checker counts them and reports the most triangles a frame used. A material's picture must be in `images/`.
- **Speed:** geometries and materials are made once, outside `draw`; the painter keeps a geometry on the graphics
  card for as long as the game uses it. Meshes are small and made anew in every `draw`.
- **This is not the Three.js library**, which would add more than 600 KB to every card and hand a game the page. It is
  the part of it a small game needs, with the names you know. There are no custom shaders and no skeletons.

Start from the template: `npm run new -- my-game --template three`. [Beacon Moon](../games/beacon-moon/) is a full
example: a moon you walk round, a sun with shadows, lamps, textures, taps turned into places, and Blender models.

### Models from Blender

A model made in Blender (or any 3D program) comes in as a Wavefront **.obj** file, the format every one of them can
save. In Blender: File > Export > Wavefront (.obj), with the export's own settings (forward -Z, up Y); tick *Colors*
to keep colours painted on the points. Put `<name>.obj`, and the `<name>.mtl` Blender saves beside it, in
`artwork/<id>/`, then:

```
npm run models -- <id>
```

packs every model into the game's `data.txt` as the parts `[<name>]` and `[<name>-mtl]`, with what a game cannot use
left out and the numbers rounded. The game reads them once:

```js
var SHIP = T.obj(kit.part(ctx.data, "ship"), { mtl: kit.part(ctx.data, "ship-mtl"), floor: true, or: T.cone(0.5, 1.5) });
meshes.push(T.mesh(SHIP, T.material({ colour: "#ffffff", shine: 0.6 }), { x: 2, z: 5, yaw: s.t * 0.01 }));
```

- What Blender shows in its front view is what a camera with yaw 0 sees: up stays up, nothing is mirrored.
- **Colours** come from the model: each Blender material's base colour (from the `.mtl`), or colours painted on the
  points. Name your own with `colours: { "material name": "#rrggbb" }`. The mesh's material then gives the shine and
  the glow, and its colour tints the model (`#ffffff` leaves it as it is).
- **Edges** are smooth or hard as the file says (Blender's *Shade Smooth*, *Shade Flat* and *Shade Auto Smooth*);
  `smooth: true` or `false` overrides it. `scale`, `centre: true` and `floor: true` size and place it; `object:
  "Name"` takes one object out of a file that holds several.
- **`or`** is the geometry to use when the text holds no model. A game must still start on a host that has no data
  for it (the checker plays it that way too), and a geometry with nothing in it is refused.
- **Budget:** a model counts toward the 20,000 triangles of a frame and the 256,000 characters of `data.txt`
  (roughly 5,000 triangles of models in all). Blender's Decimate modifier makes a heavy model lighter.
- **Not yet:** skeletons and Blender's animations, pictures named inside a `.mtl` (wrap a picture with the mesh's
  `map` instead; the model's own picture places are kept), and glTF files. Move, turn and scale meshes in `draw`.

The lander and the pines of [Beacon Moon](../games/beacon-moon/) were made in Blender by
[a script](../artwork/beacon-moon/models.py); the tests read those files as Blender wrote them.

## Whose game it is: brand

A host can hand a game an identity, as plain data: an event's name and colours, its logo, the sponsors it wants on the
billboards. The game reads it as `ctx.brand` and decides what to do with it, or ignores it. It is `null` when the host
says nothing, so a game always needs a look of its own.

```js
var B = ctx.brand, NAME = B && B.name ? B.name : "Lanyard Rush", A1 = B && B.colours.a1 ? B.colours.a1 : "#ff7a1f";
if (B && B.logo) out.push(kit.shape.image(B.logo, 8, 8, 32, 32));            // a picture, by its name
```

| Field | What it holds |
| --- | --- |
| `name`, `tagline` | Plain text, at most 60 characters each; `""` when not given |
| `colours` | Any of `a1`, `a2`, `ink`, `bg` and `fg`, each `#rrggbb`. A colour the host left out is missing, so have your own |
| `logo` | The name of a picture, or `null` |
| `sponsors` | Up to 12 of `{ name, logo, ratio }`: a name (40 characters), a picture's name or `null`, and the picture's width divided by its height (0.25 to 5; 1 when not given) |

- **The runtime cleans it.** A game gets a copy with these fields only: anything else is dropped, a bad value is left
  out, and a brand longer than 4,000 characters of JSON is refused.
- **Logos are pictures by name**, drawn like the game's own: with `kit.shape.image`, or as the `map` of a
  `kit.three` material. The host hands them over as `data:` addresses (PNG, WebP or JPEG) beside the brand. A game still
  loads nothing, and it never sees an address.
- **A host gives both** to the player, `GamesRuntime.player(el, { brand, images })`, or to the card,
  `cardHtml(bundle, { brand, brandImages })`. Use names the game does not use itself, such as `brand-logo` and
  `brand-sponsor-0`: in the card, a brand's picture takes the place of a game's picture with the same name.
- **The checker plays every game with a made-up brand** for a quarter of a minute after the usual minute, so a game
  that reads `ctx.brand` is tried both ways. A game may draw only the brand pictures that its brand names.
- **Try it:** `npm run dev`, then `/play/<id>?brand=demo`. [Lanyard Rush](../games/lanyard-rush/) is a full example.

## Full screen

Where the host has a full screen (ChatGPT; Claude where it offers one) the play screen has a button for it, and the same
button leads back. The game does nothing for it and goes on as it is: the card asks the host, and makes the board as
large as it can be with the scores and the touch keys of its layout still on the screen. It is painted with more dots
there, so it stays sharp. On a phone on its side the touch keys move beside the board: the stick or the directions at the
bottom left, the buttons at the bottom right. Where the host offers no full screen, as on the website, there is no button.

## A bot: the game plays itself

A game may return one more function, `bot(state, rand)`: a player written in code. It returns what it wants to hold
on this step, and the runtime turns that into the same input a person gives (`kit.bot.input`):

```js
bot: function (s) {
  var want = { right: s.player.x < s.door.x };        // hold a direction
  if (s.gapAhead && s.player.onGround) want.a = true;  // press the action key
  return want;                                         // also: b, stick: { x, y }, and pointer: { x, y, down: true } for taps and drags
}
```

- **A demo.** A game with a bot gets a "Watch a demo" button next to Play: on the board's start screen, on the
  game's page in the card and on the featured game. The demo keeps no score and no save, and any key or tap ends it
  and brings up Play. The plug-in's `play_game` tool takes `demo: true` ("show me a demo of Comet Watch"), and a
  page that embeds the card opens a game that way with `start: { view: "play", game: id, demo: true }`
  (`/play/<id>?view=play&demo=1` on the local server).
- The card finds the bot by reading game.js, without running it (`hasBot` in `card.js`): write `bot` as an entry of
  the object that `function game` returns, as above. A game that builds that object elsewhere still has its demo on
  the board's start screen, and no button beside Play in the card.
- **Proof.** The checker lets the bot play from a fresh start on two seeds, and a bot that does not finish a game
  (`over`) within ten minutes of game time is refused. `npm run check` prints how it did: "its bot wins with 7470 in
  5387 steps". For a game that can be won, write the bot to win: it is the proof that every level can be finished.
- A key held is one `hit`, as for a person. To press again and again, let it go between presses, or use
  `kit.bot.pulse(s, want)`, which gives `want` on every other step.
- The bot reads the state and may keep notes in it (`s.botPlan`), but must not change the game. It gets no more
  than a player sees and no other controls. It runs inside the same limits as the game.
## Word lists, levels, daily puzzles and pictures

A game folder may hold two more things besides `game.js`: **`data.txt`**, text the game reads, and **`images/`**, its
pictures. Both are optional, both are checked, and the card carries them beside the game's code.

**data.txt** is handed to the game as `ctx.data`, a string, as it is (at most 256,000 characters of plain UTF-8 text). Use
it for what is too big or too dull for `game.js`: a word list, a dictionary, levels, questions. Split it into parts
with lines like `[words]`, and read a part with `kit.part`:

```js
var WORDS = kit.words(kit.part(ctx.data, "words"), { min: 3, max: 8 });   // once, outside start
if (WORDS.has(guess)) ...                                                  // WORDS.size, WORDS.words (the list)
```

| Call | What it does |
| --- | --- |
| `part(text, name)` | The lines after `[name]` up to the next `[...]` line, or `""` |
| `words(text, { min, max })` | A word list: one word to a line or separated by spaces, `#` lines are notes. Kept upper case, without repeats. `has(word)`, `size`, `words` |

A game must still start when `ctx.data` is `""` (a host that has no data for it): the checker plays it that way too.

**The day.** `start(rand, saved, info)` gets `info.day`: today on the player's own calendar, counted in days since 1
January 2000. It is a number the page hands in, like the random seed, so the game stays pure and the checker can play
it on any day (it does: today, the days around it and days far off). For a puzzle every player shares, take the day's
own random numbers rather than `rand`:

```js
start: function (rand, saved, info) {
  var r = kit.days.rand(info.day);                     // the same numbers for everyone today
  var puzzle = PUZZLES[Math.floor(r() * PUZZLES.length)];
  var streak = kit.days.streak(saved, info.day);       // { day, streak }: keep it in state.save
  ...
}
```

| Call | What it does |
| --- | --- |
| `days.rand(day, salt)` | The random numbers of a day; a `salt` gives the day more than one puzzle |
| `days.date(day)` | `{ year, month, date, weekday }`: month 1 to 12, weekday 0 (Monday) to 6 (Sunday) |
| `days.of(year, month, date)` | The day number of a date |
| `days.label(day)` | `"Wed 16 Dec 2026"` |
| `days.streak(saved, day)` | A streak after playing on `day`: one more after yesterday, the same twice in a day, 1 after a gap |

The day comes from the player's own clock, so a player can move it. That is fine for a puzzle and a streak; never use
it for anything that matters more.

**images/** holds the game's pictures: PNG, JPEG or WebP, named with lowercase letters, digits and hyphens
(`images/mascot.webp`), at most 24 files and 256,000 bytes in all. Draw one with `["image", "mascot", x, y, w, h]`. The
checker opens every file to see that it is what its name says, and refuses a shape that names a picture the game does
not have. Keep pictures small: a 128 by 128 WebP is a few kilobytes, and drawn shapes and `kit.pixel` sprites cost
nothing. A picture must be your own work or openly licensed; say where it came from in the game's README.

A directory card on the platform loads a game when the player opens it, pictures and data included ("Games loaded when
they are opened"), so a heavy game is slower to open but slows no other. Start from the template: `npm run new -- my-game --template word`.

## Page games

A few games need more than the contract above allows: [Canyon Glide 2.0](../games/canyon-glide-2/) is a Three.js race
and [Lanyard Rush 2.0](../games/lanyard-rush-2/) a Three.js coaster, each with its own shaders, sound and frame rate
control. The framework can run such a game as a **page of its own** in the same card. This is for maintainers: page code is not a pure function, so a pull request cannot bring one in alone.

- The sources are in `pages/<id>/`. Its build writes `games/<id>/data.txt`: one line, `gamezplug-page 1 <hash of the
  sources>`, then the whole program as one compressed script (gzip, base64), at most 1,000,000 characters. A test fails
  when the sources changed and the build was not run.
- `PAGE_GAMES` in [card.js](card.js) names the game and the SHA-256 of that `data.txt`. The checks refuse page code in
  any other game, and a `data.txt` that is not the one named.
- The script leaves `window.GAME_PAGE(element, page)`, which draws in a shadow root in `element` (640 px high on a phone,
  500 to 720 elsewhere, the whole frame in full screen) and returns `{ destroy(), setFull(on) }`. `page` offers `saved`
  and `save(data)` (plain data; ChatGPT keeps it with the card, so keep it small), `best(score)`, `exit()`, `say(text)`,
  `setFull(on)` and `failed(error)`; `exit`, `say` and `setFull` are null where the host has no use for them.
- `page.brand` and `page.pictures` say whose game it is: the same object as `ctx.brand` ("Whose game it is"), or null,
  and the host's pictures as data URLs by name. Text and colours in them come from the host: check them and never write
  them as HTML.
- `page.challenge` is a code another player shared, or null (below).
- `page.rooms` is the way to other players, or null ("Live rooms").
- The card's frame stays as sealed as it is for every game: no network (but for "Live rooms"), no storage, nothing loaded from outside. Fonts
  and pictures must be inside the script.
- `game.js` is still there and passes every check. It is what plays where the browser has no WebGL 2 or the page stops as
  it starts, so it should say so and still be a game. It gets `""` as `ctx.data`.
- In full screen the host's own controls lie over the frame: ChatGPT's message box at the bottom, its close button at the
  top right, and tabs under the message box in its Android app. Let the picture fill the frame and keep every button and
  reading inside the space that is left: put `--t`, `--r`, `--b` and `--l` on `:host` as
  `env(safe-area-inset-top, 0px)` and so on, and add them to the distance from each edge (`bottom: calc(24px + var(--b))`).
  In full screen the card sets the four to what the host covers.
- On the platform the page is loaded when the player opens the game. A directory card without `gamesUrl` carries the page
  like any other data, so each page game makes that card up to 1 MB larger. The script is unpacked and run only when the
  game is opened.

### Challenges

A page game can let one player race or beat another without a server: it packs what they did (a lap, a score and its
seed) into a short **challenge code**, and starts from the code it is given.

- Say so in `game.json`: `"challenge": true`. Only page games can.
- The code is 4 to 600 characters of `A-Z a-z 0-9 . _ ~ -` (`challengeCode` in [card.js](card.js)). Shorter is better:
  people paste it, and a chat model copies it. Put a version and a check sum in it, so that a slip is caught.
- `play_game` then takes `challenge` ("race this lap: CGP1..."), and a page that embeds the card hands one over with
  `start: { view: "play", game: id, challenge: code }` (`/play/<id>?view=play&challenge=<code>` on the local server).
- The game gets it as `page.challenge`. It comes from a stranger: check every value, and never write it as HTML. A code
  that cannot be read must say so and leave the game playable. Offer a box to paste one in as well, for hosts that
  hand over none.
- A code is only as honest as its sender. It is for play between people, not for a ranking or a prize.

### Live rooms

A page game can let two to six people play at the same moment, in a room with a five letter code. A small server passes
their messages on; it is in [rooms/](../rooms/), which says how to run it and put it online.

- Say so in `game.json`: `"rooms": true`, and name the game in `GAMES` in `rooms/wrangler.jsonc`. Only page games can.
- The server that makes the card says where the rooms are: `rooms: "wss://..."` for `cardHtml` and `createServer`, or
  `npm run dev -- --rooms ws://localhost:8788` here (the default). The card may then connect to that one address and no
  other, and only the card of a game that asks for it. Without it `page.rooms` is null: hide the button, and let the game
  be whole without it.
- `page.rooms.open(code, { open, message, close })` connects to the room with that code, or to a new one for `""`, and
  returns `{ send(object), close() }`. `message` gets an object. The messages are listed at the top of
  [room.js](../rooms/src/room.js); the room keeps the clock, the seats, the host and the results, and knows nothing about
  the game.
- `page.rooms.code` is the room the page was opened for (`?view=play&room=<code>`), and `page.rooms.link(code)` the
  address that opens it, or `""` where there is none (`roomLink`).
- Every message was sent by a stranger's page. Check every number, cut every name short, and write names with
  `textContent`. There is no chat between players, and there should be none.
- A phone loses its signal: a player's seat is kept for 20 seconds, so connect again with the key the room gave. Ask
  `{"t":"b"}` now and then; a browser can take many seconds to notice a dead line by itself.
- Each page moves its own player and says where it is about ten times a second (25 messages a second is the most).
  Draw the others where they must be by now, not where they were. One page, the host's, moves what belongs to nobody.

## Games that talk with the assistant

A game can have ChatGPT or Claude as a player. `kit.chat` (2.9) carries one move at a time through the conversation:

1. The game asks: `kit.chat.ask(s, "signal", { word: "FRUIT", count: 2, open: ["APPLE", "OWL"] }, [seed, bits, turn])`.
2. The card writes the question in the chat, as the person's message, with a short code at its end.
3. The assistant answers with the plug-in's `answer_game` tool: the code and what it chose.
4. That opens the game again in the chat. `start` gets the numbers of the code and the answer, and plays on.

No server keeps a game: everything it needs to go on is in the code. What the assistant may read is in `game.json`:

```json
"chat": {
  "role": "You are the captain of a ship in thick fog. You only know the names of the islands...",
  "asks": { "signal": "Captain, my signal is {word}, for {count}. Islands in the fog: {open}. Where do you sail?" },
  "answer": {
    "picks": { "about": "The islands to land on, surest first.", "max": 5 },
    "say": { "about": "One line you call back, up to 90 characters." }
  }
}
```

```js
start: function (rand, saved, info) {
  var chat = (info && info.chat) || {};
  var s = { score: 0, over: false, chat: chat.on === true, seed: Math.floor(rand() * 1000000) };
  if (chat.keep && chat.keep.length === 3) {              // back from the chat: check the numbers, then go on
    s.seed = chat.keep[0];
    chat.answer.picks.forEach(function (p) { var i = kit.chat.find(names, p); if (i >= 0) land(s, i); });
  }
  return s;
}
```

| Part | What it is |
| --- | --- |
| `role` | Who the assistant is and its rules, 20 to 700 characters. It gets this with `play_game` |
| `asks` | 1 to 4 questions by name, up to 400 characters each. `{place}` is filled from `values` |
| `answer` | What it answers with, some of `picks` (a list, `max` up to 12), `word`, `number` (`min`, `max`) and `say`. Each `about` tells it what goes in |
| `info.chat.on` | `true` where the game can ask. `false` on the website, in a demo and in the checks: **play the assistant's part yourself there**, and never ask |
| `info.chat.keep`, `.answer` | After an answer: the numbers you kept, and `{ picks: [], word: "", number: null, say: "" }`. Both `null` in a new game |
| `chat.ask(s, name, values, keep)` | Asks once. `values` are numbers, short names (24 letters, digits, spaces, `'` and `-`) or lists of up to 36. `keep` is 1 to 16 whole numbers from 0. Ask again to send it again |
| `chat.find(names, pick)` | Where a pick is in your list, forgiving capitals and marks; -1 when it is not there |

- **The assistant sees only the question.** Never put in it what it should not know. The code is not readable at a
  glance, but it is not encryption either.
- **Never trust an answer.** It can name something that is not on the board, or too much. A fair game does not charge
  the player for that. The numbers of a code can be from an older version of your game: keep a format number in it.
- **A game cannot write a message of its own.** Every sentence is in `game.json`, where a reviewer reads it; only short
  values are filled in while it runs. That protects the people who play and the assistant.
- **Every question is a message**, so make a move worth one. Some ten questions make a good game, and one card a move
  stays in the chat.
- **Offer to send it again.** A message can be stopped: show "Send again" after 15 seconds or so.
- The card of such a game does not fill a phone's screen by itself, because the answers come in the chat.

`npm run dev` has a **practice chat** at `http://localhost:8787/chat/<id>`: the game in its plug-in's card, where you
write the assistant's answers yourself. The checker plays such a game for another half minute as in a chat, with good
answers, nonsense and none, and from codes it does not know. Start from the template:
`npm run new -- my-game --template chat`.

## What a game may not do

Use the page or the browser (`document`, `window`, `globalThis`, storage, `navigator`...), the network, timers or
events, `eval`, `Function` or imports, the clock (`Date`, `performance`: count steps instead), `Math.random` (use
`rand`), prototypes, constructors or `Reflect`/`Proxy`, template literals or escaped names. `check.js` refuses them;
see [SECURITY.md](../SECURITY.md) for why.

## Metadata, themes and layouts

`game.json` ([game.schema.json](game.schema.json)) holds the name, summary, description, category, tags, author,
version, license, instructions (goal, controls, tips), theme, layout, minutes, artwork text and chat prompts.

- **Themes**: the standard ones in [themes/](themes/) are `nightfall` (default), `arcade`, `grove`, `synthwave` and
  `overclock`; community themes are in `community/themes/` ([THEMES.md](../THEMES.md)). Each sets the nine colours
  for dark and light and a font.
- **Layouts**: packages, the BizPlug way: `layout.json`, `layout.css` and `layout.js` (`function render(ctx)`, which
  returns the play screen as HTML with slots for the board, the scores, the buttons and the keys). The standard ones,
  in [layouts/](layouts/), are `stacked` (the default), `side`, `compact`, `arena` and `handheld`; community layouts
  are in `community/layouts/` ([LAYOUTS.md](../LAYOUTS.md)). The card adds the CSS and the render function of the
  layouts its games use.

## The other pieces

| File | What it is |
| --- | --- |
| `runtime.js`, `runtime.css` | Runs a game in a page: `GamesRuntime.player(element, { factory, mode, onExit, onEnd, onError })` |
| `card-ui.js`, `card-ui.css` | The card: the directory, a game's page and the player, for ChatGPT, Claude and the browser |
| `card.js` | Builds the card's HTML from a bundle |
| `mcp.js` | The MCP server: `createServer(bundle, { kind: "directory" })` or `{ kind: "game", gameId }`; `crash` (below). `answer_game` is there when a game has a `chat` block |
| `catalog.js` | Reads the repository into a bundle (Node) |
| `check.js`, `svg.js` | The checks |

### Games loaded when they are opened

A directory card can hold every game, or none. Give `createServer` (kind `directory`) a `gamesUrl`, an http(s) address
with no query, and the card holds the list alone: it loads `<gamesUrl>/<id>.js?v=<version>` when a game's page or board
is opened, once. Answer that address with `gameJs(game)` from `card.js`, as `text/javascript`, with
`access-control-allow-origin: *`. The version is `gameVersion(game)`: it changes with the game, so an answer to the
current version may be cached for good. An older card may ask for an older version; answer it with the game as it is now.

The game comes as a script, not a fetch, because ChatGPT has ignored the connect domains a card names while it honours
its resource domains. The card's CSP names that one origin. Where a host does not let the script load, an MCP Apps host
(Claude) reads the same script from the server as the resource `ui://games/play/<id>.js`. If neither works the player
gets "Try again" and the game's page on the website. Without `gamesUrl`, and in a game's own plug-in and the website's
player, the card carries its games as before. `npm run dev` serves the directory this way.

### Errors the card reports

A server can give `createServer` a `crash` option, `{ url, test }`: an http(s) address with no query. The card then
reports its own errors there, as BizPlug's card does: an error it did not catch (a window error or an unhandled
rejection) and a game that stopped working (it threw, or its steps were far too slow: `onError` in the runtime). A
report is a request for a picture, `<url>?k=…&m=…`, so the card's CSP allows that one origin beside the
one its games load from (above), and the card connects nowhere. It carries the error's type and message, the screen, the game and its layout,
the assistant (ChatGPT or Claude), the card's width, where in the card's page (`name@line:column`), the catalog commit
the card was built from and `stage=test` for a test server. Before a message leaves the card an email address, an
address on the web and a long number are taken out, and a message that did not come from the browser itself loses
what is in quotes; nothing a player typed is sent. At most five a card, one of each error on each screen. Without the
option (`npm run dev`, a self-hosted server, the website's player) the card reports nothing and its CSP is unchanged.
