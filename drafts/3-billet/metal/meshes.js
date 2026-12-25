// The tools, built from turned profiles, and one curled chip.

const TAU = Math.PI * 2;
export const STEEL = 0, OXIDE = 1, HONED = 2;

// Stacks rings into a solid. Each ring gives z, a radius (or a function of the angle) and a finish.
// Every band between two rings gets its own normals, so edges stay crisp.
function turned(rings, around) {
  const at = rings.map(({ z, r, twist = 0 }) => Array.from({ length: around + 1 }, (_, i) => {
    const a = (i / around) * TAU, radius = typeof r === 'function' ? r(a - twist) : r;
    return [Math.cos(a) * radius, Math.sin(a) * radius, z];
  }));
  const data = [], index = [];
  for (let k = 0; k + 1 < rings.length; k++) {
    if (rings[k].gap) continue;
    const first = data.length / 7;
    for (let i = 0; i <= around; i++) {
      const p = at[k][i], q = at[k + 1][i];
      const next = at[k][i === around ? 1 : i + 1], last = at[k][i === 0 ? around - 1 : i - 1];
      const next2 = at[k + 1][i === around ? 1 : i + 1], last2 = at[k + 1][i === 0 ? around - 1 : i - 1];
      const u = [0, 1, 2].map((c) => next[c] - last[c] + next2[c] - last2[c]), v = [0, 1, 2].map((c) => q[c] - p[c]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const size = Math.hypot(...n) || 1;
      const finish = rings[k].finish, f = typeof finish === 'function' ? finish((i / around) * TAU) : finish;
      data.push(...p, n[0] / size, n[1] / size, n[2] / size, f, ...q, n[0] / size, n[1] / size, n[2] / size, f);
    }
    for (let i = 0; i < around; i++) {
      const a = first + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  return { data: new Float32Array(data), index: new Uint16Array(index), stride: 7 };
}

// Three-flute end mill, radius 1. Below 1 the length is in radii.
export function cutter() {
  const flute = (a) => {
    const u = (((a * 3) / TAU) % 1 + 1) % 1;
    if (u < 0.26) return 1 - (u / 0.26) * 0.05;
    const v = (u - 0.26) / 0.74;
    return 0.95 - 0.46 * Math.sin(Math.PI * v ** 0.86) + 0.05 * v ** 6;
  };
  const rings = [{ z: 0, r: 0.02, finish: STEEL }, { z: 0.02, r: flute, finish: HONED }];
  for (let k = 1; k <= 30; k++) rings.push({ z: (k / 30) * 3.7, r: k > 26 ? (a) => Math.max(flute(a), 0.5 + (k - 26) * 0.12) : flute, twist: (k / 30) * 3.7 * 0.68, finish: HONED });
  rings.push({ z: 3.72, r: 0.99, finish: STEEL }, { z: 7, r: 0.99, finish: STEEL });
  return turned(rings, 72);
}

// Collet nut, holder, grooved flange, taper and pull stud, in pixels.
export function holder() {
  const nut = (r) => (a) => ((a / TAU * 8) % 1 < 0.28 ? r * 0.86 : r);
  const flange = (r) => (a) => (Math.abs(Math.cos(a)) > 0.965 ? Math.min(r, 34) : r);
  return turned([
    { z: 0, r: 9, finish: OXIDE }, { z: 0, r: 17, finish: OXIDE }, { z: 7, r: nut(23), finish: OXIDE }, { z: 26, r: nut(24), finish: OXIDE }, { z: 29, r: 22, finish: HONED },
    { z: 31, r: 19.5, finish: HONED }, { z: 54, r: 21, finish: HONED }, { z: 58, r: 25, finish: HONED },
    { z: 59, r: flange(43), finish: HONED }, { z: 67, r: flange(44), finish: OXIDE }, { z: 70, r: flange(38), finish: OXIDE }, { z: 75, r: flange(38), finish: OXIDE }, { z: 78, r: flange(44), finish: HONED }, { z: 86, r: flange(44), finish: HONED },
    { z: 87, r: 30, finish: STEEL }, { z: 90, r: 29.5, finish: HONED }, { z: 150, r: 17, finish: STEEL }, { z: 152, r: 15, finish: OXIDE },
    { z: 153, r: 7.5, finish: HONED }, { z: 164, r: 7.5, finish: HONED }, { z: 166, r: 11, finish: HONED }, { z: 173, r: 11, finish: HONED }, { z: 177, r: 7, finish: STEEL }, { z: 177, r: 0.01, finish: STEEL },
  ], 64);
}

// Face mill with eight bright inserts, radius 1.
export function faceMill() {
  const N = 8, seat = (a) => (((a * N) / TAU) % 1 + 1) % 1;
  const body = (r) => (a) => { const u = seat(a); return u < 0.16 ? 1 * (r / 0.93) : u > 0.62 ? r * (0.80 + 0.13 * Math.abs(u - 0.81) / 0.19) : r; };
  const insert = (a) => (seat(a) < 0.17 ? HONED : OXIDE);
  return turned([
    { z: 0, r: 0.72, finish: OXIDE }, { z: 0, r: body(0.93), finish: insert }, { z: 0.13, r: body(0.93), finish: insert }, { z: 0.15, r: body(0.9), finish: OXIDE },
    { z: 0.30, r: body(0.88), finish: OXIDE }, { z: 0.36, r: 0.72, finish: OXIDE }, { z: 0.38, r: 0.46, finish: OXIDE }, { z: 0.56, r: 0.44, finish: HONED },
    { z: 0.57, r: 0.52, finish: HONED }, { z: 0.70, r: 0.53, finish: OXIDE }, { z: 0.73, r: 0.46, finish: OXIDE }, { z: 0.79, r: 0.46, finish: OXIDE }, { z: 0.82, r: 0.53, finish: HONED },
    { z: 0.95, r: 0.53, finish: HONED }, { z: 0.96, r: 0.34, finish: HONED }, { z: 1.5, r: 0.20, finish: STEEL }, { z: 1.51, r: 0.09, finish: HONED }, { z: 1.62, r: 0.09, finish: HONED }, { z: 1.63, r: 0.13, finish: HONED }, { z: 1.7, r: 0.13, finish: STEEL }, { z: 1.7, r: 0.001, finish: STEEL },
  ], 128);
}

// A curl of swarf, about one unit across.
export function chip() {
  const STEPS = 12, data = [], index = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS, a = t * 4.4, r = 0.34 + 0.26 * t, w = 0.20 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.12));
    for (const side of [-1, 1]) {
      data.push(Math.cos(a) * r, Math.sin(a) * r, side * w + t * 0.35, Math.cos(a), Math.sin(a), 0.12 * side);
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  return { data: new Float32Array(data), index: new Uint16Array(index), stride: 6 };
}
