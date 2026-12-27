// Coral's models and pictures, made small by pack/. The card may not load anything, so they are all inside the script.
import { host } from './host.js';
import cars from '../assets/cars.bin'; import people from '../assets/people.bin'; import plants from '../assets/plants.bin';
import skyDay from '../assets/sky-day.webp'; import skyDusk from '../assets/sky-dusk.webp'; import skyNight from '../assets/sky-night.webp';
import asphalt from '../assets/asphalt.webp'; import sand from '../assets/sand.webp'; import grass from '../assets/grass.webp'; import concrete from '../assets/concrete.webp'; import deck from '../assets/deck.webp'; import plaster from '../assets/plaster.webp';
import me from '../assets/me.webp'; import shirt from '../assets/shirt.webp'; import polo from '../assets/polo.webp'; import dressF from '../assets/dressF.webp'; import swimF1 from '../assets/swimF1.webp'; import swimF2 from '../assets/swimF2.webp'; import swimM1 from '../assets/swimM1.webp'; import swimM2 from '../assets/swimM2.webp';
import wearPolo from '../assets/wear-polo.webp'; import wearDressF from '../assets/wear-dressF.webp'; import wearSwimF from '../assets/wear-swimF.webp'; import wearSwimM from '../assets/wear-swimM.webp';
import trunk from '../assets/trunk.webp'; import mud from '../assets/mud.webp'; import soil from '../assets/soil.webp'; import stone from '../assets/stone.webp'; import branch from '../assets/branch.webp'; import sstem from '../assets/sstem.webp'; import stwig from '../assets/stwig.webp'; import wisp from '../assets/wisp.webp'; import leaf from '../assets/leaf.webp'; import sleaf from '../assets/sleaf.webp'; import broad from '../assets/broad.webp'; import blade from '../assets/blade.webp';

export const PICTURES = { 'sky-day': skyDay, 'sky-dusk': skyDusk, 'sky-night': skyNight, asphalt, sand, grass, concrete, deck, plaster, me, shirt, polo, dressF, swimF1, swimF2, swimM1, swimM2, 'wear-polo': wearPolo, 'wear-dressF': wearDressF, 'wear-swimF': wearSwimF, 'wear-swimM': wearSwimM, trunk, mud, soil, stone, branch, sstem, stwig, wisp, leaf, sleaf, broad, blade };

let B, size; // the set being read
const open = async file => {
  B = new Uint8Array(await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); if (host.gone) throw Error('closed');
  size = new DataView(B.buffer).getUint32(0, true); return JSON.parse(new TextDecoder().decode(B.subarray(4, 4 + size)));
};

// ---- the streams of pack/pack.mjs, read back
const raw = ([o, n]) => B.subarray(4 + size + o, 4 + size + o + n), zag = z => (z >>> 1) ^ -(z & 1);
const planes = (r, k, unit) => { const b = raw(r), n = b.length / 2, m = n / k, a = new Float32Array(n); for (let j = 0, i = 0; j < k; j++) { let p = 0; for (let q = 0; q < m; q++, i++) { p += zag(b[i] | b[i + n] << 8); a[q * k + j] = p * unit; } } return a; };
const indices = r => { const b = raw(r), n = b.length / 2, a = new Uint16Array(n); let top = 0; for (let i = 0; i < n; i++) { a[i] = top - (b[i] | b[i + n] << 8); if (a[i] === top) top++; } return a; };
const plain = r => { const b = raw(r), n = b.length / 2, a = new Uint16Array(n); let p = 0; for (let i = 0; i < n; i++) a[i] = p += zag(b[i] | b[i + n] << 8); return a; };
const normals = r => { const e = planes(r, 2, 1 / 63), n = e.length / 2, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let x = e[i * 2], y = e[i * 2 + 1]; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; const l = Math.hypot(x, y, z) || 1; a[i * 3] = x / l; a[i * 3 + 1] = y / l; a[i * 3 + 2] = z / l; } return a; };

