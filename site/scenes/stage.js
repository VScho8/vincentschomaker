// What every project scene starts from: a plain coloured room that the metal parts reflect,
// one lamp, a floor that only shows shadows, and a camera that runs through a list of shots.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { reflections } from '../studio.js';
import { lerp, clamp } from '../kit.js';

let renderer;
export function stage(ctx, { wall, glow = wall, base = wall, mirror = glow, floor = 0, lamp = [4, 8, 5], power = 2.4, reach = 5, shade = 0.3, share = 0.9, dim = 1, at = [0, 0, 0], map = 1024 }) {
  ({ renderer } = ctx);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  scene.environment = reflections(renderer, mirror, dim); // what the metal parts see
  scene.environmentIntensity = share;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { a: { value: new THREE.Color(glow) }, b: { value: new THREE.Color(wall) }, c: { value: new THREE.Color(base) } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 v; uniform vec3 a, b, c;
      void main() {
        vec3 col = mix(a, mix(c, b, smoothstep(0.05, 0.55, v.y)), smoothstep(0.0, 0.85, distance(v * vec2(1.0, 0.9), vec2(0.36, 0.52))));
        col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.006;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  back.renderOrder = -1;
  back.frustumCulled = false;
  const sun = new THREE.DirectionalLight('#fff6ea', power);
  sun.position.set(lamp[0] + at[0], lamp[1] + at[1], lamp[2] + at[2]);
  sun.target.position.set(...at);
  sun.castShadow = true;
  sun.shadow.mapSize.set(map, map);
  Object.assign(sun.shadow, { bias: -0.0005, normalBias: 0.018, radius: 5 });
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 34 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: shade }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = floor;
  ground.receiveShadow = true;
  scene.add(back, sun, sun.target, ground);
  return { scene, camera, sun, ground, back };
}

// Lets the page draw a frame in the middle of building a scene, so that nothing on it stops moving.
export const pause = () => new Promise((go) => setTimeout(go));

export const paint = (color, roughness = 0.5, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });

export function solid(geometry, material, parent, at) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  if (at) m.position.set(...at);
  parent?.add(m);
  return m;
}

// Fine lines across a surface: the layers of a 3D print, or the marks a lathe leaves. They
// follow one axis of the part and fade out before they get too fine for the screen.
export function lined(material, { axis = 'y', pitch = 0.02, strength = 0.35, turned = false } = {}) {
  const lines = { along: { value: new THREE.Vector3(+(axis === 'x'), +(axis === 'y'), +(axis === 'z')) }, look: { value: new THREE.Vector3(1 / pitch, strength, +turned) } };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lines);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 along, look; varying float vRun; varying vec3 vAxis;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = dot(position, along) * look.x; vAxis = normalize(normalMatrix * along);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 look; varying float vRun; varying vec3 vAxis;\nfloat rough1(float x) { return fract(sin(floor(x) * 91.7) * 43758.5453); }')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float wave = look.z > 0.5 ? mix(rough1(vRun), rough1(vRun + 1.0), fract(vRun)) * 2.0 - 1.0 : sin(vRun * 6.2832);
        normal = normalize(normal + vAxis * wave * look.y * (1.0 - smoothstep(0.12, 0.42, fwidth(vRun))));`);
  };
  material.customProgramCacheKey = () => 'lined'; material.userData.look = lines.look.value;
  return material;
}

// Several shapes as one, whichever helper they come from.
export const join = (list) => mergeGeometries(list.map((g) => {
  g = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  g.clearGroups();
  return g;
}));

// A canvas with a picture. Thousands of small shapes hold up the graphics card, and with it everything
// that moves on the page, so the processor draws them. `card` is for a few hundred long or soft ones.
function canvas(w, h, draw, card) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: !card }), w, h);
  return c;
}

// A texture drawn once on a canvas.
export function drawn(w, h, draw, repeat) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// The same for a large picture, one step at a time. The way in which three.js hands it to the graphics
// card takes Chrome on a Mac five times as long as this one.
export async function painted(w, h, draw, card = false) {
  const c = canvas(w, h, draw, card);
  await pause();
  const { state, extensions, capabilities } = renderer, gl = renderer.getContext(), T = gl.TEXTURE_2D, source = gl.createTexture(), sharp = extensions.get('EXT_texture_filter_anisotropic');
  state.bindTexture(T, source);
  state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  state.texImage2D(T, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(T);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (sharp) gl.texParameterf(T, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, capabilities.getMaxAnisotropy()));
  const t = new THREE.ExternalTexture(source);
  t.colorSpace = THREE.SRGBColorSpace;
  await pause();
  return t;
}

// The soft darkness right underneath something that stands on the floor.
let blob;
export function contact(parent, w, d, [x, y, z], strength = 0.5) {
  blob ??= drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 8; i++) r.addColorStop(i / 8, `rgba(0,0,0,${(1 - i / 8) ** 2.2})`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, transparent: true, opacity: strength, depthWrite: false }));
  m.position.set(x, y + 0.004, z);
  parent.add(m);
  return m;
}

// A camera move: a list of [t, shot]. Every value passes through its keys in one smooth sweep
// and never overshoots, so the camera keeps moving instead of stopping at each of them.
export function track(keys) {
  const rows = keys.map(([t, { at = [0, 0, 0], az = 0, el = 20, w = 4, h = 4, fov = 24 }]) => [t, [...at, az, el, Math.log(w), Math.log(h), fov]]), n = rows.length;
  const step = rows.slice(1).map(([t, v], i) => v.map((x, k) => (x - rows[i][1][k]) / (t - rows[i][0])));
  const slope = rows.map((_, i) => rows[0][1].map((_, k) => {
    const a = step[i - 1]?.[k], b = step[i]?.[k];
    if (a === undefined || b === undefined) return 0;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }));
  return (t) => {
    const i = Math.min(n - 2, Math.max(0, rows.findIndex(([at]) => at > t) - 1 + (t >= rows[n - 1][0] ? n : 0))), [t0, a] = rows[i], [t1, b] = rows[i + 1], d = t1 - t0, u = clamp((t - t0) / d), u2 = u * u, u3 = u2 * u;
    const v = a.map((x, k) => (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * d * slope[i][k] + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * d * slope[i + 1][k]);
    return { at: [v[0], v[1], v[2]], az: v[3], el: v[4], w: Math.exp(v[5]), h: Math.exp(v[6]), fov: v[7] };
  };
}

// A view between two others.
export const between = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : { at: a.at.map((v, i) => lerp(v, b.at[i], k)), ...Object.fromEntries(['az', 'el', 'w', 'h', 'fov'].map((n) => [n, lerp(a[n], b[n], k)])) });
