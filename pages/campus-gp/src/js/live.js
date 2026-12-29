// A race with other people: the line to the room, the room's clock, and where the other cars are between messages.
// Everything that comes over the line was sent by a stranger's page, so every number is checked before it moves a car.
import { clamp, damp } from "./util.js";

export const VERSION = 1, LATE = 1.6; // seconds without a word before a car counts as out of touch
const num = (v, lo, hi, or = 0) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : or), text = (v) => (typeof v === "string" ? v.slice(0, 14) : "");
const wall = () => performance.now();

/** The line: joins a room, comes back when the signal drops, and tells `on`: room(state), car(message), end(why). */
export class Line {
  constructor(rooms, on) { Object.assign(this, { rooms, on, id: -1, key: "", code: "", room: null, off: 0, best: 1e9, state: "idle", tries: 0, sent: 0 }); }
  /** code: a room's, or "" for a new one. me: { name, look }. */
  join(code, me) { this.code = code; this.me = me; this.state = "joining"; this.tries = 0; this.dial(); }
  dial() {
    const nth = (this.nth = (this.nth || 0) + 1), mine = () => nth === this.nth && this.state !== "left"; this.quiet(); this.late = setTimeout(() => mine() && this.gone(), 9000);
    try {
      this.sock = this.rooms.open(this.code, {
        open: () => { if (mine()) this.send({ t: "hi", v: VERSION, ...this.me, ...(this.key ? { key: this.key } : {}) }); },
        message: (m) => { if (!mine()) return; if (m.t === "no") { this.nth++; this.quiet(); this.sock.close(); this.lost(text(m.why) || "end"); return; } this.heard = true; this.take(m); },
        close: () => { if (mine()) this.gone(); },
      });
    } catch { this.quiet(); this.lost("away"); }
  }
  quiet() { clearTimeout(this.late); clearInterval(this.beat); }
  /** Lets go of a line that is dead. A browser can take many seconds to say so itself. */
  gone() { this.nth++; this.quiet(); this.sock?.close(); this.lost(""); }
  /** Asks every few seconds whether the room is still there: two questions without a word back, and the line is dead. */
  watch() { clearInterval(this.beat); this.heard = true; let missed = 0; this.beat = setInterval(() => { missed = this.heard ? 0 : missed + 1; if (missed > 1) return this.gone(); this.heard = false; this.send({ t: "b" }); }, 2500); }
  lost(why) { const inside = Boolean(this.key); if ((inside && !why && this.tries < 6) || why === "twice") { if (why === "twice") return this.end("twice"); this.state = "lost"; this.on.lost?.(); this.again = setTimeout(() => this.dial(), Math.min(4000, 500 * 1.6 ** this.tries++)); } else this.end(why || (inside ? "lost" : "away")); }
  end(why) { if (this.state === "left") return; this.state = "left"; this.quiet(); clearTimeout(this.again); this.on.end(why); }
  leave() { if (this.state === "left") return; this.send({ t: "bye" }); this.state = "left"; this.quiet(); clearTimeout(this.again); const s = this.sock; setTimeout(() => s?.close(), 300); }
  send(m) { this.sock?.send(m); }
  /** The room's time, in milliseconds. */
  now() { return wall() + this.off; }
  /** Asks the room for its time a few times; the quickest answer is the most exact. */
  sync() { this.best = 1e9; for (let i = 0; i < 6; i++) setTimeout(() => this.state === "in" && this.send({ t: "ping", c: wall() }), i * 260); }
  take(m) {
    if (m.t === "pong") { const trip = wall() - num(m.c, 0, 1e15); if (trip >= 0 && trip < this.best) { this.best = trip; this.off = num(m.now, 0, 1e15) + trip / 2 - wall(); } return; }
    if (m.t === "you") { this.quiet(); this.watch(); this.id = num(m.i, 0, 99); this.key = typeof m.key === "string" ? m.key : ""; if (this.best > 1e8) this.off = num(m.now, 0, 1e15) - wall(); this.state = "in"; this.tries = 0; this.sync(); return; }
    if (m.t === "room") { const r = readRoom(m); this.code = r.code; const was = this.room; this.room = r; this.on.room(r, was); return; }
    if (m.t === "p" && this.room) this.on.car(m);
  }
  get host() { return this.room?.host === this.id; }
}

