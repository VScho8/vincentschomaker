// Injection moulding: granules are sucked up into the hopper, the press closes, holds, opens, and the car drops onto the carrier. Then the wheels go on.
import * as THREE from 'three';
import { Build, C, METAL, SHINE, box, cyl, pipe, hose, lathe, plate, toy } from '../toy.js';
import { billboard, granule, GRANULES, inst, show, pose } from '../life.js';
import { wholeCar, marbled, carBody, WHEELS } from '../car.js';
import { glass, heap } from './jar.js';
import { byId } from '../shared/content.js';
import { clamp, lerp, smooth, damp, seeded, inv } from '../shared/kit.js';

const P = -3, WHEEL = 5.2, FEED = -8.4;                 // where the carrier stops, along x
const PART = 3.62;                                       // height of the parting line
const OUTLINE = [[1.5, 0.64, 0.12], [0.99, 0.64, 0.1], [0.99, 0.23, 0.08], [0.62, 0.23, 0.12], [0.5, 0.45, 0.1], [-0.56, 0.66, 0.1], [-0.6, 0.23, 0.12], [-1.08, 0.23, 0.12], [-1.1, 0.78, 0.06], [-1.54, 0.78, 0.06]];
const RING = [...OUTLINE, ...OUTLINE.slice().reverse().map(([x, z, r]) => [x, -z, r])];

