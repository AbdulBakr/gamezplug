// Property Ladder: slide homes, merge two of a kind up the ladder, and sell to buyers who ask for one.
// The game ends when nothing can move or be sold; your score is your net worth. Prototype in the BizPlug game format.
function game(ctx) {
  var W = 240;
  var H = 336;
  var N = 4; // the board is 4 tiles by 4
  var TS = 52; // one tile
  var BX = 6; // where the board starts
  var BY = 88;
  var SLIDE = 7; // frames a slide takes
  var light = ctx && ctx.mode === "light";
  var RED = "#e5484d";
  var GOLD = "#f5b72b";
  var GREEN = light ? "#18794e" : "#4cc38a";
  // The ladder, from the bottom rung: name, value in $k, tile colour.
  var HOMES = [
    ["Tent", 5, "#f4e7cf"],
    ["Cabin", 15, "#ecd9bf"],
    ["Tiny home", 40, "#d3ecd5"],
    ["Cottage", 100, "#f8e2b4"],
    ["Bungalow", 220, "#cfe3f6"],
    ["Townhouse", 450, "#f7d6ca"],
    ["Family home", 900, "#ddd6f3"],
    ["Villa", 2000, "#fbe7a4"],
    ["Mansion", 5000, "#f3cbdb"],
    ["Castle", 12000, "#cdd8e5"],
    ["Skyscraper", 30000, "#bfe5ee"],
    ["Moon base", 100000, "#1f2850"]
  ];
  var TOP = HOMES.length;
  // Who comes asking, by the home they want.
  var WHO = [
    ["Student", "Backpacker", "Artist"],
    ["Young couple", "Nurse", "Teacher"],
    ["Family of five", "Chef", "Two doctors"],
    ["Movie star", "Tech founder", "Pop star"],
    ["Royal family", "Billionaire"]
  ];
  // Lake and park (+50% when sold from one): frame colours, then fill and accent (light, dark).
  var FRAME = ["#2f7fbf", "#3d8b45"];
  var LOT = [[["#c4e4f7", "#2f7fbf"], ["#d3ecc6", "#3d8b45"]], [["#16405f", "#7fc0ee"], ["#1d4428", "#86cf8c"]]];
  // The market: name and price factor, the cycle, colours (light, dark).
  var MK = [["Cold", 0.75], ["Steady", 1], ["Hot", 1.5], ["Boom", 2]];
  var SEQ = [1, 2, 3, 2, 1, 0];
  var GAP = [10, 10, 6, 4]; // moves before the next buyer, by market: buyers return sooner when it is hot
  var MKC = [["#2563a8", "#5b6878", "#c2570c", "#c8323a"], ["#5aa9f0", "#9aa7b6", "#f59e4b", "#ff6b6f"]][light ? 0 : 1];
  var SKIN = ["#f3cfb0", "#e0ac83", "#c68a5e", "#8d5a3a", "#5e3a24"];
  var HAIR = ["#2b1d14", "#5a3a22", "#d9a74a", "#a33b20", "#e8e2d8", "#1a1a1a"];
  var SHIRT = ["#e76f51", "#2a9d8f", "#457b9d", "#f4a261", "#8d6cc4", "#d6457a"];
  var SHADE = [];
  for (var q = 0; q < TOP; q++) SHADE.push(mix(HOMES[q][2], "#000000", 0.2));

  function hx(c) {
    return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)];
  }
  function mix(a, b, t) {
    var x = hx(a), y = hx(b), o = "#";
    for (var i = 0; i < 3; i++) {
      var v = Math.round(x[i] + (y[i] - x[i]) * t).toString(16);
      o += v.length < 2 ? "0" + v : v;
    }
    return o;
  }
  function pick(a, rand) {
    return a[Math.floor(rand() * a.length)];
  }
  function trim(x) {
    return x.indexOf(".") < 0 ? x : x.replace(/\.?0+$/, "");
  }
  function money(k) {
    k = Math.round(k);
    if (k >= 1000000) return "$" + trim((k / 1000000).toFixed(2)) + "B";
    if (k >= 1000) return "$" + trim((k / 1000).toFixed(k >= 100000 ? 0 : k >= 10000 ? 1 : 2)) + "M";
    return "$" + k + "k";
  }
  function cellX(c) {
    return BX + 4 + c * (TS + 4);
  }
  function cellY(r) {
    return BY + 4 + r * (TS + 4);
  }

  // ---- The homes, drawn in a 52 by 52 box at (x, y), scaled by s ----
  function R(o, x, y, s, u, v, w, h, c, rad) {
    o.push(["rect", x + u * s, y + v * s, w * s, h * s, c, (rad || 0) * s]);
  }
  function C(o, x, y, s, u, v, r, c) {
    o.push(["circle", x + u * s, y + v * s, r * s, c]);
  }
  function L(o, x, y, s, u1, v1, u2, v2, c, w) {
    o.push(["line", x + u1 * s, y + v1 * s, x + u2 * s, y + v2 * s, c, Math.max(0.5, w * s)]);
  }
  function P(o, x, y, s, c, pts) {
    var a = ["poly", c];
    for (var i = 0; i < pts.length; i += 2) a.push(x + pts[i] * s, y + pts[i + 1] * s);
    o.push(a);
  }
  var ART = [
    function (o, x, y, s) {
      L(o, x, y, s, 26, 13, 23, 8, "#7a5a3a", 1.2);
      L(o, x, y, s, 26, 13, 30, 8, "#7a5a3a", 1.2);
      P(o, x, y, s, "#f08a3e", [8, 40, 44, 40, 26, 13]);
      P(o, x, y, s, "#d86f27", [26, 13, 44, 40, 34, 40]);
      P(o, x, y, s, "#6b3410", [21, 40, 31, 40, 26, 25]);
    },
    function (o, x, y, s) {
      R(o, x, y, s, 33, 14, 4, 9, "#7a4a2a");
      R(o, x, y, s, 11, 26, 30, 14, "#a86b3c");
      for (var v = 29.5; v < 40; v += 3.5) L(o, x, y, s, 11, v, 41, v, "#8a5530", 1);
      P(o, x, y, s, "#6b4226", [7, 28, 45, 28, 26, 13]);
      R(o, x, y, s, 22, 31, 8, 9, "#5a3418", 1);
      R(o, x, y, s, 32, 30, 6, 5, "#ffe9a8", 1);
      R(o, x, y, s, 14, 30, 6, 5, "#ffe9a8", 1);
    },
    function (o, x, y, s) {
      R(o, x, y, s, 8, 33, 36, 3, "#555b66", 1);
      R(o, x, y, s, 12, 20, 28, 13, "#3aa59a", 2);
      P(o, x, y, s, "#2d6b8f", [10, 21, 42, 21, 38, 14, 14, 14]);
      R(o, x, y, s, 16, 24, 9, 6, "#dff4ff", 1);
      R(o, x, y, s, 30, 23, 6, 10, "#f2c14e", 1);
      C(o, x, y, s, 17, 37, 3.4, "#2b2f36");
      C(o, x, y, s, 35, 37, 3.4, "#2b2f36");
      C(o, x, y, s, 17, 37, 1.3, "#aab3bd");
      C(o, x, y, s, 35, 37, 1.3, "#aab3bd");
    },
    function (o, x, y, s) {
      R(o, x, y, s, 33, 12, 4, 8, "#9a4b37");
      R(o, x, y, s, 12, 25, 28, 15, "#fbf6ea");
      P(o, x, y, s, "#d8a23f", [7, 28, 45, 28, 40, 15, 12, 15]);
      L(o, x, y, s, 10, 24, 42, 24, "#c08a2c", 1);
      C(o, x, y, s, 18, 32, 4, "#ffffff");
      C(o, x, y, s, 18, 32, 3, "#8fcbee");
      R(o, x, y, s, 24, 30, 7, 10, "#c8553d", 3.5);
      C(o, x, y, s, 35, 38, 1.8, "#ff7aa2");
      C(o, x, y, s, 38.5, 38.5, 1.8, "#ffd166");
      C(o, x, y, s, 14, 38.5, 1.8, "#ff7aa2");
    },
    function (o, x, y, s) {
      R(o, x, y, s, 7, 28, 38, 12, "#e9e1cf");
      P(o, x, y, s, "#4d6a8a", [4, 29, 48, 29, 40, 18, 12, 18]);
      R(o, x, y, s, 17, 30, 18, 10, "#d6ccb4");
      L(o, x, y, s, 17.5, 30, 17.5, 40, "#8a7a60", 1.2);
      L(o, x, y, s, 34.5, 30, 34.5, 40, "#8a7a60", 1.2);
      R(o, x, y, s, 23, 31, 6, 9, "#7a4a2a", 1);
      R(o, x, y, s, 9, 31, 6, 5, "#9ed0f0", 1);
      R(o, x, y, s, 37, 31, 6, 5, "#9ed0f0", 1);
    },
    function (o, x, y, s) {
      R(o, x, y, s, 8, 23, 12, 17, "#e07a5f");
      R(o, x, y, s, 20, 18, 12, 22, "#f2cc8f");
      R(o, x, y, s, 32, 25, 12, 15, "#81b29a");
      P(o, x, y, s, "#7a3b2e", [7, 24, 21, 24, 14, 16]);
      P(o, x, y, s, "#8a6a3a", [19, 19, 33, 19, 26, 10]);
      P(o, x, y, s, "#3d5a4a", [31, 26, 45, 26, 38, 18]);
      R(o, x, y, s, 11, 26, 6, 5, "#fffaf0", 1);
      R(o, x, y, s, 23, 22, 6, 5, "#fffaf0", 1);
      R(o, x, y, s, 35, 28, 6, 4, "#fffaf0", 1);
      R(o, x, y, s, 12, 33, 4, 7, "#3d405b");
      R(o, x, y, s, 24, 32, 4, 8, "#3d405b");
      R(o, x, y, s, 36, 34, 4, 6, "#3d405b");
    },
    function (o, x, y, s) {
      R(o, x, y, s, 9, 19, 24, 21, "#a8c5e2");
      P(o, x, y, s, "#3d4b63", [6, 20, 36, 20, 21, 8]);
      R(o, x, y, s, 33, 27, 12, 13, "#93b6d8");
      R(o, x, y, s, 32, 25, 14, 3, "#3d4b63", 1);
      R(o, x, y, s, 35, 30, 8, 10, "#eef3f8");
      L(o, x, y, s, 35, 33, 43, 33, "#c5d3e0", 0.8);
      L(o, x, y, s, 35, 36.5, 43, 36.5, "#c5d3e0", 0.8);
      R(o, x, y, s, 12, 22, 6, 5, "#fff4c2", 1);
      R(o, x, y, s, 24, 22, 6, 5, "#fff4c2", 1);
      R(o, x, y, s, 12, 31, 6, 5, "#fff4c2", 1);
      R(o, x, y, s, 24, 31, 6, 9, "#b5523b", 1);
    },
    function (o, x, y, s) {
      R(o, x, y, s, 14, 25, 31, 15, "#fbfaf4");
      P(o, x, y, s, "#d96c3f", [11, 26, 48, 26, 42, 18, 17, 18]);
      R(o, x, y, s, 17, 29, 6, 7, "#7fc4e8", 3);
      R(o, x, y, s, 36, 29, 6, 7, "#7fc4e8", 3);
      R(o, x, y, s, 26, 29, 7, 11, "#8a5a3b", 3.5);
      L(o, x, y, s, 8, 40, 9, 22, "#8a6a4a", 1.8);
      P(o, x, y, s, "#2f9a5a", [9, 22, 2, 20, 6, 24]);
      P(o, x, y, s, "#2f9a5a", [9, 22, 16, 20, 12, 24]);
      P(o, x, y, s, "#3fb06a", [9, 22, 5, 15, 8, 21]);
      P(o, x, y, s, "#3fb06a", [9, 22, 13, 15, 10, 21]);
    },
    function (o, x, y, s) {
      R(o, x, y, s, 5, 22, 42, 18, "#e9dcc6");
      R(o, x, y, s, 4, 19, 44, 4, "#8a7560", 1);
      P(o, x, y, s, "#cdbb9c", [16, 23, 36, 23, 26, 13]);
      for (var i = 0; i < 4; i++) L(o, x, y, s, 18.5 + i * 5, 23, 18.5 + i * 5, 39, "#ffffff", 2);
      var wx = [8, 13, 35, 40];
      for (i = 0; i < 4; i++) {
        R(o, x, y, s, wx[i], 25, 4, 5, "#8fc6ea");
        R(o, x, y, s, wx[i], 32, 4, 5, "#8fc6ea");
      }
      R(o, x, y, s, 24, 32, 4, 8, "#5a3a2a");
      R(o, x, y, s, 17, 39, 18, 1.6, "#cfc6b4");
    },
    function (o, x, y, s) {
      R(o, x, y, s, 12, 24, 28, 16, "#a3abb5");
      R(o, x, y, s, 5, 17, 10, 23, "#8e97a1");
      R(o, x, y, s, 37, 17, 10, 23, "#8e97a1");
      for (var i = 0; i < 3; i++) {
        R(o, x, y, s, 5 + i * 3.7, 14, 2.6, 3, "#8e97a1");
        R(o, x, y, s, 37 + i * 3.7, 14, 2.6, 3, "#8e97a1");
      }
      for (i = 0; i < 4; i++) R(o, x, y, s, 15 + i * 6.4, 21, 3.4, 3, "#a3abb5");
      R(o, x, y, s, 22, 30, 8, 10, "#5a3a2a", 4);
      R(o, x, y, s, 8.5, 23, 3, 4, "#3a3f47", 1.5);
      R(o, x, y, s, 40.5, 23, 3, 4, "#3a3f47", 1.5);
      L(o, x, y, s, 10, 14, 10, 6, "#555b66", 0.8);
      P(o, x, y, s, RED, [10, 6, 16, 7.6, 10, 9.2]);
      L(o, x, y, s, 42, 14, 42, 6, "#555b66", 0.8);
      P(o, x, y, s, "#2a9d8f", [42, 6, 48, 7.6, 42, 9.2]);
    },
    function (o, x, y, s) {
      R(o, x, y, s, 8, 27, 10, 13, "#86b6de");
      R(o, x, y, s, 33, 17, 10, 23, "#5b8fc0");
      R(o, x, y, s, 19, 6, 14, 34, "#6fa8dc");
      for (var i = 0; i < 7; i++) L(o, x, y, s, 19, 10 + i * 4.4, 33, 10 + i * 4.4, "#d4ebff", 0.8);
      L(o, x, y, s, 26, 6, 26, 40, "#d4ebff", 0.8);
      for (i = 0; i < 4; i++) L(o, x, y, s, 33, 21 + i * 4.5, 43, 21 + i * 4.5, "#c0dcf5", 0.7);
      L(o, x, y, s, 26, 6, 26, 1.5, "#555b66", 1);
      C(o, x, y, s, 26, 1.8, 1.1, RED);
    },
    function (o, x, y, s) {
      var st = [[8, 8], [44, 9], [36, 4], [15, 17], [29, 12], [4, 25]], d = [], i, a;
      for (i = 0; i < st.length; i++) C(o, x, y, s, st[i][0], st[i][1], 0.8, "#ffffff");
      C(o, x, y, s, 43, 20, 4.5, "#e9a86a");
      P(o, x, y, s, "#9aa0b4", [0, 41, 52, 41, 52, 35, 40, 33, 27, 34.5, 13, 32.5, 0, 34]);
      for (i = 0; i <= 8; i++) {
        a = Math.PI + (i * Math.PI) / 8;
        d.push(22 + 10 * Math.cos(a), 34 + 10 * Math.sin(a));
      }
      P(o, x, y, s, "#cfe8ffcc", d);
      R(o, x, y, s, 20, 30, 4, 4, "#ffe08a", 1);
      R(o, x, y, s, 38, 22, 4, 12, "#eeeeee", 1);
      P(o, x, y, s, RED, [38, 22, 42, 22, 40, 17]);
      P(o, x, y, s, RED, [38, 34, 35.5, 37, 38, 31]);
      P(o, x, y, s, RED, [42, 34, 44.5, 37, 42, 31]);
      C(o, x, y, s, 9, 37.5, 2, "#7d8296");
    }
  ];

  function grid(s) {
    var g = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    s.tiles.forEach(function (t) {
      if (!t.gone) g[t.r][t.c] = t;
    });
    return g;
  }
  function worth(s) {
    var v = s.cash;
    s.tiles.forEach(function (t) {
      if (!t.gone) v += HOMES[t.t - 1][1];
    });
    return Math.round(v);
  }
  function canMove(s) {
    var g = grid(s), r, c, t;
    for (r = 0; r < N; r++)
      for (c = 0; c < N; c++) {
        t = g[r][c];
        if (!t) return true;
        if (t.t < TOP && ((c < N - 1 && g[r][c + 1] && g[r][c + 1].t === t.t) || (r < N - 1 && g[r + 1][c] && g[r + 1][c].t === t.t))) return true;
      }
    return false;
  }
  // 0 for an ordinary square, 1 for the lake, 2 for the park.
  function lotAt(s, r, c) {
    for (var i = 0; i < 2; i++) if (s.lots[i][0] === r && s.lots[i][1] === c) return i + 1;
    return 0;
  }
  // The home the buyer would take: their kind (on their lot, if they ask for one), a lot's home first, then the newest.
  function sellable(s) {
    var b = null, bk = 0, od = s.order;
    if (!od) return null;
    s.tiles.forEach(function (t) {
      var l = lotAt(s, t.r, t.c), k = (l ? 1e6 : 0) + t.id;
      if (!t.gone && t.t === od.t && (!od.lot || l === od.lot) && k > bk) {
        b = t;
        bk = k;
      }
    });
    return b;
  }
  // What the buyer pays for tile tl (or for a home on their lot, if none).
  function price(s, tl) {
    var l = tl ? lotAt(s, tl.r, tl.c) : s.order.lot;
    return Math.round(s.order.pay * MK[s.mkt][1] * (l ? 1.5 : 1));
  }
  // Finish any slide at once, so the board is exactly as the rules have it.
  function settle(s) {
    s.anim = 0;
    s.tiles = s.tiles.filter(function (t) {
      return !t.gone || t.sold;
    });
    s.tiles.forEach(function (t) {
      t.fr = t.r;
      t.fc = t.c;
      t.ot = 0;
      if (t.bt > s.t) t.bt = s.t;
    });
  }
  function spawn(s, rand) {
    var g = grid(s), free = [], r, c, p;
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) if (!g[r][c]) free.push([r, c]);
    if (!free.length) return;
    p = free[Math.floor(rand() * free.length)];
    s.tiles.push({ id: ++s.id, t: rand() < 0.1 ? 2 : 1, r: p[0], c: p[1], fr: p[0], fc: p[1], ot: 0, bt: s.t + s.anim, mt: 0 });
  }
  // A buyer asks for a home near the top of your ladder that you don't have (or the next rung up if you have them
  // all). Now and then one offers more for your best home itself: take the money, or keep climbing?
  function newOrder(s, rand) {
    var lo = Math.max(2, s.best - 2), have = {}, opts = [], t, k, l, on, lot = 0, big = s.best >= 6 && rand() < 0.15;
    s.tiles.forEach(function (x) {
      if (!x.gone) have[x.t] = true;
    });
    for (k = lo; k <= s.best; k++) if (!have[k]) opts.push(k);
    if (!opts.length) opts.push(Math.min(TOP, s.best + 1));
    t = big && have[s.best] ? s.best : pick(opts, rand);
    // Some want a home you have standing on the lake or the park, but not yet there.
    if (t !== s.best && s.best >= 4 && rand() < 0.3) {
      l = rand() < 0.5 ? 1 : 2;
      on = 0;
      s.tiles.forEach(function (x) {
        if (!x.gone && lotAt(s, x.r, x.c) === l) on = x.t;
      });
      opts = [];
      for (k = Math.max(2, s.best - 3); k <= s.best; k++) if (have[k] && k !== on) opts.push(k);
      if (opts.length) {
        lot = l;
        t = pick(opts, rand);
      }
    }
    s.order = {
      t: t,
      lot: lot,
      who: pick(WHO[t <= 3 ? 0 : t <= 5 ? 1 : t <= 7 ? 2 : t <= 9 ? 3 : 4], rand),
      skin: pick(SKIN, rand),
      hair: pick(HAIR, rand),
      shirt: pick(SHIRT, rand),
      left: 10 + 4 * t,
      pay: Math.round(HOMES[t - 1][1] * ((t === s.best ? 2.5 : 2) + 0.25 * Math.min(4, s.streak))),
      born: s.t
    };
    s.deal = null;
  }
  // Once per move: count down, then start the next phase (a boom brings a banner).
  function market(s, rand) {
    if (--s.ml > 0) return;
    s.mi = (s.mi + 1) % SEQ.length;
    s.mkt = SEQ[s.mi];
    s.mp = s.t + SLIDE;
    s.ml = s.mkt === 3 ? 6 + Math.floor(rand() * 4) : 10 + Math.floor(rand() * 5);
    if (s.mkt === 3 && !s.ban) s.ban = { t: 100 + SLIDE, k: 0 };
  }
  function move(s, d, rand) {
    settle(s);
    var g = grid(s), moved = false, merged = [], i, j, r, c, tl, last, pos, tr, tc;
    for (i = 0; i < N; i++) {
      pos = 0;
      last = null;
      for (j = 0; j < N; j++) {
        r = d === 0 ? j : d === 2 ? N - 1 - j : i;
        c = d === 3 ? j : d === 1 ? N - 1 - j : i;
        tl = g[r][c];
        if (!tl) continue;
        if (last && last.t === tl.t && tl.t < TOP) {
          tl.gone = true;
          tl.r = last.r;
          tl.c = last.c;
          last.ot = last.t;
          last.t++;
          last.mt = s.t + SLIDE;
          merged.push(last);
          last = null;
          moved = true;
        } else {
          tr = d === 0 ? pos : d === 2 ? N - 1 - pos : i;
          tc = d === 3 ? pos : d === 1 ? N - 1 - pos : i;
          pos++;
          if (tr !== r || tc !== c) moved = true;
          tl.r = tr;
          tl.c = tc;
          last = tl;
        }
      }
    }
    if (!moved) {
      s.sh = 8;
      return;
    }
    s.anim = SLIDE;
    s.moves++;
    var gain = 0, unlocked = 0;
    for (i = 0; i < merged.length; i++) {
      var m = merged[i];
      gain += HOMES[m.t - 1][1] - 2 * HOMES[m.t - 2][1];
      if (m.t > s.best) unlocked = s.best = m.t;
    }
    if (unlocked) {
      s.ban = { t: 100 + SLIDE, k: unlocked };
      s.rung = s.t + SLIDE;
    }
    // One trades note at a time: the latest replaces the last.
    if (merged.length > 1) s.fl = s.fl.filter(function (f) { return !f.m; }).concat({ x: 120, y: BY + 114, txt: merged.length + " trades in one move", c: "fg", t: 42, sz: 11, d: SLIDE, m: 1 });
    spawn(s, rand);
    if (s.order) {
      if (s.order.left <= 0) {
        s.fl.push({ x: 173, y: 47, txt: "Buyer moved on", c: RED, t: 44, sz: 8.5, d: 0 });
        s.order = null;
        s.streak = 0;
        s.gap = GAP[s.mkt];
      } else s.order.left--;
    } else if (--s.gap <= 0) newOrder(s, rand);
    market(s, rand);
    s.score = worth(s);
    // One +money note at a time beside net worth: the latest replaces the last.
    if (gain > 0) s.fl = s.fl.filter(function (f) { return !f.al; }).concat({ x: 18 + money(s.score).length * 8.3, y: 50, txt: "+" + money(gain), c: GREEN, t: 34, sz: 8.5, d: SLIDE, al: "left" });
    s.stuck = !canMove(s);
    if (s.stuck && !sellable(s)) s.over = true;
  }
  function sell(s, rand) {
    var tl = sellable(s), od = s.order, mk = MK[s.mkt][1], i, x, y, pay, l, f;
    if (!tl) {
      s.cs = 10;
      return;
    }
    settle(s);
    x = cellX(tl.c) + TS / 2;
    y = cellY(tl.r) + TS / 2;
    pay = price(s, tl);
    l = lotAt(s, tl.r, tl.c);
    tl.gone = true;
    tl.sold = s.t;
    s.cash += pay;
    s.sold++;
    s.streak++;
    for (i = 0; i < 14; i++) s.fx.push({ x: x, y: y, vx: (24 - x) / 26 + (rand() - 0.5) * 1.6, vy: (48 - y) / 26 + (rand() - 0.5) * 1.6, g: 0, t: 26, d: i });
    s.fl.push({ x: x, y: y - 22, txt: "+" + money(pay), c: GREEN, t: 44, sz: 11, d: 0 });
    f = [l ? (l === 1 ? "Lake" : "Park") + " view +50%" : "", mk !== 1 ? MK[s.mkt][0] + " ×" + mk : ""].filter(Boolean).join(" · ");
    if (f) s.fl.push({ x: Math.max(60, Math.min(180, x)), y: y - 9, txt: f, c: mk * (l ? 1.5 : 1) >= 1 ? GREEN : RED, t: 44, sz: 7, d: 0 });
    s.deal = { t: 80, who: od.who, skin: od.skin, hair: od.hair, shirt: od.shirt, pay: pay };
    s.order = null;
    s.gap = GAP[s.mkt];
    s.score = worth(s);
    s.stuck = !canMove(s);
  }
  // The line BizPlug's card shows above the game, next to the score: at most 40 characters.
  function status(s) {
    return "Top home: " + HOMES[s.best - 1][0] + " · " + s.sold + " sold";
  }

  function start(rand) {
    var edge = [], i, r, c, s = { lots: [], score: 0, over: false, t: 0, tiles: [], id: 0, anim: 0, best: 1, cash: 0, sold: 0, streak: 0, order: null, deal: null, gap: 8, mi: 0, mkt: 1, ml: 10 + Math.floor(rand() * 5), mp: -99, fx: [], fl: [], ban: null, rung: -99, sh: 0, cs: 0, moves: 0, stuck: false, status: "" };
    for (r = 0; r < N; r++) for (c = 0; c < N; c++) if (r % (N - 1) === 0 || c % (N - 1) === 0) edge.push([r, c]);
    for (i = 0; i < 2; i++) s.lots.push(edge.splice(Math.floor(rand() * edge.length), 1)[0]);
    spawn(s, rand);
    spawn(s, rand);
    s.tiles.forEach(function (t) {
      t.bt = -20;
      if (t.t > s.best) s.best = t.t;
    });
    s.score = worth(s);
    s.status = status(s);
    return s;
  }
  function step(s, input, rand) {
    var hit = (input && input.hit) || {}, d;
    s.t++;
    if (s.anim > 0 && --s.anim === 0) settle(s);
    s.tiles = s.tiles.filter(function (t) {
      return !t.sold || s.t - t.sold < 16;
    });
    if (s.sh > 0) s.sh--;
    if (s.cs > 0) s.cs--;
    if (s.ban && --s.ban.t <= 0) s.ban = null;
    if (s.deal && --s.deal.t <= 0) s.deal = null;
    s.fx = s.fx.filter(function (p) {
      if (p.d > 0) {
        p.d--;
        return true;
      }
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.g;
      return --p.t > 0;
    });
    s.fl = s.fl.filter(function (f) {
      if (f.d > 0) {
        f.d--;
        return true;
      }
      f.y -= 0.4;
      return --f.t > 0;
    });
    if (!s.over) {
      d = hit.up ? 0 : hit.right ? 1 : hit.down ? 2 : hit.left ? 3 : -1;
      if (d >= 0) move(s, d, rand);
      else if (hit.a) sell(s, rand);
    }
    s.status = status(s);
    return s;
  }

  // A floating note over the board sits on a small solid plate, so it reads over the homes.
  function txt(o, x, y, t, c, sz, al) {
    var w = t.length * sz * 0.56 + 8;
    if (y > BY - 12) o.push(["rect", x - w / 2, y - sz * 0.8, w, sz * 1.6, "bg", 4]);
    o.push(["text", x, y, t, c, sz, al || "center"]);
  }
  // A solid "bg" first: in BizPlug's dark theme "line" and "card" are see-through.
  function panel(o, x, y, w, h) {
    o.push(["rect", x - 1, y - 1, w + 2, h + 2, "bg", 11], ["rect", x - 1, y - 1, w + 2, h + 2, "line", 11], ["rect", x, y, w, h, "bg", 10], ["rect", x, y, w, h, "card2", 10]);
  }
  function home(o, k, x, y, s, full) {
    var h = HOMES[k - 1];
    if (full) o.push(["rect", x, y + 2 * s, TS * s, TS * s, SHADE[k - 1], 8 * s]);
    o.push(["rect", x, y, TS * s, TS * s, h[2], (full ? 8 : 4) * s]);
    if (full && k < TOP) R(o, x, y, s, 6, 40, 40, 3, "#7fb069", 1.5);
    ART[k - 1](o, x, y, s);
    if (full && s > 0.7) o.push(["text", x + 26 * s, y + 47 * s, h[0], k === TOP ? "#e8ecff" : "#3b3b3b", 6.2 * s]);
  }
  function tile(o, s, t, e, sx, sel) {
    if (t.bt > s.t) return;
    var x = cellX(t.fc) + (cellX(t.c) - cellX(t.fc)) * e + sx, y = cellY(t.fr) + (cellY(t.r) - cellY(t.fr)) * e;
    var k = t.ot && s.anim > 0 ? t.ot : t.t, sc = 1, a = s.t - t.bt, m = s.t - t.mt, hot = t === sel && !s.over;
    if (a < 6) sc = 0.35 + 0.65 * ((a + 1) / 6);
    if (t.mt && m >= 0 && m < 10) sc = 1 + 0.16 * Math.sin((Math.PI * m) / 10);
    home(o, k, x + (TS / 2) * (1 - sc), y + (TS / 2) * (1 - sc), sc, true);
    // The home the buyer would take carries a For sale sign; selling turns it into SOLD.
    if (hot) o.push(["line", x + 41, y + 9, x + 41, y + 20, "#6b4f35", 1.5], ["rect", x + 27, y - 4, 28, 13, RED, 3], ["text", x + 41, y + 2.5, "For sale", "#ffffff", 5.5]);
  }
  // A lot's square: its frame shows around any home on it; ripples on the lake, trees in the park.
  function lotSquare(o, l, x, y) {
    var col = LOT[light ? 0 : 1][l - 1], i, u;
    o.push(["rect", x - 1.5, y - 1.5, TS + 3, TS + 3, FRAME[l - 1], 9.5], ["rect", x, y, TS, TS, col[0], 8]);
    for (i = 0; i < 3; i++) {
      u = x + 6 + (i % 2) * 6;
      if (l === 1) o.push(["line", u, y + 10 + i * 10, u + 12, y + 10 + i * 10, col[1], 1.5], ["line", u + 20, y + 10 + i * 10, u + 32, y + 10 + i * 10, col[1], 1.5]);
      else o.push(["circle", x + 14 + i * 12, y + (i === 1 ? 24 : 15), 7, col[1]]);
    }
    o.push(["text", x + 26, y + 45, l === 1 ? "Lake" : "Park", col[1], 7]);
  }
  function soldTile(o, s, t, sx) {
    var sc = Math.max(0.05, 1 - (s.t - t.sold) / 16), x = cellX(t.c) + sx + (TS / 2) * (1 - sc), y = cellY(t.r) + (TS / 2) * (1 - sc);
    home(o, t.t, x, y, sc, true);
    if (sc > 0.35) o.push(["rect", x + 4 * sc, y + 18 * sc, 44 * sc, 16 * sc, RED, 4 * sc], ["text", x + 26 * sc, y + 26.5 * sc, "SOLD", "#ffffff", 10 * sc]);
  }
  function avatar(o, x, y, p, s, happy) {
    o.push(["rect", x - 8, y + 6, 16, 11, p.shirt, 5], ["circle", x, y - 1.2, 7.2, p.hair], ["circle", x, y + 0.8, 6.2, p.skin], ["circle", x - 2.2, y + 0.6, 0.9, "#2a2a2a"], ["circle", x + 2.2, y + 0.6, 0.9, "#2a2a2a"]);
    if (happy) o.push(["poly", "#7a3b2e", x - 2.6, y + 3, x + 2.6, y + 3, x, y + 5.2]);
    else o.push(["line", x - 2, y + 3.6, x + 2, y + 3.6, "#7a3b2e", 1]);
  }
  // The homes you've reached along the top, and question marks for the rest.
  function ladder(o, s) {
    var i, x, pu;
    o.push(["line", 12, 15, 228, 15, "line", 2]);
    for (i = 0; i < TOP; i++) {
      x = 8 + i * 19;
      if (i === s.best - 1) {
        pu = s.t >= s.rung && s.t - s.rung < 30 ? Math.sin(((s.t - s.rung) / 30) * Math.PI) * 2.5 : 0;
        o.push(["rect", x - 2 - pu, 5 - pu, 20 + 2 * pu, 20 + 2 * pu, "muted", 6]);
      }
      if (i < s.best) home(o, i + 1, x, 7, 16 / 52, false);
      else o.push(["rect", x, 7, 16, 16, "card2", 4], ["text", x + 8, 15.5, "?", "muted", 7]);
    }
  }
  function info(o, s) {
    var x = 112, y = 27, w = 122, h = 38, od = s.order, cx, tl;
    o.push(["text", 10, 33, "Net worth", "muted", 7, "left"], ["text", 10, 48, money(s.score), "fg", 15, "left"]);
    o.push(["text", 10, 61, s.sold ? "Sold " + s.sold + (s.streak > 1 ? " · " + s.streak + " in a row" : "") : "No sales yet", "muted", 7, "left"]);
    if (s.deal) {
      o.push(["rect", x, y, w, h, "card2", 8]);
      avatar(o, x + 15, y + 16, s.deal, s, true);
      o.push(["text", x + 29, y + 9, s.deal.who, "muted", 7, "left"], ["text", x + 29, y + 19.5, "Sold for", "fg", 8.5, "left"], ["text", x + 29, y + 30.5, money(s.deal.pay), GREEN, 11, "left"]);
    } else if (od) {
      cx = x + (1 - Math.min(1, (s.t - od.born) / 10)) * 128 + (s.cs > 0 ? ((s.t * 5) % 5) - 2 : 0);
      tl = sellable(s);
      // When you can sell, a thin accent outline: a solid "bg" covers the rest, since "card2" is see-through in dark mode.
      if (tl) o.push(["rect", cx - 1.5, y - 1.5, w + 3, h + 3, "a2", 9.5]);
      o.push(["rect", cx, y, w, h, "bg", 8], ["rect", cx, y, w, h, "card2", 8]);
      avatar(o, cx + 15, y + 16, od, s, false);
      if (od.lot) o.push(["circle", cx + 99, 35.5, 2.5, LOT[+!light][od.lot - 1][1]], ["text", cx + 104, 35.5, od.lot === 1 ? "Lake" : "Park", LOT[+!light][od.lot - 1][1], 7, "left"]);
      o.push(["text", cx + 29, y + 9, od.who, "muted", 7, "left"], ["text", cx + 29, y + 19.5, "wants a " + HOMES[od.t - 1][0], "fg", 8.5, "left"]);
      o.push(["text", cx + 29, y + 30.5, "Pays " + money(price(s, tl)) + " · " + (od.left ? od.left + (od.left === 1 ? " move" : " moves") : "last move"), od.left <= 3 ? RED : "muted", 7, "left"]);
    } else {
      o.push(["rect", x, y, w, h, "card2", 8], ["text", x + w / 2, y + 14, "No buyer right now", "muted", 8.5], ["text", x + w / 2, y + 25, "Next one in " + s.gap + (s.gap === 1 ? " move" : " moves"), "muted", 7]);
    }
  }
  // A notice over the header: a home just unlocked, or a boom (marked in the market's boom colour).
  function banner(o, s) {
    var b = s.ban, k = b.k, y;
    if (b.t > 100 || (!k && s.mkt < 3)) return;
    y = 28 - (1 - Math.min(1, (100 - b.t) / 6)) * 8;
    panel(o, 5, y, 230, 40);
    if (k) home(o, k, 14, y + 6, 28 / 52, false);
    else o.push(["rect", 14, y + 6, 28, 28, MKC[3], 6], ["text", 28, y + 20.5, "×2", light ? "#ffffff" : "ink", 11]);
    o.push(["text", 50, y + 13, k ? "New home" : "Housing boom", k ? "muted" : MKC[3], 7, "left"], ["text", 50, y + 28, k ? HOMES[k - 1][0] + " · worth " + money(HOMES[k - 1][1]) : "Buyers pay double for " + s.ml + (s.ml > 1 ? " moves" : " move"), "fg", 11, "left"]);
  }
  // The market gauge, with the current phase raised, and what comes next.
  function marketRow(o, s) {
    var m = s.mkt, nx = SEQ[(s.mi + 1) % SEQ.length], e = s.t - s.mp, a = nx > m ? -3 : 3, i, h;
    o.push(["text", 10, 77, "Market", "muted", 7, "left"]);
    for (i = 0; i < 4; i++) {
      h = i === m ? 13 + (e >= 0 && e < 20 ? 4 * Math.sin((e / 20) * Math.PI) : 0) : 8;
      o.push(["rect", 40 + 19 * i, 77 - h / 2, 17, h, i === m ? MKC[i] : "card2", 3]);
    }
    o.push(["text", 118, 77, MK[m][0] + " ×" + MK[m][1], "fg", 8.5, "left"], ["poly", "muted", 172, 77 - a, 178, 77 - a, 175, 77 + a]);
    o.push(["text", 181, 77, MK[nx][0].toLowerCase() + " in " + s.ml, "muted", 7, "left"]);
  }
  function footer(o, s) {
    var tl = sellable(s), y = BY + 239, nm = tl ? HOMES[tl.t - 1][0] : s.order ? HOMES[s.order.t - 1][0] : "", m = s.mkt, k;
    // Not on the frame BizPlug's card shows before Play (no step yet): its help sits there.
    if (s.over || !s.t) return;
    if (tl && s.stuck) o.push(["text", 120, y, "Stuck: sell the " + nm + " to free a space", RED, 8.5]);
    else if (tl) o.push(["text", 120, y, (m ? "Sell your " + nm + " now for " : "Cold market: sell now for ") + money(price(s, tl)) + (m ? "" : " or wait"), "a2", 8.5]);
    else if (s.order && s.order.lot) o.push(["text", 120, y, "Get a " + nm + (s.order.lot < 2 ? " onto the lake" : " into the park") + " to sell it", "a2", 8.5]);
    else {
      k = Math.floor(s.t / 300) % 3;
      o.push(["text", 120, y, ["Two of the same home trade up", "Homes on the lake or park sell for 50% more", "In a boom, every sale pays double"][k], "muted", 8.5]);
    }
  }

  function draw(s) {
    var o = [], sx = s.sh > 0 ? ((s.t * 7) % 5) - 2 : 0, r, c, p = s.anim > 0 ? 1 - s.anim / SLIDE : 1, e = 1 - (1 - p) * (1 - p), sel = sellable(s), l;
    var dim = light ? "#ffffffb3" : "#00000080";
    o.push(["rect", 0, 0, W, H, "card"]);
    ladder(o, s);
    info(o, s);
    if (!s.over) marketRow(o, s);
    o.push(["rect", BX + sx, BY, 228, 228, "line", 10]);
    for (r = 0; r < N; r++)
      for (c = 0; c < N; c++) {
        l = lotAt(s, r, c);
        if (l) lotSquare(o, l, cellX(c) + sx, cellY(r));
        else o.push(["rect", cellX(c) + sx, cellY(r), TS, TS, "card2", 8]);
      }
    // Homes merging away first, so the home they merge into is drawn on top of them.
    s.tiles.forEach(function (t) {
      if (t.gone && !t.sold) tile(o, s, t, e, sx, null);
    });
    s.tiles.forEach(function (t) {
      if (!t.gone) tile(o, s, t, e, sx, sel);
    });
    s.tiles.forEach(function (t) {
      if (t.sold) soldTile(o, s, t, sx);
    });
    s.fx.forEach(function (q) {
      if (!(q.d > 0)) o.push(["circle", q.x, q.y, 2.8, "#b7791f"], ["circle", q.x, q.y, 2, GOLD]);
    });
    if (!s.over)
      s.fl.forEach(function (f) {
        if (!(f.d > 0)) txt(o, f.x, f.y, f.txt, f.c, f.sz, f.al);
      });
    if (s.ban) banner(o, s);
    footer(o, s);
    // Game over: a summary over the header. Both BizPlug cards show their score and Play again on the board below it.
    if (s.over) {
      o.push(["rect", BX, BY, 228, 228, dim, 10]);
      panel(o, 5, 26, 230, 54);
      home(o, s.best, 14, 33, 40 / 52, false);
      o.push(["text", 62, 38, "No moves left", "muted", 7, "left"], ["text", 62, 53, "Top home: " + HOMES[s.best - 1][0], "fg", 11, "left"]);
      o.push(["text", 62, 69, "Net worth " + money(s.score) + " · " + s.sold + (s.sold === 1 ? " home sold" : " homes sold"), "muted", 8.5, "left"]);
    }
    return o;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "right", "up", "down", "a"],
    action: "Sell",
    help: "Arrows slide homes: two of the same trade up. Sell when a buyer wants a home you have. Lake and park homes sell for 50% more; booms pay double.",
    start: start,
    step: step,
    draw: draw
  };
}
