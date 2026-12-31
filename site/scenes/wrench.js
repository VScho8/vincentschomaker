// Cylinder 6, the Bionic Wrench. Its six jaws close on a bolt and turn it. Then it comes apart, its parts are laid out and measured, and then one
// person puts it back together, station by station, the way the report describes it. All positions
// come from bionic.js; this file only gives the parts their looks, the light and the camera.
import * as THREE from 'three';
import { bar } from '../geometry.js';
import { cyl, lathe, pipe as tube } from '../toy.js';
import { lerp, inv, smooth } from '../kit.js';
import { stage, paint, solid, painted, join, lined, contact, track, pause } from './stage.js';
import { PARTS, TOOLS, TABLE, ALONG, JAW, BOLT, SPRING, LENGTH, INTRO, inner, outer, springLine, when, wrenchAt } from './bionic.js';

const UP = Math.PI / 2;
const rod = (r, [z0, z1], x = 0, y = 0, bevel = 0.012) => cyl(r, z1 - z0, { seg: r > 0.4 ? 96 : 32, b: bevel }).rotateX(UP).translate(x, y, (z0 + z1) / 2);

// The jaw is a U on its side, cut from one block: two arms that straddle the inner plates and a
// solid end that grips. The gripping corners are chamfered and the tips rounded.
function jawShape() {
  const L = JAW.long, r = 0.045, xs = [0.415, 0.432, 0.446, 0.456, L], top = [[0, 0.192], [0.055, 0.192], ...xs.map((x) => [x, 0.192])], under = [...xs.map((x) => [x, 0.096]).reverse(), [JAW.base + 0.03, 0.096], [JAW.base + 0.008, 0.088], [JAW.base, 0.066]];
  const half = [...top, ...under], line = [...half, ...half.map(([x, z]) => [x, -z]).reverse()], g = bar(line, -0.1175, 0.1175, { bevel: 0.006 }), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), w = x < 0.055 ? lerp(0.068, 0.1175, x / 0.055) : x > L - r ? 0.1175 - r + Math.sqrt(Math.max(0, r * r - (x - L + r) ** 2)) : 0.1175;
    p.setZ(i, (p.getZ(i) * w) / 0.1175);
  }
  g.computeVertexNormals();
  return g.rotateX(UP);
}

// Green, yellow, red: how tightly each edge has to be held. The lines draw themselves on a plate.
const GREEN = [0.2, 0.75, 0.4], YELLOW = [1, 0.78, 0.12], RED = [0.95, 0.16, 0.12];
function marks(plate, z) {
  const pos = [], col = [], run = [];
  const ribbon = (line, colour, from, to) => line.forEach((a, i) => {
    const n = line.length, b = line[(i + 1) % n], o = line[(i + n - 1) % n], q = line[(i + 2) % n], side = (p, c) => { const l = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1; return [(-(c[1] - p[1]) / l) * 0.022, ((c[0] - p[0]) / l) * 0.022]; };
    const u = side(o, b), v = side(a, q), c = colour(a), r0 = lerp(from, to, i / n), r1 = lerp(from, to, (i + 1) / n), at = (p, w, s) => [p[0] + w[0] * s, p[1] + w[1] * s, z];
    for (const [p, r] of [[at(a, u, -1), r0], [at(b, v, -1), r1], [at(b, v, 1), r1], [at(a, u, -1), r0], [at(b, v, 1), r1], [at(a, u, 1), r0]]) { pos.push(...p); col.push(...c); run.push(r); }
  });
  ribbon(plate.line, ([x]) => (x < -2.2 ? GREEN : YELLOW), 0, 0.6);
  plate.holes.forEach((h, i) => { const r = Math.max(...h.map(([x, y]) => Math.hypot(x, y))); ribbon(h, () => (r < 1 ? RED : YELLOW), 0.45 + i * 0.03, 0.75 + i * 0.03); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(run, 1));
  return g;
}

// A strip of spring steel along a line of points, rebuilt whenever the line moves.
function strip(n) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 24), nor = new Float32Array(n * 24), idx = [];
  for (let i = 0; i < n - 1; i++) for (let f = 0; f < 4; f++) { const a = i * 8 + f * 2, b = a + 8; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  const t = SPRING.thick / 2, w = SPRING.wide / 2;
  return { g, set(line) {
    for (let i = 0; i < n; i++) {
      const p = line[Math.max(0, i - 1)], q = line[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, [x, y] = line[i];
      const edge = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s, z]) => [x + nx * t * s, y + ny * t * s, w * z]), out = [[nx, ny, 0], [0, 0, -1], [-nx, -ny, 0], [0, 0, 1]];
      for (let f = 0; f < 4; f++) { pos.set(edge[f], (i * 8 + f * 2) * 3); pos.set(edge[(f + 1) % 4], (i * 8 + f * 2 + 1) * 3); nor.set(out[f], (i * 8 + f * 2) * 3); nor.set(out[f], (i * 8 + f * 2 + 1) * 3); }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  } };
}

