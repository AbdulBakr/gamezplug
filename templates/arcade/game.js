// Starter template: an arcade game. Things fall from the top; move the basket to catch the good ones and miss the
// bad ones. It shows every HUD component the runtime draws for you: score, level, lives, a timer and a progress bar.
// Change the rules, the shapes and the colours to make it yours (framework/README.md explains the contract).
function game(ctx) {
  var kit = ctx.kit;
  var W = 240;
  var H = 320;
  var light = ctx.mode === "light";
  var GOOD = "#7fd18b";
  var BAD = "#ff6b3d";

  function start(rand) {
    var s = { score: 0, over: false, won: false, lives: 3, level: 1, x: W / 2, drops: [], wait: 30, caught: 0 };
    kit.timer(s, "clock", 60); // a 60-second round
    s.time = kit.secondsLeft(s, "clock");
    s.progress = 0;
    s.status = "Catch the green, miss the orange";
    return s;
  }
  function step(s, input, rand) {
    // Move the basket.
    if (input.left) s.x -= 3;
    if (input.right) s.x += 3;
    s.x = kit.clamp(s.x, 20, W - 20);
    // Drop something new now and then; faster at higher levels.
    if (--s.wait <= 0) {
      s.wait = kit.int(rand, 18, 40) - s.level * 2;
      s.drops.push({ x: kit.int(rand, 10, W - 10), y: -8, good: rand() < 0.7, v: 1.2 + s.level * 0.3 + rand() * 0.6 });
    }
    var basket = { x: s.x - 20, y: H - 26, w: 40, h: 12 };
    s.drops = s.drops.filter(function (d) {
      d.y += d.v;
      if (kit.circleBox(d.x, d.y, 6, basket)) {
        if (d.good) {
          s.score += 10 * s.level;
          s.caught++;
        } else s.lives--;
        return false;
      }
      return d.y < H + 10;
    });
    // Ten catches go up a level.
    s.level = 1 + Math.floor(s.caught / 10);
    s.progress = (s.caught % 10) / 10;
    // The round ends when the clock runs out (a win) or the lives do.
    if (kit.tick(s, "clock")) {
      s.over = true;
      s.won = true;
    }
    if (s.lives <= 0) s.over = true;
    s.time = kit.secondsLeft(s, "clock");
    return s;
  }
  function draw(s) {
    var out = [kit.shape.rect(0, 0, W, H, "bg"), kit.shape.rect(0, H - 14, W, 14, light ? "#d9d5cd" : "#1a1e25")];
    s.drops.forEach(function (d) {
      out.push(kit.shape.circle(d.x, d.y, 6, d.good ? GOOD : BAD));
    });
    out.push(kit.shape.rect(s.x - 20, H - 26, 40, 12, "a1", 4));
    return out;
  }
  return {
    width: W,
    height: H,
    controls: ["left", "right"],
    help: "Left and right move the basket.",
    start: start,
    step: step,
    draw: draw,
  };
}
