// Cylinder 2, Formula SAE: a tuft test. A carbon rear wing hangs in a wind tunnel whose wall is
// covered in yarn. The fan starts and every tuft shows where the air goes, following a flow that is
// worked out for the wing itself. Set too steep, the air lets go of the wing and the yarn flutters.
import * as THREE from 'three';
import { bar, rounded } from '../geometry.js';
import { box, cyl } from '../toy.js';
import { lerp, inv, smooth, damp, seeded, clamp } from '../kit.js';
import { stage, paint, solid, drawn, join, track, pause } from './stage.js';

const NEAR = 1.75, FAR = -1.95, WALL = -2.35;            // the wing reaches from FAR to NEAR, the wall is behind it
// Main plane, two flaps and the small duplex wing above them, placed as in the team's own simulation: chord,
// camber, thickness, angle, leading edge. The wing turns about 0, 0.
const PARTS = [{ c: 1.62, m: 0.1, th: 0.125, a: 0.01, x: -1.47, y: -0.36 }, { c: 1.06, m: 0.085, th: 0.1, a: 0.28, x: 0.027, y: -0.237 }, { c: 0.606, m: 0.07, th: 0.1, a: 0.758, x: 0.983, y: 0.087 }, { c: 0.564, m: 0.07, th: 0.13, a: 0.068, x: -0.799, y: 0.604 }];

// What each part of the text shows: the air on the underside, then around the whole section as in the
// simulation; the carbon from close up; the wing set too steep, and turned back.
export const steps = [[[0.2, 3], [0.4, 3]], [[0.56, 2.8]], [[0.78, 3.4], [1, 3.2]]];

// A point on an element. side -1 is the lower surface, where a race car's wing does its work.
function skin({ c, m, th, a, x, y }, u, side) {
  const half = 5 * th * c * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4), px = u * c, py = -4 * m * c * u * (1 - u) + side * half;
  return [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)];
}

// ---- The air. Each element is a row of small vortices, just strong enough that no air goes
// through it. The answer for any angle is a mix of the answers for wind from the front and from below.
const PANELS = [8, 5, 4, 3], COUNT = PANELS.reduce((a, b) => a + b);
function solveFlow() {
  const v = [], c = [];
  PARTS.forEach((p, k) => { const n = PANELS[k], q = Array.from({ length: n + 1 }, (_, i) => skin(p, i / n, 0)); for (let i = 0; i < n; i++) { const [a, b] = [q[i], q[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), on = (s) => [lerp(a[0], b[0], s), lerp(a[1], b[1], s)]; v.push(on(0.25)); c.push({ at: on(0.75), n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] }); } });
  const rows = c.map(({ at, n }) => [...v.map(([x, y]) => { const dx = at[0] - x, dy = at[1] - y, r = (dx * dx + dy * dy) * Math.PI * 2; return (-dy * n[0] + dx * n[1]) / r; }), -n[0], -n[1]]);
  for (let i = 0; i < COUNT; i++) {
    let best = i; for (let j = i + 1; j < COUNT; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[best][i])) best = j;
    [rows[i], rows[best]] = [rows[best], rows[i]];
    for (let j = 0; j < COUNT; j++) if (j !== i) { const f = rows[j][i] / rows[i][i]; for (let k = i; k < COUNT + 2; k++) rows[j][k] -= f * rows[i][k]; }
  }
  return v.map(([x, y], i) => ({ x, y, front: rows[i][COUNT] / rows[i][i], below: rows[i][COUNT + 1] / rows[i][i] }));
}

const YARN = /* glsl */`
  attribute vec3 root; attribute float seed; varying float s, side, speed;
  uniform float time, air, loose, turn; uniform vec3 swirl[${COUNT}]; uniform vec3 eye, ray; uniform vec2 push; uniform float gust;
  float hum(float f, float p) { return sin(time * f + seed * 61.0 + p) * 0.6 + sin(time * f * 1.73 + seed * 23.0 + p * 1.4) * 0.4; }
  // How much of the visitor's cursor a point feels, and which way round it is pushed.
  float touch(vec3 p, out vec2 way) { vec3 q = p - eye, r = q - ray * dot(q, ray); way = vec2(-r.y, r.x) * 2.6 + push; return gust * exp(-dot(r, r) * 2.6); }
  // A thread as a curve: a leaves the surface, b is where the free end points.
  vec3 thread(float k, vec3 at, vec3 a, vec3 b, float len) { return at + len * (a * k * (1.0 - 0.5 * k) + b * 0.5 * k * k); }
  void draw(vec3 at, vec3 a, vec3 b, float len, float wide) {
    vec4 p = modelViewMatrix * vec4(thread(position.x, at, a, b, len), 1.0), q = modelViewMatrix * vec4(thread(position.x + 0.05, at, a, b, len), 1.0);
    vec2 d = normalize(q.xy - p.xy + vec2(1e-5)); p.xy += vec2(-d.y, d.x) * position.y * wide * (1.0 - 0.35 * position.x * position.x); s = position.x; side = position.y;
    gl_Position = projectionMatrix * p;
  }`;
