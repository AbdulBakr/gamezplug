# Layouts

A layout is the play screen: where the game sits on the page and how big it is, the frame or subframe around it, and
where the scores, the buttons, the touch keys and the theme's header and footer go. A game picks one with `layout` in
its `game.json`. Every layout plays the same game with the same controls; only the screen around it changes.

Layouts work the way BizPlug's menu layouts do: a small package of a description, a stylesheet and one function that
returns HTML. A layout runs no code of its own in the card: the card calls `render(ctx)` and puts the live game's parts
in the slots it placed.

## Standard layouts

They come with the framework, in [`framework/layouts/`](framework/layouts/), and are complete examples.

| Layout | `id` | The screen | Suits |
| --- | --- | --- | --- |
| Stacked | `stacked` | Scores and buttons above the board, touch keys below. The default. | Any game |
| Side | `side` | The board on the left, a panel beside it with the scores, the buttons, how to play and the keys; stacked on a phone. | Tall boards, puzzles |
| Compact | `compact` | One slim strip with the name, unlabelled scores and the buttons, so the board gets the room. | Small boards, quick games |
| Arena | `arena` | The board first and as large as it fits, in a lit screen frame, with a broadcast scoreboard under it. | Action and high-score games |
| Handheld | `handheld` | The board on a handheld console's screen, the scores under it, round direction keys, a big action button, and pause and restart as start and select. | Retro, arcade and platform games |

