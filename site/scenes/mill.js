// The roof half of the mould and the cutters that make it. The car lies upside down in it, so its
// roof scoop and the driver's helmet are pockets in the metal. The surface is a height map taken
// from the car itself; the shader works out how much of it has been cut so far.
import * as THREE from 'three';
import { bar, rounded } from '../geometry.js';
import { lathe } from '../toy.js';
import { lerp, clamp } from '../kit.js';
import { paint, solid, join, pause } from './stage.js';

export const SIDE = 4.3, PART = 0.25;                    // side of the block; height of the parting line on the car
export const SPRUE = [0.02, -1.26], RUNNER = 0.075;      // where the plastic comes in, and the channel's radius
const N = 512, HALF = N / 2, ROUGH = 0.17, FINE = 0.062; // height map, cutter radii
// Two curved channels from the sprue to the ends of the wheel pins on that side.
const GATES = [[0.895, -0.46], [-0.85, -0.485]];
export const runners = GATES.map(([x, z]) => Array.from({ length: 25 }, (_, i) => { const t = i / 24, u = 1 - t, b = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3], dot = (...v) => v.reduce((s, q, k) => s + q * b[k], 0); return [dot(SPRUE[0], lerp(SPRUE[0], x, 0.62), x * 1.03, x), dot(SPRUE[1], SPRUE[1] - 0.03, SPRUE[1] + 0.12, z)]; }));

