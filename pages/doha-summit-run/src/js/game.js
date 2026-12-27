// The run itself: moving, jumping, colliding, collecting, the camera and the screens around it.
import * as THREE from "three";
import { U, Geo, Pool, FX } from "./kit.js";
import { falconBody, falconWing, horn } from "./models.js";
import { paintAtlas } from "./atlas.js";
import { City, BUILDINGS } from "./city.js";
import { Crowd } from "./people.js";
import { Track, LANE } from "./track.js";
import { Sound } from "./audio.js";
import { KIND, INK, ROUTE, TEXT, LEN, FINISH, districtAt } from "./route.js";
import { clamp, damp, lerp } from "./util.js";
import { CSS, HTML } from "./ui.js";

const KEY = TEXT.key;
const RUNNERS = [{ skin: "#c98d5f", hair: "#ffffff", top: "#ffffff", legs: "#ffffff", cut: 4, shoe: "#7a4c2a", robe: true }, { skin: "#e3a878", hair: "#5a2a4a", top: "#1d1922", legs: "#1d1922", cut: 5, shoe: "#ffc83d", robe: true }, { skin: "#5d3620", hair: "#1a1a20", top: "#ff6a5a", legs: "#2b3358", cut: 3, shoe: "#ffffff", sleeve: true }];
/** Who waves with the runner in the menu. */
const FRIENDS = [{ top: "#1fc7b6", legs: "#2b3358", cut: 1, hair: "#2a1a14", skin: "#f0b98e" }, { top: "#ffffff", legs: "#ffffff", cut: 4, hair: "#ffffff", skin: "#b97a4c", robe: true }, { top: "#1d1922", legs: "#1d1922", cut: 5, hair: "#1d1922", skin: "#e3a878", robe: true }, { top: "#ffc83d", legs: "#4c6a9a", cut: 0, hair: "#6b3d1e", skin: "#f6c9a4" }, { top: "#8a1538", legs: "#3b3b46", cut: 2, hair: "#1a1a20", skin: "#8a5532", sleeve: true }];
const phone = () => matchMedia("(pointer: coarse)").matches;

/** Builds the game in `root`, a <div id="game"> in the shadow root `shadow`. `host` is what the page around it offers (mount, below). */
async function create(shadow, root, host, life) {
const $ = (id) => shadow.getElementById(id), all = (q) => shadow.querySelectorAll(q);
let save = { best: 0, far: 0, runner: 0, sound: true, music: true, calm: matchMedia("(prefers-reduced-motion: reduce)").matches, q: -1 };
try { save = { ...save, ...(host.saved ?? JSON.parse(localStorage.getItem(KEY) || "{}")) }; } catch { /* no storage here: play without saving */ }
if (!RUNNERS[save.runner]) save.runner = 0;
const store = () => { host.save?.(save); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* as above */ } };

const gl = new THREE.WebGLRenderer({ canvas: $("view"), antialias: devicePixelRatio < 2, powerPreference: "high-performance" });
life.end = () => { gl.dispose(); gl.forceContextLoss(); };
gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
await paintAtlas(); if (life.gone) return null;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.3, 1500), sound = new Sound(), city = new City(scene), crowd = new Crowd(scene, 34), track = new Track(scene, crowd);
const bits = new Pool(scene, new Geo().box(0, -0.06, 0, 0.16, 0.12, 0.02, "#fff", FX.TINT), 240, { grey: false }); let paper = [];
const blob = new Pool(scene, (() => { const g = new Geo(); g.cyl(0, 0, 0, 0.42, 0.42, 0.012, "#0a0a14", 0, 14); return g; })(), 1, { grey: false });
sound.on = save.sound; sound.music = save.music;

