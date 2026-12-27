// The circuit as numbers: a closed centre line through the campus, its width, hills, racing line and target speeds.
// World axes: x is east, z is south, y is up, in metres. Track coordinates: s metres round the lap, x metres right of the centre line.
// The campus is drawn at about 60% of its real distances, from memory of where things stand: a race track, not a map.
import { clamp, lerp, smooth, noise2 } from "./util.js";

const P = [ // east, north
  [-497, 140], [-500, 235], [-500, 335], [-499, 425], [-480, 466], [-438, 482], [-385, 488], [-290, 478], [-190, 502], [-90, 503], [-14, 480], [18, 425], [2, 368], [-36, 326],
  [-42, 274], [-18, 244], [30, 238], [92, 248], [138, 212], [180, 166], [232, 152], [264, 100], [250, 30], [266, -42], [240, -122], [180, -170], [112, -176], [44, -214],
  [-12, -212], [-42, -188], [-48, -140], [-40, -78], [-78, -26], [-150, -18], [-214, -8], [-262, 34], [-322, 26], [-384, -16], [-446, 12], [-484, 66],
];
export const DS = 2, ROAD = 6.4, WALL = 8.4; // half widths of the asphalt and of the space between the walls
export const GRIP = 14, DOWN = 0.0046, BRAKE = 22;

/** Low hills. Everything on the ground asks this. */
export const hill = (x, z) => 7.5 * noise2(x / 330 + 3.1, z / 330 + 1.7) + 1.6 * noise2(x / 120, z / 120 + 9);

export class Circuit {
  constructor() {
    // Catmull-Rom through the points, then even steps
    const n = P.length, pts = [], at = (i) => P[((i % n) + n) % n];
    for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) {
      const t = k / 40, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      pts.push([f(0), -f(1)]);
    }
    const acc = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const N = this.N = Math.round(acc.at(-1) / DS); this.length = N * DS; this.ds = acc.at(-1) / N;
    const mk = () => new Float32Array(N), X = this.X = mk(), Z = this.Z = mk(), H = this.H = mk(), K = this.K = mk(), Y = this.Y = mk();
    for (let i = 0, j = 0; i < N; i++) { const q = (i / N) * acc.at(-1); while (acc[j + 1] < q) j++; const t = (q - acc[j]) / (acc[j + 1] - acc[j]), a = pts[j], b = pts[(j + 1) % pts.length]; X[i] = lerp(a[0], b[0], t); Z[i] = lerp(a[1], b[1], t); }
    const w = (i) => ((i % N) + N) % N;
    // heading 0 looks north (-z), growing to the right
    let last = 0; for (let i = 0; i < N; i++) { let h = Math.atan2(X[w(i + 1)] - X[w(i - 1)], -(Z[w(i + 1)] - Z[w(i - 1)])); while (h - last > Math.PI) h -= 2 * Math.PI; while (h - last < -Math.PI) h += 2 * Math.PI; H[i] = last = h; }
    this.turn = Math.round((H[N - 1] - H[0]) / (2 * Math.PI)) * 2 * Math.PI; // a whole turn a lap
    const raw = Array.from({ length: N }, (_, i) => { let d = H[w(i + 1)] - H[w(i - 1)]; if (i === 0 || i === N - 1) d += this.turn; return d / (2 * this.ds); });
    for (let i = 0; i < N; i++) { let s = 0; for (let k = -4; k <= 4; k++) s += raw[w(i + k)]; K[i] = s / 9; let y = 0; for (let k = -8; k <= 8; k++) y += hill(X[w(i + k * 2)], Z[w(i + k * 2)]); Y[i] = y / 17; }
    this.racingLine();
    this.pads = []; // charge strips lie off the racing line: a longer way round for more battery
    for (const f of [0.13, 0.36, 0.62, 0.86]) { let b = 0, bi = 0; for (let i = Math.floor((f - 0.05) * N); i < (f + 0.05) * N; i++) { const v = 1 / (0.002 + Math.abs(K[w(i)])) ; if (v > b) { b = v; bi = w(i); } } const s = bi * DS; this.pads.push({ s, x: this.sample(this.line, s) > 0 ? -4.1 : 4.1, len: 11 }); }
  }
  racingLine() {
    const { N, X, Z, H } = this, S = 4, M = Math.floor(N / S), room = ROAD - 1.1, x = new Float64Array(M), m = (i) => ((i % M) + M) % M;
    const c = Array.from({ length: M }, (_, i) => { const j = i * S; return [X[j], Z[j], Math.cos(H[j]), Math.sin(H[j])]; }), px = (i) => c[i][0] + c[i][2] * x[i], pz = (i) => c[i][1] + c[i][3] * x[i];
    for (let it = 0; it < 5000; it++) for (let i = 0; i < M; i++) {
      const a = m(i - 2), b = m(i - 1), d = m(i + 1), e = m(i + 2);
      const fx = px(a) - 4 * px(b) + 6 * px(i) - 4 * px(d) + px(e), fz = pz(a) - 4 * pz(b) + 6 * pz(i) - 4 * pz(d) + pz(e); // least bending
      x[i] = clamp(x[i] - (fx * c[i][2] + fz * c[i][3]) * 0.16, -room, room);
    }
    this.line = new Float32Array(N); for (let i = 0; i < N; i++) { const f = i / S, a = Math.floor(f); this.line[i] = lerp(x[m(a)], x[m(a + 1)], f - a); }
    const v = this.speed = new Float32Array(N), k = this.lineK = new Float32Array(N), w = (i) => ((i % N) + N) % N, X2 = (i) => X[w(i)] + Math.cos(H[w(i)]) * this.line[w(i)], Z2 = (i) => Z[w(i)] + Math.sin(H[w(i)]) * this.line[w(i)];
    for (let i = 0; i < N; i++) { const q = 5, ax = X2(i) - X2(i - q), az = Z2(i) - Z2(i - q), bx = X2(i + q) - X2(i), bz = Z2(i + q) - Z2(i); k[i] = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / Math.hypot(ax, az); v[i] = Math.min(66, Math.sqrt(GRIP / Math.max(0.0005, Math.abs(k[i]) - DOWN))); }
    for (let r = 0; r < 2; r++) { for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[w(i + 1)] ** 2 + 2 * BRAKE * 0.72 * DS)); }
    this.brakeSpeed = v.slice(); // the fastest one can be here and still make what follows
    for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) { const p = v[w(i - 1)]; v[i] = Math.min(v[i], Math.sqrt(p * p + 2 * Math.max(0.1, Math.min(13, 620 / Math.max(5, p)) - 0.0026 * p * p) * DS)); }
  }
  /** The fastest one can be at each point and still make what follows, for a car with this much grip, downforce and brake. */
  limits(grip = GRIP, down = DOWN, brake = BRAKE) {
    const N = this.N, v = new Float32Array(N); for (let i = 0; i < N; i++) v[i] = Math.min(72, Math.sqrt(grip / Math.max(0.0005, Math.abs(this.lineK[i]) - down)));
    for (let r = 0; r < 2; r++) for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % N] ** 2 + 2 * brake * 0.72 * DS)); return v;
  }
  /** A value from one of the arrays at s, between samples. */
  sample(a, s) { const f = (((s / DS) % this.N) + this.N) % this.N, i = Math.floor(f), j = (i + 1) % this.N; return lerp(a[i], a[j], f - i); }
  heading(s) { const l = Math.floor(s / this.length), f = s / DS - l * this.N, i = Math.min(this.N - 1, Math.floor(f)), n = i + 1 < this.N ? this.H[i + 1] : this.H[0] + this.turn; return lerp(this.H[i], n, f - i) + l * this.turn; }
  curve(s) { return this.sample(this.K, s); }
  place(s, x, y, out) { const h = this.heading(s); out.x = this.sample(this.X, s) + Math.cos(h) * x; out.z = this.sample(this.Z, s) + Math.sin(h) * x; out.y = this.sample(this.Y, s) + y; return out; }
  /** Slope along the road, for the cars' pitch. */
  slope(s) { return (this.sample(this.Y, s + 3) - this.sample(this.Y, s - 3)) / 6; }
  /** Nearest sample to a world point: { d, i }. */
  near(x, z) { let d = 1e9, i = 0; for (let j = 0; j < this.N; j += 3) { const q = (this.X[j] - x) ** 2 + (this.Z[j] - z) ** 2; if (q < d) { d = q; i = j; } } return { d: Math.sqrt(d), i }; }
}

