// Particles, speed streaks, and the final image: bloom, light shafts, speed blur and grading in as few passes as possible.
import * as THREE from "three";
import { U, FOG_GLSL } from "./materials.js";

/** A ring buffer of soft round particles. */
export class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.at = 0; this.p = Array.from({ length: max }, () => ({ life: 0 }));
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max); const g = this.g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(this.col, 4)); g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1));
    this.u = { ...U, uH: { value: 800 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: "attribute vec4 aCol; attribute float aSize; varying vec4 vC; varying vec3 vP; uniform float uH; void main() { vC = aCol; vP = position; vec4 m = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; float d = max(0.1, -m.z); gl_PointSize = min(uH * 0.6, aSize * uH / d); vC.a *= smoothstep(4.0, 11.0, d); }",
      fragmentShader: `varying vec4 vC; varying vec3 vP; ${FOG_GLSL} void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, ${additive ? "0.1" : "0.0"}, r); vec3 c = vC.rgb; ${additive ? "a *= 1.0 - fogAmount(distance(vP, cameraPosition), vP.y);" : "c = applyFog(c, vP);"} gl_FragColor = vec4(c, vC.a * a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 7 : 4; scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, size, life, r, g, b, a = 1, o = {}) { const p = this.p[this.at]; this.at = (this.at + 1) % this.max; Object.assign(p, { x, y, z, vx, vy, vz, size, life, max: life, r, g, b, a, grow: 0, drag: 0, fall: 0 }, o); }
  update(dt, h) {
    this.u.uH.value = h;
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i]; if (p.life <= 0) { this.col[i * 4 + 3] = 0; this.size[i] = 0; continue; }
      p.life -= dt; const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy = p.vy * f - p.fall * dt; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; const t = Math.max(0, p.life / p.max); this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.g; this.col[i * 4 + 2] = p.b; this.col[i * 4 + 3] = p.a * Math.min(1, t * 1.6) * Math.min(1, (1 - t) * 12); this.size[i] = p.size;
    }
    for (const k of ["position", "aCol", "aSize"]) this.g.attributes[k].needsUpdate = true;
  }
}

/** Motes hung in the air in a box round the camera. At speed each is drawn as a streak along the way it passes. */
export class Streaks {
  constructor(scene, n = 420) {
    const seed = new Float32Array(n * 12), end = new Float32Array(n * 8), idx = [];
    for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random()]; for (let k = 0; k < 4; k++) { seed.set(s, (i * 4 + k) * 3); end.set([k >> 1, (k & 1) * 2 - 1], (i * 4 + k) * 2); } const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(seed, 3)); g.setAttribute("aEnd", new THREE.BufferAttribute(end, 2)); g.setIndex(idx);
    this.u = { uVel: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color("#fff") }, uAmt: { value: 0 }, uSize: { value: 0.03 }, uDrift: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec2 aEnd; uniform vec3 uVel, uDrift; uniform float uAmt, uSize; varying float vA; void main() {
        vec3 box = vec3(76.0, 52.0, 76.0); vec3 p = mod(position * box - cameraPosition + uDrift, box) - box * 0.5 + cameraPosition;
        vec3 tail = uVel * 0.018 * uAmt; vec3 q = p + tail * aEnd.x; vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(p + tail + vec3(0.0, 0.001, 0.0), 1.0), m = viewMatrix * vec4(q, 1.0);
        vec2 d = normalize(b.xy / max(0.2, -b.z) - a.xy / max(0.2, -a.z) + vec2(1e-5)); m.xy += vec2(-d.y, d.x) * aEnd.y * uSize * (0.6 + position.x); m.xy += d * uSize * (aEnd.x * 2.0 - 1.0) * (1.0 - uAmt);
        float dist = -m.z; vA = smoothstep(2.0, 9.0, dist) * smoothstep(38.0, 20.0, length(p - cameraPosition)) * (1.0 - 0.65 * aEnd.x); gl_Position = projectionMatrix * m; }`,
      fragmentShader: "uniform vec3 uCol; uniform float uAmt; varying float vA; void main() { gl_FragColor = vec4(uCol, vA * mix(0.75, 0.42, uAmt)); }" }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh);
  }
}

