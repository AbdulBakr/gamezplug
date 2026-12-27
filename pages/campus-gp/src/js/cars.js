// The electric Formula cars: an open-wheel body lofted from cross sections, wings, halo, driver and four turning wheels.
import * as THREE from "three";
import { hook, glowMaterial } from "./materials.js";

export const LIVERIES = [
  { id: "green", name: "Niner green", main: "#00694a", trim: "#c4af6c", dark: "#0c1512", glow: "#7dffb0", helmet: "#f4f1e6" },
  { id: "gold", name: "Gold rush", main: "#b09a58", trim: "#00573a", dark: "#14110a", glow: "#ffd766", helmet: "#00573a" },
  { id: "white", name: "Quartz white", main: "#eef0ec", trim: "#00573a", dark: "#121816", glow: "#8affc4", helmet: "#b09a58" },
  { id: "black", name: "Ore black", main: "#141b20", trim: "#c9b571", dark: "#07090b", glow: "#ffe08a", helmet: "#c9b571" },
];
export const RIVALS = [
  { name: "Volta", number: 7, main: "#c22a2a", trim: "#ffffff", dark: "#170c0c", glow: "#ff7a5c", helmet: "#ffd23c" },
  { name: "Ampère", number: 18, main: "#1f56c4", trim: "#ffd23c", dark: "#0b1020", glow: "#6cb4ff", helmet: "#ffffff" },
  { name: "Ohm", number: 24, main: "#ef7a1a", trim: "#16181c", dark: "#120d08", glow: "#ffb35c", helmet: "#16181c" },
  { name: "Faraday", number: 52, main: "#6b34b8", trim: "#52e0d0", dark: "#110a1c", glow: "#c79bff", helmet: "#52e0d0" },
  { name: "Joule", number: 86, main: "#dfe3e6", trim: "#e0387a", dark: "#14161a", glow: "#ff8fbe", helmet: "#e0387a" },
];

