// Turns the page as it is laid out right now into a cutting programme, one station per part of the page.
import { breakLines } from './page.js';
import { textWidth, lettering, drawing, scribed, frame, bore, facing, holes, circle, centreLine, line } from './metal/paths.js';

const LEAD = 0.834;     // baseline below the top of a line, in em, for Archivo at line-height 1

// Sizes every milled heading so its longest line fills the column, up to its own maximum.
export function fitHeadings(root, narrow) {
  const jobs = [...root.querySelectorAll('.milled')].map((el) => ({ el, lines: breakLines(el, narrow) }));
  const room = jobs.map(({ el }) => el.parentElement.clientWidth - parseFloat(getComputedStyle(el.parentElement).paddingLeft) - parseFloat(getComputedStyle(el.parentElement).paddingRight) - parseFloat(getComputedStyle(el).marginRight || 0) - Math.max(0, parseFloat(getComputedStyle(el).marginLeft || 0)));
  jobs.forEach(({ el, lines }, i) => {
    const longest = Math.max(...lines.map(textWidth));
    el.style.fontSize = `${Math.min(+el.dataset.max, room[i] / longest).toFixed(2)}px`;
  });
}

function headingLines(el, box) {
  const size = parseFloat(getComputedStyle(el).fontSize), r = box(el);
  return [...el.querySelectorAll('span')].map((s, i) => ({ text: s.textContent, x: r.x, y: r.y + (i + LEAD) * size, size }));
}

// Shares a list of operations between two cutters, keeping their order.
function share(jobs, n) {
  const tracks = Array.from({ length: n }, () => ({ jobs: [], length: 0 }));
  for (const job of jobs) {
    const t = tracks.reduce((a, b) => (b.length < a.length ? b : a));
    t.jobs.push(job);
    t.length += job.chains.reduce((n, c) => { for (let i = 2; i < c.length; i += 2) n += Math.hypot(c[i] - c[i - 2], c[i + 1] - c[i - 1]); return n; }, 0) + job.chains.length * 40;
  }
  return tracks.map((t) => t.jobs);
}

export function planPage(width, height, box) {
  const $ = (s) => document.querySelector(s), stations = [], narrow = width <= 560;
  const add = (key, el, fixed, tracks, more = {}) => stations.push({ key, box: box(el), fixed, tracks, ...more });
  const milledHeading = (el, time, wait = 0) => {
    const l = lettering(headingLines(el, box));
    return { scribe: l.scribe, tracks: [{ jobs: [l.rough], time, wait }, { jobs: [l.fine], time: time * 1.05, wait: wait + time * 0.28, light: true }] };
  };

  // Hero: the name between its layout lines, with two dowel holes and a few swings of the dividers.
  {
    const el = $('.hero'), b = box(el), h1 = $('.hero h1'), lines = headingLines(h1, box), size = lines[0].size;
    const name = milledHeading(h1, 3.1, 0.15), pin = Math.max(11, Math.min(20, width * 0.014)), edge = Math.max(34, width * 0.036);
    const a = [edge, b.y + edge + (narrow ? 50 : 0)], z = [width - edge, b.y + b.h - edge];
    const layout = [];
    for (const l of lines) {
      layout.push(line(0, l.y, width, l.y), line(0, l.y - 0.686 * size, width, l.y - 0.686 * size));
    }
    layout.push(line(lines[0].x, b.y, lines[0].x, b.y + b.h));
    const cx = lines[1].x + textWidth(lines[1].text) * size / 2, cy = (lines[0].y + lines[1].y - 0.686 * size) / 2;
    layout.push(...centreLine(cx, b.y, cx, b.y + b.h), ...centreLine(0, cy, width, cy));
    for (const [x, y] of [a, z]) layout.push(circle(x, y, pin * 1.9), line(x - pin * 2.8, y, x + pin * 2.8, y), line(x, y - pin * 2.8, x, y + pin * 2.8));
    const far = Math.hypot(z[0] - lines[0].x, z[1] - lines[0].y), to = Math.atan2(lines[0].y - z[1], lines[0].x - z[0]);
    layout.push(circle(z[0], z[1], far, to - 0.22, to + 0.30), circle(cx, cy, size * 1.62, -2.5, -0.35), circle(cx, cy, size * 1.62, 0.7, 2.2));
    const v = lines[0].x + textWidth('Vincent') * size;
    layout.push(circle(v, lines[0].y, size * 0.95, -1.75, -0.15), line(v, lines[0].y - size * 1.1, v, lines[0].y + size * 0.2));
    add('name', el, [scribed(layout, 0.55, -0.19), name.scribe, { ...holes([a, z], pin), ready: true }], name.tracks, { now: true, start: [lines[0].x + size * 0.32, lines[0].y - size * 0.2] });
  }

  // About: a face mill lays the ground bare, and some passes run out before the edge.
  {
    const el = $('.about'), b = box(el), top = b.y + 36, bottom = b.y + b.h - 36, h = bottom - top;
    const rows = Math.max(2, Math.round((h / (narrow ? 84 : 128) - 2) / 1.5) + 1), r = h / (2 + (rows - 1) * 1.5);
    const short = [0.035, 0, 0.085, 0.02, 0.06], ends = width > 1180 ? (i) => r * 2.25 + width * short[i % 5] : () => 0;
    const pass = facing(top, bottom, 0, width, r, { step: 1.5, ends, z: -2.6 });
    add('about', el, [], [{ jobs: [pass], time: 2.1, kind: 'face' }], { etch: $('.etched'), etchAt: 0.55, from: 0.62, calm: [top, bottom] });
  }

  {
    const el = $('.projects > h2'), t = milledHeading(el, 1.7), l = headingLines(el, box);
    add('heading', el, [t.scribe, scribed(l.map((q) => line(0, q.y, width, q.y)), 0.55, -0.19)], t.tracks);
  }

  for (const el of document.querySelectorAll('.project')) {
    const plan = el.querySelector('.plan'), p = box(plan), d = drawing(plan.dataset.drawing, p.x, p.y, p.w);
    const t = milledHeading(el.querySelector('h3'), 1.8), seat = frame(box(el.querySelector('.photo img')), narrow ? 9 : 13);
    add(`${el.id}-words`, el.querySelector('h3'), [t.scribe], t.tracks);
    add(`${el.id}-plan`, plan, [d.scribe], share(d.jobs, 2).map((jobs, i) => ({ jobs, time: 5.2, wait: i * 0.35 })), { from: 0.66 });
    add(`${el.id}-photo`, el.querySelector('.photo'), [], [{ jobs: seat, time: 1.5 }]);
  }

  {
    const el = $('.contact'), img = box($('.portrait img')), t = milledHeading($('.contact h2'), 2), r = img.w / 2;
    add('contact', $('.contact h2'), [t.scribe], t.tracks);
    add('portrait', $('.portrait'), [scribed([...centreLine(img.x + r, img.y - 120, img.x + r, img.y + img.h + 120), ...centreLine(img.x - 120, img.y + r, Math.min(width, img.x + img.w + 120), img.y + r), circle(img.x + r, img.y + r, r + (narrow ? 34 : 52) + 26)], 0.55, -0.19)],
      [{ jobs: bore(img.x + r, img.y + r, r, narrow ? 26 : 42), time: 2.6 }]);
  }
  return stations;
}
