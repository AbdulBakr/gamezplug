// The electric Formula cars. One set of shapes serves every car; a number on each vertex says what it is made of, and one
// shader paints it: livery, carbon, rubber, metal, with a clear coat that mirrors the sky, the road and the lamps.
import * as THREE from "three";
import { hook, glowMaterial, U } from "./materials.js";

export const LIVERIES = [
  { id: "green", name: "Niner green", main: "#00694a", trim: "#c4af6c", dark: "#0c1512", glow: "#7dffb0", helmet: "#f4f1e6" },
  { id: "gold", name: "Gold rush", main: "#b09a58", trim: "#00573a", dark: "#14110a", glow: "#ffd766", helmet: "#00573a" },
  { id: "white", name: "Quartz white", main: "#eef0ec", trim: "#00573a", dark: "#121816", glow: "#8affc4", helmet: "#b09a58" },
  { id: "black", name: "Ore black", main: "#141b20", trim: "#c9b571", dark: "#07090b", glow: "#ffe08a", helmet: "#c9b571" },
];
export const RIVALS = [
  { name: "Volta", guard: 0.9, slip: 0.5, number: 7, main: "#c22a2a", trim: "#ffffff", dark: "#170c0c", glow: "#ff7a5c", helmet: "#ffd23c" },
  { name: "Ampère", guard: 0.35, slip: 0.2, number: 18, main: "#1f56c4", trim: "#ffd23c", dark: "#0b1020", glow: "#6cb4ff", helmet: "#ffffff" },
  { name: "Ohm", guard: 0.4, slip: 1, number: 24, main: "#ef7a1a", trim: "#16181c", dark: "#120d08", glow: "#ffb35c", helmet: "#16181c" },
  { name: "Faraday", guard: 1.3, slip: 0.45, number: 52, main: "#6b34b8", trim: "#52e0d0", dark: "#110a1c", glow: "#c79bff", helmet: "#52e0d0" },
  { name: "Joule", guard: 0.2, slip: 0.6, number: 86, main: "#dfe3e6", trim: "#e0387a", dark: "#14161a", glow: "#ff8fbe", helmet: "#e0387a" },
];

const PAINT = 0, LIVERY = 1, TRIM = 2, DARK = 3, CARBON = 4, RUBBER = 5, METAL = 6, SUIT = 7, HELMET = 8, VISOR = 9, HOLE = 10, RIM = 11, SCREEN = 12;
export const FRONT = -1.72, REAR = 1.62, TRACK = 0.86;
const TAU = Math.PI * 2, v3 = (a) => new THREE.Vector3(...a);

class B { // faces, each with what it is made of
  p = []; n = []; m = []; i = []; constructor(fine = 1) { this.fine = fine; }
  add(g, id, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    const q = g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))), o = this.p.length / 3, P = q.attributes.position, N = q.attributes.normal;
    for (let j = 0; j < P.count; j++) { this.p.push(P.getX(j), P.getY(j), P.getZ(j)); this.n.push(N.getX(j), N.getY(j), N.getZ(j)); this.m.push(id); } if (q.index) for (const j of q.index.array) this.i.push(o + j); else for (let j = 0; j < P.count; j++) this.i.push(o + j); return this;
  }
  box(x, y, z, w, h, d, id, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), id, { x, y, z, ...o }); }
  /** A round or flattened rod: suspension arms, stays. */
  rod(a, b, r, id, flat = 1) { const A = v3(a), d = v3(b).sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), this.fine < 1 ? 5 : 10, 1, true); g.scale(1, 1, flat); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return this.add(g, id, { x: A.x + d.x / 2, y: A.y + d.y / 2, z: A.z + d.z / 2 }); }
  tube(pts, r, id, n = 40) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v3)), Math.round(n * this.fine), r, this.fine < 1 ? 6 : 10), id); }
  /** A skin over rings of points; caps: [first, last] materials or null. */
  skin(rows, id, caps = [null, null], turn = false) {
    const M = rows[0].length - 1, pos = rows.flat(2), idx = []; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; turn ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; for (let i = 0; i < rows.length; i++) { const a = i * (M + 1), b = a + M, q = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, q.x, q.y, q.z); N.setXYZ(b, q.x, q.y, q.z); } this.add(g, id);
    [[0, 1], [rows.length - 1, -1]].forEach(([r, s], c) => { if (caps[c] === null) return; const R = rows[r], mid = [0, 1, 2].map((k) => R.slice(0, M).reduce((t, v) => t + v[k], 0) / M), h = new THREE.BufferGeometry(), I = []; h.setAttribute("position", new THREE.Float32BufferAttribute([mid, ...R].flat(), 3)); for (let j = 1; j <= M; j++) (s > 0) !== turn ? I.push(0, j + 1, j) : I.push(0, j, j + 1); h.setIndex(I); h.computeVertexNormals(); this.add(h, caps[c]); }); return this;
  }
  /** A body through cross sections [z, x, y, half width, half height, squareness, undercut], smoothed between them. */
  loft(S, id, caps, M, n, k = 1) {
    if (this.fine < 1) { M = 2 * Math.round(M * this.fine / 2); n = Math.max(1, Math.round(n * this.fine)); }
    const at = (i) => S[Math.max(0, Math.min(S.length - 1, i))], out = []; for (let i = 0; i < S.length - 1; i++) for (let q = 0; q < n || (i === S.length - 2 && q === n); q++) { const u = q / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u))); }
    return this.skin(out.map(([z, x, y, w, h, e, cut = 0]) => Array.from({ length: M + 1 }, (_, j) => { const a = (j / M) * TAU, c = Math.cos(a), s = Math.sin(a), q = 2 / e, low = Math.max(0, -s); return [k * x + Math.sign(c) * Math.abs(c) ** q * w - k * cut * low * (k * c > 0 ? 1 : 0.3), y + Math.sign(s) * Math.abs(s) ** q * h, z]; })), id, caps);
  }
  /** A wing: an upside-down aerofoil through stations [x, y, z of the leading edge, chord, angle]. */
  foil(S, id, thick = 0.09, camber = 0.07, M = 18) {
    if (this.fine < 1) { M = 10; S = S.filter((_, i) => i % 2 === 0 || i === S.length - 1); }
    return this.skin(S.map(([x, y, z, c, a]) => Array.from({ length: M + 1 }, (_, j) => { const q = (j / M) * TAU, u = 0.5 + 0.5 * Math.cos(q), t = Math.sin(q) * thick * Math.sqrt(Math.max(0, u)) * (1.35 - u) * 1.4, v = -camber * 4 * u * (1 - u) + t, C = Math.cos(a), D = Math.sin(a); return [x, y + c * (u * D + v * C), z + c * (u * C - v * D)]; })), id, [id, id], true);
  }
  /** A flat panel cut from an outline in z and y, standing at x. */
  plate(x, id, draw, t = 0.012, lean = 0) { const s = new THREE.Shape(); draw(s); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: this.fine === 1, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: this.fine < 1 ? 4 : 10 }); g.rotateY(-Math.PI / 2); return this.add(g, id, { x: x + t / 2, rz: lean }); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("aM", new THREE.Float32BufferAttribute(this.m, 1)); g.setIndex(this.i); return g; }
}

