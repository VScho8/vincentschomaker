// Keeps a project's animation in step with its text. The animation of a scene is a list of chapters, one
// for each part of the text, and a chapter is a list of steps: [where the step ends on the timeline of
// the scene, how many seconds it takes, the words of the text that it shows].
//
// The text always moves with the scrolling; the animation never holds it up. The first step begins with
// the scrolling, every other one when its words have come up far enough to be read. Then it runs by
// itself in its own time, and after a short rest the next one follows, up to the last one that the reader
// has come to. A step is only left out if its words have gone from the window before it could begin. The
// words are marked for a moment. A scene can have an intro as well: it plays when the project is opened,
// and is the time from -1 to 0 on the timeline.
//
// The reader can also take hold of the bar that shows how far the animation is (timeline.js). Then it is the
// other way round: the animation goes where the hand is, and the text moves along.
import { clamp, lerp, inv, damp } from './kit.js';

const LEAD = 24;                                          // pixels of scrolling before the first step begins
const PAUSE = 0.6, FIRST = 0.35;                          // seconds of rest behind a step, and behind the intro
const HURRY = 1.45, SKIP = 4;                             // how much faster a step runs whose words are no longer in view, and a rest in that case
const LATE = 4.5, VEIL = 0.55;                            // seconds that the animation may be behind before it is cut to the place where the reader is, and how long that cut takes
const BACK = 90;                                          // pixels that the reader has to go back before a step is taken back
const HAND = 16, HOME = 7;                                // how closely the animation follows the hand on the bar, and how fast the text gets to its place then

// If the text has more or fewer parts than the animation has chapters, the steps are dealt out evenly.
function deal(chapters, heights) {
  if (chapters.length === heights.length) return chapters;
  const steps = chapters.flat(), all = heights.reduce((a, b) => a + b, 0), out = heights.map(() => []);
  let i = 0, end = heights[0];
  steps.forEach((step, k) => { while (i < heights.length - 1 && ((k + 0.5) / steps.length) * all > end) end += heights[++i]; out[i].push(step); });
  return out;
}

// Runs a change that gives the text other measures, and puts the line that is being read back in its
// place: a little below the top of the text, which on narrow windows is the lower edge of the animation.
export function keep(article, split, change) {
  const reading = () => (split ? innerHeight * 0.3 : parseFloat(getComputedStyle(article).paddingTop) + 60), top = (el) => el.getBoundingClientRect().top, line = reading();
  const parts = [...article.querySelectorAll('.part')], part = parts.findLast((p) => top(p) <= line) ?? parts[0];
  const el = [...part.children].findLast((e) => top(e) <= line) ?? part.firstElementChild, done = Math.min(1, (line - top(el)) / el.offsetHeight);
  change(); scrollBy({ top: top(el) + done * el.offsetHeight - reading(), behavior: 'instant' });
}

// The words of a step, as an element of the text that can be marked.
function find(part, words) {
  const had = [...part.querySelectorAll('.said')].find((s) => s.textContent === words); if (had) return had;
  for (let n, walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT); (n = walk.nextNode()); ) {
    const i = n.data.indexOf(words); if (i < 0) continue;
    const at = n.splitText(i), s = document.createElement('span'); at.splitText(words.length); s.className = 'said'; at.replaceWith(s); s.append(at); return s;
  }
  return null;
}

export class Story {
  constructor() { this.zones = []; this.end = 0; this.path = null; this.reset(); }
  // Back to the first moment of the animation. `there` says whether it has arrived where the text is,
  // `veil` how much of the picture from before a cut is still to be seen, `part` how much of the current
  // step is done, and `done` how much of the whole animation. `hand` is where on the bar the reader holds it,
  // `free` says that it has been let go, and `led` that the text has to follow in this picture.
  reset() { Object.assign(this, { now: 0, speed: 0, due: 0, stood: 0, t: -1, part: 0, done: 0, there: true, fresh: true, cut: false, veil: 0, hand: null, free: true, led: false, off: null }); this.mark(null); }
  mark(words) { if (words === this.said) return; this.said?.classList.remove('on'); words?.classList.add('on'); this.said = words; }

