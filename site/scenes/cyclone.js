// The cyclone separator and what flows through it, after the working principle on the ME 495
// slides. Gas and droplets come in from below. Fixed vanes make them spin, the droplets are flung
// outwards over the rim, hit the rounded upper walls of the ring where the way turns around, and fall
// back down around the outside of the main cylinder. The gas goes straight on through the middle.
// In the end the printed part grows into the slim tube that it is at full size.
// Sizes: the main cylinder has an outer radius of 1. Angles count from the side facing the viewer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { revolve, rounded, face, bar, arc, RAD, TAU } from '../geometry.js';
import { lathe, cyl } from '../toy.js';
import { lerp, inv, clamp, smooth, seeded } from '../kit.js';
import { paint, solid, lined, pause } from './stage.js';

export const WIDE = 70 * RAD;                            // the slice taken out is twice this
const WALL = 0.84, RIM = 2.376, SKIRT = 2.147, PLATE = 0.17;
const BODY = [[0, WALL, 0], [RIM, WALL, 0.075], [RIM, 1, 0.075], [PLATE - 0.004, 1, 0.15], [PLATE - 0.004, 1.3, 0], [0, 1.3, 0]];
const RING = [[2.066, 0.57, 0.05], [2.81, 0.57, 0.1], [2.81, 1.286, 0.17], [SKIRT, 1.286, 0.03], [SKIRT, 1.16, 0.03], [2.686, 1.16, 0.16], [2.686, 0.69, 0.12], [2.066, 0.69, 0.05]];
const STRUT = [[1.82, 0.98, 0], [2.02, 0.98, 0], [2.17, 1.15, 0], [2.17, 1.286, 0], [2.12, 1.286, 0]];

// Extra points close to the corners keep the long faces flat when the shading is smooth.
export const outline = (points, open = false) => { const p = rounded(points, 0, !open, 6); return p.flatMap((a, i) => { const b = p[(i + 1) % p.length], l = open && i === p.length - 1 ? 0 : Math.hypot(b[0] - a[0], b[1] - a[1]); return l > 0.12 ? [a, [lerp(a[0], b[0], 0.012 / l), lerp(a[1], b[1], 0.012 / l)], [lerp(b[0], a[0], 0.012 / l), lerp(b[1], a[1], 0.012 / l)]] : [a]; }); };
const turn = (poly, o = {}) => { const l = outline(poly); return revolve([...l, l[0]].reverse(), { seg: 96, smooth: true, ...o }).rotateZ(Math.PI / 2); };
const flat = (list) => mergeGeometries(list.map((poly) => face(outline(poly).map(([h, r]) => [r, h]), 0))).rotateY(-Math.PI / 2);

// ---- At full size the separator is a slim tube with a black ring on top. Every piece of the printed part has its
// place there, given by the radii and heights that its own ones turn into, in radii of the tube.
export const SLIM = 0.6, TALL = 8.2;                     // the radius of the tube, next to the printed part, and its height
const ramp = (x, ...to) => { const i = Math.max(1, to.findIndex(([a]) => x < a)), [a, u] = to[i - 1] ?? to.at(-2), [b, v] = to[x >= to.at(-1)[0] ? to.length - 1 : i], [c, w] = x >= to.at(-1)[0] ? to.at(-2) : [a, u]; return lerp(w, v, clamp((x - c) / (b - c))); };
const INTO = {
  body: (r, h) => [ramp(r, [WALL, 0.92], [1, 1], [1.3, 1.16]), ramp(h, [0, 0], [PLATE, 0.12], [RIM, 6.97])],
  ring: (r, h) => [ramp(r, [0.57, 0.5], [0.69, 0.58], [1.16, 0.95], [1.286, 1.04]), ramp(h, [2.066, 6.9], [SKIRT, 7.06], [2.81, TALL])],
  strut: (r, h) => [ramp(r, [0.98, 0.93], [1.286, 0.95]), ramp(h, [1.82, 6.9], [2.17, 7.1])],
  rib: (r, h) => [ramp(r, [0.97, 0.97], [1.6, 1.13]), ramp(h, [0.1, 0.03], [1.08, 0.1])],
  foot: (r, h) => [ramp(r, [WALL, 0.92], [1.1, 1.16]), ramp(h, [0, 0], [PLATE, 0.12])],
  core: (r, h) => [r * 1.05, h * 2.4],
};
// Puts pieces together, each given as [shape, where it goes, whether it stays whole when the part is cut open].
// `goal` is the place of a point in the tube, `lean` its normal there, and `mark` says what is never cut, and what turns black.
const growing = (pieces) => mergeGeometries(pieces.map(([g, into, whole]) => {
  g = g.index ? g.toNonIndexed() : g; for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name); g.clearGroups();
  const p = g.attributes.position, n = g.attributes.normal, many = p.count, goal = new Float32Array(many * 3), lean = new Float32Array(many * 3), mark = new Float32Array(many * 2), e = 2e-3;
  for (let i = 0; i < many; i++) {
    const x = p.getX(i), h = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1e-6, a = x / r, c = z / r, [R, H] = into(r, h), nr = n.getX(i) * a + n.getZ(i) * c, na = n.getX(i) * c - n.getZ(i) * a, nh = n.getY(i);
    // Follows the surface for a tiny way to either side, before and after.
    const [r1, h1] = into(r - nh * e, h + nr * e), [r0, h0] = into(r + nh * e, h - nr * e), l = Math.hypot(r1 - r0, h1 - h0), k = l < 1e-6 ? 0 : Math.hypot(nr, nh) / l, u = k ? (h1 - h0) * k : nr, v = k ? (r0 - r1) * k : nh;
    goal.set([R * a * SLIM, H * SLIM, R * c * SLIM], i * 3); lean.set([u * a + na * c, v, u * c - na * a], i * 3); mark.set([whole ? 1 : 0, into === INTO.ring && (h > 2.805 || r < 0.66) ? 1 : 0], i * 2);
  }
  g.setAttribute('goal', new THREE.BufferAttribute(goal, 3)); g.setAttribute('lean', new THREE.BufferAttribute(lean, 3)); g.setAttribute('mark', new THREE.BufferAttribute(mark, 2)); return g;
}));

