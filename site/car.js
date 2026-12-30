// The product: Vincent's injection-moulded race car, in marbled plastic. One unit is one inch of the real part.
// x points forward; y = 0 is where the wheels touch.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cyl, plate, slab, dome, warp, Build, C, METAL, toy } from './toy.js';

const FLOOR = 0.073, TOP = 0.43;           // underside and deck of the body
export const AXLES = { front: 0.895, rear: -0.85, y: 0.25, zf: 0.42, zr: 0.45 };

// Colour sets close to the real parts, each from one shot of mixed pellets: three base tones, an accent, a pale streak.
export const SETS = [
  ['#1746c4', '#4a23b4', '#0a9aa6', '#e0217c', '#f7d9a0'],
  ['#0b8fa3', '#1c57c9', '#3fc0a4', '#f2b21c', '#e8f4e4'],
  ['#5a28c0', '#1d3fc4', '#c02394', '#12a7b0', '#f0d5f0'],
  ['#143a9e', '#0d86b5', '#6e2fc4', '#f5b81e', '#dfeefb'],
  ['#c51f74', '#5a27b8', '#1b49c6', '#ffbe2b', '#ffe1ec'],
  ['#0e7f8c', '#233fae', '#8a2ab0', '#e5286f', '#cfeee9'],
  ['#2a2f9e', '#0fa0a0', '#d02a83', '#f7c531', '#f6e7c4'],
  ['#1a62d0', '#7a2fc0', '#10b0a0', '#ef3f5f', '#fbeccb'],
];

export function carBody() {
  const shell = [];
  // Neck, wedge, neck and the rear bar in one outline, the way the mould is cut.
  const half = [[1.2, 0.225, 0.05], [0.62, 0.225, 0.12], [0.5, 0.44, 0.1], [-0.56, 0.65, 0.1], [-0.6, 0.225, 0.12], [-1.08, 0.225, 0.14], [-1.13, 0.75, 0.05], [-1.52, 0.75, 0.06]];
  const ring = [...half.map(([x, z, r]) => [x, z, r]), ...half.slice().reverse().map(([x, z, r]) => [x, -z, r])];
  shell.push(plate(ring, TOP - FLOOR, { bevel: 0.045, steps: 2 }).translate(0, FLOOR, 0));
  // Front wing: a thinner plate, and the nose that ramps down onto it.
  shell.push(plate([[1.535, 0.645, 0.13], [0.99, 0.645, 0.09], [0.99, -0.645, 0.09], [1.535, -0.645, 0.13]], 0.21, { bevel: 0.045 }).translate(0, FLOOR, 0));
  const ramp = (x) => 1 - 0.5 * Math.min(1, Math.max(0, (x + 0.05) / 0.36));
  shell.push(warp(box(0.72, TOP - FLOOR, 0.45, 0.04).translate(-0.02, (TOP - FLOOR) / 2, 0), (x, y, z) => [x, y * ramp(x), z]).translate(1.19, FLOOR, 0));
  // Square spiral on the nose.
  const slope = Math.atan(0.5 * (TOP - FLOOR) / 0.36), key = [[0, -0.15, 0.3, 1], [0.13, 0, 0.3, 0], [0, 0.15, 0.27, 1], [-0.13, 0.03, 0.21, 0], [-0.02, -0.075, 0.2, 1], [0.065, 0.01, 0.17, 0], [0.01, 0.075, 0.1, 1]];
  for (const [x, z, l, along] of key) shell.push(box(along ? l * 0.86 : 0.03, 0.03, along ? 0.03 : l, 0.008).rotateZ(-slope).translate(1.325 + x, FLOOR + (TOP - FLOOR) * ramp(x + 0.155) + 0.008, z));
  // Upright end plates.
  for (const s of [-1, 1]) shell.push(slab([[-1.54, FLOOR, 0.08], [-1.09, FLOOR, 0.08], [-1.09, 0.6, 0.1], [-1.54, 0.66, 0.1]], 0.17, { bevel: 0.055, steps: 2 }).translate(0, 0, s * 0.745));
  // Mounting pins.
  for (const [x, w] of [[AXLES.front, 0.95], [AXLES.rear, 1.0]]) shell.push(cyl(0.07, w, { seg: 10 }).rotateX(Math.PI / 2).translate(x, AXLES.y, 0));
  return part(mergeGeometries(shell), 0);
}

export function carCover() {
  const g = box(0.82, 0.17, 0.34, 0.05).translate(0, 0.085, 0);
  return part(warp(g, (x, y, z) => [x, y * (1 - 0.8 * Math.max(0, (-x + 0.02) / 0.43) ** 1.3), z * (1 - 0.18 * (y / 0.17))]), 0.6);
}
export const COVER = { x: -0.42, y: TOP - 0.012, z: 0 };

