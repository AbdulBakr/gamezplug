// The checks every game passes before it is published: its metadata, its code, its artwork and a minute of play.
// The pull request workflow (.github/workflows/check.yml), `npm run check` and the platform's catalog sync all run
// these same checks, so what passes here is what gets published. Node only (it plays the game in node:vm).
import vm from "node:vm";
import { svgProblems } from "./svg.js";

export const LIMITS = { code: 48_000, shapes: 4000, playSteps: 3600, playMs: 5000 };
export const CATEGORIES = [
  { id: "action", name: "Action" },
  { id: "adventure", name: "Adventure" },
  { id: "arcade", name: "Arcade" },
  { id: "puzzle", name: "Puzzle" },
  { id: "strategy", name: "Strategy" },
  { id: "simulation", name: "Simulation" },
  { id: "word", name: "Word" },
  { id: "trivia", name: "Trivia" },
  { id: "learning", name: "Learning" },
  { id: "casual", name: "Casual" },
  { id: "kids-and-family", name: "Kids & family" },
  { id: "music", name: "Music & rhythm" },
  { id: "sports", name: "Sports" },
  { id: "racing", name: "Racing" },
  { id: "card-and-board", name: "Card & board" },
];
const LICENSES = ["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "MPL-2.0", "ISC", "Unlicense", "CC0-1.0"];
const KEYS = ["$schema", "id", "name", "summary", "description", "category", "tags", "author", "version", "license", "instructions", "theme", "layout", "players", "minutes", "art", "prompts", "origin"];
export const SECRET = /(sk_(live|test)_[A-Za-z0-9]{16}|ghp_[A-Za-z0-9]{20}|github_pat_[A-Za-z0-9_]{20}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10}|-----BEGIN [A-Z ]*PRIVATE KEY)/;

