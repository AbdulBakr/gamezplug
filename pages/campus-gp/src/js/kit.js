// Building blocks: a mesh builder, the picture of every sign, and one material that knows brick, glass, concrete and lamps.
// Nothing is downloaded: every surface is worked out in the shader.
import * as THREE from "three";
import { U, hook } from "./materials.js";

U.uNight = { value: 0 }; U.uAtlas = { value: null }; U.uCrowd = { value: 0 };
export const FX = { PLAIN: 0, BRICK: 1, GLASS: 2, FINS: 3, WALL: 4, METAL: 5, GLOW: 6, SIGN: 7, LAMP: 8, SEATS: 9, PAVE: 10 };

// ---- signs ----
const GREEN = "#005035", GOLD = "#A49665", WHITE = "#ffffff", BLACK = "#101820", SAND = "#F1E6B2";
export const PANELS = [["49ERS RACING EV", GREEN, WHITE], ["CAMPUS GRAND PRIX", WHITE, GREEN], ["UNC CHARLOTTE", GOLD, BLACK], ["ALL ELECTRIC", GREEN, SAND], ["GO NINERS", WHITE, GREEN], ["YOUR SPONSOR HERE", BLACK, SAND], ["STUDENT BUILT", GREEN, WHITE], ["FULL CHARGE", SAND, GREEN]];
const CELLS = {}; let atlasDone;
/** Draws each text into a cell of one 2048 px picture. Call again once the lettering has loaded. */
export function drawAtlas(names) {
  const c = drawAtlas.c ??= Object.assign(document.createElement("canvas"), { width: 2048, height: 2048 }), g = c.getContext("2d"), all = [...PANELS, ...names.map((n) => [n, null, WHITE])];
  g.clearRect(0, 0, 2048, 2048);
  all.forEach(([t, bg, fg], i) => {
    const x = (i & 1) * 1024, y = (i >> 1) * 128; g.fillStyle = bg ?? "#14352a"; g.fillRect(x, y, 1024, 128); if (bg) { g.fillStyle = fg; g.globalAlpha = 0.9; for (const k of [0, 1, 2]) { g.beginPath(); g.moveTo(x + 18 + k * 26, y + 128); g.lineTo(x + 62 + k * 26, y); g.lineTo(x + 74 + k * 26, y); g.lineTo(x + 30 + k * 26, y + 128); g.fill(); } g.globalAlpha = 1; }
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; let s = bg ? 104 : 92; const W = bg ? 800 : 960; do { g.font = `800 ${s}px "Big Shoulders Display", "Arial Narrow", sans-serif`; s -= 4; } while (g.measureText(t).width > W && s > 20);
    g.fillText(t, x + (bg ? 576 : 512), y + 70); CELLS[t] = [x / 2048 + 0.002, 1 - (y + 127) / 2048, (x + 1022) / 2048, 1 - (y + 1) / 2048];
  });
  if (!atlasDone) { atlasDone = new THREE.CanvasTexture(c); atlasDone.anisotropy = 8; atlasDone.colorSpace = THREE.SRGBColorSpace; U.uAtlas.value = atlasDone; } atlasDone.needsUpdate = true;
}
export const cell = (t) => CELLS[t];

