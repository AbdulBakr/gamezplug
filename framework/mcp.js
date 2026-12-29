// The games MCP server: a stateless JSON-RPC handler (Streamable HTTP, POST only) that serves either the directory of
// every game (the flagship plug-in) or one game as a plug-in of its own. Its tools open the games card (card.js) in
// ChatGPT (text/html+skybridge) and in MCP Apps hosts such as Claude (text/html;profile=mcp-app). No imports and no
// state: the platform's routes, the local server (serve.ts) and the tests all call `createServer(bundle, options)`.
//
//   const server = createServer(bundle, { kind: "directory" });
//   const { status, body, headers } = await server.handle(jsonBody, { userAgent });

import { cardHtml, challengeCode, crashTarget, gameJs, gamesTarget, hasBot, hash, roomsTarget, takesChallenge, takesRooms } from "./card.js";

export const PROTOCOL = "2025-06-18";
/** The versions that open with initialize. */
const WITH_INITIALIZE = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
/** The version with no initialize: each request names its version in _meta, and server/discover describes the server. */
export const MODERN = "2026-07-28";
export const SUPPORTED = [MODERN, ...WITH_INITIALIZE];
/** How long a client of MODERN may keep an answer. Short, so that a wrong answer does not outlive its fix by much. */
const KEEP_MS = 60_000;
/** The requests whose answers MODERN lets a client keep, and so must say for how long. */
const KEPT = ["server/discover", "tools/list", "resources/list", "resources/templates/list", "resources/read"];
const VERSION_KEY = "io.modelcontextprotocol/protocolVersion";
export const SKYBRIDGE = "text/html+skybridge";
export const MCP_APP = "text/html;profile=mcp-app";

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Words that say nothing about which game is wanted. The card leaves the same ones out (card-ui.js). */
const FILLER = ["a", "an", "the", "and", "or", "of", "for", "to", "with", "in", "on", "me", "my", "i", "some", "any", "game", "games", "play", "playing", "want", "something", "like", "that", "is", "are"];
/** The words of a search that count. */
export const searchWords = (q) => norm(q).split(" ").filter((w) => w && !FILLER.includes(w));

const CODE_ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** Whether a code is one a game made (kit.js chatPack): its last two characters are the sum of the others. */
export function chatCodeOk(code) {
  const t = String(code ?? "").slice(0, 300).toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[\s-]/g, "");
  if (!/^[0-9A-HJKMNP-TV-Z]{3,260}$/.test(t)) return false;
  let a = 7;
  for (const c of t.slice(0, -2)) a = (a * 33 + CODE_ABC.indexOf(c) + 1) % 1021;
  return t.slice(-2) === CODE_ABC[a >> 5] + CODE_ABC[a & 31];
}

