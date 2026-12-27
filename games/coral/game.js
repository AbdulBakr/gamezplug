function game(ctx) {
  // Coral is a page game (framework/README.md): the card runs the page in data.txt. This is what plays where a browser
  // cannot start it: a flat coast road with the sea on one side that still says why.
  var kit = ctx.kit, sh = kit.shape, W = 360, H = 240, Y = H - 46, L = 120, R = 280;
  function bend(z) {
    return Math.sin(z / 170) * 26 + Math.sin(z / 61) * 8;
  }
  return {
    width: W,
    height: H,
    controls: ["left", "right"],
    help: "Left and right steer. Stay on the road, pass the traffic and collect the shells. The full 3D town needs a browser with WebGL 2.",
    start: function () {
      return { score: 0, over: false, x: 240, z: 0, t: 0, next: 90, things: [] };
    },
    step: function (s, input, rand) {
      var i, o, y, x, v = 2.2 + Math.min(1.8, s.t / 2200);
      s.t += 1;
      s.z += v;
      if (input.left) s.x -= 2.6;
      if (input.right) s.x += 2.6;
      s.x = Math.max(L - 10, Math.min(R + 10, s.x));
      s.next -= v;
      if (s.next <= 0) {
        x = rand() < 0.5 ? 160 : 240;
        s.things.push({ x: x, z: s.z + H, car: true });
        s.things.push({ x: 400 - x, z: s.z + H + 20, car: false });
        s.next = 125;
      }
      for (i = s.things.length - 1; i >= 0; i--) {
        o = s.things[i];
        y = Y - (o.z - s.z);
        if (o.car && Math.abs(y - Y) < 30 && Math.abs(o.x - s.x) < 19) s.over = true;
        else if (!o.car && Math.abs(y - Y) < 20 && Math.abs(o.x - s.x) < 18) {
          s.score += 10;
          s.things.splice(i, 1);
        } else if (y > H + 40) s.things.splice(i, 1);
      }
      if (s.t >= 5400) s.over = true;
      return s;
    },
    draw: function (s) {
      var out = [sh.rect(0, 0, W, H, "bg")], i, o, y, b;
      for (i = 0; i < 16; i++) {
        y = i * 15;
        b = bend(s.z + Y - y) - bend(s.z);
        out.push(sh.rect(0, y, Math.max(0, L - 52 + b), 16, "a3"));
        out.push(sh.rect(L - 6 + b, y, 4, 16, "fg"));
        out.push(sh.rect(R + 2 + b, y, 4, 16, "fg"));
        if (Math.floor((s.z + Y - y) / 30) % 2 === 0) out.push(sh.rect(198 + b, y, 3, 12, "fg"));
      }
      for (i = 0; i < s.things.length; i++) {
        o = s.things[i];
        y = Y - (o.z - s.z);
        b = bend(o.z) - bend(s.z);
        if (o.car) {
          out.push(sh.rect(o.x - 9 + b, y - 16, 18, 32, "a1"));
          out.push(sh.rect(o.x - 6 + b, y - 6, 12, 8, "bg"));
        } else out.push(sh.circle(o.x + b, y, 7, "a2"));
      }
      out.push(sh.rect(s.x - 9, Y - 16, 18, 32, "a2"));
      out.push(sh.rect(s.x - 6, Y - 7, 12, 8, "bg"));
      if (s.t < 300) {
        out.push(sh.rect(20, 20, W - 40, 44, "bg"));
        out.push(sh.text(W / 2, 38, "The 3D town needs a browser with WebGL 2.", "fg", 12, "center"));
        out.push(sh.text(W / 2, 54, "Here is a simple coast drive instead.", "fg", 12, "center"));
      }
      return out;
    },
  };
}
