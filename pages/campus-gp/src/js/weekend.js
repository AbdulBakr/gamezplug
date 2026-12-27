// The competition weekend: three events, four scores, counted the way Formula SAE counts them (each score falls off from
// the best time to a slowest time that still earns the minimum). The best times are this game's own.
import { clamp } from "./util.js";

export const EVENTS = [
  { id: "accel", name: "Acceleration", max: 100, about: "150 metres from standing. Two launches, the better one counts." },
  { id: "auto", name: "Autocross", max: 125, about: "One flying lap, alone, against the clock." },
  { id: "end", name: "Endurance", max: 375, about: "Two laps on one battery, no boost. Time scores 275, energy saved 100." },
];
export const TOTAL = 600, RUN = 150, STAGE = 8;
const BEST = { accel: 4.9, auto: 57.5, end: 121 };
const curve = (t, best, slow, max, min) => (t >= slow * best ? min : clamp(((max - min) * ((slow * best) / t - 1)) / (slow - 1) + min, min, max));

/** Points for an event: { p, time, energy }. used is battery in percent, wet slows the reference. */
export function score(id, t, used = 0, wet = false) {
  const b = BEST[id] * (wet ? (id === "accel" ? 1.02 : 1.09) : 1);
  if (id === "accel") { const p = Math.round(curve(t, b, 1.5, 100, 4.5)); return { p, time: p, energy: 0 }; }
  if (id === "auto") { const p = Math.round(curve(t, b, 1.45, 125, 6.5)); return { p, time: p, energy: 0 }; }
  const time = Math.round(curve(t, b, 1.45, 275, 25)), energy = t < b * 1.45 ? Math.round(100 * clamp((108 - used) / 62, 0, 1)) : 0; return { p: time + energy, time, energy };
}
/** The rest of the paddock, made up like the rivals on track. */
export const FIELD = [["Volta", 521], ["Faraday", 478], ["Ampère", 446], ["Joule", 402], ["Ohm", 337]];