const G = { state: "menu", time: 0, d: 0, x: 0, y: 0, vy: 0, lane: 1, from: 1, support: 0, v: 0, slide: 0, phase: 0, score: 0, slots: [0, 0, 0], sets: 0, met: 0, crew: [], safe: 0, bump: 0, fever: 0, magnet: 0, fly: 0, vib: 1, shake: 0, chain: 0, chainT: 0, count: 0, endT: 0, trail: [], endless: false, dist: -1, audience: [] };
const bird = new Pool(scene, falconBody(), 1, { grey: false, cast: true }), wings = new Pool(scene, falconWing(), 2, { grey: false, cast: true }), crown = new Pool(scene, horn(), 1, { grey: false });
for (const [p, n] of [[bird, 1], [wings, 2], [crown, 1]]) p.mesh.count = n;
let hero = -1, brag = "", full = false;
const mult = () => Math.min(5, 1 + Math.floor(G.sets / 3)), popped = [];
const pop = (msg, cls = "") => { const p = document.createElement("p"); p.textContent = msg; p.className = cls; $("pop").append(p); popped.push(p); if (popped.length > 3) popped.shift().remove(); setTimeout(() => p.remove(), 1400); };
const say = (msg, small = "") => { const e = $("say"); e.replaceChildren(msg, Object.assign(document.createElement("small"), { textContent: small })); e.classList.remove("go"); void e.offsetWidth; e.classList.add("go"); };
function show(state) { G.state = state; root.dataset.state = state; }
function setHero() { if (hero >= 0) crowd.remove(hero); hero = crowd.add(RUNNERS[save.runner]); all("#runners button").forEach((b, i) => b.setAttribute("aria-pressed", i === save.runner)); }
function clearPeople() { for (const c of G.crew) crowd.remove(c.who); for (const a of G.audience) crowd.remove(a.who); G.crew = []; G.audience = []; }
function clearPaper() { bits.clear(); paper = []; }

function menu() {
  root.classList.remove("opening", "under");  show("menu"); clearPeople(); clearPaper(); const at = LEN * 3 + 128; track.reset(7, true, 1e8); city.reset(11, false); city.cur = { [-1]: at - 40, [1]: at - 40 }; city.fur = Math.floor((at - 60) / 6) * 6; city.cell = Math.floor((at - 60) / 12) * 12; city.big = 2; city.look(at, 1);
  Object.assign(G, { d: at, x: 0, y: 0, vib: 1, fever: 0, magnet: 0, fly: 0, v: 0 }); colour(1, false); U.uDust.value = 0; root.classList.remove("fever"); setHero(); for (let i = 0; i < 5; i++) G.crew.push({ who: crowd.add(FRIENDS[i]), off: i }); $("best").textContent = save.best ? `Best run ${save.best.toLocaleString("en-GB")}` : ""; $("best2").textContent = save.far ? `Furthest ${save.far.toLocaleString("en-GB")} m` : "No finish line"; route(0); snap();
}
function start(endless) {
  sound.start(); sound.play("tap"); clearPeople(); clearPaper(); const seed = Math.floor(Math.random() * 1e9); G.endless = endless; city.reset(seed, endless); track.reset(seed ^ 0x55, endless); setHero();
  Object.assign(G, { d: 0, x: 0, y: 0, vy: 0, lane: 1, from: 1, support: 0, v: 0, slide: 0, score: 0, slots: [0, 0, 0], sets: 0, met: 0, safe: 0, bump: 0, fever: 0, magnet: 0, fly: 0, shake: 0, chain: 0, count: G.opened ? 3.2 : 4.6, endT: 0, trail: [], dist: -1, landed: false }); colour(0.12, false); U.uDust.value = 0.88;
  for (let i = 0; i < 3; i++) join(crowd.add()); root.classList.remove("fever"); G.opened = true; root.classList.remove("under"); root.classList.add("opening"); $("say").classList.remove("go"); route(0); hud(true); show("run"); snap(); $("hint").classList.remove("off");
}
const join = (who) => { if (who >= 0) G.crew.push({ who, x: null, k: 0 }); };
function colour(v, wave = true) { v = clamp(v, 0.05, 1); const u = U.uVib.value; if (wave && v > G.vib) { u.y = G.vib; u.x = v; u.z = 1; } else { u.x = u.y = v; u.z = -1e6; } G.vib = v; }
function snap() { G.cx = null; }

/* the route, drawn as a line with stops */
const stops = ROUTE.map((r) => r.name); $("route").innerHTML = `<i id="done"></i>${stops.map((s, i) => `<b style="left:${i * 20}%" data-s="${s}"></b>`).join("")}<u id="me"></u>`;
function route(d) { const p = G.endless ? ((d / LEN) % 5) / 5 : clamp(d / FINISH, 0, 1) , q = G.endless ? p : d < LEN * 5 ? d / LEN / 5 : 1; $("done").style.width = $("me").style.left = clamp(q, 0, 1) * 100 + "%"; }