function shell(fine) {
  const b = new B(fine);
  // nose and tub, the cover over battery and motor, and the tail that carries the wing
  b.loft([[-2.7, 0, 0.225, 0.05, 0.022, 2.4], [-2.62, 0, 0.235, 0.085, 0.042, 2.6], [-2.3, 0, 0.285, 0.12, 0.078, 2.7], [-1.72, 0, 0.37, 0.165, 0.13, 2.9], [-1.05, 0, 0.43, 0.235, 0.19, 3.1], [-0.5, 0, 0.45, 0.31, 0.225, 3.4], [0.0, 0, 0.455, 0.335, 0.235, 3.6], [0.4, 0, 0.45, 0.33, 0.235, 3.4]], LIVERY, [LIVERY, null], 36, 5);
  b.loft([[0.4, 0, 0.45, 0.33, 0.235, 3.4], [0.9, 0, 0.41, 0.235, 0.2, 3], [1.45, 0, 0.36, 0.14, 0.15, 2.7], [1.95, 0, 0.33, 0.09, 0.1, 2.5], [2.16, 0, 0.33, 0.07, 0.075, 2.5]], LIVERY, [null, CARBON], 32, 5);
  b.loft([[0.42, 0, 0.865, 0.075, 0.055, 2.3], [0.28, 0, 0.86, 0.088, 0.07, 2.3], [0.262, 0, 0.855, 0.1, 0.085, 2.3], [0.3, 0, 0.82, 0.118, 0.13, 2.3], [0.5, 0, 0.71, 0.175, 0.235, 2.3], [0.9, 0, 0.64, 0.185, 0.235, 2.3], [1.35, 0, 0.53, 0.13, 0.2, 2.2], [1.8, 0, 0.42, 0.07, 0.13, 2.1], [2.02, 0, 0.37, 0.035, 0.07, 2]], LIVERY, [HOLE, LIVERY], 32, 4);
  b.plate(0, LIVERY, (s) => { s.moveTo(0.95, 0.8); s.quadraticCurveTo(1.25, 0.815, 1.5, 0.82); s.lineTo(1.66, 0.8); s.quadraticCurveTo(1.72, 0.62, 1.75, 0.46); s.lineTo(0.95, 0.72); }, 0.012);
  // cockpit: a padded rim, the hole, the driver at a wheel with a display
  const rim = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; rim.push([Math.cos(a) * 0.232, 0.688 + (Math.sin(a) > 0 ? 0.06 * Math.sin(a) : 0), -0.18 + Math.sin(a) * 0.42]); } b.tube(rim, 0.03, SUIT + 0.25, 60); b.add(new THREE.CircleGeometry(0.235, 28).rotateX(-Math.PI / 2), HOLE, { y: 0.684, z: -0.18, sz: 1.78 });
  b.add(new THREE.SphereGeometry(0.15, 32, 24), HELMET, { y: 0.835, z: 0.02, sx: 0.94, sy: 1.02, sz: 1.14 }); b.add(new THREE.SphereGeometry(0.1535, 32, 12, Math.PI * 0.12, Math.PI * 0.76, 1.22, 0.46).rotateY(Math.PI), VISOR, { y: 0.838, z: 0.012, sx: 0.94, sy: 1.02, sz: 1.14 }); b.add(new THREE.TorusGeometry(0.098, 0.026, 8, 24).rotateX(Math.PI / 2), CARBON, { y: 0.715, z: 0.03 });
  b.add(new THREE.CapsuleGeometry(0.12, 0.2, 6, 14).rotateZ(Math.PI / 2), SUIT, { y: 0.63, z: 0.08, sz: 0.9 });
  b.plate(0, CARBON, (s) => { s.absellipse(0, 0, 0.1, 0.068, 0, TAU); }, 0.018); { const n = b.p.length / 3; const last = b.m.length; let from = last; while (from > 0 && b.m[from - 1] === CARBON) from--; for (let j = from; j < n; j++) { const X = b.p[j * 3], Y = b.p[j * 3 + 1], Z = b.p[j * 3 + 2], nx = b.n[j * 3], ny = b.n[j * 3 + 1], nz = b.n[j * 3 + 2], c = Math.cos(-0.5), d = Math.sin(-0.5); b.p[j * 3] = Z; b.p[j * 3 + 1] = 0.725 + Y * c - X * d; b.p[j * 3 + 2] = -0.375 + Y * d + X * c; b.n[j * 3] = nz; b.n[j * 3 + 1] = ny * c - nx * d; b.n[j * 3 + 2] = ny * d + nx * c; } for (let j = 0; j < b.i.length; j += 3) if (b.i[j] >= from) { const q = b.i[j]; b.i[j] = b.i[j + 1]; b.i[j + 1] = q; } }
  b.box(0, 0.737, -0.362, 0.07, 0.034, 0.01, SCREEN, { rx: -0.5 });
  // the halo, in one curve, and the little camera on the hoop
  b.tube([[0.29, 0.67, 0.4], [0.3, 0.8, 0.3], [0.285, 0.915, 0.12], [0.235, 0.945, -0.16], [0.13, 0.95, -0.4], [0, 0.95, -0.475], [-0.13, 0.95, -0.4], [-0.235, 0.945, -0.16], [-0.285, 0.915, 0.12], [-0.3, 0.8, 0.3], [-0.29, 0.67, 0.4]], 0.026, CARBON, 64); b.rod([0, 0.945, -0.47], [0, 0.6, -0.7], 0.022, CARBON, 1.6);
  b.box(0, 0.985, 0.36, 0.24, 0.026, 0.07, TRIM); b.rod([0, 0.93, 0.38], [0, 0.98, 0.36], 0.016, CARBON, 2);

  for (const k of [-1, 1]) {
    // side pods: an inlet with a lip, a deep undercut, and the waist towards the rear wheels
    b.loft([[-0.12, 0.49, 0.5, 0.14, 0.085, 4], [-0.3, 0.5, 0.505, 0.165, 0.11, 4.4]], HOLE, [HOLE, null], 28, 1, k);
    b.loft([[-0.3, 0.5, 0.505, 0.165, 0.11, 4.4, 0.0], [-0.325, 0.5, 0.505, 0.18, 0.124, 4.4, 0.0], [-0.28, 0.5, 0.5, 0.2, 0.14, 4.4, 0.02], [0.05, 0.515, 0.475, 0.225, 0.165, 4, 0.1], [0.55, 0.47, 0.44, 0.215, 0.17, 3.4, 0.13], [1.0, 0.35, 0.39, 0.165, 0.14, 2.9, 0.08], [1.45, 0.2, 0.33, 0.09, 0.09, 2.5, 0.02], [1.7, 0.13, 0.31, 0.05, 0.06, 2.3, 0]], LIVERY, [null, LIVERY], 32, 5, k);
    // floor, seen from above: wide in the middle, narrow at the wheels, with a raised edge
    { const s = new THREE.Shape(); s.moveTo(0.1, 0.85); s.lineTo(0.42, 0.72); s.quadraticCurveTo(0.8, 0.5, 0.84, 0.1); s.lineTo(0.84, -0.85); s.quadraticCurveTo(0.82, -1.14, 0.6, -1.24); s.lineTo(0.5, -1.95); s.lineTo(0.1, -1.95); const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1, curveSegments: 10 }); g.rotateX(-Math.PI / 2); if (k < 0) { g.scale(-1, 1, 1); const P = g.attributes.position, N = g.attributes.normal; for (let j = 0; j < P.count; j += 3) for (const A of [P, N]) for (let c = 0; c < 3; c++) { const q = A.getComponent(j, c); A.setComponent(j, c, A.getComponent(j + 1, c)); A.setComponent(j + 1, c, q); } } b.add(g, CARBON, { y: 0.065 }); }
    b.plate(k * 0.84, TRIM, (s) => { s.moveTo(-0.05, 0.075); s.lineTo(0.05, 0.15); s.lineTo(0.62, 0.15); s.quadraticCurveTo(0.8, 0.14, 0.86, 0.075); }, 0.012); for (let e = 0; e < 3; e++) b.plate(k * (0.3 + e * 0.14), CARBON, (s) => { s.moveTo(-0.92 + e * 0.05, 0.08); s.quadraticCurveTo(-0.8 + e * 0.05, 0.15, -0.5, 0.2 - e * 0.02); s.lineTo(-0.3, 0.2 - e * 0.02); s.lineTo(-0.24, 0.08); }, 0.008, k * 0.12);
    // wishbones, push rods, track rods; brake drums
    for (const z of [FRONT, REAR]) { const f = z < 0, r = f ? 0.14 : 0.11, out = TRACK - 0.12; for (const [yi, yh, dz] of [[0.43, 0.45, 0.3], [0.43, 0.45, -0.22], [0.27, 0.22, 0.32], [0.27, 0.22, -0.26]]) b.rod([k * r, yi, z + dz], [k * out, yh, z + dz * 0.12], 0.011, CARBON, 2.6); b.rod([k * r, 0.47, z + (f ? 0.1 : -0.1)], [k * out, 0.24, z], 0.013, METAL); b.rod([k * r, 0.33, z + 0.16], [k * out, 0.33, z + 0.13], 0.01, CARBON, 2); b.add(new THREE.CylinderGeometry(0.185, 0.185, 0.13, 24).rotateZ(Math.PI / 2), CARBON, { x: k * (TRACK - (f ? 0.13 : 0.17)), y: 0.335, z }); }
    // front wing: four blades that sweep back and curl up to a shaped end plate
    for (let e = 0; e < 4; e++) { const S = [], ids = [CARBON, LIVERY, LIVERY, TRIM]; for (let i = 0; i <= 12; i++) { const u = i / 12, x = lerp(e ? 0.13 : 0.0, 0.915, u); S.push([k * x, 0.085 + e * 0.032 + 0.05 * u ** 5 + (e ? 0.02 * (1 - u) ** 2 : 0) * e, -2.74 + e * 0.115 + 0.2 * u * u, lerp(0.165, 0.13, u), 0.03 + e * 0.17 * (1 - 0.35 * (1 - u))]); } if (k < 0) S.reverse(); b.foil(S, ids[e] === LIVERY ? PAINT : ids[e], 0.08, 0.06, 14); }
    b.plate(k * 0.92, PAINT, (s) => { s.moveTo(-2.6, 0.05); s.lineTo(-2.06, 0.05); s.quadraticCurveTo(-2.0, 0.1, -2.03, 0.17); s.lineTo(-2.09, 0.27); s.quadraticCurveTo(-2.12, 0.29, -2.17, 0.285); s.quadraticCurveTo(-2.4, 0.24, -2.58, 0.13); s.quadraticCurveTo(-2.62, 0.09, -2.6, 0.05); }, 0.012, k * -0.06); b.plate(k * 0.075, CARBON, (s) => { s.moveTo(-2.66, 0.1); s.lineTo(-2.42, 0.12); s.lineTo(-2.34, 0.25); s.lineTo(-2.6, 0.24); }, 0.01);
    // rear wing end plates, cut away at the bottom, with slots; the stay; mirrors on arms
    b.plate(k * 0.575, LIVERY, (s) => { s.moveTo(1.93, 0.6); s.quadraticCurveTo(1.86, 0.8, 1.9, 1.0); s.quadraticCurveTo(1.92, 1.06, 2.0, 1.065); s.lineTo(2.4, 1.08); s.quadraticCurveTo(2.47, 1.07, 2.47, 1.0); s.lineTo(2.44, 0.7); s.quadraticCurveTo(2.36, 0.52, 2.3, 0.42); s.lineTo(2.08, 0.42); s.quadraticCurveTo(1.98, 0.46, 1.93, 0.6); }, 0.014);
    b.plate(k * 0.08, CARBON, (s) => { s.moveTo(1.9, 0.36); s.lineTo(2.08, 0.36); s.quadraticCurveTo(2.1, 0.7, 2.2, 0.875); s.lineTo(2.1, 0.87); s.quadraticCurveTo(1.94, 0.7, 1.9, 0.36); }, 0.012);
    b.rod([k * 0.3, 0.64, -0.5], [k * 0.53, 0.735, -0.5], 0.008, CARBON, 2.4); b.add(new THREE.SphereGeometry(1, 16, 12), PAINT, { x: k * 0.6, y: 0.765, z: -0.5, sx: 0.095, sy: 0.042, sz: 0.05 }); b.box(k * 0.6, 0.765, -0.452, 0.15, 0.052, 0.012, METAL + 0.25);
  }
  // rear wing: a dipped main plane and a flap; beam wing; diffuser with fences; the crash box
  const span = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(-1 + (2 * i) / n)); b.foil(span(14, (u) => [u * 0.57, 0.86 + 0.05 * Math.abs(u) ** 3, 1.93, 0.34, 0.16]), CARBON, 0.09, 0.09); b.foil(span(14, (u) => [u * 0.57, 0.945 + 0.02 * Math.abs(u) ** 3, 2.22, 0.25, 0.78]), PAINT, 0.07, 0.05); b.foil(span(10, (u) => [u * 0.57, 0.52, 2.06, 0.18, 0.4]), CARBON, 0.08, 0.06);
  b.skin([0, 0.25, 0.5, 0.75, 1].map((u) => { const z = 1.6 + u * 0.72, y = 0.07 + 0.2 * u * u; return [[-0.5, y, z], [0.5, y, z], [0.5, y + 0.014, z], [-0.5, y + 0.014, z], [-0.5, y, z]]; }), CARBON, [null, CARBON]); for (const x of [-0.49, -0.3, -0.12, 0.12, 0.3, 0.49]) b.plate(x, CARBON, (s) => { s.moveTo(1.7, 0.05); s.quadraticCurveTo(2.05, 0.07, 2.31, 0.17); s.lineTo(2.31, 0.27); s.quadraticCurveTo(2.0, 0.14, 1.7, 0.08); }, 0.008); b.box(0, 0.33, 2.22, 0.1, 0.12, 0.14, CARBON);
  return b.done();
}
const lerp = (a, b, t) => a + (b - a) * t;
function wheelGeo(w, fine) {
  const b = new B(), h = w / 2, tyre = [[0.226, -h + 0.028], [0.245, -h + 0.01], [0.275, -h], [0.302, -h + 0.006], [0.321, -h + 0.022], [0.331, -h + 0.048], [0.335, -h + 0.085], [0.335, 0], [0.335, h - 0.085], [0.331, h - 0.048], [0.321, h - 0.022], [0.302, h - 0.006], [0.275, h], [0.245, h - 0.01], [0.226, h - 0.028]].map(([x, y]) => new THREE.Vector2(x, y)); b.add(new THREE.LatheGeometry(tyre, fine < 1 ? 26 : 48).rotateZ(Math.PI / 2), RUBBER);
  for (const k of [-1, 1]) { const g = new THREE.LatheGeometry([[0.228, 0.022], [0.212, 0.03], [0.2, 0.046], [0.14, 0.04], [0.075, 0.052], [0.05, 0.036], [0.0001, 0.036]].map(([x, y]) => new THREE.Vector2(x, h - y)), fine < 1 ? 20 : 40); g.rotateZ(-Math.PI / 2); if (k < 0) g.rotateY(Math.PI); b.add(g, RIM); b.add(new THREE.CylinderGeometry(0.024, 0.03, 0.04, 6).rotateZ(Math.PI / 2), TRIM, { x: k * (h - 0.026) }); } return b.done();
}
const SHAPES = {}; // shared by every car, kept for the life of the page
const shapes = (fine) => (SHAPES[fine] ??= { body: shell(fine), front: wheelGeo(0.29, fine), rear: wheelGeo(0.375, fine), ground: new THREE.PlaneGeometry(2.7, 6.2).rotateX(-Math.PI / 2) });