const LAYERS = 0.022; // how deep the printed layers look; deeper ones flicker as soon as the camera moves
// Leaves out everything between -cut and +cut, and moves every point towards its place in the tube.
const cut = { value: 0 }, morph = { value: 0 };
function living(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (s, r) => {
    before?.call(material, s, r); Object.assign(s.uniforms, { cut, morph });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float morph; attribute vec3 goal, lean; attribute vec2 mark; varying vec3 vPart; varying vec2 vMark;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, lean, morph) + 1e-5);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position; vMark = mark; transformed = mix(transformed, goal, morph);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float cut, morph; varying vec3 vPart; varying vec2 vMark;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vMark.x < 0.5 && abs(atan(vPart.x, vPart.z)) < cut) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dark = smoothstep(0.4, 0.6, vMark.y) * morph; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.007, 0.0085, 0.0103), dark);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.5, dark);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.1, dark);');
  };
  material.customProgramCacheKey = () => `living ${key}`;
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

// Water: one can see through the middle of a droplet, and the light that enters it on one side comes out on the other.
function water() {
  const m = paint('#1d86d6', 0.06, 0, { transparent: true, envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    float edge = 1.0 - abs(dot(normalize(vViewPosition), normal)), through = smoothstep(0.0, 1.0, -dot(normal, directionalLights[0].direction));
    outgoingLight += vec3(0.16, 0.62, 1.0) * (0.1 + 0.95 * through * through) + vec3(0.3, 0.6, 0.85) * edge * edge * edge;
    diffuseColor.a = clamp(mix(0.5, 1.0, edge * edge) + through * 0.3 + dot(outgoingLight, vec3(0.2)), 0.0, 1.0);
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'water';
  return m;
}

// Gas as thin lines, given as lists of points: bright streaks run along them. `much` lets the lines grow in from
// their beginning on the way from 0 to 1, and run out at their end on the way from 1 to 2.
export function flow(ways, { thick, seg, rand, runs, speed }) {
  const list = ways.map((points) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, thick, 5); g.setAttribute('shift', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(rand()), 1)); return g; });
  const live = { time: { value: 0 }, much: { value: 0 }, pace: { value: new THREE.Vector2(runs, speed) } }, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: live,
    vertexShader: 'attribute float shift; uniform vec2 pace; varying float vAt, vWay; void main() { vWay = uv.x; vAt = uv.x * pace.x + shift; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, much; uniform vec2 pace; varying float vAt, vWay;
      void main() {
        float d = fract(vAt - time * pace.y), a = smoothstep(0.0, 0.5, d) * smoothstep(1.0, 0.93, d) * smoothstep(0.0, 0.12, vWay) * smoothstep(1.0, 0.84, vWay) * smoothstep(0.0, 0.05, much * 1.05 - vWay) * smoothstep(0.0, 0.05, vWay * 1.05 - (much - 1.0) * 1.1);
        gl_FragColor = vec4(mix(vec3(0.62, 0.85, 1.0), vec3(1.0), smoothstep(0.42, 0.72, vWay)), a * 0.62);
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(mergeGeometries(list), m); mesh.frustumCulled = false; mesh.renderOrder = 3;
  return { mesh, live };
}
const LINES = 30;
const lines = (rand) => flow(Array.from({ length: LINES }, (_, i) => {
  const r0 = lerp(0.33, 0.76, ((i * 7) % LINES) / LINES), a0 = (i / LINES) * TAU * 3.0, pts = [];
  for (let h = -1.5; h <= 4.2; h += 0.09) { const a = a0 + 0.95 * inv(0.36, 1.18, h) ** 2 + 2.32 * Math.max(0, Math.min(h, 2.5) - 1.18) + 0.7 * Math.max(0, h - 2.5), r = lerp(r0, 0.17 + r0 * 0.44, smooth(1.2, 2.2, h)) * (1 + 0.35 * smooth(2.7, 4.2, h)) * (1 + 0.25 * smooth(0, -1.5, h)); pts.push([r * Math.sin(a), h, r * Math.cos(a)]); }
  return pts;
}), { thick: 0.0085, seg: 110, rand, runs: 3, speed: 0.55 });

