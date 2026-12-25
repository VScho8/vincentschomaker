// Camera, light and lens: a very long lens on a high tripod, one sun-like lamp, and focus that falls off at the edges.
import * as THREE from 'three';
import { studio } from './toy.js';

const FOV = 13, HALF = Math.tan((FOV / 2) * Math.PI / 180);
const SUN = new THREE.Vector3(-0.72, 1.12, 0.3).normalize();

export class View {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.setClearColor('#ffc21a'); r.info.autoReset = false; r.autoClear = false;
    this.scene = new THREE.Scene();
    this.scene.environment = studio(r); this.scene.environmentIntensity = 0.6;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 20, 900);

    const sun = this.sun = new THREE.DirectionalLight('#fff6e8', 2.7);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3.2; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035;
    this.scene.add(sun, sun.target, new THREE.HemisphereLight('#f4f6ff', '#ffd488', 0.75));
    // Axes of the light's own picture, to move the shadow map in whole texels.
    this.lx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(); this.ly = new THREE.Vector3().crossVectors(SUN, this.lx);

    this.w = this.h = 1; this.pxUnits = 1; this.target = new THREE.Vector3(); this.reach = 20;
    this.lens = new Lens(r); this.soft = true;
  }

  resize(w, h, ratio) { this.w = w; this.h = h; this.ratio = ratio; this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.lens.resize(w * ratio, h * ratio); }

  // pose: x, y, z looked at; az, pitch in radians; units = world units per CSS pixel; cx, cy = where on screen the target sits (px).
  aim({ x, y, z, az, pitch, units, cx, cy, roll = 0 }) {
    const c = this.camera, H = units * this.h, dist = H / 2 / HALF;
    this.units = units; this.target.set(x, y, z);
    c.position.set(x - Math.sin(az) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, z + Math.cos(az) * Math.cos(pitch) * dist);
    c.up.set(Math.sin(az) * Math.sin(pitch), Math.cos(pitch), -Math.cos(az) * Math.sin(pitch));
    c.lookAt(x, y, z); if (roll) c.rotateZ(roll);
    c.near = Math.max(4, dist - H * 2.2 - 30); c.far = dist + H * 2.6 + 40;
    c.updateProjectionMatrix();
    const e = c.projectionMatrix.elements; e[8] = -((cx / this.w) * 2 - 1); e[9] = -(1 - (cy / this.h) * 2);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();

    // What the window sees of the floor, for culling, the shadow camera and the glow on the floor.
    const right = this._r ||= new THREE.Vector3(), up = this._u ||= new THREE.Vector3();
    right.set(Math.cos(az), 0, Math.sin(az)); up.set(Math.sin(az), 0, -Math.cos(az));
    const ox = (this.w / 2 - cx) * units, oy = (cy - this.h / 2) * units / Math.max(0.35, Math.sin(pitch));
    const mx = x + right.x * ox + up.x * oy, mz = z + right.z * ox + up.z * oy;
    const rx = this.w * units / 2, ry = H / 2 / Math.max(0.35, Math.sin(pitch));
    this.mid = { x: mx, z: mz }; this.reach = Math.hypot(rx, ry); this.wide = Math.abs(right.x) * rx + Math.abs(up.x) * ry;

    const s = this.sun, half = Math.min(46, this.reach * 0.98 + 2), texel = (half * 2) / s.shadow.mapSize.x, p = this._p ||= new THREE.Vector3();
    p.set(mx, 0, mz); const a = p.dot(this.lx), b = p.dot(this.ly);
    p.addScaledVector(this.lx, Math.round(a / texel) * texel - a).addScaledVector(this.ly, Math.round(b / texel) * texel - b);
    s.target.position.copy(p); s.position.copy(p).addScaledVector(SUN, 90); s.target.updateMatrixWorld(); s.updateMatrixWorld();
    const k = s.shadow.camera;
    if (Math.abs(k.right - half) > 0.01) { k.left = k.bottom = -half; k.right = k.top = half; k.near = 20; k.far = 160; k.updateProjectionMatrix(); }
  }

  // The floor point (at height y) under a window pixel.
  floorAt(px, py, y, out) {
    const o = this.camera.position, d = (this._d ||= new THREE.Vector3()).set((px / this.w) * 2 - 1, 1 - (py / this.h) * 2, 0.5).unproject(this.camera).sub(o);
    return out.copy(o).addScaledVector(d, (y - o.y) / d.y);
  }

  draw() {
    const r = this.renderer; r.info.reset();
    r.clear(); r.render(this.scene, this.camera);
    if (this.soft) this.lens.draw(r);
  }
}

// Tilt-shift: the finished picture is copied once, then the top and bottom bands are redrawn from its smaller mips, so they go soft.
class Lens {
  constructor() {
    this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = { shot: { value: null }, px: { value: new THREE.Vector2() }, top: { value: 0.26 }, bottom: { value: 0.2 }, amount: { value: 1 } };
    const band = (y0, y1) => { const g = new THREE.PlaneGeometry(2, y1 - y0); g.translate(0, (y0 + y1) / 2, 0); return g; };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D shot; uniform vec2 px; uniform float top, bottom, amount; varying vec2 at;
        void main() {
          float k = max(smoothstep(1.0 - top, 1.0, at.y), smoothstep(bottom, 0.0, at.y)) * amount;
          float r = k * 9.0, lod = log2(max(1.0, r * 0.75));
          vec3 c = textureLod(shot, at, lod).rgb * 0.22;
          for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + 0.4; c += textureLod(shot, at + vec2(cos(a), sin(a)) * r * px, lod).rgb * 0.13; }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.scene.add(new THREE.Mesh(band(0.42, 1), mat), new THREE.Mesh(band(-1, -0.58), mat));
    this.scene.children.forEach((m) => (m.frustumCulled = false));
  }
  resize(w, h) {
    w = Math.floor(w); h = Math.floor(h);
    this.map?.dispose(); this.map = new THREE.FramebufferTexture(w, h); this.map.generateMipmaps = true; this.map.minFilter = THREE.LinearMipmapLinearFilter; this.map.magFilter = THREE.LinearFilter;
    this.uniforms.shot.value = this.map; this.uniforms.px.value.set(1 / w, 1 / h);
  }
  draw(r) {
    r.copyFramebufferToTexture(this.map);
    const gl = r.getContext(); r.state.bindTexture(gl.TEXTURE_2D, r.properties.get(this.map).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); r.state.unbindTexture();
    const s = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(this.scene, this.camera); r.shadowMap.autoUpdate = s;
  }
}