// ---- Height map: how deep the mould is at every point, from the car's own triangles.
function depths(car) {
  const p = (car.index ? car.toNonIndexed() : car).attributes.position.array, d = new Float32Array(N * N), stage = new Float32Array(N * N), mask = new Float32Array(N * N), cell = (v) => ((v + SIDE / 2) / SIDE) * N - 0.5;
  for (let t = 0; t < p.length; t += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 3, 6].flatMap((k) => [cell(p[t + k]), p[t + k + 1] - PART, cell(-p[t + k + 2])]);
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (Math.abs(area) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= Math.min(N - 1, Math.max(az, bz, cz)); j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= Math.min(N - 1, Math.max(ax, bx, cx)); i++) {
      const u = ((bx - i) * (cz - j) - (bz - j) * (cx - i)) / area, v = ((cx - i) * (az - j) - (cz - j) * (ax - i)) / area, w = 1 - u - v;
      if (u > -0.001 && v > -0.001 && w > -0.001) { d[j * N + i] = Math.max(d[j * N + i], u * ay + v * by + w * cy); mask[j * N + i] = 1; }
    }
  }
  const groove = (x0, z0, x1, z1, r, deep) => {
    const [a, b, e, f, g] = [cell(x0), cell(z0), cell(x1), cell(z1), (r / SIDE) * N], l = (e - a) ** 2 + (f - b) ** 2 || 1;
    for (let j = Math.floor(Math.min(b, f) - g); j <= Math.max(b, f) + g; j++) for (let i = Math.floor(Math.min(a, e) - g); i <= Math.max(a, e) + g; i++) {
      const t = clamp(((i - a) * (e - a) + (j - b) * (f - b)) / l), q = Math.hypot(i - a - t * (e - a), j - b - t * (f - b)) / g, k = j * N + i;
      if (q < 1 && i >= 0 && j >= 0 && i < N && j < N) { const v = deep ?? r * Math.sqrt(1 - q * q); if (v > d[k] + 0.004) { d[k] = v; stage[k] = 1; } }
    }
  };
  for (const path of runners) path.slice(1).forEach((b, i) => groove(...path[i], ...b, RUNNER));
  groove(...SPRUE, ...SPRUE, 0.13, 0.1);
  // Vents: shallow slots from the far corners to the outside, so the air can get out.
  for (const [x, z, x1, z1] of [[1.5, 0.45, 2.15, 0.45], [1.3, 0.62, 1.3, 2.15], [-0.45, 0.6, -0.45, 2.15], [-1.32, 0.8, -1.32, 2.15], [-1.5, 0.35, -2.15, 0.35]]) groove(x, z, x1, z1, 0.05, 0.018);
  return { d: soften(d, 2), stage, mask };
}
// Averages the map over a few cells. Every wall gets a slight slope, as a real mould has to have.
function soften(src, r) {
  const run = (from, step, across) => { const to = new Float32Array(N * N); for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { let s = 0; for (let q = -r; q <= r; q++) s += from[a * across + clamp(b + q, 0, N - 1) * step]; to[a * across + b * step] = s / (2 * r + 1); } return to; };
  return run(run(src, 1, N), N, 1);
}
// The car's outline at the parting line, or a ragged rim around it: how much of a small disc is car.
function rim(mask) {
  const M = N / 4, w = 4, small = new Float32Array(M * M), blur = (src, dx, dy) => src.map((_, k) => { let s = 0; for (let q = -w; q <= w; q++) { const x = (k % M) + q * dx, y = Math.floor(k / M) + q * dy; s += x < 0 || y < 0 || x >= M || y >= M ? 0 : src[y * M + x]; } return s / (2 * w + 1); });
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) small[j * M + i] = mask[(j * 4 + 2) * N + i * 4 + 2];
  const soft = blur(blur(small, 1, 0), 0, 1), read = (src, m, x, z) => { const u = ((x + SIDE / 2) / SIDE) * m - 0.5, v = ((z + SIDE / 2) / SIDE) * m - 0.5, i = clamp(Math.floor(u), 0, m - 2), j = clamp(Math.floor(v), 0, m - 2), a = u - i, b = v - j; return lerp(lerp(src[j * m + i], src[j * m + i + 1], a), lerp(src[(j + 1) * m + i], src[(j + 1) * m + i + 1], a), b); };
  return { edge: (x, z) => 0.5 - read(mask, N, x, z), ragged: (x, z) => 0.075 + 0.07 * Math.sin(x * 5.3 + 1.7 * Math.sin(z * 4.1)) * Math.sin(z * 6.1 + x * 2.3) - read(soft, M, x, z) };
}
// What a flat cutter of radius r can reach: the deepest its middle may go, and what it then leaves.
function reachable(d, r) {
  const M = N / 2, small = new Float32Array(M * M), R = (r / SIDE) * M, disc = [[0, 0]];
  for (const [q, n] of [[1, 20], [0.66, 12], [0.33, 6]]) for (let i = 0; i < n; i++) disc.push([Math.round(q * R * Math.cos((i / n) * 6.2832)), Math.round(q * R * Math.sin((i / n) * 6.2832))]);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) small[j * M + i] = d[j * 2 * N + i * 2];
  // Cells at depth 0 cannot be reached, and most of the block is at depth 0, so those are skipped.
  const middle = new Float32Array(M * M), left = new Float32Array(M * M), each = (src, use) => { for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) if (src[k] > 0) use(i, j, k, src[k]); };
  each(small, (i, j, k, deep) => { for (let n = 0; n < disc.length && deep > 0; n++) { const x = i + disc[n][0], y = j + disc[n][1]; deep = x < 0 || y < 0 || x >= M || y >= M ? 0 : Math.min(deep, small[y * M + x]); } middle[k] = deep > 0.05 ? deep - 0.02 : 0; });
  each(middle, (i, j, k, deep) => { for (let n = 0; n < disc.length; n++) { const x = i + disc[n][0], y = j + disc[n][1], o = y * M + x; if (x >= 0 && y >= 0 && x < M && y < M && left[o] < deep) left[o] = deep; } });
  return { middle, left, at: (x, z) => middle[clamp(Math.round(((z + SIDE / 2) / SIDE) * M), 0, M - 1) * M + clamp(Math.round(((x + SIDE / 2) / SIDE) * M), 0, M - 1)] };
}

// ---- Toolpaths: back and forth along x, one row after the other.
const X = [-1.72, 1.72], Z = [-0.92, 0.92];
const rows = (step) => Math.round((Z[1] - Z[0]) / step) + 1;
const ROWS = { rough: rows(ROUGH * 1.25), fine: rows(FINE * 1.1) };
const along = (n, p) => { const s = clamp(p) * n, k = Math.min(n - 1, Math.floor(s)), f = s - k; return [lerp(X[0], X[1], k % 2 ? 1 - f : f), lerp(Z[0], Z[1], k / (n - 1))]; };

