# Campus Grand Prix

A 3D race with electric formula cars on a street circuit through the UNC Charlotte campus: five rivals, one to three
laps, a time trial with a ghost, a battery to charge and spend, three times of day and three cameras.

It is an unofficial fan game made with the 49ers Racing EV student team in mind. It is not made or endorsed by the
university or the team. It names places and the team in plain text and uses no logos. The campus is shortened for
racing and its buildings are placed by eye; the car is our own design.

This is a **page game** ([framework/README.md](../../framework/README.md#page-games)): the race is a Three.js program,
built from [pages/campus-gp](../../pages/campus-gp/) into `data.txt`. `game.js` is the simple street race that plays
where a browser has no WebGL 2.

Do not edit `data.txt` by hand. After a change in `pages/campus-gp/src`:

```bash
cd pages/campus-gp && npm ci && npm run build   # writes data.txt and prints its hash
```

then put the hash in `PAGE_GAMES` in `framework/card.js`, raise `version` in `game.json`, and run
`npm run check -- games/campus-gp` and `npm test` from the root.

three.js is MIT (its notice is in the packed script). The fonts are Big Shoulders Display and Barlow Semi Condensed,
under the SIL Open Font License: `pages/campus-gp/src/fonts/OFL.txt`. Every model, sound and picture is made in code.

`cover.svg` holds a frame of the game itself, without the score and buttons.
