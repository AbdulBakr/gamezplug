// One room: who is in it, what they race, when it starts and who finished. It knows nothing of Cloudflare or of any
// game: the sockets are handed in (worker.js), and what a game sends about its cars is passed on as numbers.
//
// A player sends                                        and gets
//   {t:"hi", v, name, look, key?}   first of all          {t:"you", i, key, now}, then a {t:"room"} on every change
//   {t:"ping", c}                                         {t:"pong", c, now}: how a page learns the room's clock
//   {t:"me", name, look}            a new name or look
//   {t:"set", set}                  the host's choices     (all numbers, by short names)
//   {t:"go"}                        the host starts        {t:"room"} with phase "race" and `at`, when it begins
//   {t:"p", d, b?}                  where my car is        {t:"p", i, d, b?} to everyone else; b: the host's computer cars
//   {t:"end", time, best}           I finished
//   {t:"bot", n, time}              a computer car did
//   {t:"pass"}                      my page sleeps: somebody else drives the computer cars
//   {t:"b"}                         I am still here      {t:"b"}, answered by worker.js without waking the room
//   {t:"bye"}                       I leave
export const VERSION = 1, SEATS = 6;
export const LETTERS = "BCDFGHJKLMNPQRSTVWXZ"; // no vowels, so that no code is a word, and nothing that reads as a digit
export const isCode = (v) => typeof v === "string" && v.length === 5 && [...v].every((c) => LETTERS.includes(c));
export const makeCode = (random = (n) => crypto.getRandomValues(new Uint8Array(n))) => { let t = ""; while (t.length < 5) for (const b of random(8)) if (b < 240 && t.length < 5) t += LETTERS[b % 20]; return t; };

const START = 7000, GRACE = 20_000, EMPTY = 60_000, LATE = 60_000, LONGEST = 15 * 60_000, LIFE = 3 * 3600_000;
const LONG = 1500, QUIET = 3000, PACE = 25, BURST = 60; // a message's length, how long a racing host may be silent, messages a second, and how many at once
const num = (v, lo = -1e6, hi = 1e6) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const nums = (v, most) => Array.isArray(v) && v.length > 0 && v.length <= most && v.every((x) => num(x));
const clean = (v) => (typeof v === "string" ? v.normalize("NFKC").replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 14).trim() : "");
const lookOf = (v) => (Array.isArray(v) && v.length <= 4 && v.every((x) => num(x, 0, 9999)) ? v.map(Math.round) : []);

export class Room {
  /** out: { send(socket, text), close(socket, code, why), key() }. state: what a room asleep left behind. */
  constructor(out, state = null) { this.out = out; this.s = state; this.at = new Map(); this.pace = new WeakMap(); this.dirty = false; }
  /** A new room. */
  open(code, now) { this.s = { code, made: now, phase: "lobby", host: -1, set: {}, at: 0, seed: 0, grid: [], rows: [], bots: {}, first: 0, empty: now, seats: [] }; this.dirty = true; }
  get live() { return Boolean(this.s); }
  /** Puts a socket back in its seat after the room slept. */
  seat(i, socket) { this.at.set(i, socket); }
  of(socket) { for (const [i, s] of this.at) if (s === socket) return i; return -1; }
  car(i) { return this.s.seats.find((c) => c.i === i); }

  say(m, but = -1) { const text = JSON.stringify(m); for (const [i, s] of this.at) if (i !== but) this.out.send(s, text); }
  tell(now) { this.dirty = true; const { code, phase, host, set, at, seed, grid, rows, bots, seats } = this.s; this.say({ t: "room", code, phase, host, set, at, seed, grid, rows, bots, now, seats: seats.map((c) => ({ i: c.i, name: c.name, look: c.look, on: !c.gone })) }); }
  /** The computer cars must not stop because the host's signal did: whoever still races takes them over. */
  wheel(i, now) { const s = this.s, cars = SEATS - s.grid.length; if (this.boss !== s.host || s.host === i) { this.boss = s.host; this.word = now; } if (now < s.at || !s.set.bots || Object.keys(s.bots).length >= cars) { this.word = now; return; } if (now - this.word > QUIET) { s.host = this.boss = i; this.word = now; this.tell(now); } }
  refuse(socket, why) { this.out.send(socket, JSON.stringify({ t: "no", why })); this.out.close(socket, 4000, why); }

