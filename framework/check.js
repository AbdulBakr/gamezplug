// The checks every game passes before it is published: its metadata, its code, its artwork and a minute of play.
// The pull request workflow (.github/workflows/check.yml), `npm run check` and the platform's catalog sync all run
// these same checks, so what passes here is what gets published. Node only (it plays the game in node:vm).
import vm from "node:vm";
import { createHash } from "node:crypto";
import { PAGE_GAMES } from "./card.js";
import { svgProblems } from "./svg.js";

export const LIMITS = { code: 48_000, shapes: 4000, playSteps: 3600, playMs: 5000, botSteps: 36_000, botMs: 10_000, data: 256_000, images: 24, imageBytes: 256_000, page: 1_000_000 };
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
const KEYS = ["$schema", "id", "name", "summary", "description", "category", "tags", "author", "version", "license", "instructions", "theme", "layout", "players", "minutes", "art", "prompts", "challenge", "rooms", "origin", "chat"];
/** The layouts that come with the framework (runtime.css). Contributed ones are in community/layouts/<id>/. */
export const LAYOUTS = ["stacked", "side", "compact", "arena", "handheld"];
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

/** The problems with game.json, given the folder's name and the known themes and layouts. */
export function metaProblems(meta, folder, themes = ["nightfall"], layouts = LAYOUTS) {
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
  if (meta.layout !== undefined && !layouts.includes(meta.layout)) say(`layout must be one of ${layouts.join(", ")}.`);
  if (meta.rooms !== undefined && typeof meta.rooms !== "boolean") say("rooms must be true or false.");
  if (meta.challenge !== undefined && typeof meta.challenge !== "boolean") say("challenge must be true or false.");
  if (meta.minutes !== undefined && !(Number.isInteger(meta.minutes) && meta.minutes >= 1 && meta.minutes <= 60)) say("minutes must be a whole number from 1 to 60.");
  if (meta.players !== undefined && meta.players !== 1) say("players must be 1 (multiplayer is not supported yet).");
  if (meta.art !== undefined && (meta.art.cover !== undefined && meta.art.cover !== "cover.svg")) say('art.cover must be "cover.svg".');
  if (meta.prompts !== undefined && (!Array.isArray(meta.prompts) || meta.prompts.length > 3 || meta.prompts.some((p) => !text(p, 2, 80)))) say("prompts: at most 3 lines of 80 characters.");
  if (meta.chat !== undefined) chatProblems(meta.chat, say);
  const all = JSON.stringify(meta);
  if (SECRET.test(all)) say("looks like it holds a secret.");
  if (/<[a-z!/]/i.test(all)) say("text must be plain: no HTML.");
  return out;
}

/** The parts an answer from the assistant may have (kit.chat; mcp.js answer_game). */
export const CHAT_ANSWER = ["picks", "word", "number", "say"];
/**
 * game.json chat: what a game that talks with the assistant may say to it. Every sentence the assistant reads is here,
 * so a reviewer sees all of them; the running game only fills the {places}.
 */
function chatProblems(c, say) {
  const plain = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!plain(c)) return say("chat must be an object: { role, asks, answer }.");
  for (const k of Object.keys(c)) if (!["role", "asks", "answer"].includes(k)) say(`chat.${k} is not a field.`);
  if (!text(c.role, 20, 700)) say("chat.role is required: who the assistant is in the game and its rules, 20 to 700 characters.");
  const asks = plain(c.asks) ? Object.entries(c.asks) : [];
  if (!asks.length || asks.length > 4) say("chat.asks: 1 to 4 questions, each a name and its text.");
  for (const [k, v] of asks) {
    if (!/^[a-z][a-zA-Z0-9]{0,23}$/.test(k)) say(`chat.asks: "${k.slice(0, 30)}" must be a short name of letters and digits.`);
    if (!text(v, 5, 400)) say(`chat.asks.${k}: 5 to 400 characters.`);
    else if (/[{}]/.test(v.replace(/\{[a-z][a-zA-Z0-9]*\}/g, ""))) say(`chat.asks.${k}: a place to fill looks like {word}.`);
  }
  const parts = plain(c.answer) ? Object.entries(c.answer) : [];
  if (!parts.length) say(`chat.answer: what the assistant answers with, some of ${CHAT_ANSWER.join(", ")}.`);
  for (const [k, v] of parts) {
    if (!CHAT_ANSWER.includes(k)) { say(`chat.answer.${k} is not one of ${CHAT_ANSWER.join(", ")}.`); continue; }
    if (!plain(v) || !text(v.about, 5, 200)) { say(`chat.answer.${k}.about is required: what goes in it, 5 to 200 characters.`); continue; }
    const known = { picks: ["about", "max"], number: ["about", "min", "max"] }[k] ?? ["about"];
    for (const f of Object.keys(v)) if (!known.includes(f)) say(`chat.answer.${k}.${f} is not a field.`);
    if (k === "picks" && !(Number.isInteger(v.max) && v.max >= 1 && v.max <= 12)) say("chat.answer.picks.max: a whole number from 1 to 12.");
    if (k === "number" && !(Number.isInteger(v.min) && Number.isInteger(v.max) && v.min < v.max)) say("chat.answer.number: min and max, whole numbers.");
  }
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

/**
 * The problems with a game's data.txt: text the game gets as ctx.data, such as a word list or its levels. It is read
 * as UTF-8 and handed over as it is, so it may hold anything printable, within the size limit.
 */
export function dataProblems(data) {
  if (data === null || data === undefined) return [];
  if (typeof data !== "string") return ["data.txt is not text."];
  const out = [];
  if (data.startsWith("gamezplug-page")) {
    // A page game (card.js PAGE_GAMES): one line that says so, then a compressed script.
    if (data.length > LIMITS.page) out.push(`data.txt is ${data.length} characters; at most ${LIMITS.page} for a page game.`);
    else if (!/^gamezplug-page 1 [0-9a-f]{16}\nH4sI[A-Za-z0-9+/]+={0,2}\n?$/.test(data)) out.push("data.txt is not a page game's packed page: build it again (framework/README.md, \"Page games\").");
    if (SECRET.test(data)) out.push("data.txt looks like it holds a secret.");
    return out;
  }
  if (data.length > LIMITS.data) out.push(`data.txt is ${data.length} characters; at most ${LIMITS.data}.`);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffd]/.test(data)) out.push("data.txt must be plain UTF-8 text: no control characters or bytes that are not text.");
  if (SECRET.test(data)) out.push("data.txt looks like it holds a secret.");
  return out;
}

