// Plant layout: the camera climbs until the hall becomes its own floor plan. The parts' route is a tangle.
// Machines slide into the order the work needs, the crossings vanish one by one, and a new machine drops into the gap.
import * as THREE from 'three';
import { Build, C, METAL, box, pipe, ball, toy, clock } from '../toy.js';
import { billboard, Path, pose } from '../life.js';
import { byId } from '../shared/content.js';
import { clamp, lerp, smooth, damp } from '../shared/kit.js';

const PORT = 2.45, N = 260;                         // how far in front of a machine the route passes; samples along the route
// In working order. from / to: x, z, turn (a machine works towards +x). move: when it slides.
const PLAN = [
  { name: 'rack', from: [5.7, -15.5, -2.5], to: [-6.9, -4.7, 0], move: [0.33, 0.45] },
  { name: 'mill', from: [-6.3, -5.0, 0.25], to: [-6.9, -8.8, 0], move: [0.39, 0.49] },
  { name: 'press', from: [6.5, -4.9, 2.9], to: [-6.9, -12.9, 0], move: [0.43, 0.56] },
  { name: 'table', from: [-6.3, -15.3, -0.5], to: [-3.9, -16.6, -Math.PI / 2], move: [0.37, 0.48] },
  { name: 'oven', from: [0.3, -10.0, -1.3], to: [3.9, -16.6, -Math.PI / 2], move: [0.47, 0.59] },
  { name: 'booth', from: [6.9, -10.3, 3.5], to: [6.9, -12.9, Math.PI], move: [0.41, 0.52] },
  { name: 'gauge', from: [-6.9, -10.2, 0.2], to: [6.9, -8.8, Math.PI], move: [0.49, 0.61] },
  { name: 'packing', from: [0.2, -4.4, 1.2], to: [6.9, -4.7, Math.PI], move: [0.53, 0.64] },
];
const GAP = [0, -16.6, -Math.PI / 2];