  // Works out for each step the scroll position from which on it may run (`y`), the one at which its words
  // can be read (`read`), the one at which they come into the window (`seen`), and the one at which they are
  // gone from it (`gone`). `top` is where the text begins to be in view, and `line` how far up words have to
  // come to count as read, both in pixels from the top of the window. `intro` is how many seconds the intro takes.
  lay(article, chapters, { view, top, line, intro = 0 }) {
    if (!chapters) { this.zones = []; this.mark(null); return; }
    const parts = [...article.querySelectorAll('.part')], from = article.offsetTop - article.getBoundingClientRect().top, end = Math.max(0, article.offsetTop + article.offsetHeight - view - 4), lead = Math.min(LEAD, end / 2);
    const length = Math.max(0.02, intro), all = length + chapters.flat().reduce((sum, [, s]) => sum + s, 0);
    let t = 0, c = 0, run = length;
    const zones = deal(chapters, parts.map((p) => p.offsetHeight)).flatMap((steps, i) => {
      const said = steps.map(([, , words]) => (words ? find(parts[i], words) ?? find(article, words) : null)), heading = parts[i].firstElementChild;
      return steps.map(([to, s], k) => {
        // A step without words of its own begins with those before it, or with the heading.
        const begins = (said.slice(0, k + 1).findLast((w) => w) ?? heading).getBoundingClientRect(), ends = (said.slice(k).find((w) => w) ?? said.findLast((w) => w) ?? heading).getBoundingClientRect();
        const read = clamp(begins.top + from - line, lead, end), seen = Math.min(read, ends.bottom + from - view + 8), zone = { y: c ? read : lead, read, seen, gone: ends.bottom + from - top, t0: t, t1: to, c0: c, c1: c + s, r0: run / all, r1: (run + s) / all, said: said[k], opens: !k };
        t = to; c += s + PAUSE; run += s; return zone;
      });
    });
    zones.unshift({ y: -1e9, read: 0, gone: zones[0].gone, t0: -1, t1: 0, c0: -length - FIRST, c1: -FIRST, r0: 0, r1: length / all, said: null, opens: true });
    // `r0` and `r1` are the place of a step on the progress bar, and `opens` says that a chapter begins with it.
    // The steps run in their order, wherever the words are. `head` is the first one of those whose words come
    // up together. Without words there is nothing that a step could be too late for.
    zones.forEach((z, i) => { const b = zones[i - 1]; if (b) { z.y = Math.max(z.y, b.y); z.gone = Math.max(z.gone, b.gone); } z.head = i < 2 || (z.said && !(b.said && z.y - b.y < 2)) ? i : b.head; });
    this.zones = zones; this.end = end; this.path = null; this.due = Math.min(this.due, zones.length - 1);
  }

