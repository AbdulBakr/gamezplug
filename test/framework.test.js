// Tests for the framework: the checker refuses unsafe games and artwork, the MCP server answers the protocol, and the
// card keeps contributed text as text. Run with `npm test` (Node's own test runner, nothing to install).
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { bundle, pluginProblems, readFramework } from "../framework/catalog.js";
import { codeProblems, metaProblems, playProblems } from "../framework/check.js";
import { svgProblems } from "../framework/svg.js";
import { createServer } from "../framework/mcp.js";
import { cardHtml } from "../framework/card.js";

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
