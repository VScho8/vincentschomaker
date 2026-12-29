// Cylinder 3, Ingenics: a factory as a model. Cranes set eight machines down in an empty hall, and two
// lorries back up to its doors. The way of one part through the machines starts as a tangle. They are
// lifted into a U-shaped line, the painted route turns into a conveyor, and there is room for a ninth.
import * as THREE from 'three';
import { box, cyl, ball, lathe, hose } from '../toy.js';
import { lerp, inv, clamp, smooth, damp } from '../kit.js';
import { stage, paint, solid, join, drawn, painted, track, between, pause } from './stage.js';

const W = 12, D = 7.8, NEW = 4;                          // size of the hall, and which machine comes last
// Where each machine stands, [x, z, quarter turns]: in the tangle, in the U, and with the new one in it.
export const STEPS = [
  [[-3.5, -2.35, 0], [-3.6, -1.75, 0], [-3.75, -1.75, 0]], [[2.5, 2.3, 1], [-1.2, -1.75, 0], [-1.55, -1.75, 0]], [[-1.2, 2.45, 2], [1.2, -1.75, 0], [0.65, -1.75, 0]], [[3.9, -2.1, 1], [3.6, -1.75, 0], [2.85, -1.75, 0]],
  [[4.6, 0, 3], [4.6, 0, 3], [4.6, 0, 3]],
  [[-3.4, 1.35, 0], [3.6, 1.75, 2], [2.85, 1.75, 2]], [[0.9, -2.45, 2], [1.2, 1.75, 2], [0.65, 1.75, 2]], [[-0.6, 0, 3], [-1.2, 1.75, 2], [-1.55, 1.75, 2]], [[4.1, 0.55, 1], [-3.6, 1.75, 2], [-3.75, 1.75, 2]],
];
const ORDER = [0, 1, 6, 2, 7, 3, 5, 8];                  // a place has to be empty before the next machine lands on it
const HOP = [0, 1, 0, 1, 0, 1, 0, 1].map((k) => 1.7 + k * 1.5);
// They move four at a time, with a pause between the two halves.
export const when = (i) => { const k = ORDER.indexOf(i), t = k < 4 ? 0.12 + k * 0.03 : 0.31 + (k - 4) * 0.033; return [t, t + 0.09]; };
// The route is drawn; four machines move, then the others, the conveyor comes, a ninth machine joins; more parts leave the hall.
export const intro = 6.6, steps = [[[0.1, 3.4, 'how to look at a specific process in the big picture']], [[0.3, 3.4, 'improving production lines and plant layouts'], [0.5, 3.4, 'improving production lines and plant layouts'], [0.62, 2.2, 'I developed a production line, considering lean principles and optimising for a short takt time'], [0.84, 3.6, 'a revised layout on a factory floor to accommodate new equipment']], [[1, 3.4]]];
// The aisles the part takes in the tangle, three corners for every leg.
const DOOR = -7, AISLES = [
  [[-6.3, -1.9], [-5.6, -2.05], [-4.7, -2.3]], [[-1.7, -1.65], [-0.1, -1.1], [1.35, 0.7]], [[1.5, 2.45], [0.6, 2.5], [-0.2, 2.5]], [[0.2, 1.75], [1.2, 0.8], [2.5, -0.75]],
  [[2.1, -1.2], [-1.0, -1.15], [-1.75, 0.2]], [[-2.4, 0.1], [-1.9, -0.95], [-0.6, -1.65]], [[0.7, -1.5], [0.3, -1.1], [-0.2, -0.7]], [[0.6, 0.35], [1.6, 0.5], [2.8, 0.55]], [[2.2, 1.25], [-1.4, 1.2], [-3.4, 0.35]],
];

