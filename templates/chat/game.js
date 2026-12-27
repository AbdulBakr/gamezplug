// Read My Mind: the template for games that talk with the assistant (npm run new -- my-game --template chat).
//
// You keep a number from 1 to 50 in mind, and ChatGPT or Claude has five guesses. It shows the whole round trip:
//   - kit.chat.ask(s, name, values, keep) asks. The words are in game.json (chat.asks); values fill their {places};
//   - the assistant answers with the plug-in's answer_game tool (what it may answer: game.json chat.answer);
//   - the answer opens the game again: start gets info.chat.keep (the numbers you kept) and info.chat.answer;
//   - where there is no chat (the website, a demo, the checks) info.chat.on is false, and the game answers itself.
// Try both sides with `npm run dev` and http://localhost:8787/chat/<id>.
function game(ctx) {
  var kit = ctx.kit, W = 320, H = 300, TOP = 50, TRIES = 5;
  var LESS = { x: 30, y: 150, w: 60, h: 50 }, MORE = { x: 230, y: 150, w: 60, h: 50 }, GO = { x: 85, y: 226, w: 150, h: 46 };

  function start(rand, saved, info) {
    var chat = (info && info.chat) || {}, k = chat.keep;
    var s = { score: 0, over: false, won: false, chat: chat.on === true, phase: "choose", secret: 25, low: 1, high: TOP, used: 0, guess: 0, say: "", wait: 0 };
    // Back from the chat. Look at what comes in before using it: a code can be from an older version of your game.
    if (k && k.length === 4 && k[0] >= 1 && k[0] <= TOP && k[1] >= 1 && k[2] <= TOP && k[1] <= k[0] && k[0] <= k[2] && k[3] < TRIES) {
      s.secret = k[0];
      s.low = k[1];
      s.high = k[2];
      s.used = k[3];
      hear(s, chat.answer.number, chat.answer.say);
    }
    return s;
  }
  function ask(s) {
    s.phase = "asked";
    // The question says only what the assistant may know. The secret travels in the code, which it cannot read at a glance.
    if (s.chat) kit.chat.ask(s, "guess", { low: s.low, high: s.high, left: TRIES - s.used }, [s.secret, s.low, s.high, s.used]);
    else s.wait = 50;
  }
  function hear(s, number, say) {
    s.guess = Math.round(kit.clamp(Number(number) || s.low, s.low, s.high));
    s.say = say;
    s.used++;
    s.phase = "heard";
    kit.sfx(s, s.guess === s.secret ? "lose" : "blip");
  }
  function step(s, input, rand) {
    kit.fx.step(s);
    var p = input.pointer, tap = function (b) { return p.hit && kit.pointer.inside(p, b); }, go = input.hit.a || tap(GO);
    if (s.phase === "choose") {
      if (input.hit.left || tap(LESS)) s.secret = Math.max(1, s.secret - 1);
      if (input.hit.right || tap(MORE)) s.secret = Math.min(TOP, s.secret + 1);
      if (input.hit.down) s.secret = Math.max(1, s.secret - 10);
      if (input.hit.up) s.secret = Math.min(TOP, s.secret + 10);
      if (go) ask(s);
    } else if (s.phase === "asked") {
      // No chat here: a guesser that takes any number that is still possible.
      if (!s.chat && --s.wait <= 0) hear(s, kit.int(rand, s.low, s.high), "");
    } else if (go) {
      if (s.guess === s.secret || s.used >= TRIES) {
        s.won = s.guess !== s.secret;
        s.score = s.won ? 100 : (s.used - 1) * 10;
        s.over = true;
      } else {
        if (s.guess < s.secret) s.low = s.guess + 1;
        else s.high = s.guess - 1;
        ask(s);
      }
    }
    s.progress = s.used / TRIES;
    s.status = s.phase === "asked" && s.chat ? "The answer comes in the chat below" : s.used + " of " + TRIES + " guesses used";
    return s;
  }
  function draw(s) {
    var o = [["rect", 0, 0, W, H, "bg"]], done = s.phase === "heard" && (s.guess === s.secret || s.used >= TRIES);
    // The numbers that are still possible, as a line.
    o.push(["rect", 20, 122, 280, 8, "card2", 4], ["rect", 20 + ((s.low - 1) / TOP) * 280, 122, ((s.high - s.low + 1) / TOP) * 280, 8, "a2", 4]);
    o.push(["circle", 20 + ((s.secret - 0.5) / TOP) * 280, 126, 7, "a1"]);
    var head = s.phase === "choose" ? "Keep a number in mind" : s.phase === "asked" ? "Reading your mind..." : s.guess === s.secret ? s.guess + "! It read your mind" : "It says " + s.guess;
    o.push(["text", W / 2, 40, head, "fg", 20]);
    if (s.say) o.push(["text", W / 2, 72, s.say.slice(0, 44), "muted", 12], ["text", W / 2, 90, s.say.slice(44, 88), "muted", 12]);
    o.push(["text", W / 2, 176, String(s.secret), "a1", 44]);
    if (s.phase === "choose") {
      [[LESS, "-"], [MORE, "+"]].forEach(function (b) { o.push(["rect", b[0].x, b[0].y, b[0].w, b[0].h, "card2", 8], ["text", b[0].x + 30, b[0].y + 26, b[1], "fg", 26]); });
    }
    if (s.phase !== "asked") o.push(["rect", GO.x, GO.y, GO.w, GO.h, "a1", 8], ["text", W / 2, GO.y + 24, s.phase === "choose" ? "Guess!" : done ? "See the score" : s.guess < s.secret ? "Say: higher" : "Say: lower", "ink", 17]);
    return kit.fx.draw(s, o);
  }

  return {
    width: W, height: H, controls: ["left", "right", "a"], action: "Go", pointer: true,
    help: "Choose a number with left and right, then Go. If it is not found in five guesses, you win.",
    start: start, step: step, draw: draw,
  };
}
