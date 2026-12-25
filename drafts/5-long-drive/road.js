// Asphalt: the main ribbon, the exit ramps, crash barriers and the bridge deck.
import { BufferGeometry, BufferAttribute, Mesh, ShaderMaterial, Vector3, InstancedMesh, BoxGeometry, Matrix4, Quaternion, DataTexture } from 'three';
import { clamp, smooth, lerp } from './shared/kit.js';
import { at, heading, heightAt, slope, PLACES, LENGTH, addRamp } from './route.js';
import { COMMON, FRAG, U, paintMaterial } from './glsl.js';
import { LAND, landUniforms, snowAt } from './land.js';

export const HALF = 4.9;
const v = new Vector3();

// An exit lane opens beside the road before the gantry, then swings away to the right.
export const RAMP = { open: -95, split: 26, end: 230 };
export function rampSide(d) { // centre of the exit lane, d metres past its gantry
  const t = Math.max(0, d - RAMP.split);
  return 7.1 + t * t * 0.00185;
}
const rampY = (d) => -0.0 + 0.00006 * Math.max(0, d - RAMP.split) ** 2;
export const rampPoint = (exit, d, up = 0, out) => at(PLACES.exits[exit] + d, rampSide(d), up + rampY(d), out);
for (let e = 0; e < 4; e++) {
  const pts = [];
  for (let d = RAMP.split; d <= RAMP.end; d += 6) { const p = rampPoint(e, d); pts.push({ x: p.x, y: p.y, z: p.z, s: PLACES.exits[e] + d }); }
  addRamp(pts);
}

const inSpan = (s, [a, b], pad = 0) => s > a - pad && s < b + pad;
const solid = (s) => inSpan(s, PLACES.bridge) || inSpan(s, PLACES.tunnel);

