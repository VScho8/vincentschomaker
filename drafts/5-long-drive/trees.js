// Trees and roadside grass as painted cards: silhouettes drawn once into an atlas, then planted in their hundreds.
import { CanvasTexture, InstancedBufferGeometry, InstancedBufferAttribute, PlaneGeometry, ShaderMaterial, Mesh, Vector3, Sphere, LinearMipmapLinearFilter, DoubleSide } from 'three';
import { seeded, make, lerp, clamp, smooth } from './shared/kit.js';
import { COMMON, FRAG, U } from './glsl.js';
import { ground, natural, fields, snowAt } from './land.js';
import { at, nearRoad, heading, PLACES, LENGTH } from './route.js';
import { RAMP } from './road.js';
import { noise } from './noise.js';

const CELL = 512, COLS = 4, ROWS = 3;
// red: light on the leaves, green: how thin the crown is there (light comes through), blue: where snow would lie
function atlas() {
  const c = make('canvas', { width: CELL * COLS, height: CELL * ROWS }), g = c.getContext('2d'), r = seeded(4);
  const ink = (light, thin, snow = 0, a = 1) => `rgba(${clamp(light) * 255 | 0},${clamp(thin) * 255 | 0},${clamp(snow) * 255 | 0},${a})`;
  const cell = (i, draw) => { g.save(); g.beginPath(); g.rect((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL); g.clip(); g.translate((i % COLS) * CELL + CELL / 2, (Math.floor(i / COLS) + 1) * CELL - 6); draw(); g.restore(); };

  function limb(x, y, a, len, w, depth, tips) {
    const x2 = x + Math.sin(a) * len, y2 = y - Math.cos(a) * len;
    g.strokeStyle = ink(0.1, 0.1); g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(lerp(x, x2, 0.5) + (r() - 0.5) * len * 0.2, lerp(y, y2, 0.5), x2, y2); g.stroke();
    if (depth === 0) { tips.push([x2, y2]); return; }
    const n = 2 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) limb(x2, y2, a + (i - (n - 1) / 2) * (0.62 + r() * 0.3) + (r() - 0.5) * 0.24, len * (0.66 + r() * 0.16), w * 0.62, depth - 1, tips);
  }
  // crown: shape(u) gives the outline, clusters of leaves fill it
  function broadleaf(trunk, shape, clusters, spread) {
    const tips = []; limb(0, 0, (r() - 0.5) * 0.06, trunk, 15, 3, tips);
    const blobs = [];
    for (let i = 0; i < clusters; i++) blobs.push(shape(r(), r()));
    blobs.sort((a, b) => a[3] - b[3]);
    const top = Math.min(...blobs.map((b) => b[1] - b[2])), wide = Math.max(...blobs.map((b) => Math.abs(b[0]) + b[2])), low = Math.max(...blobs.map((b) => b[1] + b[2]));
    for (const [bx, by, br] of blobs) for (let k = 0; k < 190; k++) {
      const a = r() * 6.283, q = Math.sqrt(r()) * br * (r() < 0.07 ? 1.13 : 1), x = bx + Math.cos(a) * q * spread, y = by + Math.sin(a) * q * 0.82;
      const up = clamp((by - y) / br * 0.5 + 0.5), hi = clamp((low - y) / (low - top));
      const e = Math.hypot(x / wide, (y - (top + low) / 2) / ((low - top) / 2));
      g.fillStyle = ink(0.10 + 0.62 * up * up * (0.35 + 0.65 * hi) + (r() - 0.5) * 0.08, smooth(0.62, 1.0, e) * smooth(0.25, 0.7, hi + 0.1), up > 0.72 ? 0.8 : 0);
      const s = 4 + r() * 5.5; g.beginPath(); g.ellipse(x, y, s, s * 0.66, r() * 3.14, 0, 7); g.fill();
    }
  }
  const dome = (cx, cy, rx, ry, size) => (u, v) => { const a = Math.PI * (0.02 + 0.96 * u) , q = Math.sqrt(v); return [cx + Math.cos(a) * rx * q, cy - Math.sin(a) * ry * q + (1 - q) * 20, size * (0.75 + 0.5 * v), v + u * 0.1]; };
  cell(0, () => broadleaf(86, dome(0, -172, 158, 236, 58), 58, 1.15));
  cell(1, () => broadleaf(64, dome(6, -138, 180, 176, 54), 60, 1.25));
  cell(2, () => { broadleaf(90, (u, v) => { const y = -90 - u * 370, w = Math.sin(clamp((u + 0.08) / 1.1) * Math.PI) ** 0.7 * 62; return [(v - 0.5) * 2 * w, y, 24, v]; }, 110, 0.95); }); // poplar
  cell(3, () => { for (let i = 0; i < 9; i++) { const bx = -190 + i * 47 + r() * 16, h = 60 + r() * 80; for (let k = 0; k < 240; k++) { const a = r() * 3.14159, q = Math.sqrt(r()), x = bx + Math.cos(a) * q * 58, y = -Math.sin(a) * q * h; g.fillStyle = ink(0.15 + 0.5 * (-y / h) * q + (r() - 0.5) * 0.2, q > 0.8 ? 0.9 : 0.15, q > 0.8 && a > 0.8 && a < 2.3 ? 0.8 : 0); const s = 3 + r() * 4; g.beginPath(); g.ellipse(x, y, s, s * 0.6, r() * 3, 0, 7); g.fill(); } } }); // hedge

  // conifers: a mast, then drooping boughs from the top down
  function pine(height, base, droop, gaps, snowy) {
    g.strokeStyle = ink(0.12, 0.05); g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -height); g.stroke();
    const levels = 27;
    for (let i = levels; i >= 0; i--) {
      const t = i / levels, y = -height + 6 + t * (height - 50), reach = (6 + Math.pow(t, 0.86) * base) * (0.82 + r() * 0.36);
      for (const side of [-1, 1, -0.55, 0.55]) {
        if (r() < gaps) continue;
        const len = reach * Math.abs(side) * (0.8 + r() * 0.35), dir = Math.sign(side), dip = droop * (0.5 + t * 0.7) * (0.8 + r() * 0.5);
        const n = Math.max(6, len / 3.4 | 0), front = Math.abs(side) < 1;
        for (let k = 0; k <= n; k++) {
          const f = k / n, x = dir * len * f, yy = y + dip * f * f * len * 0.5 - Math.sin(f * 3.1) * 3, drop = (1 - f * 0.55) * (13 + t * 13);
          for (let m = 0; m < 3; m++) {
            const lean = dir * (0.3 + r() * 0.5), ln = drop * (0.5 + r() * 0.7);
            g.strokeStyle = ink(0.18 + (front ? 0.24 : 0.08) * (1 - m * 0.2) + r() * 0.16 + (1 - t) * 0.12, f > 0.74 ? 0.75 : 0.12, 0); g.lineWidth = 2.6;
            g.beginPath(); g.moveTo(x, yy); g.lineTo(x + lean * ln * 0.55, yy + ln); g.stroke();
          }
          if (snowy) { g.fillStyle = ink(0.72 + r() * 0.2, 0.4, 1); g.beginPath(); g.ellipse(x, yy + 1, 5.5, 3.6 + (1 - f) * 2.5, dir * 0.35, 0, 7); g.fill(); }
          else { g.fillStyle = ink(0.62 + r() * 0.2, 0.35, 0.95); g.fillRect(x - 2, yy - 0.5, 4, 1.8); }
        }
      }
    }
  }
  cell(4, () => pine(488, 118, 0.7, 0.04, false));
  cell(5, () => pine(470, 92, 0.95, 0.12, false));
  cell(6, () => pine(480, 108, 0.85, 0.03, true));
  cell(7, () => pine(440, 84, 1.05, 0.10, true));

  // grass: tall seeded stems, a short tuft, and one snowed under
  const grass = (n, h, seed) => { for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 490, l = h * (0.45 + r() * 0.75) * (1 - Math.pow(Math.abs(x) / 262, 4)), b = (r() - 0.5) * l * 0.55, w = 1.3 + r() * 2.4; const tone = 0.25 + r() * 0.5; for (let k = 0; k < 7; k++) { const f = k / 7, f2 = (k + 1) / 7; g.strokeStyle = ink(tone * (0.35 + 0.75 * f2), 0.15 + 0.85 * f2); g.lineWidth = w * (1 - f * 0.72) + 0.7; g.beginPath(); g.moveTo(x + b * f * f, -l * f); g.lineTo(x + b * f2 * f2, -l * f2); g.stroke(); } if (seed && r() < 0.42) { g.fillStyle = ink(tone + 0.3, 1); g.beginPath(); g.ellipse(x + b * 1.03, -l - 5, 3.2, 11, b / l * 1.6, 0, 7); g.fill(); } } };
  cell(8, () => grass(260, 330, true));
  cell(9, () => grass(330, 190, false));
  cell(10, () => grass(230, 250, true));
  const t = new CanvasTexture(c); t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 4; t.premultiplyAlpha = false;
  return t;
}

