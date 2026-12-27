// Shared shader pieces: one procedural noise texture, sun-tinted fog with low mist, and the rock, water and light looks.
// Nothing is downloaded: every surface is computed from noise.
import * as THREE from "three";
import { noise2, clamp } from "./util.js";

export const SUN_DIR = new THREE.Vector3(-0.50, 0.66, -0.72).normalize();

const c = (h) => new THREE.Color(h);
/** Uniforms every material shares, so a change of canyon is one update. */
export const U = {
  uTime: { value: 0 }, uNoise: { value: null }, uSunDir: { value: SUN_DIR },
  uFogCol: { value: c("#888") }, uFogSun: { value: c("#fff") }, uFogDen: { value: 0.001 }, uFogY: { value: 0 }, uCave: { value: 0 },
  uRockA: { value: c("#888") }, uRockB: { value: c("#999") }, uRockC: { value: c("#555") }, uTop: { value: c("#aaa") }, uTopAt: { value: new THREE.Vector2(0.6, 0.9) }, uFloor: { value: c("#777") },
  uWater: { value: c("#246") }, uFoam: { value: c("#fff") }, uSkyTop: { value: c("#248") }, uSkyMid: { value: c("#48a") }, uHorizon: { value: c("#fc8") }, uSunCol: { value: c("#fff") },
  uCloud: { value: c("#fff") }, uCloudAmt: { value: 0.5 }, uStars: { value: 0 }, uRidge: { value: c("#777") },
};

/** A 512px tiling texture: r soft noise, g cracks, b and a the slope of the two together (a normal map in two channels). */
export function makeNoise(size = 512) {
  const h = new Float32Array(size * size), k = new Float32Array(size * size), out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let f = 0, a = 0.5, n = 8, cr = 0, ca = 0.5;
    for (let o = 0; o < 5; o++) { f += a * noise2((x / size) * n + o * 0, (y / size) * n, n); cr += ca * (1 - Math.abs(noise2((x / size) * n + 0.5, (y / size) * n + 0.5, n)) * 2); a *= 0.52; ca *= 0.52; n *= 2; }
    h[y * size + x] = clamp(0.5 + f * 0.85, 0, 1); k[y * size + x] = clamp(cr * 0.85, 0, 1);
  }
  const at = (x, y) => { const i = ((y + size) % size) * size + ((x + size) % size); return h[i] * 0.7 + k[i] * 0.55; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    out[i] = h[i / 4] * 255; out[i + 1] = k[i / 4] * 255;
    out[i + 2] = clamp(0.5 + (at(x - 1, y) - at(x + 1, y)) * 4, 0, 1) * 255; out[i + 3] = clamp(0.5 + (at(x, y - 1) - at(x, y + 1)) * 4, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const FOG_GLSL = /* glsl */ `
uniform vec3 uFogCol, uFogSun, uSunDir; uniform float uFogDen, uFogY, uCave;
vec3 fogColourAt(vec3 dir) {
  float s = max(dot(dir, uSunDir), 0.0);
  return mix(uFogCol, uFogSun * 1.25, pow(s, 5.0) * 0.75) * mix(1.0, 0.16, uCave);
}
float fogAmount(float d, float y) {
  float low = 1.0 + 1.7 * exp(-max(y - uFogY, 0.0) / 20.0);
  return 1.0 - exp(-pow(d * uFogDen * low, 1.35));
}
vec3 applyFog(vec3 col, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v);
  return mix(col, fogColourAt(v / d), fogAmount(d, wp.y));
}`;

THREE.ShaderChunk.fog_pars_vertex = "varying vec3 vFogPos;";
THREE.ShaderChunk.fog_vertex = `
vec4 fogW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  fogW = instanceMatrix * fogW;
#endif
vFogPos = (modelMatrix * fogW).xyz;`;
THREE.ShaderChunk.fog_pars_fragment = "varying vec3 vFogPos;\n" + FOG_GLSL;
THREE.ShaderChunk.fog_fragment = "gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogPos);";

/** Gives a built-in material the shared uniforms and fog, and any shader edits of its own. */
export function hook(mat, edit, key = "") {
  mat.onBeforeCompile = (sh) => { for (const k in U) sh.uniforms[k] = U[k]; edit?.(sh); };
  mat.customProgramCacheKey = () => key + (mat.userData.low ? "L" : "H");
  return mat;
}

/** Unlit light: gates, engine glows, crystals. Values over 1 feed the bloom. */
export function glowMaterial(colour, power = 2, o = {}) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), ...o });
  m.toneMapped = false;
  return hook(m, null, "glow" + (o.transparent ? "T" : ""));
}

export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vD; uniform sampler2D uNoise; uniform vec3 uSkyTop, uSkyMid, uHorizon, uCloud, uRidge, uSunCol; uniform float uCloudAmt, uStars, uTime; ${FOG_GLSL}
      float ridge(float a, float f, float s) { return texture2D(uNoise, vec2(a * f + s, 0.13 + s)).r * 0.75 + texture2D(uNoise, vec2(a * f * 3.7 + s, 0.61)).r * 0.25; }
      void main() {
        vec3 d = normalize(vD); float y = d.y, sd = max(dot(d, uSunDir), 0.0);
        vec3 col = mix(uHorizon, uSkyMid, smoothstep(0.0, 0.26, y)); col = mix(col, uSkyTop, smoothstep(0.16, 0.8, y));
        col += uSunCol * (pow(sd, 6.0) * 0.18 + pow(sd, 40.0) * 0.35);
        if (y > 0.02) {
          vec2 p = d.xz / (y + 0.12);
          float n = texture2D(uNoise, p * vec2(0.075, 0.13) + uTime * 0.0006).r * 0.62 + texture2D(uNoise, p * vec2(0.19, 0.35) - uTime * 0.0009).r * 0.38;
          float cl = smoothstep(1.0 - uCloudAmt, 1.22 - uCloudAmt, n + 0.05) * smoothstep(0.02, 0.2, y);
          vec3 lit = mix(uCloud * 0.62 + uSkyMid * 0.25, uCloud * 1.25 + uSunCol * pow(sd, 8.0) * 0.9, smoothstep(0.42, 0.7, n) * 0.5 + 0.5 * pow(sd, 3.0));
          col = mix(col, lit, cl * 0.8);
          if (uStars > 0.0) { vec2 q = d.xz / (y + 0.4) * 140.0, id = floor(q); float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
            float st = step(0.985, h) * smoothstep(0.28, 0.0, length(fract(q) - 0.5)) * (0.6 + 0.4 * sin(uTime * 3.0 + h * 900.0)); col += st * uStars * smoothstep(0.15, 0.55, y) * (1.0 - cl) * 1.6; }
        }
        float disc = smoothstep(0.99925, 0.9996, sd); col += uSunCol * disc * 9.0;
        // far ranges, one behind the other, sinking into the haze
        float az = atan(d.x, -d.z) / 6.2831853;
        vec3 fogC = fogColourAt(d) / mix(1.0, 0.16, uCave);
        float r1 = ridge(az, 3.0, 0.2) * 0.10 - 0.018, r2 = ridge(az, 5.0, 0.5) * 0.085 - 0.02;
        col = mix(col, mix(uRidge, fogC, 0.62), smoothstep(r1 + 0.002, r1 - 0.002, y));
        col = mix(col, mix(uRidge * 0.8, fogC, 0.42), smoothstep(r2 + 0.002, r2 - 0.002, y));
        col = mix(col, fogC, smoothstep(0.10, -0.03, y));
        gl_FragColor = vec4(col * mix(1.0, 0.85, uCave), 1.0);
      }`,
  });
}
