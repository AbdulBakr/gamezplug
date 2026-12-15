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
export function gameProblems({ folder, meta, code, cover, extra = [] }, kitJs, themes, layouts = LAYOUTS) {
  const out = [...metaProblems(meta, folder, themes, layouts), ...codeProblems(code)];
  if (cover === undefined || cover === null) out.push("cover.svg is missing: every game needs artwork (16:9, see docs/artwork.md).");
  else out.push(...svgProblems(cover));
  for (const f of extra) out.push(`${f} is not part of a game folder (game.json, game.js, cover.svg, README.md).`);
  if (!out.length) out.push(...playProblems(code, kitJs).problems);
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
    return svgProblems(data).map((p) => p.replace(/^cover\.svg/, name));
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

export const LAYOUT_CSS_LIMIT = 12_000;
// What layout CSS may not hold: no outside resources, no way out of the layout's own elements, no code.
const CSS_FORBIDDEN = [
  [/@import|@font-face|@namespace|@charset|@property|@layer|@container|@keyframes/i, "an at-rule other than @media and @supports"],
  [/url\s*\(|image-set\s*\(|image\s*\(|-webkit-image-set/i, "url() or images (a layout loads nothing)"],
  [/expression\s*\(|javascript:|behavior\s*:|-moz-binding/i, "code"],
  [/</, "< (no tags)"],
  [/\\/, "backslash escapes"],
  [/position\s*:\s*(fixed|sticky)/i, "position: fixed or sticky (a layout stays inside the player)"],
  [/content\s*:/i, "content (a layout adds no text)"],
  [/(^|[^-\w])(html|body|:root)\b/i, "the page itself (html, body, :root)"],
];

/**
 * The problems with a layout: its layout.json (text) and layout.css. Every rule's selectors must start with
 * `[data-layout="<id>"]`, inside @media or @supports at most one level deep, so a layout changes only the player
 * of the games that pick it.
 * @param {string} id
 * @param {string | null} metaText
 * @param {string | null} css
 * @param {{ builtIn?: string[] }} [opts]
 * @returns {string[]}
 */
export function layoutProblems(id, metaText, css, { builtIn = LAYOUTS } = {}) {
  const out = [];
  const say = (m) => out.push(m);
  if (!ITEM_ID.test(id ?? "")) return ["the folder's name must be 2 to 32 lowercase letters, digits and hyphens, starting with a letter."];
  if (builtIn.includes(id)) say(`"${id}" is a built-in layout's id.`);
  let meta = null;
  try {
    meta = JSON.parse(metaText ?? "");
  } catch {
    say("layout.json is not valid JSON.");
  }
  if (meta !== null) {
    if (typeof meta !== "object" || Array.isArray(meta)) say("layout.json is not a JSON object.");
    else {
      for (const k of Object.keys(meta)) if (!["$schema", "id", "name", "description", "author", "version"].includes(k)) say(`layout.json: "${k}" is not a field.`);
      if (meta.id !== id) say(`layout.json: id must be the folder's name, "${id}".`);
      if (!text(meta.name, 2, 30)) say("layout.json: name: 2 to 30 characters.");
      if (!text(meta.description, 10, 200)) say("layout.json: description: one sentence, 10 to 200 characters: how it arranges the player and the games it suits.");
      authorProblems(meta.author, (m) => say("layout.json: " + m));
      if (!/^\d+\.\d+\.\d+$/.test(meta.version ?? "")) say("layout.json: version must look like 1.0.0.");
      const all = JSON.stringify(meta);
      if (SECRET.test(all)) say("layout.json looks like it holds a secret.");
      if (/<[a-z!/]/i.test(all)) say("layout.json: text must be plain: no HTML.");
    }
  }
  if (typeof css !== "string" || !css.trim()) return [...out, "layout.css is missing."];
  if (css.length > LAYOUT_CSS_LIMIT) say(`layout.css is ${css.length} characters; at most ${LAYOUT_CSS_LIMIT}.`);
  if (SECRET.test(css)) say("layout.css looks like it holds a secret.");
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, " ");
  if (/\/\*|\*\//.test(plain)) say("layout.css: a comment is not closed.");
  if (/["']/.test(plain.replace(new RegExp(`\\[data-layout="${id}"\\]`, "g"), ""))) say("layout.css: quotes only in [data-layout=\"" + id + "\"].");
  for (const [re, what] of CSS_FORBIDDEN) if (re.test(plain)) say(`layout.css uses ${what}, which a layout may not.`);
  const scope = `[data-layout="${id}"]`;
  const selectorOk = (sel) => sel.split(",").every((s) => s.trim().startsWith(scope) && !/[{}@;]/.test(s));
  // Walk the blocks: a rule is `selectors { declarations }`; an at-rule is `@media|@supports ... { rules }`.
  let depth = 0;
  let head = "";
  let atDepth = [];
  for (const ch of plain) {
    if (ch === "{") {
      const h = head.trim();
      head = "";
      if (/^@(media|supports)\b/i.test(h)) {
        if (depth > 0) say("layout.css: @media and @supports go at the top, not inside another block.");
        atDepth.push(depth);
      } else if (h.startsWith("@")) say(`layout.css: "${h.slice(0, 40)}" is not allowed.`);
      else if (depth !== atDepth.length) say("layout.css: a rule inside a rule is not allowed.");
      else if (!selectorOk(h)) say(`layout.css: every selector must start with ${scope} ("${h.slice(0, 60)}" does not).`);
      depth++;
    } else if (ch === "}") {
      if (depth === 0) {
        say("layout.css: a } has no {.");
        break;
      }
      depth--;
      if (atDepth.length && atDepth[atDepth.length - 1] === depth) atDepth.pop();
      head = "";
    } else if (ch === ";" && depth === atDepth.length) {
      if (head.trim()) say(`layout.css: "${head.trim().slice(0, 40)}" is not a rule.`);
      head = "";
    } else if (depth === atDepth.length) head += ch;
  }
  if (depth !== 0) say("layout.css: a { is not closed.");
  else if (head.trim()) say(`layout.css: "${head.trim().slice(0, 40)}" is not a rule.`);
  return [...new Set(out)];
}
