"use strict";

export function mount(app, page) {
  if (!app || !page || typeof page.save !== "function") {
    throw new TypeError("Cubix Board needs a mount element and the page save API.");
  }

  const SIZES = [2, 3, 4, 5, 6];
  const POINTS_PER_LINE = 100;
  const COLORS = [
    { id: "coral", name: "Coral", base: "#f4475b", top: "#ff6676", bottom: "#d92f46", rim: "#ff96a1", glow: "rgba(255,77,98,.55)" },
    { id: "azure", name: "Azure", base: "#218bff", top: "#4ca6ff", bottom: "#1268d6", rim: "#82c5ff", glow: "rgba(40,148,255,.55)" },
    { id: "emerald", name: "Emerald", base: "#28c76f", top: "#4ce28f", bottom: "#1aa055", rim: "#83f5b4", glow: "rgba(46,216,115,.55)" },
    { id: "amber", name: "Amber", base: "#ff9f1c", top: "#ffbc47", bottom: "#dd7d06", rim: "#ffd985", glow: "rgba(255,167,38,.55)" },
    { id: "violet", name: "Violet", base: "#9b5cff", top: "#b684ff", bottom: "#7636e0", rim: "#d4b5ff", glow: "rgba(162,89,255,.55)" },
    { id: "cyan", name: "Cyan", base: "#0ec9d4", top: "#44e3ec", bottom: "#0699a6", rim: "#8bf4fa", glow: "rgba(20,212,224,.55)" },
  ];
  const PREVIEW = [0, 1, 2, 3, 1, 3, 0, 1, 2, 0, 1, 3, 3, 2, 0, 1];
  const DEFAULT_PROGRESS = {
    lastSize: 4,
    bestScores: {},
    bestMoves: {},
    hasSeenGuide: false,
    totalCompleted: 0,
    lastScrambles: {},
  };

  const audio = { context: null };
  const listeners = new AbortController();
  const popupTimers = new Set();
  let popupSequence = 0;
  let movementTimer = 0;
  let destroyed = false;
  let progress = loadProgress(page.saved);
  let game = {
    menuSize: progress.lastSize,
    size: progress.lastSize,
    grid: createScrambledGrid(progress.lastSize).grid,
    solvedRows: [],
    solvedCols: [],
    score: 0,
    moves: 0,
    history: [],
    status: "TITLE_MENU",
    showOverlay: false,
    guideMode: "NONE",
    postGuideSize: progress.lastSize,
    drag: null,
    popups: [],
    solutionPath: [],
    movingLine: null,
    lives: 3,
    hintTarget: null,
    hintMessage: "",
  };
  game.solvedRows = evaluateLines(game.grid).solvedRows;
  game.solvedCols = evaluateLines(game.grid).solvedCols;

  function markMovement(move) {
    if (movementTimer) window.clearTimeout(movementTimer);
    movementTimer = 0;
    if (move) {
      const board = app.querySelector(".board-grid");
      const gap = board ? parseFloat(window.getComputedStyle(board).columnGap) || 0 : 0;
      const step = board ? (board.getBoundingClientRect().width + gap) / game.size : 0;
      game.movingLine = { ...move, step, wrapDistance: step * (game.size - 1) };
    } else {
      game.movingLine = null;
    }
    if (game.movingLine) {
      movementTimer = window.setTimeout(() => {
        movementTimer = 0;
        game.movingLine = null;
      }, 260);
    }
  }

  function loadProgress(saved) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return { ...DEFAULT_PROGRESS };
    return {
      ...DEFAULT_PROGRESS,
      ...saved,
      lastSize: SIZES.includes(saved.lastSize) ? saved.lastSize : 4,
      bestScores: saved.bestScores && typeof saved.bestScores === "object" && !Array.isArray(saved.bestScores)
        ? saved.bestScores
        : {},
      bestMoves: saved.bestMoves && typeof saved.bestMoves === "object" && !Array.isArray(saved.bestMoves)
        ? saved.bestMoves
        : {},
      hasSeenGuide: saved.hasSeenGuide === true,
      totalCompleted: Number.isFinite(saved.totalCompleted) ? saved.totalCompleted : 0,
      lastScrambles: saved.lastScrambles && typeof saved.lastScrambles === "object" && !Array.isArray(saved.lastScrambles)
        ? saved.lastScrambles
        : {},
    };
  }

  function saveProgress() {
    page.save(progress);
  }

  function createSolvedGrid(size) {
    return Array.from({ length: size }, (_, row) =>
      Array.from({ length: size }, (_, col) => ({ id: row * size + col + 1, colorIndex: row }))
    );
  }

  function cloneGrid(grid) {
    return grid.map((row) => row.map((tile) => ({ ...tile })));
  }

  function gridSignature(grid) {
    return grid.map((row) => row.map((tile) => tile.colorIndex).join("")).join("|");
  }

  function rotateLine(grid, axis, index, direction) {
    const next = cloneGrid(grid);
    const size = grid.length;
    if (axis === "row") {
      for (let col = 0; col < size; col++) {
        const source = (col - direction + size) % size;
        next[index][col] = { ...grid[index][source] };
      }
    } else {
      for (let row = 0; row < size; row++) {
        const source = (row - direction + size) % size;
        next[row][index] = { ...grid[source][index] };
      }
    }
    return next;
  }

  function evaluateLines(grid) {
    const size = grid.length;
    const solvedRows = [];
    const solvedCols = [];
    for (let row = 0; row < size; row++) {
      if (grid[row].every((tile) => tile.colorIndex === grid[row][0].colorIndex)) solvedRows.push(row);
    }
    for (let col = 0; col < size; col++) {
      const color = grid[0][col].colorIndex;
      if (grid.every((row) => row[col].colorIndex === color)) solvedCols.push(col);
    }
    return {
      solvedRows,
      solvedCols,
      totalLines: solvedRows.length + solvedCols.length,
      isSolved: solvedRows.length === size || solvedCols.length === size,
    };
  }

  function canSolveInOneMove(grid) {
    for (let index = 0; index < grid.length; index++) {
      for (const direction of [-1, 1]) {
        if (evaluateLines(rotateLine(grid, "row", index, direction)).isSolved) return true;
        if (evaluateLines(rotateLine(grid, "col", index, direction)).isSolved) return true;
      }
    }
    return false;
  }

  function scoreDisorder(grid) {
    const size = grid.length;
    let adjacentMatches = 0;
    let displaced = 0;
    let runPenalty = 0;
    let nearSolvedPenalty = 0;
    let diversity = 0;

    for (let row = 0; row < size; row++) {
      const counts = new Map();
      let runLength = 1;
      for (let col = 0; col < size; col++) {
        const color = grid[row][col].colorIndex;
        counts.set(color, (counts.get(color) || 0) + 1);
        if (color !== row) displaced++;
        if (col > 0 && grid[row][col - 1].colorIndex === color) {
          adjacentMatches++;
          runLength++;
          if (runLength >= 3) runPenalty += 2;
        } else {
          runLength = 1;
        }
        if (row > 0 && grid[row - 1][col].colorIndex === color) adjacentMatches++;
      }
      const maxCount = Math.max(...counts.values());
      if (size >= 4 && maxCount >= size - 1) nearSolvedPenalty += 2;
      diversity += counts.size;
    }

    for (let col = 0; col < size; col++) {
      const counts = new Map();
      let runLength = 1;
      for (let row = 0; row < size; row++) {
        const color = grid[row][col].colorIndex;
        counts.set(color, (counts.get(color) || 0) + 1);
        if (row > 0 && grid[row - 1][col].colorIndex === color) {
          runLength++;
          if (runLength >= 3) runPenalty += 2;
        } else {
          runLength = 1;
        }
      }
      const maxCount = Math.max(...counts.values());
      if (size >= 4 && maxCount >= size - 1) nearSolvedPenalty += 2;
      diversity += counts.size;
    }

    const oneMovePenalty = canSolveInOneMove(grid) ? 400 : 0;
    const targetDisplaced = size * size * 0.52;
    const mixBonus = Math.round(60 - Math.abs(displaced - targetDisplaced) * 2.2);
    return mixBonus + diversity * 12 - adjacentMatches * 15 -
      runPenalty * 14 - nearSolvedPenalty * 22 - oneMovePenalty;
  }

  function createScrambledGrid(size, previousSignature = "") {
    if (size === 2) {
      const options = Array.from({ length: size }, (_, index) => {
        const move = { axis: "col", index, direction: 1 };
        const grid = rotateLine(createSolvedGrid(size), move.axis, move.index, move.direction);
        return {
          grid,
          signature: gridSignature(grid),
          solutionPath: [{ ...move, direction: -move.direction }],
        };
      });
      const available = options.filter((option) => option.signature !== previousSignature);
      const selected = available[Math.floor(Math.random() * available.length)] || options[0];
      return {
        grid: selected.grid,
        solutionPath: selected.solutionPath,
      };
    }

    const targetLines = 0;
    const moveCounts = { 3: 14, 4: 24, 5: 36, 6: 48 };
    const attempts = size >= 5 ? 360 : 300;
    const seen = new Set();
    const candidates = [];
    for (let attempt = 0; attempt < attempts; attempt++) {
      let grid = createSolvedGrid(size);
      const scrambleMoves = [];
      const moveCount = moveCounts[size] + Math.floor(Math.random() * (size * 3 + 4));
      let previousAxis = "";
      let previousIndex = -1;
      for (let step = 0; step < moveCount; step++) {
        const axis = step > 0 && Math.random() < 0.78
          ? (previousAxis === "row" ? "col" : "row")
          : (Math.random() < 0.5 ? "row" : "col");
        const available = Array.from({ length: size }, (_, index) => index).filter((index) =>
          !(axis === previousAxis && index === previousIndex)
        );
        const index = available[Math.floor(Math.random() * available.length)];
        const direction = Math.random() < 0.5 ? -1 : 1;
        grid = rotateLine(grid, axis, index, direction);
        scrambleMoves.push({ axis, index, direction });
        previousAxis = axis;
        previousIndex = index;
      }
      const result = evaluateLines(grid);
      if (!result.isSolved && result.totalLines <= targetLines && !canSolveInOneMove(grid)) {
        const signature = gridSignature(grid);
        if (signature !== previousSignature && !seen.has(signature)) {
          seen.add(signature);
          candidates.push({
            grid,
            score: scoreDisorder(grid),
            solutionPath: scrambleMoves.reverse().map((move) => ({ ...move, direction: -move.direction })),
          });
        }
      }
    }

    if (candidates.length) {
      candidates.sort((first, second) => second.score - first.score);
      const bestScore = candidates[0].score;
      const elite = candidates.slice(0, 8).filter((candidate) => candidate.score >= bestScore - 18);
      const selected = elite[Math.floor(Math.random() * elite.length)] || candidates[0];
      return {
        grid: selected.grid,
        solutionPath: selected.solutionPath,
      };
    }

    for (let attempt = 0; attempt < attempts * 4; attempt++) {
      let fallback = createSolvedGrid(size);
      const scrambleMoves = [];
      let previousAxis = "";
      let previousIndex = -1;
      const moveCount = moveCounts[size] + Math.floor(Math.random() * (size * 3 + 4));
      for (let step = 0; step < moveCount; step++) {
        const axis = step > 0 && Math.random() < 0.78
          ? (previousAxis === "row" ? "col" : "row")
          : (Math.random() < 0.5 ? "row" : "col");
        const available = Array.from({ length: size }, (_, index) => index).filter((index) =>
          !(axis === previousAxis && index === previousIndex)
        );
        const index = available[Math.floor(Math.random() * available.length)];
        const direction = Math.random() < 0.5 ? -1 : 1;
        fallback = rotateLine(fallback, axis, index, direction);
        scrambleMoves.push({ axis, index, direction });
        previousAxis = axis;
        previousIndex = index;
      }
      const result = evaluateLines(fallback);
      if (!result.isSolved && result.totalLines <= targetLines && !canSolveInOneMove(fallback) &&
        gridSignature(fallback) !== previousSignature) {
        return {
          grid: fallback,
          solutionPath: scrambleMoves.reverse().map((move) => ({ ...move, direction: -move.direction })),
        };
      }
    }
    throw new Error(`Unable to generate a valid ${size}×${size} scramble.`);
  }

  function createTutorialGrid() {
    return rotateLine(rotateLine(createSolvedGrid(4), "col", 0, 1), "row", 0, 1);
  }

  function diffLines(previous, next) {
    const gainedRows = next.solvedRows.filter((line) => !previous.solvedRows.includes(line));
    const lostRows = previous.solvedRows.filter((line) => !next.solvedRows.includes(line));
    const gainedCols = next.solvedCols.filter((line) => !previous.solvedCols.includes(line));
    const lostCols = previous.solvedCols.filter((line) => !next.solvedCols.includes(line));
    return {
      gainedRows,
      lostRows,
      gainedCols,
      lostCols,
      delta: (gainedRows.length + gainedCols.length - lostRows.length - lostCols.length) * POINTS_PER_LINE,
    };
  }

  function solvedColorSummary() {
    const complete = new Set();
    game.solvedRows.forEach((row) => complete.add(game.grid[row][0].colorIndex));
    game.solvedCols.forEach((col) => complete.add(game.grid[0][col].colorIndex));
    return Array.from({ length: game.size }, (_, index) => complete.has(index));
  }

  function saveUpdatedProgress() {
    progress.lastSize = game.menuSize;
    saveProgress();
  }

  function startLevel(size) {
    markMovement(null);
    game.size = size;
    game.menuSize = size;
    const scramble = createScrambledGrid(size, progress.lastScrambles[size] || "");
    game.grid = scramble.grid;
    game.solutionPath = scramble.solutionPath;
    game.lives = 3;
    game.hintTarget = null;
    game.hintMessage = "";
    const result = evaluateLines(game.grid);
    game.solvedRows = result.solvedRows;
    game.solvedCols = result.solvedCols;
    game.score = 0;
    game.moves = 0;
    game.history = [];
    game.status = "PLAYING";
    game.showOverlay = false;
    game.guideMode = "NONE";
    game.drag = null;
    game.popups = [];
    progress.lastSize = size;
    progress.lastScrambles[size] = gridSignature(game.grid);
    saveProgress();
    render();
  }

  function startGuide(targetSize) {
    markMovement(null);
    game.postGuideSize = targetSize;
    game.size = 4;
    game.grid = createTutorialGrid();
    const result = evaluateLines(game.grid);
    game.solvedRows = result.solvedRows;
    game.solvedCols = result.solvedCols;
    game.score = 0;
    game.moves = 0;
    game.history = [];
    game.status = "PLAYING";
    game.showOverlay = false;
    game.guideMode = "STEP_1";
    game.drag = null;
    game.popups = [];
    game.solutionPath = [];
    game.lives = 3;
    game.hintTarget = null;
    game.hintMessage = "";
    render();
  }

  function finishGuide() {
    progress.hasSeenGuide = true;
    progress.lastSize = game.postGuideSize;
    saveProgress();
    startLevel(game.postGuideSize);
  }

  function playFromMenu() {
    if (!progress.hasSeenGuide) startGuide(game.menuSize);
    else startLevel(game.menuSize);
  }

  function goHome() {
    game.status = "TITLE_MENU";
    game.showOverlay = false;
    game.guideMode = "NONE";
    game.menuSize = game.size;
    saveUpdatedProgress();
    render();
  }

  function makeMove(axis, index, direction) {
    if (game.status !== "PLAYING") return;
    if (game.guideMode === "STEP_1" && !(axis === "row" && index === 0 && direction === -1)) return;
    if (game.guideMode === "STEP_2" && !(axis === "col" && index === 0 && direction === -1)) return;
    if (game.guideMode === "DONE") return;

    const previousEvaluation = { solvedRows: game.solvedRows, solvedCols: game.solvedCols };
    game.history.push({
      grid: cloneGrid(game.grid),
      solvedRows: game.solvedRows.slice(),
      solvedCols: game.solvedCols.slice(),
      score: game.score,
      moves: game.moves,
      solutionPath: game.solutionPath.map((move) => ({ ...move })),
      move: { axis, index, direction },
    });
    if (game.history.length > 40) game.history.shift();
    if (game.guideMode === "NONE") {
      const suggestedMove = game.solutionPath[0];
      if (suggestedMove && suggestedMove.axis === axis &&
        suggestedMove.index === index && suggestedMove.direction === direction) {
        game.solutionPath.shift();
      } else {
        game.solutionPath.unshift({ axis, index, direction: -direction });
      }
    }
    game.hintTarget = null;
    game.hintMessage = "";
    markMovement({ axis, index, direction });
    game.grid = rotateLine(game.grid, axis, index, direction);
    const nextEvaluation = evaluateLines(game.grid);
    const diff = diffLines(previousEvaluation, nextEvaluation);
    game.solvedRows = nextEvaluation.solvedRows;
    game.solvedCols = nextEvaluation.solvedCols;
    game.score += diff.delta;
    game.moves++;
    const newPopups = [
      ...diff.gainedRows.map((index) => ({ axis: "row", index, delta: POINTS_PER_LINE })),
      ...diff.gainedCols.map((index) => ({ axis: "col", index, delta: POINTS_PER_LINE })),
      ...diff.lostRows.map((index) => ({ axis: "row", index, delta: -POINTS_PER_LINE })),
      ...diff.lostCols.map((index) => ({ axis: "col", index, delta: -POINTS_PER_LINE })),
    ].map((popup) => ({ ...popup, id: ++popupSequence }));
    game.popups.push(...newPopups);
    newPopups.forEach((popup) => {
      const timer = window.setTimeout(() => {
        popupTimers.delete(timer);
        game.popups = game.popups.filter((current) => current.id !== popup.id);
        if (!destroyed && game.status !== "TITLE_MENU") render();
      }, 840);
      popupTimers.add(timer);
    });

    if (game.guideMode === "STEP_1") {
      game.guideMode = "STEP_2";
      playSound("slide");
      render();
      return;
    }
    if (game.guideMode === "STEP_2") {
      game.guideMode = "DONE";
      progress.hasSeenGuide = true;
      saveProgress();
      playSound("victory");
      render();
      return;
    }
    if (nextEvaluation.isSolved) {
      game.status = "LEVEL_COMPLETE";
      game.showOverlay = true;
      const oldBestScore = progress.bestScores[game.size];
      const oldBestMoves = progress.bestMoves[game.size];
      progress.bestScores[game.size] = oldBestScore === undefined
        ? game.score
        : Math.max(oldBestScore, game.score);
      progress.bestMoves[game.size] = oldBestMoves === undefined
        ? game.moves
        : Math.min(oldBestMoves, game.moves);
      progress.totalCompleted++;
      saveProgress();
      if (typeof page.best === "function") page.best(game.score);
      playSound("victory");
    } else if (diff.delta > 0) {
      playSound("gain");
    } else if (diff.delta < 0) {
      playSound("lost");
    } else {
      playSound("slide");
    }
    render();
  }

  function undoMove() {
    if (!game.history.length || game.status !== "PLAYING" || game.guideMode !== "NONE") return;
    const previous = game.history.pop();
    markMovement(previous.move ? { ...previous.move, direction: -previous.move.direction } : null);
    game.grid = previous.grid;
    game.solvedRows = previous.solvedRows;
    game.solvedCols = previous.solvedCols;
    game.score = previous.score;
    game.moves = previous.moves;
    game.solutionPath = previous.solutionPath;
    game.hintTarget = null;
    game.hintMessage = "";
    playSound("slide");
    render();
  }

  function showHint() {
    if (game.status !== "PLAYING" || game.guideMode !== "NONE" || game.lives <= 0) return;
    const move = game.solutionPath[0];
    if (!move) return;
    game.lives--;
    game.hintTarget = { ...move };
    const line = move.axis === "row" ? "row" : "column";
    const direction = move.axis === "row"
      ? move.direction < 0 ? "left" : "right"
      : move.direction < 0 ? "up" : "down";
    game.hintMessage = `Hint: reverse ${line} ${move.index + 1} ${direction}.`;
    render();
  }

  function playSound(type) {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audio.context) audio.context = new AudioContextClass();
      const context = audio.context;
      if (context.state === "suspended") context.resume();
      const now = context.currentTime;
      const notes = type === "gain" ? [523.25, 659.25] :
        type === "victory" ? [523.25, 659.25, 783.99, 1046.5] : [];
      if (notes.length) {
        notes.forEach((frequency, index) => {
          const start = now + index * (type === "victory" ? 0.07 : 0.06);
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = type === "gain" ? "sine" : "sine";
          oscillator.frequency.setValueAtTime(frequency, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(type === "victory" ? 0.07 : 0.06, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, start + (type === "victory" ? 0.4 : 0.2));
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start(start);
          oscillator.stop(start + 0.42);
        });
      } else {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "triangle";
        const from = type === "lost" ? 290 : 210;
        oscillator.frequency.setValueAtTime(from, now);
        oscillator.frequency.exponentialRampToValueAtTime(type === "lost" ? 175 : 340, now + 0.08);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.13);
      }
    } catch (error) {
      console.warn("Audio playback is unavailable.", error);
    }
  }

  function tileBackground(color) {
    return `linear-gradient(155deg, ${color.top} 0%, ${color.base} 54%, ${color.bottom} 100%)`;
  }

  function arrowIcon(direction) {
    const rotation = { up: 0, right: 90, down: 180, left: 270 }[direction];
    return `<svg class="arrow-icon" viewBox="0 0 32 32" style="transform:rotate(${rotation}deg)" fill="none" aria-hidden="true"><path d="M16 5.5 26.5 24q.5 1-0.7 1H6.2q-1.2 0-.7-1z" fill="var(--arrow-fill)" stroke="var(--arrow-color)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }

  function renderArrow(axis, index, direction, directionName, lineSolved, guideTarget) {
    const edgeColorIndex = axis === "row"
      ? game.grid[index][direction === -1 ? 0 : game.size - 1].colorIndex
      : game.grid[direction === -1 ? 0 : game.size - 1][index].colorIndex;
    const activeTarget = guideTarget || game.hintTarget;
    const targeted = activeTarget && activeTarget.axis === axis &&
      activeTarget.index === index && activeTarget.direction === direction;
    const color = guideTarget
      ? targeted ? "#ff4040" : "#ffffff"
      : targeted ? "#7dd3fc" : COLORS[edgeColorIndex].rim;
    const fill = guideTarget && targeted
      ? "#ff4040"
      : targeted
        ? "#38bdf8"
      : `color-mix(in srgb, ${color} 20%, transparent)`;
    const guideActive = game.guideMode === "STEP_1" || game.guideMode === "STEP_2";
    const locked = guideActive && !targeted;
    const disabled = game.status !== "PLAYING" || game.guideMode === "DONE" || locked;
    const targetClass = targeted ? (guideActive ? " guide-target" : " hint-target") : "";
    const label = axis === "row"
      ? `Rotate row ${index + 1} ${direction === -1 ? "left" : "right"}`
      : `Rotate column ${index + 1} ${direction === -1 ? "upward" : "downward"}`;
    return `<button class="arrow-button${lineSolved ? " solved" : ""}${targetClass}" type="button" data-action="reverse" data-axis="${axis}" data-index="${index}" data-direction="${direction}" aria-label="${label}" title="${label}" style="--arrow-color:${color};--arrow-fill:${fill}" ${disabled ? "disabled" : ""} ${locked ? 'aria-hidden="true"' : ""}>${arrowIcon(directionName)}</button>`;
  }

  function renderMenu() {
    const logo = PREVIEW.map((index) => {
      const color = COLORS[index];
      return `<span class="logo-tile" style="background:${tileBackground(color)};box-shadow:0 0 0 1px ${color.rim}99,inset 0 1px 1px rgba(255,255,255,.34)"></span>`;
    }).join("");
    const sizes = SIZES.map((size) => {
      const selected = size === game.menuSize;
      const best = progress.bestMoves[size];
      return `<button class="size-option${selected ? " selected" : ""}" type="button" data-action="menu-size" data-size="${size}" role="radio" aria-checked="${selected}"><strong>${size}×${size}</strong><small>${best !== undefined ? `Best ${best}` : `${size} colors`}</small></button>`;
    }).join("");
    return `<main class="menu-screen blueprint"><section class="menu-content"><div class="logo-grid" aria-hidden="true">${logo}</div><h1>Cubix Board</h1><p class="menu-copy">Rotate rows and columns to align every color. No timer, pure focus.</p><div class="size-picker"><p class="eyebrow">Select grid size</p><div class="size-options" role="radiogroup" aria-label="Grid size">${sizes}</div></div><div class="menu-actions"><button class="play-button" type="button" data-action="play">▶ &nbsp; Play ${game.menuSize}×${game.menuSize}</button><button class="guide-link" type="button" data-action="open-guide">ⓘ &nbsp; Interactive guide</button></div></section></main>`;
  }

  function renderGame() {
    const size = game.size;
    const gap = size >= 6 ? 6 : size === 5 ? 7 : size === 4 ? 9 : size === 3 ? 11 : 12;
    const narrowFrame = app.getBoundingClientRect().width <= 520;
    const guideIsActive = game.guideMode === "STEP_1" || game.guideMode === "STEP_2";
    const widthInset = narrowFrame ? 90 : 116;
    const heightInset = (narrowFrame ? 200 : 220) +
      (guideIsActive ? 48 : game.hintMessage ? 32 : 0);
    const minimumBoardWidth = narrowFrame ? 116 : 144;
    const boardWidth = `max(${minimumBoardWidth}px, min(calc(var(--game-width, 100vw) - ${widthInset}px), calc(var(--game-height, 100dvh) - ${heightInset}px), 472px))`;
    const solvedRows = new Set(game.solvedRows);
    const solvedCols = new Set(game.solvedCols);
    const guideTarget = game.guideMode === "STEP_1"
      ? { axis: "row", index: 0, direction: -1 }
      : game.guideMode === "STEP_2"
        ? { axis: "col", index: 0, direction: -1 }
        : null;
    const sizeButtons = SIZES.map((value) =>
      `<button type="button" data-action="game-size" data-size="${value}" class="${value === size && game.guideMode === "NONE" ? "selected" : ""}" aria-pressed="${value === size && game.guideMode === "NONE"}">${value}×${value}</button>`
    ).join("");
    const summary = solvedColorSummary();
    const markers = summary.map((done, index) => {
      const color = COLORS[index];
      return `<span class="color-marker" title="${color.name}: ${done ? "aligned" : "mixed"}" style="background:${done ? color.top : `${color.base}55`};box-shadow:${done ? `0 0 10px ${color.glow}` : `inset 0 0 0 1.5px ${color.rim}90`}"></span>`;
    }).join("");
    const arrowTop = Array.from({ length: size }, (_, index) =>
      renderArrow("col", index, -1, "up", solvedCols.has(index), guideTarget)
    ).join("");
    const arrowBottom = Array.from({ length: size }, (_, index) =>
      renderArrow("col", index, 1, "down", solvedCols.has(index), guideTarget)
    ).join("");
    const arrowLeft = Array.from({ length: size }, (_, index) =>
      renderArrow("row", index, -1, "left", solvedRows.has(index), guideTarget)
    ).join("");
    const arrowRight = Array.from({ length: size }, (_, index) =>
      renderArrow("row", index, 1, "right", solvedRows.has(index), guideTarget)
    ).join("");
    const tiles = game.grid.flatMap((row, rowIndex) => row.map((tile, colIndex) => {
      const color = COLORS[tile.colorIndex] || COLORS[0];
      const isSolved = solvedRows.has(rowIndex) || solvedCols.has(colIndex);
      const movement = game.movingLine;
      const moving = movement && (movement.axis === "row"
        ? movement.index === rowIndex
        : movement.index === colIndex);
      const wraps = moving && (movement.axis === "row"
        ? movement.direction < 0 ? colIndex === size - 1 : colIndex === 0
        : movement.direction < 0 ? rowIndex === size - 1 : rowIndex === 0);
      const offset = moving
        ? wraps
          ? movement.direction * movement.wrapDistance
          : -movement.direction * movement.step
        : 0;
      const movementStyle = moving
        ? movement.axis === "row"
          ? `--move-x:${offset}px;--move-y:0`
          : `--move-x:0;--move-y:${offset}px`
        : "";
      return `<div class="tile${isSolved ? " solved" : ""}${moving ? ` moving-${movement.axis}` : ""}" style="--tile-rim:${color.rim};--tile-glow:${color.glow};${movementStyle};background:${tileBackground(color)};grid-row:${rowIndex + 1};grid-column:${colIndex + 1}" aria-label="${color.name} tile"></div>`;
    })).join("");
    const scorePopups = game.popups.map((popup) => {
      const position = popup.axis === "row"
        ? `top:${((popup.index + 0.5) / size) * 100}%;left:50%`
        : `left:${((popup.index + 0.5) / size) * 100}%;top:50%`;
      return `<span class="score-popup${popup.delta > 0 ? " gain" : " loss"}" style="${position}">${popup.delta > 0 ? "+" : ""}${popup.delta}</span>`;
    }).join("");
    const guideBanner = guideTarget
      ? `<div class="guide-banner" role="status"><p><strong>Step ${game.guideMode === "STEP_1" ? "1/2" : "2/2"}:</strong> ${game.guideMode === "STEP_1" ? 'Click the glowing <strong>left arrow</strong> on row 1 to reverse the row.' : 'Now click the glowing <strong>up arrow</strong> on column 1 to carry that block down.'}</p><button type="button" data-action="skip-guide">Skip</button></div>`
      : "";
    const scoreClass = game.score > 0 ? "positive" : game.score < 0 ? "negative" : "";
    const livesMarkup = `<span class="life-readout" aria-label="${game.lives} of 3 lives remaining"><span>Lives</span><strong>${"♥".repeat(game.lives)}${"♡".repeat(3 - game.lives)}</strong><button class="hint-button" type="button" data-action="hint" title="${game.lives ? "Hint (costs 1 life)" : "No lives left until the next game"}" aria-label="${game.lives ? "Get a hint, costs one life" : "No lives left until the next game"}" ${game.lives === 0 || game.status !== "PLAYING" || game.guideMode !== "NONE" ? "disabled" : ""}>Hint</button></span>`;
    const hintBanner = game.hintMessage
      ? `<div class="hint-banner" role="status">${game.hintMessage}</div>`
      : "";
    const completeModal = game.showOverlay && game.status === "LEVEL_COMPLETE"
      ? `<div class="modal-backdrop" role="presentation"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="complete-title"><p class="dialog-label">${size}×${size} complete</p><h2 id="complete-title">All colors aligned</h2><div class="dialog-stats"><span>Score <strong>${game.score}</strong></span><span>·</span><span>Moves <strong>${game.moves}</strong></span>${progress.bestMoves[size] !== undefined ? `<span>·</span><span>Best <strong>${progress.bestMoves[size]}</strong></span>` : ""}</div><div class="complete-actions"><button type="button" data-action="replay">↻ &nbsp; Replay</button><button class="primary" type="button" data-action="next">${size < 6 ? `Next (${size + 1}×${size + 1})` : "Start 2×2"} &nbsp; →</button></div></section></div>`
      : "";
    const guideModal = game.guideMode === "DONE"
      ? `<div class="modal-backdrop"><section class="dialog guide-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-title"><p class="dialog-label">Guide complete</p><h2 id="guide-title">Ready to play</h2><p class="dialog-copy">Every row or column you reverse carries blocks into the intersecting lines. Match all rows or columns to win.</p><button type="button" data-action="finish-guide">Start ${game.postGuideSize}×${game.postGuideSize} game</button></section></div>`
      : "";
    const utilityButtons = `
      <button class="utility-button home-button" type="button" data-action="home" title="Main screen" aria-label="Main screen">⌂</button>
      <button class="utility-button" type="button" data-action="undo" title="Undo (Ctrl+Z)" aria-label="Undo last move" ${game.history.length === 0 || game.status !== "PLAYING" || game.guideMode !== "NONE" ? "disabled" : ""}>↶</button>
      <button class="utility-button" type="button" data-action="shuffle" title="Shuffle board (R)" aria-label="Shuffle board">⤨</button>
      <button class="utility-button${guideTarget ? " active" : ""}" type="button" data-action="open-guide" title="Interactive guide" aria-label="Play interactive guide">ⓘ</button>`;
    const boardWidthStyle = `width:${boardWidth};--gap:${gap}px`;
    return `<div class="game-screen blueprint">
      <header class="topbar">
        <button class="wordmark" type="button" data-action="home">Cubix Board</button>
        <nav class="game-size-picker" aria-label="Grid size">${sizeButtons}</nav>
        <div class="utilities">${utilityButtons}</div>
      </header>
      <main class="game-main">
        ${guideBanner}${hintBanner}
        <div class="progress-strip">
          <div class="color-progress" aria-label="${summary.filter(Boolean).length} of ${size} colors aligned">${markers}</div>
          <div class="stats">
            <span>Score <strong class="${scoreClass}">${game.score}</strong></span>
            <span>·</span><span>Moves <strong>${game.moves}</strong></span>
            <span>·</span>${livesMarkup}
          </div>
        </div>
        <div class="board-layout" style="--gap:${gap}px;--tile-radius:9px">
          <div class="arrow-row" style="width:${boardWidth};grid-template-columns:repeat(${size},minmax(0,1fr));--gap:${gap}px">${arrowTop}</div>
          <div class="arrow-middle">
            <div class="arrow-side" style="height:${boardWidth};grid-template-rows:repeat(${size},minmax(0,1fr));--gap:${gap}px">${arrowLeft}</div>
            <div class="board-frame${game.status === "LEVEL_COMPLETE" ? " victory" : ""}" style="${boardWidthStyle}">
              <div class="board-grid" data-board style="grid-template-columns:repeat(${size},minmax(0,1fr));grid-template-rows:repeat(${size},minmax(0,1fr));gap:${gap}px">${tiles}</div>
              ${scorePopups}
            </div>
            <div class="arrow-side" style="height:${boardWidth};grid-template-rows:repeat(${size},minmax(0,1fr));--gap:${gap}px">${arrowRight}</div>
          </div>
          <div class="arrow-row" style="width:${boardWidth};grid-template-columns:repeat(${size},minmax(0,1fr));--gap:${gap}px">${arrowBottom}</div>
        </div>
      </main>
      <footer class="game-footer">Click any side arrow or swipe to rotate a row or column by one tile. +100 per line set, −100 if broken.</footer>
      ${completeModal}${guideModal}
    </div>`;
  }

  function render() {
    if (destroyed) return;
    app.innerHTML = game.status === "TITLE_MENU" ? renderMenu() : renderGame();
  }

  app.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    if (action === "menu-size") {
      game.menuSize = Number(button.dataset.size);
      progress.lastSize = game.menuSize;
      saveProgress();
      render();
    } else if (action === "play") {
      playFromMenu();
    } else if (action === "open-guide") {
      startGuide(game.status === "TITLE_MENU" ? game.menuSize : game.size);
    } else if (action === "home") {
      goHome();
    } else if (action === "game-size") {
      startLevel(Number(button.dataset.size));
    } else if (action === "reverse") {
      makeMove(button.dataset.axis, Number(button.dataset.index), Number(button.dataset.direction));
    } else if (action === "undo") {
      undoMove();
    } else if (action === "shuffle") {
      startLevel(game.size);
    } else if (action === "hint") {
      showHint();
    } else if (action === "skip-guide" || action === "finish-guide") {
      finishGuide();
    } else if (action === "replay") {
      startLevel(game.size);
    } else if (action === "next") {
      startLevel(game.size < 6 ? game.size + 1 : 2);
    }
  }, { signal: listeners.signal });

  app.addEventListener("pointerdown", (event) => {
    const board = event.target.closest("[data-board]");
    if (!board || game.status !== "PLAYING" || game.guideMode !== "NONE" || event.button > 0) return;
    const rect = board.getBoundingClientRect();
    board.setPointerCapture(event.pointerId);
    game.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      row: Math.max(0, Math.min(game.size - 1, Math.floor((event.clientY - rect.top) / (rect.height / game.size)))),
      col: Math.max(0, Math.min(game.size - 1, Math.floor((event.clientX - rect.left) / (rect.width / game.size)))),
    };
  }, { signal: listeners.signal });

  app.addEventListener("pointerup", (event) => {
    if (!game.drag || game.drag.pointerId !== event.pointerId) return;
    const drag = game.drag;
    game.drag = null;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    const axis = Math.abs(dx) >= Math.abs(dy) ? "row" : "col";
    const distance = axis === "row" ? dx : dy;
    makeMove(axis, axis === "row" ? drag.row : drag.col, distance >= 0 ? 1 : -1);
  }, { signal: listeners.signal });

  app.addEventListener("pointercancel", () => {
    game.drag = null;
  }, { signal: listeners.signal });

  window.addEventListener("keydown", (event) => {
    if (!event.composedPath().includes(app)) return;
    if (game.status === "TITLE_MENU") return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undoMove();
    } else if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === "r" && game.guideMode === "NONE") {
      startLevel(game.size);
    }
  }, { signal: listeners.signal });

  app.tabIndex = 0;
  render();
  return {
    destroy() {
      destroyed = true;
      listeners.abort();
      markMovement(null);
      popupTimers.forEach((timer) => window.clearTimeout(timer));
      popupTimers.clear();
      if (audio.context) {
        audio.context.close().catch((error) => console.warn("Audio context could not be closed.", error));
        audio.context = null;
      }
      app.replaceChildren();
    },
  };
}
