#!/usr/bin/env node
// Runs games on your own computer: in the browser, and as MCP plug-ins you can add in ChatGPT or Claude or open in the
// MCP Inspector. It reads the repository again on every request, so a change shows on the next reload.
//
//   npm run dev                                  http://localhost:8787
//   npm run dev -- --port 3001
//   npm run dev -- --game my-game                only that game (a standalone plug-in of your own)
//   npm run dev -- --rooms ws://localhost:8788   where live rooms are: that is where `npm run dev` in rooms/ puts them
//
//   GET  /                the directory, as the card shows it
//   GET  /play/<id>       one game (?theme=<id>&layout=<id> to try a theme or layout on it, ?view=play to start on the board, &demo=1 with its demo playing,
//                         ?view=play&challenge=<code> to open a game that takes one with another player's challenge,
//                         ?view=play&room=<code> to open a live game at a friend's room,
//                         ?brand=demo to play it as a host's branded game: framework/README.md, "Whose game it is")
//   GET  /chat/<id>       a practice chat: the game in its plug-in's card, and you answer it as the assistant would
//   POST /mcp             the directory plug-in (every game)
//   POST /plugin/<id>     one game as a plug-in of its own
//   GET  /game/<id>.js    one game's script, which the directory plug-in's card loads when the game is opened
//   GET  /health          ok
//
// To try it in ChatGPT or Claude, the address must be https: put a tunnel in front of it (docs/standalone-plugins.md).
import { createServer as http } from "node:http";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { bundle } from "../framework/catalog.js";
import { cardHtml, challengeCode, gameJs, roomCode, takesChallenge, takesRooms } from "../framework/card.js";
import { createServer } from "../framework/mcp.js";
import { chatPage } from "./chat-page.js";

// The made-up brand of ?brand=demo: whose game it is, as a host hands it over. Its pictures are made here, as small PNG
// marks, so the demo loads nothing from anywhere. Every name is fiction.
const DEMO_BRAND = { name: "Example Expo 2027", tagline: "The made-up expo", colours: { a1: "#7b3ff2", a2: "#ffd400", ink: "#ffffff", bg: "#1a1030", fg: "#f4f0ff" }, logo: "brand-logo", sponsors: [{ name: "Example Systems", logo: "brand-sponsor-0", ratio: 2 }, { name: "Villa Azul" }, { name: "Harbor Lane Arcade", logo: "brand-sponsor-2", ratio: 2 }, { name: "Juniper Coffee" }, { name: "Tidewater Bank", logo: "brand-sponsor-4", ratio: 2 }] };
function crc32(buf) {
  let crc = ~0;
  for (const b of buf) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}
/** A PNG data: address of w by h pixels from paint(x, y) -> [r, g, b, a]. */
function png(w, h, paint) {
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const rows = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) Buffer.from(paint(x, y)).copy(rows, y * (1 + w * 4) + 1 + x * 4);
  return "data:image/png;base64," + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]).toString("base64");
}
const hex = (c) => [...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), 255];
// A rounded badge with a mark: paint(x, y, inside(x, y), distance from the centre).
function badge(w, h, bg, mark) {
  const r = Math.min(w, h) / 5, c = hex(bg);
  return png(w, h, (x, y) => {
    const dx = Math.max(r - x, 0, x - (w - 1 - r)), dy = Math.max(r - y, 0, y - (h - 1 - r));
    if (dx * dx + dy * dy > r * r) return [0, 0, 0, 0];
    const d = Math.hypot(x - (w - 1) / 2, y - (h - 1) / 2), m = mark(x, y, d);
    return m || c;
  });
}
const DEMO_IMAGES = {
  "brand-logo": badge(96, 96, DEMO_BRAND.colours.a1, (x, y, d) => (d > 30 && d < 38 ? hex(DEMO_BRAND.colours.ink) : d < 14 ? hex(DEMO_BRAND.colours.a2) : null)),
  "brand-sponsor-0": badge(96, 48, "#ffffff", (x, y, d) => (d < 14 ? hex(DEMO_BRAND.colours.a1) : x > 48 && x < 80 && (y % 12) < 7 ? hex("#1a1030") : null)),
  "brand-sponsor-2": badge(96, 48, DEMO_BRAND.colours.bg, (x, y) => (y > 8 + Math.abs(x - 48) * 0.5 && y < 40 - Math.abs(x - 48) * 0.2 ? hex(DEMO_BRAND.colours.a2) : null)),
  "brand-sponsor-4": badge(96, 48, "#ffffff", (x, y) => (Math.abs(y - 24 - 8 * Math.sin(x / 9)) < 5 ? hex(DEMO_BRAND.colours.a1) : null))
};

