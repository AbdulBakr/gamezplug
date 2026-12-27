// The beachfront: a row of pastel deco hotels with cafés on one side, a palm park and the sand on the other.
import * as THREE from 'three';
import { rnd, rr, pick, lerp, canvasTex, std } from './util.js';

export const CITY = [985, 1472], Z = 120, LANE = 3.2;
const F = 102.6, KN = 111.2, KS = 129; // hotel fronts, north kerb, south kerb

// a wall with holes in it, plus the inner faces of every hole; metres from the lower left corner
function wall(W, H, holes, d) {
  const xs = [0, W], ys = [0, H]; for (const [x, y, w, h] of holes) { xs.push(x, x + w); ys.push(y, y + h); }
  const U = a => [...new Set(a.map(v => +v.toFixed(3)))].sort((p, q) => p - q), X = U(xs), Y = U(ys), P = [], N = [], T = [];
  const quad = (a, b, c, e, n, uv) => { P.push(...a, ...b, ...c, ...a, ...c, ...e); for (let i = 0; i < 6; i++) N.push(...n); T.push(...uv[0], ...uv[1], ...uv[2], ...uv[0], ...uv[2], ...uv[3]); };
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) { const x = X[i], X2 = X[i + 1], y = Y[j], Y2 = Y[j + 1], cx = (x + X2) / 2, cy = (y + Y2) / 2; if (holes.some(h => cx > h[0] && cx < h[0] + h[2] && cy > h[1] && cy < h[1] + h[3])) continue; quad([x, y, 0], [X2, y, 0], [X2, Y2, 0], [x, Y2, 0], [0, 0, 1], [[x, y], [X2, y], [X2, Y2], [x, Y2]]); }
  for (const [x, y, w, h] of holes) {
    const X2 = x + w, Y2 = y + h, h1 = [[x, 0], [X2, 0], [X2, d], [x, d]], v1 = [[0, y], [d, y], [d, Y2], [0, Y2]];
    quad([x, y, 0], [X2, y, 0], [X2, y, -d], [x, y, -d], [0, 1, 0], h1); quad([x, Y2, -d], [X2, Y2, -d], [X2, Y2, 0], [x, Y2, 0], [0, -1, 0], h1);
    quad([x, y, 0], [x, y, -d], [x, Y2, -d], [x, Y2, 0], [1, 0, 0], v1); quad([X2, y, -d], [X2, y, 0], [X2, Y2, 0], [X2, Y2, -d], [-1, 0, 0], v1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return g;
}
// a pane that shows one cell of the window sheet
export const pane = (w, h, c, r, n = 4) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (c + .012 + u.getX(i) * .976) / n, 1 - (r + 1 - (.012 + u.getY(i) * .976)) / n); return g; };
// an outline pulled upright: smooth round corners, flat top and bottom
function prism(pts, y0, y1, top = true) {
  let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }); if (area < 0) pts = pts.slice().reverse();
  const n = pts.length, P = [], N = [], T = [], en = pts.map((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, l]; }); let u = 0;
  const vn = (i, e) => { const a = en[(i + n - 1) % n], b = en[i]; if (a[0] * b[0] + a[1] * b[1] < .8) return [en[e][0], 0, en[e][1]]; const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); return [x / l, 0, z / l]; };
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], l = en[i][2], a = vn(i, i), b = vn((i + 1) % n, i), v = [[p, y0, a, u], [q, y0, b, u + l], [q, y1, b, u + l], [p, y1, a, u]]; for (const k of [0, 2, 1, 0, 3, 2]) { const [s, y, m, t] = v[k]; P.push(s[0], y, s[1]); N.push(...m); T.push(t, y); } u += l; }
  if (top) { const c = pts.map(p => new THREE.Vector2(p[0], p[1])); for (const f of THREE.ShapeUtils.triangulateShape(c, [])) for (const [y, o, s] of [[y1, [2, 1, 0], 1], [y0, [0, 1, 2], -1]]) for (const k of o) { const p = pts[f[k]]; P.push(p[0], y, p[1]); N.push(0, s, 0); T.push(p[0], p[1]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return g;
}
// footprint with rounded front corners, grown or shrunk by o
const foot = (x0, x1, zb, zf, rl, rr2, o = 0) => { const p = [[x0 - o, zb], [x1 + o, zb]], arc = (cx, cz, r, a0, a1) => { const n = Math.max(3, Math.round(r * 4)); for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); p.push([cx + Math.cos(a) * (r + o), cz + Math.sin(a) * (r + o)]); } }; if (rr2) arc(x1 - rr2, zf - rr2, rr2, 0, Math.PI / 2); else p.push([x1 + o, zf + o]); if (rl) arc(x0 + rl, zf - rl, rl, Math.PI / 2, Math.PI); else p.push([x0 - o, zf + o]); return p; };

