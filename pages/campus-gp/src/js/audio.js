// All sound is synthesised: motor, wind, music and effects. Nothing starts before the player's first tap or key.
import { clamp } from "./util.js";
export class Sound {
  on = true; music = true;
  start() {
    if (this.ac) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    let ac; try { ac = this.ac = new AC(); } catch { return; }
    this.wake();
    this.out = ac.createDynamicsCompressor(); this.master = ac.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.out.connect(this.master).connect(ac.destination);
    const len = ac.sampleRate * 2, b = this.noise = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; l = l * 0.86 + w * 0.14; d[i] = l * 2.2 + w * 0.14; }
    const g = (v, to = this.out) => { const x = ac.createGain(); x.gain.value = v; x.connect(to); return x; };
    this.engine = g(0); const lp = this.engLP = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 500; lp.Q.value = 3; lp.connect(this.engine);
    // An electric drive: a whine that climbs with the wheels, the inverter's buzz over it, and tyres that squeal.
    this.osc = [["sawtooth", 1, 0.2], ["triangle", 2.01, 0.34], ["sine", 5.98, 0.2], ["square", 0.5, 0.1]].map(([type, r, v]) => { const o = ac.createOscillator(); o.type = type; o.connect(g(v, lp)); o.start(); return { o, r }; });
    const loop = (type, f, q, to) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl).connect(to); s.start(0, Math.random()); return fl; };
    this.roar = g(0); this.roarF = loop("lowpass", 300, 0.7, this.roar); this.wind = g(0); this.windF = loop("bandpass", 900, 0.6, this.wind);
    this.pan = ac.createStereoPanner?.(); this.wall = g(0, this.pan ?? this.out); this.pan?.connect(this.out); this.wallF = loop("bandpass", 1700, 0.9, this.wall);
    this.mus = g(this.music ? 0.2 : 0); this.step = 0; this.nextNote = ac.currentTime + 0.1; this.live = false;
  }
  /** speed 0 to 1.3, load -1 (regen) to 1, boost 0 to 1, slide 0 to 1, near: a rival's closeness 0 to 1, side -1 to 1. */
  update({ wet = 0, speed, load, boost, slide, near, side, live }) {
    const ac = this.ac; if (!ac) return; const t = ac.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k), a = live ? 1 : 0.3, f = 70 + speed * 520 + boost * 60;
    for (const { o, r } of this.osc) set(o.frequency, f * r, 0.05);
    set(this.engLP.frequency, 700 + speed * 2600 + Math.max(0, load) * 900 + boost * 1500); set(this.engine.gain, (0.035 + 0.075 * Math.abs(load) + 0.05 * boost) * a * Math.min(1, 0.25 + speed * 3)); set(this.roar.gain, (0.05 + speed * 0.2 + boost * 0.12) * a); set(this.roarF.frequency, 160 + speed * 420);
    set(this.wind.gain, (0.2 * speed * speed + wet * 0.09) * a); set(this.windF.frequency, 500 + speed * 1100); set(this.wall.gain, (slide * 0.55 + near * near * 0.3) * a, 0.04); set(this.wallF.frequency, slide > 0.1 ? 1500 + speed * 500 : 800); if (this.pan) set(this.pan.pan, clamp(side, -1, 1) * 0.7);
    this.live = live; this.tune(boost);
  }
  /** A driving loop of bass, arpeggio and drums that opens up as the race goes on. */
  tune(boost) {
    const ac = this.ac; if (ac.currentTime - this.nextNote > 0.5) this.nextNote = ac.currentTime + 0.05;
    while (this.nextNote < ac.currentTime + 0.12) {
      const i = this.step++, bar = (i >> 4) & 7, root = [0, 0, 3, 3, -4, -4, -2, 5][bar], k = i & 15, t = this.nextNote, hz = (n) => 55 * Math.pow(2, n / 12); this.nextNote += 60 / 126 / 4;
      if (!this.music || !this.live) continue;
      if (k % 4 === 0) this.tone(130, 38, 0.13, 0.9, "sine", t, this.mus); if (k % 4 === 2) this.hiss(7500, 0.04, 0.35, t, this.mus); if (k === 4 || k === 12) this.hiss(1900, 0.13, 0.6, t, this.mus);
      if (k % 2 === 0 || k === 7) this.tone(hz(root), hz(root), 0.12, 0.42, "sawtooth", t, this.mus, 420);
      const arp = [0, 12, 7, 15, 10, 19, 12, 22][(i * 5) & 7]; if (k % 2 || boost > 0.3) this.tone(hz(root + 24 + arp), hz(root + 24 + arp), 0.1, 0.16, "square", t, this.mus, 2600);
    }
  }
  tone(f0, f1, dur, vol, type = "sine", at = 0, to = this.out, lp = 0) {
    const ac = this.ac; if (!ac) return; const t = at || ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (lp) { const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; o.connect(f).connect(g); } else o.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(f, dur, vol, at = 0, to = this.out, f1 = f) { const ac = this.ac; if (!ac) return; const t = at || ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; b.type = "bandpass"; b.Q.value = 0.8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(b).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  play(name, n = 0) {
    if (!this.ac) return; const p = Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19][Math.min(8, n)] / 12), at = this.ac.currentTime;
    if (name === "gate") { this.tone(520 * p, 520 * p, 0.16, 0.22, "triangle"); this.tone(780 * p, 780 * p, 0.32, 0.18, "sine", at + 0.06); }
    else if (name === "risk") for (let i = 0; i < 4; i++) this.tone(660 * Math.pow(1.26, i), 660 * Math.pow(1.26, i), 0.22, 0.16, "triangle", at + i * 0.05);
    else if (name === "miss") this.tone(210, 130, 0.22, 0.16, "square", 0, this.out, 700);
    else if (name === "boost") { this.hiss(300, 0.8, 0.9, 0, this.out, 3200); this.tone(70, 190, 0.5, 0.35, "sawtooth", 0, this.out, 900); }
    else if (name === "radio") { this.hiss(2600, 0.07, 0.35); this.tone(1250, 1250, 0.05, 0.06, "square", at + 0.05, this.out, 2200); }
    else if (name === "near") this.hiss(3400, 0.5, 1.1, 0, this.out, 240);
    else if (name === "hit") { this.hiss(500, 0.35, 1.6, 0, this.out, 120); this.tone(120, 34, 0.35, 0.7, "square", 0, this.out, 600); }
    else if (name === "boom") { this.hiss(900, 1.4, 2.2, 0, this.out, 60); this.tone(90, 24, 1.1, 1, "sawtooth", 0, this.out, 400); }
    else if (name === "count") this.tone(440, 440, 0.18, 0.3, "square", 0, this.out, 1800); else if (name === "go") this.tone(880, 880, 0.5, 0.32, "square", 0, this.out, 2600);
    else if (name === "win") [0, 4, 7, 12].forEach((k, i) => this.tone(440 * Math.pow(2, k / 12), 440 * Math.pow(2, k / 12), 0.4, 0.2, "triangle", at + i * 0.11)); else if (name === "tap") this.tone(620, 760, 0.06, 0.1, "triangle");
    else if (name === "warn") { this.tone(920, 920, 0.09, 0.16, "square", 0, this.out, 2400); this.tone(920, 920, 0.09, 0.16, "square", at + 0.14, this.out, 2400); }
  }
  setOn(v) { this.on = v; if (this.ac) this.master.gain.setTargetAtTime(v ? 0.8 : 0, this.ac.currentTime, 0.03); }
  setMusic(v) { this.music = v; if (this.ac) this.mus.gain.setTargetAtTime(v ? 0.2 : 0, this.ac.currentTime, 0.05); }
  wake() { this.ac.resume()?.catch(() => {}); } // refused until a tap, or because the game was left meanwhile
  hush(v) { if (this.ac) v ? this.ac.suspend()?.catch(() => {}) : this.wake(); }
}
