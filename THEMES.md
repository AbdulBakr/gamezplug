# Themes

A theme sets the colours a game is drawn in: the board, the HUD, the buttons and the touch pad, in dark and in light.
A game picks one with `theme` in its `game.json`; the player's own light or dark setting picks which half is used. A
theme changes only colours and the font, never how a game plays.

## Standard themes

They come with the framework ([`framework/themes/`](framework/themes/)) and are maintained with it.

| Theme | `id` | Look | Suits |
| --- | --- | --- | --- |
| Nightfall | `nightfall` | Near-black, warm off-white text, one ember accent. The default. | Any game: the game's own art leads |
| Arcade | `arcade` | Pure black, bright yellow and cyan, monospace. | Fast action and score chasers |
| Grove | `grove` | Calm greens. | Puzzle and word games |
| Synthwave | `synthwave` | Hot magenta and electric cyan on midnight purple. | Action, racing, rhythm |
| Overclock | `overclock` | Toxic green and violet on carbon black, monospace, like an RGB rig. | Shooters, hacking, sci-fi |

Every theme, standard and community, is listed with a preview on [www.gamezplug.ai/themes](https://www.gamezplug.ai/themes).

## Contribute a theme

Community themes are open source and credited to you. Once merged, a theme is on the website within about fifteen
minutes and every game can use it, with no release.

1. Fork this repository and copy a standard theme to `community/themes/<id>.json`. The `id` is the file's name: 2 to
   32 lowercase letters, digits and hyphens, not a standard theme's.
2. Fill in:

   | Field | |
   | --- | --- |
   | `id`, `name` | The file's name; a name of up to 30 characters |
   | `description` | One sentence, 10 to 200 characters: the look and the games it suits |
   | `author` | `{ "name": "...", "github": "your-username", "url": "https://..." }` (`github` and `url` optional): the credit on the website |
   | `version` | `1.0.0`; raise it with every change |
   | `font` | Optional: font names only, for example `ui-monospace, Menlo, monospace` |
   | `dark`, `light` | The nine colours, each `#rrggbb`: `bg` (page), `card` and `card2` (panels, buttons), `line` (borders), `fg` (text), `muted` (labels), `a1` (main accent, the Play button), `a2` (second accent, focus rings), `ink` (text on `a1`) |

3. Try it: set `"theme": "<id>"` in a game's `game.json` on your computer and run `npm run dev`, in dark and light.
   Put the game back before you commit.
4. Check it: `npm run check -- community/themes/<id>.json`.
5. Open a pull request that adds only that file.

## What the checks look at

- Only the fields above; colours are `#rrggbb` only, so a theme can put nothing else into a page.
- Readable in dark and in light: `fg` on `bg` and on `card` at least 4.5:1, `muted` on `bg` at least 3:1, `ink` on
  `a1` at least 3:1.
- Plain text, no secrets, its own `id`.

Maintainers also look at it in a few games before merging. A theme that copies a game's or a brand's look is not
accepted. A theme that a game uses stays until the game moves to another: the checks fail while a game names a theme that is gone.