// ---- Droplets. Each one has a way of its own: up through the vanes, round and outwards in the whirling gas,
// off the rim in a straight line, against the ring, and from there down between the supports. The flight
// from the rim on is worked out in small steps beforehand and then played back. When a droplet hits the
// ring, a few small ones fly off it.
const DROPS = 520, BITS = 2, TICK = 1 / 50, FALL = 2.6, FAT = 0.029; // slowed-down gravity, and the radius of a droplet
const GAP = [90, -90, 90, -90, 180];                     // where the water can come down: between the supports, and not where the part is cut open
// How deep a droplet is in the metal at a point of the section, and the way out of it: [depth, r, h].
const corner = (r, h, cr, ch, big) => { const a = r - cr, b = h - ch, l = Math.hypot(a, b) || 1e-6; return [l - big, -a / l, -b / l]; };
function wall(r, h) {
  if (h > SKIRT - 0.02) {                                // inside the ring: the roof, its rounded corner, and the skirt
    if (r > 1 && h > 2.526) return corner(r, h, 1, 2.526, 0.16 - FAT);
    if (h > 2.4 && h > 2.686 - FAT) return [h - 2.686 + FAT, 0, -1];
    if (r > 1.16 - FAT) return [r - 1.16 + FAT, -1, 0];
  }
  if (h > 2.301 && r > 0.8 && r < 1.05) { const [d, a, b] = corner(r, h, 0.92, 2.301, 0.08 + FAT); if (d < 0) return [-d, -a, -b]; } // the rim
  if (h <= 2.301 && r > 0.9 && r < 1 + FAT) return [1 + FAT - r, 1, 0]; // the outside of the main cylinder
  return [0, 0, 0];
}
// Flies from a point until it lands on the plate. Returns the places on the way, one for every tick, as [r, h, angle].
function fly({ r, h, a = 0, out, round, up }, rand, soft = 0) {
  const way = [[r, h, a]]; let hit = 0, x = r, z = 0, vx = out, vz = round;
  for (let i = 1; i < 260; i++) {
    for (let k = 0; k < 3; k++) {
      const dt = TICK / 3; x += vx * dt; z += vz * dt; h += up * dt; up -= FALL * dt * (hit || soft ? 1 : 0.2);
      r = Math.hypot(x, z); const c = x / r, s = z / r, [deep, nr, nh] = wall(r, h);
      if (deep > 0) {
        r += nr * deep; h += nh * deep; let vr = vx * c + vz * s, va = vz * c - vx * s; const into = vr * nr + up * nh;
        if (into < 0) { const first = !hit && !soft, keep = first ? 0.14 : 0.9; vr = (vr - into * nr) * keep - into * nr * 0.16; up = (up - into * nh) * keep - into * nh * 0.16; va *= first ? 0.14 : 0.96; if (first) { hit = i; vr -= 0.12 * rand(); } }
        x = r * c; z = r * s; vx = vr * c - va * s; vz = vr * s + va * c;
      } else if (hit || soft) { const slow = Math.exp(-dt / 0.5); vx *= slow; vz *= slow; }
    }
    way.push([r, h, a + Math.atan2(z, x)]);
    if (h < PLATE + 0.014) break;
  }
  return { way, hit };
}
// Whether the way down stays clear of a support, of a rib and of the slice that is taken out. `side` is the middle of the gap.
const clear = (way, from, turn, side) => way.every(([r, h, a], i) => { const at = Math.abs((a + turn) / RAD - side); return i < from || ((h > 2.2 || h < 1.78 || at < 18) && (h > 1.12 || at > 5.4) && (side === 180 || Math.abs((a + turn) / RAD) > 72) && r < 1.5 && (r > 1 || h > 2.3)); });

