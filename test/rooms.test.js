// Tests for the room server's rules (rooms/src/room.js), with made-up sockets and a made-up clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LETTERS, Room, VERSION, isCode, makeCode } from "../rooms/src/room.js";
import { roomCode, roomsTarget } from "../framework/card.js";

function world() {
  let n = 0, now = 1_000_000;
  const w = { room: new Room({ send: (s, t) => s.got.push(JSON.parse(t)), close: (s, code, why) => (s.closed = why), key: () => "key" + n++ }), pass: (ms) => (now += ms), now: () => now };
  w.say = (s, m) => w.room.message(s, typeof m === "string" ? m : JSON.stringify(m), now);
  w.join = (name, extra = {}) => { const s = { got: [], closed: null }; w.say(s, { t: "hi", v: VERSION, name, look: [35, 0], ...extra }); return s; };
  w.last = (s, t = "room") => s.got.filter((m) => m.t === t).at(-1);
  w.room.open("KTRWB", now); return w;
}

test("rooms: a code is five letters that spell no word, and the card and the server agree on it", () => {
  for (let i = 0; i < 200; i++) { const c = makeCode(); assert.ok(isCode(c)); assert.equal(roomCode(c.toLowerCase() + " "), c); }
  for (const bad of ["", "ABCDE", "KTRW", "KTRWBB", "KTRW1", null, 5]) { assert.equal(isCode(bad), false); assert.equal(roomCode(bad), ""); }
  assert.doesNotMatch(LETTERS, /[AEIOUY]/);
  assert.equal(roomsTarget("wss://rooms.example.com"), "wss://rooms.example.com"); assert.equal(roomsTarget("ws://localhost:8788"), "ws://localhost:8788");
  for (const bad of ["ws://rooms.example.com", "https://rooms.example.com", "wss://a.example/x", "wss://a.example/?q", "wss://u:p@a.example", "", undefined, "'none'; script-src *"]) assert.equal(roomsTarget(bad), null);
});

test("rooms: six can join, a seventh cannot, and names are plain text", () => {
  const w = world(), all = ["Maya", "<b>Lee</b>", "  Ana   María  ", "", "x".repeat(60), "Zoë"].map((n) => w.join(n)); assert.equal(w.join("Seven").closed, "full");
  assert.deepEqual(w.last(all[0]).seats.map((c) => c.name), ["Maya", "bLeeb", "Ana María", "Driver 4", "x".repeat(14), "Zoë"]); assert.equal(w.last(all[5]).host, 0);
  assert.equal(JSON.stringify(w.last(all[1])).includes("key"), false, "a seat's key goes to its player alone");
  assert.equal(w.join("Old", { v: 99 }).closed, "old");
});

test("rooms: only the host sets the race and starts it, and everybody gets the same start", () => {
  const w = world(), a = w.join("A"), b = w.join("B"); w.say(b, { t: "set", set: { laps: 3 } }); w.say(b, { t: "go" }); assert.equal(w.last(a).phase, "lobby"); assert.deepEqual(w.last(a).set, {});
  w.say(a, { t: "set", set: { laps: 3, time: 1, "<x>": 4, long: "text" } }); assert.deepEqual(w.last(b).set, { laps: 3, time: 1 }); w.say(a, { t: "go" });
  const ra = w.last(a), rb = w.last(b); assert.equal(ra.phase, "race"); assert.equal(ra.at, rb.at); assert.ok(ra.at > w.now() + 3000); assert.deepEqual(ra.grid, rb.grid); assert.deepEqual([...ra.grid].sort(), [0, 1]);
  const late = w.join("Late"); assert.equal(w.last(late).grid.includes(2), false); w.say(late, { t: "p", d: [1, 2, 3] }); assert.equal(w.last(a, "p"), undefined, "who is not in the race cannot send a car");
});

test("rooms: cars are passed on as numbers only, and only the host drives the computer cars", () => {
  const w = world(), a = w.join("A"), b = w.join("B"); w.say(a, { t: "go" }); w.say(b, { t: "p", d: [1, 2, 3], b: [[0, 1]] }); assert.deepEqual(w.last(a, "p"), { t: "p", i: 1, d: [1, 2, 3] }); assert.equal(w.last(b, "p"), undefined, "nothing comes back to its sender");
  w.say(a, { t: "p", d: [1], b: [[0, 1, 2]] }); assert.deepEqual(w.last(b, "p"), { t: "p", i: 0, d: [1], b: [[0, 1, 2]] });
  const n = b.got.length; for (const d of [["x"], [null], [1e99], Array(13).fill(1), "text", { a: 1 }]) w.say(a, { t: "p", d }); assert.equal(b.got.length, n);
  w.say(b, { t: "bot", n: 0, time: 1 }); assert.deepEqual(w.last(a).bots, {});
});

