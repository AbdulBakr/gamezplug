# Campus Grand Prix

A 3D race with electric formula cars on a street circuit through the UNC Charlotte campus: five rivals, one to three
laps, a battery to charge and spend, day, evening, night and rain, and three cameras.

- **Challenges.** A best lap becomes a code of about 160 characters (`dare.js`) that a friend can paste into the game or
  give to the chat, and race as a ghost ([Challenges](../../framework/README.md#challenges)). It holds the lap, the car
  number and the livery, and nothing about the player.
- **Race friends.** Two to six people race live in a room with a five letter code
  ([Live rooms](../../framework/README.md#live-rooms)): one start for all, computer cars in the empty places, one list of
  results. Cars pass through each other, since no two screens can agree on a touch. A player gives a name and nothing
  else, and there is no chat (`live.js`, `lobby.js`). The button shows only where a room server is connected.
- **Competition weekend.** Acceleration, autocross, endurance and efficiency, with Formula SAE's points and the shape of
  its scoring (`weekend.js`). The distances, the reference times and the other teams' points are the game's own.
- **Setup.** Wings, gearing, battery and regen braking (`drive.js`), each with a cost, so the best car differs by event.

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
