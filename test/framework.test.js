// Tests for the framework: the checker refuses unsafe games and artwork, the MCP server answers the protocol, and the
// card keeps contributed text as text. Run with `npm test` (Node's own test runner, nothing to install).
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { bundle, pluginProblems, readFramework } from "../framework/catalog.js";
import { LAYOUTS, checkCommunityTheme, layoutRenderProblems, codeProblems, layoutProblems, metaProblems, playProblems, themeImageProblems, themeProblems } from "../framework/check.js";
import { svgProblems } from "../framework/svg.js";
import { createServer } from "../framework/mcp.js";
import { cardHtml, layoutCss, styleCss, themeCss } from "../framework/card.js";

const root = resolve(import.meta.dirname, "..");
const { kitJs } = readFramework(root);
const ok = (body) => `function game(ctx) {\n${body}\n}`;
const tiny = ok(`return { width: 100, height: 100, start: function () { return { score: 0, over: false }; }, step: function (s) { return s; }, draw: function () { return [["rect", 0, 0, 100, 100, "bg"]]; } };`);

test("a small pure game passes", () => {
  assert.deepEqual(codeProblems(tiny), []);
  assert.deepEqual(playProblems(tiny, kitJs).problems, []);
});

for (const [what, body] of [
  ["network", "fetch('https://x.example');"],
  ["the page", "document.title = 'x';"],
  ["the window", "var w = window;"],
  ["timers", "setTimeout(function () {}, 1);"],
  ["eval", "eval('1');"],
  ["the Function constructor", "var f = [].constructor.constructor;"],
  ["prototype access", "Object.prototype.x = 1;"],
  ["the clock", "var t = Date.now();"],
  ["its own randomness", "var r = Math.random();"],
  ["globalThis", "globalThis.x = 1;"],
  ["template literals", "var s = `x`;"],
  ["escaped names", "var d = \\u0064ocument;"],
  ["a script tag", "var s = '</script><script>alert(1)</script>';"],
]) {
  test(`a game that uses ${what} is refused`, () => {
    assert.ok(codeProblems(ok(body)).length > 0, body);
  });
}

test("a game that never ends a step is stopped", () => {
  const loop = ok(`return { width: 100, height: 100, start: function () { return { score: 0 }; }, step: function (s) { while (true) {} }, draw: function () { return []; } };`);
  const r = playProblems(loop, kitJs);
  assert.match(r.problems[0], /5 seconds/);
});

test("a game that draws something unknown is refused", () => {
  const bad = ok(`return { width: 100, height: 100, start: function () { return { score: 0 }; }, step: function (s) { return s; }, draw: function () { return [["image", "x"]]; } };`);
  assert.match(playProblems(bad, kitJs).problems[0], /not one of rect/);
});

test("artwork with code or outside links is refused", () => {
  assert.deepEqual(svgProblems('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1" fill="#000"/></svg>'), []);
  assert.ok(svgProblems('<svg><script>alert(1)</script></svg>').length);
  assert.ok(svgProblems('<svg><rect onload="x()"/></svg>').length);
  assert.ok(svgProblems('<svg><use href="https://evil.example/x.svg#a"/></svg>').length);
  assert.ok(svgProblems('<svg><foreignObject></foreignObject></svg>').length);
  assert.ok(svgProblems('<svg><rect style="fill:url(https://x.example/a)"/></svg>').length);
  assert.ok(svgProblems('<!DOCTYPE svg><svg></svg>').length);
});

test("metadata must be complete and plain", () => {
  assert.ok(metaProblems({ id: "x" }, "x").length > 5);
  const g = bundle(root).games[0];
  const meta = { id: g.id, name: g.name, summary: g.summary, description: g.description, category: g.category, tags: g.tags, author: g.author, version: g.version, license: g.license, instructions: g.instructions };
  assert.deepEqual(metaProblems(meta, g.id, ["nightfall"]), []);
  assert.ok(metaProblems({ ...meta, name: "<b>x</b>" }, g.id).some((p) => /plain/.test(p)));
  assert.ok(metaProblems({ ...meta, license: "Proprietary" }, g.id).length);
  assert.ok(metaProblems(meta, "other-folder").some((p) => /folder/.test(p)));
});

