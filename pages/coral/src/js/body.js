// How people move. Feet come first: a planted foot stays where it landed while the hips travel over it, the legs are solved from hip to ankle,
// and the pelvis, spine, shoulders and arms follow with the timing seen in gait studies (stance about 62 % of a walking stride, 32 % when running).
import * as THREE from 'three';
import { lerp, clamp, ss } from './util.js';
const TAU = Math.PI * 2, Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const q1 = Q(), q2 = Q(), q3 = Q(), v1 = V(), v2 = V(), v3 = V(), e1 = new THREE.Euler();
const track = pts => u => { // smooth curve through [time, value] points
  let i = 1; while (i < pts.length - 1 && u > pts[i][0]) i++; const [a, x] = pts[i - 1], [b, y] = pts[i], h = b - a, k = clamp((u - a) / h), p = pts[Math.max(0, i - 2)], n = pts[Math.min(pts.length - 1, i + 1)], m0 = (y - p[1]) / Math.max(1e-6, b - p[0]) * h, m1 = (n[1] - x) / Math.max(1e-6, n[0] - a) * h, k2 = k * k, k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * x + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * y + (k3 - k2) * m1;
};
// Joint angles of a real stride, in degrees every 5 % from one heel strike to the next: averages published by gait laboratories.
// hip: thigh in front of the body; knee: bend; ankle: toes toward the shin
const WALK = { hip: [21, 19, 16, 12, 8, 3.5, -.5, -4.5, -8, -10.5, -11.5, -9, -3, 5, 12.5, 18.5, 22, 23.5, 23.5, 22.5], knee: [3.5, 10.5, 16.5, 18, 16, 12.5, 9, 6.5, 5, 6, 10.5, 20, 36, 53, 62, 62, 53, 37, 18, 5], ankle: [0, -5, -4, -.5, 2.5, 4.5, 6, 7.5, 9.5, 11.5, 10.5, -3, -18, -16, -9, -3, 0, 1.5, 1, .5] };
const RUN = { hip: [33, 32, 28, 21, 13, 4.5, -3.5, -8.5, -10, -7.5, -2, 6, 15, 24.5, 32.5, 38.5, 42, 42.5, 40, 36], knee: [14, 26, 36, 39, 36, 29, 21, 17, 22, 36, 55, 74, 88, 95, 95, 86, 69, 47, 26, 14], ankle: [3, 4, 12, 20, 23, 18, 4, -14, -23, -20, -13, -7, -3, 0, 2, 3, 4, 5, 5, 4] };
const loop = (a, f) => { const n = a.length, x = ((f % 1) + 1) % 1 * n, i = Math.floor(x), k = x - i, p = a[(i + n - 1) % n], q = a[i % n], r = a[(i + 1) % n], t = a[(i + 2) % n]; return q + .5 * k * (r - p + k * (2 * p - 5 * q + 4 * r - t + k * (3 * (q - r) + t - p))); };
const NP = 80, WV = [.45, .9, 1.35, 1.8, 2.3], RV = [2.2, 3.4, 5, 7.2], cycles = {}, D = Math.PI / 180;
export const strideOf = v => { const r = ss(2.5, 3.4, v); return lerp(1.35 * Math.pow(Math.max(.2, v) / 1.3, .56), .95 + .42 * v, r); };
export const hash = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const wander = (t, s) => Math.sin(t * .37 + s) * .5 + Math.sin(t * .83 + s * 2.3) * .3 + Math.sin(t * 1.71 + s * 4.1) * .2;
const l_ = b => b.legL.position.y * 3 + b.shinL.position.y * 5 + b.footL.position.y * 7 + b.footL.position.x + b.shinL.position.z * 2; const d2 = B => .5 + .5 * Math.cos(TAU * (B - .25)); const aP = V(), aT = V(), aE = V(), aU = V(), aF = V(), aX = V(), aY = V(), aQ = Q(), aM = new THREE.Matrix4(); let count = 0;

