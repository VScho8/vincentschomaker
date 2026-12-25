// The car: a small coupe lofted through a dozen cross-sections. Forwards is -z, the origin sits on the road between the axles.
import { BufferGeometry, BufferAttribute, Mesh, Group, LatheGeometry, Vector2, Vector3, InstancedMesh, Matrix4, Quaternion, Euler, PlaneGeometry, ShaderMaterial, AdditiveBlending, DynamicDrawUsage, InstancedBufferGeometry, InstancedBufferAttribute } from 'three';
import { clamp, lerp } from './shared/kit.js';
import { COMMON, FRAG, U, paintMaterial } from './glsl.js';

// z | bottom y, bottom half width | widest y, half width | shoulder y, half width | glass foot y, half width | roof edge y, half width | centre y
const STATIONS = [
  [-2.13, 0.30, 0.50, 0.42, 0.58, 0.50, 0.52, 0.535, 0.38, 0.55, 0.22, 0.555],
  [-2.00, 0.21, 0.70, 0.42, 0.79, 0.585, 0.72, 0.63, 0.53, 0.645, 0.32, 0.65],
  [-1.70, 0.17, 0.80, 0.45, 0.885, 0.69, 0.83, 0.715, 0.62, 0.72, 0.40, 0.725],
  [-1.27, 0.16, 0.82, 0.47, 0.915, 0.765, 0.865, 0.775, 0.65, 0.785, 0.44, 0.79],
  [-0.90, 0.15, 0.82, 0.48, 0.895, 0.80, 0.85, 0.845, 0.70, 0.858, 0.54, 0.872],
  [-0.45, 0.15, 0.82, 0.48, 0.882, 0.825, 0.84, 0.90, 0.755, 1.09, 0.60, 1.145],
  [-0.02, 0.15, 0.82, 0.48, 0.885, 0.845, 0.845, 0.93, 0.77, 1.225, 0.585, 1.285],
  [0.42, 0.15, 0.83, 0.49, 0.90, 0.865, 0.865, 0.945, 0.765, 1.215, 0.565, 1.283],
  [0.82, 0.16, 0.84, 0.51, 0.932, 0.885, 0.90, 0.95, 0.745, 1.115, 0.525, 1.195],
  [1.18, 0.18, 0.84, 0.53, 0.95, 0.885, 0.915, 0.935, 0.725, 0.995, 0.47, 1.055],
  [1.55, 0.21, 0.82, 0.56, 0.942, 0.865, 0.895, 0.90, 0.70, 0.92, 0.45, 0.945],
  [1.86, 0.27, 0.78, 0.60, 0.912, 0.845, 0.86, 0.885, 0.70, 0.905, 0.45, 0.912],
  [2.04, 0.34, 0.74, 0.62, 0.872, 0.82, 0.82, 0.885, 0.70, 0.91, 0.45, 0.918],
  [2.10, 0.40, 0.70, 0.62, 0.835, 0.775, 0.785, 0.815, 0.67, 0.83, 0.44, 0.835],
];
export const AXLES = { front: -1.27, rear: 1.18, radius: 0.335 };

const spline = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
const through = (list, f) => { const n = list.length, i = Math.min(n - 2, Math.floor(f)), t = f - i, g = (k) => list[clamp(k, 0, n - 1)]; return spline(g(i - 1), g(i), g(i + 1), g(i + 2), t); };