test("standalone plug-in listings are checked", () => {
  assert.deepEqual(pluginProblems({ id: "space-quiz", name: "Space Quiz", summary: "A quiz about the planets, in the chat.", url: "https://quiz.example.com/mcp", author: { name: "A" }, repository: "https://github.com/a/space-quiz" }, "space-quiz.json"), []);
  assert.ok(pluginProblems({ id: "x", name: "X", summary: "short", url: "http://insecure.example/mcp", author: {} }, "x.json").length >= 3);
});

test("the repository's games all pass and make a bundle", () => {
  const b = bundle(root);
  assert.deepEqual(b.problems, []);
  for (const id of ["cargo-drop", "comet-watch", "firefly-maze"]) assert.ok(b.games.some((g) => g.id === id), id);
  assert.ok(b.featured.length >= 1);
});

test("the MCP server answers initialize, lists, reads and calls", async () => {
  const b = bundle(root);
  const s = createServer(b, { kind: "directory" });
  const init = await s.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.equal(init.body.result.protocolVersion, "2025-06-18");
  const list = await s.handle({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(list.body.result.tools.map((t) => t.name), ["browse_games", "play_game", "get_game", "list_plugins"]);
  const res = await s.handle({ jsonrpc: "2.0", id: 3, method: "resources/list" });
  for (const r of res.body.result.resources) {
    const read = await s.handle({ jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: r.uri } });
    assert.match(read.body.result.contents[0].text, /^<!doctype html>/);
  }
  const play = await s.handle({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "play_game", arguments: { game: "Cargo Drop" } } });
  assert.deepEqual(play.body.result.structuredContent, { view: "play", game: "cargo-drop" });
  const missing = await s.handle({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "play_game", arguments: { game: "nope" } } });
  assert.equal(missing.body.result.isError, true);
  const note = await s.handle({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(note.status, 202);
  // ChatGPT gets its own card (skybridge) under ui.resourceUri too; other hosts get the MCP Apps card.
  const chatgpt = await s.handle({ jsonrpc: "2.0", id: 7, method: "tools/list" }, { userAgent: "openai-mcp/1.0.0" });
  for (const t of chatgpt.body.result.tools) assert.equal(t._meta.ui.resourceUri, t._meta["openai/outputTemplate"]);
  const claude = await s.handle({ jsonrpc: "2.0", id: 8, method: "tools/list" }, { userAgent: "Claude-User" });
  for (const t of claude.body.result.tools) assert.match(t._meta.ui.resourceUri, /\.app\.html$/);
  const gptCall = await s.handle({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "browse_games", arguments: {} } }, { userAgent: "openai-mcp/1.0.0" });
  assert.equal(gptCall.body.result._meta.ui.resourceUri, gptCall.body.result._meta["openai/outputTemplate"]);
  const one = createServer(b, { kind: "game", gameId: "comet-watch" });
  const tools = await one.handle({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.deepEqual(tools.body.result.tools.map((t) => t.name), ["play_game", "how_to_play"]);
});

test("the card keeps contributed text as text", () => {
  const b = bundle(root);
  const evil = { ...b.games[0], name: "</script><script>alert(1)</script>", summary: "<img src=x onerror=alert(1)>" };
  const html = cardHtml({ ...b, games: [evil] }, {});
  assert.ok(!html.includes("</script><script>alert(1)"));
  assert.ok(html.includes("\\u003c/script>"));
});

const TOKENS = { bg: "#0b0d10", card: "#13161b", card2: "#1a1e25", line: "#262b34", fg: "#ece9e4", muted: "#8d939c", a1: "#ff6b3d", a2: "#7cc6ff", ink: "#0b0d10" };
const LIGHT = { bg: "#f4f2ee", card: "#ffffff", card2: "#ebe8e2", line: "#d9d5cd", fg: "#17191d", muted: "#5f6670", a1: "#d9481b", a2: "#1f6fb2", ink: "#ffffff" };
const theme = (over = {}) => ({ id: "ember", name: "Ember", description: "Warm embers on black for action games.", author: { name: "A Dev" }, version: "1.0.0", dark: TOKENS, light: LIGHT, ...over });

test("a community theme needs credit, a version, its own id and readable text", () => {
  assert.deepEqual(themeProblems(theme(), "ember.json", { contributed: true, builtIn: ["nightfall"] }), []);
  assert.ok(themeProblems(theme({ author: undefined }), "ember.json", { contributed: true }).some((p) => p.includes("author.name")));
  assert.ok(themeProblems(theme({ version: "1" }), "ember.json", { contributed: true }).some((p) => p.includes("version")));
  assert.ok(themeProblems(theme({ id: "nightfall" }), "nightfall.json", { contributed: true, builtIn: ["nightfall"] }).some((p) => p.includes("built-in")));
  assert.ok(themeProblems(theme(), "other.json", { contributed: true }).some((p) => p.includes("file's name")));
  assert.ok(themeProblems(theme({ dark: { ...TOKENS, fg: "#222222" } }), "ember.json", { contributed: true }).some((p) => p.includes("contrast")));
  assert.ok(themeProblems(theme({ dark: { ...TOKENS, bg: "red" } }), "ember.json", { contributed: true }).some((p) => p.includes("dark.bg")));
  assert.ok(themeProblems(theme({ font: "x;}body{" }), "ember.json", { contributed: true }).some((p) => p.includes("font")));
});

const LAYOUT_META = JSON.stringify({ id: "wide", name: "Wide", description: "The HUD under a wide board.", author: { name: "A Dev", github: "adev" }, version: "1.0.0" });
const LAYOUT_JS = `function render(ctx) {
  return '<div class="lay-wide-top"><b>' + ctx.h(ctx.game.name) + '</b><div data-slot="hud"></div><div data-slot="buttons"></div></div>' +
    '<div class="lay-wide-frame"><div data-slot="stage"></div></div><div data-slot="pad"></div>' +
    (ctx.ui.help ? '<p>' + ctx.h(ctx.game.goal) + '</p><button data-lay="help:">Close</button>' : '<button data-lay="help:on">How to play</button>');
}`;
const LAYOUT_CSS = '.lay-wide-frame { padding: 8px; border: 2px solid var(--a1) }\n.lay-wide .g-stat b { animation: lay-wide-pop .2s }\n@keyframes lay-wide-pop { from { transform: scale(1.2) } to { transform: none } }\n@media (min-width: 600px) { .lay-wide-top, .lay-wide > div { display: flex; } }';

test("a layout package: scoped CSS, a render function that uses nothing of the page", () => {
  assert.deepEqual(layoutProblems("wide", LAYOUT_META, LAYOUT_CSS, LAYOUT_JS), []);
  const css = (c) => layoutProblems("wide", LAYOUT_META, c, LAYOUT_JS);
  assert.ok(css(".g-stage { order: 1 }").some((p) => p.includes("must start with .lay-wide")));
  assert.ok(css(".lay-wider .x { order: 1 }").some((p) => p.includes("must start with .lay-wide")));
  assert.ok(css(".lay-wide .a { background: url(https://example.com/x.png) }").some((p) => p.includes("url()")));
  assert.ok(css("@keyframes spin { to { transform: rotate(1turn) } }").some((p) => p.includes("@keyframes lay-wide-")));
  assert.ok(css(".lay-wide .a { position: fixed }").some((p) => p.includes("fixed")));
  assert.ok(css(".lay-wide .a { color: red } </style><script>").some((p) => p.includes("<")));
  assert.ok(css(".lay-wide .a { color: red").some((p) => p.includes("not closed")));
  const js = (j) => layoutProblems("wide", LAYOUT_META, LAYOUT_CSS, j);
  assert.ok(js("function draw(ctx) { return ''; }").some((p) => p.includes("function render(ctx)")));
  assert.ok(js("function render(ctx) { return document.title; }").some((p) => p.includes("the page")));
  assert.ok(js("function render(ctx) { fetch('https://example.com'); return ''; }").some((p) => p.includes("network")));
  assert.ok(js("function render(ctx) { return `x`; }").some((p) => p.includes("template literals")));
  assert.ok(layoutProblems("stacked", LAYOUT_META.replace("wide", "stacked"), ".lay-stacked .a { order: 1 }", LAYOUT_JS).some((p) => p.includes("standard layout")));
  assert.ok(layoutProblems("wide", "{", LAYOUT_CSS, LAYOUT_JS).some((p) => p.includes("not valid JSON")));
});

test("render places every required slot once, in every state it offers, and nothing the card would remove", () => {
  assert.deepEqual(layoutRenderProblems(LAYOUT_JS), []);
  assert.ok(layoutRenderProblems("function render(ctx) { return '<div data-slot=\"stage\"></div>'; }").some((p) => p.includes('data-slot="hud"')));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("'<p>'", "'<p data-slot=\"stage\">'")).some((p) => p.includes("with data-lay")));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("<b>", "<b onclick=\"x()\">")).some((p) => p.includes("event handler")));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("<b>", "<b style=\"color:red\">")).some((p) => p.includes("style attribute")));
  assert.ok(layoutRenderProblems("function render(ctx) { while (true) {} }").length);
  assert.ok(layoutRenderProblems("function render(ctx) { return 42; }").some((p) => p.includes("string")));
  assert.ok(layoutRenderProblems(LAYOUT_JS.replace("ctx.game.name", "ctx.game.title")).some((p) => p.includes("undefined")));
});

