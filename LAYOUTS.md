# Layouts

A layout decides how the player is arranged around the board: where the HUD (score, best, lives, timer) sits, how
big the board is, and how the touch pad looks on a phone. A game picks one with `layout` in its `game.json`. Every
layout plays the same game with the same controls; only the arrangement changes.

## Standard layouts

They come with the framework ([`framework/runtime.css`](framework/runtime.css)).

| Layout | `id` | Arrangement | Suits |
| --- | --- | --- | --- |
| Stacked | `stacked` | HUD above the board, touch pad below. The default. | Any game |
| Side | `side` | HUD and pad beside the board on wide screens. | Tall boards |
| Compact | `compact` | A smaller HUD with its labels hidden. | Small boards, few stats |
| Arena | `arena` | The board first and as large as it fits, a broadcast-style scoreboard under it. | Action and high-score games |
| Handheld | `handheld` | The board in a screen bezel over a controller: round direction keys, a big action button. | Retro, arcade and platform games |

Every layout, standard and community, is listed on [www.gamezplug.ai/layouts](https://www.gamezplug.ai/layouts).

## Build a layout

A layout is a folder, `community/layouts/<id>/`, with two files:

- `layout.json`: `id` (the folder's name), `name` (up to 30 characters), `description` (one sentence, 10 to 200
  characters: how it arranges the player and the games it suits), `author` (`{ "name", "github", "url" }`, the credit
  on the website) and `version` (`1.0.0`, raised with every change). [framework/layout.schema.json](framework/layout.schema.json).
- `layout.css`: the arrangement. Every selector starts with `[data-layout="<id>"]`.

The player you arrange:

```
.g-player            a grid, one column; reorder its children with `order`, or give it grid-template-areas
  .g-bar             back button, .g-hud (the .g-stat scores: .g-best, .g-lives, .g-timer ...), pause, restart
  .g-status          a line of text from the game
  .g-progress-slot   the progress bar, when the game has one
  .g-stage           the board; --g-max-h on .g-player sets its largest height (560px by default)
  .g-pad             the touch keys: .g-key-left, -right, -up, -down and -a (hidden when there is a keyboard)
```

Use the theme's colours (`var(--bg)`, `var(--card)`, `var(--card2)`, `var(--line)`, `var(--fg)`, `var(--muted)`,
`var(--a1)`, `var(--a2)`, `var(--ink)`) so the layout works with every theme, dark and light.

1. Copy [`community/layouts/_template/`](community/layouts/_template/) to `community/layouts/<your-id>/` and set your
   id in `layout.json` and in every selector.
2. Try it: set `"layout": "<your-id>"` in a game's `game.json` on your computer and run `npm run dev`, in a wide and
   a phone-sized window. Put the game back before you commit.
3. Check it: `npm run check -- community/layouts/<your-id>`.
4. Open a pull request that adds only that folder.

## What the checks look at

- Every selector starts with `[data-layout="<id>"]`, so a layout changes only the games that pick it.
- `@media` and `@supports` are allowed, at the top level. Nothing else: no `@import`, `@font-face` or `@keyframes`,
  no `url()` or images, no `content`, no `position: fixed` or `sticky`, no `html`, `body` or `:root`, no `<`, no
  backslash escapes. At most 12,000 characters.
- `layout.json` has only the fields above, in plain text, and no secrets.

Maintainers try it with a few games, on a computer and a phone, in dark and light, and may suggest changes. Once
merged it is on the website within about fifteen minutes, and any game can use it, with no release. A layout that a
game uses stays until the game moves to another: the checks fail while a game names a layout that is gone.
