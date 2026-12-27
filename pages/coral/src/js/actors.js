// People, vehicles, tiger and bicycle. All models face +z.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PEOPLE, CARS } from './assets.js'; import { Moves } from './body.js';
import { clamp, lerp, ss, smin, cap, surfaceNet, noise, canvasTex, pbr, fbm, Batch, uT, loadTex } from './util.js';

const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ------------------------------------------------------------------ people
const BONES = [ // name, parent, x,y,z
  ['hips', -1, 0, .96, 0], ['spine', 0, 0, 1.08, 0], ['head', 14, 0, 1.6, .01],
  ['armL', 15, .2, 1.41, 0], ['foreL', 3, .285, 1.15, 0], ['armR', 16, -.2, 1.41, 0], ['foreR', 5, -.285, 1.15, 0],
  ['legL', 0, .1, .9, 0], ['shinL', 7, .105, .52, .01], ['footL', 8, .11, .08, -.02],
  ['legR', 0, -.1, .9, 0], ['shinR', 10, -.105, .52, .01], ['footR', 11, -.11, .08, -.02],
  ['chest', 1, 0, 1.22, 0], ['neck', 13, 0, 1.53, 0], ['clavL', 13, .07, 1.46, 0], ['clavR', 13, -.07, 1.46, 0], ['handL', 4, .35, .9, .03], ['handR', 6, -.35, .9, .03],
  ['finL', 17, .36, .82, .04], ['finR', 18, -.36, .82, .04], ['tipL', 19, .36, .78, .05], ['tipR', 20, -.36, .78, .05], ['toeL', 9, .13, .02, .12], ['toeR', 12, -.13, .02, .12]];

function prims(f) {
  const sh = f ? .86 : 1, a = f ? .8 : 1, w = f ? .86 : 1, p = [], add = (...q) => p.push(q);
  add(-.065, .95, 0, .065, .95, 0, f ? .13 : .122, f ? .13 : .122, 0, 1, .88);
  add(0, 1.02, .005, 0, 1.2, .012, .125 * w, .13 * w, 1, 1.18, .85);
  add(-.075 * sh, 1.33, 0, .075 * sh, 1.33, 0, .128 * w, .128 * w, 1, 1, .86);
  add(-.13 * sh, 1.42, -.012, .13 * sh, 1.42, -.012, .066, .066, 1);
  for (const s of [1, -1]) {
    const L = s > 0;
    add(s * .072, f ? 1.3 : 1.345, f ? .085 : .062, s * .078, f ? 1.29 : 1.34, f ? .09 : .062, f ? .068 : .07, f ? .068 : .07, 1);
    add(s * .1 * sh, 1.18, -.02, s * .142 * sh, 1.36, -.02, .05, .068 * w, 1);
    add(s * .025, 1.515, -.02, s * .15 * sh, 1.445, -.018, .046 * w, .045 * w, 1);
    add(s * .198 * sh, 1.405, -.008, s * .215 * sh, 1.35, -.006, .064 * a, .06 * a, L ? 3 : 5);
    add(s * .2 * sh, 1.4, 0, s * .283, 1.15, 0, .054 * a, .042 * a, L ? 3 : 5);
    add(s * .283, 1.15, 0, s * .302, 1.08, .008, .042 * a, .045 * a, L ? 4 : 6);
    add(s * .302, 1.08, .008, s * .34, .925, .03, .045 * a, .027, L ? 4 : 6);
    add(s * .345, .895, .032, s * .362, .835, .042, .034, .033, L ? 4 : 6, .75, 1.1);
    add(s * .362, .825, .042, s * .362, .77, .056, .026, .02, L ? 4 : 6, .8, 1.35);
    add(s * .342, .88, .058, s * .345, .825, .088, .014, .011, L ? 4 : 6);
    add(s * .095, .9, 0, s * .105, .53, .012, f ? .094 : .09, .056, L ? 7 : 10);
    add(s * .07, .94, -.055, s * .075, .89, -.058, .088, .08, 0);
    add(s * .105, .52, .014, s * .11, .1, -.012, .053, .034, L ? 8 : 11);
    add(s * .107, .42, -.022, s * .109, .28, -.026, .046, .034, L ? 8 : 11);
    add(s * .11, .05, -.045, s * .122, .034, .125, .043, .03, L ? 9 : 12, 1.05, 1);
  }
  add(0, 1.45, -.012, 0, 1.58, .008, f ? .047 : .058, f ? .044 : .055, 2);
  add(0, 1.7, -.014, 0, 1.69, -.005, .097, .095, 2, .84, 1.04);
  add(0, 1.65, .03, 0, 1.597, .052, .066, f ? .036 : .043, 2, .95, 1);
  add(0, 1.682, .088, 0, 1.645, .106, .0075, .0115, 2); add(-.012, 1.642, .096, .012, 1.642, .096, .007, .007, 2);
  for (const s of [1, -1]) { add(s * .034, 1.612, .018, s * .022, 1.594, .05, f ? .03 : .038, f ? .026 : .03, 2); add(s * .044, 1.655, .052, s * .05, 1.65, .035, .026, .024, 2); }
  add(-.036, 1.699, .074, .036, 1.699, .074, .014, .014, 2);
  add(-.014, 1.6135, .086, .014, 1.6135, .086, .0085, .0085, 2);
  add(.081, 1.665, -.008, .083, 1.64, -.004, .017, .012, 2, .5, 1.3); add(-.081, 1.665, -.008, -.083, 1.64, -.004, .017, .012, 2, .5, 1.3);
  return p;
}
const uni = (ps, x, y, z, k = .045) => { let d = 9; for (const p of ps) { const e = cap(p, x, y, z); d = e - d > k ? d : smin(d, e, p[8] === 2 ? lerp(k, .024, ss(1.53, 1.61, y)) : k); } return d; };
const smax = (a, ...r) => r.reduce((m, v) => -smin(-m, -v, .014), a);

const camo = canvasTex(256, 256, (c, w) => { c.fillStyle = '#8f8263'; c.fillRect(0, 0, w, w); const id = c.getImageData(0, 0, w, w), P = [[92, 82, 55], [62, 60, 42], [140, 128, 98], [48, 42, 32]]; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / w; P.forEach((q, k) => { if (fbm(u + k * .3, v + k * .17, 6, 3) > .57 + k * .012) id.data.set(q, (y * w + x) * 4); }); } c.putImageData(id, 0, 0); }, [.5, .5]);
const floral = canvasTex(512, 512, (c, w) => {
  c.fillStyle = '#17181c'; c.fillRect(0, 0, w, w); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = r() * w, y = r() * w, R = 26 + r() * 34, a0 = r() * 6.3, k = i % 3, g = 150 + r() * 90 | 0;
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, w], [0, -w]]) {
      c.save(); c.translate(x + ox, y + oy); c.rotate(a0); c.fillStyle = c.strokeStyle = `rgb(${g},${g - 4},${g - 14})`;
      if (k) for (let j = 0; j < 7; j++) { c.save(); c.translate(0, -R + j * R * .32); for (const q of [-1, 1]) { c.save(); c.rotate(q * .9); c.beginPath(); c.ellipse(0, -R * .3, R * .07, R * .34 * (1 - j * .07), 0, 0, 7); c.fill(); c.restore(); } c.restore(); }
      else for (let j = 0; j < 5; j++) { c.rotate(1.2566); c.beginPath(); c.ellipse(0, -R * .5, R * .27, R * .46, 0, 0, 7); c.fill(); c.fillStyle = '#55555a'; c.fillRect(-1, -R * .8, 2, R * .6); c.fillStyle = `rgb(${g},${g - 4},${g - 14})`; }
      c.restore();
    }
  }
}, [.55, .55]);
const weave = pbr(128, .06, (u, v) => { const h = .5 + .25 * Math.sin(u * 50.265) + .25 * Math.sin(v * 50.265); return [1, 1, 1, h * .4, .9]; }, .6);

