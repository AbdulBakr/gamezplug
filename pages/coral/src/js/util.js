// Shared helpers: seeded random, procedural PBR textures, geometry batching, SDF meshing.
import * as THREE from 'three';
import { PICTURES } from './assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let seed = 1337;
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
export const rr = (a, b) => a + rnd() * (b - a);
export const pick = a => a[Math.floor(rnd() * a.length)];
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const uT = { value: 0 }, uB = { value: 0 }; // seconds, and beats of the song that is playing

const P = new Uint8Array(65536);
for (let i = 0; i < 65536; i++) P[i] = Math.floor(rnd() * 256);
const hash = (x, y) => P[((x & 255) + ((y & 255) << 8)) & 65535] / 255;
// value noise that repeats every `per` cells
export function noise(x, y, per = 256) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const m = v => ((v % per) + per) % per;
  const a = hash(m(xi), m(yi)), b = hash(m(xi + 1), m(yi)), c = hash(m(xi), m(yi + 1)), d = hash(m(xi + 1), m(yi + 1));
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(u, v, f = 4, o = 5) {
  let s = 0, a = .5, n = 0;
  for (let i = 0; i < o; i++) { s += a * noise(u * f + i * 17, v * f + i * 31, f); n += a; a *= .5; f *= 2; }
  return s / n;
}

// ---- photo-scanned surfaces and skies (Poly Haven, CC0), made small: only the colours are pictures, the relief is worked out from them
export const photo = {};
export const loadTex = async name => { const t = await new THREE.TextureLoader().loadAsync(PICTURES[name]); return t; }; // a dropped request gets another go
export async function loadPhotos(aniso) {
  const rough = { asphalt: .82, sand: .95, grass: .9, concrete: .8, deck: .72, plaster: .9 }, relief = { asphalt: 1.2, sand: 1.5, grass: 2, concrete: 1, deck: 1.6, plaster: 1 };
  await Promise.all([...Object.entries({ asphalt: 5, sand: 4, grass: 4, concrete: 3, deck: 2.4, plaster: 3 }).map(async ([n, size]) => {
    const im = (await loadTex(n)).image, c = document.createElement('canvas'), k = c.width = c.height = im.width, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const D = x.getImageData(0, 0, k, k).data;
    photo[n] = pbr(k, size, (u, v) => { const i = (Math.round((1 - v) * k - 1) * k + Math.round(u * k)) * 4, r = D[i] / 255, g = D[i + 1] / 255, b = D[i + 2] / 255; return [r, g, b, r * .3 + g * .59 + b * .11, rough[n]]; }, relief[n]);
    for (const t of Object.values(photo[n])) t.anisotropy = aniso;
  }), Promise.all(['day', 'dusk', 'night'].map(async n => { const t = await loadTex('sky-' + n); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; })).then(s => { photo.sky = s; })]);
}

// ---- PBR texture set: fn(u,v) => [r,g,b,height,roughness]; `size` = metres covered by one tile
export function pbr(px, size, fn, bump = 2) {
  const n = px, H = new Float32Array(n * n), c = new Uint8ClampedArray(n * n * 4), r = new Uint8ClampedArray(n * n * 4), nm = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, o = fn(x / n, y / n);
    c[i * 4] = o[0] * 255; c[i * 4 + 1] = o[1] * 255; c[i * 4 + 2] = o[2] * 255; c[i * 4 + 3] = 255;
    H[i] = o[3]; r[i * 4] = 255; r[i * 4 + 1] = o[4] * 255; r[i * 4 + 2] = 0; r[i * 4 + 3] = 255;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) * bump * n / 128;
    const dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * bump * n / 128;
    const l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    nm[i] = (-dx * l * .5 + .5) * 255; nm[i + 1] = (-dy * l * .5 + .5) * 255; nm[i + 2] = (l * .5 + .5) * 255; nm[i + 3] = 255;
  }
  const mk = (d, srgb) => {
    const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size); t.anisotropy = 8;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { map: mk(c, 1), normalMap: mk(nm), roughnessMap: mk(r) };
}
export function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / rep[0], 1 / rep[1]); }
  return t;
}
THREE.ShaderChunk.opaque_fragment += '\ngl_FragColor.rgb = min( max( gl_FragColor.rgb, vec3( 0. ) ), vec3( 12. ) );'; // a sun glint on flat glass must not run past what the picture can hold
export const std = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, ...o });

// ---- wind for instanced foliage
export function sway(mat, amp) {
  mat.onBeforeCompile = s => {
    s.uniforms.uT = uT;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x*.35 + instanceMatrix[3].z*.27;
      float sw = (sin(uT*1.3+ph)+.5*sin(uT*3.1+ph*2.+position.x))*${amp.toFixed(3)}*max(position.y,0.);
      transformed.x += sw; transformed.z += sw*.6;
      #endif`);
  };
  return mat;
}

