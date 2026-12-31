// The bar below the caption is also a handle for the whole animation: it can be dragged, turned with the
// wheel while the pointer is on the caption, and moved with the arrow keys. The text goes with it, see
// story.js. Once it is let go, the animation plays on from there.
import { clamp } from './kit.js';

const WHEEL = 2600, KEY = 0.02, IDLE = 220;               // pixels of the wheel for the whole bar, how far a key moves it, and the milliseconds after which a wheel or a key counts as let go

export function timeline(caption, track, story) {
  let held = null, off = 0, idle = 0;
  const place = () => story.hand ?? story.done, at = (e) => { const { left, width } = track.getBoundingClientRect(); return [(e.clientX - left) / width, width]; };
  const hold = (r) => { clearTimeout(idle); story.hold(clamp(r)); track.classList.add('held'); }, drop = () => { story.drop(); track.classList.remove('held'); };
  const grab = (on) => document.documentElement.classList.toggle('holding', on); // no text is marked on the way
  track.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const [r, width] = at(e), far = place() - r;
    // Whoever takes hold of the knob beside its middle does not move it with that.
    held = e.pointerId; off = Math.abs(far) * width < 16 ? far : 0; track.setPointerCapture(held); grab(true); hold(r + off);
  });
  track.addEventListener('pointermove', (e) => { if (e.pointerId === held) hold(at(e)[0] + off); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(type, (e) => { if (e.pointerId === held) { held = null; grab(false); drop(); } });
  const nudge = (e, r) => { e.preventDefault(); hold(r); idle = setTimeout(drop, IDLE); };
  caption.addEventListener('wheel', (e) => {
    const way = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? (e.deltaMode > 1 ? innerHeight : 18) : 1), r = place();
    // At both ends the page scrolls as it does everywhere else.
    if (held === null && way && !e.ctrlKey && (way < 0 ? r > 0.001 : r < 0.999)) nudge(e, r + way / WHEEL);
  }, { passive: false });
  track.addEventListener('keydown', (e) => {
    const r = place(), to = { ArrowLeft: r - KEY, ArrowDown: r - KEY, ArrowRight: r + KEY, ArrowUp: r + KEY, PageDown: r - 5 * KEY, PageUp: r + 5 * KEY, Home: 0, End: 1 }[e.key];
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.stopPropagation(); nudge(e, to);
  });
}
