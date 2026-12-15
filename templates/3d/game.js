// A 3D starter: dodge the blocks rolling down three lanes. draw(state) builds a scene with ctx.kit.d3 (boxes, a
// camera, a light and fog) and kit.d3.render turns it into the shapes the runtime paints. Change anything.
function game(ctx) {
  var kit = ctx.kit;
  var d3 = kit.d3;
  var W = 240;
  var H = 320;
  var dark = ctx.mode !== "light";
  var C = dark
    ? { sky: "#141a2e", fog: "#1e2742", floor: "#2b3556", lane: "#33406a", player: "#5fd4ff", block: "#ff8a5c", gem: "#ffd84a" }
    : { sky: "#cfe6ff", fog: "#e6f0ff", floor: "#b8c8e8", lane: "#a8badf", player: "#1478c8", block: "#e0552a", gem: "#e8a400" };
  var LANES = [-2, 0, 2];

  function start(rand) {
    return { score: 0, lives: 3, lane: 1, x: 0, things: [], gap: 30, run: 0, hurt: 0, over: false };
  }

  function step(s, input, rand) {
    if (s.over) return s;
    if (input.hit.left) s.lane = Math.max(0, s.lane - 1);
    if (input.hit.right) s.lane = Math.min(2, s.lane + 1);
    s.x = kit.lerp(s.x, LANES[s.lane], 0.25);
    s.run++;
    var speed = 0.25 + s.run / 6000;
    if (s.hurt > 0) s.hurt--;
    s.gap -= speed;
    if (s.gap <= 0) {
      s.things.push({ gem: rand() < 0.3, lane: kit.int(rand, 0, 2), z: 60 });
      s.gap = kit.lerp(6, 10, rand());
    }
    var keep = [];
    for (var i = 0; i < s.things.length; i++) {
      var t = s.things[i];
      var was = t.z;
      t.z -= speed;
      if (was > 0 && t.z <= 0 && Math.abs(LANES[t.lane] - s.x) < 0.9) {
        if (t.gem) {
          s.score += 5;
          continue;
        }
        if (s.hurt === 0) {
          s.lives--;
          s.hurt = 60;
          if (s.lives <= 0) s.over = true;
        }
      }
      if (t.z > -5) keep.push(t);
    }
    s.things = keep;
    if (s.run % 60 === 0) s.score++;
    return s;
  }

  function draw(s) {
    var cam = d3.camera({ x: 0, y: 3, z: -6, pitch: -0.3, fov: 65, far: 60, width: W, height: H });
    var scene = [d3.plane(0, 0, 25, 7, 70, C.floor)];
    for (var l = 0; l < 2; l++) scene.push(d3.plane(LANES[l] + 1, 0.01, 25, 0.08, 70, C.lane));
    for (var i = 0; i < s.things.length; i++) {
      var t = s.things[i];
      if (t.gem) scene.push(d3.sphere(LANES[t.lane], 0.6, t.z, 0.4, C.gem, { detail: 1 }));
      else scene.push(d3.box(LANES[t.lane], 0.5, t.z, 1.2, 1, 1, C.block, { yaw: t.z * 0.05 }));
    }
    if (s.hurt % 10 < 6) scene.push(d3.box(s.x, 0.4, 0, 0.9, 0.8, 0.9, C.player));
    var list = [["rect", 0, 0, W, H, C.sky]];
    var faces = d3.render(cam, scene, { fog: C.fog, fogStart: 20, fogEnd: 58 });
    for (i = 0; i < faces.length; i++) list.push(faces[i]);
    return list;
  }

  return { width: W, height: H, controls: ["left", "right"], help: "Left and right change lanes. Dodge the blocks, grab the gold.", start: start, step: step, draw: draw };
}
