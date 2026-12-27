// A hash of everything data.txt is built from: the sources and the versions of the tools. No dependencies, so the
// framework's tests can run it.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function sourceHash(dir = import.meta.dirname) {
  const h = createHash("sha256");
  const files = readdirSync(join(dir, "src"), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).sort();
  for (const f of [...files, join(dir, "build.mjs"), join(dir, "package.json")]) h.update(f.slice(dir.length)).update("\0").update(readFileSync(f)).update("\0");
  return h.digest("hex").slice(0, 16);
}