  message(socket, text, now) {
    if (!this.s) return this.refuse(socket, "none"); if (typeof text !== "string" || text.length > LONG) return this.refuse(socket, "bad");
    const p = this.pace.get(socket) ?? { n: BURST, at: now }; p.n = Math.min(BURST, p.n + ((now - p.at) / 1000) * PACE) - 1; p.at = now; this.pace.set(socket, p); if (p.n < 0) return this.drop(socket, now, "fast");
    let m; try { m = JSON.parse(text); } catch { return this.refuse(socket, "bad"); } if (!m || typeof m !== "object") return this.refuse(socket, "bad");
    const i = this.of(socket); if (i < 0) return m.t === "hi" ? this.enter(socket, m, now) : this.refuse(socket, "bad"); const s = this.s, me = this.car(i), host = s.host === i, racing = s.phase === "race" && s.grid.includes(i), row = s.rows.find((r) => r.i === i);
    if (m.t === "p") { if (!racing) return; this.wheel(i, now); const d = nums(m.d, 12) ? m.d : null, b = host && Array.isArray(m.b) && m.b.length <= SEATS && m.b.every((x) => nums(x, 12)) ? m.b : null; if (d || b) this.say({ t: "p", i, ...(d ? { d } : {}), ...(b ? { b } : {}) }, i); }
    else if (m.t === "ping") { if (num(m.c, 0, 1e15)) this.out.send(socket, JSON.stringify({ t: "pong", c: m.c, now })); }
    else if (m.t === "me") { me.name = clean(m.name) || me.name; me.look = lookOf(m.look); this.tell(now); }
    else if (m.t === "set") { if (!host || s.phase !== "lobby" || !m.set || typeof m.set !== "object") return; const e = Object.entries(m.set).filter(([k, v]) => /^[a-z]{1,8}$/.test(k) && num(v, 0, 999)).slice(0, 8); s.set = Object.fromEntries(e); this.tell(now); }
    else if (m.t === "go") { if (host && s.phase === "lobby") this.go(now); }
    else if (m.t === "end") { if (racing && row && row.time === undefined && num(m.time, 0, 3600)) { row.time = this.timed(m.time, now); if (num(m.best, 0, 3600)) row.best = m.best; this.over(now); } }
    else if (m.t === "bot") { if (host && s.phase === "race" && num(m.n, 0, SEATS) && Number.isInteger(m.n) && s.bots[m.n] === undefined && num(m.time, 0, 3600)) { s.bots[m.n] = this.timed(m.time, now); this.tell(now); } }
    else if (m.t === "pass") { const next = [...this.at.keys()].filter((k) => k !== i).sort((a, b) => a - b)[0]; if (host && next !== undefined) { s.host = next; this.tell(now); } }
    else if (m.t === "bye") { this.at.delete(i); this.out.close(socket, 1000, "bye"); this.leave(i, now); }
  }
  /** A page says when it crossed the line. It can be a little off the room's own clock, and no more than that. */
  timed(t, now) { const real = (now - this.s.at) / 1000; return Math.round(Math.max(real - 4, Math.min(real + 0.5, t)) * 1000) / 1000; }

  enter(socket, m, now) {
    if (m.v !== VERSION) return this.refuse(socket, "old"); const s = this.s; let c = typeof m.key === "string" ? s.seats.find((x) => x.key === m.key) : null;
    if (c) { const was = this.at.get(c.i); if (was && was !== socket) { this.at.delete(c.i); this.out.close(was, 4001, "twice"); } c.gone = 0; }
    else { if (s.seats.length >= SEATS) return this.refuse(socket, "full"); let i = 0; while (this.car(i)) i++; c = { i, key: this.out.key(), name: clean(m.name) || "Driver " + (i + 1), look: lookOf(m.look), gone: 0 }; if (s.phase === "race") while (this.car(c.i) || s.rows.some((r) => r.i === c.i)) c.i++; s.seats.push(c); }
    this.at.set(c.i, socket); this.out.sit?.(socket, c.i); s.empty = 0; if (!this.at.has(s.host)) s.host = c.i; this.out.send(socket, JSON.stringify({ t: "you", i: c.i, key: c.key, now })); this.tell(now);
  }
  go(now) {
    const s = this.s, on = s.seats.filter((c) => !c.gone); s.seed = Math.floor(Math.random() * 1e6); s.phase = "race"; s.at = now + START; s.first = 0; s.bots = {}; s.grid = on.map((c) => c.i);
    for (let i = s.grid.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s.grid[i], s.grid[j]] = [s.grid[j], s.grid[i]]; }
    s.rows = s.grid.map((i) => { const c = this.car(i); return { i, name: c.name, look: c.look }; }); this.tell(now);
  }
  /** The race is over once nobody is left on the road, or the last ones have had long enough. */
  over(now) { const s = this.s; if (s.phase === "race") { if (!s.first && s.rows.some((r) => r.time !== undefined)) s.first = now; if (s.rows.every((r) => r.time !== undefined || r.out) || (s.first && now >= s.first + LATE) || now >= s.at + LONGEST) s.phase = "lobby"; } this.tell(now); }

  /** A socket is gone. Its seat waits a while, so that a phone that lost its signal can come back to the race. */
  drop(socket, now, why = "") { const i = this.of(socket); if (why) this.out.close(socket, 4000, why); if (i < 0 || !this.s) return; this.at.delete(i); const c = this.car(i); if (c) c.gone = now; this.lead(); if (!this.at.size) this.s.empty = now; this.tell(now); }
  leave(i, now) { const s = this.s; s.seats = s.seats.filter((c) => c.i !== i); for (const r of s.rows) if (r.i === i && r.time === undefined) r.out = true; this.lead(); if (!this.at.size) s.empty = now; this.over(now); }
  lead() { const s = this.s; if (!this.at.has(s.host)) s.host = this.at.size ? Math.min(...this.at.keys()) : -1; }

  /** Whatever is due by now. Returns when to look again, or 0 when the room is over and can be forgotten. */
  tick(now) {
    const s = this.s; if (!s) return 0; if (now >= s.made + LIFE || (s.empty && now >= s.empty + EMPTY)) { for (const x of this.at.values()) this.refuse(x, "end"); this.at.clear(); this.s = null; return 0; }
    for (const c of [...s.seats]) if (c.gone && now >= c.gone + GRACE) this.leave(c.i, now); if (s.phase === "race" && ((s.first && now >= s.first + LATE) || now >= s.at + LONGEST)) this.over(now); return this.next();
  }
  next() { const s = this.s; if (!s) return 0; return Math.min(s.made + LIFE, ...(s.empty ? [s.empty + EMPTY] : []), ...s.seats.filter((c) => c.gone).map((c) => c.gone + GRACE), ...(s.phase === "race" ? [s.at + LONGEST, ...(s.first ? [s.first + LATE] : [])] : [])); }
}
