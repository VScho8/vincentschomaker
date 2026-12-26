// The way into a project and out of it. The project's scene is drawn off screen and shows
// through a ragged hole: ringed by fire on the way in, by exhaust smoke on the way out.
import * as THREE from 'three';

export class Flame {
  constructor() {
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.u = { map: { value: this.target.texture }, centre: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, r: { value: 0 }, time: { value: 0 }, smoke: { value: 0 } };
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 v; uniform sampler2D map; uniform vec2 centre, size; uniform float r, time, smoke;
        float hash(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(p), hash(p + vec2(1, 0)), f.x), mix(hash(p + vec2(0, 1)), hash(p + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.17; }
        void main() {
          vec2 p = (v * size - centre) / size.y; float d = length(p), slow = mix(1.0, 0.4, smoke);
          float e = r - d + (fbm(p * 5.0 - normalize(p + 1e-4) * time * slow + 20.0) - 0.5) * 0.42 * smoothstep(0.0, 0.25, r);
          float ring = mix(0.15, 0.24, smoke);
          if (e < -ring) discard;
          vec3 fire = mix(vec3(0.75, 0.06, 0.0), vec3(1.0, 0.3, 0.02), smoothstep(-0.15, -0.07, e)); fire = mix(fire, vec3(1.0, 0.75, 0.18), smoothstep(-0.07, -0.01, e));
          vec3 ash = mix(vec3(0.05, 0.055, 0.06), vec3(0.2, 0.2, 0.2), fbm(p * 7.0 + time * 0.3));
          gl_FragColor = vec4(mix(mix(fire, ash, smoke), texture2D(map, v).rgb, smoothstep(0.0, mix(0.03, 0.12, smoke), e)), smoothstep(-ring, -ring * 0.55, e));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })));
  }
  resize(w, h) { this.target.setSize(w, h); }
  draw(renderer, { x, y, r, w, h, time, smoke }) {
    this.u.centre.value.set(x, h - y); this.u.size.value.set(w, h); this.u.r.value = r; this.u.time.value = time; this.u.smoke.value = smoke;
    renderer.autoClear = false; renderer.render(this.scene, this.camera); renderer.autoClear = true;
  }
}