Every layout, standard and community, is listed with a live preview on [www.gamezplug.ai/layouts](https://www.gamezplug.ai/layouts).

## Build a layout

A layout is a folder, `community/layouts/<id>/`:

| File | What it holds |
| --- | --- |
| `layout.json` | `id` (the folder's name: 2 to 32 lowercase letters, digits and hyphens), `name` (up to 30 characters), `description` (how it arranges the screen, 10 to 240 characters), `suits` (the games it suits, optional), `author` (`{ "name", "github", "url" }`: the credit on the website) and `version` (`1.0.0`, raised with every change). [framework/layout.schema.json](framework/layout.schema.json) |
| `layout.js` | One function, `function render(ctx) { ... }`, that returns the play screen as an HTML string. |
| `layout.css` | Its styles. Every selector starts with `.lay-<id>`: the card puts your HTML in `<div class="lay-<id>">`. |
| `README.md` | Optional. |

Start from [`community/layouts/_template/`](community/layouts/_template/), and read the standard ones for more.

### The slots

Place each slot as an empty element with `data-slot="<name>"`; the card moves the live part into it.

| Slot | What goes in it | |
| --- | --- | --- |
| `stage` | The board. Its size follows `--g-max-h` (its largest height, 560 px by default): set it on your layout to make the game bigger or smaller | exactly once |
| `hud` | The scores: score, best, level, lives, timer (`.g-hud`, with `.g-stat` items: a `span` label and a `b` value) | exactly once |
| `buttons` | Back (when there is one), pause, sound, restart and full screen (where the host has it): up to five `.g-icon` buttons | exactly once |
| `pad` | The touch keys (`.g-pad`, with `.g-key-left`, `-right`, `-up`, `-down`, `-a` and `-b`; a game with a stick has `.g-pad-stick`, with `.g-stick` in place of the directions). Hidden when there is a keyboard | exactly once |
| `status` | A line of text from the game, such as "Wave 2" or "Paused" | at most once |
| `progress` | The progress bar, when the game has one | at most once |
| `header`, `footer` | The theme's header and footer (a picture or band). Left out, the card puts them above and below your layout | at most once |
| `after` | "Share score in chat", after a game ends | at most once |

### What `render(ctx)` gets

| Field | What it is |
| --- | --- |
| `ctx.game` | `id`, `name`, `summary`, `category`, `categoryName`, `author`, `version`, `minutes`, `goal`, `controls` (`keys`, `does`), `tips`, `cover` (a `data:` picture) |
| `ctx.best` | The player's best score in this game, or null |
| `ctx.mode` | `"dark"` or `"light"` |
| `ctx.host` | `"chat"` (ChatGPT or Claude) or `"web"` (the website, where the page around the game already has its name and details) |
| `ctx.single` | true when the card shows this game only, with no directory to go back to |
| `ctx.theme` | `header` and `footer`: true when the game's theme has one |
| `ctx.ui` | Your layout's own state, set with `data-lay` (below). Strings only |
| `ctx.h(text)` | Escapes text for HTML. Use it on every text and attribute value you write |
| `ctx.icon(name)` | A 20 px line icon: `back`, `info`, `trophy`, `keys`, `close` |

### How your layout does things

`render` is called when the play screen opens and again whenever your state changes; the game keeps running, and its
parts move into the new slots. Everything people do goes through attributes the card handles:

| Attribute | What the card does |
| --- | --- |
| `data-lay="key:value"` | Sets `ctx.ui.key` and draws your layout again; an empty value clears it. Several at once with `;`: `data-lay="panel:help;tab:"`. For panels, tabs and "show more" |
| `data-say="text"` | Puts the text in the chat as the player's message. On the website there is no chat: draw it only when `ctx.host` is `"chat"` |
| `data-href="https://..."` | Opens the address (with the host's permission) |
| `data-play="<game id>"` | Starts the game again from its page |

### The rules

`npm run check` checks all of them, and runs `render` in a sandbox with a sample game, in every state your
`data-lay` buttons offer:

- `layout.js` starts with `function render(ctx)` and uses nothing a game may not: no `document`, `window`, events,
  timers, network, `eval`, imports, the clock, `Math.random` or template literals. Join strings with `+`. At most
  24,000 characters; `render` must answer within half a second.
- What it returns places `stage`, `hud`, `buttons` and `pad` exactly once and the other slots at most once, and has no
  `<script>`, `<style>`, frames or forms, no inline event handlers (`onclick=`), no `style=` attributes and no
  `javascript:` addresses. The card removes them anyway.
- `layout.css`: every selector starts with `.lay-<id>`; `@media` and `@supports` at the top level and `@keyframes`
  named `lay-<id>-<name>`; no `@import`, `@font-face`, `url()` or images, no `position: fixed` or `sticky`, no `html`,
  `body` or `:root`. At most 16,000 characters.

### Design notes

- **Colours.** Use the theme's colours so your layout wears every theme, dark and light: `var(--bg)`, `var(--card)`,
  `var(--card2)`, `var(--line)`, `var(--fg)`, `var(--muted)`, `var(--a1)`, `var(--a2)`, `var(--ink)`.
- **Size.** The card is about 680 px wide on a computer and 360 to 420 px on a phone, and grows with its content. Use
  `@media (min-width: ...)` for a wider arrangement, and keep it usable at 360 px.
- **The stick.** Some games have a stick, 116 px round, with one or two buttons beside it. It needs a row at least 300 px
  wide; in a narrower panel put the buttons under it, as Side does (`.lay-<id> .g-pad-stick { grid-auto-flow: row; }`).
- **Full screen.** The card sets the board's size itself there, whatever your `--g-max-h`, and keeps the rest of your
  layout on the screen. On a phone on its side it also takes the touch keys out of your layout and puts them in the
  bottom corners of the screen, beside the board.
- **Motion.** Gentle CSS animations are fine (`@keyframes lay-<id>-<name>`); stop them under
  `@media (prefers-reduced-motion: reduce)`. An animation starts over when your layout is drawn again.
- **People.** Make every control a `<button>`, at least 40 px tall to tap, with a visible focus.

### Try it and contribute it

1. Copy `community/layouts/_template/` to `community/layouts/<your-id>/`, set your id in `layout.json`, and replace
   `my-layout` with it in `layout.js` and `layout.css`.
2. `npm run dev` and open `http://localhost:8787/play/<any game>?layout=<your-id>&view=play`. Add `&theme=<id>` to try
   it with a theme, `&mode=light` for light mode, and narrow the window to see it on a phone.
3. `npm run check -- community/layouts/<your-id>`.
4. Open a pull request that adds only that folder.

Maintainers try it with a few games, on a computer and a phone, in dark and light, and may suggest changes. Once merged
it is on the website within about fifteen minutes, credited to you, and any game can use it, with no release. A layout
that a game uses stays until the game moves to another: the checks fail while a game names a layout that is gone.
