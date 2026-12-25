// The ground: one height function for the whole route, meshed finely near the road and coarsely far away.
import { BufferGeometry, BufferAttribute, Mesh, ShaderMaterial, CanvasTexture, Vector3, Vector4, Matrix4, LinearMipmapLinearFilter, DoubleSide } from 'three';
import { clamp, lerp, smooth, seeded, make } from './shared/kit.js';
import { noise, fbm, ridge } from './noise.js';
import { nearRoad, heightAt, at, plan, PLACES, LENGTH, heading } from './route.js';
import { COMMON, FRAG, U } from './glsl.js';
import { CITY, city } from './sky.js';

// Road position by northing, to keep a corridor open between the hills.
const axis = (() => {
  const t = new Float32Array(260);
  const pts = plan().filter((p) => p[2] < 3700);
  for (let i = 0, j = 0; i < t.length; i++) { const z = -i * 16; while (j < pts.length - 1 && pts[j][1] > z) j++; t[i] = pts[j][0]; }
  return (z) => { const f = clamp(-z / 16, 0, t.length - 1.01), i = f | 0; return lerp(t[i], t[i + 1], f - i); };
})();

export const RIDGE = { z: -1020, top: 70 }; // where the first name stands
export const LOOKOUT = at(PLACES.end);
export const WATER = -6;
const riverMid = (x) => -2736 + 70 * Math.sin((x - 390) / 420);

export function natural(x, z) {
  const n = -z, off = x - axis(z), side = Math.abs(off);
  const lumps = noise(x * 0.0125, z * 0.0125);

  // plains: long swells crossing the road, flattening out to the sides
  const swell = n < 850 ? heightAt(n + 26 * noise(x * 0.004, 3.7) * smooth(20, 200, side)) : 5;
  let plain = lerp(swell, 6 + 4 * noise(x * 0.0021, z * 0.0021), smooth(180, 620, side)) + lumps * 1.5 * smooth(14, 90, side) * smooth(20, 120, Math.abs(n - 870));
  plain += smooth(330, 1250, side) * (10 + 92 * (0.5 + 0.5 * noise(x * 0.0023, z * 0.0021 + 4)));

  // round hills after the first name
  const base = lerp(8, 34, smooth(1300, 3200, n));
  const roll = Math.pow(0.5 + 0.5 * noise(x / 430, z / 360), 1.6) * 118 + 22 * noise(x / 170 + 9, z / 150);
  const hills = base + smooth(34, 460, side) * (14 + roll * (0.75 + 0.5 * smooth(400, 1500, side)));
  let h = lerp(plain, hills, smooth(1080, 1420, n));

  // the long ridge that carries "Vincent"
  if (n > 900 && n < 1330) {
    const rx = smooth(-760, -205, x) * (1 - smooth(178, 285, x)), crest = RIDGE.top - 6 + 5 * Math.cos(x / 125) - 3 * smooth(120, 180, Math.abs(x));
    const fold = noise(x / 52, 2.5) * 13 + noise(x / 19, 7.5) * 4, foot = 936 + fold * 0.8;
    const face = smooth(foot, 1003, n), folds = fold * Math.sin(face * Math.PI) * 0.9;
    h += rx * (face * crest + folds) * (1 - smooth(1052, 1310, n));
  }

  // wooded slopes past the river, kept low to the left so the city shows
  if (n > 2500) {
    const az = Math.atan2(x - 390, n - 2735), open = n > 2735 ? 1 - smooth(0.42, 0.8, Math.abs(az)) : 0;
    const wood = lerp(26, 52, smooth(2880, 3340, n)) + smooth(20, 380, side) * open * (60 + 230 * Math.pow(0.5 + 0.5 * noise(x / 380 + 5, z / 330), 1.4) + 26 * noise(x / 120, z / 110));
    h = lerp(h, lerp(12 + 8 * lumps, wood, Math.max(open, smooth(3300, 3700, n) * (x > 0 ? 1 : 0.4))), smooth(2700, 2900, n));
    const river = smooth(92, 176, Math.abs(z - riverMid(x)));
    h = lerp(-15, h, river);
  }

  // the mountains
  if (n > 3230) {
    const up = 60 + 0.316 * clamp(n - 3430, 0, 290) + 0.42 * clamp(n - 3720, 0, 420);
    const crag = ridge(x / 620 + 2.2, z / 620, 5);
    const north = smooth(3700, 4700, n) * (1 - smooth(900, 1500, x)) * crag * 760;
    const west = smooth(360, -500, x) * crag * 620;
    let m = up + north + west + lumps * 5 * smooth(20, 90, side);
    m += 46 * Math.exp(-(((n - 3382 + 0.24 * (x - 450)) / 46) ** 2)); // the spur the tunnel goes through
    m += 9 * noise(x / 75, z / 75) * smooth(16, 80, nearRoad(x, z).d);
    const fall = smooth(676, 1010, x + 0.28 * (n - 3658));
    m = lerp(m, -70 + 60 * crag, fall);
    // peaks across the valley, with a gap where the sun comes up
    const dx = x - LOOKOUT.x, dz = z - LOOKOUT.z, far = Math.hypot(dx, dz), a = Math.atan2(dx, -dz) * 57.3;
    const gap = 1 - 0.74 * Math.exp(-(((a - 77) / 8.5) ** 2));
    m += smooth(1250, 2300, far) * smooth(1150, 1900, x) * gap * (170 + 860 * Math.pow(crag, 1.15)) * (1 - 0.35 * smooth(3000, 4200, far));
    h = lerp(h, m, smooth(3280, 3400, n));
  }
  return h;
}

