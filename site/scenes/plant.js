// Cylinder 3, Ingenics: manufacturing from the top down. One camera move through a scale model, from the
// region into a plant and to one of its stations, and back out to the table on which the model stands.
// In between the line is laid out anew, and for the takt every station gets its work beside it as a stack
// of blocks, one for each unit of time: the waste goes, the rest is levelled, and the line runs faster.
import * as THREE from 'three';
import { lerp, inv, clamp, smooth, damp } from '../kit.js';
import { stage, paint, solid, track, between, pause } from './stage.js';
import { coupe, figure, Arms, B, C, join, AXLES, TYRE, TRACK, TIP } from '../coupe.js';
import { region, table, curve, many, put, saw, TABLE } from './region.js';

// The scene from its intro on; every step ends with the words that it shows.
export const intro = 2.4, steps = [
  [[0.1, 2.4, 'my first exposure to manufacturing from the top down'], [0.23, 3, 'how to look at a specific process in the big picture of the final product']],
  [[0.34, 2.4, 'improving production lines and plant layouts'], [0.47, 2.8, 'decisions at the plant level ripple through cost, throughput and quality'], [0.58, 2.8, 'considering lean principles'], [0.68, 2.8, 'optimising for a short takt time'], [0.8, 2.6, 'to accommodate new equipment and a completely new process']],
  [[0.93, 3.2, 'how they scope a problem, communicate with clients and deliver under pressure'], [1, 2, 'how much effective teamwork drives results']],
];

