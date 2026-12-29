// The game runtime: runs a game.js in a page. A game is `function game(ctx)` that returns its size, its controls and
// three pure functions, start(rand), step(state, input, rand) and draw(state) (framework/README.md). The runtime owns
// everything else: the frame loop (60 steps a second), the keyboard and the touch pad, the painting, and the reusable
// components around the board: score, best score, level, lives, timer, progress bar, status line, pause, restart and
// the way back to the directory, and the sound and screen shake a game asks for with kit.sfx and kit.fx. A game never
// touches the page, a timer, the clock or the network.
//
// Adapted from the BizPlug activities runtime (github.com/msg2ai/bizplug-plugins, activities/runtime.js, MIT), so a
// BizPlug game runs here unchanged.
//
//   GamesRuntime.instance(factory, mode, data, brand)   the game's object, checked, or null
//   GamesRuntime.brand(data)               whose game it is, as plain data a game may read (or null)
//   GamesRuntime.svg(shapes)               what draw returned, as SVG markup (pure: also runs in Node)
//   GamesRuntime.player(el, options)       a playable game in an element; returns { destroy, restart }
//                                         options.root: an element around the parts, when a layout moves them
(function (root) {
  "use strict";

  var kit = root.GamesKit;
  var TOKENS = { fg: 1, muted: 1, a1: 1, a2: 1, bg: 1, ink: 1, card: 1, card2: 1, line: 1 };
  var PAD = ["left", "up", "down", "right", "a"];
  var WAYS = ["left", "up", "down", "right"];
  // What a game may ask for besides: a second action button, and a stick to move with in place of the four directions.
  var MORE = ["b", "stick"];
  var HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  var MAX_SHAPES = 4000;
  // A picture a game ships in images/: a data: address the checker and the card built from the image's own bytes.
  var PICTURE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+\/=]+$/;
  // The letters a game with letters: true gets, and the on-screen keyboard for phones.
  var LETTER_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

  function h(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) {
    var n = Number(v);
    return isFinite(n) ? Math.round(n * 100) / 100 : 0;
  }
  /** num() for the stick: cut towards 0, not rounded, so a full push on a slant is never longer than 1. */
  function short(v) {
    return Math.trunc(v * 100) / 100;
  }
  function colour(c) {
    c = String(c || "");
    if (TOKENS[c]) return "var(--" + c + ")";
    return HEX.test(c) ? c : "";
  }
  /** A seeded random number generator (mulberry32): the game's only randomness, so a run can be replayed. */
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- Whose game it is: the brand a host hands a game as plain data (framework/README.md, "Whose game it is"). The game
  // only reads it; the pictures it names are data: addresses the host hands over with it (player options: images).
  var BRAND_MAX = 4000;
  var BRAND_COLOURS = ["a1", "a2", "ink", "bg", "fg"];
  function brandText(v, n) {
    return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n) : "";
  }
  function brandPicture(v) {
    return typeof v === "string" && /^[a-z0-9-]{1,32}$/.test(v) ? v : null;
  }
  /**
   * A copy of what a host said about whose game this is, holding only what a game may read: name (60 characters),
   * tagline (60), colours (a1, a2, ink, bg, fg: #rrggbb only), logo (a picture's name) and up to 12 sponsors, each a
   * name (40), an optional logo and a ratio (0.25 to 5). Everything else is dropped and a bad value is left out. Null
   * when there is nothing usable (a name, a logo, a sponsor or a colour).
   */
  function brand(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    var js;
    try {
      js = JSON.stringify(v);
    } catch (e) {
      return null;
    }
    if (typeof js !== "string" || js.length > BRAND_MAX) return null;
    var b = JSON.parse(js), out = { name: brandText(b.name, 60), tagline: brandText(b.tagline, 60), colours: {}, logo: brandPicture(b.logo), sponsors: [] }, i, c, sp, name;
    c = b.colours;
    if (c && typeof c === "object") for (i = 0; i < BRAND_COLOURS.length; i++) if (/^#[0-9a-f]{6}$/i.test(String(c[BRAND_COLOURS[i]] || ""))) out.colours[BRAND_COLOURS[i]] = String(c[BRAND_COLOURS[i]]);
    if (b.sponsors && typeof b.sponsors.length === "number") for (i = 0; i < Math.min(12, b.sponsors.length); i++) {
      sp = b.sponsors[i];
      if (!sp || typeof sp !== "object") continue;
      name = brandText(sp.name, 40);
      if (name) out.sponsors.push({ name: name, logo: brandPicture(sp.logo), ratio: isFinite(Number(sp.ratio)) && Number(sp.ratio) > 0 ? Math.min(5, Math.max(0.25, Number(sp.ratio))) : 1 });
    }
    return out.name || out.logo || out.sponsors.length || Object.keys(out.colours).length ? out : null;
  }

  /** The game's object for this mode, with its size and controls cleaned, or null when it does not start. */
  function instance(factory, mode, data, brandData) {
    if (typeof factory !== "function") return null;
    try {
      var g = factory({ mode: mode === "light" ? "light" : "dark", kit: kit, data: typeof data === "string" ? data : "", brand: brand(brandData) });
      if (!g || typeof g.start !== "function" || typeof g.step !== "function" || typeof g.draw !== "function") return null;
      g.width = Math.min(480, Math.max(64, Number(g.width) || 240));
      g.height = Math.min(640, Math.max(64, Number(g.height) || 320));
      g.controls = (Array.isArray(g.controls) ? g.controls : PAD).filter(function (k) {
        return PAD.indexOf(k) >= 0 || MORE.indexOf(k) >= 0;
      });
      // The stick takes the place of the four directions, and typed letters take the keys of the second button.
      if (g.controls.indexOf("stick") >= 0) g.controls = ["stick"].concat(g.controls.filter(function (k) { return k !== "stick" && WAYS.indexOf(k) < 0; }));
      if (g.letters === true) g.controls = g.controls.filter(function (k) { return k !== "b"; });
      g.action = String(g.action || "Action").slice(0, 12);
      g.action2 = String(g.action2 || "Action 2").slice(0, 12);
      g.help = String(g.help || "").slice(0, 300);
      g.pointer = g.pointer === true;
      g.letters = g.letters === true;
      // A game that takes letters gets a keyboard on screen for phones, unless it draws its own letters to tap.
      g.keyboard = g.letters && g.keyboard !== false;
      return g;
    } catch (e) {
      return null;
    }
  }

  var gradIds = 0;
  /** A colour with no opacity at all, for the far end of a glow. */
  function clearOf(f) {
    var m = /^#([0-9a-f]{3,8})$/i.exec(f);
    if (!m || m[1].length === 5 || m[1].length === 7) return "rgba(0,0,0,0)";
    var x = m[1].length <= 4 ? m[1].slice(0, 3).replace(/./g, "$&$&") : m[1].slice(0, 6);
    return "#" + x + "00";
  }
  function unit(v, dflt) {
    var n = Number(v);
    return isFinite(n) ? Math.min(1, Math.max(0, n)) : dflt;
  }
  /** The day number of a date on the player's own calendar: days since 1 January 2000 (kit.days). */
  function dayNumber(d) {
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2000, 0, 1)) / 86400000);
  }

  /** What draw(state) returned, as SVG markup: the first frame, the pictures and the checker. `pics`: the game's images. */
  function svg(list, pics) {
    var out = "";
    (Array.isArray(list) ? list : []).slice(0, MAX_SHAPES).forEach(function (c) {
      if (!Array.isArray(c)) return;
      var f;
      if (c[0] === "rect" && (f = colour(c[5]))) {
        out += '<rect x="' + num(c[1]) + '" y="' + num(c[2]) + '" width="' + Math.max(0, num(c[3])) + '" height="' + Math.max(0, num(c[4])) + '"' + (c[6] ? ' rx="' + num(c[6]) + '"' : "") + ' style="fill:' + f + '"/>';
      } else if (c[0] === "circle" && (f = colour(c[4]))) {
        out += '<circle cx="' + num(c[1]) + '" cy="' + num(c[2]) + '" r="' + Math.max(0, num(c[3])) + '" style="fill:' + f + '"/>';
      } else if (c[0] === "glow" && (f = colour(c[4]))) {
        var gid = "g-glow-" + ++gradIds;
        out += '<radialGradient id="' + gid + '"><stop offset="0" style="stop-color:' + f + '"/><stop offset="1" style="stop-color:' + f + ';stop-opacity:0"/></radialGradient><circle cx="' + num(c[1]) + '" cy="' + num(c[2]) + '" r="' + Math.max(0, num(c[3])) + '" style="fill:url(#' + gid + ");opacity:" + unit(c[5], 1) + '"/>';
      } else if (c[0] === "grad" && (f = colour(c[5])) && colour(c[6])) {
        var lid = "g-grad-" + ++gradIds;
        out += '<linearGradient id="' + lid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + f + '"/><stop offset="1" style="stop-color:' + colour(c[6]) + '"/></linearGradient><rect x="' + num(c[1]) + '" y="' + num(c[2]) + '" width="' + Math.max(0, num(c[3])) + '" height="' + Math.max(0, num(c[4])) + '"' + (c[7] ? ' rx="' + num(c[7]) + '"' : "") + ' style="fill:url(#' + lid + ')"/>';
      } else if (c[0] === "image" && pics && Object.prototype.hasOwnProperty.call(pics, c[1]) && PICTURE.test(pics[c[1]]) && c.length < 11) {
        out += '<image href="' + pics[c[1]] + '" x="' + num(c[2]) + '" y="' + num(c[3]) + '" width="' + Math.max(0, num(c[4])) + '" height="' + Math.max(0, num(c[5])) + '" preserveAspectRatio="none"' + (unit(c[6], 1) < 1 ? ' opacity="' + unit(c[6], 1) + '"' : "") + "/>";
      } else if (c[0] === "three" && kit && kit.three) {
        // Before Play a 3D view is shown as flat faces; the board paints it by WebGL once it is on the page.
        var tv = kit.three.read(c);
        if (tv) out += '<svg x="' + num(tv.x) + '" y="' + num(tv.y) + '" width="' + num(tv.w) + '" height="' + num(tv.h) + '" viewBox="' + num(tv.x) + " " + num(tv.y) + " " + num(tv.w) + " " + num(tv.h) + '">' + svg(kit.three.shapes(c, { max: 1500 }), pics) + "</svg>";
      } else if (c[0] === "poly" && (f = colour(c[1]))) {
        var pts = c.slice(2).map(num);
        if (pts.length < 6) return;
        var ps = [];
        for (var i = 0; i + 1 < pts.length; i += 2) ps.push(pts[i] + "," + pts[i + 1]);
        out += '<polygon points="' + ps.join(" ") + '" style="fill:' + f + '"/>';
      } else if (c[0] === "line" && (f = colour(c[5]))) {
        out += '<line x1="' + num(c[1]) + '" y1="' + num(c[2]) + '" x2="' + num(c[3]) + '" y2="' + num(c[4]) + '" style="stroke:' + f + ";stroke-width:" + Math.max(0.5, num(c[6]) || 1) + ';stroke-linecap:round"/>';
      } else if (c[0] === "text" && (f = colour(c[4]))) {
        var al = { left: "start", right: "end" }[c[6]] || "middle";
        out += '<text x="' + num(c[1]) + '" y="' + num(c[2]) + '" text-anchor="' + al + '" dominant-baseline="middle" style="fill:' + f + ";font:700 " + Math.max(4, num(c[5]) || 10) + 'px var(--game-font)">' + h(String(c[3]).slice(0, 60)) + "</text>";
      }
    });
    return out;
  }

  // ---- The reusable components around the board ----

  var ICON = {
    left: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 4v12L5 10z"/></svg>',
    right: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4v12l8-6z"/></svg>',
    up: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 13h12L10 5z"/></svg>',
    down: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7h12l-6 8z"/></svg>',
    play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4v12l10-6z"/></svg>',
    pause: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z"/></svg>',
    restart: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10a6 6 0 1 0 2-4.5"/><path d="M4 3v4h4"/></svg>',
    sound: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13 7.5a4 4 0 0 1 0 5M15.5 5a7.5 7.5 0 0 1 0 10"/></svg>',
    mute: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3V5L6 8z"/><path d="M13.5 8l4 4M17.5 8l-4 4"/></svg>',
    back: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l-6 6 6 6"/></svg>',
    full: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/></svg>',
    unfull: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v4H3M17 7h-4V3M13 17v-4h4M3 13h4v4"/></svg>',
    erase: '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v12H7l-5-6z"/><path d="M10 8l4 4M14 8l-4 4"/></svg>',
  };
  var PAD_NAME = { left: "Left", right: "Right", up: "Up", down: "Down" };

  /** The heads-up display: score, best and whichever of level, lives, timer and status the state has. */
  function hud(s, best) {
    s = s || {};
    var out = '<div class="g-stat"><span>Score</span><b>' + h(num(s.score)) + "</b></div>";
    if (s.level !== undefined) out += '<div class="g-stat"><span>Level</span><b>' + h(num(s.level)) + "</b></div>";
    if (s.lives !== undefined) {
      var n = Math.max(0, Math.min(9, Math.floor(num(s.lives))));
      out += '<div class="g-stat g-lives" aria-label="' + n + ' lives"><span>Lives</span><b>' + (n ? new Array(n + 1).join('<i class="g-life"></i>') : "0") + "</b></div>";
    }
    if (s.time !== undefined) {
      var t = Math.max(0, Math.floor(num(s.time)));
      out += '<div class="g-stat g-timer' + (t <= 5 ? " low" : "") + '"><span>Time</span><b>' + Math.floor(t / 60) + ":" + ("0" + (t % 60)).slice(-2) + "</b></div>";
    }
    out += '<div class="g-stat g-best"><span>Best</span><b>' + (best ? h(best) : "–") + "</b></div>";
    return out;
  }
  function progress(s) {
    var p = s && s.progress !== undefined ? Math.max(0, Math.min(1, num(s.progress))) : null;
    return p === null ? "" : '<div class="g-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(p * 100) + '"><i style="width:' + (p * 100).toFixed(1) + '%"></i></div>';
  }

  var KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", A: "left", D: "right", W: "up", S: "down", " ": "a", Enter: "a", x: "a", X: "a", z: "a", Z: "a" };

  // ---- Sound: made in the browser from a few notes, so there are no files to load or check ----
  //
  // A note is [wave, from Hz, to Hz, starts at (s), lasts (s), loudness]. "noise" is filtered noise at that pitch.
  var NOTES = {
    blip: [["square", 520, 620, 0, 0.06, 0.25]],
    tick: [["square", 900, 900, 0, 0.025, 0.15]],
    coin: [["square", 988, 988, 0, 0.07, 0.22], ["square", 1319, 1319, 0.07, 0.16, 0.22]],
    jump: [["triangle", 260, 620, 0, 0.16, 0.5]],
    shoot: [["sawtooth", 880, 180, 0, 0.12, 0.2]],
    hit: [["noise", 900, 300, 0, 0.14, 0.5], ["square", 180, 70, 0, 0.16, 0.3]],
    boom: [["noise", 500, 60, 0, 0.45, 0.7], ["sine", 120, 40, 0, 0.4, 0.6]],
    power: [["square", 392, 392, 0, 0.08, 0.2], ["square", 523, 523, 0.07, 0.08, 0.2], ["square", 659, 659, 0.14, 0.08, 0.2], ["square", 784, 784, 0.21, 0.18, 0.2]],
    win: [["triangle", 523, 523, 0, 0.13, 0.45], ["triangle", 659, 659, 0.12, 0.13, 0.45], ["triangle", 784, 784, 0.24, 0.13, 0.45], ["triangle", 1047, 1047, 0.36, 0.4, 0.45]],
    lose: [["triangle", 392, 370, 0, 0.18, 0.45], ["triangle", 330, 311, 0.17, 0.18, 0.45], ["triangle", 262, 196, 0.34, 0.45, 0.45]],
  };
  // The drums of a tune (kit.music: kick, snare, hat). Not sounds a game can ask for by name.
  var DRUMS = {
    "-1": [["sine", 150, 45, 0, 0.14, 0.7]],
    "-2": [["noise", 2400, 900, 0, 0.11, 0.4], ["triangle", 220, 140, 0, 0.07, 0.25]],
    "-3": [["noise", 9000, 7000, 0, 0.04, 0.16]],
  };
  var SOUND_KEY = "gamezplug-sound";
  var audio = null; // { ctx, out, noise }: one for the page, made after the player's first press

  function soundPref() {
    try {
      return root.localStorage.getItem(SOUND_KEY) !== "off";
    } catch (e) {
      return true;
    }
  }
  function saveSoundPref(on) {
    try {
      root.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch (e) {
      /* not kept in this frame */
    }
  }
  /** Starts the audio, from a press (browsers keep a page silent until one). */
  function wakeAudio() {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audio) {
        var ctx = new AC();
        var out = ctx.createGain();
        out.gain.value = 0.35;
        out.connect(ctx.destination);
        var buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
        var d = buf.getChannelData(0);
        var r = seeded(5);
        for (var i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
        audio = { ctx: ctx, out: out, noise: buf };
      }
      if (audio.ctx.state === "suspended") {
        var p = audio.ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {
      audio = null;
    }
  }
  function playSound(name, pitch, at, drum) {
    var notes = drum ? DRUMS[drum] : Object.prototype.hasOwnProperty.call(NOTES, name) ? NOTES[name] : null;
    if (!audio || !notes || audio.ctx.state !== "running") return;
    pitch = Math.min(2, Math.max(0.5, Number(pitch) || 1));
    try {
      var ctx = audio.ctx;
      notes.forEach(function (n) {
        var t = (at || ctx.currentTime) + n[3];
        var src;
        var last;
        if (n[0] === "noise") {
          src = ctx.createBufferSource();
          src.buffer = audio.noise;
          last = ctx.createBiquadFilter();
          last.type = "lowpass";
          last.frequency.setValueAtTime(n[1] * pitch, t);
          last.frequency.exponentialRampToValueAtTime(Math.max(20, n[2] * pitch), t + n[4]);
          src.connect(last);
        } else {
          src = last = ctx.createOscillator();
          src.type = n[0];
          src.frequency.setValueAtTime(n[1] * pitch, t);
          src.frequency.exponentialRampToValueAtTime(Math.max(20, n[2] * pitch), t + n[4]);
        }
        var env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(n[5], t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.0001, t + n[4]);
        last.connect(env);
        env.connect(audio.out);
        src.start(t);
        src.stop(t + n[4] + 0.02);
      });
    } catch (e) {
      /* a sound that cannot play is skipped */
    }
  }

  var TUNE_WAVES = { triangle: 1, square: 1, sawtooth: 1, sine: 1 };
  /** One note of a tune: a plain tone with a soft start and end. */
  function tone(wave, hz, at, secs, loud) {
    try {
      var ctx = audio.ctx;
      var osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(hz, at);
      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud), at + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, at + secs);
      osc.connect(env);
      env.connect(audio.out);
      osc.start(at);
      osc.stop(at + secs + 0.02);
    } catch (e) {
      /* a note that cannot play is skipped */
    }
  }

  // ---- 3D by WebGL: paints a kit.three view ----
  //
  // The shaders below are the runtime's own and are the same for every game: a game gives a view's numbers, colours
  // and picture names (kit.three), never code for the graphics card. A view is drawn on a hidden WebGL canvas and
  // copied onto the board at its place in the list of shapes. Where WebGL is missing, or is lost while a game runs,
  // the board paints kit.three.shapes(view) instead: the same scene as flat faces.

  var THREE_SHADOW = 1024;
  var THREE_PIXELS = 1600000;
  var THREE_VS = [
    "attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUv; attribute vec3 aCol;",
    "uniform mat4 uModel; uniform mat3 uNormal; uniform mat4 uViewProj;",
    "varying vec3 vPos; varying vec3 vNor; varying vec2 vUv; varying vec3 vCol;",
    "void main() {",
    "  vec4 w = uModel * vec4(aPos, 1.0);",
    "  vPos = w.xyz; vNor = uNormal * aNor; vUv = aUv; vCol = aCol;",
    "  gl_Position = uViewProj * w;",
    "}",
  ].join("\n");
  var THREE_HEAD = ["#ifdef GL_FRAGMENT_PRECISION_HIGH", "precision highp float;", "#else", "precision mediump float;", "#endif"].join("\n") + "\n";
  var THREE_FS =
    THREE_HEAD +
    [
      "varying vec3 vPos; varying vec3 vNor; varying vec2 vUv; varying vec3 vCol;",
      "uniform vec3 uEye; uniform vec3 uColour; uniform float uAlpha; uniform float uShine; uniform vec3 uGlow;",
      "uniform float uUnlit; uniform float uUseMap; uniform sampler2D uMap; uniform vec2 uRepeat; uniform float uFract;",
      "uniform vec3 uAmbSky; uniform vec3 uAmbGround; uniform vec3 uSunDir; uniform vec3 uSunCol;",
      "uniform vec3 uLampPos[4]; uniform vec3 uLampCol[4]; uniform float uLampReach[4];",
      "uniform vec3 uFogCol; uniform vec2 uFog;",
      "uniform float uShadowOn; uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform vec3 uShadowSet;",
      "float unpack(vec4 c) { return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }",
      "float lit(vec2 uv, float d) { return step(d, unpack(texture2D(uShadow, uv))); }",
      "void main() {",
      "  vec4 base = vec4(uColour * vCol, uAlpha);",
      "  if (uUseMap > 0.5) {",
      "    vec2 uv = vUv * uRepeat;",
      "    if (uFract > 0.5) uv = fract(uv);",
      "    vec4 t = texture2D(uMap, uv);",
      "    if (t.a < 0.5) discard;",
      "    base.rgb *= t.rgb;",
      "  }",
      "  vec3 col = base.rgb;",
      "  if (uUnlit < 0.5) {",
      "    vec3 n = normalize(vNor);",
      "    if (!gl_FrontFacing) n = -n;",
      "    vec3 v = normalize(uEye - vPos);",
      "    vec3 light = mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5);",
      "    vec3 spec = vec3(0.0);",
      "    float e = mix(12.0, 120.0, uShine);",
      "    float ndl = max(dot(n, uSunDir), 0.0);",
      "    float sh = 1.0;",
      "    if (uShadowOn > 0.5 && ndl > 0.0) {",
      "      vec4 sc = uShadowMat * vec4(vPos + n * uShadowSet.x, 1.0);",
      "      vec3 s = sc.xyz * 0.5 + 0.5;",
      "      if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) {",
      "        float d = s.z - uShadowSet.y;",
      "        float px = uShadowSet.z;",
      "        sh = 0.0;",
      "        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sh += lit(s.xy + vec2(float(i), float(j)) * px, d);",
      "        sh /= 9.0;",
      "        vec2 edge = min(s.xy, 1.0 - s.xy);",
      "        sh = mix(1.0, sh, clamp(min(edge.x, edge.y) * 12.0, 0.0, 1.0));",
      "      }",
      "    }",
      "    light += uSunCol * ndl * sh;",
      "    spec += uSunCol * pow(max(dot(n, normalize(uSunDir + v)), 0.0), e) * sh * step(0.0001, ndl);",
      "    for (int k = 0; k < 4; k++) {",
      "      vec3 d = uLampPos[k] - vPos;",
      "      float len = max(length(d), 0.0001);",
      "      float a = clamp(1.0 - len / uLampReach[k], 0.0, 1.0);",
      "      a *= a;",
      "      vec3 l = d / len;",
      "      float nl = max(dot(n, l), 0.0);",
      "      light += uLampCol[k] * nl * a;",
      "      spec += uLampCol[k] * pow(max(dot(n, normalize(l + v)), 0.0), e) * a * step(0.0001, nl);",
      "    }",
      "    col = col * light + spec * uShine;",
      "  }",
      "  col += uGlow;",
      "  float f = uFog.y > uFog.x ? clamp((distance(vPos, uEye) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0) : 0.0;",
      "  col = mix(col, uFogCol, f);",
      "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);",
      "}",
    ].join("\n");
  var THREE_DEPTH_VS = [
    "attribute vec3 aPos; attribute vec2 aUv;",
    "uniform mat4 uModel; uniform mat4 uShadowMat;",
    "varying vec2 vUv;",
    "void main() { vUv = aUv; gl_Position = uShadowMat * (uModel * vec4(aPos, 1.0)); }",
  ].join("\n");
  var THREE_DEPTH_FS =
    THREE_HEAD +
    [
      "varying vec2 vUv;",
      "uniform float uUseMap; uniform sampler2D uMap; uniform vec2 uRepeat; uniform float uFract;",
      "void main() {",
      "  if (uUseMap > 0.5) {",
      "    vec2 uv = vUv * uRepeat;",
      "    if (uFract > 0.5) uv = fract(uv);",
      "    if (texture2D(uMap, uv).a < 0.5) discard;",
      "  }",
      "  vec4 e = fract(gl_FragCoord.z * vec4(1.0, 255.0, 65025.0, 16581375.0));",
      "  e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0);",
      "  gl_FragColor = e;",
      "}",
    ].join("\n");

  function m4mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }

  /**
   * A painter of kit.three views for one player, or null where there is no WebGL. `picEls`: the game's pictures.
   * draw(c2, view, dpr, rgbOf) paints a view (as kit.three.read gave it) onto the 2D context and says whether it
   * did; free() gives the graphics card's memory back.
   */
  function threePainter(picEls) {
    var cv, gl;
    var opts = { alpha: true, depth: true, antialias: true, premultipliedAlpha: true, stencil: false, preserveDrawingBuffer: false };
    try {
      cv = document.createElement("canvas");
      cv.width = cv.height = 16;
      gl = cv.getContext("webgl", opts) || cv.getContext("experimental-webgl", opts);
    } catch (e) {
      gl = null;
    }
    if (!gl) return null;
    var lost = false;
    var broken = false;
    var S = null;
    cv.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      lost = true;
      S = null;
    });
    cv.addEventListener("webglcontextrestored", function () {
      lost = false;
    });

    function program(vs, fs, attrs) {
      var p = gl.createProgram();
      [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ].forEach(function (x) {
        var s = gl.createShader(x[0]);
        gl.shaderSource(s, x[1]);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("shader: " + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      });
      attrs.forEach(function (a, i) {
        if (a) gl.bindAttribLocation(p, i, a);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("program: " + gl.getProgramInfoLog(p));
      var u = {};
      return {
        p: p,
        u: function (name) {
          if (!(name in u)) u[name] = gl.getUniformLocation(p, name);
          return u[name];
        },
      };
    }
    function init() {
      var s = { tick: 0, geos: new WeakMap(), live: [], points: 0, tex: {}, bound: null, shadow: null };
      s.main = program(THREE_VS, THREE_FS, ["aPos", "aNor", "aUv", "aCol"]);
      s.depth = program(THREE_DEPTH_VS, THREE_DEPTH_FS, ["aPos", null, "aUv"]);
      s.aniso = gl.getExtension("EXT_texture_filter_anisotropic");
      s.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
      // A white dot stands in where a mesh has no picture and where there are no shadows.
      s.white = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, s.white);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      // Shadows need exact depths: only where the graphics card works in high precision.
      var hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (hp && hp.precision > 0) {
        var tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, THREE_SHADOW, THREE_SHADOW, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, THREE_SHADOW, THREE_SHADOW);
        var fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) s.shadow = { fb: fb, tex: tex };
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      return s;
    }
    function buffer(kind, data) {
      var b = gl.createBuffer();
      gl.bindBuffer(kind, b);
      gl.bufferData(kind, data, gl.STATIC_DRAW);
      return b;
    }
    function drop(e) {
      e.ok = false;
      S.points -= e.points;
      [e.pos, e.nor, e.uv, e.col, e.idx].forEach(function (b) {
        if (b) gl.deleteBuffer(b);
      });
    }
    /** Geometries no view has asked for in a while leave the graphics card. */
    function sweep(age) {
      S.live = S.live.filter(function (e) {
        if (S.tick - e.used <= age) return true;
        drop(e);
        return false;
      });
    }
    function geoOf(g) {
      var e = S.geos.get(g);
      if (e && e.ok) {
        e.used = S.tick;
        return e;
      }
      if (S.points > 1500000 || S.live.length > 1500) sweep(1);
      e = {
        ok: true, used: S.tick, n: g.i.length, points: g.p.length / 3,
        pos: buffer(gl.ARRAY_BUFFER, new Float32Array(g.p)),
        nor: buffer(gl.ARRAY_BUFFER, new Float32Array(g.n)),
        uv: buffer(gl.ARRAY_BUFFER, new Float32Array(g.uv)),
        col: g.c ? buffer(gl.ARRAY_BUFFER, new Float32Array(g.c)) : null,
        idx: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i)),
      };
      S.bound = null;
      S.points += e.points;
      S.geos.set(g, e);
      S.live.push(e);
      return e;
    }
    function bind(e) {
      if (S.bound === e) return;
      S.bound = e;
      gl.bindBuffer(gl.ARRAY_BUFFER, e.pos);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, e.nor);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, e.uv);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
      if (e.col) {
        gl.bindBuffer(gl.ARRAY_BUFFER, e.col);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
      } else {
        gl.disableVertexAttribArray(3);
        gl.vertexAttrib3f(3, 1, 1, 1);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e.idx);
    }
    /** A picture as a texture, once it has loaded; null until then, and for a name the game does not have. */
    function texOf(name) {
      if (!name || !Object.prototype.hasOwnProperty.call(picEls, name)) return null;
      if (S.tex[name]) return S.tex[name];
      var im = picEls[name];
      if (!im.complete || !im.naturalWidth || im.naturalWidth > S.maxTex || im.naturalHeight > S.maxTex) return null;
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      } catch (e) {
        gl.deleteTexture(t);
        return null;
      }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      var two = function (n) {
        return (n & (n - 1)) === 0;
      };
      var pot = two(im.naturalWidth) && two(im.naturalHeight);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (pot) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (S.aniso) gl.texParameterf(gl.TEXTURE_2D, S.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(S.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1));
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      return (S.tex[name] = { t: t, pot: pot });
    }
    /** What a mesh's picture needs set, the same for both programs. */
    function useMap(P, m) {
      var t = m.m.map ? texOf(m.m.map) : null;
      gl.uniform1f(P.u("uUseMap"), t ? 1 : 0);
      gl.bindTexture(gl.TEXTURE_2D, t ? t.t : S.white);
      if (!t) return;
      gl.uniform2f(P.u("uRepeat"), m.m.ru, m.m.rv);
      gl.uniform1f(P.u("uFract"), t.pot ? 0 : 1);
    }
    function cull(m) {
      if (m.m.two) gl.disable(gl.CULL_FACE);
      else {
        gl.enable(gl.CULL_FACE);
        gl.frontFace(m.flip ? gl.CCW : gl.CW);
      }
    }

    function draw(c2, f, dpr, rgbOf) {
      if (lost || broken || gl.isContextLost()) return false;
      if (!S) S = init();
      S.tick++;
      if (S.tick % 120 === 0) sweep(240);
      var scale = Math.min(dpr, Math.sqrt(THREE_PIXELS / (f.w * f.h)));
      var pw = Math.max(1, Math.round(f.w * scale)), ph = Math.max(1, Math.round(f.h * scale));
      if (cv.width < pw || cv.height < ph) {
        cv.width = Math.max(cv.width, pw);
        cv.height = Math.max(cv.height, ph);
      }
      var cam = f.cam;
      var solid = [], clear = [];
      f.meshes.forEach(function (m) {
        if (m.m.alpha <= 0) return;
        (m.m.alpha < 1 ? clear : solid).push(m);
      });
      // See-through meshes are painted last, the farthest first.
      var V = f.view;
      var deep = function (m) {
        return V[2] * m.at[0] + V[6] * m.at[1] + V[10] * m.at[2] + V[14];
      };
      clear.sort(function (a, b) {
        return deep(b) - deep(a);
      });
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);

      // The sun's shadows: the scene's depths as the sun sees them, kept in a texture.
      var sun = f.sun;
      var shadowMat = null;
      if (sun && sun.shadow && S.shadow) {
        var L = sun.from, sh = sun.shadow;
        var F = [-L[0], -L[1], -L[2]];
        var up = Math.abs(L[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
        var R = [up[1] * F[2] - up[2] * F[1], up[2] * F[0] - up[0] * F[2], up[0] * F[1] - up[1] * F[0]];
        var rl = Math.sqrt(R[0] * R[0] + R[1] * R[1] + R[2] * R[2]) || 1;
        R = [R[0] / rl, R[1] / rl, R[2] / rl];
        var U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
        var size = sh.size, zr = size * 4, texel = (2 * size) / THREE_SHADOW;
        // The middle moves a whole dot of the shadow texture at a time, so shadows do not shimmer as it moves.
        var cx = Math.round((sh.x * R[0] + sh.y * R[1] + sh.z * R[2]) / texel) * texel;
        var cy = Math.round((sh.x * U[0] + sh.y * U[1] + sh.z * U[2]) / texel) * texel;
        var cz = sh.x * F[0] + sh.y * F[1] + sh.z * F[2];
        shadowMat = new Float32Array([R[0] / size, U[0] / size, F[0] / zr, 0, R[1] / size, U[1] / size, F[1] / zr, 0, R[2] / size, U[2] / size, F[2] / zr, 0, -cx / size, -cy / size, -cz / zr, 1]);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, S.white);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, S.shadow.fb);
        gl.viewport(0, 0, THREE_SHADOW, THREE_SHADOW);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.CULL_FACE);
        var D = S.depth;
        gl.useProgram(D.p);
        gl.uniformMatrix4fv(D.u("uShadowMat"), false, shadowMat);
        gl.uniform1i(D.u("uMap"), 0);
        solid.forEach(function (m) {
          if (m.m.unlit) return;
          gl.uniformMatrix4fv(D.u("uModel"), false, m.mat);
          useMap(D, m);
          var e = geoOf(m.g);
          bind(e);
          gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_SHORT, 0);
        });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      gl.viewport(0, 0, pw, ph);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var P = S.main;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u("uViewProj"), false, m4mul(f.proj, f.view));
      gl.uniform3f(P.u("uEye"), cam.x, cam.y, cam.z);
      gl.uniform3fv(P.u("uAmbSky"), rgbOf(f.amb[0]));
      gl.uniform3fv(P.u("uAmbGround"), rgbOf(f.amb[1]));
      var sc = sun ? rgbOf(sun.colour) : [0, 0, 0];
      var sp = sun ? sun.power : 0;
      gl.uniform3fv(P.u("uSunDir"), sun ? sun.from : [0, 1, 0]);
      gl.uniform3f(P.u("uSunCol"), sc[0] * sp, sc[1] * sp, sc[2] * sp);
      var lp = new Float32Array(12), lc = new Float32Array(12), lr = new Float32Array([1, 1, 1, 1]);
      f.lamps.forEach(function (l, i) {
        var c = rgbOf(l[3]);
        lp.set([l[0], l[1], l[2]], i * 3);
        lc.set([c[0] * l[5], c[1] * l[5], c[2] * l[5]], i * 3);
        lr[i] = l[4];
      });
      gl.uniform3fv(P.u("uLampPos[0]"), lp);
      gl.uniform3fv(P.u("uLampCol[0]"), lc);
      gl.uniform1fv(P.u("uLampReach[0]"), lr);
      gl.uniform3fv(P.u("uFogCol"), f.fog ? rgbOf(f.fog[0]) : [0, 0, 0]);
      gl.uniform2f(P.u("uFog"), f.fog ? f.fog[1] : 0, f.fog ? f.fog[2] : 0);
      gl.uniform1i(P.u("uMap"), 0);
      gl.uniform1i(P.u("uShadow"), 1);
      gl.uniform1f(P.u("uShadowOn"), shadowMat ? 1 : 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, shadowMat ? S.shadow.tex : S.white);
      gl.activeTexture(gl.TEXTURE0);
      if (shadowMat) {
        gl.uniformMatrix4fv(P.u("uShadowMat"), false, shadowMat);
        // How far a point is nudged along its normal, how much nearer it is taken to be, and one dot of the texture.
        gl.uniform3f(P.u("uShadowSet"), ((2 * sun.shadow.size) / THREE_SHADOW) * 1.5, 0.0006, 1 / THREE_SHADOW);
      }
      var mesh = function (m) {
        var mt = m.m;
        var c = rgbOf(mt.colour);
        var gw = mt.glow ? rgbOf(mt.glow) : [0, 0, 0];
        gl.uniformMatrix4fv(P.u("uModel"), false, m.mat);
        gl.uniformMatrix3fv(P.u("uNormal"), false, m.nm);
        gl.uniform3f(P.u("uColour"), c[0], c[1], c[2]);
        gl.uniform1f(P.u("uAlpha"), mt.alpha);
        gl.uniform1f(P.u("uShine"), mt.shine);
        gl.uniform3f(P.u("uGlow"), gw[0], gw[1], gw[2]);
        gl.uniform1f(P.u("uUnlit"), mt.unlit ? 1 : 0);
        useMap(P, m);
        cull(m);
        var e = geoOf(m.g);
        bind(e);
        gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_SHORT, 0);
      };
      solid.forEach(mesh);
      if (clear.length) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        clear.forEach(mesh);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      if (gl.isContextLost()) return false;
      c2.drawImage(cv, 0, cv.height - ph, pw, ph, f.x, f.y, f.w, f.h);
      return true;
    }

    return {
      draw: function (c2, f, dpr, rgbOf) {
        try {
          return draw(c2, f, dpr, rgbOf);
        } catch (e) {
          // A graphics card that cannot run this is not asked again: the board paints flat faces from here on.
          broken = true;
          if (root.console) console.warn("[game] 3D by WebGL stopped; painting flat faces instead.", e);
          return false;
        }
      },
      free: function () {
        broken = true;
        S = null;
        try {
          var x = gl.getExtension("WEBGL_lose_context");
          if (x) x.loseContext();
        } catch (e) {
          /* the page lets go of it by itself */
        }
      },
    };
  }

  /**
   * A playable game in `el`. Options: factory (the game function), name, mode ("dark" or "light"), best (a starting
   * best score), onBest(score), onExit() (shows a Back button), onStart() (a game began and its scores are up), onEnd({ score, best, won }), autoplay,
   * saved (what the game kept the last time, given to start), onSave(data) (called when state.save changes), data
   * (the game's data.txt), images ({ name: a data: address }: the game's pictures and the brand's), brand (whose game
   * this is: framework/README.md, "Whose game it is") and webgl: false (3D views are then painted as flat faces, as
   * they are where a device has no WebGL). For a game that talks with the assistant (kit.chat): canAsk() says whether
   * there is a chat to ask in, onAsk(ask) is called once for each question, and reply ({ keep, answer }) is an answer
   * to go on from: the game starts by itself, once, with it. onFull(): what the full-screen button does; the button
   * stays hidden until the page says there is a full screen, with the player's screen({ can, on }).
   */
  function player(el, o) {
    o = o || {};
    var mode = o.mode === "light" ? "light" : "dark";
    var g = instance(o.factory, mode, o.data, o.brand);
    if (!g) {
      el.innerHTML = '<p class="g-note">This game could not start.</p>';
      return { destroy: function () {}, restart: function () {} };
    }
    var best = Number(o.best) || 0;
    // What the game asked to keep (state.save): small plain data, handed back to start(rand, saved) the next time.
    var saved = plain(o.saved);
    // The game's pictures (images/), loaded once, by name; a picture is drawn once it has loaded.
    var pics = {};
    var picEls = {};
    Object.keys(o.images || {}).forEach(function (n) {
      if (!/^[a-z0-9-]{1,32}$/.test(n) || !PICTURE.test(o.images[n])) return;
      pics[n] = o.images[n];
      var im = new Image();
      im.decoding = "async";
      im.src = pics[n];
      picEls[n] = im;
    });
    /** What start gets as its third value: today, on the player's own calendar (o.day: a fixed day, for a preview). */
    var info = function (chat) {
      return { day: Number.isInteger(o.day) ? o.day : dayNumber(new Date()), chat: chat || { on: false, keep: null, answer: null } };
    };
    // An answer from the chat is played once: Restart and Play again begin a new game.
    var reply = o.reply && Array.isArray(o.reply.keep) ? { keep: o.reply.keep, answer: kit.chat.answer(o.reply.answer) } : null;
    var hasBot = typeof g.bot === "function";
    var first;
    try {
      first = g.start(seeded(1), plain(saved), info());
    } catch (e) {
      first = { score: 0 };
    }
    var aspect = g.width + "/" + g.height;
    el.innerHTML =
      '<div class="g-player" data-mode="' + mode + '">' +
      '<div class="g-bar">' +
      (o.onExit ? '<button class="g-icon" data-g="exit" aria-label="Back to the games">' + ICON.back + "</button>" : "") +
      '<div class="g-hud" aria-live="off">' + hud(first, best) + "</div>" +
      '<button class="g-icon" data-g="pause" aria-label="Pause" hidden>' + ICON.pause + "</button>" +
      '<button class="g-icon" data-g="sound" aria-pressed="' + soundPref() + '" aria-label="Sound">' + (soundPref() ? ICON.sound : ICON.mute) + "</button>" +
      '<button class="g-icon" data-g="restart" aria-label="Restart">' + ICON.restart + "</button>" +
      (o.onFull ? '<button class="g-icon" data-g="full" aria-label="Full screen" hidden>' + ICON.full + "</button>" : "") +
      "</div>" +
      '<div class="g-status" aria-live="polite">' + h(first && first.status ? String(first.status).slice(0, 48) : "") + "</div>" +
      '<div class="g-progress-slot">' + progress(first) + "</div>" +
      '<div class="g-stage" tabindex="0" style="aspect-ratio:' + aspect + ";width:min(100%, calc(var(--g-max-h, 560px) * " + g.width + " / " + g.height + '))" aria-label="' + h(o.name || "Game") + ': arrow keys or WASD to move' + (g.controls.indexOf("a") >= 0 ? ", space for " + h(g.action) : "") + (g.controls.indexOf("b") >= 0 ? ", X for " + h(g.action2) : "") + (g.pointer ? ", tap or drag on the board" : "") + (g.letters ? ", type letters, Backspace to erase, Escape to pause" : ", P to pause") + '">' +
      '<svg class="g-frame" viewBox="0 0 ' + g.width + " " + g.height + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + safeFrame(g, first, pics) + "</svg>" +
      '<div class="g-over" data-g="over"><p class="g-final"></p><button class="g-btn g-primary" data-g="play">' + ICON.play + "<span>Play</span></button>" + (hasBot ? '<button class="g-btn g-watch" data-g="watch">Watch a demo</button>' : "") + (g.help ? '<p class="g-help">' + h(g.help) + "</p>" : "") + "</div>" +
      "</div>" +
      (g.keyboard
        ? // A game that takes letters gets a keyboard on screen too (phones have none), with its other keys under it.
          '<div class="g-pad g-pad-letters" aria-label="Keyboard">' +
          LETTER_ROWS.map(function (row, i) {
            return (
              '<div class="g-row">' +
              row
                .split("")
                .map(function (ch) {
                  return '<button class="g-key g-letter" data-letter="' + ch + '">' + ch + "</button>";
                })
                .join("") +
              (i === 2 ? '<button class="g-key g-letter g-erase" data-letter="back" aria-label="Erase">' + ICON.erase + "</button>" : "") +
              "</div>"
            );
          }).join("") +
          (g.controls.length ? '<div class="g-row">' + padKeys() + "</div>" : "") +
          "</div>"
        : g.controls.length
          ? '<div class="g-pad' + (g.controls[0] === "stick" ? " g-pad-stick" : "") + '" aria-label="Controls">' + padKeys() + "</div>"
          : "") +
      "</div>";

    function padKeys() {
      return g.controls
        .map(function (k) {
          if (k === "stick") return '<div class="g-stick" data-stick role="img" aria-label="Move"><i></i></div>';
          var label = k === "a" ? g.action : k === "b" ? g.action2 : "";
          return '<button class="g-key g-key-' + k + '" data-pad="' + k + '" aria-label="' + h(label || PAD_NAME[k]) + '">' + (label ? h(label) : ICON[k]) + "</button>";
        })
        .join("");
    }
    var box = el.querySelector(".g-player");
    var stage = box.querySelector(".g-stage");
    var over = box.querySelector("[data-g=over]");
    var hudEl = box.querySelector(".g-hud");
    var statusEl = box.querySelector(".g-status");
    var progEl = box.querySelector(".g-progress-slot");
    var pauseBtn = box.querySelector("[data-g=pause]");
    var fullBtn = box.querySelector("[data-g=full]");
    var held = { left: false, right: false, up: false, down: false, a: false, b: false, back: false };
    var hit = { left: false, right: false, up: false, down: false, a: false, b: false, back: false };
    // The touch stick: how far it is pushed, and the finger that holds it.
    var stick = { x: 0, y: 0, id: null };
    var hasB = g.controls.indexOf("b") >= 0;
    // Letters typed since the last step, for a game with letters: true (at most 8 wait their turn).
    var typed = "";
    // The pointer (a finger, a mouse or a pen) on the board, in the game's own units: only for a game with pointer: true.
    var ptr = { x: 0, y: 0, down: false, hit: false, up: false, fromX: 0, fromY: 0, lastX: 0, lastY: 0, id: null };
    var run = null;
    var dead = false;
    var sound = soundPref();
    var calm = false;
    try {
      calm = Boolean(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      /* motion stays on */
    }

    function setSound(on) {
      sound = on;
      saveSoundPref(on);
      if (on) wakeAudio();
      var b = (o.root || box).querySelector("[data-g=sound]");
      if (!b) return;
      b.innerHTML = on ? ICON.sound : ICON.mute;
      b.setAttribute("aria-pressed", String(on));
    }
    /** Plays what kit.sfx asked for since the last step, each once. */
    function playNew(s, me) {
      var list = s && s.effects && Array.isArray(s.effects.sounds) ? s.effects.sounds : [];
      list.slice(-4).forEach(function (x) {
        if (!Array.isArray(x) || !(x[0] > me.heard)) return;
        me.heard = x[0];
        if (sound) playSound(String(x[1]), x[2]);
      });
    }
    /** Keeps the tune kit.music asked for going: the notes of the next moment are queued each frame. */
    var tune = null;
    function playMusic(s) {
      var m = s && s.effects && s.effects.music;
      if (!m || !sound || !audio || audio.ctx.state !== "running" || !Array.isArray(m.voices)) {
        tune = null;
        return;
      }
      var now = audio.ctx.currentTime;
      if (!tune || tune.n !== m.n) tune = { n: m.n, pos: [0, 0, 0], at: [now + 0.06, now + 0.06, now + 0.06] };
      var beat = 60 / Math.min(240, Math.max(40, Number(m.tempo) || 120));
      var wave = TUNE_WAVES[m.wave] === 1 ? m.wave : "triangle";
      var loud = Math.min(1, Math.max(0, Number(m.volume))) * 0.22 || 0;
      m.voices.slice(0, 3).forEach(function (v, i) {
        if (!Array.isArray(v) || !v.length) return;
        // After a pause the tune goes on from now, not from where the clock ran to.
        if (tune.at[i] < now - 0.3) tune.at[i] = now + 0.06;
        for (var q = 0; q < 16 && tune.at[i] < now + 0.25; q++) {
          if (tune.pos[i] >= v.length) {
            if (m.loop === false) return;
            tune.pos[i] = 0;
          }
          var note = v[tune.pos[i]++];
          var len = Math.min(16, Math.max(0.25, Number(note && note[1]) || 1)) * beat;
          var hz = Number(note && note[0]) || 0;
          if (hz >= 20 && hz <= 4200 && loud > 0) tone(m.waves && TUNE_WAVES[m.waves[i]] === 1 ? m.waves[i] : wave, hz, tune.at[i], len * 0.92, loud);
          else if ((hz === -1 || hz === -2 || hz === -3) && loud > 0) playSound("", 1, tune.at[i], String(hz));
          tune.at[i] += len;
        }
      });
    }
    /** Hands state.save to the page when it has changed, so the next game can start from it. */
    function keep(s, me) {
      if (!s || s.save === undefined) return;
      var js = "";
      try {
        js = JSON.stringify(s.save);
      } catch (e) {
        return;
      }
      if (typeof js !== "string" || js.length > SAVE_MAX || js === me.kept || !numbersOnly(JSON.parse(js), 0)) return;
      me.kept = js;
      saved = JSON.parse(js);
      if (o.onSave) o.onSave(JSON.parse(js));
    }
    function press(k, on) {
      if (!(k in held)) return;
      if (on && !held[k]) hit[k] = true;
      held[k] = on;
    }
    function release() {
      Object.keys(held).forEach(function (k) {
        held[k] = false;
      });
      stick.x = stick.y = 0;
      if (ptr.down) ptr.up = true;
      ptr.down = false;
    }
    /** The stick as a step gets it: the finger's push, or the arrows and WASD at full tilt. */
    function tilt() {
      return stick.x || stick.y ? { x: stick.x, y: stick.y } : kit.bot.tilt(held);
    }
    function setPaused(p) {
      if (!run) return;
      run.paused = p;
      pauseBtn.innerHTML = p ? ICON.play : ICON.pause;
      pauseBtn.setAttribute("aria-label", p ? "Resume" : "Pause");
      statusEl.textContent = p ? "Paused · press P" : run.status;
      if (p) release();
    }
    /** The key's name in input: a game that takes letters keeps them, and P, WASD, X and Z, as letters. */
    function keyOf(e) {
      if (hasB && /^[xe]$/i.test(e.key)) return "b";
      if (!g.letters) return KEYS[e.key];
      if (e.key === "Backspace" || e.key === "Delete") return "back";
      if (/^[a-z]$/i.test(e.key)) return "";
      return { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", " ": "a", Enter: "a" }[e.key];
    }
    function type(ch) {
      if (run && !run.paused && typed.length < 8) typed += ch;
    }
    function onKeyDown(e) {
      if (((e.key === "p" || e.key === "P") && !g.letters) || e.key === "Escape") {
        if (run) setPaused(!run.paused);
        e.preventDefault();
        return;
      }
      if (g.letters && /^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (run && run.demo) return endDemo();
        if (!e.repeat) type(e.key.toUpperCase());
        return;
      }
      var k = keyOf(e);
      if (!k) return;
      e.preventDefault();
      if (run && run.demo) return endDemo();
      if (!run && k === "a" && !e.repeat) return begin();
      press(k, true);
    }
    function onKeyUp(e) {
      var k = keyOf(e);
      if (!k) return;
      e.preventDefault();
      press(k, false);
    }
    function onHidden() {
      if (document.hidden && run) setPaused(true);
    }
    stage.addEventListener("keydown", onKeyDown);
    stage.addEventListener("keyup", onKeyUp);
    stage.addEventListener("blur", release);
    // A press on the board while the demo plays hands the game back.
    stage.addEventListener("pointerdown", function (e) {
      if (run && run.demo && !(e.target && e.target.closest && e.target.closest("[data-g]"))) {
        if (root.performance) demoEnded = root.performance.now();
        endDemo();
      }
    });
    if (g.pointer) {
      var place = function (e) {
        var r = (stage.querySelector("canvas") || stage).getBoundingClientRect();
        if (!r.width || !r.height) return;
        ptr.x = Math.min(g.width, Math.max(0, ((e.clientX - r.left) / r.width) * g.width));
        ptr.y = Math.min(g.height, Math.max(0, ((e.clientY - r.top) / r.height) * g.height));
      };
      // One finger at a time, whichever it is: the first on the page may be holding the stick or a button.
      var lift = function (e) {
        if (!ptr.down || e.pointerId !== ptr.id) return;
        place(e);
        ptr.down = false;
        ptr.up = true;
      };
      stage.addEventListener("pointerdown", function (e) {
        // Before the game starts and after it ends, the press belongs to the Play button over the board.
        if (!run || run.demo || run.paused || ptr.down || (e.pointerType === "mouse" && e.button !== 0)) return;
        if (e.target && e.target.closest && e.target.closest("[data-g]")) return;
        e.preventDefault();
        if (stage.setPointerCapture) {
          try {
            stage.setPointerCapture(e.pointerId);
          } catch (err) {
            /* not captured */
          }
        }
        stage.focus({ preventScroll: true });
        place(e);
        ptr.id = e.pointerId;
        ptr.fromX = ptr.lastX = ptr.x;
        ptr.fromY = ptr.lastY = ptr.y;
        ptr.down = true;
        ptr.hit = true;
      });
      stage.addEventListener("pointermove", function (e) {
        if (run && (ptr.down ? e.pointerId === ptr.id : e.isPrimary)) place(e);
      });
      stage.addEventListener("pointerup", lift);
      stage.addEventListener("pointercancel", lift);
      stage.addEventListener("contextmenu", function (e) {
        if (run) e.preventDefault();
      });
    }
    document.addEventListener("visibilitychange", onHidden);
    [].forEach.call(box.querySelectorAll("[data-pad]"), function (b) {
      var k = b.getAttribute("data-pad");
      var up = function (e) {
        if (e) e.preventDefault();
        press(k, false);
        b.classList.remove("on");
      };
      b.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        if (b.setPointerCapture) {
          try {
            b.setPointerCapture(e.pointerId);
          } catch (err) {
            /* not captured */
          }
        }
        if (run && run.demo) return endDemo();
        if (!run && k === "a") return begin();
        press(k, true);
        b.classList.add("on");
      });
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
      b.addEventListener("lostpointercapture", up);
      b.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });
    });
    var stickEl = box.querySelector("[data-stick]");
    if (stickEl) {
      var knob = stickEl.firstChild;
      var push = function (x, y) {
        stick.x = x;
        stick.y = y;
        // Pushed half way or more it is a direction too, so a menu that reads the keys works with it.
        press("left", x <= -0.5);
        press("right", x >= 0.5);
        press("up", y <= -0.5);
        press("down", y >= 0.5);
      };
      var follow = function (e) {
        var r = stickEl.getBoundingClientRect(), far = r.width * 0.34;
        if (!far) return;
        var x = (e.clientX - r.left - r.width / 2) / far, y = (e.clientY - r.top - r.height / 2) / far;
        var len = Math.sqrt(x * x + y * y);
        if (len > 1) {
          x /= len;
          y /= len;
        }
        knob.style.transform = "translate(" + num(x * far) + "px," + num(y * far) + "px)";
        // A finger that only rests on it does not move the player.
        if (run && !run.paused) push(len < 0.15 ? 0 : short(x), len < 0.15 ? 0 : short(y));
      };
      var letGo = function (e) {
        if (e.pointerId !== stick.id) return;
        stick.id = null;
        knob.style.transform = "";
        stickEl.classList.remove("on");
        push(0, 0);
      };
      stickEl.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        if (run && run.demo) return endDemo();
        if (stick.id !== null) return;
        stick.id = e.pointerId;
        if (stickEl.setPointerCapture) {
          try {
            stickEl.setPointerCapture(e.pointerId);
          } catch (err) {
            /* not captured */
          }
        }
        stickEl.classList.add("on");
        follow(e);
      });
      stickEl.addEventListener("pointermove", function (e) {
        if (e.pointerId === stick.id) follow(e);
      });
      stickEl.addEventListener("pointerup", letGo);
      stickEl.addEventListener("pointercancel", letGo);
      stickEl.addEventListener("lostpointercapture", letGo);
      stickEl.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });
    }
    [].forEach.call(box.querySelectorAll("[data-letter]"), function (b) {
      var ch = b.getAttribute("data-letter");
      b.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        if (!run) return;
        if (run.demo) return endDemo();
        if (ch === "back") {
          press("back", true);
          press("back", false);
        } else type(ch);
        b.classList.add("on");
      });
      var off = function () {
        b.classList.remove("on");
      };
      b.addEventListener("pointerup", off);
      b.addEventListener("pointercancel", off);
      b.addEventListener("pointerleave", off);
      b.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });
    });
    // o.root: the element that holds every part, when a layout has moved them out of the player (card-ui.js).
    (o.root || box).addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-g]") : null;
      if (!t) return;
      var what = t.getAttribute("data-g");
      // The tap that ended a demo also lands on the button that appears under the finger: that one does not count.
      if ((what === "play" || what === "watch") && root.performance && root.performance.now() - demoEnded < 450) return;
      if (what === "play" || what === "restart") begin();
      else if (what === "watch") begin(true);
      else if (what === "pause") setPaused(!(run && run.paused));
      else if (what === "sound") {
        setSound(!sound);
        if (run && !run.paused) stage.focus({ preventScroll: true });
      }
      else if (what === "full") {
        if (o.onFull) o.onFull();
        if (run && !run.paused) stage.focus({ preventScroll: true });
      }
      else if (what === "exit") {
        stop();
        if (o.onExit) o.onExit();
      }
    });

    function stop() {
      if (!run) return;
      run.on = false;
      if (run.raf) cancelAnimationFrame(run.raf);
      run = null;
      pauseBtn.hidden = true;
    }
    function finish(note) {
      over.hidden = false;
      over.querySelector(".g-final").textContent = note;
      over.querySelector("[data-g=play] span").textContent = "Play again";
    }
    var demoEnded = -1e9;
    /** The demo (the game's own bot playing) stops and the board waits for the player. */
    function endDemo(note) {
      stop();
      finish(note || "That was a demo");
      over.querySelector("[data-g=play] span").textContent = "Play";
    }
    function fail(e) {
      stop();
      if (root.console) console.error("[game] " + (o.name || ""), e);
      // The card reports it (card-ui.js, "Errors the card reports"): a game that stopped is caught here, never by the page.
      if (o.onError) {
        try {
          o.onError(e);
        } catch (e2) {
          /* the report never stops the game's own message */
        }
      }
      finish("This game stopped working.");
    }

    // The WebGL painter of kit.three views, made when the game first draws one; false where there is no WebGL.
    var gl3 = o.webgl === false ? false : null;
    // How many flat faces the board paints for a 3D view without WebGL: fewer on a slow device.
    var flatMax = kit && kit.three ? kit.three.max.flat : 0;
    // In full screen the board is painted with as many dots as it is shown with (up to 4 a unit), so it stays sharp.
    var large = false;
    var refit = null;
    /** The board's canvas, sized for this screen, and the function that paints a frame on it. */
    function painter() {
      var canvas = stage.querySelector("canvas");
      if (!canvas) {
        canvas = document.createElement("canvas");
        stage.insertBefore(canvas, over);
      }
      var density = function () {
        var d = Math.min(3, root.devicePixelRatio || 1);
        return large ? Math.min(4, Math.max(d, (stage.clientWidth * (root.devicePixelRatio || 1)) / g.width)) : d;
      };
      var dpr = density();
      canvas.width = Math.round(g.width * dpr);
      canvas.height = Math.round(g.height * dpr);
      var last = null;
      refit = function () {
        var d = density();
        if (Math.abs(d - dpr) < 0.01) return;
        dpr = d;
        canvas.width = Math.round(g.width * dpr);
        canvas.height = Math.round(g.height * dpr);
        if (last) paint(last);
      };
      var c2 = canvas.getContext("2d");
      var css = getComputedStyle(stage);
      var tok = {};
      Object.keys(TOKENS).forEach(function (k) {
        tok[k] = css.getPropertyValue("--" + k).trim() || "#888";
      });
      var font = css.getPropertyValue("--game-font").trim() || "ui-sans-serif,system-ui,sans-serif";
      var col = function (v) {
        v = String(v || "");
        return TOKENS[v] ? tok[v] : HEX.test(v) ? v : "";
      };
      var paint = function (list, shift) {
        last = list;
        c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        c2.clearRect(0, 0, g.width, g.height);
        if (shift && (shift[0] || shift[1])) c2.translate(num(shift[0]), num(shift[1]));
        views = 0;
        (Array.isArray(list) ? list : []).slice(0, MAX_SHAPES).forEach(function (c) {
          one(c);
        });
      };
      var one = function (c) {
        if (!Array.isArray(c)) return;
        var f;
        if (c[0] === "rect" && (f = col(c[5]))) {
          c2.fillStyle = f;
          if (c[6] && c2.roundRect) {
            c2.beginPath();
            c2.roundRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])), num(c[6]));
            c2.fill();
          } else c2.fillRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])));
        } else if (c[0] === "circle" && (f = col(c[4]))) {
          c2.fillStyle = f;
          c2.beginPath();
          c2.arc(num(c[1]), num(c[2]), Math.max(0, num(c[3])), 0, Math.PI * 2);
          c2.fill();
        } else if (c[0] === "glow" && (f = col(c[4]))) {
          var gx = num(c[1]), gy = num(c[2]), gr = Math.max(0.01, num(c[3]));
          var rg = c2.createRadialGradient(gx, gy, 0, gx, gy, gr);
          rg.addColorStop(0, f);
          rg.addColorStop(1, clearOf(f));
          c2.globalAlpha = unit(c[5], 1);
          c2.fillStyle = rg;
          c2.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
          c2.globalAlpha = 1;
        } else if (c[0] === "grad" && (f = col(c[5])) && col(c[6])) {
          var lg = c2.createLinearGradient(0, num(c[2]), 0, num(c[2]) + Math.max(0.01, num(c[4])));
          lg.addColorStop(0, f);
          lg.addColorStop(1, col(c[6]));
          c2.fillStyle = lg;
          if (c[7] && c2.roundRect) {
            c2.beginPath();
            c2.roundRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])), num(c[7]));
            c2.fill();
          } else c2.fillRect(num(c[1]), num(c[2]), Math.max(0, num(c[3])), Math.max(0, num(c[4])));
        } else if (c[0] === "image") {
          var im = Object.prototype.hasOwnProperty.call(picEls, c[1]) ? picEls[c[1]] : null;
          if (!im || !im.complete || !im.naturalWidth) return;
          c2.globalAlpha = unit(c[6], 1);
          try {
            if (c.length >= 11) c2.drawImage(im, num(c[7]), num(c[8]), Math.max(1, num(c[9])), Math.max(1, num(c[10])), num(c[2]), num(c[3]), Math.max(0, num(c[4])), Math.max(0, num(c[5])));
            else c2.drawImage(im, num(c[2]), num(c[3]), Math.max(0, num(c[4])), Math.max(0, num(c[5])));
          } catch (err) {
            /* a picture that cannot be drawn is left out */
          }
          c2.globalAlpha = 1;
        } else if (c[0] === "poly" && (f = col(c[1])) && c.length >= 8) {
          c2.fillStyle = f;
          c2.beginPath();
          c2.moveTo(num(c[2]), num(c[3]));
          for (var i = 4; i + 1 < c.length; i += 2) c2.lineTo(num(c[i]), num(c[i + 1]));
          c2.closePath();
          c2.fill();
        } else if (c[0] === "line" && (f = col(c[5]))) {
          c2.strokeStyle = f;
          c2.lineWidth = Math.max(0.5, num(c[6]) || 1);
          c2.lineCap = "round";
          c2.beginPath();
          c2.moveTo(num(c[1]), num(c[2]));
          c2.lineTo(num(c[3]), num(c[4]));
          c2.stroke();
        } else if (c[0] === "text" && (f = col(c[4]))) {
          c2.fillStyle = f;
          c2.font = "700 " + Math.max(4, num(c[5]) || 10) + "px " + font;
          c2.textAlign = { left: "left", right: "right" }[c[6]] || "center";
          c2.textBaseline = "middle";
          c2.fillText(String(c[3]).slice(0, 60), num(c[1]), num(c[2]));
        } else if (c[0] === "three") threeOn(c);
      };

      // ---- 3D views: by WebGL where there is some, as flat faces where there is not ----
      var views = 0;
      var known = Object.create(null);
      var probe = null;
      /** The colour of one dot after `ink` has painted on it: red, green and blue from 0 to 1. */
      var dot = function (ink) {
        if (!probe) {
          var pc = document.createElement("canvas");
          pc.width = pc.height = 1;
          probe = pc.getContext("2d", { willReadFrequently: true });
        }
        probe.clearRect(0, 0, 1, 1);
        ink(probe);
        var d = probe.getImageData(0, 0, 1, 1).data;
        return [d[0] / 255, d[1] / 255, d[2] / 255];
      };
      var hexOf3 = function (v) {
        return (
          "#" +
          v
            .map(function (n) {
              n = Math.round(n * 255).toString(16);
              return n.length < 2 ? "0" + n : n;
            })
            .join("")
        );
      };
      /** A game's colour (a theme colour name or a hex colour) or a level of grey, as red, green and blue from 0 to 1. */
      var rgbOf = function (v) {
        if (typeof v === "number") return [v, v, v];
        var s = col(v);
        if (!s) return [1, 1, 1];
        if (!known[s]) {
          try {
            known[s] = dot(function (p) {
              p.fillStyle = "#000";
              p.fillStyle = s;
              p.fillRect(0, 0, 1, 1);
            });
          } catch (e) {
            known[s] = [1, 1, 1];
          }
        }
        return known[s];
      };
      var tones = Object.create(null);
      /** A picture's colours mixed into one: what a mesh that wears the picture is painted in without WebGL. */
      var toneOf = function (name) {
        if (tones[name]) return tones[name];
        var im = Object.prototype.hasOwnProperty.call(picEls, name) ? picEls[name] : null;
        if (!im || !im.complete || !im.naturalWidth) return "#ffffff";
        try {
          tones[name] = hexOf3(
            dot(function (p) {
              p.drawImage(im, 0, 0, 1, 1);
            })
          );
        } catch (e) {
          tones[name] = "#ffffff";
        }
        return tones[name];
      };
      var threeOn = function (c) {
        if (!kit || !kit.three || ++views > kit.three.max.views) return;
        var v = kit.three.read(c);
        if (!v) return;
        c2.save();
        c2.beginPath();
        c2.rect(v.x, v.y, v.w, v.h);
        c2.clip();
        if (v.sky) one(["grad", v.x, v.y, v.w, v.h, v.sky[0], v.sky[1]]);
        if (gl3 === null) gl3 = threePainter(picEls) || false;
        if (!gl3 || !gl3.draw(c2, v, dpr, rgbOf)) {
          // No WebGL here: the same scene as flat faces, fewer of them where this device paints them slowly.
          var t0 = Date.now();
          var flat = kit.three.shapes(c, {
            max: flatMax,
            colour: function (name) {
              return hexOf3(rgbOf(name));
            },
            picture: toneOf,
          });
          for (var i = v.sky ? 1 : 0; i < flat.length; i++) one(flat[i]);
          var took = Date.now() - t0;
          flatMax = took > 24 ? Math.max(600, Math.round(flatMax * 0.75)) : took < 9 ? Math.min(kit.three.max.flat, Math.round(flatMax * 1.1)) : flatMax;
        }
        c2.restore();
      };
      return paint;
    }

    function begin(asDemo) {
      if (dead) return;
      var demo = asDemo === true && hasBot;
      stop();
      if (sound) wakeAudio();
      var frameSvg = stage.querySelector(".g-frame");
      if (frameSvg) frameSvg.remove();
      over.hidden = true;
      var paint = painter();
      var rand = seeded((Date.now() ^ (Math.random() * 4294967296)) >>> 0);
      var gs;
      try {
        var went = demo ? null : reply;
        if (!demo) reply = null;
        gs = g.start(rand, demo ? null : plain(saved), info({ on: Boolean(!demo && o.canAsk && o.canAsk()), keep: went ? went.keep : null, answer: went ? went.answer : null }));
      } catch (e) {
        return fail(e);
      }
      typed = "";
      run = { on: true, paused: false, raf: 0, last: 0, acc: 0, slow: 0, status: "", shown: "", prog: "", heard: 0, kept: "", frames: 0, demo: demo, mem: {}, asked: 0 };
      var me = run;
      pauseBtn.hidden = false;
      setPaused(false);
      stage.focus({ preventScroll: true });
      var STEP = 1000 / 60;
      var draw = function () {
        var t = hud(gs, best);
        if (t !== me.shown) {
          hudEl.innerHTML = t;
          me.shown = t;
        }
        var st = gs && gs.status ? String(gs.status).slice(0, 48) : "";
        if (me.demo) st = st ? "Demo · " + st : "Demo · press a key to play";
        if (st !== me.status && !me.paused) statusEl.textContent = st;
        me.status = st;
        var p = progress(gs);
        if (p !== me.prog) {
          progEl.innerHTML = p;
          me.prog = p;
        }
      };
      var frame = function (t) {
        if (run !== me || !me.on) return;
        if (!box.isConnected) return stop();
        if (!me.last) me.last = t;
        var dt = Math.min(250, t - me.last);
        me.last = t;
        if (me.paused) {
          me.raf = requestAnimationFrame(frame);
          return;
        }
        me.acc += dt;
        var n = 0;
        var t0 = Date.now();
        try {
          while (me.acc >= STEP && n < 5) {
            // In a demo the game's own bot holds the controls, through the same input a person gives.
            var input = me.demo ? kit.bot.input(me.mem, g.bot(gs, rand)) : { left: held.left, right: held.right, up: held.up, down: held.down, a: held.a, b: held.b, back: held.back, stick: tilt(), hit: { left: hit.left, right: hit.right, up: hit.up, down: hit.down, a: hit.a, b: hit.b, back: hit.back }, typed: typed.charAt(0), pointer: { x: ptr.x, y: ptr.y, down: ptr.down, hit: ptr.hit, up: ptr.up, fromX: ptr.fromX, fromY: ptr.fromY, lastX: ptr.lastX, lastY: ptr.lastY } };
            gs = g.step(gs, input, rand) || gs;
            hit.left = hit.right = hit.up = hit.down = hit.a = hit.b = hit.back = false;
            typed = typed.slice(1);
            ptr.hit = ptr.up = false;
            ptr.lastX = ptr.x;
            ptr.lastY = ptr.y;
            playNew(gs, me);
            me.acc -= STEP;
            n++;
            if (gs && gs.over) break;
          }
          if (n === 5) me.acc = 0;
          playMusic(gs);
          if (!me.demo && gs && gs.ask && gs.ask.n > me.asked) {
            me.asked = gs.ask.n;
            if (o.onAsk) o.onAsk(gs.ask);
          }
          if (!me.demo && (++me.frames % 30 === 0 || (gs && gs.over))) keep(gs, me);
          paint(g.draw(gs), calm || !kit || !kit.fx ? null : kit.fx.shift(gs));
        } catch (e) {
          return fail(e);
        }
        // A game whose steps take far too long is stopped, so the page stays usable.
        me.slow = Date.now() - t0 > 100 ? me.slow + 1 : 0;
        if (me.slow > 30) return fail(new Error("too slow"));
        var score = num(gs && gs.score);
        if (gs && gs.over && me.demo) {
          draw();
          return endDemo("That was a demo · " + score);
        }
        if (gs && gs.over) {
          if (score > best) {
            best = score;
            if (o.onBest) o.onBest(best);
          }
          draw();
          stop();
          finish((gs.won ? "You win · " : "Game over · ") + score);
          if (o.onEnd) o.onEnd({ score: score, best: best, won: Boolean(gs.won) });
          return;
        }
        draw();
        if (!me.began) {
          me.began = true;
          if (o.onStart) o.onStart();
        }
        me.raf = requestAnimationFrame(frame);
      };
      me.raf = requestAnimationFrame(frame);
    }

    // A game whose first frame holds a 3D view has it painted on the board (by WebGL) once the board is on the page,
    // and again when a picture it wears has loaded. Until then, and where that fails, the flat picture stays.
    var still = function () {
      if (run || dead || !box.isConnected) return;
      try {
        painter()(g.draw(first));
        var flat = stage.querySelector(".g-frame");
        if (flat) flat.remove();
      } catch (e) {
        /* the flat picture stays */
      }
    };
    var in3d = false;
    try {
      in3d = g.draw(first).some(function (c) {
        return Array.isArray(c) && c[0] === "three";
      });
    } catch (e) {
      in3d = false;
    }
    if (in3d && !o.autoplay && root.requestAnimationFrame) {
      var waits = 0;
      var wait = function () {
        if (run || dead) return;
        if (box.isConnected) return still();
        if (++waits < 240) requestAnimationFrame(wait);
      };
      requestAnimationFrame(wait);
      Object.keys(picEls).forEach(function (n) {
        if (!picEls[n].complete) picEls[n].addEventListener("load", still);
      });
    }

    // o.demo: opened by "Watch a demo" (a button beside Play, or a host that asked for it): the bot begins at once.
    if (o.demo === true && hasBot) begin(true);
    else if (o.autoplay || reply) begin();
    return {
      restart: begin,
      width: g.width,
      height: g.height,
      /** The page says whether there is a full screen to ask for (can), and whether the board is in it (on). */
      screen: function (v) {
        large = Boolean(v && v.on);
        if (fullBtn) {
          fullBtn.hidden = !(v && v.can);
          fullBtn.innerHTML = large ? ICON.unfull : ICON.full;
          fullBtn.setAttribute("aria-label", large ? "Leave full screen" : "Full screen");
        }
        if (refit && !dead) refit();
      },
      destroy: function () {
        dead = true;
        stop();
        document.removeEventListener("visibilitychange", onHidden);
        if (gl3) gl3.free();
        gl3 = false;
      },
    };
  }

  var SAVE_MAX = 2000;
  /**
   * Whether saved data holds numbers, true, false and null only, in lists and under short plain names. No text: a
   * host may show what a card keeps to its AI model, and a game must not be able to write it a message.
   */
  function numbersOnly(v, depth) {
    if (v === null || typeof v === "boolean") return true;
    if (typeof v === "number") return isFinite(v);
    if (typeof v !== "object" || depth > 4) return false;
    if (Array.isArray(v)) return v.every(function (x) { return numbersOnly(x, depth + 1); });
    return Object.keys(v).every(function (k) { return /^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(k) && numbersOnly(v[k], depth + 1); });
  }
  /** A copy of saved data as plain JSON, or null: nothing a page handed in reaches the game as it is. */
  function plain(v) {
    if (v === undefined || v === null) return null;
    try {
      var js = JSON.stringify(v);
      return typeof js === "string" && js.length <= SAVE_MAX && numbersOnly(JSON.parse(js), 0) ? JSON.parse(js) : null;
    } catch (e) {
      return null;
    }
  }

  function safeFrame(g, s, pics) {
    try {
      return svg(g.draw(s), pics);
    } catch (e) {
      return "";
    }
  }

  root.GamesRuntime = { instance: instance, svg: svg, seeded: seeded, player: player, hud: hud, escape: h, sounds: Object.keys(NOTES), saveMax: SAVE_MAX, dayNumber: dayNumber, brand: brand, version: 3 };
})(typeof globalThis !== "undefined" ? globalThis : this);