export function ground(x, z) {
  const h = natural(x, z), r = nearRoad(x, z);
  if (r.d > 71) return h;
  const w = clamp(8 + 1.3 * Math.abs(h - r.y), 12, 60);
  return lerp(r.y - 0.45, h, smooth(9, 9 + w, r.d));
}

export const snowAt = (x, y, z) => Math.max(smooth(3372, 3400, -z + 10 * noise(x / 40, z / 40)), smooth(200, 300, y + 60 * noise(x / 130, z / 130)));
const woodAt = (x, z) => {
  const n = -z, off = x - axis(z), side = Math.abs(off);
  const copse = smooth(0.08, 0.3, noise(x / 210 + 3, z / 190)) * smooth(60, 160, side) * smooth(1150, 1500, n);
  const forest = smooth(2870, 2960, n) * (1 - smooth(3700, 3820, n));
  return Math.max(copse * (1 - smooth(2600, 2700, n)), forest);
};

// ---- the painted plain: field pattern and the long shadows of everything that stands on it

export const PLAIN = new Vector4(-512, -1240, 1024, 1536); // x, z, width, depth
export const plainMap = { value: null };
export const fields = []; // {x, z, h, w} of things that throw a shadow, filled in by the props
export function paintPlain(letters, elevation = 8.4) {
  const W = 1024, H = 1536, c = make('canvas', { width: W, height: H }), g = c.getContext('2d'), r = seeded(8);
  // red: light, green: which crop, blue: how strongly it is drilled in rows
  g.fillStyle = 'rgb(255,120,0)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const strips = [[-512, -330], [-330, -170], [-170, -26], [26, 150], [150, 300], [300, 512]];
  for (const [x0, x1] of strips) {
    let z = 300;
    while (z > -900) {
      const d = 130 + r() * 260, tone = 40 + r() * 190 | 0, rows = r() < 0.62 ? 120 + r() * 135 | 0 : 0;
      g.fillStyle = `rgb(255,${tone},${rows})`;
      g.beginPath();
      const px = (x, zz) => [x - PLAIN.x, zz - PLAIN.y], k = (r() - 0.5) * 26;
      g.moveTo(...px(x0 + 2, z)); g.lineTo(...px(x1 - 2, z + k)); g.lineTo(...px(x1 - 2, z - d + 4 + k)); g.lineTo(...px(x0 + 2, z - d + 4)); g.fill();
      z -= d;
    }
  }
  const len = 1 / Math.tan((elevation * Math.PI) / 180);
  g.globalCompositeOperation = 'multiply';
  g.save(); // each letter falls towards us along +z
  g.translate(-PLAIN.x, letters.z - PLAIN.y); g.scale(1, len); g.fillStyle = 'rgb(20,255,255)';
  letters.draw(g);
  g.restore();
  for (const f of fields) {
    const X = f.x - PLAIN.x, Y = f.z - PLAIN.y, L = f.h * len, grad = g.createLinearGradient(0, Y, 0, Y + L);
    if (f.w > 1.5) {
      grad.addColorStop(0, 'rgb(45,255,255)'); grad.addColorStop(0.7, 'rgb(110,255,255)'); grad.addColorStop(1, 'rgb(255,255,255)');
      g.fillStyle = grad; g.beginPath(); g.ellipse(X, Y + L * 0.62, f.w * 0.5, L * 0.4, 0, 0, 7); g.fill();
      g.fillRect(X - 0.6, Y, 1.2, L * 0.5);
    } else { g.fillStyle = 'rgb(105,255,255)'; g.fillRect(X - 0.5, Y, 1, L); }
  }
  const t = new CanvasTexture(c);
  t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 8; t.flipY = false;
  plainMap.value = t;
}

