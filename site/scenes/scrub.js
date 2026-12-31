// Cylinder 1, the scrubbing tool. It is a flexible hone: a drill turns a flexible shaft, a
// spring pushes three arms outwards, and each arm carries a third of a printed black mandrel
// with red Scotch-Brite wrapped around the three of them. It goes into the chuck, brushes the chips
// out of a freshly honed bore from end to end, and is then set to a larger and to a smaller bore.
import * as THREE from 'three';
import * as E from '../engine.js';
import { Bin, revolve, face } from '../geometry.js';
import { cyl, box, lathe, pipe, slab } from '../toy.js';
import { lerp, inv, clamp, smooth, seeded } from '../kit.js';
import { stage, paint, solid, drawn, painted, lined, join, contact, track, pause } from './stage.js';

const { BORE, DECK } = E, K = 2.4, LOW = 0.62, R = BORE * K, H = (DECK - LOW) * K, FLOOR = -1.5, TRAY = FLOOR + 0.12;
const SIZES = [R, R * 1.115, R * 0.9], FIT = SIZES[2], APART = 5.4; // the three bores, the one the mandrel is made for, and the way from one barrel to the next
const TALL = 1.95, FELT = 0.075, SHUT = 0.085;            // the mandrel, its Scotch-Brite, and how far it closes to get in
const LENGTH = 34, PACE = 0.78, SWAP = 0.64;              // the clock of the movements; how many seconds one of its units takes, and while a bore is exchanged
const OVER = 0.55, TOP = H - TALL + OVER, BOTTOM = -OVER; // the ends of a stroke: at both the mandrel looks out of the bore

// Fine lines at the honing angle.
const hatch = (g, n, look) => { const rand = seeded(n); for (let i = 0; i < n; i++) { const x = rand() * 1024, y = rand() * 1024, l = 80 + rand() * 900, s = i % 2 ? 0.55 : -0.55; look(g, rand); g.beginPath(); g.moveTo(x - l, y - l * s); g.lineTo(x + l, y + l * s); g.stroke(); } };

