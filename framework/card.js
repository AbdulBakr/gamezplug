// Builds the games card: one self-contained HTML page with the runtime, the kit, the card's own script and style, the
// themes, the catalog as data and each game's code in its own strict function. ChatGPT and MCP Apps hosts (Claude)
// read it as the plug-in's resource; the website plays games in it inside a sandboxed frame. Pure: no imports, no
// files, no network, so Node scripts, the MCP server and the website all build the same page from a bundle
// (catalog.js `bundle`).

const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const ID = /^[a-z][a-z0-9-]{1,39}$/;

/**
 * The games that run as a page of their own (framework/README.md, "Page games"): code with the browser's full reach
 * inside the card's sealed frame, instead of a pure game.js. Each is named here by its id with the SHA-256 of the
 * data.txt that was reviewed, so neither a contribution nor a change to a game folder alone can bring page code in.
 */
export const PAGE_GAMES = {
  "campus-gp": "46aa97280e9d6dfccebe46d38eaf53c113079b20af4f8f5151753c3c33bfdda7",
  "canyon-glide-2": "800cb608db7b200dfcd5db03b8a38f7d34ff30843155235de1ffd16eb5bbb7ef",
  "coral": "0a2728b48dda186aca98bb6d5468f9d3a065d2a2f2d6f4f8bb6da174e5239adc",
  "cubix-board": "6b5757c094e662a7280c33144c998ee702bef33ebd4ac20796c5d9245b49b5c0",
  "doha-summit-run": "fcd9b5d80a8615db942ac509ebfcc25f28423007a6e18fd9062bf64136899e59",
  "lanyard-rush-2": "38df8b9dbbd619c5b6fad544b0d6c3a35cf3c568ce6d4ab70ed7e5d72d6e3a32",
  "queen-city-run": "f172164e8457b9d8dae7bb771e35b1573e6fd1b5a6d5f42996e2f2e42770d690",
  "urban-living-run": "7b78a9b3b3dcad2bcadcfe7177b3fbd38a0747da3313875850f3b0307d0c9700",
};

/**
 * A challenge code (framework/README.md, "Challenges"): what one player gives another, such as a lap to race. It comes
 * from outside, so it is short, of plain characters, and only ever handed to the game as text. Returns it, or "".
 */
export const challengeCode = (v) => (typeof v === "string" && /^[A-Za-z0-9._~-]{4,600}$/.test(v.trim()) ? v.trim() : "");
/** Whether a game takes one: a page game that says so in game.json. */
export const takesChallenge = (g) => g.challenge === true && Object.hasOwn(PAGE_GAMES, g.id);

