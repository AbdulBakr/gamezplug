// Builds the games card: one self-contained HTML page with the runtime, the kit, the card's own script and style, the
// themes, the catalog as data and each game's code in its own strict function. ChatGPT and MCP Apps hosts (Claude)
// read it as the plug-in's resource; the website plays games in it inside a sandboxed frame. Pure: no imports, no
// files, no network, so Node scripts, the MCP server and the website all build the same page from a bundle
// (catalog.js `bundle`).

const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const ID = /^[a-z][a-z0-9-]{1,39}$/;

/** The CSS custom properties of every theme, dark and light, under [data-theme="<id>"]. The site theme is the default. */
export function themeCss(themes, siteTheme = "nightfall") {
  const vars = (t) => Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(";");
  const out = [];
  for (const t of themes) {
    const font = t.font ? `;--game-font:${t.font}` : "";
    const sel = t.id === siteTheme ? `:root,[data-theme="${t.id}"]` : `[data-theme="${t.id}"]`;
    out.push(`${sel}{${vars(t.dark)}${font}}`);
    out.push(`${sel.split(",").map((s) => (s === ":root" ? ':root[data-mode="light"]' : `[data-mode="light"] ${s}`)).join(",")}{${vars(t.light)}}`);
  }
  return out.join("\n");
}

/**
 * The CSS of the contributed layouts the card's games use (built-in layouts are in runtime.css). Each passed
 * layoutProblems in check.js: every selector starts with [data-layout="<id>"], and it holds no url(), no code and no
 * "<", so it can only rearrange the player of the games that pick it.
 */
export function layoutCss(layouts = [], games = null) {
  const used = games ? new Set(games.map((g) => g.layout)) : null;
  return layouts
    .filter((l) => l.css && ID.test(l.id) && (!used || used.has(l.id)) && !/</.test(l.css))
    .map((l) => `/* layout: ${l.id} */\n${l.css}`)
    .join("\n");
}

/** The catalog as the card reads it: no code, covers as data: addresses. */
export function cardData(bundle, opts = {}) {
  const games = (opts.games ?? bundle.games).map((g) => ({
    id: g.id, name: g.name, summary: g.summary, description: g.description, category: g.category, tags: g.tags,
    author: { name: g.author.name }, version: g.version, instructions: g.instructions, theme: g.theme, layout: g.layout,
    minutes: g.minutes, cover: g.cover, alt: g.art?.alt ?? `${g.name} cover art`,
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
    start: opts.start ?? null,
  };
}

/**
 * The card's HTML. Options: games (a subset of the bundle's, for a standalone plug-in), single (one game, no
 * directory), host ("chat" or "web"), mode (the web's light or dark), start ({ view, game }), siteName, siteUrl, plugins.
 */
export function cardHtml(bundle, opts = {}) {
  const data = cardData(bundle, opts);
  const games = (opts.games ?? bundle.games).filter((g) => ID.test(g.id));
  const code = games.map((g) => `GAMES[${json(g.id)}] = (function () {\n"use strict";\n${g.code}\nreturn game;\n})();`).join("\n");
  const f = bundle.framework;
  const csp = opts.host === "web" ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">` : "";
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
${code}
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
