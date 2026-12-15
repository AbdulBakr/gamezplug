// Canyon Glide: fly a glider down a desert canyon at dusk, thread the golden hoops and dodge the rock pillars.
// A 3D game: draw(state) builds the scene with ctx.kit.d3 and returns the faces as shapes.
function game(ctx) {
  var kit = ctx.kit;
  var d3 = kit.d3;
  var W = 320;
  var H = 400;
  var dark = ctx.mode !== "light";
  var C = dark
    ? { sky: "#1c1838", glow: "#4b2c58", fog: "#3d2a52", sun: "#ff9a5c", ground: "#7a4630", stripe: "#6a3c29", rock: "#b5673f", cap: "#d98a5a", hoop: "#ffd04a", hoopDone: "#7ee0a0", glider: "#e8eef7", wing: "#46b8e8", star: "#fff6d8" }
    : { sky: "#9fd3f2", glow: "#f7d8a8", fog: "#f2d6b0", sun: "#ffffff", ground: "#e0a46c", stripe: "#d39760", rock: "#c8703f", cap: "#e89a62", hoop: "#e8a400", hoopDone: "#2f9e5b", glider: "#ffffff", wing: "#1d7fc0", star: "#ffffff" };

  var HALF = 6.5; // half the canyon's width
  var FAR = 90; // where new things appear
  var LOW = 0.7;
  var HIGH = 5.2;

  function spawn(s, rand) {
    // Every so often a hoop, a pillar, or a pillar with a hoop beside it.
    var r = rand();
    if (r < 0.45) {
      s.things.push({ kind: "hoop", x: kit.lerp(-HALF + 2, HALF - 2, rand()), y: kit.lerp(1.4, 4.4, rand()), z: FAR, done: false });
    } else if (r < 0.8) {
      s.things.push({ kind: "pillar", x: kit.lerp(-HALF + 1, HALF - 1, rand()), z: FAR, h: kit.lerp(4, 7, rand()), w: kit.lerp(0.9, 1.6, rand()) });
    } else {
      var px = kit.lerp(-2.5, 2.5, rand());
      var side = rand() < 0.5 ? -1 : 1;
      s.things.push({ kind: "pillar", x: px, z: FAR, h: 6.5, w: 1.3 });
      s.things.push({ kind: "hoop", x: kit.clamp(px + side * 3, -HALF + 1.6, HALF - 1.6), y: kit.lerp(1.6, 3.6, rand()), z: FAR + 0.01, done: false });
    }
  }

  function start(rand) {
    var s = { score: 0, lives: 3, level: 1, status: "Thread the hoops, miss the rocks", px: 0, py: 2.4, vx: 0, vy: 0, roll: 0, speed: 0.32, run: 0, gap: 0, combo: 0, hurt: 0, things: [], walls: [], over: false, won: false };
    for (var i = 0; i < 16; i++) s.walls.push({ z: i * 6, l: kit.lerp(5, 11, rand()), r: kit.lerp(5, 11, rand()) });
    s.gap = 40;
    return s;
  }

  function step(s, input, rand) {
    if (s.over) return s;
    var ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var ay = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    s.vx = kit.lerp(s.vx, ax * 0.14, 0.12);
    s.vy = kit.lerp(s.vy, ay * 0.1, 0.12);
    s.px = kit.clamp(s.px + s.vx, -HALF + 0.8, HALF - 0.8);
    s.py = kit.clamp(s.py + s.vy, LOW, HIGH);
    s.roll = kit.lerp(s.roll, -s.vx * 3.2, 0.2);

    s.run++;
    s.level = 1 + Math.floor(s.run / 1500);
    s.speed = 0.32 + (s.level - 1) * 0.05;
    if (s.run % 30 === 0) s.score += 1;
    if (s.hurt > 0) s.hurt--;

    s.gap -= s.speed;
    if (s.gap <= 0) {
      spawn(s, rand);
      s.gap = kit.lerp(10, 16, rand()) - Math.min(4, s.level - 1);
    }

    for (var i = 0; i < s.walls.length; i++) {
      var w = s.walls[i];
      w.z -= s.speed;
      if (w.z < -12) {
        w.z += s.walls.length * 6;
        w.l = kit.lerp(5, 11, rand());
        w.r = kit.lerp(5, 11, rand());
      }
    }

    var keep = [];
    for (i = 0; i < s.things.length; i++) {
      var t = s.things[i];
      var before = t.z;
      t.z -= s.speed;
      if (before > 0 && t.z <= 0) {
        if (t.kind === "hoop") {
          if (kit.dist(s.px, s.py, t.x, t.y) < 1.35) {
            t.done = true;
            s.combo++;
            s.score += 10 * Math.min(5, s.combo);
            s.status = s.combo > 1 ? "Hoop! Combo x" + Math.min(5, s.combo) : "Hoop!";
          } else if (s.combo) {
            s.combo = 0;
            s.status = "Missed a hoop: combo lost";
          }
        } else if (s.hurt === 0 && Math.abs(s.px - t.x) < t.w / 2 + 0.55 && s.py < t.h) {
          s.lives--;
          s.combo = 0;
          s.hurt = 90;
          s.status = s.lives > 0 ? "Crunch! Pull up and keep going" : "The glider is down";
          if (s.lives <= 0) s.over = true;
        }
      }
      if (t.z > -8) keep.push(t);
    }
    s.things = keep;
    return s;
  }

  function sky(list) {
    list.push(["rect", 0, 0, W, H, C.sky]);
    for (var i = 0; i < 6; i++) list.push(["rect", 0, 120 + i * 18, W, 18, d3.mix(C.sky, C.glow, (i + 1) / 6)]);
    list.push(["rect", 0, 228, W, H - 228, C.fog]);
    list.push(["circle", W / 2, 205, 26, C.sun]);
    if (dark) {
      var stars = [[30, 40], [80, 22], [140, 60], [210, 30], [270, 70], [300, 18], [55, 95], [250, 110], [180, 90]];
      for (i = 0; i < stars.length; i++) list.push(["circle", stars[i][0], stars[i][1], 1.2, C.star]);
    }
  }

  function draw(s) {
    var list = [];
    sky(list);
    var cam = d3.camera({ x: s.px * 0.55, y: s.py * 0.6 + 2.2, z: -6.5, yaw: s.px * 0.025, pitch: -0.16, fov: 68, near: 0.3, far: FAR, width: W, height: H });
    var scene = [];
    // The canyon floor: bands that rush past to show the speed.
    var off = (s.run * s.speed) % 6;
    for (var i = -1; i < 16; i++) {
      var z = i * 6 - off + 3;
      scene.push(d3.plane(0, 0, z, HALF * 2 + 30, 6, i % 2 ? C.ground : C.stripe));
    }
    // The canyon walls.
    for (i = 0; i < s.walls.length; i++) {
      var w = s.walls[i];
      scene.push(d3.box(-HALF - 2.5, w.l / 2, w.z, 5, w.l, 6.02, C.rock));
      scene.push(d3.box(HALF + 2.5, w.r / 2, w.z, 5, w.r, 6.02, C.rock));
    }
    for (i = 0; i < s.things.length; i++) {
      var t = s.things[i];
      if (t.kind === "hoop") {
        scene.push(d3.ring(t.x, t.y, t.z, 1.5, 0.28, t.done ? C.hoopDone : C.hoop, { sides: 14 }));
      } else {
        scene.push(d3.box(t.x, t.h / 2, t.z, t.w, t.h, t.w, C.rock));
        scene.push(d3.pyramid(t.x, t.h + 0.45, t.z, t.w, 0.9, t.w, C.cap));
      }
    }
    // The glider: a delta wing with a body, rolled into the turn. It blinks after a crash.
    if (s.hurt % 12 < 7) {
      var pts = [[0, 0.05, 1.1], [-1.3, 0, -0.6], [0, 0.12, -0.35], [1.3, 0, -0.6], [0, -0.2, -0.5], [0, 0.45, -0.6]];
      var faces = [[0, 1, 2], [0, 2, 3], [0, 4, 1], [0, 3, 4], [0, 2, 5], [2, 4, 5]];
      scene.push(d3.mesh(pts, faces, C.glider, { x: s.px, y: s.py, z: 0, roll: s.roll, pitch: -s.vy * 2.5, yaw: s.vx * 1.5, twoSided: true, colours: [C.wing, C.wing, C.glider, C.glider, C.glider, C.glider] }));
    }
    var faces3d = d3.render(cam, scene, { fog: C.fog, fogStart: 35, fogEnd: FAR - 5, ambient: 0.5 });
    for (i = 0; i < faces3d.length; i++) list.push(faces3d[i]);
    // A shadow under the glider helps judge height.
    var sh = d3.project(cam, s.px, 0.02, 0);
    if (sh) list.push(["circle", sh[0], sh[1], kit.clamp(14 - s.py * 1.6, 5, 14), "#00000033"]);
    if (s.over) list.push(["rect", 50, 170, 220, 44, "card", 8], ["text", 160, 192, "Final score " + s.score, "fg", 16]);
    return list;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right"],
    help: "Arrow keys or WASD steer: left and right, up to climb, down to dive. Fly through the hoops, miss the rock pillars.",
    start: start,
    step: step,
    draw: draw,
  };
}