/* controls */
const off = new AbortController(), { signal } = off;
function move(dir) { if (G.state !== "run") return; const to = clamp(G.lane + dir, 0, 2); if (to === G.lane) return; G.from = G.lane; G.lane = to; sound.play("lane"); }
function jump() { if (G.state !== "run" || G.count > 0.9 || G.fly > 0) return; if (G.y - G.support < 0.12) { G.vy = 10.6; G.slide = 0; sound.play("jump"); } else G.want = 0.16; }
function duck() { if (G.state !== "run" || G.fly > 0) return; if (G.y - G.support > 0.15) G.vy = Math.min(G.vy, -17); G.slide = 0.72; sound.play("slide"); }
const pause = (on) => { if (on && G.state === "run") { show("pause"); sound.hush(true); $("resume").focus(); } else if (!on && G.state === "pause") { show("run"); sound.hush(false); } };
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase(); if ($("sheet").open || e.repeat || e.ctrlKey || e.metaKey) return; const m = { arrowleft: () => move(-1), a: () => move(-1), arrowright: () => move(1), d: () => move(1), arrowup: jump, w: jump, " ": jump, arrowdown: duck, s: duck }[k];
  if (m && G.state === "run") { e.preventDefault(); m(); } else if (k === "p" || k === "escape") pause(G.state === "run"); else if (k === "m") { save.sound = !save.sound; sound.setOn(save.sound); store(); }
}, { signal });
let sw = null; const V = $("view"); V.addEventListener("pointerdown", (e) => { sw = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { V.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } });
V.addEventListener("pointermove", (e) => { if (!sw || e.pointerId !== sw.id) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return; if (Math.abs(dx) > Math.abs(dy)) { if (!sw.used || Math.abs(dx) > 70) { move(Math.sign(dx)); sw = { ...sw, x: e.clientX, y: e.clientY, used: 1 }; } } else if (!sw.used || Math.abs(dy) > 60) { dy < 0 ? jump() : duck(); sw = { ...sw, x: e.clientX, y: e.clientY, used: 1 }; } });
for (const n of ["pointerup", "pointercancel"]) V.addEventListener(n, () => { sw = null; });
document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(true); sound.hush(true); } else if (G.state !== "pause") sound.hush(false); }, { signal });
const on = (id, f) => $(id).addEventListener("click", f); on("play", () => start(false)); on("endless", () => start(true)); on("b-pause", () => pause(true)); on("resume", () => pause(false)); on("restart", () => { sound.hush(false); start(G.endless); }); on("quit", () => { sound.hush(false); menu(); }); on("again", () => start(G.endless)); on("home", () => { sound.play("tap"); menu(); }); on("exit", () => host.exit()); on("full", () => host.setFull(!full)); on("share", () => host.say(brag));
$("exit").hidden = !host.exit; $("full").hidden = !host.setFull; $("share").hidden = !host.say;
if (host.links) $("link").replaceWith(Object.assign(document.createElement("a"), { href: TEXT.site, target: "_blank", rel: "noopener", textContent: `Visit ${TEXT.siteName}` }));
for (const id of ["settings", "p-settings"]) on(id, () => { $("s-sound").checked = save.sound; $("s-music").checked = save.music; $("s-calm").checked = save.calm; $("s-q").value = save.q; $("sheet").showModal(); }); on("s-close", () => $("sheet").close());
$("s-sound").onchange = (e) => { save.sound = e.target.checked; sound.setOn(save.sound); store(); }; $("s-music").onchange = (e) => { save.music = e.target.checked; sound.setMusic(save.music); store(); }; $("s-calm").onchange = (e) => { save.calm = e.target.checked; store(); }; $("s-q").onchange = (e) => { save.q = +e.target.value; store(); quality(save.q < 0 ? phone() ? 1 : 2 : save.q); };
all("#runners button").forEach((b, i) => b.addEventListener("click", () => { save.runner = i; store(); setHero(); sound.start(); sound.play("tap"); }));

/* paper confetti */
function burst(d, x, y, n, power = 6) { for (let i = 0; i < n; i++) { const c = [...KIND.map((k) => k.color), "#ffffff"][i % 4], s = bits.spawn(d, x, y, 0, c, 0, 1); if (s < 0) return; const a = Math.random() * 6.28, r = Math.random(); paper.push({ s, d, x, y, vx: Math.cos(a) * power * r, vd: Math.sin(a) * power * r + G.v * 0.75, vy: power * (0.6 + Math.random() * 0.8), a, life: 1.6 + Math.random() }); } }
function flutter(dt) { for (const p of paper) { p.life -= dt; p.vy = Math.max(p.vy - 14 * dt, -2.6); p.vx *= 1 - dt; p.vd *= 1 - dt * 1.4; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.d += p.vd * dt; p.a += dt * 9; bits.set(p.s, p.d, p.x, p.y, p.a, 1, 1, p.a * 1.3, p.a * 0.7); if (p.life < 0) bits.drop(p.s); } paper = paper.filter((p) => p.life >= 0); }

