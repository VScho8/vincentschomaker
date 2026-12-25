// Type that behaves like a gas. The typeface has a width axis (50 to 150) and a weight axis,
// and both are solved every frame so that the words exactly fill the space they are given.
import { clamp, lerp, make } from './shared/kit.js';

const FACE = 'Anybody', WIDTHS = [50, 62.5, 75, 87.5, 100, 112.5, 125, 137.5, 150], WEIGHTS = [300, 450, 600, 750, 900];
const CAP = 0.675, CAP_TOP = 0.1025; // capital height, and the gap above it, in ems
export const CAP_HEIGHT = CAP;

// Advance widths in ems for each string over a grid of both axes, read in one layout pass.
const table = new Map();
export function measure(list) {
  const box = make('div', { ariaHidden: 'true' }), cells = [];
  box.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:100px ${FACE},sans-serif;font-kerning:none`;
  for (const text of new Set(list)) for (const g of WEIGHTS) for (const w of WIDTHS) {
    const s = make('span', { textContent: text });
    s.style.cssText = `position:absolute;font-variation-settings:"wdth" ${w},"wght" ${g}`;
    box.append(s);
    cells.push([text, s]);
  }
  document.body.append(box);
  for (const [text, s] of cells) table.set(text, [...(table.get(text) ?? []), s.getBoundingClientRect().width / 100]);
  box.remove();
}

export function advance(text, wdth, wght) {
  const n = WIDTHS.length, t = table.get(text), x = clamp((wdth - 50) / 12.5, 0, n - 1.001), y = clamp((wght - 300) / 150, 0, WEIGHTS.length - 1.001);
  const i = Math.floor(x), j = Math.floor(y), u = x - i, k = j * n + i;
  return lerp(lerp(t[k], t[k + 1], u), lerp(t[k + n], t[k + n + 1], u), y - j);
}

const axes = (w, g) => `"wdth" ${w},"wght" ${g}`;

// A project title in the cylinder: one word to a line, every line as wide as the chamber.
export class Charge {
  constructor(el) {
    this.el = el;
    this.words = [...el.querySelectorAll('.word')].map((w) => ({ el: w, text: w.dataset.word.toUpperCase(), letters: [...w.children], look: '', spread: false }));
  }

  // `fill` is the height the lines should take up. Narrow letters at a fixed measure are
  // tall ones, so the width axis is found by halving; what the axis cannot do is scaled.
  layout(width, height, fill, weight, offsetY = 0) {
    const { words } = this, gap = height * 0.045, tall = fill * height - gap * (words.length - 1);
    const total = (w) => words.reduce((s, { text }) => s + (CAP * width) / advance(text, w, weight), 0);
    let lo = 50, hi = 150;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (total(mid) > tall) lo = mid; else hi = mid; }
    const w = Math.round(lo), g = Math.round(weight / 10) * 10, squash = Math.min(1, total(w) / tall);
    const sizes = words.map(({ text }) => width / advance(text, w, g) / squash);
    let y = (height - sizes.reduce((s, f) => s + f * CAP, 0) - gap * (words.length - 1)) / 2 + offsetY;
    const look = axes(w, g);
    words.forEach((word, i) => {
      const size = sizes[i];
      if (word.look !== look) word.el.style.fontVariationSettings = word.look = look;
      word.el.style.fontSize = `${size.toFixed(1)}px`;
      word.el.style.transform = `translate(0,${(y - CAP_TOP * size).toFixed(1)}px) scale(${squash.toFixed(4)},1)`;
      word.y = y; word.size = size; word.squash = squash; word.width = width;
      y += size * CAP + gap;
    });
  }

  // Sends each letter along `path(t, i)`: t = 1 is its place in the line, t = 0 far down the
  // port. `share` runs 0..1 for the whole title and the letters follow one another.
  stream(share, path) {
    const n = this.words.reduce((s, w) => s + w.letters.length, 0);
    let k = 0;
    for (const word of this.words) {
      if (share >= 1) {
        if (word.spread) { word.letters.forEach((l) => { l.style.transform = ''; l.style.opacity = ''; }); word.spread = false; }
        continue;
      }
      word.spread = true;
      word.letters.forEach((l, i) => {
        const t = clamp((share * 1.75 - (k++ / n) * 0.75));
        const home = [((i + 0.5) / word.letters.length) * word.width, word.y + (word.size * CAP) / 2];
        const { x, y, scale, turn, fade } = path(t, home);
        l.style.transform = `translate(${((x - home[0]) / word.squash).toFixed(1)}px,${(y - home[1]).toFixed(1)}px) rotate(${turn.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        l.style.opacity = fade.toFixed(2);
      });
    }
  }
}

// The name: two lines as wide as the page. Each letter widens and narrows with one of the six
// pistons, and the line as a whole always keeps its length.
export class Name {
  constructor(el) {
    this.rows = [...el.querySelectorAll('.word')].map((w) => ({ el: w, text: w.dataset.word.toUpperCase(), letters: [...w.children].map((l) => ({ el: l, text: l.textContent.toUpperCase(), w: 0 })) }));
  }
  get strings() { return this.rows.flatMap((r) => [r.text, ...r.letters.map((l) => l.text)]); }

  // Each line fills `width` and, as far as the width axis allows, stands `tall` pixels high.
  fit(width, tall, wght) {
    this.wght = wght;
    for (const row of this.rows) {
      const ems = (w) => row.letters.reduce((s, l) => s + advance(l.text, w, wght), 0);
      let lo = 60, hi = 140;
      for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if ((CAP * width) / ems(mid) > tall) lo = mid; else hi = mid; }
      row.wdth = lo;
      row.em = ems(lo);
      row.el.style.fontSize = `${(width / row.em).toFixed(2)}px`;
      row.el.style.fontWeight = wght;
    }
    this.breathe(() => 0);
  }

  // `push(i)` is between -1 and 1 for letter i of the whole name.
  breathe(push) {
    let n = 0;
    for (const { letters, em, wdth } of this.rows) {
      let sum = 0, slope = 0;
      for (const l of letters) {
        l.next = wdth + push(n++) * Math.min(1, (wdth - 52) / 19); // the axis ends at 50
        const a = advance(l.text, l.next, this.wght);
        sum += a;
        slope += (advance(l.text, l.next + 5, this.wght) - a) / 5;
      }
      const shift = (em - sum) / slope;
      for (const l of letters) {
        const w = Math.round((l.next + shift) * 2) / 2;
        if (w !== l.w) l.el.style.fontVariationSettings = axes((l.w = w), this.wght);
      }
    }
  }
}
