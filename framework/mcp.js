// The games MCP server: a stateless JSON-RPC handler (Streamable HTTP, POST only) that serves either the directory of
// every game (the flagship plug-in) or one game as a plug-in of its own. Its tools open the games card (card.js) in
// ChatGPT (text/html+skybridge) and in MCP Apps hosts such as Claude (text/html;profile=mcp-app). No imports and no
// state: the platform's routes, the local server (serve.ts) and the tests all call `createServer(bundle, options)`.
//
//   const server = createServer(bundle, { kind: "directory" });
//   const { status, body, headers } = await server.handle(jsonBody, { userAgent });

import { cardHtml } from "./card.js";

export const PROTOCOL = "2025-06-18";
export const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
export const SKYBRIDGE = "text/html+skybridge";
export const MCP_APP = "text/html;profile=mcp-app";

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** A short stable hash (FNV-1a) of the card, so a new catalog is a new resource address hosts read again. */
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Options: kind "directory" (every game) or "game" (gameId: one game), siteName, siteUrl (the website, for links),
 * pluginUrl(id) (a game's own plug-in address, for the Plug-ins tab), plugins (other standalone gaming plug-ins:
 * { name, summary, url, page }), stage ("prod", "test" or "preview"), log(event).
 */
export function createServer(bundle, opts = {}) {
  const kind = opts.kind === "game" ? "game" : "directory";
  const one = kind === "game" ? bundle.games.find((g) => g.id === opts.gameId) : null;
  if (kind === "game" && !one) throw new Error(`Unknown game: ${opts.gameId}`);
  const games = one ? [one] : bundle.games;
  const siteName = opts.siteName ?? "Games";
  const log = typeof opts.log === "function" ? opts.log : () => {};
  const plugins = one
    ? []
    : [
        ...bundle.games.map((g) => ({ name: g.name, summary: g.summary, url: opts.pluginUrl ? opts.pluginUrl(g.id) : `/plugin/${g.id}`, page: opts.siteUrl ? `${opts.siteUrl}/games/${g.id}` : "" })),
        ...(opts.plugins ?? bundle.plugins ?? []),
      ];
  const html = cardHtml(bundle, { games, single: Boolean(one), siteName, siteUrl: opts.siteUrl ?? "", plugins, siteTheme: one?.theme });
  const key = `${one ? one.id : "directory"}-${hash(html)}`;
  const uri = { sky: `ui://games/${key}.html`, app: `ui://games/${key}.app.html` };
  const csp = { connectDomains: [], resourceDomains: [] };
  // ChatGPT reads ui.resourceUri as well as openai/outputTemplate. Pointed at the MCP Apps card, the card timed out
  // there. So ChatGPT (it names itself in its user agent) gets the skybridge card under both keys, as BizPlug's
  // plug-ins do, and every other host (Claude and other MCP Apps hosts) gets the MCP Apps card. See isChatGpt.
  const toolMeta = (invoking, invoked) => ({
    ui: { resourceUri: uri.app },
    "openai/outputTemplate": uri.sky,
    "openai/widgetAccessible": true,
    "openai/toolInvocation/invoking": invoking,
    "openai/toolInvocation/invoked": invoked,
  });
  const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true };
  const gameArg = { type: "string", description: `The game's id or name: ${games.map((g) => g.name).join(", ")}.` };

  const tools = one
    ? [
        { name: "play_game", title: `Play ${one.name}`, description: `Opens ${one.name} in the chat, ready to play: ${one.summary}`, inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: readOnly, _meta: toolMeta(`Opening ${one.name}`, `${one.name} is ready`) },
        { name: "how_to_play", title: "How to play", description: `The goal, the controls and tips for ${one.name}.`, inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: readOnly, _meta: toolMeta("Opening the instructions", "Instructions ready") },
      ]
    : [
        { name: "browse_games", title: "Browse games", description: "Shows the games directory as a card: featured and recently added games, categories and search. Optional query (words) and category filter it.", inputSchema: { type: "object", properties: { query: { type: "string", description: "Words to search names, descriptions and tags." }, category: { type: "string", enum: bundle.categories.map((c) => c.id) } }, additionalProperties: false }, annotations: readOnly, _meta: toolMeta("Opening the games", "Games ready") },
        { name: "play_game", title: "Play a game", description: "Opens one game in the chat, ready to play.", inputSchema: { type: "object", properties: { game: gameArg }, required: ["game"], additionalProperties: false }, annotations: readOnly, _meta: toolMeta("Opening the game", "Game ready") },
        { name: "get_game", title: "Game details", description: "A game's page: what it is, its goal, controls and tips, with a Play button.", inputSchema: { type: "object", properties: { game: gameArg }, required: ["game"], additionalProperties: false }, annotations: readOnly, _meta: toolMeta("Opening the game's page", "Game page ready") },
        { name: "list_plugins", title: "Gaming plug-ins", description: "Standalone gaming plug-ins: every game here as a plug-in of its own, and plug-ins other developers host. Gives each address to add in ChatGPT or Claude.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: readOnly, _meta: toolMeta("Finding plug-ins", "Plug-ins ready") },
      ];

  const instructions = one
    ? `${one.name}: ${one.summary} Call play_game to open it in the chat; the card has the game, its score and a Restart button. Do not describe the board or invent scores: the game runs in the card.`
    : `${siteName}: a directory of open-source games that play inside the chat. Call browse_games when the person wants a game, asks what there is, or opens without a question; play_game when they name one; get_game for how a game works; list_plugins for standalone plug-ins. The card already shows the games: do not list them again in full, add one short line at most. Never invent games, scores or features.`;

  function find(q) {
    const n = norm(q);
    if (!n) return null;
    return games.find((g) => g.id === String(q).trim().toLowerCase()) ?? games.find((g) => norm(g.name) === n) ?? games.find((g) => norm(g.name).includes(n) || n.includes(norm(g.name))) ?? null;
  }
  const text = (t) => [{ type: "text", text: t }];
  const line = (g) => `${g.name} (${g.id}, ${g.category}): ${g.summary}`;
  const howTo = (g) => `${g.name}. Goal: ${g.instructions.goal} Controls: ${g.instructions.controls.map((c) => `${c.keys}: ${c.does}`).join("; ")}.${g.instructions.tips?.length ? ` Tips: ${g.instructions.tips.join(" ")}` : ""}`;

  function call(name, args) {
    if (one) {
      if (name === "play_game") return { content: text(`${one.name} is open in the card. Press Play to start. ${one.instructions.goal}`), structuredContent: { view: "play", game: one.id } };
      if (name === "how_to_play") return { content: text(howTo(one)), structuredContent: { view: "detail", game: one.id } };
      return null;
    }
    if (name === "browse_games") {
      const q = typeof args.query === "string" ? args.query.slice(0, 60) : "";
      const cat = typeof args.category === "string" && bundle.categories.some((c) => c.id === args.category) ? args.category : "";
      const qn = norm(q);
      const list = games.filter((g) => (!cat || g.category === cat) && (!qn || norm(`${g.name} ${g.summary} ${g.tags.join(" ")} ${g.category}`).split(" ").some((w) => qn.split(" ").includes(w)) || norm(g.name).includes(qn)));
      return { content: text(list.length ? `${list.length} game${list.length === 1 ? "" : "s"} in the card:\n${list.map(line).join("\n")}` : "No games match; the card shows the whole directory."), structuredContent: { view: "directory", query: q, category: cat } };
    }
    if (name === "play_game" || name === "get_game") {
      const g = find(args.game);
      if (!g) return { content: text(`There is no game called "${String(args.game ?? "").slice(0, 40)}". Games: ${games.map((x) => x.name).join(", ")}.`), structuredContent: { view: "directory" }, isError: true };
      return name === "play_game"
        ? { content: text(`${g.name} is open in the card. Press Play to start. ${g.instructions.goal}`), structuredContent: { view: "play", game: g.id } }
        : { content: text(`${howTo(g)}\n\n${g.description}`), structuredContent: { view: "detail", game: g.id } };
    }
    if (name === "list_plugins") return { content: text(`Standalone gaming plug-ins (add an address in ChatGPT under Settings, Apps, or in Claude as a custom connector):\n${plugins.map((p) => `${p.name}: ${p.url}`).join("\n")}`), structuredContent: { view: "plugins" } };
    return null;
  }

  const isChatGpt = (ctx) => /openai|chatgpt/i.test(String(ctx?.userAgent ?? ""));
  const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
  const err = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

  function one_(m, ctx) {
    const { id, method, params = {} } = m;
    switch (method) {
      case "initialize": {
        const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        return ok(id, {
          protocolVersion: SUPPORTED.includes(asked) ? asked : PROTOCOL,
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: { name: one ? `games-${one.id}` : "games-directory", title: one ? one.name : siteName, version: one ? one.version : String(bundle.version ?? "1") },
          instructions,
        });
      }
      case "ping":
        return ok(id, {});
      case "tools/list":
        return ok(id, { tools: isChatGpt(ctx) ? tools.map((t) => ({ ...t, _meta: { ...t._meta, ui: { resourceUri: uri.sky } } })) : tools });
      case "resources/list":
        return ok(id, {
          resources: [
            { uri: uri.sky, name: "card", title: `${one ? one.name : siteName} card`, mimeType: SKYBRIDGE },
            { uri: uri.app, name: "card-app", title: `${one ? one.name : siteName} card`, mimeType: MCP_APP },
          ],
        });
      case "resources/templates/list":
        return ok(id, { resourceTemplates: [] });
      case "resources/read": {
        if (params.uri === uri.app) return ok(id, { contents: [{ uri: uri.app, mimeType: MCP_APP, text: html, _meta: { ui: { prefersBorder: true, csp } } }] });
        if (params.uri === uri.sky)
          return ok(id, {
            contents: [{
              uri: uri.sky, mimeType: SKYBRIDGE, text: html,
              _meta: {
                "openai/widgetPrefersBorder": true,
                "openai/widgetCSP": { connect_domains: [], resource_domains: [] },
                "openai/widgetDescription": "A games card: the directory, a game's page or the game itself with its score, pause and restart. It already shows what the tool returned: add one short line at most.",
                ui: { prefersBorder: true, csp },
              },
            }],
          });
        return err(id, -32002, `Resource not found: ${String(params.uri ?? "")}`);
      }
      case "tools/call": {
        const name = String(params.name ?? "");
        const args = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
        const t0 = Date.now();
        const r = call(name, args);
        if (!r) return err(id, -32602, `Unknown tool: ${name}`);
        const t = tools.find((x) => x.name === name);
        log({ event: "tool", tool: name, game: r.structuredContent?.game ?? null, ok: !r.isError, ms: Date.now() - t0, client: ctx.userAgent ?? "" });
        return ok(id, { ...r, isError: Boolean(r.isError), _meta: isChatGpt(ctx) ? { ...t._meta, ui: { resourceUri: uri.sky } } : t._meta });
      }
      default:
        return err(id, -32601, `Method not found: ${method}`);
    }
  }

  return {
    kind,
    tools,
    uri,
    html,
    /** One POST body (a message or a batch). Notifications alone get 202 with no body. */
    async handle(body, ctx = {}) {
      if (body === undefined || body === null || typeof body !== "object") return { status: 400, body: err(null, -32700, "Parse error") };
      const msgs = Array.isArray(body) ? body : [body];
      if (msgs.every((m) => !m || m.id === undefined)) return { status: 202, body: null };
      const out = msgs.filter((m) => m && m.id !== undefined).map((m) => (m.jsonrpc !== "2.0" || typeof m.method !== "string" ? err(m.id ?? null, -32600, "Invalid request") : one_(m, ctx)));
      return { status: 200, body: Array.isArray(body) ? out : out[0] };
    },
  };
}
