// Toolpaths: reads the prepared letters and drawings, and works out simple ones (facing, frames, bores) on the spot.

const TAU = Math.PI * 2;
const SPACE = 0.304;       // width of a word space in em
let letters;
const drawings = {};

export async function loadPaths() {
  const get = async (name) => (await fetch(new URL(`../paths/${name}.json`, import.meta.url))).json();
  const names = ['bores', 'wing', 'floor', 'mould'];
  const [l, ...d] = await Promise.all(['letters', ...names].map(get));
  letters = l;
  names.forEach((n, i) => (drawings[n] = d[i]));
}

// Paths are stored as whole numbers: a first point, then steps.
function unpack(list, k, ox, oy) {
  const out = new Float32Array(list.length);
  let x = 0, y = 0;
  for (let i = 0; i < list.length; i += 2) {
    x += list[i]; y += list[i + 1];
    out[i] = ox + x * k; out[i + 1] = oy + y * k;
  }
  return out;
}

const points = (...xy) => new Float32Array(xy);

// ---------------------------------------------------------------- lettering
export const textWidth = (text) => [...text].reduce((w, c) => w + (c === ' ' ? SPACE : (letters.glyphs[c]?.adv ?? 600) / 1000), 0);
export const ASCENT = 0.878, DESCENT = 0.21;

// lines: [{ text, x, y (baseline), size }]. A big cutter clears the strokes, a small one follows and finishes the corners.
export function lettering(lines, depth) {
  const rough = [], fine = [], scribe = [];
  let size = 0;
  for (const line of lines) {
    let x = line.x;
    size = line.size;
    for (const ch of line.text) {
      if (ch === ' ') { x += SPACE * size; continue; }
      const g = letters.glyphs[ch], k = size / 1000;
      for (const c of g.rough) rough.push(unpack(c, k, x, line.y));
      for (const c of g.fine) fine.push(unpack(c, k, x, line.y));
      for (const c of g.scribe) scribe.push(unpack(c, k, x, line.y));
      x += g.adv * k;
    }
  }
  const z = -(depth ?? Math.min(19, Math.max(4, size * 0.1)));
  return {
    scribe: scribed(scribe),
    rough: { chains: rough, r: (letters.rough / 1000) * size, z, style: size > 84 ? 'mill' : 'text' },
    fine: { chains: fine, r: (letters.fine / 1000) * size, z: z + 0.34, style: size > 84 ? 'fine' : 'text', even: true },
  };
}

// Scratched layout lines: there from the start, never cut by a tool.
export const scribed = (chains, r = 0.62, z = -0.5) => ({ chains, r, z, style: 'scribe', ready: true, even: true });

// ---------------------------------------------------------------- the four drawings
export function drawing(name, x, y, width) {
  const d = drawings[name], k = width / d.w / d.scale, unit = width / d.w;
  const jobs = d.ops.filter((o) => o.cut.length).map((o) => {
    const r = Math.max(o.r * unit, 0.75);
    const style = o.drill ? 'drill' : o.ball ? (r < 4 ? 'line' : 'ball') : r > 34 ? 'face' : r < 4.5 ? 'fine' : 'mill';
    return { chains: o.cut.map((c) => unpack(c, k, x, y)), r, z: Math.max(o.z * unit, -96), style, over: o.over };
  });
  return { jobs, scribe: scribed(d.scribe.map((c) => unpack(c, k, x, y)), 0.55, -0.19) };
}
export const drawingShape = (name) => [drawings[name].w, drawings[name].h];

// ---------------------------------------------------------------- simple shapes
export function circle(x, y, r, from = 0, to = TAU) {
  const n = Math.max(12, Math.ceil((Math.abs(to - from) * Math.max(r, 4)) / 5)), out = new Float32Array(n * 2 + 2);
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    out[i * 2] = x + Math.cos(a) * r; out[i * 2 + 1] = y + Math.sin(a) * r;
  }
  return out;
}
export const line = (x0, y0, x1, y1) => points(x0, y0, x1, y1);

// Long and short dashes, the way a drawing marks a centre line.
export function centreLine(x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, out = [];
  for (let s = 0, k = 0; s < len; k++) {
    const dash = k % 2 ? 7 : 54, e = Math.min(len, s + dash);
    out.push(points(x0 + ux * s, y0 + uy * s, x0 + ux * e, y0 + uy * e));
    s = e + 9;
  }
  return out;
}

export function roundedRect(x, y, w, h, r) {
  const out = [];
  for (const [cx, cy, a] of [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]]) {
    for (let i = 0; i <= 8; i++) out.push(cx + Math.cos(a + (i / 16) * Math.PI) * r, cy + Math.sin(a + (i / 16) * Math.PI) * r);
  }
  return new Float32Array([...out, out[0], out[1]]);
}

// The seat for a photograph: a chamfered pocket with a fine deeper line round the picture itself.
export function frame({ x, y, w, h }, margin = 12, z = -9) {
  const r = margin * 0.82;
  return [
    { chains: [roundedRect(x - margin + r, y - margin + r, w + 2 * (margin - r), h + 2 * (margin - r), 3)], r, z, style: 'frame' },
    { chains: [roundedRect(x - 0.5, y - 0.5, w + 1, h + 1, 2)], r: 1.9, z: z - 9, style: 'fine' },
  ];
}

// A round seat with turned rings.
export function bore(cx, cy, r, margin, z = -12) {
  const cut = margin * 0.34, rings = [];
  for (let q = r + cut * 0.4; q <= r + margin - cut + 0.01; q += cut * 0.8) rings.push(circle(cx, cy, q));
  rings.push(circle(cx, cy, r + margin - cut));
  return [{ chains: rings, r: cut, z, style: 'mill' }, { chains: [circle(cx, cy, r + 0.5)], r: 2, z: z - 9, style: 'fine' }];
}

// Straight passes of a face mill, back and forth, with ends that may stop short of the edge.
export function facing(top, bottom, left, right, r, { style = 'face', z = -2.4, step = 1.55, ends = () => 0, continuous = false } = {}) {
  const rows = Math.max(1, Math.ceil((bottom - top - 2 * r) / (r * step)) + 1), chains = [];
  for (let i = 0; i < rows; i++) {
    const y = rows === 1 ? (top + bottom) / 2 : top + r + ((bottom - top - 2 * r) * i) / (rows - 1);
    const a = left - r * 1.2, b = right + r * 1.2 - ends(i);
    chains.push(i % 2 ? points(b, y, a, y) : points(a, y, b, y));
  }
  if (!continuous) return { chains, r, z, style };
  return { chains: [new Float32Array(chains.flatMap((c) => [...c]))], r, z, style };
}

export const holes = (list, r, z = -70) => ({ chains: list.map(([x, y]) => points(x, y, x + 0.3, y)), r, z, style: 'drill' });
