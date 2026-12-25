// A sheet is one page of the site as the yarn sees it: where the solid blocks are, which
// pictures are made of yarn, and where every tuft is rooted. The main page is one sheet
// and each case study is another.

import { seeded, clamp, damp, lerp, smooth } from './shared/kit.js';
import { Tufts, imageTexture } from './gl.js';

const FIELD = { len: 36, half: 2.5 };

// Boxes of the visible lines of a headline, or of any other block, in window pixels.
function boxes(el) {
  const words = el.matches('.ln') ? [...el.querySelectorAll('.w')] : [];
  if (!words.length) return [el.getBoundingClientRect()];
  const lines = [], em = parseFloat(getComputedStyle(el).fontSize);
  for (const w of words) {
    const r = w.getBoundingClientRect(), last = lines.at(-1);
    if (last && Math.abs(last.y - r.top - em * .1) < em * .3) last.right = Math.max(last.right, r.right);
    else lines.push({ left: r.left, right: r.right, y: r.top + em * .1, top: r.top + em * .1, bottom: r.bottom + em * .04 });
  }
  return lines;
}

// A picture that is either loose yarn or a sharp photograph.
class YarnPhoto {
  constructor(figure) {
    this.figure = figure;
    this.img = figure.querySelector('img');
    this.trim = parseFloat(figure.dataset.trim ?? 0);
    this.settled = 0;
    this.calmFor = 0;
    this.held = false;
    figure.addEventListener('pointerenter', (e) => { this.held = e.pointerType !== 'touch'; });
    figure.addEventListener('pointerleave', () => { this.held = false; });
  }

  measure(gl, box, phone) {
    this.box = box;
    const { img } = this, a = box.w / box.h, b = img.width / img.height;
    const [px, py] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    // The part of the picture that object-fit shows, less a trimmed edge.
    const keep = 1 - 2 * this.trim, sx = Math.min(1, a / b) * keep, sy = Math.min(1, b / a) * keep;
    this.crop = [lerp(this.trim, 1 - this.trim - sx, px), lerp(this.trim, 1 - this.trim - sy, py), sx, sy];
    this.tufts?.free();
    this.tufts = null;
    this.most = phone ? 3000 : 8200;
  }

  // Roots the yarn and hands the picture to the graphics card, just before it scrolls in.
  prepare(gl) {
    if (!this.tufts) {
      const { box } = this, gap = Math.max(6.2, Math.sqrt((box.w * box.h) / this.most)), rnd = seeded(Math.round(box.y) + 7);
      const roots = [];
      for (let j = 0; (j + .5) * gap < box.h; j++) for (let i = -1; i * gap < box.w; i++) {
        const x = (i + .5 + (j % 2) * .5 + (rnd() - .5) * .5) * gap, y = (j + .5 + (rnd() - .5) * .5) * gap;
        if (x > 0 && x < box.w) roots.push([x + box.x, y + box.y, .4 + .6 * rnd()]);
      }
      this.tufts = plant(gl, roots, rnd);
      this.len = gap * 2.7;
      this.half = gap * .46;
      this.gap = gap;
    }
    if (!this.texture && !this.loading) {
      this.loading = true;
      this.img.loading = 'eager';
      this.img.decode()
        .then(() => createImageBitmap(this.img, { resizeWidth: Math.min(1400, this.img.naturalWidth), resizeQuality: 'high' }).catch(() => this.img))
        .then((source) => { this.texture = imageTexture(gl, source); this.wide = source.width; source.close?.(); })
        .catch(() => this.figure.classList.add('flat')); // the plain picture stays
    }
    if (this.texture) this.lod = Math.max(0, Math.log2((this.gap * this.wide * this.crop[2]) / this.box.w));
    return this.texture;
  }