const HOTELS = [ // name, café, wall, trim, accent, style, floors, awning, letters
  ['SOLANA', 'Café Tropica', 0xf3b79d, 0xfbeadb, 0x2f6f9c, 'brow', 4, 0x2b5f96, 'fin'],
  ['LIDO MAR', 'La Concha', 0xf5f3ea, 0x9fdcc6, 0x2f9c7c, 'balcony', 5, 0x1f7a52, 'roof'],
  ['BELLAMAR', 'Bar Rosa', 0x8fd0e4, 0xf7f4ea, 0x2a7fa4, 'brow', 4, 0xf2c23a, 'fin'],
  ['MIRADOR', 'Sol y Sal', 0xf6d773, 0xfdf6e2, 0xd8742c, 'arch', 4, 0xd9502e, 'roof'],
  ['TIDEWATER', 'The Tidewater Grill', 0xf7f5ef, 0xfdfbf6, 0xe2566a, 'curve', 5, 0xf0b52a, 'pylon'],
  ['MARISOL', 'Paletas Marisol', 0xf2a3bd, 0xfdf1ee, 0x7a3f8c, 'brow', 3, 0x8c3f9a, 'fin'],
  ['HALCYON', 'Halcyon Lounge', 0xb9a5dc, 0xf6f1fa, 0x5a3f9c, 'balcony', 4, 0xe2566a, 'roof'],
  ['PALMETTO', 'Palmetto Diner', 0xbfe4cf, 0xfaf7ec, 0x2f8f74, 'curve', 4, 0x2f8f74, 'pylon'],
  ['CASA CORAL', 'El Muelle', 0xf08f74, 0xfbe9d9, 0x9c3f2c, 'arch', 4, 0x2f7f8c, 'roof'],
  ['OCEANICA', 'Oyster Room', 0xf6f4ec, 0x7cc4de, 0x2f6fae, 'brow', 5, 0x2f6fae, 'fin'],
  ['FLAMENCA', 'Dos Limones', 0xf7c0ce, 0xfdf4f0, 0xd8527e, 'curve', 5, 0xd8527e, 'pylon'],
  ['SANDPIPER', 'Sandpiper Coffee', 0xf4e0a6, 0xfdf8ea, 0x2f8f8c, 'balcony', 4, 0x2f8f8c, 'roof'],
  ['VELA AZUL', 'Vela Bar', 0x7fc2d8, 0xfbf7ee, 0xf0b52a, 'brow', 4, 0xe8632e, 'fin'],
  ['LA PERLA', 'Perla Gelato', 0xf5f1e8, 0xf6cdbd, 0xe0785a, 'curve', 4, 0xe0785a, 'pylon'],
  ['MANZANILLO', 'Cantina Nueve', 0xf0a486, 0xfdf0e2, 0x2f7f6c, 'arch', 5, 0x2f7f6c, 'roof'],
  ['SEABRIGHT', 'Bright Side', 0xcfe9ea, 0xfaf6ea, 0xe2566a, 'balcony', 4, 0xe2566a, 'roof'],
  ['ORANGE GROVE', 'Grove Juice', 0xf8c98a, 0xfdf5e6, 0xd8622c, 'arch', 4, 0x3f8f4c, 'roof'],
  ['PELAGIA', 'Pelagia', 0xf3f1e9, 0xc9e6da, 0x2f8f74, 'curve', 5, 0x2f7f8c, 'pylon']
];

