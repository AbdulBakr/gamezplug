// How the cars drive, in track coordinates. No drawing here.
import { clamp, damp, lerp, smooth } from "./util.js";
import { ROAD, WALL, GRIP, DOWN, BRAKE } from "./circuit.js";

const ECO = 2.9, HALF = 0.98, EDGE = WALL - HALF - 0.05;
const mod = (a, n) => ((a % n) + n) % n;
/** Signed distance round a closed lap. */
export const gap = (a, b, L) => mod(a - b + L / 2, L) - L / 2;

/** What the garage offers. Every choice gives something and costs something; the middle one is the car as first built. */
export const SETUP = [
  { id: "wings", name: "Wings", options: [{ name: "Low drag", note: "Faster straights, slower corners", df: 0.72, drag: 0.76 }, { name: "Balanced", note: "The car as first built" }, { name: "High grip", note: "Faster corners, slower straights", df: 1.3, drag: 1.24 }] },
  { id: "gears", name: "Gearing", options: [{ name: "Short", note: "Jumps out of corners, runs out of top speed", low: 1.12, pow: 0.925, use: 1.08 }, { name: "Middle", note: "The car as first built" }, { name: "Long", note: "Slow to launch, strong at speed", low: 0.88, pow: 1.075, use: 0.88 }] },
  { id: "pack", name: "Battery", options: [{ name: "Light", note: "Quicker everywhere, empty sooner", mass: 0.965, use: 1.2 }, { name: "Standard", note: "The car as first built" }, { name: "Long range", note: "Heavier, lasts much longer", mass: 1.045, use: 0.82 }] },
  { id: "regen", name: "Regen braking", options: [{ name: "Soft", note: "Turns in well on the brakes, charges less", back: 0.72, bite: 1.16, brake: 1.05 }, { name: "Middle", note: "The car as first built" }, { name: "Strong", note: "Charges more, pushes wide on the brakes", back: 1.34, bite: 0.84, brake: 0.92 }] },
];
export const tune = (choice = {}, wet = 0) => SETUP.reduce((car, g) => { const o = g.options[choice[g.id] ?? 1] ?? g.options[1]; for (const k in car) if (typeof o[k] === "number") car[k] *= o[k]; return car; }, { df: 1, drag: 1, low: 1, pow: 1, mass: 1, use: 1, back: 1, bite: 1, brake: 1, wet: 1 - 0.2 * wet });