// Three barrels of different bores. Each is the one from the engine, cut in half and stood on end on a
// ring with three legs, over a tray for the chips.
async function barrels(scene) {
  const mats = E.materials(), b = new Bin(mats), line = E.barrelLine(), g = new THREE.Group();
  b.add('cast', revolve(line, { from: Math.PI, sweep: Math.PI, seg: 64 }), { shade: (x, y, z) => 0.3 + 0.7 * clamp((Math.hypot(y, z) - 0.512) / 0.113) });
  for (const s of [1, -1]) b.add('bone', face([...line.map(([x, r]) => [x, r * s]), [DECK, BORE * s], [LOW, BORE * s], [LOW, 0.526 * s]], 0));
  b.into(g); g.rotation.z = Math.PI / 2; g.position.y = -LOW * K;
  const dark = paint('#23292d', 0.45, 0.5), steel = paint('#bfc6ca', 0.3, 1);
  const ring = join([new THREE.RingGeometry(R, R * 1.24, 64, 1, 0, Math.PI).rotateX(-Math.PI / 2).translate(0, -0.002, 0), revolve([[-0.1, R], [-0.1, R * 1.24], [-0.002, R * 1.24]], { from: Math.PI, sweep: Math.PI, seg: 48 }).rotateZ(Math.PI / 2)]);
  const tray = lathe([[0, 0.1], [1.72, 0.1], [1.78, 0.14], [1.84, 0.34], [1.9, 0.36], [1.92, 0.3], [1.86, 0.02], [1.76, 0], [0, 0]].reverse(), 72), leg = cyl(0.065, -TRAY);

  // The clean wall, and over it the film the honing leaves. It wears off in streaks.
  const lines = await painted(1024, 1024, (q) => { q.fillStyle = '#b9c0c4'; q.fillRect(0, 0, 1024, 1024); hatch(q, 2400, (p, rand) => { p.strokeStyle = rand() < 0.55 ? `rgba(255,255,255,${0.1 + rand() * 0.36})` : `rgba(38,50,58,${0.06 + rand() * 0.26})`; p.lineWidth = 0.4 + rand() ** 2 * 1.5; }); }, true);
  const film = await painted(1024, 1024, (q) => {
    const rand = seeded(5); q.fillStyle = 'rgba(66,62,56,0.72)'; q.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 260; i++) { const x = rand() * 1024, y = rand() * 1024, r = 30 + rand() * 130, d = q.createRadialGradient(x, y, 0, x, y, r), v = rand() < 0.5; d.addColorStop(0, v ? 'rgba(40,37,33,0.35)' : 'rgba(120,116,106,0.28)'); d.addColorStop(1, 'rgba(60,56,50,0)'); q.fillStyle = d; q.fillRect(x - r, y - r, 2 * r, 2 * r); }
    hatch(q, 620, (p, rand2) => { p.strokeStyle = `rgba(24,22,20,${0.08 + rand2() * 0.34})`; p.lineWidth = 0.8 + rand2() * 2.4; });
  }, true);
  const half = new THREE.CylinderGeometry(R, R, H, 96, 1, true, Math.PI / 2, Math.PI), clean = paint('#ffffff', 0.3, 0.85, { map: lines, bumpMap: lines, bumpScale: 0.9, side: THREE.BackSide });
  return SIZES.map((r) => {
    const k = r / R, group = new THREE.Group(), barrel = g.clone(); scene.add(group);
    barrel.scale.set(K, K * k, K * k); group.add(barrel); solid(ring, dark, group).scale.set(k, 1, k); solid(tray, dark, group, [0, FLOOR, 0]); contact(group, 5.5, 5.5, [0, FLOOR, 0], 0.55);
    for (const a of [-165, 90, -15]) solid(leg, steel, group, [r * 1.12 * Math.cos((a * Math.PI) / 180), TRAY / 2 - 0.02, -Math.abs(r * 1.12 * Math.sin((a * Math.PI) / 180))]);
    const rubbed = { value: 0 }, dirt = paint('#ffffff', 0.62, 0.25, { map: film, transparent: true, side: THREE.BackSide });
    dirt.onBeforeCompile = (s) => {
      s.uniforms.rubbed = rubbed;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float rubbed;\nfloat scratch(float x) { float i = floor(x), f = fract(x); return mix(fract(sin(i * 91.7) * 43758.5453), fract(sin((i + 1.0) * 91.7) * 43758.5453), f * f * (3.0 - 2.0 * f)); }')
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat a0 = atan(vAt.x, vAt.z) * 1.14 + 9.0, u0 = a0 + vAt.y * 0.52, v0 = a0 - vAt.y * 0.52, streak = 0.3 * scratch(u0 * 9.0) + 0.3 * scratch(v0 * 11.0) + 0.2 * scratch(u0 * 47.0) + 0.2 * scratch(v0 * 61.0); diffuseColor.a *= 1.0 - smoothstep(streak - 0.12, streak + 0.1, rubbed * 1.12 - 0.04);');
    };
    for (const [m, q] of [[clean, 0.999], [dirt, 0.997]]) { const o = solid(half, m, group, [0, H / 2, 0]); o.scale.set(k * q, 1, k * q); o.castShadow = false; }
    return { group, rubbed, r };
  });
}

// One third of the mandrel: a thick printed segment with a lip at either end that keeps the
// Scotch-Brite in place, and a slot on the inside for its arm.
function segment() {
  const ro = FIT - FELT - 0.012, ri = ro * 0.44, half = Math.PI / 3, gap = 0.09; // room for the segments to move in
  const sector = (r1, r0, h) => {
    const a1 = half - gap / r1, a0 = half - gap / r0, s = new THREE.Shape();
    s.absarc(0, 0, r1, -a1, a1, false); s.absarc(0, 0, r0, a0, -a0, true);
    return new THREE.ExtrudeGeometry(s, { depth: h - 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelOffset: -0.01, bevelSegments: 1, curveSegments: 22 }).translate(0, 0, 0.01).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
  };
  // Two sectors leave a groove down the middle in which the arm runs.
  return join([sector(ro, ri + 0.2, TALL), sector(ro + FELT * 0.8, ri + 0.08, 0.07), sector(ro + FELT * 0.8, ri, 0.07).translate(0, TALL - 0.07, 0), sector(ri + 0.2, ri, 0.5).translate(0, 0.62, 0)]);
}

