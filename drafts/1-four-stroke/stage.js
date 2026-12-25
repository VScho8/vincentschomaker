// The drawing side of the page: renderer, camera, engine and charge. main.js decides what
// they should be doing; this file only knows how to show it.
import * as THREE from 'three';
import { buildEngine, crownAt, CUT, BORE, DECK } from './engine.js';
import { buildGas } from './gas.js';
import { light } from './studio.js';
import { clamp, lerp, inv, smooth } from './shared/kit.js';

const RAD = Math.PI / 180;

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 1, 120);
    this.engine = buildEngine();
    this.gas = buildGas();
    this.engine.groups.barrelsR.add(this.gas.mesh);
    this.studio = light(this.renderer, this.scene);
    this.scene.add(this.engine.root);
    this.fire = new THREE.PointLight('#ff7a30', 0, 4, 1.6);
    this.fire.position.set(1.75, 0, CUT + 0.42);
    this.scene.add(this.fire);
    this.point = new THREE.Vector3();
    this.frames = 0;
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
  }

  // A pose is a target, a direction (degrees from the front and above), the size of the
  // picture in engine units, a lens and a shift of the finished picture across the window.
  look({ x, y, z, az, el, frame, fov, sx, sy }) {
    const { camera, w, h } = this, d = frame / 2 / Math.tan((fov / 2) * RAD), a = az * RAD, e = el * RAD;
    camera.fov = fov;
    camera.aspect = w / h;
    camera.near = Math.max(0.5, d - 8);
    camera.far = d + 30;
    camera.position.set(x + d * Math.sin(a) * Math.cos(e), y + d * Math.sin(e), z + d * Math.cos(a) * Math.cos(e));
    camera.lookAt(x, y, z);
    camera.setViewOffset(w, h, -sx * w, -sy * h, w, h);
    camera.updateMatrixWorld();
  }

  // Where a point on the cut plane lands in the window, in CSS pixels.
  onScreen(x, y) {
    const p = this.point.set(x, y, CUT).project(this.camera);
    return [(p.x * 0.5 + 0.5) * this.w, (0.5 - p.y * 0.5) * this.h];
  }

  // Everything that follows from the crank angle. `flash` is the spark, from 1 down to 0.
  run(deg, fanDeg, time, flash, pixel) {
    const { engine, gas: { u }, fire } = this, a = ((deg % 720) + 720) % 720;
    engine.turn(deg, fanDeg);
    u.uTime.value = time;
    u.uCrown.value = this.crown = crownAt(deg);
    u.uPixel.value = pixel;
    u.uCool.value = smooth(2, 40, a) * (1 - smooth(196, 262, a));
    u.uPress.value = a < 372 ? inv(205, 358, a) ** 1.6 : 0;
    u.uFire.value = a > 357 ? 1 - smooth(528, 590, a) : 0;
    u.uFront.value = inv(357, 398, a) * 1.75;
    u.uHeat.value = a > 350 ? lerp(1, 0.34, inv(366, 540, a) ** 0.62) * (1 - 0.8 * smooth(560, 660, a)) : 0;
    u.uSmoke.value = smooth(522, 584, a) * (1 - smooth(700, 719, a));
    this.glow = u.uFire.value * u.uHeat.value * inv(356, 380, a);
    fire.intensity = this.glow * 5 + flash * 26 + u.uPress.value ** 3 * 0.8;
  }

  // The space between piston and head, as a rectangle for the title.
  chamber(deg) {
    const tight = 1 - clamp((DECK - crownAt(deg)) / 0.4), pad = BORE * 0.045;
    const [l, t] = this.onScreen(crownAt(deg) + 0.05, BORE - pad), [r, b] = this.onScreen(lerp(2.03, 2.175, tight), -BORE + pad);
    return { x: l, y: t, w: r - l, h: b - t };
  }

  draw(shadows) {
    if (shadows || this.frames++ === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
