// The cyclone separator and what flows through it, after the working principle on the ME 495
// slides. Gas and droplets come in from below. Fixed vanes make them spin, the droplets are thrown
// against the wall and creep up it as a film, over the rim, and fall back down around the outside
// of the main cylinder. The gas goes straight on through the middle.
// Sizes: the main cylinder has an outer radius of 1. Angles count from the side facing the viewer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { revolve, rounded, face, bar, arc, RAD, TAU } from '../geometry.js';
import { lathe, cyl } from '../toy.js';
import { lerp, inv, clamp, smooth, seeded } from '../kit.js';
import { paint, solid, join, lined, pause } from './stage.js';

export const WIDE = 70 * RAD;                            // the slice taken out is twice this
const WALL = 0.84, RIM = 2.376, SKIRT = 2.147, PLATE = 0.17;
const BODY = [[0, WALL, 0], [RIM, WALL, 0.075], [RIM, 1, 0.075], [PLATE - 0.004, 1, 0.15], [PLATE - 0.004, 1.3, 0], [0, 1.3, 0]];
const RING = [[2.066, 0.57, 0.05], [2.81, 0.57, 0.1], [2.81, 1.286, 0.17], [SKIRT, 1.286, 0.03], [SKIRT, 1.16, 0.03], [2.686, 1.16, 0.16], [2.686, 0.69, 0.12], [2.066, 0.69, 0.05]];
const STRUT = [[1.82, 0.98, 0], [2.02, 0.98, 0], [2.17, 1.15, 0], [2.17, 1.286, 0], [2.12, 1.286, 0]];

// Extra points close to the corners keep the long faces flat when the shading is smooth.
const outline = (points) => { const p = rounded(points, 0, true, 6); return p.flatMap((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l > 0.12 ? [a, [lerp(a[0], b[0], 0.012 / l), lerp(a[1], b[1], 0.012 / l)], [lerp(b[0], a[0], 0.012 / l), lerp(b[1], a[1], 0.012 / l)]] : [a]; }); };
const turn = (poly, o = {}) => { const l = outline(poly); return revolve([...l, l[0]].reverse(), { seg: 96, smooth: true, ...o }).rotateZ(Math.PI / 2); };
const flat = (list) => mergeGeometries(list.map((poly) => face(outline(poly).map(([h, r]) => [r, h]), 0))).rotateY(-Math.PI / 2);

// Leaves out everything between -cut and +cut.
const cut = { value: 0 };
function sliced(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r); s.uniforms.cut = cut;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float cut; varying vec3 vPart;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (abs(atan(vPart.x, vPart.z)) < cut) discard;');
  };
  material.customProgramCacheKey = () => `sliced ${key}`;
  return material;
}

