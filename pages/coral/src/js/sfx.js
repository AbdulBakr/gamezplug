// Crashes, tyres, sand and wind. Everything is worked out once as plain samples, then played back with small variations.
const SR = 32000;
let sd = 91; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, bi = () => rn() * 2 - 1, rr = (a, b) => a + rn() * (b - a);

// a struck object: many inharmonic modes that ring and die, plus the noise of the blow itself
function modal(len, modes, blows, noise = .4, nl = 2600) {
  const n = Math.floor(len * SR), y = new Float32Array(n);
  for (const [at, amp] of blows) {
    const s = Math.floor(at * SR);
    for (const [f, dec, g] of modes) { const w = 2 * Math.PI * f * rr(.97, 1.03) / SR, p = rr(0, 6), k = Math.exp(-1 / (dec * rr(.7, 1.3) * SR)); let e = amp * g * rr(.5, 1.2); for (let i = s, j = 0; i < n && e > 1e-4; i++, j++) { y[i] += Math.sin(w * j + p) * e * Math.min(1, j / 14); e *= k; } }
    let lp = 0, e = amp * noise; const a = 1 - Math.exp(-2 * Math.PI * nl / SR), k = Math.exp(-1 / (.022 * SR)); for (let i = s; i < n && e > 1e-4; i++) { lp += (bi() - lp) * a; y[i] += lp * e * 2; e *= k; }
  }
  return y;
}
const add = (y, x, g = 1, at = 0) => { const o = Math.floor(at * SR); for (let i = 0; i < x.length && i + o < y.length; i++) y[i + o] += x[i] * g; return y; };
const norm = (y, drive = 1) => { let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] / m * drive) / Math.tanh(drive) * Math.min(1, (y.length - i) / 600); return y; };
const boom = (len, f0, f1, dec) => { const n = Math.floor(len * SR), y = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * 22)) / SR; y[i] = Math.sin(p) * Math.exp(-t / dec) * Math.min(1, i / 40); } return y; };
const crunch = (len, grains, lo, hi) => { // sheet metal folding: a hail of tiny snaps that thins out
  const n = Math.floor(len * SR), y = new Float32Array(n);
  for (let g = 0; g < grains; g++) { const t = len * .8 * rn() ** 2.4, s = Math.floor(t * SR), f = lo * (hi / lo) ** rn(), a = rr(.2, 1) * Math.exp(-t * 5), q = rr(.002, .012) * SR, w = 2 * Math.PI * f / SR; for (let i = 0; i < q * 5 && s + i < n; i++) y[s + i] += (Math.sin(w * i) * .6 + bi() * .5) * a * Math.exp(-i / q); }
  return y;
};
const tinkle = (len, count, from = .02) => { const y = new Float32Array(Math.floor(len * SR)); for (let g = 0; g < count; g++) { const t = from + (len - from) * .85 * rn() ** 1.7, f = rr(2600, 9000), a = rr(.1, 1) * Math.exp(-t * 2.2), s = Math.floor(t * SR), d = rr(.008, .05) * SR; for (let i = 0; i < d * 5 && s + i < y.length; i++) y[s + i] += a * Math.exp(-i / d) * (Math.sin(2 * Math.PI * f * i / SR) + .5 * Math.sin(2 * Math.PI * f * 1.51 * i / SR)); } return y; };

