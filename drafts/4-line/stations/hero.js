// Start of the line. The name is painted on the floor, and one big arm plays with whatever lies around.
import * as THREE from 'three';
import { Build, C, METAL, SHINE, box, cyl, pipe, hose, plate, toy } from '../toy.js';
import { PaintedName } from '../floor.js';
import { Path, pose } from '../life.js';
import { gripper } from '../robot.js';
import { carWheel, marbled } from '../car.js';
import { clamp, lerp, smooth, damp, seeded } from '../shared/kit.js';

export function hero(ctx) {
  const { scene, floor, fleet, crowd, traffic, lamps, steam } = ctx;
  const group = new THREE.Group(); scene.add(group);

  // How long the name is depends on the window: a tall window gets a smaller name and so bigger machines.
  const size = (aspect) => { const L = lerp(17, 36, smooth(0.42, 1.5, aspect)); return { L, back: L / 3.86, front: L / 5.62 }; };
  let name, S = size(ctx.aspect()), booms;
  const letter = () => {
    name?.dispose();
    const { L, back, front } = S;
    name = new PaintedName(floor, [{ text: 'VINCENT', x: -L / 2 + (L < 30 ? 1.6 : 0), z: -2.7, h: back }, { text: 'SCHOMAKER', x: -L / 2, z: 2.75 + front, h: front }], L < 26 ? 80 : 56);
  };
  letter();

  // Two paint booms, one per row, each with a roller as long as the letters are tall.
  const boom = (h) => {
    const g = new THREE.Group(), b = new Build();
    b.box(C.white, 0.55, 0.5, 0, 0.3, 0.2, h + 0.5, { r: 0.05 });
    b.box(C.blue, 1.5, 0.24, 0, 2.0, 0.55, 1.3, { r: 0.12 }).box(C.white, 2.1, 0.78, 0, 0.7, 0.62, 1.1, { r: 0.12 }).box(C.ink, 2.42, 1.0, 0, 0.1, 0.3, 0.86, { r: 0.03, rough: 0.2 });
    b.post(C.ink, 1.05, 0.78, 0, 0.42, 0.62, { seg: 20, rough: 0.3 }).post(C.steel, 1.05, 1.38, 0, 0.2, 0.08, { seg: 16, ...METAL });
    for (const x of [0.85, 2.15]) for (const z of [-0.62, 0.62]) b.barZ(C.rubber, x, 0.24, z, 0.24, 0.2, { seg: 16 });
    for (const s of [-1, 1]) { b.barZ(C.rubber, 0.62, 0.14, s * (h / 2 + 0.1), 0.14, 0.14, { seg: 12 }); b.box(C.charcoal, 0.28, 0.24, s * (h / 2 + 0.2), 0.6, 0.12, 0.1, { r: 0.03 }); }
    b.add(hose([[1.05, 1.42, 0], [0.8, 1.9, 0], [0.55, 1.5, 0], [0.5, 0.7, 0]], 0.06, { seg: 14 }), C.rubber);
    g.add(b.mesh());
    b.barZ('#0e0f11', 0, 0, 0, 0.27, h + 0.3, { seg: 20, rough: 0.18 });
    for (let i = 0; i < 3; i++) b.add(box(0.05, 0.02, h + 0.26, 0.005), '#33353b', Math.cos(i * 2.09) * 0.27, Math.sin(i * 2.09) * 0.27, 0, { rz: i * 2.09 - Math.PI / 2 });
    const roller = b.mesh(); roller.position.y = 0.28; g.add(roller); g.userData.roller = roller;
    group.add(g);
    return g;
  };
  const fit = () => {
    booms?.forEach((g) => g.removeFromParent());
    booms = name.rows.map((r) => { const g = boom(r.h); g.position.z = r.z - r.h / 2; return g; });
  };
  fit();

  // Head of the line: silo with granules, stacked pallets, a control desk.
  const b = new Build();
  const start = ctx.line.from;
  b.box(C.blue, start - 0.5, 0, 0, 0.7, 1.5, 3.4, { r: 0.12 }).box(C.white, start - 0.5, 1.5, 0, 0.8, 0.14, 3.5, { r: 0.05 });
  for (let i = 0; i < 5; i++) b.box(i % 2 ? C.white : C.charcoal, start - 3.4 + (i % 2) * 0.08, i * 0.27, 0.1 * (i % 3), 3.0, 0.24, 2.3, { r: 0.05, ry: (i % 3) * 0.04 });
  floor.blob(start - 3.4, 0, 3.0, 2.3, { dark: 0.5 }); floor.blob(start - 0.5, 0, 0.7, 3.4);
  group.add(b.mesh());

  // The big arm, on a plinth inside its painted cell.
  const claw = gripper(); claw.children.forEach((m) => (m.castShadow = true)); scene.add(claw);
  const K = 1.7, home = ctx.aspect() > 1.15 ? { x: 10.6, z: 16.6 } : { x: 4.6, z: 13.2 };
  const arm = fleet.add({ x: home.x, y: 0.42, z: home.z, scale: K, tool: claw, reach: 0.68, face: 0.3 });
  b.add(plate([[-2.5, -2.5, 0.5], [2.5, -2.5, 0.5], [2.5, 2.5, 0.5], [-2.5, 2.5, 0.5]], 0.46, { bevel: 0.08 }), C.white, home.x, 0, home.z);
  b.box(C.charcoal, home.x + 3.6, 0, home.z + 1.6, 1.0, 2.3, 1.5, { r: 0.1 }).box(C.white, home.x + 3.08, 0.5, home.z + 1.6, 0.06, 1.5, 1.2, { r: 0.02 });
  for (let i = 0; i < 3; i++) b.box([C.green, C.lamp, C.red][i], home.x + 3.04, 1.62, home.z + 1.2 + i * 0.36, 0.04, 0.14, 0.14, { r: 0.02, glow: 0.7 });
  b.add(hose([[home.x + 3.2, 0.2, home.z + 1.6], [home.x + 2.6, 0.08, home.z + 1.9], [home.x + 2.2, 0.12, home.z + 1.4], [home.x + 1.6, 0.5, home.z + 0.9]], 0.1, { seg: 18 }), C.rubber);
  floor.blob(home.x, home.z, 5, 5, { dark: 0.55, soft: 1.2 }).blob(home.x + 3.6, home.z + 1.6, 1, 1.5);
  floor.frame(home.x, home.z, 7.4, 7.4, 0.16, C.white);
  floor.hazard(home.x, home.z - 3.35, 7.2, 0.5).hazard(home.x, home.z + 3.35, 7.2, 0.5).hazard(home.x - 3.35, home.z, 0.5, 6.2).hazard(home.x + 3.35, home.z, 0.5, 6.2);
  lamps.add(home.x + 3.6, 2.3, home.z + 1.6, { size: 1.2 });
  group.add(b.mesh());

  // Loose parts the arm can lift: car wheels and boxes. They fall, and they stack.
  const rand = seeded(11), parts = [];
  const wheelGeo = carWheel(0.62).scale(2.5, 2.5, 1.8).rotateX(Math.PI / 2); wheelGeo.computeBoundingSphere();
  wheelGeo.setAttribute('hue', new THREE.InstancedBufferAttribute(new Float32Array([1, 3, 4, 0, 6, 2]), 1));
  const wheels = new THREE.InstancedMesh(wheelGeo, marbled({ instanced: true }), 6); wheels.castShadow = wheels.receiveShadow = true; wheels.frustumCulled = false; group.add(wheels);
  b.box(C.card, 0, -0.5, 0, 1.15, 1.0, 1.0, { r: 0.06 }).box('#e8d9b8', 0, -0.495, 0, 0.18, 1.0, 1.01, { r: 0.02 }).box(C.white, 0.33, 0.5, 0.2, 0.3, 0.012, 0.36, { r: 0.004 });
  const crates = new THREE.InstancedMesh(b.geometry(), toy(), 4); crates.castShadow = crates.receiveShadow = true; crates.frustumCulled = false; group.add(crates);
  const lay = [[-6.2, -3.4], [-5.0, -5.4], [-7.6, -5.2], [-4.4, 0.6], [-6.6, 1.0], [-3.2, -7.4], [-8.6, -2.2], [-9.4, 0.4], [-4.8, 3.0], [-6.9, 3.4]];
  for (let i = 0; i < 10; i++) { const wheel = i < 6, [dx, dz] = lay[i], half = wheel ? 0.56 : 0.5; parts.push({ mesh: wheel ? wheels : crates, i: wheel ? i : i - 6, half, r: 0.62, x: home.x + dx, z: home.z + dz, y: half, vy: 0, ry: rand() * 3, squash: 0 }); }

  let held = null, job = null, idle = 0, seen = false, grip = 1, painted = ctx.still ? 1 : 0, wait = 2.2;
  const aim = new THREE.Vector3(), down = -Math.PI / 2;
  const near = (x, z, not) => parts.filter((o) => o !== not && Math.hypot(o.x - x, o.z - z) < o.r + 0.35).sort((p, q) => q.y - p.y)[0];
  const top = (x, z, not) => { let y = Math.abs(z) < 1.7 && x > start ? 1.05 : 0; for (const o of parts) if (o !== not && Math.hypot(o.x - x, o.z - z) < o.r + 0.42) y = Math.max(y, o.y + o.half); return y; };
  // Points outside the arm's reach are pulled back onto the edge of it.
  const reachable = (x, z) => { const dx = x - arm.x, dz = z - arm.z, d = Math.hypot(dx, dz) || 1, k = clamp(d, 3.4, 5.0 * K) / d; return [arm.x + dx * k, arm.z + dz * k]; };

  const press = (x, z) => {
    if (job) return;
    [x, z] = reachable(x, z);
    if (held) job = { kind: 'drop', x, z, t: 0 };
    else { const o = near(x, z); job = o ? { kind: 'pick', part: o, x: o.x, z: o.z, t: 0 } : { kind: 'tap', x, z, t: 0 }; }
  };

  // Lanes behind and in front of the name.
  const L = S.L, back = -2.7 - S.back, front = 2.75 + S.front;
  const rear = new Path([[-L / 2 - 6, back - 2.2], [L / 2 + 7, back - 2.2], [L / 2 + 7, back - 6], [-L / 2 - 6, back - 6]], { round: 1.7 });
  const fore = new Path([[-L / 2 - 8, front + 1.7], [home.x - 9.6, front + 1.7], [home.x - 9.6, front + 13], [-L / 2 - 8, front + 13]], { round: 1.8 });
  for (let i = 0; i < 4; i++) traffic.add({ path: rear, from: i * rear.length / 4, speed: 2.1, tint: [C.card, C.white, C.blue, C.card][i] });
  for (let i = 0; i < 3; i++) traffic.add({ path: fore, from: i * fore.length / 3, speed: 1.9, tint: [C.white, C.card, C.red][i] });
  floor.dashes(-L / 2 - 14, back - 4.1, L / 2 + 7, back - 4.1).line(-L / 2 - 14, back - 0.9, L / 2 + 6, back - 0.9);
  for (let i = 0; i < 3; i++) floor.arrow(-L / 4 + i * L / 3, back - 2.4, 1.1, 0).arrow(-L / 4 + i * L / 3, back - 5.8, 1.1, Math.PI);
  floor.line(-L / 2 - 14, front + 0.7, home.x - 5.2, front + 0.7);

  // People on their rounds.
  crowd.add({ x: -L / 2 - 2.6, z: 3.4, ry: 0.6, coat: C.blue, hat: C.white });
  crowd.add({ x: -L / 2 - 1.2, z: 4.6, ry: 2.4, coat: C.white, hat: C.red });
  crowd.add({ x: L / 2 + 1.6, z: -3.0, ry: -2.0, coat: C.white, hat: C.white });
  crowd.add({ x: home.x + 4.7, z: home.z - 0.6, ry: 2.6, coat: C.blue, hat: C.white });
  const round = new Path([[-L / 2 + 2, -2.25], [L / 2, -2.25], [L / 2, -2.05], [-L / 2 + 2, -2.05]], { round: 0.1 });
  crowd.add({ path: round, speed: 0.9, coat: C.blue, hat: C.red }); crowd.add({ path: round, speed: 0.9, from: L * 0.8, coat: C.charcoal, hat: C.white });
  crowd.add({ path: fore, speed: 1.0, from: 9, coat: C.white, hat: C.white });

  return {
    group, wholeWindow: () => true, half: L / 2 + 12,
    carAt: (p) => lerp(-L / 2 + 1.5, L / 2 - 2, p),
    pose() {
      const a = ctx.aspect(), k = smooth(0.6, 1.4, a);
      return { x: lerp(0.4, 0.3, k), y: 0, z: lerp(3.4, 0.4, k), w: S.L * lerp(1.12, 1.23, k), h: S.L * lerp(1.0, 0.66, k), az: lerp(0.24, 0.46, k), pitch: lerp(0.95, 0.70, k) };
    },
    relayout() { const n = size(ctx.aspect()); if (Math.abs(n.L - S.L) / S.L > 0.08) { S = n; letter(); fit(); } },
    press(x, z) { seen = true; idle = 0; press(x, z); },
    update(p, t, dt) {
      // Painting the name.
      if (painted < 1) painted = Math.min(1, painted + dt / 3.0);
      for (let i = 0; i < 2; i++) {
        const u = clamp(painted * 1.25 - i * 0.25), e = u * u * (3 - 2 * u), g = booms[i], was = g.position.x;
        g.position.x = name.paint(i, e) ; g.userData.roller.rotation.z -= (g.position.x - was) / 0.27;
      }
      if (ctx.still) { arm.to(home.x - 6, 3.2, home.z - 4).jump(); claw.open(1); } else {
        // Follow the pointer; left alone, keep busy.
        const at = ctx.pointer; idle = at.moved ? 0 : idle + dt; if (at.moved) seen = true;
        if (!job && (!seen || idle > 6) && (wait -= dt) < 0) {
          const o = parts[Math.floor(rand() * parts.length)], a = 2.2 + rand() * 2.4, d = 5.4 + rand() * 3;
          held ? (job = { kind: 'drop', x: arm.x + Math.cos(a) * d, z: arm.z - Math.sin(a) * d, t: 0 }) : near(o.x, o.z) === o && (job = { kind: 'pick', part: o, x: o.x, z: o.z, t: 0 });
          wait = 0.5;
        }
        if (job) {
          job.t += dt;
          const o = held || job.part, base = job.kind === 'pick' ? o.y : top(job.x, job.z, held) + (held ? held.half : 0.3), over = base + 2.2;
          const lined = Math.hypot(arm.tip.x - job.x, arm.tip.z - job.z) < 0.22;
          if (!job.down && lined) job.down = true;
          arm.to(job.x, job.done ? over : job.down ? base : over, job.z);
          if (job.down && !job.done && arm.tip.y < base + 0.12) {
            job.done = true; job.t = 0;
            if (job.kind === 'pick') held = o; else if (held) { held.vy = 0; held.loose = true; held = null; } else steam.puff(job.x, 0.2, job.z, { size: 0.3, vy: 0.6, life: 0.7 });
          }
          grip = damp(grip, job.kind === 'pick' ? (job.done ? 0.62 : 1) : job.done ? 1 : held ? 0.62 : 0.2, 12, dt);
          if ((job.done && arm.tip.y > base + 1.3) || job.t > 4) job = null;
        } else {
          aim.set(at.x, 0, at.z);
          const [x, z] = seen ? reachable(aim.x, aim.z) : [home.x - 7, home.z - 3.5];
          arm.to(x, top(x, z, held) + (held ? 1.6 : 1.1) + Math.sin(t * 1.6) * 0.12, z);
          grip = damp(grip, held ? 0.62 : 0.8 + 0.2 * Math.sin(t * 2.4), 8, dt);
        }
        arm.move(dt, job ? 6 : 5); arm.spin = Math.sin(t * 0.5) * 0.4; claw.open(grip);
      }
      for (const o of parts) {
        if (o === held) { o.x = arm.tip.x; o.y = arm.tip.y; o.z = arm.tip.z; }
        else { const g = top(o.x, o.z, o), under = parts.every((q) => q === o || q.y < o.y) ? g : Math.min(g, o.y - o.half); const rest = Math.max(0, under) + o.half; if (o.y > rest + 0.002) { o.vy -= 22 * dt; o.y += o.vy * dt; if (o.y <= rest) { o.y = rest; o.squash = Math.min(0.22, -o.vy * 0.025); o.vy = Math.abs(o.vy) > 3 ? -o.vy * 0.25 : 0; } } else o.vy = 0; }
        o.squash = damp(o.squash, 0, 10, dt);
        o.mesh.setMatrixAt(o.i, pose(o.x, o.y - o.half * o.squash, o.z, o.ry, [1 + o.squash * 0.5, 1 - o.squash, 1 + o.squash * 0.5]));
      }
      wheels.instanceMatrix.needsUpdate = crates.instanceMatrix.needsUpdate = true;
    },
  };
}
