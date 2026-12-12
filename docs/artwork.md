# Artwork

Every game has a cover: `games/<id>/cover.svg`, 16:9 (use `viewBox="0 0 640 360"`), at most 120 KB.

- **The game's own world.** Show the board, the characters or the place, not the game's name: the website and the
  card put the name next to it.
- **Readable small.** Covers are shown from 150 px wide. One clear subject, strong shapes.
- **Allowed:** shapes, paths, text, linear and radial gradients, clip paths, masks, patterns and simple filters.
- **Not allowed:** scripts, event handlers, `<style>`, `<image>`, `<foreignObject>`, links outside the file, fonts
  loaded from elsewhere. `npm run check` says exactly what to change.
- **Your own work** or openly licensed art (credit it in the game's README.md).

Write `art.alt` in `game.json`: one sentence that describes the cover for people who cannot see it.
