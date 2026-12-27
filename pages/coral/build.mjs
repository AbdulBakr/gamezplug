// npm install && npm run build
//
// Turns src/ into games/coral/data.txt: one script (the game, three.js, its models, pictures and fonts), compressed, in
// the form the card reads (framework/README.md, "Page games"). Its first line also carries a hash of the sources, so a
// test can tell when they changed and this was not run. Then it prints the hash framework/card.js must name.
//
// The game is a module that runs once from top to bottom, waiting as it goes. To start it afresh each time a player
// opens it, all of it goes inside one async function, CORAL, that src/js/page.js calls.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { sourceHash } from "./source-hash.mjs";

const at = (f) => new URL(f, import.meta.url).pathname;
const bundle = async (file, format) => (await build({
  entryPoints: [at(file)], bundle: true, minify: true, format, target: "es2022", write: false,
  loader: { ".woff2": "binary", ".bin": "binary", ".webp": "dataurl" }, legalComments: "inline", nodePaths: [at("./node_modules")],
})).outputFiles[0].text;
const notices = ["LICENSE.txt", "assets/people-LICENSE.txt"].map((f) => readFileSync(at(`./src/${f}`), "utf8").trim()).join("\n\n---- the people: ----\n\n");
const js = `/*! Coral, a smaller edition. The original: https://github.com/Kyron-k7/Coral\n\n${notices} */\n(()=>{async function CORAL(CORAL_HOST){"use strict";${await bundle("./src/js/main.js", "esm")}\n}\n${await bundle("./src/js/page.js", "iife")}})();\n`;
const packed = gzipSync(js, { level: 9 });
packed[9] = 255; // the byte that names the system it was made on: the same file everywhere
const text = `gamezplug-page 1 ${sourceHash()}\n${packed.toString("base64")}\n`;
writeFileSync(at("../../games/coral/data.txt"), text);
console.log(`games/coral/data.txt  ${text.length} characters (${js.length} unpacked)`);
console.log(`PAGE_GAMES["coral"]     ${createHash("sha256").update(text).digest("hex")}`);
