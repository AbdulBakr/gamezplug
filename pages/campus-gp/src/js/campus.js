// The campus: sky, light, ground, road, walls, buildings, trees, people, lamps, the lake and the light rail.
import * as THREE from "three";
import { clamp, damp, lerp, smooth, rng, noise2 } from "./util.js";
import { U, SUN_DIR, FOG_GLSL, hook, skyMaterial } from "./materials.js";
import { DS, ROAD, WALL, PLACES, LAKE, hill } from "./circuit.js";
import { Geo, FX, Scatter, PANELS, campusMaterial, cell, drawAtlas } from "./kit.js";
import { MODELS, train, statue, tree, person, lamp } from "./models.js";

export const TIMES = [
  { id: "day", name: "Class day", note: "Clear Carolina morning", sun: [-0.55, 0.72, 0.42], top: "#1f62b8", mid: "#6fb0e6", hor: "#d9ebf2", ridge: "#6f8f8a", fog: "#bcd6e2", fogSun: "#fff2d8", sunCol: "#fff1d6", cloud: "#ffffff", clouds: 0.5, stars: 0, sunI: 3.0, sky: "#a9cdf0", ground: "#6d7a4c", hemi: 1.35, night: 0, den: 0.00105, grade: [1.16, 1.14, 1.1] },
  { id: "gold", name: "Golden hour", note: "Low sun, long shadows", sun: [-0.86, 0.27, 0.36], top: "#34538f", mid: "#d99a78", hor: "#ffc98a", ridge: "#6a5a68", fog: "#e0b190", fogSun: "#ffcf8a", sunCol: "#ffb469", cloud: "#ffd9b8", clouds: 0.56, stars: 0, sunI: 3.3, sky: "#b9b8d8", ground: "#8a7050", hemi: 1.6, night: 0.35, den: 0.0013, grade: [1.14, 1.09, 1.03] },
  { id: "night", name: "Under the lights", note: "Night race, lit campus", sun: [0.45, 0.6, -0.5], top: "#050b1c", mid: "#0f1f3f", hor: "#2c3d63", ridge: "#0a1220", fog: "#16233d", fogSun: "#2a3c60", sunCol: "#8fb0e8", cloud: "#26344f", clouds: 0.4, stars: 1, sunI: 1.5, sky: "#6f8fc4", ground: "#4a4a40", hemi: 1.5, night: 1, den: 0.0013, grade: [1.05, 1.06, 1.1] },
  { id: "rain", name: "Rain", note: "Wet track, a fifth less grip", sun: [-0.45, 0.7, 0.45], top: "#59676f", mid: "#7f8d94", hor: "#a7b2b5", ridge: "#57666a", fog: "#94a2a6", fogSun: "#aab4b4", sunCol: "#c9d3d8", cloud: "#8b979d", clouds: 0.95, stars: 0, sunI: 0.8, sky: "#a9b8c2", ground: "#5a6350", hemi: 1.75, night: 0.3, den: 0.0026, grade: [1.08, 1.1, 1.12], wet: 1 },
];
const C = (h) => new THREE.Color(h), V = new THREE.Vector3(), D = new THREE.Vector3();
Object.assign(U, { uCar: { value: new THREE.Vector4() }, uGuide: { value: 0 }, uLap: { value: 1 }, uWet: { value: 0 }, uBeam: { value: new THREE.Vector4() }, uBeamDir: { value: new THREE.Vector2() } });

const LIGHTS = /* glsl */ `
uniform float uNight; uniform vec4 uBeam; uniform vec2 uBeamDir;
float lampPool(float s, float x) { float q = s / 34.0, i = floor(q + 0.5), side = mod(i, 2.0) * 2.0 - 1.0; vec2 d = vec2((q - i) * 34.0, x - side * 6.6); return exp(-dot(d * vec2(0.8, 1.0), d) / 150.0); }
float beam(vec3 w) { vec2 d = w.xz - uBeam.xy; float a = dot(d, uBeamDir), b = abs(dot(d, vec2(-uBeamDir.y, uBeamDir.x))); return smoothstep(0.0, 5.0, a) * exp(-a / 22.0) * exp(-pow(b / (1.2 + a * 0.22), 2.0)); }`;