// The report's times per station: 35, 119, 27 and 20 seconds, 201 in all.
const STATIONS = [['inner', 'off1', 35, 'Inner arms'], ['stand', 'lay2', 119, 'Outer arms and jaws'], ['on3', 'lay3', 27, 'Riveting the jaws'], ['spring', 'spring', 20, 'Inserting the spring']], TOTAL = STATIONS.reduce((sum, [, , s]) => sum + s, 0);

// What each part of the text shows, as the beats that its steps end with: the wrench is taken apart and laid
// out; its parts are measured; the first fixture; all the others in turn; the finished wrench at work.
let done = 0;
const QUICK = { split: 2.15, pin: 2.35, lay2: 2.35, lay3: 2.35, rest: 2.15 }; // beats per second: what is done several times over goes faster than the rest
const SAID = {
  split: 'took a LoggerHead Tools Bionic Wrench apart', spread: 'two inner plates, two outer plates, six jaws, two spacers and a spring', measure: 'marked each dimension green, yellow or red', short: 'inner arms', flip1: 'Each fixture goes on top of the loose parts and the whole stack is flipped over', seat: 'a standoff',
  long: 'outer plates', flip2: 'outer plates', plateB: 'spacers', pin: 'jaws', lay2: 'jaws', flip3: 'jaws', lay3: 'jaws', spring: 'then the spring',
};
export const intro = INTRO * 0.82, steps = [['split', 'spread'], ['measure'], ['short', 'flip1', 'seat'], ['long', 'flip2', 'plateB', 'pin', 'lay2', 'flip3', 'lay3', 'spring'], ['flex', 'rest']].map((list) => list.map((name) => {
  const [a, b] = when(name), end = name === 'measure' ? lerp(a, b, 0.74) : b, seconds = (end - done) / (QUICK[name] ?? 2.05); // the lines are still on the plates
  done = end;
  return [end / LENGTH, seconds, SAID[name]];
}));

