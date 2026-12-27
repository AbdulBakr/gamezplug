// Fog Captain: a word game for two, the player and the assistant in the chat. The player sees which islands hold a
// crew; the captain sees only their names and hears one word and a number. In a chat the captain is the assistant:
// kit.chat.ask puts the signal in the chat, and its answer starts this game again from the code's numbers, one move
// further. Where there is no chat, and in the demo, a deckhand steers with the signals listed in data.txt.
// A chart is made from its number (kit.days.rand), so the code holds only that number and what has been opened.
function game(ctx) {
  var kit = ctx.kit, S = kit.shape, T = kit.tween, FX = kit.fx;
  var W = 360, H = 452, dark = ctx.mode === "dark";
  var CREW = 1, REEF = 2, OPEN = 5, HULL = 3, SEEDS = 1000000, FORMAT = 1;
  var CHARTS = [{ crews: 5, reefs: 2 }, { crews: 6, reefs: 3 }, { crews: 7, reefs: 3 }];
  var SEA_Y = 98, COL = 86, ROW = 65, X0 = 51, Y0 = 137;
  var C = dark
    ? { sky: ["#070b18", "#18283f"], sea: ["#12303f", "#08161f"], swell: "#5fa0ab26", land: "#2e4a47", shore: "#6b8f7c55", plate: "#dfe9df", name: "#0d1c22", dim: "#7f979b", ink: "#eaf1ea", lamp: "#ffc457", reef: "#ff6a55", box: "#0a1922", edge: "#33525c", tower: "#e9e4d6", band: "#c8452f", hull: "#d9d2c0", fog: "#b9ccd0", bubble: "#e9f0ea", bubbleInk: "#10212a", go: "#ffc457", goInk: "#1d1405" }
    : { sky: ["#8fb4c4", "#f0dcc0"], sea: ["#77aab2", "#4d858f"], swell: "#ffffff3a", land: "#4f7a5c", shore: "#f3e3bd99", plate: "#fffaf0", name: "#142a31", dim: "#38606a", ink: "#0f2830", lamp: "#ffb21f", reef: "#b8260f", box: "#fffaf0", edge: "#2f6470", tower: "#fffaf0", band: "#bb3a24", hull: "#4a3527", fog: "#ffffff", bubble: "#fffaf0", bubbleInk: "#142a31", go: "#12323c", goInk: "#fff4dc" };
  var LESS = { x: 214, y: 398, w: 34, h: 40 }, MORE = { x: 270, y: 398, w: 34, h: 40 }, SEND = { x: 308, y: 398, w: 42, h: 40 }, AGAIN = { x: 214, y: 398, w: 136, h: 40 };

  // data.txt: NAME: SIGNAL SIGNAL ...
  var LIST = [], KNOWS = {};
  kit.part(ctx.data, "islands").split("\n").forEach(function (l) {
    var m = /^([A-Z]{2,9}): ([A-Z ]+)$/.exec(l.trim());
    if (m) { LIST.push(m[1]); KNOWS[m[1]] = m[2].split(" "); }
  });

  function chart(seed, level) {
    var r = kit.days.rand(seed, level), c = CHARTS[level - 1];
    var names = kit.shuffle(r, LIST.slice()).slice(0, 16);
    var kinds = kit.shuffle(r, names.map(function (n, i) { return i < c.crews ? CREW : i < c.crews + c.reefs ? REEF : 0; }));
    return names.map(function (n, i) {
      // An uneven shore: nine points around the middle.
      var pts = [], turn = r() * 6;
      for (var k = 0; k < 9; k++) {
        var a = turn + (k / 9) * Math.PI * 2, d = 0.82 + r() * 0.3;
        pts.push([Math.cos(a) * 36 * d, Math.sin(a) * 17 * d]);
      }
      return { name: n, kind: kinds[i], open: false, pts: pts, x: X0 + (i % 4) * COL + (r() - 0.5) * 6, y: Y0 + Math.floor(i / 4) * ROW + (r() - 0.5) * 6 };
    });
  }
  function closed(s) { return s.isles.filter(function (i) { return !i.open; }); }
  function left(s) { return s.isles.filter(function (i) { return i.kind === CREW && !i.open; }).length; }

  function start(rand, saved, info) {
    var chat = (info && info.chat) || {};
    var s = { score: 0, over: false, won: false, level: 1, lives: HULL, seed: Math.floor(rand() * SEEDS), used: 0, count: 2, word: "", phase: "signal", t: 0, wait: 0, chat: chat.on === true, say: "", found: [], wrong: [], lit: 0, note: "", noteT: 0, ship: { x: 300, y: 84 }, route: [], sailed: 0 };
    var k = chat.keep;
    // Back from the chat: [format, seed, chart, opened islands as bits, signals used, hull, points, the number signalled].
    var back = k && k.length === 8 && k[0] === FORMAT && k[1] < SEEDS && k[2] >= 1 && k[2] <= CHARTS.length && k[3] < 65536 && k[4] >= 1 && k[4] <= OPEN && k[5] >= 1 && k[5] <= HULL && k[6] < 100000 && k[7] >= 1 && k[7] <= 5;
    if (back) { s.seed = k[1]; s.level = k[2]; s.used = k[4]; s.lives = k[5]; s.score = k[6]; s.count = k[7]; }
    s.isles = chart(s.seed, s.level);
    if (back) {
      s.isles.forEach(function (i, n) { i.open = Math.floor(k[3] / Math.pow(2, n)) % 2 === 1; });
      s.word = chat.answer.word.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 12);
      answered(s, chat.answer.picks, chat.answer.say);
    } else {
      s.say = s.chat ? "Lighthouse, I see nothing but names. One word, and how many islands." : "Deckhand here. The real captain sails in ChatGPT and Claude. Simple words for me.";
    }
    tell(s);
    return s;
  }
  function tell(s) {
    var n = left(s);
    s.progress = 1 - n / CHARTS[s.level - 1].crews;
    s.status = s.phase === "asked" ? "The captain answers in the chat below" : n + (n === 1 ? " crew" : " crews") + " left, " + (OPEN - s.used) + (OPEN - s.used === 1 ? " signal" : " signals");
  }
  function note(s, text) { s.note = text; s.noteT = 170; kit.sfx(s, "tick", { pitch: 0.7 }); }

  // ---- The signal ----
  function problem(s) {
    if (s.word.length < 2) return "Write one word first.";
    var hit = closed(s).filter(function (i) { return i.name.indexOf(s.word) >= 0 || s.word.indexOf(i.name) >= 0; })[0];
    return hit ? hit.name + " is on the chart. Use another word." : "";
  }
  function flash(s, rand) {
    var bad = problem(s);
    if (bad) return note(s, bad);
    s.lit = 90;
    kit.sfx(s, "power");
    if (!s.chat) {
      var picks = deckhand(s, rand);
      if (!picks.length) return note(s, "The deckhand does not know " + s.word + ".");
      s.used++;
      s.phase = "think";
      s.wait = 70;
      s.picks = picks;
      return;
    }
    s.used++;
    ask(s);
  }
  function ask(s) {
    var bits = 0;
    s.isles.forEach(function (i, n) { if (i.open) bits += Math.pow(2, n); });
    s.phase = "asked";
    s.wait = 0;
    s.say = "";
    kit.chat.ask(s, "signal", { word: s.word, count: s.count, open: closed(s).map(function (i) { return i.name; }), found: s.found, wrong: s.wrong }, [FORMAT, s.seed, s.level, bits, s.used, s.lives, s.score, s.count]);
  }
  function deckhand(s, rand) {
    var w = s.word, one = w.replace(/S$/, "");
    var fits = closed(s).filter(function (i) { return KNOWS[i.name].indexOf(w) >= 0 || KNOWS[i.name].indexOf(one) >= 0; });
    return kit.shuffle(rand, fits).slice(0, s.count).map(function (i) { return i.name; });
  }

  // ---- The answer: the ship lands island by island ----
  function answered(s, picks, say) {
    var names = s.isles.map(function (i) { return i.name; });
    s.route = [];
    picks.forEach(function (p) {
      var n = kit.chat.find(names, p);
      if (n >= 0 && !s.isles[n].open && s.route.indexOf(n) < 0 && s.route.length < s.count) s.route.push(n);
    });
    s.found = [];
    s.wrong = [];
    s.sailed = 0;
    s.say = say;
    if (!s.route.length) {
      // Nothing on the chart by that name: the signal is not lost.
      s.used--;
      s.phase = "signal";
      return note(s, "The captain found no such island. Signal again.");
    }
    s.phase = "sail";
    s.wait = 50;
  }
  function sail(s) {
    if (s.wait > 0) { s.wait--; if (s.wait === 0) leg(s); return; }
    T.step(s);
    s.ship.x = T.at(s, "x");
    s.ship.y = T.at(s, "y");
    if (T.done(s, "x")) land(s);
  }
  function leg(s) {
    var i = s.isles[s.route[s.sailed]];
    T.to(s, "x", s.ship.x, i.x + 25, 0.9, "inOut");
    T.to(s, "y", s.ship.y, i.y - 9, 0.9, "inOut");
  }
  function land(s) {
    var i = s.isles[s.route[s.sailed]];
    i.open = true;
    s.sailed++;
    T.clear(s, "x");
    T.clear(s, "y");
    if (i.kind === CREW) {
      var pts = 100 * s.sailed;
      s.score += pts;
      s.found.push(i.name);
      FX.pop(s, i.x, i.y - 20, "+" + pts, { colour: C.lamp, size: 16 });
      FX.burst(s, i.x, i.y - 8, { colour: C.lamp, count: 16 });
      kit.sfx(s, "coin", { pitch: 0.9 + s.sailed * 0.12 });
      if (!left(s)) return finish(s);
      if (s.sailed < s.route.length) { s.wait = 26; return; }
    } else {
      s.wrong.push(i.name);
      if (i.kind === REEF) {
        s.lives--;
        FX.shake(s, 6, 0.4);
        FX.burst(s, i.x, i.y, { colour: C.reef, count: 18 });
        kit.sfx(s, "boom");
      } else kit.sfx(s, "hit", { pitch: 0.7 });
    }
    home(s);
  }
  function home(s) {
    if (s.lives <= 0 || s.used >= OPEN) {
      s.phase = "lost";
      s.wait = 110;
      note(s, s.lives <= 0 ? "The hull is broken." : "The lamp is out of oil.");
      return;
    }
    s.phase = "signal";
    s.word = "";
    s.count = Math.min(2, left(s));
  }
  function finish(s) {
    var spare = OPEN - s.used;
    s.score += spare * 150 + s.lives * 50;
    s.phase = "clear";
    s.wait = 130;
    note(s, "All crews home. " + (spare ? "+" + spare * 150 + " for spare signals." : "Just in time."));
    kit.sfx(s, "win");
  }

  function step(s, input, rand) {
    s.t++;
    FX.step(s);
    if (s.lit > 0) s.lit--;
    if (s.noteT > 0) s.noteT--;
    var p = input.pointer, tap = function (b) { return p.hit && kit.pointer.inside(p, b); };
    if (s.phase === "signal") {
      if (input.typed && s.word.length < 12) { s.word += input.typed; kit.sfx(s, "blip", { pitch: 0.8 + s.word.length * 0.05 }); }
      if (input.hit.back) s.word = s.word.slice(0, -1);
      if (input.hit.up || tap(MORE)) s.count = Math.min(5, left(s), s.count + 1);
      if (input.hit.down || tap(LESS)) s.count = Math.max(1, s.count - 1);
      if (input.hit.a || tap(SEND)) flash(s, rand);
    } else if (s.phase === "think") {
      if (--s.wait <= 0) answered(s, s.picks, s.picks.length < s.count ? s.word + "? I only know " + s.picks.length + (s.picks.length === 1 ? " island" : " islands") + " for that." : s.word + ". Aye, I know that one.");
    } else if (s.phase === "asked") {
      s.wait++;
      // The question can be lost (a message stopped, a chat that was busy): after a while it can be sent again.
      if (s.wait > 900 && (input.hit.a || tap(AGAIN))) ask(s);
    } else if (s.phase === "sail") sail(s);
    else if (--s.wait <= 0) {
      if (s.phase === "lost") s.over = true;
      else if (s.level >= CHARTS.length) { s.over = true; s.won = true; }
      else {
        s.level++;
        s.used = 0;
        s.word = "";
        s.count = 2;
        s.found = [];
        s.wrong = [];
        s.isles = chart(s.seed, s.level);
        s.ship = { x: 300, y: 84 };
        s.phase = "signal";
        s.say = "New waters, darker fog. Chart " + s.level + " of " + CHARTS.length + ".";
      }
    }
    tell(s);
    return s;
  }

  // ---- Drawing ----
  function lines(text, wide, most) {
    var out = [""];
    String(text).split(/\s+/).forEach(function (w) {
      var l = out[out.length - 1];
      if (!l) out[out.length - 1] = w.slice(0, wide);
      else if ((l + " " + w).length <= wide) out[out.length - 1] = l + " " + w;
      else out.push(w.slice(0, wide));
    });
    if (out.length > most) { out = out.slice(0, most); out[most - 1] = out[most - 1].slice(0, wide - 1) + "\u2026"; }
    return out;
  }
  function alpha(c, a) { var h = Math.round(kit.clamp(a, 0, 1) * 255).toString(16); return c + (h.length < 2 ? "0" + h : h); }
  function ship(o, x, y, t) {
    var b = Math.sin(t / 34) * 1.4;
    y += b;
    o.push(["poly", C.hull, x - 17, y - 2, x + 18, y - 4, x + 12, y + 6, x - 13, y + 6]);
    o.push(["rect", x - 9, y - 11, 13, 9, C.tower, 1], ["rect", x + 6, y - 14, 5, 11, C.band, 1]);
    o.push(["rect", x - 7, y - 9, 3, 3, C.lamp], ["rect", x - 2, y - 9, 3, 3, C.lamp]);
    o.push(["glow", x - 4, y - 7, 15, C.lamp, 0.45]);
  }
  function isle(o, s, i, n) {
    var pts = ["poly", C.shore], in_ = ["poly", C.land];
    i.pts.forEach(function (q) { pts.push(i.x + q[0] * 1.13, i.y + q[1] * 1.2 + 1); in_.push(i.x + q[0], i.y + q[1]); });
    o.push(pts, in_);
    var next = s.phase === "sail" && s.route[s.sailed] === n;
    if (i.kind === CREW) {
      var on = 0.75 + Math.sin(s.t / 23 + n * 2) * 0.12;
      if (!i.open) o.push(["glow", i.x - 16, i.y - 14, 24, C.lamp, on]);
      // A hut with a lit window; once the crew is home it is dark and flies a flag.
      o.push(["rect", i.x - 23, i.y - 18, 14, 11, i.open ? C.edge : C.tower, 1], ["poly", C.band, i.x - 26, i.y - 17, i.x - 16, i.y - 25, i.x - 6, i.y - 17]);
      o.push(["rect", i.x - 18, i.y - 15, 5, 5, i.open ? C.land : C.lamp]);
      if (i.open) o.push(["line", i.x + 14, i.y - 8, i.x + 14, i.y - 25, C.tower, 1.5], ["poly", C.lamp, i.x + 14, i.y - 25, i.x + 26, i.y - 21, i.x + 14, i.y - 17]);
    } else if (i.kind === REEF) {
      [-27, -18, -9, 12, 21].forEach(function (d, k) { var h = 9 + ((n + k * 3) % 4) * 2; o.push(["poly", C.reef, i.x + d - 5, i.y - 6, i.x + d, i.y - 7 - h, i.x + d + 5, i.y - 6]); });
    }
    var size = i.name.length > 8 ? 10 : i.name.length > 6 ? 11 : 12, wide = i.name.length * size * 0.72 + 10;
    if (i.open) {
      o.push(["text", i.x, i.y + 3, i.name, "#f3f8f2", size]);
      if (i.kind !== CREW) o.push(["line", i.x - wide / 2 + 4, i.y + 3, i.x + wide / 2 - 4, i.y + 3, "#f3f8f2", 1.5]);
    } else {
      o.push(["rect", i.x - wide / 2, i.y - 5, wide, 17, next ? C.lamp : C.plate, 2]);
      o.push(["text", i.x, i.y + 4, i.name, next ? "#1d1405" : C.name, size]);
    }
  }
  function button(o, b, label, on) {
    o.push(["rect", b.x, b.y, b.w, b.h, on ? C.go : C.edge, 4], ["text", b.x + b.w / 2, b.y + b.h / 2 + 1, label, on ? C.goInk : dark ? C.ink : "#ffffff", label.length > 1 ? 13 : 20]);
  }

  function draw(s) {
    var o = [["grad", 0, 0, W, SEA_Y, C.sky[0], C.sky[1]]], x, i;
    if (dark) o = o.concat(kit.scene.stars(W, SEA_Y - 20, 34, s.t, "#ffffff", 5));
    o.push(["grad", 0, SEA_Y, W, H - SEA_Y, C.sea[0], C.sea[1]]);
    for (i = 0; i < 17; i++) {
      x = ((i * 97 + s.t * (0.08 + (i % 3) * 0.03)) % (W + 80)) - 60;
      o.push(["line", x, SEA_Y + 8 + i * 17, x + 24 + (i % 4) * 9, SEA_Y + 8 + i * 17, C.swell, 1.5]);
    }
    // The beam: slow sweeps while the keeper thinks, quick flashes when a signal goes out.
    var lit = s.lit > 0 ? (Math.floor(s.lit / 9) % 2 ? 1 : 0.15) : 0.5, sway = Math.sin(s.t / 150) * 26;
    o.push(["poly", alpha(C.lamp, lit * (dark ? 0.2 : 0.3)), 33, 32, W, 40 + sway, W, 118 + sway]);
    o.push(["glow", 33, 32, 34, C.lamp, 0.35 + lit * 0.55]);
    s.isles.forEach(function (it, n) { isle(o, s, it, n); });
    // Fog drifts between the lines of islands and never over a name.
    for (i = 0; i < 6; i++) {
      x = ((i * 151 + s.t * 0.13) % (W + 160)) - 80;
      o.push(["glow", x, SEA_Y + 6 + (i % 5) * ROW, 58, C.fog, dark ? 0.1 : 0.2]);
    }
    // The lighthouse on its rock.
    o.push(["poly", C.land, 0, 104, 6, 92, 24, 85, 46, 87, 62, 98, 70, 106, 40, 111, 0, 111]);
    o.push(["poly", C.tower, 23, 90, 27, 40, 39, 40, 43, 90], ["poly", C.band, 24.4, 73, 25.8, 56, 40.2, 56, 41.6, 73]);
    o.push(["rect", 24, 36, 18, 4, C.band], ["rect", 28, 27, 10, 9, C.lamp], ["poly", C.band, 25, 27, 33, 19, 41, 27]);
    // What the captain calls back.
    if (s.say) {
      var l = lines(s.say, 36, 3), h = 12 + l.length * 14;
      o.push(["rect", 74, 9, 276, h, C.bubble, 5], ["poly", C.bubble, 292, 8 + h, 306, 8 + h, 303, 16 + h]);
      l.forEach(function (t, k) { o.push(["text", 84, 22 + k * 14, t, C.bubbleInk, 12, "left"]); });
    } else if (s.phase === "asked" || s.phase === "think") {
      o.push(["rect", 258, 26, 60, 26, C.bubble, 5], ["poly", C.bubble, 292, 51, 306, 51, 303, 60]);
      for (i = 0; i < 3; i++) o.push(["circle", 274 + i * 14, 39 - Math.max(0, Math.sin(s.t / 9 - i)) * 4, 3, C.bubbleInk]);
    }
    ship(o, s.ship.x, s.ship.y, s.t);
    // The keeper's desk: lamps for the signals left, the word, the number.
    o.push(["rect", 0, 366, W, H - 366, dark ? "#07131b" : "#dcebe8"]);
    for (i = 0; i < OPEN; i++) o.push(["circle", 16 + i * 14, 382, 4.5, i < OPEN - s.used ? C.lamp : C.edge]);
    var hint = s.noteT > 0 ? s.note : s.phase === "asked" ? (s.wait > 900 ? "No answer yet?" : "Signal sent. Watch the chat.") : s.phase === "sail" ? "The captain sails." : s.phase === "think" ? "The deckhand scratches his head." : "One word for the crews you mean";
    o.push(["text", W - 10, 383, hint, s.noteT > 0 ? "fg" : C.dim, 12, "right"]);
    o.push(["rect", 10, 398, 196, 40, C.edge, 4], ["rect", 11.5, 399.5, 193, 37, C.box, 3]);
    var caret = s.phase === "signal" && s.t % 60 < 34 ? "_" : "";
    o.push(["text", 20, 419, s.word + caret, C.ink, s.word.length > 10 ? 18 : 21, "left"]);
    if (s.phase === "signal") {
      button(o, LESS, "-", false);
      button(o, MORE, "+", false);
      o.push(["text", 259, 419, String(s.count), C.ink, 20]);
      button(o, SEND, "Go", s.word.length > 1);
    } else if (s.phase === "asked" && s.wait > 900) button(o, AGAIN, "Send again", true);
    else o.push(["text", 222, 419, "for " + s.count, C.ink, 18, "left"]);
    return FX.draw(s, o);
  }

  // The demo's keeper: the signal that reaches most crews and no reef, among those the deckhand knows.
  function plan(s) {
    var best = null, open = closed(s), names = open.map(function (i) { return i.name; });
    open.forEach(function (i) {
      if (i.kind !== CREW) return;
      KNOWS[i.name].forEach(function (w) {
        if (names.some(function (n) { return n.indexOf(w) >= 0 || w.indexOf(n) >= 0; })) return;
        var fits = open.filter(function (j) { return KNOWS[j.name].indexOf(w) >= 0; }), good = fits.filter(function (j) { return j.kind === CREW; }).length;
        var worth = good === fits.length ? good : -1;
        if (!best || worth > best.worth) best = { word: w, count: Math.min(5, good), worth: worth };
      });
    });
    return best;
  }
  function bot(s) {
    if (s.phase !== "signal") return {};
    s.botBeat = (s.botBeat || 0) + 1;
    if (s.botBeat % 14) return {};
    var p = plan(s);
    if (!p) return {};
    if (p.word.indexOf(s.word) !== 0) return { back: true };
    if (s.word.length < p.word.length) return { typed: p.word.charAt(s.word.length) };
    if (s.count !== p.count) return s.count < p.count ? { up: true } : { down: true };
    return { a: true };
  }

  return {
    width: W, height: H, controls: ["down", "up", "a"], action: "Signal", pointer: true, letters: true,
    help: "Lit windows are crews, red teeth are reefs. Send the captain one word, and how many islands it points to.",
    start: start, step: step, draw: draw, bot: bot,
  };
}