// ---- pictures: sixteen window panes, by day and by night
const room = Array.from({ length: 16 }, () => ({ a: rnd(), b: rnd(), c: rnd(), d: rnd(), on: rnd() < .5, e: Array.from({ length: 12 }, rnd) }));
export const sheet = (px, day) => canvasTex(px, px, (c, W) => {
  const S = W / 4; c.fillStyle = day ? '#d9d6cc' : '#000'; c.fillRect(0, 0, W, W);
  room.forEach((K, i) => {
    const x = (i % 4) * S, y = (i >> 2) * S, g = c.createLinearGradient(0, y, 0, y + S), shop = i > 11, box = (f, a, b, w, h) => { c.fillStyle = f; c.fillRect(x + a * S, y + b * S, w * S, h * S); }; c.save(); c.beginPath(); c.rect(x, y, S, S); c.clip();
    if (day) { g.addColorStop(0, '#3f5560'); g.addColorStop(.5, '#22303a'); g.addColorStop(1, '#141c22'); box(g, 0, 0, 1, 1); } else if (K.on || shop) { g.addColorStop(0, '#ffdca0'); g.addColorStop(1, '#c0713a'); box(g, 0, 0, 1, 1); }
    if (shop) { // shelves, pendant lamps, people-sized shapes
      if (day) box('rgba(255,196,120,.22)', 0, 0, 1, 1); for (let k = 0; k < 4; k++) { const a = .14 + k * .24; box(day ? '#ffd48a' : '#fff0c8', a - .003, 0, .006, .25); c.beginPath(); c.arc(x + a * S, y + S * .26, S * .022, 0, 7); c.fill(); }
      box(day ? '#5a4030' : '#5a2c10', 0, .66, 1, .34); for (let k = 0; k < 12; k++) { const h = .05 + K.e[(k + 3) % 12] * .1; box(`hsl(${K.e[k] * 360},${day ? 20 : 34}%,${day ? 30 + K.e[(k + 5) % 12] * 26 : 42}%)`, .05 + k * .077, .66 - h * .7, .02 + K.e[(k + 7) % 12] * .035, h * .7); }
      c.filter = `blur(${S / 260}px)`; for (let k = 0; k < 3; k++) { // guests seen dimly through the glass: head, neck, sloping shoulders, an arm on the table
        const q = S * (.80 + K.e[k + 4] * .22), X = x + (.18 + k * .30 + K.e[k] * .10) * S, Y = y + S * (.50 + K.e[k + 6] * .03), m = K.e[k + 8] < .5 ? 1 : -1, P = (u, v) => [X + u * m * q, Y + v * q], bz = (...a) => c.bezierCurveTo(...P(a[0], a[1]), ...P(a[2], a[3]), ...P(a[4], a[5])); c.fillStyle = day ? ['#2b2622', '#352a26', '#26282c'][k] : '#4a2410'; c.beginPath(); c.moveTo(...P(-.014, .030)); bz(-.016, .052, -.055, .050, -.066, .072); bz(-.078, .10, -.074, .17, -.068, .34); c.lineTo(...P(.062, .34)); bz(.066, .24, .062, .20, .06, .175); bz(.085, .20, .105, .205, .135, .185); bz(.146, .178, .14, .166, .128, .168); bz(.105, .172, .092, .14, .072, .078); bz(.062, .052, .018, .052, .015, .030); c.closePath(); c.fill(); c.fillStyle = day ? ['#6b4a38', '#4a3024', '#7a5844'][k] : '#5a2c14'; c.beginPath(); c.ellipse(...P(.004, .004), q * .0225, q * .031, .1 * m, 0, 7); c.fill(); c.fillStyle = day ? '#1d1613' : '#2c1408'; c.beginPath(); c.ellipse(...P(-.003, -.010), q * .0245, q * .024, .3 * m, 2.6, 6.6); c.fill(); }
      c.filter = 'none';
    } else { // curtains or blinds
      const cu = day ? ['#ddd6c6', '#cfc8ba', '#e8e2d2'][K.a * 3 | 0] : K.on ? '#ffd9a0' : '#000';
      if (K.b < .55) { const w = .14 + K.c * .22; for (const a of [0, 1 - w]) { box(cu, a, 0, w, 1); for (let k = 0; k < 7; k++) box(`rgba(0,0,0,${k % 2 ? .16 : .03})`, a + k * w / 7, 0, w / 7, 1); } } else if (K.b < .85) { const h = .25 + K.c * .6; box(cu, 0, 0, 1, h); for (let k = 0; k < h; k += 1 / 26) box('rgba(0,0,0,.2)', 0, k, 1, 1 / 90); }
    }
    if (day) { const q = c.createLinearGradient(x, y, x + S, y + S); q.addColorStop(0, 'rgba(200,225,240,.34)'); q.addColorStop(.42, 'rgba(180,210,230,.10)'); q.addColorStop(.43, 'rgba(255,255,255,.18)'); q.addColorStop(.6, 'rgba(255,255,255,.03)'); box(q, 0, 0, 1, 1); }
    const fc = day ? '#e9e5da' : '#000', f = shop ? .03 : .045; box(fc, 0, 0, 1, f); box(fc, 0, 1 - f, 1, f); box(fc, 0, 0, f, 1); box(fc, 1 - f, 0, f, 1); if (shop || K.d < .6) box(fc, .5 - f * .4, 0, f * .8, 1); if (shop) box(fc, 0, .82, 1, f * .7); else if (K.d > .3) box(fc, 0, .46, 1, f * .75); c.restore();
  });
});