const MAKE = {
  crash: () => { const y = new Float32Array(1.5 * SR | 0); add(y, boom(.6, 150, 44, .13), 1.5); add(y, crunch(.7, 230, 160, 3200), .5); add(y, modal(1, [[118, .1, 1], [203, .13, .8], [331, .1, .6], [547, .09, .5], [869, .07, .35], [1430, .05, .2]], [[0, 1], [rr(.04, .08), .6], [rr(.12, .2), .35]], 1, 3400), .5); add(y, tinkle(1.4, 46, .05), .1); return norm(y, 2.4); },
  bump: () => { const y = new Float32Array(.6 * SR | 0); add(y, boom(.4, 120, 50, .07), 1.2); add(y, crunch(.35, 40, 140, 1500), .4); add(y, modal(.5, [[142, .07, 1], [263, .06, .7], [480, .05, .4]], [[0, 1]], .8, 1500), .5); return norm(y, 1.8); },
  wood: () => { const m = [[rr(230, 330), .045, 1], [rr(480, 700), .035, .8], [rr(900, 1300), .022, .5], [rr(1700, 2500), .012, .3]]; return norm(modal(.7, m, [[0, 1], [rr(.03, .07), .7], [rr(.1, .16), .5], [rr(.22, .3), .32], [rr(.36, .5), .2]], 1, 3800), 1.6); },
  metal: () => { const f = rr(240, 420); return norm(modal(1.1, [[f, .28, .7], [f * 1.59, .3, .8], [f * 2.41, .24, .7], [f * 3.3, .2, .5], [f * 4.72, .15, .4], [f * 6.9, .1, .3]], [[0, 1], [rr(.14, .2), .45], [rr(.32, .44), .25], [rr(.52, .62), .14]], .8, 4200), 1.4); },
  cloth: () => { const n = .45 * SR | 0, y = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / SR; a += (bi() - a) * .07; b += (a - b) * .12; y[i] = (a - b * .4) * Math.exp(-t * 11) * Math.min(1, t * 60) * (1 + .6 * Math.sin(t * 190 * (1 - t))); } add(y, modal(.4, [[rr(800, 1100), .03, .5], [rr(1900, 2300), .02, .3]], [[.01, .16]], .5), .6); return norm(y, 1.3); },
  glass: () => norm(add(tinkle(1.1, 90, 0), modal(.2, [[2300, .02, 1], [3700, .015, .8]], [[0, 1]], 1, 7000), .7), 1.5),
  stone: () => { const y = new Float32Array(.9 * SR | 0); add(y, boom(.4, 90, 42, .09), 1.1); add(y, crunch(.8, 120, 90, 900), .6); return norm(y, 2); },
  clay: () => { const f = rr(700, 1000); return norm(modal(.7, [[f, .03, 1], [f * 1.7, .022, .8], [f * 2.6, .016, .6]], [[0, 1], [.03, .7], [.06, .8], [.1, .5], [.17, .4], [.25, .25]], 1, 5200), 1.6); }
};
const OF = { lounger: 'wood', umbrella: 'cloth', cafeumb: 'cloth', table: 'wood', chair: 'wood', bin: 'metal', cooler: 'bump', planter: 'clay', pot: 'clay', meter: 'metal', news: 'metal', aframe: 'wood', bench: 'wood', cone: 'cloth', picnic: 'wood', bbq: 'metal', wall: 'stone', board: 'wood', flag: 'cloth', notice: 'wood', bike: 'metal', crate: 'wood', rail: 'metal', post: 'metal', stall: 'wood' };

// tyre squeal: rubber sticking and letting go several hundred times a second, never quite evenly
function squeal(f0) {
  const n = 2.4 * SR | 0, y = new Float32Array(n), cyc = Math.round(f0 * n / SR); let j = 0, a = 0, jp = 0;
  const wob = i => { const u = i / n * 2 * Math.PI; return .55 * Math.sin(u * 7) + .4 * Math.sin(u * 17 + 1) + .3 * Math.sin(u * 41 + 2); };
  for (let i = 0; i < n; i++) { j += (bi() - j) * .02; jp += j * .16; jp *= .9992; const p = 2 * Math.PI * cyc * i / n + wob(i) * 2.6 + jp, r = Math.max(.1, .8 + .4 * Math.sin(2 * Math.PI * 53 * i / n) + .3 * Math.sin(2 * Math.PI * 131 * i / n + 2) + j * 5); a += (bi() - a) * .3; y[i] = (Math.sin(p) + .5 * Math.sin(2 * p + .4) + .24 * Math.sin(3 * p + 1) + .1 * Math.sin(4 * p)) * r + a * 1.9; }
  const b = 900; for (let i = 0; i < b; i++) { const k = i / b; y[i] = y[i] * k + y[n - b + i] * (1 - k); } return norm(y.slice(0, n - b), 1.3);
}
// loose ground under the tyres: hiss with grains in it
function gravel() { const n = 2 * SR | 0, y = new Float32Array(n); let a = 0, b = 0, e = 0; for (let i = 0; i < n; i++) { const w = bi(); a += (w - a) * .5; b += (w - b) * .03; if (rn() < .012) e = rr(.3, 1.2); e *= .985; y[i] = (a - b) * (.35 + e) + b * 2.2; } return norm(y, 1.2); }
function rumble() { const n = 2.5 * SR | 0, y = new Float32Array(n); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = bi(); a += (w - a) * .035; b += (a - b) * .035; c += (w - c) * .22; y[i] = b * 9 + c * .16; } return norm(y, 1); }

