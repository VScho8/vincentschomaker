// Cylinder 4, injection moulding. Toy cars race past, one of them slides to a stop and turns back into the
// drawing it was made from. Then everything follows in the order of the text: the drawing with its parting
// line, the roof half of the mould being milled, three shots (one too short, one with flash, one good),
// the wheels pressed on, and the 24 finished cars. Helmet and roof scoop are part of the moulding.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carBody, carCover, carHelmet, carWheel, wholeCar, marbled, paintJob, WHEELS, COVER, HELMET } from '../car.js';
import { bar, contour, rounded } from '../geometry.js';
import { cyl, hose, lathe } from '../toy.js';
import { lerp, inv, clamp, smooth, seeded } from '../kit.js';
import { stage, paint, solid, join, track, contact, pause } from './stage.js';
import { roofHalf, endMill, runners, SPRUE, RUNNER, SIDE, PART } from './mill.js';

const LEFT = 1, FLOOR = -1.09, OPEN = 3.7;               // length of the sprue, the bench, how far the mould opens
const WAY = 1.55, FULL = LEFT + WAY + 2.05;              // how far the plastic runs: in the channels, in all
const SHOTS = [{ from: 0.455, to: 0.575, fill: LEFT + WAY + 0.98, set: 'First shot: default parameters', note: 'Short shot: the cavity did not fill' }, { from: 0.575, to: 0.685, fill: FULL, set: 'Second shot: hotter melt, longer injection', note: 'Flash: plastic escaped at the parting line', flash: 1 }, { from: 0.685, to: 0.8, fill: FULL, set: 'Third shot: tuned parameters', note: 'Complete part, no defects' }];
// The drawing; its parting line; toolpath, roughing, finishing, runners; three shots; the wheels, and all 24 cars.
export const intro = 4.4, steps = [[[0.045, 1.8, 'create a toy racecar']], [[0.115, 2, 'the parting line to pass through them']], [[0.195, 2.2, 'we designed the toolpaths'], [0.3, 3, '3/4" end mills for bulk removal'], [0.4, 3, '1/16" for the car\'s intricate details'], [0.436, 1.4, 'Vents were added']],
  [[0.563, 3.9, 'our first runs at default parameters produced short shots'], [0.674, 3.7, 'raising the melt temperature and injection time then introduced flash'], [0.8, 3.8, 'we iterated until the parameters gave consistent results']], [[0.93, 3.3, 'tangible, functional parts'], [1, 2.6, 'a finished product and a great souvenir']]];

// The intro on a clock of its own: when the car is on its way in, where it slides, and when it is turned into a drawing.
const WHOLE = 5.4, HERE = [0.5, 2.35], SLIDE = [0.52, 1], SCAN = [2.85, 4.3], FAR = 17, FACING = -1.75;
function racing(s) {
  const k = 1 - (1 - inv(...HERE, s)) ** 2.5, turn = smooth(...SLIDE, k), rest = clamp(s - HERE[1] + 0.35);
  return { x: FAR * (1 - k), z: lerp(-2.9, 0, smooth(0.3, 1, k)), facing: lerp(-Math.PI, FACING, turn) + 0.09 * turn * Math.sin(rest * 9) * Math.exp(-rest * 4) * +(rest > 0), roll: FAR * Math.min(k, SLIDE[0] + 0.1) / 0.25 };
}

