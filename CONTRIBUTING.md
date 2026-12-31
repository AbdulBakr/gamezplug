# Contributing

Three things can be contributed by pull request, each credited to you and live on [www.gamezplug.ai](https://www.gamezplug.ai)
within about fifteen minutes of the merge, with no release:

| What | Where | Guide |
| --- | --- | --- |
| A game | `games/<id>/` | This page |
| A theme (colours, fonts, borders, buttons, header, footer, animations) | `community/themes/<id>.json` or `community/themes/<id>/` | [THEMES.md](THEMES.md) |
| A layout (the play screen: frame, board size and place, scores, buttons) | `community/layouts/<id>/` | [LAYOUTS.md](LAYOUTS.md) |

One of them per pull request. The five standard themes and five standard layouts are maintained with the framework.

## Contributing a game

The path from an idea to a game in the directory:

1. **Start from a template.** `npm run new -- <id> --template arcade --category puzzle` (or `--template grid`, `3d`, `rover`, `walk`, `maze`, `three`, `platformer`, `rules`,
   `story`, `board`, `word` or `chat`, a game the assistant plays with you). The
   id is the game's address: lowercase letters, digits and hyphens. The category is one of `action`, `adventure`,
   `arcade`, `puzzle`, `strategy`, `simulation`, `word`, `trivia`, `learning`, `casual`, `kids-and-family`, `music`,
   `sports`, `racing` and `card-and-board`; players filter the directory by it.
2. **Build and test it locally.** `npm run dev` and open `http://localhost:8787/play/<id>`. Try it in a narrow window
   too: on a phone the runtime shows touch buttons under the board. To try it inside ChatGPT or Claude before anyone
   reviews it, see [docs/standalone-plugins.md](docs/standalone-plugins.md).
3. **Check it.** `npm run check -- games/<id>` runs exactly what the pull request runs.
4. **Open a pull request** that adds only `games/<id>/`. Fill in the checklist.
5. **Read what the checks say.** *Check games* runs the checks below. *Preview games* comments two addresses where the
   game can be played on the test stage: a page in the browser and a plug-in for ChatGPT or Claude (mcp-test). Each
   push updates both.
6. **Review.** Publishing a game is free. A maintainer plays it and reviews the code. They may ask for changes.
7. **Merge is the release.** The website reads `main`: within about fifteen minutes the game is on the website, in
   the directory plug-in and a plug-in of its own. A comment on the pull request says where once it is live.

## What the checks look at

| Check | What it means |
| --- | --- |
| Scope | A community pull request changes one game folder, one theme, one layout or one `plugins/<id>.json`, and nothing else. |
| Metadata | `game.json` has every required field, plain text only, an open license, a known theme, layout and category. |
| Code | `game.js` starts with `function game(ctx) {`, is at most 48,000 characters, and uses none of: the page (`document`, `window`, ...), the network, timers, `eval` or `Function`, the clock (`Date`), `Math.random`, prototypes or constructors, template literals. |
| Play | The game is played for a minute with made-up key presses (and taps and typed letters, if it asks for them), dark and light, on several days, restarting after each game over. It must not throw, stall (5 seconds for the minute) or draw anything but rect, circle, poly, line, text and its own pictures. |
| Talking with the assistant | A game with a `chat` block asks only the questions in `game.json`, plays on from any answer, and plays without a chat too. |
| Data and pictures | `data.txt` (optional) is plain text, at most 256,000 characters. `images/` (optional) holds at most 24 PNG, JPEG or WebP files, 256,000 bytes in all, each a real picture of its kind. |
| Artwork | `cover.svg` is shapes, text, gradients and clip paths only: no scripts, event handlers, styles, outside links or images. |
| Secrets | No secret-looking strings or key files anywhere in the pull request. |

## The rules

- **Your own game.** Mechanics are free to use; a copy of an existing game's name, characters, art, sounds or levels
  is not accepted, even renamed.
- **Open source.** Everything is MIT unless `game.json` names another open license (Apache-2.0, BSD, MPL-2.0, ISC,
  Unlicense, CC0-1.0).
- **Good in a chat.** One player, short rounds (`minutes` in `game.json`), playable with a keyboard and with the touch
  buttons.
- **No ads, no tracking, nothing personal.** A game cannot reach the network anyway; its text must not ask for
  anything either.
- **Accessible.** Readable contrast in dark and light (draw with the theme's colour names: `fg`, `bg`, `a1`...),
  no flashing more than three times a second, and a `help` line that says how to play.
- **Raise `version`** with every change a player can see.

## Other contributions

- **A standalone plug-in listing.** Host your own gaming MCP server and list it: `plugins/<id>.json`
  ([docs/standalone-plugins.md](docs/standalone-plugins.md)). It must be open source (`repository`) and https.
- **A theme or a layout.** See [THEMES.md](THEMES.md) and [LAYOUTS.md](LAYOUTS.md). A game may use a community theme
  or layout once it is merged: add the theme or layout first, then the game.
- **A page game.** A game that needs the browser itself, such as a Three.js program, is a change to the framework, not a
  game contribution ([framework/README.md](framework/README.md#page-games)). Open an issue first.
- **The framework.** Changes to `framework/`, `scripts/` and `.github/` are reviewed by maintainers and checked
  against every game.
