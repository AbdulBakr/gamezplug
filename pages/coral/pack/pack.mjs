// node pack.mjs <a clone of github.com/Kyron-k7/Coral> (npm install here first)
//
// Coral's models are 27 MB. The card takes a page of about 1 MB, so this makes small ones: fewer triangles
// (meshoptimizer), half a car where the other half is its mirror image, coarser numbers, and an order that compresses
// well. It writes cars.bin, people.bin and plants.bin in src/assets, which src/js/assets.js reads. The build does not run this: do it by hand when
// the models should change. pack.py makes the pictures and fonts.
import { MeshoptSimplifier as S, MeshoptEncoder as E } from "meshoptimizer";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const repo = resolve(process.argv[2] ?? "../../../../Coral");
const load = async (f) => import(pathToFileURL(resolve(repo, "js", f)).href);
await Promise.all([S.ready, E.ready]);
S.useExperimentalFeatures = true;

let chunks = [], at = 0;
const head = { cars: {}, people: {}, plants: {} };
const put = (bytes) => { const b = Uint8Array.from(bytes), o = at; chunks.push(b); at += b.length; return [o, b.length]; };

/** Writes one set: the size of its list, the list, then the streams it points at. */
function save(set) {
  const text = Buffer.from(JSON.stringify(head[set])), size = Buffer.alloc(4); size.writeUInt32LE(text.length);
  const packed = gzipSync(Buffer.concat([size, text, ...chunks]), { level: 9 }); packed[9] = 255;
  writeFileSync(new URL(`../src/assets/${set}.bin`, import.meta.url), packed); chunks = []; at = 0;
  console.log(`${set}.bin`, packed.length, "bytes;", Object.keys(head[set]).join(" "));
}

const reader = (b64) => {
  const b = Buffer.from(b64, "base64"); let o = 0;
  return (T, n) => { const a = new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * T.BYTES_PER_ELEMENT)); o += n * T.BYTES_PER_ELEMENT; return a; };
};

// ---- the streams: numbers as steps from the one before, their low and high bytes apart
const zig = (v) => (v << 1) ^ (v >> 31);
const planes = (rows, n) => { // rows: n arrays of whole numbers
  const lo = [], hi = [];
  for (let k = 0; k < n; k++) { let p = 0; for (const r of rows) { const z = zig(r[k] - p); p = r[k]; lo.push(z & 255); hi.push(z >> 8); } }
  return put([...lo, ...hi]);
};
const indices = (ix) => { // each index as its distance below the highest one so far
  let top = 0; const lo = [], hi = [];
  for (const i of ix) { const d = top - i; if (d < 0) throw Error("order"); lo.push(d & 255); hi.push(d >> 8); if (i === top) top++; }
  return put([...lo, ...hi]);
};
const plain = (ix) => { let p = 0; const lo = [], hi = []; for (const i of ix) { const z = zig(i - p); p = i; lo.push(z & 255); hi.push(z >> 8); } return put([...lo, ...hi]); };
const octa = (x, y, z) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / l, v = y / l; if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]; return [Math.round(u * 63), Math.round(v * 63)]; };

function simplify(ix, P, A, w, tris, lock = null) {
  const k = w.length;
  if (ix.length / 3 <= tris) return ix;
  // the least error that reaches the goal; a larger one would drop whole parts, such as all the glass
  const goal = Math.floor(tris) * 3, at = (e) => S.simplifyWithAttributes(ix, P, 3, A, k, w, lock, goal, e, ["Prune"])[0];
  let lo = 0, hi = 1, best = at(1);
  for (let i = 0; i < 14; i++) { const e = i ? Math.sqrt(Math.max(lo, 1e-4) * hi) : .02, r = at(e); if (r.length <= goal * 1.1) { hi = e; best = r; } else lo = e; }
  if (best.length >= goal * .4) return best;
  // too many loose pieces for that: a coarse grid instead, over the points this part uses and no others
  const used = [...new Set(ix)], to = new Map(used.map((v, j) => [v, j]));
  return S.simplifySloppy(Uint32Array.from(ix, (v) => to.get(v)), Float32Array.from(used.flatMap((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]])), 3, lock && Uint8Array.from(used, (v) => lock[v]), goal, 1)[0].map((v) => used[v]);
}
/** Orders a mesh for drawing and for packing. Returns the new indices and the old number of every vertex kept. */
function order(ix, n) {
  const [remap, count] = E.reorderMesh(ix, true, true), was = new Array(count);
  for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) was[remap[i]] = i;
  return was;
}

