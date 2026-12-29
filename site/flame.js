// The way into a project and out of it. The project's scene is drawn first, into a corner of the
// window, and kept as a picture. The engine is drawn over it, and the picture shows through a ragged
// hole: ringed by fire on the way in, by exhaust smoke on the way out.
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

const SHARE = 0.8;                                        // the size of the picture, compared with the window

export class Flame {
  constructor() {
    this.u = { map: { value: null }, centre: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, r: { value: 0 }, time: { value: 0 } };
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // `seen` is the picture, which has its final colours already, and `open` how much of it shows.
    const sheet = (body) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: this.u, transparent: true, depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `varying vec2 v; uniform sampler2D map; uniform vec2 centre, size; uniform float r, time; ${NOISE}
          void main() {
            vec2 p = (v * size - centre) / size.y; float d = length(p), gap = r - d, small = smoothstep(0.0, 0.35, r), a = 1.0, open = 1.0; vec3 col = vec3(0.0), seen;
            ${body}
            gl_FragColor = vec4(col, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            gl_FragColor.rgb = mix(gl_FragColor.rgb, seen, open);
          }`,
      }));
      this.scene.add(m);
      return m;
    };
    // Fire: a front that boils and grows with the hole, white hot where it meets the scene, with
    // sparks ahead of it and its light on the engine.
    this.fire = sheet(`
      if (gap < -0.8) discard;
      if (gap > 0.62) seen = texture2D(map, v).rgb; else {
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
        open = smoothstep(0.0, 0.05, e); a = max(a, open);
        seen = texture2D(map, v + bend * 0.05 * exp(-max(e, 0.0) * 6.0)).rgb; seen = 1.0 - (1.0 - seen) * (1.0 - vec3(0.92, 0.5, 0.1) * exp(-max(e, 0.0) * 10.0));
      }`);
    // Smoke: it drifts, closes over the scene and thins out over the engine.
    this.smoke = sheet(`
      if (gap < -0.75) discard;
      if (gap > 0.95) seen = texture2D(map, v).rgb; else {
        vec3 q = vec3(p * 2.1 - vec2(0.1, 0.24) * time, time * 0.16);
        vec2 bend = vec2(noise(q * 1.6 + 5.0), noise(q * 1.6 + 17.0)) - 0.5; vec3 w = q + vec3(bend, 0.0) * 1.1;
        float f = cloud(w * 1.4), light = f - noise(w * 1.4 + vec3(-0.22, 0.3, 0.0)) * 0.5 - noise(w * 2.84 + 9.3) * 0.27, e = gap + (f - 0.5) * 1.1;
        float thick = clamp(1.0 + e / 0.5, 0.0, 1.0);
        col = mix(vec3(0.13, 0.17, 0.2), vec3(0.62, 0.68, 0.72), smoothstep(-0.1, 0.42, light + 0.25 * (f - 0.5)));
        a = thick * thick * (0.35 + 0.9 * f) * smoothstep(0.0, 0.3, r); a = clamp(a, 0.0, 1.0);
        open = smoothstep(-0.05, 0.4, e); a = max(a, open); seen = texture2D(map, v + bend * 0.02 * (1.0 - open)).rgb;
      }`);
    // The picture on its own, for a cut within a scene.
    this.plain = sheet('seen = texture2D(map, v).rgb; a = r;');
  }
  // How large the hole has to be before nothing but the scene is left in a window of w by h.
  static reach(w, h) { return Math.hypot(1, w / h) / 2 + 0.98; }
  // The size of the window, and how many pixels are drawn for each of its own.
  resize(w, h, ratio) {
    this.u.map.value?.dispose();
    const picture = new THREE.FramebufferTexture(Math.floor(w * SHARE * ratio), Math.floor(h * SHARE * ratio));
    picture.minFilter = picture.magFilter = THREE.LinearFilter; this.u.map.value = picture;
  }
  // Draws a scene and keeps the picture. The window is empty again afterwards, or in a narrow one the picture
  // would lie over the text.
  take(renderer, scene, camera, w, h) {
    renderer.setViewport(0, 0, w * SHARE, h * SHARE); renderer.render(scene, camera);
    renderer.copyFramebufferToTexture(this.u.map.value); renderer.setViewport(0, 0, w, h);
    renderer.clear();
  }
  draw(renderer, { x, y, r, w, h, time, smoke }) {
    this.u.centre.value.set(x, h - y); this.u.size.value.set(w, h); this.u.time.value = time % 600;
    this.show(renderer, smoke ? this.smoke : this.fire, r);
  }
  veil(renderer, a) { this.show(renderer, this.plain, a); }
  show(renderer, sheet, r) {
    for (const s of this.scene.children) s.visible = s === sheet; this.u.r.value = r;
    renderer.autoClear = false; renderer.render(this.scene, this.camera); renderer.autoClear = true;
  }
}
