// Builds the games card: one self-contained HTML page with the runtime, the kit, the card's own script and style, the
// themes, the catalog as data and each game's code in its own strict function. ChatGPT and MCP Apps hosts (Claude)
// read it as the plug-in's resource; the website plays games in it inside a sandboxed frame. Pure: no imports, no
// files, no network, so Node scripts, the MCP server and the website all build the same page from a bundle
// (catalog.js `bundle`).

const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const ID = /^[a-z][a-z0-9-]{1,39}$/;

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
    if (m.score === "pop") r.push(`${at(" .g-stat b")}{display:inline-block;animation:gp-pop .3s ease-out}`);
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
    themes: themeParts(bundle.themes ?? [], games),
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
