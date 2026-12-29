// The room's screens and what a live race adds to the game: these are methods of Game (game.js), kept apart from the rest.
import { TIMES } from "./campus.js";
import { Car, LIVERIES, RIVALS } from "./cars.js";
import { Rival, gap } from "./drive.js";
import { clamp } from "./util.js";
import { LATE, Line, Remote, packCar, paints } from "./live.js";

const ALL = [...LIVERIES, ...RIVALS], WHY = { none: "No room has that code. Check it, or ask for a new one.", full: "That room is full. Six can race at once.", away: "The rooms can't be reached right now. Racing alone still works.", lost: "The connection was lost, so you are out of the room.", old: "Your game and the room are different versions. Reload the page and try again.", twice: "You joined this room again somewhere else.", end: "The room has closed.", fast: "The room closed your connection.", bad: "The room closed your connection." };
const seg = (into, items, at, on, pick) => into.replaceChildren(...items.map((n, i) => { const e = document.createElement("button"); e.type = "button"; e.textContent = n; e.setAttribute("aria-pressed", i === at); e.disabled = !on; e.onclick = () => pick(i); return e; }));

/** $: finds an element. env: { host, save (a function), keep, sound (a function), fmt, V }. */
export const lobby = ($, env) => ({
  // ---- the room ----
  who() { const s = env.save(); return { name: s.name || "Car " + s.number, look: [s.number, LIVERIES.findIndex((l) => l.id === s.livery)] }; },
  room(code = "") {
    this.clear(); this.state = "room"; this.$box().dataset.state = "room"; this.idle = false; if (this.me.v < 5) this.me.v = 20; this.world.signal(0, true); const s = env.save(); if (!this.live) { $("r-name").value = s.name; if (code) { $("r-code").value = code; this.roomSay("A friend's room is waiting. Say who you are and join."); } else this.roomSay(""); } this.showRoom(); if (!this.live) (code ? $("r-join") : $("r-open")).focus({ preventScroll: true });
  },
  roomSay(t, bad) { $("r-say").textContent = t; $("r-say").classList.toggle("bad", !!bad); },
  enter(code) {
    if (this.live) return; const s = env.save(); s.name = $("r-name").value.normalize("NFKC").replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "").trim().slice(0, 14); env.keep(); this.roomSay(code ? "Joining…" : "Opening a room…"); this.wasTime = s.time;
    const l = (this.live = new Line(env.host().rooms, { room: (r, was) => this.live === l && this.roomNews(r, was), car: (m) => this.live === l && this.hear(m), lost: () => this.live === l && this.state !== "room" && this.pop("Connection lost. Trying again."), end: (why) => { if (this.live !== l) return; this.unlive(); this.room(); this.roomSay(WHY[why] || WHY.lost, true); } })); this.showRoom(); l.join(code, this.who());
  },
  /** Forgets the room, and gives the player their own paint and weather back. */
  unlive() { const l = this.live; if (!l) return; this.live = null; l.leave(); this.paint = null; this.idle = false; if (this.mode === "live") this.mode = "race"; this.makeCar(); if (this.wasTime !== undefined && env.save().time !== this.wasTime) this.setTime(this.wasTime); this.ui(); },
  roomNews(r, was) {
    if (!was) this.roomSay(""); const l = this.live, find = (x, i) => x?.seats.find((c) => c.i === i); if (was) { for (const c of r.seats) if (!find(was, c.i)) this.news(`${c.name} joined`); for (const c of was.seats) if (!find(r, c.i)) this.news(`${c.name} left`); if (r.host === l.id && was.host !== l.id) this.news("You run the room now"); }
    if (!was && l.host && !l.asked) { const s = env.save(); l.asked = true; l.send({ t: "set", set: { time: s.time, laps: s.laps, bots: 1 } }); } if (env.save().time !== r.set.time && this.state !== "race") this.setTime(r.set.time);
    if (r.phase === "race" && r.grid.includes(l.id) && r.at !== this.raceAt) { this.raceAt = r.at; l.sync(); this.begin("live"); return; }
    if (this.mode === "live") { for (const c of this.rivals) if (c.id !== undefined) { const row = r.rows.find((q) => q.i === c.id); c.time = row?.time; c.out = row?.out; } else c.time = r.bots[c.n]; if (r.phase === "lobby" && (this.state === "race" || this.state === "count") && r.at === this.raceAt) this.finish(true); else if (this.state === "over") this.results(); }
    if (this.state === "room") this.showRoom();
  },
  news(t) { if (this.state === "race" || this.state === "over") this.pop(t); else if (this.state === "room") this.roomSay(t); },
  showRoom() {
    const l = this.live, r = l?.room, inside = Boolean(r && l.state !== "left"), host = l?.host; $("r-in").hidden = Boolean(l); $("r-on").hidden = !inside; $("r-sub").hidden = inside; $("r-back").textContent = l ? "Leave room" : "Menu"; $("r-title").textContent = inside ? "Room " + r.code : "Race friends"; if (!inside) return;
    const mine = paints(r.seats, ALL.length); $("r-list").replaceChildren(...r.seats.map((c) => { const li = document.createElement("li"), k = document.createElement("i"), n = document.createElement("span"), a = document.createElement("span"); k.style.background = ALL[mine.get(c.i)].main; n.textContent = c.name + (c.i === l.id ? " (you)" : ""); a.textContent = !c.on ? "Reconnecting" : c.i === r.host ? "Host" : "Car " + (c.look[0] || c.i + 1); if (c.i === l.id) li.className = "me"; li.append(k, n, a); return li; }));
    const busy = r.phase === "race", can = host && !busy, set = (o) => { env.sound().play("tap"); l.send({ t: "set", set: { time: r.set.time, laps: r.set.laps, bots: r.set.bots ? 1 : 0, ...o } }); }; seg($("r-times"), TIMES.map((t) => t.name), r.set.time, can, (i) => set({ time: i })); seg($("r-laps"), ["1 lap", "2 laps", "3 laps"], r.set.laps - 1, can, (i) => set({ laps: i + 1 })); seg($("r-bots"), ["Fill with computer cars", "Only us"], r.set.bots ? 0 : 1, can, (i) => set({ bots: i ? 0 : 1 }));
    $("r-go").hidden = !can; const boss = r.seats.find((c) => c.i === r.host); $("r-wait").hidden = can; $("r-wait").textContent = busy ? "A race is on. You're in the next one." : `${boss ? boss.name : "The host"} chooses the race and starts it.`; $("r-copy").textContent = "Copy invitation"; const url = env.host().rooms.link(r.code); $("r-text").value = url ? `Race me in Campus Grand Prix: ${url}` : `Race me in Campus Grand Prix. Choose Race friends and enter the code ${r.code}.`; $("r-tell").textContent = url ? "Send friends the invitation, or have them choose Race friends and enter the code." : "Friends choose Race friends in the game and enter this code.";
  },

  // ---- the race ----
  /** Everybody else on the grid: other people first, then computer cars, which the host's page drives for all. */
  field() {
    const c = this.c, l = this.live, r = l.room, on = paints(r.rows, ALL.length), taken = new Set(on.values()), place = (g) => [-3.6 - g * 8, g % 2 ? 2.6 : -2.6]; this.paint = ALL[on.get(l.id)]; this.makeCar();
    r.grid.forEach((i, g) => { const [s, x] = place(g), row = r.rows.find((q) => q.i === i); if (i === l.id) { this.me.reset(s, x); return; } const L = ALL[on.get(i)], m = new Remote(c, s, x); Object.assign(m, { id: i, name: row.name, L, car: new Car(this.scene, L, { env: this.env, number: row.look[0] || i + 1, lite: true }) }); this.rivals.push(m); });
    if (r.set.bots) { const free = RIVALS.filter((L) => !taken.has(ALL.indexOf(L))); for (let g = r.grid.length, n = 0; g < 6 && free[n]; g++, n++) { const L = free[n], [s, x] = place(g), b = new Rival(c, RIVALS.indexOf(L), s, x, L, TIMES[r.set.time].wet ?? 0); Object.assign(b, { n, name: L.name, L, net: new Remote(c, s, x), car: new Car(this.scene, L, { env: this.env, number: L.number, team: L.name.toUpperCase() + " RACING", lite: true }) }); this.rivals.push(b); } }
    this.nextSay = 0; $("tags").replaceChildren(...this.rivals.filter((m) => m.id !== undefined).map((m) => { const e = document.createElement("div"); e.textContent = m.name; e.style.borderColor = m.L.main; m.tag = e; return e; }));
  },
  /** Seconds since the start, by the room's clock; before it, less than nothing. */
  liveClock() { return (this.live.now() - this.raceAt) / 1000; },
  hear(m) { if (this.mode !== "live" || this.state === "room") return; const far = this.c.length * (this.laps + 1), r = this.rivals.find((q) => q.id === m.i); if (r && m.d) r.hear(m.d, far); if (m.i === this.live.room.host && Array.isArray(m.b)) for (const b of m.b) if (Array.isArray(b)) this.rivals.find((q) => q.net && q.n === b[0])?.net.hear(b.slice(1), far); },
  runLive(dt) {
    const l = this.live, t = this.liveClock(), L = this.c.length, all = [this.me, ...this.rivals], started = t > 0;
    for (const r of this.rivals) {
      if (r.net) {
        if (l.host) { if (started) { r.step(dt, { s: r.s, x: 0, v: 0 }, all, 1.01); if (r.time === undefined && r.s >= L * this.laps && !r.told) { r.told = true; l.send({ t: "bot", n: r.n, time: +(t - (r.s - L * this.laps) / Math.max(5, r.v)).toFixed(3) }); } } Object.assign(r.net, { s: r.s, x: r.x, v: r.v, va: r.va }); }
        else { r.net.time = r.time; r.net.step(dt, t); for (const k of ["s", "x", "v", "va", "steer", "brk", "on", "pitch", "roll"]) r[k] = r.net[k]; r.go = 0; r.lane = 0; r.told = false; }
      } else r.step(dt, t);
      // Cars pass through each other here, and one that is out of touch fades: near ones thin out, so nobody is blinded.
      const ds = Math.abs(gap(r.s, this.me.s, L)), dx = Math.abs(r.x - this.me.x), near = clamp((ds - 3.2) / 3, 0, 1), side = clamp((dx - 1.3) / 0.9, 0, 1), here = r.out ? 0 : (r.net ? !l.host && r.net.age : r.age) > LATE && started && r.time === undefined ? 0.35 : 1; r.fade = Math.min(here, 0.3 + 0.7 * Math.max(near, side)); r.car.fade(r.fade);
    }
    if (started && t >= this.nextSay && l.state === "in" && l.room.phase === "race") { this.nextSay = Math.max(t, this.nextSay + 0.1); if (this.nextSay < t + 0.02) this.nextSay = t + 0.1; const mine = this.state === "race" ? packCar(t, this.me) : null, bots = l.host ? this.rivals.filter((r) => r.net && r.time === undefined).map((r) => [r.n, ...packCar(t, r)]) : []; if (mine || bots.length) l.send({ t: "p", ...(mine ? { d: mine } : {}), ...(bots.length ? { b: bots } : {}) }); }
  },
  /** The names over the other players' cars. */
  tags() {
    const show = this.mode === "live" && (this.state === "race" || this.state === "count"), put = [], w = this.$box().clientWidth, h = this.$box().clientHeight, V = env.V;
    for (const r of this.rivals) if (r.tag) { let on = show && !r.out && Math.abs(gap(r.s, this.me.s, this.c.length)) < 150; if (on) { V.copy(r.car.group.position); V.y += 1.75; V.project(this.cam); on = V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1; } r.tag.hidden = !on; if (!on) continue; const x = (V.x * 0.5 + 0.5) * w; let y = (0.5 - V.y * 0.5) * h; for (const [a, b] of put) if (Math.abs(a - x) < 110 && Math.abs(b - y) < 28) y = b - 28; put.push([x, y]); r.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }
  },
  finishLive(late) {
    const l = this.live, r = l.room, t = this.clock; if (!late) l.send({ t: "end", time: +t.toFixed(3), best: +(this.bestLap || t).toFixed(3) }); this.late = late; env.save().runs++; env.keep(); $("again").textContent = "Back to the room"; $("again").hidden = false; $("dare").hidden = true; $("next").hidden = true;
    this.brag = late ? "I raced friends in Campus Grand Prix." : `I raced friends in Campus Grand Prix and finished in ${env.fmt(t)}.`; this.myTime = late ? undefined : t; const mph = (v) => (env.save().kmh ? Math.round(v * 3.6) + " km/h" : Math.round(v * 2.237) + " mph"); this.rows([["Time", late ? "–" : env.fmt(t)], ["Best lap", this.bestLap ? env.fmt(this.bestLap) : "–"], ["Top speed", mph(this.top)]]); this.results(); const n = this.standing; env.sound().play(!late && n <= 3 ? "win" : "gate"); $("again").focus({ preventScroll: true });
  },
  /** The order at the line, from the room's own list, with those still on the road under it. */
  standings() {
    const l = this.live, r = l.room, one = [...this.rivals.map((q) => ({ n: q.name, c: q.L.main, s: q.s, t: q.time, out: q.out })), { n: env.save().name || "You", c: this.paint.main, s: this.late ? this.me.s : 1e9, t: r.rows.find((q) => q.i === l.id)?.time ?? this.myTime, me: true }]; one.sort((a, b) => (a.t ?? 1e6 - a.s + (a.out ? 1e6 : 0)) - (b.t ?? 1e6 - b.s + (b.out ? 1e6 : 0))); return one;
  },
});