const root = resolve(import.meta.dirname, "..");
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const port = Number(arg("--port", process.env.PORT || 8787));
const only = arg("--game", "");
const rooms = arg("--rooms", "ws://localhost:8788");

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
    // Behind a tunnel, the address the request was sent to: a card in ChatGPT or Claude loads its games from it.
    const origin = `${req.headers["x-forwarded-proto"] === "https" ? "https" : "http"}://${req.headers["x-forwarded-host"] || req.headers.host || `localhost:${port}`}`;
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
      const view = url.searchParams.get("view") === "play" ? "play" : "detail", branded = url.searchParams.get("brand") === "demo";
      const html = cardHtml(b, { host: "web", games: g ? [g] : undefined, single: Boolean(g), start: g ? { view, game: g.id, ...(view === "play" && url.searchParams.get("demo") === "1" ? { demo: true } : {}), ...(view === "play" && takesChallenge(g) && challengeCode(url.searchParams.get("challenge")) ? { challenge: challengeCode(url.searchParams.get("challenge")) } : {}), ...(view === "play" && takesRooms(g) && roomCode(url.searchParams.get("room")) ? { room: roomCode(url.searchParams.get("room")) } : {}) } : null, mode: url.searchParams.get("mode") === "light" ? "light" : "dark", siteName: "Games (local)", siteUrl: "", rooms, roomLink: g ? `${origin}/play/${g.id}?view=play` : undefined, siteTheme: g?.theme, brand: branded ? DEMO_BRAND : undefined, brandImages: branded ? DEMO_IMAGES : undefined });
      return send(res, 200, html, "text/html; charset=utf-8");
    }
    if (req.method === "GET" && /^\/game\/[a-z][a-z0-9-]{1,39}\.js$/.test(url.pathname)) {
      const g = load().games.find((x) => x.id === url.pathname.slice(6, -3));
      return g ? send(res, 200, gameJs(g), "text/javascript; charset=utf-8") : send(res, 404, "No such game (or it fails its checks: see the terminal).", "text/plain");
    }
    if (req.method === "GET" && url.pathname.startsWith("/chat/")) {
      const g = load().games.find((x) => x.id === url.pathname.slice(6));
      return g ? send(res, 200, chatPage(g), "text/html; charset=utf-8") : send(res, 404, "No such game (or it fails its checks: see the terminal).", "text/plain");
    }
    if (req.method === "POST" && (url.pathname === "/mcp" || url.pathname.startsWith("/plugin/"))) {
      const b = load();
      const id = url.pathname.startsWith("/plugin/") ? url.pathname.slice(8) : "";
      if (id && !b.games.some((g) => g.id === id)) return send(res, 404, JSON.stringify({ error: "Unknown game" }));
      const server = createServer(b, id ? { kind: "game", gameId: id, siteName: "Games (local)", rooms } : { kind: "directory", siteName: "Games (local)", pluginUrl: (g) => `${origin}/plugin/${g}`, gamesUrl: `${origin}/game`, rooms, log: (e) => console.log(JSON.stringify(e)) });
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
  console.log(`  practice chat      http://localhost:${port}/chat/<id>`);
  console.log(`  directory plug-in  POST http://localhost:${port}/mcp`);
  console.log(`  one game           POST http://localhost:${port}/plugin/<id>`);
});