const WOOL = /* glsl */`varying float s, side, speed; uniform float dark;
  void main() {
    vec3 col = mix(vec3(0.16, 0.03, 0.36), vec3(0.72, 0.0, 0.24), smoothstep(0.35, 0.95, speed)); col = mix(col, vec3(1.0, 0.12, 0.3), smoothstep(1.05, 1.9, speed));
    col *= 0.62 + 0.55 * (1.0 - side * side) + 0.12 * sin(s * 34.0 + side * 2.2);
    if (dark > 0.5) { gl_FragColor = vec4(0.05, 0.08, 0.1, 0.17 * (1.0 - side * side)); return; }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export default async function tufts(ctx) {
  const { scene, camera, sun, ground } = stage(ctx, { wall: '#cfd8dd', glow: '#f4f8f9', base: '#bccad1', mirror: '#e8eef1', floor: -3.2, lamp: [-3.5, 6.5, 8], reach: 5, shade: 0.16, power: 2.7 });
  await pause();
  ground.visible = false;
  const wing = new THREE.Group(), rand = seeded(11); scene.add(wing);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.ShadowMaterial({ opacity: 0.2 })); back.position.z = WALL; back.receiveShadow = true; scene.add(back);

  // Woven carbon: every strand is a small bump, so the weave catches the light as the wing turns.
  const weave = drawn(128, 128, (g, w) => {
    const im = g.createImageData(w, w), n = 4, cell = w / n;
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = Math.floor(x / cell), j = Math.floor(y / cell), over = (i + j) % 4 < 2, u = (over ? (x % cell) / cell : (y % cell) / cell) * 2 - 1, k = (y * w + x) * 4; im.data.set([128 + (over ? u * 92 : 0), 128 - (over ? 0 : u * 92), 235, 255], k); }
    g.putImageData(im, 0, 0);
  }, [13, 13]); weave.colorSpace = THREE.NoColorSpace;
  const carbon = (more) => paint('#1b1f22', 0.3, 0.55, { normalMap: weave, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 0.9, ...more }), black = carbon(), clear = carbon({ transparent: true }), purple = paint('#3f1d7a', 0.35, 0.1, { transparent: true }), steel = paint('#c4ccd1', 0.24, 1);
  const U = Array.from({ length: 29 }, (_, i) => (1 - Math.cos((i / 28) * Math.PI)) / 2);
  const outline = (p) => [...U.map((u) => skin(p, u, -1)), ...U.slice(1, -1).reverse().map((u) => skin(p, u, 1))];
  for (const p of PARTS) solid(bar(outline(p), FAR, NEAR), black, wing);
  // Behind the glass the ends of all four elements show up white, as they do in the simulation.
  const cut = new THREE.Mesh(join(PARTS.map((p) => bar(outline(p), NEAR, NEAR + 0.004))), new THREE.MeshBasicMaterial({ color: '#f7fafb', transparent: true, opacity: 0 })); wing.add(cut);
  // End plates, which reach well below the wing. The near one turns to glass when the camera looks along
  // the wing.
  const plate = rounded([[-1.16, -1.19, 0.14], [1.24, -1.19, 0.14], [1.64, -0.74, 0.12], [1.64, 0.94, 0.12], [-1.1, 0.94, 0.16], [-1.79, 0.3, 0.16], [-1.79, -0.62, 0.14]], 0, true, 6), stripe = rounded([[-1.72, -0.5, 0.02], [-1.72, -0.34, 0.02], [0.1, 0.44, 0.05], [1.6, 0.44, 0.02], [1.6, 0.31, 0.02], [0.13, 0.31, 0.05]], 0);
  solid(bar(plate, -0.03, 0.03, { bevel: 0.01 }), black, wing, [0, 0, FAR]);
  const front = solid(bar(plate, -0.03, 0.03, { bevel: 0.01 }), clear, wing, [0, 0, NEAR]), band = solid(bar(stripe, 0.03, 0.036), purple, wing, [0, 0, NEAR]); front.renderOrder = 4; band.renderOrder = 5; band.castShadow = false;
  // The car's number.
  const number = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshStandardMaterial({ map: drawn(256, 128, (g) => { g.fillStyle = '#eef2f4'; g.font = '800 condensed 128px Anybody, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('112', 128, 70); }), roughness: 0.5, transparent: true, depthWrite: false })); number.position.set(1.05, 0.7, NEAR + 0.045); number.renderOrder = 5; wing.add(number);
  const pen = new THREE.LineBasicMaterial({ color: '#10212a', transparent: true, opacity: 0 });
  for (const [line, z] of [[plate, 0.032], ...PARTS.map((p) => [outline(p), 0.008])]) wing.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(line.map(([x, y]) => new THREE.Vector3(x, y, NEAR + z))), pen));
  // Two struts from the ceiling, behind the duplex wing, with the hinge the wing turns about.
  for (const z of [-0.95, 0.75]) {
    solid(bar(rounded([[-0.14, -0.015, 0.04], [-0.04, 0.045, 0.04], [0.07, 0.04, 0.04], [0.17, 0, 0.02], [0.07, -0.04, 0.04], [-0.04, -0.045, 0.04]], 0), 0, 7).rotateX(-Math.PI / 2), steel, scene, [0, -0.01, z]);
    solid(bar(rounded([[-0.74, -0.52, 0.03], [-0.12, -0.44, 0.03], [0.1, -0.02, 0.07], [-0.02, 0.1, 0.07], [-0.13, 0.04, 0.05]], 0), -0.05, 0.05, { bevel: 0.01 }), black, wing, [0, 0, z]);
    solid(cyl(0.055, 0.2, { seg: 20 }).rotateX(Math.PI / 2), steel, wing, [0, 0, z]);
  }

  // The scale on the wall that shows how far the wing is turned.
  const dial = (draw) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: drawn(1024, 1024, (g) => { g.translate(512, 512); g.strokeStyle = g.fillStyle = '#5d7480'; g.lineWidth = 3; draw(g); }), transparent: true, opacity: 0.55, depthWrite: false })); m.position.z = WALL + 0.005; scene.add(m); return m; };
  dial((g) => { g.beginPath(); g.arc(0, 0, 432, 0, 7); g.stroke(); for (let d = -30; d <= 30; d += 2) { const a = (d * Math.PI) / 180, l = d % 10 ? 18 : 40; for (const w of [0, Math.PI]) { g.save(); g.rotate(w - a); g.fillRect(436, -1.5, l, 3); g.restore(); } } });
  const needle = dial((g) => { g.beginPath(); g.arc(0, 0, 422, 0, 7); g.stroke(); g.fillStyle = '#d8255c'; for (const w of [0, Math.PI]) { g.save(); g.rotate(w); g.beginPath(); g.moveTo(420, 0); g.lineTo(384, -14); g.lineTo(384, 14); g.fill(); g.restore(); } });

  await pause();
  // ---- Yarn
  const swirl = Array.from({ length: COUNT }, () => new THREE.Vector3()), flow = solveFlow();
  const u = { time: { value: 0 }, air: { value: 0 }, loose: { value: 0 }, turn: { value: 0 }, swirl: { value: swirl }, eye: { value: new THREE.Vector3() }, ray: { value: new THREE.Vector3(0, 0, -1) }, push: { value: new THREE.Vector2() }, gust: { value: 0 }, dark: { value: 0 } };
  const strand = (S, list) => {
    const g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let i = 0; i < S; i++) { pos.push(i / (S - 1), -1, 0, i / (S - 1), 0, 0, i / (S - 1), 1, 0); if (i) { const b = i * 3; idx.push(b - 3, b - 2, b, b - 2, b + 1, b, b - 2, b - 1, b + 1, b - 1, b + 2, b + 1); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    for (const [name, data, n] of list) { g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), n)); g.instanceCount = data.length / n; }
    return g;
  };
  const yarn = (g, vertex, parent, more) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...u, ...more }, side: THREE.DoubleSide, transparent: !!more, depthWrite: !more, vertexShader: YARN + vertex, fragmentShader: WOOL })); m.frustumCulled = false; parent.add(m); return m; };

  // On the wall: each tuft points along the air at its own spot.
  const spots = [], seeds = []; for (let j = 0; j < 33; j++) for (let i = 0; i < 62; i++) { spots.push((i - 23 + (j % 2) * 0.5) * 0.265 + (rand() - 0.5) * 0.03, (j - 15) * 0.245 + (rand() - 0.5) * 0.03, WALL + 0.012); seeds.push(rand()); }
  const grid = strand(7, [['root', spots, 3], ['seed', seeds, 1]]), wallYarn = `
    uniform float shadow;
    void main() {
      vec2 v = vec2(1.0, 0.0), way; for (int i = 0; i < ${COUNT}; i++) { vec2 r = root.xy - swirl[i].xy; v += swirl[i].z / 6.2832 * vec2(-r.y, r.x) / (dot(r, r) + 0.03); }
      // Behind a stalled wing the air tumbles.
      float c = cos(turn), n = sin(turn); vec2 q = root.xy - vec2(0.2 * c, 0.2 * n); q = vec2(q.x * 0.985 + q.y * 0.17, q.y * 0.985 - q.x * 0.17);
      float wake = loose * smoothstep(-0.5, 0.7, q.x) * exp(-pow((q.y + 0.1) / (0.42 + 0.2 * max(q.x, 0.0)), 2.0)) * (1.0 - 0.6 * smoothstep(2.0, 6.0, q.x));
      v *= air * (1.0 - 0.72 * wake); float felt = touch(root, way); v += way * felt; speed = length(v);
      float restless = 0.07 + 0.1 * (1.0 - air) * air * 8.0 + 1.9 * wake + 0.5 * felt, base = atan(v.y, v.x + 1e-4);
      float a1 = base + restless * 0.55 * hum(4.0 + 5.0 * air, 0.0), a2 = base + restless * hum(4.0 + 5.0 * air, -1.3), pull = dot(v, v) * 3.4;
      vec2 d1 = normalize(vec2(cos(a1), sin(a1)) * pull + vec2(0.0, -0.32)), d2 = normalize(vec2(cos(a2), sin(a2)) * pull + vec2(0.012 * hum(1.3, 2.0), -0.32));
      float near = smoothstep(-3.8, -2.5, root.y) * smoothstep(4.4, 3.2, root.y) * smoothstep(-6.2, -5.2, root.x); // the field thins out towards its edges
      vec3 at = root + shadow * vec3(0.022, -0.03, -0.008); draw(at, vec3(d1, 0.12 - shadow * 0.1), vec3(d2, 0.02), 0.2 * near, 0.0125 * near);
    }`;
  yarn(grid, wallYarn, scene, { shadow: { value: 1 }, dark: { value: 1 } }).renderOrder = 1; yarn(grid, wallYarn.replace('uniform float shadow;', 'const float shadow = 0.0;'), scene);

  // On the wing's lower surface, held down with tape.
  const roots = [], along = [], out = [], info = [], seeds2 = [], tape = [];
  PARTS.forEach((p, k) => { const cols = [6, 4, 2, 2][k]; for (let i = 0; i < cols; i++) for (let j = 0; j < 17; j++) {
    const at = lerp(0.07, [0.86, 0.78, 0.5, 0.5][k], i / (cols - 1)), a = skin(p, at, -1), b = skin(p, at + 0.02, -1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], z = lerp(FAR + 0.16, NEAR - 0.16, (j + (i % 2) * 0.5) / 16.5);
    roots.push(a[0], a[1], z); along.push(d[0], d[1], 0); out.push(d[1], -d[0], 0); info.push([at * 0.75, 0.78 + at * 0.2, 1, -0.2][k]); seeds2.push(rand()); tape.push([a, d, z]);
  } });
  yarn(strand(9, [['root', roots, 3], ['along', along, 3], ['away', out, 3], ['late', info, 1], ['seed', seeds2, 1]]), `
    attribute vec3 along, away; attribute float late;
    void main() {
      vec2 way; float felt = touch((modelMatrix * vec4(root, 1.0)).xyz, way), wild = smoothstep(0.0, 0.3, loose * 1.32 - (1.0 - late)); wild = max(wild, felt * 0.8);
      vec3 across = cross(away, along), down = vec3(-sin(turn), -cos(turn), 0.0); speed = air * mix(1.35, 0.45, wild) + felt * 0.4;
      float restless = mix(0.13, 2.5, wild), f = mix(9.0, 6.5, wild), a1 = restless * 0.6 * hum(f, 0.0), a2 = restless * hum(f, -1.4), lift1 = 0.06 + wild * (0.5 + 0.5 * hum(5.0, 1.0)), lift2 = 0.02 + wild * (0.4 + 0.7 * hum(6.0, 2.5));
      vec3 d1 = along * cos(a1) + across * sin(a1) + away * lift1, d2 = along * cos(a2) + across * sin(a2) + away * lift2; float pull = air * air * 3.4;
      draw(root + away * 0.012, normalize(d1 * pull + down * 0.35), normalize(d2 * pull + down * 0.4 + across * 0.02 * hum(1.2, 0.0)), 0.27, 0.0165);
    }`, wing);
  const strips = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.07), paint('#e9edef', 0.6, 0, { side: THREE.DoubleSide, transparent: true, opacity: 0.8 }), tape.length), M = new THREE.Matrix4();
  tape.forEach(([a, d, z], i) => { M.makeBasis(new THREE.Vector3(d[0], d[1], 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(d[1], -d[0], 0)).setPosition(a[0] + d[1] * 0.007, a[1] - d[0] * 0.007, z); strips.setMatrixAt(i, M); }); wing.add(strips);

  const path = track([
    [0, { at: [-0.1, -0.1, 0], az: -38, el: 11, w: 6, h: 4.8 }],
    [0.1, { at: [0, -0.1, 0], az: 8, el: -10, w: 5.9, h: 4.6 }],
    [0.2, { at: [0, -0.1, -0.1], az: 45, el: -20, w: 5.2, h: 4 }],
    [0.4, { at: [-0.05, -0.05, -1], az: 5, el: -1, w: 5.2, h: 4.4 }],
    [0.56, { at: [0.7, 0, 1.2], az: 27, el: -21, w: 2.6, h: 2.5 }],
    [0.78, { at: [0.15, -0.1, 0], az: 42, el: -16, w: 5.6, h: 4.2 }],
    [0.9, { at: [0, -0.1, 0], az: 5, el: -14, w: 6, h: 4.7 }],
    [1, { at: [-0.1, -0.1, 0], az: -33, el: -13, w: 6.2, h: 5 }],
  ]);
  const P = new THREE.Vector3(), before = new THREE.Vector2(), last = new THREE.Vector2(); let wind = 0, stir = 0;
  return {
    scene, camera, stir: true, hint: 'Stir the air with your cursor',
    update({ t, time, dt, mouse, open = 1 }) {
      // The fan starts as soon as there is something to see; steeper and back again by scrolling.
      wind = damp(wind, open > 0.45 || t > 0.02 ? 1 : 0, wind < 0.3 ? 0.9 : 1.6, dt); if (t > 0.05) wind = Math.max(wind, smooth(0.05, 0.12, t));
      const tilt = 0.06 + 0.1 * smooth(0.05, 0.19, t) + 0.24 * smooth(0.6, 0.75, t) - 0.3 * smooth(0.8, 0.95, t), stall = smooth(0.2, 0.36, tilt);
      wing.rotation.z = needle.rotation.z = tilt; u.time.value = time % 900; u.air.value = wind; u.loose.value = stall; u.turn.value = tilt;
      const c = Math.cos(tilt), n = Math.sin(tilt), grip = 1 - 0.45 * stall; flow.forEach((f, i) => swirl[i].set(f.x * c - f.y * n, f.x * n + f.y * c, (f.front * c - f.below * n) * grip));

      // The visitor's cursor stirs the air where it points.
      last.set(mouse.x, -mouse.y); const vx = (last.x - before.x) / Math.max(dt, 0.004), vy = (last.y - before.y) / Math.max(dt, 0.004); before.copy(last);
      stir = Math.min(1, damp(stir, 0, 1.1, dt) + Math.hypot(vx, vy) * dt * 1.6); u.gust.value = stir * 1.25; u.push.value.set(damp(u.push.value.x, clamp(vx, -3, 3) * 0.5, 6, dt), damp(u.push.value.y, clamp(vy, -3, 3) * 0.5, 6, dt));
      P.set(last.x, last.y, 0.5).unproject(camera).sub(camera.position).normalize(); u.eye.value.copy(camera.position); u.ray.value.copy(P);

      const glass = smooth(0.24, 0.34, t) - smooth(0.41, 0.5, t); clear.opacity = purple.opacity = number.material.opacity = lerp(1, 0.07, glass); clear.depthWrite = glass < 0.5; front.castShadow = glass < 0.5; pen.opacity = 0.7 * glass; cut.material.opacity = glass; cut.visible = glass > 0;
      const note = wind < 0.5 ? 'Fan off' : t < 0.12 ? 'Every tuft shows which way the air goes' : t < 0.3 ? 'Air sticks to the underside and pulls the car down' : t < 0.44 ? 'All four elements work together' : t < 0.6 ? 'Carbon fibre' : stall < 0.35 && t < 0.79 ? 'Turning the wing steeper' : t < 0.88 ? 'Too steep: the air lets go' : 'Turned back, it sticks again';
      return { shot: path(t), note };
    },
  };
}