// Where machine i is at moment t: x, height, z, turn.
export function placeAt(i, t) {
  const [a, u, v] = STEPS[i], join_ = smooth(0.63, 0.7, t);
  if (i === NEW) return [v[0], 5.5 * (1 - smooth(0.715, 0.8, t)), v[1], v[2]];
  const [t0, t1] = when(i), k = inv(t0, t1, t), go = smooth(0.22, 0.78, k), hop = HOP[ORDER.indexOf(i)];
  return [lerp(lerp(a[0], u[0], go), v[0], join_), hop * smooth(0, 0.26, k) * (1 - smooth(0.74, 1, k)), lerp(lerp(a[1], u[1], go), v[1], join_), lerp(a[2], u[2], go)];
}
// How far machine i is on its way down from the crane, while the hall is being filled.
const LAND = 0.31, FIRST = 0.1, NEXT = 0.074, arrive = (i, u) => (u - FIRST - NEXT * (i > NEW ? i - 1 : i)) / LAND;
// The way of the part, as a smooth line through all machines that are part of it.
export function routeAt(t, shift = []) {
  const at = (i) => { const [x, , z] = placeAt(i, t); return [x + (shift[i]?.[0] ?? 0), z + (shift[i]?.[1] ?? 0)]; }, list = STEPS.map((_, i) => i).filter((i) => i !== NEW), straight = smooth(0.13, 0.52, t), on = smooth(0.69, 0.75, t), pts = [[DOOR, -1.75]];
  list.forEach((i, k) => {
    const p = pts.at(-1), q = at(i);
    if (k === 4) { const far = lerp(Math.max(p[0], q[0]) + 0.75, 4.6 + (shift[NEW]?.[0] ?? 0), on), mid = (shift[NEW]?.[1] ?? 0) * on; [[lerp(p[0], far, 0.72), p[1]], [far, mid], [lerp(q[0], far, 0.72), q[1]]].forEach((s, j) => pts.push([lerp(AISLES[k][j][0], s[0], straight), lerp(AISLES[k][j][1], s[1], straight)])); }
    else [0.25, 0.5, 0.75].forEach((f, j) => pts.push([lerp(AISLES[k][j][0], lerp(p[0], q[0], f), straight), lerp(AISLES[k][j][1], lerp(p[1], q[1], f), straight)]));
    pts.push(q);
  });
  const p = pts.at(-1); [0.25, 0.5, 0.75].forEach((f, j) => pts.push([lerp(AISLES[8][j][0], lerp(p[0], DOOR, f), straight), lerp(AISLES[8][j][1], lerp(p[1], 1.75, f), straight)])); pts.push([DOOR, 1.75]);
  return new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
}

