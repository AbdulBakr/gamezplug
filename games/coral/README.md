# Coral

An open beach town in 3D: walk the sand, take any car, drive the seafront, the city and the old road, or follow a gentle
list of things to do on a beach day.

**Coral is by [Kyron-k7](https://github.com/Kyron-k7/Coral)**, under the MIT license
([pages/coral/src/LICENSE.txt](../../pages/coral/src/LICENSE.txt)). This is a smaller edition of it, made from the
original source in December 2026 to fit in a chat card. For the full game, play the original.

## What is different here

- **Physics.** The original can use the Rapier engine. A card may not run WebAssembly, so this edition always uses the
  game's own simpler bumping and knocking over.
- **Music.** The original streams eleven songs. A card has no network, so the radio plays three beats made in code
  (`src/js/dj.js`).
- **Cars.** The supercar and the GT are drawn with the wedge's body, and all wheels are drawn in code. The supercar model
  (CC BY 4.0) is not included.
- **Detail.** Models have fewer triangles, pictures are smaller, and surface relief is worked out from the pictures. There
  is no Ultra setting: Fast and High only.
- **Controls.** Buttons over the picture and a touch stick, so it plays on a phone.

## Building it

This is a **page game** ([framework/README.md](../../framework/README.md#page-games)), built from
[pages/coral](../../pages/coral/) into `data.txt`. `game.js` is the simple coast drive that plays where a browser has no
WebGL 2. Do not edit `data.txt` by hand. After a change in `pages/coral/src`:

```bash
cd pages/coral && npm ci && npm run build   # writes data.txt and prints its hash
```

then put the hash in `PAGE_GAMES` in `framework/card.js`, raise `version` in `game.json`, and run
`npm run check -- games/coral` and `npm test` from the root. The page is close to the 1,000,000 characters a page may be.

The small models, pictures and fonts in `pages/coral/src/assets` were made from a clone of the original by
`pages/coral/pack/pack.mjs` and `pack.py`. The build does not run them.

## Credits

- People: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT.
- Skies, surfaces and plants: [Poly Haven](https://polyhaven.com), CC0.
- [three.js](https://threejs.org), MIT (its notice is in the packed script).
- Fonts: Barlow, SIL Open Font License, and Yellowtail, Apache License 2.0. Their licenses are in
  `pages/coral/src/assets`.

`cover.svg` holds a frame of the game itself, without the buttons.
