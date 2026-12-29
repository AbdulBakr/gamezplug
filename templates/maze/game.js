// Starter template: a night maze you walk through in first person, by the light of a lantern that burns down. The maze
// is rows of text (kit.tiles.maze), the walls wear pictures written as text (kit.pixel), the walker is a kit.physics body
// seen from above, and kit.tiles.look turns them into what the walker sees, with real light and shadow. Change the
// pictures, the colours, the lamps and the clock to make it yours (framework/README.md explains the contract).
function game(ctx) {
  var kit = ctx.kit;
  var d3 = kit.d3;
  // The board, and a tile. Hedges lower than a tile is wide leave sky over them and floor under them, which is what a
  // walker finds their way by.
  var W = 320, H = 240, T = 10, TALL = 6;
  // Night in dark mode, dusk in light mode.
  var C = ctx.mode !== "light"
    ? { sky: "#070b1f", fog: "#141a3c", floor: "#1a1b2e", stone: "#8d87a6", around: "#3a4a86", stars: 150, moon: "#fdf6dc", shine: 0.42, panel: "#070b1fd0", ink: "#ffffff" }
    : { sky: "#3f3a78", fog: "#d98a78", floor: "#6b4a5c", stone: "#c9a79c", around: "#b98a96", stars: 40, moon: "#ffe3b0", shine: 0.35, panel: "#2a2148d0", ink: "#ffffff" };
  var FLAME = "#ffb45a", FLY = "#d8ff7a", GATE = "#ffd27a";
  // Every lamp in the hedges has one of these colours, so a walker can say "left at the blue one".
  var LAMPS = ["#ff7a4a", "#4ad8ff", "#ff6ac8", "#7dff9a"];
  // Rooms along a side of each maze, seconds of light in the lantern, lamps, and whether the shade is about.
  var MAZES = [{ rooms: 4, time: 60, lamps: 3 }, { rooms: 5, time: 80, lamps: 4, shade: true }, { rooms: 6, time: 110, lamps: 5, shade: true }];

  // The pictures on the walls, a tile wide and a wall high. Letters are colours; the hedge has a few flowers in it.
  var HEDGE = kit.pixel.sprite([
    "kkllmllldmklldkkkkkkkklk",
    "kklmlmdddmkfddkkkkklklmm",
    "mdkdddddddfyfdlklllmlldd",
    "ddlddflmkllpllmmddddmmdd",
    "dmmdfyfdlmmdmdddkddddddd",
    "dmmdmpdlmmdmdkddlmmkddmm",
    "mdddmldmddmdkllmmddkkmkd",
    "kddmmddddddkkmmdfmdmmmml",
    "mmmddllmkdkklmdfyfmddddl",
    "mmddkmmdmddmkddlpddddddd",
    "mdkkkkdmmdmmmmmmddmddkkd",
    "ddkkkkkdddkddmmdmmddmkkm",
    "dddkkmkmddkkdddmdddddkkm",
    "kdkkkkdkdkkkdkkkdkkkkkkk",
  ], { l: "#6cc46f", m: "#46974f", d: "#2d6e3c", k: "#1b4429", f: "#ffd0e6", p: "#d98ab4", y: "#ffe27a" });
  var STONE = kit.pixel.sprite([
    "aaaaaaaaaaaaaaaaaaaa",
    "bbbbabbkbbbbbabbbkbb",
    "bcbbbbbkbbbcbbbbbkbb",
    "kkkkkkkkkkkkkkkkkkkk",
    "bbkbbbbabbbbkbbbbbab",
    "ckkccbccccbckcccbccc",
  ], { a: "#cfc8de", b: "#a29bb8", c: "#857e9c", k: "#4c4863" });
  var DOOR = kit.pixel.sprite([
    "kiiiiiiiiiiiiiik",
    "kwwvwwvwwvwwvwwk",
    "kiiiiiiiiiiiiiik",
    "kwwvwwvwwvwwvwwk",
    "kwwvwwvyyvwwvwwk",
    "kwwvwwvyyvwwvwwk",
    "kwwvwwvwwvwwvwwk",
    "kiiiiiiiiiiiiiik",
    "kwwvwwvwwvwwvwwk",
    "kwwvwwvwwvwwvwwk",
  ], { w: "#8d5a30", v: "#684020", i: "#59597a", k: "#3c2a1c", y: "#ffe08a" });
  // The path: one tile of paving, seen from above.
  var PAVING = kit.pixel.sprite(["aabbbcca", "aabbbcca", "kkbbbkkk", "ccckaabb", "ccckaabb", "ccckkkbb", "bbaaackk", "bbaaacbb"], { a: C.stone, b: d3.tint(C.stone, -0.1), c: d3.tint(C.stone, -0.2), k: d3.tint(C.stone, -0.42) });
  var PICTURES = { "#": HEDGE, "-": STONE, D: DOOR };

  // What stands in the maze, built once round a spot on the floor and put in its place when it is drawn.
  function lampPost(colour) {
    return d3.group([
      d3.cylinder(0, 1.7, 0, 0.13, 3.4, "#4a4a66", { sides: 5 }),
      d3.box(0, 3.75, 0, 0.6, 0.7, 0.6, colour, { emissive: true }),
      d3.pyramid(0, 4.35, 0, 0.95, 0.5, 0.95, "#4a4a66"),
    ]);
  }
  var POSTS = LAMPS.map(function (colour) {
    return [lampPost(colour), d3.sprite(0, 3.75, 0, { glow: 4.5, colour: colour, strength: 0.55 }), d3.sprite(0, 3.75, 0, { glow: 1.3, colour: "#ffffff", strength: 0.7 })];
  });

  // Over the gate: a beam from hedge to hedge with a lantern on it, to be seen over the hedges from far away.
  var ARCH = [
    d3.group([
      d3.box(0, 6.4, 0, 0.9, 0.7, 10.6, "#553820"),
      d3.box(0, 7.4, 0, 0.9, 1, 0.9, GATE, { emissive: true }),
      d3.pyramid(0, 8.25, 0, 1.4, 0.7, 1.4, "#4a4a66"),
    ]),
    d3.sprite(0, 7.4, 0, { glow: 4.5, colour: GATE, strength: 0.6 }),
  ];

  // Puts the walker at the start of the next maze.
  function enter(s, rand) {
    var maze = MAZES[s.level - 1], n = maze.rooms;
    var rows = kit.tiles.maze(rand, n, n, { loops: n - 2 });
    // Some of the hedges between two paths are low walls: you see over them, and cannot step over them.
    var low = [];
    rows.forEach(function (row, y) {
      for (var x = 1 + (y % 2); x < n * 2; x += 2) if (y > 0 && y < n * 2 && row[x] === "#") low.push([x, y]);
    });
    kit.shuffle(rand, low).slice(0, n).forEach(function (c) { set(rows, c[0], c[1], "-"); });
    set(rows, n * 2, n * 2 - 1, "D");
    // The gate stops a look but not a step: it is solid in the map that is seen and open in the one that is walked.
    s.map = kit.tiles.map(rows, T, "#-");
    s.seen = kit.tiles.map(rows, T, "#-D");
    s.gate = kit.tiles.find(s.map, "D")[0];
    s.ajar = 0;
    s.hero = kit.physics.body(T * 1.5 - 2, T * 1.5 - 2, 4, 4);
    s.angle = rows[1][2] === " " ? 0 : Math.PI / 2;
    s.turn = 0;
    s.left = s.full = kit.steps(maze.time);
    s.been = {};
    mark(s);
    // Every room but the first and the last, in any order: lamps in some, fireflies in others.
    var rooms = [];
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (x + y > 0 && x + y < n * 2 - 2) rooms.push({ x: (x * 2 + 1.5) * T, y: (y * 2 + 1.5) * T });
    rooms = kit.shuffle(rand, rooms);
    // A lamp stands in a corner of its room, out of the way.
    s.lamps = rooms.splice(0, maze.lamps).map(function (r, i) { return { x: r.x - 3.6, y: r.y - 3.6, kind: i % LAMPS.length }; });
    s.flies = rooms.splice(0, n - 1);
    // The shade starts far from the walker.
    s.shade = maze.shade ? rooms.sort(function (a, b) { return b.x + b.y - a.x - a.y; })[0] : null;
    if (s.shade) s.shade = { x: s.shade.x, y: s.shade.y, to: null, hunting: false };
  }
  function set(rows, x, y, ch) {
    rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1);
  }
  function cell(v) {
    return Math.floor(v / T);
  }
  function wall(s) {
    return function (cx, cy) { return s.map.solid.indexOf(kit.tiles.at(s.map, cx, cy)) >= 0; };
  }
  // Notes the cell the walker is in, for the map in the corner.
  function mark(s) {
    s.been[cell(s.hero.y + 2) * s.map.cols + cell(s.hero.x + 2)] = true;
  }
  // What the scoreboard over the board shows, beside the score and the level.
  function tell(s) {
    s.time = kit.secondsLeft(s, "left");
    s.status = s.won ? "You are out!" : s.over ? "The lantern went out" : s.shade && s.shade.hunting ? "The shade sees you: run to a lamp!" : "Find the gate. Fireflies left: " + s.flies.length;
    return s;
  }
  function start(rand) {
    var s = { score: 0, over: false, won: false, level: 1, t: 0, chart: true, walked: 0 };
    kit.music(s, ["~sine A4:2 C5 E5 D5:2 B4:2 G4:2 B4 D5 C5:4", "~triangle A2:4 G2:4 E2:4 A2:4"], { tempo: 66, volume: 0.16 });
    enter(s, rand);
    return tell(s);
  }

  // The shade: it walks from room to room, comes when it sees the walker, and will not go near a lamp.
  function haunt(s, rand, x, y) {
    var g = s.shade, far = kit.dist(g.x, g.y, x, y), block = wall(s);
    var lit = function (px, py) { return s.lamps.some(function (l) { return kit.dist(l.x, l.y, px, py) < T * 1.3; }); };
    var was = g.hunting;
    g.hunting = far < T * 7 && !lit(x, y) && kit.tiles.sees(s.map, g.x, g.y, x, y);
    if (g.hunting && !was) kit.sfx(s, "power", { pitch: 0.5 });
    if (g.hunting || !g.to || kit.dist(g.x, g.y, g.to[0], g.to[1]) < 0.6) {
      // The next cell on the way: to the walker, and in their own cell straight at them, or to a room, any one, and from
      // there to another.
      var last = MAZES[s.level - 1].rooms - 1;
      if (g.hunting) g.room = null;
      else if (!g.room || (cell(g.x) === g.room[0] && cell(g.y) === g.room[1])) g.room = [kit.int(rand, 0, last) * 2 + 1, kit.int(rand, 0, last) * 2 + 1];
      var way = kit.path.find(s.map.cols, s.map.rows, [cell(g.x), cell(g.y)], g.room || [cell(x), cell(y)], function (cx, cy) { return block(cx, cy) || lit((cx + 0.5) * T, (cy + 0.5) * T); });
      g.to = way && way.length ? [(way[0][0] + 0.5) * T, (way[0][1] + 0.5) * T] : g.hunting ? (way ? [x, y] : null) : g.to && kit.dist(g.x, g.y, g.to[0], g.to[1]) >= 0.6 ? g.to : null;
      // No way there but past a lamp: another room.
      if (!way) g.room = null;
    }
    if (g.to) {
      var a = Math.atan2(g.to[1] - g.y, g.to[0] - g.x), go = Math.min(kit.dist(g.x, g.y, g.to[0], g.to[1]), g.hunting ? 0.24 : 0.12);
      g.x += Math.cos(a) * go;
      g.y += Math.sin(a) * go;
    }
    // Out of reach, or safe in the light of a lamp.
    if (far > 5 || lit(x, y)) return;
    // Caught: it drinks some of the light and is gone, to the start or the gate, whichever is further away.
    s.left = Math.max(1, s.left - kit.steps(12));
    g.x = g.y = T * 1.5;
    if (x + y < s.map.w) { g.x = s.gate.x - T / 2; g.y = s.gate.y + T / 2; }
    g.to = null;
    g.hunting = false;
    kit.sfx(s, "hit", { pitch: 0.6 });
    kit.fx.shake(s, 5, 0.5);
    kit.fx.flash(s, "#5a2aff", 0.6);
    kit.fx.pop(s, W / 2, 90, "-12 seconds", { colour: "#c8a8ff", size: 14 });
  }

  function step(s, input, rand) {
    if (s.over) return s;
    s.t++;
    kit.fx.step(s);
    var h = s.hero;
    // Turning eases in and out, so a tap turns a little and a hold sweeps round. A finger on the board drags the view.
    s.turn = kit.lerp(s.turn, ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 0.045, 0.25);
    s.angle += s.turn;
    var p = input.pointer;
    if (p && p.down && !p.hit && s.drag !== undefined) s.angle -= (p.x - s.drag) * 0.008;
    s.drag = p && p.down ? p.x : undefined;
    var speed = (input.up ? 26 : 0) - (input.down ? 16 : 0), fx = h.x, fy = h.y;
    h.vx = Math.cos(s.angle) * speed;
    h.vy = Math.sin(s.angle) * speed;
    kit.physics.step(h, s.map); // stops at the hedges, and slides along them
    s.walked += kit.dist(fx, fy, h.x, h.y);
    if (input.hit.a) s.chart = !s.chart;
    var x = h.x + 2, y = h.y + 2;
    mark(s);
    // A firefly goes into the lantern and feeds it.
    s.flies = s.flies.filter(function (f) {
      if (kit.dist(f.x, f.y, x, y) > 4) return true;
      s.score += 10;
      s.left = Math.min(s.full, s.left + kit.steps(8));
      kit.sfx(s, "coin");
      kit.fx.burst(s, 262, 196, { colour: FLY, count: 14, speed: 60, gravity: -30 });
      kit.fx.pop(s, 262, 176, "+8 seconds", { colour: FLY });
      return false;
    });
    if (s.shade) haunt(s, rand, x, y);
    // The gate slides aside for whoever comes near.
    var near = kit.dist(x, y, s.gate.x, s.gate.y + T / 2) < T * 1.4;
    if (near && !s.ajar) kit.sfx(s, "power");
    s.ajar = kit.clamp(s.ajar + (near ? 0.03 : -0.03), 0, 1);
    s.left--;
    if (kit.tiles.touching(h, s.map).some(function (t) { return t.ch === "D"; })) {
      s.score += 100 + Math.floor(s.left / 60);
      s.won = s.over = s.level === MAZES.length;
      kit.sfx(s, s.won ? "win" : "jump");
      if (!s.won) {
        s.level++;
        enter(s, rand);
        kit.fx.flash(s, GATE, 0.8);
        kit.fx.pop(s, W / 2, 100, "Maze " + s.level, { colour: "#ffffff", size: 20, seconds: 1.6 });
      }
    } else if (s.left <= 0) {
      s.over = true;
      kit.sfx(s, "lose");
    }
    return tell(s);
  }

  // The map in the corner: only where the walker has been, and the walls beside it. Over the floor, clear of the moon.
  function chart(s) {
    var k = 5, left = 9, high = H - s.map.rows * k - 9, out = [["rect", left - 3, high - 3, s.map.cols * k + 6, s.map.rows * k + 6, C.panel, 3]];
    var colour = { "#": "#4fa45c", "-": "#8d87a6", D: GATE };
    for (var y = 0; y < s.map.rows; y++) for (var x = 0; x < s.map.cols; x++) {
      var near = false;
      for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) if (s.been[(y + j) * s.map.cols + x + i]) near = true;
      var ch = kit.tiles.at(s.map, x, y);
      if (near && ch !== " ") out.push(["rect", left + x * k, high + y * k, k, k, colour[ch]]);
    }
    s.lamps.forEach(function (l) {
      if (s.been[cell(l.y) * s.map.cols + cell(l.x)]) out.push(["circle", left + (l.x / T) * k + 1.5, high + (l.y / T) * k + 1.5, 1.5, LAMPS[l.kind]]);
    });
    var px = left + ((s.hero.x + 2) / T) * k, py = high + ((s.hero.y + 2) / T) * k;
    out.push(["line", px, py, px + Math.cos(s.angle) * 5, py + Math.sin(s.angle) * 5, C.ink, 1.5], ["circle", px, py, 2, C.ink]);
    return out;
  }
  // The lantern in the walker's hand: it swings with every step, and its flame is the time that is left.
  function lantern(s, light, flicker) {
    var x = 262 + Math.sin(s.walked * 0.35) * 5, y = 206 + Math.abs(Math.cos(s.walked * 0.35)) * 4, f = 4 + light * 8;
    return [
      ["glow", x, y, 40 + light * 60, FLAME, (0.25 + light * 0.4) * flicker],
      ["line", x - 9, y - 16, x, y - 30, "#6a5a4a", 2], ["line", x + 9, y - 16, x, y - 30, "#6a5a4a", 2],
      ["rect", x - 11, y - 18, 22, 5, "#4a3c30", 2], ["rect", x - 9, y - 13, 18, 28, "#ffcf8a40", 2],
      ["glow", x, y + 5, f * 2.2, "#ffe9b0", 0.9 * flicker],
      ["poly", "#ff9a3c", x - f * 0.38, y + 9, x, y + 10 - f * 1.5 * flicker, x + f * 0.38, y + 9, x, y + 12],
      ["poly", "#fff3c4", x - f * 0.18, y + 9.5, x, y + 10 - f * 0.8 * flicker, x + f * 0.18, y + 9.5, x, y + 11],
      ["line", x - 9, y - 13, x - 9, y + 15, "#4a3c30", 1.5], ["line", x + 9, y - 13, x + 9, y + 15, "#4a3c30", 1.5],
      ["rect", x - 12, y + 14, 24, 6, "#4a3c30", 2],
    ];
  }

  function draw(s) {
    var x = s.hero.x + 2, y = s.hero.y + 2, light = s.left / s.full;
    var flicker = 0.93 + Math.sin(s.t * 0.31) * 0.04 + Math.sin(s.t * 0.117) * 0.03;
    // Every light in the maze: the lantern, which reaches less far as it burns down, the lamps, the gate and the fireflies.
    var lamps = [{ x: x, y: y, high: 3.2, colour: FLAME, reach: 16 + light * 30, power: 2.1 * flicker }];
    lamps.push({ x: s.gate.x - 1, y: s.gate.y + T / 2, high: 5.5, colour: GATE, reach: 26, power: 1.2 });
    var things = [{ x: s.gate.x - 0.5, y: s.gate.y + T / 2, see: ARCH }];
    s.lamps.forEach(function (l) {
      lamps.push({ x: l.x, y: l.y, high: 3.75, colour: LAMPS[l.kind], reach: 27, power: 1.5 });
      things.push({ x: l.x, y: l.y, see: POSTS[l.kind] });
    });
    s.flies.forEach(function (f, i) {
      var high = 2.8 + Math.sin(s.t * 0.05 + i * 2) * 0.5, fx = f.x + Math.sin(s.t * 0.021 + i) * 1.2, fy = f.y + Math.cos(s.t * 0.027 + i) * 1.2;
      var beat = 0.75 + Math.sin(s.t * 0.09 + i * 3) * 0.25;
      lamps.push({ x: fx, y: fy, high: high, colour: FLY, reach: 13, power: beat });
      things.push({ x: fx, y: fy, see: [d3.sprite(0, high, 0, { glow: 1.8, colour: FLY, strength: 0.7 * beat }), d3.sprite(0, high, 0, { circle: 0.22, colour: "#fbffe6" })] });
    });
    if (s.shade) {
      var bob = Math.sin(s.t * 0.06) * 0.3, eyes = s.shade.hunting ? "#ff4a6a" : "#b08aff", a = Math.atan2(y - s.shade.y, x - s.shade.x);
      // Two eyes in a body of smoke, turned to the walker.
      var ex = -Math.sin(a) * 0.42, ez = -Math.cos(a) * 0.42;
      things.push({ x: s.shade.x, y: s.shade.y, see: [d3.sprite(0, 2.2 + bob, 0, { glow: 3.4, colour: "#05030f", strength: 1 }), d3.sprite(0, 2.8 + bob, 0, { glow: 2.2, colour: "#05030f", strength: 1 })] });
      things.push({ x: s.shade.x + Math.cos(a) * 0.3, y: s.shade.y + Math.sin(a) * 0.3, see: [-1, 1].map(function (k) { return d3.sprite(ex * k, 3.2 + bob, ez * k, { glow: 0.5, colour: eyes }); }).concat([-1, 1].map(function (k) { return d3.sprite(ex * k, 3.2 + bob, ez * k, { circle: 0.13, colour: "#ffffff" }); })) });
    }
    var out = kit.tiles.look(s.seen, { x: x, y: y, angle: s.angle, height: 3 + Math.sin(s.walked * 0.7) * 0.12 }, {
      width: W, height: H, fov: 75, tall: TALL, heights: { "-": 2.2 }, colours: { "#": "#2b6b3d", "-": "#8d87a6", D: "#7c4e28" }, pictures: PICTURES,
      open: function (hit) { return hit.ch === "D" ? s.ajar : 0; },
      ambient: C.around, lamps: lamps, fog: C.fog, fogStart: T, fogEnd: T * 9,
      sky: C.sky, stars: C.stars, floor: C.floor, shine: C.shine, things: things,
      // Paving, and the moon over the corner where the gate is.
      ground: { " ": PAVING, D: PAVING },
      far: [{ angle: Math.PI / 4, high: 0.42, see: [d3.sprite(0, 0, 0, { glow: 34, colour: C.moon, strength: 0.4 }), d3.sprite(0, 0, 0, { circle: 6.5, colour: C.moon }), d3.sprite(2.2, 1.6, -0.1, { circle: 1.3, colour: d3.tint(C.moon, -0.1) }), d3.sprite(-2, -1.8, -0.1, { circle: 1.8, colour: d3.tint(C.moon, -0.08) })] }],
    }).concat(lantern(s, light, flicker));
    return kit.fx.draw(s, s.chart ? out.concat(chart(s)) : out);
  }

  // The game's own player, for "Watch a demo": it knows the way, turns to the next cell of it and walks.
  function bot(s) {
    var x = s.hero.x + 2, y = s.hero.y + 2;
    var way = kit.path.find(s.map.cols, s.map.rows, [cell(x), cell(y)], [s.gate.cx, s.gate.cy], wall(s));
    if (!way || !way.length) return { up: true };
    var off = Math.atan2((way[0][1] + 0.5) * T - y, (way[0][0] + 0.5) * T - x) - s.angle;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    return { left: off < -0.1, right: off > 0.1, up: Math.abs(off) < 0.6 };
  }

  return { width: W, height: H, controls: ["left", "right", "up", "down", "a"], action: "Map", pointer: true, help: "Up walks, left and right turn, or drag the view. Find the gate before the lantern goes out.", start: start, step: step, draw: draw, bot: bot };
}