const material = () => new ShaderMaterial({
  uniforms: { ...U, uAtlas: { value: atlas() } },
  side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `${COMMON}
    attribute vec4 spot; attribute vec4 look; // x y z height | width, cell, tint, snow
    varying vec2 vQ; varying vec3 vP; varying vec4 vLook; varying vec2 vC;
    void main() {
      vec3 to = cameraPosition - spot.xyz; to.y = 0.0; to = normalize(to);
      vec3 right = vec3(to.z, 0.0, -to.x);
      vC = position.xy;
      float bend = step(7.5, look.y) * 0.16 + 0.012;
      float wind = sin(uTime * 1.4 + spot.x * 0.13 + spot.z * 0.09) + 0.5 * sin(uTime * 3.1 + spot.z * 0.7);
      float h = position.y + 0.5;
      vP = spot.xyz + right * (position.x * look.x + wind * bend * h * h * min(spot.w, 3.0)) + vec3(0.0, h * spot.w, 0.0);
      float flip = look.z > 0.5 ? -1.0 : 1.0;
      vec2 cell = vec2(mod(look.y, ${COLS}.0), ${ROWS - 1}.0 - floor(look.y / ${COLS}.0));
      vQ = (cell + vec2(position.x * flip * 0.985 + 0.5, h * 0.985 + 0.006)) / vec2(${COLS}.0, ${ROWS}.0);
      vLook = look;
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    }`,
  fragmentShader: /* glsl */ `${FRAG}
    uniform sampler2D uAtlas;
    varying vec2 vQ; varying vec3 vP; varying vec4 vLook; varying vec2 vC;
    void main() {
      vec4 t = texture2D(uAtlas, vQ);
      float a = clamp((t.a - 0.42) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0);
      if (a < 0.1) discard;
      vec3 v = normalize(vP - cameraPosition);
      float grass = step(7.5, vLook.y);
      float against = pow(max(dot(v, uKeyDir), 0.0), 2.0) * uBack; // looking into the light
      vec3 lit = mix(uTreeLit, uGrassLit, grass), dark = mix(uTreeDark, uGrassDark, grass);
      // sun from one side models the crown
      vec3 right = normalize(vec3(-v.z, 0.0, v.x));
      float sideLight = 0.5 + 0.5 * dot(right, uKeyDir) * vC.x * 2.6;
      float tone = t.r * (0.55 + 0.9 * sideLight) * (0.82 + 0.36 * fract(vLook.z * 7.0));
      tone = mix(tone, t.r * 0.55, against * (1.0 - grass) * 0.7);
      vec3 c = mix(dark, lit, clamp(tone, 0.0, 1.0));
      c += uRim * t.g * t.g * against * mix(0.62, 0.30, grass);
      vec3 soil = mix(dark, lit, 0.35 + 0.5 * uBack) * mix(vec3(1.0), vec3(1.08, 0.98, 0.8), uBack); // the foot of a tuft is the colour of the field
      c = mix(c, mix(soil, c * 0.5 + lit * 0.6, t.g), grass * 0.85);
      float snow = t.b * vLook.w;
      c = mix(c, mix(uSnowDark, uSnowLit, clamp(t.r * (0.35 + 0.9 * sideLight), 0.0, 1.0)), snow);
      float foot = smoothstep(0.0, 0.25, vC.y + 0.5);
      c *= mix(mix(0.62, 1.0, foot), 1.0, grass);
      c += (mix(lit, vec3(0.5), 0.25 + 0.4 * snow) * 1.1 + 0.05) * LAMP * beam(vP, vec3(0.0, 1.0, 0.0), 0.85) * (0.4 + 0.9 * t.r) * mix(2.6, 4.2, grass);
      gl_FragColor = vec4(toScreen(withHaze(c, vP)), a);
    }`,
});