const PICTURE_KINDS = [
  { ext: ["png"], mime: "image/png", magic: (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x) },
  { ext: ["jpg", "jpeg"], mime: "image/jpeg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: ["webp"], mime: "image/webp", magic: (b) => String.fromCharCode(b[0], b[1], b[2], b[3]) === "RIFF" && String.fromCharCode(b[8], b[9], b[10], b[11]) === "WEBP" },
];
export const IMAGE_NAME = /^([a-z0-9-]{1,32})\.(png|jpg|jpeg|webp)$/;
/**
 * The problems with a game's images/ folder, and its pictures as data: addresses by name (the name is the file's
 * name without its extension). `files` is { "<file name>": bytes (a Uint8Array) }.
 */
export function gameImages(files) {
  const problems = [];
  const images = {};
  const names = Object.keys(files ?? {}).sort();
  if (names.length > LIMITS.images) problems.push(`images/ holds ${names.length} files; at most ${LIMITS.images}.`);
  let total = 0;
  for (const f of names) {
    const m = IMAGE_NAME.exec(f);
    if (!m) {
      problems.push(`images/${f}: a picture is named with lowercase letters, digits and hyphens, and is .png, .jpg or .webp.`);
      continue;
    }
    const b = files[f];
    if (!(b instanceof Uint8Array) || b.length < 16) {
      problems.push(`images/${f} is not a picture.`);
      continue;
    }
    total += b.length;
    const kind = PICTURE_KINDS.find((k) => k.ext.includes(m[2]));
    if (!kind.magic(b)) {
      problems.push(`images/${f} is not a ${m[2] === "jpg" ? "JPEG" : m[2].toUpperCase()} file.`);
      continue;
    }
    if (images[m[1]]) {
      problems.push(`images/${f}: two pictures are called ${m[1]}.`);
      continue;
    }
    images[m[1]] = `data:${kind.mime};base64,${Buffer.from(b).toString("base64")}`;
  }
  if (total > LIMITS.imageBytes) problems.push(`images/ is ${total} bytes; at most ${LIMITS.imageBytes} in all.`);
  return { problems, images };
}

/** The game function, as the card wraps it: strict, in a context with nothing of the page or of Node. */
export function loadGame(code, kitJs, timeout = 1000) {
  const ctx = vm.createContext({});
  if (kitJs) vm.runInContext(kitJs, ctx, { timeout });
  const factory = vm.runInContext(`(function () {\n"use strict";\n${code}\nreturn game;\n})()`, ctx, { timeout });
  return { factory, kit: ctx.GamesKit };
}

/**
 * The made-up brand the checker plays every game with for a quarter of a minute: whose game it is, as a host hands it
 * over (framework/README.md, "Whose game it is"). Every name is fiction; the pictures it names stand in for the host's.
 */
export const SAMPLE_BRAND = { name: "Example Expo 2027", tagline: "The made-up expo", colours: { a1: "#ff7a1f", a2: "#1fc8ff", ink: "#1b1300", bg: "#141a2e", fg: "#fff6e4" }, logo: "brand-logo", sponsors: [{ name: "Example Systems", logo: "brand-sponsor-0" }, { name: "Villa Azul" }, { name: "Harbor Lane Arcade", logo: "brand-sponsor-2", ratio: 2 }] };
export const BRAND_STEPS = 900;
/** How long the checker plays a game with a chat block as in a chat, answering its questions. */
export const CHAT_STEPS = 1800;

/**
 * Plays game.js for a minute of game time with made-up key presses, starting again after each game over, in a
 * sandbox that stops it after 5 seconds; then a quarter of a minute more as a host's branded game (the sample
 * brand, whose pictures count as the game's). Returns the problems and what happened.
 */
export function playProblems(code, kitJs, steps = LIMITS.playSteps, { data = "", images = [], brand = SAMPLE_BRAND, chat = null } = {}) {
  const play = `(function () {
"use strict";
var game = (function () { "use strict";
${code}
return game; })();
var gameData = ${JSON.stringify(typeof data === "string" ? data : "").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")};
var pictures = ${JSON.stringify(images)};
var brand = ${JSON.stringify(brand)};
var chat = ${JSON.stringify(chat)};
// The days the checker plays: today and around it, a leap day, the first day and days far off.
var DAYS = [${dayToday()}, ${dayToday() + 1}, ${dayToday() - 1}, 10285, 0, 20000, 9131, 36524];
var dayAt = 0;
var talk = { on: false, keep: null, answer: null };
var nextDay = function () { return { day: DAYS[dayAt++ % DAYS.length], chat: talk }; };
function rngOf(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
var rng = rngOf(7), keys = rngOf(11);
var out = [];
var KINDS = { rect: 6, circle: 5, poly: 8, line: 6, text: 6, glow: 5, grad: 7, image: 6, three: 6 };
var report = { games: 1, overs: 0, best: 0, shapes: 0, saves: 0 };
// The game plays with a kit whose kit.d3.render also counts: what the scenes of a frame hold, and what was out of view.
var frame = { asked: 0, culled: 0 };
var d3 = Object.assign({}, GamesKit.d3, { render: function (cam, meshes, o) {
  var n = {};
  var list = GamesKit.d3.render(cam, meshes, Object.assign({}, o, { stats: n }));
  frame.asked += n.asked;
  frame.culled += n.culled;
  if (o && o.stats) ["asked", "culled", "painted"].forEach(function (k) { o.stats[k] = (o.stats[k] || 0) + n[k]; });
  return list;
} });
var kit = Object.freeze(Object.assign({}, GamesKit, { d3: Object.freeze(d3) }));
var paint = function (g, s) {
  frame = { asked: 0, culled: 0 };
  var list = g.draw(s);
  if (frame.asked > (report.faces || 0)) { report.faces = frame.asked; report.culled = frame.culled; }
  return list;
};
var lastSave;
// state.save is what the game asks the page to keep: small plain data that start(rand, saved) gets back.
var numbersOnly = function (v, depth) {
  if (v === null || typeof v === "boolean") return true;
  if (typeof v === "number") return isFinite(v);
  if (typeof v !== "object" || depth > 4) return false;
  if (Array.isArray(v)) return v.every(function (x) { return numbersOnly(x, depth + 1); });
  return Object.keys(v).every(function (k) { return /^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(k) && numbersOnly(v[k], depth + 1); });
};
var saveOf = function (s, at) {
  if (s.save === undefined) return "";
  var js;
  try { js = JSON.stringify(s.save); } catch (e) { return "state.save must be plain data (step " + at + ")."; }
  if (typeof js !== "string") return "state.save must be plain data (step " + at + ").";
  if (js.length > 2000) return "state.save is " + js.length + " characters as JSON; at most 2000 (step " + at + ").";
  if (!numbersOnly(JSON.parse(js), 0)) return "state.save may hold numbers, true, false and null only, in lists and under names of up to 16 letters, digits and _ : no text (step " + at + ").";
  if (js !== lastSave) { lastSave = js; report.saves++; }
  return "";
};
["dark", "light"].forEach(function (mode) {
  var g = game({ mode: mode, kit: kit, data: gameData });
  if (!g || typeof g !== "object") { out.push("game(ctx) must return an object with width, height, start, step and draw."); return; }
  ["start", "step", "draw"].forEach(function (k) { if (typeof g[k] !== "function") out.push("game(ctx) must return " + k + " as a function."); });
  ["width", "height"].forEach(function (k) { if (!(Number(g[k]) >= 64 && Number(g[k]) <= (k === "width" ? 480 : 640))) out.push("game(ctx) must return " + k + " as a number from 64 to " + (k === "width" ? 480 : 640) + "."); });
  if (g.controls !== undefined && (!Array.isArray(g.controls) || g.controls.some(function (c) { return ["left", "right", "up", "down", "a", "b", "stick"].indexOf(c) < 0; }))) out.push('controls must list some of "left", "right", "up", "down", "a", "b" and "stick".');
  else if (g.controls) {
    if (g.controls.indexOf("stick") >= 0 && g.controls.some(function (c) { return ["left", "right", "up", "down"].indexOf(c) >= 0; })) out.push('controls: "stick" takes the place of "left", "right", "up" and "down"; list one or the other.');
    if (g.controls.indexOf("b") >= 0 && g.letters === true) out.push('controls: "b" cannot go with letters: true, which takes its keys.');
  }
  if (g.action2 !== undefined && !(typeof g.action2 === "string" && g.action2.length >= 1 && g.action2.length <= 12)) out.push("action2 must be the label of the b button, 1 to 12 characters.");
  if (g.pointer !== undefined && typeof g.pointer !== "boolean") out.push("pointer must be true or false.");
  if (g.letters !== undefined && typeof g.letters !== "boolean") out.push("letters must be true or false.");
  if (g.keyboard !== undefined && typeof g.keyboard !== "boolean") out.push("keyboard must be true or false.");
});
if (out.length) return { problems: out };
var look = function (list, at) {
  if (!Array.isArray(list)) return "draw(state) must return a list of shapes (step " + at + ").";
  if (list.length > ${LIMITS.shapes}) return "draw(state) returned " + list.length + " shapes; at most ${LIMITS.shapes} (step " + at + ").";
  report.shapes = Math.max(report.shapes, list.length);
  var views = 0;
  for (var i = 0; i < list.length; i++) {
    var c = list[i];
    if (!Array.isArray(c) || !KINDS[c[0]]) return "draw(state): shape " + i + " is not one of rect, circle, poly, line, text, glow, grad, image, three (step " + at + ").";
    if (c.length < KINDS[c[0]]) return "draw(state): a " + c[0] + " needs at least " + KINDS[c[0]] + " values (step " + at + ").";
    if (c[0] === "image" && pictures.indexOf(c[1]) < 0) return "draw(state): there is no picture called " + JSON.stringify(String(c[1]).slice(0, 40)) + " in images/ (step " + at + ").";
    // A 3D view (kit.three): its numbers, meshes and pictures are looked at, and how much it holds is counted.
    if (c[0] === "three") {
      if (++views > GamesKit.three.max.views) return "draw(state) returned " + views + " three views; at most " + GamesKit.three.max.views + " (step " + at + ").";
      var wrong = GamesKit.three.problem(c, pictures);
      if (wrong) return "draw(state): " + wrong + " (step " + at + ").";
      var seen = GamesKit.three.read(c);
      report.triangles = Math.max(report.triangles || 0, seen ? seen.tris : 0);
    }
  }
  return "";
};
var held = { left: false, right: false, up: false, down: false, a: false, b: false, back: false };
var stick = null;
var was4 = {};
var ptr = { x: 0, y: 0, down: false, fromX: 0, fromY: 0 };
// Plays one game for a number of steps with made-up presses, restarting after each game over; says what went wrong.
// A question to the assistant (kit.chat.ask): it must fit game.json, and is answered like a chat does: with a new start
// from the code's numbers. The answers go round: names from the question, nonsense, and nothing at all.
var asked = 0;
var answerTo = function (ask) {
  var names = [];
  Object.keys(ask.values).forEach(function (k) { if (Array.isArray(ask.values[k])) names = ask.values[k].concat(names); });
  var some = names.filter(function () { return keys() < 0.25; }).slice(0, 4);
  return [
    { picks: some, word: names[0] || "YES", number: 1 + Math.floor(keys() * 9), say: "Let me think about that one." },
    { picks: some.map(function (x) { return " " + String(x).toLowerCase() + ". "; }), number: "3" },
    { picks: ["not on the board", "<b>", ""], word: "?!", number: -1e9, say: new Array(400).join("so ") },
    {},
  ][asked % 4];
};
var play = function (g, count) {
  if (!g || typeof g !== "object") return "game(ctx) must return an object with width, height, start, step and draw.";
  var s = g.start(rng, lastSave === undefined ? null : JSON.parse(lastSave), nextDay()), bad = look(paint(g, s), 0);
  if (!s || typeof s !== "object") return "start(rand) must return the state, an object.";
  if (bad) return bad;
  for (var n = 1; n <= count; n++) {
    var hit = { left: false, right: false, up: false, down: false, a: false, b: false, back: false };
    if (n % 6 === 0) ["left", "right", "up", "down", "a"].forEach(function (k) { var on = keys() < 0.3; if (on && !held[k]) hit[k] = true; held[k] = on; });
    // The second button is pressed, and the stick is pushed every way and let go, for a game that asks for them.
    var asks = Array.isArray(g.controls) ? g.controls : [];
    if (n % 6 === 0 && asks.indexOf("b") >= 0) { var onB = keys() < 0.3; if (onB && !held.b) hit.b = true; held.b = onB; }
    if (asks.indexOf("stick") < 0) stick = null;
    else if (n % 6 === 0) {
      var way = keys() * Math.PI * 2, far = keys() < 0.2 ? 0 : keys();
      stick = { x: Math.cos(way) * far, y: Math.sin(way) * far };
      hit.left = hit.right = hit.up = hit.down = false;
      [["left", stick.x <= -0.5], ["right", stick.x >= 0.5], ["up", stick.y <= -0.5], ["down", stick.y >= 0.5]].forEach(function (d) { if (d[1] && !was4[d[0]]) hit[d[0]] = true; held[d[0]] = was4[d[0]] = d[1]; });
    }
    // A game with letters: true is also typed at: a letter now and then, and Backspace.
    var typed = "";
    if (g.letters === true && n % 3 === 0) {
      var r = keys();
      if (r < 0.12) hit.back = true;
      else typed = "ETAOINSHRDLUCMWFGYPBVKJXQZ".charAt(Math.floor(keys() * (r < 0.8 ? 12 : 26)));
    }
    // A game with pointer: true is also tapped and dragged all over the board.
    var touch = { x: ptr.x, y: ptr.y, down: ptr.down, hit: false, up: false, fromX: ptr.fromX, fromY: ptr.fromY, lastX: ptr.x, lastY: ptr.y };
    if (g.pointer === true && n % 4 === 0) {
      var was = ptr.down;
      ptr.x = touch.x = Math.round(keys() * Number(g.width));
      ptr.y = touch.y = Math.round(keys() * Number(g.height));
      ptr.down = touch.down = keys() < 0.4;
      touch.hit = ptr.down && !was;
      if (touch.hit) { ptr.fromX = touch.fromX = touch.lastX = ptr.x; ptr.fromY = touch.fromY = touch.lastY = ptr.y; }
      touch.up = was && !ptr.down;
    }
    var next = g.step(s, { left: held.left, right: held.right, up: held.up, down: held.down, a: held.a, b: held.b, back: false, stick: stick ? { x: stick.x, y: stick.y } : GamesKit.bot.tilt(held), hit: hit, typed: typed, pointer: touch }, rng);
    if (next) s = next;
    if (!s || typeof s !== "object") return "step must return the state, an object (step " + n + ").";
    if (s.ask) {
      var no = GamesKit.chat.problem(s.ask, chat);
      if (no) return no + " (step " + n + ").";
      if (talk.on) {
        asked++;
        report.asks = asked;
        talk = { on: true, keep: GamesKit.chat.unpack(GamesKit.chat.pack(s.ask.keep)), answer: GamesKit.chat.answer(answerTo(s.ask)) };
        s = g.start(rng, null, nextDay());
        talk = { on: true, keep: null, answer: null };
        if (!s || typeof s !== "object") return "start must return the state, an object, also when an answer came.";
        bad = look(paint(g, s), n);
        if (bad) return bad;
        continue;
      }
      return "asks the assistant where there is no chat (info.chat.on is false): the game must play on its own there (step " + n + ").";
    }
    if (s.score === undefined || !isFinite(Number(s.score))) return "state.score must be a number (step " + n + ").";
    if (n % 15 === 0 || s.over) { bad = look(paint(g, s), n) || saveOf(s, n); if (bad) return bad; }
    if (s.over) { report.overs++; report.best = Math.max(report.best, Number(s.score) || 0); report.games++; s = g.start(rng, lastSave === undefined ? null : JSON.parse(lastSave), nextDay()); if (!s || typeof s !== "object") return "start(rand) must return the state, an object."; }
  }
  return "";
};
var g = game({ mode: "dark", kit: kit, data: gameData });
var bad = play(g, ${steps});
if (bad) return { problems: [bad] };
// Then a quarter of a minute as a host's branded game: the sample brand, whose pictures count as the game's own.
var bp = brand && brand.logo ? [brand.logo] : [];
if (brand && brand.sponsors) brand.sponsors.forEach(function (sp) { if (sp && sp.logo && bp.indexOf(sp.logo) < 0) bp.push(sp.logo); });
pictures = pictures.concat(bp);
bad = play(game({ mode: "light", kit: kit, data: gameData, brand: brand }), ${BRAND_STEPS});
if (bad) return { problems: [bad] };
// A game with a chat block is played for another half minute as in a chat, and started from codes it does not know.
if (chat) {
  pictures = pictures.slice(0, pictures.length - bp.length);
  talk = { on: true, keep: null, answer: null };
  var cg = game({ mode: "dark", kit: kit, data: gameData });
  bad = play(cg, ${CHAT_STEPS});
  if (bad) return { problems: [bad] };
  var odd = [[0], [1e12, 1e12, 1e12], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]];
  for (var o = 0; o < odd.length; o++) {
    talk = { on: true, keep: odd[o], answer: GamesKit.chat.answer({ picks: ["x"] }) };
    var os = cg.start(rng, null, nextDay());
    for (var on = 0; on < 120; on++) os = cg.step(os, GamesKit.bot.input({}, {}), rng) || os;
    bad = look(paint(cg, os), 0);
    if (bad) return { problems: [bad] };
  }
  talk = { on: false, keep: null, answer: null };
}
// A game that saves must start from its own save, and from one it does not know (an older version's, or nonsense).
if (lastSave !== undefined) {
  var tries = [JSON.parse(lastSave), { unknown: true }, { level: -5, round: 1e9 }, 7, []];
  for (var q = 0; q < tries.length; q++) {
    var again;
    try { again = g.start(rng, tries[q], nextDay()); } catch (e) { return { problems: ["start(rand, saved) stopped on " + (q ? "saved data it does not know: check what is in it before using it" : "its own save") + ": " + ((e && e.message) || e)] }; }
    if (!again || typeof again !== "object") return { problems: ["start(rand, saved) must return the state, an object."] };
    bad = look(paint(g, again), 0);
    if (bad) return { problems: [bad] };
  }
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

/**
 * Lets the game's own bot play it, from a fresh start, through the same input a person gives (kit.bot.input), on two
 * seeds. A game with a bot must be finished by it: `over` within ten minutes of game time. Returns the problems and,
 * for the first seed, { won, score, steps }; `wins` counts the seeds it won.
 */
export function botProblems(code, kitJs, { data = "" } = {}) {
  const play = `(function () {
"use strict";
var game = (function () { "use strict";
${code}
return game; })();
function rngOf(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
var gameData = ${JSON.stringify(typeof data === "string" ? data : "").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")};
var g = game({ mode: "dark", kit: GamesKit, data: gameData });
if (typeof g.bot !== "function") return { problems: g.bot === undefined ? [] : ["bot must be a function: bot(state, rand) returns what to hold."] };
var report = null, wins = 0;
var seeds = [7, 2026];
for (var q = 0; q < seeds.length; q++) {
  var rng = rngOf(seeds[q]);
  var s = g.start(rng, null, { day: ${dayToday()}, chat: { on: false, keep: null, answer: null } });
  var mem = {};
  var n = 0;
  while (n < ${LIMITS.botSteps} && !s.over) {
    var want = g.bot(s, rng);
    if (want !== undefined && want !== null && typeof want !== "object") return { problems: ["bot(state) must return an object such as { right: true, a: true } (step " + n + ")."] };
    s = g.step(s, GamesKit.bot.input(mem, want), rng) || s;
    n++;
  }
  if (!s.over) return { problems: ["the bot did not finish a game in ten minutes of play (seed " + seeds[q] + "): it stopped at score " + (Number(s.score) || 0) + (s.status ? ", '" + String(s.status).slice(0, 48) + "'" : "") + "."] };
  if (s.won === true) wins++;
  if (!report) report = { won: s.won === true, score: Number(s.score) || 0, steps: n };
}
report.wins = wins;
report.seeds = seeds.length;
return { problems: [], report: report };
})()`;
  try {
    const ctx = vm.createContext({});
    vm.runInContext(kitJs, ctx, { timeout: 1000 });
    const r = vm.runInContext(play, ctx, { timeout: LIMITS.botMs });
    return { problems: Array.from(r.problems || [], (m) => "game.js: " + m), report: r.report ? { ...r.report } : undefined };
  } catch (e) {
    const m = String((e && e.message) || e);
    return { problems: ["game.js " + (/timed out/i.test(m) ? "took more than 10 seconds for its bot to play: a step or the bot is too slow." : "stopped while its bot played: " + m)] };
  }
}

/** Today as a day number (days since 1 January 2000, as kit.days counts), for the days the checker plays. */
function dayToday() {
  const d = new Date();
  return Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(2000, 0, 1)) / 86_400_000);
}

/**
 * Page games are the framework's to allow: the game must be named in card.js PAGE_GAMES, with the hash of this very
 * data.txt, so page code changes only together with the framework.
 */
export function pageProblems(folder, data) {
  const page = typeof data === "string" && data.startsWith("gamezplug-page");
  if (!Object.hasOwn(PAGE_GAMES, folder)) return page ? ["data.txt holds a page, and only the page games named in framework/card.js (PAGE_GAMES) may."] : [];
  if (!page) return ["data.txt must hold the game's packed page: it is named in framework/card.js (PAGE_GAMES)."];
  const hash = createHash("sha256").update(data).digest("hex");
  return hash === PAGE_GAMES[folder] ? [] : [`data.txt is not the page that framework/card.js names: its SHA-256 is ${hash}. Review the change, then put that in PAGE_GAMES.`];
}

/** The files a game folder may hold, besides its images/ folder. */
export const GAME_FILES = ["game.json", "game.js", "cover.svg", "README.md", "data.txt"];

/**
 * Every problem with one game: { meta, code, cover, data, images } as read from its folder (data: data.txt's text or
 * null; images: { "<file>": bytes } from images/).
 */
export function gameProblems({ folder, meta, code, cover, data = null, images = {}, extra = [] }, kitJs, themes, layouts = LAYOUTS) {
  const out = [...metaProblems(meta, folder, themes, layouts), ...codeProblems(code), ...dataProblems(data), ...pageProblems(folder, data)];
  if (cover === undefined || cover === null) out.push("cover.svg is missing: every game needs artwork (16:9, see docs/artwork.md).");
  else out.push(...svgProblems(cover));
  const pics = gameImages(images);
  out.push(...pics.problems);
  for (const f of extra) out.push(`${f} is not part of a game folder (${GAME_FILES.join(", ")} and images/).`);
  if (!out.length) out.push(...playProblems(code, kitJs, LIMITS.playSteps, { data: PAGE_GAMES[folder] ? "" : data ?? "", images: Object.keys(pics.images), chat: meta.chat ?? null }).problems);
  if (!out.length) out.push(...botProblems(code, kitJs, { data: PAGE_GAMES[folder] ? "" : data ?? "" }).problems);
  return out;
}

// Themes and layouts. Built-in ones are in framework/; contributed ones in community/themes/<id>.json and
// community/layouts/<id>/. The pull request check, the catalog build and the website (which reads main at request
// time) all run these, so a contributed theme or layout that passes here is what players get.

const ITEM_ID = /^[a-z][a-z0-9-]{1,31}$/;
const TOKENS = ["bg", "card", "card2", "line", "fg", "muted", "a1", "a2", "ink"];
const HEX = /^#[0-9a-fA-F]{6}$/;

/** The contrast ratio of two #rrggbb colours (WCAG). */
export function contrast(a, b) {
  const lum = (h) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Credit for a contributed theme or layout: { name, github?, url? }. */
function authorProblems(author, say) {
  if (!author || typeof author !== "object" || !text(author.name, 2, 60)) return say("author.name is required.");
  for (const k of Object.keys(author)) if (!["name", "github", "url"].includes(k)) say(`author.${k} is not a field.`);
  if (author.github !== undefined && !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(author.github)) say("author.github must be a GitHub username.");
  if (author.url !== undefined && !/^https:\/\/\S{4,200}$/.test(author.url)) say("author.url must be an https address.");
}

/**
 * The problems with a theme, given its file's name (`<id>.json`) and whether it is contributed (then it needs an
 * author and a version, and its id must not be a built-in one, `builtIn`). Colours are #rrggbb only, so a theme can
 * put nothing else into the page's CSS; text must be readable on its background in dark and in light.
 * @param {any} t
 * @param {string} [file]
 * @param {{ contributed?: boolean, builtIn?: string[], images?: boolean }} [opts]
 * @returns {string[]}
 */
export function themeProblems(t, file, opts = {}) {
  const { contributed = false, builtIn = [] } = opts;
  const out = [];
  const say = (m) => out.push(m);
  if (!t || typeof t !== "object" || Array.isArray(t)) return ["not a JSON object."];
  const keys = ["$schema", "id", "name", "description", "font", ...STYLE_KEYS, "dark", "light", ...(contributed ? ["author", "version"] : [])];
  for (const k of Object.keys(t)) if (!keys.includes(k)) say(`"${k}" is not a field (framework/theme.schema.json lists them).`);
  if (!ITEM_ID.test(t.id ?? "")) say("id must be 2 to 32 lowercase letters, digits and hyphens, starting with a letter.");
  else if (file && `${t.id}.json` !== file) say("id must be the file's name.");
  else if (contributed && builtIn.includes(t.id)) say(`id "${t.id}" is a built-in theme's.`);
  if (!text(t.name, 2, 30)) say("name: 2 to 30 characters.");
  if (t.description !== undefined && !text(t.description, 0, 200)) say("description: at most 200 characters.");
  if (contributed && !text(t.description, 10, 200)) say("description: one sentence, 10 to 200 characters: the look and the games it suits.");
  if (t.font !== undefined && (typeof t.font !== "string" || t.font.length > 120 || !/^[A-Za-z0-9 ,"'-]+$/.test(t.font))) say("font may hold only names, commas and quotes.");
  for (const m of ["dark", "light"]) {
    const c = t[m];
    if (!c || typeof c !== "object") {
      say(`${m} is required: the nine colours.`);
      continue;
    }
    for (const k of Object.keys(c)) if (!TOKENS.includes(k)) say(`${m}.${k} is not a colour name.`);
    const bad = TOKENS.filter((k) => !HEX.test(c[k] ?? ""));
    for (const k of bad) say(`${m}.${k} must be a colour like #1a2b3c.`);
    if (bad.length) continue;
    if (contrast(c.fg, c.bg) < 4.5) say(`${m}: fg on bg must have a contrast of at least 4.5 (it is ${contrast(c.fg, c.bg).toFixed(2)}).`);
    if (contrast(c.fg, c.card) < 4.5) say(`${m}: fg on card must have a contrast of at least 4.5 (it is ${contrast(c.fg, c.card).toFixed(2)}).`);
    if (contrast(c.muted, c.bg) < 3) say(`${m}: muted on bg must have a contrast of at least 3 (it is ${contrast(c.muted, c.bg).toFixed(2)}).`);
    if (contrast(c.ink, c.a1) < 3) say(`${m}: ink on a1 (button text) must have a contrast of at least 3 (it is ${contrast(c.ink, c.a1).toFixed(2)}).`);
  }
  styleProblems(t, say, { images: Boolean(opts.images) });
  if (contributed) {
    authorProblems(t.author, say);
    if (!/^\d+\.\d+\.\d+$/.test(t.version ?? "")) say("version must look like 1.0.0.");
  }
  const all = JSON.stringify(t);
  if (SECRET.test(all)) say("looks like it holds a secret.");
  if (/<[a-z!/]/i.test(all)) say("text must be plain: no HTML.");
  return out;
}

// A theme's look beyond its colours. Every value is from a closed list, a #rrggbb colour, a font name or a number in a
// range: the framework turns them into CSS itself (card.js themeCss), so a theme carries no CSS, no code and no link.
// Pictures (a header or footer image) are files next to the theme, checked like cover art and embedded in the card.
export const THEME_STYLE = {
  borderStyles: ["solid", "dashed", "double", "glow"],
  corners: ["square", "soft", "round"],
  buttonShapes: ["square", "rounded", "pill", "slant"],
  buttonFills: ["solid", "outline", "gradient", "glow"],
  textCase: ["normal", "upper"],
  bandPatterns: ["stripes", "lines", "serrated", "dots", "slant"],
  bandMotions: ["none", "shimmer"],
  imageMotions: ["none", "float"],
  intros: ["none", "fade", "rise", "pop"],
  buttonMotions: ["none", "pulse", "bounce", "glow"],
  scoreMotions: ["none", "pop"],
  images: { header: ["header.svg", "header.png"], footer: ["footer.svg", "footer.png"] },
};
const STYLE_KEYS = ["fonts", "borders", "buttons", "header", "footer", "motion"];
const FONT = /^[A-Za-z0-9 ,"'-]{2,120}$/;
const one = (list, v) => list.includes(v);

function styleProblems(t, say, { images }) {
  const S = THEME_STYLE;
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v);
  const only = (o, what, keys) => { for (const k of Object.keys(o)) if (!keys.includes(k)) say(`${what}.${k} is not a field.`); };
  if (t.fonts !== undefined) {
    if (!obj(t.fonts)) say("fonts must be an object: { display }.");
    else {
      only(t.fonts, "fonts", ["display"]);
      if (t.fonts.display !== undefined && !FONT.test(t.fonts.display)) say("fonts.display may hold only font names, commas and quotes (fonts on the player's device: a card loads no font files).");
    }
  }
  if (t.borders !== undefined) {
    if (!obj(t.borders)) say("borders must be an object: { width, style, corners }.");
    else {
      only(t.borders, "borders", ["width", "style", "corners"]);
      if (t.borders.width !== undefined && !(Number.isInteger(t.borders.width) && t.borders.width >= 0 && t.borders.width <= 4)) say("borders.width must be a whole number of pixels from 0 to 4.");
      if (t.borders.style !== undefined && !one(S.borderStyles, t.borders.style)) say(`borders.style must be one of ${S.borderStyles.join(", ")}.`);
      if (t.borders.corners !== undefined && !one(S.corners, t.borders.corners)) say(`borders.corners must be one of ${S.corners.join(", ")}.`);
    }
  }
  if (t.buttons !== undefined) {
    const b = t.buttons;
    if (!obj(b)) say("buttons must be an object: { shape, fill, case, dark, light }.");
    else {
      only(b, "buttons", ["shape", "fill", "case", "dark", "light"]);
      if (b.shape !== undefined && !one(S.buttonShapes, b.shape)) say(`buttons.shape must be one of ${S.buttonShapes.join(", ")}.`);
      if (b.fill !== undefined && !one(S.buttonFills, b.fill)) say(`buttons.fill must be one of ${S.buttonFills.join(", ")}.`);
      if (b.case !== undefined && !one(S.textCase, b.case)) say(`buttons.case must be one of ${S.textCase.join(", ")}.`);
      for (const m of ["dark", "light"]) {
        const c = b[m];
        if (c === undefined) continue;
        if (!obj(c)) { say(`buttons.${m} must be { bg, fg, border }.`); continue; }
        only(c, `buttons.${m}`, ["bg", "fg", "border"]);
        const bad = ["bg", "fg"].filter((k) => !HEX.test(c[k] ?? ""));
        for (const k of bad) say(`buttons.${m}.${k} must be a colour like #1a2b3c.`);
        if (c.border !== undefined && !HEX.test(c.border)) say(`buttons.${m}.border must be a colour like #1a2b3c.`);
        if (bad.length) continue;
        if (contrast(c.fg, c.bg) < 4.5) say(`buttons.${m}: fg on bg must have a contrast of at least 4.5 (it is ${contrast(c.fg, c.bg).toFixed(2)}).`);
        // An outline button shows bg as its text and border on the page.
        if (b.fill === "outline" && t[m] && HEX.test(t[m].bg ?? "") && contrast(c.bg, t[m].bg) < 4.5) say(`buttons.${m}: with an outline fill, bg is the text colour on the page: it needs a contrast of at least 4.5 on ${m}.bg (it is ${contrast(c.bg, t[m].bg).toFixed(2)}).`);
      }
    }
  }
  for (const part of ["header", "footer"]) {
    const h = t[part];
    if (h === undefined) continue;
    if (!obj(h)) { say(`${part} must be an object: { image, band, height, motion${part === "footer" ? ", text" : ""} }.`); continue; }
    only(h, part, ["image", "band", "height", "motion", ...(part === "footer" ? ["text"] : [])]);
    const [lo, hi] = part === "header" ? [32, 160] : [8, 64];
    if (h.height !== undefined && !(Number.isInteger(h.height) && h.height >= lo && h.height <= hi)) say(`${part}.height must be a whole number of pixels from ${lo} to ${hi}.`);
    if (h.image !== undefined) {
      if (!one(S.images[part], h.image)) say(`${part}.image must be ${S.images[part].join(" or ")}, a file next to theme.json.`);
      else if (!images) say(`${part}.image needs the theme as a folder: community/themes/<id>/theme.json with ${h.image} next to it.`);
    }
    if (h.band !== undefined) {
      const b = h.band;
      if (!obj(b)) say(`${part}.band must be { pattern, colors }.`);
      else {
        only(b, `${part}.band`, ["pattern", "colors"]);
        if (!one(S.bandPatterns, b.pattern)) say(`${part}.band.pattern must be one of ${S.bandPatterns.join(", ")}.`);
        if (!Array.isArray(b.colors) || b.colors.length < 1 || b.colors.length > 5 || b.colors.some((c) => !HEX.test(c))) say(`${part}.band.colors must be 1 to 5 colours like #1a2b3c.`);
      }
    }
    if (h.image === undefined && h.band === undefined && !(part === "footer" && h.text)) say(`${part} needs an image or a band${part === "footer" ? " or text" : ""}.`);
    const motions = h.image !== undefined ? [...new Set([...S.bandMotions, ...S.imageMotions])] : S.bandMotions;
    if (h.motion !== undefined && !one(motions, h.motion)) say(`${part}.motion must be one of ${motions.join(", ")}.`);
    if (part === "footer" && h.text !== undefined && !text(h.text, 1, 60)) say("footer.text: plain text, up to 60 characters.");
  }
  if (t.motion !== undefined) {
    const m = t.motion;
    if (!obj(m)) say("motion must be an object: { intro, buttons, score }.");
    else {
      only(m, "motion", ["intro", "buttons", "score"]);
      if (m.intro !== undefined && !one(S.intros, m.intro)) say(`motion.intro must be one of ${S.intros.join(", ")}.`);
      if (m.buttons !== undefined && !one(S.buttonMotions, m.buttons)) say(`motion.buttons must be one of ${S.buttonMotions.join(", ")}.`);
      if (m.score !== undefined && !one(S.scoreMotions, m.score)) say(`motion.score must be one of ${S.scoreMotions.join(", ")}.`);
    }
  }
}

export const THEME_IMAGE_LIMITS = { svg: 60_000, png: 150_000 };

/**
 * The problems with a theme's header or footer picture: an SVG passes the same checks as cover art; a PNG must be a
 * real PNG. `data` is the SVG's text or the PNG's bytes (a Uint8Array).
 * @param {string} name
 * @param {string | Uint8Array | null} data
 * @returns {string[]}
 */
export function themeImageProblems(name, data) {
  if (data === null || data === undefined) return [`${name} is missing.`];
  if (name.endsWith(".svg")) {
    if (typeof data !== "string") return [`${name} is not text.`];
    if (data.length > THEME_IMAGE_LIMITS.svg) return [`${name} is ${data.length} characters; at most ${THEME_IMAGE_LIMITS.svg}.`];
    return svgProblems(data, { picture: false }).map((p) => p.replace(/^cover\.svg/, name));
  }
  if (name.endsWith(".png")) {
    if (typeof data === "string") return [`${name} is not a PNG.`];
    if (data.length > THEME_IMAGE_LIMITS.png) return [`${name} is ${data.length} bytes; at most ${THEME_IMAGE_LIMITS.png}.`];
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (data.length < 33 || sig.some((b, i) => data[i] !== b)) return [`${name} is not a PNG.`];
    return [];
  }
  return [`${name}: a picture is .svg or .png.`];
}

/** The files a theme folder may hold. */
export const THEME_FILES = ["theme.json", "README.md", ...THEME_STYLE.images.header, ...THEME_STYLE.images.footer];

/**
 * Checks one community theme and builds it as the bundle holds it, pictures as data: addresses. `files` lists the
 * folder's files (empty for a single-file theme); `load(name)` gives a picture's text (SVG) or bytes (PNG). The website
 * runs this same function on what it reads from GitHub. Node only (Buffer).
 * @param {any} t
 * @param {string} id
 * @param {Record<string, unknown>} files
 * @param {(name: string) => string | Uint8Array | null} load
 * @param {string[]} builtInIds
 * @param {boolean} folder
 * @returns {{ problems: string[], theme: any }}
 */
export function checkCommunityTheme(t, id, files, load, builtInIds, folder) {
  const problems = themeProblems(t, `${id}.json`, { contributed: true, builtIn: builtInIds, images: folder });
  for (const f of Object.keys(files)) if (!THEME_FILES.includes(f)) problems.push(`${f} is not part of a theme folder (${THEME_FILES.join(", ")}).`);
  const pics = {};
  for (const part of ["header", "footer"]) {
    const name = t?.[part]?.image;
    if (!name || !THEME_STYLE.images[part].includes(name)) continue;
    const data = name in files ? load(name) : null;
    const bad = themeImageProblems(name, data);
    if (bad.length) problems.push(...bad);
    else pics[part] = name.endsWith(".svg") ? `data:image/svg+xml;base64,${Buffer.from(data, "utf8").toString("base64")}` : `data:image/png;base64,${Buffer.from(data).toString("base64")}`;
  }
  if (problems.length) return { problems, theme: null };
  return { problems, theme: { ...themeLook(t, pics), author: credit(t.author), version: t.version, builtIn: false } };
}

const credit = (a) => ({ name: a.name, ...(a.github ? { github: a.github } : {}), ...(a.url ? { url: a.url } : {}) });

/**
 * A checked theme as the bundle holds it: only the fields the card reads, pictures as data: addresses.
 * @param {any} t
 * @param {Record<string, string>} pics
 * @returns {any}
 */
export function themeLook(t, pics) {
  const out = { id: t.id, name: t.name, description: t.description ?? "", font: t.font, dark: t.dark, light: t.light };
  if (t.fonts) out.fonts = { ...(t.fonts.display ? { display: t.fonts.display } : {}) };
  if (t.borders) out.borders = { ...t.borders };
  if (t.buttons) out.buttons = { ...t.buttons };
  for (const part of ["header", "footer"]) {
    const h = t[part];
    if (!h) continue;
    out[part] = { ...(h.band ? { band: { pattern: h.band.pattern, colors: [...h.band.colors] } } : {}), ...(h.height ? { height: h.height } : {}), ...(h.motion ? { motion: h.motion } : {}), ...(h.text ? { text: h.text } : {}), ...(pics[part] ? { src: pics[part] } : {}) };
  }
  if (t.motion) out.motion = { ...t.motion };
  return out;
}

// Layouts. A layout is a package, the BizPlug way: layout.json, layout.css and layout.js, one function,
// `function render(ctx)`, that returns the play screen as HTML with named slots (`data-slot="stage"` and the others);
// the card puts the live game's parts into them. A layout runs no code of its own in the card beyond render, and
// everything people do goes through attributes the card handles (data-lay, data-say, data-href).
export const LAYOUT_LIMITS = { css: 16_000, js: 24_000, html: 60_000 };
/** The slots a layout places: these four always, exactly once; the rest at most once. */
export const LAYOUT_SLOTS = { required: ["stage", "hud", "buttons", "pad"], optional: ["status", "progress", "header", "footer", "after"] };
// What layout CSS may not hold: no outside resources, no way out of the layout's own elements, no code.
const CSS_FORBIDDEN = [
  [/@import|@font-face|@namespace|@charset|@property|@layer|@container/i, "an at-rule other than @media, @supports and @keyframes"],
  [/url\s*\(|image-set\s*\(|image\s*\(|-webkit-image-set/i, "url() or images (a layout loads nothing)"],
  [/expression\s*\(|javascript:|behavior\s*:|-moz-binding/i, "code"],
  [/</, "< (no tags)"],
  [/\\/, "backslash escapes"],
  [/position\s*:\s*(fixed|sticky)/i, "position: fixed or sticky (a layout stays inside the card)"],
  [/(^|[^-\w])(html|body|:root)\b/i, "the page itself (html, body, :root)"],
];
// What render's HTML may not hold (the card removes these anyway).
const HTML_FORBIDDEN = [
  [/<\s*(script|style|link|meta|iframe|object|embed|form|base|frame)\b/i, "a script, style, link, frame or form tag"],
  [/\son[a-z]+\s*=/i, "an inline event handler (onclick= and the like)"],
  [/javascript:|vbscript:|data:text\/html/i, "a javascript: address"],
  [/\sstyle\s*=/i, "a style attribute (put styles in layout.css)"],
];

/**
 * The problems with a layout package, without running it (what the website checks on every read): layout.json,
 * layout.css and layout.js. Built-in layouts need no author or version; contributed ones need both and their own id.
 * @param {string} id
 * @param {string | null} metaText
 * @param {string | null} css
 * @param {string | null} js
 * @param {{ builtIn?: string[], contributed?: boolean }} [opts]
 * @returns {string[]}
 */
export function layoutProblems(id, metaText, css, js, opts = {}) {
  const { builtIn = LAYOUTS, contributed = true } = opts;
  const out = [];
  const say = (m) => out.push(m);
  if (!ITEM_ID.test(id ?? "")) return ["the folder's name must be 2 to 32 lowercase letters, digits and hyphens, starting with a letter."];
  if (contributed && builtIn.includes(id)) say(`"${id}" is a standard layout's id.`);
  let meta = null;
  try {
    meta = JSON.parse(metaText ?? "");
  } catch {
    say("layout.json is not valid JSON.");
  }
  if (meta !== null) {
    if (typeof meta !== "object" || Array.isArray(meta)) say("layout.json is not a JSON object.");
    else {
      for (const k of Object.keys(meta)) if (!["$schema", "id", "name", "description", "suits", "author", "version"].includes(k)) say(`layout.json: "${k}" is not a field.`);
      if (meta.id !== id) say(`layout.json: id must be the folder's name, "${id}".`);
      if (!text(meta.name, 2, 30)) say("layout.json: name: 2 to 30 characters.");
      if (!text(meta.description, 10, 240)) say("layout.json: description: one or two sentences, 10 to 240 characters: how it arranges the play screen.");
      if (meta.suits !== undefined && !text(meta.suits, 2, 80)) say("layout.json: suits: the games it suits, up to 80 characters.");
      if (contributed) {
        authorProblems(meta.author, (m) => say("layout.json: " + m));
        if (!/^\d+\.\d+\.\d+$/.test(meta.version ?? "")) say("layout.json: version must look like 1.0.0.");
      }
      const all = JSON.stringify(meta);
      if (SECRET.test(all)) say("layout.json looks like it holds a secret.");
      if (/<[a-z!/]/i.test(all)) say("layout.json: text must be plain: no HTML.");
    }
  }
  out.push(...layoutCssProblems(id, css), ...layoutJsProblems(js));
  return [...new Set(out)];
}

/** layout.css: every selector starts with .lay-<id>, @keyframes are named lay-<id>-<name>, nothing loads. */
export function layoutCssProblems(id, css) {
  const out = [];
  const say = (m) => out.push(m);
  if (typeof css !== "string" || !css.trim()) return ["layout.css is missing."];
  if (css.length > LAYOUT_LIMITS.css) say(`layout.css is ${css.length} characters; at most ${LAYOUT_LIMITS.css}.`);
  if (SECRET.test(css)) say("layout.css looks like it holds a secret.");
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, " ");
  if (/\/\*|\*\//.test(plain)) say("layout.css: a comment is not closed.");
  for (const [re, what] of CSS_FORBIDDEN) if (re.test(plain)) say(`layout.css uses ${what}, which a layout may not.`);
  const scope = new RegExp(`^\\.lay-${id}(?=$|[\\s.:#\\[>+~-])`);
  const selectorOk = (sel) => sel.split(",").every((x) => scope.test(x.trim()) && !/[{}@;]/.test(x));
  // Blocks: a rule is `selectors { declarations }`; @media and @supports hold rules; @keyframes holds from/to/%.
  const stack = [];
  let head = "";
  for (const ch of plain) {
    if (ch === "{") {
      const h = head.trim();
      head = "";
      const top = stack[stack.length - 1];
      if (top === "keyframes") {
        if (!/^(from|to|\d{1,3}(\.\d+)?%)(\s*,\s*(from|to|\d{1,3}(\.\d+)?%))*$/.test(h)) say(`layout.css: "${h.slice(0, 30)}" is not a keyframe.`);
        stack.push("frame");
      } else if (top === "rule" || top === "frame") {
        say("layout.css: a rule inside a rule is not allowed.");
        stack.push("rule");
      } else if (/^@(media|supports)\b/i.test(h)) {
        if (stack.length) say("layout.css: @media and @supports go at the top, not inside another block.");
        stack.push("at");
      } else if (/^@keyframes\b/i.test(h)) {
        if (!new RegExp(`^@keyframes\\s+lay-${id}-[a-z0-9-]+$`, "i").test(h)) say(`layout.css: name every @keyframes lay-${id}-<name> ("${h.slice(0, 40)}").`);
        stack.push("keyframes");
      } else if (h.startsWith("@")) {
        say(`layout.css: "${h.slice(0, 40)}" is not allowed.`);
        stack.push("rule");
      } else {
        if (!selectorOk(h)) say(`layout.css: every selector must start with .lay-${id} ("${h.slice(0, 60)}" does not).`);
        stack.push("rule");
      }
    } else if (ch === "}") {
      if (!stack.length) {
        say("layout.css: a } has no {.");
        break;
      }
      stack.pop();
      head = "";
    } else if (ch === ";" && (!stack.length || stack[stack.length - 1] === "at")) {
      if (head.trim()) say(`layout.css: "${head.trim().slice(0, 40)}" is not a rule.`);
      head = "";
    } else if (!stack.length || stack[stack.length - 1] === "at" || stack[stack.length - 1] === "keyframes") head += ch;
  }
  if (stack.length) say("layout.css: a { is not closed.");
  else if (head.trim()) say(`layout.css: "${head.trim().slice(0, 40)}" is not a rule.`);
  return out;
}

/** layout.js on its own: one `function render(ctx)`, and nothing a game may not use either. */
export function layoutJsProblems(js) {
  const out = [];
  if (typeof js !== "string" || !js.trim()) return ["layout.js is missing."];
  if (js.length > LAYOUT_LIMITS.js) out.push(`layout.js is ${js.length} characters; at most ${LAYOUT_LIMITS.js}.`);
  if (!/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|\s)*function render\s*\(\s*ctx\s*\)\s*\{/.test(js)) out.push("layout.js must start with `function render(ctx) {` (comments before it are fine).");
  const c = codeOnly(js);
  if (/`/.test(c)) out.push("layout.js: use ' or \" strings joined with +, not template literals.");
  if (/\\u\{?[0-9a-f]/i.test(c) || /\\x[0-9a-f]{2}/i.test(c)) out.push("layout.js: escaped names are not allowed outside strings.");
  for (const [re, what] of FORBIDDEN_CODE) if (re.test(c)) out.push(`layout.js uses ${what}, which a layout may not.`);
  if (SECRET.test(js)) out.push("layout.js looks like it holds a secret.");
  return out;
}

/** The files a layout folder may hold. */
export const LAYOUT_FILES = ["layout.json", "layout.css", "layout.js", "README.md"];

/**
 * A checked layout package as the bundle holds it (the website builds the same from what it reads).
 * @param {any} m
 * @param {string} css
 * @param {string} js
 * @param {boolean} builtIn
 * @returns {any}
 */
export function layoutPackage(m, css, js, builtIn) {
  return {
    id: m.id, name: m.name, description: m.description, ...(m.suits ? { suits: m.suits } : {}), builtIn,
    ...(builtIn ? {} : { author: credit(m.author), version: m.version }),
    css: css.trim(), js: js.trim(),
  };
}

/** A made-up game and context, as the card gives render, for the checks. */
export function sampleLayoutCtx(ui) {
  ui = ui || {};
  const esc = (v) => String(v).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  return {
    game: { id: "sample", name: "Sample <Game>", summary: "A game for the checks.", category: "arcade", categoryName: "Arcade", author: "A Dev", version: "1.0.0", minutes: 3, goal: "Catch the stars.", controls: [{ keys: "Left and right", does: "Move" }], tips: ["Watch the sky."], cover: "" },
    best: 120, mode: "dark", host: "chat", single: false, theme: { header: true, footer: true }, ui,
    h: esc,
    icon: () => '<svg viewBox="0 0 20 20" aria-hidden="true"></svg>',
  };
}

/**
 * Runs render(ctx) in a sandbox (CI only: the website never runs a layout) with a sample game, again with each
 * data-lay state it offers, and checks its HTML: a string, every required slot exactly once, the others at most once,
 * and nothing the card would remove.
 * @param {string} js
 * @returns {string[]}
 */
export function layoutRenderProblems(js) {
  const out = [];
  // render runs inside the sandbox, with a time limit on every call (a loop that never ends is stopped).
  const box = vm.createContext({ __ui: {} });
  try {
    vm.runInContext(`var __render = (function () {\n"use strict";\n${js}\nreturn render;\n})();\nvar __sample = ${sampleLayoutCtx.toString()};`, box, { timeout: 500 });
  } catch (e) {
    return ["layout.js could not be loaded: " + String((e && e.message) || e)];
  }
  if (vm.runInContext("typeof __render", box) !== "function") return ["layout.js must define render."];
  const look = (html, when) => {
    if (typeof html !== "string") return [`render(ctx) must return a string of HTML${when}.`];
    const p = [];
    if (html.length > LAYOUT_LIMITS.html) p.push(`render(ctx) returned ${html.length} characters${when}; at most ${LAYOUT_LIMITS.html}.`);
    const count = (slot) => (html.match(new RegExp(`data-slot\\s*=\\s*["']${slot}["']`, "g")) || []).length;
    for (const s of LAYOUT_SLOTS.required) if (count(s) !== 1) p.push(`render(ctx) must place data-slot="${s}" exactly once${when} (it does ${count(s)} times).`);
    for (const s of LAYOUT_SLOTS.optional) if (count(s) > 1) p.push(`render(ctx) places data-slot="${s}" more than once${when}.`);
    const other = (html.match(/data-slot\s*=\s*["']([^"']*)["']/g) || []).map((m) => m.replace(/.*["']([^"']*)["']$/, "$1")).filter((x) => ![...LAYOUT_SLOTS.required, ...LAYOUT_SLOTS.optional].includes(x));
    if (other.length) p.push(`render(ctx): ${[...new Set(other)].join(", ")} is not a slot (${[...LAYOUT_SLOTS.required, ...LAYOUT_SLOTS.optional].join(", ")}).`);
    for (const [re, what] of HTML_FORBIDDEN) if (re.test(html)) p.push(`render(ctx) returns ${what}${when}, which a layout may not.`);
    if (/<[^>]*\[object |undefined|NaN/.test(html)) p.push(`render(ctx) writes undefined, NaN or an object${when}: check the ctx fields it uses.`);
    return p;
  };
  const call = (ui) => {
    try {
      box.__ui = JSON.parse(JSON.stringify(ui));
      const html = vm.runInContext("__render(__sample(__ui))", box, { timeout: 500 });
      return { html: typeof html === "string" ? String(html) : html };
    } catch (e) {
      const m = String((e && e.message) || e);
      return { error: /timed out/i.test(m) ? "it took more than half a second (a loop that never ends?)" : m };
    }
  };
  const first = call({});
  if (first.error) return [`render(ctx) stopped: ${first.error}`];
  out.push(...look(first.html, ""));
  // Every state the layout offers with data-lay="key:value;..." is drawn too.
  const states = new Set((String(first.html).match(/data-lay\s*=\s*["']([^"']*)["']/g) || []).map((m) => m.replace(/^[^"']*["']|["']$/g, "")));
  for (const st of [...states].slice(0, 20)) {
    const ui = {};
    for (const pair of st.split(";")) {
      const [k, v = ""] = pair.split(":");
      if (k) ui[k.trim()] = v.trim();
    }
    const r = call(ui);
    if (r.error) out.push(`render(ctx) stopped with data-lay="${st}": ${r.error}`);
    else out.push(...look(r.html, ` with data-lay="${st}"`));
  }
  return [...new Set(out)];
}