// ---- The line. The hall is 11 by 6.9 and lies with its x axis up the board. Cars stand at twelve places of
// the line, and the stations at some of them. It was a winding line, becomes a U, and then a longer one.
const N = 12, K = 0.2, HX = 5.5, HZ = 3.45, WALL = 0.62, LEG = 1.7, EXTRA = 3.7, BELT = 0.1, DECK = 0.12, ROLLERS = 168; // the height of the rollers, and of a car on its skid
const bend = (x) => Array.from({ length: 7 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * (i + 0.5)) / 7; return [x + LEG * Math.cos(a), LEG * Math.sin(a)]; }), U = (x) => curve([[-6.75, -LEG], [-3, -LEG], [x - 2.8, -LEG], [x - 0.3, -LEG], ...bend(x), [x - 0.3, LEG], [x - 2.8, LEG], [-3, LEG], [-6.75, LEG]]);
const LINES = [curve([[-6.75, -1.7], [-5, -1.7], [-3.7, -1.55], [-2.85, -0.85], [-1.9, -0.55], [-1.1, -1.1], [-0.24, -1.65], [0.79, -1.5], [1.6, -0.85], [2.5, -0.75], [3.3, -1.25], [4.1, -1.2], [4.6, -0.5], [4.6, 0.4], [4.15, 1.25], [3.3, 1.65], [2.4, 1.7], [1.2, 1.68], [0.3, 1.4], [-0.45, 0.85], [-1.2, 0.62], [-1.95, 0.85], [-2.7, 1.4], [-3.6, 1.68], [-5, 1.7], [-6.75, 1.7]]), U(2.9), U(5.7)];
const HOISTS = [[1, 'guts', 0.8], [2, 'body', 0.97], [4, 'cabin', 1.34]], WELD = 3, WHEELS = 8, FINISH = 9, CHECK = 10, FRESH = 6; // places on the line
// The work of the seven stations: how many blocks each has at first, and which of them are waste.
const WORK = [[1, 4, [2]], [2, 9, [1, 4, 6]], [3, 4, [1]], [4, 6, [2, 4]], [8, 8, [2, 5]], [9, 4, [3]], [10, 5, [0, 3]]], LEVEL = 4, HIGH = 0.13, IN = 0.86;
const BLOCKS = (() => {
  const list = [], stacks = WORK.map(([, n, waste], s) => { const stack = []; for (let i = 0; i < n; i++) { const b = { s, i, waste: waste.includes(i) }; list.push(b); if (!b.waste) { b.k = stack.length; b.to = s; b.l = b.k; stack.push(b); } } return stack; });
  // What a stack has too much goes to the nearest one that has room.
  stacks.forEach((stack, s) => { while (stack.length > LEVEL) { const b = stack.pop(), to = stacks.map((q, i) => [q.length < LEVEL ? Math.abs(i - s) : 99, i]).sort((p, q) => p[0] - q[0])[0][1]; b.to = to; b.l = stacks[to].length; stacks[to].push(b); } });
  return list;
})();
// The bed of the line: a shallow trough with a rail on each side, which bends with the line.
const EDGE = [[-0.27, 0.05], [-0.27, 0.097], [-0.24, 0.097], [-0.24, 0.062], [0.24, 0.062], [0.24, 0.097], [0.27, 0.097], [0.27, 0.05]], RINGS = 180;
function trough() {
  const m = EDGE.length - 1, pos = new Float32Array((RINGS + 1) * m * 6), nor = new Float32Array(pos.length), idx = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < m; j++) { const a = (i * m + j) * 2, b = a + m * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  return { g, bend(on) {
    for (let i = 0, k = 0; i <= RINGS; i++) { const [x, z, r] = on(i / RINGS), sx = Math.sin(r), sz = Math.cos(r); for (let j = 0; j < m; j++) { const [p, y] = EDGE[j], [q, h] = EDGE[j + 1], up = q - p, side = y - h, l = Math.hypot(up, side); for (const [w, v] of [EDGE[j], EDGE[j + 1]]) { pos.set([x + w * sx, v, z + w * sz], k); nor.set([(side / l) * sx, up / l, (side / l) * sz], k); k += 3; } } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  } };
}
const world = (x, z, y = 0) => [z, y, -x];               // from the hall to the region

export default async function plant(ctx) {
  const { scene, camera, sun, ground } = stage(ctx, { wall: '#b2afa9', glow: '#e9e7e2', base: '#99958f', mirror: '#ebebea', floor: -20, lamp: [-7, 12, 5], power: 2.1, shade: 0.3, share: 0.36, map: 2048 });
  ground.scale.setScalar(5);
  const tone = { white: paint('#dcdcda', 0.75), board: paint('#c3c3bf', 0.85), card: paint('#bbbab5', 0.85), dark: paint('#2c2e33', 0.5), blue: paint('#1f4bd8', 0.38), steel: paint('#c3c7cc', 0.3, 0.8) };
  const { white, dark, blue, steel } = tone, glass = paint('#1a2130', 0.12, 0.2), floor = paint('#a5a5a1', 0.85), chalk = new THREE.MeshStandardMaterial({ color: '#dcdcda', roughness: 0.8, transparent: true }), coat = paint('#3a3f4a', 0.7), shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const land = region(scene, tone); await pause();
  const room = table(scene, tone); await pause();

  // ---- The hall, with a dock where the parts come in and one where the cars leave.
  const hall = new THREE.Group(); hall.rotation.y = Math.PI / 2; land.g.add(hall);
  const wall = (w, d, x, z) => B(w, WALL, d, x, WALL / 2, z, 0.004), dock = (z) => [B(1.3, 0.6, 0.06, -6.75, 0.3, z - 0.42), B(1.3, 0.6, 0.06, -6.75, 0.3, z + 0.42), B(0.06, 0.6, 0.84, -7.37, 0.3, z), B(1.36, 0.07, 0.94, -6.75, 0.62, z)];
  const slab = solid(B(1, 0.05, HZ * 2, 0.5, 0.025, 0, 0.004), floor, hall, [-HX, 0, 0]), sides = solid(join([-1, 1].map((q) => B(1, WALL, 0.1, 0.5, WALL / 2, q * HZ, 0.0015))), white, hall, [-HX, 0, 0]); solid(join([B(2, 0.04, 1.06, -6.45, 0.02, -LEG, 0.01), B(2, 0.04, 1.06, -6.45, 0.02, LEG, 0.01)]), floor, hall);
  solid(join([wall(0.1, 2.3, 0.05 - HX, 0), wall(0.1, 1.1, 0.05 - HX, 0.55 - HZ), wall(0.1, 1.1, 0.05 - HX, HZ - 0.55), ...dock(-LEG), ...dock(LEG)]), white, hall);
  const end = solid(B(0.1, WALL, HZ * 2 + 0.1, 0, WALL / 2, 0, 0.004), white, hall);
  // Its roof is lifted off and put down on the table, where it still lies at the end.
  const roof = new THREE.Group(); scene.add(roof); const teeth = Array.from({ length: 10 }, (_, i) => (i - 5) * 1.12); solid(join(teeth.map((x) => saw(1.12, HZ * 2 + 0.16, 0.42).translate(x, 0, 0))), white, roof); solid(join(teeth.map((x) => B(0.02, 0.26, HZ * 1.85, x - 0.005, 0.24, 0, 0.004))), glass, roof);

  // ---- The line itself, and the cars on it: every part is one mesh with one copy for each car, and one more
  // for the part that is on its way.
  const bed = trough(), belt = many(C(0.02, 0.47, 0, BELT - 0.02, 0, 'z', 10), paint('#a7a9ab', 0.5), ROLLERS, hall), c = coupe(), parts = {
    pan: [many(join([c.pan, B(4.3, 0.1, 0.14, 0, -0.05, 0.5), B(4.3, 0.1, 0.14, 0, -0.05, -0.5), ...[-1.9, 0, 1.9].map((x) => B(0.14, 0.09, 0.9, x, -0.05, 0)), ...[AXLES[0] - 0.6, AXLES[1] + 0.6].map((x) => B(0.12, 0.3, 0.9, x, 0.12, 0))]), dark, N, hall)], guts: [many(c.guts, steel, N + 1, hall)], body: [many(c.body, blue, N + 1, hall)], cabin: [many(c.glass, glass, N + 1, hall), many(c.roof, blue, N + 1, hall)], lamps: [many(c.lamps, shine, N, hall)],
  }, WHEEL = 4 * N + 20, tyres = many(c.tyre, dark, WHEEL, hall), rims = many(c.rim, steel, WHEEL, hall);
  hall.add(new THREE.Mesh(bed.g, paint('#7f8287', 0.75))); hall.children.at(-1).receiveShadow = true; hall.children.at(-1).frustumCulled = false;
  await pause();
  // The hoists. A part comes out of its box, is picked up and set down on the car.
  const DEEP = 0.8, RAIL = 0.585, fixed = HOISTS.map(() => new THREE.Group()), cabinet = join([B(1.06, 0.03, 0.46, 0, 0.47, -1.29, 0.01), B(1.06, 0.46, 0.03, 0, 0.23, -1.51, 0.01), B(0.03, 0.46, 0.46, 0.515, 0.23, -1.29, 0.01), B(0.03, 0.46, 0.46, -0.515, 0.23, -1.29, 0.01)]);
  const frame = join([...[-0.53, 0.53].flatMap((x) => [C(0.022, RAIL, x, RAIL / 2, 0.51, null, 8), C(0.022, RAIL, x, RAIL / 2, -0.99, null, 8), B(0.035, 0.035, 1.57, x, RAIL, -0.24, 0.008)]), ...[-0.3, 0.3].map((x) => B(0.05, BELT - 0.05, 0.66, x, 0.05 + (BELT - 0.05) / 2, -1.07, 0.01))]);
  fixed.forEach((o) => { hall.add(o); solid(frame, white, o); solid(cabinet, white, o); });
  const crabs = many(join([B(1.02, 0.03, 0.05, 0, RAIL - 0.035, 0, 0.008), B(0.2, 0.05, 0.12, 0, RAIL - 0.045, 0, 0.01)]), dark, 3, hall), ropes = many(join([-0.12, 0.12].map((x) => C(0.004, 1, x, -0.5, 0, null, 5))), dark, 3, hall), grips = many(join([B(0.3, 0.014, 0.08, 0, 0.007, 0, 0.004), B(0.05, 0.014, 0.24, 0.12, 0.007, 0, 0.004), B(0.05, 0.014, 0.24, -0.12, 0.007, 0, 0.004)]), dark, 3, hall);
  // The robots: four that weld, four that put on the wheels, two that do the rest. Racks hold the wheels.
  const arms = new Arms(hall, 10, 0.21, white, dark), rack = new THREE.Group(), OFF = 0.56, FAR = 0.3, PITCH = 0.052, SIDES = [0, 1, 2, 3].map((i) => [AXLES[i >> 1] * K, i % 2 ? 1 : -1, i < 2 ? 1 : -1]); hall.add(rack); // where along the car, which side, and which way the rack lies
  solid(join(SIDES.flatMap(([x, z, out]) => { const m = x + out * (FAR + 0.31), y = 0.05; return [B(0.44, 0.07, 0.11, x + out * (FAR + 0.09), y + 0.034, z * OFF, 0.005), B(0.2, 0.012, 0.19, m, 0.262, z * OFF, 0.004), B(0.2, 0.21, 0.012, m, y + 0.105, z * OFF - 0.09, 0.004), B(0.2, 0.21, 0.012, m, y + 0.105, z * OFF + 0.09, 0.004), B(0.012, 0.21, 0.18, m + out * 0.095, y + 0.105, z * OFF, 0.004)]; })), white, rack);
  // Where the cars are checked: an arch of light. Racks with material at the stations without a hoist.
  const arch = new THREE.Group(), stores = [WELD, FINISH].map(() => new THREE.Group()); hall.add(arch); solid(join([B(0.07, 0.5, 0.05, 0, 0.3, 0.36), B(0.07, 0.5, 0.05, 0, 0.3, -0.36), B(0.07, 0.05, 0.77, 0, 0.56, 0)]), white, arch); solid(join([B(0.03, 0.012, 0.6, 0, 0.532, 0, 0.004), B(0.03, 0.4, 0.012, 0, 0.3, 0.331, 0.004), B(0.03, 0.4, 0.012, 0, 0.3, -0.331, 0.004)]), shine, arch).castShadow = false;
  stores.forEach((o, i) => { hall.add(o); solid(join([-0.42, 0, 0.42].flatMap((x, j) => { const h = [0.2, 0.3, 0.14, 0.26, 0.16, 0.24, 0.12][(i * 3 + j) % 7]; return [B(0.36, 0.03, 0.3, x, 0.065, -1.22, 0.01), B(0.32, h, 0.26, x, 0.08 + h / 2, -1.22, 0.01)]; })), tone.card, o); });
  const CREW = [[1, 0.78, 0.62], [2, -0.76, 0.52], [3, 0.62, -0.68], [3, -0.6, 0.72], [4, 0.78, 0.5], [5, 0.1, 0.62], [7, -0.1, 0.62], [8, 0, -0.78], [9, 0.62, 0.62], [9, -0.52, -0.62], [10, 0.42, -0.6], [10, -0.5, 0.6], [11, 0.1, 0.5]], crew = many(figure(), coat, CREW.length, hall);
  // Lines on the floor around the stations.
  const box4 = (x0, x1, z0, z1) => { const w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2; return [B(w, 0.004, 0.022, x, 0.052, z0, 0.001), B(w, 0.004, 0.022, x, 0.052, z1, 0.001), B(0.022, 0.004, d - 0.022, x0, 0.052, z, 0.001), B(0.022, 0.004, d - 0.022, x1, 0.052, z, 0.001)]; }, mark = (o, ...at4) => { const m = solid(join(box4(...at4)), chalk, o); m.castShadow = false; return m; };
  const marks = [...fixed.map((o) => mark(o, -0.66, 0.66, -1.62, 0.6)), mark(rack, -1.1, 1.1, -0.86, 0.6), ...stores.map((o) => mark(o, -0.72, 0.72, -1.46, 0.6)), mark(arch, -0.62, 0.62, -0.8, 0.6)];
  await pause();

  // ---- The new process: a tunnel with two rings of light that go along the car. A crane lets it down.
  const fresh = new THREE.Group(), lights = [0, 1].map(() => solid(join([B(0.05, 0.02, 1.12, 0, 0.75, 0, 0.005), B(0.05, 0.6, 0.02, 0, 0.44, 0.57, 0.005), B(0.05, 0.6, 0.02, 0, 0.44, -0.57, 0.005)]), shine, fresh)), tackle = solid(join([...[-1, 1].flatMap((x) => [-1, 1].map((z) => { const from = new THREE.Vector3(x * 0.64, 0.93, z * 0.64), to = new THREE.Vector3(0, 2, 0), way = to.clone().sub(from), l = way.length(); return C(0.012, l, 0, l / 2, 0, null, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate(from.x, from.y, from.z); })), C(0.016, 14, 0, 9, 0, null, 6), C(0.05, 0.1, 0, 2, 0)]), dark, fresh);
  hall.add(fresh); solid(join([B(1.24, 0.1, 1.16, 0, 0.99, 0, 0.04), ...[-1, 1].flatMap((z) => [B(1.3, 0.3, 0.05, 0, 0.17, z * 0.64, 0.015), B(1.3, 0.1, 0.05, 0, 0.81, z * 0.64, 0.015)])]), blue, fresh); solid(join([B(1.46, 0.1, 1.4, 0, 0.89, 0, 0.03), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => B(0.08, 0.84, 0.08, x * 0.69, 0.42, z * 0.64, 0.015)))]), white, fresh);
  solid(join([-1, 1].map((z) => B(1.3, 0.44, 0.02, 0, 0.54, z * 0.64, 0.005))), glass, fresh); solid(join([-0.38, 0, 0.38].flatMap((x) => [C(0.15, 0.06, x, 1.06, -0.2, null, 24), B(0.22, 0.05, 0.3, x, 1.05, 0.32, 0.02)])), dark, fresh); for (const o of lights) o.castShadow = false;

  // ---- The work of the stations as blocks, and above each row a frame at the height of the takt.
  const stacks = many(B(0.5, HIGH - 0.012, 0.24, 0, HIGH / 2, 0, 0.012), paint('#ffffff', 0.55), BLOCKS.length + LEVEL, hall), off = new THREE.Color('#e4e0d8'), lit = new THREE.Color('#1a3fb0'), waste = new THREE.Color('#e8622a'), tint = new THREE.Color(), orange = paint('#f2581b', 0.45);
  const plates = many(B(0.6, 0.03, 0.32, 0, 0, 0, 0.01), white, 8, hall), rails = many(B(1, 0.022, 0.022, 0, 0, 0, 0.004), orange, 6, hall), ties = many(B(0.022, 0.022, 0.36, 0, 0, 0, 0.004), orange, 6, hall), posts = many(C(0.016, 1, 0, 0.5, 0, null, 8), dark, 6, hall);
  await pause();

  // ---- The camera. In a tall window the board leads away from the reader, in a broad one it is seen closer.
  const mid = world(-0.4, 0), w0 = LINES[0].getPointAt(WHEELS / N), one = world(w0.x, w0.z, 0.17), far = world(LINES[2].getPointAt(0.5).x - 1.7, 0);
  const tall = track([
    [0, { at: [0, 0, 0.6], az: -24, el: 46, w: 22, h: 30 }], [0.045, { at: [0, 0.3, 0.6], az: -30, el: 46, w: 13, h: 16.5 }], [0.1, { at: mid, az: -36, el: 50, w: 8.4, h: 12 }],
    [0.17, { at: one, az: 12, el: 34, w: 1.8, h: 2.7 }], [0.23, { at: one, az: 32, el: 27, w: 1.4, h: 2 }], [0.29, { at: mid, az: -40, el: 54, w: 8.4, h: 12 }], [0.34, { at: mid, az: -24, el: 58, w: 8.6, h: 12.6 }],
    [0.47, { at: [0, 0, 0], az: -10, el: 60, w: 24, h: 35 }], [0.53, { at: world(-1.1, 0, 0.3), az: -40, el: 38, w: 6.6, h: 8.6 }], [0.58, { at: world(-1.1, 0, 0.3), az: -47, el: 33, w: 6.2, h: 7.4 }],
    [0.68, { at: world(-1, 0, 0.2), az: -56, el: 34, w: 6.4, h: 7.4 }], [0.74, { at: far, az: -46, el: 38, w: 6.2, h: 7.6 }], [0.8, { at: world(4.3, 0), az: -38, el: 38, w: 6.4, h: 8 }],
    [0.93, { at: [0, -4, 0], az: 22, el: 43, w: 76, h: 96 }], [1, { at: [0, -4, 0], az: 34, el: 35, w: 72, h: 82 }],
  ]), broad = track([
    [0, { at: [0, 0, 0.6], az: -34, el: 40, w: 25, h: 15 }], [0.045, { at: [0, 0.3, 0.6], az: -46, el: 42, w: 17, h: 11 }], [0.1, { at: mid, az: -60, el: 47, w: 12, h: 8.4 }],
    [0.17, { at: one, az: 10, el: 34, w: 3.2, h: 2 }], [0.23, { at: one, az: 34, el: 26, w: 2.6, h: 1.5 }], [0.29, { at: mid, az: -66, el: 50, w: 12, h: 8.4 }], [0.34, { at: mid, az: -58, el: 54, w: 12.4, h: 8.8 }],
    [0.47, { at: [0, 0, 0], az: -26, el: 60, w: 27, h: 19 }], [0.53, { at: world(-1.1, 0, 0.3), az: -60, el: 36, w: 9.4, h: 5.6 }], [0.58, { at: world(-1.1, 0, 0.3), az: -66, el: 31, w: 9, h: 5 }],
    [0.68, { at: world(-1, 0, 0.2), az: -72, el: 32, w: 9.2, h: 5 }], [0.74, { at: far, az: -56, el: 36, w: 8.4, h: 5.6 }], [0.8, { at: world(3.6, 0), az: -58, el: 38, w: 10.4, h: 6.4 }],
    [0.93, { at: [0, -4, 0], az: 30, el: 40, w: 116, h: 70 }], [1, { at: [0, -4, 0], az: 42, el: 33, w: 110, h: 64 }],
  ]);
  const come = (a, w, h) => track([[-1, { at: [0, 0, 0], az: 0, el: 84, w: w * 1.3, h: h * 1.4 }], [-0.4, { at: [0, 0, 0.3], az: a * 0.55, el: 62, w: w * 1.24, h: h * 1.3 }], [0, a === -24 ? tall(0) : broad(0)]]), comeTall = come(-24, 22, 30), comeBroad = come(-34, 25, 15);

  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), M = new THREE.Matrix4(), F = new THREE.Matrix4(), Q = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), SUN = new THREE.Vector3(-0.5, 0.82, 0.36);
  let m1 = 0, m2 = 0, laid = -1, phase = 0.6, beat = 0;
  // A place on the line and the direction there, while one layout turns into the next. In the frame of a
  // station x is the way the line runs, and z points to the inside of the hall.
  const on = (s) => { s = clamp(s); const from = m1 < 1 ? LINES[0] : LINES[1], to = m1 < 1 ? LINES[1] : LINES[2], k = m1 < 1 ? m1 : m2; from.getPointAt(s, a); from.getTangentAt(s, b); if (k > 0) { a.lerp(to.getPointAt(s, d), k); b.lerp(to.getTangentAt(s, e), k).normalize(); } return [a.x, a.z, Math.atan2(-b.z, b.x)]; };
  const at = (spot, m = F) => { const [x, z, r] = on(spot / N); return m.makeRotationAxis(UP, r).setPosition(x, 0, z); }, set = (o, m) => { m.decompose(o.position, o.quaternion, o.scale); };
  const T = (x, y, z, s = 1) => Q.makeScale(s, s, s).setPosition(x, y, z), wheel = (i, m) => { tyres.setMatrixAt(i, m); rims.setMatrixAt(i, m); }, HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

  return {
    scene, camera, turns: [0.93, 1], hint: 'Drag to turn the model',
    update({ t, time, dt, aspect, spin }) {
      const u = t + 1, wide = smooth(0.8, 1.2, aspect), view = t < 0 ? between(comeTall(t), comeBroad(t), wide) : between(tall(t), broad(t), wide), shot = { ...view, az: view.az - ((spin ?? 0) * 180) / Math.PI };
      m1 = smooth(0.245, 0.335, t); m2 = smooth(0.69, 0.75, t);
      land.update({ u, dt, wave: smooth(0.35, 0.47, t) * 36, ring: smooth(0.35, 0.36, t) * (1 - smooth(0.465, 0.52, t)), calm: 0.85 * smooth(0.48, 0.52, t) * (1 - smooth(0.82, 0.9, t)), pace: lerp(0.012, 0.024, smooth(0.4, 0.47, t)) });
      hall.scale.y = Math.max(0.001, smooth(0, 0.35, u * 1.25 - 0.06)); hall.visible = roof.visible = hall.scale.y > 0.02;

      // Up, over the edge of the board and down on the table.
      const over = smooth(0.025, 0.12, t), lift = smooth(0, 0.03, t); roof.position.set(-24.4 * over, (WALL + 0.01) * hall.scale.y + 3.4 * lift + 4 * Math.sin(Math.PI * over) + (TABLE - WALL - 3.4) * smooth(0.08, 0.12, t), 1.5 * over); roof.rotation.y = Math.PI / 2 + 0.06 * over; roof.scale.y = hall.scale.y;
      const open = smooth(0.69, 0.735, t); end.position.x = HX - 0.05 + EXTRA * open; slab.scale.x = sides.scale.x = HX * 2 - 0.01 + EXTRA * open;

      // ---- The takt. All cars move on by one place, then the stations work until the tallest stack is done.
      const lean = smooth(0.545, 0.575, t), even = smooth(0.59, 0.66, t), high = lerp(lerp(9, 6, lean), LEVEL, even), unit = 0.27, move = 0.62; beat = high * unit + move; phase += dt / beat;
      const n = Math.floor(phase), k = phase - n, go = smooth(0, move / beat, k), work = inv(move / beat, 1, k) * high, need = (spot) => { const w = WORK.findIndex((q) => q[0] === spot), q = WORK[w]; return lerp(lerp(q[1], q[1] - q[2].length, lean), LEVEL, even); }, own = (spot) => clamp(work / need(spot));
      if (laid !== m1 + m2) { laid = m1 + m2; bed.bend(on); for (let i = 0; i < ROLLERS; i++) { const [x, z, r] = on((i + 0.5) / ROLLERS); put(belt, i, x, 0, z, r, 1); } belt.instanceMatrix.needsUpdate = true; }
      const reached = (i, spot, p) => (i > spot ? 1 : i === spot && go >= 1 && p ? 1 : 0);
      for (let i = 1; i <= N; i++) {
        const [x, z, r] = on((i - 1 + go) / N); M.makeRotationAxis(UP, r).setPosition(x, DECK, z).multiply(T(0, 0, 0, K)); parts.pan[0].setMatrixAt(i - 1, M);
        for (const [spot, name] of HOISTS) for (const o of parts[name]) o.setMatrixAt(i - 1, reached(i, spot, own(spot) > 0.35) ? M : HIDE);
        const rolling = reached(i, WHEELS, own(WHEELS) > 0.4); parts.lamps[0].setMatrixAt(i - 1, i > 4 ? M : HIDE);
        SIDES.forEach(([, side], j) => wheel((i - 1) * 4 + j, rolling ? F.copy(M).multiply(T(AXLES[j >> 1], TYRE, side * TRACK)) : HIDE));
      }
      HOISTS.forEach(([spot, name, top], i) => {
        const p = own(spot), f = at(spot), busy = go < 1, z = busy ? -DEEP * (1 - smooth(0.3, 1, go)) : -DEEP * smooth(0.55, 0.82, p), up = Math.min(0.17, 0.49 - DECK - top * K) * (busy ? smooth(0, 0.35, go) : p < 0.45 ? 1 - smooth(0.02, 0.3, p) : smooth(0.4, 0.55, p) * (1 - smooth(0.85, 0.98, p))), y = DECK + top * K + up;
        set(fixed[i], f); crabs.setMatrixAt(i, M.copy(f).multiply(T(0, 0, z))); grips.setMatrixAt(i, M.copy(f).multiply(T(0, y, z))); ropes.setMatrixAt(i, M.copy(f).multiply(Q.makeScale(1, RAIL - 0.05 - y, 1).setPosition(0, RAIL - 0.05, z)));
        const taken = busy || p <= 0.35; M.copy(f).multiply(T(0, DECK + (taken ? up : 0), taken ? z : lerp(-1.29, -DEEP, smooth(0.38, 0.78, p)), K)); for (const o of parts[name]) o.setMatrixAt(N, M);
      });
      // The welding robots go from point to point, those at the end only look after the lamps and doors.
      [[WELD, 0.24, 0.5, 0], [WELD, 0.24, -0.5, 1], [WELD, -0.24, 0.5, 2], [WELD, -0.24, -0.5, 3], [FINISH, 0.2, 0.52, 4], [FINISH, 0.2, -0.52, 5]].forEach(([spot, x, z, i]) => {
        const p = own(spot), busy = go < 1 ? 0 : smooth(0, 0.15, p) * (1 - smooth(0.85, 1, p)), hop = Math.abs(Math.sin(p * Math.PI * 3)); M.copy(at(spot)).multiply(Q.makeRotationAxis(UP, z > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(x, 0.05, z));
        arms.pose(i, M, 0.42 * Math.sin(p * 9 + i) * busy, lerp(0.15, Math.abs(z) - 0.215 - TIP * 0.21 - 0.05 * (1 - hop), busy), lerp(0.3, 0.215 + 0.03 * Math.sin(p * 7 + i), busy), Math.PI / 2);
      });
      // The wheels: taken from the rack while the car is on its way, put on, and let go.
      { const f = at(WHEELS, new THREE.Matrix4()), p = own(WHEELS), busy = go < 1, hold = TIP * 0.21 + 0.0235; set(rack, f);
        SIDES.forEach(([x, side, out], j) => {
          const turn = busy ? 1 - smooth(0.35, 0.95, go) : smooth(0.58, 0.78, p), back = OFF - TRACK * K - hold, away = FAR - hold, near = 0.14, reach = busy ? (go < 0.4 ? lerp(away, near, smooth(0, 0.35, go)) : near) : p < 0.45 ? lerp(near, back, smooth(0, 0.32, p)) : p < 0.6 ? lerp(back, near, smooth(0.45, 0.58, p)) : lerp(near, away, smooth(0.78, 0.97, p)), y = DECK + TYRE * K + 0.09 * Math.sin(Math.PI * turn);
          // Seen from its foot the robot looks at the car; the rack is a quarter turn away.
          const yaw = turn * (Math.PI / 2) * -out * side * 1; M.copy(f).multiply(Q.makeRotationAxis(UP, side > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(x, 0.05, side * OFF)); arms.pose(6 + j, M, yaw, reach, y - 0.05, Math.PI / 2);
          const held = busy || p <= 0.4; F.copy(M).multiply(Q.makeRotationAxis(UP, yaw)).multiply(T(reach + hold, y - 0.05, 0)).multiply(Q.makeRotationAxis(UP, Math.PI / 2)).multiply(T(0, 0, 0, K)); wheel(4 * N + j, held ? F : HIDE);
          const next = smooth(0.1, 0.5, p) * (busy ? 0 : 1); for (let q = 0; q < 4; q++) { const d2 = FAR + (q + 1 - next) * PITCH; F.copy(f).multiply(T(x + out * d2, DECK + TYRE * K, side * OFF)).multiply(Q.makeRotationAxis(UP, Math.PI / 2)).multiply(T(0, 0, 0, K)); wheel(4 * N + 4 + j * 4 + q, F); }
        }); }
      set(arch, at(CHECK)); [WELD, FINISH].forEach((spot, i) => set(stores[i], at(spot))); stores[0].children[0].position.x = 0.6 * (1 - m1);
      CREW.forEach(([spot, x, z], i) => { const [px, pz, r] = on(spot / N), c0 = Math.cos(r), s0 = Math.sin(r); put(crew, i, px + x * c0 + z * s0, 0.05, pz - x * s0 + z * c0, r + (z > 0 ? 0 : Math.PI) + 0.25 * Math.sin(time * 0.5 + i * 2), K); });

      const land2 = smooth(0.715, 0.775, t); fresh.visible = t > 0.69; { const [x, z, r] = on(FRESH / N); fresh.position.set(x, 0.05 + 7 * (1 - land2), z); fresh.rotation.y = r; } tackle.position.y = 9 * smooth(0.775, 0.81, t); tackle.visible = t < 0.815; lights.forEach((o, i) => { o.position.x = (i ? -1 : 1) * lerp(0.6, 0.08, go < 1 ? 0 : Math.sin(Math.PI * clamp(work / high))); });

      // ---- The blocks. The first stack rises where the line begins, and so on along the line.
      const rise = inv(0.485, 0.535, t), seen = rise > 0;
      stacks.visible = plates.visible = posts.visible = rails.visible = ties.visible = seen;
      if (seen) {
        const foot = (s) => { const [x, z, r] = on(WORK[s][0] / N); return [x + IN * Math.sin(r), z + IN * Math.cos(r), r]; }, shows = smooth(0.585, 0.605, t), gone = (i, s) => WORK[s][2].filter((w) => w < i).length;
        BLOCKS.forEach((q, i) => {
          const grown = smooth(0, 1, rise * 6 - q.s * 0.35 - q.i * 0.36), [x, z, r] = foot(q.s), thin = q.waste ? 1 - lean : 1; let px = x, pz = z, y = (q.i - gone(q.i, q.s) * lean) * HIGH * Math.min(1, grown * 4), pr = r, level = y / HIGH;
          if (!q.waste && q.to !== q.s) { const m = smooth(0, 1, inv(0.59, 0.65, t) * 1.5 - (i % 3) * 0.25), [x2, z2, r2] = foot(q.to); const across = smooth(0.12, 0.88, m); px = lerp(x, x2, across); pz = lerp(z, z2, across); pr = lerp(r, r2, across); level = lerp(y / HIGH, q.l, m); y = level * HIGH + 0.75 * Math.sin(Math.PI * m); }
          put(stacks, i, px, 0.08 + y, pz, pr, grown > 0 ? 1 : 0, Math.max(0.001, grown * thin), grown > 0 && thin > 0.004 ? 1 : 0);
          stacks.setColorAt(i, q.waste ? tint.lerpColors(off, waste, smooth(0.525, 0.545, t)) : tint.lerpColors(off, lit, shows * smooth(level + 0.1, level + 0.6, work)));
        });
        // The new process brings work of its own, no more than the others have.
        const [fx, fz, fr] = on(FRESH / N), own2 = [fx + (IN + 0.12) * Math.sin(fr), fz + (IN + 0.12) * Math.cos(fr), fr], add = inv(0.77, 0.8, t); for (let i = 0; i < LEVEL; i++) { const grown = smooth(0, 1, add * 2.5 - i * 0.5); put(stacks, BLOCKS.length + i, own2[0], 0.08 + i * HIGH * Math.min(1, grown * 4), own2[1], fr, grown > 0 ? 1 : 0, Math.max(0.001, grown), grown > 0 ? 1 : 0); stacks.setColorAt(BLOCKS.length + i, tint.lerpColors(off, lit, smooth(i + 0.1, i + 0.6, work))); }
        WORK.forEach((_, s) => { const [x, z, r] = foot(s), g = smooth(0, 0.3, rise * 6 - s * 0.35 + 0.3); put(plates, s, x, 0.065, z, r, Math.max(0.001, g)); }); put(plates, 7, own2[0], 0.065, own2[1], fr, Math.max(0.001, smooth(0, 0.4, add)));
        // One frame along each side of the U and a short one at the new process.
        const shown = smooth(0.535, 0.565, t), top = 0.08 + high * HIGH + 0.02, p1 = foot(0), p4 = foot(3), p8 = foot(4), p10 = foot(6), row = (i, x, z, len, r, k2) => {
          const c0 = Math.cos(r), s0 = Math.sin(r), l = len, yb = lerp(0.066, top, k2), y = k2 > 0 ? yb : -3; [-1, 1].forEach((q, j) => { put(rails, i * 2 + j, x + q * 0.17 * s0, y, z + q * 0.17 * c0, r, l, 1, 1); put(ties, i * 2 + j, x + q * (l / 2) * c0, y, z - q * (l / 2) * s0, r, 1); put(posts, i * 2 + j, x + q * (len / 2) * c0, 0.05, z - q * (len / 2) * s0, 0, k2 > 0 ? 1 : 0, Math.max(0.001, yb - 0.05), k2 > 0 ? 1 : 0); });
        };
        row(0, (p1[0] + p4[0]) / 2, p1[1], p4[0] - p1[0] + 0.8, 0, shown); row(1, (p8[0] + p10[0]) / 2, p8[1], p8[0] - p10[0] + 0.8, 0, shown); row(2, own2[0], own2[1], 0.8, fr, smooth(0.785, 0.8, t));
        for (const o of [stacks, plates, rails, ties, posts]) o.instanceMatrix.needsUpdate = true; stacks.instanceColor.needsUpdate = true;
      }
      for (const o of [crabs, ropes, grips, crew, tyres, rims, ...Object.values(parts).flat()]) o.instanceMatrix.needsUpdate = true; arms.done();

      // The shadows are as fine as the picture needs them.
      const reach = clamp(Math.max(shot.w, shot.h) * 0.8, 1.6, 66), s = sun.shadow.camera; Object.assign(s, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 230 }); s.updateProjectionMatrix();
      sun.target.position.set(...shot.at); sun.position.copy(sun.target.position).addScaledVector(SUN, 100); sun.shadow.normalBias = reach * 0.004; sun.shadow.bias = -0.0004;
      room.g.visible = t > 0.02; room.mark(inv(0.935, 1, t)); chalk.opacity = 1 - smooth(9, 17, shot.w); for (const o of marks) o.visible = chalk.opacity > 0.01;
      return { shot: { ...shot, deep: Math.max(14, shot.w * 1.4, shot.h * 1.4) }, note: '' };
    },
  };
}