function hit(e) {
  G.safe = 1.9; G.shake = save.calm ? 0 : 0.5; G.v *= 0.55; G.chain = 0; sound.play("hit"); burst(G.d + 0.5, G.x, G.y + 1, 10); if (!["bus", "cab", "suv", "ramp"].includes(e.t)) track.fling(e);
  if (!G.crew.length) { G.v = 0; return over(); }
  for (let i = 0; i < 2 && G.crew.length; i++) { const c = G.crew.pop(); crowd.remove(c.who); } colour(G.vib - 0.1, false); pop(TEXT.caught, "bad"); hud(true);
  if (["bus", "cab", "suv"].includes(e.t)) { const clear = [0, 1, 2].filter((l) => l !== G.lane && !track.items.some((o) => o.solid && !o.gone && Math.abs(o.x - (l - 1) * LANE) < 1 && o.d + o.solid.hl > G.d - 1 && o.d - o.solid.hl < G.d + 14)).sort((a, b) => Math.abs(a - G.lane) - Math.abs(b - G.lane)); if (clear.length) { G.from = G.lane = clear[0]; } }
}
function take(e) {
  if (e.token) { const k = e.k; track.drop(e); G.chain = G.chainT > 0 ? G.chain + 1 : 0; G.chainT = 0.7; sound.play("coin", k * 16 + (G.chain % 6)); G.score += 10 * mult() * (G.fever > 0 ? 2 : 1); if (!G.slots[k]) { G.slots[k] = 1; track.want = [0, 1, 2].filter((i) => !G.slots[i]); if (G.slots.every(Boolean)) complete(); hud(true); } }
  else if (e.power) { const t = e.t; track.drop(e); sound.play("power"); burst(e.d, e.x, 1.4, 12); if (t === "badge") { G.magnet = 8; pop(TEXT.badge, "gold"); } else { G.fly = 6; G.slide = 0; pop(TEXT.lift, "gold"); track.sky(G.d, G.v * 5.6); } }
  else { e.joined = true; track.drop(e); G.met++; G.score += 50 * mult(); join(e.who); sound.play("friend", G.met); burst(e.d, e.x, 1.6, 8, 4); if (G.met % 5 === 1 || G.met < 4) pop(TEXT.met[G.met % 3], "cool"); hud(true); }
}
function complete() {
  const m = mult(); G.sets++; G.slots = [0, 0, 0]; track.want = [0, 1, 2]; G.score += 100 * m; colour(G.vib + 0.11); sound.play("set"); burst(G.d + 1, G.x, G.y + 1.5, 24, 7); const s = $("slots"); s.classList.remove("done"); void s.offsetWidth; s.classList.add("done");
  if (G.sets % 5 === 0) { G.fever = 7; root.classList.add("fever"); sound.play("fever"); say(TEXT.fever, TEXT.feverSub); } else pop(mult() > m ? `${TEXT.set(G.sets)}, score x${mult()}` : TEXT.set(G.sets), "gold");
}
function results(title, sub) {
  $("o-title").textContent = title; $("o-sub").textContent = sub; const rows = [["Score", Math.round(G.score).toLocaleString("en-GB")], [TEXT.sets, G.sets], ["People met", G.met], [TEXT.colour, Math.round(G.vib * 100) + "%"]]; $("o-rows").innerHTML = rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("");
  const s = Math.round(G.score), first = s > save.best; $("o-best").textContent = first ? "New best score" : `Best ${save.best.toLocaleString("en-GB")}`; if (first) save.best = s; if (G.endless) save.far = Math.max(save.far, Math.round(G.d)); store(); host.best?.(s); brag = TEXT.brag(title === "You made it", Math.round(G.d).toLocaleString("en-GB"), s.toLocaleString("en-GB"), G.met);
}
function over() { const i = districtAt(G.d, G.endless); results("Run over", G.endless ? `You ran ${Math.round(G.d).toLocaleString("en-GB")} m, as far as ${ROUTE[i].name}.` : `You got as far as ${ROUTE[i].name}. ${TEXT.tip}`); sound.play("over"); show("over"); G.endT = 0; root.classList.remove("fever"); G.fever = 0; }
function win() { G.score += 500 + G.crew.length * 100; results("You made it", TEXT.win(TEXT.rate(G.vib), G.crew.length)); sound.play("win"); show("win"); G.endT = 0; root.classList.remove("fever"); G.fever = G.magnet = G.fly = 0; G.lane = 1; }