// Each machine reads from above and from the side. Moving bits come back as separate meshes.
const MAKE = {
  rack(b) {
    for (const z of [-1.35, 0, 1.35]) for (const x of [-0.75, 0.75]) b.box(C.blue, x, 0, z, 0.12, 2.3, 0.12, { r: 0.02 });
    for (const y of [0.35, 1.2, 2.05]) b.box(C.white, 0, y, 0, 1.75, 0.1, 2.95, { r: 0.03 });
    [[-0.3, -0.85, C.card], [0.35, -0.8, C.white], [0.05, 0.05, C.red], [-0.35, 0.85, C.card], [0.35, 0.95, C.blue]].forEach(([x, z, c]) => b.box(c, x, 2.15, z, 0.6, 0.5, 0.66, { r: 0.05 }));
    for (const z of [-0.8, 0.1, 0.9]) b.box(C.card, 0.1, 1.3, z, 0.9, 0.55, 0.66, { r: 0.05 }).box(C.card, 0, 0.45, z, 1.0, 0.55, 0.7, { r: 0.05 });
  },
  mill(b) {
    b.box(C.white, -0.15, 0, 0, 2.2, 2.0, 2.8, { r: 0.14 }).box(C.ink, 0.96, 0.75, -0.25, 0.06, 0.95, 1.7, { r: 0.04, rough: 0.2 }).box(C.blue, 0.96, 0.2, 0, 0.05, 0.3, 2.5, { r: 0.02 }).box(C.charcoal, -0.5, 1.98, 0.5, 1.0, 0.2, 1.2, { r: 0.05 });
    b.box(C.charcoal, 1.25, 1.0, 1.05, 0.3, 0.7, 0.5, { r: 0.05, ry: 0.3 }).box(C.lamp, 1.41, 1.2, 1.05, 0.02, 0.34, 0.36, { r: 0.01, ry: 0.3, glow: 0.5 }).post(C.green, 0.6, 2.0, -1.0, 0.09, 0.42, { seg: 10, glow: 0.8 }).box(C.steel, 0.1, 1.99, -0.7, 0.8, 0.06, 0.8, { r: 0.02, ...METAL });
  },
  press(b) {
    b.box(C.charcoal, 0, 0, 0, 2.3, 0.5, 2.5, { r: 0.08 }); for (const x of [-0.8, 0.8]) for (const z of [-0.9, 0.9]) b.post(C.steel, x, 0.4, z, 0.13, 2.1, { seg: 12, ...METAL });
    b.box(C.red, 0, 2.3, 0, 2.2, 0.6, 2.4, { r: 0.1 }).post(C.white, 0, 2.86, 0, 0.62, 0.4, { seg: 24 }).post(C.charcoal, 0, 3.24, 0, 0.36, 0.14, { seg: 20 });
    for (const [x, z] of [[-0.8, -0.9], [0.8, -0.9], [-0.8, 0.9], [0.8, 0.9]]) b.post(C.steel, x, 2.88, z, 0.17, 0.12, { seg: 6, ...METAL });
    return (m) => { m.box(C.steel, 0, 0, 0, 1.5, 0.35, 1.7, { r: 0.05, ...METAL }); return (o, t) => { const k = (t * 0.55) % 1; o.position.y = 1.72 - 0.95 * smooth(0.1, 0.35, k) * (1 - smooth(0.5, 0.8, k)); }; };
  },
  table(b) {
    b.post(C.charcoal, 0, 0, 0, 1.25, 0.5, { seg: 32 }).post(C.white, 0, 0.46, 0, 1.45, 0.24, { seg: 36, b: 0.06 });
    return (m) => { m.post(C.blue, 0, 0.7, 0, 1.28, 0.1, { seg: 36, b: 0.03 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; m.box([C.red, C.white, C.brass][i % 3], Math.cos(a) * 0.9, 0.78, Math.sin(a) * 0.9, 0.42, 0.34, 0.42, { r: 0.05, ry: -a }); } m.post(C.steel, 0, 0.78, 0, 0.26, 0.5, { seg: 18, ...METAL }); return (o, t) => { const k = t * 0.5, f = k % 1; o.rotation.y = -(Math.floor(k) + smooth(0.55, 1, f)) * Math.PI / 3; }; };
  },
  oven(b) {
    b.box(C.charcoal, 0, 0, 0, 2.1, 1.8, 2.9, { r: 0.16 }).box('#ff7a1a', 1.03, 0.55, 0, 0.06, 0.6, 1.9, { r: 0.02, glow: 1.4 }); for (let i = 0; i < 6; i++) b.box(C.rubber, 0, 1.76, -1.1 + i * 0.44, 1.7, 0.12, 0.16, { r: 0.03 });
    b.add(pipe(0.34, 0.26, 0.9, { seg: 18 }), C.steel, -0.55, 2.2, -0.9, METAL).add(pipe(0.34, 0.26, 0.6, { seg: 18 }), C.steel, -0.55, 2.05, 0.9, METAL).box(C.white, 1.05, 1.35, 0, 0.04, 0.2, 2.3, { r: 0.01 });
  },
  booth(b) {
    b.box(C.blue, 0, 0, 0, 2.4, 1.9, 2.8, { r: 0.12 }).box(C.ink, 1.18, 0.35, 0, 0.06, 1.1, 2.0, { r: 0.04 }).add(pipe(0.95, 0.8, 0.3, { seg: 32, b: 0.04 }), C.white, 0, 2.0, 0).post(C.ink, 0, 1.87, 0, 0.8, 0.06, { seg: 30 });
    for (const z of [-0.6, 0, 0.6]) b.box([C.pink, C.lamp, C.green][z / 0.6 + 1], 1.22, 0.55, z, 0.05, 0.34, 0.34, { r: 0.05, glow: 0.25 });
    return (m) => { for (let i = 0; i < 5; i++) m.add(box(0.66, 0.05, 0.3, 0.02), C.white, Math.cos(i * 1.2566) * 0.4, 0, -Math.sin(i * 1.2566) * 0.4, { ry: i * 1.2566, rx: 0.3 }); m.post(C.red, 0, -0.05, 0, 0.17, 0.16, { seg: 16 }); return (o, t) => { o.position.y = 2.05; o.rotation.y = t * 5; }; };
  },
  gauge(b) {
    b.box(C.white, 0, 0, 0, 2.2, 0.75, 2.8, { r: 0.08 }).box('#3a3d44', 0, 0.74, 0, 2.0, 0.18, 2.6, { r: 0.03, rough: 0.25 }).box(C.brass, 0.1, 0.9, -0.55, 0.7, 0.22, 0.5, { r: 0.05, ...METAL }).box(C.brass, -0.1, 0.9, 0.5, 0.5, 0.4, 0.5, { r: 0.05, ...METAL });
    return (m) => { for (const x of [-0.95, 0.95]) m.box(C.red, x, 0.9, 0, 0.2, 1.1, 0.36, { r: 0.05 }); m.box(C.red, 0, 1.9, 0, 2.1, 0.26, 0.42, { r: 0.06 }).box(C.white, 0.2, 1.5, 0.05, 0.26, 0.8, 0.3, { r: 0.05 }).post(C.steel, 0.2, 1.2, 0.05, 0.05, 0.34, { seg: 8, ...METAL }).add(ball(0.09, 10), C.red, 0.2, 1.2, 0.05); return (o, t) => { o.position.z = Math.sin(t * 0.9) * 0.95; }; };
  },
  packing(b) {
    b.box(C.white, 0, 0.6, 0, 2.0, 0.14, 2.9, { r: 0.04 }); for (const x of [-0.85, 0.85]) for (const z of [-1.3, 1.3]) b.box(C.charcoal, x, 0, z, 0.12, 0.64, 0.12, { r: 0.02 });
    for (const [x, y, z, w, ry] of [[-0.3, 0.74, -0.85, 0.95, 0.1], [0.3, 0.74, 0.25, 1.0, -0.08], [-0.42, 0.74, 1.05, 0.7, 0.3], [-0.35, 1.42, -0.8, 0.7, -0.2]]) b.box(C.card, x, y, z, w, 0.68, w * 0.85, { r: 0.05, ry }).box('#e8d9b8', x, y + 0.005, z, 0.14, 0.68, w * 0.86, { r: 0.02, ry }); b.barX(C.red, 0.6, 1.0, 1.05, 0.2, 0.24, { seg: 18 });
  },
};

export function layout(ctx, X) {
  const { floor, crowd, traffic, steam, scene } = ctx, group = new THREE.Group(); group.position.x = X; scene.add(group);
  const b = new Build(), x0 = -9.6, x1 = 9.6, z0 = -19.2, z1 = -2.4, step = 2.4;

  // The drawing on the floor: grid, border with ticks, and the outline of every new place.
  for (let x = x0 + step; x < x1 - 0.1; x += step) floor.line(X + x, z0, X + x, z1, 0.05, '#ffdc7a');
  for (let z = z0 + step; z < z1 - 0.1; z += step) floor.line(X + x0, z, X + x1, z, 0.05, '#ffdc7a');
  floor.frame(X, (z0 + z1) / 2, x1 - x0, z1 - z0, 0.16, C.white);
  for (let x = x0; x <= x1 + 0.1; x += step / 2) floor.line(X + x, z0 - 0.75, X + x, z0 - 0.3, 0.08, C.white); for (let z = z0; z <= z1 + 0.1; z += step / 2) floor.line(X + x0 - 0.75, z, X + x0 - 0.3, z, 0.08, C.white);
  for (const { to: [x, z, r] } of [...PLAN, { to: GAP }]) {
    const side = Math.abs(Math.sin(r)) > 0.5, w = side ? 3.5 : 3.1, d = side ? 3.1 : 3.5;
    for (const [ax, az, bx, bz] of [[-w, -d, w, -d], [w, -d, w, d], [w, d, -w, d], [-w, d, -w, -d]]) floor.dashes(X + x + ax / 2, z + az / 2, X + x + bx / 2, z + bz / 2, { width: 0.1, on: 0.42, off: 0.3 });
  }

  const units = PLAN.map((o) => {
    const g = new THREE.Group(); group.add(g); b.box(C.rubber, 0, 0.015, 0, 2.0, 0.05, 2.5, { r: 0.02 }); const more = MAKE[o.name](b); g.add(b.mesh());
    let run = null; if (more) { const f = more(b), m = b.mesh(); g.add(m); run = (t) => f(m, t); }
    return { ...o, g, run, x: 0, z: 0, r: 0, down: true };
  });

  // The new machine, still on its hook.
  const fresh = new THREE.Group(); group.add(fresh);
  b.box(C.charcoal, 0, 0, 0, 2.3, 0.3, 2.8, { r: 0.06 }).box(C.pink, 0, 0.28, 0, 2.2, 1.5, 2.7, { r: 0.22 }).box(C.white, 0, 0.75, 0, 2.23, 0.26, 2.73, { r: 0.1 }).box(C.ink, 1.09, 1.05, 0.2, 0.05, 0.5, 1.5, { r: 0.05, rough: 0.2 });
  b.post(C.white, -0.35, 1.76, -0.55, 0.6, 0.5, { seg: 28, b: 0.08 }).post(C.brass, -0.35, 2.24, -0.55, 0.4, 0.16, { seg: 24, ...METAL }).box(C.charcoal, 0.1, 1.76, 0.75, 1.2, 0.34, 0.7, { r: 0.08 }).post(C.green, 0.8, 1.76, -0.95, 0.09, 0.4, { seg: 10, glow: 0.9 });
  for (const x of [-0.9, 0.9]) for (const z of [-1.15, 1.15]) b.add(pipe(0.12, 0.06, 0.06, { seg: 12 }), C.steel, x, 1.86, z, { rx: Math.PI / 2, ...METAL });
  fresh.add(b.mesh());
  const sling = new THREE.Group(); fresh.add(sling);
  for (const x of [-0.9, 0.9]) for (const z of [-1.15, 1.15]) { const from = new THREE.Vector3(x, 1.9, z), to = new THREE.Vector3(0, 4.3, 0), d = to.clone().sub(from), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q), m = from.clone().add(to).multiplyScalar(0.5); b.add(box(0.045, d.length(), 0.045, 0.01), C.ink, m.x, m.y, m.z, { rx: e.x, ry: e.y, rz: e.z }); }
  b.box(C.red, 0, 4.25, 0, 0.7, 0.6, 0.5, { r: 0.1 }).box(C.ink, 0, 4.85, 0, 0.07, 26, 0.07, { r: 0.01 }); sling.add(b.mesh());

  billboard(b, group, byId.ingenics.cover, 14.6, -14.5, 8.4, 4.9, { lift: 2.6, ry: -0.12 }); floor.blob(X + 14.6, -14.7, 7.6, 1);
  group.add(b.mesh());

  // The route: a dark ribbon with white dashes running along it.
  const pos = new Float32Array((N + 1) * 6), run = new Float32Array((N + 1) * 4), idx = [];
  for (let i = 0; i <= N; i++) { run[i * 4 + 1] = -1; run[i * 4 + 3] = 1; if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const geo = new THREE.BufferGeometry(), aPos = new THREE.BufferAttribute(pos, 3), aRun = new THREE.BufferAttribute(run, 2); geo.setAttribute('position', aPos); geo.setAttribute('run', aRun); geo.setIndex(idx);
  const flow = { value: 0 };
  const route = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { ink: { value: new THREE.Color(C.ink) }, white: { value: new THREE.Color(C.white) }, flow, total: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 run; varying vec2 at; void main() { at = run; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 ink, white; uniform float flow, total; varying vec2 at;
      void main() {
        float side = abs(at.y), d = fract((at.x - flow) / 1.5 + side * 0.16), w = fwidth(at.x) / 1.5;
        float dash = smoothstep(0.0, w * 1.5, d - 0.1) * smoothstep(0.0, w * 1.5, 0.52 - d) * smoothstep(0.52, 0.42, side);
        gl_FragColor = vec4(mix(ink, white, dash), smoothstep(1.0, 0.94, side) * smoothstep(0.0, 0.4, at.x) * smoothstep(0.0, 0.4, total - at.x));
        #include <colorspace_fragment>
      }`,
  }));
  route.position.y = 0.024; route.renderOrder = 3; route.frustumCulled = false; group.add(route);

  // Red rings wherever the route runs across itself.
  const ring = new THREE.InstancedMesh(pipe(0.98, 0.74, 0.07, { seg: 36, b: 0.02 }), new THREE.MeshStandardMaterial({ color: C.red, roughness: 0.5, emissive: C.red, emissiveIntensity: 0.25 }), 28); ring.frustumCulled = false; ring.castShadow = true; group.add(ring);
  const pairs = new Map();

  const carts = Array.from({ length: 6 }, (_, i) => traffic.add({ x: X, z: -8, ry: 0, s: 0.0001, tint: [C.card, C.blue, C.white, C.red, C.card, C.green][i] }));
  floor.word(['PROCESS OPTIMIZATION'], X - 8, 9.4, 2.3, { density: 60 });
  floor.hazard(X, 4.7, 14, 0.5);
  [[-3.2, 3.5, 1.7, C.white, C.white], [-2.3, 4.0, 2.2, C.blue, C.red], [11.4, -5.2, 3.0, C.charcoal, C.white], [12.3, -6.0, 2.7, C.white, C.red], [11.2, -7.0, 3.2, C.blue, C.white]].forEach(([x, z, ry, coat, hat]) => crowd.add({ x: X + x, z, ry, coat, hat }));
  const watch = [[-0.9, -9.2, 0.4], [0.7, -8.3, 2.4], [0.2, -10.6, 5.0]].map(([x, z, ry], i) => crowd.add({ x: X + x, z, ry, hidden: true, coat: [C.white, C.blue, C.charcoal][i], hat: [C.red, C.white, C.white][i] }));

  let path = null, key = -1, done = 0; const at = {};
  const draw = (p) => {
    // machines
    const pts = units.map((u) => {
      const k = smooth(...u.move, p); u.x = lerp(u.from[0], u.to[0], k); u.z = lerp(u.from[1], u.to[1], k); u.r = lerp(u.from[2], u.to[2], k); const lift = Math.sin(clamp((p - u.move[0]) / (u.move[1] - u.move[0])) * Math.PI);
      u.g.position.set(u.x, 0.5 * Math.min(1, lift * 2.2), u.z); u.g.rotation.y = u.r;
      return [u.x + Math.cos(u.r) * PORT, u.z - Math.sin(u.r) * PORT];
    });
    pts.push([pts[7][0], -1.7]); path = new Path(pts, { round: 1.1, closed: false });
    route.material.uniforms.total.value = path.length;
    for (let i = 0; i <= N; i++) {
      const s = path.length * i / N, o = path.at(s, at), nx = Math.sin(o.ry) * 0.27, nz = Math.cos(o.ry) * 0.27;
      pos.set([o.x + nx, 0, o.z + nz, o.x - nx, 0, o.z - nz], i * 6); run[i * 4] = run[i * 4 + 2] = s;
    }
    aPos.needsUpdate = aRun.needsUpdate = true;
    // crossings
    for (const v of pairs.values()) v.on = false;
    for (let i = 0; i < pts.length - 1; i++) for (let j = i + 2; j < pts.length - 1; j++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], [cx, cz] = pts[j], [dx, dz] = pts[j + 1], q = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(q) < 1e-6) continue;
      const s = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / q, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / q;
      if (s > 0.04 && s < 0.96 && u > 0.04 && u < 0.96) { const id = i * 10 + j, v = pairs.get(id) || { s: 0 }; v.x = ax + (bx - ax) * s; v.z = az + (bz - az) * s; v.on = true; pairs.set(id, v); }
    }
  };
  draw(0);

  return {
    group, half: 20,
    carAt: (p) => lerp(-7, 7.5, smooth(0.02, 1, p)),
    pose: (p) => {
      const up = smooth(0.06, 0.28, p) * (1 - smooth(0.68, 0.86, p)), end = smooth(0.68, 0.86, p);
      return { x: lerp(lerp(1.4, 0.6, end), 0, up), y: lerp(1.0, 0, up), z: lerp(lerp(-8.6, -9.4, end), -9.7, up), w: lerp(lerp(23.5, 23, end), 21.5, up), h: lerp(20, 19.6, up), az: lerp(0.5, 0, up), pitch: lerp(lerp(0.66, 0.62, end), 1.5, up), sy: lerp(0.54, 0.5, up) };
    },
    update(p, t, dt) {
      const still = ctx.still, q = Math.round(clamp(p, 0.3, 0.66) * 2000); if (q !== key) { key = q; draw(p); }
      const tidy = smooth(0.4, 0.66, p); done = lerp(1.5, 3.6, tidy); flow.value += still ? 0 : dt * done;
      for (const u of units) {
        u.run?.(still ? 0.3 : t + u.from[0]);
        const flying = p > u.move[0] && p < u.move[1] - 0.004; if (u.flying && !flying && !still && p > u.move[1] - 0.02 && p < u.move[1] + 0.03) for (let i = 0; i < 6; i++) { const a = i * 1.05; steam.puff(X + u.x + Math.cos(a) * 1.3, 0.15, u.z + Math.sin(a) * 1.4, { vx: Math.cos(a) * 1.9, vy: 0.4, vz: Math.sin(a) * 1.9, size: 0.3, life: 0.8 }); } u.flying = flying;
      }
      let n = 0; for (const v of pairs.values()) { v.s = still ? (v.on ? 1 : 0) : damp(v.s, v.on ? 1 : 0, v.on ? 7 : 11, dt); if (v.s > 0.02) ring.setMatrixAt(n++, pose(v.x, 0.09, v.z, 0, v.s * (1 + (still ? 0 : 0.09 * Math.sin(t * 6 + v.x)) + (v.on ? 0 : (1 - v.s) * 0.9)))); } ring.count = n; ring.visible = n > 0; ring.instanceMatrix.needsUpdate = true;

      // Carts on the route
      carts.forEach((c, i) => { const s = (((still ? 0 : flow.value) / path.length + i / carts.length) % 1) * path.length, o = path.at(s, at), e = smooth(0, 1.2, s) * (1 - smooth(path.length - 1.2, path.length, s)); c.x = X + o.x; c.z = o.z; const turn = Math.atan2(Math.sin(o.ry - c.ry), Math.cos(o.ry - c.ry)); c.ry += still ? turn : turn * (1 - Math.exp(-9 * dt)); c.s = 0.0001 + 0.62 * e; });

      const land = smooth(0.7, 0.87, p), high = (1 - land) * (1 - land) * 17; fresh.visible = p > 0.695; fresh.position.set(GAP[0], high, GAP[1]); fresh.rotation.y = GAP[2] + (1 - land) * 0.5 * Math.sin(p * 40); sling.visible = p < 0.9;
      if (fresh.down === false && land >= 1 && !still && p < 0.93) for (let i = 0; i < 9; i++) { const a = i * 0.7; steam.puff(X + Math.cos(a) * 1.4, 0.15, GAP[1] + Math.sin(a) * 1.4, { vx: Math.cos(a) * 2.4, vy: 0.5, vz: Math.sin(a) * 2.4, size: 0.36, life: 0.9 }); } fresh.down = land >= 1;
      for (const w of watch) w.hidden = p < 0.66;
    },
  };
}