export class Sfx {
  constructor(ctx, out) {
    this.c = ctx; this.out = out; this.B = {}; this.last = {}; const buf = d => { const b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); return b; };
    for (const k in MAKE) this.B[k] = Array.from({ length: k === 'crash' ? 4 : 3 }, () => buf(MAKE[k]()));
    const loop = (d, f, type = 'lowpass') => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf(d); s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = .5; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(0, rn()); return { s, b, g: g.gain }; };
    this.sq = [loop(squeal(620), 5200), loop(squeal(845), 5200)]; this.dirt = loop(gravel(), 6000); this.road = loop(rumble(), 500); this.air = loop(rumble(), 900, 'bandpass'); this.scr = loop(crunchLoop(), 4200);
  }
  play(k, v, x = 0, rate = 1, when = 0) { // one blow; several of a kind at once are merged so they never pile up into a roar
    const n = this.c.currentTime + when, l = this.B[k]; if (!l || v < .01 || n - (this.last[k] ?? -9) < .035) return; this.last[k] = n; const s = this.c.createBufferSource(), g = this.c.createGain(), p = this.c.createStereoPanner(); s.buffer = l[Math.random() * l.length | 0]; s.playbackRate.value = rate * (.88 + Math.random() * .26); g.gain.value = v; p.pan.value = Math.max(-.8, Math.min(.8, x)); s.connect(g).connect(p).connect(this.out); s.start(n);
  }
  thing(kind, v, x) { const k = OF[kind] || 'wood', a = Math.min(1, v / 16); this.play(k, .16 + .5 * a, x); if (a > .3 && k !== 'cloth') this.play('bump', .22 * a, x, 1.2); if (a > .5 && (kind === 'table' || kind === 'cafeumb')) this.play('glass', .2 * a, x, 1, .04); }
  crash(k, x) { this.play(k > .35 ? 'crash' : 'bump', .3 + .75 * k, x, 1.12 - .2 * k); if (k > .5) this.play('glass', .24 * k, x, 1, .06); }
  // slide: how hard the tyres are sliding on tarmac 0..1, loose: on sand or grass, scrape: along a wall
  tyres(v, slide, loose, scrape) {
    const n = this.c.currentTime, S = Math.max(0, Math.min(1, slide)), f = .82 + .3 * S + v * .003; this.sq[0].s.playbackRate.setTargetAtTime(f, n, .08); this.sq[1].s.playbackRate.setTargetAtTime(f * 1.02, n, .11); this.sq[0].g.setTargetAtTime(loose ? 0 : S ** 1.3 * .17, n, .05); this.sq[1].g.setTargetAtTime(loose ? 0 : Math.max(0, S - .3) * .17, n, .07);
    const k = Math.min(1, v / 28); this.dirt.g.setTargetAtTime(loose ? .06 * k + .34 * k * k + .22 * S : 0, n, .08); this.dirt.b.frequency.setTargetAtTime(1200 + 5200 * k, n, .1); this.road.g.setTargetAtTime((loose ? .5 : .34) * k, n, .1); this.road.b.frequency.setTargetAtTime(140 + 620 * k, n, .1); this.air.g.setTargetAtTime(.55 * Math.min(1, v / 55) ** 2, n, .2); this.air.b.frequency.setTargetAtTime(350 + v * 16, n, .2); this.scr.g.setTargetAtTime(scrape * .3, n, .04);
  }
}
function crunchLoop() { const n = 1.6 * SR | 0, y = new Float32Array(n); for (let g = 0; g < 900; g++) { const s = Math.floor(rn() * n), f = rr(500, 3600), d = rr(.001, .006) * SR, a = rr(.2, 1); for (let i = 0; i < d * 5; i++) y[(s + i) % n] += a * Math.exp(-i / d) * (Math.sin(2 * Math.PI * f * i / SR) + bi() * .4); } let m = 0; for (const v of y) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) y[i] = Math.tanh(y[i] / m * 1.5); return y; }
// the street answering back: a short burst of echoes off the hotel fronts
export function street(ctx) { const len = 1.1, n = len * ctx.sampleRate | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; l += (bi() - l) * (.5 * Math.exp(-t * 3) + .05); d[i] = l * Math.exp(-t * 5.2) * (t < .012 ? 0 : 1) * .7; } for (const t of [.019, .031, .047, .068, .09]) d[Math.floor((t + c * .004) * ctx.sampleRate)] += .5 * Math.exp(-t * 9); } return b; }
