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
`shape.bar` (a progress bar on the board) and `shape.banner` (a message panel), and `d3`, the 3D renderer (below).

## 3D games

A 3D game is still a pure function that returns shapes. `ctx.kit.d3` is a small software renderer: build a scene
from meshes, point a camera at it, and `kit.d3.render(camera, meshes, options)` returns the visible faces as `poly`
shapes, shaded by a light, faded into fog and sorted from far to near. Nothing changes in the runtime, the card or the
checks, so a 3D game plays in ChatGPT, Claude and the browser like any other, and its first frame is a picture.

```js
var cam = kit.d3.camera({ x: 0, y: 3, z: -6, pitch: -0.3, fov: 65, far: 60, width: 240, height: 320 });
var faces = kit.d3.render(cam, [
  kit.d3.plane(0, 0, 20, 8, 60, "#2b3556"),            // the floor
  kit.d3.box(s.x, 0.5, 0, 1, 1, 1, "#5fd4ff"),        // the player
  kit.d3.sphere(0, 0.6, 12, 0.4, "#ffd84a", { detail: 1 }),
], { fog: "#1e2742", fogStart: 20, fogEnd: 58 });
return [["rect", 0, 0, 240, 320, "#141a2e"]].concat(faces);
```

- **Axes:** x to the right, y up, z away from a camera with yaw 0. A camera has x, y, z, `yaw` (turn right),
  `pitch` (look up), `fov` in degrees, `near`, `far` and the board's `width` and `height`.
- **Meshes**, each centred on x, y, z, with options `yaw`, `pitch`, `roll`, `scale` and `colours` (one per face):
  `box(x, y, z, w, h, d, colour)`, `pyramid(x, y, z, w, h, d, colour)`, `cylinder(x, y, z, r, h, colour, { sides, top })`
  (a cone with `top: 0`), `sphere(x, y, z, r, colour, { detail })`, `plane(x, y, z, w, d, colour)` (flat on the ground),
  `ring(x, y, z, r, thickness, colour)` (an upright hoop), and `mesh(points, faces, colour, options)` for your own
  models (`twoSided: true` for flat ones, `convex: true` for closed convex solids).
- **render options:** `light` (the way light comes from, `[x, y, z]`), `ambient` (0 to 1), `fog` (a hex colour),
  `fogStart`, `fogEnd`, `maxFaces` (at most 3,000). Shading and fog need hex colours; a theme colour is painted flat.
- **Also:** `project(camera, x, y, z)` gives `[x, y, depth]` on the board (or null behind the camera), for shadows,
  labels and markers; `tint(colour, t)` and `mix(a, b, t)` for hex colours.
- **Budget:** a frame is still at most 4,000 shapes. Low-poly scenes of a few hundred faces play smoothly on a phone;
  `npm run check` reports the most shapes a frame used.

Start from the 3D template: `npm run new -- my-game --template 3d`. [Canyon Glide](../games/canyon-glide/) is a full
example.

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