function readRoom(m) {
  const list = (v) => (Array.isArray(v) ? v.slice(0, 40) : []), look = (v) => list(v).slice(0, 4).map((x) => Math.round(num(x, 0, 9999))), bots = {}; for (let n = 0; n < 6; n++) if (typeof m.bots?.[n] === "number") bots[n] = num(m.bots[n], 0, 3600);
  const time = (v) => (typeof v === "number" ? num(v, 0, 3600) : undefined);
  return { code: text(m.code), phase: m.phase === "race" ? "race" : "lobby", host: num(m.host, -1, 99, -1), at: num(m.at, 0, 1e15), seed: num(m.seed, 0, 1e6), grid: list(m.grid).slice(0, 6).map((i) => num(i, 0, 99)), bots, set: { time: Math.round(num(m.set?.time, 0, 3)), laps: Math.round(num(m.set?.laps, 1, 3, 2)), bots: num(m.set?.bots, 0, 1, 1) > 0.5 },
    seats: list(m.seats).slice(0, 6).map((c) => ({ i: num(c?.i, 0, 99), name: text(c?.name), look: look(c?.look), on: c?.on === true })), rows: list(m.rows).slice(0, 6).map((r) => ({ i: num(r?.i, 0, 99), name: text(r?.name), look: look(r?.look), time: time(r?.time), best: time(r?.best), out: r?.out === true })) };
}

/** What a page says about a car, and says again ten times a second: when, where, how fast, which way, and its pedals. */
export const packCar = (t, p) => [+t.toFixed(3), +p.s.toFixed(2), +p.x.toFixed(2), +p.v.toFixed(2), +p.va.toFixed(3), +p.steer.toFixed(2), +p.brk.toFixed(2), +p.on.toFixed(2)];

/** Somebody else's car. It runs on from its last word to where it must be now, so a race side by side looks the same on both screens. */
export class Remote {
  constructor(c, s, x) { Object.assign(this, { c, s, x, v: 0, va: 0, steer: 0, brk: 0, on: 0, pitch: 0, roll: 0, acc: 0, age: 0, q: null, time: undefined, out: false }); }
  hear(d, far) {
    if (!Array.isArray(d) || d.length < 8 || !d.every(Number.isFinite)) return; const t = d[0]; if (this.q && t <= this.q.t) return; const v = num(d[3], 0, 110), old = this.q; this.acc = old && t - old.t < 0.5 ? clamp((v - old.v) / Math.max(0.03, t - old.t), -32, 16) : 0;
    this.q = { t, s: num(d[1], -120, far), x: num(d[2], -7.4, 7.4), v, va: num(d[4], -1.2, 1.2) }; this.want = { steer: num(d[5], -1, 1), brk: num(d[6], 0, 1), on: num(d[7], 0, 1) };
  }
  step(dt, clock) {
    const c = this.c, L = c.length;
    if (this.time !== undefined) { this.v = damp(this.v, Math.min(34, c.sample(c.speed, this.s) * 0.6), 1, dt); this.s += this.v * dt; this.x = damp(this.x, c.sample(c.line, this.s), 0.8, dt); this.va = damp(this.va, 0, 3, dt); this.brk = this.on = 0; this.age = 0; return; } // over the line: it cruises round
    const q = this.q; if (!q) { this.age = Math.max(0, clock); return; } this.age = clock - q.t; const k = clamp(this.age, 0, 0.7), v = Math.max(0, q.v + this.acc * Math.min(k, 0.25)), run = q.s + ((q.v + v) / 2) * k * Math.cos(q.va) / Math.max(0.5, 1 - c.curve(q.s) * q.x), side = clamp(q.x + q.v * Math.sin(q.va) * Math.min(k, 0.3), -7.4, 7.4), off = run - this.s;
    if (Math.abs(off) > 14) { this.s = run; this.x = side; } else { this.s += (this.age < 0.7 ? v * dt : 0); this.s = damp(this.s, run, 9, dt); this.x = damp(this.x, side, 11, dt); }
    const w = this.want, a = this.acc; this.v = this.age > 1.2 ? damp(this.v, 0, 2, dt) : damp(this.v, v, 12, dt); this.va = damp(this.va, q.va, 10, dt); for (const n of ["steer", "brk", "on"]) this[n] = damp(this[n], w[n], 12, dt); this.roll = damp(this.roll, clamp(c.curve(this.s % L) * this.v * this.v * 0.0011, -0.04, 0.04), 6, dt); this.pitch = damp(this.pitch, clamp(-a * 0.0011, -0.02, 0.03), 6, dt);
  }
}
/** The paint of everybody in a room: their own choice while it is free, else the first that is. The same on every screen. */
export function paints(rows, many, mine = 4) { const used = new Set(), out = new Map(), sorted = [...rows].sort((a, b) => a.i - b.i); for (const r of sorted) { const w = r.look[1]; if (w >= 0 && w < mine && !used.has(w)) { used.add(w); out.set(r.i, w); } } for (const r of sorted) if (!out.has(r.i)) { let k = 0; while (used.has(k) && k < many - 1) k++; used.add(k); out.set(r.i, k); } return out; }