  // Lies down as the picture nears the middle of the window or is pointed at.
  update(dt, scroll, h, hand, blowing) {
    const { box } = this, middle = box.y - scroll + box.h / 2, off = Math.abs(middle - h * .5);
    const want = blowing ? 0 : this.held ? 1 : 1 - smooth(.3 * h, .3 * h + Math.max(.22 * h, box.h * .3), off);
    this.settled = clamp(damp(this.settled, want * 1.12, want > this.settled ? 1.7 : 3.4, dt));
    const touched = hand.stir > .05 && hand.x > box.x - 90 && hand.x < box.x + box.w + 90 && hand.y + scroll > box.y - 90 && hand.y + scroll < box.y + box.h + 90;
    this.calmFor = touched || blowing || this.settled < .985 ? 0 : this.calmFor + dt;
    this.stirred = this.calmFor < 2.2;
    this.figure.classList.toggle('sharp', this.calmFor > 1.1);
  }
}

// Tufts overlap like fur: those upwind lie over the roots of those downwind.
// A root is [x, y, length], with the length from 0 (short) to 1.
function plant(gl, roots, rnd) {
  const tufts = new Tufts(gl, roots.length);
  roots.map((r) => [r, r[0] + rnd() * 9]).sort((a, b) => b[1] - a[1]).forEach(([[x, y, long]]) => tufts.add(x, y, long, rnd(), rnd(), rnd()));
  return tufts.upload();
}

export class Sheet {
  constructor(gl, root, scroller = null) {
    Object.assign(this, { gl, root, scroller });
    this.photos = [...root.querySelectorAll('.photo')].map((f) => new YarnPhoto(f));
    this.letters = [];
    this.blow = 0; // -1 off to the left, 0 in place, 1 off to the right
  }

  get scroll() { return this.scroller ? this.scroller.scrollTop : scrollY; }

  measure(w, h, phone) {
    const { root, scroll } = this;
    const place = (r) => ({ x: r.left, y: r.top + scroll, w: r.right - r.left, h: r.bottom - r.top });
    this.height = (this.scroller ?? document.documentElement).scrollHeight;
    this.solids = [...root.querySelectorAll('[data-solid]')].flatMap((el) => boxes(el).map((r) => ({ ...place(r), soft: el.dataset.solid === 'soft' ? .3 : 0 }))).filter((b) => b.w > 0);
    for (const p of this.photos) p.measure(this.gl, place(p.figure.getBoundingClientRect()), phone);
    this.letters = [...root.querySelectorAll('.ln')].map((el) => ({
      el, box: place(el.getBoundingClientRect()),
      parts: [...el.querySelectorAll('i')].map((i) => { const b = place(i.getBoundingClientRect()); return { el: i, x: b.x + b.w / 2, y: b.y + b.h * .55, lean: 0, speed: 0 }; }),
    }));
    this.plantField(w, phone);
  }

  // The sparse field between everything else, sorted by row so that only visible rows are drawn.
  plantField(w, phone) {
    const { gl } = this, gap = phone ? 44 : 58, row = gap * .76, rnd = seeded(11), len = phone ? 27 : FIELD.len;
    this.look = { len, half: phone ? 2 : FIELD.half };
    const keep = [
      ...this.solids.map((b) => [b.x - len - 9, b.y - 15, b.x + b.w + 13, b.y + b.h + 13]),
      ...this.photos.map(({ box: b }) => [b.x - len - 4, b.y - 13, b.x + b.w + 12, b.y + b.h + 13]),
      ...(this.name ? this.name.keep : []),
    ];
    const rows = Math.ceil((this.height + 40) / row), cols = Math.ceil(w / gap) + 2;
    const tufts = new Tufts(gl, rows * cols);
    this.rowGap = row;
    this.rowStart = new Int32Array(rows + 1);
    for (let j = 0; j < rows; j++) {
      this.rowStart[j] = tufts.count;
      const near = keep.filter((k) => (j + 1) * row > k[1] && (j - 1) * row < k[3]);
      for (let i = -1; i < cols - 1; i++) {
        const x = (i + (j % 2) * .5 + .25 + (rnd() - .5) * .22) * gap, y = (j + (rnd() - .5) * .3) * row;
        const [a, b, c, d] = [.35 + .65 * rnd(), rnd(), rnd(), rnd()];
        if (!near.some((k) => x > k[0] && y > k[1] && x < k[2] && y < k[3])) tufts.add(x, y, a, b, c, d);
      }
    }
    this.rowStart[rows] = tufts.count;
    this.field?.free();
    this.field = tufts.upload();
  }