let last = {};
function hud(force) {
  const put = (id, v) => { if (last[id] !== v || force) { last[id] = v; $(id).textContent = v; } }; put("score", Math.round(G.score).toLocaleString("en-GB")); put("mult", "x" + mult()); put("crew", G.crew.length); put("vib", Math.round(G.vib * 100) + "%"); if (last.v !== G.vib || force) { last.v = G.vib; $("vibbar").style.width = G.vib * 100 + "%"; }
  if (force) { all("#slots span").forEach((s, i) => s.classList.toggle("on", !!G.slots[i])); $("crewbox").classList.toggle("low", G.crew.length < 1); }
  const p = G.fever > 0 ? [TEXT.fever, G.fever / 7] : G.fly > 0 ? [TEXT.lift, G.fly / 6] : G.magnet > 0 ? [TEXT.badgeName, G.magnet / 8] : null; $("power").hidden = !p; if (p) { put("p-name", p[0]); $("p-bar").style.width = p[1] * 100 + "%"; }
}

function run(dt) {
  if (G.count > 0) { const a = Math.ceil(G.count - 0.2); G.count -= dt; const b = Math.ceil(G.count - 0.2); if (a !== b && b >= 0) { if (b > 3) ; else if (b > 0) { say(String(b)); sound.play("count"); } else { root.classList.replace("opening", "under"); say("Go"); sound.play("go"); } } if (G.count > 0.2) return; }
  const top = 15 + 7.5 * (1 - Math.exp(-G.d / 800)) + (G.endless ? Math.min(5, G.d / 1400) : 0) + (G.fever > 0 ? 3 : 0) + (G.fly > 0 ? 4 : 0); G.v = damp(G.v, top, 1.8, dt); const step = G.v * dt; G.d += step; G.score += step * mult() * 0.5; for (const k of ["safe", "bump", "magnet", "slide", "chainT"]) G[k] = Math.max(0, G[k] - dt); if (G.fever > 0 && (G.fever -= dt) <= 0) { root.classList.remove("fever"); G.safe = 1; } const flew = G.fly > 0; if (flew && (G.fly -= dt) <= 0) G.safe = 1.6;
  G.x = damp(G.x, (G.lane - 1) * LANE, 13, dt); let sup = 0;
  for (const e of track.items) {
    if (e.gone || e.fly) continue; const dx = Math.abs(e.x - G.x), dd = e.d - G.d;
    if (e.solid) { const s = e.solid; if (dx > s.hw + 0.26 || Math.abs(dd) > s.hl + 0.25 || G.fly > 0) continue; let h = s.h; if (e.t === "ramp") h = clamp((G.d + 0.25 - (e.d - s.hl)) / (s.hl * 2), 0, 1) * s.h;
      if (s.stand && G.y >= h - 0.6) { sup = Math.max(sup, h); continue; } if (s.low && (G.y < 0.3 && G.slide > 0 || G.y > s.h)) continue; if (G.y >= h - 0.05) continue; if (G.safe > 0 || G.state !== "run") continue;
      if (G.fever > 0) { track.fling(e); burst(e.d, e.x, 1.6, 14, 8); sound.play("smash"); G.score += 40 * mult(); G.shake = save.calm ? 0 : 0.18; continue; }
      if (G.d > e.d - s.hl + 0.9 && G.lane !== G.from && s.hl > 1) { if (!G.bump) { const f = G.from; G.from = G.lane; G.lane = f; G.bump = 0.3; G.shake = save.calm ? 0 : 0.15; sound.play("land"); } continue; } hit(e); if (G.state !== "run") return; }
    else if (e.token) { if (G.magnet > 0 && dd < 15 && dd > -1 && Math.abs(e.y - G.y) < 5) e.pull = true; if (Math.abs(dd) < 1 && dx < 0.95 && Math.abs(e.y - G.y - 0.9) < 1.25) take(e); } else if ((e.power || e.t === "friend") && Math.abs(dd) < 0.9 && dx < 1.15 && G.y < (e.power ? 2.4 : 1.9)) take(e);
  }
  if (Math.abs(G.x - (G.lane - 1) * LANE) < 0.1) G.from = G.lane; G.support = sup; G.want = Math.max(0, (G.want ?? 0) - dt);
  if (G.fly > 0) { G.y = damp(G.y, 10, 3.2, dt); G.vy = 0; } else { G.vy -= (flew ? 12 : 27) * dt; G.y += G.vy * dt; if (G.y <= sup) { if (G.vy < -7) sound.play("land"); G.y = sup; G.vy = 0; if (G.want > 0) { G.want = 0; jump(); } } else if (sup > 0 && G.vy <= 0 && G.y - sup < 0.35) { G.y = sup; G.vy = 0; } }
  track.build(G.d + 150, G.v); const i = districtAt(G.d, G.endless), n = Math.floor(G.d / LEN); if (n !== G.dist && G.d > 42) { G.dist = n; root.classList.remove("under"); if (n < 5 || G.endless) say(ROUTE[i].name, ROUTE[i].zone); else say(ROUTE[5].name, TEXT.ahead); all("#route b").forEach((b, j) => b.classList.toggle("on", j <= i)); } if (G.d > 70) $("hint").classList.add("off");
  if (!G.endless && G.d > FINISH - 150 && !G.audience.length) for (let k = 0; k < 12; k++) { const who = crowd.add(); if (who >= 0) G.audience.push({ who, x: (k % 2 ? 1 : -1) * (6.2 + (k % 3) * 1.2), d: FINISH + 2 + k * 1.8, p: Math.random() * 6 }); } if (!G.endless && G.d >= FINISH) win(); hud(false);
}
function party(dt) { // the end of the run: slow down, turn round, dance
  G.endT += dt; const stop = FINISH + 13; G.x = damp(G.x, 0, 4, dt); G.y = damp(G.y, 0, 9, dt); G.v = Math.max(0, Math.min(G.v, (stop - G.d) * 1.6)); G.d += G.v * dt; if (Math.random() < dt * 9) burst(G.d + 5 + Math.random() * 6, (Math.random() - 0.5) * 16, 8 + Math.random() * 3, 7, 3);
}

