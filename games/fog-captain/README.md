# Fog Captain

A word game for two: you keep the lighthouse, ChatGPT (or Claude) is the captain.

- Play: `npm run dev`, then http://localhost:8787/play/fog-captain (a deckhand steers) or
  http://localhost:8787/chat/fog-captain (the practice chat: you answer as the captain).
- Shows: `kit.chat`, a game that talks with the assistant ([framework/README.md](../../framework/README.md#games-that-talk-with-the-assistant)).
- The captain knows only the names. The message the card writes in the chat holds the signal, the number, the names
  still in the fog and how the last signal went. Which islands hold crews never goes into it.
- The code in the message holds eight whole numbers: the format, the chart's number, the chart (1 to 3), the opened
  islands as bits, the signals used, the hull, the points and the number signalled. The islands and what is on them
  come from the chart's number (`kit.days.rand`). It is not encryption: it keeps the answer out of sight, it does not
  make cheating impossible.
- A changed word list or chart changes what old codes mean: raise `FORMAT` in game.js with it.
- The deckhand (no chat, and the demo) links a signal to the islands that list it in `data.txt`, in any order, reefs
  included. A signal he does not know costs nothing. The demo's keeper uses that same list and wins about half its games.
- Five signals a chart. A crew is worth 100, 200, 300... within one signal; a spare signal 150, each plank left 50.