export function buildStrip({ scene, B, m, night, plat, colliders, smash, palms, shrub, groundAt, terrain, slab, white, LOW }) {
  const win = std({ map: sheet(LOW ? 1024 : 2048, 1), emissiveMap: sheet(1024, 0), emissive: 0xffffff, emissiveIntensity: 0, roughness: .12, envMapIntensity: 1.5 }); night.push([win, 0, 1.25]);
  const rib = std({ roughness: .12, envMapIntensity: 1.5, emissive: 0xffffff, emissiveIntensity: 0, map: canvasTex(1024, 256, (c, W, H) => { for (let i = 0; i < 8; i++) { const w = W / 8, X = i * w, g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#54707c'); g.addColorStop(.55, '#293842'); g.addColorStop(1, '#161e24'); c.fillStyle = g; c.fillRect(X, 0, w, H); c.fillStyle = 'rgba(226,220,204,.8)'; const k = rnd(); if (k < .45) c.fillRect(X, 0, w * rr(.2, .7), H); else if (k < .75) c.fillRect(X, 0, w, H * rr(.2, .7)); } }, [12.4, 3.25]), emissiveMap: canvasTex(1024, 64, (c, W, H) => { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); for (let i = 0; i < 8; i++) if (rnd() < .5) { c.fillStyle = pick(['#ffd08a', '#ffb870', '#ffe2b0']); c.fillRect(i * W / 8 + 4, 0, W / 8 - 8, H); } }, [12.4, 3.25]) }); night.push([rib, 0, 1.1]);
  const st = m.stucco, pt = m.paint, globe = std({ color: 0xfaf4e6, emissive: 0xffd8a0, emissiveIntensity: 0, roughness: .3 }); night.push([globe, 0, 4]);
  const put = (g, mat, o) => B.geo(mat, g, 0, 0, 0, o), glass = (x, y, w, h, z, ry = 0, shop = 0) => { const i = shop ? 12 + (rnd() * 4 | 0) : rnd() * 12 | 0; B.geo(win, pane(w, h, i % 4, i >> 2), x, y, z, { ry }); };
  // sign letters: painted by day, glowing by night
  const neon = (t, w, h, c, o = {}) => {
    const T = canvasTex(o.v ? 128 : 1024, o.v ? 1024 : 160, (q, W, H) => { q.clearRect(0, 0, W, H); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#fff'; if (o.v) { const n = t.length, s = Math.min(118, H / n * .92); q.font = `800 ${s}px "Barlow","Trebuchet MS",Arial`; [...t].forEach((l, i) => q.fillText(l, W / 2, (i + .5) * H / n)); } else { let s = 150; do { q.font = `${o.it ? 'italic ' : ''}800 ${s}px ${o.it ? 'Georgia,serif' : '"Barlow","Trebuchet MS",Arial'}`; s -= 4; } while (q.measureText(t).width > W * .96); q.fillText(t, W / 2, H * .54); } });
    const M = new THREE.MeshStandardMaterial({ map: T, color: c, alphaTest: .4, side: 2, roughness: .4, emissive: c, emissiveMap: T, emissiveIntensity: .12 }); night.push([M, .12, 2.6]);
    const g = new THREE.Group(), pg = new THREE.PlaneGeometry(w, h); for (let i = 0; i < (LOW ? 1 : 3); i++) { const p = new THREE.Mesh(pg, M); p.position.z = -i * .04; p.castShadow = i === 0; g.add(p); } scene.add(g); return g;
  };
  const awning = (x0, x1, y, z, d, drop, c1, c2 = 0xfaf5ea) => { // striped canvas with a scalloped edge
    const P = [], C = [], K = new THREE.Color(), n = Math.round((x1 - x0) / .42), w = (x1 - x0) / n, tri = (c, ...v) => { K.set(c); for (const p of v) { P.push(...p); C.push(K.r, K.g, K.b); } };
    for (let i = 0; i < n; i++) { const a = x0 + i * w, b = a + w, c = i % 2 ? c2 : c1, y2 = y - drop, e = z + d; tri(c, [a, y, z], [a, y2, e], [b, y2, e], [a, y, z], [b, y2, e], [b, y, z]); for (let j = 0; j < 5; j++) { const f = t => [a + w * t, y2 - .16 - Math.sin(t * Math.PI) * .1, e + .01], t0 = j / 5, t1 = (j + 1) / 5; tri(c, [a + w * t0, y2, e + .01], f(t0), f(t1), [a + w * t0, y2, e + .01], f(t1), [a + w * t1, y2, e + .01]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); B.geo(m.cloth, g); for (const x of [x0 + .1, x1 - .1]) B.bar(m.steel, [x, y - .9, z], [x, y - drop, z + d], .02, { tint: 0xe8e4da });
  };

  // ---- ground: parking lanes, pavements, bays, crossings
  for (let x = CITY[0]; x < CITY[1]; x += 39) { const w = Math.min(39, CITY[1] - x), c = x + w / 2; slab(m.asph, w, 2.6, c, .02, Z - 7.7); slab(m.asph, w, 2.8, c, .02, Z + 7.8); slab(m.pave, w, KN - F + .4, c, .15, (F - .4 + KN) / 2, { tint: 0xf3d9cc }); slab(m.pave, w, 4, c, .15, KS + 2.05, { tint: 0xf3d9cc }); for (const z of [KN + .07, KS - .07]) B.box(m.conc, w, .2, .16, c, .07, z, { tint: 0xe6e0d2 }); }
  plat(CITY[0], CITY[1], F - .5, KN + .15, .15); plat(CITY[0], CITY[1], KS - .15, KS + 4.05, .15);
  const cross = [1100, 1230, 1360], nearX = (x, d) => cross.some(c => Math.abs(x - c) < d);
  for (let x = CITY[0] + 6; x < CITY[1] - 6; x += 6.2) if (!nearX(x, 12)) for (const s of [-1, 1]) B.box(white, .1, .01, 2.3, x, .032, Z + s * 7.75);
  for (const cx of cross) for (const s of [-1, 1]) { for (let i = -5; i <= 5; i++) B.box(white, 2.6, .01, .55, cx + s * 5, .036, Z + i * 1.12); B.box(white, .45, .01, 6, cx + s * 7.6, .036, Z - s * 3.2); }

  // ---- hotels
  const spots = []; { let x = CITY[0] + 3, k = 0; while (x < CITY[1] - 16) { const w = [24, 27, 21, 26, 30, 20, 25, 28, 24, 23, 29, 25, 22, 28, 26, 24, 22, 28][k % 18]; hotel(x, x + w, HOTELS[k % HOTELS.length], k); x += w + (k % 3 === 2 ? 4.6 : 1.1); k++; } }
  function hotel(x0, x1, [name, cafe, col, trim, acc, style, floors, aw, sg], id) {
    const w = x1 - x0, cx = (x0 + x1) / 2, D = 17, G = 4.3, fh = 3.25, H = G + floors * fh, zb = F - D, wc = { tint: col }, tc = { tint: trim }, ac = { tint: acc }, curve = style === 'curve', R = curve ? 4.2 : 0, left = id % 2, rl = left ? R : 0, rq = left ? 0 : R; colliders.push({ x0, x1, y0: 0, y1: H, z0: zb, z1: F });
    if (curve) { // streamlined: ribbon windows between smooth bands, sun shades running round the corner
      const ring = (o, y0, y1, mat, t, top, z = zb) => put(prism(foot(x0, x1, z, F, rl, rq, o), y0, y1, top), mat, t); ring(0, 0, G - .35, st, tc, false);
      for (let f = 0; f < floors; f++) {
        const y = G + f * fh, wh = fh - 1.3; ring(0, y - .35, y + .95, st, wc, true); put(prism(foot(x0 + .35, x1 - .35, zb, F - .35, rl ? rl - .35 : 0, rq ? rq - .35 : 0), y + .95, y + .95 + wh, false), rib); ring(.75, y + fh - .42, y + fh - .28, pt, tc, true, zb + 5); for (const q of [.12, .36, .6]) ring(.025, y + q, y + q + .09, pt, ac, false);
        for (let q = x0 + (rl ? R : 1.2); q < x1 - (rq ? R : .8); q += 1.55) B.box(pt, .07, wh, .08, q, y + .95 + wh / 2, F - .33, { tint: 0xf4f1e8 }); const cX = left ? x0 + R : x1 - R; for (let q = 0; q <= 5; q++) { const a = (left ? Math.PI / 2 : 0) + q * Math.PI / 10; B.box(pt, .07, wh, .08, cX + Math.cos(a) * (R - .33), y + .95 + wh / 2, F - R + Math.sin(a) * (R - .33), { ry: -a, tint: 0xf4f1e8 }); }
      }
      ring(0, H - .35, H + 1, st, wc, true); ring(.12, H + .92, H + 1.08, pt, tc, true);
      const px = left ? x1 - 3.1 : x0 + 3.1; B.box(st, 2.1, H + 5.6, 2.4, px, (H + 5.6) / 2, F - .3, wc); for (let i = 0; i < 4; i++) B.box(pt, 2.4 - i * .42, .22, 2.7 - i * .42, px, H + 5.7 + i * .22, F - .3, i % 2 ? ac : tc); for (const s of [-1, 1]) B.box(pt, .12, H + 4, .1, px + s * .8, (H + 4) / 2 + 1, F + .93, ac); neon(name, 1.15, Math.min(H + 1, name.length * 1.2), acc, { v: 1 }).position.set(px, H * .5 + 4.2, F + 1.06);
    } else {
      const holes = [], bays = Math.round((w - 3) / 3.1), bw = (w - 2.2) / bays, mid = (bays - 1) / 2, ww = { brow: 1.75, arch: 1.25, balcony: 1.9 }[style], wh = style === 'balcony' ? 2.2 : 1.65;
      for (let f = 0; f < floors; f++) for (let b = 0; b < bays; b++) if (!(style === 'brow' && Math.abs(b - mid) < .6)) holes.push([1.1 + bw * (b + .5) - ww / 2, G + f * fh + (style === 'balcony' ? .15 : .85), ww, wh]);
      const nD = Math.max(3, Math.round((w - 2) / 3.6)), dw = (w - 1.4) / nD; for (let b = 0; b < nD; b++) { const d = b === nD >> 1; holes.push([.7 + dw * b + .25, d ? .15 : .7, dw - .5, d ? 2.95 : 2.4]); }
      const g = wall(w, H + 1, holes, .32); g.translate(x0, 0, F); put(g, st, wc);
      for (const [a, b, c, d] of holes) {
        const X = x0 + a + c / 2; glass(X, b + d / 2, c, d, F - .31, 0, b < G - 1); if (b < G - .5) continue; B.box(pt, c + .22, .09, .2, X, b - .04, F + .05, tc);
        if (style === 'arch') { B.geo(pt, new THREE.RingGeometry(c / 2 + .02, c / 2 + .22, 18, 1, 0, Math.PI), X, b + d, F + .04, tc); B.geo(pt, new THREE.CircleGeometry(c / 2 + .02, 18, 0, Math.PI), X, b + d, F + .02, ac); for (const s of [-1, 1]) B.box(m.clap, .42, d, .06, X + s * (c / 2 + .27), b + d / 2, F + .05, ac); }
        if (rnd() < .17 && style !== 'balcony') { B.box(m.metal, .7, .42, .5, X, b + .24, F + .06, { tint: 0xe6e3da }); for (let q = 0; q < 5; q++) B.box(m.matte, .6, .018, .01, X, b + .1 + q * .07, F + .315, { tint: 0x55585a }); } // air conditioner
      }
      for (const s of [-1, 1]) { const sh = []; for (let f = 0; f < floors; f++) for (let b = 0; b < 4; b++) sh.push([1.6 + b * 3.9, G + f * fh + .85, 1.2, 1.5]); const q = wall(D, H + 1, sh, .28); q.rotateY(s * Math.PI / 2); q.translate(s > 0 ? x1 : x0, 0, s > 0 ? F : zb); put(q, st, wc); for (const [a, b, c, d] of sh) glass(s > 0 ? x1 - .27 : x0 + .27, b + d / 2, c, d, s > 0 ? F - a - c / 2 : zb + a + c / 2, s * Math.PI / 2); }
      B.box(st, w - .1, H + .95, .1, cx, (H + .95) / 2, zb + .05, wc); B.box(m.conc, w - .1, .3, D - .1, cx, H - .1, F - D / 2, { tint: 0xd8d2c4 });
      if (style === 'brow') { // shades over each floor, a fluted centre and a stepped crown
        const c = bw * 1.24; for (let f = 0; f < floors; f++) { const y = G + f * fh + 2.62; for (const s of [-1, 1]) { put(prism(foot(s > 0 ? cx + c / 2 : x0 + .15, s > 0 ? x1 - .15 : cx - c / 2, F - .1, F + .72, s < 0 ? .5 : 0, s > 0 ? .5 : 0), y, y + .13), pt, tc); B.box(pt, w / 2 - c / 2, .12, .04, cx + s * (w / 2 + c / 2) / 2, y - 1.98, F + .02, ac); } }
        B.box(st, c, H + 2.6 - G, .5, cx, (H + 2.6 + G) / 2, F + .1, tc); for (let i = -2; i <= 2; i++) B.box(pt, .16, H - G + 2, .12, cx + i * c * .17, G + (H - G + 2) / 2 + .6, F + .4, i ? wc : ac); for (let i = 0; i < 3; i++) B.box(st, c + (2 - i) * 2.6, .75, .7 - i * .12, cx, H + 1.2 + i * .7, F - .1, i % 2 ? tc : wc); for (const s of [-1, 1]) B.geo(pt, new THREE.TorusGeometry(.36, .08, 8, 26), cx + s * w * .38, H + .5, F + .04, ac);
      } else if (style === 'balcony') for (const [a, b, c, d] of holes) {
        if (b < G - 1) continue; const X = x0 + a + c / 2, wt = { tint: 0xfaf8f0 }; put(prism(foot(X - 1.42, X + 1.42, F - .05, F + 1.15, .4, .4), b - .3, b - .1), pt, tc); for (const y of [.12, .34, .56, .78, .98]) B.box(pt, 2.5, .035, .035, X, b - .1 + y, F + 1.08, y > .9 ? tc : wt); for (const s of [-1, 0, 1]) B.box(pt, .04, 1, .04, X + s * 1.22, b + .4, F + 1.08, wt); for (const s of [-1, 1]) for (const y of [.34, .66, .98]) B.box(pt, .035, .035, 1.05, X + s * 1.32, b - .1 + y, F + .55, wt);
        if (rnd() < .3) shrub.push([X + rr(-.9, .9), b + .05, F + .7, rr(.25, .4)]); if (rnd() < .25) B.box(m.cloth, .7, .8, .02, X + rr(-.6, .6), b + .5, F + 1.12, { tint: pick([0xe2566a, 0x3f9cb4, 0xf2c23a, 0xffffff]) });
      }
      B.box(pt, w + .5, .16, .7, cx, G - .3, F + .15, tc); B.box(pt, w + .3, .12, .5, cx, H + 1.02, F - .12, tc); for (const s of [-1, 1]) B.box(pt, .4, .12, D, cx + s * (w / 2 - .06), H + 1.02, F - D / 2, tc);
      if (style === 'arch') for (let i = 0; i < Math.round(w / .42); i++) B.geo(m.paint, new THREE.CylinderGeometry(.2, .2, 1.3, 8), x0 + .2 + i * .42, H + 1.25, F + .15, { rx: 1.05, tint: pick([0xc8643c, 0xb8552f, 0xd4784a]) });
      if (sg === 'fin') { const h = H - G + 2.4, X = x0 + 1.2, n = neon(name, 1, Math.min(h - 1.4, name.length * 1.05), acc, { v: 1 }); B.box(pt, .22, h, 1.7, X, G + h / 2 + .6, F + .95, tc); n.rotation.y = Math.PI / 2; n.position.set(X + .16, G + h / 2 + .6, F + .98); const n2 = n.clone(); n2.rotation.y = -Math.PI / 2; n2.position.x = X - .16; scene.add(n2); }
      else { const L = Math.min(w * .62, name.length * 1.45), n = neon(name, L, L * .156 * Math.max(1, 8 / name.length), acc); n.position.set(cx, H + 2.35, F - .5); for (const s of [-1, -.33, .33, 1]) B.bar(m.steel, [cx + s * L * .47, H + .6, F - .66], [cx + s * L * .47, H + 3, F - .66], .035, { tint: 0x6f7478 }); }
    }
    // roof: plant, stair house, flag
    B.box(m.metal, 2.2, 1.3, 1.6, cx + rr(-4, 4), H + .8, F - rr(6, 12), { tint: 0xcfd2cf }); B.box(st, 3.4, 2.7, 3.8, cx + rr(-3, 3), H + 1.4, F - rr(9, 13), wc); if (id % 3 === 1) { const X = cx + w * .3; B.bar(m.steel, [X, H, F - 3], [X, H + 6, F - 3], .05); B.box(m.cloth, 1.7, 1, .02, X + .85, H + 5.4, F - 3, { ry: .2, tint: acc }); }
    // café: canopy, terrace, tables
    const a0 = x0 + (rl ? R : .5), a1 = x1 - (rq ? R : .5); if (curve) { const n = Math.round((a1 - a0) / 3.4), q = (a1 - a0) / n; for (let i = 0; i < n; i++) { glass(a0 + q * (i + .5), 1.85, q - .3, 3, F + .02, 0, 1); B.box(pt, .18, 3.3, .14, a0 + q * i, 1.75, F + .05, ac); } }
    awning(a0, a1, 3.72, F + .02, 2.5, .85, aw); const cs = neon(cafe, Math.min(6.4, cafe.length * .46), .95, acc, { it: 1 }); cs.position.set(cx + (id % 2 ? 4 : -4), 4.42, F + .58);
    const cA = pick([aw, acc, 0xf2c23a, 0x2f8f8c]); for (let q = x0 + 2.2; q < x1 - 1.6; q += rr(2.9, 3.5)) { if (Math.abs(q - cx) < 1.5) continue; const z = F + 3.9 + rr(-.15, .35); smash.add('table', q, z, 0, { tint: rnd() < .5 ? 0xffffff : cA }); const n = rnd() < .6 ? 2 : 3; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rr(-.3, .3) + .8; smash.add('chair', q + Math.sin(a) * .78, z + Math.cos(a) * .78, a + Math.PI, { tint: cA }); if (rnd() < .4) spots.push([q + Math.sin(a) * .78, z + Math.cos(a) * .78, a + Math.PI]); } if (rnd() < .72) smash.add('cafeumb', q + .02, z + .5, rnd(), { tint: rnd() < .7 ? aw : 0xfaf3e2 }); }
    for (let q = x0 + 1; q < x1 - 1; q += 1.55) { if (Math.abs(q - cx) < 1.7) continue; if (rnd() < .55) smash.add('planter', q, F + 5.75, 0, { tint: rnd() < .5 ? 0xf5f0e4 : trim }); else if (rnd() < .5) smash.add('rail', q, F + 5.75, 0); } for (const s of [-1, 1]) smash.add('pot', cx + s * 1.5, F + .75, rnd() * 6, { tint: pick([0xc9704a, 0xf2ece0, acc]), s: 1.25 }); if (id % 2) smash.add('aframe', cx + 1.9, F + 6.3, .3); if (id % 4 === 2) for (let i = 0; i < 4; i++) smash.add('crate', x1 - 2 - i * .8, F + 6.3, 0, { tint: [0xf08a1c, 0xe8483a, 0x9ac43a, 0xf4d24a][i] });
    for (const s of [-1, 1]) B.sph(globe, .16, cx + s * 1.7, 2.6, F + .3); for (let q = x0 + 2; q < x1; q += 4.2) B.sph(globe, .09, q, 2.95, F + 2.3);
  }

  // ---- kerbside
  for (let q = CITY[0] + 9; q < CITY[1] - 6; q += 6.2) if (!nearX(q, 11)) { smash.add('meter', q, KN - .55, Math.PI); if (rnd() < .6) smash.add('meter', q, KS + .55, 0); }
  for (let q = CITY[0] + 14; q < CITY[1] - 22; q += 31) { smash.add('bin', q, KN - 1, 0, { tint: 0x2f8f8c }); smash.add('bin', q + 11, KS + 1, 0, { tint: 0x2f8f8c }); smash.add('bench', q + 6, KS + 3.1, Math.PI, { tint: pick([0x3f9c94, 0xf4efe2, 0xe88a6c]) }); if (rnd() < .6) for (let i = 0; i < 3; i++) smash.add('news', q + 18 + i * .52, KN - .9, Math.PI, { tint: [0xd8432e, 0x2f6fae, 0xf2c23a][i] }); if (rnd() < .5) for (let i = 0; i < 4; i++) smash.add('bike', q + 3 + i * .7, KN - 1.3, .25, { tint: pick([0xf08a9c, 0x4fb8b0, 0xf2c23a, 0xffffff, 0x2f6fae]) }); }
  // lamp posts with two white globes, and strings of flags over the road
  const gm = { tint: 0x3f7f78 }; const pools = []; let nL = 0; for (let q = CITY[0] + 12; q < CITY[1]; q += 26, nL++) for (const z of [KN - .35, KS + .35]) { B.cyl(m.steel, .055, .085, 5, q, 2.6, z, { ...gm, seg: 10 }); B.cyl(m.steel, .16, .2, .5, q, .35, z, { ...gm, seg: 12 }); B.bar(m.steel, [q - .62, 4.95, z], [q + .62, 4.95, z], .035, gm); for (const e of [-.62, .62]) B.sph(globe, .22, q + e, 5.2, z); colliders.push({ x0: q - .1, x1: q + .1, y0: 0, y1: 5, z0: z - .1, z1: z + .1, thin: 1 }); pools.push([q, z]); if (nL % 2) B.box(m.cloth, .62, 1.5, .02, q + .42, 3.7, z, { tint: pick([0xe2566a, 0x2f9c94, 0xf2b52a]) }); }
  for (const bx of [1046, 1100, 1168, 1230, 1300, 1360, 1428]) { const n = 34, at = i => { const t = i / n; return [bx + Math.sin(t * 3) * .4, 7.4 - Math.sin(t * Math.PI) * 1.3, lerp(F + .2, KS + 1.4, t)]; }; B.bar(m.steel, [bx, 0, KS + 1.4], [bx, 7.5, KS + 1.4], .05, { tint: 0xe8e4da }); for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); B.bar(m.matte, a, b, .008, { tint: 0xf0ede4, seg: 3 }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], a[1], a[2] + .1, b[0], b[1], b[2] - .1, (a[0] + b[0]) / 2 + rr(-.1, .1), (a[1] + b[1]) / 2 - .52, (a[2] + b[2]) / 2], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2)); g.computeVertexNormals(); B.geo(m.cloth, g, 0, 0, 0, { tint: [0xe2445a, 0xf2b52a, 0x2f9cc4, 0x3fa35c, 0xf07a2c, 0xc83f8c][i % 6] }); } }

  { // warm pools of light on the ground under every lamp, after dark
    const pm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, map: canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (let i = 0; i <= 10; i++) { const u = i / 10, k = (1 - u) ** 1.15; g.addColorStop(u, `rgb(${255 * k | 0},${186 * k | 0},${104 * k | 0})`); } c.fillStyle = '#000'; c.fillRect(0, 0, w, w); c.fillStyle = g; c.fillRect(0, 0, w, w); }) });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(19, 19).rotateX(-Math.PI / 2), pm, pools.length), M = new THREE.Matrix4(); pools.forEach(([x, z], i) => im.setMatrixAt(i, M.makeTranslation(x, .19, z))); im.frustumCulled = false; im.userData.noAO = true; im.renderOrder = 3; scene.add(im); night.push([{ set emissiveIntensity(v) { pm.opacity = v; im.visible = v > .01; } }, 0, .62]);
  }

  // ---- park: stone wall, winding path, picnic tables
  const path = q => 171 + Math.sin(q * .035) * 7 + Math.sin(q * .011) * 5;
  for (let q = CITY[0] + 2; q < CITY[1] - 2; q += 1.56) if (Math.abs((q - 1100 + 650) % 65 - 32) < 27) smash.add('wall', q, 134.2, 0, { y: terrain(q, 134.2) - .02 });
  { const P = [], N = [], T = [], w = 1.9; for (let q = CITY[0]; q < CITY[1]; q += 2) { const v = [[q, path(q) - w], [q, path(q) + w], [q + 2, path(q + 2) + w], [q + 2, path(q + 2) - w]].map(([X, Q]) => [X, terrain(X, Q) + .05, Q]); for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...v[i]); N.push(0, 1, 0); T.push(v[i][0], v[i][2]); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); B.geo(m.pathM, g, 0, 0, 0, { tint: 0xf2d6c6 }); }
  for (let i = 0; i < 26; i++) { const q = rr(995, 1480), z = rr(139, 160), a = rnd() * 3; smash.add('picnic', q, z, a, { tint: pick([0xc79a66, 0xb98a58, 0x4fa39a]) }); if (rnd() < .7) smash.add('bbq', q + 2.6, z + rr(-1, 1), a); if (rnd() < .7) smash.add('cooler', q - 1.7, z + rr(-1, 1), a, { tint: pick([0x2fa3b8, 0xd8382c, 0xf2f0ea]) }); }
  for (let i = 0; i < 12; i++) { const q = 1000 + i * 40; smash.add('bin', q, path(q) - 2.7, 0, { tint: 0x2f8f8c }); smash.add('notice', q + 14, path(q + 14) + 2.9, Math.PI, { tint: pick([0x2f6fae, 0x2f8f8c, 0xe2566a]) }); smash.add('bench', q + 22, path(q + 22) + 2.7, Math.PI, { tint: 0xc79a66 }); if (i % 3 === 1) smash.add('stall', q + 8, path(q + 8) + 4.4, Math.PI, { tint: pick([0xf2b52a, 0xe2566a, 0x2f9c94]) }); }
  // tall palms: a row on each kerb, loose groups in the grass
  for (let q = CITY[0] + 5; q < CITY[1]; q += 13) { if (nearX(q, 8)) continue; palms.push([q, .1, KN - .75, rr(.95, 1.2)]); palms.push([q + 6, .1, KS + 1.9, rr(.95, 1.3)]); }
  for (let i = 0; i < 150; i++) { const q = rr(990, 1486), z = rr(137, 188); if (Math.abs(z - path(q)) > 3) palms.push([q, 0, z, rr(.8, 1.4)]); }
  for (let i = 0; i < 90; i++) { const q = rr(985, 1490), z = path(q) + (rnd() < .5 ? -1 : 1) * rr(2.6, 5); shrub.push([q, terrain(q, z), z, rr(.5, 1.1)]); }
  return { spots, path };
}