function ribbon(rows, columns, point) {
  // point(row, column) -> [Vector3, side, s, half, type]
  const n = rows * columns, pos = new Float32Array(n * 3), lane = new Float32Array(n * 4), kind = new Float32Array(n * 4), idx = [];
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < columns; c++, i++) {
    const [p, side, s, half, type, edge] = point(r, c);
    pos.set([p.x, p.y, p.z], i * 3); lane.set([side, s, half, type], i * 4);
    kind.set([snowAt(p.x, p.y, p.z), 0, edge, 0], i * 4);
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < columns - 1; c++) { const a = r * columns + c; idx.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('lane', new BufferAttribute(lane, 4)); g.setAttribute('kind', new BufferAttribute(kind, 4));
  g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// The billboard that is lit just now, so that the wet road can mirror it.
const blank = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
export const board = { uBoardPos: { value: new Vector3(0, -999, 0) }, uBoardX: { value: new Vector3(1, 0, 0) }, uBoardH: { value: 1 }, uBoardOn: { value: 0 }, uBoardMap: { value: blank } };

export const roadMaterial = new ShaderMaterial({
  uniforms: { ...U, ...landUniforms, ...board, uExits: { value: PLACES.exits }, uBridge: { value: new Vector3(...PLACES.bridge, 0) } },
  vertexShader: /* glsl */ `${COMMON}
    attribute vec4 lane; attribute vec4 kind;
    varying vec3 vP; varying vec3 vN; varying vec4 vLane; varying vec4 vK;
    void main() { vP = position; vN = normal; vLane = lane; vK = kind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `${FRAG}${LAND}
    uniform vec3 uBoardPos, uBoardX, uBridge; uniform float uBoardH, uBoardOn, uExits[4]; uniform sampler2D uBoardMap;
    varying vec3 vP; varying vec3 vN; varying vec4 vLane; varying vec4 vK;

    float line(float x, float half_, float w) { return smoothstep(half_ + w, half_ - w, abs(x)); }
    float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }

    void main() {
      float side = vLane.x, s = vLane.y, half_ = vLane.z, ramp = vLane.w, a = abs(side);
      vec3 toP = vP - cameraPosition; float dist = length(toP); vec3 v = toP / dist;
      vec3 up = normalize(vN);
      float near = exp(-dist * 0.03), mid = exp(-dist * 0.006);
      vec4 n1 = texture2D(uNoise, vec2(side * 0.05, s * 0.012)), n2 = texture2D(uNoise, vec2(side, s) * 0.23), n3 = texture2D(uNoise, vec2(side, s) * 1.9);

      // asphalt: aggregate, darker wheel tracks, a sealed joint between the lanes
      float lanePos = mix(abs(a - 1.8), a, ramp);
      float track = exp(-pow((lanePos - 0.75) / 0.32, 2.0));
      vec3 c = uRoad * (0.8 + 0.22 * n1.r + 0.16 * (n2.g - 0.5) * mid + (n3.a - 0.5) * 0.5 * near);
      c *= 1.0 - 0.13 * track;
      float seam = line(side + 0.28 + (n1.g - 0.5) * 0.12, 0.022, 0.02 + dist * 0.0012) * mid * (1.0 - ramp);
      c *= 1.0 - 0.45 * seam;
      float crack = smoothstep(0.035, 0.0, abs(texture2D(uNoise, vec2(side * 0.11, s * 0.031) + 0.4).r - 0.5)) * smoothstep(0.52, 0.66, n1.g) * near;
      c *= 1.0 - 0.35 * crack;

      // markings
      float w = max(fwidth(side) * 0.75, 0.008);
      float dash = fract(s / 12.0), dw = fwidth(s) / 12.0;
      float yellow = line(side, 0.075, w) * smoothstep(0.0, dw + 0.004, dash) * smoothstep(0.3 + dw, 0.3 - dw * 0.5, dash) * (1.0 - ramp);
      float broken = 1.0;
      for (int i = 0; i < 4; i++) {
        float d = s - uExits[i];
        float inLane = step(-95.0, d) * step(d, 27.0) * step(0.0, side) * (1.0 - ramp);
        broken = mix(broken, step(0.5, fract(s / 3.4)), inLane);
      }
      float white = line(a - half_ + 0.62, 0.07, w) * broken;
      float worn = 0.72 + 0.4 * n2.r;
      vec3 paintLight = uAmb * 1.05 + uKey * (0.18 + 0.5 * max(uKeyDir.y, 0.0)) + uMid * 0.12;
      float lampOn = beam(vP, up, 0.62), lampPaint = beam(vP, up, 1.0);

      // the lamps light the road
      c += uRoad * LAMP * lampOn * 9.0;

      // sheen: at a flat angle the road is a poor mirror, when wet a good one
      float wet = uWet * smoothstep(0.25, 0.65, n1.r * 0.6 + n1.b * 0.5 + uWet * 0.35);
      vec3 n = normalize(up + vec3(n2.r - 0.5, 0.0, n2.g - 0.5) * mix(0.09, 0.03, wet) * (0.3 + 0.7 * mid) + vec3(n3.r - 0.5, 0.0, n3.g - 0.5) * 0.06 * near);
      vec3 r = reflect(v, n); r.y = abs(r.y);
      float fres = pow(1.0 - max(dot(-v, up), 0.0), 4.0);
      float gloss = (0.10 + 0.75 * wet) * (0.12 + 0.88 * fres);
      c = mix(c, skyBase(r), clamp(gloss * (1.0 - uTunnel), 0.0, 0.86));
      // the sun's own path down the road
      vec3 flatR = normalize(vec3(r.x, mix(r.y, max(uSunDir.y, 0.02), 0.82), r.z));
      float path = max(dot(flatR, uSunDir), 0.0);
      c += uSun * (pow(path, 260.0) * 0.55 + pow(path, 40.0) * 0.20) * fres * smoothstep(-5.0, 1.0, uSunEl) * (1.0 - uTunnel);
      vec3 flatM = normalize(vec3(r.x, mix(r.y, uMoonDir.y, 0.8), r.z));
      c += vec3(0.75, 0.9, 0.95) * pow(max(dot(flatM, uMoonDir), 0.0), 220.0) * fres * uMoon * wet * 0.7 * (1.0 - uTunnel);

      c = mix(c, mix(uGlow, vec3(1.0, 0.78, 0.25), 0.72) * paintLight * worn * 1.15 + vec3(1.0, 0.72, 0.2) * lampPaint * 3.4, yellow * 0.92);
      c = mix(c, vec3(1.0, 0.97, 0.92) * paintLight * worn * 1.1 + LAMP * lampPaint * 3.6, white * 0.92);

      // the lit billboard, mirrored
      if (uBoardOn > 0.01) {
        vec3 bn = normalize(cross(uBoardX, vec3(0.0, 1.0, 0.0)));
        float t = dot(uBoardPos - vP, bn) / dot(r, bn);
        if (t > 0.0) {
          vec3 h = vP + r * t - uBoardPos; float hw = length(uBoardX);
          vec2 q = vec2(dot(h, uBoardX) / (hw * hw), h.y / uBoardH);
          float blur = 0.10 + t * 0.006;
          float in_ = smoothstep(1.0 + blur, 1.0 - blur, abs(q.x)) * smoothstep(1.2 + blur * 5.0, 1.0 - blur * 4.0, abs(q.y));
          c += pow(texture2D(uBoardMap, clamp(q * 0.5 + 0.5, 0.02, 0.98), 4.5).rgb, vec3(2.2)) * in_ * uBoardOn * (0.14 + 0.86 * fres) * (0.25 + wet) * 1.1;
        }
      }

      // the car: contact shadow, the long evening shadow, and its tail lights on the wet road
      vec3 q = (uCarInv * vec4(vP, 1.0)).xyz;
      if (abs(q.x) < 14.0 && q.z > -14.0 && q.z < 26.0) {
        float contact = box(q.xz, vec2(0.74, 1.92));
        float shade = 1.0 - 0.86 * smoothstep(0.55, -0.25, contact);
        vec3 kd = (uCarInv * vec4(uKeyDir, 0.0)).xyz; vec2 run = kd.xz / max(kd.y, 0.1);
        float shadow = 1.0;
        for (int i = 1; i < 6; i++) { float hgt = float(i) * 0.24; shadow = min(shadow, smoothstep(-0.12, 0.10 + hgt * 0.35, box(q.xz + run * hgt, vec2(0.90 - hgt * 0.26, 2.02 - hgt * hgt * 0.75)))); }
        c *= shade * mix(1.0, 0.30 + 0.70 * shadow, uBack);
        vec3 cam = (uCarInv * vec4(cameraPosition, 1.0)).xyz, rr = q - cam; rr.y = -rr.y; rr = normalize(rr);
        rr.x += (n2.r - 0.5) * 0.10; 
        if (rr.z < -0.05 && q.z > 2.1) {
          float t = (2.12 - q.z) / rr.z; vec2 h = vec2(q.x + rr.x * t, rr.y * t + q.y);
          float bar = smoothstep(0.98 + t * 0.05, 0.55, abs(h.x)) * exp(-pow((h.y - 0.68) / (0.13 + t * 0.09), 2.0));
          c += vec3(1.0, 0.05, 0.02) * bar * (0.25 + 0.75 * fres) * (0.12 + wet) * (0.35 + uHead * 0.5 + uBrake * 1.9);
        }
        float pool = exp(-dot(q.xz - vec2(0.0, 3.1), (q.xz - vec2(0.0, 3.1)) * vec2(0.35, 0.22)));
        c += vec3(1.0, 0.06, 0.03) * pool * (0.03 + 0.05 * uHead + 0.30 * uBrake) * (0.4 + n3.r);
      }

      // tunnel lamps on the road
      c += uTunnel * vec3(1.0, 0.66, 0.34) * (uRoad * 5.0 + 0.02) * (0.35 + 0.65 * pow(abs(cos((s - 3580.0) * 0.2618)), 6.0));

      // snow blown over the edges, and thin snakes of it across the lanes
      if (vK.x > 0.01) {
        float drift = smoothstep(half_ - 1.5, half_ - 0.1, a + (n1.r - 0.5) * 2.6 + (n2.r - 0.5) * 0.9);
        float snake = smoothstep(0.60, 0.80, texture2D(uNoise, vec2(side * 0.045 - uTime * 0.03, s * 0.028 + uTime * 0.012)).b + (n2.g - 0.5) * 0.25) * 0.55;
        vec3 snow = mix(uSnowDark, uSnowLit, 0.42 + 0.3 * n2.r + 0.2 * uKeyDir.y) + LAMP * lampOn * 1.3;
        c = mix(c, snow, clamp(max(drift, snake * (1.0 - track * 0.7)), 0.0, 1.0) * vK.x);
      }

      // past the asphalt it is simply land
      float edge = smoothstep(half_ - 0.12 - w, half_ + 0.05 + (n2.g - 0.5) * 0.35, a);
      if (edge > 0.0 && (s < uBridge.x || s > uBridge.y)) c = mix(c, landColour(vP, up, vK), edge * (1.0 - uTunnel));
      gl_FragColor = vec4(toScreen(withHaze(c, vP)), 1.0);
    }`,
});

export function makeRoad(scene) {
  const step = 3, rows = Math.floor(LENGTH / step) + 1, side = [-9, -6.4, -HALF, HALF, 6.4, 9], drop = [0.95, 0.16, 0, 0, 0.16, 0.95];
  const main = ribbon(rows, side.length, (r, c) => {
    const s = Math.min(r * step, LENGTH - 1), hard = solid(s);
    const x = hard && Math.abs(side[c]) > 6 ? Math.sign(side[c]) * (Math.abs(side[c]) > 7 ? 6.35 : 6.0) : side[c];
    return [at(s, x, hard ? 0 : -drop[c]), x, s, HALF, 0, Math.abs(x)];
  });
  const m = new Mesh(main, roadMaterial); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m);

  // the four exits
  for (let e = 0; e < 4; e++) {
    const n = Math.floor((RAMP.end - RAMP.open) / 4) + 1;
    const g = ribbon(n, 5, (r, c) => {
      const d = RAMP.open + r * 4, grow = smooth(RAMP.open, RAMP.open + 62, d), left = lerp(HALF - 0.05, 0, d > RAMP.split ? 1 : 0);
      const mid = rampSide(d), s = PLACES.exits[e] + d;
      const L = d > RAMP.split ? Math.max(mid - 2.5, HALF - 0.05) : left, R = lerp(HALF, mid + 2.5, grow);
      const x = [L, (L + R) / 2, R, R + 1.4, R + 4][c], y = [0, 0, 0, -0.16, -0.95][c];
      return [at(s, x, y + rampY(d) + 0.012), c < 2 ? (c ? 0.9 : Math.min(0, L - mid)) : x - mid, s, 2.5, 1, 2 + Math.abs(x - mid)];
    });
    const q = new Mesh(g, roadMaterial); q.matrixAutoUpdate = false; scene.add(q);
  }
}

// ---- steel: crash barriers with their posts, following the road

export function rail(from, to, side, step = 3) {
  const prof = [[0, 0.46], [0.055, 0.53], [0, 0.6], [0.055, 0.68], [0, 0.75]], n = Math.max(2, Math.ceil((to - from) / step) + 1), pos = [], idx = [];
  for (let r = 0; r < n; r++) {
    const s = Math.min(from + r * step, to), end = Math.min(smooth(from, from + 9, s), smooth(to, to - 9, s));
    for (const [o, y] of prof) { at(s, side - Math.sign(side) * o, y * end - 0.1 * (1 - end), v); pos.push(v.x, v.y, v.z); }
  }
  const k = prof.length;
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < k - 1; c++) { const a = r * k + c; side > 0 ? idx.push(a, a + 1, a + k, a + 1, a + k + 1, a + k) : idx.push(a, a + k, a + 1, a + 1, a + k, a + k + 1); }
  return { pos, idx, posts: Array.from({ length: Math.floor((to - from) / 4) }, (_, i) => [from + 2 + i * 4, side + Math.sign(side) * 0.08]) };
}

export function makeRails(scene) {
  const E = PLACES.exits, pos = [], idx = [], posts = [];
  const spans = [
    [E[0] - 420, E[0] - 300, -5.7], [E[1] - 190, E[1] - 100, 5.7], [PLACES.bridge[0] - 90, PLACES.bridge[0], -5.7], [PLACES.bridge[0] - 14, PLACES.bridge[0], 5.7],
    [PLACES.bridge[0], PLACES.bridge[1], -5.75], [PLACES.bridge[0], PLACES.bridge[1], 5.75], [PLACES.bridge[1], PLACES.bridge[1] + 90, -5.7], [PLACES.bridge[1], PLACES.bridge[1] + 60, 5.7],
    [3700, 3785, -5.7], [3800, 3930, 5.7], [3952, 4075, 5.7], [4080, 4210, -5.7], [4225, 4360, -5.7], [4365, 4474, 5.7],
  ];
  for (const sp of spans) { const r = rail(...sp), o = pos.length / 3; pos.push(...r.pos); for (const i of r.idx) idx.push(i + o); posts.push(...r.posts); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  const steel = paintMaterial({ side: 2, body: /* glsl */ `
    vec3 v = normalize(vP - cameraPosition), r = reflect(v, n);
    c = lit(vec3(0.55, 0.57, 0.6), n) * 0.8 + skyBase(vec3(r.x, abs(r.y) + 0.05, r.z)) * 0.34 * (1.0 - uTunnel);
    c += LAMP * beam(vP, n, 0.6) * 0.8;` });
  const m = new Mesh(g, steel); m.frustumCulled = false; scene.add(m);
  const box = new BoxGeometry(0.1, 0.9, 0.14), im = new InstancedMesh(box, steel, posts.length), M = new Matrix4(), Q = new Quaternion(), Y = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
  posts.forEach(([s, side], i) => im.setMatrixAt(i, M.compose(at(s, side, 0.28, v), Q.setFromAxisAngle(Y, -heading(s)), one)));
  im.frustumCulled = false; scene.add(im);
  return steel;
}
export { clamp, heightAt, slope };