function drill(tool, y) {
  const body = paint('#2d3439', 0.5, 0.1), grip = paint('#15181a', 0.85), trim = paint('#d8dde0', 0.35, 0.2), at = new THREE.Group();
  at.position.y = y; tool.add(at);
  solid(cyl(0.42, 0.34, { seg: 40 }), trim, at, [0, 0.95, 0]);
  solid(join(Array.from({ length: 20 }, (_, i) => box(0.035, 0.3, 0.05, 0.01).translate(0.42, 0.95, 0).rotateY((i * Math.PI) / 10))), grip, at);
  solid(lathe([[0.36, 1.1], [0.5, 1.2], [0.53, 1.5], [0.53, 2.5], [0.49, 2.86], [0.32, 3.02], [0, 3.04]], 40), body, at);
  solid(join(Array.from({ length: 5 }, (_, i) => pipe(0.54, 0.5, 0.035, { seg: 40, b: 0.008 }).translate(0, 2.42 + i * 0.085, 0))), grip, at);
  solid(slab([[0.2, 1.42, 0.05], [0.8, 1.56, 0.12], [2.15, 1.36, 0.12], [2.2, 1.98, 0.16], [0.9, 2.18, 0.2], [0.2, 2.34, 0.1]], 0.46, { bevel: 0.1, steps: 3 }), body, at);
  solid(slab([[0.72, 1.36, 0.06], [1.04, 1.36, 0.08], [1.02, 1.64, 0.05], [0.7, 1.64, 0.05]], 0.24, { bevel: 0.05 }), grip, at);
  solid(slab([[0.95, 1.5, 0.1], [2.05, 1.33, 0.1], [2.08, 1.54, 0.1], [0.98, 1.72, 0.1]], 0.5, { bevel: 0.1, steps: 3 }), grip, at);
  solid(box(0.62, 1.2, 0.86, 0.1), body, at, [2.42, 1.66, 0]); solid(box(0.1, 0.9, 0.7, 0.03), trim, at, [2.75, 1.66, 0]);
}

// When the tool is in each of the three bores: when it goes in, opens, begins to go up and
// down, stops, closes and is out again, and while the film is rubbed off.
const VISITS = [
  { into: [3, 4.8], open: [4.7, 5.3], go: [5.2, 6], rub: [5.5, 8.7], stop: [9.05, 9.75], shut: [9.65, 10], out: [9.85, 10.9] },
  { into: [13.2, 14.3], open: [14.2, 14.6], go: [14.5, 15.1], rub: [14.7, 16.3], stop: [16.45, 17.15], shut: [17.05, 17.4], out: [17.25, 18.3] },
  { into: [20.6, 21.7], open: [21.6, 22], go: [21.9, 22.5], rub: [22.1, 23.7], stop: [27.5, 28.2], shut: [28.1, 28.4], out: [28.3, 29.3] },
].map((v) => Object.fromEntries(Object.entries(v).map(([k, [a, b]]) => [k, [a / LENGTH, b / LENGTH]])));
// The chips; the first bore; a larger and a smaller one; the spring and the coupling. Then a change of size
// in the air, and a look at the clean wall. The words are those of the text that a step belongs to.
export const intro = 5.2, steps = [[[2.8]], [
  [9, 'Cylinder scrubbing improves bore lubrication and is essential in racing applications'], [16.4, 'Adjustability let a single tool fit many bore sizes', SWAP], [23.8, 'Adjustability let a single tool fit many bore sizes', SWAP],
  [27.4, 'a specialised spring and a flexible coupling applied constant, even pressure']], [[31.4, 'reduced changeover from tens of minutes to a few seconds'], [LENGTH]]].map((list, i, all) => list.map(([end, words, pace = PACE], k) => [end / LENGTH, pace * (end - ((k ? list[k - 1] : all[i - 1]?.at(-1))?.[0] ?? 0)), words]));