// Everything planted, as [x, y, z, height, width, cell, tint, snow]
function plant() {
  const list = [], r = seeded(77), p = new Vector3();
  const underSign = (s, side) => Math.abs(side) < 22 && PLACES.exits.some((e) => s > e - 50 && s < e + 6); // the gantries stand free
  const add = (x, z, h, cell, w = h, snow = 0, y = null) => list.push([x, (y ?? ground(x, z)) - 0.02 * h, z, h, w, cell, r(), snow]);

  // golden hour: a few big trees on the crest in front of the name, rows along the field edges
  const crest = [[-141, -742, 15, 0], [-129, -752, 11, 1], [-117, -738, 13, 0], [-101, -760, 6, 3], [-66, -770, 9, 1], [-57, -765, 7, 3], [47, -748, 6, 3], [58, -742, 12, 1], [70, -752, 9, 0], [104, -760, 6, 3], [121, -744, 14, 0], [137, -738, 17, 1], [152, -752, 11, 0], [166, -748, 7, 3]];
  for (const [x, z, h, c] of crest) { add(x, z, h, c, h * (c === 3 ? 2.6 : 1.05)); fields.push({ x, z, h: h * 0.92, w: h * (c === 3 ? 2 : 0.72) }); }
  for (const [x, from, to, gap, cell] of [[-172, -20, -680, 26, 2], [-332, 60, -800, 34, 0], [152, 40, -560, 31, 0], [302, 0, -820, 38, 1], [-60, 110, -120, 40, 1], [44, 160, -40, 44, 0]]) {
    for (let z = from; z > to; z -= gap * (0.75 + r() * 0.5)) {
      if (r() < 0.14) continue;
      const h = (cell === 2 ? 17 : 11) * (0.7 + r() * 0.6), xx = x + (r() - 0.5) * 5, k = cell === 2 ? 2 : r() < 0.5 ? 0 : 1;
      add(xx, z, h, k, cell === 2 ? h * 0.9 : h * 1.05); fields.push({ x: xx, z, h: h * 0.92, w: h * (cell === 2 ? 0.26 : 0.7) });
    }
  }
  // the ends and the back of the long ridge
  for (let i = 0; i < 70; i++) { const left = r() < 0.55, x = left ? -205 - r() * 210 : 186 + r() * 46, z = -985 - r() * 80; add(x, z, 8 + r() * 11, r() < 0.7 ? 0 : 1); }
  for (let i = 0; i < 46; i++) { const x = -200 + r() * 400, z = -946 - r() * 26; if (nearRoad(x, z).d > 13) add(x, z, 4 + r() * 7, r() < 0.4 ? 3 : 1); }

  // copses and hedgerow trees on the round hills
  for (let i = 0; i < 1500; i++) {
    const s = lerp(1150, 2830, r()), side = (r() < 0.5 ? -1 : 1) * (17 + Math.pow(r(), 1.7) * 420); at(s, side, 0, p);
    if (nearRoad(p.x, p.z).d < 17 || underSign(s, side)) continue;
    const thick = smooth(0.02, 0.34, noise(p.x / 210 + 3, p.z / 190)); if (r() > thick * 0.85 + 0.035) continue;
    const y = ground(p.x, p.z); if (y < 2) continue;
    const k = r(); add(p.x, p.z, 7 + r() * 9, k < 0.45 ? 0 : k < 0.8 ? 1 : k < 0.9 ? 2 : 4, undefined, 0, y);
  }

  // the forest
  for (let i = 0; i < 5200; i++) {
    const s = lerp(3095, 3640, Math.pow(r(), 0.92)), side = (r() < 0.5 ? -1 : 1) * (10.5 + Math.pow(r(), 1.9) * 330); at(s, side, 0, p);
    const near = nearRoad(p.x, p.z).d; if (near < 10.5 || underSign(s, side)) continue;
    if (s < 3180 && r() > smooth(3095, 3180, s)) continue;
    if (s > 3570 && near < 26 && s < 3700) continue;
    const y = ground(p.x, p.z), h = (12 + r() * 13) * lerp(0.8, 1.15, smooth(10, 40, near)), snow = snowAt(p.x, y, p.z);
    if (snow > 0.5) continue;
    add(p.x, p.z, h, r() < 0.62 ? 4 : 5, h * 0.98, 0, y);
  }

  // snowed-up pines below the pass, thinning with height
  for (let i = 0; i < 2600; i++) {
    const x = lerp(140, 980, r()), z = lerp(-3400, -4080, Math.pow(r(), 1.1)), near = nearRoad(x, z).d; if (near < 11.5) continue;
    if (Math.abs(x - 452) < 34 && z > -3440) continue;
    const y = ground(x, z); if (y < 48 || y > 235) continue;
    const piste = Math.abs(x - (560 + 70 * Math.sin(z / 130))) < 21; if (piste) continue;
    if (r() > smooth(-0.22, 0.32, noise(x / 95 + 2, z / 95)) * (1 - smooth(120, 230, y)) + 0.02) continue;
    if (x > 652 && Math.abs(z + 3658) < 90) continue; // keep the view from the overlook
    add(x, z, 7 + r() * 11, r() < 0.6 ? 6 : 7, undefined, 1, y);
  }

  // grass along both verges
  const dir = new Vector3();
  for (let s = 30; s < 3560; s += s < 1200 ? 0.62 : 1.9) {
    if ((s > PLACES.bridge[0] - 8 && s < PLACES.bridge[1] + 8)) continue;
    for (const k of [-1, 1]) {
      const off = 6.1 + Math.pow(r(), 1.5) * (s < 1200 ? 5.5 : 4); at(s, k * off, 0, p);
      if (PLACES.exits.some((e) => k > 0 && s > e + RAMP.open && s < e + RAMP.end)) continue;
      if (nearRoad(p.x, p.z).d < 6) continue;
      const tallness = smooth(6, 12, off), h = (0.34 + r() * 0.42) * lerp(0.62, 1.35, tallness), y = ground(p.x, p.z) + lerp(0.38, 0.0, smooth(7, 10, off));
      add(p.x, p.z, h, 8 + (r() * 3 | 0), h * lerp(4.2, 3.0, tallness), 0, y);
    }
  }
  return list;
}