const VS = "varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
export class Post {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: "varying vec2 vUv;\n" + fs, uniforms: u, depthTest: false, depthWrite: false });
    const T = () => ({ value: null }), N = (v) => ({ value: v });
    this.bright = mat(`uniform sampler2D tCol, tDep; uniform vec2 uPx; uniform vec2 uSun; uniform float uAsp;
      void main() { vec3 c = vec3(0.0); float sky = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0) * uPx; c += min(texture2D(tCol, vUv + o).rgb, vec3(12.0)); sky += step(0.99995, texture2D(tDep, vUv + o).r); }
        c *= 0.25; float l = max(c.r, max(c.g, c.b)); vec2 d = (vUv - uSun) * vec2(uAsp, 1.0); gl_FragColor = vec4(c * smoothstep(1.0, 2.4, l), sky * 0.25 * exp(-dot(d, d) * 5.0) * min(l, 2.0)); }`, { tCol: T(), tDep: T(), uPx: N(new THREE.Vector2()), uSun: N(new THREE.Vector2()), uAsp: N(1) });
    this.blur = mat(`uniform sampler2D tCol; uniform vec2 uDir; void main() { vec4 c = texture2D(tCol, vUv) * 0.227; c += (texture2D(tCol, vUv + uDir * 1.385) + texture2D(tCol, vUv - uDir * 1.385)) * 0.316; c += (texture2D(tCol, vUv + uDir * 3.231) + texture2D(tCol, vUv - uDir * 3.231)) * 0.0703; gl_FragColor = c; }`, { tCol: T(), uDir: N(new THREE.Vector2()) });
    this.rays = mat(`uniform sampler2D tCol; uniform vec2 uSun; float dn(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      void main() { vec2 st = (uSun - vUv) / 26.0 * 0.92, p = vUv + st * dn(gl_FragCoord.xy); float s = 0.0, w = 1.0; for (int i = 0; i < 26; i++) { s += texture2D(tCol, p).a * w; p += st; w *= 0.965; } gl_FragColor = vec4(s / 17.0); }`, { tCol: T(), uSun: N(new THREE.Vector2()) });
    this.final = mat(`uniform sampler2D tCol, tDep, tB1, tB2, tRay; uniform vec3 uRayCol, uGrade; uniform vec2 uFocus; uniform float uBlur, uRay, uAb, uFlash, uHurt, uTime, uNear, uFar, uDes, uLetter, uBloom, uAsp;
      float linZ(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
      vec3 aces(vec3 x) { mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602); x = a * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); return clamp(b * x, 0.0, 1.0); }
      float dn(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23)) + uTime) * 43758.5); }
      void main() {
        vec2 dir = vUv - uFocus; float rad = length(dir * vec2(uAsp, 1.0)); vec3 col;
        float amt = uBlur * smoothstep(0.12, 0.9, rad);
        #ifdef BLUR
        if (amt > 0.002) { // blur along the way the picture streams past, but never the car itself
          vec3 s = vec3(0.0), w = vec3(0.0); float j = dn(gl_FragCoord.xy); float own = step(11.0, linZ(texture2D(tDep, vUv).r));
          for (int i = 0; i < 9; i++) { float t = (float(i) + j) / 9.0; vec2 q = vUv - dir * t * amt * 0.115 * own; vec3 k = (i == 0 ? 1.0 : mix(0.02, 1.0, step(11.0, linZ(texture2D(tDep, q).r)))) * vec3(1.0 + uAb * (t - 0.5), 1.0, 1.0 - uAb * (t - 0.5)); /* boosting splits the smear into colours */ s += min(texture2D(tCol, q).rgb, vec3(16.0)) * k; w += k; } col = s / w; } else
        #endif
        col = texture2D(tCol, vUv).rgb;
        col += (texture2D(tB1, vUv).rgb * 0.55 + texture2D(tB2, vUv).rgb * 0.75) * uBloom;
        col += uRayCol * texture2D(tRay, vUv).r * uRay;
        col = aces(col * 1.28 * uGrade);
        col = pow(col, vec3(1.0 / 2.2)); float g = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(vec3(g), col, 1.06 - uDes); col = mix(col, col * col * (3.0 - 2.0 * col), 0.28);
        vec2 v = vUv - 0.5; col *= 1.0 - dot(v, v) * (0.62 + uBlur * 0.35);
        col = mix(col, vec3(0.95, 0.12, 0.04), uHurt * smoothstep(0.1, 0.62, dot(v, v) * 1.6)); col = mix(col, vec3(1.0, 0.97, 0.9), uFlash);
        col += (dn(gl_FragCoord.xy) - 0.5) * 0.028; col *= step(uLetter, vUv.y) * step(uLetter, 1.0 - vUv.y);
        gl_FragColor = vec4(col, 1.0);
      }`, { tCol: T(), tDep: T(), tB1: T(), tB2: T(), tRay: T(), uRayCol: N(new THREE.Color()), uGrade: N(new THREE.Vector3(1, 1, 1)), uFocus: N(new THREE.Vector2(0.5, 0.5)), uBlur: N(0), uRay: N(0), uAb: N(0), uFlash: N(0), uHurt: N(0), uTime: N(0), uNear: N(0.1), uFar: N(3000), uDes: N(0), uLetter: N(0), uBloom: N(1), uAsp: N(1) });
    this.v = new THREE.Vector4();
  }
  resize(w, h, q) {
    for (const t of this.rt ?? []) t.dispose();
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, W = Math.max(8, w >> 2), H = Math.max(8, h >> 2);
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: q.msaa }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const mk = (a, b) => new THREE.WebGLRenderTarget(a, b, o); this.a = mk(W, H); this.b = mk(W, H); this.c = mk(W >> 1, H >> 1); this.d = mk(W >> 1, H >> 1); this.e = mk(W, H);
    this.rt = [this.main, this.a, this.b, this.c, this.d, this.e]; this.w = w; this.h = h; this.final.defines = q.blur ? { BLUR: 1 } : {}; this.final.needsUpdate = true; this.useRays = q.rays;
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam, sunDir) {
    const r = this.r, F = this.final.uniforms, s = this.v.set(cam.position.x + sunDir.x * 900, cam.position.y + sunDir.y * 900, cam.position.z + sunDir.z * 900, 1);
    r.setRenderTarget(this.main); r.render(scene, cam);
    s.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); const front = s.w > 0, sx = (s.x / s.w) * 0.5 + 0.5, sy = (s.y / s.w) * 0.5 + 0.5;
    const vis = front ? Math.max(0, 1 - Math.max(0, Math.hypot(sx - 0.5, sy - 0.5) - 0.55) * 1.4) : 0, B = this.bright.uniforms;
    B.tCol.value = this.main.texture; B.tDep.value = this.main.depthTexture; B.uPx.value.set(1 / this.w, 1 / this.h); B.uSun.value.set(sx, sy); B.uAsp.value = F.uAsp.value = this.w / this.h; this.pass(this.bright, this.a);
    if (this.useRays && vis > 0.01) { this.rays.uniforms.tCol.value = this.a.texture; this.rays.uniforms.uSun.value.set(sx, sy); this.pass(this.rays, this.e); }
    const bl = (from, to, x, y) => { this.blur.uniforms.tCol.value = from.texture; this.blur.uniforms.uDir.value.set(x / to.width, y / to.height); this.pass(this.blur, to); };
    bl(this.a, this.b, 1, 0); bl(this.b, this.a, 0, 1); bl(this.a, this.c, 1.6, 0); bl(this.c, this.d, 0, 1.6); bl(this.d, this.c, 3, 0); bl(this.c, this.d, 0, 3);
    F.tCol.value = this.main.texture; F.tDep.value = this.main.depthTexture; F.tB1.value = this.a.texture; F.tB2.value = this.d.texture; F.tRay.value = this.e.texture; F.uRay.value = this.useRays ? vis * 1.15 : 0; F.uNear.value = cam.near; F.uFar.value = cam.far;
    this.pass(this.final, null);
  }
}