// o: {f, cell, skin, hair, top:'tank'|'tee'|'shirt'|'bikini'|'none', topC, botC, bot:'shorts'|'brief', cap, capC, tex}
export function humanParts(o) {
  const B = prims(o.f), cell = o.cell || .022, skin = col(o.skin || 0xc08a68), hairC = col(o.hair || 0x2a1c12), parts = [];
  const torso = B.filter(p => p[8] < 2), legs = B.filter(p => p[8] === 0 || p[8] === 7 || p[8] === 10 || p[8] === 1 && p[1] < 1.1), arms = B.filter(p => p[8] === 3 || p[8] === 5), feet = B.filter(p => [8, 9, 11, 12].includes(p[8]));
  const wr = (x, y, z) => .0035 * Math.sin(y * 46 + x * 25 + Math.sin(z * 30) * 2) + .0025 * Math.sin(x * 60 - y * 22);
  const add = (name, sdf, mn, mx, cf, c = cell) => {
    if (o.only && o.only !== name) return;
    const g = surfaceNet(sdf, mn, mx, c), p = g.attributes.position, n = p.count, C = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = cf(x, y, z), b = new Array(13).fill(9);
      C.set(q, i * 3); const a = Math.atan2(x, -z); uv[i * 2] = Math.abs(x) > .2 && y > .75 ? z * 1.2 + x : a * .16; uv[i * 2 + 1] = y;
      for (const r of B) b[r[8]] = Math.min(b[r[8]], cap(r, x, y, z));
      const m = Math.min(...b), w = b.map((d, j) => [Math.exp(-(d - m) * 42), j]).sort((s, t) => t[0] - s[0]).slice(0, 4), t = w.reduce((s, e) => s + e[0], 0);
      w.forEach((e, j) => { si[i * 4 + j] = e[1]; sw[i * 4 + j] = e[0] / t; });
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    parts.push([name, g]);
  };
  const dark = mix(skin, [.25, .08, .05], .35);
  const headP = B.filter(p => p[8] < 3), skinC = (x, y, z) => {
    let c = mix(skin, [skin[0] * 1.05, skin[1] * .82, skin[2] * .75], noise(x * 14 + 40, y * 14 + z * 9 + 40) * .7);
    if (!o.f && y > 1.52 && y < 1.66) c = mix(c, hairC, .34 * ss(1.54, 1.585, y) * ss(-.02, .03, z) * ss(1.65, 1.625, y + (z > .08 ? .02 - Math.min(.02, Math.abs(x)) : 0)));
    if (Math.abs(y - 1.6135) < .0075 && Math.abs(x) < .024 && z > .08) c = Math.abs(y - 1.6135) < .0022 ? [.16, .06, .05] : mix(skin, [.42, .13, .1], .55);
    if (o.bot === 'brief' && y < 1.02 && y > .84 + Math.abs(x) * .55) c = col(o.botC);
    if (o.top === 'bikini' && y > 1.25 && y < 1.345 && (z > .05 || y < 1.285) && Math.abs(x) < .19) c = col(o.topC);
    if (Math.abs(y - 1.7015 + Math.abs(x) * .06) < .0055 && z > .055 && Math.abs(x) > .015 && Math.abs(x) < .054) c = hairC;
    return y < .1 && o.shoe === undefined ? mix(c, dark, .3) : c;
  };
  add('skin', (x, y, z) => uni(B, x, y, z) + .035 * ss(1.5, 1.53, y), [-.43, -.02, -.2], [.43, 1.53, .2], skinC); // neck tucks under the head mesh
  add('skin', (x, y, z) => uni(headP, x, y, z) + .025 * ss(1.5, 1.475, y), [-.12, 1.47, -.16], [.12, 1.82, .16], skinC, cell < .02 ? .0062 : .0125);
  if (o.shoe !== undefined) add('cloth', (x, y, z) => Math.max(uni(feet, x, y, z) - .013, y - .1, -y - .002), [-.2, -.02, -.13], [.2, .13, .2], (x, y) => y < .022 ? [.8, .78, .74] : col(o.shoe));
  if (o.bot === 'shorts') add('shorts', (x, y, z) => Math.max(uni(legs, x, y, z, .06) - .017 - .022 * ss(.85, .5, y) - wr(x, y, z), y - 1.0, .55 - y), [-.27, .5, -.22], [.27, 1.05, .2], () => o.tex ? [1, 1, 1] : col(o.botC));
  if (o.top === 'tank') add('top', (x, y, z) => {
    const d = uni(torso, x, y, z) - .013 - .026 * ss(1.16, .97, y) - wr(x, y, z), ax = Math.abs(x);
    return smax(d, .905 - y, .088 - Math.hypot((ax - .213) * 1.15, (y - 1.415) * .72, z * .6), .1 - Math.hypot(x, (y - 1.53) * .72, (z - .03) * .8));
  }, [-.32, .87, -.25], [.32, 1.55, .25], () => col(o.topC), cell < .02 ? .0088 : cell);
  if (o.top === 'tee' || o.top === 'shirt') add('top', (x, y, z) => {
    const d = smin(uni(torso, x, y, z) - .021 - .036 * ss(1.24, 1.0, y), uni(arms, x, y, z) - .021, .05) - wr(x, y, z), ax = Math.abs(x);
    return smax(d, .9 - y, ax > .19 ? 1.235 - y + (ax - .28) * .3 : -9, .075 - Math.hypot(x, (y - 1.545) * .8, z - .015), o.top === 'shirt' && z > 0 ? (.012 + ss(1.2, 1.5, y) * .05) - ax : -9);
  }, [-.36, .85, -.26], [.36, 1.55, .26], () => o.tex ? [1, 1, 1] : col(o.topC), cell < .02 ? .0088 : cell);
  const hd = (x, y, z) => cap([0, 1.7, -.014, 0, 1.69, -.005, .097, .095, 2, .84, 1.04], x, y, z);
  if (o.cap) add('cap', (x, y, z) => Math.min(Math.max(hd(x, y, z) - .017, 1.684 + .04 * ss(-.04, .07, z) - y), Math.max(Math.hypot(x / .085, (z + .125) / .085) - 1, Math.abs(y - 1.692 - (z + .1) * .25 + x * x * 2.4) - .006) * .06), [-.12, 1.62, -.25], [.12, 1.85, .14], (x, y, z) => z < -.03 && y > 1.69 || z < -.1 ? col(0x77757a) : col(0x1d1c1f), Math.min(cell, .011));
  add('hair', (x, y, z) => { const long = o.f ? cap([0, 1.68, -.05, 0, 1.5, -.075, .08, .05, 2], x, y, z) : 9; return Math.max(Math.min(hd(x, y, z) - (o.cap ? .006 : .02), long) - .004 * Math.sin(x * 160) * Math.sin(y * 40), (o.f ? 1.4 : 1.615) - y, z - lerp(-.02, .085, ss(1.68, 1.74, y))); }, [-.13, 1.4, -.17], [.13, 1.85, .14], () => hairC, Math.min(cell, .016));
  if (o.only) return parts;
  const eye = []; for (const s of [-1, 1]) for (const [r, z, c] of [[.0125, .0815, [.66, .62, .58]], [.0072, .0885, [.09, .05, .03]]]) {
    const g = new THREE.SphereGeometry(r, 8, 6).scale(1.15, .62, 1).translate(s * .0315, 1.679, z), n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array(n).fill(c).flat(), 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array(n).fill([2, 0, 0, 0]).flat(), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array(n).fill([1, 0, 0, 0]).flat(), 4)); eye.push(g);
  }
  parts.push(['hair', mergeGeometries(eye)]);
  return parts;
}
export class Human {
  constructor(parts, mats, BN = BONES) {
    this.root = new THREE.Group(); this.b = {}; this.ph = Math.random() * 6; this.mesh = {};
    const bones = BN.map(([n, p, x, y, z]) => { const b = new THREE.Bone(); const q = p < 0 ? [0, 0, 0] : BN[p].slice(2); b.position.set(x - q[0], y - q[1], z - q[2]); b.name = n; this.b[n] = b; return b; });
    BN.forEach(([, p], i) => { if (p >= 0) bones[p].add(bones[i]); });
    this.root.add(bones[0]); this.root.updateMatrixWorld(true); bones[0].visible = false;
    const sk = new THREE.Skeleton(bones);
    for (const [n, g] of parts) {
      const m = new THREE.SkinnedMesh(g, mats[n] || mats.all); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.6); this.root.add(m); m.layers.set(1); (this.mesh[n] ??= []).push(m);
    }
    this.w = 0; this.setup(); this.stand(0);
  }
  sit(h = .42, recline = 0, legs = 1.45) {
    this.reset(); const b = this.b; b.hips.position.y = h + .1; b.hips.rotation.x = -recline; b.legL.rotation.x = b.legR.rotation.x = -legs + recline; b.legL.rotation.y = .12; b.legR.rotation.y = -.12;
    b.shinL.rotation.x = b.shinR.rotation.x = legs > 1.3 ? 1.4 : .15; b.armL.rotation.set(-.55, 0, -.1); b.armR.rotation.set(-.55, 0, .1); b.foreL.rotation.x = b.foreR.rotation.x = -.7;
  }
  bike(ph) {
    this.reset(); const b = this.b, L = Math.sin(ph) * .33, R = -L; b.hips.position.y = 1.0; b.hips.rotation.x = .12; b.spine.rotation.x = .18; b.head.rotation.x = -.2;
    b.legL.rotation.x = -1.05 + L; b.legR.rotation.x = -1.05 + R; b.shinL.rotation.x = 1.15 - L * .9; b.shinR.rotation.x = 1.15 - R * .9;
    b.armL.rotation.set(-.44, 0, .01); b.armR.rotation.set(-.44, 0, -.01); b.foreL.rotation.set(-.795, 0, -.3); b.foreR.rotation.set(-.795, 0, .3);
  }
  detail(near, shadow) { if (this.phone) this.phone.visible = near; for (const k in this.mesh) for (const m of this.mesh[k]) { if (this.far) m.geometry = near ? this.near : this.far; m.castShadow = shadow; } }
  swim(ph) { this.reset(); const b = this.b; b.hips.rotation.x = 1.35; b.hips.position.y = 1.32; b.head.rotation.x = -.8; b.armL.rotation.x = -3 + Math.sin(ph) * 1.3; b.armR.rotation.x = -3 - Math.sin(ph) * 1.3; b.legL.rotation.x = Math.sin(ph * 3) * .25; b.legR.rotation.x = -b.legL.rotation.x; }
}
Object.assign(Human.prototype, Moves);
const S = o => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.FrontSide, ...o });
// Realistic bodies: Microsoft Rocketbox avatars (MIT, see people/LICENSE.txt), refitted to the rig above.
const geo = {}; export const tex = {};
export const unpack = k => {
  if (geo[k]) return geo[k];
  const { piv, position, uv, normal, skinIndex, skinWeight, index, far: farIndex } = PEOPLE[k], g = new THREE.BufferGeometry(), far = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position.map(v => v * 2.2), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4)); g.setIndex(new THREE.BufferAttribute(index, 1));
  for (const a in g.attributes) far.setAttribute(a, g.attributes[a]); far.setIndex(new THREE.BufferAttribute(farIndex, 1));
  return geo[k] = { g, far, bones: BONES.map(([b, q], x) => [b, q, ...piv[x]]) };
};
const CAST = [['polo', 'polo', 1], ['dressF', 'dressF', 1], ['swimM', 'swimM1'], ['swimF', 'swimF1'], ['swimM', 'swimM2'], ['swimF', 'swimF2'], ['polo', 'polo', 1], ['dressF', 'dressF', 1], ['swimF', 'swimF1'], ['swimM', 'swimM1']];
export async function loadPeople() {
  await Promise.all(['me', 'shirt', ...new Set(CAST.map(c => c[1]))].map(async n => { const t = tex[n] = await loadTex(n); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }));
  // the hero in the beach shirt: the same picture with another left half, which is the clothes
  const a = tex.me.image, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = a.width; c.height = a.height; x.drawImage(a, 0, 0); x.clearRect(0, 0, c.width / 2, c.height); x.drawImage(tex.shirt.image, 0, 0, c.width / 2, c.height); const t = tex.me2 = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  for (const k of ['me', 'me2']) tex[k].anisotropy = 8;
}
// small hard things worn by one bone: modelled in the rest pose, carried by that bone alone
const worn = (g, bone, BN) => { const n = g.attributes.position.count, k = BN.findIndex(b => b[0] === bone); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : k), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4)); return g; };
const wire = (pts, r, closed = false, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), n, r, 7, closed);
// The hero's build: tall, broad in the shoulders and arms, narrow at the waist, a stronger jaw. Skin and joints are moved together.
const TALL = 1.055, curve = (pts, y) => { let i = 1; while (i < pts.length - 1 && y > pts[i][0]) i++; const [a, x] = pts[i - 1], [b, z] = pts[i], k = clamp((y - a) / (b - a)); return x + (z - x) * k * k * (3 - 2 * k); };
function build(me) {
  me.built = 1; const g = me.g, P = g.attributes.position, S = g.attributes.skinIndex, W = g.attributes.skinWeight, U = g.attributes.uv, B = me.bones, no = n => B.findIndex(b => b[0] === n), J = n => B[no(n)].slice(2);
  const wide = [[.86, 1], [1.02, .965], [1.12, .975], [1.30, 1.055], [1.43, 1.085], [1.50, 1.06], [1.545, 1.03], [1.60, 1]], deep = [[.86, 1], [1.04, .93], [1.14, .96], [1.32, 1.06], [1.42, 1.05], [1.52, 1.03], [1.60, 1]], out = .211 * .085 + .002;
  const armS = new Set(['armL', 'foreL', 'handL', 'finL', 'tipL', 'armR', 'foreR', 'handR', 'finR', 'tipR'].map(no)), hd = no('head'), a0 = J('armL'), a1 = J('foreL'), a2 = J('handL');
  const arm = (x, y, z) => { const s = Math.sign(x) || 1, X = Math.abs(x), q = y > a1[1] ? [a0, a1] : [a1, a2], t = clamp((q[0][1] - y) / (q[0][1] - q[1][1]), 0, 1.0), ax = q[0][0] + (q[1][0] - q[0][0]) * t, az = q[0][2] + (q[1][2] - q[0][2]) * t, k = curve([[.90, 1], [1.02, 1.05], [1.13, 1.07], [1.24, 1.11], [1.36, 1.10], [1.46, 1.05]], y); return [s * (ax + (X - ax) * k + out), y, az + (z - az) * k]; };
  const torso = (x, y, z) => [x * curve(wide, y), y, z * curve(deep, y)], O = [0, 1.60, .01];
  const head = (x, y, z) => { // chin forward and square, cheeks a touch leaner, the whole head slightly smaller on the bigger body
    const jaw = Math.exp(-(((y - 1.605) / .026) ** 2)) * ss(-.02, .05, z), chin = Math.exp(-((x / .030) ** 2) - ((y - 1.590) / .020) ** 2) * ss(.06, .11, z), cheek = Math.exp(-(((y - 1.652) / .020) ** 2)) * ss(.03, .09, z) * ss(.025, .05, Math.abs(x)); x *= 1 + .085 * jaw * ss(.02, .045, Math.abs(x)) - .035 * cheek; z += .006 * chin; y -= .0045 * chin; const k = .965, u = ss(1.545, 1.60, y); return [O[0] + (x - O[0]) * (1 + (k - 1) * u), O[1] + (y - O[1]) * (y > O[1] ? k : 1), O[2] + (z - O[2]) * (1 + (k - 1) * u)]; };
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let w = 0; for (const f of ['X', 'Y', 'Z', 'W']) if (armS.has(S['get' + f](i))) w += W['get' + f](i); let q; if (U.getX(i) > .5) { const u = ss(1.53, 1.58, y), a = torso(x, y, z), b = head(x, y, z); q = a.map((v, j) => v + (b[j] - v) * u); } else { const a = torso(x, y, z), b = arm(x, y, z); w = ss(.0, .8, w); q = a.map((v, j) => v + (b[j] - v) * w); } P.setXYZ(i, q[0] * TALL, q[1] * TALL, q[2] * TALL); }
  for (const b of B) { const q = b.slice(2), n = b[0].replace(/[LR]$/, ''), r = ['arm', 'fore', 'hand', 'fin', 'tip'].includes(n) ? [q[0] + Math.sign(q[0]) * out, q[1], q[2]] : ['clav', 'chest', 'spine', 'neck'].includes(n) ? torso(...q) : q; b[2] = r[0] * TALL; b[3] = r[1] * TALL; b[4] = r[2] * TALL; }
  // the old short fringe goes; the painted scalp stays underneath the long hair
  let nose = 0; for (let i = 0; i < P.count; i++) if (U.getX(i) > .5 && Math.abs(P.getY(i) / TALL - 1.66) < .05 && P.getZ(i) > P.getZ(nose)) nose = i; const up = U.getY(nose) > .5, ix = g.index.array, keep = []; for (let i = 0; i < ix.length; i += 3) { const c = [ix[i], ix[i + 1], ix[i + 2]]; if (!c.every(j => U.getX(j) > .5 && (up ? U.getY(j) < .251 : U.getY(j) > .749))) keep.push(...c); } g.setIndex(keep); g.computeBoundingSphere();
  const N = g.attributes.normal, nn = g.clone(); nn.computeVertexNormals(); const K = nn.attributes.normal, seam = {}; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 5e3)).join(); const e = seam[k] ??= [0, 0, 0]; e[0] += K.getX(i); e[1] += K.getY(i); e[2] += K.getZ(i); } for (let i = 0; i < P.count; i++) { const e = seam[[P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 5e3)).join()], l = Math.hypot(...e); if (l > .01 && U.getX(i) <= .5) N.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); }
}
// Short hair, combed back: ribbons of strands that follow the skull
function shortHair(BN, G0) {
  const HP = []; { const p = G0.attributes.position, u = G0.attributes.uv, used = new Set(G0.index.array); for (const i of used) if (u.getX(i) > .5 && p.getY(i) > 1.60 * TALL && p.getZ(i) < .115 * TALL) HP.push([p.getX(i), p.getY(i) - 1.70 * TALL, p.getZ(i) - .016 * TALL]); } for (const q of HP) { q[3] = Math.hypot(q[0], q[1], q[2]); q[0] /= q[3]; q[1] /= q[3]; q[2] /= q[3]; }
  const skull = v => { const l = Math.hypot(...v), a = v[0] / l, b = v[1] / l, c = v[2] / l; let w = 0, r = 0, m = 0; for (const q of HP) { const d = 1 - a * q[0] - b * q[1] - c * q[2]; if (d < .06) { const e = Math.exp(-d * 90); w += e; r += e * q[3]; if (d < .022) m = Math.max(m, q[3]); } } return w > 1e-4 ? Math.max(r / w, m * .985) : 0; };
  let sd = 11; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, r2 = (a, b) => a + (b - a) * rn(), k = .965 * TALL, C0 = [0, 1.70 * TALL, .016 * TALL], R = [.0905 * k, .118 * k, .122 * k], P = [], N = [], U = [], C = [], I = [], SI = [], SW = [], id = n => BN.findIndex(b => b[0] === n), H = id('head'), NK = id('neck'), CH = id('chest');
  const strand = (th, ph, lift, len, wd, tone, vol = 0) => { // th: from the crown down, ph: round from the front
    let n = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)], p = (r => n.map((v, i) => C0[i] + v * r))((skull(n) || .115) + lift), M = 9, st = len / M, b0 = P.length / 3, wv = r2(0, 6), sd2 = Math.sign(n[0]) || 1, off = false, flick = r2(-.12, .34), prev = null;
    for (let i = 0; i <= M; i++) {
      const t = i / M, rel = [(p[0] - C0[0]) / R[0], (p[1] - C0[1]) / R[1], (p[2] - C0[2]) / R[2]], l = Math.hypot(...rel), nr = [rel[0] / R[0], rel[1] / R[1] * (off ? .1 : 1), rel[2] / R[2]], nl = Math.hypot(...nr) || 1; n = nr.map(v => v / nl);
      const back = ss(.35, -.55, rel[2]), low = ss(.42, -.35, rel[1]); let d = [sd2 * .10 * (1 - low), lerpN(.10, -1, Math.max(back, low * .9)), lerpN(-1, -.12, Math.max(back * .9, low * .75))]; if (low > .5) { d[0] += -Math.sign(p[0]) * .10 * low + Math.sin(t * 9 + wv) * .10; d[2] += Math.sin(t * 8 + wv * 1.7) * .10 - flick * ss(.75, 1, t); }
      const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (!off) d = d.map((v, j) => v - n[j] * dn); let dl = Math.hypot(...d) || 1; d = d.map(v => v / dl); if (prev) { d = d.map((v, j) => prev[j] * .45 + v * .55); dl = Math.hypot(...d); d = d.map(v => v / dl); } prev = d;
      const sx = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], w = wd * (.55 + .45 * Math.sin(Math.min(1, t * 2.4) * 1.57)) * (1 - .45 * ss(.8, 1, t)), w2 = ss(1.60 * TALL, 1.50 * TALL, p[1]);
      for (const s of [-1, 0, 1]) { const a = Math.abs(s); P.push(p[0] + sx[0] * s * w - n[0] * a * w * .22, p[1] + sx[1] * s * w - n[1] * a * w * .22, p[2] + sx[2] * s * w - n[2] * a * w * .22); const q = [n[0] + sx[0] * s * .45, n[1] + sx[1] * s * .45 + .12, n[2] + sx[2] * s * .45], ql = Math.hypot(...q); N.push(q[0] / ql, q[1] / ql, q[2] / ql); U.push(tone[1] + (s * .5 + .5) * .25, 1 - t); const z = tone[0] * lerpN(.62, 1.12, ss(0, .7, t)) * (lift < .005 ? .72 : 1); C.push(z, z, z); SI.push(H, NK, CH, 0); SW.push(1 - w2, w2 * .6, w2 * .4, 0); }
      p = p.map((v, j) => v + d[j] * st); const q = [(p[0] - C0[0]) / R[0], (p[1] - C0[1]) / R[1], (p[2] - C0[2]) / R[2]]; if (q[1] > -.30) { const e = p.map((v, j) => v - C0[j]), L = Math.hypot(...e), r = skull(e) || L; p = e.map((v, j) => C0[j] + v / L * r + lift + vol * Math.sin(Math.PI * Math.min(1, .1 + t * .86))); } else { off = true; const nx = .080 * k + lift, nz = .090 * k + lift, cx = p[0] / nx, cz = (p[2] - C0[2] + .004) / nz, L = Math.hypot(cx, cz); const col = ss(1.535 * TALL, 1.47 * TALL, p[1]) * .038; const mn = 1 + col / .08; if (L < mn) { p[0] *= mn / L; p[2] = C0[2] - .004 + cz * mn / L * nz; } }
    }
    for (let i = 0; i < M; i++) for (const q of [0, 1]) { const a = b0 + i * 3 + q; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  };
  // from the hairline over the top, down the sides and at the back, in three layers
  const line = ph => { const f = Math.abs(ph); return f < .5 ? .80 : f < 1.0 ? lerpN(.80, 1.12, (f - .5) / .5) : f < 1.45 ? lerpN(1.12, 1.42, (f - 1) / .45) : 1.62; };
  for (let L = 0; L < 3; L++) for (let i = 0; i < [58, 62, 46][L]; i++) { const ph = ((i + r2(-.35, .35)) / [58, 62, 46][L] * 2 - 1) * 3.14159, e = Math.min(1.12, line(ph)), th = e * [r2(.90, 1), r2(.55, .9), r2(.15, .6)][L], fr = Math.max(0, Math.cos(ph)); strand(th, ph, .002 + L * .003 + r2(0, .002), r2(.062, .092), r2(.008, .013), [r2(.78, 1.08), Math.floor(rn() * 4) * .25], .005 + .008 * fr * r2(.8, 1.1)); } // the top, combed back with some height in front
  for (let i = 0; i < 230; i++) { const ph = r2(1.15, 3.1416) * (i % 2 ? 1 : -1), e = line(ph); strand(lerpN(1.0, Math.min(e + .22, 1.86), rn()), ph, .001 + r2(0, .0018), r2(.024, .040), r2(.007, .011), [r2(.5, .68), Math.floor(rn() * 4) * .25], .0012); } // sides and back kept short
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(U, 2)); g.setAttribute('color', F(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', F(SW, 4)); g.setIndex(I);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024; const c = cv.getContext('2d'); for (let q = 0; q < 4; q++) { const x0 = q * 128; for (let i = 0; i < 150; i++) { const f = i / 150, x = x0 + 8 + rn() * 112, e = Math.abs((x - x0) / 64 - 1), y1 = 1024 * (1 - (.02 + e * .10) * rn()), y0 = 1024 * (e * .03 * rn()) , v = r2(.55, 1.3) * (.55 + f * .6), dx = r2(-7, 7), end = 1024 * (rn() ** 2 * .22 + .0); c.strokeStyle = `rgb(${74 * v | 0},${50 * v | 0},${33 * v | 0})`; c.lineWidth = r2(1.6, 4.6) * (1 - f * .4); c.beginPath(); c.moveTo(x, end + y0); c.bezierCurveTo(x + dx, 340, x - dx, 680, x + dx * .4, y1); c.stroke(); } }
  { const d = c.getImageData(0, 0, 512, 1024), a = d.data; for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 8) { a[i] = 40; a[i + 1] = 27; a[i + 2] = 18; } c.putImageData(d, 0, 0); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshPhysicalMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide, alphaTest: .42, roughness: .6, specularIntensity: .32, specularColor: 0xc08a5a, envMapIntensity: .5 }), sw = { value: new THREE.Vector3() }; m.onBeforeCompile = q => { q.uniforms.sw = sw; q.vertexShader = 'uniform vec3 sw;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = 1. - uv.y; transformed += sw * k * k * .10; }'); }; return [g, m, sw];
}
const lerpN = (a, b, k) => a + (b - a) * k;
export function makePlayer() {
  const me = unpack('me'); if (!me.built) build(me); const BN = me.bones, body = a => { const m = new THREE.MeshStandardMaterial({ map: tex[a], roughness: .72, side: THREE.DoubleSide, alphaTest: .42 }); m.onBeforeCompile = lift; return m; };
  const plain = body('me'), print = body('me2'), gold = new THREE.MeshStandardMaterial({ color: 0xe0ac4c, metalness: 1, roughness: .24 }), lens = new THREE.MeshPhysicalMaterial({ color: 0x120c08, roughness: .06, metalness: .2, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.3 }), dial = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: .2, metalness: .4 });
  // sunglasses: a thin gold wire frame, squared aviator lenses that wrap a little
  const EY = 1.699, EZ = .139, HK = .965 * TALL, fit = g => { g.translate(0, -1.60, -.01).scale(HK, HK, HK).translate(0, 1.60 * TALL, .01 * TALL); return g; }, rim = s => Array.from({ length: 20 }, (_, i) => { const a = i / 20 * 6.2832, c = Math.cos(a), q = Math.sin(a), p = 2 / 2.9, u = Math.sign(c) * Math.abs(c) ** p, v = Math.sign(q) * Math.abs(q) ** p, x = .0345 + u * .0275 * (1 + v * .10), y = v * .0215 - .002; return [s * x, EY + y, EZ - (x * 2.6) ** 2 * .55 + y * .10]; });
  const frame = [], glass = []; for (const s of [1, -1]) { const R = rim(s); frame.push(wire(R, .0013, true, 60)); const c = [s * .0345, EY - .002, EZ - .0015], P = [], ix = []; P.push(...c); R.forEach(p => P.push(...p)); for (let i = 0; i < 20; i++) ix.push(0, 1 + (s > 0 ? i : (i + 1) % 20), 1 + (s > 0 ? (i + 1) % 20 : i)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); glass.push(worn(fit(g), 'head', BN)); const o = R[1]; frame.push(wire([[o[0], EY + .010, o[2]], [s * .078, EY + .011, EZ - .040], [s * .094, EY + .010, .055], [s * .101, EY + .006, -.005], [s * .101, EY - .018, -.026]], .0014)); }
  frame.push(wire([[-.0085, EY + .008, EZ - .0005], [0, EY + .0115, EZ + .002], [.0085, EY + .008, EZ - .0005]], .0013, false, 10), wire([[-.030, EY + .0205, EZ - .004], [0, EY + .0195, EZ + .001], [.030, EY + .0205, EZ - .004]], .0011, false, 16));
  // a rope chain resting on the collarbones, a gold watch on the left wrist
  const P0 = me.g.attributes.position, U0 = me.g.attributes.uv; if (!me.tucked) { me.tucked = 1; for (let i = 0; i < P0.count; i++) if (U0.getX(i) > .5) { const y = P0.getY(i), k = ss(1.515 * TALL, 1.475 * TALL, y); if (k > 0) P0.setZ(i, P0.getZ(i) - k * .035); } }
  const TX = me.g.index.array, chest = (x, y) => { let z = -1; for (let i = 0; i < TX.length; i += 3) { const a = TX[i], b = TX[i + 1], c = TX[i + 2], ax = P0.getX(a), ay = P0.getY(a), bx = P0.getX(b), by = P0.getY(b), cx = P0.getX(c), cy = P0.getY(c); if (U0.getX(a) > .5 || Math.min(ax, bx, cx) > x || Math.max(ax, bx, cx) < x || Math.min(ay, by, cy) > y || Math.max(ay, by, cy) < y) continue; const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-9) continue; const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; if (u < -.01 || v < -.01 || u + v > 1.01) continue; z = Math.max(z, u * P0.getZ(a) + v * P0.getZ(b) + (1 - u - v) * P0.getZ(c)); } if (z > 0) return z; // where the shirt really is
     for (let i = 0; i < P0.count; i++) { if (U0.getX(i) > .5) continue; if ((P0.getX(i) - x) ** 2 + (P0.getY(i) - y) ** 2 < .0007) z = Math.max(z, P0.getZ(i)); } if (z > 0) return z; let w = 0; z = 0; for (let i = 0; i < P0.count; i++) { const Z = P0.getZ(i); if (Z < .03 || U0.getX(i) > .5) continue; const d = (P0.getX(i) - x) ** 2 + (P0.getY(i) - y) ** 2; if (d < .0016) { const q = 1 / (d + 2e-5); w += q; z += q * Z; } } return w ? z / w : .1; };
  const chain = Array.from({ length: 33 }, (_, i) => { const u = i / 16 - 1, x = u * .070 * (1 + .10 * (1 - u * u)), y = (1.348 + .152 * Math.pow(Math.abs(u), 1.7)) * TALL; return [x, y, chest(x, y) + .0048 - .010 * ss(.95, 1, Math.abs(u))]; }); for (let k = 0; k < 2; k++) { const z = chain.map(q => q[2]); chain.forEach((q, i) => { if (i && i < 32) q[2] = Math.max(q[2], (z[i - 1] + z[i + 1]) / 2); }); }
  // the chain moves with the shirt under it, not with one bone
  const cling = g => { const p = g.attributes.position, S = me.g.attributes.skinIndex, Wt = me.g.attributes.skinWeight, si = [], sw = []; for (let i = 0; i < p.count; i++) { let b = 0, d = 9; for (let j = 0; j < P0.count; j++) { if (P0.getZ(j) < .02 || U0.getX(j) > .5) continue; const e = (P0.getX(j) - p.getX(i)) ** 2 + (P0.getY(j) - p.getY(i)) ** 2 + (P0.getZ(j) - p.getZ(i)) ** 2; if (e < d) { d = e; b = j; } } const w = [Wt.getX(b), Wt.getY(b), Wt.getZ(b), Wt.getW(b)], t = w[0] + w[1] + w[2] + w[3] || 1; si.push(S.getX(b), S.getY(b), S.getZ(b), S.getW(b)); sw.push(...w.map(q => q / t)); } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g; };
  const p0 = BN.find(b => b[0] === 'foreL').slice(2), p1 = BN.find(b => b[0] === 'handL').slice(2), W = new THREE.Group(); W.position.set(...p0).lerp(new THREE.Vector3(...p1), .90); W.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize()); W.updateMatrix();
  const at = (g, x, y, z) => worn(g.translate(x, y, z).applyMatrix4(W.matrix), 'foreL', BN), band = new THREE.CylinderGeometry(1, 1, .017, 32, 1, true).scale(.0285, 1, .0360), gl = [...frame.map(g => worn(fit(g), 'head', BN)), cling(wire(chain, .0023, false, 130)), worn(new THREE.CylinderGeometry(.0105, .0105, .0022, 24).rotateX(Math.PI / 2).translate(0, chain[16][1] - .012, chain[16][2] + .001), 'chest', BN), at(band, 0, 0, 0), at(new THREE.CylinderGeometry(.0175, .0175, .009, 28).rotateZ(Math.PI / 2), .0275, 0, 0)], dl = at(new THREE.CylinderGeometry(.0148, .0148, .0012, 28).rotateZ(Math.PI / 2), .0323, 0, 0), strip = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
  gold.side = THREE.DoubleSide; const hair = shortHair(BN, me.g); const h = new Human([['body', me.g], ['gold', mergeGeometries(gl.map(strip))], ['lens', mergeGeometries(glass.map(strip))], ['dial', strip(dl)], ['hair', hair[0]]], { body: print, gold, lens, dial, hair: hair[1] }, BN); for (const k of ['gold', 'lens', 'dial']) h.mesh[k][0].userData.noAO = true;
  h.sty = { ...h.sty, amp: 1, arm: .95, sway: .75, slump: 0, toe: .09, lean: 0, width: .95 }; const S = hair[2].value, sv = new THREE.Vector3(), lv = { v: 0, y: null }; h.hairStep = (dt, v, vy) => { // the ends trail behind, swing out in turns and bounce with each step
    if (dt < 1e-5) return; const yaw = h.root.rotation.y, dy = lv.y === null ? 0 : Math.atan2(Math.sin(yaw - lv.y), Math.cos(yaw - lv.y)) / dt, ac = clamp((v - lv.v) / dt, -20, 20); lv.v = v; lv.y = yaw; const tx = clamp(-dy * .010 - Math.sin(6.283 * h.ph) * .004 * Math.min(2, v), -.05, .05), tz = clamp(-v * .0075 - ac * .0016, -.075, .03), ty = clamp(v * .003 - vy * .012 + Math.cos(12.566 * h.ph) * .0028 * Math.min(3, v), -.03, .05), n = Math.max(1, Math.ceil(dt * 90)), q = dt / n; for (let i = 0; i < n; i++) { sv.x += ((tx - S.x) * 150 - sv.x * 11) * q; sv.y += ((ty - S.y) * 220 - sv.y * 14) * q; sv.z += ((tz - S.z) * 130 - sv.z * 11) * q; S.addScaledVector(sv, q); } }; h.wear = v => { h.mesh.body[0].material = v ? print : plain; }; return h;
}
const npcMat = {}; let phoneM;
export function makeNPC(i) {
  const [k, t, two] = CAST[i % CAST.length], q = unpack(k);
  npcMat[t] ??= Object.assign(new THREE.MeshStandardMaterial({ map: tex[t], roughness: .66, ...(two ? { side: THREE.DoubleSide, alphaTest: .45 } : {}) }), { onBeforeCompile: lift });
  const h = new Human([['all', q.g]], { all: npcMat[t] }, q.bones); h.near = q.g; h.far = q.far; return handy(h, q.bones, /F/.test(k));
}
// a phone for those who look at one, and a woman's way of walking
export function handy(h, bones, fem) {
  const q = { bones }; if (h.sty.pose === 2) { const g = new THREE.BoxGeometry(.074, .148, .009).rotateX(-.15).translate(q.bones[18][2] - .006, q.bones[18][3] - .115, q.bones[18][4] + .036); phoneM ??= new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .2, metalness: .3 }); const m = new THREE.SkinnedMesh(worn(g, 'handR', q.bones), phoneM); m.bind(h.mesh.all[0].skeleton, new THREE.Matrix4()); m.layers.set(1); m.frustumCulled = false; h.root.add(m); h.phone = m; } if (fem) { h.fem = 1; const y = h.sty; y.sway *= 1.22; y.width *= .76; y.toe *= .6; y.arm *= .95; } return h;
}