const at = new THREE.Vector3(), to = new THREE.Vector3();
function people(dt) {
  const s = G.state, moving = s === "run" && G.count <= 0.2 || s === "win" && G.v > 1.2; G.phase += dt * (moving ? 5.5 + G.v * 0.42 : 5); const air = G.y - G.support > 0.25; let mode = G.fly > 0 ? "fly" : air ? "jump" : G.slide > 0 ? "slide" : moving ? "run" : s === "win" ? "cheer" : s === "menu" ? "wave" : "stand"; if (s === "over") mode = "slide"; const seen = G.safe <= 0 || s !== "run" || Math.floor(G.time * 14) % 2 === 0, turn = s === "menu" ? Math.PI + 0.25 : s === "win" && !moving ? Math.PI : 0; G.yaw = damp(G.yaw ?? turn, turn, 6, dt);
  if (seen) crowd.pose(hero, { x: G.x, y: G.y, d: G.d, yaw: G.yaw, phase: G.phase, mode, size: 1.12, roll: clamp((G.x - (G.lane - 1) * LANE) * 0.12, -0.2, 0.2) }); else crowd.hide(hero); blob.set(0, G.d, G.x, G.support + 0.02, 0, clamp(1.2 - (G.y - G.support) * 0.12, 0.3, 1.2)); 
  const flying = s === "run" && G.fly > 0; for (const p of [bird, wings]) p.mesh.visible = flying; crown.mesh.visible = G.fever > 0 && seen && (mode === "run" || mode === "jump");
  if (flying) { const y = G.y + 3.15 + Math.sin(G.time * 5) * 0.08, f = Math.sin(G.time * 11) * 0.5 + 0.12, up = 0.55; bird.set(0, G.d, G.x, y, 0, 1.5, 1.5, up); wings.set(0, G.d, G.x, y, 0, 1.6, 1.6, up, f); wings.set(1, G.d, G.x, y, Math.PI, 1.6, 1.6, up, f); }
  if (crown.mesh.visible) crown.set(0, G.d + 0.3, G.x, G.y + 2.02 + Math.abs(Math.cos(G.phase)) * 0.1, 0, 1, 1, -0.45);
  if (s === "run") { G.trail.push({ d: G.d, x: G.x, y: G.y, mode }); while (G.trail.length > 3 && G.trail[0].d < G.d - 9) G.trail.shift(); }
  G.crew.forEach((c, i) => {
    const side = i % 2 ? 1 : -1, row = i >> 1; if (s === "menu") { const [x, d, y] = [[-1.7, 1.2, 2.9], [1.9, 1.6, 3.5], [-3.2, 2.6, 2.7], [3.3, 3, 3.6], [0.7, 3.4, 3.2]][i]; crowd.pose(c.who, { x, d: G.d + d, y: 0, yaw: y, phase: G.time * (5 + i) + i, mode: i % 2 ? "cheer" : "wave" }); return; }
    if (i > 11) { crowd.hide(c.who); return; }
    if (i < 6) { const back = 1.25 + row * 1.05; let t = G.trail[0] ?? G; for (let j = G.trail.length - 1; j >= 0; j--) if (G.trail[j].d <= G.d - back) { t = G.trail[j]; break; } const sx = s === "win" ? side * (1.5 + row * 1.1) : t.x + side * 0.68, x = c.x === null ? sx : damp(c.x, sx, 9, dt), y = s === "win" ? 0 : t.y ?? 0; c.x = x; crowd.pose(c.who, { x, y, d: G.d - (s === "win" ? 0.4 + row * 0.6 : back), yaw: s === "win" ? G.yaw : 0, phase: G.phase + i * 1.3, mode: s === "win" ? (moving ? "run" : "cheer") : s === "run" && moving ? t.mode ?? "run" : "stand", size: 0.96 }); }
    else { const k = i - 6, x = side * 6.5; c.x = c.x === null ? x : damp(c.x, x, 4, dt); crowd.pose(c.who, { x: c.x, y: 0, d: G.d + 4.5 - (k >> 1) * 1.7, yaw: s === "win" ? G.yaw : 0, phase: G.phase + i * 1.7, mode: moving ? "run" : s === "win" ? "cheer" : "stand" }); }
  });
  for (const a of G.audience) crowd.pose(a.who, { x: a.x, y: 0, d: a.d, yaw: a.x > 0 ? 2.2 : -2.2, phase: G.time * 8 + a.p, mode: "cheer" }); crowd.flush();
}
function camera(dt) {
  const s = G.state, tall = cam.aspect < 0.8, calm = save.calm; let fov = tall ? 74 : 60;
  if (s === "menu") { const a = calm ? 0 : Math.sin(G.time * 0.22) * 0.5; to.set(tall ? a * 0.5 : -1.3 + a, tall ? 1.75 : 1.55, -G.d + (tall ? 6.2 : 5.0)); at.set(tall ? 0.1 : -1.55, tall ? 2.55 : 2.35, -G.d - 6); fov = tall ? 62 : 52; }
  else if (s === "win") { const k = Math.min(1, G.endT / 2.6); to.set(lerp(G.x * 0.7, tall ? 0 : -2.2, k), lerp(4.6, 2.5, k), -G.d + lerp(7.2, tall ? 8.4 : 7, k)); at.set(tall ? 0 : lerp(0, -2.6, k), lerp(1.6, tall ? 2.6 : 3.1, k), -G.d - 8); }
  else { const lift = clamp((G.d - 44) / 10, 0, 1); // the camera stays low until it is through the gate at the start
    to.set(G.x * 0.72, 4.5 + G.y * 0.82 * lift, -G.d + 7.3 - (G.fly > 0 ? -1.5 : 0)); at.set(G.x * 0.62, 1.5 + G.y * 0.72 - (G.fly > 0 ? 3 : 0), -G.d - 9); if (!calm) fov += (G.v - 15) * 0.75; }
  if (G.cx === null) { cam.position.copy(to); G.cx = 1; G.cy = to.y; G.ay = at.y; G.ax = at.x; cam.fov = fov; } else { cam.position.x = damp(cam.position.x, to.x, 9, dt); G.cy = damp(G.cy, to.y, 7, dt); cam.position.y = G.cy; cam.position.z = s === "run" || s === "over" ? to.z : damp(cam.position.z, to.z, s === "win" ? 5 : 9, dt); G.ay = damp(G.ay, at.y, 7, dt); G.ax = damp(G.ax, at.x, 8, dt); cam.fov = damp(cam.fov, fov, 4, dt); }
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt); cam.position.x += Math.sin(G.time * 61) * G.shake * 0.35; cam.position.y += Math.sin(G.time * 73) * G.shake * 0.3; } cam.lookAt(at.set(G.ax, G.ay, at.z)); cam.updateProjectionMatrix();
  const b = U.uBend.value, w = s === "run" || s === "over" || s === "pause" ? 1 : 0; b.x = damp(b.x, Math.sin(G.d * 0.0065) * 0.00042 * w * (calm ? 0.4 : 1), 1.5, dt); b.y = damp(b.y, w ? 0.00042 : 0.00008, 2, dt);
}
function tick(dt) {
  G.time += dt; U.uDust.value = damp(U.uDust.value, 1 - G.vib, 0.9, dt); const u = U.uVib.value; if (u.z > 0) { u.z += dt * 150; if (u.z > 260) { u.y = u.x; u.z = -1e6; } }
  if (G.state === "run") run(dt); else if (G.state === "win") party(dt); track.update(G.d, G.state === "run" ? dt : 0, G.time, G); people(dt); flutter(dt); camera(dt); city.update(G.d, cam, dt, G.time); if (G.state === "run") route(G.d); sound.update(G.state === "run" || G.state === "win", G.vib);
}

