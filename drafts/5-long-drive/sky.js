// The sky: gradient, sun, moon, streaked cloud, Milky Way and the lights of a city on the river. Drawn last, only where nothing else is.
import { Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, Points, AdditiveBlending, Matrix4, CanvasTexture, LinearFilter } from 'three';
import { COMMON, FRAG, U } from './glsl.js';
import { aim } from './palette.js';
import { seeded, make } from './shared/kit.js';

aim(-24, 21, U.uMoonDir.value);

// The far bank as a strip: red = lit window or lamp, green = building mass, blue = warm or cool.
function skyline() {
  const W = 2048, H = 256, c = make('canvas', { width: W, height: H }), g = c.getContext('2d'), r = seeded(21);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const lamp = (x, y, w, h, on, warm) => { g.fillStyle = `rgb(${on * 255 | 0},160,${warm * 255 | 0})`; g.fillRect(x, y, w, h); };
  for (let layer = 0; layer < 3; layer++) {
    let x = -10;
    while (x < W) {
      const mid = 1 - Math.abs(((x / W) * 2 + 0.2) % 1 - 0.5) * 2, tall = Math.pow(r(), 2.2) * (30 + 150 * mid * mid) + 12, w = 8 + r() * 26, y = H - tall * (0.55 + layer * 0.2);
      g.fillStyle = `rgb(0,${90 + layer * 45},0)`; g.fillRect(x, y, w, H);
      if (r() < 0.25) g.fillRect(x + w * 0.3, y - 8 - r() * 16, 2, 26); // mast
      const step = 4, on = 0.1 + r() * 0.35, warm = r() < 0.7 ? 1 : 0.2;
      for (let wy = y + 3; wy < H - 3; wy += step + 1) for (let wx = x + 2; wx < x + w - 2; wx += step) if (r() < on) lamp(wx, wy, 2, 2, 0.35 + r() * 0.65, warm);
      x += w + (r() < 0.3 ? r() * 18 : -r() * 5);
    }
  }
  // works along the water: sawtooth sheds, chimneys and a crane
  for (let x = 120; x < W; x += 330 + r() * 160) {
    const n = 5 + (r() * 5 | 0), y = H - 30; g.fillStyle = 'rgb(0,235,0)';
    for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(x + i * 16, H); g.lineTo(x + i * 16, y); g.lineTo(x + i * 16 + 4, y - 11); g.lineTo(x + i * 16 + 16, y); g.lineTo(x + i * 16 + 16, H); g.fill(); lamp(x + i * 16 + 5, y - 4, 8, 3, 0.95, 1); }
    g.fillStyle = 'rgb(0,235,0)'; g.fillRect(x - 24, H - 96, 6, 96); g.fillRect(x - 36, H - 78, 5, 78);
    lamp(x - 23, H - 98, 4, 4, 1, 0.98); lamp(x - 35, H - 80, 3, 3, 1, 0.98);
  }
  const t = new CanvasTexture(c); t.minFilter = LinearFilter; t.generateMipmaps = false;
  return t;
}
export const city = { value: skyline() };

export const CITY = /* glsl */ `
uniform sampler2D uCityMap;
// Light and mass of the skyline in a direction. blur > 0 smears it down the water.
vec3 cityAt(vec3 d, float blur, out float mass) {
  float az = atan(d.x, -d.z), el = d.y * 11.5;
  float side = smoothstep(0.30, 0.52, abs(az)) * (1.0 - smoothstep(1.75, 2.1, abs(az)));
  vec2 uv = vec2(az * 0.62, el);
  vec4 t = texture2D(uCityMap, uv);
  if (blur > 0.0) for (int i = 1; i < 5; i++) t += texture2D(uCityMap, uv + vec2(0.0, float(i) * blur));
  if (blur > 0.0) t *= 0.34;
  float in1 = step(0.0, el) * step(el, 0.98) * side;
  mass = smoothstep(0.2, 0.36, t.g) * in1;
  return mix(vec3(0.65, 0.8, 1.0), vec3(1.0, 0.62, 0.28), t.b) * t.r * in1 * 1.7;
}`;

