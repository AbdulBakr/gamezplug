# GamezPlug

Free, open-source games you play inside ChatGPT and Claude, or in your browser. More than 25 of them: puzzles, racing,
platformers, board games and stories. No account with us, and nothing to install.

**[Play in your browser](https://gamezplug.ai/games)** · [Add to Claude](#add-it-to-claude) · [Add to ChatGPT](#add-it-to-chatgpt) · [Make a game](#make-a-game-in-five-minutes)

![Canyon Glide 2.0: a glider flies low over a river between red canyon walls, towards a golden ring](https://raw.githubusercontent.com/msg2ai/gamezplug/main/docs/images/canyon-glide-2.jpg)

| The games in a card | Four Lanterns | Moss Hopper |
| --- | --- | --- |
| ![The GamezPlug card with a search box, categories and a featured game](https://raw.githubusercontent.com/msg2ai/gamezplug/main/docs/images/directory.jpg) | ![Four Lanterns: a four-in-a-row board hung with lanterns](https://raw.githubusercontent.com/msg2ai/gamezplug/main/docs/images/four-lanterns.jpg) | ![Moss Hopper: a frog jumps for a star over a moonlit meadow](https://raw.githubusercontent.com/msg2ai/gamezplug/main/docs/images/moss-hopper.jpg) |

## Play in Claude or ChatGPT

GamezPlug is a remote MCP server. Its address is:

```
https://mcp.gamezplug.ai/mcp
```

There is no sign-in and no key.

### Add it to Claude

Works on every plan, on claude.ai or in the desktop app. A free account can have one custom connector.

1. Open [Connectors](https://claude.ai/customize/connectors), click **Add**, then choose to add a custom connector.
2. Paste the address and continue. Choose **No sign-in** as the sign-in method, and add it.
3. In a new chat, click **+**, turn GamezPlug on under **Connectors**, and ask "what games are there?".

On Team and Enterprise plans, an owner adds the connector first. More help: [Play games in Claude](https://gamezplug.ai/blog/play-games-in-claude).

### Add it to ChatGPT

Works on the web, in Business, Enterprise and Edu workspaces. In a Business workspace, an admin or owner has to add it. On
another plan, play [in your browser](https://gamezplug.ai/games) or in Claude.

1. Open [Plugins](https://chatgpt.com/plugins), click the plus button, then **Add custom MCP server**.
2. Name it GamezPlug, paste the address as the server URL, and choose no authentication.
3. Tick **I understand and want to continue**, then click **Create as a plugin** and install it.
4. In a new chat, type **@**, pick GamezPlug, and ask "what games are there?".

More help: [Games in ChatGPT](https://gamezplug.ai/blog/games-in-chatgpt).

### What to say

- "What games are there?" opens the whole directory, with search and categories.
- "Give me a quick puzzle" shows the puzzle games.
- "Let's play Four Lanterns" opens that game, ready to play.
- "How do I play Moss Hopper?" shows its goal, controls and tips.
- "Show me a demo of Firefly Maze" lets the game play itself.

### The tools

| Tool | What it does |
| --- | --- |
| `browse_games` | Shows the directory, filtered by words or category |
| `play_game` | Opens a game, or its demo |
| `get_game` | Shows a game's page: what it is, its goal, controls and tips |
| `list_plugins` | Lists the games you can add as a plug-in of their own |

Every game is also its own MCP server, at `https://mcp.gamezplug.ai/plugin/<game-id>`, for example
`https://mcp.gamezplug.ai/plugin/four-lanterns`.

## The games

Each link opens the game's page, where you can play it in the browser. New games are added often:
[gamezplug.ai/games](https://gamezplug.ai/games) always has the full list.

| Game | Category | What you do |
| --- | --- | --- |
| [Comet Watch](https://gamezplug.ai/games/comet-watch) | Action | A space shooter from a hilltop observatory: slide the telescope and break up the rocks drifting down on the town. |
| [Doha Summit Run](https://gamezplug.ai/games/doha-summit-run) | Action | A 3D run through Doha: race past the souq, the dhows and the West Bay towers, and build a startup on the way to the summit. |
| [Moss Hopper](https://gamezplug.ai/games/moss-hopper) | Action | A platformer in five hand-drawn valleys: chain fireflies, bounce off beetles and dragonflies, and find three moss stars in each. |
| [Pocket Wilds](https://gamezplug.ai/games/pocket-wilds) | Action | Pick a fire, water or grass partner, survive the wild meadow, evolve twice and beat Boulderback. |
| [Queen City Run](https://gamezplug.ai/games/queen-city-run) | Action | A 3D run through Charlotte: race from NoDa to the stadium, plant startups and bring the whole city into bloom. |
| [Urban Living Run](https://gamezplug.ai/games/urban-living-run) | Action | A 3D run through London: dodge buses, bring colour back to a grey city and gather a crew on the way to the festival. |
| [The Last Lamp](https://gamezplug.ai/games/last-lamp) | Adventure | An illustrated interactive story: a dark lighthouse, a storm, and a ship steering for the reef. |
| [Beacon Moon](https://gamezplug.ai/games/beacon-moon) | Arcade | Steer a little robot round a tiny moon in real 3D: light every beacon and keep out from under the meteors. |
| [Chai Catcher](https://gamezplug.ai/games/chai-catcher) | Arcade | Catch falling chai, biscuits, and samosas while dodging spicy chillies. |
| [Duck Dash Lite](https://gamezplug.ai/games/duck-dash-lite) | Arcade | Pop neon ducks at a night carnival and catch the Golden Queen in a 30-second dash. |
| [Firefly Maze](https://gamezplug.ai/games/firefly-maze) | Arcade | A maze chase in a hedge garden at night: collect every dew drop, dodge the beetles, and catch them while a lantern burns. |
| [Santa Runner](https://gamezplug.ai/games/santa-runner) | Arcade | Dash, double-jump, and slide as Santa through five festive zones and wormhole realms. |
| [Santa Sky Run](https://gamezplug.ai/games/santa-sky-run) | Arcade | Steer Santa's sleigh through space and snowy realms, grabbing gifts and dodging glowing ice crystals. |
| [Cargo Drop](https://gamezplug.ai/games/cargo-drop) | Puzzle | A falling-crates puzzle: slide and turn each load into a ship's hold, and unload every row you fill from wall to wall. |
| [JOLT](https://gamezplug.ai/games/jolt) | Puzzle | Spin wire tiles until the charge runs from the battery to the bulb, before the timer runs out. |
| [Marble Chimes](https://gamezplug.ai/games/marble-chimes) | Puzzle | Flick a glass marble round a felt table and ring every brass bell before the shots run out. |
| [Property Ladder](https://gamezplug.ai/games/property-ladder) | Puzzle | A home-merging puzzle: trade up from a tent to a skyscraper, and sell to buyers at the right place and time. |
| [Refract](https://gamezplug.ai/games/refract) | Puzzle | Turn mirrors to bend every beam into the crystal of its own colour. Forty boards, one rule. |
| [Stone Garden](https://gamezplug.ai/games/stone-garden) | Puzzle | A pushing puzzle in twelve gardens: stones onto gold plates, across ponds, over ice and through a gate. |
| [Coral](https://gamezplug.ai/games/coral) | Simulation | An open beach town in 3D: ride a dirt bike to the car park, take any car, and drive the coast, the city and the old road. |
| [Campus Grand Prix](https://gamezplug.ai/games/campus-gp) | Racing | Race electric formula cars in 3D on a street circuit through the UNC Charlotte campus, and spend your battery well. |
| [Canyon Glide](https://gamezplug.ai/games/canyon-glide) | Racing | Chase the sunset through 45 gates. Bank through gold rings or risk the tighter cyan route for triple points. |
| [Canyon Glide 2.0](https://gamezplug.ai/games/canyon-glide-2) | Racing | A 60-second 3D race through living canyons: skim the river, thread rock arches and boost past five rivals. |
| [Lanyard Rush](https://gamezplug.ai/games/lanyard-rush) | Racing | Ride a 3D coaster through a conference park at golden hour: lean through the lane gates, scream the drops, boost the straights. |
| [Lanyard Rush 2.0](https://gamezplug.ai/games/lanyard-rush-2) | Racing | A 75-second 3D coaster ride from the front seat: launch, loop, lean through the lane gates and throw your hands up on the drops. |
| [Four Lanterns](https://gamezplug.ai/games/four-lanterns) | Card & board | Four in a row at a lantern festival, against five keepers who each think further ahead. |
| [Memory Tic-Tac-Toe](https://gamezplug.ai/games/memory-ttt) | Card & board | Tic-tac-toe from memory: marks turn into ?, so remember which are yours. 3 levels, 3 lives, smart AI. |
| [Tall Stalks](https://gamezplug.ai/games/tall-stalks) | Card & board | Flip cards to grow three climbing stalks, and harvest them before a low card snaps one. |

## Make a game in five minutes

You need [Node.js](https://nodejs.org) 22 or later. There is nothing else to install.
[Fork this repository](https://github.com/msg2ai/gamezplug/fork), then:

```bash
git clone https://github.com/YOUR-GITHUB-NAME/gamezplug
cd gamezplug
npm run new -- star-catcher --template arcade --category arcade --name "Star Catcher" --author "Your Name" --github YOUR-GITHUB-NAME
npm run dev
```

Open http://localhost:8787/play/star-catcher. Edit `game.js`, `game.json` and `cover.svg` in `games/star-catcher/`, and
reload the page to see your change.

When it plays well, run `npm run check -- games/star-catcher` and open a pull request. Publishing is free. Once it is
reviewed and merged, your game is on the website and in the plug-in within about fifteen minutes.
[CONTRIBUTING.md](https://github.com/msg2ai/gamezplug/blob/main/CONTRIBUTING.md) has the whole path.

## How a game works

A game is one pure function, `function game(ctx)`, that returns its size, its controls and three functions:
`start(rand)`, `step(state, input, rand)` (60 times a second) and `draw(state)` (a list of shapes). The runtime does
everything else: the frame loop, the keyboard and the touch pad, painting, and the components around the board
(score, best, level, lives, timer, progress, pause, restart, back to the directory). A game never touches the page,
the network, a timer or the clock, which is what lets it run safely inside a chat. [framework/README.md](https://github.com/msg2ai/gamezplug/blob/main/framework/README.md)
is the full contract.

Each game gets a kit of helpers, so you rarely start from nothing. Pick the template closest to your idea:

| Template | For |
| --- | --- |
| `arcade` | Catching and dodging, with every score and timer component |
| `platformer` | Running and jumping: bodies, tile maps and sprites |
| `grid`, `rules` | Tile puzzles, and pushing puzzles written as rules |
| `board` | A board game against an opponent that thinks ahead |
| `word` | A daily word puzzle with a streak |
| `story` | Interactive fiction |
| `3d`, `rover`, `three` | 3D: a lane runner, a follow camera, and WebGL with shadows and Blender models |
| `maze` | A tile map walked in first person: a night maze with lamps, shadows and something that hunts you |
| `chat` | A game the assistant plays with you |

## What is in this repository

```
games/<id>/          one folder per game: game.json (metadata), game.js (the game), cover.svg (artwork), README.md, and if the
                     game needs them data.txt (a word list, levels) and images/ (its pictures)
artwork/<id>/        optional sources: SVG pictures that `npm run art -- <id>` pre-renders into games/<id>/images/, and
                     3D models (.obj, from Blender) that `npm run models -- <id>` packs into games/<id>/data.txt
pages/<id>/          the sources of a page game (Canyon Glide 2.0, Lanyard Rush 2.0): a full Three.js program the framework runs in
                     the card, built into games/<id>/data.txt (maintainers; framework/README.md, "Page games")
templates/           starter games: arcade (catch things, every HUD component), grid (a tile puzzle), 3d (a lane runner),
                     rover (3D with groups, a follow camera and things to tap), walk (3D in first person: a stick, drag to look, two buttons),
                     maze (a night maze walked in first person),
                     platformer (bodies, a tile map, sprites), rules (a pushing puzzle as rules), story (interactive fiction)
                     board (three in a row against an opponent that thinks ahead), word (a daily word puzzle with a
                     word list, typed letters and a streak), three (real 3D by WebGL: a ball on a slab, with shadows)
                     and chat (a game the assistant plays with you)
community/themes/    community themes: <id>.json, or <id>/ with theme.json and its header and footer pictures (THEMES.md)
community/layouts/   community layouts, one folder each: layout.json, layout.js and layout.css (LAYOUTS.md)
framework/           the runtime, the kit, the standard themes and layouts, the card, the MCP server, the checks
  runtime.js           runs a game in a page: loop, input, painting and the HUD components
  kit.js               pure helpers every game gets as ctx.kit (collisions, grids, timers, shapes, 3D, WebGL scenes)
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
rooms/               the server for live races between friends
```

This repository is the single source of truth for the catalog: the website and the plug-in read it from `main`.

## Contributing

Games, [themes](https://github.com/msg2ai/gamezplug/blob/main/THEMES.md), [layouts](https://github.com/msg2ai/gamezplug/blob/main/LAYOUTS.md), fixes and
[plug-in listings](https://github.com/msg2ai/gamezplug/blob/main/docs/standalone-plugins.md) are welcome. Start with
[CONTRIBUTING.md](https://github.com/msg2ai/gamezplug/blob/main/CONTRIBUTING.md). Report a security problem privately:
[SECURITY.md](https://github.com/msg2ai/gamezplug/blob/main/SECURITY.md).

## License

MIT, see [LICENSE](https://github.com/msg2ai/gamezplug/blob/main/LICENSE). A game may name another open license in its `game.json`.

GamezPlug is an independent project by [msg2ai](https://www.msg2.ai), built on [BizPlug](https://www.bizplug.ai). It is not
affiliated with or endorsed by OpenAI or Anthropic.

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-msg2ai-gamezplug-35e835db/badge.svg)](https://www.tensorblock.co/mcp/servers/github-msg2ai-gamezplug-35e835db)