/**
 * Options: kind "directory" (every game) or "game" (gameId: one game), siteName, siteUrl (the website, for links),
 * pluginUrl(id) (a game's own plug-in address, for the Plug-ins tab), plugins (other standalone gaming plug-ins:
 * { name, summary, url, page }), icons (the server's icons: [{ src, mimeType, sizes }]), stage ("prod", "test" or
 * "preview"), log(event), crash ({ url, test }: where the card reports its own errors, card.js crashTarget; the
 * card's CSP then allows that origin for images and scripts and nothing else), gamesUrl (where the directory's card
 * loads a game from when the player opens it, card.js gamesTarget: <gamesUrl>/<id>.js answers with card.js gameJs;
 * without it the card carries every game. A game's own plug-in always carries its game), rooms (the room server of the
 * games that race live, card.js roomsTarget: the one address their card may then connect to).
 *
 * Every tool result carries the facts as data (structuredContent, described by the tool's outputSchema) as well as
 * the view the card opens, so an agent can reason over the games, and a host that shows no card still gets each
 * game's address in the browser.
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
  const load = one ? null : gamesTarget(opts.gamesUrl);
  const html = cardHtml(bundle, { games, single: Boolean(one), siteName, siteUrl: opts.siteUrl ?? "", plugins, siteTheme: one?.theme, crash: opts.crash, gamesUrl: load ?? undefined, rooms: opts.rooms });
  const key = `${one ? one.id : "directory"}-${hash(html)}`;
  const uri = { sky: `ui://games/${key}.html`, app: `ui://games/${key}.app.html` };
  // The card loads nothing from anywhere, except the game the player opens and the picture its error report is
  // (card-ui.js), from the origins of the addresses the server gave for them. A game is loaded as a script and not
  // fetched: ChatGPT lets a card load from the resource domains it names, and has ignored its connect domains.
  const crash = crashTarget(opts.crash, bundle.commit);
  const loadFrom = [...new Set([load, crash?.url].filter(Boolean).map((u) => new URL(u).origin))];
  // A live game connects to the room server, and to nothing else (card.js roomsTarget).
  const connectTo = roomsTarget(opts.rooms) && games.some(takesRooms) ? [roomsTarget(opts.rooms)] : [];
  const csp = { connectDomains: connectTo, resourceDomains: loadFrom };
  // OpenAI requires the app's own domain on the card of a plug-in submitted to its directory. Only the card ChatGPT
  // reads carries it: Claude expects an address of its own form there.
  const site = /^https:\/\//.test(opts.siteUrl ?? "") ? new URL(opts.siteUrl).origin : "";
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
  const page = (g) => (opts.siteUrl ? `${opts.siteUrl}/games/${g.id}` : "");
  const address = (g) => (one ? "" : opts.pluginUrl ? opts.pluginUrl(g.id) : `/plugin/${g.id}`);
  /** A game as data: what an agent needs to choose one, and where it plays outside a card. */
  const brief = (g) => ({ id: g.id, name: g.name, summary: g.summary, category: g.category, tags: g.tags, players: g.players ?? 1, minutes: g.minutes ?? null, ...(page(g) ? { url: page(g) } : {}), ...(address(g) ? { plugin: address(g) } : {}) });
  const full = (g) => ({ ...brief(g), description: g.description, author: g.author?.name ?? "", license: g.license, version: g.version, goal: g.instructions.goal, controls: g.instructions.controls, tips: g.instructions.tips ?? [] });
  const briefSchema = {
    type: "object",
    properties: {
      id: { type: "string" }, name: { type: "string" }, summary: { type: "string" }, category: { type: "string" },
      tags: { type: "array", items: { type: "string" } },
      players: { type: "number" },
      minutes: { type: ["number", "null"], description: "About how long one game takes, when known." },
      url: { type: "string", description: "The game's page on the website, where it also plays in a browser." },
      plugin: { type: "string", description: "The game's own plug-in address, to add in ChatGPT or Claude." },
    },
    required: ["id", "name", "summary", "category"],
  };
  const fullSchema = { ...briefSchema, properties: { ...briefSchema.properties, description: { type: "string" }, author: { type: "string" }, license: { type: "string" }, version: { type: "string" }, goal: { type: "string" }, controls: { type: "array", items: { type: "object", properties: { keys: { type: "string" }, does: { type: "string" } } } }, tips: { type: "array", items: { type: "string" } } } };
  const view = { type: "string", description: "What the card shows." };
  const gameOut = { type: "object", properties: { view, game: { type: "string", description: "The game's id." }, demo: { type: "boolean", description: "True when the game opened with its demo playing." }, challenge: { type: "string", description: "The challenge code the game opened with." }, details: fullSchema }, required: ["view"] };
  // For "show me a demo": the game's own player (its bot) plays in the card until the person taps or presses a key.
  const demoArg = { type: "boolean", description: "True to open the game with its demo playing: the game's own player shows how it goes, and a tap or a key ends the demo and brings up Play. Use it when the person asks to watch a demo or to see how the game is played." };
  const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false, idempotentHint: true };
  const gameArg = { type: "string", description: `The game's id or name: ${games.map((g) => g.name).join(", ")}.` };

  // For "race this lap": the code a player got from someone else, handed to the game as it is (README.md, "Challenges").
  const takers = games.filter(takesChallenge);
  const challengeArg = takers.length ? { challenge: { type: "string", maxLength: 600, description: `A challenge code another player shared, copied exactly, character for character: the game opens with it. Only ${takers.map((g) => g.name).join(", ")} ${takers.length === 1 ? "takes" : "take"} one. Never make one up.` } } : {};

  const tools = one
    ? [
        { name: "play_game", title: `Play ${one.name}`, description: `Opens ${one.name} in the chat, ready to play: ${one.summary}`, inputSchema: { type: "object", properties: { demo: demoArg, ...challengeArg }, additionalProperties: false }, outputSchema: gameOut, annotations: readOnly, _meta: toolMeta(`Opening ${one.name}`, `${one.name} is ready`) },
        { name: "how_to_play", title: "How to play", description: `The goal, the controls and tips for ${one.name}.`, inputSchema: { type: "object", properties: {}, additionalProperties: false }, outputSchema: gameOut, annotations: readOnly, _meta: toolMeta("Opening the instructions", "Instructions ready") },
      ]
    : [
        { name: "browse_games", title: "Browse games", description: "Shows the games directory as a card: featured and recently added games, categories and search. Optional query (words) and category filter it. Also returns the matching games as data: name, summary, category, tags, players, minutes and where each plays.", inputSchema: { type: "object", properties: { query: { type: "string", description: "Words to search names, descriptions, tags and categories, for example \"puzzle\" or \"two minutes racing\". A game matches when it has any of the words; the closest come first." }, category: { type: "string", enum: bundle.categories.map((c) => c.id) } }, additionalProperties: false }, outputSchema: { type: "object", properties: { view, query: { type: "string" }, category: { type: "string" }, total: { type: "number", description: "How many games the directory has." }, games: { type: "array", items: briefSchema, description: "The games that match, closest first." } }, required: ["view"] }, annotations: readOnly, _meta: toolMeta("Opening the games", "Games ready") },
        { name: "play_game", title: "Play a game", description: "Opens one game in the chat, ready to play. Also returns the game as data, with its page on the website, where it plays in a browser when the chat shows no card.", inputSchema: { type: "object", properties: { game: gameArg, demo: demoArg, ...challengeArg }, required: ["game"], additionalProperties: false }, outputSchema: gameOut, annotations: readOnly, _meta: toolMeta("Opening the game", "Game ready") },
        { name: "get_game", title: "Game details", description: "A game's page: what it is, its goal, controls and tips, with a Play button.", inputSchema: { type: "object", properties: { game: gameArg }, required: ["game"], additionalProperties: false }, outputSchema: gameOut, annotations: readOnly, _meta: toolMeta("Opening the game's page", "Game page ready") },
        { name: "list_plugins", title: "Gaming plug-ins", description: "Standalone gaming plug-ins: every game here as a plug-in of its own, and plug-ins other developers host. Gives each address to add in ChatGPT or Claude.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, outputSchema: { type: "object", properties: { view, plugins: { type: "array", items: { type: "object", properties: { name: { type: "string" }, summary: { type: "string" }, url: { type: "string", description: "The plug-in's address." }, page: { type: "string", description: "A page about it." } }, required: ["name", "url"] } } }, required: ["view"] }, annotations: readOnly, _meta: toolMeta("Finding plug-ins", "Plug-ins ready") },
      ];

  // Games that talk with the assistant (game.json chat): the assistant answers a game's question with this tool, and the
  // answer opens the game again, one move further. The game itself travels in the code: nothing is kept here.
  const talkers = games.filter((g) => g.chat);
  if (talkers.length) {
    const spec = one?.chat.answer;
    const about = (k, dflt) => spec?.[k]?.about ?? dflt;
    const parts = {
      picks: { type: "array", items: { type: "string", maxLength: 40 }, maxItems: spec?.picks?.max ?? 12, description: about("picks", "What you choose, spelled as the message lists it, best first.") },
      word: { type: "string", maxLength: 40, description: about("word", "One word, when the game asks for one.") },
      number: { type: "integer", ...(spec?.number ? { minimum: spec.number.min, maximum: spec.number.max } : {}), description: about("number", "A whole number, when the game asks for one.") },
      say: { type: "string", maxLength: 160, description: about("say", "One short line in character, shown on the board.") },
    };
    const used = Object.fromEntries(Object.entries(parts).filter(([k]) => !spec || spec[k]));
    tools.push({
      name: "answer_game",
      title: "Answer the game",
      description: `Makes your own move in ${one ? one.name : `a game you play with the person (${talkers.map((g) => g.name).join(", ")})`}, and shows the game in the chat with it. Use it once for each message from the game that ends with a code, and copy that code exactly. Never use it without such a message.${one ? ` ${one.chat.role}` : " The game's rules for you come with play_game."}`,
      inputSchema: {
        type: "object",
        properties: { ...(one ? {} : { game: { type: "string", enum: talkers.map((g) => g.id), description: "The game named in the message." } }), code: { type: "string", maxLength: 300, description: "The code at the end of the game's message, exactly as written." }, ...used },
        required: [...(one ? [] : ["game"]), "code", ...(spec ? Object.keys(spec).filter((k) => k !== "say") : [])],
        additionalProperties: false,
      },
      outputSchema: { type: "object", properties: { view, game: { type: "string" }, reply: { type: "object", properties: { code: { type: "string" }, ...Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, { type: v.type, ...(v.items ? { items: { type: "string" } } : {}) }])) } } }, required: ["view"] },
      annotations: readOnly,
      _meta: toolMeta("Making a move", "Moved"),
    });
  }
  const short = (v, n) => String(v).replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);
  /** One answer to a game: checked against the game's chat block, so a wrong one is said in words the assistant can act on. */
  function reply(g, args) {
    const no = (why) => ({ content: text(`${why} The game did not move. Try answer_game once more.`), structuredContent: { view: "play", game: g.id }, isError: true });
    if (!chatCodeOk(args.code)) return no("That code is not right: copy it exactly from the end of the game's last message.");
    const spec = g.chat.answer;
    const out = { code: short(args.code, 300) };
    if (spec.picks) {
      const picks = (Array.isArray(args.picks) ? args.picks : []).filter((x) => typeof x === "string" && x.trim()).map((x) => short(x, 40));
      if (!picks.length) return no(`picks is missing. ${spec.picks.about}`);
      out.picks = picks.slice(0, spec.picks.max);
    }
    if (spec.word) {
      if (typeof args.word !== "string" || !args.word.trim()) return no(`word is missing. ${spec.word.about}`);
      out.word = short(args.word, 40);
    }
    if (spec.number) {
      if (!Number.isInteger(args.number) || args.number < spec.number.min || args.number > spec.number.max) return no(`number must be a whole number from ${spec.number.min} to ${spec.number.max}. ${spec.number.about}`);
      out.number = args.number;
    }
    if (spec.say && typeof args.say === "string" && args.say.trim()) out.say = short(args.say, 160);
    return { content: text(`Your answer is on the board of ${g.name}, and the card shows what came of it. You cannot see the result: do not guess it. Add one short line in character at most, then wait for the person's next move.`), structuredContent: { view: "play", game: g.id, reply: out } };
  }

  const instructions = one
    ? `${one.name}: ${one.summary} Call play_game to open it in the chat (with demo: true when the person asks to watch a demo); the card has the game, its score and a Restart button. Do not describe the board or invent scores: the game runs in the card.${one.chat ? ` You play too. ${one.chat.role} When a message from the game ends with a code, answer it with answer_game.` : ""}`
    : `${siteName}: a directory of open-source games that play inside the chat. Call browse_games when the person wants a game, asks what there is, or opens without a question; play_game when they name one (with demo: true when they ask to watch a demo); get_game for how a game works; list_plugins for standalone plug-ins. The card already shows the games: do not list them again in full, add one short line at most. Never invent games, scores or features.${talkers.length ? ` In ${talkers.map((g) => g.name).join(", ")} you play too: when a message from the game ends with a code, answer it with answer_game.` : ""}`;

  function find(q) {
    const n = norm(q);
    if (!n) return null;
    return games.find((g) => g.id === String(q).trim().toLowerCase()) ?? games.find((g) => norm(g.name) === n) ?? games.find((g) => norm(g.name).includes(n) || n.includes(norm(g.name))) ?? null;
  }
  const text = (t) => [{ type: "text", text: t }];
  const line = (g) => `${g.name} (${g.id}, ${g.category}): ${g.summary}`;
  /** For a host that shows no card: where the game plays in a browser. */
  const elsewhere = (g) => (page(g) ? ` If no card appears in the chat, it plays in a browser at ${page(g)}` : "");
  const opened = (g, demo, code) => {
    const challenge = takesChallenge(g) ? challengeCode(code) : "";
    // Whether the game has a demo is read from its text (hasBot): this server never runs a game's code.
    const playing = demo === true && hasBot(g.code);
    const how = playing
      ? `${g.name} is open in the card with its demo playing: the game's own player shows how it goes. A tap on the board or a key ends the demo, and Play starts the person's own game.`
      : `${demo === true ? `${g.name} has no demo. It` : g.name} is open in the card. Press Play to start.`;
    const role = g.chat && !playing ? ` You play too. ${g.chat.role} Wait for the game's message, which ends with a code, and answer it with answer_game.` : "";
    const dare = challenge ? " It has the challenge code: the game says whose it is and what to beat." : code ? (takesChallenge(g) ? " The challenge code is not a valid one, so it opened without it. Ask for the code again, copied exactly." : ` ${g.name} does not take challenge codes.`) : "";
    return { content: text(`${how}${dare} ${g.instructions.goal}${role}${elsewhere(g)}`), structuredContent: { view: "play", game: g.id, ...(playing ? { demo: true } : {}), ...(challenge ? { challenge } : {}), details: full(g) } };
  };
  const howTo = (g) => `${g.name}. Goal: ${g.instructions.goal} Controls: ${g.instructions.controls.map((c) => `${c.keys}: ${c.does}`).join("; ")}.${g.instructions.tips?.length ? ` Tips: ${g.instructions.tips.join(" ")}` : ""}`;

  function call(name, args) {
    if (name === "answer_game" && talkers.length) {
      const g = one ?? talkers.find((x) => x.id === String(args.game ?? "").trim().toLowerCase());
      return g ? reply(g, args) : { content: text(`No game that you play is called "${short(args.game ?? "", 40)}". They are ${talkers.map((x) => x.id).join(", ")}.`), structuredContent: { view: "directory" }, isError: true };
    }
    if (one) {
      if (name === "play_game") return opened(one, args.demo, args.challenge);
      if (name === "how_to_play") return { content: text(howTo(one)), structuredContent: { view: "detail", game: one.id, details: full(one) } };
      return null;
    }
    if (name === "browse_games") {
      const q = typeof args.query === "string" ? args.query.slice(0, 60) : "";
      const cat = typeof args.category === "string" && bundle.categories.some((c) => c.id === args.category) ? args.category : "";
      // A game matches when its name, summary, tags, author or category has any of the words (as the card's own
      // search does, card-ui.js); the games with the most of them come first.
      const words = searchWords(q);
      const catName = (id) => bundle.categories.find((c) => c.id === id)?.name ?? id;
      const hits = (g) => {
        const hay = norm(`${g.name} ${g.summary} ${g.tags.join(" ")} ${g.author?.name ?? ""} ${g.category} ${catName(g.category)}`);
        return words.filter((w) => hay.includes(w)).length;
      };
      const list = games
        .filter((g) => !cat || g.category === cat)
        .map((g, i) => ({ g, i, n: hits(g) }))
        .filter((x) => !words.length || x.n > 0)
        .sort((a, b) => b.n - a.n || a.i - b.i)
        .map((x) => x.g);
      return { content: text(list.length ? `${list.length} game${list.length === 1 ? "" : "s"} in the card:\n${list.map(line).join("\n")}` : "No games match; the card shows the whole directory."), structuredContent: { view: "directory", query: q, category: cat, total: games.length, games: list.map(brief) } };
    }
    if (name === "play_game" || name === "get_game") {
      const g = find(args.game);
      if (!g) return { content: text(`There is no game called "${String(args.game ?? "").slice(0, 40)}". Games: ${games.map((x) => x.name).join(", ")}.`), structuredContent: { view: "directory" }, isError: true };
      return name === "play_game" ? opened(g, args.demo, args.challenge) : { content: text(`${howTo(g)}\n\n${g.description}${elsewhere(g)}`), structuredContent: { view: "detail", game: g.id, details: full(g) } };
    }
    if (name === "list_plugins") return { content: text(`Standalone gaming plug-ins (add an address in ChatGPT under Settings, Apps, or in Claude as a custom connector):\n${plugins.map((p) => `${p.name}: ${p.url}`).join("\n")}`), structuredContent: { view: "plugins", plugins: plugins.map((p) => ({ name: p.name, summary: p.summary ?? "", url: p.url, ...(p.page ? { page: p.page } : {}) })) } };
    return null;
  }

  const isChatGpt = (ctx) => /openai|chatgpt/i.test(String(ctx?.userAgent ?? ""));
  const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
  const err = (id, code, message, data) => ({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } });

  const capabilities = { tools: { listChanged: false }, resources: { listChanged: false } };
  const serverInfo = {
    name: one ? `games-${one.id}` : "games-directory",
    title: one ? one.name : siteName,
    version: one ? one.version : String(bundle.version ?? "1"),
    description: one ? one.summary : "Open-source games that play inside the chat: browse the directory, pick a game and play.",
    ...(opts.siteUrl ? { websiteUrl: one ? page(one) : opts.siteUrl } : {}),
    ...(Array.isArray(opts.icons) && opts.icons.length ? { icons: opts.icons } : {}),
  };

  /**
   * One request, and the HTTP status of its answer. A request that names its version in _meta, and server/discover,
   * follow MODERN: its results say that they are complete, who the server is and how long to keep them ("private",
   * because the tools differ by client, isChatGpt), and its errors have an HTTP status. ChatGPT asks discover first
   * and gives up, without trying initialize, when the answer does not list MODERN: so MODERN must stay listed there,
   * and work.
   */
  function answer(m, ctx) {
    const { id, method } = m;
    const asked = m.params?._meta?.[VERSION_KEY];
    if (asked !== undefined && !SUPPORTED.includes(asked)) return { status: 400, body: err(id, -32022, "Unsupported protocol version", { supported: SUPPORTED, requested: String(asked) }) };
    if (method !== "server/discover" && (asked !== MODERN || method === "initialize")) return { status: 200, body: one_(m, ctx) };
    const r = method === "server/discover" ? ok(id, { supportedVersions: SUPPORTED, capabilities, instructions }) : method === "ping" ? err(id, -32601, `Method not found: ${method}`) : one_(m, ctx);
    if (r.error) {
      // A card that is not found is "invalid params" in MODERN.
      if (r.error.code === -32002) r.error.code = -32602;
      return { status: r.error.code === -32601 ? 404 : 200, body: r };
    }
    const kept = KEPT.includes(method) ? { ttlMs: KEEP_MS, cacheScope: "private" } : {};
    return { status: 200, body: ok(id, { resultType: "complete", ...r.result, ...kept, _meta: { ...r.result._meta, "io.modelcontextprotocol/serverInfo": serverInfo } }) };
  }

  function one_(m, ctx) {
    const { id, method, params = {} } = m;
    switch (method) {
      case "initialize": {
        const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        return ok(id, {
          protocolVersion: WITH_INITIALIZE.includes(asked) ? asked : PROTOCOL,
          capabilities,
          serverInfo,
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
        // The card's address carries a hash of its contents, and a chat keeps the address it was given when the
        // plug-in was added. After the card changes, such a chat still asks for the old address: it gets today's card
        // under the address it asked for, never "not found", which left the card empty until the plug-in was refreshed.
        const asked = String(params.uri ?? "");
        const stale = asked.startsWith(`ui://games/${one ? one.id : "directory"}-`) && /^[a-z0-9]{1,16}(\.app)?\.html$/.test(asked.slice(`ui://games/${one ? one.id : "directory"}-`.length));
        if (stale && asked !== uri.app && asked !== uri.sky) {
          const app = asked.endsWith(".app.html");
          const read = one_({ ...m, params: { ...params, uri: app ? uri.app : uri.sky } }, ctx);
          return read.result ? ok(id, { contents: read.result.contents.map((c) => ({ ...c, uri: asked })) }) : read;
        }
        if (params.uri === uri.app) return ok(id, { contents: [{ uri: uri.app, mimeType: MCP_APP, text: html, _meta: { ui: { prefersBorder: true, csp } } }] });
        if (params.uri === uri.sky)
          return ok(id, {
            contents: [{
              uri: uri.sky, mimeType: SKYBRIDGE, text: html,
              _meta: {
                "openai/widgetPrefersBorder": true,
                // The card opens in the chat, and on a phone asks for full screen (card-ui.js phoneFull).
                "openai/ui": { availableDisplayModes: ["inline", "fullscreen"] },
                ...(site ? { "openai/widgetDomain": site } : {}),
                "openai/widgetCSP": { connect_domains: connectTo, resource_domains: loadFrom },
                "openai/widgetDescription": "A games card: the directory, a game's page or the game itself with its score, pause and restart. It already shows what the tool returned: add one short line at most.",
                ui: { prefersBorder: true, csp, ...(site ? { domain: site } : {}) },
              },
            }],
          });
        // One game's script, for a card whose host does not let it load the game's address (card-ui.js loadGame).
        const wanted = load && /^ui:\/\/games\/play\/([a-z][a-z0-9-]{1,39})\.js$/.exec(asked)?.[1];
        const g = wanted && games.find((x) => x.id === wanted);
        if (g) return ok(id, { contents: [{ uri: asked, mimeType: "text/javascript", text: gameJs(g) }] });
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
      const out = msgs.filter((m) => m && m.id !== undefined).map((m) => (m.jsonrpc !== "2.0" || typeof m.method !== "string" ? { status: 200, body: err(m.id ?? null, -32600, "Invalid request") } : answer(m, ctx)));
      return Array.isArray(body) ? { status: 200, body: out.map((r) => r.body) } : out[0];
    },
  };
}
