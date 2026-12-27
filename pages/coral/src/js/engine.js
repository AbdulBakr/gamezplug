// Engine sound. Every cylinder firing is synthesised, rung through exhaust resonances and baked into
// seamless loops at several engine speeds, on and off throttle; playback crossfades between them.
const KINDS = {
  moto: { cyl: 1, idle: 1700, red: 9200, refs: [1800, 3400, 5600, 8200], bank: [1], a: .0032, res: [[95, 3, 1], [190, 3.5, .9], [420, 3, .6], [900, 2.5, .4], [2100, 2, .2]], noise: .2, drive: 2, gears: [.0011, .0018, .0025, .0032, .004], vol: .4 },
  van: { cyl: 4, idle: 780, red: 4500, refs: [850, 1500, 2500, 3900], bank: [1, .86, .95, .9], a: .0042, res: [[62, 3, 1.1], [118, 4, .8], [235, 4, .5], [520, 3, .22], [1150, 2.5, .08]], noise: .1, drive: 1.3, gears: [.0083, .0148, .0218, .031], vol: .5 },
  // a cross-plane V8: the two banks fire unevenly, which is where the deep, loping beat comes from
  v8: { cyl: 8, idle: 850, red: 7000, refs: [900, 1700, 2900, 4500, 6400], bank: [1, .62, 1.06, .94, .58, 1, .6, .9], off: [0, .16, 0, .05, .14, 0, .17, 0], a: .0031, res: [[50, 2.2, .8], [84, 2.4, 1.2], [142, 2.6, 1.3], [285, 2.6, 1.15], [560, 2.6, .85], [1250, 2.2, .5], [2600, 2, .24]], noise: .3, drive: 2.6, gears: [.0024, .0040, .0057, .0075, .0094, .0116], vol: .5 },
  super: { cyl: 10, idle: 1050, red: 8600, refs: [1150, 2300, 3800, 5700, 8000], bank: [1, .82, .96, .78, 1.04, .8, .93, .86, 1, .76], a: .0017, res: [[58, 2.2, .7], [100, 2.4, 1.2], [185, 2.6, 1.2], [410, 2.8, .95], [860, 3, .55], [1720, 2.5, .34], [3300, 2, .15]], noise: .22, drive: 2.1, gears: [.0029, .0047, .0066, .0085, .0104, .0126], vol: .42 }
};
const SR = 32000;
let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647 * 2 - 1;
function loop(K, ref, load) {
  const cyc = Math.max(5, Math.round(ref / 120 * 1.2)), len = Math.round(cyc * SR * 120 / ref), x = new Float32Array(len), a = K.a * (load ? 1 : 1.5), n = Math.floor(a * 7 * SR);
  for (let c = 0; c < cyc; c++) for (let k = 0; k < K.cyl; k++) {
    const t0 = Math.floor((c + (k + (K.off?.[k] || 0) + rn() * .025) / K.cyl) / cyc * len) + len, amp = K.bank[k] * (1 + rn() * (load ? .07 : .2));
    for (let i = 0; i < n; i++) { const t = i / SR, e = Math.exp(-t / a); x[(t0 + i) % len] += amp * (e - Math.exp(-t / (a * .16)) + (load ? K.noise : K.noise * .5) * rn() * e); }
  }
  let m = 0; for (const v of x) m += v; m /= len; const y = new Float32Array(len);
  for (const [f, q, g] of K.res) { // two passes round the loop so the filter tail wraps cleanly
    const w = 2 * Math.PI * f / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0, G = g * (load || f < 500 ? 1 : .4); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let p = 0; p < 2; p++) for (let i = 0; i < len; i++) { const v = x[i] - m, o = b0 * (v - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; if (p) y[i] += o * G * 2.4; }
  }
  let r = 0; for (let i = 0; i < len; i++) { y[i] += (x[i] - m) * .16; r += y[i] * y[i]; } r = Math.sqrt(r / len) || 1;
  for (let i = 0; i < len; i++) y[i] = Math.tanh(y[i] / r * .36 * K.drive) / K.drive;
  return y;
}
const baked = {}; export const bake = k => baked[k] ??= KINDS[k].refs.map(r => [loop(KINDS[k], r, 1), loop(KINDS[k], r, 0)]);

