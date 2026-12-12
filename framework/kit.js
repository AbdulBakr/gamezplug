// The game kit: small pure helpers every game gets as `ctx.kit`. Nothing here touches the page, a timer, the clock or
// the network, so a game that uses the kit stays a pure function the checker can replay. The runtime (runtime.js) and
// the checker (check.ts) both load this file, so a game sees the same kit in the card, in the browser and in CI.
(function (root) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  /** Whether two boxes { x, y, w, h } overlap. */
  function overlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  /** Whether a circle touches a box. */
  function circleBox(cx, cy, r, b) {
    var nx = clamp(cx, b.x, b.x + b.w);
    var ny = clamp(cy, b.y, b.y + b.h);
    return dist(cx, cy, nx, ny) <= r;
  }
  /** A grid of `w` by `h` cells, each `fill` (rows first: grid[y][x]). */
  function grid(w, h, fill) {
    var out = [];
    for (var y = 0; y < h; y++) {
      var row = [];
      for (var x = 0; x < w; x++) row.push(fill);
      out.push(row);
    }
    return out;
  }
  /** A whole number from lo to hi (both included), from the runtime's rand. */
  function int(rand, lo, hi) {
    return lo + Math.floor(rand() * (hi - lo + 1));
  }
  function pick(rand, list) {
    return list[Math.floor(rand() * list.length)];
  }
  /** A shuffled copy of the list (Fisher-Yates), from the runtime's rand. */
  function shuffle(rand, list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  }
  /** Steps in a number of seconds: a step is 1/60 of a second. */
  function steps(seconds) {
    return Math.round(seconds * 60);
  }
  /** A countdown kept in the state: timer(s, "t", 30) starts it, tick(s, "t") counts it down and says when it ran out. */
  function timer(state, key, seconds) {
    state[key] = steps(seconds);
    return state;
  }
  function tick(state, key) {
    if (state[key] > 0) state[key]--;
    return state[key] === 0;
  }
  /** The seconds left on a countdown, for the HUD: state.time = kit.secondsLeft(state, "t"). */
  function secondsLeft(state, key) {
    return Math.ceil((state[key] || 0) / 60);
  }

  // Shapes, as draw(state) returns them. These only build the lists; the runtime paints them.
  var shape = {
    rect: function (x, y, w, h, colour, radius) {
      return radius ? ["rect", x, y, w, h, colour, radius] : ["rect", x, y, w, h, colour];
    },
    circle: function (x, y, r, colour) {
      return ["circle", x, y, r, colour];
    },
    line: function (x1, y1, x2, y2, colour, width) {
      return ["line", x1, y1, x2, y2, colour, width || 1];
    },
    poly: function (colour, points) {
      return ["poly", colour].concat(points);
    },
    text: function (x, y, text, colour, size, align) {
      return ["text", x, y, String(text), colour, size || 10, align || "center"];
    },
    /** A bar that fills from the left: a track and a fill, `t` from 0 to 1. */
    bar: function (x, y, w, h, t, colour, track) {
      return [
        ["rect", x, y, w, h, track || "line", h / 2],
        ["rect", x, y, Math.max(0, Math.min(1, t)) * w, h, colour || "a1", h / 2],
      ];
    },
    /** A panel with a line of text in the middle: a message on the board. */
    banner: function (x, y, w, h, text, fill, ink, size) {
      return [
        ["rect", x, y, w, h, fill || "card", 6],
        ["text", x + w / 2, y + h / 2, String(text), ink || "fg", size || 12],
      ];
    },
  };

  var kit = {
    version: 1,
    clamp: clamp,
    lerp: lerp,
    dist: dist,
    overlap: overlap,
    circleBox: circleBox,
    grid: grid,
    int: int,
    pick: pick,
    shuffle: shuffle,
    steps: steps,
    timer: timer,
    tick: tick,
    secondsLeft: secondsLeft,
    shape: shape,
  };
  root.GamesKit = Object.freeze(kit);
})(typeof globalThis !== "undefined" ? globalThis : this);
