// The scrubbing tool: one arm, one tool, three cylinders of different bore. The sprung pads find each size by themselves.
// The cylinders are cut open like museum engines, so you can watch it work. Then the car gets its engine.
import * as THREE from 'three';
import { Build, C, METAL, box, cyl, plate, hose, toy } from '../toy.js';
import { billboard } from '../life.js';
import { gripper } from '../robot.js';
import { engine, COVER } from '../car.js';
import { DECK } from '../line.js';
import { byId } from '../shared/content.js';
import { clamp, lerp, smooth, damp, seeded } from '../shared/kit.js';

const BED = -5.6, TOP = 1.34, TALL = 2.9;                          // where the cylinders stand
const BARRELS = [{ x: -4.1, r: 0.8 }, { x: 0, r: 1.02 }, { x: 4.35, r: 1.26 }];
const FACE = 2.07, OPEN = 0.98;                                    // the opening looks at the camera
const RIDE = 2.3;                                                  // where the car waits for its engine

// A ring with a slice taken out, lying flat.
const slice = (r, R, h, bevel = 0.02) => {
  const a = FACE + OPEN, b = FACE - OPEN + Math.PI * 2, n = 30, out = [];
  for (let i = 0; i <= n; i++) { const t = lerp(a, b, i / n); out.push([Math.cos(t) * R, Math.sin(t) * R, 0]); }
  for (let i = n; i >= 0; i--) { const t = lerp(a, b, i / n); out.push([Math.cos(t) * r, Math.sin(t) * r, 0]); }
  return plate(out, h, { round: 0, bevel, steps: 1 });
};

// Bore wall: dull until the pads have been over it, then bright with a fine cross pattern.
function bore(r) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.42, metalness: 0.55, color: '#ffffff' });
  m.userData.clean = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.clean = m.userData.clean;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWall; uniform float clean;')
      .replace('#include <color_fragment>', `
        vec2 q = vWall * vec2(26.0, 15.0); float wave = 0.02 * sin(vWall.x * 60.0);
        float a = abs(fract(q.x + q.y) - 0.5), b = abs(fract(q.x - q.y) - 0.5), hatch = smoothstep(0.10, 0.02, a) + smoothstep(0.10, 0.02, b);
        float done = smoothstep(0.03, 0.0, 1.0 - vWall.y + wave - clean);
        diffuseColor.rgb = mix(vec3(0.30, 0.25, 0.21) * (0.8 + 0.25 * sin(vWall.x * 31.0 + vWall.y * 7.0)), vec3(0.86, 0.88, 0.92) - 0.34 * hatch, done);`);
  };
  const g = new THREE.CylinderGeometry(r, r, TALL - 0.05, 60, 1, true, Math.PI / 2 - (FACE - OPEN + Math.PI * 2), Math.PI * 2 - OPEN * 2);
  return new THREE.Mesh(g, m);
}

// Shaft, flexible coupling, spring, brass hub and three pads. Everything lies along +x, the flange is at 0.
function scrubber() {
  const g = new THREE.Group(), b = new Build();
  b.barX(C.charcoal, 0.14, 0, 0, 0.19, 0.28, { seg: 18 }).barX(C.steel, 0.36, 0, 0, 0.12, 0.2, { seg: 14, ...METAL });
  b.barX(C.steel, 1.1, 0, 0, 0.065, 1.6, { seg: 12, ...METAL });
  b.barX(C.steel, 0.62, 0, 0, 0.17, 0.12, { seg: 18, ...METAL }).barX(C.red, 0.73, 0, 0, 0.185, 0.1, { seg: 18 }).barX(C.steel, 0.84, 0, 0, 0.17, 0.12, { seg: 18, ...METAL });
  const turns = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 12; turns.push([0.94 + i / 60 * 0.6, Math.cos(a) * 0.135, Math.sin(a) * 0.135]); }
  b.add(hose(turns, 0.026, { seg: 130, rad: 5 }), C.blue, 0, 0, 0, { rough: 0.35 });
  b.barX(C.steel, 0.93, 0, 0, 0.17, 0.04, { seg: 18, ...METAL });
  b.barX(C.brass, 1.76, 0, 0, 0.2, 0.42, { seg: 22, b: 0.03, ...METAL }).barX(C.charcoal, 1.99, 0, 0, 0.1, 0.06, { seg: 14 });
  g.add(b.mesh());
  const pads = [0, 1, 2].map((i) => {
    const a = i * Math.PI * 2 / 3, p = new THREE.Group(); p.rotation.x = a;
    for (const x of [-0.13, 0.13]) b.add(cyl(0.035, 0.5, { seg: 8 }), C.steel, 1.76 + x, -0.26, 0, METAL);
    b.add(box(0.62, 0.06, 0.34, 0.02), C.brass, 1.76, -0.03, 0, METAL).add(box(0.66, 0.1, 0.36, 0.03), '#7d2230', 1.76, 0.045, 0, { rough: 0.95 });
    const m = b.mesh(); p.add(m); g.add(p); return m;
  });
  g.size = (r) => { for (const m of pads) m.position.y = r - 0.1; };
  g.size(0.8);
  return g;
}