  rowsIn(top, bottom) {
    const last = this.rowStart.length - 1;
    const a = clamp(Math.floor(top / this.rowGap) - 1, 0, last), b = clamp(Math.ceil(bottom / this.rowGap) + 1, 0, last);
    return [this.rowStart[a], this.rowStart[b] - this.rowStart[a]];
  }

  // The visitor's name in yarn: roots are sampled inside the letters exactly where the
  // real headline has them.
  plantName(h1, w, phone) {
    const size = parseFloat(getComputedStyle(h1).fontSize), pad = 44, top = this.scroll;
    const words = [...h1.querySelectorAll('span')].map((span) => {
      const glyphs = [...span.textContent].map((c, i) => {
        const range = document.createRange();
        range.setStart(span.firstChild, i); range.setEnd(span.firstChild, i + 1);
        const r = range.getBoundingClientRect();
        return { c, x: r.left, right: r.right, base: r.top + top + size * .98 };
      });
      return { glyphs, left: glyphs[0].x, right: glyphs.at(-1).right, base: glyphs[0].base };
    });
    const glyphs = words.flatMap((word) => word.glyphs);
    const x0 = Math.min(...words.map((d) => d.left)) - pad, x1 = Math.max(...words.map((d) => d.right)) + pad;
    const y0 = words[0].base - size * .8 - pad, y1 = words.at(-1).base + size * .1 + pad;
    const at = { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1 - x0), h: Math.ceil(y1 - y0) };
    const canvas = Object.assign(document.createElement('canvas'), { width: at.w, height: at.h });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.font = `850 ${size}px Geologica, "Arial Black", sans-serif`;
    ctx.fillStyle = '#fff';
    for (const g of glyphs) ctx.fillText(g.c, g.x - at.x, g.base - at.y);
    const { data } = ctx.getImageData(0, 0, at.w, at.h), shape = new Uint8Array(at.w * at.h);
    for (let i = 0; i < shape.length; i++) shape[i] = data[i * 4 + 3];

    const gap = clamp(size / 42, 3.1, 5.6), rnd = seeded(5), roots = [], len = clamp(size * .11, 13, 27);
    const ink = (x, y) => shape[clamp(Math.round(y), 0, at.h - 1) * at.w + clamp(Math.round(x), 0, at.w - 1)] > 127;
    for (let j = 0; j * gap < at.h; j++) for (let i = 0; i * gap < at.w; i++) {
      const x = (i + (j % 2) * .5 + (rnd() - .5) * .7) * gap, y = (j + (rnd() - .5) * .7) * gap;
      if (!ink(x, y)) continue;
      const clear = ink(x + len * .8, y) && ink(x + len * .55, y + len * .4) && ink(x + len * .55, y - len * .4);
      roots.push([x + at.x, y + at.y, (clear ? .5 : ink(x + len * .5, y) ? .16 : 0) + (clear ? .5 : .28) * rnd()]);
    }
    const { gl } = this;
    if (this.name) { this.name.tufts.free(); gl.deleteTexture(this.name.shape); }
    this.name = {
      at, len, half: clamp(gap * .47, 1.5, 2.7),
      tufts: plant(gl, roots, rnd),
      shape: imageTexture(gl, shape, at),
      keep: words.map((d) => [d.left - 42, d.base - size * .84, d.right + 34, d.base + size * .14]),
    };
  }
}
