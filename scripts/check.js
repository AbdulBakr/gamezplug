#!/usr/bin/env node
// Checks games the way the pull request check does.
//
//   npm run check -- games/my-game          one game
//   npm run check:all                        every game, every theme and every plug-in listing
//
// Exit code 1 when anything fails. Each problem is one line in plain words.
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { readFramework, readGame, readPlugins, readThemes } from "../framework/catalog.js";
import { gameProblems, playProblems } from "../framework/check.js";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const all = args.includes("--all");
const framework = readFramework(root);
let themes;
try {
  themes = readThemes(root);
} catch (e) {
  console.error("✗ " + e.message);
  process.exit(1);
}
const themeIds = themes.map((t) => t.id);
const dirs = all
  ? readdirSync(join(root, "games")).filter((n) => statSync(join(root, "games", n)).isDirectory()).map((n) => join("games", n))
  : args.filter((a) => !a.startsWith("--"));
if (!dirs.length) {
  console.error("Name a game folder (npm run check -- games/my-game) or use --all.");
  process.exit(2);
}
let failed = 0;
for (const d of dirs) {
  const abs = resolve(root, d);
  if (!existsSync(abs) || !abs.startsWith(join(root, "games") + "/") || abs.split("/").length !== join(root, "games").split("/").length + 1) {
    console.log(`✗ ${d}: a game is a folder directly in games/.`);
    failed++;
    continue;
  }
  const g = readGame(root, basename(abs));
  const problems = gameProblems(g, framework.kitJs, themeIds);
  if (problems.length) {
    failed++;
    console.log(`✗ ${d}`);
    for (const p of problems) console.log("  - " + p);
  } else {
    const r = playProblems(g.code, framework.kitJs).report;
    console.log(`✓ ${d}  (a minute of play: ${r.games} games, best ${r.best}, at most ${r.shapes} shapes a frame)`);
  }
}
if (all) {
  const { plugins, problems } = readPlugins(root);
  for (const p of problems) console.log("✗ " + p);
  if (problems.length) failed++;
  else console.log(`✓ plugins/ (${plugins.length} listings)`);
  console.log(`✓ framework/themes/ (${themeIds.join(", ")})`);
}
process.exit(failed ? 1 : 0);