const PAINTWORK = /* glsl */ `
varying vec3 vP; varying float vM; uniform vec3 uMain, uTrim, uDark, uHelm, uLit; uniform float uFade, uSpin, uHeat, uWet, uNight; uniform sampler2D uNoise; uniform vec3 uSkyTop, uSkyMid, uHorizon, uSunCol; uniform vec4 uCar; uniform vec2 uBeamDir;
float mRough, mMetal, mCoat; vec3 mGlow;
float cut(float d) { float w = fwidth(d) + 1e-5; return smoothstep(-w, w, d); }
vec3 livery(vec3 p) {
  float ax = abs(p.x); vec3 c = uMain, pin = mix(uTrim, vec3(1.0), 0.55);
  // a sweep along the flank: dark below, a trim band over it, a pin line over that
  float f = 0.30 + 0.085 * smoothstep(-2.4, -0.4, p.z) + 0.05 * sin((p.z + 0.3) * 1.5) * smoothstep(-0.6, 0.2, p.z) - 0.10 * smoothstep(0.9, 1.9, p.z);
  float h = p.y - f; c = mix(c, pin, cut(0.046 - abs(h - 0.012)) * cut(h - 0.045)); c = mix(uTrim, c, cut(h - 0.045)); c = mix(uDark, c, cut(h));
  // the stripe over the nose, and the hoop behind the driver
  float w = mix(0.035, 0.105, smoothstep(-2.7, -0.6, p.z)), top = cut(p.y - f - 0.045) * (1.0 - cut(p.z + 0.3)); c = mix(c, pin, top * cut(w + 0.017 - ax)); c = mix(c, uMain * 0.75, top * cut(w + 0.008 - ax)); c = mix(c, uTrim, top * cut(w - ax));
  // three slashes on the cover and on the wing's end plates
  float d = p.z - (p.y - 0.5) * 0.75; if (p.z > 0.5 && p.y > 0.5) { float a = d - (ax > 0.4 ? 2.25 : 1.12), q = abs(fract(a / 0.1) - 0.5), w = fwidth(d) * 10.0 + 1e-4; if (a > 0.0 && a < 0.3) c = mix(c, uTrim, 1.0 - smoothstep(0.25 - w, 0.25 + w, q)); }
  // shut lines and fasteners
  float seam = min(min(abs(p.z + 0.62), abs(p.z + 1.98)), abs(p.z - 0.62 - (p.y - 0.5) * 0.3)); if (ax < 0.45 || p.z > 0.0) c *= 1.0 - 0.55 * (1.0 - smoothstep(0.0015, 0.0015 + fwidth(p.z) , seam)) * step(p.z, 1.5);
  return c;
}
vec3 material(vec3 p) {
  float id = floor(vM + 0.01), n = texture2D(uNoise, p.zy * 0.9 + p.x * 0.7).r; mRough = 0.3; mMetal = 0.0; mCoat = 1.0; mGlow = vec3(0.0);
  float grime = smoothstep(0.34, 0.08, p.y) * (0.35 + 0.5 * n);
  if (id < 0.5) { mMetal = 0.25; return mix(uMain, vec3(0.05), grime * 0.4); }
  if (id < 1.5) { mMetal = 0.25; return mix(livery(p), vec3(0.05), grime * 0.4); }
  if (id < 2.5) { mMetal = 0.3; return uTrim; }
  if (id < 3.5) return uDark;
  if (id < 4.5) { // carbon: a twill weave that melts into its average with distance
    vec2 q = (abs(p.y) > 0.0 ? vec2(p.x + p.y * 0.8, p.z + p.y * 0.4) : p.xz) * 105.0; float a = step(0.5, fract((floor(q.x) + floor(q.y)) * 0.25)), g = mix(abs(fract(q.x) - 0.5), abs(fract(q.y) - 0.5), a), far = smoothstep(0.25, 0.9, max(fwidth(q.x), fwidth(q.y)));
    mRough = 0.6; mCoat = 0.3; return vec3(0.014, 0.0145, 0.015) * mix(0.55 + 1.5 * a + (0.5 - g) * 0.8, 1.5, far); }
  if (id < 5.5) { // tyre: scrubbed tread, a coloured band and lettering-like dashes on the wall
    float r = length(p.yz), an = atan(p.y, p.z); mCoat = 0.0; mRough = 0.86; vec3 c = vec3(0.017) * (0.7 + 0.7 * n); float tread = smoothstep(0.328, 0.334, r); c = mix(c, vec3(0.036, 0.034, 0.033) * (0.7 + 0.7 * texture2D(uNoise, vec2(an * 0.6, p.x * 2.0)).r), tread); mRough += 0.08 * tread;
    float arc = mix(smoothstep(0.35, 0.4, abs(sin(an))), 0.72, uSpin); c = mix(c, uTrim * 0.85, cut(0.0045 - abs(r - 0.288)) * arc * (1.0 - tread)); float txt = cut(0.009 - abs(r - 0.262)) * (1.0 - smoothstep(0.35, 0.4, abs(sin(an)))) * step(0.4, fract(an * 11.0)); return mix(c, vec3(0.5), txt * (1.0 - uSpin) * 0.8); }
  if (id < 6.5) { mMetal = 1.0; mRough = vM > 6.1 ? 0.06 : 0.28; mCoat = 0.0; return vec3(0.62, 0.65, 0.68); }
  if (id < 7.5) { mCoat = 0.0; mRough = 0.92; return vM > 7.1 ? vec3(0.03) : mix(uDark, uTrim, cut(0.05 - abs(abs(p.x) - 0.17))); }
  if (id < 8.5) { vec3 q = p - vec3(0.0, 0.835, 0.02); float s = abs(q.x); vec3 c = uHelm; c = mix(c, uMain, cut(0.045 - s) * cut(q.y - 0.02)); c = mix(c, uTrim, cut(0.01 - abs(s - 0.054)) * cut(q.y - 0.02)); c = mix(c, uDark, cut(-q.y - 0.075 + q.z * 0.2)); c = mix(c, uTrim, cut(0.012 - abs(q.y + 0.062 - q.z * 0.2))); mRough = 0.2; return c; }
  if (id < 9.5) { mRough = 0.05; mCoat = 2.2; return vec3(0.012, 0.012, 0.016); }
  if (id < 10.5) { mCoat = 0.0; mRough = 1.0; return vec3(0.004); }
  if (id < 11.5) { // rim: nine swept spokes over a hot disc; they smear into one another at speed
    float r = length(p.yz), a = atan(p.y, p.z) * sign(p.x) + r * 2.6, s = abs(fract(a * 9.0 / 6.2831853) - 0.5) * 2.0, w = fwidth(s) + 0.01, wide = mix(0.62, 0.34, smoothstep(0.05, 0.2, r)), spoke = mix(1.0 - smoothstep(wide - w, wide + w, s), wide, uSpin * 0.7); spoke = max(spoke, max(cut(r - 0.203), cut(0.066 - r)));
    mMetal = 0.85 * spoke; mRough = mix(0.8, 0.26, spoke); mCoat = 0.5 * spoke; mGlow = vec3(1.3, 0.16, 0.012) * uHeat * uHeat * (1.0 - spoke) * smoothstep(0.1, 0.125, r) * smoothstep(0.185, 0.165, r); vec3 c = mix(vec3(0.012), vec3(0.17, 0.18, 0.19), spoke); return mix(c, uTrim, cut(0.0035 - abs(r - 0.209))); }
  vec2 q = vec2(p.x / 0.035, (p.y - 0.737) / 0.017); mCoat = 0.4; mGlow = mix(vec3(0.02, 0.05, 0.04), uLit * 1.4, step(abs(q.y), 0.3) * step(-0.7, q.x) * step(q.x, 0.45)); return vec3(0.01);
}
/** What the lacquer mirrors: sky over a dark line of trees over the road, the sun, and the lamps going by at night. */
vec3 mirror(vec3 rd) {
  vec3 s = mix(uHorizon, uSkyMid, smoothstep(0.0, 0.3, rd.y)); s = mix(s, uSkyTop, smoothstep(0.25, 0.9, rd.y)); float a = atan(rd.x, rd.z), tree = 0.05 + 0.09 * texture2D(uNoise, vec2(a * 0.35 + uCar.x * 0.004, 0.3)).r; s = mix(s, vec3(0.035, 0.05, 0.03) * (1.0 - 0.7 * uNight), 1.0 - smoothstep(tree - 0.012, tree + 0.012, rd.y)); s = mix(vec3(0.05, 0.052, 0.055) * (1.0 - 0.6 * uNight), s, smoothstep(-0.03, 0.0, rd.y));
  s += uSunCol * (1.0 - uNight) * (1.0 - uWet) * (pow(max(dot(rd, uSunDir), 0.0), 900.0) * 60.0 + pow(max(dot(rd, uSunDir), 0.0), 60.0) * 0.8); if (uNight > 0.0) { float ph = fract(uCar.x / 34.0) * 34.0; for (int i = 0; i < 2; i++) { vec3 l = normalize(vec3(uBeamDir.x * (float(i) * 34.0 - ph), 7.0, uBeamDir.y * (float(i) * 34.0 - ph))); s += vec3(1.0, 0.82, 0.55) * uNight * pow(max(dot(rd, l), 0.0), 90.0) * 7.0; } } return s;
}`;
function carMaterial(L, env) {
  const own = { uMain: { value: new THREE.Color(L.main) }, uTrim: { value: new THREE.Color(L.trim) }, uDark: { value: new THREE.Color(L.dark) }, uHelm: { value: new THREE.Color(L.helmet) }, uLit: { value: new THREE.Color(L.glow) }, uSpin: { value: 0 }, uHeat: { value: 0 }, uFade: { value: 1 } };
  const m = hook(new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.9 }), (sh) => {
    Object.assign(sh.uniforms, own); for (const k of ["uNight", "uWet", "uCar", "uBeamDir"]) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aM; varying vec3 vP; varying float vM;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position; vM = aM;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <fog_pars_fragment>", "#include <fog_pars_fragment>\n" + PAINTWORK)
      .replace("#include <color_fragment>", "if (uFade < 0.99 && uFade <= fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard; diffuseColor.rgb = material(vP);").replace("#include <roughnessmap_fragment>", "float roughnessFactor = mRough;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = mMetal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += mGlow;")
      .replace("#include <opaque_fragment>", `outgoingLight += diffuseColor.rgb * uNight * 0.09; if (mCoat > 0.0) { vec3 wn = inverseTransformDirection(normal, viewMatrix), vd = normalize(vFogPos - cameraPosition); if (uWet > 0.0) { vec4 q = texture2D(uNoise, vP.xz * 1.7 + vP.y * 1.3 + vec2(0.0, uCar.x * 0.002)); wn = normalize(wn + (vec3(q.b, q.a, q.r) - 0.5) * 0.35 * uWet); }
        float fr = 0.07 + 0.93 * pow(1.0 - clamp(dot(-vd, wn), 0.0, 1.0), 5.0); outgoingLight = outgoingLight * (1.0 - fr * min(mCoat, 1.0) * 0.7) + mirror(reflect(vd, wn)) * fr * mCoat; }
      #include <opaque_fragment>`);
  }, "car"); m.userData.own = own; return m;
}
/** The dark under a car: it grounds it where the shadow map is coarse, and when there is no sun at all. */
const under = () => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: "varying vec2 vQ; void main() { vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `varying vec2 vQ; float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; } void main() { float a = 0.72 * smoothstep(0.38, -0.25, box(vQ - vec2(0.0, 0.35), vec2(0.5, 1.5), 0.2)); a = max(a, 0.4 * smoothstep(0.3, -0.1, box(vQ - vec2(0.0, -1.6), vec2(0.12, 1.0), 0.05))); a = max(a, 0.35 * smoothstep(0.25, -0.1, box(vQ - vec2(0.0, -2.55), vec2(0.85, 0.12), 0.05)));
    for (int i = 0; i < 2; i++) { float z = i == 0 ? ${FRONT.toFixed(2)} : ${REAR.toFixed(2)}; a = max(a, 0.85 * smoothstep(0.2, -0.06, box(vec2(abs(vQ.x) - ${TRACK.toFixed(2)}, vQ.y - z), vec2(0.13, 0.09), 0.04))); } gl_FragColor = vec4(vec3(0.004, 0.005, 0.007), a); }` });

function decal(text, fg, bg, w = 256, h = 128) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d"); if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill(); } g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; let s = h * 1.02; do { g.font = `800 ${s}px "Big Shoulders Display", "Arial Narrow", sans-serif`; s -= 3; } while (g.measureText(text).width > w * 0.86); g.fillText(text, w / 2, h * 0.55); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export class Car {
  constructor(scene, L, { env, number = 35, ghost = false, lite = false, team = "49ERS RACING EV" } = {}) {
    this.scene = scene; this.L = L; this.group = new THREE.Group(); this.tilt = new THREE.Group(); this.group.add(this.tilt); this.trash = []; const keep = (x) => (this.trash.push(x), x);
    this.mat = keep(ghost ? glowMaterial("#8fe8c0", 0.55, { transparent: true, opacity: 0.22, depthWrite: false }) : carMaterial(L, env)); const S = shapes(lite || ghost ? 0.5 : 1);
    this.body = new THREE.Mesh(S.body, this.mat); this.tilt.add(this.body); this.body.castShadow = !ghost; this.body.receiveShadow = !ghost;
    this.wheels = []; for (const [z, g] of [[FRONT, S.front], [REAR, S.rear]]) { for (const k of [-1, 1]) { const steer = new THREE.Group(), m = new THREE.Mesh(g, this.mat); steer.position.set(k * TRACK, 0.335, z); steer.add(m); m.castShadow = !ghost; this.group.add(steer); this.wheels.push({ steer, m, front: z < 0 }); } }
    if (!ghost) {
      const dark = new THREE.Mesh(S.ground, keep(under())); dark.position.y = 0.015; dark.renderOrder = 1; this.group.add(dark);
      this.glow = keep(glowMaterial(L.glow, 1.4)); this.tail = keep(glowMaterial("#ff2a1a", 1.2)); const add = (g, m, x, y, z) => { const q = new THREE.Mesh(keep(g), m); q.position.set(x, y, z); this.tilt.add(q); return q; };
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.07, 0.014, 0.02), this.tail, 0, 0.285 + i * 0.023, 2.295); for (const k of [-1, 1]) { add(new THREE.BoxGeometry(0.012, 0.2, 0.014), this.tail, k * 0.575, 0.88, 2.468); add(new THREE.BoxGeometry(0.008, 0.01, 0.62), this.glow, k * 0.853, 0.158, 0.31); } add(new THREE.BoxGeometry(0.05, 0.014, 0.012), this.glow, 0, 0.985, 0.32);
      const flat = (t, w, h, x, y, z, rx, ry, lit = 0.06) => { const m = keep(hook(new THREE.MeshStandardMaterial({ map: keep(t), emissive: "#ffffff", emissiveMap: t, emissiveIntensity: lit, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }), null, "decal")), q = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), m); q.rotation.order = "YXZ"; q.position.set(x, y, z); q.rotation.set(rx, ry, 0); this.tilt.add(q); };
      const num = decal(String(number), "#ffffff", L.dark), light = L.main === "#eef0ec" || L.main === "#dfe3e6", ink = light ? L.dark : "#ffffff"; flat(num, 0.2, 0.115, 0, 0.458, -1.95, -Math.PI / 2 + 0.23, Math.PI); for (const k of [-1, 1]) { flat(num, 0.3, 0.17, k * 0.586, 0.9, 2.12, 0, k * Math.PI / 2); flat(decal(team, ink, null, 1024, 128), 0.62, 0.075, k * 0.586, 0.765, 2.18, 0, k * Math.PI / 2); }
      flat(decal(team, ink, null, 1024, 128), 1.02, 0.115, 0, 0.98, 2.334, 0.79, 0, 0.45);
    }
    this.spin = 0; this.steerA = 0; scene.add(this.group);
  }
  /** v m/s, steer -1 to 1, brake 0 to 1, boost 0 to 1, night 0 to 1. */
  animate(dt, { v = 0, steer = 0, brake = 0, boost = 0, lock = 0 }) { const own = this.mat.userData.own; if (own) { own.uSpin.value = Math.min(1, Math.max(0, (v - 3) / 12)) * (1 - lock); own.uHeat.value += (brake * Math.min(1, v / 40) - own.uHeat.value) * Math.min(1, dt * (brake > 0.3 ? 2.2 : 0.7)); } this.spin -= (v / 0.335) * dt * (1 - lock); this.steerA += (steer * 0.36 - this.steerA) * Math.min(1, dt * 14); for (const w of this.wheels) { w.m.rotation.x = this.spin; if (w.front) w.steer.rotation.y = -this.steerA; } if (this.tail) { this.tail.color.set("#ff2a1a").multiplyScalar(0.7 + brake * 7); this.glow.color.set(this.L.glow).multiplyScalar(0.9 + boost * 5); } }
  /** How much of the car shows, 0 to 1: a car driven through thins out instead of filling the view. */
  fade(k) { const u = this.mat.userData.own; if (!u || u.uFade.value === k) return; u.uFade.value = k; this.group.visible = k > 0.02; const all = k > 0.6; for (const c of this.tilt.children) if (c !== this.body) c.visible = all; }
  at(x, y, z, out) { return this.tilt.localToWorld(out.set(x, y, z)); }
  dispose() { this.scene.remove(this.group); for (const t of this.trash) t.dispose(); }
}
