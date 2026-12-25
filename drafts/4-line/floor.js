// The shop floor: colour field, painted lines and words, soft contact shadows, and the big stencilled name.
import * as THREE from 'three';
import { C, clock } from './toy.js';
import { seeded } from './shared/kit.js';

const flatPlane = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const SHADE = new THREE.Color('#7d3c00');

export class Floor {
  constructor(scene) {
    this.scene = scene;
    this.quads = []; // painted shapes: { pts: [[x, z] x 4], color }
    this.blobs = [];

    // The field itself: exact yellow, a touch lighter where the camera looks, with a fine sealed-concrete grain.
    this.field = new THREE.Mesh(flatPlane(), new THREE.ShaderMaterial({
      uniforms: { base: { value: new THREE.Color(C.floor) }, eye: { value: new THREE.Vector2() }, reach: { value: 20 } },
      vertexShader: 'varying vec2 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 base; uniform vec2 eye; uniform float reach; varying vec2 at;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float cloud = soft(at * 0.11) * 0.6 + soft(at * 0.37 + 9.0) * 0.4;
          float glow = 1.0 - smoothstep(0.1, 1.5, length(at - eye) / reach);
          vec3 c = base * (0.955 + 0.045 * cloud) * (0.95 + 0.075 * glow);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      depthWrite: true,
    }));
    this.field.scale.set(900, 1, 500); this.field.renderOrder = -10;
    // Cast shadows land on field and paint alike, tinted like shade on yellow.
    this.shade = new THREE.Mesh(flatPlane(), new THREE.ShadowMaterial({ color: SHADE, opacity: 0.42, depthWrite: false }));
    this.shade.position.y = 0.016; this.shade.scale.set(200, 1, 200); this.shade.receiveShadow = true; this.shade.renderOrder = 4;
    scene.add(this.field, this.shade);
  }

  follow(x, z, reach) {
    this.field.material.uniforms.eye.value.set(x, z); this.field.material.uniforms.reach.value = reach;
    this.shade.position.x = x; this.shade.position.z = z;
  }

