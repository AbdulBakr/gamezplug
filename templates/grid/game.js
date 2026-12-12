// Starter template: a grid puzzle. Every tile is dark or lit; pressing a tile flips it and its four neighbours. Light
// the whole board to clear the level. It shows a cursor on a grid, the action button, a move count in the status line
// and the progress bar. Change the rule in flip() to make your own puzzle (framework/README.md explains the contract).
function game(ctx) {
  var kit = ctx.kit;
  var N = 5;
  var C = 44;
  var PAD = 10;
  var W = N * C + PAD * 2;
  var H = W;

  function flip(board, x, y) {
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var nx = x + d[0];
      var ny = y + d[1];
      if (nx >= 0 && ny >= 0 && nx < N && ny < N) board[ny][nx] = !board[ny][nx];
    });
  }
  function lit(board) {
    var n = 0;
    board.forEach(function (row) {
      row.forEach(function (v) {
        if (v) n++;
      });
    });
    return n;
  }
  // A level is made by flipping from a fully lit board, so it can always be solved.
  function level(s, rand) {
    s.board = kit.grid(N, N, true);
    for (var i = 0; i < 2 + s.level * 2; i++) flip(s.board, kit.int(rand, 0, N - 1), kit.int(rand, 0, N - 1));
    if (lit(s.board) === N * N) flip(s.board, 2, 2);
    s.moves = 0;
  }
  function start(rand) {
    var s = { score: 0, over: false, level: 1, cx: 2, cy: 2, wait: 0 };
    level(s, rand);
    return status(s);
  }
  function status(s) {
    s.progress = lit(s.board) / (N * N);
    s.status = s.moves + (s.moves === 1 ? " move" : " moves");
    return s;
  }
  function step(s, input, rand) {
    if (s.wait > 0) {
      if (--s.wait === 0) {
        s.level++;
        if (s.level > 8) {
          s.over = true;
          s.won = true;
        } else level(s, rand);
      }
      return status(s);
    }
    var hit = input.hit;
    if (hit.left) s.cx = Math.max(0, s.cx - 1);
    if (hit.right) s.cx = Math.min(N - 1, s.cx + 1);
    if (hit.up) s.cy = Math.max(0, s.cy - 1);
    if (hit.down) s.cy = Math.min(N - 1, s.cy + 1);
    if (hit.a) {
      flip(s.board, s.cx, s.cy);
      s.moves++;
      if (lit(s.board) === N * N) {
        s.score += Math.max(10, 100 - s.moves * 5) * s.level;
        s.wait = 45;
      }
    }
    return status(s);
  }
  function draw(s) {
    var out = [kit.shape.rect(0, 0, W, H, "bg")];
    for (var y = 0; y < N; y++)
      for (var x = 0; x < N; x++) {
        var px = PAD + x * C;
        var py = PAD + y * C;
        out.push(kit.shape.rect(px + 3, py + 3, C - 6, C - 6, s.board[y][x] ? "a1" : "card2", 6));
      }
    out.push(kit.shape.rect(PAD + s.cx * C, PAD + s.cy * C, C, 3, "fg"));
    out.push(kit.shape.rect(PAD + s.cx * C, PAD + s.cy * C + C - 3, C, 3, "fg"));
    if (s.wait > 0) out = out.concat(kit.shape.banner(PAD + 20, H / 2 - 18, W - PAD * 2 - 40, 36, "Level clear", "card", "fg", 13));
    return out;
  }
  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Flip",
    help: "Arrows move the cursor, space or Flip flips a tile and its neighbours. Light the whole board.",
    start: start,
    step: step,
    draw: draw,
  };
}
