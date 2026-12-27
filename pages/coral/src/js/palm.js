// Coconut palms: long arching fronds made of separate leaflets, a ringed trunk, old brown fronds and nuts.
import * as THREE from 'three';
import { rnd, rr, lerp, canvasTex, uT, pbr, fbm } from './util.js';

// leaves let the sun through: a leaf lit from behind glows yellow green instead of going black
export function leafLight(mat, wind) {
  mat.onBeforeCompile = s => {
    s.uniforms.uT = uT;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { float ph=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23, r=length(position.xz); float sw=(sin(uT*1.1+ph)+.5*sin(uT*2.7+ph*2.+position.x*1.3))*${wind.toFixed(3)}*r; transformed.y+=sw*.7; transformed.x+=sw*.5+.02*r*sin(uT*4.+position.z*3.+ph); transformed.z+=sw*.4; }
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '{ vec2 ts=vMapUv*vec2(512.,2048.); float lv=max(0.,.5*log2(max(dot(dFdx(ts),dFdx(ts)),dot(dFdy(ts),dFdy(ts))))); diffuseColor.a*=1.+lv*.2; }\n#include <alphatest_fragment>').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #if NUM_DIR_LIGHTS > 0
      { float nl=dot(normal,directionalLights[0].direction); if(nl<0.){ normal=-normal; diffuseColor.rgb*=vec3(.92,1.02,.30); } }
      #endif`);
  };
  return mat;
}
export function makePalm() {
  const tex = canvasTex(512, 2048, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.lineCap = 'round'; const n = 96;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const t = i / n, y = h * (.97 - t * .93), l = w * .485 * Math.min(1, .35 + t * 3.2) * (1 - t ** 3 * .62), k = rr(.72, 1.1), dy = l * lerp(.5, 1, t) + rr(-12, 12), ex = w / 2 + s * l * rr(.93, 1), ey = Math.max(6, y - dy), mx = w / 2 + s * l * .55, my = y - dy * .34, wd = rr(10.5, 14.5) * (1 - t * .3);
      const g = c.createLinearGradient(w / 2, y, ex, ey); g.addColorStop(0, `rgb(${96 * k | 0},${140 * k | 0},${40 * k | 0})`); g.addColorStop(.75, `rgb(${128 * k | 0},${168 * k | 0},${50 * k | 0})`); g.addColorStop(1, `rgb(${168 * k | 0},${158 * k | 0},${78 * k | 0})`); c.fillStyle = g; const nx = (ey - y), ny = -(ex - w / 2), nl = Math.hypot(nx, ny), ax = nx / nl * wd * .5, ay = ny / nl * wd * .5;
      c.beginPath(); c.moveTo(w / 2, y + 3); c.quadraticCurveTo(mx + ax, my + ay, ex, ey); c.quadraticCurveTo(mx - ax, my - ay, w / 2, y - 3); c.fill(); c.strokeStyle = 'rgba(214,226,150,.35)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(w / 2, y); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
    }
    const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#a89a58'); g.addColorStop(1, '#8c9a4c'); c.fillStyle = g; c.beginPath(); c.moveTo(w / 2 - 11, h); c.lineTo(w / 2 + 11, h); c.lineTo(w / 2 + 2, 20); c.lineTo(w / 2 - 2, 20); c.fill();
  });
  const P = [], U = [], C = [], N = [], I = [], frond = (az, e0, L, sag, hw, col, r0 = .06) => {
    const n = 9, b0 = P.length / 3, ca = Math.cos(az), sa = Math.sin(az), tw = rr(-.25, .25); let r = r0, y = 0, e = e0;
    for (let i = 0; i <= n; i++) { const t = i / n, w = hw, fold = lerp(.62, .30, t); for (const s of [-1, 0, 1]) { const a = Math.abs(s), lat = s * w * Math.cos(fold), dn = -a * w * Math.sin(fold) + s * tw * t * .4, ux = -Math.sin(e), uy = Math.cos(e); P.push(ca * (r + ux * dn) - sa * lat, y + uy * dn, sa * (r + ux * dn) + ca * lat); U.push(s / 2 + .5, t * .985 + .005); C.push(...col); const o = [ca * ux * .7 - sa * s * .55, Math.abs(uy) * .8 + .35, sa * ux * .7 + ca * s * .55], l = Math.hypot(...o); N.push(o[0] / l, o[1] / l, o[2] / l); } r += Math.cos(e) * L / n; y += Math.sin(e) * L / n; e -= sag * (.5 + t); }
    for (let i = 0; i < n; i++) for (const q of [0, 1]) { const k = b0 + i * 3 + q; I.push(k, k + 3, k + 1, k + 1, k + 3, k + 4); }
  };
  const M = 27; for (let f = 0; f < M; f++) { const t = f / (M - 1), k = rr(.85, 1.08); frond(f * 2.39996 + rr(-.15, .15), lerp(1.32, -.42, t ** .85), rr(3.5, 4.3) * lerp(.8, 1, Math.min(1, t * 3)), lerp(.20, .25, t), .74, [k * lerp(1, .82, t), k * lerp(1.04, .86, t), k * .9]); }
  for (let f = 0; f < 5; f++) frond(f * 1.31 + .4, -.95 - rr(0, .3), rr(2.4, 3.1), .09, .42, [1.35, .82, .62]);
  const frondG = new THREE.BufferGeometry(); frondG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); frondG.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); frondG.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); frondG.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); frondG.setIndex(I);
  // the same tree from a distance: fewer steps along each frond and round the trunk, on the same points
  const same = (g, ix) => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(ix); return q; }, FI = []; for (let f = 0; f < P.length / 90; f++) for (const [a, b] of [[0, 3], [3, 6], [6, 9]]) for (const q of [0, 1]) { const k = f * 30 + a * 3 + q, m = f * 30 + b * 3 + q; FI.push(k, m, k + 1, k + 1, m, m + 1); }
  const frondM = leafLight(new THREE.MeshStandardMaterial({ map: tex, alphaTest: .34, side: 2, roughness: .8, vertexColors: true, envMapIntensity: .5 }), .012);
  // trunk: 8.6 m, leaning a little, swollen at the foot, with nuts under the crown
  const H = 8.6, bend = t => 1.15 * t * t, tp = [], tu = [], tc = [], ti = [], R = 16, S = 46; for (let i = 0; i <= S; i++) { const t = i / S, ring = i % 2 ? 1.05 : .985; for (let j = 0; j <= R; j++) { const a = j / R * 6.28319, r = (lerp(.17, .115, t) + .15 * Math.exp(-t * 14)) * ring; tp.push(bend(t) + Math.cos(a) * r, t * H, Math.sin(a) * r); tu.push(j / R * 1.2, t * H); const k = i % 2 ? 1.05 : .82; tc.push(k, k, k); if (i < S && j < R) { const q = i * (R + 1) + j; ti.push(q, q + R + 1, q + 1, q + 1, q + R + 1, q + R + 2); } } }
  for (let n = 0; n < 7; n++) { const g = new THREE.SphereGeometry(.13, 8, 6), a = n * .9, b = tp.length / 3, p = g.attributes.position; for (let i = 0; i < p.count; i++) { tp.push(bend(1) + Math.cos(a) * .26 + p.getX(i), H - .28 + (n % 2) * .12 + p.getY(i) * 1.2, Math.sin(a) * .26 + p.getZ(i)); tu.push(0, 0); tc.push(.62, n % 3 ? .78 : .55, n % 3 ? .36 : .28); } for (let i = 0; i < g.index.count; i++) ti.push(b + g.index.getX(i)); }
  const trunkG = new THREE.BufferGeometry(); trunkG.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); trunkG.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); trunkG.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); trunkG.setIndex(ti); trunkG.computeVertexNormals();
  const bark = pbr(256, 1, (u, v) => { const f = v * 5.35 % 1, g = fbm(u, v, 14, 4), k = .60 + g * .34 - (f < .12 ? .16 : 0); return [k * .95, k * .87, k * .76, (f < .12 ? 0 : .5) + g * .5, .92]; }, 1.4);
  const trunkM = new THREE.MeshStandardMaterial({ ...bark, vertexColors: true, roughness: 1 });
  const TI = [], row = [0, 4, 14, 24, 36, 46]; for (let i = 0; i < 5; i++) for (let j = 0; j < R; j += 4) { const a = row[i] * (R + 1) + j, b = row[i + 1] * (R + 1) + j; TI.push(a, b, a + 4, a + 4, b, b + 4); }
  return { frondFar: same(frondG, FI), trunkFar: same(trunkG, TI), frondG, frondM, trunkG, trunkM, top: [bend(1), H] };
}
