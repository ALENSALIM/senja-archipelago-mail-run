// Raw WebGL renderer: low-poly archipelago, sea, rings, floatplane, sky.
// One shader, vertex colours, per-face sun shading, distance haze, sea sparkle.
import { ISLANDS, RINGS, RUNWAY, terrainHeight, seededRandom } from './world.js';

const SUN_DIR = normalize([-0.55, 0.42, -0.72]);
export const RING_COLORS = [[1.0, 0.72, 0.16], [0.1, 0.85, 0.78]];

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

// --- small matrix helpers (column-major, like WebGL) ---
export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
export function lookAt(eye, center, up) {
  const z = normalize([eye[0] - center[0], eye[1] - center[1], eye[2] - center[2]]);
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  return [
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ];
}
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
export function projectPoint(mvp, p, w, h) {
  const x = mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12];
  const y = mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13];
  const z = mvp[2] * p[0] + mvp[6] * p[1] + mvp[10] * p[2] + mvp[14];
  const ww = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15];
  if (ww <= 0.1) return null;
  return { x: (x / ww * 0.5 + 0.5) * w, y: (0.5 - y / ww * 0.5) * h, depth: z / ww, behind: false };
}

// --- geometry builder: positions + rgba + flag (0 solid, 1 sea, 2 glow, 3 sky) ---
class Geo {
  constructor() { this.data = []; }
  tri(a, b, c, color, flag = 0) {
    const n = normalize(cross(
      [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const shade = flag === 0 ? 0.58 + 0.52 * Math.max(0, dot(n, SUN_DIR)) : 1;
    for (const p of [a, b, c]) {
      this.data.push(p[0], p[1], p[2],
        Math.min(1, color[0] * shade), Math.min(1, color[1] * shade),
        Math.min(1, color[2] * shade), color.length > 3 ? color[3] : 1, flag);
    }
  }
  quad(a, b, c, d, color, flag = 0) { this.tri(a, b, c, color, flag); this.tri(a, c, d, color, flag); }
  box(cx, cy, cz, sx, sy, sz, color, rotY = 0, flag = 0) {
    const x = sx / 2, y = sy / 2, z = sz / 2;
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const P = (px, py, pz) => [cx + px * cs + pz * sn, cy + py, cz - px * sn + pz * cs];
    const v = [P(-x, -y, -z), P(x, -y, -z), P(x, y, -z), P(-x, y, -z),
               P(-x, -y, z), P(x, -y, z), P(x, y, z), P(-x, y, z)];
    const faces = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
    for (const f of faces) this.quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], color, flag);
  }
  cylinder(cx, cy, cz, rTop, rBot, height, color, seg = 10, flag = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const b0 = [cx + Math.cos(a0) * rBot, cy, cz + Math.sin(a0) * rBot];
      const b1 = [cx + Math.cos(a1) * rBot, cy, cz + Math.sin(a1) * rBot];
      const t0 = [cx + Math.cos(a0) * rTop, cy + height, cz + Math.sin(a0) * rTop];
      const t1 = [cx + Math.cos(a1) * rTop, cy + height, cz + Math.sin(a1) * rTop];
      this.quad(b0, b1, t1, t0, color, flag);
      if (rTop > 0.01) this.tri([cx, cy + height, cz], t0, t1, color, flag);
    }
  }
  sphere(cx, cy, cz, r, color, flag = 0, squashY = 1) {
    const lat = 7, lon = 10;
    for (let i = 0; i < lat; i++) {
      const p0 = i / lat * Math.PI, p1 = (i + 1) / lat * Math.PI;
      for (let j = 0; j < lon; j++) {
        const t0 = j / lon * Math.PI * 2, t1 = (j + 1) / lon * Math.PI * 2;
        const P = (p, t) => [cx + r * Math.sin(p) * Math.cos(t),
          cy + r * Math.cos(p) * squashY, cz + r * Math.sin(p) * Math.sin(t)];
        this.quad(P(p0, t0), P(p0, t1), P(p1, t1), P(p1, t0), color, flag);
      }
    }
  }
  prismRoof(cx, cy, cz, sx, sy, sz, color, rotY = 0) {
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const P = (px, py, pz) => [cx + px * cs + pz * sn, cy + py, cz - px * sn + pz * cs];
    const x = sx / 2, z = sz / 2;
    this.quad(P(-x, 0, -z), P(x, 0, -z), P(0, sy, -z), P(0, sy, -z), color);
    this.tri(P(-x, 0, z), P(0, sy, z), P(x, 0, z), color);
    this.quad(P(-x, 0, -z), P(0, sy, -z), P(0, sy, z), P(-x, 0, z), color);
    this.quad(P(0, sy, -z), P(x, 0, -z), P(x, 0, z), P(0, sy, z), color);
  }
}

