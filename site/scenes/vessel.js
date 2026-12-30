// The separator at work in the real world: dozens of slim cyclone tubes stand side by side on one
// round plate inside a pressure vessel. Below them hang a drum, a bank of upright vanes that faces the
// inlet, and two drain pipes. The vessel is shown cut open, like the CAD model that it follows.
// Sizes: the vessel has an inner radius of 1, and height 0 is the top of the plate with the tubes.
// Angles count from the side facing the viewer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { revolve, bar, face, arc, RAD, TAU } from '../geometry.js';
import { box, cyl, pipe } from '../toy.js';
import { lerp, inv, clamp, smooth } from '../kit.js';
import { paint, solid, join, pause } from './stage.js';
import { outline, flow, TALL } from './cyclone.js';

export const TUBE = 0.068, OURS = 16;                    // the radius of a tube, and the number of the place that our own part takes
const OPEN = 90, WALL = 0.035;                           // half of the angle that is cut away, so the cut is a plane through the middle
const TOP = 0.72, END = -3.45, IN = [-1.32, 0.41];       // where the domes begin, and the height and the radius of the inlet
// Where the tubes stand, read off V's picture.
const SPOTS = [
  -62, -52, -45, -51, -35, -65, -18, -64, -28, -49, -55, -37, -38, -36, -47, -23, -64, -23, -82, -25, -74, -10, -57, -9, -84, 4, -66, 4, -76, 18,
  -21, -16, 3, 10, -13, -2,
  -61, 39, -45, 31, -62, 55, -46, 46, -31, 40, -47, 64, -32, 56, -16, 49, -33, 72, -17, 65,
  7, -58, 23, -65, 6, -41, 22, -49, 38, -56, 21, -32, 36, -39, 52, -47, 35, -24, 51, -30,
  21, 10, 11, 24,
  66, -11, 57, 3, 74, 4, 47, 17, 64, 17, 37, 30, 55, 31, 72, 32, 27, 44, 45, 44, 18, 58, 35, 58, 8, 71, 26, 72, 52, 59,
].reduce((all, v, i, l) => (i % 2 ? [...all, [l[i - 1] / 100, v / 100]] : all), []);

// A turned surface from one angle on, given as a line of [height, radius] with the metal on its right.
const lath = (line, { seg = 72, from = 0, sweep = 360 } = {}) => revolve(outline(line, true).reverse(), { seg, smooth: true, from: (from + 90) * RAD, sweep: sweep * RAD }).rotateZ(Math.PI / 2);
// The metal that shows where a turned part is cut, at an angle.
const cutface = (poly, at) => face(outline(poly).map(([h, r]) => [r, h]), 0).rotateY((at - 90) * RAD);
const bolts = (n, r, y, { from = 0, to = 360, size = 0.011 } = {}) => Array.from({ length: n }, (_, i) => { const a = lerp(from, to, (i + 0.5) / n) * RAD; return cyl(size, 0.016, { seg: 6, b: 0.003 }).translate(r * Math.sin(a), y, r * Math.cos(a)); });

const dome = (r, y, up, high, to = 0, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const f = lerp(0, Math.acos(to / r), i / n); return [y + up * high * Math.sin(f), r * Math.cos(f)]; });
const OUT = 1 + WALL, NECK = 0.36, NOZZLE = 1.46;
const LOW = IN[0] - 0.5, HIGH = IN[0] + 0.5;              // the wall around the inlet is a piece of its own
const UPPER = [[0.002, 1], ...dome(1, TOP, 1, 0.5, NECK), [NOZZLE, NECK], [NOZZLE, 0.53, 0.012], [NOZZLE - 0.075, 0.53, 0.012], [NOZZLE - 0.075, NECK + 0.04], ...dome(OUT, TOP, 1, 0.5 + WALL, NECK + 0.04).reverse(), [0.002, OUT]];
// The lower half, inside upwards and outside downwards. The plate with the tubes rests on the small ledge.
const INSIDE = [[HIGH, 1], [-0.078, 1], [-0.078, 0.952], [-0.05, 0.952], [-0.05, 1], [-0.002, 1]], OUTSIDE = [[-0.002, OUT], [HIGH, OUT]], CUP = [...dome(1, END, -1, 0.5).reverse(), [LOW, 1]], SHELL = [[LOW, OUT], ...dome(OUT, END, -1, 0.5 + WALL)];
const SPOUT = [[-1.6, IN[1]], [-0.955, IN[1]], [-0.955, IN[1] + WALL], [-1.6, IN[1] + WALL]], COLLAR = [[-1.66, IN[1]], [-1.585, IN[1]], [-1.585, 0.57, 0.012], [-1.66, 0.57, 0.012]];

