function game(ctx) {
  var kit = ctx.kit;
  var W = 360;
  var H = 420;
  var BOARD = 300;
  var TOP = 82;
  var MAX_LEVEL = 5;
  var COLORS = ["#f4475b", "#218bff", "#28c76f", "#ff9f1c", "#9b5cff", "#0ec9d4"];

  function solvedBoard(size) {
    var board = [];
    for (var row = 0; row < size; row++) {
      board[row] = [];
      for (var col = 0; col < size; col++) board[row][col] = row;
    }
    return board;
  }

  function copyBoard(board) {
    var copy = [];
    for (var row = 0; row < board.length; row++) copy[row] = board[row].slice();
    return copy;
  }

  function rotateLine(board, axis, index, direction) {
    var size = board.length;
    var value;
    var i;
    if (axis === "row") {
      if (direction > 0) {
        value = board[index][size - 1];
        for (i = size - 1; i > 0; i--) board[index][i] = board[index][i - 1];
        board[index][0] = value;
      } else {
        value = board[index][0];
        for (i = 0; i < size - 1; i++) board[index][i] = board[index][i + 1];
        board[index][size - 1] = value;
      }
    } else if (direction > 0) {
      value = board[size - 1][index];
      for (i = size - 1; i > 0; i--) board[i][index] = board[i - 1][index];
      board[0][index] = value;
    } else {
      value = board[0][index];
      for (i = 0; i < size - 1; i++) board[i][index] = board[i + 1][index];
      board[size - 1][index] = value;
    }
    return board;
  }

  function lineCount(board) {
    var size = board.length;
    var count = 0;
    for (var row = 0; row < size; row++) {
      var same = true;
      for (var col = 1; col < size; col++) if (board[row][col] !== board[row][0]) same = false;
      if (same) count++;
    }
    for (var x = 0; x < size; x++) {
      var columnSame = true;
      for (var y = 1; y < size; y++) if (board[y][x] !== board[0][x]) columnSame = false;
      if (columnSame) count++;
    }
    return count;
  }

  function won(board) {
    var size = board.length;
    var rows = 0;
    var cols = 0;
    for (var row = 0; row < size; row++) {
      var same = true;
      for (var col = 1; col < size; col++) if (board[row][col] !== board[row][0]) same = false;
      if (same) rows++;
    }
    for (var x = 0; x < size; x++) {
      var columnSame = true;
      for (var y = 1; y < size; y++) if (board[y][x] !== board[0][x]) columnSame = false;
      if (columnSame) cols++;
    }
    return rows === size || cols === size;
  }

  function oneMoveFromWin(board) {
    var size = board.length;
    for (var index = 0; index < size; index++) {
      for (var direction = -1; direction <= 1; direction += 2) {
        var rowBoard = rotateLine(copyBoard(board), "row", index, direction);
        if (won(rowBoard)) return true;
        var colBoard = rotateLine(copyBoard(board), "col", index, direction);
        if (won(colBoard)) return true;
      }
    }
    return false;
  }

  function boardHash(board) {
    var hash = 17;
    for (var row = 0; row < board.length; row++)
      for (var col = 0; col < board.length; col++)
        hash = (hash * 37 + board[row][col] + 1) % 2147483647;
    return hash;
  }

  function scramble(size, rand, previousHash) {
    if (size === 2) {
      var index = kit.int(rand, 0, 1);
      var tiny = rotateLine(solvedBoard(size), "col", index, 1);
      if (boardHash(tiny) === previousHash) tiny = rotateLine(solvedBoard(size), "col", 1 - index, 1);
      return tiny;
    }
    var backup = null;
    for (var attempt = 0; attempt < 240; attempt++) {
      var board = solvedBoard(size);
      var previousAxis = "";
      var previousIndex = -1;
      var steps = size * 6 + kit.int(rand, 0, size * 3);
      for (var step = 0; step < steps; step++) {
        var axis = kit.int(rand, 0, 1) === 0 ? "row" : "col";
        var line = kit.int(rand, 0, size - 1);
        if (axis === previousAxis && line === previousIndex) line = (line + 1) % size;
        var direction = kit.int(rand, 0, 1) === 0 ? -1 : 1;
        rotateLine(board, axis, line, direction);
        previousAxis = axis;
        previousIndex = line;
      }
      var hash = boardHash(board);
      if (lineCount(board) === 0 && hash !== previousHash) {
        if (!oneMoveFromWin(board)) return board;
        if (!backup) backup = board;
      }
    }
    if (backup) return backup;
    throw new Error("Could not make a mixed, solvable board.");
  }

  function keep(s) {
    s.save = { last: s.last.slice() };
  }

  function beginLevel(s, rand) {
    s.size = s.level + 1;
    var slot = s.size - 2;
    s.board = scramble(s.size, rand, s.last[slot]);
    s.last[slot] = boardHash(s.board);
    keep(s);
    s.cx = Math.floor(s.size / 2);
    s.cy = Math.floor(s.size / 2);
    s.axis = "row";
    s.direction = 1;
    s.moves = 0;
    s.lines = 0;
    s.wait = 0;
    s.progress = (s.level - 1) / MAX_LEVEL;
    s.status = "Align every row or every column";
  }

  function start(rand, saved) {
    var last = [-1, -1, -1, -1, -1];
    if (saved && typeof saved === "object" && Array.isArray(saved.last)) {
      for (var i = 0; i < last.length; i++) {
        if (typeof saved.last[i] === "number" && isFinite(saved.last[i])) last[i] = Math.floor(saved.last[i]);
      }
    }
    var s = { score: 0, over: false, level: 1, last: last };
    beginLevel(s, rand);
    return s;
  }

  function move(s, axis, index, direction) {
    var before = s.lines;
    rotateLine(s.board, axis, index, direction);
    s.lines = lineCount(s.board);
    s.moves++;
    s.score += (s.lines - before) * 100;
    s.status = (axis === "row" ? "Row " : "Column ") + (index + 1) +
      (direction < 0 ? (axis === "row" ? " left" : " up") : (axis === "row" ? " right" : " down"));
    if (won(s.board)) {
      s.score += s.level * 100;
      s.progress = s.level / MAX_LEVEL;
      if (s.level === MAX_LEVEL) {
        s.over = true;
        s.won = true;
        s.status = "All five boards aligned";
      } else {
        s.wait = 45;
        s.status = "Board clear";
      }
    }
  }

  function clamp(value, max) {
    return Math.max(0, Math.min(max - 1, value));
  }

  function step(s, input, rand) {
    if (s.over) return s;
    if (s.wait > 0) {
      s.wait--;
      if (s.wait === 0) {
        s.level++;
        beginLevel(s, rand);
      }
      return s;
    }

    var hit = input && input.hit ? input.hit : {};
    if (hit.left) {
      s.cx = clamp(s.cx - 1, s.size);
      s.axis = "row";
      s.direction = -1;
    } else if (hit.right) {
      s.cx = clamp(s.cx + 1, s.size);
      s.axis = "row";
      s.direction = 1;
    } else if (hit.up) {
      s.cy = clamp(s.cy - 1, s.size);
      s.axis = "col";
      s.direction = -1;
    } else if (hit.down) {
      s.cy = clamp(s.cy + 1, s.size);
      s.axis = "col";
      s.direction = 1;
    }

    var p = input && input.pointer;
    var swipe = kit.pointer.swipe(p, 14);
    var pointerUsed = Boolean(p && (p.hit || p.up));
    if (swipe) {
      var cell = Math.floor(BOARD / s.size);
      var left = Math.floor((W - cell * s.size) / 2);
      var x = clamp(Math.floor((p.fromX - left) / cell), s.size);
      var y = clamp(Math.floor((p.fromY - TOP) / cell), s.size);
      if (swipe === "left" || swipe === "right") {
        s.cx = x;
        s.cy = y;
        move(s, "row", y, swipe === "left" ? -1 : 1);
      } else if (swipe === "up" || swipe === "down") {
        s.cx = x;
        s.cy = y;
        move(s, "col", x, swipe === "up" ? -1 : 1);
      }
    } else if (p && p.hit) {
      var tapCell = Math.floor(BOARD / s.size);
      var boardLeft = Math.floor((W - tapCell * s.size) / 2);
      if (p.x >= boardLeft && p.x < boardLeft + tapCell * s.size && p.y >= TOP && p.y < TOP + tapCell * s.size) {
        s.cx = Math.floor((p.x - boardLeft) / tapCell);
        s.cy = Math.floor((p.y - TOP) / tapCell);
      }
    }

    if (hit.a && !pointerUsed && !s.over && s.wait === 0) {
      move(s, s.axis, s.axis === "row" ? s.cy : s.cx, s.direction);
    }
    return s;
  }

  function draw(s) {
    var size = s.size;
    var cell = Math.floor(BOARD / size);
    var boardSize = cell * size;
    var left = Math.floor((W - boardSize) / 2);
    var out = [kit.shape.rect(0, 0, W, H, "bg")];
    out.push(kit.shape.text(W / 2, 22, "CUBIX BOARD", "fg", 12, "center"));
    out.push(kit.shape.text(12, 45, "Level " + s.level + " / " + MAX_LEVEL, "a1", 8, "left"));
    out.push(kit.shape.text(W - 12, 45, "Score " + s.score, "fg", 8, "right"));
    out.push(kit.shape.text(W / 2, 62, size + " x " + size + "  -  " + s.moves + " moves", "muted", 8, "center"));
    out.push(kit.shape.text(W / 2, 75, s.status, "muted", 7, "center"));
    out.push(kit.shape.rect(left - 4, TOP - 4, boardSize + 8, boardSize + 8, "card", 8));
    for (var row = 0; row < size; row++) {
      for (var col = 0; col < size; col++) {
        var x = left + col * cell;
        var y = TOP + row * cell;
        out.push(kit.shape.rect(x + 2, y + 2, cell - 4, cell - 4, COLORS[s.board[row][col]], Math.min(7, cell / 6)));
      }
    }
    var cx = left + s.cx * cell;
    var cy = TOP + s.cy * cell;
    if (s.axis === "row") {
      out.push(kit.shape.rect(left - 3, TOP + s.cy * cell + 2, 2, cell - 4, "a1"));
      out.push(kit.shape.rect(left + boardSize + 1, TOP + s.cy * cell + 2, 2, cell - 4, "a1"));
      out.push(kit.shape.text(s.direction < 0 ? left - 11 : left + boardSize + 11, cy + cell / 2, s.direction < 0 ? "<" : ">", "a1", 11, "center"));
    } else {
      out.push(kit.shape.rect(left + s.cx * cell + 2, TOP - 3, cell - 4, 2, "a1"));
      out.push(kit.shape.rect(left + s.cx * cell + 2, TOP + boardSize + 1, cell - 4, 2, "a1"));
      out.push(kit.shape.text(cx + cell / 2, s.direction < 0 ? TOP - 8 : TOP + boardSize + 12, s.direction < 0 ? "^" : "v", "a1", 10, "center"));
    }
    out.push(kit.shape.rect(cx + 2, cy + 2, cell - 4, 2, "fg"));
    out.push(kit.shape.rect(cx + 2, cy + cell - 4, cell - 4, 2, "fg"));
    out.push(kit.shape.rect(cx + 2, cy + 2, 2, cell - 4, "fg"));
    out.push(kit.shape.rect(cx + cell - 4, cy + 2, 2, cell - 4, "fg"));
    if (s.wait > 0) out = out.concat(kit.shape.banner(left + 18, TOP + boardSize / 2 - 18, boardSize - 36, 36, "Board clear", "card", "fg", 12));
    return out;
  }

  return {
    width: W,
    height: H,
    controls: ["left", "up", "down", "right", "a"],
    action: "Rotate",
    pointer: true,
    help: "Arrows choose a row or column and its direction; press Rotate to shift it one tile. Swipe a line to move it directly. Align every row or every column.",
    start: start,
    step: step,
    draw: draw,
  };
}
