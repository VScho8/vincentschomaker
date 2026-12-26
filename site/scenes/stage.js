// What every project scene starts from: a plain coloured room, the studio's reflections, one
// lamp, and a floor that only shows shadows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function stage({ env }, { wall, glow = wall, floor = 0, lamp = [4, 8, 5], power = 2.4, reach = 5, shade = 0.3, share = 0.75 }) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  scene.environment = env;
  scene.environmentIntensity = share;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { a: { value: new THREE.Color(glow) }, b: { value: new THREE.Color(wall) } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 v; uniform vec3 a, b;
      void main() {
        gl_FragColor = vec4(mix(a, b, smoothstep(0.0, 0.9, distance(v, vec2(0.34, 0.6)))), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  back.renderOrder = -1;
  back.frustumCulled = false;
  const sun = new THREE.DirectionalLight('#fff6ea', power);
  sun.position.set(...lamp);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow, { bias: -0.0006, normalBias: 0.02, radius: 4 });
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 30 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: shade }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = floor;
  ground.receiveShadow = true;
  scene.add(back, sun, ground);
  return { scene, camera, sun, ground };
}

export const paint = (color, roughness = 0.5, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });

export function solid(geometry, material, parent, at) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  if (at) m.position.set(...at);
  parent?.add(m);
  return m;
}

// Several shapes as one, whichever helper they come from.
export const join = (list) => mergeGeometries(list.map((g) => {
  g = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  return g;
}));

// A texture drawn once on a canvas.
export function drawn(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