export default async function scrub(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#8f9ba2', glow: '#eef1f2', base: '#b4bdc2', floor: FLOOR, lamp: [3.6, 8, 6], at: [0, 2.4, 0], reach: 6, shade: 0.34 });
  await pause();
  const stands = await barrels(scene);

  await pause();
  // The tool, everything that turns on it, and the half above the flexible coupling, which can lean over.
  const tool = new THREE.Group(), turning = new THREE.Group(), upper = new THREE.Group(), axle = new THREE.Group(), drive = new THREE.Group(), chuck = new THREE.Group(); scene.add(tool); tool.add(turning, upper); upper.add(axle, drive); drive.add(chuck);
  const steel = lined(paint('#d9dee1', 0.26, 1), { pitch: 0.012, strength: 0.12, turned: true }), bright = paint('#e9edef', 0.2, 1), black = paint('#101214', 0.38, 0.35), rubber = paint('#0c0d0e', 0.75), brass = paint('#d2a03c', 0.24, 1);
  const print = lined(paint('#191b1e', 0.46, 0.0), { pitch: 0.0145, strength: 0.26 });

  // From the bottom up: three segments on three arms, a brass hub, the bell that slides over the
  // arms, its spring, the nut that sets the size, and a shaft with a flexible middle.
  const HUB = TALL + 0.62, PIVOT = 0.2, MID = 0.88, OUT = 0.26, REACH = Math.hypot(HUB - MID, OUT);
  const seg = segment(), arms = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); g.rotation.y = (i * Math.PI * 2) / 3 + 0.35; turning.add(g);
    const shoe = new THREE.Group(); g.add(shoe); solid(seg, print, shoe);
    // The arm swings on a pin in the hub and holds the segment at a pin in its middle.
    const arm = new THREE.Group(); arm.position.set(0, HUB, PIVOT); g.add(arm);
    solid(slab([[-0.075, 0.1, 0.07], [0.075, 0.1, 0.07], [0.075, -REACH - 0.09, 0.07], [-0.075, -REACH - 0.09, 0.07]], 0.055, { bevel: 0.012 }), steel, arm);
    solid(cyl(0.032, 0.24, { seg: 12 }).rotateZ(Math.PI / 2), bright, arm); solid(cyl(0.036, 0.3, { seg: 12 }).rotateZ(Math.PI / 2), bright, arm, [0, -REACH, 0]);
    arms.push({ shoe, arm });
  }
  await pause();
  // Castellated hub: slots for the arms, brass in between.
  solid(join([cyl(0.13, 0.42, { seg: 24 }).translate(0, HUB, 0), ...Array.from({ length: 6 }, (_, i) => { const s = new THREE.Shape(), a = (0.52 * Math.PI) / 3; s.absarc(0, 0, 0.29, -a / 1.35, a / 1.35, false); s.absarc(0, 0, 0.1, a / 1.6, -a / 1.6, true); return new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 6 }).rotateX(-Math.PI / 2).rotateY(Math.PI / 2 + 0.35 + Math.PI / 6 + (i * Math.PI) / 3).translate(0, HUB - 0.16, 0); })]), brass, turning);
  const bell = solid(lathe([[0.32, 0], [0.4, 0.0], [0.41, 0.04], [0.4, 0.12], [0.3, 0.3], [0.24, 0.4], [0.2, 0.44], [0.12, 0.45], [0.09, 0.45]], 40), black, turning);
  const coil = (h) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 97 }, (_, i) => { const k = i / 96, a = k * Math.PI * 2 * 5; return new THREE.Vector3(0.175 * Math.cos(a), h * k, 0.175 * Math.sin(a)); })), 220, 0.032, 8);
  const spring = solid(coil(1), paint('#7d868b', 0.28, 1), turning); spring.userData.own = true;
  const NUT = HUB + 1.16, nut = new THREE.Group(); turning.add(nut);
  const ridges = Array.from({ length: 30 }, (_, i) => box(0.012, 0.17, 0.02, 0.004).translate(0.262, 0, 0).rotateY((i * Math.PI * 2) / 30));
  solid(join([cyl(0.262, 0.05, { seg: 40 }).translate(0, 0.11, 0), cyl(0.262, 0.05, { seg: 40 }).translate(0, -0.11, 0), cyl(0.256, 0.2, { seg: 40, b: 0.002 }), cyl(0.15, 0.14, { seg: 24 }).translate(0, 0.2, 0), ...ridges]), bright, nut);
  // Below the collar the shaft has a thread, on which the nut runs.
  solid(join([cyl(0.09, 2.0, { seg: 24 }).translate(0, HUB + 0.7, 0), lathe(Array.from({ length: 37 }, (_, i) => [i % 2 ? 0.108 : 0.092, NUT - 0.36 + i * 0.019]), 24), cyl(0.112, 0.56, { seg: 24 }).translate(0, NUT + 0.62, 0), cyl(0.13, 0.09, { seg: 24 }).translate(0, NUT + 0.89, 0)]), steel, turning);
  // The flexible middle, a sleeve of black rings, and above it the hexagon that goes into the chuck.
  const FLEX = NUT + 0.93, LONG = 0.6, RINGS = 13, rings = new THREE.InstancedMesh(lathe([[0.06, -0.026], [0.09, -0.021], [0.101, 0], [0.09, 0.021], [0.06, 0.026]], 20), rubber, RINGS); rings.castShadow = rings.receiveShadow = true; rings.frustumCulled = false; tool.add(rings);
  solid(join([cyl(0.13, 0.09, { seg: 24 }).translate(0, 0.04, 0), cyl(0.1, 0.56, { seg: 24 }).translate(0, 0.33, 0), cyl(0.064, 0.62, { seg: 6 }).translate(0, 0.84, 0)]), steel, axle);
  await pause();
  // The chuck: a blind hole with three jaws, and a sleeve that is turned to close them.
  const CHUCK = 0.74, collar = new THREE.Group(), jaws = []; chuck.position.y = CHUCK; chuck.add(collar);
  solid(lathe([[0, 0.5], [0.1, 0.5], [0.104, 0], [0.17, 0.0], [0.3, 0.24], [0.31, 0.26]], 40), black, chuck);
  solid(join([lathe([[0.3, 0.25], [0.34, 0.32], [0.35, 0.72], [0.32, 0.8], [0, 0.82]], 40), ...Array.from({ length: 16 }, (_, i) => box(0.026, 0.34, 0.04, 0.006).translate(0.35, 0.52, 0).rotateY((i * Math.PI) / 8))]), rubber, collar);
  for (let i = 0; i < 3; i++) { const g = new THREE.Group(); g.rotation.y = (i * Math.PI * 2) / 3; chuck.add(g); jaws.push(solid(slab([[0, -0.07, 0.008], [0.03, -0.07, 0.008], [0.055, 0.02, 0.008], [0.055, 0.36, 0.008], [0, 0.36, 0.008]], 0.05, { bevel: 0.006 }), bright, g)); }
  drill(drive, CHUCK - 0.02);

  await pause();
  // Red Scotch-Brite: a cylinder with a seam, and thin shells of fibre on it.
  const fluff = drawn(512, 512, (g) => {
    const rand = seeded(3); g.clearRect(0, 0, 512, 512); g.fillStyle = 'rgba(92,16,28,0.12)'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) { const x = rand() * 512, y = rand() * 512, l = 5 + rand() * 20, a = rand() * 6.28, c = rand(); g.strokeStyle = `rgba(${(104 + 88 * c) | 0},${(12 + 30 * c) | 0},${(26 + 26 * c) | 0},${0.2 + rand() * 0.75})`; g.lineWidth = 0.7 + rand() * 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * Math.cos(a), y + l * Math.sin(a), x + l * 1.5 * Math.cos(a + 1.2), y + l * 1.5 * Math.sin(a + 1.2)); g.stroke(); }
  }, [5, 1.9]);
  const FILE = TALL - 0.16, sleeve = new THREE.Group(); sleeve.position.y = TALL / 2; turning.add(sleeve);
  const tube = (r) => new THREE.CylinderGeometry(r, r, FILE, 120, 1, true, 0.03, Math.PI * 2 - 0.06), rs = FIT - 0.012;
  // The cloth follows the segments in and out, and spans the gaps between them.
  const pull = { value: 0 }, follow = 'transformed.xz += normalize(position.xz) * pull * mix(1.0, cos(mod(atan(position.x, position.z) - 0.35 + 1.0472, 2.0944) - 1.0472), pull < 0.0 ? 1.0 : 0.5);';
  const felt = paint('#5d0f1c', 0.95, 0, { bumpMap: fluff, bumpScale: 2, side: THREE.DoubleSide });
  felt.onBeforeCompile = (s) => { s.uniforms.pull = pull; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float pull;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${follow}`); };
  solid(tube(rs - 0.03), felt, sleeve).castShadow = false;
  const SHELLS = 7, fur = paint('#ffffff', 1, 0, { map: fluff, side: THREE.DoubleSide });
  fur.onBeforeCompile = (s) => {
    s.uniforms.pull = pull;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vShell; uniform float pull;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvShell = float(gl_InstanceID) / ${SHELLS}.0; transformed.xz += normal.xz * vShell * 0.034; ${follow}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShell;').replace('#include <map_fragment>', 'vec4 fibre = texture2D(map, vMapUv + vShell * vec2(0.013, 0.021)); if (fibre.a < 0.18 + 0.7 * vShell) discard; diffuseColor.rgb = fibre.rgb * (0.45 + 0.75 * vShell); diffuseColor.a = 1.0;');
  };
  const shells = new THREE.InstancedMesh(tube(rs - 0.03), fur, SHELLS); for (let i = 0; i < SHELLS; i++) shells.setMatrixAt(i, new THREE.Matrix4()); shells.receiveShadow = true; shells.frustumCulled = false; sleeve.add(shells);

  // The chips. Each one waits in the crosshatch until the pads have loosened it, then falls into the
  // tray in its own time, so nothing ever hangs in the air when the scrolling stops.
  const curl = (turns, r, w, pitch, steps) => {
    const pos = [], idx = [];
    for (let i = 0; i <= steps; i++) { const k = i / steps, a = k * turns * 6.283, q = r * (1 - 0.45 * k), y = (k - 0.5) * pitch; pos.push(q * Math.cos(a), y - w / 2, q * Math.sin(a), q * Math.cos(a) * 0.94, y + w / 2, q * Math.sin(a) * 0.94); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const rand = seeded(7), KINDS = [[480, curl(1.9, 0.02, 0.014, 0.062, 22)], [640, curl(0.6, 0.027, 0.012, 0.012, 7)], [600, curl(0.16, 0.05, 0.01, 0.004, 3)]], o = new THREE.Object3D(), metal = paint('#f4f6f7', 0.3, 1, { side: THREE.DoubleSide });
  const swarf = KINDS.map(([n, geo]) => { const mesh = new THREE.InstancedMesh(geo, metal, n); mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh); return { mesh, list: Array.from({ length: n }, (_, i) => { const a = rand() * 6.28, r = 1.66 * rand() ** 0.6; return { bore: i % 2 ? 0 : i % 4 ? 1 : 2, a: lerp(0.53, 1.47, rand()) * Math.PI, y: lerp(0.06, H - 0.08, rand()), p: 0, when: rand() ** 1.4 * 0.86, speed: lerp(0.85, 1.25, rand()), inn: 0.12 + 0.5 * rand(), size: lerp(0.6, 1.55, rand() ** 1.6), turn: [rand() * 6, rand() * 6, rand() * 6], x: r * Math.cos(a), z: r * Math.sin(a), h: 0.03 + 0.16 * (1 - r / 1.66) * rand() }; }) }; });
  const settle = (c, base, dt) => {
    const done = stands[c.bore].rubbed.value, free = done >= 1 || (done > c.when && (c.p > 0 || (c.y > base - 0.05 && c.y < base + TALL)));
    if (free ? c.p >= 1 : c.p <= 0 || done > c.when) return false;
    c.p = clamp(c.p + (free ? dt / 0.95 : -dt / 0.7) * c.speed); return true;
  };
  const pose = (c) => {
    const { r: wide, group } = stands[c.bore];
    if (c.p <= 0) { o.position.set((wide - 0.02) * Math.sin(c.a), c.y, (wide - 0.02) * Math.cos(c.a)); o.rotation.set(...c.turn); }
    else {
      // Swept along the wall by the turning sleeve, then a free fall that ends in the tray.
      const k = c.p, a = c.a - 1.1 * smooth(0, 0.5, k), r = lerp(wide - 0.02, wide * 0.94 - c.inn, smooth(0.05, 0.6, k)), y = lerp(c.y, TRAY + c.h, clamp((k - 0.06) / 0.94) ** 1.9), land = smooth(0.62, 1, k);
      o.position.set(lerp(r * Math.sin(a), c.x, land), y, lerp(r * Math.cos(a), c.z, land)); o.rotation.set(c.turn[0] + k * 9, c.turn[1] + k * 7, c.turn[2] * (1 - land));
    }
    o.position.x += group.position.x; o.scale.setScalar(c.size); o.updateMatrix();
  };

  const HOVER = H + 0.75, MIDDLE = (TOP + BOTTOM) / 2, SHANK = HOVER + FLEX + LONG;
  const start = { at: [0.5, 8.2, 0], az: -44, el: 3, w: 6.6, h: 10 }, arrive = track([
    [-1, { at: [0.55, SHANK + 1.9, 0], az: -62, el: -6, w: 4, h: 5.6 }],
    [-0.62, { at: [0.12, SHANK + 1.2, 0], az: -34, el: -2, w: 2.6, h: 3.6 }],
    [-0.36, { at: [0.08, SHANK + 0.95, 0], az: -18, el: 5, w: 2.3, h: 3.2 }],
    [0, start],
  ]), move = track([
    [0, start],
    [2.8, { at: [0, 3.2, 0], az: -24, el: 15, w: 3.7, h: 4.8 }],
    [5, { at: [0, 3, 0], az: -16, el: 15, w: 4.2, h: 6.2 }],
    [6.4, { at: [0, 1.9, 0], az: -10, el: 13, w: 4, h: 6.3 }],
    [9, { at: [0, 1.75, 0], az: 6, el: 13, w: 3.9, h: 6.1 }],
    [11, { at: [0, 4.1, 0], az: 0, el: 10, w: 4.8, h: 8.6 }],
    [13, { at: [0, 4.2, 0], az: -6, el: 10, w: 4.2, h: 7.6 }],
    [14.9, { at: [0, 1.95, 0], az: -12, el: 14, w: 4.4, h: 6.5 }],
    [16.4, { at: [0, 1.85, 0], az: -10, el: 14, w: 4.3, h: 6.3 }],
    [18.4, { at: [0, 4.1, 0], az: 0, el: 10, w: 4.8, h: 8.6 }],
    [20.4, { at: [0, 4.2, 0], az: 8, el: 10, w: 4.2, h: 7.6 }],
    [22.3, { at: [0, 1.95, 0], az: 14, el: 14, w: 4.1, h: 6.3 }],
    [23.8, { at: [0, 1.85, 0], az: 16, el: 14, w: 4, h: 6.2 }],
    [25.5, { at: [0, MIDDLE + NUT + 0.6, 0], az: -14, el: 9, w: 1.9, h: 3.4 }],
    [27.4, { at: [0, MIDDLE + NUT + 0.6, 0], az: -24, el: 7, w: 1.9, h: 3.4 }],
    [29.4, { at: [0, 5, 0], az: -8, el: 10, w: 3.7, h: 6.4 }],
    [31.4, { at: [0, 5, 0], az: 4, el: 11, w: 3.6, h: 6.2 }],
    [LENGTH, { at: [0, 1.7, 0], az: 26, el: 20, w: 3.3, h: 4.2 }],
  ].map(([s, shot]) => [s / LENGTH, shot]));
  // While the size is changed, an arrow as wide as the mandrel stands below it.
  const orange = new THREE.MeshBasicMaterial({ color: '#d8430a', transparent: true }), gauge = new THREE.Group(), ends = [-1, 1].map((s) => { const g = new THREE.Group(); g.add(new THREE.Mesh(join([new THREE.ConeGeometry(0.05, 0.17, 16).rotateZ(-s * Math.PI / 2).translate(-s * 0.085, 0, 0), box(0.018, 0.34, 0.018, 0.004)]), orange)); gauge.add(g); return g; }), span = new THREE.Mesh(box(1, 0.024, 0.024, 0.004), orange); gauge.add(span); scene.add(gauge);
  let spin = 0, speed = 0, beat = 0, first = true;
  const lean = new THREE.Vector3(), axis = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return {
    scene, camera,
    update({ t, dt, time }) {
      const on = ([a, b]) => smooth(a, b, t), at = (a, b) => smooth(a / LENGTH, b / LENGTH, t), sum = (f) => VISITS.reduce((n, v) => n + f(v), 0), u = t + 1;
      const inside = sum((v) => on(v.into) * (1 - on(v.out))), open = sum((v) => on(v.open) * (1 - on(v.shut))), going = sum((v) => on(v.go) * (1 - on(v.stop)));
      // While it scrubs, the tool goes up and down through the whole bore, for as long as one looks at it.
      beat = going > 0 ? beat + dt * 3.7 * smooth(0, 0.6, going) : 0;
      const wait = t < 0.2 ? HOVER : lerp(H + 0.8, H + 3.6, at(31.5, 33.5)), base = lerp(lerp(wait, TOP, inside), MIDDLE + (TOP - MIDDLE) * Math.cos(beat), going);
      tool.position.y = base;
      // One barrel makes room for the next.
      const place = at(10.7, 12.1) + at(18.1, 19.5); let slid = first;
      stands.forEach(({ group, rubbed }, i) => { const x = (i - place) * APART; if (group.position.x !== x) { group.position.x = x; slid = true; } rubbed.value = inv(...VISITS[i].rub, t); });

      // Then the tool is set to its bore. For the last time this is done in the air, to and fro.
      const [a, b, c] = SIZES, big = at(11.9, 13.2) - at(19.3, 20.6) + at(29.2, 30) - at(30.4, 31.2), tiny = at(19.3, 20.6);
      const size = a + (b - a) * big + (c - a) * tiny - FIT, grow = size - SHUT * (1 - open), out = OUT + grow, up = HUB - MID - Math.sqrt(REACH * REACH - out * out);
      const show = at(11.6, 12) * (1 - at(13.2, 13.5)) + at(19, 19.4) * (1 - at(20.6, 20.9)) + at(28.9, 29.2) * (1 - at(31.3, 31.8)); gauge.visible = show > 0; orange.opacity = show;
      gauge.position.set(0, base - 0.36, 0); ends.forEach((e, i) => { e.position.x = (i ? 1 : -1) * (FIT + grow); }); span.scale.x = 2 * (FIT + grow) - 0.2;
      for (const { shoe, arm } of arms) { shoe.position.set(0, up, grow); arm.rotation.x = -Math.asin(out / REACH); }
      pull.value = grow; sleeve.position.y = TALL / 2 + up;
      const slide = HUB + 0.02 - grow * (grow > 0 ? 0.4 : 1.5), knob = NUT - size * 0.75; bell.position.y = slide; nut.position.y = knob; nut.rotation.y = size * 70; spring.position.y = slide + 0.45; spring.scale.y = knob - 0.135 - slide - 0.45;

      // Into the chuck, which is tightened, and a first turn of the drill.
      const grip = smooth(0.5, 0.68, u), burst = smooth(0.7, 0.76, u) * (1 - smooth(0.8, 0.86, u));
      drive.position.set(1.5 * (1 - smooth(0, 0.27, u)), 1.75 - 1.75 * smooth(0.2, 0.5, u), 0); drive.rotation.z = -0.3 * (1 - smooth(0, 0.26, u));
      for (const j of jaws) j.position.x = lerp(0.1, 0.054, grip); collar.rotation.y = -14 * grip;
      speed = lerp(speed, t < 0 ? 15 * burst : 10.5 * open, 1 - Math.exp(-4 * dt)); if (speed < 0.02) speed = 0; spin += dt * speed; turning.rotation.y = axle.rotation.y = chuck.rotation.y = -spin;

      // Whoever holds the drill never holds it quite straight. The coupling takes that up.
      const tilt = (0.02 * going + 0.15 * at(24, 25.4) * (1 - at(27.4, 28))) * Math.sin(time * 1.5) || 1e-4, turn = 0.5 * Math.sin(time * 0.7), bow = (s, q) => { const w = tilt * s; axis.set(Math.sin(turn), 0, -Math.cos(turn)); o.quaternion.setFromAxisAngle(axis, w); return q.set(Math.cos(turn) * (1 - Math.cos(w)), Math.sin(w), Math.sin(turn) * (1 - Math.cos(w))).multiplyScalar(LONG / tilt); };
      for (let i = 0; i < RINGS; i++) { bow((i + 0.5) / RINGS, lean); lean.y += FLEX; o.matrix.compose(lean, o.quaternion, one); rings.setMatrixAt(i, o.matrix); } rings.instanceMatrix.needsUpdate = true;
      bow(1, upper.position); upper.position.y += FLEX; upper.quaternion.copy(o.quaternion); o.rotation.set(0, 0, 0);

      let busy = false;
      for (const { mesh, list } of swarf) {
        let moved = false;
        list.forEach((c, i) => { if (settle(c, base, dt) || slid) { pose(c); mesh.setMatrixAt(i, o.matrix); moved = true; } });
        if (moved) busy = mesh.instanceMatrix.needsUpdate = true;
      }
      first = false;
      const shot = t < 0 ? arrive(t) : move(t), near = at(24, 25.4) * (1 - at(27.4, 28.6)); if (near) shot.at[1] += (base - MIDDLE) * near;
      const second = t * LENGTH, note = t < -0.52 ? 'Mounting the tool in a cordless drill' : t < -0.2 ? 'Tightening the chuck' : second < 3 ? 'Honing leaves metal chips in the bore' : second < 9.9 ? 'Abrasive pads scrub the full length of the bore' : second < 17.2 ? 'Adjusted to a larger bore' : second < 24 ? 'Adjusted to a smaller bore' : second < 27.6 ? 'Spring and flexible coupling keep the pressure even' : second < 31.5 ? 'Changeover between bore sizes takes seconds' : 'Result: a clean crosshatch finish';
      return { shot, note, still: !busy && !speed && !going && (t === 0 || t > 0.99) ? 'clean' : '' };
    },
  };
}
