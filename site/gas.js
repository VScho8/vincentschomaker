// The gas in the cylinders, on flat sheets that lie on the cut faces of the engine. The crank angle
// decides what it is: fresh mixture flows in, the plug sparks, the flame eats through it, smoke leaves.
import * as THREE from 'three';
import { BORE, DECK, DOME } from './engine.js';
import { NOISE } from './flame.js';
import { inv, lerp, smooth } from './kit.js';

// `deg` counts from the spark; one working cycle is 720 degrees.
export const since = (deg) => ((deg % 720) + 720) % 720;
export function cycle(deg) {
  const a = since(deg), after = a < 360;
  return {
    mist: 0.85 * (after ? 1 - inv(30, 80, a) : smooth(380, 560, a)), // unburnt mixture
    arc: a > 694 ? 0.8 : a < 16 ? 1 : 0, // the spark itself
    grow: after ? inv(0, 58, a) : 0, // how far the flame has come
    ash: after ? smooth(100, 215, a) : 0, // from fire to smoke
    fade: after ? 1 - smooth(230, 345, a) : 1,
  };
}
export const mixGas = (a, b, t) => { const g = {}; for (const k in a) g[k] = lerp(a[k], b[k], t); return g; };
export const heatOf = (g) => g.fade * Math.min(1, g.grow * 2) * (1 - g.ash);

let halo; // soft light around a burning cylinder
function haloMap() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(255,255,255,${((1 - i / 10) ** 2.6).toFixed(3)})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class Gas {
  // `frame` puts the sheet into the scene: x runs out along the cylinder, y across it.
  constructor(parent, frame) {
    this.frame = frame;
    this.u = { mist: { value: 0 }, arc: { value: 0 }, grow: { value: 0 }, ash: { value: 0 }, fade: { value: 1 }, time: { value: 0 }, span: { value: new THREE.Vector2() } };
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 v; uniform float mist, grow, arc, ash, fade, time; uniform vec2 span; ${NOISE}
        void main() {
          vec2 p = vec2(mix(span.x, span.y, v.x), (v.y - 0.5) * ${(BORE * 2).toFixed(4)}), o = p - vec2(2.2, 0.0); float d = length(o);
          float inside = p.x < ${DECK.toFixed(3)} ? 1.0 : smoothstep(0.0, 0.02, ${DOME.r.toFixed(4)} - length(p - vec2(${DOME.x.toFixed(4)}, 0.0)));
          float f = cloud(vec3(o * 6.0, time * 1.3)), e = grow * 0.95 - d + (f - 0.5) * 0.4 * min(1.0, grow * 5.0);
          float body = smoothstep(-0.03, 0.03, e) * smoothstep(0.0, 0.04, grow), heat = 0.24 + 0.95 * f + 0.5 * exp(-max(e, 0.0) * 12.0) - 0.12 * smoothstep(0.1, 0.5, e);
          vec3 fire = mix(burning(clamp(heat, 0.0, 1.0)), vec3(0.16, 0.2, 0.23) + 0.4 * f, ash), col = mix(vec3(0.55, 0.76, 0.86), vec3(0.93, 0.98, 1.0), f);
          col = mix(col, fire, body); float a = mix(min(1.0, mist * (0.12 + 0.85 * f)), mix(1.0, 0.25 + 0.6 * f, ash), body);
          float crack = 0.018 / (0.02 + abs(o.y + (noise(vec3(o.x * 60.0, time * 40.0, 1.0)) - 0.5) * 0.05)) * smoothstep(0.05, 0.0, abs(o.x)), star = min(1.0, exp(-d * 11.0) * 1.4 + crack) * arc;
          col = mix(col, vec3(1.1, 1.5, 2.4), star); a = max(a, star);
          gl_FragColor = vec4(col, a * inside * fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: (halo ??= haloMap()), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
    for (const m of [this.sheet, this.glow]) { m.matrixAutoUpdate = false; m.frustumCulled = false; parent.add(m); }
    this.sheet.renderOrder = 2; this.glow.renderOrder = 3;
  }

  // `crown` is where the piston stands.
  set(gas, crown, time) {
    const { u, sheet, glow, frame } = this, x0 = crown + 0.01, x1 = 2.255, hot = Math.max(heatOf(gas), gas.arc * 0.35);
    sheet.visible = gas.fade > 0.01 && (gas.mist > 0.01 || gas.grow > 0 || gas.arc > 0);
    glow.visible = hot > 0.02;
    if (sheet.visible) {
      for (const k in gas) u[k].value = gas[k];
      u.span.value.set(x0, x1); u.time.value = time % 600;
      sheet.matrix.makeScale(x1 - x0, (BORE - 0.01) * 2, 1).setPosition((x0 + x1) / 2, 0, 0).premultiply(frame);
    }
    if (glow.visible) {
      const s = 1.7 + 1.1 * hot;
      glow.matrix.makeScale(s, s, 1).setPosition((x0 + x1) / 2 + 0.05, 0, 0.02).premultiply(frame);
      if (gas.arc > gas.grow) glow.material.color.set('#5f8fd0').multiplyScalar(hot); else glow.material.color.set('#ff6a1c').multiplyScalar(hot * (0.62 + 0.07 * Math.sin(time * 23) + 0.05 * Math.sin(time * 41)));
    }
  }
  hide() { this.sheet.visible = this.glow.visible = false; }
}
