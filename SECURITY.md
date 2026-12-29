# Security

## Reporting

Report a vulnerability privately through [GitHub's security advisories](https://github.com/msg2ai/bizplug-games/security/advisories/new),
not as an issue. We answer within a few working days.

## How games are kept safe

Games are code from contributors that runs inside other people's chats. Several layers keep that safe:

1. **The contract.** A game is a pure function: it gets its input (keys, and for a game that asks, where the
   pointer is on its own board) and its randomness from the runtime and returns shapes. The runtime, not the game,
   touches the page. The one thing a game can leave behind is its saved progress (`state.save`): the runtime keeps it
   only when it is numbers, `true`, `false` and `null` under short plain names, 2,000 characters at most. It may hold
   no text, because a host can show what a card keeps to its AI model, and the game gets back a copy, checked the
   same way.
   A game's pictures (`images/`) are data, not code: at most 24, PNG, JPEG or WebP, 256,000 bytes together.
   The checker reads each file's header to see that it is the picture its name says. They are packed into the card as
   `data:` addresses, so no network is opened for them, the game only ever names them, and the runtime paints them.
   A game's bot is part of game.js and runs under the same checks; it is given the state and returns key and pointer
   input, nothing more.
   A 3D scene (`kit.three`) is data as well: numbers, colours and the names of the game's own pictures. The runtime
   owns the WebGL context and its few fixed shaders. A game supplies no shader code, never sees the canvas or the
   context, and cannot read a pixel back. The checker looks at every view a game draws (finite numbers, geometries
   whose indexes stay inside their points, pictures that exist) and holds it to 20,000 triangles a frame. A model
   (an .obj file's text in `data.txt`) is read into those same numbers by the kit, never run.
2. **Static checks** (`framework/check.js`) refuse code that names the page, the network, timers, the clock,
   `eval`/`Function`, prototypes, constructors or escaped names, and artwork with scripts, styles or outside links.
3. **A played check.** Every game is played for a minute in an empty `node:vm` context with a time limit.
4. **Review.** A maintainer reads every game before it is merged. CODEOWNERS keeps the framework, the featured list
   and the workflows to maintainers.
5. **The page it runs in.** In ChatGPT and Claude the card runs in the host's sandboxed frame with no network
   (`connectDomains: []`). Where the server gave the card an address for its own error reports, or one to load
   a game from when the player opens it, the card may load images and scripts from that origin, the platform's own, and
   nothing else (framework/README.md, "Errors the card reports" and "Games loaded when they are opened"); a game cannot
   use it, since it cannot name the page. On the website each game runs in its own sandboxed frame (`sandbox="allow-scripts"`, no
   same origin) with a Content Security Policy that allows no network, no frames and no forms.
   **Live rooms are the one other address.** A page game that says `"rooms": true` may connect to the platform's room
   server and nothing else, where the platform names one (framework/README.md, "Live rooms"). That server (`rooms/`)
   passes on numbers, and a name of 14 letters, digits and simple marks; there is no chat. It holds messages to a length
   and a pace, keeps no log, and forgets a room a minute after the last player leaves. Players see each other's names, so
   a room is as private as its code.
6. **Page games are the exception, and are named.** A few games run as a page of their own instead of a pure function
   (framework/README.md, "Page games"). That code can use the browser, so layers 1 to 3 do not hold it: it is reviewed
   source in `pages/`, and `framework/card.js` names each such game with the SHA-256 of its built file. The checks refuse
   page code anywhere else, or a built file that is not the one named, and CODEOWNERS keeps that list to maintainers.
   It still runs only inside the frames of layer 5: no network but a live game's room server, no storage, nothing loaded
   from outside.
7. **No secrets here.** This repository holds no credentials. Workflows that run a pull request's code have a
   read-only token and no secrets; the preview workflow runs no pull request code at all.

Static checks are not a proof: they catch mistakes and make abuse obvious to a reviewer. The sandboxes are what
contain a game that gets through.