const flowing = (g, f) => { const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = f(p.getX(i), p.getY(i), p.getZ(i)); g.setAttribute('flow', new THREE.BufferAttribute(a, 1)); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(p.count), 1)); g.deleteAttribute('uv'); return g; };
// Everything that comes out of the mould in one piece.
const moulded = () => flowing(mergeGeometries([carBody(), carCover().translate(COVER.x, COVER.y, 0), carHelmet().translate(HELMET.x, HELMET.y, 0)]), () => -1);
function channels() {
  const arms = runners.map((path) => { const pts = path.map(([x, z]) => [x, PART, -z]); return flowing(hose(pts, RUNNER, { seg: 40, rad: 12 }), (x, y, z) => { let best = 9, at = 0; pts.forEach((q, i) => { const d = Math.hypot(x - q[0], z - q[2]); if (d < best) { best = d; at = i; } }); return LEFT + (WAY * at) / 24; }); });
  const sprue = flowing(cyl(0.13, LEFT + 0.06, { top: 0.085, seg: 18, b: 0.01 }).translate(SPRUE[0], PART - LEFT / 2, -SPRUE[1]), (x, y) => clamp(y + LEFT - PART, 0, LEFT));
  return mergeGeometries([...arms, sprue]);
}
// The marbled plastic, which flows in from the sprue and through both wheel pins on that side.
function plastic() {
  const m = marbled(), base = m.onBeforeCompile, fill = { value: 9 };
  m.side = THREE.DoubleSide;
  m.userData.uniforms.fill = fill;
  m.onBeforeCompile = (s) => {
    base(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float flow; varying float vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = flow;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float fill; varying float vFlow;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float way = min(length(vAt - vec3(0.895, 0.25, 0.46)), length(vAt - vec3(-0.85, 0.25, 0.485)));
        float run = vFlow < -0.5 ? ${(LEFT + WAY).toFixed(3)} + way + 0.05 * sin(vAt.x * 9.0 + vAt.z * 7.0) + 0.03 * sin(vAt.z * 17.0) : vFlow;
        if (run > fill) discard;`)
      .replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.0, 0.3, 0.02) * smoothstep(0.16, 0.0, fill - run) * step(fill, 8.0);\nif (!gl_FrontFacing) outgoingLight = diffuseColor.rgb * 0.62; // a cut face instead of a hollow shell\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'plastic';
  return { m, fill };
}

export default async function mould(ctx) {
  const { scene, camera, sun } = stage(ctx, { wall: '#eba924', glow: '#ffdf80', base: '#d98f16', mirror: '#ffeccb', floor: FLOOR, lamp: [-4, 9, 5], power: 2.5, reach: 5, shade: 0.24, map: 1536 });
  await pause();
  const { m: skin, fill } = plastic(), body = moulded(); await pause();
  const low = await roofHalf(body); scene.add(low.group); await pause();
  const car = new THREE.Group(); car.rotation.order = 'YXZ'; scene.add(car);
  const shell = solid(body, skin, car), gate = solid(channels(), skin, car);
  const flat = (f, thick) => join(contour(f, [-2.1, 2.1], [-1.4, 1.4], 0.024, false).map(({ outer, holes }) => bar(outer, -thick, thick, { holes }))).rotateX(-Math.PI / 2);
  const flash = solid(flowing(flat(low.rim.ragged, 0.007), () => -1).translate(0, PART, 0), skin, car);
  const wheels = WHEELS.map((o, i) => { const g = flowing(carWheel(o.w).translate(0, 0, o.side * o.w * 0.5), () => 0); g.attributes.part.array.fill(4.3 + i * 1.7); return solid(g, skin, car); });

  await pause();
  // The drawing: plain grey with ink edges, the plane where the mould will part and the line it leaves.
  const cad = new THREE.Group(), grey = paint('#eef1f2', 0.62, 0, { transparent: true }), ink = new THREE.LineBasicMaterial({ color: '#16242c', transparent: true }), line = new THREE.MeshBasicMaterial({ color: '#e8380d', transparent: true });
  // A cut across the car's length: on one side of it there is still plastic, on the other already the drawing.
  const still = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e4), made = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e4), pane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); scene.add(pane);
  skin.clippingPlanes = [made]; grey.clippingPlanes = ink.clippingPlanes = [still]; skin.clipShadows = grey.clipShadows = true;
  // The marks its tyres leave where it slides.
  const tyres = [], tie = [], MARKS = 70; for (let i = 0; i <= MARKS; i++) { const s = lerp(1.02, HERE[1], i / MARKS), { x, z, facing } = racing(s), c = Math.cos(facing), n = Math.sin(facing), q = racing(s + 0.01), d = Math.atan2(q.z - z, q.x - x); for (const w of WHEELS) { const px = x + w.x * c + (w.z + w.side * w.w / 2) * n, pz = z - w.x * n + (w.z + w.side * w.w / 2) * c; for (const e of [-1, 1]) tyres.push(px - Math.sin(d) * e * 0.13, FLOOR + 0.004, pz + Math.cos(d) * e * 0.13); } if (i) for (let w = 0; w < 4; w++) { const a = ((i - 1) * 4 + w) * 2, b = a + 8; tie.push(a, a + 1, b, a + 1, b + 1, b); } }
  const track1 = new THREE.BufferGeometry(); track1.setAttribute('position', new THREE.Float32BufferAttribute(tyres, 3)); track1.setIndex(tie);
  const rubber = new THREE.Mesh(track1, new THREE.MeshBasicMaterial({ color: '#4a2a06', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })); rubber.frustumCulled = false; scene.add(rubber);
  const drawing = mergeGeometries([carBody(), carCover().translate(COVER.x, COVER.y, 0), carHelmet().translate(HELMET.x, HELMET.y, 0)]);
  solid(drawing, grey, cad).renderOrder = -1; cad.add(new THREE.LineSegments(new THREE.EdgesGeometry(drawing, 32), ink)); scene.add(cad);
  const seam = new THREE.Mesh(join(contour(low.rim.edge, [-2.1, 2.1], [-1.4, 1.4], 0.03, false).flatMap(({ outer, holes }) => [outer, ...holes]).map((l) => hose(l.map(([x, z]) => [x, PART, -z]), 0.012, { seg: l.length * 2, rad: 6, closed: true }))), line);
  const sheet = new THREE.Mesh(bar(rounded([[-2.1, -1.35, 0.1], [2.1, -1.35, 0.1], [2.1, 1.35, 0.1], [-2.1, 1.35, 0.1]], 0), -0.002, 0.002).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
  cad.add(seam, sheet);

  await pause();
  // The other half, with the bush the nozzle sits on. It turns to glass while the plastic runs in.
  const top = new THREE.Group(), s = SIDE / 2 + 0.12, square = rounded([[-s, -s, 0.2], [s, -s, 0.2], [s, s, 0.2], [-s, s, 0.2]], 0, true, 6), block = bar(square, 0, 1.02, { bevel: 0.018, holes: [Array.from({ length: 24 }, (_, i) => [SPRUE[0] + 0.2 * Math.cos(i / 3.82), -SPRUE[1] + 0.2 * Math.sin(i / 3.82)])] }).rotateX(-Math.PI / 2);
  const alu = paint('#ccd2d6', 0.34, 1, { transparent: true }), frame = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true }), chrome = paint('#e6eaed', 0.18, 1), copper = paint('#c4703a', 0.34, 0.9), dark = paint('#2c3338', 0.4, 0.7);
  const cope = solid(block, alu, top); top.add(new THREE.LineSegments(new THREE.EdgesGeometry(block, 40), frame)); scene.add(top);
  solid(lathe([[0.1, 0.72], [0.2, 0.72], [0.2, 1.04], [0.17, 1.05], [0.1, 0.98]], 30).translate(SPRUE[0], 0, SPRUE[1]), chrome, top);
  for (const [x, z] of [[-1.78, 1.78], [1.78, -1.78]]) solid(lathe([[0.13, -0.3], [0.13, 0.34], [0.09, 0.44], [0.001, 0.44]], 26).translate(x, 0, z), chrome, low.group);
  const barrel = new THREE.Group(); barrel.position.set(SPRUE[0], 0, SPRUE[1]); top.add(barrel);
  solid(lathe([[0.001, 0], [0.075, 0], [0.1, 0.04], [0.2, 0.3], [0.34, 0.36], [0.34, 2.6], [0.4, 2.62], [0.4, 2.8], [0.17, 2.82]], 36), chrome, barrel); solid(join([0.75, 1.35, 1.95].map((y) => lathe([[0.36, y - 0.2], [0.41, y - 0.18], [0.41, y + 0.18], [0.36, y + 0.2]], 36))), copper, barrel);
  const plunger = solid(lathe([[0.001, 1.5], [0.15, 1.5], [0.15, 4], [0.34, 4.02], [0.34, 4.2], [0.001, 4.22]], 30), dark, barrel);

  const big = endMill(0.17, 1), small = endMill(0.062, 0.8); scene.add(big, small);
  const lines = ['rough', 'fine'].map((n, i) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(low.path[n]), new THREE.LineBasicMaterial({ color: i ? '#0b62d6' : '#e8380d', transparent: true })); l.frustumCulled = false; scene.add(l); return l; });
  // Chips fly while a cutter moves and stay on the block for a moment.
  const many = 130, chips = new THREE.InstancedMesh(new THREE.TorusGeometry(0.042, 0.012, 4, 7, 4.2).scale(1, 1, 1.8), paint('#eef1f3', 0.25, 1), many), chip = Array.from({ length: many }, () => ({ age: 9 })), rand = seeded(4), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  chips.frustumCulled = false; scene.add(chips);
  let next = 0, before = [0, 0, 0];

  await pause();
  // The 24 finished cars. The first one is the car from the mould.
  const hue = new Float32Array(46), others = wholeCar({ flap: false }), fleet = new THREE.InstancedMesh(others, marbled({ instanced: true }), 23), slots = [];
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) if (i || j) slots.push([-i * 3.75 - (j % 2) * 0.6, -j * 2.25, i * 0.13 + rand() * 0.3]);
  // Colours: those of the three shots, now and before, and for every other car the same as a pair. New ones fade in.
  const FADE = 1.9, any = () => Math.floor(rand() * 8) + rand(); let dyes = [1.2, 3.4, 4.1], were = dyes, again = false;
  const dye = () => { for (let i = 0; i < 23; i++) { hue[i * 2 + 1] = hue[i * 2]; hue[i * 2] = any(); } }; dye(); dye();
  const recolour = () => { if (paintJob.dyeing.value < 1) { again = true; return; } dye(); others.attributes.hue.needsUpdate = true; were = dyes; dyes = dyes.map(any); paintJob.dyeing.value = 0; };
  others.setAttribute('hue', new THREE.InstancedBufferAttribute(hue, 2)); paintJob.dyeing.value = 1; fleet.castShadow = fleet.receiveShadow = true; fleet.frustumCulled = false; scene.add(fleet);
  const grounded = contact(scene, 4.4, 2.6, [0, FLOOR, 0], 0.42);

  const path = track([
    [0, { at: [0, 0.75, 0], az: -46, el: 22, w: 4.7, h: 3.4 }],
    [0.045, { at: [0, 0.75, 0], az: -30, el: 20, w: 4.4, h: 3.2 }],
    [0.115, { at: [0, 0.7, 0], az: -10, el: 22, w: 4.6, h: 3.4 }],
    [0.195, { at: [0, 0, 0], az: -24, el: 42, w: 5.6, h: 4.4 }],
    [0.3, { at: [0.1, -0.1, 0.1], az: 18, el: 47, w: 4.5, h: 3.4 }],
    [0.4, { at: [-0.1, -0.1, 0], az: 30, el: 52, w: 3.7, h: 2.9 }],
    [0.436, { at: [0, 0, 0], az: 33, el: 48, w: 4.7, h: 3.7 }],
    [0.468, { at: [0, 0.7, -0.1], az: 30, el: 28, w: 5.8, h: 4.8 }],
    [0.505, { at: [0, 0.4, -0.2], az: 26, el: 38, w: 5.2, h: 4.2 }],
    [0.563, { at: [0, 1, 0], az: 14, el: 26, w: 5.4, h: 4.8 }],
    [0.62, { at: [0, 0.5, -0.1], az: 0, el: 38, w: 5.2, h: 4.2 }],
    [0.674, { at: [0, 1, 0], az: -14, el: 26, w: 5.4, h: 4.8 }],
    [0.735, { at: [0, 0.5, -0.1], az: -26, el: 36, w: 5.2, h: 4.2 }],
    [0.8, { at: [0, 1.1, 0], az: -34, el: 24, w: 4.8, h: 4 }],
    [0.875, { at: [0, -0.55, 0], az: -30, el: 22, w: 4.6, h: 3 }],
    [0.93, { at: [0, -0.7, 0], az: -8, el: 20, w: 4.2, h: 2.6 }],
    [1, { at: [-4.7, -0.7, -4.6], az: 47, el: 32, w: 17.4, h: 9.6, fov: 30 }],
  ]);
  const come = track([
    [0, { at: [1, -0.5, -2.8], az: -12, el: 7, w: 7, h: 4.4 }],
    [1.3, { at: [0.3, -0.5, -1.6], az: -24, el: 10, w: 6.6, h: 4.2 }],
    [2.4, { at: [0, -0.6, 0], az: -42, el: 15, w: 5.4, h: 3.6 }],
    [3.2, { at: [0, -0.45, 0], az: -47, el: 17, w: 4.9, h: 3.4 }],
    [WHOLE, { at: [0, 0.75, 0], az: -46, el: 22, w: 4.7, h: 3.4 }],
  ]);
  return {
    scene, camera, action: { label: 'Change colours', from: 0.47, run: recolour },
    update({ t, time, dt }) {
      if (paintJob.dyeing.value < 1) { paintJob.dyeing.value = Math.min(1, paintJob.dyeing.value + dt / FADE); if (again && paintJob.dyeing.value === 1) { again = false; recolour(); } }
      // Drawing, then block, toolpath and milling.
      const gone = smooth(0.118, 0.155, t), here = smooth(0.116, 0.166, t), away = smooth(0.815, 0.86, t);
      cad.visible = gone < 1; cad.position.y = 0.55 + 0.4 * gone; cad.rotation.y = lerp(FACING, -0.15, smooth(0, 0.045, t)) + 0.45 * smooth(0.045, 0.115, t);
      ink.opacity = 1 - gone; grey.opacity = lerp(0.12, 1, smooth(0.004, 0.036, t)) * (1 - gone); grey.depthWrite = gone < 0.5;
      const plane = smooth(0.046, 0.105, t); sheet.position.y = seam.position.y = 0; sheet.scale.setScalar(Math.max(0.001, plane)); sheet.position.y = PART; sheet.material.opacity = 0.42 * plane * (1 - gone); seam.visible = plane > 0.6; line.opacity = smooth(0.6, 1, plane) * (1 - gone);
      low.group.visible = here > 0 && away < 1; low.group.position.x = lerp(9, 0, here) - 9 * away;
      const pr = inv(0.214, 0.284, t), pf = inv(0.32, 0.392, t), pg = inv(0.407, 0.424, t); low.done.set(pr, pf, pg);
      lines.forEach((l, i) => { const a = i ? smooth(0.301, 0.32, t) : smooth(0.16, 0.193, t), p = i ? pf : pr, n = l.geometry.attributes.position.count; l.visible = a > 0 && p < 1; l.geometry.setDrawRange(Math.floor(p * n), Math.max(0, Math.floor(a * n) - Math.floor(p * n))); l.material.opacity = 0.9; });
      const work = (tool, a, b, tip) => { const up = 1 - smooth(a - 0.018, a, t) + smooth(b, b + 0.011, t), [x, y, z] = tip; tool.visible = up < 0.999; tool.position.set(x, y + up * 4, z); tool.rotation.y = -time * 22; return up < 0.02 ? tip : null; };
      // Between the car and the runners the small cutter is lifted across, and waits there in the pause.
      const over = smooth(0.394, 0.406, t), [fx, fy, fz] = low.tip('fine', pf), [gx, gy, gz] = low.onRunner(pg), hop = 0.9 * Math.sin(Math.PI * over);
      const cut = [work(big, 0.214, 0.284, low.tip('rough', pr)), work(small, 0.32, 0.424, [lerp(fx, gx, over), lerp(fy, gy, over) + hop, lerp(fz, gz, over)])], cutting = hop > 0.01 ? null : cut[0] ?? cut[1];
      if (cutting) {
        const d = Math.hypot(cutting[0] - before[0], cutting[2] - before[2]), go = d > 1.2 ? 0 : Math.min(7, d * 14 + (d > 0.002 ? 1 : 0));
        for (let i = 0; i < go; i++) { const a = rand() * 6.28, v = 0.6 + rand() * 1.5; chip[next] = { age: 0, x: cutting[0], y: Math.max(cutting[1], -0.2) + 0.04, z: cutting[2], vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1 + rand() * 1.6, r: rand() * 9, size: 0.6 + rand() }; next = (next + 1) % many; }
        before = cutting;
      }
      chip.forEach((c, i) => {
        if (c.age < 1.6) { c.age += dt; if (c.y > 0.02 || c.vy > 0) { c.vy -= 7 * dt; c.x += c.vx * dt; c.y = Math.max(Math.hypot(c.x, 0) < 2.2 && Math.abs(c.z) < 2.2 ? 0.02 : FLOOR + 0.02, c.y + c.vy * dt); c.z += c.vz * dt; c.r += dt * 9; } }
        const k = c.age < 1.6 ? c.size * (1 - smooth(1.1, 1.6, c.age)) : 0; chips.setMatrixAt(i, M.compose(P.set(c.x ?? 0, c.y ?? -9, c.z ?? 0), Q.setFromEuler(E.set(c.r ?? 0, (c.r ?? 0) * 1.7, 0)), S.setScalar(k)));
      });
      chips.instanceMatrix.needsUpdate = true; chips.visible = t > 0.18 && t < 0.46;

      // Three shots.
      const n = Math.max(0, SHOTS.findLastIndex((q) => t >= q.from)), shot = SHOTS[n], k = t < SHOTS[0].from ? -1 : inv(shot.from, shot.to, t), last = n === 2;
      const shut = smooth(0, 0.14, k) * (1 - smooth(0.5, 0.63, k)), clear = smooth(0.1, 0.19, k) * (1 - smooth(0.46, 0.54, k)), down = smooth(0.1, 0.19, k) * (1 - smooth(0.46, 0.52, k)), pour = inv(0.2, 0.46, k);
      top.visible = t > 0.437 && away < 1; top.position.set(-9 * away, lerp(OPEN + 2.6 * (1 - smooth(0.437, 0.456, t)), 0, shut), 0);
      alu.opacity = lerp(1, 0.13, clear); frame.opacity = 0.75 * clear; alu.depthWrite = clear < 0.05; cope.castShadow = clear < 0.5; barrel.position.y = lerp(1.7, 0.98, down); plunger.position.y = lerp(0, -1.1 * (shot.fill / FULL), pour) * (1 - smooth(0.6, 0.9, k));
      const lift = smooth(0.6, 0.76, k), leave = last ? 0 : smooth(0.9, 1, k) ** 1.4, snap = last ? smooth(0.802, 0.835, t) : 0, land = smooth(0.83, 0.88, t);
      shell.visible = k > 0.2 || t >= 0.8; gate.visible = shell.visible && snap < 1; flash.visible = shell.visible && !!shot.flash && k > 0.4; paintJob.seed.value = dyes[n]; paintJob.last.value = were[n];
      fill.value = t >= SHOTS[2].to || (k > 0.47 && shot.fill === FULL) ? 9 : Math.min(shot.fill, FULL * pour);
      car.position.set(-9 * leave, lerp(PART, 1.9, lift) - land * (1.9 - FLOOR), 0); car.rotation.set(t < SHOTS[2].to ? -Math.PI * (1 - smooth(0.62, 0.78, k)) : 0, last ? 0 : 2.75 * smooth(0.66, 0.9, k), 0); // the empty side turns to the front
      gate.position.set(-9 * snap ** 2.4, 0.5 * snap * (1 - snap), 1.6 * smooth(0, 0.45, snap)); gate.rotation.y = -0.5 * snap;
      const press = inv(0.89, 0.93, t), drop = smooth(0.855, 0.885, t);
      wheels.forEach((w, j) => { const o = WHEELS[j], late = j < 2 ? 0 : 0.4, on = smooth(late, late + 0.6, press); w.visible = t > 0.855; w.position.set(o.x, o.y + 3.4 * (1 - drop), o.z + o.side * 0.75 * (1 - on)); w.rotation.z = (1 - drop) * 5 + (1 - on) * 1.6; });
      grounded.visible = t > 0.82; grounded.material.opacity = 0.42 * land;

      // The intro.
      const s = (t + 1) * WHOLE, race = t < 0; rubber.visible = race && s < SCAN[1]; pane.visible = race && s > SCAN[0]; still.constant = made.constant = 1e4;
      if (race) {
        const at = racing(s), swept = lerp(1.95, -1.75, smooth(...SCAN, s)), rise = lerp(FLOOR, 0.55, smooth(SCAN[0] + 0.3, WHOLE, s)), nx = Math.cos(at.facing), nz = -Math.sin(at.facing), mid = nx * at.x + nz * at.z;
        paintJob.seed.value = dyes[2]; paintJob.last.value = were[2]; shell.visible = s < SCAN[1]; gate.visible = flash.visible = false; car.position.set(at.x, rise, at.z); car.rotation.set(0, at.facing, 0); fill.value = 9;
        wheels.forEach((w, j) => { const o = WHEELS[j]; w.visible = s < SCAN[1]; w.position.set(o.x, o.y, o.z); w.rotation.z = -at.roll; });
        cad.visible = s > SCAN[0]; cad.position.y = rise; cad.rotation.y = at.facing;
        if (s > SCAN[0]) { still.normal.set(nx, 0, nz); still.constant = -swept - mid; made.normal.set(-nx, 0, -nz); made.constant = swept + mid; }
        pane.position.set(at.x + nx * swept, rise + 0.5, at.z + nz * swept); pane.rotation.y = at.facing; pane.material.opacity = 0.55 * smooth(SCAN[0], SCAN[0] + 0.2, s) * (1 - smooth(SCAN[1] - 0.2, SCAN[1], s));
        track1.setDrawRange(0, Math.floor(inv(1.02, HERE[1], s) * MARKS) * 24); rubber.material.opacity = 0.42 * (1 - smooth(...SCAN, s));
        grounded.visible = Math.abs(at.x) < 0.5; grounded.material.opacity = 0.42 * smooth(HERE[1] - 0.4, HERE[1], s) * (1 - smooth(SCAN[0] + 0.3, SCAN[1], s));
      }

      // And the rest of the 24. In the intro five of them race past.
      const wide = smooth(0.93, 1, t); fleet.visible = wide > 0 || (race && s < 1.8);
      if (race && fleet.visible) { for (let i = 0; i < 23; i++) fleet.setMatrixAt(i, i < 5 ? M.makeRotationY(Math.PI + 0.02 * Math.sin(s * 7 + i)).setPosition(20 * (0.5 + i * 0.2 - s), FLOOR, i % 2 ? -5.6 : -3.5) : M.makeScale(0, 0, 0)); fleet.instanceMatrix.needsUpdate = true; }
      if (wide > 0) { slots.forEach(([x, z, late], i) => fleet.setMatrixAt(i, M.makeTranslation(x - 24 * (1 - smooth(0, 1, clamp(inv(0.93, 0.99, t) * 1.7 - late))), FLOOR, z))); fleet.instanceMatrix.needsUpdate = true; }
      const reach = lerp(4.6, 12, race ? 1 - smooth(1.6, 2.6, s) : wide), c = sun.shadow.camera; if (c.right !== reach) { c.left = c.bottom = -reach; c.right = c.top = reach; c.updateProjectionMatrix(); }
      const note = t < 0.047 ? (race && s > SCAN[0] - 0.1 ? 'From the finished part back to its CAD model' : race ? 'Injection-moulded toy race cars' : 'CAD model of the car') : t < 0.118 ? 'Parting line placed through the wheel pins' : t < 0.198 ? 'Toolpaths for the CNC mill' : t < 0.302 ? 'Roughing with a 3/4" end mill' : t < 0.402 ? 'Finishing with a 1/16" end mill' : t < 0.44 ? 'Machining the runners and vents' : t < 0.803 ? (k > 0.52 ? shot.note : shot.set) : t < 0.935 ? 'Press-fitting the wheels' : 'Production run: 24 complete cars';
      return { shot: race ? come(s) : path(t), note, still: (t < 0.19 || t > 0.47) && paintJob.dyeing.value === 1 ? dyes[2] : '' };
    },
  };
}