export function makeSky(scene, density = 1) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
  const inv = { value: new Matrix4() };
  const sky = new Mesh(g, new ShaderMaterial({
    uniforms: { ...U, uInv: inv, uCityMap: city },
    vertexShader: `${COMMON} uniform mat4 uInv; varying vec3 vDir;
      void main() { vec4 a = uInv * vec4(position.xy, 1.0, 1.0); vDir = a.xyz / a.w - cameraPosition; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    fragmentShader: /* glsl */ `${FRAG}${CITY}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        float a = acos(clamp(dot(d, uSunDir), -1.0, 1.0)) * 57.29578;

        // Milky Way: a soft band on a tilted great circle
        if (uStars > 0.02 && d.y > 0.0) {
          vec3 pole = normalize(vec3(0.86, 0.30, 0.42));
          vec3 e1 = normalize(cross(pole, vec3(0.0, 1.0, 0.0))), e2 = cross(pole, e1);
          float b = dot(d, pole);
          vec2 mu = vec2(atan(dot(d, e2), dot(d, e1)) * 0.36, b * 0.62);
          float n = texture2D(uNoise, mu).r, n2 = texture2D(uNoise, mu * 2.0 + 0.3).g;
          float band = exp(-b * b * 26.0);
          float dust = smoothstep(0.42, 0.62, n) * exp(-b * b * 160.0);
          c += (vec3(0.16, 0.24, 0.46) * band * (0.35 + n * 0.8) + vec3(0.35, 0.22, 0.32) * exp(-b * b * 90.0) * n2 * 0.4) * (1.0 - dust * 0.75) * uStars * 0.62 * smoothstep(0.02, 0.3, d.y);
        }

        // high streaks, long and flat, thinning towards the top of the sky
        float el = max(d.y, 0.0);
        float azm = atan(d.x, -d.z);
        vec2 cu = vec2(azm * 0.42, el * 2.4 + azm * 0.05);
        float warp = texture2D(uNoise, cu * vec2(0.5, 0.35) + vec2(uTime * 0.0006, 0.0)).r - 0.5;
        float s1 = texture2D(uNoise, cu * vec2(0.62, 0.85) + vec2(uTime * 0.0011, warp * 0.16)).b;
        float s2 = texture2D(uNoise, cu * vec2(1.5, 1.7) + vec2(uTime * 0.0016, warp * 0.3 + 0.37)).b;
        float cover = smoothstep(0.54, 0.80, s1 * 0.74 + s2 * 0.3 + warp * 0.16);
        cover *= smoothstep(0.012, 0.1, el) * (1.0 - smoothstep(0.42, 0.85, el)) * uClouds;
        float near = pow(max(dot(d, normalize(uGlowDir + vec3(0.0, 0.08, 0.0))), 0.0), 7.0);
        vec3 cc = mix(uCloudDark, uCloudLit, clamp(0.25 + near * 0.9 + (s2 - 0.5) * 0.8, 0.0, 1.0));
        c = mix(c, cc, cover * 0.82);

        // the sun: a big clean disc, cooler at the foot where it sinks into the haze
        float edge = fwidth(a) * 1.2;
        float disc = 1.0 - smoothstep(uSunR - edge, uSunR + edge, a);
        float foot = smoothstep(-1.0, 1.0, (d.y - uSunDir.y) * 57.29578 / uSunR);
        vec3 face = mix(mix(uGlow, uHor, 0.35) * 1.12, uSun * 1.25, foot);
        float sunUp = smoothstep(-3.0, 0.5, uSunEl + uSunR);
        c += uSun * (exp(-a * 0.42) * 0.42 + exp(-a * 0.11) * 0.16) * sunUp * uGlowAmt * (1.0 - uTunnel);
        c = mix(c, face, disc * sunUp * mix(0.96, 0.82, cover));

        // the moon, just past half
        float m = acos(clamp(dot(d, uMoonDir), -1.0, 1.0)) * 57.29578;
        if (uMoon > 0.01 && m < 40.0) {
          vec3 rx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), ry = cross(uMoonDir, rx);
          vec2 q = vec2(dot(d, rx), dot(d, ry)) * 57.29578 / 1.75;
          float md = 1.0 - smoothstep(0.97, 1.03, length(q));
          float z = sqrt(max(1.0 - dot(q, q), 0.0));
          float lit = smoothstep(-0.12, 0.35, dot(vec3(q, z), normalize(vec3(-0.45, 0.35, 0.72))));
          float mare = smoothstep(0.42, 0.66, texture2D(uNoise, q * 0.16 + 0.2).r);
          c = mix(c, mix(c * 1.1, vec3(1.0, 0.97, 0.88) * (1.02 - mare * 0.2), lit), md * uMoon * (1.0 - cover * 0.6));
          c += vec3(0.62, 0.82, 0.9) * (exp(-m * 0.55) * 0.34 + exp(-m * 0.13) * 0.13) * uMoon * (1.0 - md);
        }

        if (uCity > 0.01 && d.y > -0.02 && d.y < 0.1) {
          float mass; vec3 lights = cityAt(d, 0.0, mass);
          c = mix(c, mix(uHaze * 0.35, uHor, 0.25), mass * 0.86 * uCity);
          c += lights * uCity;
        }
        gl_FragColor = vec4(toScreen(c), 1.0);
      }`,
    depthWrite: false,
  }));
  sky.frustumCulled = false; sky.renderOrder = 5;
  sky.onBeforeRender = (r, s, cam) => inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
  scene.add(sky);

  // stars as points, so they stay sharp
  const n = Math.round(1700 * density), pos = new Float32Array(n * 3), dat = new Float32Array(n * 3), rnd = seeded(3);
  for (let i = 0; i < n; i++) {
    const y = Math.pow(rnd(), 0.8), az = rnd() * Math.PI * 2, q = Math.sqrt(1 - y * y);
    pos.set([Math.cos(az) * q, y, Math.sin(az) * q], i * 3);
    dat.set([Math.pow(rnd(), 7) * 2.6 + 0.9, rnd() * 6.28, rnd()], i * 3);
  }
  const sg = new BufferGeometry();
  sg.setAttribute('position', new BufferAttribute(pos, 3)); sg.setAttribute('star', new BufferAttribute(dat, 3));
  const px = { value: 1 };
  const stars = new Points(sg, new ShaderMaterial({
    uniforms: { ...U, uPx: px },
    vertexShader: `${COMMON} uniform float uPx; attribute vec3 star; varying float vA; varying vec3 vC;
      void main() {
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 5000.0, 1.0);
        float twinkle = 0.78 + 0.22 * sin(uTime * (1.2 + star.z * 2.0) + star.y);
        gl_PointSize = star.x * uPx * 1.5 + 0.6;
        vA = uStars * twinkle * smoothstep(0.02, 0.28, position.y) * min(1.0, 0.35 + star.x * 0.42);
        vC = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.9, 0.76), step(0.72, star.z));
        if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: 'precision highp float; varying float vA; varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float r = dot(q, q) * 4.0; gl_FragColor = vec4(vC * vA * exp(-r * 3.2), 1.0); }',
    blending: AdditiveBlending, depthWrite: false, transparent: true,
  }));
  stars.frustumCulled = false; stars.renderOrder = 6;
  scene.add(stars);
  return { sky, stars, setPixelRatio: (v) => { px.value = v; } };
}