export function carHelmet() {
  return part(mergeGeometries([cyl(0.165, 0.09, { b: 0.03, seg: 20 }).translate(0, 0.045, 0), dome(0.125, 0.75, 18).translate(0, 0.085, 0)]), 2.2);
}
export const HELMET = { x: 0.28, y: TOP - 0.005, z: 0 };

export function carWheel(width = 0.4) { return part(cyl(0.25, width, { b: 0.045, seg: 26 }).rotateX(Math.PI / 2), 1); }
export const WHEELS = [[AXLES.front, 1, 0.36], [AXLES.front, -1, 0.36], [AXLES.rear, 1, 0.45], [AXLES.rear, -1, 0.45]].map(([x, s, w]) => ({ x, y: AXLES.y, z: s * (x > 0 ? 0.445 : 0.47), side: s, w }));

// Second element that the wind tunnel adds above the bar.
export function carFlap() {
  const g = plate([[-0.17, -0.66, 0.05], [0.17, -0.66, 0.05], [0.17, 0.66, 0.05], [-0.17, 0.66, 0.05]], 0.07, { bevel: 0.03, steps: 2 });
  return part(warp(g, (x, y, z) => [x, y + 1.1 * (x - 0.17) ** 2, z]).rotateZ(-0.28), 3.4);
}
export const FLAP = { x: -1.4, y: 0.56, z: 0 };

function part(g, n) {
  g.deleteAttribute('uv');
  g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(n), 1));
  return g;
}

// A whole car in one piece, for shelves and floats.
export function wholeCar({ flap = true } = {}) {
  const w = WHEELS.map((o, i) => { const g = carWheel(o.w).translate(o.x, o.y, o.z + o.side * o.w * 0.5); g.attributes.part.array.fill(4.3 + i * 1.7); return g; });
  const parts = [carBody(), carCover().translate(COVER.x, COVER.y, 0), carHelmet().translate(HELMET.x, HELMET.y, 0), ...w];
  if (flap) parts.push(carFlap().translate(FLAP.x, FLAP.y, 0));
  return mergeGeometries(parts);
}

// Marbled plastic: space is folded a few times through sine waves, the way two melts fold into each other in the mould.
const palette = (() => {
  const data = new Uint8Array(SETS.length * 5 * 4);
  SETS.forEach((set, r) => set.forEach((hex, i) => { const n = parseInt(hex.slice(1), 16); data.set([n >> 16, (n >> 8) & 255, n & 255, 255], (r * 5 + i) * 4); }));
  const t = new THREE.DataTexture(data, 5, SETS.length); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
})();

export const MARBLE = /* glsl */`
  uniform sampler2D palette;
  vec3 tone(float row, int i) { return texelFetch(palette, ivec2(i, int(mod(row, ${SETS.length}.0))), 0).rgb; }
  vec3 marble(vec3 p, float seed, float part) {
    // Interpolated values differ in the last bits from pixel to pixel; rounded, the hash below is the same for all of them.
    seed = floor(seed * 64.0 + 0.5) / 64.0; part = floor(part * 64.0 + 0.5) / 64.0;
    float row = seed + (part > 4.0 ? floor(part) : 0.0), s = fract(sin(seed * 12.9898 + part * 4.17) * 43758.5453) * 40.0;
    p = p * 1.75 + vec3(s, s * 1.7, -s * 0.6);
    for (float i = 1.0; i < 5.0; i++) {
      p.x += 0.70 / i * sin(i * 1.7 * p.y + s + i);
      p.y += 0.62 / i * sin(i * 1.6 * p.z + s * 1.3 + 2.0 * i);
      p.z += 0.66 / i * sin(i * 1.9 * p.x + s * 0.7 + 3.0 * i);
    }
    float a = 0.5 + 0.5 * sin(p.x * 1.7 + p.z * 0.6), b = 0.5 + 0.5 * sin(p.y * 2.1 - p.x * 0.8 + 1.0), c = 0.5 + 0.5 * sin(p.z * 2.4 + p.y * 1.2 + 2.0);
    vec3 col = mix(tone(row, 0), tone(row, 1), smoothstep(0.2, 0.8, a));
    col = mix(col, tone(row, 2), smoothstep(0.52, 0.9, b));
    col = mix(col, tone(row, 3), smoothstep(0.72, 0.94, c) * 0.92);
    float fold = 1.0 - abs(sin(p.x * 2.3 + p.y * 1.4)), vein = fold * fold; vein *= vein; vein *= vein;
    return mix(col, tone(row, 4), vein * 0.62 * smoothstep(0.1, 0.7, b + a * 0.4));
  }
  // From one set of colours to another, k from 0 to 1: the plastic is stirred, and the new colours come up in it here sooner and there later.
  vec3 dyed(vec3 p, float was, float now, float part, float k) {
    if (k >= 1.0) return marble(p, now, part);
    p += 0.17 * sin(3.1416 * k) * sin(p.yzx * 3.1 + vec3(0.0, 2.0, 4.0) + k * 5.0);
    float late = 0.5 + 0.25 * sin(p.x * 2.3 + 1.7 * sin(p.z * 2.9)) + 0.25 * sin(p.z * 3.1 - p.x * 1.4 + 2.2 * sin(p.y * 2.0));
    return mix(marble(p, was, part), marble(p, now, part), smoothstep(0.0, 1.0, k * 1.7 - late * 0.7));
  }`;