// What game code may not do. A game is a pure function of its state and its input: no page, no network, no timers,
// no clock, no randomness of its own and no way to build code from text.
const FORBIDDEN_TEXT = [
  [/<\s*\/?\s*script/i, "a <script> tag"],
  [/<\s*(iframe|object|embed|form|style|link|meta)\b/i, "a frame, form, style or link tag"],
  [/javascript:/i, "a javascript: address"],
];
const FORBIDDEN_CODE = [
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|sendBeacon|WebTransport|RTCPeerConnection)\b/, "network access"],
  [/\b(eval|Function|import|require)\s*\(/, "code evaluation or imports"],
  [/\bimport\s*[{*\w]/, "imports"],
  [/\b(document|window|globalThis|self|parent|top|frames|opener|navigator|location|history|localStorage|sessionStorage|indexedDB|caches|cookieStore|crypto|Worker|SharedWorker|ServiceWorker)\b/, "access to the page or the browser"],
  [/\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback|queueMicrotask|addEventListener|postMessage|MessageChannel|BroadcastChannel)\b/, "timers or events"],
  [/\b(constructor|__proto__|prototype|Reflect|Proxy|defineProperty|getPrototypeOf|setPrototypeOf|WebAssembly|Atomics|SharedArrayBuffer)\b/, "reaching into the language's internals"],
  [/\b(Math\.random)\b/, "Math.random (use the rand function start and step are given)"],
  [/\b(Date|performance)\b/, "the clock (a step is 1/60 of a second: count steps)"],
  [/\b(openai|GamesRuntime|GamesKit|CARD|GAMES)\b/, "the host's or the card's own objects"],
  [/\bwith\s*\(/, "with statements"],
  [/\[\s*["'`][^"'`]*["'`]\s*\+/, "building property names from strings"],
];
const codeOnly = (js) =>
  js
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ")
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, '""');

const text = (v, min, max) => typeof v === "string" && v.trim().length >= min && v.length <= max;

/** The problems with game.json, given the folder's name and the known themes. */
export function metaProblems(meta, folder, themes = ["nightfall"]) {
  const out = [];
  const say = (m) => out.push("game.json: " + m);
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return ["game.json is not a JSON object."];
  for (const k of Object.keys(meta)) if (!KEYS.includes(k)) say(`"${k}" is not a field (framework/game.schema.json lists them).`);
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(meta.id ?? "")) say("id must be 2 to 40 lowercase letters, digits and hyphens, starting with a letter.");
  else if (folder && meta.id !== folder) say(`id "${meta.id}" must be the folder's name, "${folder}".`);
  if (!text(meta.name, 2, 32)) say("name is required: 2 to 32 characters.");
  if (!text(meta.summary, 10, 140)) say("summary is required: 10 to 140 characters.");
  if (!text(meta.description, 20, 1200)) say("description is required: 20 to 1200 characters.");
  if (!CATEGORIES.some((c) => c.id === meta.category)) say(`category must be one of ${CATEGORIES.map((c) => c.id).join(", ")}.`);
  if (!Array.isArray(meta.tags) || !meta.tags.length || meta.tags.length > 6 || meta.tags.some((t) => !/^[a-z0-9][a-z0-9-]{1,23}$/.test(t))) say("tags: 1 to 6 lowercase words (letters, digits, hyphens).");
  else if (new Set(meta.tags).size !== meta.tags.length) say("tags must not repeat.");
  if (!meta.author || !text(meta.author.name, 2, 60)) say("author.name is required.");
  if (meta.author?.github !== undefined && !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(meta.author.github)) say("author.github must be a GitHub username.");
  if (meta.author?.url !== undefined && !/^https:\/\/\S{4,200}$/.test(meta.author.url)) say("author.url must be an https address.");
  if (!/^\d+\.\d+\.\d+$/.test(meta.version ?? "")) say("version must look like 1.0.0.");
  if (!LICENSES.includes(meta.license)) say(`license must be one of ${LICENSES.join(", ")} (the whole repository is MIT; a game may use another open license).`);
  const ins = meta.instructions;
  if (!ins || !text(ins.goal, 10, 240)) say("instructions.goal is required: 10 to 240 characters.");
  if (!ins || !Array.isArray(ins.controls) || !ins.controls.length || ins.controls.length > 6 || ins.controls.some((c) => !c || !text(c.keys, 1, 40) || !text(c.does, 1, 80))) say("instructions.controls: 1 to 6 of { keys, does }.");
  if (ins?.tips !== undefined && (!Array.isArray(ins.tips) || ins.tips.length > 5 || ins.tips.some((t) => !text(t, 1, 160)))) say("instructions.tips: at most 5 lines of 160 characters.");
  if (meta.theme !== undefined && !themes.includes(meta.theme)) say(`theme must be one of ${themes.join(", ")}.`);
  if (meta.layout !== undefined && !["stacked", "side", "compact"].includes(meta.layout)) say("layout must be stacked, side or compact.");
  if (meta.minutes !== undefined && !(Number.isInteger(meta.minutes) && meta.minutes >= 1 && meta.minutes <= 60)) say("minutes must be a whole number from 1 to 60.");
  if (meta.players !== undefined && meta.players !== 1) say("players must be 1 (multiplayer is not supported yet).");
  if (meta.art !== undefined && (meta.art.cover !== undefined && meta.art.cover !== "cover.svg")) say('art.cover must be "cover.svg".');
  if (meta.prompts !== undefined && (!Array.isArray(meta.prompts) || meta.prompts.length > 3 || meta.prompts.some((p) => !text(p, 2, 80)))) say("prompts: at most 3 lines of 80 characters.");
  const all = JSON.stringify(meta);
  if (SECRET.test(all)) say("looks like it holds a secret.");
  if (/<[a-z!/]/i.test(all)) say("text must be plain: no HTML.");
  return out;
}

/** The problems with game.js on its own: its size, its first line and what it may not use. */
export function codeProblems(code) {
  const out = [];
  if (!code || !code.trim()) return ["game.js is missing."];
  if (code.length > LIMITS.code) out.push(`game.js is ${code.length} characters; at most ${LIMITS.code}.`);
  if (!/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|\s)*function game\s*\(\s*ctx\s*\)\s*\{/.test(code)) out.push("game.js must start with `function game(ctx) {` (comments before it are fine).");
  if (/`/.test(codeOnly(code))) out.push("game.js: use ' or \" strings joined with +, not template literals.");
  if (/\\u\{?[0-9a-f]/i.test(codeOnly(code)) || /\\x[0-9a-f]{2}/i.test(codeOnly(code))) out.push("game.js: escaped names are not allowed outside strings.");
  for (const [re, what] of FORBIDDEN_TEXT) if (re.test(code)) out.push(`game.js writes ${what}, which a game may not.`);
  const c = codeOnly(code);
  for (const [re, what] of FORBIDDEN_CODE) if (re.test(c)) out.push(`game.js uses ${what}, which a game may not.`);
  if (SECRET.test(code)) out.push("game.js looks like it holds a secret.");
  return out;
}

/** The game function, as the card wraps it: strict, in a context with nothing of the page or of Node. */
export function loadGame(code, kitJs, timeout = 1000) {
  const ctx = vm.createContext({});
  if (kitJs) vm.runInContext(kitJs, ctx, { timeout });
  const factory = vm.runInContext(`(function () {\n"use strict";\n${code}\nreturn game;\n})()`, ctx, { timeout });
  return { factory, kit: ctx.GamesKit };
}

/**
 * Plays game.js for a minute of game time with made-up key presses, starting again after each game over, in a
 * sandbox that stops it after 5 seconds. Returns the problems and what happened.
 */
export function playProblems(code, kitJs, steps = LIMITS.playSteps) {
  const play = `(function () {
"use strict";
var game = (function () { "use strict";
${code}
return game; })();
function rngOf(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
var rng = rngOf(7), keys = rngOf(11);
var out = [];
var KINDS = { rect: 6, circle: 5, poly: 8, line: 6, text: 6 };
var report = { games: 1, overs: 0, best: 0, shapes: 0 };
["dark", "light"].forEach(function (mode) {
  var g = game({ mode: mode, kit: GamesKit });
  if (!g || typeof g !== "object") { out.push("game(ctx) must return an object with width, height, start, step and draw."); return; }
  ["start", "step", "draw"].forEach(function (k) { if (typeof g[k] !== "function") out.push("game(ctx) must return " + k + " as a function."); });
  ["width", "height"].forEach(function (k) { if (!(Number(g[k]) >= 64 && Number(g[k]) <= (k === "width" ? 480 : 640))) out.push("game(ctx) must return " + k + " as a number from 64 to " + (k === "width" ? 480 : 640) + "."); });
  if (g.controls !== undefined && (!Array.isArray(g.controls) || g.controls.some(function (c) { return ["left", "right", "up", "down", "a"].indexOf(c) < 0; }))) out.push('controls must list some of "left", "right", "up", "down" and "a".');
});
if (out.length) return { problems: out };
var g = game({ mode: "dark", kit: GamesKit });
var held = { left: false, right: false, up: false, down: false, a: false };
var s = g.start(rng);
var look = function (list, at) {
  if (!Array.isArray(list)) return "draw(state) must return a list of shapes (step " + at + ").";
  if (list.length > ${LIMITS.shapes}) return "draw(state) returned " + list.length + " shapes; at most ${LIMITS.shapes} (step " + at + ").";
  report.shapes = Math.max(report.shapes, list.length);
  for (var i = 0; i < list.length; i++) {
    var c = list[i];
    if (!Array.isArray(c) || !KINDS[c[0]]) return "draw(state): shape " + i + " is not one of rect, circle, poly, line, text (step " + at + ").";
    if (c.length < KINDS[c[0]]) return "draw(state): a " + c[0] + " needs at least " + KINDS[c[0]] + " values (step " + at + ").";
  }
  return "";
};
if (!s || typeof s !== "object") return { problems: ["start(rand) must return the state, an object."] };
var bad = look(g.draw(s), 0);
if (bad) return { problems: [bad] };
for (var n = 1; n <= ${steps}; n++) {
  var hit = { left: false, right: false, up: false, down: false, a: false };
  if (n % 6 === 0) ["left", "right", "up", "down", "a"].forEach(function (k) { var on = keys() < 0.3; if (on && !held[k]) hit[k] = true; held[k] = on; });
  var next = g.step(s, { left: held.left, right: held.right, up: held.up, down: held.down, a: held.a, hit: hit }, rng);
  if (next) s = next;
  if (!s || typeof s !== "object") return { problems: ["step must return the state, an object (step " + n + ")."] };
  if (s.score === undefined || !isFinite(Number(s.score))) return { problems: ["state.score must be a number (step " + n + ")."] };
  if (n % 15 === 0 || s.over) { bad = look(g.draw(s), n); if (bad) return { problems: [bad] }; }
  if (s.over) { report.overs++; report.best = Math.max(report.best, Number(s.score) || 0); s = g.start(rng); report.games++; }
}
return { problems: [], report: report };
})()`;
  try {
    const ctx = vm.createContext({});
    vm.runInContext(kitJs, ctx, { timeout: 1000 });
    const r = vm.runInContext(play, ctx, { timeout: LIMITS.playMs });
    return { problems: Array.from(r.problems || [], (m) => "game.js: " + m), report: r.report ? { ...r.report } : undefined };
  } catch (e) {
    const m = String((e && e.message) || e);
    return { problems: ["game.js " + (/timed out/i.test(m) ? "took more than 5 seconds for a minute of play: a step is too slow or never ends." : "stopped while it was played: " + m)] };
  }
}

/** Every problem with one game: { meta, code, cover } as read from its folder. */
export function gameProblems({ folder, meta, code, cover, extra = [] }, kitJs, themes) {
  const out = [...metaProblems(meta, folder, themes), ...codeProblems(code)];
  if (cover === undefined || cover === null) out.push("cover.svg is missing: every game needs artwork (16:9, see docs/artwork.md).");
  else out.push(...svgProblems(cover));
  for (const f of extra) out.push(`${f} is not part of a game folder (game.json, game.js, cover.svg, README.md).`);
  if (!out.length) out.push(...playProblems(code, kitJs).problems);
  return out;
}