// ---- Machines. The part enters on the left and leaves on the right, 0.3 above the floor. Each one
// is a list of shapes per material, plus what moves: [shapes per material, how it moves with time].
const B = (w, h, d, x, y, z, r = 0.03) => box(w, h, d, Math.min(r, w * 0.45, h * 0.45, d * 0.45)).translate(x, y, z);
const C = (r, h, x, y, z, turn, seg = 18) => { const g = cyl(r, h, { seg, b: Math.min(0.02, r * 0.3) }); if (turn === 'x') g.rotateZ(Math.PI / 2); if (turn === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
const mouths = (w = 1.3) => [B(0.03, 0.36, 0.5, -w / 2, 0.42, 0, 0.01), B(0.03, 0.36, 0.5, w / 2, 0.42, 0, 0.01)];
const feet = (w = 1.3, d = 1) => [B(w - 0.08, 0.08, d - 0.08, 0, 0.04, 0, 0.02)];
const dwell = (x) => smooth(0.15, 0.4, x % 1) - smooth(0.6, 0.85, x % 1);
const MACHINES = [
  { white: [B(1.3, 0.62, 1, 0, 0.38, 0, 0.06), B(0.5, 0.14, 1, -0.36, 0.76, 0, 0.05)], dark: [...mouths(), ...feet(), B(0.4, 0.02, 0.62, 0.28, 0.7, 0)], steel: [C(0.03, 0.9, -0.1, 0.86, 0.42), C(0.03, 0.9, -0.1, 0.86, -0.42)], // saw
    moves: [[{ white: [B(0.26, 0.2, 1.02, 0, 0, 0, 0.05)], steel: [C(0.3, 0.03, 0.2, 0, 0, 'z', 26)] }, (g, s) => g.position.set(0.02, 1.2 - 0.22 * dwell(s * 0.4), 0)]] },
  { white: [B(1.3, 0.96, 1, 0, 0.54, 0, 0.07), B(0.72, 0.16, 0.6, 0.12, 1.08, -0.1, 0.05)], dark: [...mouths(), ...feet(), B(0.72, 0.42, 0.03, -0.14, 0.72, 0.5, 0.04), B(0.2, 0.26, 0.03, 0.46, 0.74, 0.5, 0.02)], glow: [B(0.5, 0.03, 0.02, -0.14, 0.86, 0.515, 0.008)], moves: [] }, // mill
  { white: [B(1.24, 0.34, 0.96, 0, 0.2, 0, 0.05), B(1.0, 0.24, 0.8, 0, 1.24, 0, 0.06)], dark: [...feet(), ...mouths(1.24).map((g) => g.scale(1, 0.4, 1))], steel: [-1, 1].flatMap((a) => [-1, 1].map((b) => C(0.055, 0.95, a * 0.4, 0.72, b * 0.3))), // press
    moves: [[{ white: [B(0.94, 0.16, 0.74, 0, 0, 0, 0.03)], dark: [B(0.5, 0.08, 0.46, 0, -0.11, 0, 0.01)] }, (g, s) => g.position.set(0, 0.92 - 0.27 * Math.max(0, Math.sin(s * 2.4)) ** 0.4, 0)]] },
  { white: [B(1.3, 0.22, 1, 0, 0.15, 0, 0.04), C(0.17, 0.2, 0, 0.36, -0.28)], dark: [...feet(), B(1.3, 0.03, 0.03, 0, 0.62, -0.48, 0.01), B(0.03, 0.4, 0.03, -0.62, 0.44, -0.48, 0.01), B(0.03, 0.4, 0.03, 0.62, 0.44, -0.48, 0.01)], // robot
    moves: [[{ accent: [C(0.12, 0.16, 0, 0.08, 0), B(0.13, 0.52, 0.14, 0, 0.38, 0, 0.05)], white: [C(0.1, 0.22, 0, 0.64, 0, 'x'), B(0.11, 0.11, 0.5, 0, 0.66, 0.24, 0.045)], dark: [C(0.05, 0.22, 0, 0.55, 0.48), B(0.16, 0.05, 0.1, 0, 0.44, 0.48, 0.015)] }, (g, s) => { g.position.set(0, 0.44 - 0.09 * dwell(s * 0.5), -0.28); g.rotation.y = 0.95 * Math.sin(s * 1.57); }]] },
  { accent: [B(1.5, 0.3, 1.16, 0, 0.21, 0, 0.05), B(1.5, 0.16, 1.16, 0, 1.24, 0, 0.06), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => B(0.12, 0.9, 0.12, a * 0.67, 0.78, b * 0.5, 0.03)))], dark: [...feet(1.5, 1.16), ...mouths(1.5).map((g) => g.scale(1, 0.4, 1))], glass: [B(1.2, 0.8, 0.02, 0, 0.77, 0.52, 0.008), B(1.2, 0.8, 0.02, 0, 0.77, -0.52, 0.008)], // the new one
    moves: [-1, 1].map((q) => [{ white: [B(0.1, 0.42, 0.1, 0, -0.2, 0, 0.03), B(0.42, 0.09, 0.09, -q * 0.17, -0.42, 0, 0.03)], dark: [C(0.09, 0.1, 0, 0, 0), C(0.035, 0.18, -q * 0.36, -0.5, 0)], glow: [ball(0.045, 8).translate(-q * 0.36, -0.6, 0)] }, (g, s) => { g.position.set(q * 0.36, 1.14, 0); g.rotation.y = 0.7 * Math.sin(s * 2.1 + q); }]) },
  { white: [new THREE.CylinderGeometry(0.44, 0.44, 1.3, 26, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.46, 0), B(1.3, 0.38, 0.88, 0, 0.27, 0, 0.03)], dark: [...mouths(1.32), ...feet()], steel: [C(0.09, 0.44, 0.3, 1.02, 0), C(0.12, 0.05, 0.3, 1.26, 0)], glow: [B(0.02, 0.05, 0.4, -0.672, 0.56, 0, 0.008), B(0.02, 0.05, 0.4, 0.672, 0.56, 0, 0.008)], moves: [] }, // oven
  { white: [B(1.3, 0.5, 1, 0, 0.31, 0, 0.05), C(0.24, 0.62, -0.3, 0.86, -0.14, null, 26), C(0.24, 0.62, 0.28, 0.86, -0.14, null, 26)], dark: [...mouths(), ...feet()], steel: [C(0.2, 0.05, -0.3, 1.19, -0.14, null, 26), C(0.2, 0.05, 0.28, 1.19, -0.14, null, 26), hose([[-0.3, 1.2, -0.14], [-0.3, 1.36, -0.14], [0, 1.4, -0.14], [0.28, 1.36, -0.14], [0.28, 1.2, -0.14]], 0.035, { seg: 20 }), C(0.035, 0.5, 0, 0.72, 0.3)], moves: [] }, // wash
  { white: [B(1.3, 0.08, 0.5, 0, 0.5, -0.36, 0.02), B(1.3, 0.3, 0.1, 0, 0.92, -0.46, 0.02), B(1.3, 0.22, 0.6, 0, 0.16, 0, 0.04)], dark: [...feet(), B(0.06, 0.46, 0.4, -0.58, 0.27, -0.36), B(0.06, 0.46, 0.4, 0.58, 0.27, -0.36), B(0.05, 0.6, 0.05, -0.58, 0.8, -0.48), B(0.05, 0.6, 0.05, 0.58, 0.8, -0.48)], accent: [-0.42, -0.14, 0.14, 0.42].map((x) => B(0.2, 0.12, 0.1, x, 0.88, -0.38, 0.02)), moves: [] }, // assembly
  { white: [B(1.3, 0.24, 1, 0, 0.16, 0, 0.04), B(0.12, 0.95, 0.12, 0, 0.7, 0.42, 0.03), B(0.12, 0.95, 0.12, 0, 0.7, -0.42, 0.03), B(0.2, 0.14, 1.02, 0, 1.2, 0, 0.04)], dark: [...feet()], moves: [[{ dark: [B(0.2, 0.26, 0.2, 0, 0, 0, 0.03)], glow: [B(0.05, 0.015, 0.05, 0, -0.135, 0, 0.005)] }, (g, s) => g.position.set(0, 1.0, 0.26 * Math.sin(s * 1.9))]] }, // inspection
];

