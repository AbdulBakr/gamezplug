// A lap as a short text one player can give another: the time, the car, and where it was at every second.
// The code comes from outside, so read() believes nothing: it returns a lap that makes sense, or null.
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", HEAD = "CGP1.", S = 0.3, X = 0.25;

class Bits {
  constructor(text = "") { this.b = []; for (const c of text) { const v = ABC.indexOf(c); if (v < 0) throw new Error("letter"); for (let i = 5; i >= 0; i--) this.b.push((v >> i) & 1); } this.at = 0; }
  put(v, n) { v = Math.max(0, Math.min(2 ** n - 1, Math.round(v))); for (let i = n - 1; i >= 0; i--) this.b.push(Math.floor(v / 2 ** i) & 1); return v; }
  get(n) { if (this.at + n > this.b.length) throw new Error("short"); let v = 0; while (n--) v = v * 2 + this.b[this.at++]; return v; }
  text() { let t = ""; for (let i = 0; i < this.b.length; i += 6) { let v = 0; for (let k = 0; k < 6; k++) v = v * 2 + (this.b[i + k] ?? 0); t += ABC[v]; } return t; }
}
const sum = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 15; return ABC[h & 63] + ABC[(h >>> 6) & 63] + ABC[(h >>> 12) & 63]; };

/** lap: { t, d, number, livery (0 to 3), wet }, with d the car every tenth of a second as [s, x, yaw, ...]. */
export function write(lap) {
  const b = new Bits(), n = Math.floor(lap.t), at = (k, j) => lap.d[Math.min(lap.d.length / 3 - 1, k * 10) * 3 + j]; b.put(lap.wet ? 1 : 0, 1); b.put(lap.livery, 2); b.put(lap.number, 7); b.put(lap.t * 100, 16); b.put(n, 8);
  let last = 0; for (let k = 0; k <= n; k++) { const q = Math.max(0, at(k, 0)); last += b.put((q - last) / S, 8) * S; b.put((at(k, 1) + 8) / X, 6); }
  const t = b.text(); return HEAD + t + sum(t);
}

/** The lap in a code, on a circuit of this length, or null. Words around the code do not matter. */
export function read(text, length) {
  try {
    const m = /CGP1\.([A-Za-z0-9_-]{60,590})/.exec(String(text)); if (!m) return null; const t = m[1].slice(0, -3); if (sum(t) !== m[1].slice(-3)) return null;
    const b = new Bits(t), wet = b.get(1), livery = b.get(2), number = b.get(7), time = b.get(16) / 100, n = b.get(8), s = [], x = []; if (number < 1 || number > 99 || n !== Math.floor(time) || time < 48 || time > 240) return null;
    for (let k = 0, q = 0; k <= n; k++) { q += b.get(8) * S; s.push(q); x.push(Math.max(-7.4, Math.min(7.4, b.get(6) * X - 8))); }
    if (s[n] > length + 1 || length - s[n] > 90) return null;
    // the finish, then a little road beyond it, so that the curve through the points has somewhere to go
    const T = s.map((_, k) => k), f = time - n; if (f > 0.05) { T.push(time); s.push(length); x.push(x[n]); } const e = T.length - 1, v = (length - s[Math.max(0, e - 1)]) / Math.max(0.05, T[e] - T[e - 1]);
    const slope = (a, k) => (k === 0 ? (a[1] - a[0]) / (T[1] - T[0]) : k === e ? (a === s ? Math.min(75, v) : 0) : (a[k + 1] - a[k - 1]) / (T[k + 1] - T[k - 1])), d = [];
    const cube = (a, k, u) => { const h = T[k + 1] - T[k], q = u * u, c = q * u; return (2 * c - 3 * q + 1) * a[k] + (c - 2 * q + u) * h * slope(a, k) + (3 * q - 2 * c) * a[k + 1] + (c - q) * h * slope(a, k + 1); };
    for (let i = 0, k = 0; i / 10 <= time; i++) { while (k < e - 1 && T[k + 1] <= i / 10) k++; const u = Math.min(1, (i / 10 - T[k]) / (T[k + 1] - T[k])), S1 = cube(s, k, u), X1 = Math.max(-7.4, Math.min(7.4, cube(x, k, u))), l = d.length; d.push(l ? Math.max(d[l - 3], S1) : S1, X1, l ? Math.atan2(X1 - d[l - 2], Math.max(1.5, S1 - d[l - 3])) : 0); }
    return { t: time, d, number, livery, wet: !!wet, code: HEAD + m[1] };
  } catch { return null; }
}