const CUTS = /* glsl */`
  uniform sampler2D cuts; uniform vec3 done; varying vec2 vPlan;
  // When a cutter of radius r first gets to a point, from 0 to 1.
  float reached(vec2 p, float n, float r) {
    float gap = ${(Z[1] - Z[0]).toFixed(3)} / (n - 1.0), k0 = floor((p.y - ${Z[0].toFixed(3)}) / gap + 0.5), best = 9.0;
    for (float i = -2.0; i < 3.0; i++) {
      float k = k0 + i, dz = abs(p.y - ${Z[0].toFixed(3)} - k * gap);
      if (k < 0.0 || k > n - 1.0 || dz > r) continue;
      float back = mod(k, 2.0), lead = sqrt(r * r - dz * dz), x = back > 0.5 ? ${X[1].toFixed(3)} - p.x - lead : p.x - ${X[0].toFixed(3)} - lead;
      best = min(best, (k + clamp(x / ${(X[1] - X[0]).toFixed(3)}, 0.0, 1.0)) / n);
    }
    return best;
  }
  float depthAt(vec2 p) {
    vec3 c = texture2D(cuts, p / ${SIDE.toFixed(3)} + 0.5).rgb;
    if (done.z >= 1.0) return c.r;
    float d = 0.0;
    if (done.x > 0.0 && c.g > 0.0 && reached(p, ${ROWS.rough.toFixed(1)}, ${ROUGH.toFixed(3)}) < done.x) d = c.g;
    if (done.y > 0.0 && c.b < 0.5 && reached(p, ${ROWS.fine.toFixed(1)}, ${FINE.toFixed(3)}) < done.y) d = max(d, c.r);
    if (done.z > 0.0 && c.b >= 0.5 && length(p - vec2(${SPRUE.map((v) => v.toFixed(3)).join(', ')})) < done.z * 4.0) d = c.r;
    return d;
  }`;

// The top face as a grid: fine around the car, coarse outside.
function sheet(half) {
  const lines = (inner, step) => { const n = Math.round((inner * 2) / step), l = Array.from({ length: n + 1 }, (_, i) => -inner + (i * inner * 2) / n), out = Array.from({ length: 5 }, (_, i) => inner + ((half - inner) * (i + 1)) / 5); return [...out.map((v) => -v).reverse(), ...l, ...out]; };
  const xs = lines(1.74, 0.0145), zs = lines(1.36, 0.0145), w = xs.length, pos = new Float32Array(w * zs.length * 3), idx = [];
  zs.forEach((z, j) => xs.forEach((x, i) => pos.set([x, 0, z], (j * w + i) * 3)));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + w; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(w * zs.length * 2), 2)); g.setIndex(idx); return g;
}