export function press(ctx, X) {
  const { floor, crowd, lamps, steam, scene, car } = ctx, group = new THREE.Group(); group.position.x = X; scene.add(group);
  const b = new Build();

  // Frame: four polished columns over the line, a crown, and the plasticising unit on top.
  for (const s of [-1, 1]) {
    b.box(C.white, P, 0, s * 2.75, 6.9, 1.0, 1.5, { r: 0.12 }).box(C.blue, P, 0.3, s * 3.48, 6.2, 0.42, 0.08, { r: 0.03 });
    for (const x of [-2.75, 2.75]) { b.post(C.steel, P + x, 0.9, s * 2.75, 0.24, 8.4, { seg: 20, ...METAL, rough: 0.2 }); b.post(C.charcoal, P + x, 1.0, s * 2.75, 0.42, 0.34, { seg: 20 }).post(C.charcoal, P + x, 8.2, s * 2.75, 0.42, 0.34, { seg: 20 }); }
    floor.blob(X + P, s * 2.75, 6.9, 1.5, { dark: 0.6 });
  }
  b.box(C.white, P, 8.5, 0, 6.9, 1.25, 7.0, { r: 0.16 }).box(C.blue, P, 8.86, 3.5, 6.3, 0.46, 0.08, { r: 0.03 }).box(C.blue, P - 3.46, 8.86, 0, 0.08, 0.46, 6.3, { r: 0.03 });
  b.post(C.charcoal, P, 9.7, 0, 1.5, 0.4, { seg: 28, b: 0.08 });
  b.post(C.steel, P, 10.1, 0, 0.62, 2.3, { seg: 22, ...METAL });
  for (let i = 0; i < 3; i++) b.add(pipe(0.78, 0.6, 0.42, { seg: 26, b: 0.06 }), C.charcoal, P, 10.45 + i * 0.68, 0);
  b.box(C.white, P + 1.9, 9.72, -1.7, 1.7, 1.5, 1.7, { r: 0.12 }).barX(C.charcoal, P + 1.9, 10.5, 0.5, 0.42, 1.6, { seg: 20 });
  b.add(hose([[P + 1.9, 11.2, -1.4], [P + 1.6, 11.9, -0.8], [P + 0.9, 11.7, -0.3], [P + 0.6, 11.2, 0]], 0.1, { seg: 14 }), C.rubber);
  b.add(hose([[P - 2.9, 9.7, -2.2], [P - 3.7, 9.4, -2.4], [P - 3.8, 6.0, -2.7], [P - 3.7, 1.2, -2.9]], 0.11, { seg: 18 }), C.rubber);
  // Hopper ring and cone seat.
  b.post(C.steel, P, 12.35, 0, 0.5, 0.18, { seg: 22, ...METAL }).add(pipe(1.62, 1.5, 0.16, { seg: 34 }), C.steel, P, 14.55, 0, METAL);
  // Rails for the lower mould.
  for (const x of [-1.5, 1.5]) b.box(C.charcoal, P + x, 2.12, -3.2, 0.3, 0.26, 11, { r: 0.05 }).box(C.steel, P + x, 2.37, -3.2, 0.16, 0.08, 10.8, { r: 0.02, ...METAL });
  for (const x of [-1.5, 1.5]) for (const z of [-8.3]) { b.box(C.charcoal, P + x, 0, z, 0.36, 2.15, 0.36, { r: 0.05 }).box(C.charcoal, P + x, 0, z, 0.8, 0.1, 0.8, { r: 0.03 }); }
  floor.blob(X + P, -6.6, 4.2, 5.0, { soft: 1.4, dark: 0.34 });
  // Light curtain posts and the control desk.
  for (const x of [-4.4, 4.4]) b.box(C.floor, P + x, 0, 4.2, 0.22, 3.0, 0.22, { r: 0.04 }).box(C.ink, P + x, 0.6, 4.2, 0.24, 0.5, 0.24, { r: 0.04 }).box(C.ink, P + x, 1.7, 4.2, 0.24, 0.5, 0.24, { r: 0.04 }).box(C.red, P + x, 3.0, 4.2, 0.26, 0.16, 0.26, { r: 0.04, glow: 0.5 });
  b.at(P + 0.6, 0, 6.1, () => { b.box(C.white, 0, 0, 0, 1.5, 1.15, 0.8, { r: 0.08 }).add(box(1.5, 0.12, 0.9, 0.04), C.charcoal, 0, 1.24, 0, { rx: 0.25 }); [C.green, C.red, C.lamp, C.white].forEach((c, i) => b.add(cyl(0.09, 0.08, { seg: 12 }), c, -0.45 + i * 0.28, 1.32, 0.14, { rx: 0.25, glow: 0.4 })); }, { ry: 0.15 });
  floor.blob(X + P + 0.6, 6.1, 1.5, 0.8);

  // Feeder: post, lance head, drums of granules.
  b.box(C.white, FEED, 0, -3.0, 1.0, 5.4, 0.8, { r: 0.1 }).box(C.blue, FEED, 4.4, -2.58, 0.8, 0.7, 0.08, { r: 0.03 }).box(C.white, FEED, 5.0, -1.5, 0.7, 0.5, 3.6, { r: 0.1 });
  floor.blob(X + FEED, -3.0, 1.0, 0.8);
  const shelf = [FEED - 0.2, -6.4]; b.box(C.white, shelf[0], 1.0, shelf[1], 5.4, 0.16, 2.2, { r: 0.04 }); for (const x of [-2.4, 2.4]) for (const z of [-0.85, 0.85]) b.box(C.charcoal, shelf[0] + x, 0, shelf[1] + z, 0.18, 1.0, 0.18, { r: 0.03 }); floor.blob(X + shelf[0], shelf[1], 5.4, 2.2, { dark: 0.4 });
  group.add(b.mesh());

  // Moving platen with the upper mould half, and the ram behind it.
  b.box(C.charcoal, 0, 0.95, 0, 6.6, 0.75, 6.3, { r: 0.1 }).box(C.floor, 0, 1.18, 3.16, 5.6, 0.26, 0.04, { r: 0.01 });
  for (let i = 0; i < 10; i++) b.box(C.ink, -2.5 + i * 0.56, 1.18, 3.175, 0.26, 0.26, 0.04, { r: 0.01 });
  b.box('#c9ced6', 0, 0, 0, 4.5, 0.95, 3.0, { r: 0.05, ...METAL }).box(C.blue, 0, 0.72, 0, 4.7, 0.2, 3.2, { r: 0.03 });
  for (const x of [-2.75, 2.75]) for (const z of [-2.75, 2.75]) b.post(C.brass, x, 0.72, z, 0.38, 1.2, { seg: 18, ...METAL });
  b.post(C.steel, 0, 1.7, 0, 0.95, 5.2, { seg: 28, ...METAL, rough: 0.18 });
  const platen = b.mesh(); group.add(platen);

  // Lower half with a real cavity, on its slide.
  b.box('#8f959f', 0, -0.62, 0, 4.5, 0.2, 3.0, { r: 0.04, ...METAL });
  b.add(plate([[-2.25, -1.5, 0.08], [2.25, -1.5, 0.08], [2.25, 1.5, 0.08], [-2.25, 1.5, 0.08]], 0.46, { bevel: 0.03, holes: [RING] }), '#ccd1d9', 0, -0.46, 0, { rough: 0.32, metal: 0.7 });
  for (const [x, z] of [[0.9, 0.42], [0.9, -0.42], [-0.85, 0.45], [-0.85, -0.45]]) b.box('#7c828c', x, -0.03, z + Math.sign(z) * 0.25, 0.1, 0.04, 0.5, { r: 0.01 });
  for (const x of [-1.95, 1.95]) for (const z of [-1.2, 1.2]) b.post(C.brass, x, -0.02, z, 0.12, 0.34, { seg: 12, ...METAL });
  b.box(C.charcoal, 0, -0.96, 0, 4.0, 0.36, 3.2, { r: 0.05 });
  const slide = b.mesh(); group.add(slide);

  // Hot spot between the halves, heater bands.
  const heat = new THREE.MeshBasicMaterial({ color: '#ff7a2a', toneMapped: false });
  const bands = new THREE.InstancedMesh(pipe(0.80, 0.7, 0.1, { seg: 26 }), heat, 3); for (let i = 0; i < 3; i++) bands.setMatrixAt(i, pose(P, 10.45 + i * 0.68, 0)); bands.frustumCulled = false; group.add(bands);

  // Glass hopper and what is in it.
  const cone = lathe([[0.34, 0], [0.5, 0.25], [1.55, 1.7], [1.56, 2.15]], 34);
  const shell = new THREE.Mesh(cone, glass(0.26)); shell.position.set(P, 12.5, 0); shell.renderOrder = 6; group.add(shell);
  const load = new THREE.Mesh(coneHeap(), toy()); load.position.set(P, 12.55, 0); group.add(load);

  // Lance and clear hose. The hose is one curve; granules run along it.
  b.post(C.steel, 0, 0, 0, 0.13, 2.6, { seg: 14, ...METAL }).post(C.charcoal, 0, 2.3, 0, 0.3, 0.5, { seg: 18 }).box(C.charcoal, 0, 2.55, -0.55, 0.3, 0.2, 1.0, { r: 0.05 });
  const lance = b.mesh(); group.add(lance);
  const pathOf = (y) => new THREE.CatmullRomCurve3([[FEED, y + 2.7, 0], [FEED, 7.4, 0.2], [FEED + 0.8, 11.5, 0.5], [P - 3.2, 15.6, 0.6], [P - 0.7, 16.2, 0.2], [P, 14.8, 0]].map((q) => new THREE.Vector3(...q)));
  const curve = pathOf(1.9), tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.2, 12), glass(0.3)); tube.renderOrder = 6; group.add(tube);
  const spots = curve.getSpacedPoints(120), rand = seeded(8);
  const run = inst(group, granule().scale(1.25, 1.25, 1.25), 90, new THREE.MeshStandardMaterial({ roughness: 0.4 }), true), tint = new THREE.Color(); for (let i = 0; i < 90; i++) run.setColorAt(i, tint.set(GRANULES[i % GRANULES.length]));

  // Wheel station: a pusher on each side.
  for (const s of [-1, 1]) { b.at(WHEEL, 0, s * 5.0, () => { b.box(C.white, 0, 0, 0, 3.4, 1.0, 1.7, { r: 0.12 }).box(C.blue, 0, 0.3, 0.86, 2.8, 0.34, 0.06, { r: 0.02 }).box(C.charcoal, 0, 1.0, 0, 3.0, 0.85, 0.9, { r: 0.08 }); for (const w of [0.9, -0.85]) b.barZ(C.red, w, 1.5, 0.75 * s, 0.34, 0.8, { seg: 20 }); }); floor.blob(X + WHEEL, s * 5.0, 3.4, 1.7); }
  group.add(b.mesh());
  const pusher = (s) => { for (const x of [0.9, -0.85]) b.barZ(C.steel, x, 1.51, s * 1.9, 0.12, 3.0, { seg: 12, ...METAL }).barZ(C.charcoal, x, 1.51, s * 0.42, 0.24, 0.16, { seg: 18 }); b.box(C.charcoal, 0.02, 1.42, s * 1.2, 1.5, 0.18, 0.18, { r: 0.03 }); const m = b.mesh(); group.add(m); return m; };
  const push = [pusher(1), pusher(-1)];

  // Wooden bench with twenty finished cars, every one from a different shot.
  const bx = 8.4, bz = -7.4;
  b.box('#e0a964', bx, 1.5, bz, 9.6, 0.26, 5.0, { r: 0.05 }); for (let i = 1; i < 6; i++) b.box('#c98f4c', bx, 1.755, bz - 2.5 + i * 0.83, 9.5, 0.012, 0.035, { r: 0.004 });
  for (const x of [-4.4, 4.4]) for (const z of [-2.1, 2.1]) b.box('#b67d3e', bx + x, 0, bz + z, 0.42, 1.55, 0.42, { r: 0.06 }); b.box('#b67d3e', bx, 0.5, bz - 2.1, 8.6, 0.24, 0.2, { r: 0.04 });
  floor.blob(X + bx, bz, 9.6, 5.0, { dark: 0.45, soft: 1.2 });
  billboard(b, group, byId['injection-moulding'].cover, bx + 0.2, bz - 4.6, 8.4, 6.3, { lift: 2.6 }); floor.blob(X + bx, bz - 4.8, 8, 1);
  group.add(b.mesh());
  const geo = wholeCar(), fleet = new THREE.InstancedMesh(geo, marbled({ instanced: true }), 20), hue = new Float32Array(20);
  for (let i = 0; i < 20; i++) { const c = i % 5, r = Math.floor(i / 5); fleet.setMatrixAt(i, pose(bx - 3.7 + c * 1.85 + (rand() - 0.5) * 0.12, 1.76, bz - 1.72 + r * 1.16 + (rand() - 0.5) * 0.1, (rand() - 0.5) * 0.14, 0.52)); hue[i] = i * 1.37 + 0.2; }
  geo.setAttribute('hue', new THREE.InstancedBufferAttribute(hue, 1)); fleet.castShadow = fleet.receiveShadow = true; fleet.frustumCulled = false; group.add(fleet);

  // Drums of granules in front, one colour each.
  ['#1746c4', '#e0217c', '#f5b81e', '#0a9aa6'].forEach((c, i) => {
    const x = 10.6 + (i % 2) * 1.75, z = 4.4 + Math.floor(i / 2) * 1.8; b.add(pipe(0.78, 0.68, 1.35, { seg: 26, b: 0.05 }), C.white, x, 0.68, z).box(c, x, 0.4, z + 0.74, 0.7, 0.5, 0.1, { r: 0.03 }).post(c, x, 1.0, z, 0.69, 0.14, { seg: 22 });
    const r = seeded(i + 3); for (let k = 0; k < 34; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.58; b.add(new THREE.IcosahedronGeometry(0.1, 1).toNonIndexed(), c, x + Math.cos(a) * d, 1.16 + (0.6 - d) * 0.2 * r(), z + Math.sin(a) * d, { rough: 0.4 }); }
    floor.blob(X + x, z, 1.5, 1.5);
  });
  group.add(b.mesh());

  floor.word(['MANUFACTURING'], X - 2.2, 9.6, 2.5, { density: 60 });
  floor.frame(X + P, 0.6, 10.4, 12.4, 0.16, C.white); floor.hazard(X + P, 6.5, 10, 0.5).hazard(X + P, -5.3, 10, 0.5);
  lamps.add(X + P - 3.1, 9.76, 3.1, { size: 1.3 }).add(X + P + 3.1, 9.76, 3.1, { size: 1.3 }).add(X + FEED, 5.5, -3.0, { size: 1.1 });
  crowd.add({ x: X + P + 0.6, z: 7.1, ry: Math.PI / 2, coat: C.blue, hat: C.white }); crowd.add({ x: X + 4.4, z: -5.9 - 0.9, ry: -0.4, coat: C.white, hat: C.red }); crowd.add({ x: X + 12.9, z: -4.2, ry: 2.4, coat: C.charcoal, hat: C.white }); crowd.add({ x: X + FEED + 2.1, z: 3.2, ry: 2.1, coat: C.white, hat: C.white });

  let drop = 0, v = 0, bounce = 0, open = 1, hot = 0, was = 0;
  const jarHome = { x: FEED, y: 1.26, z: 0 };
  return {
    group, half: 19,
    carAt: (p) => p < 0.5 ? lerp(FEED, P, smooth(0.2, 0.33, p)) : lerp(P, WHEEL, smooth(0.7, 0.79, p)),
    pose: (p) => {
      const k = smooth(0.6, 1.4, ctx.aspect()), a = smooth(0.2, 0.42, p), c = smooth(0.68, 0.82, p);
      return { x: lerp(lerp(-3.6, -1.6, a), 5.2, c), y: lerp(lerp(6.6, 3.8, a), 1.6, c), z: lerp(lerp(0, -0.6, a), -1.6, c), w: lerp(lerp(21, 17, a), 17.5, c), h: lerp(lerp(23, 17, a), 16, c), az: lerp(0.5, 0.56, c), pitch: lerp(lerp(0.56, 0.64, a), 0.7, c), sy: 0.54 };
    },
    stage(p) { const s = ctx.state; if (p > 0.27) s.jar = 0; if (p > 0.5) s.body = 1; if (p > 0.6) s.wheels = 1; },
    update(p, t, dt, active) {
      const S = ctx.state, still = ctx.still;
      // Granules
      const suck = smooth(0.02, 0.06, p) * (1 - smooth(0.17, 0.2, p)), gone = smooth(0.04, 0.18, p), away = smooth(0.19, 0.25, p);
      ctx.jar.level(1 - gone); load.scale.setScalar(Math.max(0.05, lerp(0.35, 1, gone) * (1 - 0.45 * smooth(0.4, 0.52, p))));
      lance.position.set(FEED, lerp(2.9, 1.42, suck) + 0.2, 0);
      if (p > 0 && p < 0.3) { ctx.jar.group.position.set(X + jarHome.x, lerp(jarHome.y, 1.42, away) + Math.sin(away * Math.PI) * 1.6, lerp(0, shelf[1], away)); S.jar = 1; }
      let n = 0; if (suck > 0.02) for (let i = 0; i < 90; i++) { const u = (i / 90 + t * 0.55) % 1; if (((i * 37) % 90) / 90 > suck) continue; const k = u * 119, q = spots[k | 0], q2 = spots[(k | 0) + 1], f = k % 1, a = i * 2.4; run.setMatrixAt(n++, pose(lerp(q.x, q2.x, f) + Math.cos(a) * 0.08, lerp(q.y, q2.y, f), lerp(q.z, q2.z, f) + Math.sin(a) * 0.08, 0, 1)); }
      show(run, n);
      // Press: close, hold, open
      const shut = smooth(0.33, 0.43, p) * (1 - smooth(0.52, 0.62, p)), hold = smooth(0.42, 0.44, p) * (1 - smooth(0.51, 0.53, p)), back = smooth(0.54, 0.63, p) * (1 - smooth(0.9, 1, p));
      open = 1 - shut; const shake = hold && !still ? Math.sin(t * 60) * 0.012 : 0, lift = open * 2.6;
      platen.position.set(P + shake, PART + lift, 0); slide.position.set(P + shake, PART, -5.7 * back);
      hot = hold; heat.color.setRGB(1, 0.32 + 0.25 * hold + Math.sin(t * 5) * 0.05 * hold, 0.08 + 0.1 * hold);
      if (active && !still && p > 0.505 && was <= 0.505) for (let i = 0; i < 14; i++) steam.puff(X + P + (rand() - 0.5) * 4.4, PART + 0.1, (rand() > 0.5 ? 1 : -1) * 1.5, { vx: (rand() - 0.5) * 2, vy: 1.2 + rand(), vz: (rand() - 0.5) * 2.4, size: 0.5 + rand() * 0.35 });
      if (active && !still && hold && rand() < dt * 7) steam.puff(X + P + 2.2, 9.9, 2.4, { vy: 1.8, size: 0.34 });
      was = p;
      // Body: hangs in the upper half, then falls
      if (p <= 0.5) { drop = v = 0; }
      else if (p < 1 || drop) {
        const hang = PART - 0.25 - 1.26 + lift;
        if (p < 0.655) { drop = hang; v = 0; } else if (still) drop = 0; else if (drop > 0 || v > 0) { v -= 26 * dt; drop += v * dt; if (drop <= 0) { drop = 0; v = v < -3 ? -v * 0.28 : 0; if (v) steam.puff(X + S.x - X, 1.4, 0.9, { size: 0.2, life: 0.5 }); } }
        car.body.position.y = Math.max(0, drop); car.body.rotation.z = drop > 0 && p > 0.655 ? Math.sin(drop * 1.3) * 0.05 : 0;
        car.skin.userData.uniforms.melt.value = 0.9 * (1 - smooth(0.6, 0.72, p));
      }
      if (p <= 0) drop = v = 0;
      // Wheels
      const on = smooth(0.81, 0.89, p), leave = smooth(0.92, 0.98, p), reach = (g) => 2.6 * (1 - on) + 1.6 * leave;
      const dx = X + WHEEL - S.x; push.forEach((m, i) => { const s = i ? -1 : 1; m.position.set(WHEEL, 0, s * (0.42 + 0.45 * 1 + reach())); });
      if (p > 0.6 && p < 0.995) for (const w of car.wheels) { const h = w.userData.home; w.position.set(h.x + dx * (1 - on), h.y, h.z + h.side * 2.6 * (1 - on)); }
    },
  };
}

function coneHeap() {
  const r = seeded(21), b = new Build(), g = new THREE.IcosahedronGeometry(0.15, 1).toNonIndexed();
  for (let i = 0; i < 230; i++) { const y = Math.pow(r(), 0.45) * 1.95, R = Math.max(0.12, Math.min(1.42, 0.3 + (y - 0.2) * 0.72) - 0.14), a = r() * 6.28, d = r() < 0.7 ? R : Math.sqrt(r()) * R; b.add(g, GRANULES[Math.floor(r() * GRANULES.length)], Math.cos(a) * d, y, Math.sin(a) * d, { rough: 0.35 }); }
  return b.geometry();
}