test("games may pick a standard or a community layout, and the card carries only the layouts it uses", () => {
  assert.deepEqual(LAYOUTS, ["stacked", "side", "compact", "arena", "handheld"]);
  const meta = { id: "x", layout: "wide" };
  assert.ok(metaProblems(meta, "x").some((p) => p.includes("layout must be one of")));
  assert.ok(!metaProblems(meta, "x", ["nightfall"], [...LAYOUTS, "wide"]).some((p) => p.includes("layout")));
  const layouts = [{ id: "wide", css: ".lay-wide .g-stage { order: 1 }", js: LAYOUT_JS }, { id: "tall", css: ".lay-tall .g-stage { order: 2 }", js: LAYOUT_JS }];
  const css = layoutCss(layouts, [{ layout: "wide" }]);
  assert.ok(css.includes(".lay-wide") && !css.includes("tall"));
  assert.equal(layoutCss([{ id: "evil", css: "</style><script>alert(1)</script>" }]), "");
  const b = bundle(resolve(import.meta.dirname, ".."));
  const html = cardHtml({ ...b, layouts: [...b.layouts, ...layouts] }, { host: "web", games: [{ ...b.games[0], layout: "wide" }], single: true });
  assert.ok(html.includes('LAYOUTS["wide"] = (function () {') && !html.includes('LAYOUTS["tall"]') && !html.includes('LAYOUTS["arena"]'));
});

