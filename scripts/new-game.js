#!/usr/bin/env node
// Starts a new game from a template.
//
//   npm run new -- <id> [--template arcade|grid|3d|rover|walk|maze|three|platformer|rules|story|board|word|chat] [--category puzzle] [--name "My Game"] [--author "Your name"] [--github you]
//
// Copies templates/<template>/ to games/<id>/, fills in the id, the name and the author, and checks it. Then run
// `npm run dev` and open http://localhost:8787/play/<id>.
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { CATEGORIES } from "../framework/check.js";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const id = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const template = opt("--template", "arcade");
if (!id || !/^[a-z][a-z0-9-]{1,39}$/.test(id)) {
  console.error("Give the game an id: 2 to 40 lowercase letters, digits and hyphens, e.g. npm run new -- star-catcher");
  process.exit(2);
}
const from = join(root, "templates", template);
if (!existsSync(from)) {
  console.error(`No template "${template}". Templates: ${readdirSync(join(root, "templates")).join(", ")}.`);
  process.exit(2);
}
const category = opt("--category", "");
if (category && !CATEGORIES.some((c) => c.id === category)) {
  console.error(`No category "${category}". Categories: ${CATEGORIES.map((c) => c.id).join(", ")}.`);
  process.exit(2);
}
const to = join(root, "games", id);
if (existsSync(to)) {
  console.error(`games/${id} already exists.`);
  process.exit(2);
}
const name = opt("--name", id.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" "));
const author = opt("--author", "Your name");
const github = opt("--github", "");
cpSync(from, to, { recursive: true });
const metaPath = join(to, "game.json");
const meta = JSON.parse(readFileSync(metaPath, "utf8").replace("GAME_ID", id).replace("GAME_NAME", name.replace(/"/g, "")).replace("AUTHOR_NAME", author.replace(/"/g, "")));
if (category) meta.category = category;
if (github) meta.author.github = github;
else delete meta.author.github;
writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n");
console.log(`Made games/${id} from the ${template} template.\n`);
try {
  execFileSync(process.execPath, [join(root, "scripts", "check.js"), `games/${id}`], { stdio: "inherit" });
} catch {
  /* the check printed what to fix */
}
console.log(`\nNext: npm run dev, then open http://localhost:8787/play/${id}. Edit games/${id}/game.js, game.json and cover.svg.`);
