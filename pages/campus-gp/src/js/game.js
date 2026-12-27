// The game itself: states, camera, input, race rules, the display round the picture and the graphics level.
import * as THREE from "three";
import { clamp, lerp, damp, smooth } from "./util.js";
import { Circuit, PLACES, LAKE } from "./circuit.js";
import { U, SUN_DIR, makeNoise, skyMaterial } from "./materials.js";
import { Campus, TIMES } from "./campus.js";
import { Car, LIVERIES, RIVALS } from "./cars.js";
import { Particles, Streaks, Post } from "./effects.js";
import { Sound } from "./audio.js";
import { Driver, Rival, autopilot, gap } from "./drive.js";
import { drawAtlas } from "./kit.js";
import { CSS, HTML } from "./ui.js";

let root, box, host = {}; // the shadow root, the element the game fills, and what the page around it offers (mount, below)
const $ = (id) => root.getElementById(id), wide = () => box.clientWidth, high = () => box.clientHeight, params = new URLSearchParams(location.search), phone = () => matchMedia("(pointer: coarse)").matches;
const LEVELS = [
  { name: "Low", cap: 1, msaa: 0, shadow: 1024, shadowRange: 70, view: 260, plants: 0.4, rays: false, blur: false, low: true },
  { name: "Medium", cap: 1.25, msaa: 2, shadow: 1536, shadowRange: 95, view: 380, plants: 0.75, rays: true, blur: true, low: false },
  { name: "High", cap: 1.75, msaa: 4, shadow: 2048, shadowRange: 120, view: 560, plants: 1, rays: true, blur: true, low: false },
];
const HARD = [0.975, 1.01, 1.045], LAPS = [1, 2, 3];