test("the repository's standard themes and layouts are in the bundle", () => {
  const b = bundle(resolve(import.meta.dirname, ".."));
  for (const id of ["nightfall", "arcade", "grove", "synthwave", "overclock"]) assert.ok(b.themes.some((t) => t.id === id && t.builtIn), id);
  assert.deepEqual(b.layouts.filter((l) => l.builtIn).map((l) => l.id), LAYOUTS);
  for (const l of b.layouts) assert.deepEqual(layoutRenderProblems(l.js), [], l.id);
  assert.deepEqual(b.problems, []);
});

const look = {
  fonts: { display: "\"Trebuchet MS\", sans-serif" },
  borders: { width: 2, style: "glow", corners: "round" },
  buttons: { shape: "pill", fill: "glow", case: "upper", dark: { bg: "#ff3fa4", fg: "#120b1f" }, light: { bg: "#c2177a", fg: "#ffffff" } },
  header: { band: { pattern: "lines", colors: ["#ff3fa4", "#2de2e6"] }, height: 40, motion: "shimmer" },
  footer: { band: { pattern: "dots", colors: ["#2de2e6"] }, height: 16, text: "Insert coin" },
  motion: { intro: "rise", buttons: "pulse", score: "pop" },
};

test("a theme's look is checked: named values, readable buttons, pictures only in a folder", () => {
  assert.deepEqual(themeProblems(theme(look), "ember.json", { contributed: true }), []);
  const bad = (over, opts = {}) => themeProblems(theme({ ...look, ...over }), "ember.json", { contributed: true, ...opts });
  assert.ok(bad({ borders: { width: 9 } }).some((p) => p.includes("borders.width")));
  assert.ok(bad({ buttons: { shape: "blob" } }).some((p) => p.includes("buttons.shape")));
  assert.ok(bad({ buttons: { dark: { bg: "#ff3fa4", fg: "#ff40a0" } } }).some((p) => p.includes("contrast")));
  assert.ok(bad({ buttons: { fill: "outline", dark: { bg: "#151515", fg: "#ffffff" } } }).some((p) => p.includes("outline")));
  assert.ok(bad({ fonts: { display: "x;}body{background:url(https://example.com)" } }).some((p) => p.includes("fonts.display")));
  assert.ok(bad({ header: { image: "header.svg" } }).some((p) => p.includes("folder")));
  assert.deepEqual(bad({ header: { image: "header.svg" } }, { images: true }), []);
  assert.ok(bad({ header: { image: "https://example.com/x.png" } }, { images: true }).some((p) => p.includes("header.image")));
  assert.ok(bad({ header: { height: 80 } }).some((p) => p.includes("needs an image or a band")));
  assert.ok(bad({ footer: { text: "<b>hi</b>" } }).some((p) => p.includes("plain")));
  assert.ok(bad({ motion: { intro: "explode" } }).some((p) => p.includes("motion.intro")));
  assert.ok(bad({ header: { band: { pattern: "lines", colors: ["red"] } } }).some((p) => p.includes("header.band.colors")));
});

