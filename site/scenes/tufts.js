// Cylinder 2, Formula SAE. Yarn tufts on the suction side of a rear wing: they lie flat while
// the air follows the surface and flutter once the wing stands too steep.
import * as THREE from 'three';
import { bar, rounded } from '../geometry.js';
import { box } from '../toy.js';
import { lerp, smooth, seeded } from '../kit.js';
import { stage, paint, solid } from './stage.js';

const SPAN = 4.2, HIGH = 2.5;
// Two elements: chord, camber, thickness, angle, position of the leading edge.
const PARTS = [{ c: 1.55, m: 0.09, th: 0.13, a: 0.08, x: -0.45, y: 0 }, { c: 0.85, m: 0.1, th: 0.11, a: 0.56, x: 1.02, y: 0.3 }];
function skin({ c, m, th, a, x, y }, u, side) {
  const half = 5 * th * c * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4), px = u * c, py = -4 * m * c * u * (1 - u) + side * half;
  return [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)];
}

export default function tufts(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#d3dade', glow: '#ffffff', lamp: [5, 9, 6], reach: 5, shade: 0.22 });
  const wing = new THREE.Group(), white = paint('#f6f7f8', 0.35), dark = paint('#232b30', 0.45);
  wing.position.y = HIGH; scene.add(wing);
  const U = Array.from({ length: 25 }, (_, i) => (1 - Math.cos((i / 24) * Math.PI)) / 2);
  for (const p of PARTS) solid(bar([...U.map((u) => skin(p, u, -1)), ...U.slice(1, -1).reverse().map((u) => skin(p, u, 1))], -SPAN / 2, SPAN / 2), white, wing);
  const plate = rounded([[-0.75, -0.62], [1.95, -0.62], [2.02, 1.12], [0.35, 1.12], [-0.75, 0.35]], 0.18);
  for (const s of [-1, 1]) { solid(bar(plate, -0.025, 0.025, { bevel: 0.01 }), dark, wing, [0, 0, (s * SPAN) / 2]); solid(box(0.34, HIGH, 0.06, 0.02), dark, scene, [0, HIGH / 2 - 0.05, s * 0.8]); }

  // One tuft is a ribbon of eight pieces; the shader bends it.
  const roots = [], along = [], out = [], info = [], rand = seeded(11);
  PARTS.forEach((p, k) => { const cols = k ? 5 : 7; for (let i = 0; i < cols; i++) for (let j = 0; j < 21; j++) {
    const u = lerp(0.12, 0.9, i / (cols - 1)), at = skin(p, u, -1), q = skin(p, u + 0.02, -1), l = Math.hypot(q[0] - at[0], q[1] - at[1]), d = [(q[0] - at[0]) / l, (q[1] - at[1]) / l];
    roots.push(at[0], at[1], (j / 20 - 0.5) * (SPAN - 0.55)); along.push(d[0], d[1], 0); out.push(d[1], -d[0], 0); info.push(k ? 0.6 + u * 0.55 : u * 0.8, rand());
  } });
  const g = new THREE.InstancedBufferGeometry(), S = 9, pos = [], idx = [];
  for (let i = 0; i < S; i++) { pos.push(i / (S - 1), -1, 0, i / (S - 1), 1, 0); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = info.length / 2;
  for (const [name, list, n] of [['root', roots, 3], ['along', along, 3], ['away', out, 3], ['info', info, 2]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), n));
  const u = { time: { value: 0 }, stall: { value: 0 } };
  const yarn = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 root, along, away; attribute vec2 info; uniform float time, stall; varying float s;
      vec3 bend(float k, float loose) {
        float calm = 0.18 * sin(time * 7.0 + info.y * 40.0), wild = 3.1 * sin(time * (3.0 + 3.0 * info.y) + info.y * 60.0) + 1.3 * sin(time * 11.0 + info.y * 90.0 + k * 2.0);
        float a = mix(calm, wild, loose); a += a >= 0.0 ? 0.001 : -0.001;
        float lift = 0.05 + loose * (0.45 + 0.35 * sin(time * 6.0 + info.y * 70.0));
        return root + 0.3 * (along * sin(a * k) / a + cross(away, along) * (1.0 - cos(a * k)) / a + away * (0.03 + lift * k * k));
      }
      void main() {
        s = position.x; float loose = smoothstep(-0.1, 0.12, info.x - 1.25 + stall * 1.15);
        vec4 p = modelViewMatrix * vec4(bend(s, loose), 1.0), q = modelViewMatrix * vec4(bend(s + 0.04, loose), 1.0);
        vec2 d = normalize(q.xy - p.xy + vec2(1e-5)); p.xy += vec2(-d.y, d.x) * position.y * 0.017; p.z += 0.02;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying float s; void main() { gl_FragColor = vec4(mix(vec3(0.62, 0.0, 0.2), vec3(0.86, 0.02, 0.33), smoothstep(0.0, 0.35, s)), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  yarn.frustumCulled = false; wing.add(yarn);

  // Faint streaks of wind.
  const streak = [], lane = []; for (let i = 0; i < 90; i++) { const y = lerp(0.9, 4.4, rand()), z = lerp(-3.2, 3.2, rand()), r = rand(); streak.push(0, y, z, 1, y, z); lane.push(r, r); }
  const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.Float32BufferAttribute(streak, 3)); lines.setAttribute('lane', new THREE.Float32BufferAttribute(lane, 1));
  const wind = new THREE.LineSegments(lines, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'attribute float lane; uniform float time; varying float a; void main() { float x = mod(lane * 47.0 + time * (4.0 + 2.0 * lane), 12.0) - 6.0; a = smoothstep(6.0, 3.0, abs(x)) * position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(x + position.x * 1.1, position.yz, 1.0); }',
    fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(0.36, 0.47, 0.54, a * 0.5); }',
  }));
  wind.frustumCulled = false; scene.add(wind);
  return {
    scene, camera,
    update({ t, time }) {
      const tilt = 0.34 * (smooth(0.3, 0.58, t) - smooth(0.74, 0.94, t));
      wing.rotation.z = tilt; u.time.value = time % 600; u.stall.value = smooth(0.12, 0.3, tilt);
      return { shot: { at: [0.5, HIGH + 0.15, 0], az: lerp(74, 48, t), el: lerp(-3, -7, t), w: 5.4, h: 4.4 }, note: tilt > 0.17 ? 'Too steep: the air lets go' : '' };
    },
  };
}
