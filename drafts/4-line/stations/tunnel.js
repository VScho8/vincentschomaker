// The wind tunnel: a glass hood comes down over the car, smoke lines run past it and yarn tufts show where the flow holds on.
// First run without the upper wing element: the wake tumbles. Then an arm fits the element, and the air leaves cleanly upwards.
import * as THREE from 'three';
import { Build, C, METAL, box, cyl, pipe, hose, plate, toy, clock } from '../toy.js';
import { billboard, pose } from '../life.js';
import { gripper } from '../robot.js';
import { carFlap, FLAP } from '../car.js';
import { glass } from './jar.js';
import { DECK } from '../line.js';
import { byId } from '../shared/content.js';
import { clamp, lerp, smooth, damp, seeded } from '../shared/kit.js';

const RIDE = DECK + 0.24, LOW = 1.24, HIGH = 5.6, LONG = 4.9, WIDE = 2.0, TALL = 3.0; // hood: half length, half width, height

// Height of the air above the car along its length, without and with the upper wing element.
const hump = (x, a, b, h) => { const t = clamp((x - a) / (b - a)); return h * (t * t * (3 - 2 * t)); };
const over = (x) => 0.46 - hump(x, 0.75, 2.1, 0.46) + hump(-x, -0.1, 0.35, 0.2) - hump(-x, 0.75, 1.05, 0.12) + hump(-x, 1.0, 1.35, 0.14);

