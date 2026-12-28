// Cylinder 1, the scrubbing tool. It is a flexible hone: a drill turns a flexible shaft, a
// spring pushes three arms outwards, and each arm carries a third of a printed black mandrel
// with red Scotch-Brite wrapped around the three of them. Going down a freshly honed bore it
// brushes the chips out of the crosshatch.
import * as THREE from 'three';
import * as E from '../engine.js';
import { Bin, revolve, face } from '../geometry.js';
import { cyl, box, lathe, pipe, slab } from '../toy.js';
import { lerp, clamp, smooth, seeded } from '../kit.js';
import { stage, paint, solid, drawn, painted, lined, join, contact, track, pause } from './stage.js';

const { BORE, DECK } = E, K = 2.4, LOW = 0.62, R = BORE * K, H = (DECK - LOW) * K, FLOOR = -1.5, TRAY = FLOOR + 0.12;
const TALL = 1.95, FELT = 0.075, CLOSED = 0.09; // the mandrel, its Scotch-Brite, and how far it closes to get in

// Fine lines at the honing angle.
const hatch = (g, n, look) => { const rand = seeded(n); for (let i = 0; i < n; i++) { const x = rand() * 1024, y = rand() * 1024, l = 80 + rand() * 900, s = i % 2 ? 0.55 : -0.55; look(g, rand); g.beginPath(); g.moveTo(x - l, y - l * s); g.lineTo(x + l, y + l * s); g.stroke(); } };

async function bore(scene) {
  // The barrel is the one from the engine, cut in half and stood on end.
  const mats = E.materials(), b = new Bin(mats), line = E.barrelLine(), g = new THREE.Group();
  b.add('cast', revolve(line, { from: Math.PI, sweep: Math.PI, seg: 64 }), { shade: (x, y, z) => 0.3 + 0.7 * clamp((Math.hypot(y, z) - 0.512) / 0.113) });
  for (const s of [1, -1]) b.add('bone', face([...line.map(([x, r]) => [x, r * s]), [DECK, BORE * s], [LOW, BORE * s], [LOW, 0.526 * s]], 0));
  b.into(g);
  g.rotation.z = Math.PI / 2; g.scale.setScalar(K); g.position.y = -LOW * K;
  scene.add(g);
  const dark = paint('#23292d', 0.45, 0.5), steel = paint('#bfc6ca', 0.3, 1);
  // It stands on a ring with three legs, over a tray for the chips.
  solid(new THREE.RingGeometry(R, R * 1.2, 64, 1, 0, Math.PI).rotateX(-Math.PI / 2).translate(0, 0.001, 0), dark, scene);
  solid(revolve([[-0.1, R], [-0.1, R * 1.2], [0, R * 1.2]], { from: Math.PI, sweep: Math.PI, seg: 48 }).rotateZ(Math.PI / 2), dark, scene);
  for (const a of [-165, 90, -15]) solid(cyl(0.065, -TRAY), steel, scene, [R * 1.1 * Math.cos((a * Math.PI) / 180), TRAY / 2 - 0.02, -Math.abs(R * 1.1 * Math.sin((a * Math.PI) / 180))]);
  solid(lathe([[0, 0.1], [1.66, 0.1], [1.72, 0.14], [1.78, 0.34], [1.84, 0.36], [1.86, 0.3], [1.8, 0.02], [1.7, 0], [0, 0]].reverse(), 72), dark, scene, [0, FLOOR, 0]);
  contact(scene, 5.4, 5.4, [0, FLOOR, 0], 0.55);

  // The clean wall, and over it the film the honing leaves. The film ends where the tool is.
  const lines = await painted(1024, 1024, (q) => { q.fillStyle = '#b9c0c4'; q.fillRect(0, 0, 1024, 1024); hatch(q, 2400, (p, rand) => { p.strokeStyle = rand() < 0.55 ? `rgba(255,255,255,${0.1 + rand() * 0.36})` : `rgba(38,50,58,${0.06 + rand() * 0.26})`; p.lineWidth = 0.4 + rand() ** 2 * 1.5; }); }, true);
  const wall = (r, m) => { const o = solid(new THREE.CylinderGeometry(r, r, H, 96, 1, true, Math.PI / 2, Math.PI), m, scene, [0, H / 2, 0]); o.castShadow = false; return o; };
  wall(R * 0.999, paint('#ffffff', 0.3, 0.85, { map: lines, bumpMap: lines, bumpScale: 0.9, side: THREE.BackSide }));
  const film = await painted(1024, 1024, (q) => {
    const rand = seeded(5); q.fillStyle = 'rgba(66,62,56,0.72)'; q.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 260; i++) { const x = rand() * 1024, y = rand() * 1024, r = 30 + rand() * 130, d = q.createRadialGradient(x, y, 0, x, y, r), v = rand() < 0.5; d.addColorStop(0, v ? 'rgba(40,37,33,0.35)' : 'rgba(120,116,106,0.28)'); d.addColorStop(1, 'rgba(60,56,50,0)'); q.fillStyle = d; q.fillRect(x - r, y - r, 2 * r, 2 * r); }
    hatch(q, 620, (p, rand2) => { p.strokeStyle = `rgba(24,22,20,${0.08 + rand2() * 0.34})`; p.lineWidth = 0.8 + rand2() * 2.4; });
  }, true);
  const below = { value: 9 }, dirt = paint('#ffffff', 0.62, 0.25, { map: film, transparent: true, side: THREE.BackSide });
  dirt.onBeforeCompile = (s) => {
    s.uniforms.below = below;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvAt = position + vec3(0.0, ${(H / 2).toFixed(4)}, 0.0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float below;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat a0 = atan(vAt.x, vAt.z); diffuseColor.a *= smoothstep(0.03, -0.09, vAt.y - below + 0.03 * sin(a0 * 23.0) + 0.02 * sin(a0 * 57.0 + 1.0));');
  };
  wall(R * 0.997, dirt);
  return below;
}

