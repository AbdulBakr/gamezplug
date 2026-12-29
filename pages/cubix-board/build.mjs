import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { sourceHash } from "./source-hash.mjs";

const at = (file) => fileURLToPath(new URL(file, import.meta.url));
const cssAsText = {
  name: "css-as-text",
  setup(esbuild) {
    esbuild.onLoad({ filter: /\.css$/ }, ({ path }) => ({
      contents: `export default ${JSON.stringify(readFileSync(path, "utf8"))};`,
      loader: "js",
    }));
  },
};

const result = await build({
  entryPoints: [at("./src/js/page.js")],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  write: false,
  plugins: [cssAsText],
});
const js = result.outputFiles[0].text;
const packed = gzipSync(js, { level: 9 });
packed[9] = 255;
const text = `gamezplug-page 1 ${sourceHash()}\n${packed.toString("base64")}\n`;
writeFileSync(at("../../games/cubix-board/data.txt"), text);
console.log(`games/cubix-board/data.txt  ${text.length} characters (${js.length} unpacked)`);
console.log(`PAGE_GAMES["cubix-board"]    ${createHash("sha256").update(text).digest("hex")}`);