test("rooms: the race ends when all are home, and a time cannot beat the room's clock", () => {
  const w = world(), a = w.join("A"), b = w.join("B"); w.say(a, { t: "go" }); w.pass(7000 + 60_000); w.say(a, { t: "end", time: 59.8, best: 59.8 }); assert.equal(w.last(b).phase, "race"); assert.equal(w.last(b).rows.find((r) => r.i === 0).time, 59.8);
  w.pass(5000); w.say(b, { t: "end", time: 3 }); const r = w.last(a); assert.equal(r.phase, "lobby"); assert.equal(r.rows.find((x) => x.i === 1).time, 61, "a made-up time is held to the clock"); w.say(a, { t: "go" }); assert.equal(w.last(b).phase, "race", "a rematch"); assert.equal(w.last(b).rows[0].time, undefined);
  w.pass(7000 + 50_000); w.say(a, { t: "end", time: 50 }); w.pass(59_000); w.room.tick(w.now()); assert.equal(w.last(b).phase, "race"); w.pass(1000); w.room.tick(w.now()); assert.equal(w.last(b).phase, "lobby", "nobody waits for ever");
});

test("rooms: a lost signal keeps the seat for a while, and the host's place moves on", () => {
  const w = world(), a = w.join("A"), b = w.join("B"), key = w.last(a, "you").key; w.say(a, { t: "go" }); w.room.drop(a, w.now()); assert.equal(w.last(b).host, 1); assert.equal(w.last(b).seats.find((c) => c.i === 0).on, false);
  w.pass(10_000); w.room.tick(w.now()); const back = w.join("A", { key }); assert.equal(w.last(back, "you").i, 0); assert.equal(w.last(b).seats.length, 2);
  w.room.drop(back, w.now()); w.pass(20_000); w.room.tick(w.now()); assert.equal(w.last(b).seats.length, 1); assert.equal(w.last(b).rows.find((r) => r.i === 0).out, true); w.pass(1000); w.say(b, { t: "end", time: 1 }); assert.equal(w.last(b).phase, "lobby", "who left holds up nobody");
  w.say(b, { t: "bye" }); assert.equal(b.closed, "bye"); w.pass(59_000); assert.ok(w.room.tick(w.now()) > 0); w.pass(1000); assert.equal(w.room.tick(w.now()), 0); assert.equal(w.join("C").closed, "none", "an empty room is forgotten");
});

test("rooms: a room that slept goes on where it was, and a flood closes the line", () => {
  const w = world(), a = w.join("A"), b = w.join("B"); w.say(a, { t: "set", set: { laps: 2 } }); const woke = new Room(w.room.out, JSON.parse(JSON.stringify(w.room.s))); woke.seat(0, a); woke.seat(1, b); w.room = woke; w.say(a, { t: "go" }); assert.equal(w.last(b).phase, "race"); assert.equal(w.last(b).set.laps, 2);
  for (let i = 0; i < 300; i++) { w.pass(100); w.say(a, { t: "p", d: [i] }); } assert.equal(a.closed, null, "ten a second is the game's own pace"); for (let i = 0; i < 90; i++) w.say(a, { t: "p", d: [i] }); assert.equal(a.closed, "fast");
  assert.equal((() => { w.say(b, "x".repeat(2000)); return b.closed; })(), "bad");
});

test("rooms: when a racing host falls silent, somebody else drives the computer cars", () => {
  const w = world(), a = w.join("A"), b = w.join("B"); w.say(a, { t: "set", set: { bots: 1 } }); w.say(a, { t: "go" }); w.pass(7100); const drive = (ms, ...who) => { for (let k = 0; k < ms; k += 100) { w.pass(100); for (const s of who) w.say(s, { t: "p", d: [1] }); } };
  drive(5000, a, b); assert.equal(w.last(b).host, 0); drive(2500, b); assert.equal(w.last(b).host, 0, "a short silence is only a bad signal"); drive(1000, b); assert.equal(w.last(b).host, 1);
  drive(5000, a, b); assert.equal(w.last(b).host, 1, "and it stays there"); w.say(b, { t: "pass" }); assert.equal(w.last(b).host, 0, "a page that goes to sleep hands them on itself");
});
