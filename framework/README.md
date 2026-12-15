# The game contract

A game is `games/<id>/game.js`: one function, `game(ctx)`, that returns an object. Nothing else may be in the file.

```js
function game(ctx) {
  var kit = ctx.kit; // pure helpers (below)
  return {
    width: 240,                      // the game's own units, 64 to 480; the runtime scales it to fit
    height: 320,                     // 64 to 640
    controls: ["left", "right", "a"], // the touch buttons: any of left, up, down, right, a
    action: "Jump",                  // the label of the "a" button (12 characters)
    help: "Left and right move, Jump jumps.",
    start: function (rand) {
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

Pause, Restart and Back to the directory are buttons the runtime always shows.

## Drawing

`draw(state)` returns at most 4,000 shapes, painted in order:

| Shape | Values |
| --- | --- |
| `["rect", x, y, w, h, colour, radius?]` | a box, with rounded corners when `radius` is given |
| `["circle", x, y, r, colour]` | |
| `["poly", colour, x1, y1, x2, y2, x3, y3, ...]` | a filled polygon, three points or more |
| `["line", x1, y1, x2, y2, colour, width]` | |
| `["text", x, y, text, colour, size, align?]` | `align` is left, right or center (default); 60 characters |

A colour is a hex colour (`#ffcf5a`, `#ffcf5a80`) or a theme colour by name: `bg`, `card`, `card2`, `line`, `fg`,
`muted`, `a1`, `a2`, `ink`. Theme colours follow the player's light or dark mode; `ctx.mode` says which, for your own
hex colours.

## The kit

`ctx.kit` (framework/kit.js) has pure helpers: `clamp`, `lerp`, `dist`, `overlap(a, b)` and `circleBox(cx, cy, r, box)`
for collisions, `grid(w, h, fill)`, `int(rand, lo, hi)`, `pick(rand, list)`, `shuffle(rand, list)`, `steps(seconds)`,
countdowns (`timer(s, key, seconds)`, `tick(s, key)`, `secondsLeft(s, key)`), and `shape.*` builders including
`shape.bar` (a progress bar on the board) and `shape.banner` (a message panel).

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
| `runtime.js`, `runtime.css` | Runs a game in a page: `GamesRuntime.player(element, { factory, mode, onExit, onEnd })` |
| `card-ui.js`, `card-ui.css` | The card: the directory, a game's page and the player, for ChatGPT, Claude and the browser |
| `card.js` | Builds the card's HTML from a bundle |
| `mcp.js` | The MCP server: `createServer(bundle, { kind: "directory" })` or `{ kind: "game", gameId }` |
| `catalog.js` | Reads the repository into a bundle (Node) |
| `check.js`, `svg.js` | The checks |
