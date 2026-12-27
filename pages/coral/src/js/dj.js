// Coral Beach Radio. The original streams eleven songs (56 MB); in the card there is no network, so this station plays
// its own: three beats made note by note as they are heard, with the same beat clock for the club.
const hz = n => 440 * 2 ** ((n - 69) / 12);
// one bar is sixteen steps. kick, snare, hat: the steps they fall on. bass: [step, note, steps]. keys: a chord a bar. lead: [bar, step, note, steps]
export const SONGS = [
  { name: 'Palm Shade', by: 'Coral Beach Radio', bpm: 90, swing: .14, kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14, 15], root: [45, 41, 48, 43], bass: [[0, 0, 5], [7, 0, 2], [10, 7, 3], [14, 10, 2]], keys: [[57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 64, 71], [55, 59, 62, 65]], stab: [0, 6], lead: [[0, 4, 76, 3], [0, 8, 74, 2], [0, 11, 72, 4], [2, 4, 79, 3], [2, 8, 76, 2], [2, 11, 74, 5]] },
  { name: 'Ocean Drive', by: 'Coral Beach Radio', bpm: 118, swing: 0, kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], root: [41, 43, 45, 45], bass: [[0, 0, 2], [3, 0, 2], [6, 12, 2], [10, 0, 2], [13, 7, 2]], keys: [[53, 57, 60, 64], [55, 59, 62, 67], [57, 60, 64, 69], [57, 60, 64, 67]], stab: [0, 3, 6, 11], lead: [[1, 0, 74, 2], [1, 3, 76, 2], [1, 6, 79, 6], [3, 0, 76, 2], [3, 3, 74, 2], [3, 6, 72, 6]] },
  { name: 'Night Shift', by: 'Coral Beach Radio', bpm: 84, swing: .1, kick: [0, 3, 10], snare: [4, 12], hat: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], root: [38, 38, 46, 45], bass: [[0, 0, 3], [3, 0, 4], [10, 0, 2], [13, 3, 3]], keys: [[53, 57, 60, 64], [53, 57, 60, 65], [53, 58, 62, 65], [52, 55, 61, 64]], stab: [0], lead: [[0, 6, 69, 2], [0, 8, 72, 6], [1, 6, 69, 2], [1, 8, 67, 6], [3, 6, 69, 2], [3, 8, 73, 6]] },
];
const BARS = 48; // a song's length: the lead comes in after 8 bars, the drums rest every 16th

export class Radio {
  constructor() { this.beat = 0; this.cur = null; }
  start(A, out) {
    this.A = A; this.out = out; const n = A.sampleRate, b = this.noise = A.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  get song() { return this.cur && SONGS[this.cur.i]; }
  play(i) {
    const A = this.A, g = A.createGain(), n = A.currentTime; if (this.cur) { const o = this.cur.g; o.gain.setTargetAtTime(0, n, .3); setTimeout(() => o.disconnect(), 2500); }
    g.gain.value = .5; g.connect(this.out); this.cur = { i, g, t0: n + .1, step: 0, from: Math.ceil(this.beat / 4) * 4 }; return true;
  }
  skip() { return this.play(((this.cur ? this.cur.i : -1) + 1) % SONGS.length); }
  tick() { // writes the notes a little ahead of time, and starts the next song after the last bar
    const A = this.A; if (!this.cur) this.play(0); const c = this.cur, s = this.song, len = 15 / s.bpm, now = A.currentTime;
    if (now - c.t0 > c.step * len + 1) c.step = Math.ceil((now - c.t0) / len); // the page was away
    while (c.t0 + c.step * len < now + .25) { this.step(s, c.step, c.t0 + (c.step + (c.step % 2 ? s.swing * 2 : 0)) * len, len); c.step++; }
    this.beat = c.from + Math.max(0, now - c.t0) * s.bpm / 60; if (c.step >= BARS * 16) this.play((c.i + 1) % SONGS.length);
  }
  step(s, n, t, len) {
    const q = n % 16, bar = Math.floor(n / 16), b = bar % 4, rest = bar % 16 === 15;
    if (s.kick.includes(q) && !rest) this.drum(t);
    if (s.snare.includes(q)) this.hiss(t, .16, 1700, .34);
    if (s.hat.includes(q) && bar > 1) this.hiss(t, q % 4 === 2 ? .07 : .03, 7500, .12);
    if (bar > 1) for (const [at, up, l] of s.bass) if (at === q) this.note(t, hz(s.root[b] + up - 12), l * len, .42, 'triangle', 420);
    if (s.stab.includes(q)) for (const k of s.keys[b]) this.note(t, hz(k), (s.stab.length > 1 ? 2.4 : 12) * len, .055, 'sawtooth', 1300);
    if (bar % 16 > 7) for (const [w, at, k, l] of s.lead) if (w === b && at === q) this.note(t, hz(k), l * len, .10, 'square', 1900);
  }
  env(t, l, v) { const g = this.A.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.setTargetAtTime(0, t + l * .6, l * .25 + .01); g.connect(this.cur.g); return g; }
  note(t, f, l, v, type, cut) { const A = this.A, o = A.createOscillator(), w = A.createBiquadFilter(); o.type = type; o.frequency.value = f; o.detune.value = (f * 7 % 9) - 4; w.frequency.value = cut; o.connect(w).connect(this.env(t, l, v)); o.start(t); o.stop(t + l * 2 + .1); }
  drum(t) { const o = this.A.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + .11); o.connect(this.env(t, .26, .95)); o.start(t); o.stop(t + .6); }
  hiss(t, l, f, v) { const A = this.A, s = A.createBufferSource(), w = A.createBiquadFilter(); s.buffer = this.noise; w.type = f > 5000 ? 'highpass' : 'bandpass'; w.frequency.value = f; w.Q.value = .7; s.connect(w).connect(this.env(t, l, v)); s.start(t, t * 7 % .5); s.stop(t + l * 3 + .05); }
}