// One curved vane from the core to the wall: straight at the bottom, turned over at the top.
function vane(at) {
  const n = 12, m = 5, pos = [], idx = [], row = m + 1;
  for (const side of [1, -1]) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const u = i / n, r = lerp(0.2, WALL + 0.01, j / m), slope = (1.9 * u * r) / 0.82, l = Math.hypot(slope, 1), t = side * (0.007 + 0.024 * Math.sqrt(4 * u * (1 - u))), a = at + 0.95 * u * u + t / l / r, h = 0.36 + 0.82 * u - (t * slope) / l;
    pos.push(r * Math.sin(a), h, r * Math.cos(a));
  }
  const quad = (a, b, c, d) => idx.push(a, b, c, b, d, c), other = (n + 1) * row;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) { const a = i * row + j; quad(a, a + 1, a + row, a + row + 1); quad(other + a + 1, other + a, other + a + row + 1, other + a + row); }
    const a = i * row + m; quad(a, other + a, a + row, other + a + row);
  }
  for (let j = 0; j < m; j++) { quad(other + j, other + j + 1, j, j + 1); const a = n * row + j; quad(a, a + 1, other + a, other + a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const loose = g.toNonIndexed(); loose.computeVertexNormals(); g.computeVertexNormals(); return g;
}

// The water on the walls: one skin that follows its whole way, up the inside, over the rim, down
// the outside and out over the plate. `T` is how long the water has been under way at each point.
const SPIN = 2.2, FALL = 2.6;                            // turning of the film, and slowed-down gravity
function skin() {
  const path = [], add = (r, h, nr, nh, v, thin) => { const q = path.at(-1); path.push({ r, h, nr, nh, thin, T: q ? q.T + Math.hypot(r - q.r, h - q.h) / v : 0 }); };
  for (let i = 0; i <= 22; i++) add(WALL - 0.007, lerp(1.2, 2.3, i / 22), -1, 0, 0.55, lerp(0.98, 0.34, smooth(0, 0.8, i / 22)));
  for (const [r, h] of arc(0.92, 2.3, 0.087, Math.PI, 0, 12)) add(r, h, (r - 0.92) / 0.087, (h - 2.3) / 0.087, 0.7, 0.34);
  for (let i = 1; i <= 34; i++) { const h = lerp(2.3, 0.33, i / 34); add(1.007, h, 1, 0, Math.sqrt(0.3 + 2 * FALL * (2.3 - h)), lerp(0.36, 0.56, i / 34)); }
  for (const [r, h, nr, nh] of [[1.02, 0.26, 0.8, 0.6], [1.07, 0.2, 0.5, 0.86], [1.15, 0.183, 0, 1], [1.23, 0.18, 0, 1], [1.31, 0.18, 0, 1]]) add(r, h, nr, nh, 0.9, lerp(0.5, 1.02, inv(1.07, 1.31, r)));
  const seg = 160, pos = [], nor = [], run = [], idx = [], outside = path.findIndex((p) => p.r > 1);
  path.forEach((p, k) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, s = Math.sin(a), c = Math.cos(a); pos.push(p.r * s, p.h, p.r * c); nor.push(p.nr * s, p.nh, p.nr * c); run.push(p.T, p.thin, k >= outside ? 1 : 0); if (k && i) { const b = k * (seg + 1) + i; idx.push(b - seg - 2, b - seg - 1, b - 1, b - seg - 1, b, b - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(run, 3)); g.setIndex(idx);
  return g;
}
const NOISE = /* glsl */`
  float cell(vec2 p) { return fract(sin(dot(vec2(mod(p.x, 34.0), p.y), vec2(127.1, 311.7))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y); }`;
function wetness() {
  const live = { time: { value: 0 }, much: { value: 0 } }, m = paint('#2f9fe8', 0.07, 0, { transparent: true, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.2, emissive: '#0b5c9c', emissiveIntensity: 0.55 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, live);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 run; varying vec3 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = run;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time, much; varying vec3 vRun; float water;\n${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float ang = atan(vPart.x, vPart.z), a = (ang - ${SPIN.toFixed(2)} * min(vRun.x, 2.45)) / 6.283185 * 34.0, w = vRun.x - time;
        water = soft(vec2(a, w * 2.3)) * 0.62 + soft(vec2(a * 2.0 + 5.0, w * 4.1)) * 0.38;
        // Outside, the water gathers between the four supports.
        float gap = abs(mod(ang + 0.785398, 1.570796) - 0.785398), room = mix(0.9, 0.34, smoothstep(2.36, 2.0, vPart.y));
        float need = vRun.y + vRun.z * smoothstep(room - 0.1, room, gap) + (1.0 - much);
        float cover = smoothstep(need, need + 0.13, water); if (cover < 0.02) discard;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * 0.09 * (dFdx(water) * r1 + dFdy(water) * r2));`)
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= cover * 0.86;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'film';
  return { m: sliced(m), live };
}

// Clean gas and incoming gas as thin lines that run through the part.
const LINES = 30;
function lines(rand) {
  const list = Array.from({ length: LINES }, (_, i) => {
    const r0 = lerp(0.33, 0.76, ((i * 7) % LINES) / LINES), a0 = (i / LINES) * TAU * 3.0, shift = rand(), pts = [];
    for (let h = -1.5; h <= 4.2; h += 0.09) { const a = a0 + 0.95 * inv(0.36, 1.18, h) ** 2 + 2.32 * Math.max(0, Math.min(h, 2.5) - 1.18) + 0.7 * Math.max(0, h - 2.5), r = lerp(r0, 0.17 + r0 * 0.44, smooth(1.2, 2.2, h)) * (1 + 0.35 * smooth(2.7, 4.2, h)) * (1 + 0.25 * smooth(0, -1.5, h)); pts.push(new THREE.Vector3(r * Math.sin(a), h, r * Math.cos(a))); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, 0.0085, 5); g.setAttribute('shift', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(shift), 1)); return g;
  });
  const live = { time: { value: 0 }, much: { value: 0 } }, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: live,
    vertexShader: 'attribute float shift; varying float vAt, vHigh; void main() { vAt = uv.x * 3.0 + shift; vHigh = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, much; varying float vAt, vHigh;
      void main() {
        float d = fract(vAt - time * 0.55), a = smoothstep(0.0, 0.5, d) * smoothstep(1.0, 0.93, d) * smoothstep(-1.5, -0.7, vHigh) * smoothstep(4.2, 3.0, vHigh) * step(vHigh, mix(-1.6, 4.3, much));
        gl_FragColor = vec4(mix(vec3(0.62, 0.85, 1.0), vec3(1.0), smoothstep(1.0, 2.6, vHigh)), a * 0.62);
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.frustumCulled = false; mesh.renderOrder = 3;
  return { mesh, live };
}

// ---- Droplets. Each one has a way of its own, worked out backwards from where it will fall, so
// that all of them come down between the supports.
const DROPS = 640, FAST = 6.2;
function droplets(rand) {
  return Array.from({ length: DROPS }, () => {
    const hit = lerp(1.38, 2.05, rand() ** 1.4), climb = (2.3 - hit) / 0.55, side = Math.floor(rand() * 4) * 90, within = lerp(5, 17, rand()) * (rand() < 0.5 ? -1 : 1), size = lerp(0.6, 1.25, rand());
    const t = [0, 0.55, 0.9, 1.35]; t.push(t[3] + climb, t[3] + climb + 0.3); const land = 0.19, fall = Math.sqrt((2 * (2.3 - land)) / FALL); t.push(t[5] + fall, t[5] + fall + 0.55);
    // Turning is fast behind the vanes and slow in the film.
    const swirl = 0.95 + FAST * 0.45 * 0.8 + SPIN * climb + 0.3;
    return { t, hit, fall, size, a: (side + within) * RAD - swirl, r0: lerp(0.32, 0.78, Math.sqrt(rand())), out: lerp(1.035, 1.13, rand()), shift: rand(), climb, spread: rand() };
  });
}
function whereabouts(d, age, o) {
  const [, t1, t2, t3, t4, t5, t6, t7] = d.t;
  let r = d.r0, h, a = d.a, k = 1, flat = 1, long = 1;
  if (age < t1) { h = lerp(-1.3, 0.36, age / t1); long = 1.5; k = smooth(0, 0.15, age) * 0.75; }
  else if (age < t2) { const u = (age - t1) / (t2 - t1); h = lerp(0.36, 1.18, u); a += 0.95 * u * u; long = 1.4; k = 0.75; }
  else if (age < t3) { const u = (age - t2) / (t3 - t2); h = lerp(1.18, d.hit, u); a += 0.95 + FAST * 0.45 * 0.8 * u; r = lerp(d.r0, WALL - 0.02, u * u); k = lerp(0.75, 1, u); }
  else if (age < t4) { const u = (age - t3) / (t4 - t3); h = lerp(d.hit, 2.3, u); a += 0.95 + FAST * 0.36 + SPIN * d.climb * u; r = WALL - 0.014; flat = lerp(0.8, 0.45, smooth(0, 0.2, u)); k = 1.15; }
  else if (age < t5) { const u = (age - t4) / (t5 - t4), w = Math.PI * (1 - u); a += 0.95 + FAST * 0.36 + SPIN * d.climb + 0.3 * u; r = 0.92 + 0.1 * Math.cos(w); h = 2.3 + 0.1 * Math.sin(w); k = 1.15; flat = 0.7; }
  else if (age < t6) { const s = age - t5, u = s / d.fall; a += 0.95 + FAST * 0.36 + SPIN * d.climb + 0.3; r = lerp(1.02, d.out, smooth(0, 0.6, u)); h = 2.3 - 0.5 * FALL * s * s; long = 1 + 0.8 * u; k = 1.05; flat = lerp(0.7, 1, u); }
  else { const u = clamp((age - t6) / (t7 - t6)); a += 0.95 + FAST * 0.36 + SPIN * d.climb + 0.3 + 0.1 * (d.spread - 0.5) * u; r = d.out + 0.14 * d.spread * u; h = 0.185; long = 0.35; flat = 1 + u; k = 1.2 * (1 - smooth(0.4, 1, u)); }
  o.r = r; o.h = h; o.a = a; o.k = k * d.size; o.flat = flat; o.long = long; o.held = age > t3; // on or outside the wall
  return o;
}

export async function cyclone() {
  const rand = seeded(11), part = new THREE.Group(), steel = () => lined(paint('#b3babf', 0.42, 0.82, { side: THREE.DoubleSide }), { axis: 'y', pitch: 0.024, strength: 0.075 });
  const shell = sliced(steel()), whole = steel(), shade = sliced(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })), section = paint('#ff7a26', 0.62, 0, { side: THREE.DoubleSide });
  const struts = [45, 135, 225, 315].flatMap((d) => { const from = (d - 25 + 90) * RAD, ends = [0, 50].map((e) => face(STRUT.map(([h, r]) => [h, r]), 0).rotateX(from + e * RAD).rotateZ(Math.PI / 2)); return [turn(STRUT, { from, sweep: 50 * RAD, seg: 14, smooth: false }), ...ends]; });
  const rib = [0, 1, 2, 3].map((q) => bar(rounded([[0.97, 0.1, 0], [1.6, 0.1, 0], [1.6, 0.2, 0.02], [1.06, 1.06, 0.05], [0.97, 1.08, 0]], 0), -0.05, 0.05, { bevel: 0.014 }).rotateY(q * Math.PI / 2));
  await pause();
  const outer = solid(join([turn(BODY), turn(RING), ...struts, ...rib]), shell, part); outer.customDepthMaterial = shade;
  const hole = arc(0, 0, WALL, 0, TAU, 72).slice(0, -1).reverse();
  solid(bar(rounded([[-1.286, -1.286, 0.18], [1.286, -1.286, 0.18], [1.286, 1.286, 0.18], [-1.286, 1.286, 0.18]], 0, true, 6), 0, PLATE, { bevel: 0.018, holes: [hole] }).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), whole, part);
  solid(join([lathe([[0.001, 0.2], [0.1, 0.22], [0.19, 0.3], [0.25, 0.44], [0.26, 0.6], [0.25, 0.92], [0.2, 0.97], [0.001, 0.97]], 40), cyl(0.2, 0.16, { seg: 6, b: 0.015 }).translate(0, 1.03, 0), ...Array.from({ length: 6 }, (_, i) => vane((i / 6) * TAU))]), whole, part);
  const caps = [1, -1].map((s) => { const g = new THREE.Group(); g.userData.s = s; const all = solid(flat([BODY, RING, STRUT]), section, g), open = solid(flat([BODY, RING]), section, g); all.castShadow = open.castShadow = false; Object.assign(g.userData, { all, open }); part.add(g); return g; });

  await pause();
  const film = wetness(), wet = new THREE.Mesh(skin(), film.m); wet.renderOrder = 2; part.add(wet);
  const gas = lines(rand); part.add(gas.mesh);
  const list = droplets(rand), drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.029, 1), paint('#46b4f5', 0.05, 0, { emissive: '#0d5f9c', emissiveIntensity: 0.35, envMapIntensity: 1.6 }), DROPS);
  drops.castShadow = true; drops.frustumCulled = false; part.add(drops);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), o = {}, LOOP = 6.1;

  return {
    group: part, materials: [shell, whole], section,
    // open: how far the slice is out, 0 to 1; gas and water: how much is flowing, 0 to 1.
    update({ open, blow, water, time }) {
      cut.value = open * WIDE + (open > 0 ? 0 : -1);
      for (const g of caps) { g.visible = open > 0; g.rotation.y = g.userData.s * cut.value; const inside = cut.value < 70 * RAD && cut.value > 20 * RAD; g.userData.all.visible = inside; g.userData.open.visible = !inside; }
      film.live.time.value = gas.live.time.value = time; film.live.much.value = smooth(0.25, 1, water); gas.live.much.value = blow;
      wet.visible = water > 0.25; gas.mesh.visible = blow > 0; drops.visible = water > 0;
      if (!drops.visible) return;
      list.forEach((d, i) => {
        const age = ((time / LOOP + d.shift) % 1) * LOOP, full = d.t[7]; whereabouts(d, Math.min(age, full), o);
        let k = age >= full || i / DROPS > water * 1.4 ? 0 : o.k;
        // Nothing can run down a wall that has been cut away.
        if (o.held && open > 0) { const f = Math.abs(((((o.a + Math.PI) % TAU) + TAU) % TAU) - Math.PI); k *= smooth(cut.value, cut.value + 0.09, f); }
        drops.setMatrixAt(i, M.compose(P.set(o.r * Math.sin(o.a), o.h, o.r * Math.cos(o.a)), Q.setFromAxisAngle(UP, o.a), S.set(k, k * o.long, k * o.flat)));
      });
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