// The piece of the wall around the inlet, from the round hole out to a rectangle.
function saddle(r, side) {
  const front = r * Math.cos(OPEN * RAD), back = -r * Math.sin(35 * RAD), a0 = Math.acos(front / IN[1]), pos = [], nor = [], idx = [], m = 5;
  const rays = [...Array.from({ length: 49 }, (_, i) => lerp(a0, TAU - a0, i / 48)), ...[[front, 0.5], [back, 0.5]].flatMap(([z, y]) => [Math.atan2(y, z), TAU - Math.atan2(y, z)])].sort((a, b) => a - b);
  rays.forEach((a, i) => {
    const c = Math.cos(a), s = Math.sin(a), far = Math.min(c > 0 ? front / c : back / c, 0.5 / Math.abs(s));
    for (let k = 0; k <= m; k++) { const l = lerp(IN[1], Math.max(far, IN[1]), k / m), z = l * c, x = -Math.sqrt(r * r - z * z); pos.push(x, IN[0] + l * s, z); nor.push((side * x) / r, 0, (side * z) / r); }
    if (i) for (let k = 0; k < m; k++) { const p = i * (m + 1) + k, q = p - m - 1; idx.push(...(side < 0 ? [q, p, q + 1, p, p + 1, q + 1] : [q, q + 1, p, p, q + 1, p + 1])); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// The gas: in at the side, out between the vanes, up through the tubes and out at the top.
function draught(rand) {
  const rows = [SPOTS.filter(([, z]) => z > 0.25), SPOTS.filter(([, z]) => z < -0.2)];
  return flow(Array.from({ length: 28 }, (_, i) => {
    const near = rows[i % 2], side = i % 2 ? -1 : 1, [x, z] = near[((i >> 1) * 7) % near.length], y = IN[0] + lerp(-0.3, 0.24, rand()), w = lerp(0.03, 0.3, rand()) * side, along = clamp(x - 0.12, -0.4, 0.5), edge = lerp(0.645, 0.13, (along + 0.47) / 1.33) * side, out = edge + 0.15 * side, top = lerp(0.06, 0.3, rand()), a = rand() * TAU, [u, v] = [top * Math.sin(a), top * Math.cos(a)];
    return [[-2.5, y, w * 0.9], [-1.5, y, w], [-0.85, y, w], [along - 0.24, y, lerp(w, edge, 0.6)], [along, y + 0.04, edge], [along + 0.11, y + 0.2, out], [lerp(along + 0.12, x, 0.4), -0.74, lerp(out, z, 0.3)], [x, -0.3, z], [x, 0.1, z], [x, 0.62, z], [x * 0.8, 0.86, z * 0.8], [u, 1.26, v], [u * 1.05, 1.6, v * 1.05], [u * 1.4, 2.15, v * 1.4]];
  }), { thick: 0.0062, seg: 120, rand, runs: 2.4, speed: 0.36 });
}

export async function vessel(rand, { section, dark, mid }) {
  const group = new THREE.Group(), light = paint('#9fa9b0', 0.52, 0.68), tube = paint('#b3babf', 0.42, 0.82), black = paint('#14171a', 0.5, 0.1);
  // ---- The plate with the tubes.
  const floor = new THREE.Group(), seams = [[1.86, 0.006, 0.012, 24], [1.86, 0.006, 0.012, 84], [1.86, 0.006, 0.012, -36]].map(([w, h, d, a]) => box(w, h, d, 0.002).rotateY(a * RAD));
  solid(join([pipe(0.97, 0.9, 0.055, { seg: 72, b: 0.008 }).translate(0, -0.02, 0), cyl(0.93, 0.026, { seg: 72, b: 0.004 }).translate(0, -0.0135, 0)]), mid, floor);
  solid(join([...seams, ...bolts(40, 0.935, 0.013)]), dark, floor); group.add(floor);
  // The same outline as the tube that our part has turned into.
  const turned = (list, seg) => { const p = list.map(([r, h]) => [h * TUBE, r * TUBE]); return revolve(p.reverse(), { seg, smooth: true }).rotateZ(Math.PI / 2); };
  const body = turned([[0.52, TALL - 0.24], [0.52, TALL - 0.03], [0.55, TALL], [0.6, TALL], [0.9, TALL], [0.99, TALL - 0.08], [1.035, TALL - 0.24], [1.04, TALL - 0.3], [1.04, 7.12], [1.03, 7.07], [0.95, 7.05], [0.94, 6.99], [0.99, 6.97], [1, 6.92], [1, 0.2], [1.01, 0.15], [1.05, 0.13], [1.14, 0.12], [1.16, 0.1], [1.16, 0]], 26);
  const lid = join([turned([[0.5, TALL - 1.3], [0.505, TALL - 0.02], [0.56, TALL + 0.012], [0.93, TALL + 0.012], [0.97, TALL - 0.05]], 26), cyl(0.5 * TUBE, 0.004, { seg: 26, b: 0.001 }).translate(0, (TALL - 1.3) * TUBE, 0)]);
  const tubes = [[body, tube], [lid, black]].map(([geometry, material]) => { const m = new THREE.InstancedMesh(geometry, material, SPOTS.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m; });
  const far = SPOTS.map(([x, z]) => Math.hypot(x - SPOTS[OURS][0], z - SPOTS[OURS][1])), most = Math.max(...far), M = new THREE.Matrix4();

  await pause();
  // ---- What hangs below the plate.
  const inner = new THREE.Group(); group.add(inner);
  const plan = [...arc(0, 0, 0.93, 126 * RAD, 234 * RAD, 26).map(([x, z]) => [x, -z]), [0.88, -0.2], [0.88, 0.2]]; // the wedge between the two rows of vanes, wide open towards the inlet
  const sheet = (y) => bar(plan, -0.013, 0.013, { bevel: 0.004 }).rotateX(-Math.PI / 2).translate(0, y, 0);
  const drum = [pipe(0.945, 0.86, 0.03, { seg: 72, b: 0.006 }).translate(0, -0.185, 0), pipe(0.93, 0.905, 0.42, { seg: 72, b: 0.004 }).translate(0, -0.4, 0), pipe(0.945, 0.86, 0.03, { seg: 72, b: 0.006 }).translate(0, -0.615, 0)];
  const beams = [...[-0.6, -0.3, 0, 0.3, 0.6].map((z) => box(2 * Math.sqrt(0.9 ** 2 - z * z), 0.07, 0.022, 0.004).translate(0, -0.235, z)), ...[-0.45, 0, 0.45].map((x) => box(0.022, 0.05, 2 * Math.sqrt(0.9 ** 2 - x * x), 0.004).translate(x, -0.225, 0))];
  const posts = Array.from({ length: 10 }, (_, i) => { const a = (i + 0.5) * 36 * RAD; return cyl(0.018, 0.128, { seg: 10 }).translate(0.885 * Math.sin(a), -0.108, 0.885 * Math.cos(a)); });
  const stays = [[-0.5, 0.46], [0.42, 0.12], [-0.5, -0.46]].map(([x, z]) => cyl(0.018, 0.2, { seg: 10 }).translate(x, -0.72, z));
  solid(join([...drum, sheet(HIGH), sheet(LOW), ...posts, ...stays]), mid, inner);
  // Upright blades in two rows, each one turned across the way of the gas.
  const row = (side) => Array.from({ length: 9 }, (_, i) => { const u = i / 8, x = lerp(-0.47, 0.86, u), z = side * lerp(0.645, 0.13, u); return box(0.15, 0.97, 0.011, 0.004).rotateY(side * 62 * RAD).translate(x, IN[0], z); });
  solid(join([...row(1), ...row(-1), ...beams]), light, inner);
  const drains = [[-0.62, 0.36, LOW - 0.01, -2.95], [0.68, 0.52, -0.62, -3.42]].flatMap(([x, z, y0, y1]) => [pipe(0.046, 0.036, y0 - y1, { seg: 20 }).translate(x, (y0 + y1) / 2, z), box(0.13, 0.12, 0.012, 0.003).translate(x, y1 + 0.14, z - 0.052), cyl(0.075, 0.02, { seg: 20, b: 0.004 }).translate(x, y0 - 0.02, z)]);
  solid(join(drains), light, inner);
  const rim = (y) => { const l = []; for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; for (const s of [1, -1]) l.push(cyl(0.01, 0.014, { seg: 6, b: 0.003 }).translate(lerp(-0.52, 0.86, u), y, s * lerp(0.715, 0.18, u))); } return l; };
  solid(join([...bolts(30, 0.9, -0.165), ...rim(HIGH + 0.018), ...rim(LOW + 0.018), ...bolts(8, 0.87, LOW + 0.018, { from: 236, to: 304 })]), dark, inner);

  await pause();
  // ---- The vessel itself, in two halves that close around everything else.
  const wide = { from: OPEN, sweep: 360 - 2 * OPEN }, upper = new THREE.Group(), lower = new THREE.Group(), slit = Math.acos((Math.cos(OPEN * RAD)) / IN[1]) / RAD, lip = Math.acos(Math.cos(OPEN * RAD) / 0.49) / RAD; group.add(upper, lower);
  solid(join([lath(UPPER, wide)]), light, upper);
  solid(mergeGeometries([OPEN, -OPEN].map((a) => cutface(UPPER, a))), section, upper).castShadow = false;
  // The inlet lies on its side, and the same cut goes through it.
  const band = { from: OPEN, sweep: 235 - OPEN, seg: 56 }, across = (poly, half) => { const l = outline(poly); return revolve([...l, l[0]].reverse(), { seg: 48, smooth: true, from: (90 + half) * RAD, sweep: (360 - 2 * half) * RAD }).translate(0, IN[0], 0); }, slab = (poly, half) => [1, -1].map((s) => face(outline(poly).map(([x, r]) => [x, r]), 0).rotateX((90 + s * half) * RAD).translate(0, IN[0], 0));
  solid(join([lath(INSIDE, wide), lath(OUTSIDE, wide), lath(CUP, wide), lath(SHELL, wide), lath([[LOW, 1], [HIGH, 1]], band), lath([[HIGH, OUT], [LOW, OUT]], band), saddle(OUT, 1), saddle(1, -1), across(SPOUT, slit), across(COLLAR, lip), pipe(0.05, 0.034, 0.05, { seg: 24 }).rotateX(Math.PI / 2).translate(0.1, -2.5, -0.965)]), light, lower);
  const chord = Math.sqrt(IN[1] ** 2 - Math.cos(OPEN * RAD) ** 2), strip = (y0, y1) => [[y0, 1], [y1, 1], [y1, OUT], [y0, OUT]];
  solid(mergeGeometries([...[[...INSIDE, ...OUTSIDE], [...CUP, ...SHELL]].flatMap((p) => [cutface(p, OPEN), cutface(p, -OPEN)]), cutface(strip(LOW, HIGH), OPEN), cutface(strip(IN[0] + chord, HIGH), -OPEN), cutface(strip(LOW, IN[0] - chord), -OPEN), ...slab(SPOUT, slit), ...slab(COLLAR, lip)]), section, lower).castShadow = false;

  await pause();
  const gas = draught(rand); group.add(gas.mesh);

  return {
    group, ours: SPOTS[OURS],
    // Every value runs from 0 to 1. grow: the plate spreads. stand: the other tubes come down on it. hang: what is
    // below it comes up. shut: the vessel closes. blow: the gas flows.
    update({ grow, stand, hang, shut, blow, time }) {
      const wide = lerp((TUBE * 1.16) / 0.97, 1, grow), [x, z] = SPOTS[OURS];
      floor.scale.set(wide, lerp(0.04, 1, smooth(0, 0.4, grow)), wide); floor.position.set(x * (1 - grow), 0, z * (1 - grow));
      SPOTS.forEach(([px, pz], i) => {
        const wait = (far[i] / most) * 0.55, k = i === OURS ? 0 : inv(wait, wait + 0.45, stand), size = k > 0 ? 1 : 0;
        M.makeScale(size, size, size).setPosition(px, 2.6 * (1 - k) ** 3, pz); for (const m of tubes) m.setMatrixAt(i, M);
      });
      for (const m of tubes) m.instanceMatrix.needsUpdate = true;
      inner.visible = hang > 0; inner.position.y = lerp(-5, 0, smooth(0, 1, hang));
      upper.visible = lower.visible = shut > 0; upper.position.y = lerp(4.4, 0, smooth(0, 1, shut)); lower.position.y = lerp(-6.4, 0, smooth(0, 1, shut));
      gas.mesh.visible = blow > 0; gas.live.much.value = blow; gas.live.time.value = time;
    },
  };
}