export default async function wrench(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#6d9482', glow: '#dfece5', base: '#567a69', lamp: [-5, 11, 5], power: 2.7, reach: 8.6, shade: 0.24, map: 2048 });
  await pause();
  const mat = await painted(2048, 2048, (g, w) => {
    g.fillStyle = '#1f4d3d'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},0.03)`; g.fillRect((i * 733.7) % w, (i * 1291.3) % w, 2 + (i % 5), 1.5); }
    const u = w / 32;
    for (let i = 1; i < 32; i++) { g.strokeStyle = (i - 1) % 5 ? 'rgba(226,244,232,0.13)' : 'rgba(226,244,232,0.5)'; g.lineWidth = (i - 1) % 5 ? 2 : 3; g.beginPath(); g.moveTo(i * u, u); g.lineTo(i * u, w - u); g.moveTo(u, i * u); g.lineTo(w - u, i * u); g.stroke(); }
    for (let i = 0; i <= 150; i++) { g.lineWidth = 2; g.strokeStyle = 'rgba(226,244,232,0.5)'; g.beginPath(); g.moveTo(u + i * u / 5, u); g.lineTo(u + i * u / 5, u - (i % 5 ? 10 : 20)); g.moveTo(u, u + i * u / 5); g.lineTo(u - (i % 5 ? 10 : 20), u + i * u / 5); g.stroke(); }
  });
  solid(bar([[-7.4, -7.4], [7.4, -7.4], [7.4, 7.4], [-7.4, 7.4]], -0.1, -0.004).rotateX(-UP), paint('#1f4d3b', 0.8), scene, [0, 0.001, 0]);
  solid(new THREE.PlaneGeometry(14.6, 14.6).rotateX(-UP), paint('#ffffff', 0.9, 0, { map: mat, envMapIntensity: 0.7 }), scene, [0, 0, 0]).castShadow = false;
  scene.children.find((o) => o.material?.isShadowMaterial).position.y = -0.1;

  await pause();
  // Everything below is drawn flat and laid on the bench: x to the right, y away, z up.
  const bench = new THREE.Group(); bench.rotation.x = -UP; scene.add(bench);
  const outerSteel = paint('#272d32', 0.36, 0.82), innerSteel = paint('#4b565e', 0.34, 0.85), glass = paint('#272d32', 0.36, 0.82), bright = paint('#e4e8ea', 0.24, 1), dark = paint('#3a4147', 0.35, 0.9), black = paint('#15191c', 0.5, 0.6), blade = paint('#f2f6f8', 0.34, 0.45);
  const pla = lined(paint('#cc4510', 0.68, 0, { envMapIntensity: 0.55 }), { axis: 'z', pitch: 0.028, strength: 0.32 }), brushed = lined(paint('#dfe4e7', 0.3, 1), { axis: 'y', pitch: 0.006, strength: 0.16, turned: true }), turned = lined(paint('#cdd4d8', 0.3, 1), { axis: 'z', pitch: 0.03, strength: 0.12, turned: true });

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), q1 = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), Zaxis = new THREE.Vector3(0, 0, 1), Xaxis = new THREE.Vector3(1, 0, 0);
  const matrix = ({ x, y, z, yaw, flip, turn }) => M.compose(P.set(x, y, z), Q.setFromAxisAngle(Zaxis, yaw).multiply(q1.setFromAxisAngle(Xaxis, flip)).multiply(q1.setFromAxisAngle(Zaxis, turn)), ONE);
  const single = (geo, m) => { const o = solid(geo, m, bench); o.matrixAutoUpdate = false; return o; };
  const many = (geo, m, n) => { const o = new THREE.InstancedMesh(geo, m, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; bench.add(o); return o; };

  const plates = Object.fromEntries(['innerA', 'innerB', 'outerA', 'outerB'].map((id) => { const { line, holes, z } = PARTS[id].blocks[0]; return [id, single(bar(line, ...z, { holes, bevel: 0.007 }), id === 'outerA' ? glass : id === 'outerB' ? outerSteel : innerSteel)]; }));
  const jaws = many(jawShape(), brushed, 6), bores = many(join([new THREE.CircleGeometry(0.044, 20).translate(JAW.pin, 0, 0.1925), new THREE.CircleGeometry(0.044, 20).rotateX(Math.PI).translate(JAW.pin, 0, -0.1925)]), black, 6), pins = many(rod(0.042, [-0.194, 0.194]), dark, 6);
  const headed = (z, deep, dir) => join([lathe([[0.001, deep], [0.1, deep], [0.087, deep + 0.03], [0.05, deep + 0.05], [0.001, deep + 0.055]], 28).rotateX(dir > 0 ? UP : -UP), rod(0.046, z)]);
  const longs = many(headed([-0.183, 0.183], 0.183, -1), bright, 5), shorts = many(headed([-0.088, 0.088], 0.088, 1), bright, 2), tails = many(lathe([[0.001, 0], [1, 0], [0.9, 0.6], [0.6, 0.94], [0.001, 1]], 28).rotateX(UP), bright, 7);
  const spacers = many(tube(0.1, 0.052, 0.192).rotateX(UP), black, 2);
  const spring = strip(80), leaf = single(spring.g, blade); leaf.frustumCulled = false;

  const tools = [];
  for (const T of TOOLS) {
    await pause();
    const g = new THREE.Group(); g.matrixAutoUpdate = false; bench.add(g); tools.push(g);
    solid(join([...T.blocks().map(({ line, holes, z }) => bar(line, ...z, { holes, bevel: 0.014 })), ...T.pins.map((p) => rod(p.r, p.z, ...p.at, 0.03))]), pla, g);
    if (T.dowels.length) solid(join(T.dowels.map((p) => rod(p.r, p.z, ...p.at, 0.02))), bright, g);
  }

  await pause();
  // The riveter: a steel table with a pin that the fixtures run on, and the tool above it.
  solid(join([rod(1.3, [0.62, TABLE], 0, 0, 0.03), rod(1.02, [0, 0.62], 0, 0, 0.02)]), turned, bench); contact(scene, 3.6, 3.6, [0, 0, 0], 0.55);
  const peg = solid(rod(0.1, [-0.3, 0.12], 0, 0, 0.02), bright, bench), ram = new THREE.Group(); bench.add(ram);
  solid(join([rod(0.1, [0, 0.42], 0, 0, 0.02), rod(0.2, [0.4, 0.9], 0, 0, 0.03)]), bright, ram); solid(rod(0.34, [0.86, 14], 0, 0, 0.04), dark, ram);
  const bolt = new THREE.Group(); bench.add(bolt);
  const hex = Array.from({ length: 6 }, (_, i) => [(BOLT / Math.cos(UP / 3)) * Math.cos((i * UP) / 1.5), (BOLT / Math.cos(UP / 3)) * Math.sin((i * UP) / 1.5)]);
  solid(join([bar(hex, 0.07, 0.6, { bevel: 0.03 }), rod(0.42, [0, 0.08], 0, 0, 0.015), ...[0, 1, 2].map((i) => bar([[0.09, -0.019], [0.2, -0.019], [0.2, 0.019], [0.09, 0.019]], 0.59, 0.622, { bevel: 0.006 }).rotateZ((i * UP) / 0.75 + UP / 3))]), paint('#cf9a34', 0.32, 0.95), bolt);

  const u = { p: { value: 0 }, a: { value: 0 } }, ink = new THREE.ShaderMaterial({ uniforms: u, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'attribute float run; varying float vRun; varying vec3 vC; void main() { vRun = run; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float p, a; varying float vRun; varying vec3 vC; void main() { if (vRun > p) discard; gl_FragColor = vec4(vC * (1.0 + 1.4 * smoothstep(p - 0.03, p, vRun) * step(p, 0.99)), a);\n#include <colorspace_fragment>\n}' });
  const lines = [['innerA', inner, -0.002], ['innerB', inner, 0.089], ['outerA', outer, -0.097], ['outerB', outer, 0.184]].map(([id, plate, z]) => { const m = new THREE.Mesh(marks(plate, z), ink); plates[id].add(m); return m; });

  // One camera move through all of it. Where a step ends, all of what has been built is in view.
  const T = (name, u = 1) => lerp(...when(name), u) / LENGTH;
  const path = track([
    [0, { at: [0, 1.2, 0], az: -20, el: 36, w: 8.8, h: 4.6 }],
    [T('split'), { at: [0.2, 3.5, 0], az: -38, el: 13, w: 9.6, h: 6.6 }],
    [T('spread'), { at: [0, 0.1, 0.2], az: -5, el: 61, w: 12.9, h: 13.6 }],
    [T('measure', 0.74), { at: [0, 0.1, 0.3], az: 3, el: 58, w: 12.6, h: 13.2 }],
    [T('short'), { at: [-0.1, 1.1, 0.5], az: -16, el: 38, w: 10.2, h: 6.6 }],
    [T('flip1'), { at: [0, 2.2, 0], az: -30, el: 29, w: 9.8, h: 6.4 }],
    [T('ram1', 0.5), { at: [1.3, 1.9, 0], az: -24, el: 33, w: 7.6, h: 5 }],
    [T('seat'), { at: [0, 2.1, 0.2], az: 2, el: 33, w: 9.8, h: 6.4 }],
    [T('long'), { at: [0, 2.1, 0], az: 16, el: 36, w: 9.4, h: 6.4 }],
    [T('flip2'), { at: [0, 2.3, 0], az: 27, el: 28, w: 9.6, h: 6.6 }],
    [T('plateB'), { at: [0.1, 2, 0.1], az: 17, el: 43, w: 9, h: 6 }],
    [T('jaw', 0.2), { at: [2, 2, 0.1], az: 12, el: 47, w: 5.4, h: 4.4 }],
    [T('pin'), { at: [2.4, 1.9, -0.2], az: -5, el: 53, w: 4.6, h: 4 }],
    [T('ram2', 0.25), { at: [1.3, 1.9, 0], az: -18, el: 40, w: 7.6, h: 5.2 }],
    [T('ram2', 0.9), { at: [-0.9, 1.9, 0], az: -27, el: 37, w: 8.2, h: 5 }],
    [T('off2', 0.7), { at: [0, 2.2, 0], az: -25, el: 34, w: 9.4, h: 6 }],
    [T('lay2'), { at: [0, 1.2, 0], az: -22, el: 36, w: 9, h: 5.6 }],
    [T('flip3'), { at: [-2.7, 2.2, 0.1], az: -12, el: 34, w: 10.6, h: 6.6 }],
    [T('ram3', 0.5), { at: [-0.4, 1.9, 0], az: 12, el: 40, w: 5.6, h: 4.4 }],
    [T('off3', 0.7), { at: [0, 2.3, 0], az: -14, el: 38, w: 9.4, h: 6 }],
    [T('lay3'), { at: [0, 1.2, 0], az: -20, el: 38, w: 9, h: 5.6 }],
    [T('spring', 0.5), { at: [-2.6, 1.3, -0.4], az: -44, el: 40, w: 8, h: 5 }],
    [T('spring'), { at: [-0.8, 1.2, -0.2], az: -30, el: 54, w: 8.6, h: 5.4 }],
    [T('flex'), { at: [-0.3, 1.2, 0.1], az: -12, el: 57, w: 8.8, h: 5.6 }],
    [T('down'), { at: [-0.3, 1.5, 0], az: 14, el: 50, w: 4.4, h: 3.6 }],
    [T('close'), { at: [-0.1, 1.3, 0.1], az: 24, el: 54, w: 3.4, h: 2.9 }],
    [1, { at: [-1.75, 1.1, 2.1], az: 34, el: 40, w: 9.2, h: 5.8 }],
  ]);

  // The intro begins close above the jaws and draws back.
  const come = track([
    [-INTRO, { at: [0, 1.4, 0], az: 8, el: 74, w: 2.5, h: 2.5 }],
    [-INTRO + 1.6, { at: [-0.1, 1.4, 0.1], az: -2, el: 66, w: 3, h: 2.9 }],
    [-INTRO + 4.2, { at: [-1.7, 1.4, 0.5], az: -22, el: 46, w: 9, h: 5.6 }],
    [-INTRO + 5.4, { at: [-0.7, 1.9, 0.1], az: -24, el: 38, w: 9.4, h: 5.6 }],
    [0, { at: [0, 1.2, 0], az: -20, el: 36, w: 8.8, h: 4.6 }],
  ]);
  const tail = new THREE.Vector3(), tm = new THREE.Matrix4(), seat = new THREE.Matrix4();
  return {
    scene, camera, turns: [0, 1], hint: 'Drag to rotate the view',
    update({ t, spin = 0 }) {
      const w = wrenchAt(t), pose = w.poses, clear = w.ghost > 0.001;
      if (glass.transparent !== clear) { glass.transparent = clear; glass.depthWrite = plates.outerA.castShadow = !clear; glass.needsUpdate = true; }
      glass.opacity = 1 - 0.8 * w.ghost;
      for (const id in plates) plates[id].matrix.copy(matrix(pose[id]));
      for (let i = 0; i < 6; i++) { jaws.setMatrixAt(i, matrix(pose[`jaw${i}`])); bores.setMatrixAt(i, M); pins.setMatrixAt(i, matrix(pose[`pin${i}`])); }
      // A rivet's tail starts as the end of its shank and spreads under the tool.
      const rivet = (mesh, id, i, n, from, long, dir) => { const s = w.set[id]; mesh.setMatrixAt(i, matrix(pose[id])); tail.set(lerp(0.046, 0.097, s), lerp(0.046, 0.097, s), lerp(long, 0.055, s)); tails.setMatrixAt(n, tm.copy(M).multiply(seat.makeRotationX(dir > 0 ? 0 : Math.PI).setPosition(0, 0, from * dir)).scale(tail)); };
      for (let i = 0; i < 5; i++) rivet(longs, `long${i}`, i, i, 0.183, 0.1, 1);
      for (let i = 0; i < 2; i++) { rivet(shorts, `short${i}`, i, 5 + i, 0.088, 0.1, -1); spacers.setMatrixAt(i, matrix(pose[`spacer${i}`])); }
      for (const o of [jaws, bores, pins, longs, shorts, tails, spacers]) o.instanceMatrix.needsUpdate = true;
      tools.forEach((g, k) => { const p = pose[`tool${k}`]; g.visible = Math.abs(p.x) < 13.9; g.matrix.copy(matrix(p)); });
      leaf.matrix.copy(matrix(w.spring)); spring.set(springLine(w.deg, w.spring.free, w.spring.out));
      peg.position.z = TABLE - 0.14 * (1 - w.peg); ram.position.z = w.ram; ram.visible = w.ram < TABLE + ALONG - 0.5;
      bolt.position.set(w.bolt.x, w.bolt.y, w.bolt.z); bolt.rotation.z = w.bolt.yaw;
      u.p.value = smooth(0.02, 0.62, w.measure) * 1.3; u.a.value = 1 - smooth(0.86, 1, w.measure); for (const m of lines) m.visible = w.measure > 0 && w.measure < 1;

      let note = '', sum = 0;
      for (const [a, b, s, name] of STATIONS) { const from = when(a)[0], to = when(b)[1]; if (w.c >= from) { const now = Math.round(sum + s * inv(from, to, w.c)); note = `${name}: ${now} s of ${TOTAL} s`; } sum += s; }
      if (w.c < when('inner')[0]) note = w.c < -2.3 ? 'Squeezing the handles closes six jaws on the bolt' : w.c > when('measure')[0] + 0.4 ? 'Tolerances: loose (green), medium (yellow), tight (red)' : w.c > when('lift')[0] ? 'Disassembling the wrench' : 'A spring reopens the jaws when released';
      if (w.c > when('flex')[0]) note = w.c > when('close')[0] ? 'Six jaws grip and turn the bolt' : w.c < when('over')[0] + 0.3 ? 'The spring returns the jaws to open' : 'Placing the wrench on the bolt';
      const shot = t < 0 ? come(t * INTRO) : path(t);
      shot.az -= (spin * 180) / Math.PI;
      return { shot, note, still: 'all of it' };
    },
  };
}
