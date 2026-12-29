// The title of a project as the charge in its cylinder. Its words always fill the space that they get
// exactly, and the letters become narrower as that space does. The browser rounds the size, the width
// and the place of text, so a title set as text would jump about while it is squeezed. This one is
// drawn from the outlines of the letters, without any rounding.
import LETTERS, { CAP } from './letters.js';
import { clamp } from './kit.js';

// Something between the three widths of a letter: 0 is the narrowest, 2 the widest.
const mix = (a, b, c, u) => a + (b - a) * Math.min(u, 1) + (c - b) * Math.max(u - 1, 0);
const advance = (word, u) => word.reduce((sum, [, [a, b, c]]) => sum + mix(a, b, c, u), 0);

export class Charge {
  constructor(svg) { this.svg = svg; [this.shade, this.path] = [svg.querySelector('linearGradient'), svg.querySelector('path')]; }

  set(title) {
    const plain = title.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    this.words = plain.split(' ').map((word) => [...word].map((c) => LETTERS[c]).filter(Boolean)).filter((word) => word.length);
  }

  // One word to a line, every line as wide as the chamber. `fill` is the share of its height that they
  // take up. Narrow letters at a fixed measure are tall ones, so the right width is found by halving.
  // What even the narrowest letters cannot do is squashed.
  draw(x, y, width, height, fill) {
    const { words } = this, gap = height * 0.045, tall = fill * height - gap * (words.length - 1), total = (u) => words.reduce((sum, word) => sum + (CAP * width) / advance(word, u), 0);
    let low = 0, high = 2;
    for (let i = 0; i < 26; i++) { const u = (low + high) / 2; if (total(u) > tall) low = u; else high = u; }
    const u = (low + high) / 2, squash = Math.min(1, total(u) / tall), sizes = words.map((word) => width / advance(word, u) / squash);
    let d = '', top = y + (height - sizes.reduce((sum, s) => sum + s * CAP, 0) - gap * (words.length - 1)) / 2;
    const narrow = Math.min(u, 1), wide = Math.max(u - 1, 0), at = (v) => Math.round(v * 100) / 100;
    words.forEach((word, k) => {
      const sy = sizes[k], sx = sy * squash; let left = x;
      for (const [ops, [a, b, c], points, more, most] of word) {
        let i = 0; const point = () => { const px = points[i] + more[i] * narrow + most[i] * wide, py = points[i + 1] + more[i + 1] * narrow + most[i + 1] * wide; i += 2; return `${at(left + px * sx)} ${at(top + py * sy)}`; };
        for (const op of ops) d += op === 'Z' ? op : op === 'Q' ? `Q${point()} ${point()}` : op + point();
        left += mix(a, b, c, u) * sx;
      }
      top += sy * CAP + gap;
    });
    this.path.setAttribute('d', d);
  }

  // The flame starts at the plug, at `from`, and runs across the chamber to `to`. In front of it the
  // letters are whole, then they glow, and behind it nothing is left of them.
  burn(from, to, done) {
    const soft = (to - from) * 0.3, edge = from + (to - from + soft) * clamp(done) - soft;
    this.shade.setAttribute('x1', edge); this.shade.setAttribute('x2', edge + soft);
  }
}