// ---- static geometry batcher: everything with one material in one area becomes one draw call
export const colliders = [];
export const camBlocks = [];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
export class Batch {
  constructor(scene, cell = 130) { this.s = scene; this.cell = cell; this.b = new Map(); this.ox = this.oy = this.oz = 0; this.oa = 0; }
  at(x, y, z, a = 0) { this.ox = x; this.oy = y; this.oz = z; this.oa = a; return this; }
  geo(mat, g, x = 0, y = 0, z = 0, o = {}) {
    g = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); Q.setFromEuler(E);
    M.compose(V.set(x, y, z), Q, S.set(o.sx || o.s || 1, o.sy || o.s || 1, o.sz || o.s || 1)); g.applyMatrix4(M);
    if (this.oa) g.rotateY(this.oa);
    g.translate(this.ox, this.oy, this.oz);
    const n = g.attributes.position.count;
    if (!g.attributes.color || o.tint !== undefined) {
      C.set(o.tint ?? 0xffffff); const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    const p = g.attributes.position, key = mat.uuid + Math.floor(p.getX(0) / this.cell + .5);
    if (!this.b.has(key)) this.b.set(key, { mat, l: [] });
    this.b.get(key).l.push(g);
    if (o.col || o.cam) {
      g.computeBoundingBox(); const b = g.boundingBox;
      const c = { x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, z0: b.min.z, z1: b.max.z };
      if (o.col) colliders.push(c); camBlocks.push(c);
    }
    return this;
  }
  box(mat, w, h, d, x, y, z, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, D = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      let u = uv.getX(f * 4 + i) * D[f][0], v = uv.getY(f * 4 + i) * D[f][1];
      if (o.swap) [u, v] = [v, u];
      uv.setXY(f * 4 + i, u + (o.uo || 0), v + (o.vo || 0));
    }
    return this.geo(mat, g, x, y, z, o);
  }
  cyl(mat, r1, r2, h, x, y, z, o = {}) { return this.geo(mat, new THREE.CylinderGeometry(r1, r2, h, o.seg || 12, 1, !!o.open), x, y, z, o); }
  sph(mat, r, x, y, z, o = {}) { return this.geo(mat, new THREE.SphereGeometry(r, o.seg || 14, 10), x, y, z, o); }
  // thin bar between two points
  bar(mat, a, b, r, o = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
    const g = new THREE.CylinderGeometry(r, r, l, o.seg || 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.geo(mat, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, { tint: o.tint });
  }
  build(parent = this.s) {
    const out = [];
    for (const { mat, l } of this.b.values()) {
      const m = new THREE.Mesh(mergeGeometries(l), mat);
      m.castShadow = !mat.transparent && !mat.userData.noCast; m.receiveShadow = true; m.userData.noAO = !!mat.transparent; parent.add(m); out.push(m);
    }
    this.b.clear(); return out;
  }
}

// ---- signed distance fields -> smooth meshes (naive surface nets)
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
// round cone / capsule: [ax,ay,az,bx,by,bz,r1,r2,bone,sx,sz]
export function cap(p, x, y, z) {
  const sx = p[9] || 1, sz = p[10] || 1;
  const cx = (p[0] + p[3]) / 2, cz = (p[2] + p[5]) / 2;
  const qx = (x - cx) / sx + cx - p[0], qy = y - p[1], qz = (z - cz) / sz + cz - p[2];
  const bx = p[3] - p[0], by = p[4] - p[1], bz = p[5] - p[2], bb = bx * bx + by * by + bz * bz;
  const t = bb > 0 ? clamp((qx * bx + qy * by + qz * bz) / bb) : 0;
  const dx = qx - bx * t, dy = qy - by * t, dz = qz - bz * t;
  return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (p[6] + (p[7] - p[6]) * t)) * Math.min(sx, sz, 1);
}
export function surfaceNet(sdf, mn, mx, cell) {
  const nx = Math.ceil((mx[0] - mn[0]) / cell) + 1, ny = Math.ceil((mx[1] - mn[1]) / cell) + 1, nz = Math.ceil((mx[2] - mn[2]) / cell) + 1;
  const F = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) F[id(x, y, z)] = sdf(mn[0] + x * cell, mn[1] + y * cell, mn[2] + z * cell);
  const vi = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], nor = [];
  const c8 = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1, i >> 1 & 1, i >> 2]);
  const ed = []; for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) ed.push([i, i | b]);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = c8.map(c => F[id(x + c[0], y + c[1], z + c[2])]);
    let neg = 0; for (const q of v) if (q < 0) neg++;
    if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of ed) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]); sx += lerp(c8[a][0], c8[b][0], t); sy += lerp(c8[a][1], c8[b][1], t); sz += lerp(c8[a][2], c8[b][2], t); n++;
    }
    vi[id(x, y, z)] = pos.length / 3;
    const px = mn[0] + (x + sx / n) * cell, py = mn[1] + (y + sy / n) * cell, pz = mn[2] + (z + sz / n) * cell, e = cell * .6;
    pos.push(px, py, pz);
    const gx = sdf(px + e, py, pz) - sdf(px - e, py, pz), gy = sdf(px, py + e, pz) - sdf(px, py - e, pz), gz = sdf(px, py, pz + e) - sdf(px, py, pz - e), l = Math.hypot(gx, gy, gz) || 1;
    nor.push(gx / l, gy / l, gz / l);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = F[id(x, y, z)] < 0;
    if (a !== F[id(x + 1, y, z)] < 0) quad(vi[id(x, y - 1, z - 1)], vi[id(x, y, z - 1)], vi[id(x, y, z)], vi[id(x, y - 1, z)], !a);
    if (a !== F[id(x, y + 1, z)] < 0) quad(vi[id(x - 1, y, z - 1)], vi[id(x - 1, y, z)], vi[id(x, y, z)], vi[id(x, y, z - 1)], !a);
    if (a !== F[id(x, y, z + 1)] < 0) quad(vi[id(x - 1, y - 1, z)], vi[id(x, y - 1, z)], vi[id(x, y, z)], vi[id(x - 1, y, z)], !a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
