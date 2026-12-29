# Live rooms

The server behind games that people play together ([Live rooms](../framework/README.md#live-rooms)): a Cloudflare Worker
with one Durable Object for each room. A room holds two to six players and has a five letter code. It keeps the clock, the
seats, the host's choices and the results, and passes the players' positions on. It knows no game's rules.

It has no accounts, no chat, no database and no log. A room is forgotten a minute after the last player leaves, and after
three hours at the latest.

## On your computer

```bash
cd rooms && npm ci && npm run dev     # ws://localhost:8788
npm run dev                           # in another terminal, from the root: http://localhost:8787/play/campus-gp?view=play
```

Open the game in two windows, choose "Race friends" in both, and join one from the other. `npm test` from the root checks
the rules in `src/room.js` with made-up players.

## Online

Connect the repository, so that no key has to be copied anywhere:

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/) open **Workers & Pages**, choose **Create application** and
   then to import a repository from GitHub, and pick this one.
2. Name the Worker `gamezplug-rooms`, the same as `name` in `wrangler.jsonc`. Under the build settings leave the build
   command empty, keep the deploy command `npx wrangler deploy`, and set the root directory (path) to `rooms`.
3. Deploy. The address is `gamezplug-rooms.<your subdomain>.workers.dev`; `https://<address>/health` answers `{"ok":true}`.
4. Give `wss://<address>` to the server that makes the cards, as its option `rooms`. On gamezplug.ai that is the
   environment variable `GAMES_ROOMS_URL`.

Every later merge to `main` that changes the Worker deploys it again. To switch live rooms off, take the address away: the
button disappears and the games stay whole. `GAMES` in `wrangler.jsonc` lists the games that may open rooms.

## What it costs

It is made to fit the free plan (100,000 requests a day for Durable Objects, with twenty incoming messages counted as one).
Each car sends ten messages a second, so a two minute race of four people counts as about 240 requests: some 400 such races
a day. Above a day's share new connections fail and the games say that the rooms can't be reached; nothing is charged.
Racing alone is not affected.