export const Moves = {
  setup() {
    const b = this.b, L = this.L = {}; for (const s of ['L', 'R']) { const h = b['leg' + s].position.clone(), a = b['shin' + s].position.clone(), c = b['foot' + s].position.clone(), t = b['toe' + s]?.position.clone() ?? new THREE.Vector3(0, -.09, .13); L[s] = { h, a, c, t, la: Math.hypot(a.y, a.z), lc: Math.hypot(c.y, c.z), r0: Math.atan2(c.z, -c.y) - Math.atan2(a.z, -a.y), P: V(), pit: 0, toe: 0, yaw: 0 }; }
    this.body ??= 'x' + Math.round(l_(b) * 1e4); this.H0 = b.hips.position.y; const l = L.L; this.an = this.H0 + l.h.y + l.a.y + l.c.y; this.ax = l.h.x + l.a.x + l.c.x; this.az = l.h.z + l.a.z + l.c.z; this.ball = new THREE.Vector3(0, -this.an + .012, l.t.z); this.heel = new THREE.Vector3(0, -this.an, -.055); this.max = (l.la + l.lc) * .9985;
    const i = this.id = count++, r = k => hash(i * 7 + k); this.sty = { amp: .8 + r(1) * .3, arm: .75 + r(2) * .4, sway: .7 + r(3) * .4, slump: (r(4) - .4) * .09, toe: .06 + r(5) * .11, lean: (r(6) - .5) * .05, t: r(7) * 60, pose: Math.floor(r(8) * 6), width: .8 + r(9) * .35 }; this.ph = r(10); this.w = this.run = this.acc = this.bank = 0; this.v0 = 0;
  },
  reset() { const b = this.b; for (const k in b) b[k].rotation.set(0, 0, 0); b.hips.position.set(0, this.H0 ?? .96, 0); }, // the rest pose
  hands(c, th = 0) { const b = this.b; if (!b.finL) return; b.finL.rotation.z = -c * .8; b.finR.rotation.z = c * .8; b.tipL.rotation.z = -c * 1.1; b.tipR.rotation.z = c * 1.1; },
  // put a foot (its ankle, in the frame of the body's root) where it belongs and solve the leg to reach it
  leg(s, p, pitch, yaw, toe) {
    const b = this.b, l = this.L[s], H = b.hips, leg = b['leg' + s], shin = b['shin' + s], foot = b['foot' + s]; q1.copy(H.quaternion).invert(); v1.copy(p).sub(H.position).applyQuaternion(q1).sub(l.h); const dist = clamp(v1.length(), .25, this.max);
    const th = Math.acos(clamp((dist * dist - l.la * l.la - l.lc * l.lc) / (2 * l.la * l.lc), -1, 1)), k = Math.max(.02, th + l.r0); shin.rotation.set(k, 0, 0);
    v2.copy(l.c).applyQuaternion(shin.quaternion).add(l.a).normalize(); v1.normalize(); q2.setFromAxisAngle(Y, yaw * .6); v2.applyQuaternion(q2); q3.setFromUnitVectors(v2, v1).multiply(q2); leg.quaternion.copy(q3);
    q1.copy(H.quaternion).multiply(leg.quaternion).multiply(shin.quaternion).invert(); foot.quaternion.copy(q1.multiply(q2.setFromEuler(e1.set(-pitch, yaw, 0, 'YXZ')))); if (b['toe' + s]) b['toe' + s].rotation.x = -toe;
  },
  // where the ankle is when the sole rests on the ground at z, tipped about the heel or the ball of the foot
  tip(z, pitch, out) { const c = Math.cos(pitch), s = Math.sin(pitch), P = pitch > 0 ? this.heel : this.ball; out.set(0, this.an - (P.y * c + P.z * s) + P.y, z + P.z - (P.z * c - P.y * s)); return out; },
  // Put a hand (its wrist, in the frame of the body's root) somewhere and let the elbow follow, pointing toward `el`.
  hand(n, tx, ty, tz, ex, ey, ez, k = 1, rx = 0, ry = 0, rz = 0) {
    const b = this.b, m = n === 'L' ? 1 : -1, arm = b['arm' + n], fore = b['fore' + n], hd = b['hand' + n]; aP.set(0, 0, 0); aQ.identity(); for (const p of [b.hips, b.spine, b.chest, b['clav' + n]]) { aP.add(v1.copy(p.position).applyQuaternion(aQ)); aQ.multiply(p.quaternion); } aP.add(v1.copy(arm.position).applyQuaternion(aQ));
    const lu = fore.position.length(), lf = hd.position.length(); aT.set(tx * m, ty, tz).sub(aP); const d = clamp(aT.length(), .12, (lu + lf) * .996); aT.normalize(); const co = clamp((lu * lu + d * d - lf * lf) / (2 * lu * d), -1, 1), si = Math.sqrt(1 - co * co); aE.set(ex * m, ey, ez); aE.addScaledVector(aT, -aE.dot(aT)).normalize();
    aU.copy(aT).multiplyScalar(co * lu).addScaledVector(aE, si * lu); aF.copy(aT).multiplyScalar(d).sub(aU).normalize(); aU.normalize(); // upper arm and forearm directions
    const frame = (dir, fw, M) => { aX.copy(dir).negate(); aY.copy(fw).addScaledVector(dir, -fw.dot(dir)).normalize(); v3.crossVectors(aX, aY); return M.makeBasis(v3, aX, aY); };
    q1.setFromRotationMatrix(frame(v1.copy(fore.position).normalize(), v2.set(0, 0, 1), aM)); q2.setFromRotationMatrix(frame(aU, aF, aM)); q2.multiply(q1.invert()); q3.copy(aQ).invert().multiply(q2); k < 1 ? arm.quaternion.slerp(q3, k) : arm.quaternion.copy(q3);
    v1.copy(aF).applyQuaternion(q2.invert()); q3.setFromUnitVectors(v2.copy(hd.position).normalize(), v1); if (ry) q3.multiply(q1.setFromAxisAngle(v2, ry * m)); k < 1 ? fore.quaternion.slerp(q3, k) : fore.quaternion.copy(q3); q1.setFromEuler(e1.set(rx, 0, rz * m)); k < 1 ? hd.quaternion.slerp(q1, k) : hd.quaternion.copy(q1);
  },
  // One stride worked out ahead for this body and speed: the measured angles set where the foot travels, then the planted part is pinned to the
  // ground and the hips ride at the height the standing leg gives them (a ballistic arc while a runner is in the air).
  cycle(run, v) {
    const l = this.L.L, C = run ? RUN : WALK, S = strideOf(v), T = run ? lerp(.38, .25, ss(2.2, 7.2, v)) : lerp(.66, .575, ss(.45, 2.3, v)), T0 = run ? .37 : .615, o = { S, T, y: [], z: [], p: [], t: [], h: [] };
    const warp = f => f < T ? f / T * T0 : T0 + (f - T) / (1 - T) * (1 - T0), ks = run ? lerp(.85, 1.15, ss(2.2, 7.2, v)) : lerp(.72, 1.12, ss(.45, 2.3, v)), kn = run ? lerp(.84, 1.2, ss(2.4, 7, v)) : 1;
    const pose = (f, k, c) => { const u = warp(f), st = u < T0, ex = ss(T0 - .08, T0 + .06, u) * (1 - ss(.9, 1, u)), th = (c + lerp(k, lerp(1, k, .3), ex) * loop(C.hip, u)) * D, kk = Math.max(2, loop(C.knee, u) * lerp(ks, kn, ex)) * D, an = loop(C.ankle, u) * D; let pit = th - kk + an; if (st) { const flat = run ? 1 - ss(.0, .05, u) * (1 - ss(.17, .25, u)) : 1 - ss(.07, .13, u) * (1 - ss(.36, .46, u)); pit *= flat; if (u > .2) pit = Math.min(0, pit); } return [l.la * Math.sin(th) + l.lc * Math.sin(th - kk), -l.la * Math.cos(th) - l.lc * Math.cos(th - kk), pit]; };
    const sole = q => { this.tip(0, q[2], v1); return q[0] - v1.z; }; let k = 1, c = 0; for (let i = 0; i < 24; i++) { const d = sole(pose(0, k, c)) - sole(pose(T * .97, k, c)); k *= clamp(S * T * .97 / Math.max(.05, d), .7, 1.4); k = clamp(k, .25, 2.2); }
    if (!run) { c = 0; } let z0 = 0; for (let i = 0; i < 20; i++) { const f = T * i / 20; z0 += (sole(pose(f, k, c)) + S * f) / 20; } if (run) z0 -= .05;
    const at = f => { const q = pose(f, k, c); if (f <= T) { this.tip(z0 - S * f, q[2], v1); return [v1.y, v1.z, q[2], v1.y - q[1]]; } return [q[1], q[0], q[2], 0]; };
    // hip height over one step
    const need = [], M = 40, tf = (.5 - T) * S / v; for (let i = 0; i < M; i++) { const f = i / M * .5; let h; if (run) { if (f <= T) h = at(f)[3]; else { const u = (f - T) / (.5 - T), a0 = at(T)[3], b0 = at(0)[3]; h = lerp(a0, b0, u) + 9.8 * tf * tf * .5 * u * (1 - u); } } else { h = at(f)[3]; if (f + .5 < T) { const w = 1 - ss(0, T - .5, f); h = lerp(h, at(f + .5)[3], w); } } need.push(h); }
    const F = [0, 0, 0, 0, 0]; for (let i = 0; i < M; i++) { const a = i / M * TAU; F[0] += need[i] / M; F[1] += need[i] * Math.cos(a) * 2 / M; F[2] += need[i] * Math.sin(a) * 2 / M; F[3] += need[i] * Math.cos(2 * a) * 2 / M; F[4] += need[i] * Math.sin(2 * a) * 2 / M; }
    const A = 9.8 * ((S / v / 2 / TAU) ** 2) * 1.25, hm = at(T * .5)[3] + A - .028; // a runner is lowest in the middle of each landing
    const hip = f => { const a = f * 2 * TAU; if (run) return hm - A * Math.cos(a - T * TAU); return F[0] + F[1] * Math.cos(a) + F[2] * Math.sin(a) + .6 * (F[3] * Math.cos(2 * a) + F[4] * Math.sin(2 * a)); };
    const e0 = at(T), s0 = pose(T + 1e-6, k, c), e1 = at(0), s1 = pose(1 - 1e-6, k, c), hT = hip(T), h1 = hip(0);
    for (let i = 0; i <= NP; i++) { const f = i / NP; let y, z, p, t; if (f <= T) { const q = at(f);[y, z, p] = q; t = clamp(-p, 0, .95); } else { const u = (f - T) / (1 - T), q = pose(f, k, c), w = ss(0, 1, u); y = q[1] + hip(f) + lerp(e0[0] - s0[1] - hT, e1[0] - s1[1] - h1, w); z = q[0] + lerp(e0[1] - s0[0], e1[1] - s1[0], w); p = q[2] + lerp(e0[2] - s0[2], e1[2] - s1[2], w); t = .95 * clamp(1 - u * 3.5) * clamp(-p); this.tip(0, p, v1); y = Math.max(y, v1.y + .012 * Math.sin(Math.PI * u)); } o.y.push(y); o.z.push(z); o.p.push(p); o.t.push(t); o.h.push(hip(f)); }
    return o;
  },
  // the stride at any speed: read between the ready-made ones
  stride(run, v) {
    const VS = run ? RV : WV, key = this.body + (run ? 'r' : 'w'), set = cycles[key] ??= VS.map(q => this.cycle(run, q)), x = clamp(v, VS[0], VS[VS.length - 1]); let i = 0; while (i < VS.length - 2 && x > VS[i + 1]) i++; const k = (x - VS[i]) / (VS[i + 1] - VS[i]), A = set[i], B = set[i + 1];
    return { S: lerp(A.S, B.S, k), T: lerp(A.T, B.T, k), get: (n, f) => { const x = ((f % 1) + 1) % 1 * NP, j = Math.floor(x), q = x - j, u = (a) => a[j] + (a[Math.min(NP, j + 1)] - a[j]) * q; return lerp(u(A[n]), u(B[n]), k); } };
  },
  walk(dt, speed) {
    if (!this.L) this.setup(); const b = this.b, y = this.sty, yaw = this.root.rotation.y; let dy = yaw - (this.y0 ?? yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.y0 = yaw; const k = 1 - Math.exp(-dt * 7), ds = dt > 1e-5 ? 1 / dt : 0;
    this.acc = lerp(this.acc, clamp((speed - this.v0) * ds, -14, 12), k); this.bank = lerp(this.bank, clamp(dy * ds * speed * .028, -.24, .24), k); this.v0 = speed; this.v = Math.max(speed, this.w > .05 ? .35 : 0); this.w = lerp(this.w, clamp(speed / .55), 1 - Math.exp(-dt * (speed < .3 ? 7 : 11))); const run = this.run = lerp(this.run, ss(2.5, 3.4, speed), 1 - Math.exp(-dt * 8)), w = this.w, v = this.v;
    this.tt = (this.tt ?? y.t) + dt; if (w < .015) { this.ph = (y.t * .1) % 1; return this.idle(this.tt); }
    const wk = run < .999 ? this.stride(0, v) : null, rn = run > .001 ? this.stride(1, v) : null, mx = (p, q) => !rn ? p() : !wk ? q() : lerp(p(), q(), run), S = mx(() => wk.S, () => rn.S), T = mx(() => wk.T, () => rn.T), rd = (n, f) => mx(() => wk.get(n, f), () => rn.get(n, f)); const p0 = this.ph; this.ph = (p0 + dt * v / S) % 1; this.strike = Math.floor(p0 * 2) !== Math.floor(this.ph * 2); const f = this.ph, c = Math.cos(TAU * f), s = Math.sin(TAU * f), g = ss(.3, 1.3, v), sw = y.sway;
    this.idle(this.tt, 1 - w); const I = this.I; // the standing pose is the one to blend from
    const read = (f, out) => { out.P.set(0, rd('y', f), rd('z', f) + this.az); out.pit = rd('p', f); out.toe = -rd('t', f); return out; }, a = read(f, this.L.L), o = read(f + .5, this.L.R), wd = lerp(.066, .032, run) * y.width; a.P.x = wd; o.P.x = -wd;
    // pelvis: rides on the standing leg; shifts over it, drops a little on the free side and turns with each step
    const mid = T / 2, bob = Math.cos(2 * TAU * (f - mid)), H = b.hips; let hy = rd('h', f) - this.L.L.h.y + lerp(-.019 + .001 * g * bob, 0, run);
    const lean = lerp(.035 * g, .10 + .012 * v, run) + y.lean + clamp(this.acc * .022, -.16, .2), py = -c * lerp(.085, .13, run) * g * y.amp, pr = Math.sin(TAU * (f - .0)) * lerp(.05, .05, run) * g * sw, lx = Math.sin(TAU * (f - .04)) * lerp(.020, .010, run) * lerp(1.3, 1, g) * sw;
    H.position.set(lx, hy, lerp(.005, -.02, run) - this.acc * .003); e1.set(lean * .45, py, pr - this.bank, 'YXZ'); H.quaternion.setFromEuler(e1);
    for (const [l, P] of [[this.L.L, a], [this.L.R, o]]) { const F = l === a ? f : (f + .5) % 1; if (F < T) { v3.copy(l.h).applyQuaternion(H.quaternion); const dx = P.P.x - v3.x - H.position.x, dz = P.P.z - v3.z - H.position.z, top = P.P.y - v3.y + Math.sqrt(Math.max(.05, this.max * this.max * .998 - dx * dx - dz * dz)); if (top < hy + .012) hy = lerp(hy, top - .006, ss(-.012, .012, hy + .012 - top)); } } H.position.y = hy;
    // spine and head: the ribcage turns against the pelvis, the head stays level and looks where it goes
    const cy = c * lerp(.09, .17, run) * g * y.amp, up = lean * .55 + y.slump * .5; b.spine.rotation.set(up * .5, cy * .35 - py * .5, -pr * .55 + this.bank * .3); b.chest?.rotation.set(up * .5 + y.slump * .5 + .008 * bob * g, cy * .65 - py * .5, -pr * .4);
    const nx = -(lean + y.slump) * .8; b.neck?.rotation.set(nx * .5, -cy * .5, pr * .02 + this.bank * .3); b.head.rotation.set(nx * .5 + .03 - .014 * Math.cos(2 * TAU * (f - mid - .06)) * g, -cy * .5 + wander(this.tt * .6, y.t) * .10 * (1 - run), this.bank * .35);
    // arms: pendulums from the shoulder, a little behind the legs, elbow bending on the way forward, wrist trailing
    const A = lerp(lerp(.20, .42, ss(.6, 2.2, v)), lerp(.55, .85, ss(3, 7, v)), run) * y.arm;
    for (const [n, q, m] of [['L', c, 1], ['R', -c, -1]]) {
      const lag = Math.cos(TAU * (f - lerp(.045, .02, run))) * m, fw = -lag, ff = Math.max(0, fw), bk = Math.max(0, -fw), late = Math.cos(TAU * (f - .13)) * m; b['arm' + n].rotation.set(lag * A * (fw > 0 ? .8 : 1.35) + lerp(.05, .14, run) - lean * .8, m * lerp(-.12, -.32, run) - m * ff * lerp(.05, .28, run), -m * (lerp(.255, .17, run) - .03 * ff), 'YXZ');
      b['fore' + n].rotation.set(-lerp(.24 + ff * .34 * y.arm + .05 * bk, 1.42 + ff * .32 - bk * .26, run), m * lerp(-.04, -.35, run), -m * lerp(-.02, .06, run)); b['hand' + n]?.rotation.set(late * .10, 0, -m * .05); if (b['clav' + n]) b['clav' + n].rotation.set(0, m * lag * .06 * g, m * (.012 * bob * g + .03 * run));
    } this.hands(lerp(.45, 1.15, run));
    if (w < .995) { for (const n in I) if (n !== 'p') b[n].quaternion.slerp(I[n], 1 - w); H.position.lerp(I.p, 1 - w); } const il = this.IL, ir = this.IR;
    for (const [n, F, i0] of [['L', a, il], ['R', o, ir]]) { v3.copy(F.P).lerp(i0.P, 1 - w); this.leg(n, v3, lerp(i0.pit, F.pit, w), (n === 'L' ? 1 : -1) * lerp(i0.yaw, y.toe * lerp(1, .5, run), w), F.toe * w + i0.pit * 0); }
  },
  // standing: weight on one leg, then the other, breathing, looking about; never quite still
  idle(t, keep = 0) {
    if (!this.L) this.setup(); const b = this.b, y = this.sty; this.reset(); const T = t + y.t, sh = Math.tanh(2.6 * Math.sin(T * .43 + Math.sin(T * .17) * 1.4)), br = Math.sin(T * 1.45), side = sh * .034 * y.sway, H = b.hips; H.position.set(side, this.H0 - .016 - .006 * Math.abs(sh), .004 + wander(T * .7, 3) * .006); H.rotation.set(.01, sh * .05, sh * .058);
    b.spine.rotation.set(.01 + y.slump * .4, -sh * .03, -sh * .045); b.chest?.rotation.set(y.slump * .6 + br * .010, wander(T * .5, 1) * .05, -sh * .022); const gz = Math.tanh(wander(T * .55, y.t) * 2.4) * .34; b.neck?.rotation.set(-y.slump * .5, gz * .4, sh * .004); b.head.rotation.set(-y.slump * .4 + wander(T * .4, 9) * .05, gz * .6, wander(T * .3, 5) * .035);
    for (const [n, m] of [['L', 1], ['R', -1]]) { b['arm' + n].rotation.set(.045 + wander(T * .6, m * 2) * .03, -m * .10, -m * (.265 - br * .006) - sh * .03, 'YXZ'); b['fore' + n].rotation.set(-.20 - wander(T * .5, m) * .04, -m * .15, -m * .03); if (b['clav' + n]) b['clav' + n].rotation.z = m * br * .008; } this.hands(.42);
    if (!this.plain && this.free !== 1) this.habit(T, keep ? keep : 1);
    const L = this.IL ??= { P: V(), pit: 0, yaw: 0 }, R = this.IR ??= { P: V(), pit: 0, yaw: 0 }, wd = .088 * y.width; L.P.set(wd, this.an, this.az + .035 * (y.pose % 2 ? 1 : -.4)); R.P.set(-wd, this.an, this.az - .03 * (y.pose % 2 ? 1 : -.4)); L.yaw = .10 + y.toe; R.yaw = .10 + y.toe; L.pit = R.pit = 0;
    if (keep) { const I = this.I ??= { p: V() }; I.p.copy(H.position); for (const n in b) (I[n] ??= Q()).copy(b[n].quaternion); return; }
    this.leg('L', L.P, 0, L.yaw, 0); this.leg('R', R.P, 0, -R.yaw, 0);
  },
  // what people do with their hands while they stand about: nothing, pockets, a phone, folded arms, a hand on the hip, talking
  habit(T, k) {
    const b = this.b, y = this.sty, p = this.pose ?? y.pose, br = Math.sin(T * 1.45) * .004, n = wander(T * .8, 2);
    if (p === 1) { for (const s of 'LR') this.hand(s, .172, .905 + br, .052, .75, -.1, -.65, k, .1, .5); this.hands(.35); }
    else if (p === 2) { const q = .5 + .5 * Math.tanh(4 * (Math.sin(T * .23) + .45)); this.hand('R', lerp(.24, .07, q), lerp(.90, 1.155, q) + br, lerp(.05, .275, q), .5, -1, -.1, k, lerp(0, -.25, q), lerp(0, 1.0, q)); b.finR.rotation.z = .55; b.tipR.rotation.z = .5; b.chest.rotation.x += .05 * q; b.head.rotation.x += .27 * q; b.neck.rotation.x += .12 * q; b.head.rotation.y = lerp(b.head.rotation.y, -.12, q); b.neck.rotation.y *= 1 - q; }
    else if (p === 3) { this.hand('R', -.125, 1.165 + br, .135, 1, -.8, .05, k, .15, .9); this.hand('L', -.120, 1.115 + br, .165, 1, -.85, .05, k, .15, .9); this.hands(.5); }
    else if (p === 4) { this.hand('L', .165, 1.015 + br, .02, 1, .1, -.45, k, .5, -.6, .3); b.finL.rotation.z = -.5; }
    else if (p === 5) { // telling a story: the hands come up, mark the words, and rest again
      const go = ss(-.15, .35, Math.sin(T * .5) + .35 * Math.sin(T * 1.31)), w = T * 5.2, beat = Math.sin(w) * .5 + Math.sin(w * .61 + 1) * .5, open = .5 + .5 * Math.sin(T * .9 + Math.sin(T * .5)); b.head.rotation.x += go * .05 * Math.sin(w * .5); b.head.rotation.z += go * .04 * Math.sin(T * 1.1); b.chest.rotation.y += go * .07 * Math.sin(T * .8);
      const u = go * k; if (u > .01) { this.hand('R', .15 + open * .13, 1.10 + beat * .035, .27 + open * .05 + beat * .015, .7, -1, -.2, u, -.2 + beat * .18, 1.1 + open * .5); this.hand('L', .13 + open * .10, 1.06 + Math.sin(w + .7) * .025 * open, .26 + open * .04, .7, -1, -.2, u * lerp(.35, 1, ss(.35, .7, open)), -.15 - beat * .12, 1.0 + open * .5); this.hands(lerp(.42, .22, go)); } }
  },
  // on a chair: thighs level, feet flat, hands on the table, round a cup, in the lap, or talking
  chair(t, k = 0) {
    if (!this.L) this.setup(); this.reset(); const b = this.b, y = this.sty, T = t + y.t, H = b.hips, br = Math.sin(T * 1.5), p = Math.floor(hash(k * 3 + 5) * 4), back = p === 2 ? 1 : p === 1 ? .25 : 0, tw = wander(T * .5, 1) * .06, look = Math.tanh(wander(T * .5, y.t) * 2.2) * .5;
    H.position.set(wander(T * .3, 4) * .012, .545, lerp(-.02, .015, back)); H.rotation.set(lerp(.0, -.20, back), tw * .5, wander(T * .25, 7) * .03); b.spine.rotation.set(lerp(.10, .06, back) + br * .008, tw, 0); b.chest.rotation.set(lerp(.10, .10, back) + br * .01, tw, 0); b.neck.rotation.set(lerp(-.05, .06, back), look * .4, 0); b.head.rotation.set(-.06 + wander(T * .6, 3) * .05, look * .6, wander(T * .4, 5) * .05);
    const f = hash(k + 9), wd = this.fem ? .06 : .13, st = Math.sin(T * .21) > .3 ? 1 : 0; v3.set(wd, this.an, .36 + f * .10); this.leg('L', v3, 0, .12, 0); if (f > .62) { v3.set(-wd * .2, this.an + .012, .47); this.leg('R', v3, .10, -.15, 0); } else { v3.set(-wd, this.an + .02, .24 - f * .08); this.leg('R', v3, -.32, -.14, -.32); }
    const sip = p === 1 ? ss(.62, .92, Math.sin(T * .33 + f * 6)) : 0, talk = p === 3 ? ss(-.1, .5, Math.sin(T * .47 + f * 6)) : 0, w = T * 5.1, be = Math.sin(w) * .5 + Math.sin(w * .63) * .5, ty = .80;
    if (p === 2) { this.hand('L', .07, .655, .235, 1, -.3, -.4, 1, .1, .5); this.hand('R', .06, .675, .225, 1, -.3, -.4, 1, .1, .5); }
    else { this.hand('L', lerp(.13, .17, talk), ty + talk * (.10 + be * .03), .33 + talk * .01, lerp(1, .6, talk), -.6, -.35, 1, -.05 + talk * be * .2, .75 + talk * .5); const hx = lerp(lerp(.10, .22, talk), .035, sip), hy = lerp(ty + talk * (.16 - be * .04), 1.115, sip), hz = lerp(.36, .215, sip); this.hand('R', hx, hy, hz, lerp(1, .6, talk), lerp(-.45, -.55, sip), -.3, 1, lerp(-.05, -.15, sip) + talk * be * .2, lerp(.8, .5, sip) + talk * .5); b.head.rotation.y *= 1 - sip; b.neck.rotation.y *= 1 - sip; b.head.rotation.x -= sip * .10; }
    this.hands(p === 1 ? .55 : .35);
  },
  // on the sand: leaning back on the hands, hugging the knees, or legs out in the sun
  ground(t, k = 0) {
    if (!this.L) this.setup(); this.reset(); const b = this.b, y = this.sty, T = t + y.t, H = b.hips, br = Math.sin(T * 1.4), p = Math.floor(hash(k * 5 + 2) * 3), look = Math.tanh(wander(T * .4, y.t) * 2) * .55, hug = p === 1; b.chest.rotation.y = look * .15;
    H.position.set(0, .125, 0); H.rotation.set(hug ? -.12 : -.48, 0, 0); b.spine.rotation.x = hug ? .30 : .12 + br * .01; b.chest.rotation.x = hug ? .30 : .12 + br * .012; b.neck.rotation.set(hug ? -.12 : .10, look * .4, 0); b.head.rotation.set(hug ? -.18 : .08, look * .6, wander(T * .3, 2) * .06);
    const kn = Math.sin(T * .5) * .015; if (p === 2) { v3.set(.10, .07, .80); this.leg('L', v3, .95, .25, 0); v3.set(-.03, .11, .82); this.leg('R', v3, .95, -.2, 0); } else { v3.set(.13 + kn, .10, hug ? .40 : .50); this.leg('L', v3, 0, .15, 0); v3.set(-.13 + kn, .10, hug ? .43 : p === 0 ? .62 : .50); this.leg('R', v3, 0, -.15, 0); }
    if (hug) { this.hand('L', -.02, .40, .40, 1, -.6, 0, 1, 0, .8); this.hand('R', -.03, .37, .41, 1, -.6, 0, 1, 0, .8); this.hands(.5); } else { this.hand('L', .24, .055, -.36, .7, .1, -1, 1, 1.1, -.4); this.hand('R', .24, .055, -.36, .7, .1, -1, 1, 1.1, -.4); this.hands(.05); }
  },
  stand(t) { this.w = 0; this.v0 = 0; this.idle(t); },
  // ready for the ball: knees soft, then up through the legs with both hands
  volley(t, hit) {
    this.plain = 1; this.idle(t); const b = this.b, H = b.hips, k = 1 - hit, up = ss(.55, 1, hit); H.position.y = this.H0 - .02 - .13 * k + up * .03; H.position.x *= .5; H.rotation.x = .24 * k; b.spine.rotation.x = .10 * k - .05 * hit; b.chest?.rotation.set(.10 * k - .10 * hit, 0, 0); b.neck?.rotation.set(-.18 - .12 * hit, 0, 0); b.head.rotation.set(-.14 - .14 * hit, 0, 0);
    for (const [n, m] of [['L', 1], ['R', -1]]) { b['arm' + n].rotation.set(lerp(-.62, -2.35, hit), -m * lerp(.25, .12, hit), -m * lerp(.24, .30, hit), 'YXZ'); b['fore' + n].rotation.set(lerp(-1.25, -.55, hit), -m * .35, 0); b['hand' + n]?.rotation.set(lerp(-.1, .55, hit), 0, 0); } this.hands(.25);
    const w = .16; v3.set(w, this.an + up * .055, this.az + .07); this.leg('L', v3, -up * .45, .2, -up * .45); v3.set(-w, this.an + up * .055, this.az - .09); this.leg('R', v3, -up * .45, -.2, -up * .45);
  },
  // dancing, hip-hop style: the knees give on every beat, the feet step and touch, and chest, shoulders, arms and head follow one after another
  dance(beat, k = 0) {
    if (!this.L) this.setup(); this.reset(); const b = this.b, y = this.sty, h = q => hash(k * 11 + q), e = .8 + .45 * h(1), B = beat + (h(2) - .5) * .09, i = Math.floor(B), u = B - i, bar = Math.floor(B / 8), H = b.hips, nx = ss(7.2, 8, B - bar * 8);
    const pulse = d => { const q = ((B - d) % 1 + 1) % 1; return Math.pow(.5 + .5 * Math.cos(TAU * q), 1.35); }, step = (d, w) => { const z = B - d, n = Math.floor(z), q = clamp((z - n) / w), s = q * q * (3 - 2 * q) + Math.sin(q * Math.PI) * q * .10; return [n, s]; }; // quick moves that arrive with the beat and settle
    const sgn = n => [1, 1, -1, -1][((n % 4) + 4) % 4], foot = Math.floor(h(3) * 3), glide = d => { const [n, q] = step(d, .62); return lerp(sgn(n - 1), sgn(n), q); }, rock = d => { const [n, q] = step(d, .7); return lerp(n % 2 ? 1 : -1, n % 2 ? -1 : 1, q); };
    const dn = pulse(0), w0 = foot === 0 ? glide(-.30) : rock(-.32), w1 = foot === 0 ? glide(-.20) : rock(-.20), w2 = foot === 0 ? glide(-.08) : rock(-.06), side = foot === 0 ? .13 * e : 0, X = w0 * side, sh = foot === 0 ? w0 * .035 : w0 * .06 * e;
    H.position.set(X + sh, this.H0 - .045 - .052 * dn * e, foot === 2 ? .035 * Math.sin(Math.PI * B) : 0); H.rotation.set(.10 + dn * .05, w1 * .16 * e, -w0 * .085 * e); b.spine.rotation.set(.05 + pulse(.08) * .07 * e, -w1 * .10, w1 * .07 * e); b.chest.rotation.set(.03 + (pulse(.16) - .5) * .13 * e, -w2 * .17 * e, w2 * .06 * e); b.clavL.rotation.z = .05 + .10 * pulse(.12) * (w1 > 0 ? 1 : .3); b.clavR.rotation.z = -.05 - .10 * pulse(.12) * (w1 < 0 ? 1 : .3);
    b.neck.rotation.set(.02 + pulse(.10) * .09, w2 * .06, -w1 * .03); b.head.rotation.set(-.10 + pulse(.17) * .17 * e, w2 * .10 + wander(B * .22, k) * .25, w2 * .05);
    // feet
    const F = [['L', 1], ['R', -1]]; for (const [n, m] of F) { let x = m * .135, z = m > 0 ? .02 : -.02, up = 0, p = 0; if (foot === 0) { const [q, a] = step(-.30, .62), prev = sgn(q - 1), cur = sgn(q), at = (sg, first) => sg === m ? m * .15 + sg * side * 1.25 : first ? m * .15 - sg * side * 1.0 : sg * side * 1.25 + m * .085, f0 = (((q - 1) % 2) + 2) % 2 === 0, f1 = ((q % 2) + 2) % 2 === 0; const x0 = at(prev, f0), x1 = at(cur, f1); x = lerp(x0, x1, a); up = Math.abs(x1 - x0) > .02 ? Math.sin(Math.PI * clamp(a)) * .055 : 0; if (cur !== m && !f1) p = -.38 * a; else if (prev !== m && !f0) p = -.38 * (1 - a); }
      else { const lf = Math.max(0, -w0 * m), r = foot === 1 ? lf : lf * .8; up = r * .018; p = -r * .50 * e; x -= m * r * .02; if (foot === 2) z += m * .10; } v3.set(x, this.an + up, 0); if (p) { this.tip(0, p, v1); v3.y = v1.y + up; v3.z = v1.z; } v3.z += this.az + z; this.leg(n, v3, p, m * .24, p * .9); }
    // arms: a new idea every eight beats
    const pose = q => { const a = w2, c = pulse(.05), d = pulse(.20); return q === 0 ? [[.17 - a * .05, 1.10 + c * .05 + a * .05, .26 - a * .09, 1, -.7, -.3], [.17 + a * .05, 1.10 + c * .05 - a * .05, .26 + a * .09, 1, -.7, -.3]] // loose, pumping past each other
        : q === 1 ? [[.27 + a * .13, 1.84 - c * .12 + a * .05, .10, 1, .1, .4], [.27 - a * .13, 1.78 - c * .12 - a * .10, .14, 1, .1, .4]] // both hands up, waving
        : q === 2 ? [[.27 + a * .05, 1.86 - c * .17, .20, 1, -.1, .2], [.25, .98 + d * .03, .12 + a * .05, 1, -.3, -.5]] // one hand bouncing in the air
        : q === 3 ? [[.25 + a * .06, 1.03 + d * .07, .13 + a * .13, .55, -.6, -.7], [.25 - a * .06, 1.03 + d * .07, .13 - a * .13, .55, -.6, -.7]] // low and wide, rolling the shoulders
        : [[.035 + (1 - (i % 2 ? c : 0)) * .10, 1.27 + d * .03, .33, 1, -.8, 0], [.035 + (1 - (i % 2 ? c : 0)) * .10, 1.27 + d * .03, .33, 1, -.8, 0]]; }; // clapping on two and four
    const Pq = n => Math.floor(hash(k * 3 + n * 13) * 5), A = pose(Pq(bar)), C = pose(Pq(bar + 1)); F.forEach(([n, m], j) => { const q = A[j].map((g, o) => lerp(g, C[j][o], nx)); this.hand(n, q[0] + m * (X + sh) * 1, q[1] - .045 - .045 * dn * e, q[2], q[3], q[4], q[5], 1, -.15 + d2(B) * .25, .5); }); this.hands(Pq(bar) === 1 ? .2 : .6);
  }
};