export const LAND = /* glsl */ `
uniform sampler2D uPlain;
uniform vec4 uTubeA; uniform vec4 uTubeB;
// kind: x snow, y woodland, z distance from the road, w spare
vec3 landColour(vec3 p, vec3 n, vec4 kind) {
  vec3 v = normalize(p - cameraPosition);
  float dist = length(p - cameraPosition);
  float near = exp(-dist * 0.012), mid = exp(-dist * 0.0022);
  vec4 t1 = texture2D(uNoise, p.xz * 0.0042), t2 = texture2D(uNoise, p.xz * 0.031), t3 = texture2D(uNoise, p.xz * 0.21);

  float k = dot(n, uKeyDir);
  float through = pow(max(dot(v, uKeyDir), 0.0), 3.0) * smoothstep(-0.5, 0.12, k); // light shining through grass towards us
  float tone = smoothstep(-0.12, 0.62, k + (t1.r - 0.5) * 0.35 + (t2.r - 0.5) * 0.3 * mid);

  // plains: crops, rows and long shadows, painted from above
  vec2 q = (p.xz - vec2(${PLAIN.x}.0, ${PLAIN.y}.0)) / vec2(${PLAIN.z}.0, ${PLAIN.w}.0);
  float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
  vec4 f = mix(vec4(1.0, 0.45, 0.0, 1.0), texture2D(uPlain, q), inside);
  float gold = smoothstep(1500.0, 900.0, -p.z);
  float sunlit = mix(1.0, f.r, uBack * gold);

  vec3 lit = uGrassLit * mix(vec3(1.0), mix(vec3(0.62, 0.74, 0.7), vec3(1.16, 1.02, 0.82), f.g), 0.8 * gold);
  vec3 dark = uGrassDark * mix(1.0, 0.75 + 0.5 * f.g, gold);
  float row = 0.0;
  if (f.b > 0.05) {
    float x = p.x / 1.7, w = fwidth(x);
    row = (abs(fract(x) - 0.5) * 2.0 - 0.5) * f.b * clamp(1.0 - w * 1.6, 0.0, 1.0);
  }
  tone = clamp(tone + (0.42 + 0.3 * f.g) * through * uBack + row * 0.55 + (t3.r - 0.5) * near * 0.9, 0.0, 1.0) * sunlit;
  vec3 c = mix(dark, lit, tone);
  c += uRim * through * uBack * (0.10 + 0.25 * smoothstep(0.5, 0.75, t3.g) * near) * sunlit;

  // a strip of rough verge, then gravel
  float verge = 1.0 - smoothstep(9.0, 16.0, kind.z + (t2.g - 0.5) * 6.0);
  c = mix(c, mix(dark, lit, tone * 0.55) * 0.92, verge * 0.6);
  float gravel = 1.0 - smoothstep(5.6, 7.4, kind.z + (t3.g - 0.5) * 2.2);
  c = mix(c, mix(uRoad, uGrassLit, 0.25) * (0.75 + 0.6 * t3.a * near + 0.25 * t3.r), gravel * 0.8);

  // woodland seen from above and afar
  float crown = texture2D(uNoise, p.xz * 0.055 + p.y * 0.01).r;
  vec3 wood = mix(uTreeDark, uTreeLit, smoothstep(0.42, 0.78, crown * 0.7 + max(k, 0.0) * 0.5) * 0.75);
  c = mix(c, wood, kind.y * smoothstep(12.0, 40.0, kind.z));

  // snow, and rock where it is too steep to lie
  if (kind.x > 0.01) {
    vec3 m = normalize(n + (vec3(t1.r, 0.5, t1.g) - 0.5) * 0.45 * smoothstep(120.0, 500.0, dist) + (vec3(t2.r, 0.5, t2.g) - 0.5) * 0.42 * mid);
    float km = dot(m, uKeyDir);
    float sun = smoothstep(uAlp - 70.0, uAlp + 90.0, p.y + (t1.g - 0.5) * 60.0);
    float s = smoothstep(-0.05, 0.5, km);
    vec3 snowDark = uSnowDark * (0.86 + 0.3 * t1.r) + uTop * 0.05;
    vec3 snow = mix(snowDark, uSnowLit, s * mix(0.3, 1.0, sun));
    snow = mix(snow, vec3(1.0, 0.42, 0.25) * 1.05, sun * s * (1.0 - smoothstep(0.0, 300.0, uAlp - 40.0)) * 0.0 + sun * s * smoothstep(60.0, 560.0, uAlp) * 0.62);
    snow += uKey * pow(max(dot(reflect(v, m), uKeyDir), 0.0), 18.0) * 0.25 * near;
    snow += step(0.985, texture2D(uNoise, p.xz * 1.7).a) * near * near * 0.35; // glints
    float steep = smoothstep(0.76, 0.60, n.y + (t2.r - 0.5) * 0.34 * mid + (t1.b - 0.5) * 0.16);
    vec3 rock = mix(uRockDark, uRockLit, clamp(smoothstep(-0.1, 0.8, km) * mix(0.35, 1.0, sun) + (t2.b - 0.5) * 0.7 * mid + (t1.g - 0.5) * 0.25, 0.0, 1.0));
    c = mix(c, mix(snow, rock, steep * 0.92), kind.x);
  }
  c += c * LAMP * beam(p, n, 0.35) * mix(5.5, 1.6, kind.x);
  return c;
}
// Inside the tunnel's bore, in plan and height: nothing of the hill may show there.
bool inBore(vec3 p) {
  vec2 a = uTubeA.xz, b = uTubeB.xz, d = b - a;
  float t = dot(p.xz - a, d) / dot(d, d);
  vec2 off = p.xz - (a + d * clamp(t, 0.0, 1.0));
  float floorY = mix(uTubeA.y, uTubeB.y, clamp(t, 0.0, 1.0));
  return t > -0.01 && t < 1.01 && length(off) < 8.2 && p.y > floorY - 2.0 && p.y < floorY + 8.6;
}`;

