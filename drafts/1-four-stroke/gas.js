// The charge in the cut cylinder: one flat plane at the cut, shaped by the bore, the dome and
// the two ports. The noise is laid out between piston and head, so the gas is squeezed and
// stretched together with them.
import * as THREE from 'three';
import { BORE, CUT, DECK, INTAKE, EXHAUST } from './engine.js';

const points = (v) => Array.from({ length: 6 }, (_, i) => { const p = v.path(i / 5); return new THREE.Vector3(p.x, p.y, p.r); });

const fragment = /* glsl */ `
precision highp float;
varying vec2 vP;
uniform float uTime, uCrown, uPixel, uCool, uPress, uFire, uFront, uHeat, uSmoke, uFade;
uniform vec3 uIn[6], uOut[6];
uniform vec2 uInValve, uOutValve;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.03 + 7.1) * .28 + noise(p * 4.1 + 3.7) * .17; }

float link(vec2 p, vec3 a, vec3 b) { vec2 d = b.xy - a.xy, q = p - a.xy; float t = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * t) - mix(a.z, b.z, t); }
float port(vec2 p, vec3 v[6]) { float d = 9.; for (int i = 0; i < 5; i++) d = min(d, link(p, v[i], v[i + 1])); return d; }

void main() {
  vec2 p = vP;
  float chamber = max(max(uCrown - p.x, p.x - ${DECK.toFixed(2)} - .001), abs(p.y) - ${BORE.toFixed(3)});
  chamber = min(chamber, max(length(p - vec2(1.723, 0.)) - .527, ${DECK.toFixed(2)} - p.x));
  float inlet = p.x > 2. ? port(p, uIn) : 9., outlet = p.x > 2. ? port(p, uOut) : 9.;
  float d = min(chamber, min(inlet, outlet));
  float cover = smoothstep(uPixel, -uPixel, d);
  if (cover <= 0.) discard;
  float inPort = step(inlet, chamber), outPort = step(outlet, chamber) * (1. - inPort);

  // u runs from the crown (0) to the head (1) whatever the volume is.
  float u = (p.x - uCrown) / (2.25 - uCrown), v = p.y / ${BORE.toFixed(3)}, t = uTime;
  vec3 col = vec3(.075, .012, .018);
  float a = .9;

  // Intake: pale streaks fan out from the open valve and roll along the bore.
  vec2 q = p - uInValve; float r = length(q), ang = atan(q.y, q.x);
  float jet = noise(vec2(ang * 9., r * 2.2 - t * 5.)) * noise(vec2(ang * 23. + 4., r * 3.5 - t * 8.));
  float roll = noise(vec2(u * 2.2 + t * 1.7 + v * .6, v * 9. + sin(u * 4. - t) * .8));
  float air = jet * 1.7 * exp(-r * 1.1) + smoothstep(.55, .95, roll) * .34;
  if (inPort > .5) air = .25 + .75 * noise(vec2(p.x * 22. + p.y * 3., p.y * 3. + t * 9.));
  vec3 cool = mix(vec3(.10, .115, .13), vec3(.80, .87, .90), clamp(air, 0., 1.));
  col = mix(col, cool, uCool * (1. - outPort));

  // Compression: the same gas, darker and then glowing as it runs out of room.
  float grain = fbm(vec2(u * 5. + t * .35, v * 5. - t * .2));
  vec3 squeezed = mix(vec3(.16, .010, .018), vec3(1., .30, .05), uPress * uPress * (.35 + .9 * grain));
  squeezed += vec3(.55, .05, .02) * pow(grain, 3.) * (.35 + uPress);
  col = mix(col, squeezed, clamp(uPress * 6., 0., 1.) * (1. - inPort) * (1. - outPort) * (1. - uCool));

  // Combustion: a wrinkled front leaves the plug, then the hot gas cools as it expands.
  if (uFire > 0. && inPort + outPort < .5) {
    vec2 o = p - vec2(2.2, -.01); float w = fbm(vec2(atan(o.y, -o.x) * 3., length(o) * 4. - t * 2.));
    float front = uFront - length(o) + (w - .5) * .34;
    float body = fbm(vec2(u * 3.2 + t * .9, v * 3. + w * 1.6)) + .22 * w;
    float hot = clamp(uHeat * 1.25 - (1. - body) * .75, 0., 1.);
    vec3 flame = mix(vec3(.80, .06, .02), vec3(1., .36, .03), smoothstep(.0, .42, hot));
    flame = mix(flame, vec3(1., .74, .20), smoothstep(.34, .74, hot));
    flame = mix(flame, vec3(1., .97, .86), smoothstep(.70, 1., hot));
    flame += vec3(1., .8, .4) * exp(-abs(front) * 26.) * (1. - uSmoke) * step(uFront, 1.6);
    col = mix(col, flame, uFire * smoothstep(-.01, .03, front));
  }

  // Exhaust: grey, folded, and drawn towards the open valve.
  if (uSmoke > 0.) {
    vec2 e = p - uOutValve; float re = length(e);
    vec2 g = vec2(u * 2.4, v * 2.2) + normalize(e + 1e-4) * t * .9;
    float f1 = fbm(g + vec2(0., t * .25)), f2 = fbm(g * 1.4 + f1 * 2.6 + vec2(t * .3, 0.));
    if (outPort > .5) f2 = fbm(vec2(p.x * 7. + f1, p.y * 5. + t * 5.));
    vec3 smoke = mix(vec3(.10, .085, .09), vec3(.50, .47, .47), smoothstep(.22, .82, f2));
    smoke += vec3(.35, .08, .02) * uHeat * smoothstep(.5, .9, f1);
    col = mix(col, smoke, uSmoke * (1. - inPort));
  }

  // Shade towards the walls so the flat plane reads as a volume.
  float wall = smoothstep(0., .11, -chamber);
  col *= mix(.55, 1., inPort + outPort > .5 ? 1. : wall);
  float idle = (inPort * (1. - uCool) + outPort * (1. - uSmoke));
  a = mix(a, .25, idle);
  gl_FragColor = vec4(col, a * cover * uFade);
}`;

export function buildGas() {
  const geometry = new THREE.PlaneGeometry(1.82, 1.64).translate(1.8, 0, 0);
  const u = {};
  for (const [k, v] of Object.entries({ uTime: 0, uCrown: 1, uPixel: 0.002, uCool: 0, uPress: 0, uFire: 0, uFront: 0, uHeat: 0, uSmoke: 0, uFade: 1, uIn: points(INTAKE), uOut: points(EXHAUST), uInValve: new THREE.Vector2(...INTAKE.on(0.46)), uOutValve: new THREE.Vector2(...EXHAUST.on(0.46)) })) u[k] = { value: v };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, fragmentShader: fragment,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  }));
  mesh.position.z = CUT - 0.004;
  mesh.renderOrder = 2;
  return { mesh, u };
}