export function scrub(ctx, X) {
  const { floor, crowd, lamps, steam, fleet, scene, car } = ctx, group = new THREE.Group(); group.position.x = X; scene.add(group);
  const b = new Build(), rand = seeded(31);

  // Machine bed with a steel top and a gutter.
  b.box(C.white, 0, 0, BED, 14.6, 1.1, 5.0, { r: 0.14 }).box(C.blue, 0, 0.34, BED + 2.5, 13.8, 0.42, 0.08, { r: 0.03 }).box(C.blue, -7.3, 0.34, BED, 0.08, 0.42, 4.4, { r: 0.03 });
  b.box(C.charcoal, 0, 1.06, BED, 14.2, 0.12, 4.6, { r: 0.04 }).box(C.steel, 0, 1.14, BED, 13.8, 0.12, 4.2, { r: 0.04, ...METAL });
  floor.blob(X, BED, 14.6, 5.0, { dark: 0.6, soft: 1.1 });
  const walls = BARRELS.map(({ x, r }) => {
    b.at(x, TOP - 0.1, BED, () => {
      b.post(C.charcoal, 0, 0, 0, r + 0.95, 0.12, { seg: 36, b: 0.03 });
      b.add(slice(r + 0.01, r + 0.24, TALL), '#c3c8d0', 0, 0.1, 0, { rough: 0.4, metal: 0.55 });
      for (let i = 0; i < 9; i++) b.add(slice(r + 0.2, r + 0.72, 0.09, 0.012), '#aeb4bd', 0, 0.5 + i * 0.25, 0, { rough: 0.45, metal: 0.55 });
      // the cut, painted red
      for (const s of [-1, 1]) {
        const a = FACE + s * OPEN, red = (d, w, h, y) => b.add(box(w, h, 0.02, 0.006), C.red, Math.cos(a) * d - Math.sin(a) * s * -0.012, y, Math.sin(a) * d + Math.cos(a) * s * -0.012, { ry: -a, rough: 0.5 });
        red(r + 0.125, 0.225, TALL - 0.03, 0.1 + TALL / 2); for (let i = 0; i < 9; i++) red(r + 0.47, 0.5, 0.082, 0.545 + i * 0.25);
      }
      for (const a of [0.35, 3.6, 4.9]) b.post(C.brass, Math.cos(a) * (r + 0.84), 0.1, Math.sin(a) * (r + 0.84), 0.09, 0.26, { seg: 10, ...METAL });
    });
    const w = bore(r); w.position.set(x, TOP + TALL / 2 - 0.03, BED); group.add(w); return w;
  });

  // The arm behind the bed, its plinth and cabinet.
  const tool = scrubber(); scene.add(tool);
  const K = 1.55, home = { x: X + 0.2, z: BED - 5.6 };
  b.add(plate([[-2.2, -2.2, 0.5], [2.2, -2.2, 0.5], [2.2, 2.2, 0.5], [-2.2, 2.2, 0.5]], 0.5, { bevel: 0.08 }), C.white, 0.2, 0, BED - 5.6); floor.blob(home.x, home.z, 4.4, 4.4, { dark: 0.5, soft: 1.1 });
  const arm = fleet.add({ x: home.x, y: 0.46, z: home.z, scale: K, tool, reach: 2.06 });
  b.box(C.charcoal, -5.6, 0, BED - 4.6, 1.5, 2.6, 1.1, { r: 0.1 }).box(C.white, -5.6, 0.6, BED - 4.02, 1.2, 1.6, 0.06, { r: 0.02 }); [C.green, C.lamp, C.red].forEach((c, i) => b.box(c, -5.95 + i * 0.35, 1.85, BED - 3.98, 0.14, 0.14, 0.05, { r: 0.02, glow: 0.7 })); floor.blob(X - 5.6, BED - 4.6, 1.5, 1.1);

  // Small arm at the line, and a stand with the engine and its cover.
  const claw = gripper(); claw.children.forEach((m) => (m.castShadow = true)); scene.add(claw);
  const helper = fleet.add({ x: X + 6.6, y: 0.3, z: 4.4, scale: 1.02, tool: claw, reach: 0.68, face: 0.4 });
  b.add(plate([[-1.4, -1.4, 0.3], [1.4, -1.4, 0.3], [1.4, 1.4, 0.3], [-1.4, 1.4, 0.3]], 0.34, { bevel: 0.06 }), C.white, 6.6, 0, 4.4); floor.blob(X + 6.6, 4.4, 2.8, 2.8);
  const shelf = { x: 9.4, y: 1.5, z: 1.95 }; b.box(C.white, shelf.x, 0, shelf.z, 1.1, 1.4, 1.1, { r: 0.08 }).box(C.blue, shelf.x, 1.38, shelf.z, 1.9, 0.12, 1.5, { r: 0.04 }); floor.blob(X + shelf.x, shelf.z, 1.5, 1.3);
  const parts = [{ mesh: engine(), dx: -0.42, y: 0, lift: 0.17 }, { mesh: new THREE.Mesh(car.cover.geometry, car.skin), dx: 0.42, y: 0, lift: 0.1 }];
  parts.forEach(({ mesh, dx }) => { mesh.castShadow = true; mesh.position.set(shelf.x + dx, shelf.y, shelf.z); group.add(mesh); });

  billboard(b, group, byId['scrubbing-tool'].cover, 9.6, BED - 5.0, 8.0, 6.0, { lift: 2.4 }); floor.blob(X + 9.6, BED - 5.2, 7.6, 1);
  group.add(b.mesh());

  floor.word(['ENGINE MANUFACTURING'], X - 8, 9.4, 2.3, { density: 60 });
  floor.frame(X, BED, 16.4, 6.8, 0.16, C.white); floor.hazard(X, 5.9, 15, 0.5); floor.line(X - 8, 6.4, X + 10.6, 6.4);
  lamps.add(X - 5.6, 2.62, BED - 4.6, { size: 1.2 });
  crowd.add({ x: X - 5.4, z: 3.4, ry: 1.9, coat: C.blue, hat: C.white }); crowd.add({ x: X - 4.2, z: 4.1, ry: 2.3, coat: C.white, hat: C.red }); crowd.add({ x: X + 11.6, z: -3.4, ry: 2.8, coat: C.charcoal, hat: C.white });

  // Where the tool is at progress p: which bore, how deep, how wide the pads stand.
  const START = 0.05, STEP = 0.19, up = TOP + TALL + 0.75;
  const plan = (p, t) => {
    const u = clamp((p - START) / STEP, 0, 2.999), i = u | 0, k = u - i, last = p > START + STEP * 3, o = BARRELS[i], q = BARRELS[Math.min(2, i + 1)];
    const inside = last ? 0 : smooth(0.12, 0.3, k) * (1 - smooth(0.76, 0.9, k)), over = last ? 1 : smooth(0.9, 1, k), work = last ? 0 : smooth(0.26, 0.32, k) * (1 - smooth(0.74, 0.78, k));
    const deep = lerp(up, TOP + 0.35 + work * (0.62 + 0.55 * Math.cos((k - 0.3) * 40)), inside);
    return { i, k, x: lerp(o.x, q.x, over), y: deep, work, size: lerp(0.98, lerp(o.r, q.r, over), Math.max(inside, 0)) / K };
  };
  let spin = 0, soap = 0;
  return {
    group, half: 18,
    carAt: (p) => lerp(-9.5, RIDE, smooth(0.08, 0.5, p)),
    pose: (p) => {
      const a = smooth(0, 0.1, p), c = smooth(0.62, 0.74, p), follow = lerp(-1.2, 1.4, smooth(0.1, 0.6, p));
      return { x: lerp(follow, 4.0, c), y: lerp(2.7, 1.5, c), z: lerp(BED + 0.6, 0.5, c), w: lerp(lerp(19, 15.6, a), 9.6, c), h: lerp(lerp(17, 14, a), 8.8, c), az: lerp(0.46, 0.56, c), pitch: lerp(0.58, 0.72, c), sy: 0.55 };
    },
    stage(p) { const s = ctx.state; if (p > 0.7) s.engine = 1; if (p > 0.86) s.cover = 1; },
    update(p, t, dt, active) {
      const q = plan(p, t), still = ctx.still;
      arm.to(X + q.x, q.y, BED); still ? arm.jump() : arm.move(dt, 9);
      spin += dt * lerp(1.2, 17, q.work); arm.spin = spin; tool.size(damp(tool.now ?? q.size, q.size, 10, dt)); tool.now = damp(tool.now ?? q.size, q.size, 10, dt);
      walls.forEach((w, i) => { w.material.userData.clean.value = i < q.i || p > START + STEP * 3 ? 1.2 : i > q.i ? 0 : 1.2 * smooth(0.3, 0.7, q.k); });
      if (active && !still && q.work > 0.5 && (soap += dt * 14) > 1) { soap = 0; const o = BARRELS[q.i], a = rand() * 6.28; steam.puff(X + o.x + Math.cos(a) * o.r * 0.6, TOP + TALL, BED + Math.sin(a) * o.r * 0.6, { vx: Math.cos(a) * 0.6, vy: 0.7 + rand() * 0.6, vz: Math.sin(a) * 0.6, size: 0.12 + rand() * 0.16, life: 0.9 }); }

      // Engine and cover, one after the other, from the stand into the car.
      const S = ctx.state, fit = [[0.64, 0.79, car.engine, { x: -0.4, y: 0.41, z: 0 }], [0.8, 0.95, car.cover, COVER]];
      let tip = null, grip = 1;
      fit.forEach(([a, z], i) => {
        const { mesh, dx, lift } = parts[i], home = fit[i][3], k = clamp((p - a) / (z - a)), taken = k > 0.36; mesh.visible = !taken;
        const from = new THREE.Vector3(shelf.x + dx, shelf.y, shelf.z), to = new THREE.Vector3(S.x - X + home.x, DECK + 0.24 + home.y, 0), go = smooth(0.42, 0.76, k), at = from.clone().lerp(to, go); at.y += Math.sin(go * Math.PI) * 1.5 + 0.5 * smooth(0.34, 0.42, k) * (1 - go);
        if (taken) fit[i][2].position.set(at.x + X - S.x, at.y - DECK - 0.24, at.z);
        if (k > 0 && k < 1) { const near = smooth(0.12, 0.3, k) * (1 - smooth(0.84, 0.98, k)); tip = at.clone(); tip.y += lift + (1 - near) * 1.3; grip = lerp(1, 0.42, smooth(0.28, 0.35, k) * (1 - smooth(0.78, 0.84, k))); }
      });
      if (!tip) tip = new THREE.Vector3(shelf.x - 0.5, 3.4, shelf.z + 0.4);
      helper.to(X + tip.x, tip.y, tip.z); still ? helper.jump() : helper.move(dt, 14); claw.open(grip);
    },
  };
}