const tubeA = at(PLACES.tunnel[0]), tubeB = at(PLACES.tunnel[1]);
export const landUniforms = { uPlain: plainMap, uTubeA: { value: new Vector4(tubeA.x, tubeA.y, tubeA.z, 0) }, uTubeB: { value: new Vector4(tubeB.x, tubeB.y, tubeB.z, 0) } };

const VERT = /* glsl */ `${COMMON}
  attribute vec4 kind; varying vec3 vP; varying vec3 vN; varying vec4 vK;
  void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal; vK = kind; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;

// ---- meshing

const CELLS = 16, BLOCK = 768;
function gather(x0, z0, size, out) {
  // distance from the tile to the road decides how fine it has to be
  const c = size / 2, cx = x0 + c, cz = z0 + c;
  let d = 1e9;
  for (const p of path) { const dx = Math.max(0, Math.abs(p[0] - cx) - c), dz = Math.max(0, Math.abs(p[1] - cz) - c), q = dx * dx + dz * dz; if (q < d) d = q; }
  d = Math.sqrt(d);
  if (size > 96 && d < size * (size > 200 ? 0.62 : 0.3)) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) gather(x0 + a * c, z0 + b * c, c, out);
  else out.push([x0, z0, size, d]);
}
const path = plan();

function block(tiles) {
  const per = (CELLS + 1) ** 2 + 4 * (CELLS + 1), n = tiles.length * per;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), kind = new Float32Array(n * 4), idx = [];
  const E = CELLS + 3, H = new Float32Array(E * E);
  let v = 0;
  for (const [x0, z0, size] of tiles) {
    const step = size / CELLS, start = v;
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) H[j * E + i] = ground(x0 + (i - 1) * step, z0 + (j - 1) * step);
    const put = (i, j, drop) => {
      const x = x0 + i * step, z = z0 + j * step, o = (j + 1) * E + i + 1, y = H[o];
      const nx = (H[o - 1] - H[o + 1]) / (2 * step), nz = (H[o - E] - H[o + E]) / (2 * step), l = 1 / Math.hypot(nx, 1, nz);
      pos[v * 3] = x; pos[v * 3 + 1] = y - drop; pos[v * 3 + 2] = z;
      nor[v * 3] = nx * l; nor[v * 3 + 1] = l; nor[v * 3 + 2] = nz * l;
      kind[v * 4] = snowAt(x, y, z); kind[v * 4 + 1] = woodAt(x, z); kind[v * 4 + 2] = Math.min(60, nearRoad(x, z).d);
      v++;
    };
    for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) put(i, j, 0);
    const R = CELLS + 1, id = (i, j) => start + j * R + i;
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1);
      if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    // a short curtain round every tile hides the joints between coarse and fine
    const drop = step * 0.5;
    const edge = (f, flip) => {
      const s = v; for (let i = 0; i <= CELLS; i++) { const [a, b] = f(i); put(a, b, drop); }
      for (let i = 0; i < CELLS; i++) { const p = id(...f(i)), q = id(...f(i + 1)), r = s + i, t = s + i + 1; flip ? idx.push(p, q, r, q, t, r) : idx.push(p, r, q, q, r, t); }
    };
    edge((i) => [i, 0], false); edge((i) => [i, CELLS], true); edge((i) => [0, i], true); edge((i) => [CELLS, i], false);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('kind', new BufferAttribute(kind, 4));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

export const landMaterial = new ShaderMaterial({
  uniforms: { ...U, ...landUniforms },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `${FRAG}${LAND}
    varying vec3 vP; varying vec3 vN; varying vec4 vK;
    void main() {
      if (inBore(vP)) discard;
      gl_FragColor = vec4(toScreen(withHaze(landColour(vP, normalize(vN), vK), vP)), 1.0);
    }`,
});

// Returns a list of jobs, nearest first, so the page can build the start of the road before anything else.
export function landJobs(scene) {
  const jobs = [];
  for (let z = 1; z > -9; z--) for (let x = -4; x < 6; x++) {
    const x0 = x * BLOCK, z0 = (z - 1) * BLOCK, near = Math.min(...path.map((p) => Math.hypot(p[0] - x0 - BLOCK / 2, p[1] - z0 - BLOCK / 2)));
    if (near > 2900) continue;
    if (z0 > 0 && Math.abs(x0 + BLOCK / 2) > 1600) continue; // behind the start
    const tiles = [];
    gather(x0, z0, BLOCK, tiles);
    jobs.push({ order: Math.hypot(x0 + BLOCK / 2, z0 + BLOCK / 2 + 500), run() { const m = new Mesh(block(tiles), landMaterial); m.matrixAutoUpdate = false; scene.add(m); } });
  }
  return jobs.sort((a, b) => a.order - b.order);
}

// ---- the river

export function makeWater(scene) {
  const g = new BufferGeometry(), pos = [], idx = [];
  const n = 40;
  for (let i = 0; i <= n; i++) { const x = lerp(-2600, 3000, i / n), z = riverMid(x); pos.push(x, WATER, z + 210, x, WATER, z - 210); }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeBoundingSphere();
  const m = new Mesh(g, new ShaderMaterial({
    uniforms: { ...U, uCityMap: city },
    vertexShader: `${COMMON} varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `${FRAG}${CITY}
      varying vec3 vP;
      void main() {
        vec3 v = normalize(vP - cameraPosition);
        float dist = length(vP - cameraPosition);
        vec2 a = texture2D(uNoise, vP.xz * vec2(0.012, 0.03) + uTime * vec2(0.004, 0.011)).rg - 0.5;
        vec2 b = texture2D(uNoise, vP.xz * vec2(0.05, 0.09) - uTime * vec2(0.009, 0.017)).rg - 0.5;
        vec2 w = a * 0.09 + b * 0.07;
        vec3 n = normalize(vec3(w.x, 1.0, w.y));
        vec3 r = reflect(v, n); r.y = abs(r.y);
        float fres = 0.1 + 0.9 * pow(1.0 - max(dot(-v, n), 0.0), 3.0);
        vec3 c = mix(uTop * 0.55, skyBase(r), fres);
        float mass; vec3 lights = cityAt(vec3(r.x, r.y * 0.9, r.z), 0.055, mass);
        c = mix(c, uHaze * 0.4, mass * 0.55 * uCity) + lights * uCity * 1.5 * fres;
        // the moon's path
        float m = max(dot(normalize(vec3(r.x, r.y * 0.42 + uMoonDir.y * 0.58, r.z)), uMoonDir), 0.0);
        c += vec3(0.8, 0.9, 0.95) * (pow(m, 900.0) * 2.4 + pow(m, 90.0) * 0.16) * uMoon;
        c += uSun * pow(max(dot(r, uSunDir), 0.0), 300.0) * uGlowAmt * step(0.0, uSunEl) * 1.5;
        gl_FragColor = vec4(toScreen(withHaze(c, vP)), 1.0);
      }`,
  }));
  m.matrixAutoUpdate = false;
  scene.add(m);
}

