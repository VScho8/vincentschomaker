// The road: a list of straights and bends, walked in two-metre steps into positions, headings and heights.
// South to north is -z. Distances are metres along the road, called `s` everywhere.
import { Vector3 } from 'three';
import { clamp, lerp } from './shared/kit.js';

const BENDS = [ // length, degrees turned (right is positive)
  [868, 0], [105, 84], [110, 0], [145, -66], [130, 12], [150, -32], [120, 0],
  [130, 18], [130, -16], [140, 0],                 // first exit
  [130, 28], [140, -28], [140, 0],                 // second exit
  [130, -24], [130, 20], [130, 0],                 // third exit
  [300, 16],                                       // the bridge
  [120, -20], [120, 14], [130, 0], [70, 8],        // fourth exit, in the trees
  [130, 0], [80, 60], [110, 0],                    // tunnel, then out on to the snow
  [135, -175], [130, 0], [135, 175], [140, 0], [50, 6], [60, 0], [120, -96], // hairpins, the overlook, and on out of sight
];
const HEIGHTS = [ // s, metres above the plain; crests every 230 m so the road rolls like a wave
  [0, 12.4], [30, 13], [145, 4], [260, 13], [375, 4], [490, 13], [605, 4], [720, 13], [835, 5], [900, 5], [1080, 6.5], [1240, 10],
  [1360, 15], [1500, 10], [1640, 13], [1800, 9], [1960, 14], [2100, 11], [2230, 18], [2400, 13], [2560, 17], [2720, 21], [2850, 25],
  [2980, 27], [3110, 25], [3240, 30], [3400, 41], [3570, 58], [3690, 63], [3790, 70], [3890, 78], [4020, 92], [4155, 106], [4290, 121], [4400, 131], [4478, 134], [4560, 136], [4660, 142],
];

export const PLACES = {
  letters: 860, about: 1240, sign: 1590, exits: [1980, 2390, 2780, 3450], bridge: [2856, 3108], tunnel: [3580, 3688], end: 4462,
};

const STEP = 2;
export const LENGTH = BENDS.reduce((n, b) => n + b[0], 0);
const N = Math.floor(LENGTH / STEP) + 1;
const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), H = new Float32Array(N), K = new Float32Array(N);

{ // bends ease in and out: curvature follows 1 - cos over each one
  let h = 0, x = 0, z = 0, b = 0, from = 0;
  for (let i = 0; i < N; i++) {
    const s = i * STEP;
    while (b < BENDS.length - 1 && s >= from + BENDS[b][0]) from += BENDS[b++][0];
    const [len, turn] = BENDS[b], t = clamp((s - from) / len);
    const k = ((turn * Math.PI) / 180 / len) * (1 - Math.cos(2 * Math.PI * t));
    X[i] = x; Z[i] = z; H[i] = h; K[i] = k;
    h += k * STEP; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP;
  }
}
{ // heights: monotone cubic through the list, so there is never an unplanned dip
  const n = HEIGHTS.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((HEIGHTS[i + 1][1] - HEIGHTS[i][1]) / (HEIGHTS[i + 1][0] - HEIGHTS[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * STEP;
    while (j < n - 2 && s > HEIGHTS[j + 1][0]) j++;
    const [s0, y0] = HEIGHTS[j], [s1, y1] = HEIGHTS[j + 1], w = s1 - s0, t = clamp((s - s0) / w), t2 = t * t, t3 = t2 * t;
    Y[i] = y0 * (2 * t3 - 3 * t2 + 1) + m[j] * w * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + m[j + 1] * w * (t3 - t2);
  }
}

const read = (A, s) => { const f = clamp(s / STEP, 0, N - 1.001), i = f | 0; return lerp(A[i], A[i + 1], f - i); };
export const heading = (s) => read(H, s);
export const bend = (s) => read(K, s);
export const heightAt = (s) => read(Y, s);
export const slope = (s) => (read(Y, s + 3) - read(Y, s - 3)) / 6;

// A point `side` metres right of the centre line and `up` metres above the road.
export function at(s, side = 0, up = 0, out = new Vector3()) {
  const h = read(H, s);
  return out.set(read(X, s) + Math.cos(h) * side, read(Y, s) + up, read(Z, s) + Math.sin(h) * side);
}

// Road samples in buckets, to answer "how far is this spot from the road, and how high is the road there?"
const CELL = 72, buckets = new Map();
const key = (cx, cz) => cx * 4096 + cz;
const skip = (s) => (s > PLACES.bridge[0] && s < PLACES.bridge[1]) || (s > PLACES.tunnel[0] + 4 && s < PLACES.tunnel[1] - 4);
const samples = [];
function addSample(x, y, z, s) {
  const k = key(Math.floor(x / CELL), Math.floor(z / CELL)), i = samples.push(x, y, z, s) / 4 - 1;
  buckets.has(k) ? buckets.get(k).push(i) : buckets.set(k, [i]);
}
for (let i = 0; i < N; i += 2) if (!skip(i * STEP)) addSample(X[i], Y[i], Z[i], i * STEP);
export function addRamp(points) { for (const p of points) addSample(p.x, p.y, p.z, p.s); }

const hit = { d: 999, y: 0, s: 0 };
export function nearRoad(x, z) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let best = 1e9, s = 0, w = 0, wy = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const list = buckets.get(key(cx + a, cz + b));
    if (!list) continue;
    for (const i of list) {
      const dx = samples[i * 4] - x, dz = samples[i * 4 + 2] - z, q = dx * dx + dz * dz;
      if (q < best) { best = q; s = samples[i * 4 + 3]; }
      const f = 1 / ((q + 2) * (q + 2)); // near samples win, but two legs of a hairpin blend
      w += f; wy += f * samples[i * 4 + 1];
    }
  }
  hit.d = Math.sqrt(best); hit.y = w ? wy / w : 0; hit.s = s;
  return hit;
}

export const plan = () => Array.from({ length: Math.ceil(N / 8) }, (_, i) => [X[i * 8], Z[i * 8], i * 8 * STEP]);