// ------------------------------------------------------------------ tiger
export class Tiger {
  constructor() {
    const P = [], a = (...q) => P.push(q);
    a(0, .72, -.55, 0, .76, .1, .2, .215, 0, .85, 1); a(0, .76, .1, 0, .8, .5, .215, .19, 0, .85, 1); a(0, .68, -.3, 0, .68, .3, .19, .2, 0, .8, 1);
    a(0, .82, .5, 0, .95, .78, .15, .13, 1); a(0, .97, .84, 0, .96, .9, .135, .125, 1); a(0, .915, .97, 0, .9, 1.06, .078, .06, 1); a(.09, 1.09, .8, .095, 1.1, .8, .04, .04, 1); a(-.09, 1.09, .8, -.095, 1.1, .8, .04, .04, 1);
    for (const s of [1, -1]) { a(s * .1, .72, .45, s * .12, .4, .42, .12, .07, s > 0 ? 2 : 3); a(s * .12, .4, .42, s * .12, .08, .44, .066, .05, s > 0 ? 2 : 3); a(s * .12, .055, .45, s * .12, .045, .54, .055, .05, s > 0 ? 2 : 3); a(s * .1, .7, -.5, s * .12, .42, -.48, .15, .075, s > 0 ? 4 : 5); a(s * .12, .42, -.48, s * .12, .08, -.56, .062, .048, s > 0 ? 4 : 5); a(s * .12, .055, -.55, s * .12, .045, -.46, .053, .048, s > 0 ? 4 : 5); }
    a(0, .78, -.7, 0, .5, -1.02, .042, .036, 6); a(0, .5, -1.02, 0, .42, -1.3, .036, .034, 6); a(0, .42, -1.3, 0, .55, -1.46, .034, .03, 6);
    const J = [[-1, 0, .7, 0], [0, 0, .82, .5], [0, .1, .7, .45], [0, -.1, .7, .45], [0, .1, .7, -.5], [0, -.1, .7, -.5], [0, 0, .78, -.7]];
    const g = surfaceNet((x, y, z) => uni(P, x, y, z, .09), [-.32, -.02, -1.55], [.32, 1.2, 1.18], .021), p = g.attributes.position, n = p.count, C = [], si = [], sw = [];
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), head = z > .72, belly = ss(.66, .52, y) * (Math.abs(z) < .6 ? 1 : 0) * ss(.16, .05, Math.abs(x));
      let c = mix(col(0xb8672a), col(0xe8dcc8), Math.max(belly, y < .4 ? .45 : 0, head && (y < .92 || z > .98) ? .85 : 0, head && Math.abs(x) > .09 ? .5 : 0));
      const st = head ? Math.sin((Math.hypot(x, (y - .9)) * 62)) * (z < .98 ? 1 : 0) : Math.sin(((y < .5 && Math.abs(z) > .3) ? y * 48 : z * 38 + Math.sin(y * 9) * 1.4 + Math.abs(x) * 9) + noise(y * 9 + 50, z * 7 + 50) * 3.4);
      c = mix(c, [.018, .013, .01], ss(.42, .68, st) * (belly > .5 ? .35 : 1));
      if (z > 1.1 && y > .91) c = [.32, .1, .08];
      if (head && z > .96 && Math.abs(y - .99) < .02 && Math.abs(Math.abs(x) - .05) < .018) c = [.02, .02, .01];
      C.push(...c); const b = Array(7).fill(9); for (const r of P) b[r[8]] = Math.min(b[r[8]], cap(r, x, y, z));
      const m = Math.min(...b), w = b.map((d, j) => [Math.exp(-(d - m) * 24), j]).sort((s, t) => t[0] - s[0]).slice(0, 4), t = w.reduce((s, e) => s + e[0], 0); w.forEach(e => { si.push(e[1]); sw.push(e[0] / t); });
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    this.root = new THREE.Group(); this.b = J.map(() => new THREE.Bone()); J.forEach(([q, x, y, z], i) => { const o = q < 0 ? [0, 0, 0, 0] : J[q]; this.b[i].position.set(x - o[1], y - o[2], z - o[3]); if (q >= 0) this.b[q].add(this.b[i]); });
    this.root.add(this.b[0]); this.root.updateMatrixWorld(true); this.b[0].visible = false; const m = new THREE.SkinnedMesh(g, S({ roughness: .85 })); m.bind(new THREE.Skeleton(this.b), new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .7, 0), 2); this.root.add(m); this.ph = 0;
  }
  walk(dt, v) { this.ph += dt * v * 4.4; const s = Math.sin(this.ph), c = Math.cos(this.ph), a = Math.min(v, 1) * .42, b = this.b; b[2].rotation.x = s * a; b[3].rotation.x = -s * a; b[4].rotation.x = -c * a; b[5].rotation.x = c * a; const t = performance.now() / 1000; b[1].rotation.set(.12 + Math.sin(t * .7) * .1, Math.sin(t * .5) * .35, 0); b[6].rotation.set(.1, Math.sin(t * 1.3) * .5, 0); b[0].position.y = .7 + Math.abs(s) * a * .04; }
}