// ---- the material ----
export function campusMaterial({ sway = false, instanced = false, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side });
  return hook(m, (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute float fx; attribute vec2 fuv; varying float vFx; varying vec2 vF; varying vec3 vWN, vTint; ${instanced ? "attribute vec3 iTint;" : ""} uniform float uTime, uCrowd;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      vFx = fx; vF = fuv; vTint = ${instanced ? "iTint" : "vec3(1.0)"};
      ${sway === "tree" ? "{ vec3 o = instanceMatrix[3].xyz; float k = max(0.0, transformed.y - 2.0) * 0.012; transformed.x += sin(uTime * 1.1 + o.x * 0.2 + transformed.y * 0.5) * k; transformed.z += cos(uTime * 0.9 + o.z * 0.2) * k; }" : ""}
      ${sway === "crowd" ? "{ vec3 o = instanceMatrix[3].xyz; float p = fract(sin(dot(o.xz, vec2(12.9, 78.2))) * 437.5); transformed.y += abs(sin(uTime * (5.0 + 3.0 * p) + p * 40.0)) * 0.16 * step(0.45, p + uCrowd * 0.5); }" : ""}`)
      .replace("#include <fog_vertex>", `#include <fog_vertex>
      vWN = objectNormal;
      #ifdef USE_INSTANCING
        vWN = mat3(instanceMatrix) * vWN;
      #endif
      vWN = mat3(modelMatrix) * vWN;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform sampler2D uNoise, uAtlas; uniform float uNight, uTime, uCrowd; uniform vec3 uSkyTop, uSkyMid, uHorizon, uSunCol; varying float vFx; varying vec2 vF; varying vec3 vWN, vTint;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float ln(float x, float w) { float f = fwidth(x) + 1e-4, a = abs(fract(x - 0.5) - 0.5); return mix(1.0 - smoothstep(w - f * 0.5, w + f * 0.5, a), w * 2.0, smoothstep(0.35, 0.9, f)); }
      float bx(vec2 f, vec2 h, vec2 w) { return (1.0 - smoothstep(h.x - w.x, h.x + w.x, abs(f.x))) * (1.0 - smoothstep(h.y - w.y, h.y + w.y, abs(f.y))); }
      vec3 bricks(vec3 c, vec2 q) { vec2 b = q / vec2(0.44, 0.15); b.x += 0.5 * mod(floor(b.y), 2.0); float mo = max(ln(b.x, 0.03), ln(b.y, 0.08)); c *= 0.84 + 0.32 * h21(floor(b)) * (1.0 - smoothstep(0.4, 1.0, fwidth(b.y))) + 0.1 * smoothstep(0.4, 1.0, fwidth(b.y)); return mix(c, vec3(0.62, 0.57, 0.5), mo * 0.45); }`)
      .replace("#include <emissivemap_fragment>", `
      int k = int(vFx + 0.01); float sd = fract(vFx + 0.01) * 97.0; vec3 base = diffuseColor.rgb * vTint, em = vec3(0.0); vec3 V = normalize(vFogPos - cameraPosition), N = normalize(vWN), R = reflect(V, N);
      vec3 sky = mix(mix(uHorizon, uSkyMid, smoothstep(0.0, 0.3, abs(R.y))), uSkyTop, smoothstep(0.2, 0.9, abs(R.y))) + uSunCol * pow(max(dot(R, uSunDir), 0.0), 60.0) * 1.6; float fr = 0.16 + 0.75 * pow(1.0 - max(dot(-V, N), 0.0), 3.0);
      float grime = texture2D(uNoise, (vFogPos.xz + vFogPos.y * 1.3) * 0.03).r;
      if (k == 0) base *= 0.86 + 0.28 * grime;
      else if (k == 1) { vec2 c = vF / vec2(3.1, 3.9), f = fract(c) - 0.5, w = fwidth(c) + 1e-4, id = floor(c); base = bricks(base, vF) * (0.8 + 0.4 * grime);
        float far = smoothstep(0.3, 0.8, max(w.x, w.y)), sill = bx(f - vec2(0.0, 0.02), vec2(0.33, 0.37), w), win = bx(f, vec2(0.27, 0.31), w), bar = max(1.0 - smoothstep(0.012, 0.012 + w.x, abs(f.x)), 1.0 - smoothstep(0.012, 0.012 + w.y, abs(f.y - 0.08))); sill = mix(sill, 0.42, far); win = mix(win * (1.0 - bar), 0.3, far);
        float lit = step(h21(id + floor(sd)), uNight * 0.55); base = mix(base, vec3(0.74, 0.70, 0.62), sill); base = mix(base, vec3(0.05, 0.07, 0.09), win); em = mix(sky * fr, vec3(1.0, 0.72, 0.36) * (0.5 + 0.8 * h21(id * 3.1 + sd)), lit) * win; }
      else if (k == 2) { vec2 c = vF / vec2(1.7, 1.95), id = floor(c); float fr2 = max(ln(c.x, 0.035), ln(c.y, 0.03)), lit = step(h21(floor(c / vec2(3.0, 2.0)) + floor(sd)), uNight * 0.75); vec3 tint = base; base = mix(tint * 0.18, vec3(0.5, 0.52, 0.52), fr2); em = mix(sky * tint * fr * (1.25 + 0.5 * h21(id + sd)), vec3(1.0, 0.8, 0.5) * (0.65 + 0.4 * h21(id)), lit * 0.85) * (1.0 - fr2); }
      else if (k == 3) { vec2 c = vF / vec2(1.9, 4.2), f = fract(c) - 0.5, w = fwidth(c) + 1e-4, id = floor(c); float win = mix(bx(f, vec2(0.2, 0.36), w), 0.28, smoothstep(0.35, 0.9, max(w.x, w.y))), lit = step(h21(floor(c / vec2(2.0, 1.0)) + floor(sd)), uNight * 0.6); base *= (0.86 + 0.28 * grime) * (0.88 + 0.12 * smoothstep(0.24, 0.4, abs(f.x))); base = mix(base, vec3(0.05, 0.06, 0.07), win); em = mix(sky * fr, vec3(1.0, 0.76, 0.42), lit) * win; }
      else if (k == 4) base = bricks(base, vF) * (0.8 + 0.4 * grime);
      else if (k == 5) { float r = ln(vF.x / 0.6, 0.06); base *= (0.85 + 0.25 * grime) * (1.0 - 0.3 * r); em = sky * 0.10; }
      else if (k == 6) { em = base * 1.5; base *= 0.3; }
      else if (k == 7) { vec4 t = texture2D(uAtlas, vF); base = t.rgb; em = t.rgb * (0.05 + 0.5 * uNight); }
      else if (k == 8) { em = base * (0.15 + 7.0 * uNight); }
      else if (k == 9) { vec2 c = vF / vec2(0.62, 0.85), id = floor(c); float h = h21(id), h2 = h21(id + 7.7), on = step(h, 0.72); vec2 f = fract(c) - 0.5; float hop = sin(uTime * (4.0 + 4.0 * h2) + h * 50.0) * 0.08 * uCrowd; vec3 shirt = h2 < 0.45 ? vec3(0.0, 0.20, 0.10) : h2 < 0.62 ? vec3(0.42, 0.36, 0.18) : h2 < 0.85 ? vec3(0.8) : vec3(0.08, 0.1, 0.16);
        float blur = smoothstep(0.35, 1.0, fwidth(c.x)), body = 1.0 - smoothstep(0.26, 0.34, length((f - vec2(0.0, -0.18 + hop)) * vec2(1.0, 0.8))), head = 1.0 - smoothstep(0.11, 0.16, length(f - vec2(0.0, 0.27 + hop))); vec3 seat = base * (0.7 + 0.3 * step(0.12, fract(c.y))); vec3 man = mix(mix(seat * 0.6, shirt, body), mix(vec3(0.24, 0.12, 0.06), vec3(0.75, 0.5, 0.36), h21(id + 3.0)), head); base = mix(seat, mix(man, mix(seat, shirt, 0.5), blur), on); }
      else if (k == 10) { vec2 q = vFogPos.xz / vec2(0.5, 0.25); q.x += 0.5 * mod(floor(q.y), 2.0); base *= (0.8 + 0.3 * h21(floor(q)) * (1.0 - smoothstep(0.4, 1.0, fwidth(q.y)))) * (0.75 + 0.5 * grime); }
      diffuseColor.rgb = base; totalEmissiveRadiance += em;`);
  }, "campus" + sway + instanced);
}

/** Collects faces into one mesh. Front is +z, up is +y, sizes are metres. */
export class Geo {
  p = []; n = []; c = []; u = []; f = []; i = []; #col = new THREE.Color(); #k = 0;
  vert(x, y, z, nx, ny, nz, color, u, v, fx) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(color.r, color.g, color.b); this.u.push(u, v); this.f.push(fx); }
  quad(pts, n, hex, fx = 0, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) { const c = this.#col.clone().set(hex), o = this.p.length / 3; if (!n) { const [a, b, d] = pts.map((q) => new THREE.Vector3(...q)); n = b.sub(a).cross(d.sub(a)).normalize().toArray(); } pts.forEach((q, j) => this.vert(...q, ...n, c, ...uv[j], fx)); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); return this; }
  /** A box standing on y. fx for its sides, `top` and `topFx` for its lid. */
  box(x, y, z, w, h, d, hex = "#fff", fx = 0, { ry = 0, topFx = 0, top = hex, taper = 1, faces = "fblrtu" } = {}) {
    const a = w / 2, b = d / 2, co = Math.cos(ry), si = Math.sin(ry), T = taper, sd = ((this.#k = (this.#k + 7) % 89) / 97) * 0.98, F = fx + sd, R = (q) => [x + q[0] * co + q[2] * si, y + q[1], z - q[0] * si + q[2] * co], N = (q) => [q[0] * co + q[2] * si, q[1], -q[0] * si + q[2] * co], s = (l) => { const m = fx === 1 ? 3.1 : fx === 2 ? 1.7 : fx === 3 ? 1.9 : 0, e = m ? (Math.round(l / m) || 1) * m : l, v = fx === 1 ? (Math.round(h / 3.9) || 1) * 3.9 : h; return [[0, 0], [e, 0], [e, v], [0, v]]; };
    const q = (pts, nn, uv, c, k) => this.quad(pts.map(R), N(nn), c, k, uv);
    if (faces.includes("f")) q([[-a, 0, b], [a, 0, b], [a * T, h, b * T], [-a * T, h, b * T]], [0, 0, 1], s(w), hex, F);
    if (faces.includes("b")) q([[a, 0, -b], [-a, 0, -b], [-a * T, h, -b * T], [a * T, h, -b * T]], [0, 0, -1], s(w), hex, F);
    if (faces.includes("r")) q([[a, 0, b], [a, 0, -b], [a * T, h, -b * T], [a * T, h, b * T]], [1, 0, 0], s(d), hex, F);
    if (faces.includes("l")) q([[-a, 0, -b], [-a, 0, b], [-a * T, h, b * T], [-a * T, h, -b * T]], [-1, 0, 0], s(d), hex, F);
    if (faces.includes("t")) q([[-a * T, h, b * T], [a * T, h, b * T], [a * T, h, -b * T], [-a * T, h, -b * T]], [0, 1, 0], [[0, 0], [w, 0], [w, d], [0, d]], top, topFx);
    if (faces.includes("u")) q([[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b]], [0, -1, 0], s(1), hex, 0);
    return this;
  }
  /** Any three.js geometry. */
  add(g, hex = "#fff", fx = 0, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, um = 1, vm = 1 } = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)), q = g.clone().applyMatrix4(m), P = q.attributes.position, N = q.attributes.normal, T = q.attributes.uv, c = this.#col.clone().set(hex), o = this.p.length / 3;
    for (let j = 0; j < P.count; j++) this.vert(P.getX(j), P.getY(j), P.getZ(j), N.getX(j), N.getY(j), N.getZ(j), c, T ? T.getX(j) * um : 0, T ? T.getY(j) * vm : 0, fx);
    if (q.index) for (let j = 0; j < q.index.count; j++) this.i.push(o + q.index.getX(j)); else for (let j = 0; j < P.count; j++) this.i.push(o + j); return this;
  }
  cyl(x, y, z, r0, r1, h, hex, fx = 0, seg = 10, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), hex, fx, { x, y: y + h / 2, z, um: Math.PI * 2 * r0, vm: h, ...o }); }
  ball(x, y, z, r, hex, fx = 0, o = {}, a = 10, b = 7) { return this.add(new THREE.SphereGeometry(r, a, b), hex, fx, { x, y, z, ...o }); }
  bar(ax, ay, az, bx, by, bz, t, hex, fx = 0, t2 = t) { const a = new THREE.Vector3(ax, ay, az), d = new THREE.Vector3(bx, by, bz).sub(a), L = d.length(), g = new THREE.BoxGeometry(t, L, t2); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.add(g, hex, fx, { x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2 }); }
  /** A sign from the atlas, facing +z before ry, standing on y. */
  sign(text, x, y, z, w, h = w / 8, ry = 0) { const [a, b, c, d] = cell(text), co = Math.cos(ry), si = Math.sin(ry), q = (l, t) => [x + l * co, y + t, z - l * si]; return this.quad([q(-w / 2, 0), q(w / 2, 0), q(w / 2, h), q(-w / 2, h)], [si, 0, co], "#fff", 7, [[a, b], [c, b], [c, d], [a, d]]); }
  /** A hipped or gabled roof on a w by d plan. */
  roof(x, y, z, w, d, h, hex, inset = d / 2, fx = 5) {
    const a = w / 2, b = d / 2, r = Math.max(0, a - inset), L = Math.hypot(b, h), S = Math.hypot(inset, h), P = (q) => [x + q[0], y + q[1], z + q[2]];
    this.quad([[-a, 0, b], [a, 0, b], [r, h, 0], [-r, h, 0]].map(P), null, hex, fx, [[0, 0], [w, 0], [a + r, L], [a - r, L]]); this.quad([[a, 0, -b], [-a, 0, -b], [-r, h, 0], [r, h, 0]].map(P), null, hex, fx, [[0, 0], [w, 0], [a + r, L], [a - r, L]]);
    for (const k of [1, -1]) this.quad([[k * a, 0, k * b], [k * a, 0, -k * b], [k * r, h, 0], [k * r, h, 0]].map(P), null, hex, fx, [[0, 0], [d, 0], [b, S], [b, S]]); return this;
  }
  put(g, x, y, z, ry = 0, s = 1) {
    const o = this.p.length / 3, co = Math.cos(ry), si = Math.sin(ry);
    for (let j = 0; j < g.p.length; j += 3) { const a = g.p[j] * s, b = g.p[j + 1] * s, c = g.p[j + 2] * s, l = g.n[j], m = g.n[j + 1], n = g.n[j + 2]; this.p.push(x + a * co + c * si, y + b, z - a * si + c * co); this.n.push(l * co + n * si, m, -l * si + n * co); }
    for (const v of g.c) this.c.push(v); for (const v of g.u) this.u.push(v); for (const v of g.f) this.f.push(v); for (const j of g.i) this.i.push(o + j); return this;
  }
  done() { const g = new THREE.BufferGeometry(), a = (n, d, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, s)); a("position", this.p, 3); a("normal", this.n, 3); a("color", this.c, 3); a("fuv", this.u, 2); a("fx", this.f, 1); g.setIndex(this.i); return g; }
}

const O = new THREE.Object3D(), C = new THREE.Color();
/** Many copies of one mesh. Only those near the camera, and in front of it, are drawn. */
export class Scatter {
  constructor(scene, geo, items, sway, { cast = true } = {}) {
    this.items = items; const g = geo.done(), cap = Math.max(1, items.length); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.setAttribute("iTint", this.tint);
    const m = this.mesh = new THREE.InstancedMesh(g, campusMaterial({ sway, instanced: true }), cap); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0; scene.add(m);
    for (const it of items) { O.position.set(it.x, it.y, it.z); O.rotation.set(0, it.r, 0); O.scale.set(it.s, it.s * (it.t ?? 1), it.s); O.updateMatrix(); it.m = O.matrix.clone(); C.set(it.c ?? "#fff"); it.rgb = [C.r, C.g, C.b]; }
  }
  update(cam, dir, far, share = 1) { let n = 0; const F2 = far * far, top = this.items.length * share; for (let i = 0; i < top; i++) { const it = this.items[i], dx = it.x - cam.x, dz = it.z - cam.z, d = dx * dx + dz * dz; if (d > F2 || (d > 900 && dx * dir.x + dz * dir.z < 0)) continue; this.mesh.setMatrixAt(n, it.m); this.tint.setXYZ(n++, ...it.rgb); } this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = this.tint.needsUpdate = true; }
}
