// npm install && npm run build
//
// Turns src/ into games/campus-gp/data.txt: one script (the game, three.js, its style and its fonts), compressed,
// in the form the card reads (framework/README.md, "Page games"). Its first line also carries a hash of the sources,
// so a test can tell when they changed and this was not run. Then it prints the hash framework/card.js must name.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { sourceHash } from "./source-hash.mjs";

const at = (f) => new URL(f, import.meta.url).pathname;
const r = await build({
  entryPoints: [at("./src/js/page.js")], bundle: true, minify: true, format: "iife", target: "es2022", write: false,
  loader: { ".woff2": "binary" }, legalComments: "inline", nodePaths: [at("./node_modules")],
});
const js = r.outputFiles[0].text;
const packed = gzipSync(js, { level: 9 });
packed[9] = 255; // the byte that names the system it was made on: the same file everywhere
const text = `gamezplug-page 1 ${sourceHash()}\n${packed.toString("base64")}\n`;
writeFileSync(at("../../games/campus-gp/data.txt"), text);
console.log(`games/campus-gp/data.txt  ${text.length} characters (${js.length} unpacked)`);
console.log(`PAGE_GAMES["campus-gp"]    ${createHash("sha256").update(text).digest("hex")}`);
