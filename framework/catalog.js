// Reads this repository into a bundle: the framework's files, the themes, every game that passes its checks, the
// featured list, the dates each game was added and last changed (from git), and the standalone plug-ins. The bundle
// is everything the card, the MCP server and the website need, as one JSON value. `npm run catalog` writes the public
// part to catalog.json; the platform's sync reads the whole bundle from a checkout of `main`. Node only.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CATEGORIES, SECRET, checkCommunityTheme, gameProblems, layoutProblems, themeLook, themeProblems } from "./check.js";
import { svgDataUri } from "./svg.js";

const GAME_FILES = new Set(["game.json", "game.js", "cover.svg", "README.md"]);
const ID = /^[a-z][a-z0-9-]{1,39}$/;

const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : null);
const parse = (text, what) => {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${what} is not valid JSON: ${e.message}`);
  }
};

function gitDates(root, path) {
  try {
    const log = execFileSync("git", ["log", "--follow", "--format=%cs", "--", path], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n").filter(Boolean);
    if (log.length) return { added: log[log.length - 1], updated: log[0] };
  } catch {
    /* not a git checkout */
  }
  return null;
}
function commitOf(root) {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

export function readFramework(root) {
  const f = (name) => readFileSync(join(root, "framework", name), "utf8");
  return { kitJs: f("kit.js"), runtimeJs: f("runtime.js"), runtimeCss: f("runtime.css"), cardJs: f("card-ui.js"), cardCss: f("card-ui.css") };
}

/** The built-in themes, framework/themes/<id>.json. A problem here is the framework's: it stops the build. */
export function readBuiltInThemes(root) {
  const dir = join(root, "framework", "themes");
  return readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((n) => {
      const t = parse(readFileSync(join(dir, n), "utf8"), `framework/themes/${n}`);
      const bad = themeProblems(t, n);
      if (bad.length) throw new Error(`framework/themes/${n}: ${bad.join(" ")}`);
      return { ...themeLook(t, {}), builtIn: true };
    });
}

/**
 * The contributed themes in community/themes/: a file, <id>.json, or a folder, <id>/theme.json with its header and
 * footer pictures next to it (folders starting with _ are templates). One that fails its checks is left out and named
 * in `problems`, so it never stops the others.
 */
export function readCommunityThemes(root, builtIn) {
  const dir = join(root, "community", "themes");
  const themes = [];
  const problems = [];
  if (!existsSync(dir)) return { themes, problems };
  const builtInIds = builtIn.map((b) => b.id);
  for (const n of readdirSync(dir).sort()) {
    if (n.startsWith("_") || n === "README.md") continue;
    const folder = statSync(join(dir, n)).isDirectory();
    if (!folder && !n.endsWith(".json")) continue;
    const id = folder ? n : n.slice(0, -5);
    const what = folder ? `community/themes/${id}` : `community/themes/${n}`;
    try {
      const text = read(folder ? join(dir, id, "theme.json") : join(dir, n));
      if (text === null) throw new Error(`${what}: theme.json is missing.`);
      const files = folder ? Object.fromEntries(readdirSync(join(dir, id)).map((f) => [f, join(dir, id, f)])) : {};
      const r = checkCommunityTheme(parse(text, what), id, files, (f) => (f.endsWith(".png") ? readFileSync(files[f]) : readFileSync(files[f], "utf8")), builtInIds, folder);
      if (r.problems.length) problems.push(...r.problems.map((b) => `${what}: ${b}`));
      else themes.push(r.theme);
    } catch (e) {
      problems.push(String(e.message));
    }
  }
  return { themes, problems };
}

/** Every theme: built-in first, then the contributed ones. Throws only when a built-in theme is broken. */
export function readThemes(root) {
  return readThemesWithProblems(root).themes;
}
export function readThemesWithProblems(root) {
  const builtIn = readBuiltInThemes(root);
  const c = readCommunityThemes(root, builtIn);
  return { themes: [...builtIn, ...c.themes], problems: c.problems };
}

/** The built-in layouts, as the bundle lists them: their look is in runtime.css. */
export const BUILT_IN_LAYOUTS = [ // the same ids as check.js LAYOUTS
  { id: "stacked", name: "Stacked", description: "The HUD above the board and the touch pad below it. The default.", builtIn: true },
  { id: "side", name: "Side", description: "The HUD and the touch pad beside the board on wide screens.", builtIn: true },
  { id: "compact", name: "Compact", description: "A smaller HUD with its labels hidden, for small boards.", builtIn: true },
  { id: "arena", name: "Arena", description: "The board first and as large as it fits, with a broadcast-style scoreboard under it. For action and high-score games.", builtIn: true },
  { id: "handheld", name: "Handheld", description: "The board in a screen bezel over a controller: round direction keys and a big action button. For retro and arcade games.", builtIn: true },
];

/** The contributed layouts, community/layouts/<id>/ (layout.json and layout.css). Folders starting with _ are templates. */
export function readLayouts(root) {
  const dir = join(root, "community", "layouts");
  const layouts = [...BUILT_IN_LAYOUTS];
  const problems = [];
  if (!existsSync(dir)) return { layouts, problems };
  for (const id of readdirSync(dir).filter((n) => !n.startsWith("_") && statSync(join(dir, n)).isDirectory()).sort()) {
    const what = `community/layouts/${id}`;
    const extra = readdirSync(join(dir, id)).filter((n) => !["layout.json", "layout.css", "README.md"].includes(n));
    const bad = [...layoutProblems(id, read(join(dir, id, "layout.json")), read(join(dir, id, "layout.css"))), ...extra.map((f) => `${f} is not part of a layout folder (layout.json, layout.css, README.md).`)];
    if (bad.length) {
      problems.push(...bad.map((b) => `${what}: ${b}`));
      continue;
    }
    layouts.push(communityLayout(JSON.parse(read(join(dir, id, "layout.json"))), read(join(dir, id, "layout.css"))));
  }
  return { layouts, problems };
}

/** A contributed layout as the bundle holds it. */
export const communityLayout = (m, css) => ({
  id: m.id, name: m.name, description: m.description,
  author: { name: m.author.name, ...(m.author.github ? { github: m.author.github } : {}), ...(m.author.url ? { url: m.author.url } : {}) },
  version: m.version, builtIn: false, css: css.trim(),
});

/** One game folder, read: { folder, meta, code, cover, extra }. */
export function readGame(root, id) {
  const dir = join(root, "games", id);
  const text = read(join(dir, "game.json"));
  let meta = null;
  try {
    meta = text === null ? null : JSON.parse(text);
  } catch {
    meta = null;
  }
  const extra = readdirSync(dir).filter((n) => !GAME_FILES.has(n));
  return { folder: id, meta, code: read(join(dir, "game.js")) ?? "", cover: read(join(dir, "cover.svg")), extra };
}

export function readPlugins(root) {
  const dir = join(root, "plugins");
  if (!existsSync(dir)) return { plugins: [], problems: [] };
  const plugins = [];
  const problems = [];
  for (const n of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const what = `plugins/${n}`;
    try {
      const p = parse(readFileSync(join(dir, n), "utf8"), what);
      const bad = pluginProblems(p, n);
      if (bad.length) problems.push(...bad.map((b) => `${what}: ${b}`));
      else plugins.push({ id: p.id, name: p.name, summary: p.summary, url: p.url, page: p.page ?? p.repository ?? "", author: p.author, repository: p.repository ?? "", games: p.games ?? [] });
    } catch (e) {
      problems.push(String(e.message));
    }
  }
  return { plugins, problems };
}

/** The problems with a standalone plug-in's listing, plugins/<id>.json. */
export function pluginProblems(p, file) {
  const out = [];
  if (!p || typeof p !== "object") return ["not a JSON object."];
  const allowed = ["$schema", "id", "name", "summary", "url", "author", "repository", "page", "games", "license"];
  for (const k of Object.keys(p)) if (!allowed.includes(k)) out.push(`"${k}" is not a field.`);
  if (!ID.test(p.id ?? "") || (file && `${p.id}.json` !== file)) out.push("id must be the file's name: lowercase letters, digits and hyphens.");
  if (typeof p.name !== "string" || p.name.length < 2 || p.name.length > 40) out.push("name: 2 to 40 characters.");
  if (typeof p.summary !== "string" || p.summary.length < 10 || p.summary.length > 160) out.push("summary: 10 to 160 characters.");
  if (typeof p.url !== "string" || !/^https:\/\/[a-z0-9.-]+(:\d+)?\/\S*$/i.test(p.url) || /[?#]/.test(p.url)) out.push("url: the plug-in's MCP address, https, with no query.");
  if (!p.author || typeof p.author.name !== "string") out.push("author.name is required.");
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(p.repository ?? "")) out.push("repository: a https://github.com/<owner>/<repo> address (listed plug-ins are open source).");
  if (p.page !== undefined && !/^https:\/\/\S+$/.test(p.page)) out.push("page: an https address.");
  if (SECRET.test(JSON.stringify(p))) out.push("looks like it holds a secret.");
  return out;
}

/**
 * The whole bundle. Games that fail their checks are left out and named in `problems`, so one bad game never stops
 * the others. `today` is used for a game with no git history (a new file that is not committed yet).
 */
export function bundle(root, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const framework = readFramework(root);
  const th = readThemesWithProblems(root);
  const themes = th.themes;
  const themeIds = themes.map((t) => t.id);
  const ly = readLayouts(root);
  const layouts = ly.layouts;
  const layoutIds = layouts.map((l) => l.id);
  const problems = [...th.problems, ...ly.problems];
  const games = [];
  const dir = join(root, "games");
  const ids = existsSync(dir) ? readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory()).sort() : [];
  for (const id of ids) {
    const g = readGame(root, id);
    const bad = gameProblems(g, framework.kitJs, themeIds, layoutIds);
    if (bad.length) {
      problems.push(...bad.map((b) => `games/${id}: ${b}`));
      continue;
    }
    const dates = gitDates(root, `games/${id}/game.json`) ?? { added: today, updated: today };
    const m = g.meta;
    games.push({
      id: m.id, name: m.name, summary: m.summary, description: m.description, category: m.category, tags: m.tags,
      author: m.author, version: m.version, license: m.license, instructions: m.instructions,
      theme: m.theme ?? "nightfall", layout: m.layout ?? "stacked", players: 1, minutes: m.minutes ?? null,
      art: { alt: m.art?.alt ?? `${m.name} cover art` }, prompts: m.prompts ?? [], origin: m.origin ?? "",
      added: dates.added, updated: dates.updated, cover: svgDataUri(g.cover), code: g.code,
    });
  }
  const featuredFile = read(join(root, "catalog", "featured.json"));
  const featured = (featuredFile ? parse(featuredFile, "catalog/featured.json").games ?? [] : []).filter((id) => games.some((g) => g.id === id));
  const recent = [...games].sort((a, b) => (b.added + b.id).localeCompare(a.added + a.id)).slice(0, 8).map((g) => g.id);
  const pl = readPlugins(root);
  problems.push(...pl.problems);
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  return { schema: 1, version, commit: commitOf(root), framework, themes, layouts, categories: CATEGORIES, games, featured, recent, plugins: pl.plugins, problems };
}

/** The public catalog: what catalog.json holds. No code and no artwork, so it stays small and readable. */
export function publicCatalog(b) {
  return {
    $comment: "Generated by `npm run catalog` from games/, community/, catalog/featured.json and plugins/. Do not edit by hand.",
    schema: b.schema,
    games: b.games.map((g) => ({
      id: g.id, name: g.name, summary: g.summary, category: g.category, tags: g.tags, author: g.author, version: g.version,
      license: g.license, theme: g.theme, layout: g.layout, minutes: g.minutes, added: g.added, updated: g.updated,
      files: { metadata: `games/${g.id}/game.json`, code: `games/${g.id}/game.js`, cover: `games/${g.id}/cover.svg` },
    })),
    themes: b.themes.map((t) => ({ id: t.id, name: t.name, description: t.description, builtIn: t.builtIn, ...(t.builtIn ? {} : { author: t.author, version: t.version, file: `community/themes/${t.id}.json` }) })),
    layouts: (b.layouts ?? []).map((l) => ({ id: l.id, name: l.name, description: l.description, builtIn: l.builtIn, ...(l.builtIn ? {} : { author: l.author, version: l.version, files: `community/layouts/${l.id}/` }) })),
    featured: b.featured,
    categories: b.categories,
    plugins: b.plugins,
  };
}