const HEX = /^#[0-9a-fA-F]{6}$/;
const FONT = /^[A-Za-z0-9 ,"'-]{2,120}$/;
const pick = (list, v, d) => (list.includes(v) ? v : d);

/**
 * The CSS of every theme: its colours, dark and light, under [data-theme="<id>"] (the site theme is also the page's
 * default), then its look (styleCss). Every value was checked by check.js themeProblems and is checked again here
 * against the same closed lists, so nothing but colours, font names and the framework's own CSS reaches the page.
 */
export function themeCss(themes, siteTheme = "nightfall") {
  const vars = (t) => Object.entries(t).filter(([k, v]) => /^[a-z0-9]+$/.test(k) && HEX.test(v)).map(([k, v]) => `--${k}:${v}`).join(";");
  const out = [];
  for (const t of themes) {
    if (!/^[a-z][a-z0-9-]{1,31}$/.test(t.id)) continue;
    const font = t.font && FONT.test(t.font) ? `;--game-font:${t.font}` : "";
    const sel = t.id === siteTheme ? `:root,[data-theme="${t.id}"]` : `[data-theme="${t.id}"]`;
    out.push(`${sel}{${vars(t.dark)}${font}}`);
    out.push(`${sel.split(",").map((s) => (s === ":root" ? ':root[data-mode="light"]' : `[data-mode="light"] ${s}`)).join(",")}{${vars(t.light)}}`);
    out.push(styleCss(t));
  }
  return out.filter(Boolean).join("\n");
}

/** A header or footer band's CSS background (the same patterns as BizPlug's card themes). */
export function bandBackground(b) {
  const c = (b?.colors ?? []).filter((x) => HEX.test(x)).slice(0, 5);
  const n = c.length;
  if (!n) return "transparent";
  const stops = (deg) => `linear-gradient(${deg},${c.map((x, i) => `${x} ${((100 * i) / n).toFixed(2)}% ${((100 * (i + 1)) / n).toFixed(2)}%`).join(",")})`;
  if (b.pattern === "lines") return stops("180deg");
  if (b.pattern === "serrated" && n >= 2) return `conic-gradient(from -45deg at 50% 100%,${c[0]} 90deg,transparent 0) 0 100%/12px 55% repeat-x,linear-gradient(${c[0]},${c[0]}) 0 0/100% 46% no-repeat,${c[1]}`;
  if (b.pattern === "slant") return `repeating-linear-gradient(115deg,${c.map((x, i) => `${x} ${i * 10}px ${(i + 1) * 10}px`).join(",")})`;
  if (b.pattern === "dots") return c.map((x, i) => `radial-gradient(circle at 7px 50%,${x} 0 3px,transparent 3.6px) ${i * 14}px 0/${n * 14}px 100% repeat-x`).join(",");
  return stops("90deg");
}

/** A theme's look beyond its colours: fonts, borders, buttons, header, footer and motion (check.js THEME_STYLE). */
export function styleCss(t) {
  const s = `[data-theme="${t.id}"]`;
  const at = (...parts) => parts.map((p) => `${s}${p}`).join(",");
  const r = [];
  if (t.fonts?.display && FONT.test(t.fonts.display)) {
    r.push(`${s}{--game-display:${t.fonts.display}}`);
    r.push(`${at(" .playtitle b", " h1", " .g-stat b", " .g-final", " .g-btn", " .btn", " .th-footer")}{font-family:var(--game-display)}`);
  }
  const bd = t.borders;
  if (bd) {
    const w = Number.isInteger(bd.width) && bd.width >= 0 && bd.width <= 4 ? bd.width : 1;
    const style = pick(["solid", "dashed", "double", "glow"], bd.style, "solid");
    const rad = { square: 0, soft: 6, round: 14 }[pick(["square", "soft", "round"], bd.corners, "soft")];
    r.push(`${at(" .g-stage", " .g-key", " .g-icon", " .page-art", " .th-header", " .th-footer")}{border-radius:${rad}px}`);
    r.push(`${at(" .g-stage", " .g-key", " .g-icon")}{border:${style === "double" ? Math.max(3, w) : w}px ${style === "glow" ? "solid" : style} var(--line)}`);
    if (style === "glow") r.push(`${at(" .g-stage")}{border-color:var(--a1);box-shadow:0 0 0 1px color-mix(in srgb,var(--a1) 40%,transparent),0 0 18px -4px var(--a1)}`);
  }
  const b = t.buttons;
  if (b) {
    const shape = pick(["square", "rounded", "pill", "slant"], b.shape, "rounded");
    const fill = pick(["solid", "outline", "gradient", "glow"], b.fill, "solid");
    const btn = at(" .g-primary", " .btn.primary");
    const mode = (m) => {
      const c = b[m];
      if (!c || !HEX.test(c.bg) || !HEX.test(c.fg)) return "";
      return `--btn-bg:${c.bg};--btn-fg:${c.fg};--btn-line:${HEX.test(c.border ?? "") ? c.border : c.bg}`;
    };
    if (mode("dark")) r.push(`${s}{${mode("dark")}}`);
    if (mode("light")) r.push(`[data-mode="light"] ${s}{${mode("light")}}`);
    const bg = fill === "outline" ? "transparent" : fill === "gradient" ? "linear-gradient(135deg,var(--btn-bg,var(--a1)),var(--a2))" : "var(--btn-bg,var(--a1))";
    const fg = fill === "outline" ? "var(--btn-bg,var(--a1))" : "var(--btn-fg,var(--ink))";
    const radius = { square: "0", rounded: "8px", pill: "999px", slant: "4px" }[shape];
    r.push(`${btn}{background:${bg};color:${fg};border:${fill === "outline" ? 2 : 1}px solid var(--btn-line,var(--a1));border-radius:${radius}${b.case === "upper" ? ";text-transform:uppercase;letter-spacing:.06em" : ""}${fill === "glow" ? ";box-shadow:0 0 16px -2px var(--btn-bg,var(--a1))" : ""}}`);
    if (shape === "slant") r.push(`${btn}{clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);padding-inline:24px}`);
    r.push(`${at(" .g-key-a")}{background:${bg};color:${fg};border-color:var(--btn-line,var(--a1));border-radius:${radius}}`);
  }
  for (const part of ["header", "footer"]) {
    const h = t[part];
    if (!h) continue;
    const [lo, hi, d] = part === "header" ? [32, 160, 72] : [8, 64, 24];
    const height = Number.isInteger(h.height) && h.height >= lo && h.height <= hi ? h.height : d;
    const band = h.band ? bandBackground(h.band) : "transparent";
    r.push(`${at(` .th-${part}`)}{display:flex;align-items:center;justify-content:center;min-height:${height}px;background:${band};overflow:hidden}`);
    if (h.motion === "shimmer" && h.band) r.push(`${at(` .th-${part}`)}{background-size:200% 100%;animation:gp-shimmer 8s linear infinite}`);
    if (h.motion === "float") r.push(`${at(` .th-${part} img`)}{animation:gp-float 4s ease-in-out infinite}`);
  }
  const m = t.motion;
  if (m) {
    const intro = { fade: "gp-fade .4s ease-out both", rise: "gp-rise .45s cubic-bezier(.2,.8,.2,1) both", pop: "gp-pop-in .35s cubic-bezier(.2,.8,.2,1.4) both" }[m.intro];
    if (intro) r.push(`${s}.playwrap,${s} > .page,${s} > .th-header{animation:${intro}}`);
    const press = { pulse: "gp-pulse 1.8s ease-in-out infinite", glow: "gp-glow 2.2s ease-in-out infinite" }[m.buttons];
    if (press) r.push(`${at(" .g-over .g-primary", " .btn.primary")}{animation:${press}}`);
    if (m.buttons === "bounce") r.push(`${at(" .g-primary:active", " .btn.primary:active", " .g-key.on")}{animation:gp-bounce .25s ease-out}`);
    if (m.score === "pop") r.push(`${at(" .g-stat:not(.g-lives) b")}{display:inline-block;animation:gp-pop .3s ease-out}`);
  }
  return r.join("\n");
}

/** The pictures and footer text of the themes the card's games use, for card-ui.js: { <id>: { header, footer } }. */
export function themeParts(themes, games) {
  const used = new Set(games.map((g) => g.theme));
  const src = (x) => (typeof x === "string" && /^data:image\/(svg\+xml|png);base64,[A-Za-z0-9+/=]+$/.test(x) ? x : null);
  const out = {};
  for (const t of themes) {
    if (!used.has(t.id) || (!t.header && !t.footer)) continue;
    out[t.id] = {
      header: t.header ? { src: src(t.header.src) } : null,
      footer: t.footer ? { src: src(t.footer.src), text: typeof t.footer.text === "string" ? t.footer.text.slice(0, 60) : "" } : null,
    };
  }
  return out;
}

/**
 * The CSS of the layouts the card's games use (every layout passed layoutProblems in check.js: its selectors start
 * with .lay-<id>, it loads nothing and holds no "<").
 */
export function layoutCss(layouts = [], games = null) {
  const used = games ? new Set(games.map((g) => g.layout)) : null;
  return layouts
    .filter((l) => typeof l.css === "string" && /^[a-z][a-z0-9-]{1,31}$/.test(l.id) && (!used || used.has(l.id)))
    .map((l) => ({ id: l.id, css: l.css.replace(/\/\*[\s\S]*?\*\//g, "").trim() }))
    .filter((l) => l.css && !/<|\/\*/.test(l.css))
    .map((l) => `/* layout: ${l.id} */\n${l.css}`)
    .join("\n");
}

/** The render functions of the layouts the card's games use, each in its own strict function, like games. */
export function layoutJs(layouts = [], games = null) {
  const used = games ? new Set(games.map((g) => g.layout)) : null;
  return layouts
    .filter((l) => l.js && /^[a-z][a-z0-9-]{1,31}$/.test(l.id) && (!used || used.has(l.id)) && !/<\/script/i.test(l.js))
    .map((l) => `LAYOUTS[${json(l.id)}] = (function () {\n"use strict";\n${l.js}\nreturn render;\n})();`)
    .join("\n");
}


/**
 * Whether game.js returns a `bot` (a player written in code, which "Watch a demo" shows), read from its text: the
 * code is not run, so a server may ask. It looks at the keys of the object that `function game` returns last, with
 * strings, comments and regular expressions set aside. A game that builds that object elsewhere reads as "no bot":
 * the card then shows no button for it, and the board's own start screen still offers the demo. The player asks the
 * running game before it starts one.
 */
export function hasBot(code) {
  const src = String(code ?? "");
  let text = "";
  for (let i = 0; i < src.length; ) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
    } else if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c && src[i] !== "\n") i += src[i] === "\\" ? 2 : 1;
      i++;
      text += '""';
    } else if (c === "`") {
      // A template string, with what it holds in ${...}.
      let open = 0;
      i++;
      while (i < src.length && (open > 0 || src[i] !== "`")) {
        if (src[i] === "\\") i++;
        else if (open === 0 && src[i] === "$" && src[i + 1] === "{") {
          open = 1;
          i++;
        } else if (open > 0 && src[i] === "{") open++;
        else if (open > 0 && src[i] === "}") open--;
        i++;
      }
      i++;
      text += '""';
    } else if (c === "/" && (/(^|[(,=:[!&|?{};+\-*%<>~^])\s*$/.test(text) || /\b(return|typeof|case|void|delete|do|else|in|of)\s*$/.test(text))) {
      // A regular expression (a slash where a value begins), to its closing slash; a class [...] may hold one.
      let cls = false;
      i++;
      while (i < src.length && src[i] !== "\n" && (cls || src[i] !== "/")) {
        if (src[i] === "\\") i++;
        else if (src[i] === "[") cls = true;
        else if (src[i] === "]") cls = false;
        i++;
      }
      i++;
      text += "0";
    } else {
      text += c;
      i++;
    }
  }
  const at = text.search(/\bfunction\s+game\s*\(/);
  const body = at < 0 ? -1 : text.indexOf("{", text.indexOf(")", at));
  if (body < 0) return false;
  // The last `return {` directly inside the body of game, and where that body ends.
  let depth = 0;
  let last = -1;
  let end = text.length;
  for (let i = body; i < text.length; i++) {
    const c = text[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") {
      if (--depth === 0) {
        end = i;
        break;
      }
    } else if (depth === 1 && c === "r" && !/[\w$.]/.test(text[i - 1] ?? "")) {
      const m = /^return\s*\{/.exec(text.slice(i, i + 80));
      if (m) last = i + m[0].length - 1;
    }
  }
  if (last < 0) return false;
  // That object's own entries, without what is nested in them: `bot: f`, `bot,` and `bot(s) {...}` all count.
  let entries = "";
  depth = 0;
  for (let i = last; i < end; i++) {
    const c = text[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") {
      if (--depth === 0) break;
    } else if (depth === 1) entries += c;
  }
  return entries.split(",").some((e) => /^\s*bot\s*(:|$)/.test(e));
}

/** A short stable hash (FNV-1a), for an address that changes with what it holds. */
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const PICTURE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;

/**
 * One game as the script the card runs: its code in its own strict function, then its data.txt and pictures as data
 * beside it (a picture is a data: address the checker built). It is written into the card, or served on its own at the
 * address a directory card loads it from when the player opens the game (opts.gamesUrl in cardHtml).
 */
export function gameJs(g) {
  if (!ID.test(g.id)) return "";
  const pics = Object.fromEntries(Object.entries(g.images ?? {}).filter(([n, v]) => /^[a-z0-9-]{1,32}$/.test(n) && PICTURE.test(v)));
  return (
    `GAMES[${json(g.id)}] = (function () {\n"use strict";\n${g.code}\nreturn game;\n})();\n` +
    (typeof g.data === "string" && g.data ? `GAME_DATA[${json(g.id)}] = ${json(g.data)};\n` : "") +
    (Object.keys(pics).length ? `GAME_IMAGES[${json(g.id)}] = ${json(pics)};\n` : "")
  );
}
/**
 * Where the rooms of a live game are (framework/README.md, "Live rooms"), from a server's option `rooms`: a wss://
 * address with no path or query (ws:// only on this computer). Null without, and no game is then offered rooms.
 */
export function roomsTarget(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const here = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (!(u.protocol === "wss:" || (u.protocol === "ws:" && here)) || u.pathname !== "/" || u.search || u.hash || u.username || u.password) return null;
  return u.origin;
}
/** A room's code as a player types it, or "". Five letters, no vowels (rooms/src/room.js). */
export const roomCode = (v) => (typeof v === "string" && /^[BCDFGHJKLMNPQRSTVWXZ]{5}$/.test(v.trim().toUpperCase()) ? v.trim().toUpperCase() : "");
/** Whether a game may open rooms: only a page game that says so in game.json. */
export const takesRooms = (g) => g.rooms === true && Object.hasOwn(PAGE_GAMES, g.id);

/** What a game's address carries as ?v=, so that a changed game is a new address and the old one can be kept for good. */
export const gameVersion = (g) => hash(gameJs(g));

/**
 * Where a card loads its games from, from the server's option `gamesUrl`: an http(s) address with no query, under which
 * <id>.js answers with gameJs. Null without, and the card then carries every game itself.
 */
export function gamesTarget(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || u.search || u.hash || u.username || u.password) return null;
  return u.href.replace(/\/+$/, "");
}

/** The catalog as the card reads it: no code, covers as data: addresses. */
export function cardData(bundle, opts = {}) {
  const load = gamesTarget(opts.gamesUrl);
  const rooms = roomsTarget(opts.rooms);
  const games = (opts.games ?? bundle.games).map((g) => ({
    id: g.id, name: g.name, summary: g.summary, description: g.description, category: g.category, tags: g.tags,
    author: { name: g.author.name }, version: g.version, instructions: g.instructions, theme: g.theme, layout: g.layout,
    minutes: g.minutes, cover: g.cover, alt: g.art?.alt ?? `${g.name} cover art`,
    // The version of the game to load, when the card does not carry it.
    ...(load ? { v: gameVersion(g) } : {}),
    // A game with a bot gets "Watch a demo" beside Play.
    ...(hasBot(g.code) ? { demo: true } : {}),
    // A game that talks with the assistant: the questions it may ask (game.json chat).
    ...(g.chat ? { chat: { asks: g.chat.asks } } : {}),
    // A page game (PAGE_GAMES): the card runs the page in its data.txt, and game.js only where it cannot.
    ...(Object.hasOwn(PAGE_GAMES, g.id) && /^gamezplug-page 1 /.test(g.data ?? "") ? { page: true, ...(g.challenge === true ? { challenge: true } : {}), ...(rooms && takesRooms(g) ? { rooms: true } : {}) } : {}),
  }));
  const ids = new Set(games.map((g) => g.id));
  return {
    host: opts.host ?? "chat",
    mode: opts.mode ?? "dark",
    single: Boolean(opts.single),
    site: { name: opts.siteName ?? "Games", url: opts.siteUrl ?? "" },
    games,
    categories: bundle.categories.map((c) => ({ ...c, count: games.filter((g) => g.category === c.id).length })),
    featured: bundle.featured.filter((id) => ids.has(id)),
    recent: bundle.recent.filter((id) => ids.has(id)),
    plugins: opts.single ? [] : (opts.plugins ?? []),
    themes: themeParts(bundle.themes ?? [], games),
    start: opts.start ?? null,
    load,
    rooms: games.some((g) => g.rooms) ? rooms : null,
    roomLink: typeof opts.roomLink === "string" && /^https?:\/\/[^\s"<>]+$/.test(opts.roomLink) ? opts.roomLink : "",
    crash: crashTarget(opts.crash, bundle.commit),
  };
}

/**
 * Where the card reports its own errors (card-ui.js, "Errors the card reports"), from the server's option `crash`:
 * { url, test }. Only an http(s) address with no query, and the catalog commit the card was built from. Null without.
 */
export function crashTarget(crash, commit) {
  if (!crash || typeof crash.url !== "string") return null;
  let u;
  try {
    u = new URL(crash.url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || u.search || u.hash || u.username || u.password) return null;
  const build = typeof commit === "string" && /^[0-9a-f]{7,40}$/.test(commit) ? commit.slice(0, 12) : "local";
  return { url: u.href.replace(/\/+$/, ""), test: Boolean(crash.test), build };
}

/**
 * The card's HTML. Options: games (a subset of the bundle's, for a standalone plug-in), single (one game, no
 * directory), host ("chat" or "web"), mode (the web's light or dark), start ({ view, game }), siteName, siteUrl, plugins,
 * crash ({ url, test }: where the card reports its own errors; see crashTarget).
 * gamesUrl (see gamesTarget): the card then holds no game, and loads each one from there when the player opens it.
 * rooms (see roomsTarget): the room server of the games that race live, the one address the card may then connect to;
 * roomLink: the page that opens this game, to which a room's code is added (?room=<code>) for an invitation.
 * brand and brandImages ({ name: data: address }): whose game it is, handed to the player as ctx.brand (framework/README.md).
 */
export function cardHtml(bundle, opts = {}) {
  const data = cardData(bundle, opts);
  const games = (opts.games ?? bundle.games).filter((g) => ID.test(g.id));
  // The games themselves, unless the card loads each one when it is opened.
  const code = data.load ? "" : games.map(gameJs).join("");
  // Whose game it is: plain data beside the code, and the host's pictures as data: addresses like the game's own.
  const brandJs = opts.brand && typeof opts.brand === "object" ? `var GAME_BRAND = ${json(opts.brand)};\n` : "";
  const brandPics = Object.fromEntries(Object.entries(opts.brandImages ?? {}).filter(([n, v]) => /^[a-z0-9-]{1,32}$/.test(n) && PICTURE.test(v)));
  const f = bundle.framework;
  const csp = opts.host === "web" ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src ${data.rooms ?? "'none'"}; frame-src 'none'; form-action 'none'; base-uri 'none'">` : "";
  return `<!doctype html>
<html lang="en" data-mode="${data.mode === "light" ? "light" : "dark"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${csp}
<title>${esc(data.site.name)}</title>
<style>
${themeCss(bundle.themes, opts.siteTheme)}
${f.runtimeCss}
${layoutCss(bundle.layouts, games)}
${f.cardCss}
</style>
</head>
<body>
<div id="app" aria-live="polite"></div>
<script>
${f.kitJs}
${f.runtimeJs}
</script>
<script>
var CARD = ${json(data)};
var GAMES = {};
var GAME_DATA = {};
var GAME_IMAGES = {};
${brandJs}var GAME_BRAND_IMAGES = ${json(brandPics)};
var LAYOUTS = {};
${code}
${layoutJs(bundle.layouts, games)}
</script>
<script>
${f.cardJs}
</script>
</body>
</html>`;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