function islandColor(isl, y, slope, jitter) {
  if (y < 1.2) return [0.93, 0.82, 0.58]; // sandy rim
  if (isl.volcano && y > isl.h * 0.62) return y > isl.h * 0.88 ? [0.85, 0.32, 0.14] : [0.36, 0.3, 0.3];
  if (slope > 0.85 || y > isl.h * 0.9) return [0.45, 0.42, 0.4];
  const g = 0.34 + jitter * 0.22;
  return [0.16 + jitter * 0.1, g + 0.18, 0.2 + jitter * 0.08];
}

function buildStaticWorld(seed, palms) {
  const g = new Geo();
  // Sea: gridded plane, sparkle added in the fragment shader.
  const seaR = 4600, seaN = 28;
  for (let i = 0; i < seaN; i++) for (let j = 0; j < seaN; j++) {
    const x0 = -seaR + 2 * seaR * i / seaN, x1 = -seaR + 2 * seaR * (i + 1) / seaN;
    const z0 = -seaR + 2 * seaR * j / seaN, z1 = -seaR + 2 * seaR * (j + 1) / seaN;
    g.quad([x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [0.08, 0.55, 0.62], 1);
  }
  // Islands as faceted radial meshes.
  for (const isl of ISLANDS) {
    const seg = 40;
    const steps = [0, 0.16, 0.34, 0.52, 0.68, 0.8, 0.9, 0.97, 1.05, 1.16];
    const ringPt = (si, ai) => {
      const a = ai / seg * Math.PI * 2;
      const d = steps[si] * isl.r;
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      let y = terrainHeight(x, z);
      if (si > 0 && si < steps.length - 1) y += (hash(isl.x + si * 31 + ai * 7) - 0.5) * isl.h * 0.05;
      return [x, Math.max(y, -7), z];
    };
    for (let si = 0; si < steps.length - 1; si++) {
      for (let ai = 0; ai < seg; ai++) {
        const a = ringPt(si, ai), b = ringPt(si, ai + 1);
        const c = ringPt(si + 1, ai + 1), d = ringPt(si + 1, ai);
        const yMid = (a[1] + c[1]) / 2;
        const slope = Math.abs(c[1] - a[1]) / Math.max(1, isl.r * (steps[si + 1] - steps[si]));
        const col = islandColor(isl, yMid, slope, hash(ai * 13 + si * 57 + isl.z));
        if (isl.distant) { col[0] = col[0] * 0.5 + 0.32; col[1] = col[1] * 0.5 + 0.34; col[2] = col[2] * 0.5 + 0.42; }
        g.quad(a, b, c, d, col);
      }
    }
    if (isl.volcano) { // glowing crater
      g.cylinder(isl.x, isl.h - 14, isl.z, isl.r * 0.09, isl.r * 0.13, 8, [1.0, 0.42, 0.12], 14, 2);
    }
  }
  // Palms: leaning trunk + drooping fronds.
  for (const p of palms) {
    const topX = p.x + Math.sin(p.rot) * p.lean * 14 * p.s;
    const topZ = p.z + Math.cos(p.rot) * p.lean * 14 * p.s;
    const topY = p.y + 17 * p.s;
    g.cylinder(p.x, p.y - 1, p.z, 0.7 * p.s, 1.1 * p.s, 17 * p.s, [0.45, 0.33, 0.2], 6);
    for (let i = 0; i < 7; i++) {
      const a = p.rot + i / 7 * Math.PI * 2;
      const tip = [topX + Math.cos(a) * 13 * p.s, topY - 4.5 * p.s, topZ + Math.sin(a) * 13 * p.s];
      const side = [topX + Math.cos(a + 0.5) * 3 * p.s, topY + 1.6 * p.s, topZ + Math.sin(a + 0.5) * 3 * p.s];
      const side2 = [topX + Math.cos(a - 0.5) * 3 * p.s, topY + 1.6 * p.s, topZ + Math.sin(a - 0.5) * 3 * p.s];
      g.tri(side, tip, side2, [0.14, 0.52 + hash(i + p.x) * 0.16, 0.24]);
    }
    g.sphere(topX, topY - 1, topZ, 1.5 * p.s, [0.4, 0.3, 0.16], 0, 0.9);
  }
  // Water runway: translucent strip, threshold bars, buoy rows.
  const rw = RUNWAY;
  g.quad([rw.x - rw.width / 2, 0.7, rw.z - rw.length / 2], [rw.x - rw.width / 2, 0.7, rw.z + rw.length / 2],
    [rw.x + rw.width / 2, 0.7, rw.z + rw.length / 2], [rw.x + rw.width / 2, 0.7, rw.z - rw.length / 2],
    [1, 1, 1, 0.27], 2);
  for (let i = 0; i <= 10; i++) {
    const z = rw.z - rw.length / 2 + i * rw.length / 10;
    for (const side of [-1, 1]) {
      g.sphere(rw.x + side * (rw.width / 2 + 7), 2.0, z, 2.7,
        i % 2 ? [1, 0.55, 0.1] : [0.98, 0.95, 0.9]);
    }
  }
  for (const endZ of [rw.z - rw.length / 2 + 18, rw.z + rw.length / 2 - 18]) {
    for (let i = -2; i <= 2; i++) g.box(rw.x + i * 12, 1.1, endZ, 6, 1.2, 26, [1, 1, 1, 0.75], 0, 2);
  }
  // Stilt village on Home Island's east shore.
  const rnd = seededRandom(seed * 31 + 5);
  for (let i = 0; i < 9; i++) {
    const hx = 268 + (i % 3) * 44 + rnd() * 10;
    const hz = -60 + Math.floor(i / 3) * 95 + rnd() * 22;
    const hy = Math.max(4, terrainHeight(hx, hz) + 5);
    for (const [ox, oz] of [[-9, -8], [9, -8], [-9, 8], [9, 8]])
      g.cylinder(hx + ox, -2, hz + oz, 0.8, 0.8, hy + 2, [0.4, 0.29, 0.18], 5);
    g.box(hx, hy + 7, hz, 24, 14, 20, [0.97, 0.9, 0.76], rnd() * 0.5 - 0.25);
    g.prismRoof(hx, hy + 14, hz, 29, 10, 25, [0.78, 0.32, 0.18], rnd() * 0.5 - 0.25);
    g.box(hx, hy + 7, hz + 10.4, 7, 9, 0.8, [1.0, 0.78, 0.35], 0, 2); // lit window
  }
  // Lighthouse on its rock islet north of the runway.
  const lx = 345, lz = -330;
  g.cylinder(lx, -4, lz, 26, 40, 16, [0.42, 0.4, 0.42], 12);
  for (let i = 0; i < 4; i++)
    g.cylinder(lx, 10 + i * 17, lz, 10.5 - i * 1.1, 11.6 - i * 1.1, 17,
      i % 2 ? [0.85, 0.2, 0.16] : [0.97, 0.95, 0.9], 14);
  g.cylinder(lx, 78, lz, 8, 8, 11, [0.16, 0.18, 0.26], 10);
  g.sphere(lx, 83.5, lz, 5.6, [1.0, 0.85, 0.4], 2);
  g.cylinder(lx, 89, lz, 1.5, 9.5, 11, [0.75, 0.18, 0.14], 10);
  // Sailboats drifting between the islands.
  const boats = [[-350, -260, 0.6], [520, -700, 2.2], [900, 420, 1.1], [-700, 620, 2.9], [180, 480, 0.2]];
  for (const [bx, bz, rot] of boats) {
    g.box(bx, 2.5, bz, 9, 5, 34, [0.55, 0.3, 0.16], rot);
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const P = (px, py, pz) => [bx + px * cs + pz * sn, py, bz - px * sn + pz * cs];
    g.tri(P(0, 5, -12), P(0, 42, 2), P(0, 5, 8), [0.98, 0.96, 0.9]);
    g.tri(P(0, 5, 12), P(0, 34, 3), P(0, 5, 2), [0.95, 0.55, 0.25]);
  }
  return g;
}

function buildSky() {
  const g = new Geo();
  const lat = 12, lon = 20, R = 6200;
  const horizon = [1.0, 0.74, 0.5], mid = [0.94, 0.5, 0.5], zenith = [0.2, 0.32, 0.68];
  for (let i = 0; i < lat; i++) {
    const p0 = i / lat * Math.PI * 0.58, p1 = (i + 1) / lat * Math.PI * 0.58;
    const colAt = (p) => {
      const t = Math.pow(p / (Math.PI * 0.58), 0.42);
      const c = t < 0.35
        ? horizon.map((v, k) => v + (mid[k] - v) * (t / 0.35))
        : mid.map((v, k) => v + (zenith[k] - v) * ((t - 0.35) / 0.65));
      return c;
    };
    for (let j = 0; j < lon; j++) {
      const t0 = j / lon * Math.PI * 2, t1 = (j + 1) / lon * Math.PI * 2;
      const P = (p, t) => [R * Math.cos(p) * Math.cos(t), R * Math.sin(p) - 260, R * Math.cos(p) * Math.sin(t)];
      // two triangles with per-vertex gradient via separate calls
      const a = P(p0, t0), b = P(p0, t1), c = P(p1, t1), d = P(p1, t0);
      const push = (pt, col) => g.data.push(pt[0], pt[1], pt[2], col[0], col[1], col[2], 1, 3);
      push(a, colAt(p0)); push(c, colAt(p1)); push(b, colAt(p0));
      push(a, colAt(p0)); push(d, colAt(p1)); push(c, colAt(p1));
    }
  }
  return g;
}

// The red-and-cream floatplane, built in local space (nose = -z).
export function buildPlane(f, time) {
  const g = new Geo();
  const cs = Math.cos(-f.heading), sn = Math.sin(-f.heading);
  const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
  const cr = Math.cos(-f.roll), sr = Math.sin(-f.roll);
  const T = (p) => {
    let [x, y, z] = p;
    [x, y] = [x * cr - y * sr, x * sr + y * cr];       // roll
    [y, z] = [y * cp - z * sp, y * sp + z * cp];       // pitch
    [x, z] = [x * cs + z * sn, -x * sn + z * cs];      // heading
    return [x + f.x, y + f.y, z + f.z];
  };
  const tri = (a, b, c, col, flag = 0) => g.tri(T(a), T(b), T(c), col, flag);
  const quad = (a, b, c, d, col, flag = 0) => g.quad(T(a), T(b), T(c), T(d), col, flag);
  const RED = [0.82, 0.16, 0.13], CREAM = [0.98, 0.93, 0.82], DARK = [0.12, 0.16, 0.28];
  // Fuselage: tapered tube from nose to tail.
  const sections = [
    { z: -15, r: 1.2, y: 0.4 }, { z: -12.5, r: 3.1, y: 0.3 }, { z: -7, r: 3.7, y: 0.5 },
    { z: 0, r: 3.8, y: 0.7 }, { z: 7, r: 2.9, y: 1.0 }, { z: 13, r: 1.7, y: 1.5 }, { z: 17, r: 0.7, y: 1.9 },
  ];
  const seg = 12;
  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const P = (sec, a) => [Math.cos(a) * sec.r, sec.y + Math.sin(a) * sec.r * 0.92, sec.z];
      const col = s < 1 ? RED : (Math.sin(a0) > 0.55 ? RED : CREAM);
      quad(P(sections[s], a0), P(sections[s], a1), P(sections[s + 1], a1), P(sections[s + 1], a0), col);
    }
  }
  // Canopy glass.
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * Math.PI, a1 = (i + 1) / seg * Math.PI;
    const P = (z, a, r) => [Math.cos(a) * r, 2.6 + Math.sin(a) * r * 0.8, z];
    quad(P(-6.5, a0, 2.9), P(-6.5, a1, 2.9), P(0.5, a1, 3.0), P(0.5, a0, 3.0), [0.16, 0.32, 0.52]);
  }
  // High wing with cream tips and red centre, plus struts.
  const wing = (x0, x1, col) => {
    quad([x0, 4.6, -5.5], [x1, 4.6, -5.5], [x1, 4.6, 1.5], [x0, 4.6, 1.5], col);
    quad([x0, 4.05, -5.5], [x0, 4.05, 1.5], [x1, 4.05, 1.5], [x1, 4.05, -5.5], col);
    quad([x0, 4.05, -5.5], [x1, 4.05, -5.5], [x1, 4.6, -5.5], [x0, 4.6, -5.5], col);
  };
  wing(-19, -13, CREAM); wing(-13, 13, RED); wing(13, 19, CREAM);
  for (const side of [-1, 1]) {
    quad([side * 2.6, -1.4, -3.4], [side * 3.1, -1.4, -3.4], [side * 10.5, 4.2, -3.4], [side * 10, 4.2, -3.4], DARK);
    quad([side * 2.6, -1.4, 0.6], [side * 3.1, -1.4, 0.6], [side * 10.5, 4.2, 0.6], [side * 10, 4.2, 0.6], DARK);
  }
  // Tail fin and stabiliser.
  quad([0, 2.2, 11], [0, 8.6, 15.5], [0, 8.6, 17.5], [0, 2.6, 17.5], RED);
  quad([0, 8.6, 15.5], [0, 2.2, 11], [0, 2.6, 17.5], [0, 8.6, 17.5], RED);
  quad([-7.5, 2.6, 13.5], [7.5, 2.6, 13.5], [7.5, 2.6, 17.5], [-7.5, 2.6, 17.5], RED);
  // Floats on struts.
  for (const side of [-1, 1]) {
    const fx = side * 5.6;
    quad([fx - 1.5, -7.6, -10], [fx + 1.5, -7.6, -10], [fx + 1.5, -7.6, 7], [fx - 1.5, -7.6, 7], CREAM);
    quad([fx - 1.5, -9.4, -8], [fx - 1.5, -9.4, 7], [fx + 1.5, -9.4, 7], [fx + 1.5, -9.4, -8], RED);
    quad([fx - 1.5, -7.6, -10], [fx - 1.5, -9.4, -8], [fx + 1.5, -9.4, -8], [fx + 1.5, -7.6, -10], RED);
    for (const zz of [-5, 3]) {
      quad([side * 2.4, -2.2, zz], [side * 2.9, -2.2, zz], [fx + 0.4, -7.6, zz], [fx - 0.1, -7.6, zz], DARK);
    }
  }
  // Propeller: hub, spinning blades, translucent disc.
  const pa = f.propAngle;
  for (let i = 0; i < 2; i++) {
    const a = pa + i * Math.PI;
    const tip = [Math.cos(a) * 8.6, 0.4 + Math.sin(a) * 8.6, -15.6];
    const side = [Math.cos(a + 0.16) * 1.4, 0.4 + Math.sin(a + 0.16) * 1.4, -15.6];
    const side2 = [Math.cos(a - 0.16) * 1.4, 0.4 + Math.sin(a - 0.16) * 1.4, -15.6];
    tri(side, tip, side2, [0.2, 0.14, 0.1]);
  }
  for (let i = 0; i < 20; i++) {
    const a0 = i / 20 * Math.PI * 2, a1 = (i + 1) / 20 * Math.PI * 2;
    tri([0, 0.4, -15.7],
      [Math.cos(a0) * 8.8, 0.4 + Math.sin(a0) * 8.8, -15.7],
      [Math.cos(a1) * 8.8, 0.4 + Math.sin(a1) * 8.8, -15.7],
      [0.9, 0.9, 0.95, 0.13], 2);
  }
  tri([0, 0.4, -17], [-1.3, 1.4, -14.8], [1.3, 1.4, -14.8], RED);
  tri([0, 0.4, -17], [1.3, -0.6, -14.8], [-1.3, -0.6, -14.8], RED);
  // Navigation lights.
  const blink = Math.sin(time * 5) > 0 ? 1 : 0.25;
  quad([-19.2, 4.2, -4], [-18.6, 4.2, -4], [-18.6, 4.9, -4], [-19.2, 4.9, -4], [1, 0.15, 0.1, blink], 2);
  quad([18.6, 4.2, -4], [19.2, 4.2, -4], [19.2, 4.9, -4], [18.6, 4.9, -4], [0.1, 1, 0.35, blink], 2);
  return g;
}