export default async function floor(ctx) {
  const { scene, camera, sun } = stage(ctx, { wall: '#1d3f97', glow: '#5f86e6', base: '#16307a', mirror: '#b9cdf5', floor: -0.24, lamp: [-6, 11, 5], reach: 7.6, shade: 0.34, power: 2.5, share: 0.7, map: 1536 });
  await pause();
  sun.shadow.radius = 4;
  const tone = { white: paint('#c4cde0', 0.4), dark: paint('#17254d', 0.35, 0.3), steel: paint('#c3ccd8', 0.25, 0.9), accent: paint('#d98400', 0.42, 0, { envMapIntensity: 0.5 }), glow: new THREE.MeshBasicMaterial({ color: '#ffb347' }), glass: paint('#a8c4ff', 0.05, 0, { transparent: true, opacity: 0.28 }) };

  // ---- The hall: a painted floor, low walls with two doors, and a lorry at each of them.
  const plan = await painted(2048, 1331, (g, w, h) => {
    const X = (x) => (x / W + 0.5) * w, Y = (z) => (z / D + 0.5) * h, U = w / W;
    g.fillStyle = '#2f58c4'; g.fillRect(0, 0, w, h); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.13)';
    for (let i = 1; i < 48; i++) { g.globalAlpha = i % 4 ? 0.55 : 1.3; g.beginPath(); g.moveTo((i * w) / 48, 0); g.lineTo((i * w) / 48, h); if (i < 31) { g.moveTo(0, (i * h) / 31); g.lineTo(w, (i * h) / 31); } g.stroke(); } g.globalAlpha = 1;
    // Where the machines used to stand.
    g.setLineDash([16, 12]); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.5)'; STEPS.forEach(([[x, z, q]], i) => { if (i === NEW) return; const [a, b] = q % 2 ? [1.12, 1.42] : [1.42, 1.12]; g.strokeRect(X(x) - (a * U) / 2, Y(z) - (b * U) / 2, a * U, b * U); }); g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.font = '800 74px Anybody, Arial'; g.textBaseline = 'middle'; g.save(); g.translate(X(-5.35), Y(-2.85)); g.fillText('IN', 0, 0); g.restore(); g.fillText('OUT', X(-5.35), Y(2.95));
  });
  solid(box(W + 0.24, 0.24, D + 0.24, 0.05), paint('#132c73', 0.7), scene, [0, -0.125, 0]).castShadow = false;
  solid(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), paint('#ffffff', 0.62, 0, { map: plan }), scene, [0, 0.002, 0]).castShadow = false;
  const x0 = -W / 2, gap = 0.62, walls = solid(join([B(W + 0.24, 0.36, 0.12, 0, 0.18, -D / 2 - 0.06), B(W + 0.24, 0.36, 0.12, 0, 0.18, D / 2 + 0.06), B(0.12, 0.36, D, W / 2 + 0.06, 0.18, 0), B(0.12, 0.36, D / 2 - 1.75 - gap, x0 - 0.06, 0.18, -(D / 2 + 1.75 + gap) / 2), B(0.12, 0.36, 3.5 - gap * 2, x0 - 0.06, 0.18, 0), B(0.12, 0.36, D / 2 - 1.75 - gap, x0 - 0.06, 0.18, (D / 2 + 1.75 + gap) / 2)]), tone.white, scene);
  const lorries = new THREE.Group(); scene.add(lorries);
  for (const z of [-1.75, 1.75]) {
    solid(join([B(2.6, 0.1, 1.1, -8.35, 0.12, z), B(0.04, 0.8, 1.1, -9.62, 0.56, z, 0.01), B(2.6, 0.8, 0.04, -8.35, 0.56, z - 0.53, 0.01), B(0.7, 0.86, 1.02, -10.1, 0.56, z, 0.1)]), tone.white, lorries);
    solid(join([-7.6, -8.1, -9.9].flatMap((x) => [-0.45, 0.45].map((s) => C(0.19, 0.14, x, -0.05, z + s, 'z')))), tone.dark, lorries); solid(B(0.1, 0.34, 0.86, -10.43, 0.72, z, 0.03), tone.dark, lorries);
  }

  await pause();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), V = new THREE.Vector3();
  // ---- Machines, numbered in the order the part visits them, each with a signal light on top.
  const stand = (shapes, parent) => { for (const [k, list] of Object.entries(shapes)) if (tone[k] && list.length) { const m = solid(join(list), tone[k], parent); if (k === 'glow' || k === 'glass') m.castShadow = false; } };
  const machines = MACHINES.map((m, i) => {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body); scene.add(g); stand(m, body); solid(C(0.012, 0.2, 0.5, 1.3, -0.36), tone.dark, body); solid(C(0.012, 1.1, 0.5, 0.7, -0.46), tone.dark, body);
    const moving = m.moves.map(([shapes, how]) => { const q = new THREE.Group(); body.add(q); stand(shapes, q); return [q, how]; });
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: drawn(128, 128, (q) => { q.fillStyle = '#fff'; q.font = '800 108px Anybody, Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(i + 1, 64, 70); }), transparent: true, depthWrite: false })); n.renderOrder = 1; scene.add(n);
    return { g, body, moving, n, busy: 0 };
  });
  const lamps = new THREE.InstancedMesh(cyl(0.045, 0.14, { seg: 12 }), new THREE.MeshBasicMaterial(), 9), red = new THREE.Color('#ff3d2e'), green = new THREE.Color('#4dff9a'), tint = new THREE.Color(); lamps.frustumCulled = false; scene.add(lamps);

  // What a crane carries a machine with: a frame, straps that run past the machine to its foot, and the rope.
  const X = 0.8, Z = 0.64, UPTO = 1.62, HOOK = 2.45, rope = (a, b, r) => { const v = new THREE.Vector3(...b).sub(V.set(...a)), l = v.length(); return cyl(r, l, { seg: 6, b: 0 }).applyQuaternion(Q.setFromUnitVectors(UP, v.divideScalar(l))).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); }, four = [-1, 1].flatMap((a) => [-1, 1].map((b) => [a * X, b * Z]));
  const tackle = [
    [join([B(2 * X + 0.07, 0.07, 0.07, 0, UPTO, Z, 0.02), B(2 * X + 0.07, 0.07, 0.07, 0, UPTO, -Z, 0.02), B(0.07, 0.07, 2 * Z, X, UPTO, 0, 0.02), B(0.07, 0.07, 2 * Z, -X, UPTO, 0, 0.02), C(0.1, 0.22, 0, HOOK + 0.05, 0)]), tone.accent],
    [join([...four.map(([x, z]) => B(0.04, UPTO - 0.05, 0.04, x, (UPTO + 0.05) / 2, z, 0.01)), ...four.map(([x, z]) => rope([x, UPTO, z], [0, HOOK, 0], 0.018)), rope([0, HOOK, 0], [0, HOOK + 14, 0], 0.024)]), tone.white],
  ].map(([g, m]) => { const o = new THREE.InstancedMesh(g, m, 8); o.castShadow = true; o.frustumCulled = false; scene.add(o); return o; });

  // ---- The route: dashes of paint that grow into the slats of a conveyor, with rails beside them.
  const N = 420, dash = new THREE.InstancedMesh(box(1, 1, 1, 0.12), paint('#e39a08', 0.5, 0, { emissive: '#ff9d00', emissiveIntensity: 0.22, envMapIntensity: 0.5 }), N), rails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), tone.steel, 300);
  const legs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.24, 0.05), tone.dark, 120), P = 20, parts = new THREE.InstancedMesh(box(0.3, 0.24, 0.3, 0.035), paint('#ffffff', 0.45), P), load = new THREE.InstancedMesh(box(0.3, 0.24, 0.3, 0.035), tone.accent, 32);
  for (const m of [dash, rails, legs, parts, load]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  const raw = new THREE.Color('#8d97a8'), done = new THREE.Color('#d98400');
  // People: they carry parts through the tangle, and later stand inside the U.
  const crew = 5, bodies = new THREE.InstancedMesh(join([lathe([[0.001, 0], [0.085, 0], [0.1, 0.12], [0.075, 0.32], [0.045, 0.37], [0.001, 0.37]], 14)]), paint('#e2441a', 0.6, 0, { envMapIntensity: 0.6 }), crew), heads = new THREE.InstancedMesh(ball(0.075, 12), paint('#ffffff', 0.4), crew); for (const m of [bodies, heads]) { m.castShadow = true; m.frustumCulled = false; scene.add(m); }

  const pick = new THREE.Raycaster(), flat = new THREE.Plane(UP, 0), shift = STEPS.map(() => [0, 0]), goal = STEPS.map(() => [0, 0]), home = STEPS.map(() => [0, 0]);
  const put = (mesh, i, x, y, z, turn, sx, sy, sz) => mesh.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, turn), S.set(sx, sy, sz)));
  let phase = 0, held = -1, hold = [0, 0], spin = 0, now = 0;
  // Do machines i and j need the same piece of floor, if i stands at x, z?
  const half = (i) => (Math.round(placeAt(i, now)[3]) % 2 ? [0.55, 0.7] : [0.7, 0.55]), clash = (i, x, z, j) => { const a = half(i), b = half(j), p = machines[j].g.position; return i !== j && machines[j].g.visible && Math.abs(p.x - x) < a[0] + b[0] && Math.abs(p.z - z) < a[1] + b[1]; }, blocked = (i, x, z) => machines.some((_, j) => clash(i, x, z, j));

  // The hall is long: in a broad window it lies across, in a tall one it leads away from the reader.
  const broad = track([
    [0, { at: [-0.9, 0.2, 0.6], az: -36, el: 26, w: 11, h: 6.4 }],
    [0.1, { at: [-0.3, 0.1, 0.2], az: -26, el: 41, w: 12, h: 8 }],
    [0.3, { at: [-0.2, 0, 0], az: -10, el: 53, w: 12.6, h: 9 }],
    [0.5, { at: [-0.3, 0, 0], az: -2, el: 48, w: 12.6, h: 8.6 }],
    [0.62, { at: [-0.3, 0.2, 0], az: -14, el: 36, w: 12.4, h: 7.6 }],
    [0.72, { at: [2.4, 0.5, 0], az: -26, el: 28, w: 7.6, h: 5.6 }],
    [0.84, { at: [2.9, 0.5, 0], az: -20, el: 26, w: 7.2, h: 5.2 }],
    [1, { at: [-2.4, 0.2, 0.4], az: -34, el: 30, w: 13.6, h: 8 }],
  ]), tall = track([
    [0, { at: [-0.5, 0.2, 0.2], az: -66, el: 33, w: 9.8, h: 8.6 }],
    [0.1, { at: [-0.1, 0, 0.1], az: -62, el: 46, w: 9.9, h: 10 }],
    [0.3, { at: [-0.1, 0, 0], az: -66, el: 55, w: 9.6, h: 10.4 }],
    [0.5, { at: [-0.1, 0, 0], az: -60, el: 50, w: 9.9, h: 10 }],
    [0.62, { at: [-0.1, 0.2, 0], az: -62, el: 39, w: 9.8, h: 9 }],
    [0.72, { at: [2.6, 0.5, 0], az: -40, el: 30, w: 5.8, h: 6 }],
    [0.84, { at: [3, 0.5, 0], az: -32, el: 27, w: 5.6, h: 6 }],
    [1, { at: [-3.2, 0.2, 0.4], az: -62, el: 30, w: 9.6, h: 8 }],
  ]);
  const comeBroad = track([
    [-1, { at: [0, 0, 0], az: -6, el: 62, w: 12.8, h: 9.4 }],
    [-0.62, { at: [-0.1, 0.5, 0.1], az: -14, el: 43, w: 12.4, h: 8.6 }],
    [0, { at: [-0.9, 0.2, 0.6], az: -36, el: 26, w: 11, h: 6.4 }],
  ]), comeTall = track([
    [-1, { at: [0, 0, 0], az: -86, el: 60, w: 8.8, h: 11.6 }],
    [-0.62, { at: [-0.1, 0.5, 0], az: -78, el: 45, w: 9.2, h: 10.6 }],
    [0, { at: [-0.5, 0.2, 0.2], az: -66, el: 33, w: 9.8, h: 8.6 }],
  ]);
  return {
    scene, camera, hint: 'Drag a machine to a new place',
    // Optional: a machine can be picked up and put down anywhere else. The route follows, and the machine stays
    // there until the story moves it on.
    get action() { return goal.some(([x, z]) => x || z) ? { label: 'Put the machines back', icon: 'undo', run: () => goal.forEach((g) => { g[0] = g[1] = 0; }) } : null; },
    over(ray) { pick.ray.copy(ray); const hit = pick.intersectObjects(machines.filter((m) => m.g.visible).map((m) => m.g), true)[0]; if (!hit) return -1; let o = hit.object; while (o.parent !== scene) o = o.parent; return machines.findIndex((m) => m.g === o); },
    grab(ray) { held = this.over(ray); if (held < 0) return false; pick.ray.intersectPlane(flat, V); hold = [V.x - shift[held][0], V.z - shift[held][1]]; return true; },
    drag(ray) { if (held < 0 || !ray.intersectPlane(flat, V)) return; const [x, , z] = placeAt(held, now); shift[held] = [clamp(x + V.x - hold[0], -W / 2 + 0.8, W / 2 - 0.8) - x, clamp(z + V.z - hold[1], -D / 2 + 0.8, D / 2 - 0.8) - z]; },
    drop() {
      if (held < 0) return;
      // The nearest free place.
      const [x, , z] = placeAt(held, now), at = shift[held]; let best = null;
      for (let r = 0; r < 6 && !best; r += 0.1) for (let a = 0; a < 6.28 && !best; a += r ? 0.26 : 9) { const p = [clamp(x + at[0] + r * Math.cos(a), -W / 2 + 0.8, W / 2 - 0.8), clamp(z + at[1] + r * Math.sin(a), -D / 2 + 0.8, D / 2 - 0.8)]; if (!blocked(held, ...p)) best = p; }
      goal[held] = best ? [best[0] - x, best[1] - z] : [0, 0]; home[held] = [x, z]; held = -1;
    },
    update({ t, time, dt, aspect }) {
      const line = smooth(0.5, 0.58, t), drawnIn = inv(0, 0.085, t), rebuilt = smooth(0.1, 0.125, t) * (1 - smooth(0.57, 0.62, t)), landing = smooth(0.655, 0.69, t), closed = smooth(0.795, 0.835, t), flowing = t < 0.4 ? 1 - rebuilt : 1 - Math.max(rebuilt, landing * (1 - closed));
      const u = t + 1; now = t; walls.scale.y = Math.max(0.01, smooth(0, 0.12, u)); lorries.position.x = -10 * (1 - smooth(0.6, 0.98, u)); lorries.visible = u > 0.6;
      // Whatever the reader has moved stays there, until the story moves that machine or needs its place.
      shift.forEach((s, i) => {
        if (i === held) return;
        const g = goal[i]; if (g[0] || g[1]) { const [x, , z] = placeAt(i, t); if (Math.hypot(x - home[i][0], z - home[i][1]) > 0.02 || machines.some((m, j) => j !== held && !goal[j][0] && !goal[j][1] && Math.hypot(...shift[j]) < 0.05 && clash(i, x + g[0], z + g[1], j))) g[0] = g[1] = 0; }
        for (const a of [0, 1]) { s[a] = damp(s[a], g[a], 6, dt); if (Math.abs(s[a] - g[a]) < 0.001) s[a] = g[a]; }
      });
      machines.forEach((m, i) => {
        const [x, hop, z, q] = placeAt(i, t), k = i === NEW ? 1 : clamp(arrive(i, u)), hang = 1 - smooth(0.35, 0.9, k), y = hop + 10.5 * (1 - k) ** 2.2, astray = i === held || shift[i][0] !== goal[i][0] || shift[i][1] !== goal[i][1];
        m.g.visible = i !== NEW ? k > 0 : t > 0.71; m.lift = damp(m.lift ?? 0, astray && blocked(i, x + shift[i][0], z + shift[i][1]) ? 1.7 : i === held ? 0.35 : 0, 10, dt); if (m.lift < 0.001) m.lift = 0;
        m.g.position.set(x + shift[i][0] + 0.13 * hang * Math.sin(time * 2.6 + i), y + m.lift, z + shift[i][1] + 0.1 * hang * Math.cos(time * 2.2 + i * 2)); m.body.rotation.y = (-q * Math.PI) / 2 + (i % 2 ? 0.5 : -0.5) * hang; m.busy += dt * flowing * (y > 0.01 ? 0 : 1) * (t > 0.6 ? 1.15 : 0.7);
        // Once the machine stands, the straps are let go and the crane pulls its tackle up again.
        if (i !== NEW) { const off = u < 1.3 ? 14 * inv(1.06, 1.75, arrive(i, u)) ** 1.8 : 20, on = u < 1.3 && k > 0 && off < 14 ? 1 : 0; M.compose(V.copy(m.g.position).setY(m.g.position.y + off), Q.setFromAxisAngle(UP, m.body.rotation.y), S.setScalar(on)); for (const o of tackle) o.setMatrixAt(i > NEW ? i - 1 : i, M); } for (const [g, how] of m.moving) how(g, m.busy + i * 0.7);
        m.n.position.set(x + shift[i][0] + (i === NEW ? -1.05 : 0), 0.012, z + shift[i][1] + (i === NEW ? 0 : 0.92)); m.n.visible = m.g.visible; m.n.material.opacity = 1 - smooth(0.05, 0.6, y + (m.lift > 0.5 ? m.lift : 0));
        const c = Math.cos(m.body.rotation.y), s = Math.sin(m.body.rotation.y); put(lamps, i, m.g.position.x + 0.5 * c - 0.46 * s, m.g.position.y + 1.4, m.g.position.z - 0.5 * s - 0.46 * c, 0, m.g.visible ? 1 : 0, m.g.visible ? 1 : 0, m.g.visible ? 1 : 0); lamps.setColorAt(i, tint.lerpColors(red, green, t < 0.4 ? (Math.sin(time * 1.3 + i * 2.4) > 0.3 ? 1 : 0) * (1 - rebuilt) : flowing));
      });
      lamps.instanceMatrix.needsUpdate = lamps.instanceColor.needsUpdate = true; for (const o of tackle) { o.visible = t < 0; o.instanceMatrix.needsUpdate = o.visible; }

      // The route, and everything that lies on it.
      const curve = routeAt(t, shift); curve.arcLengthDivisions = 260; const length = curve.getLength(), step = 0.2, n = Math.min(N, Math.floor(length / step)), nx = STEPS[NEW][2][0] + shift[NEW][0], nz = shift[NEW][1], inside = (p) => landing > 0 && Math.abs(p.x - nx) < 0.66 && Math.abs(p.z - nz) < 0.84;
      phase += (dt * (t < 0.4 ? 1.1 : 1.35) * flowing) / length; spin = (phase * length) % step;
      for (let i = 0; i < N; i++) {
        if (i >= n) { put(dash, i, 0, -9, 0, 0, 0, 0, 0); continue; }
        const s = (i * step + spin) / length, k = Math.min(1, s), p = curve.getPointAt(k), d = curve.getTangentAt(k), show = (k < drawnIn * 1.02 ? 1 : 0) * (inside(p) ? 1 - landing : 1);
        put(dash, i, p.x, lerp(0.014, 0.265, line), p.z, Math.atan2(-d.z, d.x), lerp(0.12, 0.17, line) * show, lerp(0.02, 0.05, line), lerp(0.08, 0.4, line) * show);
      }
      const rs = 0.24, rn = line > 0 ? Math.min(150, Math.floor(length / rs)) : 0; rails.count = rn * 2; legs.count = Math.min(120, Math.floor(rn / 3) * 2);
      for (let i = 0; i < rn; i++) { const k = (i + 0.5) / rn, p = curve.getPointAt(k), d = curve.getTangentAt(k), a = Math.atan2(-d.z, d.x), show = line * (inside(p) ? 1 - landing : 1); for (const s of [0, 1]) { const q = s ? 0.24 : -0.24; put(rails, i * 2 + s, p.x - d.z * q, 0.29 * line - 0.03, p.z + d.x * q, a, length / rn + 0.02, 0.07 * show, 0.035 * show); if (i % 3 === 0 && (i / 3) * 2 + s < 120) put(legs, (i / 3) * 2 + s, p.x - d.z * q, 0.12 * line - 0.01, p.z + d.x * q, a, show, line, show); } }

      // Parts: grey when they come in, a little more finished after each machine.
      const riding = 1 - rebuilt; parts.visible = riding > 0.01 && t > 0.03;
      const many = t < 0.4 ? 9 : 16; for (let i = 0; i < P; i++) { const k = (i / many + phase) % 1, p = curve.getPointAt(k), d = curve.getTangentAt(k), show = i < many && k < drawnIn ? riding * smooth(0, 0.02, k) * smooth(1, 0.985, k) * (inside(p) ? 0 : 1) : 0; put(parts, i, p.x, lerp(0.16, 0.41, line), p.z, Math.atan2(-d.z, d.x), show, show, show); parts.setColorAt(i, tint.lerpColors(raw, done, clamp(k * 1.15 - 0.08))); }
      parts.instanceMatrix.needsUpdate = parts.instanceColor.needsUpdate = dash.instanceMatrix.needsUpdate = rails.instanceMatrix.needsUpdate = legs.instanceMatrix.needsUpdate = true;
      const full = lerp(5, 32, smooth(0.84, 0.99, t)); for (let i = 0; i < 32; i++) { const s = lorries.visible ? smooth(i, i + 1, full) : 0; put(load, i, lorries.position.x - 9.4 + ((i % 14) >> 1) * 0.34, 0.3 + Math.floor(i / 14) * 0.25 + 1.2 * (1 - s), 1.75 + (i % 2 ? 0.17 : -0.17), 0, s, s, s); } load.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < crew; i++) {
        // In the tangle they follow the route; in the U each looks after the machines on both sides.
        const k = (i / crew + phase * 0.8 + 0.06) % 1, p = curve.getPointAt(k), d = curve.getTangentAt(k), inU = [lerp(-3.4, 2.4, i / (crew - 1)), 0.62 * Math.sin(time * 0.55 + i * 1.9)], w = smooth(0.11, 0.2, t); let x = lerp(p.x - d.z * 0.34, inU[0], w), z = lerp(p.z + d.x * 0.34, inU[1], w);
        // Everyone walks around the machines.
        for (const { g } of machines) if (g.visible && g.position.y < 0.5) { const a = x - g.position.x, b = z - g.position.z, l = Math.hypot(a, b) || 1; if (l < 1.25) { const far = lerp(0.88, 1.25, (l / 1.25) ** 2) / l; x = g.position.x + a * far; z = g.position.z + b * far; } }
        const y = 0.03 * Math.abs(Math.sin(time * 7 + i)), big = drawnIn < 1 ? smooth(k, k + 0.05, drawnIn) : 1;
        put(bodies, i, x, y, z, 0, big, big, big); put(heads, i, x, y + 0.43 * big, z, 0, big, big, big);
      }
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;

      return { shot: t < 0 ? between(comeTall(t), comeBroad(t), smooth(0.8, 1.2, aspect)) : between(tall(t), broad(t), smooth(0.8, 1.2, aspect)) };
    },
  };
}