test("theme pictures: SVG passes the artwork checks, PNG must be a PNG", () => {
  assert.deepEqual(themeImageProblems("header.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>'), []);
  assert.ok(themeImageProblems("header.svg", '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').length);
  assert.ok(themeImageProblems("header.png", new Uint8Array([1, 2, 3])).some((p) => p.includes("not a PNG")));
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(40).fill(0)]);
  assert.deepEqual(themeImageProblems("header.png", png), []);
  assert.ok(themeImageProblems("header.png", null).some((p) => p.includes("missing")));
});

test("a folder theme is built with its picture embedded, and its CSS holds only what the framework writes", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>';
  const t = theme({ ...look, header: { ...look.header, image: "header.svg" } });
  const r = checkCommunityTheme(t, "ember", { "theme.json": "x", "header.svg": "x" }, () => svg, ["nightfall"], true);
  assert.deepEqual(r.problems, []);
  assert.ok(r.theme.header.src.startsWith("data:image/svg+xml;base64,"));
  assert.ok(checkCommunityTheme(t, "ember", { "theme.json": "x", "header.svg": "x", "evil.js": "x" }, () => svg, [], true).problems.some((p) => p.includes("evil.js")));
  const css = styleCss(r.theme);
  assert.ok(css.includes('[data-theme="ember"] .th-header') && css.includes("gp-shimmer") && css.includes("999px"));
  assert.ok(!/url\(|@import|<|expression/i.test(css));
  // Values that never passed the checks are dropped, not written.
  const forged = themeCss([{ ...r.theme, id: "forged", font: "x;}body{x:url(y)", fonts: { display: "a}b" }, buttons: { shape: "x", dark: { bg: "red;x", fg: "#fff" } } }]);
  assert.ok(!/url\(|a\}b|red;x/.test(forged));
});