/* picture quality: starts high and steps down if the device can't keep up */
let level = 2, W = 0, H = 0; function quality(q) { level = q; gl.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][q])); for (const k of BUILDINGS) city.p[k].mesh.castShadow = q > 1; city.sun.castShadow = q > 0; W = 0; }
function size() { const w = root.clientWidth, h = root.clientHeight; if (w === W && h === H || !w || !h) return; W = w; H = h; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); snap(); }
let prev = 0, slow = 0, frames = 0; function frame(t) {
  if (life.gone) return; requestAnimationFrame(frame); if (document.hidden) return; size(); const raw = (t - prev) / 1000; prev = t; if (life.hold) return; const dt = clamp(raw, 0.001, 0.05);
  if (G.state !== "pause") { if (dt > 0.03) { tick(dt / 2); tick(dt / 2); } else tick(dt); gl.render(scene, cam); } if (save.q < 0 && G.state === "run" && raw < 0.5) { slow += raw; if (++frames === 70) { const a = slow / 70; frames = 0; slow = 0; if (a > 0.0225 && level > 0) quality(level - 1); } }
}
const auto = phone() ? 1 : 2; quality(save.q < 0 ? auto : save.q); size(); menu(); tick(0.016); gl.render(scene, cam); $("load").hidden = true; requestAnimationFrame((t) => { prev = t; frame(t); });
if (new URLSearchParams(location.search).has("debug")) window.summitRun = { life, G, city, track, cam, gl, scene, tick, render: () => { size(); gl.render(scene, cam); }, start, menu, move, jump, duck, over, win, take, complete, colour }; // for testing
return {
  setFull(on) { full = on; $("full").textContent = on ? "Exit full screen" : "Full screen"; },
  destroy() { off.abort(); sound.ac?.close().catch(() => {}); sound.ac = null; },
};
}