class B { // body faces with a colour each
  p = []; n = []; c = []; i = []; k = new THREE.Color();
  add(g, hex, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) { const q = g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))), o = this.p.length / 3, P = q.attributes.position, N = q.attributes.normal; this.k.set(hex); for (let j = 0; j < P.count; j++) { this.p.push(P.getX(j), P.getY(j), P.getZ(j)); this.n.push(N.getX(j), N.getY(j), N.getZ(j)); this.c.push(this.k.r, this.k.g, this.k.b); } if (q.index) for (const j of q.index.array) this.i.push(o + j); else for (let j = 0; j < P.count; j++) this.i.push(o + j); return this; }
  box(x, y, z, w, h, d, hex, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), hex, { x, y, z, ...o }); }
  bar(a, b, t, hex, flat = 1) { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), g = new THREE.BoxGeometry(t, L, t * flat); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); return this.add(g, hex, { x: A.x + d.x / 2, y: A.y + d.y / 2, z: A.z + d.z / 2 }); }
  /** A skin through cross sections [z, y centre, half width, half height, squareness]. paint(section, angle) gives the colour. */
  loft(S, paint, M = 20) {
    const rows = S.map(([z, y, w, h, e]) => Array.from({ length: M + 1 }, (_, j) => { const a = (j / M) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 2 / e; return [Math.sign(c) * Math.abs(c) ** q * w, y + Math.sign(s) * Math.abs(s) ** q * h, z]; })), g = new THREE.BufferGeometry(), pos = [], idx = [];
    rows.forEach((r) => r.forEach((v) => pos.push(...v))); for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal, o = this.p.length / 3; for (let i = 0; i < S.length; i++) for (let j = 0; j <= M; j++) { const at = i * (M + 1) + j; if (j === M) { const f = i * (M + 1), x = N.getX(at) + N.getX(f), y = N.getY(at) + N.getY(f), z = N.getZ(at) + N.getZ(f), l = Math.hypot(x, y, z) || 1; N.setXYZ(at, x / l, y / l, z / l); N.setXYZ(f, x / l, y / l, z / l); } }
    this.p.push(...pos); this.n.push(...N.array); for (let i = 0; i < S.length; i++) for (let j = 0; j <= M; j++) { this.k.set(paint(i, (j / M) * 360)); this.c.push(this.k.r, this.k.g, this.k.b); } for (const j of idx) this.i.push(o + j);
    for (const [i, s] of [[0, 1], [S.length - 1, -1]]) { const b = this.p.length / 3; this.k.set(paint(i, 270)); for (const v of [[0, S[i][1], S[i][0]], ...rows[i]]) { this.p.push(...v); this.n.push(0, 0, -s); this.c.push(this.k.r, this.k.g, this.k.b); } for (let j = 1; j <= M; j++) s > 0 ? this.i.push(b, b + j + 1, b + j) : this.i.push(b, b + j, b + j + 1); } return this;
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
export const FRONT = -1.72, REAR = 1.62, TRACK = 0.86;

function shell(L) {
  const b = new B(), { main: m, trim: t, dark: d } = L, sub = (s, n) => { const o = []; for (let i = 0; i < s.length - 1; i++) for (let k = 0; k < n; k++) o.push(s[i].map((v, j) => { const q = k / n; return v + (s[i + 1][j] - v) * q * q * (3 - 2 * q) * 0.5 + (s[i + 1][j] - v) * q * 0.5; })); o.push(s.at(-1)); return o; };
  // nose, tub and engine cover (batteries and motor here)
  const S = sub([[-2.72, 0.26, 0.07, 0.05, 2.4], [-2.45, 0.29, 0.13, 0.085, 2.6], [-1.75, 0.37, 0.2, 0.15, 3], [-0.95, 0.42, 0.28, 0.23, 3.2], [-0.3, 0.43, 0.35, 0.27, 3.4], [0.3, 0.43, 0.37, 0.27, 3.4]], 4);
  b.loft(S, (i, a) => (a > 185 && a < 355 ? d : a > 62 && a < 118 && i < 15 ? t : m));
  const E = sub([[0.34, 0.62, 0.17, 0.36, 2.6], [0.62, 0.63, 0.2, 0.4, 2.5], [1.1, 0.55, 0.17, 0.31, 2.4], [1.7, 0.44, 0.11, 0.18, 2.3], [2.15, 0.38, 0.06, 0.09, 2.2]], 4); b.loft(E, (i, a) => (a > 70 && a < 110 ? t : a > 190 && a < 350 ? d : m)); b.loft([[0.3, 0.86, 0.1, 0.09, 2.6], [0.36, 0.86, 0.115, 0.105, 2.6], [0.6, 0.86, 0.1, 0.1, 2.4]], () => d, 14); b.box(0, 0.86, 1.25, 0.018, 0.34, 1.1, m, { rx: 0.18 });
  for (const k of [-1, 1]) { // side pods, undercut, with an inlet and a gold flank line
    const P = sub([[-0.28, 0.42, 0.2, 0.17, 4], [0.15, 0.42, 0.25, 0.18, 3.6], [0.8, 0.38, 0.2, 0.15, 3], [1.55, 0.3, 0.08, 0.09, 2.6]], 4), q = new B(); q.loft(P, (i, a) => { const out = k > 0 ? a < 24 || a > 336 : a > 156 && a < 204; return out ? t : a > 200 && a < 340 ? d : m; }, 24); const g = q.done(), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const z = A.getZ(i), f = Math.min(1, Math.max(0, (z + 0.3) / 1.85)); A.setX(i, A.getX(i) + k * (0.56 - 0.36 * f * f)); }
    const o = b.p.length / 3; b.p.push(...A.array); b.n.push(...g.attributes.normal.array); b.c.push(...g.attributes.color.array); for (const j of g.index.array) b.i.push(o + j); b.box(k * 0.56, 0.44, -0.295, 0.32, 0.24, 0.02, "#050606");
    b.box(k * 0.58, 0.075, 0.35, 0.62, 0.03, 1.9, d); b.box(k * 0.9, 0.12, 0.3, 0.02, 0.1, 1.5, t); // floor and its edge
    for (const [z, yo] of [[FRONT, 0.33], [REAR, 0.33]]) { const r = z > 0 ? 0.13 : 0.2, i = z > 0 ? 1 : -1; for (const [yi, yh, dz] of [[0.42, 0.43, 0.26], [0.42, 0.43, -0.26], [0.22, 0.2, 0.3], [0.22, 0.2, -0.3]]) b.bar([k * r, yi, z + dz], [k * (TRACK - 0.13), yh, z], 0.028, "#15191a", 2); b.bar([k * r, 0.5, z + 0.05], [k * (TRACK - 0.13), 0.24, z + 0.05], 0.03, "#2a2f30"); b.add(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 14), "#1a1e1f", { x: k * (TRACK - 0.16), y: yo, z, rz: Math.PI / 2 }); }
    // front wing: three planes and an end plate
    for (let e = 0; e < 3; e++) b.box(k * 0.5, 0.115 + e * 0.05, -2.62 + e * 0.17, 0.82, 0.016, 0.2, e === 1 ? t : e ? m : d, { rx: 0.1 + e * 0.16, rz: k * -0.03 }); b.box(k * 0.92, 0.19, -2.5, 0.02, 0.22, 0.62, m); b.bar([k * 0.07, 0.27, -2.58], [k * 0.09, 0.13, -2.6], 0.03, d);
    // rear wing plates and mirrors
    b.box(k * 0.56, 0.74, 2.14, 0.022, 0.62, 0.62, m); b.box(k * 0.572, 0.62, 2.14, 0.006, 0.07, 0.6, t); b.bar([k * 0.09, 0.42, 1.95], [k * 0.09, 0.9, 2.1], 0.025, d, 4); b.bar([k * 0.34, 0.62, -0.42], [k * 0.52, 0.74, -0.46], 0.018, d); b.box(k * 0.56, 0.76, -0.46, 0.16, 0.08, 0.05, m);
    // halo
    b.bar([k * 0.29, 0.7, 0.34], [k * 0.29, 0.94, 0.12], 0.05, d); for (let e = 0; e < 6; e++) { const A2 = (q2) => { const a = (q2 / 6) * (Math.PI / 2); return [k * 0.29 * Math.cos(a), 0.94 + 0.015 * q2 / 6, 0.12 - 0.62 * Math.sin(a)]; }; b.bar(A2(e), A2(e + 1), 0.05, d); }
  }
  b.bar([0, 0.955, -0.5], [0, 0.62, -0.72], 0.045, d); b.box(0, 0.95, 2.1, 1.12, 0.025, 0.34, m, { rx: -0.14 }); b.box(0, 1.03, 2.32, 1.12, 0.022, 0.18, t, { rx: -0.5 }); b.box(0, 0.5, 2.12, 1.1, 0.02, 0.18, d, { rx: -0.2 }); b.box(0, 0.12, 2.0, 0.92, 0.02, 0.6, d, { rx: -0.32 }); for (let i = -2; i <= 2; i++) b.box(i * 0.2, 0.17, 2.05, 0.015, 0.16, 0.5, d);
  b.add(new THREE.CylinderGeometry(0.27, 0.25, 0.12, 20), "#060707", { y: 0.665, z: -0.14, sz: 1.5 }); // cockpit opening
  b.add(new THREE.SphereGeometry(0.165, 18, 14), L.helmet, { y: 0.83, z: 0.02, sz: 1.12 }); b.add(new THREE.SphereGeometry(0.168, 18, 8, 0, Math.PI * 2, 1.25, 0.42), "#0a0f14", { y: 0.83, z: -0.012, sz: 1.12 }); b.add(new THREE.CapsuleGeometry(0.19, 0.2, 4, 10), t, { y: 0.6, z: 0.08, rz: Math.PI / 2, sy: 1, sz: 0.8 });
  b.add(new THREE.TorusGeometry(0.115, 0.022, 6, 18), "#101314", { y: 0.7, z: -0.36, rx: -0.3, sy: 0.75 }); return b.done();
}
function wheelGeo(wide, trim) {
  const b = new B(), r = 0.335, w = wide, pts = [[0.19, -w / 2 + 0.02], [r - 0.045, -w / 2], [r - 0.008, -w / 2 + 0.05], [r, 0], [r - 0.008, w / 2 - 0.05], [r - 0.045, w / 2], [0.19, w / 2 - 0.02]].map(([x, y]) => new THREE.Vector2(x, y)); b.add(new THREE.LatheGeometry(pts, 28), "#101112", { rz: Math.PI / 2 });
  for (const k of [-1, 1]) { b.add(new THREE.RingGeometry(r - 0.075, r - 0.052, 28), "#d9c46c", { x: k * (w / 2 + 0.002), ry: k * Math.PI / 2 }); b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 24), "#1c2022", { x: k * (w / 2 - 0.05), rz: Math.PI / 2 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box(k * (w / 2 - 0.035), Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.015, 0.19, 0.045, "#8c9394", { rx: a }); } b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), trim, { x: k * (w / 2 - 0.02), rz: Math.PI / 2 }); } return b.done();
}
function decal(text, fg, bg, w = 256, h = 128) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d"); if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill(); } g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; let s = h * 1.02; do { g.font = `800 ${s}px "Big Shoulders Display", "Arial Narrow", sans-serif`; s -= 3; } while (g.measureText(text).width > w * 0.86); g.fillText(text, w / 2, h * 0.55); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export class Car {
  constructor(scene, L, { env, number = 35, ghost = false, team = "49ERS RACING EV" } = {}) {
    this.scene = scene; this.L = L; this.group = new THREE.Group(); this.tilt = new THREE.Group(); this.group.add(this.tilt); this.trash = []; const keep = (x) => (this.trash.push(x), x);
    this.mat = keep(ghost ? glowMaterial("#8fe8c0", 0.55, { transparent: true, opacity: 0.22, depthWrite: false }) : hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.12, envMap: env, envMapIntensity: 1.35 }), null, "car"));
    this.body = new THREE.Mesh(keep(shell(L)), this.mat); this.tilt.add(this.body); this.body.castShadow = !ghost; this.body.receiveShadow = !ghost;
    this.wheels = []; for (const [z, w] of [[FRONT, 0.29], [REAR, 0.37]]) { const g = keep(wheelGeo(w, L.trim)); for (const k of [-1, 1]) { const steer = new THREE.Group(), m = new THREE.Mesh(g, this.mat); steer.position.set(k * TRACK, 0.335, z); steer.add(m); m.castShadow = !ghost; this.group.add(steer); this.wheels.push({ steer, m, front: z < 0 }); } }
    if (!ghost) {
      this.glow = keep(glowMaterial(L.glow, 1.4)); this.tail = keep(glowMaterial("#ff2a1a", 1.2)); const add = (g, m, x, y, z) => { const q = new THREE.Mesh(keep(g), m); q.position.set(x, y, z); this.tilt.add(q); return q; };
      add(new THREE.BoxGeometry(0.1, 0.17, 0.03), this.tail, 0, 0.33, 2.2); for (const k of [-1, 1]) { add(new THREE.BoxGeometry(0.02, 0.3, 0.03), this.tail, k * 0.56, 0.78, 2.46); add(new THREE.BoxGeometry(0.012, 0.022, 1.1), this.glow, k * 0.81, 0.45, 0.25); } add(new THREE.BoxGeometry(0.05, 0.05, 0.03), this.glow, 0, 0.99, 0.28);
      const flat = (t, w, h, x, y, z, rx, ry) => { const m = keep(hook(new THREE.MeshStandardMaterial({ map: keep(t), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }), null, "decal")), q = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), m); q.rotation.order = "YXZ"; q.position.set(x, y, z); q.rotation.set(rx, ry, 0); this.tilt.add(q); };
      const num = decal(String(number), "#ffffff", L.dark); flat(num, 0.3, 0.17, 0, 0.532, -1.78, -Math.PI / 2 - 0.12 + 0.24, 0); for (const k of [-1, 1]) flat(num, 0.42, 0.24, k * 0.58, 0.84, 2.12, 0, k * Math.PI / 2); flat(decal(team, L.trim === "#ffffff" ? "#111" : "#fff", null, 1024, 128), 1.06, 0.15, 0, 0.84, 2.3, 0, 0);
    }
    this.spin = 0; this.steerA = 0; scene.add(this.group);
  }
  /** v m/s, steer -1 to 1, brake 0 to 1, boost 0 to 1, night 0 to 1. */
  animate(dt, { v = 0, steer = 0, brake = 0, boost = 0, lock = 0 }) { this.spin -= (v / 0.335) * dt * (1 - lock); this.steerA += (steer * 0.36 - this.steerA) * Math.min(1, dt * 14); for (const w of this.wheels) { w.m.rotation.x = this.spin; if (w.front) w.steer.rotation.y = -this.steerA; } if (this.tail) { this.tail.color.set("#ff2a1a").multiplyScalar(0.7 + brake * 7); this.glow.color.set(this.L.glow).multiplyScalar(0.9 + boost * 5); } }
  at(x, y, z, out) { return this.tilt.localToWorld(out.set(x, y, z)); }
  dispose() { this.scene.remove(this.group); for (const t of this.trash) t.dispose(); }
}