async function droplets(rand) {
  const list = [], bits = [];
  for (let n = 1; list.length < DROPS; n++) {
    if (n % 60 === 0) await pause();
    const r0 = lerp(0.32, 0.78, Math.sqrt(rand())), edge = lerp(0.738, 0.812, rand()), up = lerp(1.6, 2.5, rand()), high = lerp(2.27, 2.33, rand()), side = GAP[list.length % GAP.length], whirl = lerp(4.6, 6.4, rand());
    const { way, hit } = fly({ r: edge, h: high, out: 0, round: whirl * edge, up }, rand); if (!hit || way.at(-1)[1] > 0.3) continue;
    const turn = (side + lerp(-18, 16, rand())) * RAD - way[hit][2]; if (!clear(way, hit, turn, side)) continue;
    const t1 = 0.5, t2 = t1 + 0.34, t3 = t2 + (high - 1.18) / lerp(1.5, up, 0.7), d = { t1, t2, t3, r0, edge, high, whirl, way, hit, size: lerp(0.6, 1.2, rand()), a: turn - 0.95 - whirl * (t3 - t2), turn, shift: rand() };
    list.push(d);
    for (let k = 0, tries = 0; k < BITS && tries < 30; tries++) {
      const [r, h, a] = way[hit], b = fly({ r: r - 0.01, h: h - 0.01, out: lerp(-0.9, 0.1, rand()), round: lerp(-0.7, 0.9, rand()), up: lerp(-0.9, 0.1, rand()) }, rand, 1);
      if (b.way.at(-1)[1] > 0.3 || !clear(b.way, 0, turn + a, side)) continue;
      bits.push({ t3: t3 + hit * TICK, way: b.way, turn: turn + a, size: lerp(0.3, 0.55, rand()), shift: d.shift, bit: true }); k++;
    }
  }
  return [...list, ...bits];
}
// Where a droplet is at an age: radius, height, angle, size, and how far it is drawn out along its way.
function whereabouts(d, age, o) {
  let k = 1, long = 1; const s = age - d.t3;
  if (s >= 0) {
    const w = d.way, n = w.length - 1, i = Math.min(n - 1, Math.floor(s / TICK)), u = Math.min(1, s / TICK - i), p = w[i], q = w[i + 1];
    o.r = lerp(p[0], q[0], u); o.h = lerp(p[1], q[1], u); o.a = d.turn + lerp(p[2], q[2], u);
    const over = s - n * TICK, struck = d.bit ? 9 : Math.abs(s - d.hit * TICK), speed = Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] - p[2]) * p[0]) / TICK;
    if (over > 0) { long = 0.35; k = 1.25 * (1 - smooth(0.05, 0.4, over)); o.r += 0.16 * smooth(0, 0.4, over); } else long = lerp(1 + 0.16 * speed, 0.45, 1 - smooth(0.01, 0.07, struck));
    if (d.bit) k *= smooth(0, 0.05, s);
  } else if (d.bit) k = 0;
  else if (age < d.t1) { o.r = d.r0; o.h = lerp(-1.3, 0.36, age / d.t1); o.a = d.a; long = 1.5; k = smooth(0, 0.15, age) * 0.75; }
  else if (age < d.t2) { const u = (age - d.t1) / (d.t2 - d.t1); o.r = d.r0; o.h = lerp(0.36, 1.18, u); o.a = d.a + 0.95 * u * u; long = 1.4; k = 0.75; }
  else { const u = (age - d.t2) / (d.t3 - d.t2); o.r = lerp(d.r0, d.edge, smooth(0, 0.8, u)); o.h = lerp(1.18, d.high, u); o.a = d.a + 0.95 + d.whirl * (age - d.t2); long = 1.4; k = lerp(0.75, 1, u); }
  o.k = k * d.size; o.long = long;
  return o;
}