export function treeJobs(scene) {
  let list, mat;
  const plane = new PlaneGeometry(1, 1), bucket = 300;
  const buckets = new Map();
  return [
    () => { mat = material(); },
    () => { list = plant(); },
    () => {
      for (const t of list) { const k = `${Math.floor(t[2] / bucket)}:${t[5] > 7 ? 'g' : 't'}`; buckets.has(k) ? buckets.get(k).push(t) : buckets.set(k, [t]); }
      for (const [k, items] of buckets) {
        const n = items.length, spot = new Float32Array(n * 4), look = new Float32Array(n * 4), lo = new Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(), v = new Vector3();
        items.forEach((t, i) => { spot.set([t[0], t[1], t[2], t[3]], i * 4); look.set([t[4], t[5], t[6], t[7]], i * 4); lo.min(v.set(t[0], t[1], t[2])); hi.max(v); });
        const g = new InstancedBufferGeometry();
        g.index = plane.index; g.attributes.position = plane.attributes.position; g.instanceCount = n;
        g.setAttribute('spot', new InstancedBufferAttribute(spot, 4)); g.setAttribute('look', new InstancedBufferAttribute(look, 4));
        g.boundingSphere = new Sphere(lo.clone().add(hi).multiplyScalar(0.5), lo.distanceTo(hi) / 2 + 26);
        const m = new Mesh(g, mat); m.matrixAutoUpdate = false; m.renderOrder = 1; m.userData.grass = k.endsWith('g'); scene.add(m);
      }
    },
  ];
}
export { natural, heading, LENGTH };