  // Moves the animation on by one picture and returns the place on the timeline of the scene. `cut` announces
  // one picture ahead that it will jump, so that the last one can be kept and faded out.
  follow(dt, y) {
    const z = this.zones; if (!z.length) return this.t;
    if (this.fresh) { this.fresh = false; this.now = z[0].c0; this.due = 0; }
    if (this.led = this.hand !== null) return this.lead(dt, y);
    this.veil = Math.max(0, this.veil - dt / VEIL);
    let due = this.due; while (due < z.length - 1 && y >= z[due + 1].y) due++; while (due > 0 && y < z[due].y - BACK) due--;
    this.due = due;
    // Nothing from here on may be left out: it can still be read, or it is what the reader has come to last.
    const seen = z.findIndex((a) => a.gone > y), first = Math.min(seen < 0 ? due : seen, z[due].head);
    const goal = z[due].c1, lag = goal - this.now, i = this.at(this.now), ahead = i < first, late = lag > 0 ? ahead && z[first].c0 - this.now > LATE : lag < -LATE;
    if (this.cut) { this.cut = false; if (late) Object.assign(this, { now: z[first].c0, speed: 0, veil: 1, there: false }); this.tell(y); return this.t; }
    if (late && !this.veil) this.cut = true;
    // Between two steps nothing moves. If that has been so for a while already, the next one begins at once.
    const rest = this.now >= z[i].c1, top = lag < 0 || ahead ? (rest ? SKIP : HURRY) : 1;
    if (rest && lag > 0 && this.stood) this.now = Math.min(z[i + 1].c0, this.now + this.stood);
    this.speed = clamp(damp(this.speed, clamp(lag * 6, -top, top), 9, dt), -top, top);
    const then = this.now + this.speed * dt;
    this.now = (goal - then) * lag < 0 || Math.abs(lag) < 0.002 ? goal : then; this.there = this.now === goal; this.stood = this.there ? this.stood + dt : 0;
    this.tell(y);
    return this.t;
  }
  // The reader has the bar in hand. It moves to where the hand is, also when it has been let go before that.
  hold(r) { if (this.hand === null) this.off = null; this.hand = r; this.free = false; }
  drop() { this.free = true; }
  lead(dt, y) {
    // The text may have been somewhere else before. Then it moves over instead of jumping.
    this.off = damp(this.off ?? y - this.place, 0, HOME, dt);
    const r = Math.abs(this.hand - this.done) < 1e-3 ? this.hand : damp(this.done, this.hand, HAND, dt), i = this.zones.findIndex((a) => r <= a.r1), z = this.zones.at(i);
    Object.assign(this, { now: lerp(z.c0, z.c1, inv(z.r0, z.r1, r)), due: this.zones.indexOf(z), speed: 0, stood: 0, veil: 0, cut: false, there: false });
    this.tell(y); if (this.free && r === this.hand) this.hand = null;
    return this.t;
  }
  // The scroll position that belongs to the place on the bar.
  get place() {
    const p = this.path ??= this.route(), x = this.done * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x));
    return lerp(p[i], p[i + 1], x - i);
  }
  // From the top of the text to its end as evenly as possible, but in such a way that the words of every step
  // can be read when it begins. It is like a string that is pulled tight between these limits.
  route() {
    const N = 160, { zones, end } = this, low = [], high = [], p = [];
    for (let i = 0; i <= N; i++) {
      const z = zones.find((a) => i / N <= a.r1) ?? zones.at(-1);
      low[i] = clamp(z.said ? Math.max(z.y, z.seen) : z.y, 0, end); high[i] = z.said && inv(z.r0, z.r1, i / N) < 0.45 ? clamp(z.gone - 70, low[i], end) : end; p[i] = (end * i) / N;
    }
    for (let i = N - 1; i >= 0; i--) high[i] = Math.max(low[i], Math.min(high[i], high[i + 1]));
    low[0] = high[0] = 0; low[N] = high[N] = end;
    for (let n = 0; n < 400; n++) for (let i = 1; i < N; i++) p[i] = clamp(p[i] + 1.94 * ((p[i - 1] + p[i + 1]) / 2 - p[i]), low[i], high[i]);
    return p;
  }
  // The step that is on at a moment of the animation, or that ended last. The intro is number 0.
  at(c) { const z = this.zones; let i = z.length - 1; while (i > 0 && z[i].c0 > c + 1e-6) i--; return i; }
  tell(y) {
    const z = this.zones[this.at(this.now)];
    this.part = inv(z.c0, z.c1, this.now); this.t = lerp(z.t0, z.t1, this.part); this.done = lerp(z.r0, z.r1, this.part);
    if (this.led || ((this.speed >= 0 || this.there) && y >= z.read)) this.mark(z.said);
  }
}
