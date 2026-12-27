#!/usr/bin/env node
// Checks games, themes and layouts the way the pull request check does.
//
//   npm run check -- games/my-game                    one game
//   npm run check -- community/themes/my-theme.json   one community theme (or community/themes/my-theme, a folder)
//   npm run check -- community/layouts/my-layout      one community layout
//   npm run check:all                                  every game, theme, layout and plug-in listing
//
// Exit code 1 when anything fails. Each problem is one line in plain words.
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { readFramework, readGame, readLayouts, readPlugins, readThemesWithProblems } from "../framework/catalog.js";
import { LIMITS, botProblems, gameImages, gameProblems, layoutRenderProblems, playProblems } from "../framework/check.js";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const all = args.includes("--all");
const framework = readFramework(root);
let th;
try {
  th = readThemesWithProblems(root);
} catch (e) {
  console.error("✗ " + e.message);
  process.exit(1);
}
const ly = readLayouts(root);
// render(ctx) is run here, in a sandbox, with a sample game (the website only checks it without running it).
for (const l of [...ly.layouts]) {
  const bad = layoutRenderProblems(l.js);
  if (!bad.length) continue;
  ly.problems.push(...bad.map((b) => `${l.builtIn ? "framework" : "community"}/layouts/${l.id}: ${b}`));
  ly.layouts = ly.layouts.filter((x) => x !== l);
}
const themeIds = th.themes.map((t) => t.id);
const layoutIds = ly.layouts.map((l) => l.id);
const named = args.filter((a) => !a.startsWith("--")).map((a) => a.replace(/\/+$/, ""));
const community = named.filter((a) => a.startsWith("community/"));
const dirs = all
  ? readdirSync(join(root, "games")).filter((n) => statSync(join(root, "games", n)).isDirectory()).map((n) => join("games", n))
  : named.filter((a) => !a.startsWith("community/"));
if (!dirs.length && !community.length && !all) {
  console.error("Name a game folder (npm run check -- games/my-game), a theme or layout in community/, or use --all.");
  process.exit(2);
}
let failed = 0;
// A theme or layout named on its own: its problems are in the lists read above.
for (const c of community) {
  const m = /^community\/(themes\/([a-z][a-z0-9-]*)(?:\.json)?|layouts\/([a-z][a-z0-9-]*))$/.exec(c);
  if (!m) {
    console.log(`✗ ${c}: a theme is community/themes/<id>.json or community/themes/<id>/, and a layout is community/layouts/<id>.`);
    failed++;
    continue;
  }
  const mine = [...th.problems, ...ly.problems].filter((p) => p.startsWith(c + ":") || p.startsWith(c + "/"));
  const found = m[2] ? themeIds.includes(m[2]) : layoutIds.includes(m[3]);
  if (mine.length || !found) {
    failed++;
    console.log(`✗ ${c}`);
    for (const p of mine.length ? mine : ["not found."]) console.log("  - " + p.replace(c + ": ", ""));
  } else console.log(`✓ ${c}`);
}
for (const d of dirs) {
  const abs = resolve(root, d);
  if (!existsSync(abs) || dirname(abs) !== join(root, "games")) {
    console.log(`✗ ${d}: a game is a folder directly in games/.`);
    failed++;
    continue;
  }
  const g = readGame(root, basename(abs));
  const problems = gameProblems(g, framework.kitJs, themeIds, layoutIds);
  if (problems.length) {
    failed++;
    console.log(`✗ ${d}`);
    for (const p of problems) console.log("  - " + p);
  } else {
    const extras = { data: g.data ?? "", images: Object.keys(gameImages(g.images).images), chat: g.meta.chat ?? null };
    const r = playProblems(g.code, framework.kitJs, LIMITS.playSteps, extras).report;
    const b = botProblems(g.code, framework.kitJs, extras).report;
    const bytes = Object.values(g.images ?? {}).reduce((n, x) => n + x.length, 0);
    console.log(`✓ ${d}  (a minute of play: ${r.games} games, best ${r.best}, at most ${r.shapes} shapes${r.triangles ? ` and ${r.triangles} triangles` : ""} a frame${r.faces ? `; at most ${r.faces} 3D faces asked for in a frame, ${r.culled} of them culled` : ""}${b ? `; its bot ${b.won ? "wins" : "ends"} with ${b.score} in ${b.steps} steps, ${b.wins} of ${b.seeds} seeds won` : "; no bot"}${extras.chat ? `; ${r.asks ?? 0} questions to the assistant` : ""}${extras.images.length ? `; ${extras.images.length} pictures, ${Math.round(bytes / 1024)} KB` : ""})`);
  }
}
if (all) {
  const { plugins, problems } = readPlugins(root);
  for (const p of problems) console.log("✗ " + p);
  if (problems.length) failed++;
  else console.log(`✓ plugins/ (${plugins.length} listings)`);
  for (const p of [...th.problems, ...ly.problems]) console.log("✗ " + p);
  if (th.problems.length || ly.problems.length) failed++;
  console.log(`✓ themes: ${themeIds.join(", ")}`);
  console.log(`✓ layouts: ${layoutIds.join(", ")}`);
}
process.exit(failed ? 1 : 0);