function buildDynamic(f, time, clouds) {
  const g = new Geo();
  // Mail rings: torus gates, beacon column on the next ring, mail sack centre.
  RINGS.forEach((ring, idx) => {
    const prev = idx === 0 ? { x: RUNWAY.x, z: RUNWAY.z + 300 } : RINGS[idx - 1];
    const yaw = Math.atan2(ring.x - prev.x, ring.z - prev.z);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const isNext = idx === f.rings;
    const done = idx < f.rings;
    const base = RING_COLORS[idx % 2];
    const pulse = isNext ? 0.85 + Math.sin(time * 4) * 0.15 : 1;
    const alpha = done ? 0.16 : isNext ? 1 : 0.62;
    const col = [base[0] * pulse, base[1] * pulse, base[2] * pulse, alpha];
    const R = 42, r = 3.4, segU = 36, segV = 9;
    const P = (u, v) => {
      const lx = (R + r * Math.cos(v)) * Math.cos(u);
      const ly = (R + r * Math.cos(v)) * Math.sin(u);
      const lz = r * Math.sin(v);
      return [ring.x + lx * cs + lz * sn, ring.y + ly, ring.z - lx * sn + lz * cs];
    };
    for (let i = 0; i < segU; i++) for (let j = 0; j < segV; j++) {
      const u0 = i / segU * Math.PI * 2, u1 = (i + 1) / segU * Math.PI * 2;
      const v0 = j / segV * Math.PI * 2, v1 = (j + 1) / segV * Math.PI * 2;
      g.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), col, isNext ? 2 : 0);
    }
    if (!done) { // soft inner glow disc
      for (let i = 0; i < 24; i++) {
        const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2;
        const Q = (a) => {
          const lx = Math.cos(a) * R, ly = Math.sin(a) * R;
          return [ring.x + lx * cs, ring.y + ly, ring.z - lx * sn];
        };
        g.tri([ring.x, ring.y, ring.z], Q(a0), Q(a1), [base[0], base[1], base[2], isNext ? 0.1 : 0.045], 2);
      }
    }
    if (isNext) { // beacon column of light down to the sea and up to the sky
      const ba = 0.085 + Math.sin(time * 3.2) * 0.03;
      g.cylinder(ring.x, 0, ring.z, 5, 8, ring.y + 320, [base[0], base[1], base[2], ba], 14, 2);
      // bobbing mail sack at the centre
      const bob = Math.sin(time * 2.4) * 3;
      g.box(ring.x, ring.y + bob, ring.z, 13, 15, 7, [0.62, 0.42, 0.22], time * 0.8);
      g.box(ring.x, ring.y + bob + 4, ring.z, 13.6, 3.4, 7.6, [0.85, 0.2, 0.16], time * 0.8);
    }
  });
  // Runway beacon after the last ring.
  if (f.rings >= RINGS.length && f.state === 'flying') {
    const ba = 0.15 + Math.sin(time * 3.2) * 0.05;
    g.cylinder(RUNWAY.x, 0, RUNWAY.z, 9, 13, 420, [0.4, 1, 0.55, ba], 14, 2);
  }
  // Cumulus clouds: clustered flattened spheres.
  for (const c of clouds) {
    const cx = c.x + ((time * c.drift) % 600);
    const col = [1.0, 0.85, 0.78, 0.78];
    g.sphere(cx, c.y, c.z, c.s * 0.5, col, 2, 0.55);
    g.sphere(cx + c.s * 0.46, c.y - c.s * 0.08, c.z + c.s * 0.16, c.s * 0.38, col, 2, 0.52);
    g.sphere(cx - c.s * 0.44, c.y - c.s * 0.05, c.z - c.s * 0.12, c.s * 0.35, col, 2, 0.52);
    g.sphere(cx + c.s * 0.08, c.y + c.s * 0.2, c.z, c.s * 0.38, [1, 0.93, 0.86, 0.82], 2, 0.58);
    g.sphere(cx - c.s * 0.18, c.y + c.s * 0.13, c.z + c.s * 0.2, c.s * 0.3, [1, 0.9, 0.84, 0.8], 2, 0.55);
  }
  // Volcano smoke puffs rising and drifting.
  const volcano = ISLANDS.find(i => i.volcano);
  for (let i = 0; i < 9; i++) {
    const t = (time * 0.055 + i / 9) % 1;
    const px = volcano.x + t * 150 + Math.sin(time * 0.7 + i) * 12;
    const py = volcano.h + 14 + t * 230;
    const pz = volcano.z - t * 60;
    g.sphere(px, py, pz, 20 + t * 58, [0.82, 0.78, 0.8, 0.34 * (1 - t * 0.6)], 2, 0.72);
  }
  // Lighthouse beam sweeping the water.
  const beamA = time * 0.45;
  const bx = 345 + Math.cos(beamA) * 520, bz = -330 + Math.sin(beamA) * 520;
  g.tri([345, 83, -330], [bx, 4, bz], [345 + Math.cos(beamA + 0.09) * 520, 4, -330 + Math.sin(beamA + 0.09) * 520],
    [1, 0.88, 0.5, 0.13], 2);
  // Birds circling Home Island.
  for (let i = 0; i < 7; i++) {
    const a = time * 0.11 + i * 0.9;
    const bx2 = Math.cos(a) * (300 + i * 26), bz2 = Math.sin(a) * (300 + i * 26);
    const by = 190 + Math.sin(time * 1.3 + i * 2) * 14;
    const flap = Math.sin(time * 9 + i * 1.7) * 3.4;
    const dirx = -Math.sin(a), dirz = Math.cos(a);
    g.tri([bx2, by, bz2], [bx2 - dirz * 9, by + flap, bz2 + dirx * 9], [bx2 + dirx * 4, by, bz2 + dirz * 4], [0.16, 0.16, 0.22]);
    g.tri([bx2, by, bz2], [bx2 + dirx * 4, by, bz2 + dirz * 4], [bx2 + dirz * 9, by + flap, bz2 - dirx * 9], [0.16, 0.16, 0.22]);
  }
  return g;
}

