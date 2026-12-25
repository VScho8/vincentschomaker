// Gradient noise for shaping land on the CPU, and the same kind of noise as a tiling texture for the shaders.
import { DataTexture, RGBAFormat, UnsignedByteType, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { seeded } from './shared/kit.js';

const rnd = seeded(11);
const perm = new Uint8Array(512);
{
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const GX = [1, -1, 1, -1, 1.4, -1.4, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1.4, -1.4];
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// -1..1. With `wrap` the pattern repeats every `wrap` cells (and every `wrapY` cells the other way).
export function noise(x, y, wrap = 256, wrapY = wrap) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fade(fx), v = fade(fy);
  const m = (n, w) => ((n % w) + w) % w;
  const ax = m(x0, wrap), bx = m(x0 + 1, wrap), ay = m(y0, wrapY), by = m(y0 + 1, wrapY);
  const g = (ix, iy, dx, dy) => { const h = perm[perm[ix & 255] + (iy & 255)] & 7; return GX[h] * dx + GY[h] * dy; };
  const a = g(ax, ay, fx, fy), b = g(bx, ay, fx - 1, fy), c = g(ax, by, fx, fy - 1), d = g(bx, by, fx - 1, fy - 1);
  return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v) * 1.05;
}

export function fbm(x, y, octaves = 4) {
  let sum = 0, amp = 0.5;
  for (let i = 0; i < octaves; i++) { sum += amp * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; amp *= 0.5; }
  return sum;
}

// Sharp crests, for mountains. 0..1
export function ridge(x, y, octaves = 5) {
  let sum = 0, amp = 0.5, last = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise(x, y));
    sum += amp * n * n * last;
    last = Math.min(1, n * 1.3);
    x = x * 2.07 + 31.7; y = y * 2.07 + 4.3; amp *= 0.5;
  }
  return sum;
}

// r: soft cloud, g: finer cloud, b: streaks along u, a: grain
export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4), r = seeded(5);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const u = x / size, v = y / size;
    let a = 0, b = 0, c = 0, amp = 0.5;
    for (let o = 0, f = 4; o < 4; o++, f *= 2, amp *= 0.5) {
      a += amp * noise(u * f, v * f, f);
      b += amp * noise(u * f * 4 + 3.3, v * f * 4 + 8.1, f * 4, f * 4);
      c += amp * noise(u * f + 9.2, v * f * 4 + 1.7, f, f * 4);
    }
    data[i] = 127 + a * 190; data[i + 1] = 127 + b * 190; data[i + 2] = 127 + c * 190; data[i + 3] = r() * 255;
  }
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
