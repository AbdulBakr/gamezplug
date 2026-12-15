#!/usr/bin/env node
// Runs games on your own computer: in the browser, and as MCP plug-ins you can add in ChatGPT or Claude or open in the
// MCP Inspector. It reads the repository again on every request, so a change shows on the next reload.
//
//   npm run dev                                  http://localhost:8787
//   npm run dev -- --port 3001
//   npm run dev -- --game my-game                only that game (a standalone plug-in of your own)
//
//   GET  /                the directory, as the card shows it
//   GET  /play/<id>       one game (?theme=<id>&layout=<id> to try a theme or layout on it, ?view=play to start on the board)
//   POST /mcp             the directory plug-in (every game)
//   POST /plugin/<id>     one game as a plug-in of its own
//   GET  /health          ok
//
// To try it in ChatGPT or Claude, the address must be https: put a tunnel in front of it (docs/standalone-plugins.md).
import { createServer as http } from "node:http";
import { resolve } from "node:path";
import { bundle } from "../framework/catalog.js";
import { cardHtml } from "../framework/card.js";
import { createServer } from "../framework/mcp.js";

const root = resolve(import.meta.dirname, "..");
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const port = Number(arg("--port", process.env.PORT || 8787));
const only = arg("--game", "");

function load() {
  const b = bundle(root);
  for (const p of b.problems) console.warn("left out: " + p);
  if (only) b.games = b.games.filter((g) => g.id === only);
  return b;
}
const send = (res, status, body, type = "application/json") => {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "mcp-session-id" });
  res.end(body);
};

http(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    const origin = `http://localhost:${port}`;
    if (req.method === "OPTIONS") return send(res, 204, "");
    if (req.method === "GET" && url.pathname === "/health") return send(res, 200, JSON.stringify({ ok: true }));
    if (req.method === "GET" && (url.pathname === "/" || url.pathname.startsWith("/play/"))) {
      const b = load();
      const id = url.pathname.startsWith("/play/") ? url.pathname.slice(6) : only;
      const found = id ? b.games.find((x) => x.id === id) : null;
      if (id && !found) return send(res, 404, "No such game (or it fails its checks: see the terminal).", "text/plain");
      // ?theme=<id> and ?layout=<id> show the game in another theme or layout, to try one you are making.
      const theme = url.searchParams.get("theme");
      const layout = url.searchParams.get("layout");
      const g = found && { ...found, ...(theme && b.themes.some((t) => t.id === theme) ? { theme } : {}), ...(layout && b.layouts.some((l) => l.id === layout) ? { layout } : {}) };
      const view = url.searchParams.get("view") === "play" ? "play" : "detail";
      const html = cardHtml(b, { host: "web", games: g ? [g] : undefined, single: Boolean(g), start: g ? { view, game: g.id } : null, mode: url.searchParams.get("mode") === "light" ? "light" : "dark", siteName: "Games (local)", siteUrl: "", siteTheme: g?.theme });
      return send(res, 200, html, "text/html; charset=utf-8");
    }
    if (req.method === "POST" && (url.pathname === "/mcp" || url.pathname.startsWith("/plugin/"))) {
      const b = load();
      const id = url.pathname.startsWith("/plugin/") ? url.pathname.slice(8) : "";
      if (id && !b.games.some((g) => g.id === id)) return send(res, 404, JSON.stringify({ error: "Unknown game" }));
      const server = createServer(b, id ? { kind: "game", gameId: id, siteName: "Games (local)" } : { kind: "directory", siteName: "Games (local)", pluginUrl: (g) => `${origin}/plugin/${g}`, log: (e) => console.log(JSON.stringify(e)) });
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 1_000_000) return send(res, 413, "");
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        body = null;
      }
      const r = await server.handle(body, { userAgent: req.headers["user-agent"] });
      return send(res, r.status, r.body === null ? "" : JSON.stringify(r.body));
    }
    if (url.pathname === "/mcp" || url.pathname.startsWith("/plugin/")) return send(res, 405, "Method not allowed", "text/plain");
    send(res, 404, "Not found", "text/plain");
  } catch (e) {
    console.error(e);
    send(res, 500, JSON.stringify({ error: String(e.message || e) }));
  }
}).listen(port, () => {
  console.log(`Games on http://localhost:${port}${only ? ` (only ${only})` : ""}`);
  console.log(`  directory plug-in  POST http://localhost:${port}/mcp`);
  console.log(`  one game           POST http://localhost:${port}/plugin/<id>`);
});