export async function cyclone() {
  const rand = seeded(11), part = new THREE.Group(), steel = lined(paint('#b3babf', 0.42, 0.82, { side: THREE.DoubleSide }), { axis: 'y', pitch: 0.024, strength: LAYERS }), section = paint('#ff7a26', 0.62, 0, { side: THREE.DoubleSide });
  const struts = [45, 135, 225, 315].flatMap((d) => { const from = (d - 25 + 90) * RAD, ends = [0, 50].map((e) => face(STRUT.map(([h, r]) => [h, r]), 0).rotateX(from + e * RAD).rotateZ(Math.PI / 2)); return [turn(STRUT, { from, sweep: 50 * RAD, seg: 14, smooth: false }), ...ends]; });
  const ribs = [0, 1, 2, 3].map((q) => bar(rounded([[0.97, 0.1, 0], [1.6, 0.1, 0], [1.6, 0.2, 0.02], [1.06, 1.06, 0.05], [0.97, 1.08, 0]], 0), -0.05, 0.05, { bevel: 0.014 }).rotateY(q * Math.PI / 2));
  await pause();
  const hole = arc(0, 0, WALL, 0, TAU, 72).slice(0, -1).reverse(), square = rounded([[-1.286, -1.286, 0.18], [1.286, -1.286, 0.18], [1.286, 1.286, 0.18], [-1.286, 1.286, 0.18]], 0, true, 6);
  // Its long sides get points on the way, or they could not turn into a circle.
  const foot = bar(square.flatMap((a, i) => { const b = square[(i + 1) % square.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5 ? 14 : 1; return Array.from({ length: n }, (_, k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); }), 0, PLATE, { bevel: 0.018, holes: [hole] }).rotateX(-Math.PI / 2).rotateY(Math.PI / 4);
  const core = [lathe([[0.001, 0.2], [0.1, 0.22], [0.19, 0.3], [0.25, 0.44], [0.26, 0.6], [0.25, 0.92], [0.2, 0.97], [0.001, 0.97]], 40), cyl(0.2, 0.16, { seg: 6, b: 0.015 }).translate(0, 1.03, 0), ...Array.from({ length: 6 }, (_, i) => vane((i / 6) * TAU))];
  await pause();
  const skin = solid(growing([[turn(BODY), INTO.body], [turn(RING), INTO.ring], ...struts.map((g) => [g, INTO.strut]), ...ribs.map((g) => [g, INTO.rib]), [foot, INTO.foot, true], ...core.map((g) => [g, INTO.core, true])]), living(steel), part); skin.customDepthMaterial = living(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }));
  const caps = [1, -1].map((s) => { const g = new THREE.Group(); g.userData.s = s; const all = solid(flat([BODY, RING, STRUT]), section, g), open = solid(flat([BODY, RING]), section, g); all.castShadow = open.castShadow = false; Object.assign(g.userData, { all, open }); part.add(g); return g; });

  await pause();
  const gas = lines(rand); part.add(gas.mesh);
  const list = await droplets(rand), drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(FAT, 2), water(), list.length);
  drops.castShadow = true; drops.frustumCulled = false; part.add(drops);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), o = {}, LOOP = Math.max(...list.map((d) => d.t3 + d.way.length * TICK)) + 0.45;
  const put = (to) => to.set(o.r * Math.sin(o.a), o.h, o.r * Math.cos(o.a));

  return {
    group: part, section,
    // open: how far the slice is out, 0 to 1. blow: the gas, 0 to 1 while it comes, 1 to 2 while it goes. wet: how much
    // water there is, 0 to 1. slim: how far the printed part has turned into the tube, 0 to 1.
    update({ open, blow, wet, slim, time }) {
      cut.value = open * WIDE + (open > 0 ? 0 : -1); morph.value = slim; steel.userData.look.y = LAYERS * (1 - smooth(0, 0.08, slim)); // while it grows its layers would flicker
      for (const g of caps) { g.visible = open > 0; g.rotation.y = g.userData.s * cut.value; const inside = cut.value < 70 * RAD && cut.value > 20 * RAD; g.userData.all.visible = inside; g.userData.open.visible = !inside; }
      gas.live.time.value = time; gas.live.much.value = blow;
      gas.mesh.visible = blow > 0 && blow < 2; drops.visible = wet > 0;
      if (!drops.visible) return;
      list.forEach((d, i) => {
        const age = ((time / LOOP + d.shift) % 1) * LOOP;
        // Drawn out along the way it is flying.
        whereabouts(d, age + 0.012, o); put(V); whereabouts(d, age, o); put(P); V.sub(P);
        const k = o.k * smooth(0, 0.12, wet * 1.12 - d.shift); if (V.lengthSq() < 1e-10) V.copy(UP);
        drops.setMatrixAt(i, M.compose(P, Q.setFromUnitVectors(UP, V.normalize()), S.set(k, k * o.long, k)));
      });
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
