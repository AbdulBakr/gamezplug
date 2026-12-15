# Games

Open-source games that play inside ChatGPT and Claude, and in the browser.

This repository is the **framework** every game is built on, the **community game directory** (every game lives in
[`games/`](games/)) and the tools to build, check and serve a game, including as an MCP plug-in of its own. It is the
single source of truth for the catalog: [www.gamezplug.ai](https://www.gamezplug.ai) and the flagship plug-in read it
from `main`, so a merged pull request is a published game, theme or layout, live within about fifteen minutes.

| Game | Category | |
| --- | --- | --- |
| [Comet Watch](games/comet-watch/) | Action | Slide the observatory's telescope and break up the rocks drifting down on the town. |
| [Firefly Maze](games/firefly-maze/) | Arcade | Collect the dew in a hedge garden at night, and catch the beetles while a lantern burns. |
| [Cargo Drop](games/cargo-drop/) | Puzzle | Slide and turn crates into a ship's hold, and unload every full row. |
| [Canyon Glide](games/canyon-glide/) | Racing | A 3D flight down a desert canyon at dusk: thread the golden hoops and dodge the rock pillars. |

The first three games were moved here from BizPlug's activities kit ([msg2ai/bizplug-plugins](https://github.com/msg2ai/bizplug-plugins/tree/main/activities)).

## Make a game in five minutes

You need [Node.js](https://nodejs.org) 22 or later. Nothing else to install.

```bash
git clone https://github.com/<you>/games && cd games      # your fork
npm run new -- star-catcher --template arcade --category arcade --name "Star Catcher" --author "Your Name" --github you
npm run dev                                                # http://localhost:8787/play/star-catcher
```

Edit `games/star-catcher/game.js`, `game.json` and `cover.svg`, and the page shows your change on the next reload.
When it plays well, run `npm run check -- games/star-catcher` and open a pull request. [CONTRIBUTING.md](CONTRIBUTING.md)
has the whole path, from the idea to the directory.

## How a game works

A game is one pure function, `function game(ctx)`, that returns its size, its controls and three functions:
`start(rand)`, `step(state, input, rand)` (60 times a second) and `draw(state)` (a list of shapes). The runtime does
everything else: the frame loop, the keyboard and the touch pad, painting, and the components around the board
(score, best, level, lives, timer, progress, pause, restart, back to the directory). A game never touches the page,
the network, a timer or the clock, which is what lets it run safely inside a chat. [framework/README.md](framework/README.md)
is the full contract. 3D games work the same way: `ctx.kit.d3` renders a scene of meshes into shapes, and `npm run new -- my-game --template 3d` starts one.

## What is here

```
games/<id>/          one folder per game: game.json (metadata), game.js (the game), cover.svg (artwork), README.md
templates/           starter games: arcade (catch things, every HUD component), grid (a tile puzzle) and 3d (a lane runner)
community/themes/    community themes: <id>.json, or <id>/ with theme.json and its header and footer pictures (THEMES.md)
community/layouts/   community layouts, one folder each: layout.json, layout.js and layout.css (LAYOUTS.md)
framework/           the runtime, the kit, the standard themes and layouts, the card, the MCP server, the checks
  runtime.js           runs a game in a page: loop, input, painting and the HUD components
  kit.js               pure helpers every game gets as ctx.kit (collisions, grids, timers, shapes, 3D)
  themes/              the standard colour themes (nightfall, arcade, grove, synthwave, overclock), dark and light
  runtime.css          the player's look
  layouts/             the standard layouts (stacked, side, compact, arena, handheld), each a package
  card.js              builds the card that shows the directory and plays games in ChatGPT, Claude and the browser
  mcp.js               the MCP server: the directory plug-in and one plug-in per game
  check.js             the checks every game, theme and layout passes before it is published
  game.schema.json     the fields of game.json (editors offer them as you type)
catalog/featured.json the games the directory features (maintainers)
plugins/<id>.json    standalone gaming plug-ins other developers host, listed in the directory
scripts/             npm run new | dev | check | catalog
docs/                guides: artwork, standalone plug-ins, publishing
```

## Play the games

- **In ChatGPT or Claude:** add the Games plug-in (its address is on the website), then ask "what games are there?".
- **One game as its own plug-in:** every game also answers at `/plugin/<id>` on the same host.
- **In the browser:** every game has a page on the website, and `npm run dev` plays them locally.

## Contributing

Games, themes, layouts, fixes and plug-in listings are welcome: [CONTRIBUTING.md](CONTRIBUTING.md),
[THEMES.md](THEMES.md) and [LAYOUTS.md](LAYOUTS.md). Report a security problem
privately: [SECURITY.md](SECURITY.md).

## License

MIT, see [LICENSE](LICENSE). A game may name another open license in its `game.json`.