// ---- cars: [part] -> triangles near, middle, far
const CARS = { wedge: ["wedge", 1], sedan: ["saloon", .42], suv: ["suv", .42], pickup: ["pickup", .42], van: ["van", .42] };
const TRIS = { P: 4400, D: 1100, K: 420, G: 520, M: 320, T: 170, E: 100, H: 170, L: 24 };
for (const [key, [file, share]] of Object.entries(CARS)) {
  const C = (await load(`cars/${file}.js`)).default, out = head.cars[key] = { wheels: C.wheels.map((r) => r.map((v) => +v.toFixed(4))), S: C.S, parts: {} };
  for (const k in C.parts) {
    if ("wyc".includes(k)) continue; // wheels are drawn in code, in src/js/assets.js
    const { n, i, d } = C.parts[k], take = reader(d), P16 = take(Int16Array, n * 3), ix0 = i.map((c) => take(Uint16Array, c))[0], N16 = take(Int16Array, n * 4), G = take(Uint8Array, n);
    const P = Float32Array.from(P16, (v) => v / 32767), A = new Float32Array(n * 4); for (let q = 0; q < n; q++) { for (let j = 0; j < 3; j++) A[q * 4 + j] = N16[q * 4 + j] / 32767; A[q * 4 + 3] = G[q] / 255; }
    const wheel = "wyc".includes(k), half = [], mid = [];
    for (let t = 0; t < ix0.length; t += 3) { const f = [ix0[t], ix0[t + 1], ix0[t + 2]], x = f.map((v) => P[v * 3]); if (wheel || Math.min(...x) < -.0015 && Math.max(...x) > .0015) mid.push(...f); else if (Math.max(...x) > .0015 || Math.min(...x) > -.0015) half.push(...f); }
    // points on the middle line stay where they are, so the two halves meet
    const lock = new Uint8Array(n); if (!wheel) for (let q = 0; q < n; q++) if (Math.abs(P[q * 3]) < .0015) lock[q] = 1;
    // and so do the points where the halves meet the strip across the middle
    if (!wheel) { const strip = new Set(mid); for (const q of half) if (strip.has(q)) lock[q] = 1; }
    const want = TRIS[k] * share * (wheel ? 1 : .5), w = [.35, .35, .35, .25];
    const near = [], lods = [[], []];
    for (const [set, frac] of [[half, 1], [mid, wheel ? 1 : half.length ? .25 : 2]]) {
      const base = simplify(Uint32Array.from(set), P, A, w, want * frac, lock); near.push(base);
      [.3, .09].forEach((f, l) => lods[l].push(simplify(base, P, A, w, base.length / 3 * f)));
    }
    const all = Uint32Array.from([...near[0], ...near[1]]), was = order(all, n), at2 = new Map(was.map((v, j) => [v, j]));
    // reorderMesh changed the order of the triangles across both sets, so tell them apart again by their old numbers
    const midSet = new Set(); for (let t = 0; t < near[1].length; t += 3) midSet.add([near[1][t], near[1][t + 1], near[1][t + 2]].sort((a, b) => a - b).join());
    const m = near[1].length ? (near[0].length ? Array.from({ length: all.length / 3 }, (_, t) => midSet.has([0, 1, 2].map((j) => was[all[t * 3 + j]]).sort((a, b) => a - b).join()) ? 1 : 0) : 1) : 0;
    const Q = was.map((q) => [0, 1, 2].map((j) => Math.round(P[q * 3 + j] * 4095)));
    out.parts[k] = {
      n: was.length, i: all.length, p: planes(Q, 3), o: planes(was.map((q) => octa(A[q * 4], A[q * 4 + 1], A[q * 4 + 2])), 2), c: put(was.map((q) => G[q] >> 2)), x: indices(all), m: Array.isArray(m) ? put(m) : m,
      l: lods.map((s) => s.map((a) => [a.length, plain(Array.from(a, (v) => at2.get(v)))])),
    };
  }
}
save("cars");