const KEY = "campus-gp", fresh = () => ({ livery: "green", number: 35, time: 0, laps: 1, cam: 0, hard: 0, help: true, auto: true, kmh: false, sound: true, music: true, calm: matchMedia("(prefers-reduced-motion: reduce)").matches, quality: -1, best: {}, runs: 0 });
const memory = {}, read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? memory[k]; } catch { return memory[k]; } }, write = (k, v) => { memory[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let save, sound;
function load() { const s = host.saved ?? read(KEY); save = { ...fresh(), ...(s && typeof s === "object" ? structuredClone(s) : null) }; if (!LIVERIES.some((l) => l.id === save.livery)) save.livery = "green"; if (!TIMES[save.time]) save.time = 0; if (!LAPS.includes(save.laps)) save.laps = 1; if (!HARD[save.hard]) save.hard = 0; if (!save.best || typeof save.best !== "object") save.best = {}; save.number = clamp(Math.round(+save.number) || 35, 1, 99); }
const keep = () => { write(KEY, save); host.save?.(save); }, ghostKey = KEY + "-ghost-1", loadGhost = () => { const g = read(ghostKey); return g && Array.isArray(g.d) && g.d.length > 60 ? g : null; };
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`, V = new THREE.Vector3(), W = new THREE.Vector3(), LOOK = new THREE.Vector3(), ORD = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"];

class Game {
  constructor() {
    const r = this.r = new THREE.WebGLRenderer({ canvas: $("view"), antialias: false, powerPreference: "high-performance", stencil: false }); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.auto = save.quality < 0; this.level = params.has("q") ? +params.get("q") : this.auto ? (phone() ? 1 : 2) : save.quality; if (params.has("q")) this.auto = false; this.scale = 1; this.fps30 = false; U.uNoise.value = makeNoise();
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog("#fff", 1, 2); /* the real fog is in materials.js; this switches it on */ this.cam = new THREE.PerspectiveCamera(62, 1, 0.12, 3200); this.scene.add(this.cam);
    this.c = new Circuit(); this.post = new Post(r); this.world = new Campus(this.scene, this.c, LEVELS[this.level]); this.world.setTime(save.time);
    this.pmrem = new THREE.PMREMGenerator(r); this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(this.world.sky.geometry, skyMaterial())); this.bakeEnv();
    this.sparks = new Particles(this.scene, 360, true); this.smoke = new Particles(this.scene, 260, false); this.streaks = new Streaks(this.scene, 260);
    this.keys = {}; this.stick = { on: false, x: 0 }; this.inp = { x: 0, gas: 0, brake: 0, boost: false }; this.time = 0; this.fps = []; this.camS = { shake: 0, fov: 62, x: 0, h: 0, on: 0, y: 0 }; this.fx = { flash: 0, hurt: 0, blur: 0, letter: 0 }; this.focus = new THREE.Vector2(0.5, 0.5);
    this.me = new Driver(this.c); this.rivals = []; this.makeCar(); this.names = PLACES.filter((p) => p.name && p.d < 112).map((p) => ({ name: p.name, s: (p.s - 40 + this.c.length) % this.c.length })).concat([{ name: "Hechenbleikner Lake", s: 1880 }]);
    this.resize(); this.sizer = new ResizeObserver(() => this.resize()); this.sizer.observe(box); this.bind(); this.drawMap(); this.ui(); this.me.reset(960, 0); this.me.v = 40; this.menu();
  }
  get livery() { return LIVERIES.find((l) => l.id === save.livery); }
  bakeEnv() { const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 500); this.env = this.envRT.texture; old?.dispose(); for (const c of [this.car, ...(this.rivals || []).map((r) => r.car)]) if (c?.mat && "envMap" in c.mat) c.mat.envMap = this.env; }
  makeCar() { this.car?.dispose(); this.car = new Car(this.scene, this.livery, { env: this.env, number: save.number }); }
  resize() { const q = LEVELS[this.level], w = Math.max(16, wide()), h = Math.max(16, high()), dpr = Math.min(devicePixelRatio || 1, q.cap) * this.scale * (params.has("s") ? +params.get("s") : 1); this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.H = Math.round(h * dpr); this.post.resize(Math.max(16, Math.round(w * dpr)), Math.max(16, this.H), q); }
  setLevel(i) { this.level = i; this.scale = 1; this.world.setQuality(LEVELS[i]); this.resize(); }
  setTime(i) { save.time = i; keep(); this.world.setTime(i); this.bakeEnv(); this.fx.flash = save.calm ? 0 : 0.5; }

  // ---- states ----
  clear() { for (const r of this.rivals) r.car.dispose(); this.rivals = []; this.ghost?.car.dispose(); this.ghost = null; this.dots?.forEach((d) => d.remove()); this.dots = []; }
  menu() { this.clear(); this.state = "menu"; this.garage = false; box.dataset.state = "menu"; this.car.group.visible = true; if (this.me.v < 5) this.me.v = 20; this.world.signal(0, true); this.ui(); }
  begin(trial) {
    sound.start(); this.clear(); this.trial = trial; this.laps = trial ? 1 : save.laps; this.me.reset(trial ? -60 : -10 - 4 * 8, trial ? 0 : 2.6 * (4 % 2 ? 1 : -1)); const c = this.c;
    if (!trial) { const slot = [0, 1, 2, 3, 5]; RIVALS.forEach((L, i) => { const g = slot[i], r = new Rival(c, i, -3.6 - g * 8, g % 2 ? 2.6 : -2.6); r.name = L.name; r.L = L; r.car = new Car(this.scene, L, { env: this.env, number: L.number, team: L.name.toUpperCase() + " RACING" }); this.rivals.push(r); }); this.me.reset(-3.6 - 4 * 8, -2.6); }
    else { const g = loadGhost(); if (g) this.ghost = { ...g, car: new Car(this.scene, this.livery, { ghost: true }) }; }
    Object.assign(this, { clock: 0, count: trial ? 3.2 : 4.6, lit: -1, lap: 0, lapAt: 0, bestLap: 0, rec: [], recT: 0, top: 0, hits: 0, place: 6, done: false, order: [], placed: new Set(), hold: 0.4 + Math.random() * 0.9, regenTotal: 0 });
    this.state = "count"; box.dataset.state = "race"; $("say").textContent = ""; $("pop").replaceChildren(); $("where").classList.remove("go"); $("hint").hidden = save.runs > 2; $("place").hidden = $("rank").querySelector("small").hidden = trial; $("delta").textContent = ""; this.camS.h = c.heading(this.me.s); this.snap = true;
    for (const L of [...this.rivals.map((r) => r.L.main), "#d9c27a"]) { const d = document.createElementNS("http://www.w3.org/2000/svg", "circle"); d.setAttribute("r", L === "#d9c27a" ? 30 : 21); d.setAttribute("fill", L); d.setAttribute("stroke", "#032419"); d.setAttribute("stroke-width", 7); $("map").append(d); this.dots.push(d); } this.hud(true);
  }
  pause(v) { if (v && (this.state === "race" || this.state === "count")) { this.held = this.state; this.state = "pause"; box.dataset.state = "pause"; sound.hush(true); $("resume").focus(); } else if (!v && this.state === "pause") { this.state = this.held; box.dataset.state = "race"; sound.hush(false); this.last = 0; } }
  finish() {
    this.state = "over"; box.dataset.state = "over"; const b = save.best, t = this.clock, key = this.trial ? "lap" : "r" + this.laps, old = this.trial ? b.lap : b[key], rec = !old || t < old; if (rec) { b[key] = t; if (this.trial) write(ghostKey, { t, d: this.rec }); } save.runs++;
    const place = this.place, n = this.laps === 1 ? "one lap" : this.laps + " laps"; host.best?.(Math.max(0, Math.round(this.trial ? 200000 - t * 1000 : (7 - place) * 1000))); keep(); sound.play(this.trial ? (rec ? "win" : "gate") : place <= 3 ? "win" : "gate");
    this.brag = this.trial ? `I lapped the UNC Charlotte campus in ${fmt(t)} in Campus Grand Prix.` : `I finished ${ORD[place - 1].toLowerCase()} of 6 over ${n} in Campus Grand Prix, in ${fmt(t)}.`;
    $("o-title").textContent = this.trial ? fmt(t) : ORD[place - 1] + " place"; $("o-sub").textContent = this.trial ? (rec ? (old ? `${(old - t).toFixed(2)} s faster. Your ghost has the new lap.` : "First lap on the board. Next time you race its ghost.") : `${(t - old).toFixed(2)} s off your best of ${fmt(old)}.`) : rec && old ? `Your fastest race yet, by ${(old - t).toFixed(2)} s.` : place === 1 ? "The campus is yours." : "Brake a little earlier, charge more, and boost on the straights.";
    const mph = (v) => (save.kmh ? Math.round(v * 3.6) + " km/h" : Math.round(v * 2.237) + " mph"), row = [["Time", fmt(t)], ["Best lap", fmt(this.bestLap || t)], ["Top speed", mph(this.top)], ["Wall hits", this.hits], ["Recovered", Math.round(this.regenTotal) + "%"]]; $("o-rows").replaceChildren(...row.map(([a, c]) => { const d = document.createElement("div"), x = document.createElement("dt"), y = document.createElement("dd"); x.textContent = a; y.textContent = c; d.append(x, y); return d; }));
    this.results(); $("again").textContent = this.trial ? "Go again" : "Race again"; $("again").focus({ preventScroll: true });
  }
  results() { const L = this.c.length * this.laps, all = this.trial ? [] : [...this.rivals.map((r) => ({ n: r.name, c: r.L.main, s: r.s, t: r.time })), { n: `You, car ${save.number}`, c: this.livery.main, s: 1e9, t: this.clock, me: true }].sort((a, b) => (a.t ?? 1e6 - a.s) - (b.t ?? 1e6 - b.s)), first = all[0]?.t; $("o-list").replaceChildren(...all.map((o, i) => { const li = document.createElement("li"), k = document.createElement("i"), n = document.createElement("span"), a = document.createElement("span"), t = document.createElement("span"); a.textContent = i + 1; k.style.background = o.c; n.textContent = o.n; t.textContent = o.t ? (i ? "+" + (o.t - first).toFixed(2) : fmt(o.t)) : "on track"; if (o.me) li.className = "me"; li.append(a, k, n, t); return li; })); this.left = all.filter((o) => !o.t).length; }

  // ---- one frame ----
  frame(now) { if (this.gone) return; requestAnimationFrame((t) => this.frame(t)); if (this.manual) return; if (this.fps30 && now - (this.drawn || 0) < 30) return; this.drawn = now; const raw = this.last ? (now - this.last) / 1000 : 0.016; this.last = now; this.adapt(raw); this.tick(Math.min(raw, 0.05)); this.draw(); }
  adapt(raw) {
    if (!this.auto || raw > 0.4 || document.hidden || this.state === "pause") return; this.fps.push(raw); if (this.fps.length < 90) return; const ms = this.fps.sort((x, y) => x - y)[54] * 1000; this.fps.length = 0; if (this.fps30) return;
    if (ms > 19.5) { if (this.scale > 0.72) { this.scale = Math.max(0.7, this.scale - (ms > 28 ? 0.2 : 0.1)); this.resize(); } else if (this.level > 0 && (this.state !== "race" || ms > 30)) this.setLevel(this.level - 1); else if (this.level === 0 && ms > 24) this.fps30 = true; this.good = 0; } else if (ms < 17.6 && this.scale < 1 && (this.good = (this.good || 0) + 1) > 5) { this.scale = Math.min(1, this.scale + 0.1); this.resize(); this.good = -8; }
  }
  tick(dt) {
    if (this.state === "pause") return; this.time += dt; const p = this.me, f = this.fx, c = this.c; this.readInput();
    if (this.state === "count") {
      this.count -= dt; const n = this.trial ? 5 : clamp(Math.floor((4.4 - this.count) / 0.75), 0, 5); if (n !== this.lit) { this.lit = n; this.world.signal(n, false); if (n && !this.trial) sound.play("count"); } p.step(dt, this.inp, save.help, false);
      if (this.trial) { this.count = 0; this.state = "race"; this.world.signal(0, true); this.say("Flying lap"); p.v = 22; } else if (n === 5 && (this.hold -= dt) < 0) { this.state = "race"; this.world.signal(0, true); sound.play("go"); this.say("Go"); }
    } else {
      const ai = this.state !== "race" || this.demo, inp = ai ? autopilot(p, this.state === "race" ? 1 : 0.72) : this.inp; if (this.demo) inp.boost = p.charge > 45 || (p.on > 0.3 && p.charge > 4); let left = dt; while (left > 1e-5) { const h = Math.min(left, 1 / 90); this.events(p.step(h, inp, ai ? false : save.help)); left -= h; }
      if (this.state === "race") this.race(dt); else { if (this.state !== "over") p.s = p.s % c.length; }
    }
    if (this.state === "over" && !this.trial) { this.clock2 = (this.clock2 ?? this.clock) + dt; this.runRivals(dt); if (this.left) for (const r of this.rivals) if (r.time === undefined && r.s >= c.length * this.laps) { r.time = this.clock2; this.results(); } } else this.clock2 = undefined;
    this.pose(dt); this.camera(dt); this.particles(dt); let cheer = this.state === "over" ? 1 : 0.35 + 0.65 * (gap(p.s, 0, c.length) > -140 && gap(p.s, 0, c.length) < 60 ? 1 : 0); c.place(p.s, 0, 0, W); this.world.update(dt, this.cam, W, cheer);
    let near = 0, side = 0; for (const r of this.rivals) { const d = Math.hypot(gap(r.s, p.s, c.length), r.x - p.x), k = 1 - smooth(3, 22, d); if (k > near) { near = k; side = clamp((r.x - p.x) / 4, -1, 1); } } const live = this.state === "race" || this.state === "count"; sound.update({ speed: this.state === "count" ? p.thr * 0.12 : p.v / 60, load: p.brk > 0.2 ? -0.8 : p.thr, boost: p.on, slide: p.slide * smooth(8, 20, p.v), near, side, live });
    if (live) this.hud(); f.flash = damp(f.flash, 0, 5, dt); f.hurt = damp(f.hurt, 0, 4, dt); f.blur = damp(f.blur, save.calm || this.garage ? 0 : clamp((p.v - 30) / 60, 0, 0.55) + p.on * 0.3, 5, dt);
  }
  runRivals(dt) { const all = [this.me, ...this.rivals]; for (const r of this.rivals) r.step(dt, this.me, all, HARD[save.hard]); }
  race(dt) {
    const p = this.me, c = this.c, L = c.length; this.runRivals(dt); if (this.trial && p.s < 0) { this.clock = 0; return; } this.clock += dt; this.top = Math.max(this.top, p.v); this.regenTotal += p.regen * dt; p.tow = 0;
    for (const r of this.rivals) {
      const ds = gap(r.s, p.s, L), dx = r.x - p.x; if (ds > 5 && ds < 26 && Math.abs(dx) < 2) p.tow = 1; if (r.time === undefined && r.s >= L * this.laps) r.time = this.clock;
      if (Math.abs(ds) < 4.9 && Math.abs(dx) < 1.95) { const k = dx > 0 ? 1 : -1; if (Math.abs(ds) > 3.9 && Math.abs(dx) < 1.5) { const rel = p.v - r.v; if (ds > 0 && rel > 0) { p.v = Math.max(0, r.v - 1.5); r.v += Math.min(4, rel * 0.5); p.s -= 4.9 - ds; this.bang(rel); } else if (ds < 0 && rel < 0) { r.v = Math.max(0, p.v - 1); p.v += Math.min(2, -rel * 0.3); } } else { const o = 1.95 - Math.abs(dx); p.x = clamp(p.x - k * o * 0.55, -7.3, 7.3); r.x += k * o * 0.45; r.bump = k * 1.3; p.va -= k * 0.012; this.bang(2); } }
    }
    if (!this.trial) { const pl = 1 + this.rivals.filter((r) => r.s > p.s).length; if (pl < this.place && this.clock > 4) this.pop("Up to " + ORD[pl - 1].toLowerCase()); this.place = pl; }
    if (this.trial && (this.recT -= dt) <= 0) { this.recT += 0.1; this.rec.push(+p.s.toFixed(1), +p.x.toFixed(2), +p.psi.toFixed(3)); }
    if (this.ghost && this.clock > 1 && Math.floor(this.clock * 4) !== this.dTick) { this.dTick = Math.floor(this.clock * 4); const d = this.ghost.d; let i = 0; while (i < d.length - 3 && d[i] < p.s) i += 3; this.delta(this.clock - i / 30); }
    const lap = Math.floor(p.s / L); if (lap > this.lap && p.s > 0) { const t = this.clock - this.lapAt; this.lapAt = this.clock; this.lap = lap; if (!this.bestLap || t < this.bestLap) this.bestLap = t; if (lap >= this.laps) return this.finish(); this.say(this.laps - lap === 1 ? "Final lap" : "Lap " + (lap + 1)); this.delta(null, "Lap " + lap + " in " + fmt(t)); }
    const s = ((p.s % L) + L) % L; for (const n of this.names) { const d = gap(s, n.s, L), id = n.name + lap; if (d > 0 && d < 30 && !this.placed.has(id) && this.time - (this.wAt ?? -9) > 2.4) { this.placed.add(id); this.wAt = this.time; const e = $("where"); e.textContent = n.name; e.classList.remove("go"); void e.offsetWidth; e.classList.add("go"); } }
    if (this.clock > 7) $("hint").hidden = true;
  }
  delta(d, text) { const e = $("delta"); e.className = d === null ? "" : d <= 0 ? "up" : "down"; e.textContent = text ?? (d <= 0 ? "−" : "+") + Math.abs(d).toFixed(2); }
  bang(f) { if ((this.bT ?? 0) > this.time) return; this.bT = this.time + 0.4; sound.play("hit"); this.camS.shake = Math.min(1, 0.25 + f * 0.05); for (let i = 0; i < 10; i++) this.spark((Math.random() - 0.5) * 1.8, 0.4, -1, 7); }
  events(list) {
    if (this.state !== "race") return; for (const e of list) {
      if (e.type === "boost") { sound.play("boost"); this.camS.shake = Math.max(this.camS.shake, 0.3); } else if (e.type === "pad") { sound.play("risk"); this.pop("Charge strip +28%"); }
      else if (e.type === "hit") { this.hits++; sound.play("hit"); this.camS.shake = clamp(0.3 + e.f * 0.08, 0.3, 1.3); this.fx.hurt = clamp(e.f / 40, 0, 0.35); if (navigator.vibrate) try { navigator.vibrate(30); } catch {} for (let i = 0; i < 16; i++) this.spark(e.side * 0.95, 0.35, -1.6 + Math.random() * 3, 9); } else if (e.type === "scrape") { if (Math.random() < 0.5) this.spark(e.side * 0.97, 0.3, -1.5 + Math.random() * 3, 5); }
    }
  }
  spark(x, y, z, sp) { this.car.at(x, y, z, V); const h = this.c.heading(this.me.s), v = this.me.v * 0.6; this.sparks.add(V.x, V.y, V.z, Math.sin(h) * v + (Math.random() - 0.5) * sp, Math.random() * sp * 0.6, -Math.cos(h) * v + (Math.random() - 0.5) * sp, 0.05 + Math.random() * 0.09, 0.3 + Math.random() * 0.4, 5, 2.4, 0.7, 1, { fall: 14, drag: 0.8 }); }

  // ---- cars and air ----
  put(car, s, x, yaw, pitch, roll) { const c = this.c, h = c.heading(s) + yaw; c.place(s, x, 0.01, car.group.position); car.group.rotation.set(Math.atan(c.slope(s)), -h, 0, "YXZ"); car.tilt.rotation.set(-pitch, 0, roll); car.group.updateMatrixWorld(true); }
  pose(dt) {
    const p = this.me; this.put(this.car, p.s, p.x, p.va + (p.psi - p.va) * 1.5, p.pitch, p.roll); this.car.animate(dt, { v: p.v, steer: clamp(p.steer * 0.8 - (p.psi - p.va) * 1.5 + this.c.curve(p.s) * 5, -1, 1) * (this.state === "count" ? 1 : 0.7), brake: p.brk, boost: p.on, lock: p.brk > 0.95 && p.slide > 0.5 ? 0.6 : 0 }); this.car.group.visible = true;
    for (const r of this.rivals) { this.put(r.car, r.s, r.x, r.va, r.pitch, r.roll); r.car.animate(dt, { v: r.v, steer: r.steer, brake: r.brk, boost: r.on }); r.car.group.visible = Math.abs(gap(r.s, p.s, this.c.length)) < 420; }
    if (this.ghost) { const g = this.ghost, d = g.d, k = clamp(this.clock * 10, 0, d.length / 3 - 1.001), i = Math.floor(k) * 3, t = k % 1, at = (j) => lerp(d[i + j], d[i + 3 + j], t); this.put(g.car, at(0), at(1), at(2), 0, 0); g.car.group.visible = this.state === "race" && this.clock > 0 && Math.abs(at(0) - p.s) > 5; g.car.animate(dt, { v: 40 }); }
    const h = this.c.heading(p.s) + p.va; U.uBeam.value.set(this.car.group.position.x, this.car.group.position.z, 0, 0); U.uBeamDir.value.set(Math.sin(h), -Math.cos(h)); U.uCar.value.set(((p.s % this.c.length) + this.c.length) % this.c.length, p.v, 0, 0); U.uGuide.value = damp(U.uGuide.value, save.help && (this.state === "race" || this.state === "count") ? 1 : 0, 5, dt);
  }
  particles(dt) {
    const p = this.me, h = this.c.heading(p.s), low = this.level ? 1 : 0.4; if (p.slide > 0.25 || (p.brk > 0.8 && p.v > 30 && Math.random() < 0.3) || (this.state === "race" && this.clock < 1.2)) for (const k of [-1, 1]) if (Math.random() < dt * 45 * low * Math.max(0.35, p.slide)) { this.car.at(k * 0.86, 0.1, 1.7, V); this.smoke.add(V.x, V.y, V.z, Math.sin(h) * p.v * 0.25 + (Math.random() - 0.5) * 2, 0.7 + Math.random(), -Math.cos(h) * p.v * 0.25 + (Math.random() - 0.5) * 2, 0.5, 0.9, 0.7, 0.72, 0.74, 0.2, { grow: 3.2, drag: 1.6 }); }
    if (p.on > 0.3 && Math.random() < dt * 50 * low) { this.car.at((Math.random() - 0.5) * 0.9, 0.12, 2.3, V); this.sparks.add(V.x, V.y, V.z, Math.sin(h) * p.v * 0.5 + (Math.random() - 0.5) * 3, Math.random() * 3, -Math.cos(h) * p.v * 0.5 + (Math.random() - 0.5) * 3, 0.07, 0.35, 0.8, 4, 2, 1, { fall: 9 }); }
    const F = this.time * 60; if (Math.floor(F / 3) !== this.fT) { this.fT = Math.floor(F / 3); const lx = LAKE.e, lz = -LAKE.n; if (Math.hypot(this.cam.position.x - lx, this.cam.position.z - lz) < 330) for (let i = 0; i < 2; i++) this.smoke.add(lx, this.world.lakeY + 0.5, lz, (Math.random() - 0.5) * 3, 12 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.7, 2.4, 0.85, 0.92, 0.96, 0.4, { grow: 1.1, fall: 10 }); }
    const S = this.streaks.u; S.uVel.value.set(-Math.sin(h) * p.v, 0, Math.cos(h) * p.v).multiplyScalar(-1.2); S.uAmt.value = save.calm ? 0 : clamp((p.v - 25) / 45, 0, 1); S.uSize.value = 0.012; S.uCol.value.set(TIMES[save.time].fogSun).multiplyScalar(0.8); S.uDrift.value.x = (this.time * 0.6) % 76; this.sparks.update(dt, this.H); this.smoke.update(dt, this.H);
  }

  // ---- camera ----
  camera(dt) {
    const p = this.me, c = this.c, k = this.camS, cam = this.cam, menu = this.state === "menu" || this.state === "over", mode = this.garage ? 4 : menu ? 3 : this.state === "count" ? (this.count > 2.6 ? 5 : save.cam) : save.cam, h = c.heading(p.s); this.view = mode; const tall = high() > wide() * 1.05;
    if (this.snap) { k.h = h; k.x = p.x; k.on = 0; this.snap = false; } k.h = damp(k.h, h + p.va * 0.75, 7.5, dt); if (Math.abs(k.h - h) > 1.5) k.h = h; k.on = damp(k.on, p.on, 3, dt); k.shake = damp(k.shake, 0, 4.5, dt); k.a = damp(k.a ?? 0, clamp((p.acc ?? 0) / 20, -1, 1), 4, dt);
    const g = this.car.group.position, rush = clamp((p.v - 15) / 50, 0, 1), sh = (save.calm ? 0 : 1) * (k.shake * 0.16 + p.off * 0.03 + rush * rush * 0.007 + p.on * 0.01), n = (q) => Math.sin(this.time * q) * 0.6 + Math.sin(this.time * q * 1.7 + 2) * 0.4, dir = (a, d, y) => V.set(g.x + Math.sin(a) * d, g.y + y, g.z - Math.cos(a) * d); let fov = 60, roll = 0; cam.up.set(0, 1, 0);
    if (mode === 0) { const back = 6.3 + k.a * 0.5 + rush * 0.5 + (tall ? 1.6 : 0); dir(k.h, -back, 2.15 + (tall ? 0.7 : 0)); LOOK.set(g.x + Math.sin(k.h + p.va * 0.2) * 14, g.y + 0.9, g.z - Math.cos(k.h + p.va * 0.2) * 14); fov = 57 + rush * 15 + k.on * 9 + (tall ? 9 : 0); roll = p.roll * 0.5; }
    else if (mode === 1) { this.car.at(0, 0.81, 0.02, V); const a = h + p.va + clamp(p.steer * 0.05, -0.06, 0.06); LOOK.set(V.x + Math.sin(a) * 20, V.y - 0.9 + c.slope(p.s) * 20, V.z - Math.cos(a) * 20); fov = 66 + rush * 12 + k.on * 9 + (tall ? 10 : 0); roll = p.roll * 1.2; }
    else if (mode === 2) { dir(k.h, -15 - rush * 5, 11 + rush * 2); LOOK.set(g.x + Math.sin(k.h) * 13, g.y, g.z - Math.cos(k.h) * 13); fov = 52 + (tall ? 12 : 0); }
    else if (mode === 4) { const a = this.time * 0.35 + 0.8; dir(h + a, wide() > 720 ? 8.6 : 6.6, 1.7); LOOK.set(g.x, g.y + 0.45, g.z); fov = 46 + (tall ? 16 : 0); if (wide() > 720) { const q = (380 / high()) * 3.65; LOOK.x -= Math.cos(h + a) * q; LOOK.z -= Math.sin(h + a) * q; } else LOOK.y -= 0.9; }
    else if (mode === 5) { const a = 0.7 + (4.6 - this.count) * 0.25; dir(h - a, 8.5, 1.1 + (4.6 - this.count) * 0.5); LOOK.set(g.x, g.y + 0.8, g.z); fov = 52; }
    else { const T = 7.5, i = Math.floor(this.time / T), u = (this.time % T) / T, w = i % 4; // the menu and the slow-down lap: four camera cars in turn
      if (w === 0) { dir(h + 2.75 + u * 0.3, 7.4, 1.15); LOOK.set(g.x, g.y + 1.6, g.z); fov = 50; } else if (w === 1) { dir(h + 0.35 - u * 0.3, 9.5, 1.5 + u); LOOK.set(g.x, g.y + 1.1, g.z); fov = 46; } else if (w === 2) { dir(h - 2.4, 17, 9 - u * 2.5); LOOK.set(g.x + Math.sin(h) * 6, g.y + 2, g.z - Math.cos(h) * 6); fov = 55; } else { dir(h - 1.25 - u * 0.5, 6.4, 0.75 + u * 0.5); LOOK.set(g.x, g.y + 0.9, g.z); fov = 54; } if (tall) fov += 14; }
    c.near(V.x, V.z); cam.position.copy(V); if (sh) { cam.position.x += n(47) * sh; cam.position.y += n(53) * sh; } const floor = this.world.y(V.x, V.z) + 0.5; if (cam.position.y < floor) cam.position.y = floor; cam.lookAt(LOOK); cam.rotateZ(-roll + n(41) * sh * 0.12); k.fov = this.lastMode === mode ? damp(k.fov, fov, 5, dt) : fov; this.lastMode = mode; cam.fov = k.fov; cam.near = mode === 1 ? 0.06 : 0.2; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    LOOK.project(cam); this.focus.set(clamp(LOOK.x * 0.5 + 0.5, 0.2, 0.8), clamp(LOOK.y * 0.5 + 0.5, 0.25, 0.75));
  }
  draw() { const F = this.post.final.uniforms, f = this.fx, t = TIMES[save.time]; F.uFocus.value.copy(this.focus); F.uBlur.value = f.blur * (this.state === "menu" || this.view === 5 ? 0.25 : 1); F.uAb.value = save.calm ? 0 : this.me.on * 0.35 + this.camS.shake * 0.4; F.uFlash.value = f.flash; F.uHurt.value = f.hurt; F.uTime.value = this.time % 10; F.uGrade.value.set(...t.grade); F.uRayCol.value.copy(U.uSunCol.value).multiplyScalar(t.night > 0.9 ? 0.1 : 0.4); F.uBloom.value = t.night > 0.9 ? 1.15 : 0.8; this.r.info.reset(); this.post.render(this.scene, this.cam, SUN_DIR); }

  // ---- display ----
  say(t) { const e = $("say"); e.textContent = t; e.classList.remove("go"); void e.offsetWidth; e.classList.add("go"); }
  pop(t) { const b = $("pop"), e = document.createElement("p"); e.textContent = t; b.append(e); while (b.children.length > 2) b.firstChild.remove(); setTimeout(() => e.remove(), 1400); }
  drawMap() { const c = this.c, m = $("map"); let d = "", x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < c.N; i += 6) { const x = c.X[i], y = c.Z[i]; d += (i ? "L" : "M") + x.toFixed(0) + " " + y.toFixed(0); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } m.setAttribute("viewBox", `${x0 - 30} ${y0 - 30} ${x1 - x0 + 60} ${y1 - y0 + 60}`); for (const k of ["a", "b"]) { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d + "Z"); p.setAttribute("class", k); m.append(p); } $("cells").replaceChildren(...Array.from({ length: 20 }, () => document.createElement("i"))); }
  hud(force) {
    const p = this.me, set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }; set("speed", String(Math.round(p.v * (save.kmh ? 3.6 : 2.237)))); set("unit", save.kmh ? "km/h" : "mph"); set("clock", fmt(this.clock)); set("place", String(this.place)); set("lap", this.trial ? "Time trial" : `Lap ${clamp(this.lap + 1, 1, this.laps)} of ${this.laps}`);
    const n = Math.ceil(p.charge / 5); if (n !== this.cellN || force) { this.cellN = n; [...$("cells").children].forEach((e, i) => e.classList.toggle("on", i < n)); } const D = $("dash"), m = p.on > 0.3 ? "use" : p.regen > 4 ? "in" : p.charge < 15 ? "low" : ""; if (D.className !== m) D.className = m; set("mode", p.on > 0.3 ? "Boost" : p.regen > 4 ? "Recharging" : p.tow ? "Slipstream" : "Battery " + Math.round(p.charge) + "%");
    [...this.rivals, p].forEach((r, i) => { this.c.place(r.s, r.x, 0, V); const d = this.dots[i]; d.setAttribute("cx", V.x.toFixed(0)); d.setAttribute("cy", V.z.toFixed(0)); });
  }
  ui() {
    $("times").replaceChildren(...TIMES.map((t, i) => { const e = document.createElement("button"), b = document.createElement("b"), s = document.createElement("span"); e.type = "button"; e.setAttribute("aria-pressed", i === save.time); b.textContent = t.name; s.textContent = t.note; e.append(b, s); e.onclick = () => { if (save.time === i) return; sound.start(); sound.play("tap"); this.setTime(i); this.ui(); }; return e; }));
    $("laps").replaceChildren(...LAPS.map((n) => { const e = document.createElement("button"); e.type = "button"; e.setAttribute("aria-pressed", n === save.laps); e.textContent = n + (n === 1 ? " lap" : " laps"); e.onclick = () => { save.laps = n; keep(); sound.start(); sound.play("tap"); this.ui(); }; return e; })); $("t-best").textContent = save.best.lap ? "Best " + fmt(save.best.lap) : "One flying lap";
    $("g-list").replaceChildren(...LIVERIES.map((l) => { const e = document.createElement("button"), i = document.createElement("i"), n = document.createElement("span"); e.type = "button"; e.setAttribute("aria-pressed", l.id === save.livery); i.style.background = `linear-gradient(115deg,${l.main} 62%,${l.trim} 62% 82%,${l.dark} 82%)`; n.textContent = l.name; e.append(i, n); e.onclick = () => { save.livery = l.id; keep(); sound.play("tap"); this.makeCar(); this.ui(); }; return e; }));
  }
  showGarage(v) { this.garage = v; box.dataset.state = v ? "garage" : "menu"; if (v) { this.was = this.me.v; $("g-num").value = save.number; } }
  // ---- input ----
  readInput() {
    const i = this.inp, K = this.keys, on = (...c) => c.some((k) => K[k]); let x = (on("ArrowRight", "KeyD") ? 1 : 0) - (on("ArrowLeft", "KeyA") ? 1 : 0), gas = on("ArrowUp", "KeyW") ? 1 : 0, br = on("ArrowDown", "KeyS") || this.tBrake ? 1 : 0, b = on("Space", "ShiftLeft", "ShiftRight") || this.tBoost;
    if (this.stick.on) x = this.stick.x; const pads = navigator.getGamepads?.() ?? []; for (const g of pads) if (g?.connected) { const a = g.axes[0] || 0, B = g.buttons; if (Math.abs(a) > 0.1) x = Math.sign(a) * Math.pow(Math.abs(a), 1.3); gas = Math.max(gas, B[7]?.value || 0); br = Math.max(br, B[6]?.value || 0); b ||= B[0]?.pressed || B[5]?.pressed; if (B[3]?.pressed && !this.padY) this.nextCam(); this.padY = B[3]?.pressed; break; }
    if (this.tBoost || b) gas = 1; if ((save.auto || this.stick.on || this.touched) && !br) gas = 1; i.x = clamp(x, -1, 1); i.gas = gas; i.brake = br; i.boost = !!b;
  }
  nextCam() { save.cam = (save.cam + 1) % 3; $("s-cam").value = save.cam; keep(); this.pop(["Chase camera", "Onboard camera", "Helicopter camera"][save.cam]); }
  bind() {
    this.off = new AbortController(); const { signal } = this.off, game = () => this.state === "race" || this.state === "count";
    addEventListener("keydown", (e) => { if (e.metaKey || e.ctrlKey || e.altKey || $("sheet").open) return; if (game()) { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); this.keys[e.code] = true; if (e.repeat) return; if (e.code === "KeyC") this.nextCam(); if (e.code === "KeyP" || e.code === "Escape") this.pause(true); if (e.code === "KeyM") this.toggle("sound"); } else if (this.state === "pause" && !e.repeat && (e.code === "KeyP" || e.code === "Escape")) this.pause(false); else if (this.garage && e.code === "Escape") this.showGarage(false); }, { signal });
    addEventListener("keyup", (e) => (this.keys[e.code] = false), { signal }); const lost = () => { this.keys = {}; this.stick.on = false; $("stick").hidden = true; this.tBoost = this.tBrake = false; this.pause(true); }; addEventListener("blur", lost, { signal }); document.addEventListener("visibilitychange", () => document.hidden && lost(), { signal });
    const v = $("view"), R = 62; v.addEventListener("pointerdown", (e) => { if (!game()) return; if (e.pointerType !== "mouse") this.touched = true; this.stick = { on: true, id: e.pointerId, ox: e.clientX, x: 0 }; try { v.setPointerCapture(e.pointerId); } catch {} const k = $("stick"), at = v.getBoundingClientRect(); k.hidden = false; k.style.left = e.clientX - at.left + "px"; k.style.top = e.clientY - at.top + "px"; k.firstElementChild.style.transform = ""; });
    v.addEventListener("pointermove", (e) => { const s = this.stick; if (!s.on || e.pointerId !== s.id) return; const d = clamp((e.clientX - s.ox) / R, -1, 1); if (Math.abs(e.clientX - s.ox) > R) s.ox = e.clientX - Math.sign(d) * R; s.x = Math.sign(d) * Math.pow(Math.abs(d), 1.25); $("stick").firstElementChild.style.transform = `translateX(${d * 42}px)`; }); const up = (e) => { if (this.stick.on && e.pointerId === this.stick.id) { this.stick = { on: false, x: 0 }; $("stick").hidden = true; } }; v.addEventListener("pointerup", up); v.addEventListener("pointercancel", up); v.addEventListener("contextmenu", (e) => e.preventDefault());
    const hold = (id, key) => { const b = $(id); b.addEventListener("pointerdown", (e) => { e.preventDefault(); this.touched = true; this[key] = true; try { b.setPointerCapture(e.pointerId); } catch {} }); for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, () => (this[key] = false)); b.addEventListener("contextmenu", (e) => e.preventDefault()); }; hold("t-boost", "tBoost"); hold("t-brake", "tBrake");
    const click = (id, f) => $(id).addEventListener("click", () => { sound.start(); sound.play("tap"); f(); }); click("race", () => this.begin(false)); click("trial", () => this.begin(true)); click("again", () => this.begin(this.trial)); click("home", () => this.menu()); click("quit", () => { sound.hush(false); this.menu(); }); click("restart", () => { sound.hush(false); this.begin(this.trial); }); click("resume", () => this.pause(false)); click("b-pause", () => this.pause(true)); click("b-cam", () => this.nextCam()); click("b-garage", () => this.showGarage(true)); click("g-back", () => this.showGarage(false)); click("settings", () => $("sheet").showModal()); click("p-settings", () => $("sheet").showModal()); click("s-close", () => $("sheet").close()); click("exit", () => host.exit()); click("full", () => host.setFull(!this.full)); click("share", () => host.say(this.brag)); $("exit").hidden = !host.exit; $("share").hidden = !host.say; this.setFull(false);
    $("g-num").addEventListener("input", (e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); if (n >= 1 && n <= 99) { save.number = n; keep(); this.makeCar(); } });
    for (const n of ["sound", "music", "calm", "help", "auto", "kmh"]) { $("s-" + n).checked = save[n]; $("s-" + n).addEventListener("change", (e) => { save[n] = e.target.checked; keep(); this.apply(n); }); }
    for (const n of ["cam", "hard"]) { $("s-" + n).value = String(save[n]); $("s-" + n).addEventListener("change", (e) => { save[n] = +e.target.value; keep(); }); } $("s-quality").value = String(save.quality); $("s-quality").addEventListener("change", (e) => { save.quality = +e.target.value; keep(); this.auto = save.quality < 0; this.fps30 = false; if (!this.auto) this.setLevel(save.quality); });
  }
  apply(n) { if (n === "sound") sound.setOn(save.sound); if (n === "music") sound.setMusic(save.music); }
  toggle(n) { save[n] = !save[n]; $("s-" + n).checked = save[n]; keep(); this.apply(n); this.pop(save[n] ? "Sound on" : "Sound off"); }
  setFull(on) { this.full = on; $("full").hidden = !host.setFull; $("full").textContent = on ? "Exit full screen" : "Full screen"; }
  destroy() { if (this.gone) return; this.gone = true; this.off.abort(); this.sizer.disconnect(); sound.ac?.close().catch(() => {}); sound.ac = null; this.r.dispose(); this.r.forceContextLoss(); }
}

/**
 * Puts the game in `el`, which decides its size, and returns { destroy, setFull }. What `page` may offer, all optional:
 * fonts ([family, weight, bytes or "url(...)"] rows), saved and save(data), best(score), exit(), say(text), setFull(on), failed(error).
 */
export function mount(el, page = {}) {
  host = page; load(); root = el.shadowRoot || el.attachShadow({ mode: "open" }); const style = document.createElement("style"); style.textContent = CSS; box = document.createElement("div"); box.id = "cg"; box.dataset.state = "load"; box.innerHTML = HTML; root.replaceChildren(style, box);
  const faces = (host.fonts || []).map(([family, weight, src]) => { const f = new FontFace(family, src, { weight }); document.fonts.add(f); return f.load().catch(() => {}); }); sound = new Sound(); sound.on = save.sound; sound.music = save.music; let game = null, gone = false, full = false;
  // The signs are painted with the lettering, so wait for it, but never long.
  Promise.race([Promise.all(faces), new Promise((r) => setTimeout(r, 2500))]).then(() => setTimeout(() => {
    if (gone) return; try { game = new Game(); game.setFull(full); if (params.has("debug")) window.game = game; $("load").remove(); requestAnimationFrame((t) => game.frame(t)); }
    catch (e) { console.error(e); if (host.failed) host.failed(e); else $("load").querySelector("p").textContent = "Campus Grand Prix needs WebGL 2, and this browser did not start it. Try a current Chrome, Edge, Firefox or Safari with hardware acceleration on."; }
  }, 30));
  return { destroy() { gone = true; game?.destroy(); root.replaceChildren(); }, setFull(on) { full = on; game?.setFull(on); } };
}