// `seed` picks the colours and their pattern, `last` those from before, and `dyeing` says how far the change is.
export const paintJob = { seed: { value: 1 }, last: { value: 1 }, dyeing: { value: 1 }, palette: { value: palette } };

export function marbled({ instanced = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0, envMapIntensity: 1.1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, paintJob, m.userData.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float part; varying float vPart; varying vec3 vAt; ${instanced ? 'attribute vec2 hue; varying vec2 vHue;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPart = part; vAt = position; ${instanced ? 'vHue = hue;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vPart; varying vec3 vAt; uniform float dyeing; ${instanced ? 'varying vec2 vHue;' : 'uniform float seed, last, melt;'}\n${MARBLE}`)
      .replace('#include <color_fragment>', instanced
        ? 'diffuseColor.rgb = dyed(vAt, vHue.y, vHue.x, vPart, dyeing);'
        : 'diffuseColor.rgb = dyed(vAt, last, seed, vPart, dyeing);')
      .replace('#include <emissivemap_fragment>', instanced ? '' : 'totalEmissiveRadiance += (diffuseColor.rgb * 0.6 + vec3(1.0, 0.28, 0.04) * 0.75) * melt;');
  };
  m.userData.uniforms = instanced ? {} : { melt: { value: 0 } };
  m.customProgramCacheKey = () => `marble${instanced}`;
  return m;
}

export class Car {
  constructor() {
    this.group = new THREE.Group();
    this.skin = marbled();
    const add = (g, at) => { const m = new THREE.Mesh(g, this.skin); m.castShadow = m.receiveShadow = true; if (at) m.position.set(at.x, at.y, at.z); this.group.add(m); return m; };
    this.body = add(carBody());
    this.cover = add(carCover(), COVER);
    this.helmet = add(carHelmet(), HELMET);
    this.flap = add(carFlap(), FLAP);
    this.wheels = WHEELS.map((o, i) => {
      const g = carWheel(o.w).translate(0, 0, o.side * o.w * 0.5); g.attributes.part.array.fill(4.3 + i * 1.7);
      const w = add(g, o); w.userData.home = o; return w;
    });
    this.engine = engine(); this.engine.position.set(-0.4, TOP - 0.02, 0); this.group.add(this.engine);
    // Two small lamps in the nose, lit when it drives off.
    this.lamps = new THREE.Mesh(mergeGeometries([-1, 1].map((s) => box(0.05, 0.09, 0.2, 0.02).translate(1.53, 0.185, s * 0.42))), new THREE.MeshBasicMaterial({ color: '#fff3c4', toneMapped: false }));
    this.group.add(this.lamps);
  }
  // Which parts are fitted: 0 hides a part.
  show({ body = 1, wheels = 1, engine: e = 1, cover = 1, helmet = 1, flap = 1, lamps = 0 } = {}) {
    this.body.visible = !!body; this.wheels.forEach((w) => (w.visible = !!wheels)); this.engine.visible = !!e; this.cover.visible = !!cover; this.helmet.visible = !!helmet; this.flap.visible = !!flap; this.lamps.visible = !!lamps;
  }
  home() {
    this.cover.position.set(COVER.x, COVER.y, 0); this.helmet.position.set(HELMET.x, HELMET.y, 0); this.flap.position.set(FLAP.x, FLAP.y, 0);
    this.cover.rotation.set(0, 0, 0); this.helmet.rotation.set(0, 0, 0); this.flap.rotation.set(0, 0, 0); this.engine.position.set(-0.4, TOP - 0.02, 0); this.body.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0);
    this.wheels.forEach((w) => w.position.set(w.userData.home.x, w.userData.home.y, w.userData.home.z));
  }
}

export function engine() {
  const b = new Build();
  b.box(C.steel, 0, 0, 0, 0.46, 0.09, 0.24, { r: 0.02, ...METAL });
  for (const s of [-1, 1]) { b.add(box(0.44, 0.07, 0.09, 0.02), C.charcoal, 0, 0.1, s * 0.075, { rx: s * 0.5 }); for (let i = 0; i < 3; i++) b.add(cyl(0.028, 0.08, { seg: 8, b: 0.008 }), C.brass, (i - 1) * 0.13, 0.15, s * 0.035, METAL); }
  return b.mesh(toy());
}