// ---- people: near and far share their points
const PEOPLE = (await load("people-data.js")).default;
for (const [k, tris, far] of [["me", 3600, 700], ["polo", 1500, 420], ["dressF", 1500, 420], ["swimF", 1500, 420], ["swimM", 1500, 420]]) {
  const { n, i, f, piv, d } = PEOPLE[k], take = reader(d), P16 = take(Int16Array, n * 3), U = take(Uint16Array, n * 2), ix = take(Uint16Array, i); take(Uint16Array, f);
  const N = take(Int8Array, n * 4), SI = take(Uint8Array, n * 4), SW = take(Uint8Array, n * 4), P = Float32Array.from(P16, (v) => v / 32767), A = new Float32Array(n * 5);
  for (let q = 0; q < n; q++) { for (let j = 0; j < 3; j++) A[q * 5 + j] = N[q * 4 + j] / 127; A[q * 5 + 3] = U[q * 2] / 65535; A[q * 5 + 4] = U[q * 2 + 1] / 65535; }
  const w = [.12, .12, .12, 1.2, 1.2], near = simplify(Uint32Array.from(ix), P, A, w, tris), fa = simplify(near, P, A, w, far), was = order(near, n), at2 = new Map(was.map((v, j) => [v, j]));
  const skin = was.map((q) => { const e = [0, 1, 2, 3].map((j) => [SW[q * 4 + j], SI[q * 4 + j]]).sort((a, b) => b[0] - a[0]).slice(0, 3), s = e.reduce((t, v) => t + v[0], 0) || 1; const g = e.map((v) => Math.round(v[0] / s * 15)); g[0] += 15 - g[0] - g[1] - g[2]; return [e.map((v, j) => g[j] ? v[1] : 0), g]; });
  head.people[k] = {
    n: was.length, i: near.length, f: fa.length, piv, p: planes(was.map((q) => [0, 1, 2].map((j) => Math.round(P[q * 3 + j] * 4095))), 3), u: planes(was.map((q) => [U[q * 2] >> 5, U[q * 2 + 1] >> 5]), 2),
    o: planes(was.map((q) => octa(N[q * 4], N[q * 4 + 1], N[q * 4 + 2])), 2), s: put([0, 1, 2].flatMap((j) => skin.map((v) => v[0][j]))), w: put([1, 2].flatMap((j) => skin.map((v) => v[1][j]))), x: indices(near), g: plain(Array.from(fa, (v) => at2.get(v))),
  };
}
save("people");

// ---- plants: the far version of each, its crown thinned to a share of its leaves, each one larger
const { J, B } = await load("plants-data.js"), pb = Buffer.from(B, "base64"), V = new DataView(pb.buffer, pb.byteOffset, pb.length);
const KEEP = { tree1: [.09, 3], bushA1: [.22, 2], bushB1: [.22, 2], bushC1: [.3, 1.8], broad1: [.6, 1.25], broadS1: [.6, 1.25], wispA1: [.7, 1.2], wispB1: [.7, 1.2], grassTall1: [1, 1], grassMid1: [1, 1], stonea: [1, 1] };
for (const [name, [keep, grow]] of Object.entries(KEEP)) {
  head.plants[name] = { s: J[name].s, h: J[name].h, p: J[name].p.map(([mat, a, n, b, k, wide]) => {
    const P = [], N = [], O = [], U = []; for (let q = 0; q < n; q++) { const o = a + q * 16; P.push([0, 1, 2].map((j) => V.getInt16(o + j * 2, true) / 32767)); N.push([0, 1, 2].map((j) => V.getInt8(o + 8 + j))); O.push(V.getInt8(o + 11)); U.push([0, 1].map((j) => half(V.getUint16(o + 12 + j * 2, true)))); }
    let ix = Array.from({ length: k }, (_, q) => (wide === 2 ? V.getUint16(b + q * 2, true) : V.getUint32(b + q * 4, true)));
    const leafy = !["trunk", "branch", "sstem", "stone"].includes(mat);
    if (leafy && keep < 1) {
      const up = P.map((_, q) => q), root = (q) => { while (up[q] !== q) q = up[q] = up[up[q]]; return q; };
      for (let t = 0; t < k; t += 3) { const r = root(ix[t]); up[root(ix[t + 1])] = r; up[root(ix[t + 2])] = r; }
      const c = new Map(); P.forEach((p, q) => { const r = root(q); let e = c.get(r); if (!e) c.set(r, e = [0, 0, 0, 0, c.size]); p.forEach((v, j) => { e[j] += v; }); e[3]++; });
      if (c.size > 12) { const on = (e) => e[4] * .618034 % 1 < keep; ix = ix.filter((_, t) => on(c.get(root(ix[t - t % 3])))); P.forEach((p, q) => { const e = c.get(root(q)); for (let j = 0; j < 3; j++) p[j] = e[j] / e[3] + (p[j] - e[j] / e[3]) * grow; }); }
    } else if (!leafy) { const F = Float32Array.from(P.flat()), A = Float32Array.from(N.flatMap((v, q) => [...v.map((e) => e / 127), ...U[q]])); ix = simplify(Uint32Array.from(ix), F, A, [.2, .2, .2, .2, .2], Math.min(ix.length / 3 * .4, 500)); }
    const all = Uint32Array.from(ix), was = order(all, n);
    const big = Math.max(1, ...was.flatMap((q) => P[q].map(Math.abs)));
    return { t: mat, n: was.length, i: all.length, k: +big.toFixed(4), p: planes(was.map((q) => P[q].map((v) => Math.round(v / big * 1023))), 3), o: planes(was.map((q) => octa(...N[q])), 2), a: put(was.map((q) => O[q] >> 2)), u: planes(was.map((q) => U[q].map((v) => Math.round(v * 512))), 2), x: indices(all) };
  }) };
}
function half(h) { const s = h >> 15 ? -1 : 1, e = h >> 10 & 31, m = h & 1023; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024); }
save("plants");