/**
 * Puts the game in `el`, which decides its size, and returns { destroy, setFull }. What `page` may offer, all optional:
 * fonts ([family, weight, bytes or "url(...)"]), links (true where a link to another site opens), saved and save(data),
 * best(score), exit(), say(text), setFull(on), failed(error).
 */
export function mount(el, page = {}) {
  const root = el.shadowRoot || el.attachShadow({ mode: "open" }), style = document.createElement("style"), box = document.createElement("div"), life = { gone: false, end: null }; let game = null, full = false;
  style.textContent = CSS; box.id = "game"; box.dataset.state = "load"; box.innerHTML = HTML; root.replaceChildren(style, box);
  for (const [family, weight, src] of page.fonts || []) { const f = new FontFace(family, src, { weight }); document.fonts.add(f); f.load().catch(() => {}); }
  // Let the first words paint, then build Doha.
  setTimeout(async () => {
    if (life.gone) return;
    try { game = await create(root, box, page, life); game?.setFull(full); }
    catch (e) { if (life.gone) return; console.error(e); if (page.failed) page.failed(e); else root.getElementById("load").querySelector("p").textContent = "This game needs 3D graphics (WebGL 2), which this browser did not start. Try it in a current Chrome, Edge, Firefox or Safari."; }
  }, 30);
  return { destroy() { life.gone = true; game?.destroy(); life.end?.(); root.replaceChildren(); }, setFull(on) { full = on; game?.setFull(on); } };
}