// One third of the mandrel: a thick printed segment with a lip at either end that keeps the
// Scotch-Brite in place, and a slot on the inside for its arm.
function segment() {
  const ro = R - FELT - 0.012, ri = ro * 0.44, half = Math.PI / 3, gap = 0.092; // room for the segments to move in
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

// The chips, then the tool goes in and scrubs its way down, then out again and a look at the clean wall.
export const steps = [[[0.1, 2.6]], [[0.26, 3], [0.62, 4.6]], [[0.88, 3.2], [1, 2]]];

export default async function scrub(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#8f9ba2', glow: '#eef1f2', base: '#b4bdc2', floor: FLOOR, lamp: [3.6, 8, 6], at: [0, 1.4, 0], reach: 5.6, shade: 0.34 });
  await pause();
  const below = await bore(scene);

  await pause();
  const tool = new THREE.Group(), turning = new THREE.Group(); scene.add(tool); tool.add(turning);
  const steel = lined(paint('#d9dee1', 0.24, 1), { pitch: 0.012, strength: 0.12, turned: true }), bright = paint('#e9edef', 0.16, 1), black = paint('#101214', 0.38, 0.35), rubber = paint('#0c0d0e', 0.75), brass = paint('#d2a03c', 0.24, 1);
  const print = lined(paint('#191b1e', 0.46, 0.0), { pitch: 0.0145, strength: 0.26 });

  // From the bottom up: three segments on three arms, a brass hub, the bell that slides over the
  // arms, its spring, the nut that sets the spring, and a shaft with a flexible middle.
  const HUB = TALL + 0.62, PIVOT = 0.2, MID = 0.88;
  const seg = segment(), arms = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); g.rotation.y = (i * Math.PI * 2) / 3 + 0.35; turning.add(g);
    const shoe = new THREE.Group(); g.add(shoe); solid(seg, print, shoe);
    // The arm swings on a pin in the hub and holds the segment at a pin in its middle.
    const arm = new THREE.Group(); arm.position.set(0, HUB, PIVOT); g.add(arm);
    const reach = Math.hypot(HUB - MID, 0.26);
    solid(slab([[-0.075, 0.1, 0.07], [0.075, 0.1, 0.07], [0.075, -reach - 0.09, 0.07], [-0.075, -reach - 0.09, 0.07]], 0.055, { bevel: 0.012 }), steel, arm);
    solid(cyl(0.032, 0.24, { seg: 12 }).rotateZ(Math.PI / 2), bright, arm); solid(cyl(0.036, 0.3, { seg: 12 }).rotateZ(Math.PI / 2), bright, arm, [0, -reach, 0]);
    arms.push({ shoe, arm, reach });
  }
  await pause();
  // Castellated hub: slots for the arms, brass in between.
  solid(join([cyl(0.13, 0.42, { seg: 24 }).translate(0, HUB, 0), ...Array.from({ length: 6 }, (_, i) => { const s = new THREE.Shape(), a = ((i % 2 ? 0.52 : 0.52) * Math.PI) / 3; s.absarc(0, 0, 0.29, -a / 1.35, a / 1.35, false); s.absarc(0, 0, 0.1, a / 1.6, -a / 1.6, true); return new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 6 }).rotateX(-Math.PI / 2).rotateY(Math.PI / 2 + 0.35 + Math.PI / 6 + (i * Math.PI) / 3).translate(0, HUB - 0.16, 0); })]), brass, turning);
  const bell = solid(lathe([[0.32, 0], [0.4, 0.0], [0.41, 0.04], [0.4, 0.12], [0.3, 0.3], [0.24, 0.4], [0.2, 0.44], [0.12, 0.45], [0.09, 0.45]], 40), black, turning);
  const coil = (h) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 97 }, (_, i) => { const k = i / 96, a = k * Math.PI * 2 * 5; return new THREE.Vector3(0.175 * Math.cos(a), h * k, 0.175 * Math.sin(a)); })), 220, 0.032, 8);
  const spring = solid(coil(1), paint('#7d868b', 0.28, 1), turning); spring.userData.own = true;
  const NUT = HUB + 1.12, knurl = drawn(256, 64, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 64); for (let i = -8; i < 40; i++) { g.strokeStyle = i % 2 ? '#fff' : '#111'; g.lineWidth = 3; g.beginPath(); g.moveTo(i * 8, 0); g.lineTo(i * 8 + 64, 64); g.moveTo(i * 8 + 64, 0); g.lineTo(i * 8, 64); g.stroke(); } }, [5, 1]);
  solid(join([cyl(0.255, 0.05, { seg: 40 }).translate(0, 0.12, 0), cyl(0.255, 0.05, { seg: 40 }).translate(0, -0.12, 0), cyl(0.15, 0.14, { seg: 24 }).translate(0, 0.2, 0)]), bright, turning, [0, NUT, 0]);
  solid(new THREE.CylinderGeometry(0.262, 0.262, 0.19, 48, 1, true), paint('#cfd5d8', 0.32, 1, { bumpMap: knurl, bumpScale: 3 }), turning, [0, NUT, 0]);
  solid(join([cyl(0.09, 2.0, { seg: 24 }).translate(0, HUB + 0.7, 0), cyl(0.105, 0.72, { seg: 24 }).translate(0, NUT + 0.58, 0), cyl(0.12, 0.09, { seg: 24 }).translate(0, NUT + 0.92, 0)]), steel, turning);
  const FLEX = NUT + 1.2; // the flexible middle: a ribbed black sleeve
  solid(lathe(Array.from({ length: 45 }, (_, i) => [0.085 + 0.012 * Math.sin((i / 44) * Math.PI * 22), i * 0.0125 - 0.27]), 20), rubber, turning, [0, FLEX, 0]);
  solid(join([cyl(0.12, 0.09, { seg: 24 }).translate(0, FLEX + 0.3, 0), cyl(0.1, 0.62, { seg: 24 }).translate(0, FLEX + 0.62, 0), cyl(0.062, 0.6, { seg: 6 }).translate(0, FLEX + 1.1, 0)]), steel, turning);
  await pause();
  const CHUCK = FLEX + 1.0;
  solid(lathe([[0.1, 0], [0.17, 0.0], [0.3, 0.24], [0.34, 0.32], [0.35, 0.72], [0.32, 0.8], [0, 0.82]], 40), black, turning, [0, CHUCK, 0]);
  solid(join(Array.from({ length: 16 }, (_, i) => box(0.02, 0.34, 0.035, 0.006).translate(0.35, CHUCK + 0.52, 0).rotateY((i * Math.PI) / 8))), rubber, turning);
  drill(tool, CHUCK - 0.02);

  await pause();
  // Red Scotch-Brite: a cylinder with a seam, and thin shells of fibre on it.
  const fluff = drawn(512, 512, (g) => {
    const rand = seeded(3); g.clearRect(0, 0, 512, 512); g.fillStyle = 'rgba(92,16,28,0.12)'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) { const x = rand() * 512, y = rand() * 512, l = 5 + rand() * 20, a = rand() * 6.28, c = rand(); g.strokeStyle = `rgba(${(104 + 88 * c) | 0},${(12 + 30 * c) | 0},${(26 + 26 * c) | 0},${0.2 + rand() * 0.75})`; g.lineWidth = 0.7 + rand() * 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * Math.cos(a), y + l * Math.sin(a), x + l * 1.5 * Math.cos(a + 1.2), y + l * 1.5 * Math.sin(a + 1.2)); g.stroke(); }
  }, [5, 1.9]);
  const FILE = TALL - 0.16, sleeve = new THREE.Group(); sleeve.position.y = TALL / 2; turning.add(sleeve);
  const tube = (r) => new THREE.CylinderGeometry(r, r, FILE, 120, 1, true, 0.03, Math.PI * 2 - 0.06), rs = R - 0.012;
  // When the segments move in, the cloth follows each of them.
  const pull = { value: 0 }, follow = 'transformed.xz -= normalize(position.xz) * pull * cos(mod(atan(position.x, position.z) - 0.35 + 1.0472, 2.0944) - 1.0472);';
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

  // The chips. Each one waits in the crosshatch until the tool has passed, then falls into the
  // tray in its own time, so nothing ever hangs in the air when the scrolling stops.
  const curl = (turns, r, w, pitch, steps) => {
    const pos = [], idx = [];
    for (let i = 0; i <= steps; i++) { const k = i / steps, a = k * turns * 6.283, q = r * (1 - 0.45 * k), y = (k - 0.5) * pitch; pos.push(q * Math.cos(a), y - w / 2, q * Math.sin(a), q * Math.cos(a) * 0.94, y + w / 2, q * Math.sin(a) * 0.94); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const rand = seeded(7), KINDS = [[420, curl(1.9, 0.02, 0.014, 0.062, 22)], [560, curl(0.6, 0.027, 0.012, 0.012, 7)], [520, curl(0.16, 0.05, 0.01, 0.004, 3)]], o = new THREE.Object3D(), metal = paint('#f4f6f7', 0.24, 1, { side: THREE.DoubleSide });
  const swarf = KINDS.map(([n, geo]) => { const mesh = new THREE.InstancedMesh(geo, metal, n); mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh); return { mesh, list: Array.from({ length: n }, () => { const a = rand() * 6.28, r = 1.62 * rand() ** 0.6; return { a: lerp(0.53, 1.47, rand()) * Math.PI, y: lerp(0.06, H - 0.08, rand()), p: 0, wait: rand() * 0.3, speed: lerp(0.85, 1.25, rand()), inn: 0.12 + 0.55 * rand(), size: lerp(0.6, 1.55, rand() ** 1.6), turn: [rand() * 6, rand() * 6, rand() * 6], x: r * Math.cos(a), z: r * Math.sin(a), h: 0.03 + 0.16 * (1 - r / 1.62) * rand() }; }) }; });
  let first = true;
  const settle = (c, low, dt) => {
    const free = low < c.y - 0.02 - c.wait * 0.4;
    if (free ? c.p >= 1 : c.p <= 0) return false;
    c.p = clamp(c.p + (free ? dt / 0.95 : -dt / 0.7) * c.speed); return true;
  };
  const pose = (c, low) => {
    if (c.p <= 0) { o.position.set((R - 0.02) * Math.sin(c.a), c.y, (R - 0.02) * Math.cos(c.a)); o.rotation.set(...c.turn); }
    else {
      // Swept along the wall by the turning sleeve, then a free fall that ends in the tray.
      const k = c.p, a = c.a - 1.1 * smooth(0, 0.5, k), r = lerp(R - 0.02, R * 0.94 - c.inn, smooth(0.05, 0.6, k)), ground = TRAY + c.h, y = lerp(c.y, ground, clamp((k - 0.06) / 0.94) ** 1.9), land = smooth(0.62, 1, k);
      o.position.set(lerp(r * Math.sin(a), c.x, land), y, lerp(r * Math.cos(a), c.z, land)); o.rotation.set(c.turn[0] + k * 9, c.turn[1] + k * 7, c.turn[2] * (1 - land));
    }
    o.scale.setScalar(c.size); o.updateMatrix();
  };

  const move = track([
    [0, { at: [0.5, 8, 0], az: -44, el: 3, w: 6.6, h: 9.6 }],
    [0.1, { at: [0, 3.5, 0], az: -24, el: 14, w: 3.7, h: 4.6 }],
    [0.26, { at: [0, 3.5, 0], az: -14, el: 17, w: 3.9, h: 5 }],
    [0.4, { at: [0, 2.3, 0], az: -4, el: 20, w: 3.6, h: 4.2 }],
    [0.62, { at: [0, 0.75, 0], az: 9, el: 14, w: 4, h: 5 }],
    [0.76, { at: [0, 1.9, 0], az: 20, el: 17, w: 4.6, h: 6.9 }],
    [0.88, { at: [0, 1.9, 0], az: 26, el: 18, w: 4.4, h: 6.4 }],
    [1, { at: [0, 1.7, 0], az: 34, el: 21, w: 3.3, h: 4.2 }],
  ]);
  let spin = 0, speed = 0;
  return {
    scene, camera,
    update({ t, dt, time }) {
      const open = smooth(0.205, 0.26, t) * (1 - smooth(0.62, 0.67, t)), up = smooth(0.655, 0.88, t);
      // Down through the bore with short strokes, and out at the top again.
      const down = lerp(H + 0.75, H - TALL - 0.12, smooth(0.09, 0.215, t)), work = lerp(down, -0.5, smooth(0.26, 0.62, t)), stroke = 0.05 * Math.sin(time * 3.4) * open;
      const base = lerp(work + stroke, H + 1.1, up), low = t < 0.64 ? work + 0.06 : -1;
      below.value = t < 0.215 ? 9 : low;
      tool.position.y = base;
      speed = lerp(speed, 1.2 + 9 * open, 1 - Math.exp(-3 * dt)); spin += dt * speed; turning.rotation.y = -spin;
      const inwards = CLOSED * (1 - open); // how far the segments are pulled in
      for (const { shoe, arm, reach } of arms) { shoe.position.z = -inwards * 1.05; const out = 0.26 - inwards * 1.05; arm.rotation.x = -Math.atan2(out, HUB - MID); arm.scale.y = Math.hypot(out, HUB - MID) / reach; }
      pull.value = inwards * 1.05;
      const slide = HUB + 0.02 + inwards * 1.6, top = NUT - 0.145; bell.position.y = slide; spring.position.y = slide + 0.45; spring.scale.y = top - slide - 0.45;
      let busy = false;
      for (const { mesh, list } of swarf) {
        let moved = first;
        list.forEach((c, i) => { if (settle(c, t < 0.215 ? 9 : low, dt) || first) { pose(c, low); mesh.setMatrixAt(i, o.matrix); moved = true; } });
        if (moved) busy = mesh.instanceMatrix.needsUpdate = true;
      }
      first = false;
      const note = t < 0.16 ? 'Honing leaves metal chips in the bore' : t < 0.68 ? 'The red pads scrub them out' : 'What stays is a clean crosshatch';
      return { shot: move(t), note, still: t > 0.99 && !busy ? 'clean' : '' };
    },
  };
}