  quad(pts, color = C.ink) { this.quads.push({ pts, color }); return this; }
  rect(x, z, w, d, color = C.ink, turn = 0) {
    const c = Math.cos(turn), s = Math.sin(turn);
    return this.quad([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]), color);
  }
  line(x1, z1, x2, z2, width = 0.14, color = C.white) {
    const l = Math.hypot(x2 - x1, z2 - z1) || 1, nx = (-(z2 - z1) / l) * width / 2, nz = ((x2 - x1) / l) * width / 2;
    return this.quad([[x1 + nx, z1 + nz], [x2 + nx, z2 + nz], [x2 - nx, z2 - nz], [x1 - nx, z1 - nz]], color);
  }
  dashes(x1, z1, x2, z2, { width = 0.14, on = 0.9, off = 0.7, color = C.white } = {}) {
    const l = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / l, uz = (z2 - z1) / l;
    for (let t = 0; t < l; t += on + off) { const e = Math.min(l, t + on); this.line(x1 + ux * t, z1 + uz * t, x1 + ux * e, z1 + uz * e, width, color); }
    return this;
  }
  frame(x, z, w, d, width = 0.14, color = C.white) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, h = width / 2;
    return this.line(a - h, c, b + h, c, width, color).line(a - h, e, b + h, e, width, color).line(a, c, a, e, width, color).line(b, c, b, e, width, color);
  }
  // Black bars slanted across a band, the way a danger zone is marked.
  hazard(x, z, w, d, step = 0.55, color = C.ink) {
    const a = x - w / 2, b = x + w / 2, top = z - d / 2, low = z + d / 2;
    if (w >= d) for (let t = a; t < b; t += step * 2) this.quad([[t + d, top], [t + d + step, top], [t + step, low], [t, low]].map(([p, q]) => [Math.min(b, Math.max(a, p)), q]), color);
    else for (let t = top; t < low; t += step * 2) this.quad([[a, t + w], [a, t + w + step], [b, t + step], [b, t]].map(([p, q]) => [p, Math.min(low, Math.max(top, q))]), color);
    return this;
  }
  arrow(x, z, size = 1, turn = 0, color = C.white) {
    const c = Math.cos(turn), s = Math.sin(turn), P = ([a, b]) => [x + (a * c - b * s) * size, z + (a * s + b * c) * size];
    return this.quad([[-1, -0.16], [0.15, -0.16], [0.15, 0.16], [-1, 0.16]].map(P), color).quad([[0.1, -0.5], [0.9, 0], [0.9, 0], [0.1, 0.5]].map(P), color);
  }
  chevron(x, z, size = 1, turn = 0, color = C.ink) {
    const c = Math.cos(turn), s = Math.sin(turn), P = ([a, b]) => [x + (a * c - b * s) * size, z + (a * s + b * c) * size];
    return this.quad([[-0.4, -0.7], [0, -0.7], [0.5, 0], [0.1, 0]].map(P), color).quad([[0.1, 0], [0.5, 0], [0, 0.7], [-0.4, 0.7]].map(P), color);
  }
  arc(x, z, r, width, from = 0, to = Math.PI * 2, color = C.white) {
    const n = Math.max(6, Math.ceil(Math.abs(to - from) * r * 1.6));
    for (let i = 0; i < n; i++) {
      const a = from + (to - from) * (i / n), b = from + (to - from) * ((i + 1) / n), p = r + width / 2, q = r - width / 2;
      this.quad([[x + Math.cos(a) * p, z + Math.sin(a) * p], [x + Math.cos(b) * p, z + Math.sin(b) * p], [x + Math.cos(b) * q, z + Math.sin(b) * q], [x + Math.cos(a) * q, z + Math.sin(a) * q]], color);
    }
    return this;
  }
  // A road or lane along a list of points, mitred so the edges stay smooth.
  ribbon(pts, width, color = C.charcoal, closed = false) {
    const n = pts.length, side = pts.map((p, i) => {
      const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l * width / 2, (b[0] - a[0]) / l * width / 2];
    });
    for (let i = 0; i < n - (closed ? 0 : 1); i++) { const j = (i + 1) % n, [ax, az] = pts[i], [bx, bz] = pts[j]; this.quad([[ax + side[i][0], az + side[i][1]], [bx + side[j][0], bz + side[j][1]], [bx - side[j][0], bz - side[j][1]], [ax - side[i][0], az - side[i][1]]], color); }
    return this;
  }
  check(x, z, nx, nz, s = 0.5) {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.rect(x + (i - (nx - 1) / 2) * s, z + (j - (nz - 1) / 2) * s, s, s, (i + j) % 2 ? C.white : C.ink);
    return this;
  }

  // Soft dark patch under something heavy.
  blob(x, z, w, d, { soft = 0.9, dark = 0.5, turn = 0 } = {}) { this.blobs.push([x, z, w, d, soft, dark, turn]); return this; }

  finish() {
    const n = this.quads.length, pos = new Float32Array(n * 12), col = new Float32Array(n * 12), idx = [], c = new THREE.Color();
    this.quads.forEach(({ pts, color }, i) => {
      c.set(color);
      let area = 0;
      for (let k = 0; k < 4; k++) { const [x, z] = pts[k], [p, q] = pts[(k + 1) % 4]; area += x * q - p * z; }
      pts.forEach(([x, z], k) => { pos.set([x, 0.006, z], i * 12 + k * 3); col.set([c.r, c.g, c.b], i * 12 + k * 3); });
      const o = i * 4;
      area > 0 ? idx.push(o, o + 2, o + 1, o, o + 3, o + 2) : idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const lines = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false }));
    lines.renderOrder = 1; lines.frustumCulled = false;

    const count = this.blobs.length, soft = new Float32Array(count * 4), dark = new Float32Array(count);
    const mesh = new THREE.InstancedMesh(flatPlane(), new THREE.ShaderMaterial({
      uniforms: { tint: { value: SHADE } }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 size; attribute float dark; varying vec2 at; varying vec4 vSize; varying float vDark;
        void main() { vSize = size; vDark = dark; at = position.xz * (size.xy + size.z * 2.0); vec4 w = vec4(at.x, 0.0, at.y, 1.0); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * w; }`,
      fragmentShader: `uniform vec3 tint; varying vec2 at; varying vec4 vSize; varying float vDark;
        void main() { vec2 q = abs(at) - vSize.xy * 0.5 + 0.2; float d = length(max(q, 0.0)) - 0.2; float a = 1.0 - smoothstep(-0.35 * vSize.z, vSize.z, d); gl_FragColor = vec4(tint, a * a * vDark);
          #include <colorspace_fragment>
        }`,
    }), Math.max(1, count));
    const m = new THREE.Matrix4();
    this.blobs.forEach(([x, z, w, d, s, k, turn], i) => { m.makeRotationY(-turn).setPosition(x, 0.011, z); mesh.setMatrixAt(i, m); soft.set([w, d, s, 0], i * 4); dark[i] = k; });
    mesh.geometry.setAttribute('size', new THREE.InstancedBufferAttribute(soft, 4)); mesh.geometry.setAttribute('dark', new THREE.InstancedBufferAttribute(dark, 1));
    mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.count = count;
    this.scene.add(lines, mesh);
  }

  // Words stencilled on the floor. rows: lines of text, h: letter height in floor units.
  word(rows, x, z, h, { color = C.ink, turn = 0, align = 'left', gap = 1.12, wear = 1, density = 40, weight = 800, spacing = 0.01 } = {}) {
    const px = Math.min(density, 1900 / (h * gap * rows.length)), cv = document.createElement('canvas'), k = cv.getContext('2d');
    const font = `${weight} ${Math.round(h * px * 1.25)}px "Big Shoulders Stencil", "Big Shoulders", Impact, sans-serif`;
    k.font = font; k.letterSpacing = `${h * px * spacing}px`;
    const wide = Math.max(...rows.map((r) => k.measureText(r).width)) + 8;
    cv.width = Math.min(4096, Math.ceil(wide)); cv.height = Math.ceil(h * px * gap * rows.length);
    k.font = font; k.letterSpacing = `${h * px * spacing}px`; k.fillStyle = color; k.textBaseline = 'alphabetic'; k.textAlign = 'left';
    rows.forEach((r, i) => { const w = k.measureText(r).width; k.fillText(r, align === 'left' ? 2 : align === 'right' ? cv.width - w - 2 : (cv.width - w) / 2, (i + 1) * h * px * gap - h * px * (gap - 1) * 0.5); });
    scuff(k, cv.width, cv.height, wear, px);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true;
    const mesh = new THREE.Mesh(flatPlane(), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
    const w = cv.width / px, d = cv.height / px;
    mesh.scale.set(w, 1, d); mesh.rotation.y = -turn; mesh.renderOrder = 2;
    const ox = align === 'left' ? w / 2 : align === 'right' ? -w / 2 : 0;
    mesh.position.set(x + Math.cos(turn) * ox, 0.009, z + Math.sin(turn) * ox);
    mesh.userData.size = [w, d];
    this.scene.add(mesh);
    return mesh;
  }
}

// Wear: fine scratches and missing flecks, so paint looks like paint.
function scuff(k, w, h, amount, px) {
  if (!amount) return;
  const r = seeded(7);
  k.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (w * h) / 5200 * amount; i++) { k.globalAlpha = 0.25 + r() * 0.6; k.beginPath(); k.arc(r() * w, r() * h, (0.012 + r() * r() * 0.05) * px, 0, 7); k.fill(); }
  k.lineCap = 'round';
  for (let i = 0; i < (w * h) / 60000 * amount; i++) { k.globalAlpha = 0.12 + r() * 0.3; k.lineWidth = (0.01 + r() * 0.025) * px; const x = r() * w, y = r() * h, a = -0.35 + r() * 0.7, l = (0.4 + r() * 2.2) * px; k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); k.stroke(); }
  k.globalAlpha = 1; k.globalCompositeOperation = 'source-over';
}

// The name: taped outline first, then filled as the two paint booms drive along it.
export class PaintedName {
  // rows: { text, x, z, h } with x, z at the lower left corner of the first letter and h the letter height.
  constructor(floor, rows, density = 56) {
    this.rows = rows.map(({ text, x, z, h }) => {
      const cv = document.createElement('canvas'), k = cv.getContext('2d'), size = h * density * 1.25, font = `800 ${Math.round(size)}px "Big Shoulders Stencil", "Big Shoulders", Impact, sans-serif`;
      const set = () => { k.font = font; k.letterSpacing = `${size * 0.012}px`; };
      set();
      cv.width = Math.min(4096, Math.ceil(k.measureText(text).width + 24)); cv.height = Math.ceil(h * density + 24);
      // red channel: paint, green channel: tape outline
      k.fillStyle = '#000'; k.fillRect(0, 0, cv.width, cv.height); set();
      k.globalCompositeOperation = 'lighter';
      k.strokeStyle = '#0f0'; k.lineWidth = density * 0.07; k.strokeText(text, 12, cv.height - 12);
      k.fillStyle = '#f00'; k.fillText(text, 12, cv.height - 12);
      const map = new THREE.CanvasTexture(cv); map.anisotropy = 8; map.colorSpace = THREE.NoColorSpace;
      const w = cv.width / density, d = cv.height / density;
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: map }, ink: { value: new THREE.Color(C.ink) }, edge: { value: 0 }, size: { value: new THREE.Vector2(w, d) } },
        transparent: true, depthWrite: false,
        vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; uniform vec3 ink; uniform float edge; uniform vec2 size; varying vec2 at;
          float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
          void main() {
            vec2 p = at * size; vec4 t = texture2D(map, at);
            float wet = smoothstep(0.0, 0.35, edge - p.x + (soft(p * vec2(1.2, 5.0)) - 0.5) * 0.5);
            // roller streaks along the drive direction, and flecks that never took
            float streak = 0.955 + 0.045 * soft(vec2(p.x * 0.5, p.y * 22.0));
            float fleck = smoothstep(0.86, 0.93, soft(p * 9.0) * 0.55 + soft(p * 23.0) * 0.45);
            float a = max(t.r * wet * (1.0 - 0.7 * fleck) * streak, t.g * 0.85 * (1.0 - wet));
            gl_FragColor = vec4(ink, a);
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(flatPlane(), mat), pad = 12 / density;
      mesh.scale.set(w, 1, d); mesh.renderOrder = 2; mesh.position.set(x - pad + w / 2, 0.009, z + pad - d / 2);
      floor.scene.add(mesh);
      return { mesh, mat, map, x, z, h, w: w - pad * 2 };
    });
  }
  // 0 = only the outline, 1 = fully painted. Returns how far along x the roller is.
  paint(i, amount) { const r = this.rows[i], e = amount * (r.w + 1.4) - 0.5; r.mat.uniforms.edge.value = e + 0.2; return r.x + e; }
  dispose() { for (const r of this.rows) { r.mesh.removeFromParent(); r.mesh.geometry.dispose(); r.mat.dispose(); r.map.dispose(); } }
}