function bodyGeometry() {
  const LONG = 64, ROUND = 30; // samples along the car, and from sill to centre line
  const cols = STATIONS[0].map((_, c) => STATIONS.map((s) => s[c]));
  const pos = [], coat = [], idx = [];
  const width = ROUND * 2 + 1;
  for (let i = 0; i <= LONG; i++) {
    const f = (i / LONG) * (STATIONS.length - 1), v = cols.map((c) => through(c, f));
    const ys = [v[1], v[1], v[3], v[5], v[7], v[9], v[11]], xs = [0, v[2], v[4], v[6], v[8], v[10], 0];
    for (let j = -ROUND; j <= ROUND; j++) {
      const q = 6 - (Math.abs(j) / ROUND) * 6; // 6 on the centre line above, 0 underneath
      const x = Math.max(0, through(xs, q)) * Math.sign(j), y = through(ys, q);
      pos.push(x, y, v[0]); coat.push(q, v[0]);
    }
  }
  for (let i = 0; i < LONG; i++) for (let j = 0; j < width - 1; j++) { const a = i * width + j; idx.push(a, a + width, a + 1, a + 1, a + width, a + width + 1); }
  // close the nose and the tail
  for (const [row, flip] of [[0, true], [LONG, false]]) {
    const c = pos.length / 3; let x = 0, y = 0, z = 0;
    for (let j = 0; j < width; j++) { y += pos[(row * width + j) * 3 + 1] / width; z = pos[(row * width + j) * 3 + 2]; }
    pos.push(0, y, z + (flip ? -0.03 : 0.035)); coat.push(3, z);
    for (let j = 0; j < width - 1; j++) { const a = row * width + j; flip ? idx.push(c, a, a + 1) : idx.push(c, a + 1, a); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(coat), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const BODY = /* glsl */ `
  vec3 v = normalize(vP - cameraPosition);
  float q = vUv.x, z = vL.z, ax = abs(vL.x), y = vL.y;
  float px = fwidth(y) + fwidth(z) + 0.0015;

  // wheel arches
  float wf = length(vec2(z + 1.27, y - 0.335)), wr = length(vec2(z - 1.18, y - 0.335));
  if (ax > 0.52 && min(wf, wr - 0.012) < 0.385) discard;
  if (!gl_FrontFacing) { gl_FragColor = vec4(toScreen(vec3(0.004, 0.005, 0.008)), 1.0); return; }

  // glass: screen, side windows, rear window, each with a rim of dark seal
  float screen = max(max(4.22 - q, z + 0.30 + (6.0 - q) * 0.10), -0.86 - z);
  float slope = clamp((q - 4.1) / 0.9, 0.0, 1.0);
  float sideW = max(max(4.16 - q, q - 4.93), max(-0.52 + slope * 0.36 - z, z - (1.02 - slope * 0.42)));
  float rear = max(max(4.95 - q, 0.70 + (6.0 - q) * 0.12 - z), z - 1.50 + (6.0 - q) * 0.10);
  float g = min(min(screen, rear), sideW);
  float pillar = smoothstep(0.012, 0.0, abs(z - 0.40)) * step(sideW, 0.0);
  float glass = smoothstep(px, -px, g) * (1.0 - pillar);
  float seal = smoothstep(0.045 + px, 0.03, g);

  vec3 r = reflect(v, n);
  vec3 sky = skyBase(normalize(vec3(r.x, abs(r.y) * 0.9 + 0.02, r.z)));
  sky = mix(sky, mix(uRoad * 0.5, uHor, 0.12), smoothstep(0.06, -0.12, r.y)); // the road seen in the lower flanks
  float horizonLine = exp(-pow(r.y / 0.05, 2.0)) * 0.25;
  float fr = pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  float flake = texture2D(uNoise, vL.xz * 9.0).a - 0.5;

  // silver-blue paint under lacquer
  vec3 paint = vec3(0.30, 0.42, 0.56);
  float k = max(dot(n, uKeyDir), 0.0);
  vec3 col = paint * (uAmb * (0.75 + 0.45 * n.y) + uKey * k * 0.9 + mix(uMid, uTop, 0.4) * 0.42 * (0.5 + 0.5 * n.y)) * (1.0 + flake * 0.10);
  col += sky * (0.13 + 0.78 * fr) + uGlow * horizonLine * uGlowAmt * 0.6;
  col += uSun * pow(max(dot(r, normalize(uSunDir + vec3(0.0, 0.06, 0.0))), 0.0), 60.0) * smoothstep(-3.0, 1.0, uSunEl) * 0.9;
  col += vec3(0.8, 0.9, 1.0) * pow(max(dot(r, uMoonDir), 0.0), 200.0) * uMoon;

  // shut lines
  float door = min(abs(z + 0.56 - (y - 0.5) * 0.12), abs(z - 0.62 - max(0.0, 0.62 - y) * 0.5));
  door = (ax > 0.7 && y > 0.24 && q < 4.1 && q > 0.9) ? door : 1.0;
  float lid = (z > 1.52 && q > 4.6) ? abs(z - 1.56) : 1.0;
  float bonnet = (q > 4.35 && z < -0.92) ? abs(z + 0.95) : (z < -0.95 && z > -1.98 ? abs(q - 4.45) * 0.24 : 1.0);
  float cut = min(min(door, lid), bonnet);
  col *= 1.0 - 0.7 * smoothstep(0.007 + px * 0.5, 0.0, cut);
  col *= mix(0.45, 1.0, smoothstep(0.17, 0.42, y)); // dirt and shade low down

  vec3 pane = vec3(0.012, 0.016, 0.022) + sky * (0.10 + 0.85 * fr) + uGlow * horizonLine * uGlowAmt * 0.3;
  col = mix(col, vec3(0.012, 0.013, 0.016), seal);
  col = mix(col, pane, glass);

  // engine-lid slats, tail panel, diffuser
  if (z > 1.50 && z < 1.90 && q > 5.0) { float f = (z - 1.62) * 22.0, fw = fwidth(f); col *= 1.0 - 0.55 * smoothstep(5.03, 5.10, q) * step(0.0, f) * step(f, 5.0) * smoothstep(0.18 + fw, 0.18 - fw * 0.3, abs(fract(f) - 0.5)) * clamp(1.4 - fw * 1.6, 0.0, 1.0); }
  if (z > 2.02 && y < 0.80) {
    float dark = smoothstep(0.455 + px, 0.445, y + 0.02 * ax);
    col = mix(col, vec3(0.014, 0.016, 0.02) + sky * 0.04, dark);
    float fin = smoothstep(0.012, 0.004, abs(fract(vL.x * 4.0 + 0.5) - 0.5) * 0.25);
    col += dark * fin * sky * 0.06 * step(ax, 0.46);
    float plate = max(ax - 0.21, abs(y - 0.535) - 0.045);
    col = mix(col, mix(vec3(0.5, 0.53, 0.56), vec3(0.03), smoothstep(0.006, 0.0, abs(plate + 0.006))) * (uAmb + uKey * 0.2 + 0.03), smoothstep(px, -px, plate) * 0.8);
    // the light bar: a thin line that swells at its ends
    float h = 0.017 + 0.030 * smoothstep(0.40, 0.70, ax), bar = max(abs(y - 0.688 + 0.03 * ax * ax) - h, ax - 0.755);
    float on = smoothstep(px, -px * 0.5, bar);
    float power = 0.40 + 0.75 * uHead + 2.4 * uBrake;
    vec3 red = mix(vec3(1.0, 0.03, 0.012), vec3(1.0, 0.42, 0.28), clamp(uBrake * 0.8 + smoothstep(0.45, 0.72, ax) * 0.25, 0.0, 1.0));
    col = mix(col, red * power, on);
    col += vec3(1.0, 0.03, 0.01) * exp(-max(bar, 0.0) * 15.0) * (0.10 + 0.22 * uHead + 0.6 * uBrake);
  }
  // round headlamps
  float lampD = length(vec3(ax - 0.64, y - 0.625, z + 1.93)) ;
  float lamp = smoothstep(0.125, 0.115, lampD);
  col = mix(col, mix(vec3(0.05), vec3(1.0, 0.95, 0.86) * (0.25 + uHead * 2.2 + uFlash * 2.0), 0.85), lamp * step(z, -1.75));
  col += uTunnel * vec3(1.0, 0.62, 0.3) * (0.10 + 0.55 * pow(max(n.y, 0.0), 3.0) * (0.3 + 0.7 * pow(abs(cos((vP.x * 0.24 - vP.z * 0.97 + uTime * 0.0) * 0.2618)), 8.0)));
  c = col;`;

function wheelGeometry() {
  // tyre and rim turned on a lathe, lying along x
  const p = [[0.0, 0.055], [0.05, 0.075], [0.07, 0.035], [0.215, 0.022], [0.236, 0.10], [0.262, 0.118], [0.318, 0.108], [0.335, 0.08], [0.335, -0.09], [0.31, -0.115], [0.1, -0.115]].map(([r, y]) => new Vector2(r, y));
  const g = new LatheGeometry(p, 36); g.rotateZ(-Math.PI / 2);
  return g;
}
const WHEEL = /* glsl */ `
  float r = length(vL.yz), turn = atan(vL.z, vL.y);
  vec3 v = normalize(vP - cameraPosition);
  vec3 metal = vec3(0.42, 0.45, 0.5);
  if (r < 0.232) {
    float spoke = smoothstep(0.20, 0.10, abs(fract(turn / 6.28318 * 5.0) - 0.5) * (0.5 + r * 2.2));
    float hub = smoothstep(0.075, 0.065, r), lip = smoothstep(0.205, 0.215, r);
    c = lit(metal, n) + skyBase(vec3(n.x, abs(n.y), n.z)) * 0.16;
    c = mix(vec3(0.006), c, max(max(spoke, hub), lip));
  } else c = lit(vec3(0.028), n) + uHor * 0.012;
  c += uTunnel * vec3(1.0, 0.62, 0.3) * 0.02;`;

export class Car {
  constructor(scene) {
    this.group = new Group(); this.shell = new Group(); this.group.add(this.shell);
    this.body = new Mesh(bodyGeometry(), paintMaterial({ side: 2, body: BODY }));
    this.shell.add(this.body);
    this.wheels = new InstancedMesh(wheelGeometry(), paintMaterial({ side: 2, body: WHEEL }), 4);
    this.wheels.instanceMatrix.setUsage(DynamicDrawUsage); this.wheels.frustumCulled = false;
    this.group.add(this.wheels);
    this.lights = this.makeLights();
    scene.add(this.group);
    this.spin = 0; this.q = new Quaternion(); this.e = new Euler(); this.m = new Matrix4(); this.p = new Vector3(); this.one = new Vector3(1, 1, 1);
  }

  // Soft additive sprites: tail lights, headlamps and the light they put into the air ahead.
  makeLights() {
    const plane = new PlaneGeometry(1, 1), g = new InstancedBufferGeometry(), n = 5, at = new Float32Array(n * 3), look = new Float32Array(n * 3);
    g.index = plane.index; g.attributes.position = plane.attributes.position; g.instanceCount = n;
    // position | size, kind
    const list = [[-0.62, 0.68, 2.2, 1.5, 0], [0.62, 0.68, 2.2, 1.5, 0], [0, 0.68, 2.2, 2.6, 0], [-0.64, 0.62, -2.08, 1.5, 1], [0.64, 0.62, -2.08, 1.5, 1]];
    list.forEach((l, i) => { at.set(l.slice(0, 3), i * 3); look.set([l[3], l[4], i === 2 ? 0.32 : 1], i * 3); });
    g.setAttribute('at', new InstancedBufferAttribute(at, 3)); g.setAttribute('look', new InstancedBufferAttribute(look, 3));
    const m = new Mesh(g, new ShaderMaterial({
      uniforms: { ...U },
      vertexShader: `${COMMON} attribute vec3 at; attribute vec3 look; varying vec2 vQ; varying float vKind; varying float vI;
        void main() {
          vec4 w = modelMatrix * vec4(at, 1.0); vec4 e = viewMatrix * w;
          vec3 dir = normalize((modelMatrix * vec4(0.0, 0.0, look.y > 0.5 ? -1.0 : 1.0, 0.0)).xyz);
          float seen = smoothstep(-0.15, 0.6, dot(dir, normalize(cameraPosition - w.xyz)));
          vQ = position.xy * 2.0; vKind = look.y;
          vI = seen * look.z * (look.y > 0.5 ? uHead * 0.9 * (1.0 + uFlash * 2.0) : 0.10 + 0.34 * uHead + 1.0 * uBrake);
          e.xy += position.xy * look.x * (1.0 + 0.5 * (look.y > 0.5 ? uFlash : uBrake)) * vec2(look.z < 0.5 ? 1.5 : 1.0, 1.0); e.z += 0.25;
          gl_Position = projectionMatrix * e;
        }`,
      fragmentShader: `${FRAG} varying vec2 vQ; varying float vKind; varying float vI;
        void main() { float r = length(vQ); float a = max(0.0, 1.0 - r); a = a * a * a * 0.75 + exp(-r * 9.0) * 0.8 * step(r, 1.0);
          vec3 c = mix(vec3(1.0, 0.07, 0.035), vec3(1.0, 0.88, 0.68), vKind); gl_FragColor = vec4(c * a * vI, 1.0); }`,
      blending: AdditiveBlending, transparent: true, depthWrite: false,
    }));
    m.frustumCulled = false; m.renderOrder = 9;
    this.group.add(m);
    return m;
  }

  // Place the car on the road: position, heading, slope, how hard it turns and how far it has rolled.
  set({ pos, yaw, pitch, roll, steer, rolled, squat }) {
    this.group.position.copy(pos);
    this.group.rotation.set(pitch, -yaw, 0, 'YXZ');
    this.shell.rotation.set(squat, 0, roll);
    const { front, rear, radius } = AXLES, turn = -(rolled / radius);
    for (let i = 0; i < 4; i++) {
      const left = i & 1 ? 1 : -1, isRear = i > 1;
      this.e.set(turn, isRear ? 0 : -steer, 0, 'YXZ');
      this.q.setFromEuler(this.e);
      if (left < 0) this.q.multiply(FLIP);
      this.p.set(left * (isRear ? 0.80 : 0.765), radius, isRear ? rear : front);
      this.one.set(isRear ? 1.18 : 1, 1, 1);
      this.wheels.setMatrixAt(i, this.m.compose(this.p, this.q, this.one));
    }
    this.wheels.instanceMatrix.needsUpdate = true;
    this.group.updateMatrixWorld(true);
    U.uCarInv.value.copy(this.group.matrixWorld).invert();
  }
}
const FLIP = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
export { lerp };