// half a car and its mirror image; `m` marks the triangles across the middle, which are there once
function carPart({ n, p, o, c, x, m, l }) {
  const P = planes(p, 3, 1 / 4095), N = normals(o), C = raw(c), I = indices(x), one = typeof m === 'number' ? () => m : (a => t => a[t])(raw(m)), alone = m === 1;
  const position = new Float32Array(alone ? n * 3 : n * 6), normal = new Float32Array(position.length), shade = new Uint8Array(position.length / 3); position.set(P); normal.set(N);
  for (let i = 0; i < shade.length; i++) shade[i] = Math.round(C[i % n] / 63 * 255);
  if (!alone) for (let i = 0; i < n * 3; i++) { const s = i % 3 ? 1 : -1; position[n * 3 + i] = P[i] * s; normal[n * 3 + i] = N[i] * s; }
  const both = (h, k) => { const a = [...h, ...k]; for (let t = 0; t < h.length; t += 3) a.push(h[t] + n, h[t + 2] + n, h[t + 1] + n); return Uint16Array.from(a); }, H = [], K = [];
  for (let t = 0; t < I.length; t += 3) (one(t / 3) ? K : H).push(I[t], I[t + 1], I[t + 2]);
  return { position, normal, shade, lods: [both(H, K), ...l.map(s => both(...s.map(([k, r]) => k ? plain(r) : [])))] };
}
// a wheel, in metres, its outer face towards +x: tyre (y), rim and brake disc (w), caliper (c)
function wheel(R, r, w, spokes, S) {
  const part = () => ({ p: [], n: [], s: [], i: [] });
  // a ring turned around the axle from a line of [x, radius] points, each stretch flat or, with `soft`, rounded
  const turn = (g, line, shade, N, soft) => { for (let k = 1; k < line.length; k++) { const at = g.p.length / 3, dir = j => { const a = line[Math.max(j - 1, 0)], b = line[Math.min(j + 1, line.length - 1)]; return [a[1] - b[1], b[0] - a[0]]; }, flat = [line[k - 1][1] - line[k][1], line[k][0] - line[k - 1][0]]; for (let a = 0; a <= N; a++) { const c = Math.cos(a / N * 6.283185), s = Math.sin(a / N * 6.283185); for (const j of [k - 1, k]) { const [u, v] = soft ? dir(j) : flat, l = Math.hypot(u, v) || 1; g.p.push(line[j][0], c * line[j][1], s * line[j][1]); g.n.push(u / l, c * v / l, s * v / l); g.s.push(shade); } if (a) { const q = at + a * 2; g.i.push(q - 2, q, q - 1, q - 1, q, q + 1); } } } };
  // a box between two radii, wider at one end, at an angle
  const bar = (g, a, r0, r1, w0, w1, x0, x1, deep, shade) => { const c = Math.cos(a), s = Math.sin(a), at = (r, t, x) => [x, c * r - s * t, s * r + c * t], v = [at(r0, w0, x0), at(r0, -w0, x0), at(r1, -w1, x1), at(r1, w1, x1)], u = v.map(([x, ...e]) => [x - deep, ...e]); for (const [f, lit] of [[[v[0], v[1], v[2], v[3]], 1], [[v[1], u[1], u[2], v[2]], .5], [[u[0], v[0], v[3], u[3]], .5], [[v[3], v[2], u[2], u[3]], .6]]) { const e = f[1].map((q, j) => q - f[0][j]), h = f[3].map((q, j) => q - f[0][j]), m = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]], l = Math.hypot(...m) || 1, b = g.p.length / 3; for (const q of f) { g.p.push(...q); g.n.push(m[0] / l, m[1] / l, m[2] / l); g.s.push(shade * lit); } g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } };
  const y = part(), rim = part(), c = part(), side = R - r;
  turn(y, [[-w * .82, r], [-w, r + side * .35], [-w * .96, R - side * .18], [-w * .72, R], [w * .72, R], [w * .96, R - side * .18], [w, r + side * .35], [w * .82, r]], 30, 28, true);
  turn(rim, [[-w * .8, r * .95], [w * .74, r * .92]].reverse(), 45, 28); turn(rim, [[w * .74, r * .92], [w * .88, r * .95], [w * .84, r * 1.03]].reverse(), 215, 28);
  turn(rim, [[w * .12, r * .74], [w * .12, r * .3]], 78, 24); turn(rim, [[w * .7, 0], [w * .7, r * .13], [w * .58, r * .2], [0, r * .2]].reverse(), 190, 14);
  for (let k = 0; k < spokes; k++) bar(rim, k / spokes * 6.283185, r * .14, r * .95, r * (spokes > 6 ? .06 : .11), r * (spokes > 6 ? .045 : .075), w * .62, w * .76, w * .3, 225);
  for (let k = 0; k < 3; k++) bar(c, 3.141593 + (k - 1) * .3 + 1.2, r * .5, r * .86, r * .13, r * .15, w * .46, w * .46, w * .5, 255);
  return Object.fromEntries(Object.entries({ y, w: rim, c }).map(([q, g]) => { const i = Uint16Array.from(g.i); return [q, { position: Float32Array.from(g.p, v => v / S), normal: Float32Array.from(g.n), shade: Uint8Array.from(g.s), lods: [i, i, i] }]; }));
}
export const CARS = {}, PEOPLE = {}, PLANTS = {};
const carsIn = await open(cars);
for (const k in carsIn) { const { wheels, S, parts } = carsIn[k]; CARS[k] = { wheels, S, parts: Object.fromEntries(Object.entries(parts).map(([q, v]) => [q, carPart(v)])) }; Object.assign(CARS[k].parts, k === 'wedge' ? wheel(.342, .264, .157, 10, S) : wheel(wheels[0][2], wheels[0][2] * .73, .127, 5, S)); }
const peopleIn = await open(people);
for (const k in peopleIn) {
  const { n, piv, p, u, o, s, w, x, g } = peopleIn[k], S = raw(s), W = raw(w), skinIndex = new Uint8Array(n * 4), skinWeight = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) skinIndex[i * 4 + j] = S[j * n + i]; const a = W[i] / 15, b = W[n + i] / 15; skinWeight.set([1 - a - b, a, b, 0], i * 4); }
  PEOPLE[k] = { piv, position: planes(p, 3, 1 / 4095), uv: planes(u, 2, 32 / 65535), normal: normals(o), skinIndex, skinWeight, index: indices(x), far: plain(g) };
}
const plantsIn = await open(plants);
for (const k in plantsIn) { const { s, h, p } = plantsIn[k]; PLANTS[k] = { s, h, parts: p.map(q => ({ mat: q.t, position: planes(q.p, 3, q.k / 1023), normal: normals(q.o), shade: raw(q.a).map(v => v * 8), uv: planes(q.u, 2, 1 / 512), index: indices(q.x) })) }; }