export async function roofHalf(car) {
  const { d, stage, mask } = depths(car); await pause();
  const rough = reachable(d, ROUGH); await pause();
  const fine = reachable(d, FINE); await pause();
  const data = new Uint16Array(N * N * 4), half = THREE.DataUtils.toHalfFloat, M = N / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; data[k * 4] = half(d[k]); data[k * 4 + 1] = half(Math.min(d[k] || 9, rough.left[(j >> 1) * M + (i >> 1)])); data[k * 4 + 2] = half(stage[k]); }
  const cuts = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  cuts.magFilter = cuts.minFilter = THREE.LinearFilter; cuts.needsUpdate = true;
  const uniforms = { cuts: { value: cuts }, done: { value: new THREE.Vector3(0, 0, 0) } }, metal = paint('#d5dadd', 0.3, 1);
  metal.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${CUTS}`).replace('#include <begin_vertex>', 'vPlan = position.xz; vec3 transformed = vec3(position.x, -depthAt(position.xz), position.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform mat3 normalMatrix;\n${CUTS}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        float e = 0.0062, deep = depthAt(vPlan);
        vec2 slope = vec2(depthAt(vPlan + vec2(e, 0.0)) - depthAt(vPlan - vec2(e, 0.0)), depthAt(vPlan + vec2(0.0, e)) - depthAt(vPlan - vec2(0.0, e))) / (2.0 * e);
        // Tool marks: wide arcs of the face mill on top, arcs of the big cutter, fine ridges of the small one.
        bool face = deep < 0.03; float R = face ? 1.05 : ${ROUGH.toFixed(3)}, gap = face ? 1.43 : ${((Z[1] - Z[0]) / (ROWS.rough - 1)).toFixed(4)}, dz = mod(vPlan.y - ${Z[0].toFixed(3)} + gap * 0.5, gap) - gap * 0.5;
        float lead = sqrt(max(0.0, R * R - dz * dz)), run = (vPlan.x + lead) * (face ? 26.0 : 60.0);
        vec2 marks = normalize(vec2(max(lead, 0.02), -dz)) * cos(run * 6.2832) * 0.09 * (1.0 - smoothstep(0.25, 0.7, fwidth(run)));
        bool smoothed = done.y >= 1.0 || (!face && reached(vPlan, ${ROWS.fine.toFixed(1)}, ${FINE.toFixed(3)}) < done.y);
        if (!face && smoothed) { float ridge = vPlan.y / ${(FINE * 1.1).toFixed(4)}; marks = vec2(0.0, cos(ridge * 6.2832) * 0.13 * (1.0 - smoothstep(0.25, 0.7, fwidth(ridge)))); }
        normal = normalize(normalMatrix * normalize(vec3(slope.x + marks.x, 1.0, slope.y + marks.y)));`)
      .replace('#include <aomap_fragment>', 'float shade = mix(1.0, 0.42, smoothstep(0.0, 0.4, deep)); reflectedLight.indirectDiffuse *= shade; reflectedLight.indirectSpecular *= shade;');
  };
  metal.customProgramCacheKey = () => 'milled';
  const group = new THREE.Group(), s = SIDE / 2, edge = 0.2, corner = (h) => rounded([[-h, -h, edge], [h, -h, edge], [h, h, edge], [-h, h, edge]], 0, true, 6), in_ = s - 0.03;
  const top = new THREE.Mesh(sheet(in_), metal);
  top.receiveShadow = true; top.frustumCulled = false; group.add(top);
  solid(bar(corner(s + 0.12), -1.05, 0, { holes: [[[-in_, -in_], [in_, -in_], [in_, in_], [-in_, in_]]], bevel: 0.018 }).rotateX(-Math.PI / 2), paint('#ccd2d6', 0.34, 1), group);
  solid(bar(corner(s - 0.05), -1.03, -0.62).rotateX(-Math.PI / 2), paint('#ccd2d6', 0.4, 1), group);
  const steps = (n, reach) => Array.from({ length: n * 60 + 1 }, (_, i) => { const [x, z] = along(n, i / (n * 60)); return new THREE.Vector3(x, 0.012 - reach.at(x, z), z); });
  return {
    group, done: uniforms.done.value, rim: rim(mask),
    path: { rough: steps(ROWS.rough, rough), fine: steps(ROWS.fine, fine) },
    // Where the middle of each cutter's tip is.
    tip: (name, p) => { const [x, z] = along(ROWS[name], p), r = name === 'rough' ? rough : fine; return [x, -r.at(x, z), z]; },
    onRunner: (p) => { const q = p < 0.5 ? 1 - p * 2 : p * 2 - 1, path = runners[p < 0.5 ? 0 : 1], f = q * 24, i = Math.min(23, Math.floor(f)); return [lerp(path[i][0], path[i + 1][0], f - i), -RUNNER, lerp(path[i][1], path[i + 1][1], f - i)]; },
  };
}

// An end mill with four twisted flutes in its holder. The tip is at y = 0.
export function endMill(r, long) {
  const seg = 48, high = 30, pos = [], idx = [], flutes = long * 0.72;
  for (let k = 0; k <= high; k++) for (let i = 0; i <= seg; i++) {
    const y = (k / high) * flutes, a = (i / seg) * Math.PI * 2, f = ((a / (Math.PI / 2)) % 1 + 1) % 1, q = r * (f < 0.12 ? 1 : f < 0.62 ? lerp(0.58, 0.95, ((f - 0.12) / 0.5) ** 1.6) : lerp(0.95, 1, (f - 0.62) / 0.38)), w = a + (y / r) * 0.52;
    pos.push(q * Math.cos(w), y, q * Math.sin(w));
  }
  for (let k = 0; k < high; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const n = pos.length / 3; pos.push(0, 0.01, 0); for (let i = 0; i < seg; i++) idx.push(n, i, i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const tool = new THREE.Group(), steel = paint('#dfe3e6', 0.2, 1);
  solid(join([g, lathe([[0.001, flutes - 0.02], [r, flutes - 0.02], [r, long + 0.1]], 32)]), steel, tool);
  const q = 0.45 + r * 3.2, holder = solid(lathe([[0.001, 0], [0.26, 0], [0.3, 0.06], [0.3, 0.3], [0.44, 0.42], [0.46, 0.5], [0.46, 1.5], [0.7, 1.56], [0.72, 1.8], [0.72, 9]].map(([x, y]) => [x * q, long + y * q]), 40), paint('#2c3338', 0.34, 0.85), tool); holder.castShadow = false;
  return tool;
}
