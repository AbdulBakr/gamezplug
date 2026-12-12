#!/usr/bin/env node
// Writes the published catalog: what the website, the plug-ins and anyone else read about the games.
//
//   npm run catalog                 dist/catalog.json (metadata), dist/covers/<id>.svg, dist/bundle.json (everything)
//   npm run catalog -- --strict     also exit 1 when any game or listing is left out (what the publish workflow runs)
//
// The source of truth is this repository's games/, catalog/featured.json and plugins/: catalog.json is generated from
// them on every merge to main (.github/workflows/publish.yml) and never edited by hand.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { bundle, publicCatalog } from "../framework/catalog.js";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "dist");
const b = bundle(root);
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "covers"), { recursive: true });
writeFileSync(join(out, "catalog.json"), JSON.stringify(publicCatalog(b), null, 2) + "\n");
writeFileSync(join(out, "bundle.json"), JSON.stringify(b));
for (const g of b.games) writeFileSync(join(out, "covers", `${g.id}.svg`), Buffer.from(g.cover.split(",")[1], "base64"));
console.log(`dist/catalog.json: ${b.games.length} games, ${b.plugins.length} plug-in listings, featured ${b.featured.join(", ") || "none"}.`);
for (const p of b.problems) console.log("left out: " + p);
if (process.argv.includes("--strict") && b.problems.length) process.exit(1);
