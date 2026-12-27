function game(ctx) {
  // Campus Grand Prix is a page game (framework/README.md): the card runs the page in data.txt. This is what plays
  // where a browser cannot start it: a flat street circuit, seen from above, with the same battery to manage.
  var sh = ctx.kit.shape, W = 360, H = 240, ROAD = 104, CAR = H - 48;
  function middle(z) {
    return W / 2 + Math.sin(z / 330) * 70 + Math.sin(z / 121 + 1) * 24;
  }
  function car(out, x, y, color) {
    out.push(sh.rect(x - 9, y - 8, 4, 6, "fg"));
    out.push(sh.rect(x + 5, y - 8, 4, 6, "fg"));
    out.push(sh.rect(x - 10, y + 6, 5, 8, "fg"));
    out.push(sh.rect(x + 5, y + 6, 5, 8, "fg"));
    out.push(sh.poly(color, [x - 2, y - 15, x + 2, y - 15, x + 5, y + 13, x - 5, y + 13]));
    out.push(sh.rect(x - 8, y - 16, 16, 3, color));
    out.push(sh.rect(x - 8, y + 13, 16, 4, color));
  }
  return {
    width: W,
    height: H,
    controls: ["left", "right", "a"],
    action: "Boost",
    help: "Left and right steer. Hold Boost to spend the battery. Do not touch the walls or the other cars. The full 3D race needs a browser with WebGL 2.",
    start: function () {
      var rivals = [], i;
      for (i = 0; i < 5; i++) rivals.push({ z: 260 + i * 240, lane: (i % 3 - 1) * 28, v: 1.7 + i * 0.12 });
      return { score: 0, over: false, x: middle(0), v: 0, z: 0, t: 0, on: 0, charge: 60, passed: 0, rivals: rivals };
    },
    step: function (s, input) {
      var i, r, use = input.a && s.charge > 0;
      s.t += 1;
      s.on += ((use ? 1 : 0) - s.on) * 0.08;
      s.charge = Math.max(0, Math.min(100, s.charge + (use ? -0.6 : 0.14)));
      s.v = (s.v + (input.right ? 0.42 : 0) - (input.left ? 0.42 : 0)) * 0.9;
      s.x += s.v;
      s.z += 2.3 + Math.min(1.2, s.t / 3000) + s.on * 1.7;
      if (Math.abs(s.x - middle(s.z)) > ROAD / 2 - 9) s.over = true;
      for (i = 0; i < s.rivals.length; i++) {
        r = s.rivals[i];
        r.z += r.v;
        if (Math.abs(r.z - s.z) < 27 && Math.abs(middle(r.z) + r.lane - s.x) < 16) s.over = true;
        if (r.z < s.z - 70) {
          s.passed += 1;
          r.z = s.z + 1130;
          r.lane = ((s.passed * 2 + i) % 3 - 1) * 28;
        }
      }
      s.score = Math.floor(s.z / 10) + s.passed * 50;
      if (s.t >= 3600) s.over = true;
      return s;
    },
    draw: function (s) {
      var out = [sh.rect(0, 0, W, H, "bg")], i, y, z, m, r;
      for (i = 0; i <= 30; i++) {
        y = i * 8;
        z = s.z + CAR - y;
        m = middle(z);
        out.push(sh.rect(0, y, Math.max(0, m - ROAD / 2), 8.5, "a2"));
        out.push(sh.rect(m + ROAD / 2, y, Math.max(0, W - m - ROAD / 2), 8.5, "a2"));
        if (Math.floor(z / 24) % 2 === 0) {
          out.push(sh.rect(m - ROAD / 2, y, 4, 8.5, "fg"));
          out.push(sh.rect(m + ROAD / 2 - 4, y, 4, 8.5, "fg"));
        }
      }
      for (i = 0; i < s.rivals.length; i++) {
        r = s.rivals[i];
        y = CAR - (r.z - s.z);
        if (y > -20 && y < H + 20) car(out, middle(r.z) + r.lane, y, "a3");
      }
      if (s.on > 0.1) out.push(sh.line(s.x, CAR + 18, s.x, CAR + 18 + 16 * s.on, "a1", 4));
      car(out, s.x, CAR, "a1");
      out.push(sh.rect(10, H - 16, 104, 10, "bg"));
      out.push(sh.rect(12, H - 14, s.charge, 6, "a1"));
      if (s.t < 300) {
        out.push(sh.rect(20, 14, W - 40, 44, "bg"));
        out.push(sh.text(W / 2, 32, "The 3D race needs a browser with WebGL 2.", "fg", 12, "center"));
        out.push(sh.text(W / 2, 48, "Here is a simple street race instead.", "fg", 12, "center"));
      }
      return out;
    },
  };
}
