// The case studies: a face mill clears the whole window to bare metal and the text sits on it.
// Closing brushes the dye back on.
import { clamp, damp, reduced, coarse, Quality } from './shared/kit.js';
import { Block } from './metal/block.js';
import { facing, frame } from './metal/paths.js';

export function bindSheet({ page, bar, pointer, pause, wakePage, metalWorks }) {
  const sheet = document.getElementById('sheet'), roll = document.getElementById('roll'), closer = document.getElementById('close');
  const canvas = document.getElementById('bare');
  let block = null, quality = null, article = null, from = null, state = 'closed';
  let seats = [], clearing = null, wipe = 0, scroll = 0, speed = 0, force = false, drawn = false, width = 0, height = 0, length = 0;

  const box = (el) => { const r = el.getBoundingClientRect(), o = roll.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top + roll.scrollTop, w: r.width, h: r.height }; };

  // Lays out the facing passes for the whole length of the article, and a seat for every picture.
  function plan({ cut, again = false, right = false }) {
    width = roll.clientWidth; height = roll.clientHeight; length = Math.max(article.offsetHeight, height);
    block.scale = clamp(width / 1200, 0.55, 1);
    block.calm = [-1e5, 1e6];
    block.resize(width, height, length, quality.ratio);
    const r = clamp(height * 0.29, 120, 290), step = r * 1.52, rows = Math.ceil((length + r) / step) + 1;
    const all = facing(-r * 0.4, -r * 0.4 + 2 * r + step * (rows - 1), 0, width, r, { step: 1.52, style: 'calm', z: -3 }).chains.map((c, i) => (right ? new Float32Array([width - c[0], c[1], width - c[2], c[3]]) : c));
    const inView = all.filter((c) => c[1] - r < height), rest = all.filter((c) => c[1] - r >= height);
    const base = { chains: all, r, z: -3, style: 'calm', ready: true, even: true };
    const top = { chains: [new Float32Array(inView.flatMap((c) => [...c]))], r, z: -3.4, style: 'calm', even: true, ready: !cut };
    const below = { chains: rest, r, z: -3.4, style: 'calm', even: true, ready: true };
    seats = [...article.querySelectorAll('.shot img, .shot video, .shots img')].map((el) => { const b = box(el); return { b, jobs: frame(b, width <= 560 ? 8 : 14, -11), state: cut ? '' : 'done' }; });
    if (!cut) for (const s of seats) for (const j of s.jobs) j.ready = true;
    block.load([...(again ? [base] : []), top, below, ...seats.flatMap((s) => s.jobs)]);
    clearing = cut ? block.start([top], (inView.length * (width + r * 2.4)) / (0.42 * inView.length), { kind: 'face' }) : null;
    if (!cut) sheet.classList.add('ready');
    force = true;
  }

  function show(id, trigger) {
    const again = state === 'open';
    if (article) { article.hidden = true; article.querySelectorAll('video').forEach((v) => v.pause()); }
    article = document.getElementById(`case-${id}`);
    article.hidden = false;
    sheet.hidden = false;
    sheet.classList.remove('ready');
    article.querySelector('h2').id = 'sheet-title';
    document.querySelectorAll('.case h2').forEach((h) => { if (!article.contains(h)) h.removeAttribute('id'); });
    roll.scrollTop = 0;
    if (!again) from = trigger;
    page.inert = bar.inert = true;
    document.documentElement.style.overflow = 'hidden';
    state = 'open'; pause.page = true; scroll = 0; wipe = 0;
    if (metalWorks && !block) {
      try {
        block = new Block(canvas, { clear: true });
        quality = new Quality((ratio) => { if (width) { block.resize(width, height, length, ratio); force = true; } });
      } catch { block = null; }
    }
    if (block) plan({ cut: !reduced.matches, again, right: pointer.x > innerWidth / 2 });
    else sheet.classList.add('ready');
    closer.focus({ preventScroll: true });
    article.querySelectorAll('video').forEach((v) => { if (!reduced.matches) v.play().catch(() => {}); else v.controls = true; });
  }

  function hide() {
    if (state !== 'open') return;
    sheet.classList.remove('ready');
    page.inert = bar.inert = false;
    document.documentElement.style.overflow = '';
    article.querySelectorAll('video').forEach((v) => v.pause());
    from?.focus({ preventScroll: true });
    pause.page = false;
    wakePage();
    if (!block || reduced.matches) return gone();
    state = 'closing';
    wipe = 0;
  }
  function gone() {
    state = 'closed';
    sheet.hidden = true;
    article.hidden = true;
    article = null;
    block?.drop();
    if (block) block.width = 0;
  }

  closer.addEventListener('click', hide);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && state === 'open') hide(); });
  roll.addEventListener('click', (e) => { const next = e.target.closest('[data-next]'); if (next) show(next.dataset.next); });
  let waiting;
  addEventListener('resize', () => { clearTimeout(waiting); waiting = setTimeout(() => { if (state === 'open' && block && (roll.clientWidth !== width || Math.abs(roll.clientHeight - height) > 130)) plan({ cut: false }); }, 160); });

  function frameSheet(dt, real) {
    if (state === 'closed' || !block) return;
    const now = clamp(roll.scrollTop, 0, Math.max(0, length - height)), moved = Math.abs(now - scroll);
    speed = damp(speed, moved / dt, 8, dt);
    scroll = now;
    if (moved > 0.01) force = true;
    const lampX = pointer.seen ? pointer.x : width * 0.6, lampY = (pointer.seen ? pointer.y : height * 0.4) + scroll;
    if (Math.abs(block.lamp[0] - lampX) + Math.abs(block.lamp[1] - lampY) > 0.3) force = true;
    block.lamp.set([damp(block.lamp[0], lampX, 9, dt), damp(block.lamp[1], lampY, moved ? 60 : 9, dt), 260, 0.8]);
    if (clearing) {
      const job = clearing.jobs[0];
      if (!sheet.classList.contains('ready') && (clearing.over || job.done / job.count > 0.62)) sheet.classList.add('ready');
      if (clearing.over) clearing = null;
    } else for (const s of seats) {
      if (!s.state && s.b.y < scroll + height * 0.86) { s.state = 'cut'; const n = s.jobs.reduce((n, j) => n + j.length, 0); block.start(s.jobs, n / 1.0, { light: false }); }
      if (s.state === 'cut' && s.b.y + s.b.h < scroll - 200) { s.state = 'done'; block.finish(s.jobs); }
    }
    if (state === 'closing') { wipe += dt * 1.45; force = true; if (wipe >= 1) return gone(); }
    if (drawn && state === 'open' && !clearing) quality.tick(real);   // may resize the canvas, so before drawing
    drawn = block.draw(dt, { scroll, boost: 1 + Math.min(3, speed / 700), wipe: state === 'closing' ? wipe : null, force });
    force = false;
    if (drawn) canvas.style.transform = `translateY(${scroll - block.over}px)`;
  }
  return { show, frameSheet, get open() { return state !== 'closed'; } };
}