// ------------------------------------------------------------------ vehicles
const M = {
  glass: S({ color: 0x0a0d10, roughness: .06, metalness: .2, envMapIntensity: 1.5 }), dark: S({ color: 0x121314, roughness: .7 }), rub: S({ color: 0x151515, roughness: .92 }), chrome: S({ color: 0xb9bcc0, roughness: .22, metalness: .95 }),
  head: S({ color: 0xe8eef2, roughness: .08, metalness: .3, emissive: 0xfff2d8, emissiveIntensity: .35 }), tail: S({ color: 0x7a0a0c, roughness: .12, emissive: 0xff1408, emissiveIntensity: .03, map: canvasTex(64, 64, (c, w) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, w); c.fillStyle = '#b0a0a0'; for (let i = 0; i < 8; i++) c.fillRect(0, i * 8, w, 3); }, [.12, .12]) }), plate: S({ color: 0xdedccf, roughness: .5 }), amber: S({ color: 0xc8641a, roughness: .2 })
};
export const lamps = { head: [M.head], tail: [M.tail] };
const label = (t, w, h, bg, fg, sz) => S({ roughness: .45, map: canvasTex(w, h, c => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = `900 ${sz}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, h * .56); if (sz < 90) { c.font = '700 20px Arial'; c.fillStyle = '#c4553a'; c.fillText('SUNSHINE COAST', w / 2, 18); } }) });
M.tag = label('CK7 4VN', 256, 128, '#ece8d8', '#1d5a4a', 58); M.badge = label('BURRO', 512, 110, '#d9dad6', '#1a1a1c', 96);
// Supercar: near and far detail share one set of vertices
const carG = {}, carM = {}, sets = {};
function superParts(key) {
  if (sets[key]) return sets[key]; const sup = sets[key] = {}, CAR = MODELS[key], S = CAR.S || 2.6; const lin = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.round(255 * (c < .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)); });
  for (const k in CAR.parts) { const { position, normal, shade, lods } = CAR.parts[k], n = shade.length;
    const p = new THREE.BufferAttribute(position.map(v => v * S), 3), nr = new THREE.BufferAttribute(normal, 3), c = new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, j) => j % 4 === 3 ? 255 : Math.max(lin[shade[j >> 2]], 1)), 4, true); let uv = null; if (k === 'L') { const b = new THREE.Box3().setFromBufferAttribute(p), a = []; for (let q = 0; q < n; q++) a.push((b.max.x - p.getX(q)) / (b.max.x - b.min.x), (p.getY(q) - b.min.y) / (b.max.y - b.min.y)); uv = new THREE.Float32BufferAttribute(a, 2); }
    sup[k] = lods.map(a => { const g = new THREE.BufferGeometry(); g.setAttribute('position', p); g.setAttribute('normal', nr); g.setAttribute('color', c); if (uv) g.setAttribute('uv', uv); g.setIndex(new THREE.BufferAttribute(a, 1)); return g; }); }
  const bb = k => { sup[k][0].computeBoundingBox(); return sup[k][0].boundingBox; }; sup.wheels = CAR.wheels; sup.R = CAR.S ? bb('y').max.y : CAR.wheels[0][2]; sup.halfL = CAR.S ? bb('P').max.z : 2; sup.back = CAR.S ? -bb('P').min.z : 2.2; sup.top = bb('P').max.y; sup.rim = CAR.S ? [.055, bb('w').max.y * .965, bb('w').max.x - .012] : [.055, .275, .118]; sup.inset = CAR.S ? 1 : .945; if (carM.K) return sup;
  const N = o => new THREE.MeshStandardMaterial(o);
  carM.K = new THREE.MeshPhysicalMaterial({ color: 0x0c0d0f, roughness: .35, metalness: .4, clearcoat: 1, clearcoatRoughness: .05 }); carM.G = N({ color: 0x07090b, roughness: .03, metalness: .4, transparent: true, opacity: .84, envMapIntensity: 1.5 }); carM.H = N({ color: 0xf4f8ff, emissive: 0xeaf2ff, emissiveIntensity: 1.2, roughness: .1 }); carM.T = N({ color: 0x8a0a0a, emissive: 0xff1a0c, emissiveIntensity: .7, roughness: .15 }); carM.M = N({ vertexColors: true, roughness: .22, metalness: .85 }); carM.D = N({ vertexColors: true, roughness: .62, side: 2 }); carM.w = N({ vertexColors: true, roughness: .26, metalness: .85 }); carM.y = N({ vertexColors: true, roughness: .8, metalness: .1 }); carM.c = N({ vertexColors: true, roughness: .35 }); carM.E = N({ color: 0xff2a14, emissive: 0xff1206, emissiveIntensity: 1.5, roughness: .3 }); carM.t = new THREE.MeshPhysicalMaterial({ color: 0x4a0406, emissive: 0xff1208, emissiveIntensity: .05, roughness: .08, clearcoat: 1 }); carM.k = N({ color: 0x3a3c40, roughness: .45, metalness: .6 }); carM.r = N({ color: 0xb01208, roughness: .35 }); lamps.head.push(carM.H); lamps.tail.push(carM.T); lamps.glass = carM.t; lamps.edge = carM.E;
  carM.L = PLATES.map(t => N({ roughness: .4, map: canvasTex(512, 256, c => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#9fd4e6'); g.addColorStop(.45, '#f6efd8'); g.addColorStop(1, '#f2c89a'); c.fillStyle = g; c.fillRect(0, 0, 512, 256); c.fillStyle = '#d8662e'; c.font = '700 40px Barlow,Arial'; c.textAlign = 'center'; c.fillText('CORAL COAST', 256, 48); c.fillStyle = '#1b4a58'; c.font = '700 132px Barlow,"Arial Narrow",Arial'; c.fillText(t, 256, 190, 370); c.strokeStyle = '#6b7a7c'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 244); }) }));
  return sup;
}
const PLATES = ["LUV 808", 'CKB 742', 'TIDE 19', 'PLM 480'], MODELS = { ...CARS, super: CARS.wedge, gt: CARS.wedge };
// light thrown back up by the sunny ground reaches the flanks; without it shaded paint turns black
export const bounce = { value: new THREE.Color(0, 0, 0) }; export const lift = s => { s.uniforms.uBo = bounce; s.fragmentShader = 'uniform vec3 uBo;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=uBo*(.62-.38*dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz))*BRDF_Lambert(material.diffuseColor);'); };
const superPaint = c => carG[c] ??= Object.assign(new THREE.MeshPhysicalMaterial({ color: c, roughness: .46, metalness: .10, clearcoat: 1, clearcoatRoughness: .02, specularIntensity: .8 }), { onBeforeCompile: lift });
// the hero car: satin-matte black that eats light, thin gold coachlines painted along the body, gold wheels, calipers and trim
const goldM = {}; export const matte = { m: null }; const matteBlack = () => { const m = new THREE.MeshPhysicalMaterial({ color: 0x262e3e, roughness: .42, metalness: .40, clearcoat: .55, clearcoatRoughness: .30, envMapIntensity: 3.0 }); m.onBeforeCompile = s => { lift(s); s.vertexShader = 'varying vec3 vOb; varying vec3 vNb;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb=position; vNb=normal;'); s.fragmentShader = 'varying vec3 vOb; varying vec3 vNb; float gLine(float d,float w){ float f=fwidth(d)*.7+1e-5; return 1.-smoothstep(w-f,w+f,abs(d)); }\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat ax=abs(vOb.x), up=smoothstep(.55,.72,vNb.y); float gd=max(gLine(ax-.215,.022),gLine(ax-.256,.005))*up; gd=max(gd,max(gLine(vOb.y-.262,.0085),gLine(vOb.y-.285,.0028))*smoothstep(.62,.8,abs(vNb.x))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.56,.17),gd);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.30,gd);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.55,gd);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.9,.05,.03)*gLine(vOb.y-.760,.0105)*step(ax,.50)*step(vOb.z,-1.9)*smoothstep(.3,.6,-vNb.z);'); }; return matte.m = m; };
const goldOf = (k, src) => goldM[k] ??= new THREE.MeshStandardMaterial({ color: k === 'w' ? 0xb98d48 : 0xcf9c4c, metalness: 1, roughness: k === 'w' ? .30 : .44, side: src.side });
export const ownPaint = [];
// Spinning rims: past a few degrees per frame the spokes swap for a smeared copy of themselves, as a camera shutter would see them.
// The rim is drawn once from the side, unrolled around its axle and averaged over the angle it turns in one frame.
const ARC = [.22, .5, 1.05, 6.2832]; let rimR;
export const setRimRenderer = r => { rimR = r; };
function rimSet(mesh, r0, r1, x, flip) { // near, far radius and how far out the face sits
  const n = 512, rt = new THREE.WebGLRenderTarget(n, n, { samples: 4 }), sc = new THREE.Scene(), c = new THREE.OrthographicCamera(-r1, r1, r1, -r1, .01, 2), m = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: mesh.material.color, vertexColors: mesh.material.vertexColors })); sc.add(m);
  c.position.set(1, 0, 0); c.lookAt(0, 0, 0); const px = new Uint8Array(n * n * 4), old = rimR.getRenderTarget(), ca = rimR.getClearAlpha(), cc = rimR.getClearColor(new THREE.Color()); rimR.setClearColor(0, 0); rimR.setRenderTarget(rt); rimR.clear(); rimR.render(sc, c); rimR.readRenderTargetPixels(rt, 0, 0, n, n, px); rimR.setRenderTarget(old); rimR.setClearColor(cc, ca); rt.dispose(); m.material.dispose();
  const A = 1024, H = 64, P = new Float32Array(A * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = i / A * 6.28319, r = lerp(r0, r1, (j + .5) / H) / r1 * n / 2, X = clamp(Math.floor(n / 2 - Math.sin(a) * r), 0, n - 1), Y = clamp(Math.floor(n / 2 + Math.cos(a) * r), 0, n - 1); for (let k = 0; k < 4; k++) P[(j * A + i) * 4 + k] = px[(Y * n + X) * 4 + k] / 255; }
  const mats = ARC.map(arc => { const w = Math.min(A / 2, Math.round(arc / 6.2832 * A / 2)), D = new Uint8Array(A * H * 4); for (let j = 0; j < H; j++) { const s = [0, 0, 0, 0]; for (let q = -w; q < w; q++) for (let k = 0; k < 4; k++) s[k] += P[(j * A + ((q + A) % A)) * 4 + k];
    for (let i = 0; i < A; i++) { const o = (j * A + i) * 4, al = s[3] / (2 * w), sr = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055); for (let k = 0; k < 3; k++) D[o + k] = sr(clamp(1.7 * s[k] / Math.max(s[3], 1e-4))); D[o + 3] = clamp(al) ** .8 * 255; for (let k = 0; k < 4; k++) s[k] += P[(j * A + ((i + w) % A)) * 4 + k] - P[(j * A + ((i - w + A) % A)) * 4 + k]; } }
    const t = new THREE.DataTexture(D, A, H); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, color: flip ? 0x9a9da2 : 0xffffff, transparent: true, depthWrite: false, roughness: .38, metalness: .45, side: THREE.DoubleSide }); });
  const p = [], uv = [], ix = [], nm = [], N = 72; for (const s of flip ? [1, -1] : [1]) { const b0 = p.length / 3; for (let i = 0; i <= N; i++) { const a = i / N * 6.28319; for (const [r, v, xx] of [[r0, 0, x - .02], [r1, 1, x]]) { p.push(xx * s, Math.cos(a) * r, Math.sin(a) * r); nm.push(s, 0, 0); uv.push(i / N, v); } if (i) { const k = b0 + i * 2; if (s > 0) ix.push(k - 2, k - 1, k, k, k - 1, k + 1); else ix.push(k - 2, k, k - 1, k, k + 1, k - 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return { g, mats };
}
// turn one wheel at `om` rad/s; `lod` 2 hides spokes far away
function rollWheel(w, om, dt, car) {
  const d = Math.abs(om * dt); w.q.rotation.x = (w.q.rotation.x + clamp(om * dt, -.55, .55)) % 6.283185; let l = -1; if (d > .2) l = d < .38 ? 0 : d < .72 ? 1 : d < 1.2 ? 2 : 3;
  const far = car.lod > 2 && !w.keep; if (l !== w.l || far !== w.far) { w.l = l; w.far = far; for (const m of w.spokes) m.visible = l < 0 && !far; w.blur.visible = l >= 0 && !far; if (l >= 0) w.blur.material = w.set.mats[l]; }
}
const rims = {};
let plateN = 0, pipeG, pipeD, pipeK;
export function makeCar(key, color, o = {}) {
  const G = superParts(key), g = new THREE.Group(), body = new THREE.Group(), all = [], neu = !!MODELS[key].S, hot = key === 'wedge' || key === 'gt', own = o.own; g.add(body); g.body = body; g.wheels = []; g.key = key;
  const mesh = (k, mat) => { const m = new THREE.Mesh(G[k][0], mat); m.receiveShadow = true; m.castShadow = 'PKGwyD'.includes(k); m.userData.noAO = k === 'G'; all.push([m, k]); return m; };
  const lux = o.gold, mine = k => { let m = k === 'P' ? lux ? matteBlack() : superPaint(color) : lux && k === 'M' ? goldOf('M', carM.M) : k === 'L' ? carM.L[own ? 0 : plateN++ % 4] : neu && k === 'T' ? carM.t : carM[k]; if (own && 'PKGM'.includes(k)) { const f = m.onBeforeCompile; m = m.clone(); m.onBeforeCompile = f; g.shiny.push(m); } return m; }; g.shiny = [];
  for (const k of 'PKDMHTEGL') if (G[k]) { const m = mesh(k, mine(k)); if (k === 'G') m.renderOrder = 2; body.add(m); }
  if (lux) { // headlights: one clean blade of light each side, laid on the lens itself
    const ray = new THREE.Raycaster(), old = body.children.find(o => o.material === carM.H || o.material.emissive?.getHex() === 0xeaf2ff), skins = body.children.filter(o => o.material !== old?.material && o.geometry.attributes.position.count > 200); if (old) { old.visible = false; body.remove(old); all.splice(all.findIndex(a => a[0] === old), 1); } body.updateMatrixWorld(true);
    for (const s of [-1, 1]) { const at = []; for (let i = 0; i <= 14; i++) { const x = s * lerp(.455, .765, i / 14), y = lerp(.478, .509, i / 14); ray.set(new THREE.Vector3(x, y, 4), new THREE.Vector3(0, 0, -1)); const h = ray.intersectObjects(skins, false)[0]; if (h) at.push(new THREE.Vector3(x, y, h.point.z + .002)); } if (at.length < 4) continue;
      for (let i = 1; i < at.length - 1; i++) at[i].z = Math.max(at[i].z, (at[i - 1].z + at[i + 1].z) / 2); const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), 40, .0062, 8), carM.H); t.userData.noAO = true; body.add(t); } }
  if (lux) for (const x of [-.4, .4]) { // clean gold tailpipes, dark inside
    const t = new THREE.Mesh(pipeG ??= new THREE.LatheGeometry([[.050, 0], [.050, .13], [.0545, .137], [.061, .135], [.064, .127], [.064, 0]].map(p => new THREE.Vector2(...p)), 40).rotateX(-Math.PI / 2), goldOf('M', carM.M)), d = new THREE.Mesh(pipeD ??= new THREE.CircleGeometry(.052, 32).rotateY(Math.PI), pipeK ??= new THREE.MeshBasicMaterial({ color: 0x020202 }));
    t.position.set(x, .49, -2.085); d.position.set(x, .49, -2.15); body.add(t, d); }
  if (o.taxi) { const s = new THREE.Mesh(new THREE.BoxGeometry(.62, .15, .2), [0, 1, 2, 3, 4, 5].map(i => i > 3 ? taxiM() : superPaint(color))); s.position.set(0, G.top + .07, -.1); s.castShadow = true; body.add(s); }
  for (const [front, x, y, z] of G.wheels) { const p = new THREE.Group(), q = new THREE.Group(), w = mesh('w', lux ? goldOf('w', carM.w) : carM.w), y0 = mesh('y', carM.y), cal = mesh('c', lux ? carM.k : neu ? hot ? carM.r : carM.k : carM.c), set = rims[key + (lux ? 'g' : '')] ??= rimSet(w, ...G.rim), blur = new THREE.Mesh(set.g, set.mats[0]); blur.userData.noAO = true; blur.visible = false; const X = x * G.inset; p.position.set(X, y, z); const side = new THREE.Group(); if (x < 0) side.scale.x = -1; for (const m of [w, y0, blur]) { const h = new THREE.Group(); if (x < 0) h.rotation.y = Math.PI; h.add(m); q.add(h); } side.add(cal); p.add(q, side); g.add(p); g.wheels.push({ p, q, front: !!front, spokes: [w], blur, cal, set, keep: 1, x: X, z, y }); }
  const near = [body, ...g.wheels.map(q => q.p)];
  { shadeM ??= new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, alphaMap: canvasTex(128, 256, (c, w, h) => { const d = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / w * 2 - 1), v = Math.abs(y / h * 2 - 1), a = Math.min(1, Math.max(0, (1 - u) * 2.6)), b = Math.min(1, Math.max(0, (1 - v) * 4.5)), k = (a * a * (3 - 2 * a)) * (b * b * (3 - 2 * b)) * 235, i = (y * w + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = k; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); }) });
    const q = new THREE.Mesh(shadeG ??= new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadeM); q.scale.set(2.35, 1, G.halfL * 2 + .5); q.position.y = .022; q.renderOrder = 2; q.userData.noAO = true; q.castShadow = false; g.add(q); g.under = q; near.push(q); }
  g.R = G.R; g.halfL = G.halfL; g.tail = [[.62, .74, -G.back], [-.62, .74, -G.back]]; g.lod = 0; g.mid = false; g.tint = new THREE.Color(color); g.lux = lux; let mid = null, soft = null, soaked = null; const again = () => { const l = g.lod; g.lod = -1; g.detail(l); };
  g.soften = () => { if (soft) return soaked; soft = {}; soaked = []; for (const k in G) { const s0 = G[k]?.[0]; if (!'PKDMHTEGL'.includes(k) || !s0?.attributes) continue; const a = s0.attributes, n = a.position.count, P = new THREE.BufferAttribute(new Float32Array(a.position.array), 3), N = new THREE.BufferAttribute(new Float32Array(n * 3), 3); for (let i = 0; i < n; i++) N.setXYZ(i, a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); P.setUsage(THREE.DynamicDrawUsage); N.setUsage(THREE.DynamicDrawUsage); soaked.push([P, N, new Float32Array(n)]);
    soft[k] = [0, 1].map(l => { const s = G[k][l] || s0, q = new THREE.BufferGeometry(); q.setAttribute('position', P); q.setAttribute('normal', N); for (const e in a) if (e !== 'position' && e !== 'normal') q.setAttribute(e, a[e]); q.setIndex(s.index); return q; }); } again(); return soaked; };
  g.mend = () => { if (!soft) return; const o = soft; soft = soaked = null; again(); for (const k in o) for (const q of o[k]) q.dispose(); };
  g.detail = (l, still = false) => {
    const md = l < 3 && !soft && still; if (l === g.lod && md === g.mid) return; g.lod = l; g.mid = md;
    if (l < 3) for (const [m, k] of all) m.geometry = m.parent === body && soft?.[k]?.[Math.min(l, 1)] || G[k][l] || G[k][1];
    if (md) { if (!mid) { mid = new THREE.Mesh(midCar(key, G, l, neu, hot, lux, md !== 'go'), midMat()); mid.castShadow = mid.receiveShadow = true; g.add(mid); } mid.geometry = midCar(key, G, l, neu, hot, lux, md !== 'go'); }
    for (const m of near) m.visible = l < 3; for (const w of g.wheels) { w.p.visible = l < 3 && md !== true; w.cal.visible = !md; } for (const [m, k] of all) if (m.parent === body && k !== 'P' && k !== 'G') m.visible = !md || k === 'L' && l === 0;
    if (mid) mid.visible = !!md; }; g.roll = (w, om, dt) => rollWheel(w, om, dt, g); return g;
}
let shadeM, shadeG; let farM; const farMat = () => { if (farM) return farM; farM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .25, envMapIntensity: 1.1, emissive: 0xffffff, emissiveIntensity: 0 }); farM.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute float lit,pnt; attribute vec3 tint; varying float vLit;').replace('#include <color_vertex>', '#include <color_vertex>\nvLit=lit; vColor.xyz*=mix(vec3(1.),tint,pnt);'); s.fragmentShader = 'varying float vLit;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=vLit*vColor.rgb;'); }; lamps.head.push(farM); return farM; };
// a car standing still a few metres off: everything but the paint and the glass in one piece, each part keeping its own colour, gloss and metal
let midM; const midMat = () => { if (midM) return midM; midM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: 2, emissive: 0xffffff, emissiveIntensity: 0 }); midM.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute vec3 rml; varying vec3 vRml;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvRml=rml;'); s.fragmentShader = 'varying vec3 vRml;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRml.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRml.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=vRml.z*vColor.rgb;'); }; lamps.head.push(midM); return midM; };
const midG = {}; function midCar(key, G, l, neu, hot, lux, wh) {
  return midG[key + l + (lux ? 'g' : '') + (wh ? 'w' : '')] ??= (() => { const P = [], N = [], C = [], E = [], c = new THREE.Color(), v = new THREE.Vector3(), T = { K: [0x0c0d0f, .16, .4, 0], D: [0, .62, 0, 0], M: [0, .22, .85, 0], H: [0xf4f8ff, .1, 0, 1], T: [neu ? 0x4a0406 : 0x8a0a0a, .1, 0, neu ? 0 : .5], E: [0xff2a14, .3, 0, 1], L: [0xc8c4b0, .4, 0, 0], w: [0, .26, .85, 0], y: [0, .8, .1, 0], c: lux ? [0xdba24c, .26, 1, 0] : neu ? hot ? [0xb01208, .35, 0, 0] : [0x3a3c40, .45, .6, 0] : [0, .35, 0, 0] };
    if (lux) { T.w = [0xb98d48, .3, 1, 0]; T.M = [0xdba24c, .26, 1, 0]; }
    const add = (k, f, flip) => { const g = G[k]?.[l]; if (!g) return; const p = g.attributes.position, n = g.attributes.normal, vc = g.attributes.color, ix = g.index, [h, r, m, e] = T[k]; for (let i = 0; i < ix.count; i++) { const q = ix.getX(flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i); v.fromBufferAttribute(p, q); f(v, 1); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, q); f(v, 0); N.push(v.x, v.y, v.z); if (h) c.setHex(h); else c.setRGB(vc.getX(q), vc.getY(q), vc.getZ(q)); C.push(c.r, c.g, c.b); E.push(r, m, e); } };
    for (const k of l ? 'KDMHTEL' : 'KDMHTE') add(k, () => {}); if (wh) for (const [, x, y, z] of G.wheels) { const at = (a, m) => { if (m) { a.x += x * G.inset; a.y += y; a.z += z; } }; for (const k of 'wy') add(k, (a, m) => { if (x < 0) { a.x = -a.x; a.z = -a.z; } at(a, m); }); add('c', (a, m) => { if (x < 0) a.x = -a.x; at(a, m); }, x < 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('rml', new THREE.Float32BufferAttribute(E, 3)); return g; })();
}
const farG = {}; function farCar(key, lux, cell) {
  return farG[key + cell + (lux ? 'g' : '')] ??= (() => { const G = superParts(key), P = [], N = [], C = [], E = [], Q = [], c = new THREE.Color(), v = new THREE.Vector3(), COL = { P: 0xffffff, K: 0x0c0d0f, D: 0x2a2b2d, G: 0x10161b, M: 0x9a9ea4, H: 0xdfe6ea, T: 0x7a0808, E: 0xff2010, L: 0xf0ead8, w: lux ? 0xb07a30 : 0x8a8d92, y: 0x17181a };
    const add = (k, f) => { const g = G[k]?.[2]; if (!g) return; const p = g.attributes.position, n = g.attributes.normal, vc = g.attributes.color, ix = g.index; c.set(COL[k]); for (let i = 0; i < ix.count; i++) { const q = ix.getX(i); v.fromBufferAttribute(p, q); f(v, 1); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, q); f(v, 0); N.push(v.x, v.y, v.z); const s = 'DP'.includes(k) ? vc.getX(q) : 1; C.push(c.r * s, c.g * s, c.b * s); E.push(k === 'H' || k === 'E' ? 1 : k === 'T' ? .5 : 0); Q.push(k === 'P' ? 1 : 0); } };
    for (const k of 'PKDGMHTEL') add(k, () => {}); for (const [, x, y, z] of G.wheels) for (const k of 'wy') add(k, (a, m) => { if (x < 0) { a.x = -a.x; a.z = -a.z; } if (m) { a.x += x * G.inset; a.y += y; a.z += z; } });
    // points that share a small cell, a part and a facing become one; triangles that collapse go
    const id = new Map(), V = [], ix = [], part = i => C[i * 3].toFixed(2) + E[i] + Q[i]; for (let i = 0; i < P.length / 3; i++) { const j = i * 3, nx = N[j], ny = N[j + 1], nz = N[j + 2], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), f = ax > ay && ax > az ? (nx > 0 ? 0 : 1) : ay > az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5, h = Math.round(P[j] / cell) + ',' + Math.round(P[j + 1] / cell) + ',' + Math.round(P[j + 2] / cell) + ',' + f + (Q[i] ? 'p' : part(i)); let q = id.get(h); if (q === undefined) { id.set(h, q = V.length); V.push([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, E[i], Q[i]]); } const w = V[q]; for (let k = 0; k < 3; k++) { w[k] += P[j + k]; w[k + 3] += N[j + k]; w[k + 6] += C[j + k]; } w[9]++; ix.push(q); }
    const T = [], seen = new Set(); for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]]; if (a === b || b === c || a === c) continue; const m = Math.min(a, b, c), h = m === a ? a + ',' + b + ',' + c : m === b ? b + ',' + c + ',' + a : c + ',' + a + ',' + b; if (seen.has(h)) continue; seen.add(h); T.push(a, b, c); }
    const at = (o, d) => { const F = new Float32Array(V.length * 3); V.forEach((w, i) => { const n = d === 9 ? w[9] : Math.hypot(w[o], w[o + 1], w[o + 2]) || 1; for (let k = 0; k < 3; k++) F[i * 3 + k] = w[o + k] / n; }); return new THREE.BufferAttribute(F, 3); }, one = o => new THREE.BufferAttribute(Float32Array.from(V, w => w[o]), 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', at(0, 9)); g.setAttribute('normal', at(3)); g.setAttribute('color', at(6, 9)); g.setAttribute('lit', one(10)); g.setAttribute('pnt', one(11)); g.setIndex(T); return g; })();
}
// Every car beyond a few metres, drawn together: one draw per model for the whole street, each with its own paint.
export class Fleet {
  constructor(scene, cell, cap, cast) { this.scene = scene; this.cell = cell; this.cap = cap; this.cast = cast; this.kinds = {}; this.g = new THREE.Group(); scene.add(this.g); }
  kind(c) { const k = c.key + (c.lux ? 'g' : ''); return this.kinds[k] ??= (() => { const g = farCar(c.key, c.lux, this.cell).clone(), t = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3), m = new THREE.InstancedMesh(g, farMat(), this.cap); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tint', t); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = this.cast; m.receiveShadow = true; m.count = 0; this.g.add(m); m.updateMatrixWorld(true); return { m, t }; })(); }
  begin() { for (const k in this.kinds) this.kinds[k].m.count = 0; }
  add(c) { const { m, t } = this.kind(c); if (m.count >= this.cap) return; m.setMatrixAt(m.count, c.matrixWorld); c.tint.toArray(t.array, m.count * 3); m.count++; }
  end() { for (const k in this.kinds) { const { m, t } = this.kinds[k]; m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; t.clearUpdateRanges(); t.addUpdateRange(0, m.count * 3); t.needsUpdate = true; } }
}
let taxiMat; const taxiM = () => taxiMat ??= new THREE.MeshStandardMaterial({ roughness: .4, map: canvasTex(256, 64, c => { c.fillStyle = '#fbf3d6'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#141414'; c.font = '700 44px Barlow,Arial'; c.textAlign = 'center'; c.fillText('CORAL CAB', 128, 47); }) });

export function makeBike() {
  const m = { f: S({ color: 0x2c3650, roughness: .25, metalness: .7 }), c: M.chrome, t: M.rub, s: S({ color: 0x3a2417, roughness: .6 }) }, b = new Batch(new THREE.Group(), 1e9), g = new THREE.Group(); g.wheels = [];
  const T = (a, c, r = .017, k = m.f) => { b.bar(k, a, c, r); };
  T([0, .82, -.2], [0, .3, -.06], .018); T([0, .74, -.18], [0, .82, .42], .02); T([0, .3, -.06], [0, .78, .44], .02); T([0, .9, .4], [0, .7, .47], .022);
  for (const s of [-1, 1]) { T([s * .05, .34, .62], [s * .04, .72, .47], .013, m.c); T([s * .05, .34, -.55], [s * .02, .3, -.06], .011); T([s * .05, .34, -.55], [s * .02, .76, -.19], .01); T([0, 1.08, .36], [s * .16, 1.12, .34], .012, m.c); T([s * .16, 1.12, .34], [s * .3, 1.02, .1], .012, m.c); T([s * .3, 1.02, .1], [s * .3, 1.01, .0], .018, m.s); T([s * .04, .3, -.06], [s * .1, .3 - s * .16, -.06], .01, m.c); b.box(m.t, .1, .025, .07, s * .16, .3 - s * .16, -.06); }
  T([0, .88, .4], [0, 1.08, .36], .013, m.c); b.geo(m.s, new THREE.SphereGeometry(.12, 12, 8), 0, .93, -.24, { sy: .4, sz: 1.2 });
  for (const z of [.62, -.55]) b.geo(m.f, new THREE.TorusGeometry(.375, .03, 5, 24, 2.6), 0, .34, z, { ry: Math.PI / 2, rx: z > 0 ? -.1 : .1 });
  b.build(g);
  for (const z of [.62, -.55]) { const w = new THREE.Group(), q = new Batch(w, 1e9); q.geo(m.t, new THREE.TorusGeometry(.32, .026, 8, 32), 0, 0, 0, { ry: Math.PI / 2 }); q.geo(m.c, new THREE.TorusGeometry(.292, .01, 6, 32), 0, 0, 0, { ry: Math.PI / 2 }); for (let i = 0; i < 14; i++) { const a = i * .4488; q.bar(m.c, [i % 2 * .04 - .02, 0, 0], [0, Math.cos(a) * .29, Math.sin(a) * .29], .0025, { seg: 3 }); } q.build(w); w.position.set(0, .34, z); g.add(w); g.wheels.push(w); }
  return g;
}

// Two-wheelers with the same handle as the cars: body, wheels, roll. Lengths in metres, facing +z.
export function makeMoto(type) {
  const dirt = type === 'dirt', own = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .32, metalness: .08, clearcoat: .8, clearcoatRoughness: .12, vertexColors: true }), P = own(dirt ? 0xf04a14 : 0x5fc7b4), W = own(0xf4efe4), g = new THREE.Group(), body = new THREE.Group(), b = new Batch(body, 1e9), gold = S({ color: 0xc89a3a, roughness: .3, metalness: .8 }), seat = S({ color: dirt ? 0x16171a : 0x7a4a2c, roughness: .75 }), steel = S({ color: 0x6d7176, roughness: .42, metalness: .85 });
  const ext = (B, mat, pts, w, y0 = 0, z0 = 0, bev = .025) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z - z0, y - y0))), e = new THREE.ExtrudeGeometry(s, { depth: Math.max(.01, w - bev * 2), bevelEnabled: true, bevelSize: bev * .8, bevelThickness: bev, bevelSegments: 4, curveSegments: 8 }); e.translate(0, 0, -(w - bev * 2) / 2); e.rotateY(-Math.PI / 2); B.geo(mat, toCreasedNormals(e, .7)); };
  const soft = (pts, n = 5) => new THREE.CatmullRomCurve3(pts.map(([z, y]) => new THREE.Vector3(z, y, 0)), true, 'catmullrom', .5).getPoints(pts.length * n).map(v => [v.x, v.y]);
  const tube = (B, mat, pts, r) => B.geo(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 24, r, 10));
  g.add(body); g.body = body; g.wheels = []; const R = dirt ? .34 : .235, zf = dirt ? .72 : .66, zr = dirt ? -.7 : -.58, tb = dirt ? .052 : .056;
  const wheelG = () => { const q = new THREE.Group(), w = new Batch(q, 1e9), r = R - tb; w.geo(M.rub, new THREE.TorusGeometry(r, tb, 14, 48), 0, 0, 0, { ry: Math.PI / 2 }); w.geo(dirt ? gold : M.chrome, new THREE.TorusGeometry(r - tb * .75, .014, 8, 40), 0, 0, 0, { ry: Math.PI / 2, sz: 1 }); w.cyl(steel, .045, .045, .12, 0, 0, 0, { rz: Math.PI / 2, seg: 20 });
    if (dirt) { for (let i = 0; i < 34; i++) { const a = i / 34 * 6.2832; for (const s of i % 2 ? [-.55, .55] : [0]) w.box(M.rub, .036, .02, .034, s * tb * 1.2, Math.cos(a) * (R - Math.abs(s) * .016), Math.sin(a) * (R - Math.abs(s) * .016), { rx: a }); } for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, e = a + (i % 2 ? .28 : -.28); w.bar(M.chrome, [(i % 4 < 2 ? 1 : -1) * .045, Math.cos(e) * .045, Math.sin(e) * .045], [0, Math.cos(a) * (r - tb), Math.sin(a) * (r - tb)], .0022, { seg: 4 }); } }
    else for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; w.box(W, .035, r - .03, .045, 0, Math.cos(a) * r * .5, Math.sin(a) * r * .5, { rx: a }); }
    w.geo(steel, new THREE.RingGeometry(dirt ? .07 : .05, dirt ? .115 : .085, 36), .072, 0, 0, { ry: Math.PI / 2 }); w.geo(steel, new THREE.RingGeometry(dirt ? .07 : .05, dirt ? .115 : .085, 36), .07, 0, 0, { ry: -Math.PI / 2 }); w.build(q); return q; };
  for (const [z, front] of [[zf, true], [zr, false]]) {
    const p = new THREE.Group(), q = wheelG(); p.position.set(0, R, z); p.add(q); g.add(p); g.wheels.push({ p, q, front, spokes: [], x: 0, z, y: R });
    if (front) { const f = new Batch(p, 1e9), gy = 1.03 - R, gz = .05 - z; // fork, bars and lamp turn with the wheel
      if (dirt) {
        for (const s of [-1, 1]) { f.bar(gold, [s * .095, .3, -.2], [s * .095, .66, -.44], .027); f.bar(P, [s * .095, -.03, .01], [s * .095, .34, -.228], .034); f.cyl(steel, .03, .03, .06, s * .075, 0, 0, { rz: Math.PI / 2 }); f.box(W, .012, .24, .1, s * .128, .15, -.09, { rx: -.58 }); }
        for (const [y, z2] of [[.52, -.345], [.645, -.43]]) f.box(M.dark, .25, .035, .085, 0, y, z2, { rx: -.58 }); ext(f, P, soft([[-.3, .43], [-.05, .425], [.2, .4], [.42, .3], [.41, .285], [.18, .375], [-.06, .4], [-.3, .4]], 3), .15, 0, 0, .012);
        ext(f, W, [[-.31, .46], [-.36, .72], [-.385, .72], [-.35, .45]], .2, 0, 0, .012); f.geo(M.head, new THREE.CylinderGeometry(.06, .05, .03, 24), 0, .55, -.305, { rx: 1.45 });
      } else {
        for (const s of [-1, 1]) f.bar(M.chrome, [s * .075, 0, 0], [s * .06, .26, -.12], .02); f.bar(M.chrome, [0, .25, -.115], [0, .74, -.36], .03); ext(f, P, soft([[-.25, .08], [-.17, .24], [0, .3], [.17, .23], [.25, .07], [.21, .07], [0, .255], [-.21, .08]], 4), .15, 0, 0, .02);
        f.geo(P, new THREE.SphereGeometry(.13, 28, 18), 0, gy - .02, -.35, { sx: 1.15, sy: .85, sz: .95 }); f.geo(M.chrome, new THREE.TorusGeometry(.078, .011, 10, 32), 0, gy - .015, -.235, { rx: -.1 }); f.geo(M.head, new THREE.SphereGeometry(.076, 24, 12, 0, 6.2832, 0, 1.2), 0, gy - .015, -.262, { rx: 1.47, sy: .5 });
      }
      for (const s of [-1, 1]) { tube(f, dirt ? M.dark : M.chrome, [[0, gy - (dirt ? .02 : .01), -.42 + (dirt ? 0 : .05)], [s * .1, gy, -.44], [s * .2, gy + .035, gz + .1], [s * .29, gy + .01, gz + .03], [s * .4, gy - .005, gz - .02]], .013); f.bar(M.rub, [s * .28, gy + .01, gz + .035], [s * .4, gy - .005, gz - .02], .019); f.bar(steel, [s * .26, gy, gz + .09], [s * .38, gy - .01, gz + .05], .006); if (!dirt) { f.bar(M.chrome, [s * .22, gy + .03, gz + .1], [s * .3, gy + .2, gz + .12], .006); f.geo(M.chrome, new THREE.CylinderGeometry(.052, .052, .012, 24), s * .31, gy + .22, gz + .12, { rx: 1.5 }); } else ext(f, W, [[gz + .16, gy + .06], [gz + .13, gy + .07], [gz + .12, gy - .06], [gz + .15, gy - .06]].map(q => q), .12, 0, 0, .008); }
      f.build(p); }
  }
  if (dirt) {
    for (const s of [-1, 1]) { tube(b, M.dark, [[0, .9, .3], [s * .07, .7, .27], [s * .09, .36, .2], [s * .1, .28, -.02], [s * .09, .42, -.12], [s * .06, .78, -.2]], .017); b.bar(steel, [s * .085, .42, -.06], [s * .085, .34, -.7], .026); b.bar(M.dark, [s * .06, .8, -.1], [s * .05, .84, -.6], .013); b.box(steel, .1, .02, .05, s * .17, .33, .05); }
    b.box(steel, .17, .2, .3, 0, .4, .04); b.cyl(steel, .09, .09, .22, 0, .38, -.03, { rz: Math.PI / 2, seg: 28 }); b.cyl(M.dark, .065, .065, .24, 0, .38, .07, { rz: Math.PI / 2, seg: 24 }); for (let i = 0; i < 7; i++) b.box(steel, .15, .011, .17, 0, .52 + i * .026, .12 + i * .006, { rx: -.2 }); b.box(M.dark, .13, .06, .15, 0, .72, .15);
    ext(b, P, soft([[.33, .9], [.36, .76], [.25, .6], [.12, .62], [.02, .78], [-.12, .85], [.1, .93]], 5), .23, 0, 0, .05); for (const s of [-1, 1]) { b.box(W, .008, .09, .26, s * .117, .77, .17, { rx: .38 }); b.box(M.dark, .03, .24, .11, s * .1, .68, .27, { rx: -.12 }); }
    b.cyl(M.dark, .035, .035, .03, 0, .945, .1); ext(b, seat, soft([[.06, .93], [-.12, .895], [-.4, .9], [-.68, .94], [-.69, .89], [-.4, .83], [-.1, .82], [.03, .87]], 4), .17, 0, 0, .035);
    ext(b, P, soft([[-.12, .82], [-.42, .84], [-.7, .92], [-1.02, 1.0], [-1.02, .975], [-.68, .85], [-.44, .68], [-.18, .64]], 4), .16, 0, 0, .025); ext(b, W, soft([[-.22, .8], [-.46, .82], [-.54, .74], [-.42, .66], [-.24, .68]], 4), .2, 0, 0, .02);
    tube(b, M.chrome, [[.04, .56, .24], [.09, .44, .28], [.12, .4, .12], [.13, .56, -.1], [.12, .68, -.3]], .021); b.bar(M.chrome, [.125, .68, -.28], [.125, .82, -.72], .046); b.bar(M.dark, [.125, .82, -.72], [.125, .83, -.75], .03);
    for (let i = 0; i < 8; i++) b.geo(S({ color: 0xf2c024, roughness: .4 }), new THREE.TorusGeometry(.036, .008, 6, 18), 0, .5 + i * .033, -.22 - i * .006, { rx: 1.4 }); b.box(M.tail, .07, .035, .02, 0, .955, -1.0); b.box(M.dark, .012, .05, .5, .062, .37, -.42);
  } else {
    ext(b, P, soft([[.47, .34], [.49, .55], [.42, .86], [.37, .96], [.33, .95], [.38, .8], [.43, .55], [.4, .32]], 4), .44, 0, 0, .025); ext(b, W, [[.405, .42], [.385, .74], [.375, .74], [.39, .42]], .3, 0, 0, .008); ext(b, P, [[.46, .22], [.46, .3], [-.2, .3], [-.24, .22]], .34, 0, 0, .03); for (const x of [-.1, -.035, .035, .1]) b.box(M.rub, .025, .012, .46, x, .306, .13);
    ext(b, P, soft([[-.14, .26], [-.1, .5], [-.14, .74], [-.4, .81], [-.78, .77], [-.93, .6], [-.88, .46], [-.6, .4], [-.42, .24]], 6), .3, 0, 0, .06); for (const s of [-1, 1]) { b.geo(P, new THREE.SphereGeometry(1, 28, 16), s * .13, .52, -.6, { sx: .1, sy: .19, sz: .3 }); b.box(M.chrome, .008, .014, .36, s * .232, .53, -.6); }
    ext(b, seat, soft([[-.08, .8], [-.14, .875], [-.42, .865], [-.7, .895], [-.82, .85], [-.8, .79], [-.4, .775]], 5), .28, 0, 0, .05); b.geo(M.tail, new THREE.SphereGeometry(.05, 16, 10), 0, .66, -.915, { sx: 1.2, sy: .8, sz: .5 }); b.box(M.plate, .2, .14, .01, 0, .5, -.93, { rx: -.2 });
    for (const s of [-1, 1]) b.bar(M.chrome, [s * .1, .79, -.8], [s * .1, .86, -1.02], .009); for (let i = 0; i < 5; i++) b.bar(M.chrome, [-.12, .8 + i * .015, -.83 - i * .045], [.12, .8 + i * .015, -.83 - i * .045], .007); tube(b, M.chrome, [[.13, .26, -.3], [.17, .2, -.5], [.17, .22, -.75]], .028); b.bar(M.dark, [-.08, .22, -.15], [-.16, .02, -.2], .012);
  }
  b.build(body); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.lod = 0; g.detail = () => {}; g.roll = (w, om, dt) => { w.q.rotation.x = (w.q.rotation.x + clamp(om * dt, -.55, .55)) % 6.283185; }; g.R = R; g.halfL = 1; return g;
}