const VERT = `
attribute vec3 aPos; attribute vec4 aColor; attribute float aFlag;
uniform mat4 uMvp; uniform vec3 uCam;
varying vec4 vColor; varying vec3 vWorld; varying float vFlag; varying float vDist;
void main() {
  vColor = aColor; vWorld = aPos; vFlag = aFlag;
  vDist = distance(aPos, uCam);
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;
const FRAG = `
precision mediump float;
varying vec4 vColor; varying vec3 vWorld; varying float vFlag; varying float vDist;
uniform float uTime;
void main() {
  vec3 col = vColor.rgb;
  float alpha = vColor.a;
  if (vFlag > 0.5 && vFlag < 1.5) { // sea sparkle + sun glint
    float w1 = sin(vWorld.x * 0.055 + uTime * 1.1) * sin(vWorld.z * 0.047 - uTime * 0.9);
    float w2 = sin((vWorld.x - vWorld.z) * 0.008 - uTime * 0.45);
    float sparkle = smoothstep(0.95, 1.0, w1 * 0.55 + w2 * 0.6);
    float shallow = smoothstep(900.0, 120.0, length(vWorld.xz - vec2(430.0, 60.0)));
    col = mix(col, vec3(0.16, 0.72, 0.68), shallow * 0.45);
    col += vec3(1.0, 0.78, 0.45) * sparkle * 0.2;
    col += vec3(0.05, 0.1, 0.1) * w2;
  }
  if (vFlag < 2.5) { // haze toward the horizon (not for sky/glow)
    float fog = smoothstep(900.0, 5200.0, vDist);
    col = mix(col, vec3(0.99, 0.66, 0.47), fog * 0.78);
  }
  gl_FragColor = vec4(col, alpha);
}`;

export class Renderer {
  constructor(canvas, seed, palms) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;
    this.loc = {
      pos: gl.getAttribLocation(prog, 'aPos'),
      color: gl.getAttribLocation(prog, 'aColor'),
      flag: gl.getAttribLocation(prog, 'aFlag'),
      mvp: gl.getUniformLocation(prog, 'uMvp'),
      cam: gl.getUniformLocation(prog, 'uCam'),
      time: gl.getUniformLocation(prog, 'uTime'),
    };
    this.staticBuf = this.upload(buildStaticWorld(seed, palms));
    this.skyBuf = this.upload(buildSky());
    this.dynBuf = gl.createBuffer();
    this.planeBuf = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  upload(geo) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const arr = new Float32Array(geo.data);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    return { buf, count: arr.length / 8 };
  }

  drawBuffer(entry, dynamicData) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.buf ?? entry);
    let count;
    if (dynamicData) {
      const arr = new Float32Array(dynamicData);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      count = arr.length / 8;
    } else count = entry.count;
    const stride = 8 * 4;
    gl.enableVertexAttribArray(this.loc.pos);
    gl.vertexAttribPointer(this.loc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.loc.color);
    gl.vertexAttribPointer(this.loc.color, 4, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(this.loc.flag);
    gl.vertexAttribPointer(this.loc.flag, 1, gl.FLOAT, false, stride, 7 * 4);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  render(f, camera, time, clouds, showPlane) {
    const gl = this.gl;
    const w = this.canvas.width, h = this.canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.98, 0.62, 0.44, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const proj = perspective(1.08, w / h, 1.5, 11000);
    const view = lookAt(camera.eye, camera.center, camera.up);
    const mvp = multiply(proj, view);
    gl.uniformMatrix4fv(this.loc.mvp, false, mvp);
    gl.uniform3fv(this.loc.cam, camera.eye);
    gl.uniform1f(this.loc.time, time);
    // Sky dome follows the camera.
    gl.depthMask(false);
    const skyMvp = multiply(proj, lookAt([0, 0, 0],
      [camera.center[0] - camera.eye[0], camera.center[1] - camera.eye[1], camera.center[2] - camera.eye[2]],
      camera.up));
    gl.uniformMatrix4fv(this.loc.mvp, false, skyMvp);
    this.drawBuffer(this.skyBuf);
    // Sun disc + glow toward the west-northwest.
    const sunGeo = new Geo();
    const sunDir = normalize([-0.55, 0.16, -0.8]);
    const sunPos = [camera.eye[0] + sunDir[0] * 5800, camera.eye[1] + sunDir[1] * 5800, camera.eye[2] + sunDir[2] * 5800];
    sunGeo.sphere(sunPos[0], sunPos[1], sunPos[2], 340, [1, 0.82, 0.5, 0.11], 2, 1);
    sunGeo.sphere(sunPos[0], sunPos[1], sunPos[2], 125, [1, 0.92, 0.68, 1], 2, 1);
    gl.uniformMatrix4fv(this.loc.mvp, false, mvp);
    this.drawBuffer(this.planeBuf, sunGeo.data);
    gl.depthMask(true);
    this.drawBuffer(this.staticBuf);
    const dyn = buildDynamic(f, time, clouds);
    this.drawBuffer(this.dynBuf, dyn.data);
    if (showPlane) this.drawBuffer(this.planeBuf, buildPlane(f, time).data);
    return mvp;
  }
}
