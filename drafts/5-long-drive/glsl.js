// The light, the haze and the headlamps, written once and shared by every shader.
import { Vector3, Matrix4, Color, ShaderMaterial } from 'three';
import { U } from './palette.js';
import { noiseTexture } from './noise.js';

export const noise = noiseTexture();
Object.assign(U, {
  uNoise: { value: noise },
  uCarInv: { value: new Matrix4() }, // world to car space: -z is forwards, metres
  uFlash: { value: 0 }, // extra headlamp power
  uBrake: { value: 0 },
  uTunnel: { value: 0 }, // 1 inside the tunnel
  uMoonDir: { value: new Vector3() },
  uMist: { value: new Vector3(-905, 24, 0.96) }, // a bank of ground mist lying east to west: z, height scale, strength
});

const NAMES = Object.entries(U).map(([n, u]) => {
  const v = u.value, t = typeof v === 'number' ? 'float' : v.isTexture ? 'sampler2D' : v.isMatrix4 ? 'mat4' : 'vec3';
  return `uniform ${t} ${n};`;
}).join('\n');

export const COMMON = /* glsl */ `
precision highp float;
${NAMES}

// The sky without its disc, stars or cloud. Also used for haze and for reflections, so everything agrees.
vec3 skyBase(vec3 d) {
  float y = max(d.y, 0.0) / uBand;
  vec3 c = mix(uTop, uUp, exp(-max(y - 0.6, 0.0) * 0.42));
  c = mix(c, uMid, exp(-max(y - 0.25, 0.0) * 1.15));
  c = mix(c, uHor, exp(-y * 2.6));
  y *= uBand;
  float az = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), uGlowDir.xz);
  float g = pow(az, 5.0) * exp(-y * 4.2) + 0.35 * pow(az, 24.0) * exp(-y * 1.7);
  return mix(c, uGlow, clamp(g * uGlowAmt, 0.0, 1.0));
}

// Haze thins with height; the integral along the view ray has a closed form.
float hazeAmount(vec3 p) {
  vec3 v = p - cameraPosition;
  float d = length(v), k = uFall * v.y;
  float slab = abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-k)) / k;
  return 1.0 - exp(-uDens * d * exp(-uFall * max(cameraPosition.y - 4.0, -20.0)) * slab);
}
vec3 hazeColour(vec3 dir) {
  vec3 h = skyBase(vec3(dir.x, 0.035, dir.z));
  float toSun = pow(max(dot(normalize(dir), uGlowDir), 0.0), 6.0) * uGlowAmt;
  return mix(uHaze, h, 0.3 + 0.3 * toSun);
}

// Two dipped headlamps in car space: a bright patch ahead, a cut-off just above the bonnet, a little spill upwards.
float beam(vec3 world, vec3 n, float retro) {
  vec3 q = (uCarInv * vec4(world, 1.0)).xyz;
  float z = -q.z - 1.9;
  if (z < 0.0 || z > 260.0) return 0.0;
  float w = 1.0 + z * 0.2;
  float l = exp(-pow((q.x - 0.62) / w, 2.0)) + exp(-pow((q.x + 0.62) / w, 2.0));
  float up = (q.y - 0.62 + z * 0.006) / (0.35 + z * 0.05);
  float cut = up > 0.0 ? 0.16 * exp(-up * 0.35) + 0.84 * exp(-up * up * 1.6) : 1.0;
  vec3 dir = normalize(vec3(q.x, q.y - 0.62, -z));
  vec3 m = (uCarInv * vec4(n, 0.0)).xyz;
  float face = mix(clamp(dot(m, -dir) * 1.6 + 0.12, 0.0, 1.0), 1.0, retro);
  float fall = smoothstep(0.0, 5.0, z) / (1.0 + pow(z / 30.0, 2.0));
  return l * cut * face * fall * uHead * (1.0 + uFlash);
}
const vec3 LAMP = vec3(1.0, 0.86, 0.66);

`;
// Fragment shaders also need the way to the screen: soft shoulder, sRGB, dither.
export const FRAG = COMMON + /* glsl */ `
vec3 withHaze(vec3 c, vec3 p) {
  vec3 v = p - cameraPosition; float d = length(v);
  c = mix(c, hazeColour(v), hazeAmount(p) * (1.0 - uTunnel));
  if (uMist.z > 0.0 && p.z < uMist.x) { // where the view ray crosses the bank
    float gap = cameraPosition.z - uMist.x, t = gap / max(-v.z, 0.01);
    vec3 q = cameraPosition + v * t;
    float roll = texture2D(uNoise, vec2(q.x * 0.0016 + uTime * 0.0012, 0.3)).r + 0.6 * texture2D(uNoise, vec2(q.x * 0.005 - uTime * 0.002, q.y * 0.004)).r;
    float thick = exp(-max(q.y - 4.0, 0.0) / (uMist.y * (0.35 + roll * 1.6)));
    c = mix(c, mix(skyBase(vec3(v.x, 0.05 * d, v.z) / d), mix(uGlow, uSun, 0.5), 0.6), thick * uMist.z * smoothstep(6.0, 110.0, gap));
  }
  float veil = smoothstep(uVeil * 0.62, uVeil, d);
  if (veil > 0.0) {
    if (veil > 0.86 + 0.14 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
    c = mix(c, skyBase(v / d), veil);
  }
  return c;
}
vec3 toScreen(vec3 c) {
  c = mix(c, 0.78 + 0.22 * (1.0 - exp(-(c - 0.78) / 0.22)), step(0.78, c)); // soft shoulder
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  return c + (n - 0.5) / 255.0 * 1.6; // dither, or the big gradients band
}
`;


export const INSTANCED = /* glsl */ `
#ifdef USE_INSTANCING
  #define WORLD (modelMatrix * instanceMatrix)
#else
  #define WORLD modelMatrix
#endif
`;

// Most solid things: a base colour lit by the key light, the sky and the lamps.
export function paintMaterial({ uniforms = {}, vertex = '', body = '', head = '', vhead = '', ...rest }) {
  return new ShaderMaterial({
    uniforms: { ...U, ...uniforms },
    vertexShader: /* glsl */ `${COMMON}${INSTANCED}
      varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec2 vUv;
      ${vhead}
      void main() {
        vec3 p = position; vec3 n = normal; vUv = uv; vL = position;
        ${vertex}
        vec4 w = WORLD * vec4(p, 1.0);
        vP = w.xyz; vN = normalize(mat3(WORLD) * n);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `${FRAG}
      varying vec3 vP; varying vec3 vN; varying vec3 vL; varying vec2 vUv;
      ${head}
      vec3 lit(vec3 base, vec3 n) {
        vec3 v = normalize(cameraPosition - vP);
        float k = max(dot(n, uKeyDir), 0.0);
        float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * (0.35 + 0.65 * max(dot(-v, uKeyDir), 0.0));
        vec3 c = base * (uAmb * (0.62 + 0.38 * n.y) + uKey * k * 0.95) + uRim * rim * 0.35;
        return c + base * LAMP * beam(vP, n, 0.0) * 2.2;
      }
      void main() {
        vec3 n = normalize(gl_FrontFacing ? vN : -vN);
        vec3 c = vec3(0.5); float alpha = 1.0;
        ${body}
        gl_FragColor = vec4(toScreen(withHaze(c, vP)), alpha);
      }`,
    ...rest,
  });
}
export { U, Color };