// ---- a sea of cloud in the valley under the pass

export function makeCloudSea(scene) {
  const nx = 90, nz = 90, x0 = 660, z0 = -5300, w = 3600, d = 3900, pos = [], idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) pos.push(x0 + (i / nx) ** 1.5 * w, 58, z0 + (j / nz) * d);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius += 60;
  const m = new Mesh(g, new ShaderMaterial({
    uniforms: { ...U },
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `${COMMON} varying vec3 vP; varying float vH;
      float swell(vec2 p) { vec2 t = vec2(uTime * 0.0009, uTime * 0.0004); return texture2D(uNoise, p * 0.00042 + t).r * 0.65 + texture2D(uNoise, p * 0.0013 - t).r * 0.35; }
      void main() { vP = position; vH = swell(vP.xz); vP.y += (vH - 0.5) * 120.0; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: /* glsl */ `${FRAG} varying vec3 vP; varying float vH;
      void main() {
        vec3 v = normalize(vP - cameraPosition);
        vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); n *= sign(n.y);
        vec4 t = texture2D(uNoise, vP.xz * 0.0031 + uTime * 0.0006);
        n = normalize(n + (vec3(t.r, 0.5, t.g) - 0.5) * 0.9);
        float k = smoothstep(-0.1, 0.65, dot(n, uKeyDir) + (vH - 0.5) * 0.9);
        vec3 c = mix(mix(uSnowDark, uHaze, 0.45), mix(uCloudLit, uGlow, 0.35), k);
        c += uGlow * pow(max(dot(v, uGlowDir), 0.0), 8.0) * 0.28 * uGlowAmt;
        float a = smoothstep(660.0, 860.0, vP.x + (t.r - 0.5) * 140.0) * smoothstep(0.0, 0.14, abs(v.y) + 0.06);
        a *= smoothstep(4080.0, 3500.0, vP.x) * smoothstep(-5300.0, -4700.0, vP.z) * smoothstep(-1400.0, -1900.0, vP.z);
        gl_FragColor = vec4(toScreen(withHaze(c, vP)), a * 0.97);
      }`,
  }));
  m.matrixAutoUpdate = false; m.renderOrder = 7;
  scene.add(m);
  return m;
}
export { LENGTH, heading, Vector3, Matrix4 };
