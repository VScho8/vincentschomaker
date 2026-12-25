// End of the line: helmet on, lamps on, down the ramp, under the arch. From there the car drives, and a click on the floor sends it somewhere.
import * as THREE from 'three';
import { Build, C, METAL, box, lathe, dome, plate, toy, clock } from '../toy.js';
import { billboard, Path, pose } from '../life.js';
import { gripper } from '../robot.js';
import { HELMET, wholeCar, marbled } from '../car.js';
import { DECK } from '../line.js';
import { contact } from '../shared/content.js';
import { clamp, lerp, smooth, damp, seeded, coarse } from '../shared/kit.js';

const TOP = DECK + 0.24, LIP = -6.0, FOOT = -1.7, WAIT = -7.75, OUT = 2.6;   // height on the carrier; ramp from LIP down to FOOT; where the car waits; where it is let loose
const height = (x) => TOP * (1 - clamp((x - LIP) / (FOOT - LIP)));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function yard(ctx, X) {
  const { floor, crowd, lamps, fleet, steam, scene, car } = ctx, group = new THREE.Group(); group.position.x = X; scene.add(group);
  const b = new Build(), rand = seeded(21), still = ctx.still;

  // Ramp and arch.
  const run = FOOT - LIP, slope = Math.atan(TOP / run), len = Math.hypot(run, TOP);
  b.add(box(len, 0.14, 2.7, 0.04), C.white, (LIP + FOOT) / 2, TOP / 2 - 0.07, 0, { rz: -slope }); for (const z of [-1.28, 1.28]) b.add(box(len, 0.24, 0.14, 0.04), C.blue, (LIP + FOOT) / 2, TOP / 2, z, { rz: -slope });
  for (let i = 0; i < 9; i++) { const k = (i + 0.7) / 9.4; b.add(box(0.09, 0.02, 2.2, 0.005), C.charcoal, lerp(LIP, FOOT, k), TOP * (1 - k) + 0.005, 0, { rz: -slope }); }
  for (const x of [-5.6, -4.4]) for (const z of [-1.1, 1.1]) b.box(C.charcoal, x, 0, z, 0.16, height(x) - 0.12, 0.16, { r: 0.03 });
  floor.blob(X - 4, 0, 4.2, 2.6, { dark: 0.6 }); b.box(C.red, LIP + 0.1, 0.1, 1.6, 0.3, 1.5, 0.3, { r: 0.06 }).box(C.red, LIP + 0.1, 0.1, -1.6, 0.3, 1.5, 0.3, { r: 0.06 });
  const G = 0.6;
  for (const z of [-2.35, 2.35]) { b.box(C.charcoal, G, 0, z, 1.1, 0.14, 1.1, { r: 0.04 }).box(C.white, G, 0.1, z, 0.42, 4.0, 0.42, { r: 0.07 }).box(C.red, G, 0.1, z, 0.48, 0.9, 0.48, { r: 0.08 }); floor.blob(X + G, z, 1.1, 1.1); }
  b.box(C.white, G, 4.0, 0, 0.44, 1.12, 5.3, { r: 0.07 }); for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) b.box(C.ink, G, 4.14 + j * 0.42, -2.31 + i * 0.42, 0.47, 0.42, 0.42, { r: 0.004 });
  floor.check(X + G, 0, 2, 9, 0.45);

  // Transporter with finished cars.
  const T = { x: 5.4, z: -10.2 };
  b.at(T.x, 0, T.z, () => {
    b.box(C.charcoal, -1.0, 0.62, 0, 12.0, 0.2, 2.5, { r: 0.05 }).box(C.white, -1.0, 0.8, 0, 11.8, 0.12, 2.44, { r: 0.03 }).box(C.white, -1.0, 3.0, 0, 11.8, 0.16, 2.44, { r: 0.03 });
    for (const x of [-6.7, -2.9, 0.9, 4.7]) for (const z of [-1.18, 1.18]) b.box(C.blue, x, 0.8, z, 0.18, 2.9, 0.12, { r: 0.03 }); for (const z of [-1.2, 1.2]) b.box(C.blue, -1.0, 3.62, z, 11.7, 0.1, 0.08, { r: 0.02 }).box(C.blue, -1.0, 2.96, z, 11.9, 0.26, 0.08, { r: 0.02 });
    b.box(C.red, 7.1, 0.5, 0, 2.6, 2.7, 2.5, { r: 0.24 }).box(C.ink, 8.36, 1.85, 0, 0.12, 0.95, 2.1, { r: 0.05, rough: 0.2 }).box(C.ink, 7.7, 1.85, 0, 1.0, 0.85, 2.54, { r: 0.04, rough: 0.2 }).box(C.white, 8.3, 0.62, 0, 0.24, 0.42, 2.4, { r: 0.06 }).box(C.charcoal, 5.6, 0.45, 0, 1.6, 0.5, 1.8, { r: 0.08 });
    for (const z of [-0.85, 0.85]) b.box(C.lamp, 8.42, 0.74, z, 0.06, 0.2, 0.4, { r: 0.03, glow: 0.8 });
    for (const x of [-5.6, -4.3, 5.0, 7.3]) for (const z of [-1.05, 1.05]) b.barZ(C.rubber, x, 0.52, z, 0.52, 0.42, { seg: 26, b: 0.07 }).barZ(C.white, x, 0.52, z + Math.sign(z) * 0.2, 0.24, 0.06, { seg: 16, b: 0.01 });
  });
  floor.blob(X + T.x, T.z, 15, 2.6, { dark: 0.6, soft: 1.1 });
  const g = wholeCar(); g.computeBoundingSphere(); g.setAttribute('hue', new THREE.InstancedBufferAttribute(new Float32Array([0.4, 1.3, 2.6, 3.7, 4.2, 5.5]), 1));
  const load = new THREE.InstancedMesh(g, marbled({ instanced: true }), 6); load.castShadow = load.receiveShadow = true; load.frustumCulled = false; for (let i = 0; i < 6; i++) load.setMatrixAt(i, pose(T.x - 4.8 + (i % 3) * 3.8, i < 3 ? 0.92 : 3.16, T.z)); group.add(load);

  // Poster, stand with people, bunting.
  billboard(b, group, contact.photo, 16.2, -4.6, 5.0, 5.0, { lift: 1.7, ry: -0.5 }); floor.blob(X + 16.2, -4.7, 4.8, 1, { turn: 0.5 });
  const S = { x: 15.4, z: 4.4 }, fans = [];
  for (let i = 0; i < 3; i++) { b.box(i % 2 ? C.blue : C.white, S.x + i * 1.0, 0, S.z, 1.0, 0.42 + i * 0.42, 6.2, { r: 0.05 }); for (let k = 0; k < 6; k++) { if (rand() < 0.14) continue; fans.push(crowd.add({ x: X + S.x + i * 1.0 - 0.1, z: S.z - 2.5 + k, y: 0.42 + i * 0.42, ry: Math.PI + (rand() - 0.5) * 0.7, s: 0.94 + rand() * 0.12, coat: [C.blue, C.white, C.red, C.charcoal, C.pink][Math.floor(rand() * 5)], hat: [C.white, C.red, C.white][Math.floor(rand() * 3)] })); } }
  floor.blob(X + S.x + 1, S.z, 3.2, 6.4, { dark: 0.5 });
  const poles = [[-3.6, -7.6], [3.6, -7.6], [10.8, -7.6]]; for (const [x, z] of poles) { b.box(C.charcoal, x, 0, z, 0.6, 0.12, 0.6, { r: 0.03 }).box(C.white, x, 0.1, z, 0.12, 3.5, 0.12, { r: 0.03 }); floor.blob(X + x, z, 0.6, 0.6, { soft: 0.5 }); }

  // Helmet stand and the arm that fits it.
  const stand = { x: -11.4, y: 1.42, z: 3.4 }, claw = gripper(); claw.children.forEach((m) => (m.castShadow = true)); scene.add(claw);
  b.box(C.white, stand.x, 0, stand.z, 0.9, 1.3, 0.9, { r: 0.07 }).box(C.blue, stand.x, 1.28, stand.z, 1.1, 0.12, 1.1, { r: 0.04 }); floor.blob(X + stand.x, stand.z, 1, 1);
  b.add(plate([[-1.4, -1.4, 0.3], [1.4, -1.4, 0.3], [1.4, 1.4, 0.3], [-1.4, 1.4, 0.3]], 0.34, { bevel: 0.06 }), C.white, -8.6, 0, 4.5); floor.blob(X - 8.6, 4.5, 2.8, 2.8);
  const arm = fleet.add({ x: X - 8.6, y: 0.3, z: 4.5, scale: 1.02, tool: claw, reach: 0.68, face: 1.2 });
  const spare = new THREE.Mesh(car.helmet.geometry, car.skin); spare.castShadow = true; spare.position.set(stand.x, stand.y - 0.01, stand.z); group.add(spare);
  group.add(b.mesh());

  // Pennants.
  const tri = new THREE.InstancedMesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.24, 0, 0, 0.24, 0, 0, 0, -0.56, 0], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), 22), tint = new THREE.Color();
  tri.frustumCulled = false; tri.castShadow = true; for (let i = 0; i < 22; i++) tri.setColorAt(i, tint.set([C.white, C.red, C.blue][i % 3])); group.add(tri);

  // Cones: a row in each half of the course and a gate. The car knocks them over; they stand up again.
  const E = { x: 7.6, z: 0.7, a: 5.5, b: 8.6 };
  b.box(C.charcoal, 0, 0, 0, 0.62, 0.08, 0.62, { r: 0.03 }).add(lathe([[0.001, 0.07], [0.23, 0.07], [0.055, 0.86], [0.001, 0.88]], 18), C.red).add(lathe([[0.001, 0.36], [0.172, 0.36], [0.123, 0.58], [0.001, 0.58]], 18), C.white);
  const spots = [[E.x - 3.6, E.z - 0.9], [E.x - 3.6, E.z], [E.x - 3.6, E.z + 0.9], [E.x + 3.6, E.z - 0.9], [E.x + 3.6, E.z], [E.x + 3.6, E.z + 0.9], [E.x - 0.2, E.z - 3.6], [E.x + 1.0, E.z - 3.9], [E.x - 0.2, E.z + 5.0], [E.x + 1.0, E.z + 5.3], [E.x + 6.2, E.z + 5.6], [E.x - 5.8, E.z + 5.2]];
  const cones = new THREE.InstancedMesh(b.geometry(), toy(), spots.length); cones.castShadow = cones.receiveShadow = true; cones.frustumCulled = false; group.add(cones);
  const cone = spots.map(([x, z]) => ({ hx: x, hz: z, x, z, y: 0, vx: 0, vy: 0, vz: 0, tip: 0, spin: 0, away: 0, s: 1 }));

  floor.word(["LET'S CONNECT"], X - 6, 13.6, 3.0, { density: 52 }); floor.frame(X + 6.2, 0.9, 17.0, 14.0, 0.16, C.white);

  // Tyre marks: a ring of short dark strips that fade with age.
  const M = 460, mp = new Float32Array(M * 12), mb = new Float32Array(M * 4).fill(-99), mi = []; for (let i = 0; i < M; i++) mi.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  const mg = new THREE.BufferGeometry(), mA = new THREE.BufferAttribute(mp, 3), mB = new THREE.BufferAttribute(mb, 1); mg.setAttribute('position', mA); mg.setAttribute('born', mB); mg.setIndex(mi);
  const marks = new THREE.Mesh(mg, new THREE.ShaderMaterial({ uniforms: { clock, ink: { value: new THREE.Color(C.ink) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float born; uniform float clock; varying float a; void main() { a = born < -9.0 ? 0.0 : 0.5 * (1.0 - smoothstep(6.0, 16.0, clock - born)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 ink; varying float a; void main() { gl_FragColor = vec4(ink, a);\n#include <colorspace_fragment>\n}' }));
  marks.position.y = 0.018; marks.renderOrder = 3; marks.frustumCulled = false; group.add(marks);
  let mark = 0; const last = [null, null];
  const skid = (i, x, z, a, on) => {
    const l = last[i]; if (!on) { last[i] = null; return; } if (!l) { last[i] = [x, z]; return; }
    if (Math.hypot(x - l[0], z - l[1]) < 0.16) return;
    const dx = x - l[0], dz = z - l[1], d = Math.hypot(dx, dz), nx = -dz / d * 0.14, nz = dx / d * 0.14;
    if (d < 1.2) { mp.set([l[0] + nx, 0, l[1] + nz, l[0] - nx, 0, l[1] - nz, x + nx, 0, z + nz, x - nx, 0, z - nz], mark * 12); mb.fill(clock.value, mark * 4, mark * 4 + 4); mark = (mark + 1) % M; mA.needsUpdate = mB.needsUpdate = true; }
    last[i] = [x, z];
  };

  // Paper scraps for the first time through the arch.
  const bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.12), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), 150), scraps = []; bits.frustumCulled = false; bits.count = 0; bits.castShadow = true;
  for (let i = 0; i < 150; i++) bits.setColorAt(i, tint.set([C.red, C.blue, C.white, C.pink, C.green, C.yarn][i % 6])); group.add(bits);
  const cheer = () => { for (let i = 0; i < 150; i++) { const s = i % 2 ? 1 : -1; scraps.push({ x: G + rand() * 0.4, y: 3.6, z: s * 2.1, vx: 1 + rand() * 5, vy: 3 + rand() * 6, vz: -s * (0.4 + rand() * 4), r: rand() * 6, w: 4 + rand() * 9, age: 0 }); } };

  // The car on its own four wheels.
  const course = new Path(Array.from({ length: 72 }, (_, i) => { const u = i / 72 * Math.PI * 2; return [E.x + E.a * Math.sin(u), E.z + E.b * Math.sin(u) * Math.cos(u)]; }), { round: 0.1 });
  const me = { x: OUT, z: 0, a: 0, vx: 5, vz: 0, steer: 0, roll: 0, s: course.length * 0.52 }; let wish = null, flag = null, idle = 0;
  const drive = (dt, t) => {
    const at = drive.at ||= {};
    if (!wish) { let n = 0; while (n++ < 40 && Math.hypot(course.at(me.s, at).x - me.x, at.z - me.z) < 2.7) me.s += 0.12; } else { at.x = wish[0]; at.z = wish[1]; }
    const dx = at.x - me.x, dz = at.z - me.z, far = Math.hypot(dx, dz), da = wrap(Math.atan2(-dz, dx) - me.a), c = Math.cos(me.a), s = -Math.sin(me.a);
    let vf = me.vx * c + me.vz * s, vl = -me.vx * s + me.vz * c;
    // turn round in a tight arc when the place is behind
    me.steer = damp(me.steer, clamp(da * 1.7, -1, 1), 11, dt);
    const want = wish ? Math.min(10.5, 1.2 + far * 2.1) * (1 - 0.42 * Math.min(1, Math.abs(da))) : 6.4 * (1 - 0.18 * Math.abs(me.steer));
    vf += clamp(want - vf, -22 * dt, 11 * dt); vl *= Math.exp(-dt * (wish ? 4.2 : 6.5)); me.a += me.steer * dt * clamp(vf / 3.2, -1, 1) * (wish ? 3.5 : 2.9);
    me.vx = vf * c - vl * s; me.vz = vf * s + vl * c; me.x = clamp(me.x + me.vx * dt, -0.4, 14.2); me.z = clamp(me.z + me.vz * dt, -7.0, 10.6);
    // the arch posts and the ramp are solid
    for (const [px, pz, r] of [[G, -2.35, 1.15], [G, 2.35, 1.15], [FOOT - 0.4, 0, 1.9]]) { const ox = me.x - px, oz = me.z - pz, d = Math.hypot(ox, oz); if (d < r) { me.x = px + ox / d * r; me.z = pz + oz / d * r; } }
    me.roll = damp(me.roll, clamp(-me.steer * vf * 0.012, -0.09, 0.09), 8, dt); me.vf = vf; me.vl = vl;
    if (wish && (far < 1.1 || (idle += dt) > 5)) { wish = null; idle = 0; }
    const hard = Math.abs(vl) > 0.75 || Math.abs(me.steer * vf) > 5.2; for (const [i, sz] of [[0, -0.62], [1, 0.62]]) skid(i, me.x - 1.0 * c - sz * s, me.z - 1.0 * s + sz * c, me.a, hard);
    if (hard && Math.abs(vl) > 1.6 && rand() < dt * 26) steam.puff(X + me.x - c * 1.2, 0.12, me.z - s * 1.2, { vx: -c, vy: 0.5, vz: -s, size: 0.2 + rand() * 0.16, life: 0.7 });
  };

  const hint = document.querySelector('.drive'); if (hint) { hint.textContent = `${coarse.matches ? 'Tap' : 'Click'} the floor to drive the car.`; hint.hidden = false; }
  let q = 0, go = 0, partied = false, spin = 0; const up = new THREE.Vector3();
  return {
    group, half: 25,
    carAt: (p) => lerp(-14, WAIT, smooth(0, 0.07, p)),
    pose: (p) => {
      const k = still ? smooth(0.1, 0.3, p) : smooth(0.12, 0.36, Math.max(p, q)), tall = 1 - smooth(0.6, 1.4, ctx.aspect());
      return { x: lerp(-6.4, lerp(6.4, 6.4, tall), k), y: lerp(1.4, 0.6, k), z: lerp(0.8, lerp(-0.6, 0.4, tall), k), w: lerp(13.5, lerp(24.5, 18.5, tall), k), h: lerp(12.5, lerp(21.5, 19, tall), k), az: lerp(0.52, 0.44, k), pitch: lerp(0.64, 0.74, k), sy: 0.52 };
    },
    press(x, z) { wish = [clamp(x - X, 0.6, 13.4), clamp(z, -6.4, 10)]; if (still) { me.a = Math.atan2(-(wish[1] - me.z), wish[0] - me.x); [me.x, me.z] = wish; me.vf = 0; wish = null; } else idle = 0; flag = { x: clamp(x - X, 0.6, 13.4), z: clamp(z, -6.4, 10), age: 0 }; go = Math.max(go, 0.9); },
    stage() { const s = ctx.state; if (q > 0.1) s.helmet = 1; if (q > 0.17) s.lamps = 1; },
    update(p, t, dt, active) {
      // Whoever stops here to read still sees the car leave.
      if (!still) { go = active && p > 0 ? Math.min(1, go + dt / 6) : p === 0 ? 0 : go; q = Math.max(p, go * 0.42); } else q = p;

      const k = clamp((q - 0.03) / 0.13), taken = q > 0.1; spare.visible = k < 0.55 && !taken; const sx = ctx.state.x - X;
      const go1 = smooth(0.4, 0.8, k); up.set(lerp(stand.x, sx + HELMET.x, go1), lerp(stand.y, TOP + HELMET.y, go1) + Math.sin(go1 * Math.PI) * 1.2, lerp(stand.z, 0, go1));
      if (!taken) spare.position.copy(up); else if (k < 1) car.helmet.position.set(up.x - sx, up.y - TOP, up.z);
      if (k > 0 && k < 1) { const near = smooth(0.1, 0.32, k) * (1 - smooth(0.84, 0.98, k)); arm.to(X + up.x, up.y + 0.16 + (1 - near) * 1.3, up.z); claw.open(lerp(1, 0.42, smooth(0.3, 0.38, k) * (1 - smooth(0.8, 0.86, k)))); } else { arm.to(X - 6.6, 3.4, 6.6); claw.open(1); }
      still ? arm.jump() : arm.move(dt, 12);

      // Ramp first, then free.
      const r = smooth(0.18, 0.36, q), roll = lerp(sx, OUT, r * r * (2 - r)), free = still ? smooth(0.36, 0.361, q) : smooth(0.345, 0.375, q);
      if (free < 0.01) { if (sx > -9) { me.x = OUT; me.z = 0; me.a = 0; me.vx = 5.5; me.vz = 0; me.steer = 0; me.s = course.length * 0.52; me.roll = 0; } if (q < 0.2) partied = false; } else if (!still) drive(dt, t);
      if (still && free && !flag) { const o = course.at(course.length * (0.52 + q), {}); me.x = o.x; me.z = o.z; me.a = o.ry; }
      if (q > 0.3 && !partied && !still) { partied = true; if (active) cheer(); }
      const hf = height(roll + 1), hb = height(roll - 1), x = lerp(roll, me.x, free), z = me.z * free, a = me.a * free, c = car.group, was = this.px ?? x; this.px = x;
      if (q > 0.17) { c.position.set(X + x, lerp((hf + hb) / 2, 0, free), z); c.rotation.order = 'YXZ'; c.rotation.set(me.roll * free, a, lerp(Math.atan2(hf - hb, 2), 0, free)); spin -= (free > 0.5 ? (me.vf || 0) * dt : x - was) / 0.25; car.wheels.forEach((w, i) => { w.rotation.order = 'YXZ'; w.rotation.set(0, i < 2 ? me.steer * 0.42 * free : 0, spin); }); }

      // Cones
      cone.forEach((o, i) => {
        const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz);
        if (free > 0.9 && !still) {
          if (d < 1.15 && o.s > 0.9 && o.y < 0.5) { const f = Math.hypot(me.vx, me.vz); o.vx = me.vx * 0.9 + dx / d * f * 0.5; o.vz = me.vz * 0.9 + dz / d * f * 0.5; o.vy = 2.2 + f * 0.35; o.spin = 5 + f; o.away = 0; o.dir = Math.atan2(-o.vz, o.vx); }
          o.vy -= 20 * dt; o.y += o.vy * dt; o.x += o.vx * dt; o.z += o.vz * dt; if (o.y < 0) { o.y = 0; o.vy = o.vy < -2 ? -o.vy * 0.35 : 0; o.vx *= 0.7; o.vz *= 0.7; o.spin *= 0.5; }
          const down = o.away > 0 || o.spin > 0.4; o.tip = damp(o.tip, down && o.spin <= 0.4 ? 1.35 : o.tip + o.spin * dt, 14, dt); if (o.spin > 0.4) o.away = 0.01;
          if (o.away > 0 && (o.away += dt) > 5) { o.s = damp(o.s, 0, 12, dt); if (o.s < 0.03 && Math.hypot(o.hx - me.x, o.hz - me.z) > 2.4) { o.x = o.hx; o.z = o.hz; o.tip = 0; o.away = 0; o.spin = 0; o.vx = o.vz = 0; } } else o.s = damp(o.s, 1, 9, dt);
        }
        const tip = o.tip > 1.5 ? 1.35 : o.tip; cones.setMatrixAt(i, pose(o.x, o.y + Math.sin(tip) * 0.2, o.z, o.dir || 0, Math.max(0.001, o.s), 0, -tip));
      }); cones.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < 22; i++) { const s = Math.floor(i / 11), f = (i % 11 + 0.5) / 11, [ax, az] = poles[s], [bx] = poles[s + 1]; tri.setMatrixAt(i, pose(lerp(ax, bx, f), 3.55 - 0.75 * 4 * f * (1 - f), az, 0, 1, (still ? 0.15 : 0.3 * Math.sin(t * 5 - i * 0.9) + 0.2), 0.75 * 4 * (2 * f - 1) / (bx - ax) * 0.6)); } tri.instanceMatrix.needsUpdate = true;
      if (!still) fans.forEach((o, i) => { const near = 1 - smooth(3, 9, Math.hypot(o.x - X - me.x, o.z - me.z)); o.y = o.base ??= o.y; o.y += Math.abs(Math.sin(t * 7 + i * 1.9)) * 0.34 * near * free; });

      let n = 0; for (let i = scraps.length - 1; i >= 0; i--) { const o = scraps[i]; if ((o.age += dt) > 6) { scraps.splice(i, 1); continue; } o.vy -= 9 * dt; const drag = Math.exp(-dt * 1.7); o.vx *= drag; o.vz *= drag; if (o.vy < -1.6) o.vy = -1.6; if (o.y > 0.03) { o.x += (o.vx + Math.sin(o.age * 4 + o.r) * 0.5) * dt; o.y = Math.max(0.025, o.y + o.vy * dt); o.z += o.vz * dt; o.r += o.w * dt; } }
      for (const o of scraps) bits.setMatrixAt(n++, pose(o.x, o.y, o.z, o.r, 1 - smooth(4.6, 6, o.age) * 0.99, o.y > 0.03 ? o.r * 1.3 : -Math.PI / 2)); bits.count = n; bits.visible = n > 0; bits.instanceMatrix.needsUpdate = true;
    },
  };
}
