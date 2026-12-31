// Cylinder 2, Formula SAE: a tuft test. The fan at the end of a wind tunnel starts and draws in the air. One
// tuft of yarn after another lifts off the wall, and the camera goes along with them to a carbon rear wing.
// There the yarn shows where the air goes, following a flow that is worked out for the wing itself. Set too
// steep, the air lets go of the wing and the yarn flutters.
import * as THREE from 'three';
import { bar, rounded } from '../geometry.js';
import { cyl, lathe, box } from '../toy.js';
import { lerp, smooth, damp, seeded, clamp, inv } from '../kit.js';
import { stage, paint, solid, drawn, painted, join, track, pause } from './stage.js';

const NEAR = 1.75, FAR = -1.95, WALL = -2.35;            // the wing reaches from FAR to NEAR, the wall is behind it
// Main plane, two flaps and the small duplex wing above them, placed as in the team's own simulation: chord,
// camber, thickness, angle, leading edge. The wing turns about 0, 0.
const PARTS = [{ c: 1.62, m: 0.1, th: 0.125, a: 0.01, x: -1.47, y: -0.36 }, { c: 1.06, m: 0.085, th: 0.1, a: 0.28, x: 0.027, y: -0.237 }, { c: 0.606, m: 0.07, th: 0.1, a: 0.758, x: 0.983, y: 0.087 }, { c: 0.564, m: 0.07, th: 0.13, a: 0.068, x: -0.799, y: 0.604 }];

// What each part of the text shows: the air on the underside, then around the whole section as in the
// simulation; the carbon from close up; the wing set too steep, and turned back.
export const intro = 4.8, steps = [[[0.2, 2.5, 'the aerodynamics subteam'], [0.4, 2.4, 'many 2D and 3D simulations']], [[0.56, 5, 'lay up carbon fibre']], [[0.78, 2.8, 'designing validation equipment, tests'], [1, 2.7, 'the desired lift and drag values']]];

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