function smoke() {
  const lines = [], N = 64, SIDES = 5, posA = [], posB = [], nor = [], data = [], idx = [], rand = seeded(4);
  for (const [z, from, n] of [[0, 0.62, 8], [-0.42, 0.62, 7], [0.42, 0.62, 7], [-0.95, 0.35, 5], [0.95, 0.35, 5]]) for (let i = 0; i < n; i++) lines.push([z, from + i * 0.31 + (rand() - 0.5) * 0.06, rand()]);
  for (const [z, y0, phase] of lines) {
    const far = Math.exp(-Math.max(0, y0 - 0.45) * 1.05), beside = Math.abs(z) > 0.7, at = (u, wing) => {
      const x = lerp(LONG - 0.25, -LONG + 0.2, u), behind = Math.max(0, -1.5 - x);
      let y = beside ? y0 + 0.16 * far * over(x) : Math.max(y0 * 0.55 + 0.1, 0) + (y0 * 0.45 - 0.1) + over(x) * far * 1.05;
      if (wing) y += (beside ? 0.35 : 1.15) * far * (1 - Math.exp(-behind * 0.9)); else y -= 0.42 * far * (1 - Math.exp(-behind * 1.2));
      return [x, y, z + Math.sign(z) * (beside ? 0.22 : 0.05) * Math.exp(-((x + 0.1) ** 2) / 2.6)];
    };
    const first = posA.length / 3;
    for (let j = 0; j <= N; j++) {
      const u = j / N, a = at(u, false), b = at(u, true), x = a[0], stall = smooth(-1.35, -2.4, x) * far * (beside ? 0.35 : 1);
      for (let k = 0; k < SIDES; k++) { const t = (k / SIDES) * Math.PI * 2, r = 0.03; posA.push(a[0], a[1] + Math.cos(t) * r, a[2] + Math.sin(t) * r); posB.push(b[0], b[1] + Math.cos(t) * r, b[2] + Math.sin(t) * r); nor.push(0, Math.cos(t), Math.sin(t)); data.push(u, phase, stall); }
      if (j < N) for (let k = 0; k < SIDES; k++) { const p = first + j * SIDES + k, q = first + j * SIDES + ((k + 1) % SIDES); idx.push(p, q, p + SIDES, q, q + SIDES, p + SIDES); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posA, 3)); g.setAttribute('fitted', new THREE.Float32BufferAttribute(posB, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(data, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { clock, wind: { value: 0 }, front: { value: 0 }, wing: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 fitted, run; uniform float clock, wing; varying vec3 vRun; varying float vLight;
      void main() {
        vec3 p = mix(position, fitted, wing); float loose = run.z * (1.0 - 0.9 * wing), t = clock * 7.0 + run.y * 40.0;
        float fat = 1.0 + 1.3 * smoothstep(0.62, 1.0, run.x) * (0.4 + loose);
        p += normal * 0.03 * (fat - 1.0);
        p.y += loose * (0.34 * sin(t - p.x * 3.1) + 0.2 * sin(t * 1.7 + p.x * 5.3)); p.z += loose * (0.3 * cos(t * 1.2 - p.x * 2.7) + 0.16 * sin(t * 2.1 + p.x * 6.1));
        vRun = run; vLight = 0.86 + 0.14 * normal.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float clock, wind, front, wing; varying vec3 vRun; varying float vLight;
      void main() {
        float d = fract(vRun.x * 2.6 - clock * 1.5 + vRun.y), puff = smoothstep(0.0, 0.3, d) * smoothstep(1.0, 0.55, d);
        float a = wind * (0.42 + 0.58 * puff) * smoothstep(front, front - 0.12, vRun.x) * smoothstep(0.0, 0.02, vRun.x) * (1.0 - smoothstep(0.86, 1.0, vRun.x)) * (1.0 - 0.45 * vRun.z * (1.0 - wing));
        gl_FragColor = vec4(vec3(1.0, 0.995, 0.98) * vLight, a * 0.95);
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

// Where the tufts are glued on: x, y, z on the car, and whether they sit in the wake or on the upper element.
const TUFTS = [];
for (let i = 0; i < 6; i++) for (const z of [-0.13, 0.13]) TUFTS.push([1.02 - i * 0.125, 0.437, z, 0]);
for (const x of [0.36, 0.14, -0.08, -0.3]) for (const s of [-1, 1]) TUFTS.push([x, 0.437, s * (0.32 + (0.4 - x) * 0.09), 0], [x - 0.1, 0.437, s * (0.24 + (0.4 - x) * 0.04), 0]);
for (const x of [-0.72, -0.9, -1.04]) for (const z of [-0.14, 0, 0.14]) TUFTS.push([x, 0.437, z, 1]);
for (let i = 0; i < 9; i++) TUFTS.push([-1.2, 0.437, -0.6 + i * 0.15, 1]);
for (let i = 0; i < 8; i++) TUFTS.push([-1.3, 0.62, -0.56 + i * 0.16, 2]);

export function tunnel(ctx, X) {
  const { floor, crowd, lamps, steam, fleet, scene, car } = ctx, group = new THREE.Group(); group.position.x = X; scene.add(group);
  const b = new Build(), rand = seeded(12);

  // Four masts and the frame that carries the hood.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b.box(C.charcoal, x * 6.05, 0, z * 2.85, 1.0, 0.16, 1.0, { r: 0.04 }).post(C.steel, x * 6.05, 0.1, z * 2.85, 0.2, 10.4, { seg: 18, ...METAL, rough: 0.22 }).post(C.charcoal, x * 6.05, 0.16, z * 2.85, 0.33, 0.5, { seg: 18 });
    floor.blob(X + x * 6.05, z * 2.85, 0.9, 0.9);
  }
  for (const z of [-1, 1]) b.box(C.white, 0, 10.3, z * 2.85, 12.9, 0.6, 0.6, { r: 0.1 }).box(C.blue, 0, 10.45, z * 3.16, 12.2, 0.28, 0.06, { r: 0.02 });
  for (const x of [-1, 1]) b.box(C.white, x * 6.05, 10.3, 0, 0.6, 0.6, 5.4, { r: 0.1 }).box(C.charcoal, x * 6.05, 9.9, 0, 0.5, 0.5, 1.1, { r: 0.1 });

  // Load gauge on a post, turned to the camera. Its needle shows how hard the air presses the car down.
  const G = { x: 2.5, y: 4.55, z: -4.9 };
  b.box(C.charcoal, G.x, 0, G.z, 1.1, 0.14, 1.1, { r: 0.04 }).box(C.white, G.x, 0.1, G.z, 0.34, G.y - 0.7, 0.34, { r: 0.06 }); floor.blob(X + G.x, G.z, 1.1, 1.1);
  b.at(G.x, G.y, G.z, () => {
    b.barZ(C.blue, 0, 0, -0.1, 1.3, 0.34, { seg: 40, b: 0.06 }).barZ(C.white, 0, 0, 0.09, 1.14, 0.06, { seg: 40, b: 0.01 });
    for (let i = 0; i <= 12; i++) { const a = lerp(2.5, -2.5, i / 12) + Math.PI / 2, big = i % 3 === 0; b.add(box(big ? 0.26 : 0.15, big ? 0.07 : 0.04, 0.02, 0.005), i > 8 ? C.green : C.ink, Math.cos(a) * 0.93, Math.sin(a) * 0.93, 0.13, { rz: a }); }
  }, { ry: -0.5 });

  billboard(b, group, byId['formula-sae'].cover, 9.4, -8.6, 8.0, 5.3, { lift: 2.8 }); floor.blob(X + 9.4, -8.8, 7.6, 1);

  // Stand with the upper wing element, behind the line.
  const shelf = { x: -5.6, y: 1.5, z: -5.4 };
  b.box(C.white, shelf.x, 0, shelf.z, 1.3, 1.36, 1.7, { r: 0.08 }).box(C.blue, shelf.x, 1.34, shelf.z, 1.6, 0.12, 2.0, { r: 0.04 }); floor.blob(X + shelf.x, shelf.z, 1.4, 1.8);
  b.add(plate([[-1.4, -1.4, 0.3], [1.4, -1.4, 0.3], [1.4, 1.4, 0.3], [-1.4, 1.4, 0.3]], 0.34, { bevel: 0.06 }), C.white, -2.4, 0, -5.8); floor.blob(X - 2.4, -5.8, 2.8, 2.8);
  group.add(b.mesh());
  const claw = gripper(); claw.children.forEach((m) => (m.castShadow = true)); scene.add(claw);
  const arm = fleet.add({ x: X - 2.4, y: 0.3, z: -5.8, scale: 1.12, tool: claw, reach: 0.68, face: 1.4 });
  const spare = new THREE.Mesh(car.flap.geometry, car.skin); spare.castShadow = true; spare.position.set(shelf.x, shelf.y + 0.03, shelf.z); group.add(spare);

  // The hood: glass in a white frame, a nozzle with its smoke rake in front, the fan behind.
  const hood = new THREE.Group(); group.add(hood);
  for (const z of [-1, 1]) for (const y of [0, TALL]) b.box(C.white, 0, y - 0.12, z * WIDE, LONG * 2 + 0.3, 0.26, 0.26, { r: 0.05 });
  for (const x of [-LONG, 0, LONG]) { for (const z of [-1, 1]) b.box(C.white, x, 0, z * WIDE, 0.24, TALL, 0.24, { r: 0.05 }); b.box(C.white, x, TALL - 0.12, 0, 0.24, 0.24, WIDE * 2, { r: 0.05 }); }
  for (const z of [-1, 1]) b.box(C.rubber, 0, -0.24, z * WIDE, LONG * 2 + 0.2, 0.14, 0.18, { r: 0.03 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(C.red, x * 6.05, TALL - 0.35, z * 2.85, 0.72, 0.9, 0.72, { r: 0.1 }).box(C.white, x * 5.5, TALL - 0.16, z * 2.42, 1.3, 0.3, 0.3, { r: 0.06, ry: x * z * -0.66 });
  // nozzle: four flared cheeks and a comb of small tubes
  for (const z of [-1, 1]) b.add(box(1.5, TALL + 0.3, 0.12, 0.04), C.white, LONG + 0.72, TALL / 2, z * (WIDE + 0.26), { ry: -z * 0.36 });
  b.add(box(1.5, 0.12, WIDE * 2 + 0.7, 0.04), C.white, LONG + 0.72, TALL + 0.27, 0, { rz: 0.36 }).add(box(1.4, 0.12, WIDE * 2 + 0.5, 0.04), C.white, LONG + 0.72, 0.32, 0, { rz: -0.2 });
  for (let i = 0; i < 5; i++) b.box(C.charcoal, LONG - 0.04, 0.35, -1.6 + i * 0.8, 0.09, TALL - 0.5, 0.09, { r: 0.02 });
  for (let j = 0; j < 9; j++) { b.box(C.charcoal, LONG - 0.02, 0.42 + j * 0.29, 0, 0.07, 0.05, WIDE * 2 - 0.4, { r: 0.015 }); for (const z of [-0.95, -0.42, 0, 0.42, 0.95]) b.barX(C.brass, LONG - 0.16, 0.445 + j * 0.29, z, 0.045, 0.24, { seg: 8, ...METAL }); }
  // fan end: a wall with a round opening, the ring and a short outlet
  const wall = [[-WIDE, 0.3, 0.06], [WIDE, 0.3, 0.06], [WIDE, TALL, 0.06], [-WIDE, TALL, 0.06]], FY = 0.3 + (TALL - 0.3) / 2;
  b.add(plate(wall, 0.2, { bevel: 0.03, holes: [[0, FY, 1.2]] }).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), C.white, -LONG - 0.12, 0, 0);
  b.add(pipe(1.42, 1.2, 1.3, { seg: 40, b: 0.06 }), C.blue, -LONG - 0.6, FY, 0, { rz: Math.PI / 2 }).add(pipe(1.52, 1.4, 0.18, { seg: 40, b: 0.04 }), C.white, -LONG - 1.26, FY, 0, { rz: Math.PI / 2 });
  for (let i = 0; i < 4; i++) b.add(box(0.1, 2.5, 0.08, 0.02), C.charcoal, -LONG - 1.2, FY, 0, { rx: i * Math.PI / 4 });
  hood.add(b.mesh());
  const panes = new THREE.Mesh(new Build().box('#fff', 0, 0.02, WIDE, LONG * 2, TALL - 0.1, 0.03, { r: 0.01 }).box('#fff', 0, 0.02, -WIDE, LONG * 2, TALL - 0.1, 0.03, { r: 0.01 }).box('#fff', 0, TALL - 0.02, 0, LONG * 2, 0.03, WIDE * 2, { r: 0.01 }).geometry(), glass(0.13)); panes.renderOrder = 7; hood.add(panes);
  for (let i = 0; i < 7; i++) b.add(box(0.09, 0.98, 0.46, 0.03), C.charcoal, 0, Math.cos(i * 0.8976) * 0.62, Math.sin(i * 0.8976) * 0.62, { rx: i * 0.8976 });
  b.barX(C.red, 0.08, 0, 0, 0.26, 0.5, { seg: 22, b: 0.12 });
  const fan = b.mesh(); fan.position.set(-LONG - 0.55, FY, 0); hood.add(fan);
  const plume = smoke(); plume.position.y = RIDE; group.add(plume);

  b.add(box(0.96, 0.09, 0.05, 0.02), C.red, 0.34, 0, 0).barZ(C.ink, 0, 0, 0.02, 0.14, 0.1, { seg: 20 });
  const needle = b.mesh(); needle.position.set(G.x, G.y, G.z); needle.rotation.order = 'YXZ'; needle.rotation.y = -0.5; needle.translateZ(0.2); group.add(needle);

  // Yarn, glued to the car itself.
  const yarn = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.019, 0.17, 2, 6).rotateZ(Math.PI / 2).translate(-0.095, 0, 0), new THREE.MeshStandardMaterial({ color: C.yarn, emissive: C.yarn, emissiveIntensity: 0.6, roughness: 0.9 }), TUFTS.length);
  yarn.frustumCulled = false; yarn.castShadow = true; car.group.add(yarn);
  const rest = TUFTS.map(() => [(rand() - 0.5) * 3, rand() * 6.28, rand()]);

  floor.word(['STUDENT LEADERSHIP'], X - 8, 9.4, 2.3, { density: 60 });
  floor.frame(X, 0, 14.6, 8.0, 0.16, C.white); floor.hazard(X, 4.7, 14, 0.5).hazard(X, -8.1, 14, 0.5);
  lamps.add(X - 6.05, 10.92, 2.85, { size: 1.3 }).add(X + 6.05, 10.92, 2.85, { size: 1.3 });
  [[4.6, -5.6, 2.6, C.white, C.red], [5.8, -6.2, 2.4, C.blue, C.white], [3.4, -6.4, 2.2, C.charcoal, C.white], [-6.6, 5.9, 1.2, C.blue, C.red], [-5.4, 6.5, 1.5, C.white, C.white]].forEach(([x, z, ry, coat, hat]) => crowd.add({ x: X + x, z, ry, coat, hat }));

  let load = 0, whirl = 0;
  const down = (p) => smooth(0.13, 0.23, p) * (1 - smooth(0.45, 0.53, p)) + smooth(0.67, 0.75, p) * (1 - smooth(0.92, 0.99, p));
  const wind = (p) => smooth(0.23, 0.3, p) * (1 - smooth(0.42, 0.46, p)) + smooth(0.75, 0.8, p) * (1 - smooth(0.89, 0.93, p));
  return {
    group, half: 17,
    carAt: (p) => lerp(-9, 0, smooth(0, 0.13, p)) + 1.2 * smooth(0.96, 1, p),
    pose: (p) => {
      const near = smooth(0.2, 0.32, p) * (1 - smooth(0.93, 1, p)), wing = smooth(0.5, 0.56, p) * (1 - smooth(0.66, 0.74, p));
      return { x: lerp(lerp(0.2, -0.5, near), -1.5, wing), y: lerp(lerp(4.4, 2.5, near), 2.1, wing), z: 0, w: lerp(lerp(20, 10.6, near), 8.6, wing), h: lerp(lerp(18, 9.6, near), 8.2, wing), az: lerp(lerp(0.5, 0.36, near), 0.5, wing), pitch: lerp(lerp(0.52, 0.38, near), 0.6, wing), sy: 0.55 };
    },
    stage(p) { const s = ctx.state; if (p > 0.553) s.flap = 1; },
    update(p, t, dt) {
      const S = ctx.state, still = ctx.still, w = wind(p), d = down(p), wing = p > 0.6 ? 1 : 0;
      hood.position.y = lerp(HIGH, LOW, d); whirl += dt * (0.6 + 16 * w); fan.rotation.x = whirl;
      const u = plume.material.uniforms; u.wind.value = w; u.wing.value = wing; u.front.value = p < 0.6 ? 1.15 * smooth(0.23, 0.32, p) : 1.15 * smooth(0.75, 0.82, p); plume.visible = w > 0.01;
      load = damp(load, w * (wing ? 0.93 : 0.5), 3, dt); if (still) load = w * (wing ? 0.93 : 0.5);
      needle.rotation.z = lerp(2.5, -2.5, load + (still ? 0 : w * 0.012 * Math.sin(t * 23) + w * (1 - wing) * 0.03 * Math.sin(t * 9))) + Math.PI / 2;

      // Yarn: hangs in all directions, then lies down in the wind; where the flow has let go it whips about.
      const on = smooth(0.02, 0.1, p) * (1 - smooth(0.94, 0.995, p)); yarn.visible = on > 0.01;
      if (yarn.visible) {
        TUFTS.forEach(([x, y, z, zone], i) => {
          const [a, ph, k] = rest[i], wild = zone === 1 && !wing ? 1 : 0, has = zone === 2 ? (S.flap && p > 0.64 ? 1 : 0) : 1, tt = still ? 0 : t;
          const flap = w * (0.12 * Math.sin(tt * (26 + k * 9) + ph) + wild * (0.9 * Math.sin(tt * (13 + k * 6) + ph) + 0.5 * Math.sin(tt * 21 + ph * 2)));
          yarn.setMatrixAt(i, pose(x, y + 0.004, z, a * (1 - w) + flap, on * has || 0.0001, 0, lerp(0.05, 0.02 - wild * 0.5 * Math.abs(Math.sin(tt * 11 + ph)) * w, w)));
        });
        yarn.instanceMatrix.needsUpdate = true;
      }

      // The upper wing element travels from its stand onto the car.
      const k = clamp((p - 0.5) / 0.15), taken = p > 0.553, go = smooth(0.42, 0.8, k), at = new THREE.Vector3(shelf.x, shelf.y + 0.03, shelf.z).lerp(new THREE.Vector3(S.x - X + FLAP.x, RIDE + FLAP.y, 0), go);
      at.y += Math.sin(go * Math.PI) * 1.3 + 0.5 * smooth(0.36, 0.44, k) * (1 - go); spare.visible = !taken;
      if (taken && k < 1) { car.flap.position.set(at.x + X - S.x, at.y - RIDE, at.z); car.flap.rotation.y = 0; }
      if (k > 0 && k < 1) { const near = smooth(0.1, 0.3, k) * (1 - smooth(0.86, 0.98, k)); arm.to(X + at.x, at.y + 0.1 + (1 - near) * 1.2, at.z); claw.open(lerp(1, 0.3, smooth(0.28, 0.36, k) * (1 - smooth(0.82, 0.88, k)))); }
      else { arm.to(X - 4.9, 4.1, -4.2); claw.open(1); }
      still ? arm.jump() : arm.move(dt, 12);
    },
  };
}