export class Driver {
  constructor(c) { this.c = c; this.fit(tune()); this.reset(-10, 2.6); }
  /** Puts a setup on the car: tune(choice, wet). */
  fit(car) { const m = car.wet / car.mass; Object.assign(this, { car, grip: GRIP * m, down: DOWN * car.df * m, stop: BRAKE * car.brake * (0.35 + 0.65 * car.wet) / car.mass }); this.lim = this.c.limits(this.grip, this.down, this.stop); }
  /** psi: where the nose points, va: where the car travels, both against the road. */
  reset(s, x) { Object.assign(this, { s, x, v: 0, psi: 0, va: 0, rate: 0, steer: 0, thr: 0, brk: 0, on: 0, charge: 60, regen: 0, hit: 0, pitch: 0, roll: 0, off: 0, tow: 0, slide: 0, aid: 0, padT: 0, eco: false, used: 0, flat: false, grab: 1, grabT: 0 }); }
  /** inp: x steer, gas, brake 0 to 1, boost. help: steering and braking aids. Returns events. */
  step(dt, inp, help, go = true) {
    const c = this.c, ev = [], sNow = this.s, k = c.curve(sNow), lx = c.sample(c.line, sNow);
    this.hit = Math.max(0, this.hit - dt); this.padT = Math.max(0, this.padT - dt); this.steer = damp(this.steer, inp.x, Math.abs(inp.x) > Math.abs(this.steer) ? 11 : 16, dt);
    if (!go) { this.v = 0; this.thr = damp(this.thr, inp.gas ? 1 : 0, 5, dt); return ev; }
    // help brakes for the corner ahead when the car arrives too fast for it
    let brake = inp.brake; const car = this.car, lim = c.sample(this.lim, sNow + this.v * 0.12); this.aid = help && !inp.brake ? clamp((this.v - lim * 1.04) / 3.5, 0, 1) : 0; brake = Math.max(brake, this.aid);
    const want = inp.boost && !this.eco && this.charge > (this.on > 0.1 ? 0 : 6) && brake < 0.3 ? 1 : 0; if (want && this.on < 0.1) ev.push({ type: "boost" }); this.on = damp(this.on, want, want ? 9 : 6, dt);
    this.thr = damp(this.thr, brake > 0.2 ? 0 : inp.gas * (this.flat ? 0.38 : 1), 9, dt); this.brk = damp(this.brk, brake, 14, dt);
    this.grabT = Math.max(0, this.grabT - dt); const v = this.v, off = Math.abs(this.x) > ROAD + 1.2 ? 1 : 0; this.off = damp(this.off, off, 10, dt);
    const pull = Math.min(13 * car.low, (620 * car.pow) / Math.max(5, v)) / car.mass * (this.grabT > 0 ? this.grab : 1), push = pull * this.thr + this.on * (5.2 + 90 / Math.max(12, v)), drag = 0.0026 * car.drag * v * v * (1 - 0.2 * this.tow) + 0.35 + this.off * v * 0.1;
    let acc = push - drag - this.brk * this.stop * (v > 0.5 ? 1 : 0) - (1 - this.thr) * (1 - this.brk) * 2.2 - c.slope(sNow) * 9.8;
    this.v = Math.max(0, v + acc * dt); this.acc = acc;
    this.regen = this.v > 6 ? (this.brk * (this.v / 50) * 17 + (1 - this.thr) * (1 - this.brk) * (this.eco ? 4.5 : 3)) * car.back : 0;
    // endurance: the battery drives the car, so every metre of full throttle costs; otherwise it only feeds the boost
    const drain = this.eco ? (this.thr * pull * car.mass * v / 620) * ECO * car.use : this.on * 25 * car.use; this.used += (drain - (this.eco ? this.regen * 0.42 : 0)) * dt; this.charge = clamp(this.charge + ((this.eco ? this.regen * 0.42 : this.regen + this.tow * 7 + 1.1) - drain) * dt, 0, 100); if (this.eco) this.flat = this.charge < 0.5 || (this.flat && this.charge < 4);

    // turning: the front asks, the tyres answer up to their grip
    const lat = (this.grip * 1.22 + this.down * 1.25 * v * v) * (1 - this.off * 0.25), cap = lat / Math.max(6, v), most = Math.min(v / 6.2, cap * 1.12), ds = (this.v * Math.cos(this.va)) / Math.max(0.5, 1 - k * this.x);
    const lk = c.sample(c.lineK, sNow + v * 0.2), auto = help ? clamp(lk * v * 0.62 + (Math.abs(inp.x) < 0.1 ? clamp((lx - this.x) * 0.045 - this.va * 0.9, -0.16, 0.16) : 0), -cap * 0.8, cap * 0.8) : 0;
    this.rate = damp(this.rate, clamp(this.steer * most * (help ? 0.72 : 1) + auto, -most, most) * (1 + this.brk * 0.12) * lerp(1, car.bite, this.brk), 15, dt);
    this.psi += (this.rate - k * ds) * dt; const slip = this.psi - this.va; this.va += clamp(slip * 11, -cap, cap) * dt - k * ds * dt + 0; this.psi = damp(this.psi, this.va, Math.abs(inp.x) < 0.1 ? 4.5 : 1.1, dt); this.psi = clamp(this.psi, this.va - 0.5, this.va + 0.5);
    this.slide = damp(this.slide, smooth(0.055, 0.13, Math.abs(slip)) * smooth(8, 20, v), 10, dt); this.v *= 1 - Math.min(0.5, Math.abs(slip) * 0.42) * dt; this.va = clamp(this.va, -1.2, 1.2);
    this.s += ds * dt; this.x += this.v * Math.sin(this.va) * dt;

    if (Math.abs(this.x) > EDGE) { const sd = Math.sign(this.x), into = Math.max(0, Math.sin(this.va) * sd) * this.v; this.x = sd * EDGE; if (into > 1.2 && this.hit <= 0) { ev.push({ type: "hit", side: sd, f: into }); this.hit = 0.35; } else ev.push({ type: "scrape", side: sd }); this.v = Math.max(0, this.v - into * 0.85 - this.v * 0.25 * dt); this.va = -sd * Math.min(0.05, 0.02 + into * 0.004); this.psi = lerp(this.psi, this.va, 0.6); this.rate *= 0.4; }
    for (const p of c.pads) { const d = gap(this.s, p.s, c.length); if (d > 0 && d < p.len && Math.abs(this.x - p.x) < 2.2 && this.padT <= 0) { this.padT = 1.5; const n = this.eco ? 7 : 28; this.charge = Math.min(100, this.charge + n); if (this.eco) this.used -= n; ev.push({ type: "pad", n }); } }
    this.roll = damp(this.roll, clamp(this.rate * v * 0.0011, -0.045, 0.045), 8, dt); this.pitch = damp(this.pitch, clamp(-acc * 0.0011, -0.02, 0.03), 8, dt);
    return ev;
  }
}

/** Drives the menu, the cool-down lap and the tests. */
export function autopilot(d, pace = 1) {
  const c = d.c, look = 8 + d.v * 0.42, x = c.sample(c.line, d.s + look), want = Math.atan2(x - d.x, look), cap = (d.grip * 1.22 + d.down * 1.25 * d.v * d.v) / Math.max(6, d.v), lim = c.sample(d.lim, d.s + d.v * 0.08) * pace;
  return { x: clamp((c.sample(c.lineK, d.s + d.v * 0.2) * d.v + (want - d.va - c.curve(d.s + look * 0.5) * 0) * 2.2) / Math.min(d.v / 6.2 + 0.05, cap * 1.12), -1, 1), gas: d.v > lim ? 0 : 1, brake: clamp((d.v - lim * 1.01) / 2.5, 0, 1), boost: false };
}

