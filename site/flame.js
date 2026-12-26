// The way into a project and out of it. The project's scene is drawn off screen and shows
// through a ragged hole: ringed by fire on the way in, by exhaust smoke on the way out.
import * as THREE from 'three';

// Cloudy noise in three dimensions, about 0.5 on average. The fire inside the cylinder uses it too.
export const NOISE = `
  float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 o = vec2(1.0, 0.0);
    return mix(mix(mix(hash(i), hash(i + o.xyy), f.x), mix(hash(i + o.yxy), hash(i + o.xxy), f.x), f.y),
      mix(mix(hash(i + o.yyx), hash(i + o.xyx), f.x), mix(hash(i + o.yxx), hash(i + o.xxx), f.x), f.y), f.z);
  }
  float cloud(vec3 p) { return noise(p) * 0.5 + noise(p * 2.03 + 9.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.15 + noise(p * 8.2 + 1.3) * 0.08; }
  // From dark red through orange to nearly white, for a heat between 0 and 1.
  vec3 burning(float h) {
    vec3 c = mix(vec3(0.28, 0.02, 0.0), vec3(0.86, 0.17, 0.01), smoothstep(0.05, 0.45, h));
    return mix(mix(c, vec3(1.0, 0.5, 0.04), smoothstep(0.42, 0.74, h)), vec3(1.4, 1.15, 0.62), smoothstep(0.74, 1.0, h));
  }`;

export class Flame {
  constructor() {
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.u = { map: { value: this.target.texture }, centre: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, r: { value: 0 }, time: { value: 0 } };
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const sheet = (body) => new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 v; uniform sampler2D map; uniform vec2 centre, size; uniform float r, time; ${NOISE}
        void main() {
          vec2 p = (v * size - centre) / size.y; float d = length(p), gap = r - d, small = smoothstep(0.0, 0.35, r); vec3 col; float a;
          ${body}
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // Fire: a front that boils and grows with the hole, white hot where it meets the scene, with
    // sparks ahead of it and its light on the engine.
    this.fire = sheet(`
      if (gap < -0.8) discard;
      if (gap > 0.62) { col = texture2D(map, v).rgb; a = 1.0; } else {
        vec3 q = vec3(p / (0.22 + 0.62 * r) * 1.9, time * 0.55);
        vec2 bend = vec2(noise(q * 1.5 + 11.0), noise(q * 1.5 + 23.0)) - 0.5; vec3 w = q + vec3(bend * 1.5, 0.0);
        float f = cloud(w * 1.7), e = gap + (f - 0.5) * 1.0 * small, ring = mix(0.1, 0.36, small);
        float heat = clamp(1.0 + e / ring, 0.0, 1.0) * (0.55 + 0.85 * cloud(w * 4.2 - vec3(bend, time) * 1.6));
        col = vec3(0.95, 0.24, 0.02); a = 0.5 * exp(min(gap, 0.0) * 5.0) * small;
        vec2 g = vec2(atan(p.y, p.x) * 7.003, log(d + 1e-3) * 7.0 - time * 3.2), id = floor(g); id.x = mod(id.x, 44.0);
        vec2 at = fract(g) - 0.5 - (vec2(hash(vec3(id, 1.0)), hash(vec3(id, 2.0))) - 0.5) * 0.7;
        float spark = step(0.84, hash(vec3(id, 3.0))) * smoothstep(0.1, 0.03, length(at * vec2(1.0, 0.4))) * smoothstep(-0.75, -0.1, gap) * small;
        col = mix(col, vec3(1.3, 0.8, 0.2), spark); a = max(a, spark);
        float body = smoothstep(0.03, 0.4, heat); col = mix(col, burning(min(heat, 1.0)), body); a = max(a, body);
        float open = smoothstep(0.0, 0.05, e); vec3 seen = texture2D(map, v + bend * 0.05 * exp(-max(e, 0.0) * 6.0)).rgb + vec3(0.85, 0.3, 0.03) * exp(-max(e, 0.0) * 10.0);
        col = mix(col, seen, open); a = max(a, open);
      }`);
    // Smoke: it drifts, closes over the scene and thins out over the engine.
    this.smoke = sheet(`
      if (gap < -0.75) discard;
      if (gap > 0.95) { col = texture2D(map, v).rgb; a = 1.0; } else {
        vec3 q = vec3(p * 2.1 - vec2(0.1, 0.24) * time, time * 0.16);
        vec2 bend = vec2(noise(q * 1.6 + 5.0), noise(q * 1.6 + 17.0)) - 0.5; vec3 w = q + vec3(bend, 0.0) * 1.1;
        float f = cloud(w * 1.4), light = f - noise(w * 1.4 + vec3(-0.22, 0.3, 0.0)) * 0.5 - noise(w * 2.84 + 9.3) * 0.27, e = gap + (f - 0.5) * 1.1;
        float thick = clamp(1.0 + e / 0.5, 0.0, 1.0), open = smoothstep(-0.05, 0.4, e);
        col = mix(vec3(0.13, 0.17, 0.2), vec3(0.62, 0.68, 0.72), smoothstep(-0.1, 0.42, light + 0.25 * (f - 0.5)));
        a = thick * thick * (0.35 + 0.9 * f) * smoothstep(0.0, 0.3, r); a = clamp(a, 0.0, 1.0);
        col = mix(col, texture2D(map, v + bend * 0.02 * (1.0 - open)).rgb, open); a = max(a, open);
      }`);
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fire);
    this.scene.add(this.sheet);
  }
  // How large the hole has to be before nothing but the scene is left in a window of w by h.
  static reach(w, h) { return Math.hypot(1, w / h) / 2 + 0.98; }
  resize(w, h) { this.target.setSize(w, h); }
  draw(renderer, { x, y, r, w, h, time, smoke }) {
    this.sheet.material = smoke ? this.smoke : this.fire;
    this.u.centre.value.set(x, h - y); this.u.size.value.set(w, h); this.u.r.value = r; this.u.time.value = time % 600;
    renderer.autoClear = false; renderer.render(this.scene, this.camera); renderer.autoClear = true;
  }
}
