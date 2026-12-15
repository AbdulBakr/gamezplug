# Themes

A theme is a game's look: its colours in dark and in light, and optionally its fonts, borders, buttons, a header and a
footer (each a picture, a patterned band, or both) and a few little animations. A game picks one with `theme` in its
`game.json`; the player's own light or dark setting picks which colours are used. A theme changes only how a game
looks, never how it plays.

A theme carries no CSS and no code. Every option is a name from a short list, a `#rrggbb` colour, a font name or a
number in a range, and the framework writes the CSS itself. Pictures are checked like cover art and embedded in the
card, so a theme loads nothing from anywhere.

## Standard themes

They come with the framework ([`framework/themes/`](framework/themes/)) and are maintained with it.

| Theme | `id` | Look | Suits |
| --- | --- | --- | --- |
| Nightfall | `nightfall` | Near-black, warm off-white text, one ember accent. The default. | Any game: the game's own art leads |
| Arcade | `arcade` | Pure black, bright yellow and cyan, monospace, square buttons that bounce, a striped header. | Fast action and score chasers |
| Grove | `grove` | Calm greens. | Puzzle and word games |
| Synthwave | `synthwave` | Hot magenta and electric cyan on midnight purple, a shimmering neon header, glowing pill buttons that pulse, a glowing board. | Action, racing, rhythm |
| Overclock | `overclock` | Toxic green and violet on carbon black, monospace, slanted upper-case buttons, dashed square borders. | Shooters, hacking, sci-fi |

Every theme, standard and community, is listed with a preview on [www.gamezplug.ai/themes](https://www.gamezplug.ai/themes).

## Contribute a theme

Community themes are open source and credited to you. Once merged, a theme is on the website within about fifteen
minutes and every game can use it, with no release.

A theme is either one file, `community/themes/<id>.json` (colours and options, no pictures), or a folder,
`community/themes/<id>/`, with `theme.json` and its pictures next to it: `header.svg` or `header.png`, and
`footer.svg` or `footer.png`. The `id` is the file's or the folder's name: 2 to 32 lowercase letters, digits and
hyphens, not a standard theme's.

1. Fork this repository and copy [`community/themes/_template/`](community/themes/_template/) to
   `community/themes/<id>/` (or a standard theme to `community/themes/<id>.json` for colours only).
2. Fill it in. Only `id`, `name`, `description`, `author`, `version`, `dark` and `light` are required:

   | Field | |
   | --- | --- |
   | `id`, `name` | The file's or folder's name; a name of up to 30 characters |
   | `description` | One sentence, 10 to 200 characters: the look and the games it suits |
   | `author` | `{ "name": "...", "github": "your-username", "url": "https://..." }` (`github` and `url` optional): the credit on the website |
   | `version` | `1.0.0`; raise it with every change |
   | `dark`, `light` | The nine colours, each `#rrggbb`: `bg` (page), `card` and `card2` (panels, buttons), `line` (borders), `fg` (text), `muted` (labels), `a1` (main accent, the Play button), `a2` (second accent, focus rings), `ink` (text on `a1`) |
   | `font` | Body text: font names on the player's device, for example `ui-monospace, Menlo, monospace` |
   | `fonts.display` | Titles, scores and buttons, the same way. A card loads no font files: name fonts people have, and end with a generic one (`sans-serif`, `monospace`) |
   | `borders` | `width` (0 to 4 pixels), `style` (`solid`, `dashed`, `double`, `glow`: the board glows in `a1`), `corners` (`square`, `soft`, `round`) for the board, the keys and the panels |
   | `buttons` | `shape` (`square`, `rounded`, `pill`, `slant`), `fill` (`solid`, `outline`, `gradient`, `glow`), `case` (`normal`, `upper`), and colours per mode: `dark` and `light`, each `{ "bg", "fg", "border" }` (`border` optional). Without colours, buttons use `a1` and `ink` |
   | `header` | Above the player and the game's page: `image` (`header.svg` or `header.png`), `band` (`{ "pattern", "colors" }`), `height` (32 to 160 pixels), `motion` (`shimmer` moves the band, `float` the picture) |
   | `footer` | Below them: `image` (`footer.svg` or `footer.png`), `band`, `height` (8 to 64), `motion`, and `text`, a line of up to 60 characters |
   | `motion` | Little animations: `intro` (`fade`, `rise`, `pop`: how the screen comes in), `buttons` (`pulse`, `bounce`, `glow`), `score` (`pop`: the score jumps when it changes) |

   A band's `pattern` is `stripes`, `lines`, `serrated`, `dots` or `slant`, in 1 to 5 `colors`. Every animation stops
   for players who turn motion off on their device.

3. Try it: set `"theme": "<id>"` in a game's `game.json` on your computer and run `npm run dev`, in dark and light,
   and on the play screen and the game's page. Put the game back before you commit.
4. Check it: `npm run check -- community/themes/<id>` (or `community/themes/<id>.json`).
5. Open a pull request that adds only that file or folder.

## What the checks look at

- Only the fields above, each a name from its list, a `#rrggbb` colour, font names (letters, digits, spaces, commas,
  quotes and hyphens) or a number in its range: nothing that could put other CSS into a page.
- Readable in dark and in light: `fg` on `bg` and on `card` at least 4.5:1, `muted` on `bg` at least 3:1, `ink` on
  `a1` at least 3:1, button text on its button at least 4.5:1 (and, for an outline button, its colour on the page).
- Pictures: an SVG follows the artwork rules (shapes, text, gradients and clip paths; no scripts, styles, links or
  images), at most 60,000 characters; a PNG must be a real PNG, at most 150,000 bytes. A folder holds only
  `theme.json`, its pictures and a `README.md`.
- Plain text, no secrets, its own `id`.

Maintainers also look at it in a few games before merging. A theme that copies a game's or a brand's look is not
accepted. A theme that a game uses stays until the game moves to another: the checks fail while a game names a theme that is gone.