/** A rival: keeps to the racing line and its target speeds, moves over to pass, and stays loosely with the player. */
export class Rival {
  constructor(c, i, s, x, who = {}, wet = 0) { this.guard = who.guard ?? 0.5; this.slip = who.slip ?? 0.5; this.grip = Math.sqrt(1 - 0.2 * wet); this.push = 0; this.err = 0; this.cross = 0; this.cover = 0; this.news = ""; this.c = c; this.i = i; this.s = s; this.x = x; this.v = 0; this.lane = 0; this.va = 0; this.steer = 0; this.brk = 0; this.on = 0; this.skill = [0.985, 0.968, 0.952, 0.936, 0.918][i]; this.t = i * 7; this.bump = 0; this.go = 0.12 + i * 0.07; this.pitch = this.roll = 0; }
  step(dt, player, others, hard) {
    const c = this.c, L = c.length; this.t += dt; this.go -= dt; if (this.go > 0) return;
    // nerves: a car on its tail wears a driver down until they brake too late; a knock makes them angry, and quicker
    const back = gap(this.s, player.s, L), hunted = back > 3 && back < 16 && player.v > this.v - 3; this.push = damp(this.push, hunted ? 1 : 0, hunted ? 0.35 : 0.8, dt); this.err = Math.max(0, this.err - dt); this.cross = Math.max(0, this.cross - dt); this.cover = Math.max(0, this.cover - dt);
    if (!this.err && this.t > 8 && this.brk > 0.5 && Math.random() < dt * this.slip * (0.05 + this.push * 0.55)) { this.err = 1.3; this.news = "err"; }
    if (hunted && !this.err && this.cover <= 0 && Math.abs(c.curve(this.s)) < 0.006 && Math.random() < dt * (this.guard + (this.cross ? 0.6 : 0)) * 1.6) { this.cover = 4.5; this.side = clamp(player.x, -3.6, 3.6); this.news = "cover"; }
    const lead = this.s - player.s, rubber = clamp(-lead / 160, -1, 1), pace = (this.skill + (this.cross ? 0.02 : 0)) * (this.err ? 0.84 : 1) * this.grip * hard * (1 + 0.012 * Math.sin(this.t * 0.31 + this.i * 2)) + (rubber > 0 ? rubber * 0.05 : rubber * 0.022);
    let lane = 0, slow = 1e9; for (const o of others) { if (o === this) continue; const d = gap(o.s, this.s, L); if (d > 0 && d < 22) { const dx = o.x - this.x; if (Math.abs(dx) < 2.5) { if (d < 7.5) slow = Math.min(slow, o.v - (7.5 - d) * 0.6); lane = o.x > 0 ? o.x - 3.1 : o.x + 3.1; lane -= c.sample(c.line, this.s + 20); } } else if (d <= 0 && d > -5.5 && Math.abs(o.x - this.x) < 2.6) lane = (this.x > o.x ? 1 : -1) * 1.6 + this.x - c.sample(c.line, this.s + 20); }
    if (!lane && this.err) lane = -Math.sign(c.sample(c.lineK, this.s + 8)) * 3; else if (!lane && this.cover > 2 && Math.abs(c.curve(this.s + 25)) < 0.008) lane = (this.side - c.sample(c.line, this.s + 15)) * 0.8;
    this.lane = damp(this.lane, lane, lane ? 2.2 : 0.7, dt); const lim = Math.min(slow, c.sample(c.speed, this.s + this.v * 0.05) * pace * (1 - Math.min(0.05, Math.abs(this.lane) * 0.012))), pv = this.v;
    this.v = lim > this.v ? Math.min(lim, this.v + (Math.min(12.6, 600 / Math.max(5, this.v)) + (this.s < 420 ? 4.2 : 0.6)) * dt) : Math.max(lim, this.v - BRAKE * 1.1 * dt); const a = (this.v - pv) / Math.max(dt, 1e-4); this.brk = damp(this.brk, a < -4 ? 1 : 0, 12, dt); this.on = damp(this.on, rubber > 0.4 && a > 0 ? 0.8 : 0, 4, dt);
    const k = c.curve(this.s); this.s += (this.v / Math.max(0.5, 1 - k * this.x)) * dt; this.bump = damp(this.bump, 0, 1.6, dt); const tx = clamp(c.sample(c.line, this.s) + this.lane + this.bump, -EDGE + 0.5, EDGE - 0.5), px = this.x; this.x += clamp((tx - this.x) * 5, -5.5, 5.5) * dt * Math.min(1, this.v / 12);
    this.va = damp(this.va, Math.atan2((this.x - px) / Math.max(dt, 1e-4), Math.max(8, this.v)), 8, dt); this.steer = damp(this.steer, clamp(c.sample(c.lineK, this.s + 3) * 26 + this.va * 1.5, -1, 1), 8, dt); this.roll = damp(this.roll, clamp(k * this.v * this.v * 0.0011, -0.04, 0.04), 6, dt); this.pitch = damp(this.pitch, clamp(-a * 0.0011, -0.02, 0.03), 6, dt);
  }
}