// ---- The fan: twisted blades of laminated wood, as in large wind tunnels, in a round opening at the end.
const OPEN = 2.12, HUB = 0.56;
function blades(n) {
  const U = [0, 0.03, 0.12, 0.27, 0.45, 0.63, 0.81, 1], rows = 12, pos = [], col = [], idx = [], wood = ['#c69055', '#a8713c', '#d2a06a', '#b57f49'].map((c) => new THREE.Color(c)), white = new THREE.Color('#eef2f4');
  const g = new THREE.BufferGeometry(), at = [];
  for (let i = 0; i < rows; i++) {
    const k = i / (rows - 1), r = lerp(HUB - 0.03, OPEN - 0.05, k), a = lerp(1.02, 0.4, k ** 0.7), p = { c: 0.5 + 0.34 * Math.sin(Math.PI * (0.16 + 0.62 * k)), m: 0.05, th: lerp(0.17, 0.075, k), a: 0, x: 0, y: 0 };
    for (const [u, side] of [...U.map((u) => [u, -1]), ...U.slice(1, -1).reverse().map((u) => [u, 1])]) { const [x, y] = skin(p, u, side), s = x - p.c * 0.42, turn = (s * Math.cos(a) - y * Math.sin(a)) / r; pos.push(r * Math.sin(turn), r * Math.cos(turn), -s * Math.sin(a) - y * Math.cos(a)); at.push(k); }
  }
  const m = pos.length / 3 / rows;
  for (let i = 1; i < rows; i++) for (let j = 0; j < m; j++) { const a = (i - 1) * m + j, b = (i - 1) * m + ((j + 1) % m); idx.push(a, a + m, b, b, a + m, b + m); }
  for (let j = 1; j < m - 1; j++) { const a = (rows - 1) * m; idx.push(a, a + j + 1, a + j); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Every strip of wood has its own shade, the tips are painted.
  const one = g.toNonIndexed(), count = one.attributes.position.count; for (let i = 0; i < count; i++) { const j = Math.floor(i / 6), c = at[idx[i - (i % 3)]] > 0.86 ? white : wood[Math.min(j % m, m - 1 - (j % m)) % wood.length]; col.push(c.r, c.g, c.b); }
  one.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const all = new THREE.BufferGeometry(); for (const name of ['position', 'normal', 'color']) { const list = []; for (let i = 0; i < n; i++) list.push(...(name === 'color' ? one : one.clone().rotateZ((i * Math.PI * 2) / n)).attributes[name].array); all.setAttribute(name, new THREE.Float32BufferAttribute(list, 3)); }
  return all;
}

const YARN = /* glsl */`
  attribute vec3 root; attribute float seed; varying float s, side, speed;
  uniform float time, air, loose, turn, start; uniform vec3 swirl[${COUNT}]; uniform vec3 eye, ray; uniform vec2 push; uniform float gust;
  float hum(float f, float p) { return sin(time * f + seed * 61.0 + p) * 0.6 + sin(time * f * 1.73 + seed * 23.0 + p * 1.4) * 0.4; }
  float flap(float p, float wild) { return mix(hum(9.0, p), hum(6.5, p), wild); }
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
  const { scene, camera, ground, sun } = stage(ctx, { wall: '#cfd8dd', glow: '#f4f8f9', base: '#bccad1', mirror: '#e8eef1', floor: -3.2, lamp: [-3.5, 6.5, 8], reach: 5, shade: 0.16, power: 2.7 });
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
  const carbon = (more) => paint('#1b1f22', 0.3, 0.55, { normalMap: weave, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 0.9, ...more }), black = carbon(), clear = carbon({ transparent: true }), purple = paint('#3f1d7a', 0.35, 0.1, { transparent: true }), purple2 = () => paint('#4a2590', 0.3, 0.15), steel = paint('#c4ccd1', 0.24, 1);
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
  // What the end plates are made of: four layers of woven carbon fibre, each turned by 45 degrees against the
  // one below. One yarn in eight is coloured, so that the direction of every layer can be seen. In the picture
  // of the weave, red says which of the two directions is on top, green how light it is, blue which yarn has colour.
  const twill = drawn(256, 256, (g, w) => {
    const im = g.createImageData(w, w), cell = w / 8, streak = Array.from({ length: w }, () => 0.8 + 0.2 * rand());
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = Math.floor(x / cell), j = Math.floor(y / cell), m = (i + j) % 4, warp = m < 2, fx = x / cell - i, fy = y / cell - j, along = warp ? (m + fx) / 2 : (m - 2 + fy) / 2, across = (warp ? fy : fx) * 2 - 1;
      im.data.set([warp ? 255 : 0, 255 * (1 - Math.abs(across) ** 3.4) * (0.4 + 0.6 * Math.sin(Math.PI * along) ** 0.5) * streak[warp ? y : x], warp && j === 3 ? 255 : 0, 255], (y * w + x) * 4);
    }
    g.putImageData(im, 0, 0);
  }, [1, 1]); twill.colorSpace = THREE.NoColorSpace;
  // As long as they are shown apart, every layer is cut a step shorter than the one below.
  const PLIES = 4, THIN = 0.012, whole = { value: 0 }, cloth = paint('#ffffff', 0.5, 0.1), plies = new THREE.InstancedMesh(bar(plate, 0, THIN), cloth, PLIES); plies.frustumCulled = false; plies.receiveShadow = true; wing.add(plies);
  cloth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { twill: { value: twill }, whole });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWeave; varying vec3 vWarp, vWeft; varying float vCut; uniform float whole;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vCut = position.x + 0.22 * position.y + 1.86 - 0.86 * float(gl_InstanceID) + 4.4 * whole;
      float turned = 0.785398 * float(gl_InstanceID); vec2 way = vec2(cos(turned), sin(turned)); vWeave = vec2(dot(position.xy, way), dot(position.xy, vec2(-way.y, way.x))) * 1.75;
      vWarp = normalMatrix * mat3(instanceMatrix) * vec3(way, 0.0); vWeft = normalMatrix * mat3(instanceMatrix) * vec3(-way.y, way.x, 0.0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWeave; varying vec3 vWarp, vWeft; varying float vCut; uniform sampler2D twill;')
      .replace('#include <map_fragment>', 'if (vCut < 0.0) discard; vec4 yarn = texture2D(twill, vWeave); diffuseColor.rgb = mix(mix(vec3(0.011, 0.013, 0.016), vec3(0.03, 0.034, 0.039), yarn.r) * (0.35 + yarn.g), vec3(1.0, 0.36, 0.05) * (0.35 + 0.65 * yarn.g), yarn.b) + 0.16 * smoothstep(0.022, 0.012, vCut);')
      // Fibres shine across their own direction, which makes the two directions of the weave look different.
      .replace('#include <opaque_fragment>', `vec3 half1 = normalize(normalize(vViewPosition) + directionalLights[0].direction); float along = dot(half1, normalize(mix(vWeft, vWarp, yarn.r)));
        outgoingLight += vec3(0.17, 0.185, 0.21) * pow(max(0.0, 1.0 - along * along), 9.0) * yarn.g * (1.0 - yarn.b);
        #include <opaque_fragment>`);
  };
  const pen = new THREE.LineBasicMaterial({ color: '#10212a', transparent: true, opacity: 0 });
  for (const [line, z] of [[plate, 0.032], ...PARTS.map((p) => [outline(p), 0.008])]) wing.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(line.map(([x, y]) => new THREE.Vector3(x, y, NEAR + z))), pen));
  // Two struts from the ceiling, behind the duplex wing, with the hinge the wing turns about.
  for (const z of [-0.95, 0.75]) {
    solid(bar(rounded([[-0.14, -0.015, 0.04], [-0.04, 0.045, 0.04], [0.07, 0.04, 0.04], [0.17, 0, 0.02], [0.07, -0.04, 0.04], [-0.04, -0.045, 0.04]], 0), 0, 7).rotateX(-Math.PI / 2), steel, scene, [0, -0.01, z]);
    solid(bar(rounded([[-0.74, -0.52, 0.03], [-0.12, -0.44, 0.03], [0.1, -0.02, 0.07], [-0.02, 0.1, 0.07], [-0.13, 0.04, 0.05]], 0), -0.05, 0.05, { bevel: 0.01 }), black, wing, [0, 0, z]);
    solid(cyl(0.055, 0.2, { seg: 20 }).rotateX(Math.PI / 2), steel, wing, [0, 0, z]);
  }

  // The scale on the wall that shows how far the wing is turned.
  const dial = async (draw) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: await painted(1024, 1024, (g) => { g.translate(512, 512); g.strokeStyle = g.fillStyle = '#5d7480'; g.lineWidth = 3; draw(g); }), transparent: true, opacity: 0.55, depthWrite: false })); m.position.z = WALL + 0.005; scene.add(m); return m; };
  await dial((g) => { g.beginPath(); g.arc(0, 0, 432, 0, 7); g.stroke(); for (let d = -30; d <= 30; d += 2) { const a = (d * Math.PI) / 180, l = d % 10 ? 18 : 40; for (const w of [0, Math.PI]) { g.save(); g.rotate(w - a); g.fillRect(436, -1.5, l, 3); g.restore(); } } });
  const needle = await dial((g) => { g.beginPath(); g.arc(0, 0, 422, 0, 7); g.stroke(); g.fillStyle = '#d8255c'; for (const w of [0, Math.PI]) { g.save(); g.rotate(w); g.beginPath(); g.moveTo(420, 0); g.lineTo(384, -14); g.lineTo(384, 14); g.fill(); g.restore(); } });

  await pause();
  // The end of the tunnel with the fan, seen the way the air goes: z points against the wind.
  const end = new THREE.Group(), rotor = new THREE.Group(), pale = paint('#dfe7eb', 0.5, 0.05), dark = paint('#2a343a', 0.7, 0.2); end.position.x = 10.35; end.rotation.y = -Math.PI / 2; scene.add(end); end.add(rotor); rotor.position.z = -0.42;
  const ring = (r, n) => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * Math.PI * 2), r * Math.sin((i / n) * Math.PI * 2)]), turned = (points, n = 64) => lathe(points, n).rotateX(Math.PI / 2);
  solid(bar(rounded([[WALL, -3.5, 0.02], [2.7, -3.5, 0.4], [2.7, 3.9, 0.4], [WALL, 3.9, 0.02]], 0, true, 8), -0.16, 0, { bevel: 0.015, holes: [ring(OPEN + 0.12, 72)] }), pale, end);
  solid(turned([[OPEN + 0.22, -0.01], [OPEN + 0.21, 0.05], [OPEN + 0.15, 0.085], [OPEN + 0.08, 0.075], [OPEN + 0.025, 0.01], [OPEN, -0.1], [OPEN, -0.2]], 96), purple2(), end);
  solid(turned([[OPEN, -0.2], [OPEN, -1.7], [0, -1.7]], 72), dark, end); solid(turned([[OPEN + 0.1, -1.8], [OPEN + 0.1, -0.16]], 72), pale, end);
  solid(join([...ring(OPEN + 0.42, 16).filter(([x]) => x > WALL + 0.1).map(([x, y]) => cyl(0.045, 0.05, { seg: 6 }).rotateX(Math.PI / 2).translate(x, y, 0.02))]), steel, end);
  solid(join([turned([[HUB, -1.7], [HUB, -0.75], [HUB - 0.08, -0.72], [0, -0.72]], 40), ...[0, 1, 2, 3, 4].map((i) => box(0.05, OPEN - HUB, 0.5, 0.02).translate(0, (OPEN + HUB) / 2, -1.25).rotateZ((i * Math.PI * 2) / 5))]), dark, end);
  const NOSE = Array.from({ length: 15 }, (_, i) => { const k = i / 14; return [HUB * Math.sqrt(1 - k ** 1.8), 0.2 + 0.72 * k]; });
  solid(turned([[HUB - 0.06, -0.27], [HUB, -0.24], [HUB, 0.2], ...NOSE.slice(1)], 48), purple2(), rotor);
  solid(blades(8), paint('#ffffff', 0.42, 0, { vertexColors: true }), rotor);
  // A white spiral on the nose, as on a jet engine, shows from afar that it turns.
  const line = new THREE.BufferGeometry(), curl = [], tie = [];
  for (let i = 0; i <= 72; i++) { const k = i / 72, a = k * 6.6, w = 0.055 * Math.min(1, k * 5, (1 - k) * 4); for (const q of [k * 0.93 - w, k * 0.93 + w]) { const h = clamp(q, 0, 0.995), r = HUB * Math.sqrt(1 - h ** 1.8) + 0.007; curl.push(r * Math.cos(a), r * Math.sin(a), 0.207 + 0.72 * h); } if (i) tie.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); }
  line.setAttribute('position', new THREE.Float32BufferAttribute(curl, 3)); line.setIndex(tie); line.computeVertexNormals(); solid(line, pale, rotor);

  await pause();
  // ---- Yarn
  const swirl = Array.from({ length: COUNT }, () => new THREE.Vector3()), flow = solveFlow();
  const u = { time: { value: 0 }, air: { value: 0 }, loose: { value: 0 }, turn: { value: 0 }, swirl: { value: swirl }, eye: { value: new THREE.Vector3() }, ray: { value: new THREE.Vector3(0, 0, -1) }, push: { value: new THREE.Vector2() }, gust: { value: 0 }, start: { value: 0 }, dark: { value: 0 } };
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
      // The draught comes from the fan's end of the tunnel, and all of it wants to go through the opening there.
      float draught = smoothstep(start, start + 5.0, root.x), sink = smoothstep(4.0, 10.0, root.x); v += sink * vec2(0.3, -0.17 * root.y);
      v *= draught * (1.0 - 0.72 * wake); float felt = touch(root, way); v += way * felt; speed = length(v);
      float restless = 0.07 + 1.1 * (1.0 - draught) * draught + 1.9 * wake + 0.5 * felt, base = atan(v.y, v.x + 1e-4);
      float a1 = base + restless * 0.55 * hum(9.0, 0.0), a2 = base + restless * hum(9.0, -1.3), pull = dot(v, v) * 3.4;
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
      float restless = mix(0.13 + 0.9 * (1.0 - air) * air, 2.5, wild), a1 = restless * 0.6 * flap(0.0, wild), a2 = restless * flap(-1.4, wild), lift1 = 0.06 + wild * (0.5 + 0.5 * hum(5.0, 1.0)), lift2 = 0.02 + wild * (0.4 + 0.7 * hum(6.0, 2.5));
      vec3 d1 = along * cos(a1) + across * sin(a1) + away * lift1, d2 = along * cos(a2) + across * sin(a2) + away * lift2; float pull = air * air * 3.4;
      draw(root + away * 0.012, normalize(d1 * pull + down * 0.35), normalize(d2 * pull + down * 0.4 + across * 0.02 * hum(1.2, 0.0)), 0.27, 0.0165);
    }`, wing);
  const strips = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.07), paint('#e9edef', 0.6, 0, { side: THREE.DoubleSide, transparent: true, opacity: 0.8 }), tape.length), M = new THREE.Matrix4();
  tape.forEach(([a, d, z], i) => { M.makeBasis(new THREE.Vector3(d[0], d[1], 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(d[1], -d[0], 0)).setPosition(a[0] + d[1] * 0.007, a[1] - d[0] * 0.007, z); strips.setMatrixAt(i, M); }); wing.add(strips);

  const come = track([
    [-1, { at: [10.1, 0, 0], az: -56, el: 3, w: 5.4, h: 5.4 }],
    [-0.66, { at: [9.8, 0, -0.1], az: -51, el: 4, w: 5.1, h: 5.1 }],
    [-0.34, { at: [4.9, 0, -0.9], az: -38, el: 7, w: 5.5, h: 4.9 }],
    [0, { at: [-0.1, -0.1, 0], az: -38, el: 11, w: 6, h: 4.8 }],
  ]), path = track([
    [0, { at: [-0.1, -0.1, 0], az: -38, el: 11, w: 6, h: 4.8 }],
    [0.1, { at: [0, -0.1, 0], az: 8, el: -10, w: 5.9, h: 4.6 }],
    [0.2, { at: [0, -0.1, -0.1], az: 45, el: -20, w: 5.2, h: 4 }],
    [0.4, { at: [-0.05, -0.05, -1], az: 5, el: -1, w: 5.2, h: 4.4 }],
    [0.455, { at: [0, -0.15, 2.3], az: -36, el: 15, w: 3.9, h: 3.2 }],
    [0.515, { at: [0, -0.15, 2.3], az: -30, el: 14, w: 3.7, h: 3 }],
    [0.56, { at: [0, -0.1, 1.5], az: -12, el: -2, w: 3.8, h: 2.9 }],
    [0.78, { at: [0.15, -0.1, 0], az: 42, el: -16, w: 5.6, h: 4.2 }],
    [1, { at: [0, -0.1, 0], az: 33, el: -13, w: 6, h: 4.6 }],
  ]);
  // Glass casts no shadow. That of the finished plate grows with its layers.
  const shade = new THREE.Vector3(1, 1, 1); front.onBeforeShadow = () => front.modelViewMatrix.scale(shade);
  const P = new THREE.Vector3(), before = new THREE.Vector2(), last = new THREE.Vector2(); let spin = 0, stir = 0;
  return {
    scene, camera, stir: true, hint: 'Move the cursor to disturb the airflow',
    update({ t, time, dt, mouse }) {
      // The fan gets up to speed, and the draught runs along the tunnel, up to the wing and past it.
      const k = t + 1, from = lerp(11, -12, inv(0.3, 1.12, k) ** 1.15), wind = smooth(from, from + 5, 0), far = 1 - smooth(0.6, 0.95, k);
      end.visible = t < 0.1; spin += dt * 8 * smooth(0.04, 0.62, k); rotor.rotation.z = spin; u.start.value = from;
      if (sun.shadow.camera.right !== 5 + 6.8 * far) { sun.shadow.camera.right = 5 + 6.8 * far; sun.shadow.camera.top = 5 + 2.4 * far; sun.shadow.camera.updateProjectionMatrix(); }
      const tilt = 0.06 + 0.1 * smooth(0.05, 0.19, t) + 0.24 * smooth(0.6, 0.75, t) - 0.3 * smooth(0.8, 0.95, t), stall = smooth(0.2, 0.36, tilt);
      wing.rotation.z = needle.rotation.z = tilt; u.time.value = time % 900; u.air.value = wind; u.loose.value = stall; u.turn.value = tilt;
      const c = Math.cos(tilt), n = Math.sin(tilt), grip = 1 - 0.45 * stall; flow.forEach((f, i) => swirl[i].set(f.x * c - f.y * n, f.x * n + f.y * c, (f.front * c - f.below * n) * grip));

      // The visitor's cursor stirs the air where it points.
      last.set(mouse.x, -mouse.y); const vx = (last.x - before.x) / Math.max(dt, 0.004), vy = (last.y - before.y) / Math.max(dt, 0.004); before.copy(last);
      stir = Math.min(1, damp(stir, 0, 1.1, dt) + Math.hypot(vx, vy) * dt * 1.6); u.gust.value = stir * 1.25; u.push.value.set(damp(u.push.value.x, clamp(vx, -3, 3) * 0.5, 6, dt), damp(u.push.value.y, clamp(vy, -3, 3) * 0.5, 6, dt));
      P.set(last.x, last.y, 0.5).unproject(camera).sub(camera.position).normalize(); u.eye.value.copy(camera.position); u.ray.value.copy(P);

      // The near end plate is glass while the air is shown. Then its layers are laid on, one after the other, and
      // pressed together, and it is the finished part again.
      const v = inv(0.4, 0.56, t), press = smooth(0.7, 0.83, v), glass = smooth(0.24, 0.34, t) - smooth(0.86, 0.94, v); plies.visible = v > 0.03 && v < 0.95; whole.value = smooth(0.73, 0.87, v);
      if (plies.visible) {
        for (let i = 0; i < PLIES; i++) { const k = 1 - (1 - inv(0.03 + 0.085 * i, 0.29 + 0.085 * i, v)) ** 3; M.makeRotationZ((-Math.PI / 4) * (1 - k)).setPosition(5.2 * (1 - k), 1.6 * (1 - k), NEAR + lerp(0.1 + 0.4 * i + 0.8 * (1 - k), (i - 2) * THIN, press)); plies.setMatrixAt(i, M); }
        plies.instanceMatrix.needsUpdate = true;
      }
      clear.opacity = lerp(1, 0.07, glass); purple.opacity = number.material.opacity = t < 0.5 ? lerp(1, 0.07, glass) * (1 - smooth(0, 0.08, v)) : smooth(0.93, 1, v); clear.depthWrite = glass < 0.5; shade.setScalar(t < 0.4 ? 1 - glass : smooth(0.06, 0.34, v)); front.castShadow = shade.x > 0.01; pen.opacity = 0.7 * glass; cut.material.opacity = glass; cut.visible = glass > 0;
      const note = t < -0.62 ? 'Starting the wind tunnel fan' : t < -0.12 ? 'Tufts of yarn align with the airflow' : t < 0.12 ? 'Each tuft shows the local flow direction' : t < 0.3 ? 'Attached flow on the underside creates downforce' : t < 0.405 ? 'Section through the four-element wing' : v < 0.71 ? 'Four layers of carbon fibre weave, each rotated by 45°' : t < 0.564 ? 'Cured into one solid part' : stall < 0.35 && t < 0.79 ? 'Increasing the angle of attack' : t < 0.88 ? 'Flow separation: the wing stalls' : 'Angle reduced: the flow reattaches';
      return { shot: t < 0 ? come(t) : path(t), note };
    },
  };
}
