// The name as landscape: two rows of colossal letters, and the outline they throw across the fields.
import { ShapePath, ExtrudeGeometry, Mesh, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glyphs, EM } from './letters.js';
import { paintMaterial, U } from './glsl.js';
import { site } from './shared/content.js';

// The road runs through the left arch of the "m" in the front row.
export const ROWS = {
  last: { text: site.last, em: 64, x: 2.4, y: 2.2, z: -860, depth: 11 },
  first: { text: site.first, em: 92, x: 1, y: 67, z: -1020, depth: 13 },
};
const TRACK = -14; // units, a touch tighter than text size

const advance = (text) => [...text].reduce((n, ch) => n + glyphs[ch].w + TRACK, -TRACK);
export const widthOf = (row) => (advance(row.text) / EM) * row.em;

function outline(d) {
  const p = new ShapePath(), t = d.match(/[MLQZ]|-?\d+(?:\.\d+)?/g);
  for (let i = 0; i < t.length;) {
    const c = t[i++];
    if (c === 'M') p.moveTo(+t[i++], +t[i++]);
    else if (c === 'L') p.lineTo(+t[i++], +t[i++]);
    else if (c === 'Q') p.quadraticCurveTo(+t[i++], +t[i++], +t[i++], +t[i++]);
  }
  for (const s of p.subPaths) { const a = s.getPoint(0), b = s.currentPoint; if (a.distanceTo(b) > 1) s.lineTo(a.x, a.y); }
  return p.toShapes(false);
}

function rowGeometry(row) {
  const k = row.em / EM, parts = [];
  let x = -advance(row.text) / 2;
  for (const ch of row.text) {
    const bevel = 1.1 / k;
    const g = new ExtrudeGeometry(outline(glyphs[ch].d), { depth: row.depth / k - bevel * 2, curveSegments: 9, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.62, bevelOffset: -bevel * 0.62, bevelSegments: 2 });
    g.translate(x, 0, -row.depth / 2 / k + bevel); g.scale(k, k, k);
    parts.push(g); x += glyphs[ch].w + TRACK;
  }
  const g = mergeGeometries(parts); g.translate(row.x, row.y, row.z);
  return g;
}

export function makeName(scene) {
  // Backlit: plum faces, edges burning where the sun comes round them
  const material = paintMaterial({
    uniforms: { uFoot: { value: 0 } },
    body: /* glsl */ `
      vec3 v = normalize(vP - cameraPosition);
      float t = texture2D(uNoise, vP.xy * 0.011).r, t2 = texture2D(uNoise, vP.xy * vec2(0.06, 0.02)).g;
      float facing = abs(n.z);
      c = uTreeDark * vec3(0.95, 0.8, 1.25) * (0.80 + 0.26 * t + 0.10 * t2);
      float wrap = pow(max(dot(v, uKeyDir), 0.0), 2.0);
      float side = 1.0 - smoothstep(0.25, 0.98, facing);
      float top = max(n.y, 0.0);
      c = mix(c, uGrassLit * 0.95, side * (0.30 + 0.45 * top) * uBack);
      c += uRim * smoothstep(0.985, 0.72, facing) * smoothstep(0.02, 0.5, facing) * (0.35 + 1.05 * wrap) * uBack * (0.55 + 0.45 * max(n.y + 0.4, 0.0));
      c += c * LAMP * beam(vP, n, 0.3) * 6.0;`,
  });
  const meshes = Object.values(ROWS).map((row) => { const m = new Mesh(rowGeometry(row), material); m.matrixAutoUpdate = false; m.renderOrder = -1; scene.add(m); return m; });
  return meshes;
}

// Draws the front row into a 2D context whose units are metres, x to the right and y as height.
export const shadowOutline = {
  z: ROWS.last.z,
  draw(g) {
    const row = ROWS.last, k = row.em / EM;
    g.translate(row.x, 0); g.scale(k, k);
    let x = -advance(row.text) / 2;
    for (const ch of row.text) { g.save(); g.translate(x, 0); g.fill(new Path2D(glyphs[ch].d.replace(/([MLQZ])/g, ' $1 '))); g.restore(); x += glyphs[ch].w + TRACK; }
  },
};
export { Vector2, U };
