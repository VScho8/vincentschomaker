// Cylinder 1, the scrubbing tool. The bore has just been honed and the chips still sit in the
// crosshatch. The tool goes down on its drill, carries them out and leaves a clean wall.
import * as THREE from 'three';
import * as E from '../engine.js';
import { Bin, revolve, face } from '../geometry.js';
import { cyl, box } from '../toy.js';
import { lerp, clamp, smooth, seeded } from '../kit.js';
import { stage, paint, solid, drawn } from './stage.js';

const { BORE, DECK } = E, K = 2.4, LOW = 0.62, R = BORE * K, H = (DECK - LOW) * K, FLOOR = -1.25;

// Fine lines at the honing angle, light and dark.
const hatch = (g, n, look) => { const rand = seeded(n); for (let i = 0; i < n; i++) { const x = rand() * 1024, y = rand() * 1024, l = 60 + rand() * 900, s = i % 2 ? 0.55 : -0.55; look(g, rand); g.beginPath(); g.moveTo(x - l, y - l * s); g.lineTo(x + l, y + l * s); g.stroke(); } };

export default function scrub(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#aab4ba', glow: '#eef1f2', floor: FLOOR, lamp: [3.5, 7, 6], reach: 5 });

  // The barrel is the one from the engine, cut in half and stood on end.
  const mats = E.materials(), b = new Bin(mats), line = E.barrelLine(), barrel = new THREE.Group();
  b.add('cast', revolve(line, { from: Math.PI, sweep: Math.PI, seg: 56 }));
  for (const s of [1, -1]) b.add('bone', face([...line.map(([x, r]) => [x, r * s]), [DECK, BORE * s], [LOW, BORE * s], [LOW, 0.526 * s]], 0));
  b.into(barrel);
  barrel.rotation.z = Math.PI / 2; barrel.scale.setScalar(K); barrel.position.y = -LOW * K;
  scene.add(barrel);
  const dark = paint('#2b3236', 0.5, 0.3);
  for (const [x, z] of [[-1.25, -0.25], [1.25, -0.25], [0, -1.3]]) solid(cyl(0.07, -FLOOR), dark, scene, [x, FLOOR / 2, z]);
  solid(cyl(1.75, 0.12, { seg: 64 }), dark, scene, [0, FLOOR + 0.06, 0]);

  // Clean wall, and over it the film the honing leaves, which ends where the tool has got to.
  const wall = (r, m) => { const o = solid(new THREE.CylinderGeometry(r, r, H, 72, 1, true, Math.PI / 2, Math.PI), m, scene, [0, H / 2, 0]); o.castShadow = false; return o; };
  const lines = drawn(1024, 1024, (g) => { g.fillStyle = '#c9cfd2'; g.fillRect(0, 0, 1024, 1024); hatch(g, 900, (q, rand) => { q.strokeStyle = rand() < 0.5 ? `rgba(255,255,255,${0.15 + rand() * 0.5})` : `rgba(38,50,58,${0.1 + rand() * 0.35})`; q.lineWidth = 0.6 + rand() * 1.6; }); });
  wall(R * 0.999, paint('#ffffff', 0.3, 0.7, { map: lines, bumpMap: lines, bumpScale: 0.6, side: THREE.BackSide }));
  const below = new THREE.Plane(new THREE.Vector3(0, -1, 0), 9);
  const film = drawn(1024, 1024, (g) => { g.fillStyle = 'rgba(74,68,60,0.62)'; g.fillRect(0, 0, 1024, 1024); hatch(g, 700, (q, rand) => { q.strokeStyle = `rgba(28,26,24,${0.1 + rand() * 0.4})`; q.lineWidth = 1 + rand() * 3; }); });
  wall(R * 0.996, paint('#ffffff', 0.85, 0.1, { map: film, transparent: true, side: THREE.BackSide, clippingPlanes: [below] }));

  // The tool: four scrubbing pads on sprung arms, a shaft, and the drill that turns it.
  const tool = new THREE.Group(), turning = new THREE.Group(), steel = paint('#d5dade', 0.25, 1), pad = paint('#8a2b3a', 0.95), PAD = 0.95;
  const arc = (r0, r1, a, h) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, -a, a, false); s.absarc(0, 0, r0, a, -a, true); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 14 }).rotateX(-Math.PI / 2); };
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group(); g.rotation.y = (i * Math.PI) / 2; turning.add(g);
    solid(arc(R * 0.82, R * 0.985, 0.6, PAD), pad, g); solid(arc(R * 0.77, R * 0.82, 0.62, PAD), steel, g);
    for (const y of [0.24, 0.71]) solid(cyl(0.035, R * 0.8).rotateZ(Math.PI / 2), steel, g, [R * 0.4, y, 0]);
  }
  solid(cyl(0.19, PAD + 0.1), steel, turning, [0, PAD / 2, 0]); solid(cyl(0.07, 2), steel, turning, [0, 1.9, 0]); solid(cyl(0.24, 0.5, { top: 0.16 }).rotateX(Math.PI), dark, turning, [0, 2.75, 0]);
  tool.add(turning); solid(cyl(0.4, 1.5, { b: 0.12 }), pad, tool, [0, 3.75, 0]); solid(cyl(0.34, 0.3), dark, tool, [0, 3, 0]); solid(box(1.3, 0.42, 0.36, 0.1), dark, tool, [0.95, 4.1, 0]);
  scene.add(tool);

  // The chips: small curls that ride down in front of the pads and drop into the tray.
  const rand = seeded(7), N = 420, chips = new THREE.InstancedMesh(new THREE.TorusGeometry(0.05, 0.011, 4, 9, 4.4), paint('#f3f5f6', 0.25, 0.9), N), o = new THREE.Object3D();
  chips.castShadow = true; chips.frustumCulled = false; scene.add(chips);
  const list = Array.from({ length: N }, () => { const a = rand() * 7, r = Math.sqrt(rand()) * 1.35; return { a: lerp(0.53, 1.47, rand()) * Math.PI, y: lerp(0.05, H - 0.06, rand()), off: rand() ** 1.6 * 0.6, inn: rand() * 0.42, size: lerp(0.5, 1.5, rand()), turn: [rand() * 6, rand() * 6, rand() * 6], x: r * Math.cos(a), z: r * Math.sin(a) }; });
  let spin = 0;
  return {
    scene, camera,
    update({ t, dt }) {
      const low = lerp(H + 0.5, -0.45, smooth(0.08, 0.6, t)), up = smooth(0.7, 0.94, t), working = t > 0.04 && t < 0.96;
      below.constant = low; tool.position.y = lerp(low, H + 0.5, up);
      if (working) spin += dt * 7;
      turning.rotation.y = -spin;
      list.forEach((c, i) => {
        const hit = c.y - low, on = clamp(hit * 4), y = hit > 0 ? low - c.off * on : c.y, r = R - 0.03 - c.inn * on, a = c.a + (hit > 0 ? 0.3 * Math.sin(hit * 5 + c.off * 20) : 0), drop = clamp(-y / 0.35);
        o.position.set(lerp(r * Math.sin(a), c.x, drop), lerp(y, FLOOR + 0.15, drop * drop), lerp(r * Math.cos(a), c.z, drop));
        o.rotation.set(c.turn[0] + on * hit * 3, c.turn[1] + drop * 2, c.turn[2]); o.scale.setScalar(c.size); o.updateMatrix(); chips.setMatrixAt(i, o.matrix);
      });
      chips.instanceMatrix.needsUpdate = true;
      return { shot: { at: [0, 1.5, 0], az: lerp(-26, 24, t), el: lerp(22, 12, t), w: 4.3, h: 6.2 } };
    },
  };
}