// Engine speed and gears. The car is pushed by what this says, so a gear change is felt as well as heard.
export class Box {
  constructor(kind) { this.K = KINDS[kind]; this.kind = kind; this.rpm = this.K.idle; this.g = 0; this.cut = 0; this.load = 0; this.old = 0; this.pull = 1; this.kick = 0; }
  // v m/s, throttle 0..1, hb: held on the handbrake; returns 'up', 'down' or 'pop' when something should be heard
  step(dt, v, th, hb = false) {
    const K = this.K; v = Math.abs(v); let ev = null; const at = g => v / K.gears[g], wh = at(this.g), rev = hb && v < 3; this.kick = Math.max(0, this.kick - dt);
    this.cut -= dt; if (this.cut < -.25) { if (wh > K.red * (.62 + .36 * th) && this.g < K.gears.length - 1) { this.g++; this.cut = .14; ev = 'up'; } else if (this.g > 0 && wh < K.red * (.3 + .16 * th)) { this.g--; this.cut = .1; this.kick = .2; ev = 'down'; } }
    const slip = rev ? K.idle + th * K.red * .8 : this.g === 0 ? K.idle + th * K.red * .34 * Math.max(0, 1 - v / 9) : K.idle, want = Math.min(K.red, Math.max(slip, at(this.g) * (this.kick > 0 ? 1.13 : 1)));
    const lim = rev && this.rpm > K.red * .78 ? K.red * .05 * Math.sin((this.t = (this.t || 0) + dt) * 70) : 0; // bouncing off the limiter
    this.rpm += (want + lim - this.rpm) * (1 - Math.exp(-dt * (this.cut > 0 ? 20 : rev ? th > .1 ? 5 : 3.2 : 15))); const l = this.cut > 0 && !this.kick ? .06 : Math.max(th, this.kick > 0 ? .5 : 0); this.load += (l - this.load) * (1 - Math.exp(-dt * (l > this.load ? 20 : 11)));
    const n = this.rpm / K.red; this.pull = rev ? .1 : this.cut > 0 && !this.kick ? .3 : .84 + .34 * Math.sin(Math.PI * Math.min(1, Math.max(0, .12 + n * .82)));
    if (this.old > .6 && th < .1 && this.rpm > K.red * .5) ev = 'pop'; this.old = th; return ev;
  }
}
const DEEP = { moto: [0, 70], van: [.24, 66], v8: [.42, 64], super: [.38, 68] }; // how much weight sits under the note, and around which pitch
export class Engine extends Box {
  constructor(ctx, out, kind, deep = true) {
    super(kind); const K = this.K; this.c = ctx;
    this.lp = ctx.createBiquadFilter(); this.lp.frequency.value = 900; this.lp.Q.value = .4; this.v = ctx.createGain(); this.v.gain.value = 0; this.lp.connect(this.v).connect(out);
    this.L = bake(kind).map(p => p.map(d => { const b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.lp); s.start(); return { s, g }; }));
    // the weight in your chest: whichever multiples of the crank speed fall in the bass, always in tune with the engine, driven a little so small speakers carry it too
    if (deep && DEEP[kind][0]) { const sh = ctx.createWaveShaper(), sum = ctx.createGain(), lp = ctx.createBiquadFilter(); sh.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.tanh(x * 2.4 + .25) - Math.tanh(.25); }); sum.gain.value = .55; lp.frequency.value = 340; lp.Q.value = .5; this.dg = ctx.createGain(); this.dg.gain.value = 0; sum.connect(sh).connect(lp).connect(this.dg).connect(out);
      this.D = [.5, 1, 2, 4].map(o => { const s = ctx.createOscillator(), g = ctx.createGain(); s.type = 'sine'; g.gain.value = 0; s.connect(g).connect(sum); s.start(); return { o, s, g }; }); }
  }
  set(vol, when = this.c.currentTime, tc = .025) {
    const K = this.K, r = this.rpm * (1 + Math.sin(when * 31) * .003), R = K.refs, l = this.load; let i = 0; while (i < R.length - 2 && r > R[i + 1]) i++;
    const f = Math.min(1, Math.max(0, Math.log(r / R[i]) / Math.log(R[i + 1] / R[i])));
    this.L.forEach((p, j) => { const w = j === i ? Math.cos(f * 1.5708) : j === i + 1 ? Math.sin(f * 1.5708) : 0; p.forEach((q, k) => { q.g.gain.setTargetAtTime(w * Math.sqrt(k ? 1 - l : l), when, tc); if (w) q.s.playbackRate.setTargetAtTime(Math.max(.3, r / R[j]), when, tc); }); });
    const n = r / K.red; this.lp.frequency.setTargetAtTime(380 + n * 2200 + l * (1300 + n * 5000), when, tc); this.v.gain.setTargetAtTime(vol * K.vol * (.55 + .4 * n + .62 * l), when, tc);
    if (this.D) { const [a, c0] = DEEP[this.kind], c = c0 * (1 + .55 * n); for (const q of this.D) { const f = r / 60 * q.o, d = Math.log2(f / c); q.s.frequency.setTargetAtTime(f, when, tc); q.g.gain.setTargetAtTime(Math.exp(-d * d * 2.2), when, tc); } this.dg.gain.setTargetAtTime(vol * a * (.13 + .34 * l + .08 * n), when, tc); }
  }
}