/** What stands round the campus: name, east, north, turn in degrees. Models are in campus.js. */
export const PLACES = [
  { id: "stadium", name: "Jerry Richardson Stadium", e: -392, n: 318, r: 0, pad: 78 },
  { id: "lab", name: "Kulwicki Motorsports Lab", e: -541, n: 330, r: 90, pad: 34 },
  { id: "epic", name: "EPIC", e: -553, n: 215, r: 90, pad: 46 },
  { id: "duke", name: "Duke Centennial Hall", e: -548, n: 432, r: 118, pad: 34 },
  { id: "grigg", name: "Grigg Hall", e: -452, n: 536, r: 165, pad: 34 },
  { id: "station", name: "UNC Charlotte Main Station", e: -140, n: 551, r: 180, pad: 40 },
  { id: "hall", name: "North Village", e: -112, n: 436, r: 0, pad: 32, v: 0 },
  { id: "hall", name: "", e: -250, n: 420, r: 10, pad: 32, v: 1 },
  { id: "union", name: "Popp Martin Student Union", e: -98, n: 268, r: 100, pad: 40 },
  { id: "urec", name: "University Recreation Center", e: -205, n: 240, r: 0, pad: 44 },
  { id: "chhs", name: "College of Health and Human Services", e: -60, n: 160, r: 0, pad: 36 },
  { id: "woodward", name: "Woodward Hall", e: -205, n: 118, r: 180, pad: 36 },
  { id: "arena", name: "Halton Arena", e: -178, n: 32, r: 180, pad: 40 },
  { id: "garden", name: "Botanical Gardens", e: 92, n: 176, r: 40, pad: 26 },
  { id: "friday", name: "Friday Building", e: 206, n: 78, r: 90, pad: 34 },
  { id: "fretwell", name: "Fretwell", e: 208, n: -20, r: 90, pad: 34 },
  { id: "smith", name: "Smith Building", e: 104, n: 92, r: 0, pad: 32 },
  { id: "library", name: "Atkins Library", e: 40, n: -22, r: -90, pad: 40 },
  { id: "colvard", name: "Colvard", e: 128, n: -40, r: 0, pad: 32 },
  { id: "storrs", name: "Storrs", e: 306, n: -72, r: -90, pad: 30 },
  { id: "robinson", name: "Robinson Hall", e: 178, n: -222, r: 0, pad: 34 },
  { id: "cone", name: "Cone University Center", e: -92, n: -88, r: 90, pad: 34 },
  { id: "hall", name: "South Village", e: -106, n: -190, r: 90, pad: 32, v: 2 },
  { id: "hall", name: "", e: -30, n: -262, r: 180, pad: 32, v: 3 },
  { id: "hall", name: "", e: -330, n: -42, r: 180, pad: 32, v: 1 },
];
export const LAKE = { e: 34, n: -132, a: 46, b: 27, r: 18 };
export const STADIUM = PLACES[0];
