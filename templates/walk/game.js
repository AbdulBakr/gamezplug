// A first-person starter: walk a yard at night, gather the lanterns (some stand on crates: jump) and shoot the drones
// before they reach you. It shows the controls of a 3D game: a stick to move, a drag on the board to look round, and
// two buttons. The stick turns as well as walks, so it can all be played with a keyboard alone. Change anything.
function game(ctx) {
  var kit = ctx.kit;
  var d3 = kit.d3;
  var W = 240;
  var H = 320;
  var dark = ctx.mode !== "light";
  var C = dark
    ? { sky: "#0b1230", fog: "#2c3a66", ground: "#141b34", floor: "#26325a", line: "#34437a", crate: "#8a6a4c", wall: "#4a5a94", lamp: "#ffd060", drone: "#ff5c6c", eye: "#ffffff", beam: "#7df0ff", ink: "#ffffff" }
    : { sky: "#7cb8f4", fog: "#e2eefc", ground: "#b8c8a8", floor: "#c4d4b0", line: "#aabf94", crate: "#b98a5c", wall: "#8d9cc0", lamp: "#e89a00", drone: "#d8283c", eye: "#ffffff", beam: "#0a84c8", ink: "#16203c" };
  var HALF = 10;
  var TALL = 1.6; // the player's height; the eye is a little below it
  var CRATES = [[-5, 4], [5, 5], [0, 8], [-6, -4], [6, -5], [0, -7]];
  var SIZE = 1.8; // a crate's width and depth
  var UP = 0.9; // and its height

  // What never moves is built once, here.
  var FLOOR = [d3.plane(0, 0, 0, HALF * 2, HALF * 2, C.floor, { layer: -2, rows: 10 })];
  for (var i = -2; i <= 2; i++) FLOOR.push(d3.plane(i * 4, 0.01, 0, 0.08, HALF * 2, C.line, { layer: -1, rows: 10 }), d3.plane(0, 0.01, i * 4, HALF * 2, 0.08, C.line, { layer: -1, rows: 2 }));
  var SOLID = CRATES.map(function (c) { return d3.box(c[0], UP / 2, c[1], SIZE, UP, SIZE, C.crate); });
  for (i = -2; i <= 2; i++) {
    SOLID.push(d3.box(i * 4, 0.6, HALF + 0.2, 4, 1.2, 0.4, C.wall), d3.box(i * 4, 0.6, -HALF - 0.2, 4, 1.2, 0.4, C.wall));
    SOLID.push(d3.box(HALF + 0.2, 0.6, i * 4, 0.4, 1.2, 4, C.wall), d3.box(-HALF - 0.2, 0.6, i * 4, 0.4, 1.2, 4, C.wall));
  }
  var DRONE = [d3.sphere(0, 0, 0, 0.42, C.drone, { detail: 1 }), d3.box(0, 0.05, 0.36, 0.3, 0.14, 0.2, C.eye, { emissive: true })];

  /** The crate over which a spot is, with the player's own width around it, or -1. */
  function crateAt(x, z, wide) {
    for (var i = 0; i < CRATES.length; i++) if (Math.abs(x - CRATES[i][0]) < SIZE / 2 + wide && Math.abs(z - CRATES[i][1]) < SIZE / 2 + wide) return i;
    return -1;
  }
  function scatter(s, rand) {
    // Two lanterns on crates, three on the floor.
    kit.shuffle(rand, CRATES.map(function (c, i) { return i; })).slice(0, 2).forEach(function (i) {
      s.lamps.push({ x: CRATES[i][0], y: UP + 0.5, z: CRATES[i][1] });
    });
    for (var n = 0; s.lamps.length < 5 && n < 200; n++) {
      var x = kit.lerp(-HALF + 1, HALF - 1, rand()), z = kit.lerp(-HALF + 1, HALF - 1, rand());
      if (crateAt(x, z, 0.8) < 0 && kit.dist(x, z, s.me.x, s.me.z) > 3) s.lamps.push({ x: x, y: 0.5, z: z });
    }
  }
  function camOf(s) {
    return d3.camera({ x: s.me.x, y: s.me.y + TALL / 2 - 0.2, z: s.me.z, yaw: s.yaw, pitch: s.pitch, fov: 75, far: 40, width: W, height: H });
  }
  function drones(s) {
    return s.drones.map(function (d) {
      return d3.group(DRONE, { x: d.x, y: d.y, z: d.z, yaw: Math.atan2(s.me.x - d.x, s.me.z - d.z) });
    });
  }

  function start(rand) {
    var s = { score: 0, lives: 3, time: 60, left: 60 * 60, t: 0, wave: 0, yaw: 0, pitch: 0, hurt: 0, beam: 0, cool: 0, lamps: [], drones: [], over: false };
    s.me = d3.body(0, TALL / 2, 0, 0.7, TALL, 0.7, { gravity: 20 });
    scatter(s, rand);
    return s;
  }

  function step(s, input, rand) {
    if (s.over) return s;
    var me = s.me;
    s.t++;
    // Looking: a drag on the board, and the stick pushed to a side.
    var look = kit.pointer.drag(input.pointer);
    s.yaw += look.x * 0.012 + input.stick.x * 0.04;
    s.pitch = kit.clamp(s.pitch - look.y * 0.008, -0.7, 0.5);
    // Walking: the stick's y goes down the board, so up is below 0.
    var go = -input.stick.y * 5;
    me.vx = Math.sin(s.yaw) * go;
    me.vz = Math.cos(s.yaw) * go;
    if (input.hit.a && me.on.down) {
      me.vy = 7.5;
      kit.sfx(s, "jump");
    }
    var wasX = me.x, wasZ = me.z, feet = me.y - TALL / 2;
    d3.step(me, function (x, z) {
      return crateAt(x, z, 0.3) >= 0 && feet >= UP - 0.05 ? UP : 0;
    });
    me.x = kit.clamp(me.x, -HALF + 0.4, HALF - 0.4);
    me.z = kit.clamp(me.z, -HALF + 0.4, HALF - 0.4);
    // A crate stops whoever is not above it; along its side the player slides on.
    if (me.y - TALL / 2 < UP - 0.05 && crateAt(me.x, me.z, 0.3) >= 0) {
      if (crateAt(wasX, me.z, 0.3) < 0) me.x = wasX;
      else if (crateAt(me.x, wasZ, 0.3) < 0) me.z = wasZ;
      else {
        me.x = wasX;
        me.z = wasZ;
      }
    }

    if (s.cool > 0) s.cool--;
    if (s.beam > 0) s.beam--;
    if (input.hit.b && s.cool === 0) {
      // What is in the middle of the board? The first thing the ray meets, so a crate gives cover.
      s.cool = 15;
      s.beam = 6;
      kit.sfx(s, "shoot");
      var hit = d3.hit(d3.ray(camOf(s), W / 2, H / 2), drones(s).concat(SOLID));
      if (hit && hit.index < s.drones.length) {
        s.drones.splice(hit.index, 1);
        s.score += 20;
        kit.sfx(s, "boom");
      }
    }

    for (var i = s.lamps.length - 1; i >= 0; i--) {
      if (!d3.overlap(me, { x: s.lamps[i].x, y: s.lamps[i].y, z: s.lamps[i].z, r: 0.5 })) continue;
      s.lamps.splice(i, 1);
      s.score += 10;
      kit.sfx(s, "coin");
    }
    if (!s.lamps.length) {
      s.wave++;
      s.left += Math.max(0, 20 - s.wave * 4) * 60;
      scatter(s, rand);
      kit.sfx(s, "power");
    }

    // Drones come in over the wall, faster and more often from wave to wave.
    if (s.t % Math.max(150, 330 - s.wave * 40) === 0 && s.drones.length < 5) {
      var a = rand() * Math.PI * 2;
      s.drones.push({ x: Math.sin(a) * HALF * 1.3, y: 1.4, z: Math.cos(a) * HALF * 1.3 });
    }
    if (s.hurt > 0) s.hurt--;
    for (i = s.drones.length - 1; i >= 0; i--) {
      var d = s.drones[i], far = Math.max(0.01, kit.dist(d.x, d.z, me.x, me.z)), v = (1.3 + s.wave * 0.2) / 60;
      d.x += ((me.x - d.x) / far) * v;
      d.z += ((me.z - d.z) / far) * v;
      d.y = 1.4 + Math.sin(s.t * 0.05 + i) * 0.15;
      if (far > 0.7) continue;
      s.drones.splice(i, 1);
      if (s.hurt) continue;
      s.lives--;
      s.hurt = 60;
      kit.sfx(s, "hit");
      if (s.lives <= 0) s.over = true;
    }

    s.left--;
    s.time = Math.ceil(s.left / 60);
    if (s.left <= 0) s.over = true;
    if (s.over) kit.sfx(s, "lose");
    return s;
  }

  function draw(s) {
    var cam = camOf(s);
    var scene = [FLOOR, SOLID];
    var lamps = [];
    s.lamps.forEach(function (l, i) {
      var y = l.y + Math.sin(s.t * 0.06 + i) * 0.08;
      scene.push(d3.sphere(l.x, y, l.z, 0.22, C.lamp, { detail: 1, emissive: true }), d3.sprite(l.x, y, l.z, { glow: 1, colour: C.lamp, strength: 0.6 }));
      lamps.push(d3.lamp(l.x, y + 0.3, l.z, C.lamp, 4));
    });
    drones(s).forEach(function (d) { scene.push(d3.shadow(d), d); });
    var list = d3.sky(cam, { sky: C.sky, horizon: C.fog, ground: C.ground });
    d3.render(cam, scene, { fog: C.fog, fogStart: 10, fogEnd: 30, lamps: lamps }).forEach(function (shape) { list.push(shape); });
    if (s.beam) list.push(["line", W * 0.8, H, W / 2, H / 2, C.beam, s.beam / 2]);
    // The sight in the middle, and a red edge after a hit.
    list.push(["line", W / 2 - 7, H / 2, W / 2 - 3, H / 2, C.ink, 1.5], ["line", W / 2 + 3, H / 2, W / 2 + 7, H / 2, C.ink, 1.5], ["line", W / 2, H / 2 - 7, W / 2, H / 2 - 3, C.ink, 1.5], ["line", W / 2, H / 2 + 3, W / 2, H / 2 + 7, C.ink, 1.5]);
    if (s.hurt > 30) list.push(["rect", 0, 0, W, H, C.drone + "55"]);
    return list;
  }

  // The game's own player, for "Watch a demo": it turns to the nearest drone and shoots, or walks to a lantern.
  function bot(s) {
    var me = s.me, goal = null, near = Infinity;
    s.drones.forEach(function (d) {
      var far = kit.dist(me.x, me.z, d.x, d.z);
      if (far < 9 && far < near) {
        near = far;
        goal = d;
      }
    });
    var shoot = Boolean(goal);
    if (!goal) s.lamps.forEach(function (l) {
      var far = kit.dist(me.x, me.z, l.x, l.z);
      if (far < near) {
        near = far;
        goal = l;
      }
    });
    if (!goal) return {};
    var off = Math.atan2(goal.x - me.x, goal.z - me.z) - s.yaw;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    var want = { stick: { x: kit.clamp(off * 4, -1, 1), y: 0 } };
    if (shoot) want.b = Math.abs(off) < 0.05 && s.cool === 0;
    else if (Math.abs(off) < 0.5) {
      want.stick.y = -0.8;
      // A crate in the way is jumped on.
      want.a = me.on.down && me.y < TALL && crateAt(me.x + Math.sin(s.yaw) * 0.6, me.z + Math.cos(s.yaw) * 0.6, 0.3) >= 0;
    }
    return want;
  }

  return { width: W, height: H, controls: ["stick", "a", "b"], action: "Jump", action2: "Fire", pointer: true, help: "Walk and turn with the stick or the arrows. Drag on the board to look round.", start: start, step: step, draw: draw, bot: bot };
}