export class Campus {
  constructor(scene, circuit, q) {
    this.scene = scene; this.c = circuit; this.q = q; this.time = 0; U.uLap.value = circuit.length; drawAtlas(PLACES.map((p) => p.name).filter(Boolean));
    const g = new THREE.SphereGeometry(1, 48, 24); this.sky = new THREE.Mesh(g, skyMaterial()); this.sky.frustumCulled = false; this.sky.renderOrder = -10; scene.add(this.sky);
    this.sun = new THREE.DirectionalLight("#fff", 3); this.hemi = new THREE.HemisphereLight("#fff", "#888", 1); this.flood = new THREE.PointLight("#ffe0b0", 0, 46, 1.5); scene.add(this.flood, this.sun, this.sun.target, this.hemi); this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.35;
    this.mat = campusMaterial(); this.sites(); this.ground(); this.road(); this.walls(); this.buildings(); this.extras(); this.nature(); this.setQuality(q);
  }
  mesh(geo, mat = this.mat, cast = true) { const m = new THREE.Mesh(geo.done ? geo.done() : geo, mat); m.castShadow = cast; m.receiveShadow = true; this.scene.add(m); return m; }
  setQuality(q) { this.q = q; const s = this.sun.shadow, r = q.shadowRange; if (s.mapSize.x !== q.shadow) { s.mapSize.set(q.shadow, q.shadow); s.map?.dispose(); s.map = null; } Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 700 }); s.camera.updateProjectionMatrix(); this.fence.visible = !q.low; this.dirty = true; }
  setTime(i) {
    const t = TIMES[i]; this.t = t; SUN_DIR.set(...t.sun).normalize(); const set = (u, h) => U[u].value.set(h); set("uSkyTop", t.top); set("uSkyMid", t.mid); set("uHorizon", t.hor); set("uRidge", t.ridge); set("uFogCol", t.fog); set("uFogSun", t.fogSun); set("uSunCol", t.sunCol); set("uCloud", t.cloud);
    U.uCloudAmt.value = t.clouds; U.uStars.value = t.stars; U.uFogDen.value = t.den; U.uFogY.value = -30; U.uNight.value = t.night; U.uWet.value = t.wet ?? 0; this.sun.color.set(t.sunCol); this.sun.intensity = t.sunI; this.hemi.color.set(t.sky); this.hemi.groundColor.set(t.ground); this.hemi.intensity = t.hemi;
  }

  // ---- lie of the land ----
  sites() { for (const p of PLACES) { p.x = p.e; p.z = -p.n; p.y = hill(p.x, p.z); const n = this.c.near(p.x, p.z), i = n.i; p.s = i * DS; p.d = n.d; p.y = lerp(this.c.Y[i], p.y, smooth(40, 130, n.d)); p.ry = p.id === "stadium" ? 0 : p.id === "station" ? 0 : Math.atan2(this.c.X[i] - p.x, this.c.Z[i] - p.z); } this.lakeY = this.height0(LAKE.e, -LAKE.n) - 1.2; }
  height0(x, z) { let y = hill(x, z); for (const p of PLACES) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.pad * 1.7) y = lerp(p.y, y, smooth(p.pad * 1.02, p.pad * 1.7, d)); } const n = this.c.near(x, z); if (n.d < 52) y = lerp(this.c.Y[n.i] - 0.35, y, smooth(17, 52, n.d)); this.nd = n.d; return y; }
  lake(x, z) { const a = (LAKE.r * Math.PI) / 180, dx = x - LAKE.e, dz = -z - LAKE.n, u = (dx * Math.cos(a) + dz * Math.sin(a)) / LAKE.a, v = (-dx * Math.sin(a) + dz * Math.cos(a)) / LAKE.b; return Math.hypot(u, v); }
  height(x, z) { const y = this.height0(x, z), l = this.lake(x, z); return l < 1.35 ? lerp(this.lakeY - 2.2, y, smooth(0.86, 1.35, l)) : y; }
  ground() {
    const W = 1180, H = 1160, st = 7, nx = Math.round(W / st), nz = Math.round(H / st), x0 = -720, z0 = -720, pos = [], col = [], idx = [], c = new THREE.Color(); this.gh = new Float32Array((nx + 1) * (nz + 1)); this.gd = { nx, nz, x0, z0, st };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * st, z = z0 + j * st, y = this.height(x, z); this.gh[j * (nx + 1) + i] = y; pos.push(x, y, z); const n = noise2(x / 60, z / 60), l = this.lake(x, z); c.set("#56762f").lerp(C("#7a8a3e"), clamp(0.4 + n * 0.8, 0, 1)); if (l < 1.12) c.set("#6e6547"); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = hook(new THREE.MeshLambertMaterial({ vertexColors: true }), (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uNoise;").replace("#include <color_fragment>", `#include <color_fragment>
      float gn = texture2D(uNoise, vFogPos.xz * 0.013).r, gf = texture2D(uNoise, vFogPos.xz * 0.21).g, gm = texture2D(uNoise, vFogPos.xz * 0.05).r; diffuseColor.rgb *= (0.55 + 0.9 * gn) * (0.72 + 0.6 * gf); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.13, 0.05), smoothstep(0.62, 0.8, gm) * 0.35);`); }, "grass");
    this.land = this.mesh(g, m, false); const far = new THREE.Mesh(new THREE.RingGeometry(480, 3000, 48).rotateX(-Math.PI / 2), hook(new THREE.MeshLambertMaterial({ color: "#4a6331" }), null, "far")); far.position.set(-130, -9, -140); this.scene.add(far);
  }
  y(x, z) { const { nx, nz, x0, z0, st } = this.gd, u = clamp((x - x0) / st, 0, nx - 0.001), v = clamp((z - z0) / st, 0, nz - 0.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = this.gh, r = nx + 1, q = j * r + i; return a + b < 1 ? h[q] + (h[q + 1] - h[q]) * a + (h[q + r] - h[q]) * b : h[q + r + 1] + (h[q + r] - h[q + r + 1]) * (1 - a) + (h[q + 1] - h[q + r + 1]) * (1 - b); }

  // ---- the road: asphalt, kerbs, rubber, grid, charge strips and the driving line are all drawn in one shader ----
  road() {
    const c = this.c, N = c.N, cols = [-WALL - 0.4, -ROAD, -3, 0, 3, ROAD, WALL + 0.4], pos = [], a = [], b = [], idx = [];
    const kerb = new Float32Array(N); for (let i = 0; i < N; i++) { let m = 0; for (let k = -9; k <= 9; k++) m = Math.max(m, Math.abs(c.K[(i + k + N) % N])); kerb[i] = smooth(0.006, 0.012, m); }
    for (let i = 0; i <= N; i++) { const j = i % N, s = i * DS; for (const x of cols) { c.place(s, x, 0, V); pos.push(V.x, V.y, V.z); a.push(x, s, c.line[j], c.brakeSpeed[j]); b.push(kerb[j]); } if (i < N) for (let k = 0; k < cols.length - 1; k++) { const p = i * cols.length + k, q = p + cols.length; idx.push(p, p + 1, q, p + 1, q + 1, q); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aR", new THREE.Float32BufferAttribute(a, 4)); g.setAttribute("aK", new THREE.Float32BufferAttribute(b, 1)); g.setIndex(idx); g.computeVertexNormals(); const P = c.pads;
    const m = hook(new THREE.MeshStandardMaterial({ roughness: 0.92 }), (sh) => {
      sh.uniforms.uPads = { value: P.map((p) => new THREE.Vector2(p.s, p.x)) };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aR; attribute float aK; varying vec4 vR; varying float vK;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvR = aR; vK = aK;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        uniform sampler2D uNoise; uniform float uTime, uGuide, uLap, uWet; uniform vec3 uSkyTop, uSkyMid, uHorizon; uniform vec4 uCar; uniform vec2 uPads[4]; varying vec4 vR; varying float vK; vec3 roadGlow; ${LIGHTS}
        float band(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }`)
        .replace("#include <color_fragment>", `
        float x = vR.x, s = vR.y, ax = abs(x), wx = fwidth(x) + 1e-3, ws = fwidth(s) + 1e-3; roadGlow = vec3(0.0);
        float n1 = texture2D(uNoise, vFogPos.xz * 0.02).r, n2 = texture2D(uNoise, vFogPos.xz * 0.6).r, n3 = texture2D(uNoise, vec2(x * 0.09, s * 0.004)).r;
        vec3 col = vec3(0.115, 0.118, 0.125) * (0.72 + 0.5 * n1) * (0.72 + 0.56 * n2); col *= 1.0 - 0.42 * exp(-pow((x - vR.z) / 1.5, 2.0)) * (0.6 + 0.7 * n3); // rubber on the racing line
        float seam = 1.0 - smoothstep(0.02, 0.02 + ws, abs(fract(s / 46.0 + n1 * 0.02) - 0.5) * 46.0); col *= 1.0 - 0.35 * seam;
        float edge = band(ax, 6.05, 6.22, wx * 0.5); col = mix(col, vec3(0.78), edge * (0.75 + 0.4 * n2));
        float off = smoothstep(6.4 - wx, 6.4 + wx, ax); vec3 paint = mix(vec3(0.0, 0.085, 0.05), vec3(0.30, 0.26, 0.13), smoothstep(-0.02, 0.02, sin((s + ax * 1.0) * 0.62) - 0.86)); col = mix(col, paint * (0.7 + 0.5 * n2), off);
        float kb = band(ax, 6.35, 7.35, wx) * smoothstep(0.35, 0.65, vK), st = smoothstep(-ws, ws, sin(s * 1.5708 * 0.72) * 0.9); col = mix(col, mix(vec3(0.80), vec3(0.0, 0.17, 0.095), st) * (0.75 + 0.4 * n2), kb);
        float ds = s > uLap * 0.5 ? s - uLap : s; float on = step(ax, 6.05); // grid and start line
        float chk = step(0.5, fract(floor(ds / 0.9) * 0.5 + floor(x / 0.9 + 100.0) * 0.5)); col = mix(col, mix(vec3(0.03), vec3(0.85), chk), band(ds, 0.0, 1.8, ws) * on);
        float gi = floor(-ds / 8.0), gs = -ds - gi * 8.0, gx = mod(gi, 2.0) < 0.5 ? -2.6 : 2.6; if (ds < -1.0 && gi < 6.0) { float bx2 = abs(x - gx); col = mix(col, vec3(0.8), max(band(gs, 1.2, 1.42, ws) * step(bx2, 1.25), band(bx2, 1.12, 1.26, wx) * step(gs, 3.6) * step(1.2, gs))); }
        for (int i = 0; i < 4; i++) { float u = s - uPads[i].x, w = abs(x - uPads[i].y); if (u > -0.5 && u < 11.5 && w < 1.9) { float in_ = band(u, 0.0, 11.0, ws) * (1.0 - smoothstep(1.6, 1.7, w)); float ch = smoothstep(0.35, 0.5, abs(fract(u * 0.36 - w * 0.36 - uTime * 1.4) - 0.5) * 2.0 - 0.1); float rim = max(smoothstep(1.4, 1.5, w), 1.0 - step(0.25, min(u, 11.0 - u))); col = mix(col, vec3(0.02, 0.05, 0.04), in_ * 0.7); roadGlow += vec3(0.12, 1.25, 0.62) * in_ * max(ch * 0.75, rim) * (0.8 + 0.6 * uNight); } }
        if (uGuide > 0.0) { float u = mod(s - uCar.x, uLap); if (u > 9.0 && u < 150.0) { float need = uCar.y - 0.0, r = sqrt(max(0.0, vR.w * vR.w + 0.0)); r *= 1.0 - 0.1 * uWet; float over = need - r; vec3 gc = over > 5.0 ? vec3(1.5, 0.10, 0.05) : over > 0.0 ? vec3(1.4, 0.75, 0.08) : vec3(0.08, 0.8, 0.42); float w = abs(x - vR.z), dash = smoothstep(0.4, 0.5, abs(fract(s * 0.25 + w * 0.32) - 0.5) * 2.0) ; float g2 = (1.0 - smoothstep(0.42, 0.42 + wx, w)) * dash * smoothstep(9.0, 22.0, u) * smoothstep(150.0, 90.0, u) * uGuide; col *= 1.0 - g2 * 0.6; roadGlow += gc * g2 * 0.62; } }
        if (uWet > 0.0) { // a film of water: darker, and the sky lies in it, broken by the rain and by the dry line
          float pud = smoothstep(0.40, 0.66, n1 * 0.7 + n3 * 0.35 + 0.12 * smoothstep(3.0, 6.4, ax)), film = uWet * mix(0.45, 1.0, pud); vec3 vd = normalize(vFogPos - cameraPosition);
          vec4 rip = texture2D(uNoise, vFogPos.xz * 0.45 + vec2(uTime * 0.37, uTime * 0.21)); vec3 wn = normalize(vec3((rip.b - 0.5) * 0.22, 1.0, (rip.a - 0.5) * 0.22)), rd = reflect(vd, wn); float fr = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(-vd, wn)), 5.0);
          vec3 sky = mix(uHorizon, uSkyMid, smoothstep(0.0, 0.3, rd.y)); sky = mix(sky, uSkyTop, smoothstep(0.2, 0.8, rd.y)); float trees = smoothstep(0.10, 0.03, rd.y + (n1 - 0.5) * 0.06); sky = mix(sky, vec3(0.05, 0.075, 0.05), trees * 0.55);
          col *= 1.0 - 0.5 * film; roadGlow += sky * fr * film * 1.15; }
        diffuseColor.rgb = col;`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.34, uWet);")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += roadGlow + diffuseColor.rgb * uNight * (vec3(1.0, 0.80, 0.52) * lampPool(s, x) * 7.5 + vec3(0.9, 0.95, 1.0) * beam(vFogPos) * 5.0);");
    }, "road"); this.mesh(g, m, false);
  }
  strip(g, rows, hex, fx, uvs = 1, step = DS * 2) { const c = this.c, W = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); for (let s = 0; s < c.length - 0.01; s += step) { const e = Math.min(c.length, s + step); for (let r = 0; r < rows.length - 1; r++) { const [x0, y0] = rows[r], [x1, y1] = rows[r + 1]; c.place(s, x0, y0, W); c.place(e, x0, y0, X); c.place(e, x1, y1, Y); c.place(s, x1, y1, Z); const l = Math.hypot(x1 - x0, y1 - y0); g.quad([[W.x, W.y, W.z], [X.x, X.y, X.z], [Y.x, Y.y, Y.z], [Z.x, Z.y, Z.z]], null, hex, fx, [[s * uvs, r], [e * uvs, r], [e * uvs, r + l], [s * uvs, r + l]]); } } }
  walls() {
    const c = this.c, g = new Geo(), p = new Geo(); for (const k of [-1, 1]) { const f = (a) => (k > 0 ? a : a.slice().reverse()), o = k * (WALL + 0.36);
      this.strip(g, f([[k * WALL, -0.2], [k * WALL, 1.02], [o, 1.02], [o, -0.9]]), "#c9c6bd", 0); this.strip(g, f([[k * 9.4, -0.16], [k * 12.4, -0.2]]).slice().reverse(), "#96513c", FX.PAVE); // wall and brick walk
      let i = 0; for (let s = 6; s < c.length - 12; s += 14) { const n = PANELS[(i++ * 5 + (k > 0 ? 3 : 0)) % PANELS.length][0], [u0, v0, u1, v1] = cell(n), M = 5, A = []; for (let j = 0; j <= M; j++) A.push(c.place(s + (j / M) * 7.6, k * (WALL - 0.03), 0, new THREE.Vector3())); for (let j = 0; j < M; j++) { const [a, b] = [A[j], A[j + 1]], U0 = k > 0 ? lerp(u1, u0, j / M) : lerp(u0, u1, j / M), U1 = k > 0 ? lerp(u1, u0, (j + 1) / M) : lerp(u0, u1, (j + 1) / M), q = [[a.x, a.y + 0.06, a.z], [b.x, b.y + 0.06, b.z], [b.x, b.y + 0.98, b.z], [a.x, a.y + 0.98, a.z]], uv = [[U0, v0], [U1, v0], [U1, v1], [U0, v1]]; k < 0 ? p.quad(q, null, "#fff", 7, uv) : p.quad([q[1], q[0], q[3], q[2]], null, "#fff", 7, [uv[1], uv[0], uv[3], uv[2]]); } } }
    this.mesh(g); this.mesh(p, this.mat, false);
    const f = new Geo(), po = new Geo(); for (const k of [-1, 1]) { this.strip(f, [[k * (WALL + 0.18), 1.02], [k * (WALL + 0.18), 3.6]], "#fff", 0); for (let s = 0; s < c.length; s += 6) { c.place(s, k * (WALL + 0.22), 0.9, V); po.box(V.x, V.y, V.z, 0.09, 2.75, 0.09, "#5e6865", 0, { faces: "fblr" }); } } this.mesh(po);
    this.fence = this.mesh(f, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: "attribute vec2 fuv; varying vec2 vF; varying vec3 vP; void main() { vF = fuv; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: `varying vec2 vF; varying vec3 vP; ${FOG_GLSL} uniform float uNight; void main() { vec2 q = vec2(vF.x + vF.y, vF.x - vF.y) / 0.16, w = fwidth(q), l = 1.0 - smoothstep(vec2(0.05), vec2(0.05) + w, abs(fract(q) - 0.5)); float a = mix(max(l.x, l.y) * 0.32, 0.055, smoothstep(0.15, 0.6, max(w.x, w.y))); a = max(a, 0.7 * (1.0 - smoothstep(0.02, 0.05, abs(vF.y - 2.52)))); a *= smoothstep(3.0, 12.0, distance(vP, cameraPosition)); gl_FragColor = vec4(applyFog(mix(vec3(0.42, 0.46, 0.45), vec3(0.10, 0.12, 0.15), uNight), vP), a); }` }), false); this.fence.renderOrder = 3; this.fence.receiveShadow = false;
  }

  // ---- buildings ----
  buildings() {
    for (const p of PLACES) { const g = new Geo(), w = p.id === "station" ? 0 : p.pad * 0.94; if (w && p.id !== "stadium" && p.id !== "garden") g.add(new THREE.CircleGeometry(w, 36).rotateX(-Math.PI / 2), "#94523e", FX.PAVE, { y: 0.06 }); g.put(MODELS[p.id](p), 0, 0.05, 0); const m = this.mesh(g); m.position.set(p.x, p.y, p.z); m.rotation.y = p.ry; }
    const P = PLACES[0], c = Object.assign(document.createElement("canvas"), { width: 512, height: 1024 }), g = c.getContext("2d"); for (let i = 0; i < 24; i++) { g.fillStyle = i & 1 ? "#3f7a33" : "#4a8a3b"; g.fillRect(0, (i * 1024) / 24, 512, 43); } g.fillStyle = "#00553a"; g.fillRect(0, 0, 512, 85); g.fillRect(0, 939, 512, 85); g.fillStyle = "#fff"; for (let i = 0; i <= 20; i++) g.fillRect(0, 85 + i * 42.7 - 1.5, 512, 3); for (let i = 0; i <= 100; i++) for (const x of [170, 335]) g.fillRect(x, 85 + i * 8.54, 10, 1.5); g.strokeStyle = "#fff"; g.lineWidth = 8; g.strokeRect(4, 4, 504, 1016); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 78px 'Big Shoulders Display', 'Arial Narrow', sans-serif"; g.fillText("CHARLOTTE", 256, 48); g.save(); g.translate(256, 982); g.rotate(Math.PI); g.fillText("49ERS", 0, 0); g.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const f = new THREE.Mesh(new THREE.PlaneGeometry(49, 110).rotateX(-Math.PI / 2), hook(new THREE.MeshLambertMaterial({ map: t, emissive: "#fff", emissiveMap: t, emissiveIntensity: 0 }), null, "field")); f.position.set(P.x, P.y + 0.22, P.z); f.receiveShadow = true; this.scene.add(f); this.field = f;
  }
  extras() {
    const c = this.c, scene = this.scene, S = PLACES.find((p) => p.id === "station"); this.train = this.mesh(train()); this.train.position.set(S.x, S.y + 0.4, S.z - 4.2);
    { const p = PLACES.find((q) => q.id === "chhs"), m = this.mesh(statue()); m.position.set(p.x + Math.sin(p.ry) * 27, p.y, p.z + Math.cos(p.ry) * 27); m.rotation.y = p.ry; }
    // start gantry: a truss over the line, with lights that count down
    const g = new Geo(), at = (s, m) => { c.place(s, 0, 0, V); m.position.copy(V); m.rotation.y = -c.heading(s); return m; }; for (const k of [-1, 1]) { g.box(k * 9.4, -0.4, 0, 0.9, 8.6, 0.9, "#1b2723"); g.box(k * 9.4, 0, 0.5, 0.5, 6, 0.1, "#A49665"); } g.box(0, 6.3, 0, 19.7, 1.9, 0.9, "#0c3f2c"); g.sign("CAMPUS GRAND PRIX", 0, 6.4, 0.47, 14, 1.7); g.sign("49ERS RACING EV", 0, 6.4, -0.47, 14, 1.7, Math.PI); g.box(0, 5.5, 0.2, 5, 0.8, 0.3, "#0a0f0d"); at(2, this.mesh(g));
    this.lights = []; const L = new THREE.Group(); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.28, 20), hook(new THREE.MeshBasicMaterial({ color: "#200" }), null, "glow")); m.position.set(-1.8 + i * 0.9, 5.9, 0.37); L.add(m); this.lights.push(m); } at(2, L); scene.add(L);
    // grandstands along the start straight and at the union corner
    const stand = (w) => { const q = new Geo(), n = 8; for (let i = 0; i < n; i++) q.box(0, 0, -i * 0.95, w, 0.7 + i * 0.55, 0.95, "#8d9592", 0, { faces: "flrt" }); const s = Math.hypot(n * 0.95, n * 0.55); q.quad([[-w / 2, 1.0, 0.5], [w / 2, 1.0, 0.5], [w / 2, 1.0 + n * 0.55, -n * 0.95 + 0.5], [-w / 2, 1.0 + n * 0.55, -n * 0.95 + 0.5]], null, "#24584a", FX.SEATS, [[0, 0], [w, 0], [w, s], [0, s]]); q.box(0, 0, -7.6, w, 9.4, 0.3, "#0c4a34"); q.box(0, 9.2, -4.4, w + 1, 0.25, 7.6, "#e9ece8", FX.METAL, { topFx: FX.METAL }); for (let i = 0; i <= 4; i++) q.box(-w / 2 + (w * i) / 4, 0, -7.4, 0.25, 9.3, 0.25, "#5e6865"); q.sign("GO NINERS", 0, 9.45, -0.55, 12, 1.5); return q; };
    for (const [s, x, w] of [[-34, 14.4, 46], [28, 14.4, 46], [1000, 14.8, 30], [1860, -14.8, 34]]) { const m = this.mesh(stand(w)); c.place(s, x, -0.15, V); m.position.copy(V); m.rotation.y = -c.heading(s) + (x > 0 ? -Math.PI / 2 : Math.PI / 2); (this.stands ??= []).push({ x: V.x, z: V.z, w }); }
    // the footbridge by South Village
    { const b = new Geo(), W = 13; for (const k of [-1, 1]) { b.box(k * W, -1, 0, 4, 11, 5, "#8d3f2c", FX.WALL); b.box(k * W, 10, 0, 4.6, 0.8, 5.6, "#ece5d6"); b.roof(k * W, 10.8, 0, 4.8, 5.8, 2.4, "#4d5c55", 2.2); } b.box(0, 5.6, 0, W * 2 - 3.8, 1, 4, "#d8cfbd"); b.box(0, 6.6, 0, W * 2 - 3.8, 2.6, 3.4, "#8fc3cf", FX.GLASS); b.box(0, 9.2, 0, W * 2 - 3.8, 0.5, 4.2, "#ece5d6"); b.sign("GO NINERS", 0, 5.62, 2.04, 7.6, 0.95); b.sign("UNC CHARLOTTE", 0, 5.62, -2.04, 7.6, 0.95, Math.PI); this.bridgeS = 1905; at(1905, this.mesh(b)); c.place(1905, 0, 0, V); this.stands.push({ x: V.x, z: V.z, w: 36 }); }
    // the lake and its fountain
    const w = new THREE.Mesh(new THREE.CircleGeometry(1.16, 48).rotateX(-Math.PI / 2), hook(new THREE.MeshStandardMaterial({ color: "#21514e", roughness: 0.1, metalness: 0 }), (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uNoise; uniform float uTime; uniform vec3 uSkyTop, uSkyMid, uHorizon, uSunCol;").replace("#include <emissivemap_fragment>", `vec4 a = texture2D(uNoise, vFogPos.xz * 0.03 + uTime * 0.008), b = texture2D(uNoise, vFogPos.xz * 0.09 - uTime * 0.013); vec3 wn = normalize(vec3((a.b + b.b - 1.0) * 0.16, 1.0, (a.a + b.a - 1.0) * 0.16)), vd = normalize(vFogPos - cameraPosition), rd = reflect(vd, wn); float fr = 0.06 + 0.94 * pow(1.0 - max(dot(-vd, wn), 0.0), 3.5); totalEmissiveRadiance += (mix(mix(uHorizon, uSkyMid, smoothstep(0.0, 0.3, rd.y)), uSkyTop, smoothstep(0.2, 0.8, rd.y)) * 0.8 + uSunCol * pow(max(dot(rd, uSunDir), 0.0), 220.0) * 5.0) * fr;`); }, "lake"));
    w.scale.set(LAKE.a, 1, LAKE.b); w.rotation.y = (LAKE.r * Math.PI) / 180; w.position.set(LAKE.e, this.lakeY, -LAKE.n); w.receiveShadow = true; scene.add(w);
  }
  nature() {
    const r = rng(4949), c = this.c, trees = [[], [], []], free = (x, z, m) => { if (c.near(x, z).d < m || this.lake(x, z) < 1.25) return false; for (const p of PLACES) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.pad * (p.id === "garden" ? 0.95 : p.id === "stadium" ? 1.12 : 0.98)) return false; if (p.id === "station" && Math.abs(z - p.z + 5) < 13 && Math.abs(x - p.x) < 215) return false; } for (const s of this.stands) if (Math.hypot(x - s.x, z - s.z) < s.w * 0.62) return false; return true; }, green = ["#3f6a24", "#4b7a2a", "#5a8a33", "#6d9136", "#36602a", "#8a9a3a", "#a8842f"], pine = ["#274a2b", "#2f5530", "#38603a"];
    const put = (x, z, kind, s) => trees[kind].push({ x, z, y: this.y(x, z) - 0.15, r: r() * 6.28, s, t: 0.88 + r() * 0.3, c: (kind === 1 ? pine : green)[Math.floor(r() * (kind === 1 ? 3 : 7))] });
    for (let i = 0; i < 9000 && trees[0].length + trees[1].length < 1500; i++) { const x = -715 + r() * 1120, z = -650 + r() * 1040, n = noise2(x / 95 + 5, z / 95), wild = c.near(x, z).d > 120 || Math.hypot(x - 110, z + 200) < 95 ? 0.95 : 0.24; if (r() > clamp(wild + n * 0.9, 0.05, 1) || !free(x, z, 19)) continue; put(x, z, r() < (wild > 0.5 ? 0.45 : 0.15) ? 1 : 0, 0.85 + r() * 0.75); }
    for (let s = 0; s < c.length; s += 17) for (const k of [-1, 1]) { if (r() < 0.25) continue; c.place(s + r() * 5, k * (15.5 + r() * 2), 0, V); if (free(V.x, V.z, 14.6)) put(V.x, V.z, 0, 0.8 + r() * 0.35); } // street trees
    for (let i = 0; i < 1500 && trees[2].length < 420; i++) { const s = r() * c.length, k = r() < 0.5 ? -1 : 1; c.place(s, k * (13.6 + r() * 14), 0, V); if (free(V.x, V.z, 13.2)) put(V.x, V.z, 2, 0.4 + r() * 0.4); }
    for (const t of trees) t.sort(() => r() - 0.5);
    this.trees = [0, 1, 2].map((k) => new Scatter(this.scene, tree(k), trees[k], "tree")); const people = [], cloth = ["#005035", "#005035", "#0a6b48", "#A49665", "#ffffff", "#e9e4d2", "#1b2a3a", "#7a2f2d"];
    const crowd = (s0, s1, n, sides = [-1, 1]) => { for (let i = 0; i < n; i++) { const k = sides[Math.floor(r() * sides.length)], s = lerp(s0, s1, r()), x = k * (9.5 + r() * r() * 2.6); c.place(s, x, -0.18, V); people.push({ x: V.x, y: V.y, z: V.z, r: -c.heading(s) + (k > 0 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 0.7, s: 0.95 + r() * 0.2, c: cloth[Math.floor(r() * cloth.length)] }); } };
    crowd(-60, 120, 190); crowd(330, 460, 80); crowd(600, 740, 130, [-1]); crowd(960, 1100, 170); crowd(1240, 1330, 70); crowd(1480, 1600, 80); crowd(1800, 2120, 260); crowd(2200, 2330, 150); crowd(2480, 2600, 70); this.people = new Scatter(this.scene, person(), people, "crowd", { cast: false });
    const posts = []; for (let i = 0; i * 34 < c.length - 10; i++) { const k = (i % 2) * 2 - 1; c.place(i * 34, k * 9.15, -0.2, V); posts.push({ x: V.x, y: V.y, z: V.z, r: -c.heading(i * 34) + (k > 0 ? -Math.PI / 2 : Math.PI / 2), s: 1 }); } this.lamps = new Scatter(this.scene, lamp(), posts, false);
  }

  update(dt, cam, focus, cheer = 0) {
    this.time += dt; U.uTime.value = this.time; U.uCrowd.value = damp(U.uCrowd.value, cheer, 2, dt); this.sky.position.copy(cam.position); this.field.material.emissiveIntensity = this.t.night * 0.55;
    const S = this.train, k = (this.time % 46) / 46, from = 300, x = k < 0.35 ? lerp(from, 0, 1 - (1 - k / 0.35) ** 2) : k < 0.55 ? 0 : k < 0.9 ? lerp(0, -from, ((k - 0.55) / 0.35) ** 2) : 9999, P = PLACES[5]; S.position.x = P.x + x; S.visible = x < 9000 && Math.abs(x) < 205;
    cam.getWorldDirection(D); if (this.dirty || Math.hypot(cam.position.x - (this.lx ?? 1e9), cam.position.z - this.lz) > 6 || D.x * (this.dx ?? 0) + D.z * this.dz < 0.985) { this.dirty = false; this.lx = cam.position.x; this.lz = cam.position.z; const l = Math.hypot(D.x, D.z) || 1; this.dx = D.x / l; this.dz = D.z / l; const d = { x: this.dx, z: this.dz }, q = this.q; this.trees[0].update(cam.position, d, q.view, q.plants); this.trees[1].update(cam.position, d, q.view, q.plants); this.trees[2].update(cam.position, d, q.view * 0.35, q.plants); this.people.update(cam.position, d, q.view * 0.45, Math.min(1, q.plants + 0.2)); this.lamps.update(cam.position, d, q.view * 0.7); }
    const r = this.q.shadowRange, px = (2 * r) / this.q.shadow, fx = Math.round((focus.x + D.x * r * 0.55) / px) * px, fz = Math.round((focus.z + D.z * r * 0.55) / px) * px; this.sun.target.position.set(fx, focus.y, fz); this.sun.position.set(fx, focus.y, fz).addScaledVector(SUN_DIR, 330); this.sun.target.updateMatrixWorld(); this.flood.intensity = this.t.night * 110; this.flood.position.set(focus.x - D.x * 3, focus.y + 6.5, focus.z - D.z * 3);
  }
  /** Start lights: how many of five are lit, or green. */
  signal(n, go) { this.lights.forEach((m, i) => m.material.color.set(go ? "#1aff70" : i < n ? "#ff1a0c" : "#1a0403").multiplyScalar(go || i < n ? 5 : 1)); }
}