test("the card draws a theme's header and footer for the games that use it", () => {
  const b = bundle(resolve(import.meta.dirname, ".."));
  const g = { ...b.games[0], theme: "synthwave" };
  const html = cardHtml(b, { host: "web", games: [g], single: true });
  assert.ok(html.includes('"synthwave":{"header":{"src":null}'));
  assert.ok(html.includes('[data-theme="synthwave"] .th-header'));
  assert.ok(html.includes("prefers-reduced-motion"));
});

test("the 3D kit turns a scene into shapes: hidden faces dropped, the near plane clipped, far to near", async () => {
  const vm = await import("node:vm");
  const ctx = vm.createContext({});
  vm.runInContext(kitJs, ctx);
  const d3 = ctx.GamesKit.d3;
  const cam = d3.camera({ x: 0, y: 2, z: -6, pitch: -0.2, width: 240, height: 320 });
  // A box in front shows three faces at most; one behind the camera shows none.
  const front = d3.render(cam, [d3.box(0, 0.5, 0, 1, 1, 1, "#c06030")]);
  assert.ok(front.length >= 1 && front.length <= 3);
  assert.ok(front.every((s) => s[0] === "poly" && s.length >= 8 && /^#[0-9a-f]{6}$/.test(s[1])));
  assert.equal(d3.render(cam, [d3.box(0, 0.5, -9, 1, 1, 1, "#c06030")]).length, 0);
  // A floor running under the camera is clipped, not dropped, and stays on sensible screen coordinates.
  const floor = d3.render(cam, [d3.plane(0, 0, 0, 10, 40, "#305020")]);
  assert.equal(floor.length, 1);
  assert.ok(floor[0].slice(2).every((n) => Number.isFinite(n) && Math.abs(n) < 1e5));
  // Painted from far to near: the near box comes last.
  const two = d3.render(cam, [d3.box(0, 0.5, 0, 1, 1, 1, "#ff0000"), d3.box(0, 0.5, 20, 1, 1, 1, "#0000ff")]);
  assert.ok(/^#[0-9a-f]{2}0000$/.test(two.at(-1)[1]));
  // Fog fades far faces into the fog colour; theme colours pass through unshaded.
  const fogged = d3.render(cam, [d3.box(0, 0.5, 90, 1, 1, 1, "#ff0000")], { fog: "#000000", fogStart: 10, fogEnd: 80 });
  assert.ok(fogged.every((s) => s[1] === "#000000"));
  assert.ok(d3.render(cam, [d3.box(0, 0.5, 0, 1, 1, 1, "a1")]).every((s) => s[1] === "a1"));
  assert.deepEqual(d3.project(cam, 0, 0, -10), null);
  // The same scene gives the same shapes: a 3D game stays replayable.
  assert.deepEqual(d3.render(cam, [d3.sphere(1, 1, 4, 1, "#4080ff"), d3.ring(0, 2, 8, 1.5, 0.3, "#ffcc33")]), d3.render(cam, [d3.sphere(1, 1, 4, 1, "#4080ff"), d3.ring(0, 2, 8, 1.5, 0.3, "#ffcc33")]));
});

test("the 3D template makes a game that passes", async () => {
  const fs = await import("node:fs");
  const code = fs.readFileSync(resolve(root, "templates/3d/game.js"), "utf8");
  assert.deepEqual(codeProblems(code), []);
  assert.deepEqual(playProblems(code, kitJs).problems, []);
  assert.deepEqual(svgProblems(fs.readFileSync(resolve(root, "templates/3d/cover.svg"), "utf8")), []);
});
