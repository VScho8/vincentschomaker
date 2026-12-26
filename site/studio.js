// The light studio: a powder blue room with white softboxes. The metal parts reflect this room, and
// one directional light adds the shadows.
import * as THREE from 'three';

const FLOOR = -1.95;

// `tint` is the colour of the walls, `dim` the strength of the lamps.
function room(tint = [0.52, 0.76, 0.9], dim = 1) {
  const scene = new THREE.Scene();
  const shell = new THREE.SphereGeometry(30, 48, 32), p = shell.attributes.position, c = new Float32Array(p.count * 3);
  const stops = [[-1, 0.06], [-0.3, 0.18], [0, 0.66], [0.3, 0.44], [1, 0.2]].map(([at, v]) => [at, tint.map((c) => c * v)]);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 30, k = Math.max(1, stops.findIndex(([at]) => at >= y)), [a, ca] = stops[k - 1], [b, cb] = stops[k], t = (y - a) / (b - a);
    ca.forEach((v, j) => { c[i * 3 + j] = v + (cb[j] - v) * t; });
  }
  shell.setAttribute('color', new THREE.BufferAttribute(c, 3));
  scene.add(new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  // `fade` dims a panel towards its lower edge, like a softbox lit from above.
  const panel = (tone, at, w, h, fade = 1) => {
    const g = new THREE.PlaneGeometry(w, h), shade = [1, 1, 1, 1, 1, 1, fade, fade, fade, fade, fade, fade];
    g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(...tone), vertexColors: true, side: THREE.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  const white = (v) => [v * dim, v * dim * 0.97, v * dim * 0.93];
  panel(white(7), [-2, 14, 4], 22, 12);       // overhead bank
  panel(white(8), [16, 5, 4], 4.5, 18);       // tall strip, right
  panel(white(5), [-16, 6, 4], 8, 16);        // wide box, left
  panel(white(1.5), [0, 5, 22], 30, 13, 0.15); // wide, dim wall behind the camera
  panel(white(3.6), [7, 6, 17], 9, 5);        // front fill
  panel(white(1.6), [0, -9, 9], 16, 5);       // white card on the floor
  panel(white(6), [0, 7, -16], 20, 3);        // rim light from behind
  panel([0.01, 0.002, 0.003], [13, 3, 11], 2.2, 14); // black flags sharpen the edges
  panel([0.01, 0.002, 0.003], [-8, 3, 15], 3, 14);
  return scene;
}

// What the metal in a project scene reflects: the same softboxes in a room of that scene's colour.
export function reflections(renderer, color, dim = 1) {
  const pmrem = new THREE.PMREMGenerator(renderer), { r, g, b } = new THREE.Color(color), top = Math.max(r, g, b, 0.25);
  const map = pmrem.fromScene(room([(0.9 * r) / top, (0.9 * g) / top, (0.9 * b) / top].map((v) => v * Math.min(1, top + 0.15)), dim), 0.015, 0.1, 100).texture;
  pmrem.dispose();
  return map;
}

export function light(renderer, scene) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room(), 0.012, 0.1, 100).texture;
  scene.environmentIntensity = 1;
  pmrem.dispose();

  const key = new THREE.DirectionalLight('#fff4ea', 2.6);
  key.position.set(5.5, 9.5, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 2, far: 26 });
  scene.add(key);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: '#0f2a36', opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR;
  floor.receiveShadow = true;
  scene.add(floor);

  return { key, floor, update() { renderer.shadowMap.needsUpdate = true; } };
}
