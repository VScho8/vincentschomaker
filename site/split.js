// The border between a project's animation and its text. It can be dragged, moved in steps with its two
// buttons or with the arrow keys, and pushed all the way until only the text is left. The choice is kept
// for the next project and the next visit.
import { make, icon, clamp } from './kit.js';
import { route, named } from './route.js';
import { keep } from './story.js';

const html = document.documentElement, SIDE = matchMedia('(min-width: 900px), (min-width: 640px) and (max-height: 520px)');
// The animation's share of the window in percent, side by side and stacked: the size it starts with, which
// style.css has too, the least and the most, where it closes when it is dragged below that, and the sizes
// the buttons go to.
const SIZES = { side: { start: 40, least: 26, most: 66, shut: 15, stops: [0, 28, 40, 53, 66] }, stack: { start: 40, least: 20, most: 64, shut: 13, stops: [0, 28, 40, 52, 64] } };
const TEXT = 330;                                         // pixels that the text keeps beside the animation
const sizes = () => (SIDE.matches ? SIZES.side : SIZES.stack), most = () => (SIDE.matches ? Math.min(SIZES.side.most, 100 - (100 * TEXT) / innerWidth) : SIZES.stack.most);
const kept = (() => { try { return JSON.parse(localStorage.getItem('sizes')) ?? {}; } catch { return {}; } })();
const save = () => { try { localStorage.setItem('sizes', JSON.stringify(kept)); } catch { /* it lasts for this visit then */ } };
const plain = () => html.classList.contains('flat');       // still pictures keep the size they start with
const share = () => (plain() ? undefined : SIDE.matches ? kept.side : kept.stack) ?? sizes().start;
const next = (way) => { const s = share(), { stops } = sizes(); return way < 0 ? stops.findLast((x) => x < s - 1) ?? 0 : Math.min(most(), stops.find((x) => x > s + 1) ?? 100); };

const sign = (name) => { const t = document.createElement('template'); t.innerHTML = icon(name); return t.content.firstElementChild; };
const bar = make('div', { className: 'drag', tabIndex: 0 }), less = make('button', { type: 'button', className: 'less' }, sign('less')), more = make('button', { type: 'button', className: 'more' }, sign('more'));
const open = make('button', { type: 'button', className: 'open' }, sign('more'), make('span', { textContent: 'Show animation' }));
const grip = make('div', { className: 'grip' }, bar, make('div', { className: 'pill' }, less, make('i'), more), make('span', { className: 'tip' }, sign('size'), make('span', { textContent: 'Drag to ' }), 'resize'), open);

// Hands the choice to the style sheet. Without one, the sizes there apply.
function apply() {
  const s = share(), size = (name, value) => (value === undefined ? html.style.removeProperty(name) : html.style.setProperty(name, value));
  html.toggleAttribute('data-shut', !s); if (Object.keys(kept).length) html.removeAttribute('data-hint');
  size('--col', plain() ? undefined : kept.side && `${100 - Math.min(kept.side, most())}vw`); size('--scene', plain() ? undefined : kept.stack && `${kept.stack}svh`);
  bar.ariaOrientation = SIDE.matches ? 'vertical' : 'horizontal'; bar.ariaValueNow = Math.round(s); bar.ariaValueText = `Animation ${Math.round(s)} percent, text ${Math.round(100 - s)} percent`;
  less.title = less.ariaLabel = next(-1) ? 'Smaller animation' : 'Hide animation'; more.title = more.ariaLabel = 'Larger animation'; more.disabled = next(1) <= s + 1;
}
// Changes the size, but not the line that is being read.
function set(to) {
  const { least, shut } = sizes(), s = to < shut ? 0 : clamp(to, least, most());
  if (Math.abs(s - share()) < 0.05) return;
  const change = () => { kept[SIDE.matches ? 'side' : 'stack'] = s; apply(); dispatchEvent(new Event('split')); };
  if (route.id) keep(document.getElementById(route.id), SIDE.matches, change); else change();
}
export function buildSplit() {
  bar.setAttribute('role', 'separator'); Object.assign(bar, { ariaLabel: 'Size of the animation', ariaValueMin: 0, ariaValueMax: 66 });
  document.body.append(grip);
  // In the first project that is opened, the grip shows that it can be moved, until it has been.
  html.toggleAttribute('data-hint', true); apply();
  let shown = named(); addEventListener('hashchange', () => { if (shown && named() !== shown) html.removeAttribute('data-hint'); shown = named(); });
  const go = (to) => { set(to); save(); if (!share()) open.focus({ preventScroll: true }); };
  less.addEventListener('click', () => go(next(-1))); more.addEventListener('click', () => go(next(1)));
  open.addEventListener('click', () => { go(sizes().start); less.focus({ preventScroll: true }); });
  bar.addEventListener('dblclick', () => go(sizes().start));
  bar.addEventListener('keydown', (e) => {
    const s = share(), { least, start } = sizes(), to = { ArrowLeft: s - 4, ArrowUp: s - 4, ArrowRight: s + 4, ArrowDown: s + 4, Home: 0, End: 100, Enter: start }[e.key];
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopPropagation(); go(to < least && s > least && to ? least : to);
  });

  // All of the grip can be dragged, also its buttons. A press without a movement stays a click.
  const at = (e) => (SIDE.matches ? e.clientX / innerWidth : e.clientY / innerHeight) * 100;
  let from = null, held = false, goal = null;
  const follow = () => { if (goal !== null) { set(goal); goal = null; } };
  grip.addEventListener('pointerdown', (e) => { if (!e.button && !e.target.closest('.open')) from = { x: e.clientX, y: e.clientY, id: e.pointerId, off: share() - at(e) }; });
  addEventListener('pointermove', (e) => {
    if (from?.id !== e.pointerId) return;
    if (!held) { if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5) return; held = true; grip.setPointerCapture(e.pointerId); html.classList.add('sizing'); }
    if (goal === null) requestAnimationFrame(follow);
    goal = Math.max(0, at(e) + from.off);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { if (from?.id !== e.pointerId) return; from = null; if (!held) return; held = false; html.classList.remove('sizing'); follow(); save(); });
  SIDE.addEventListener('change', apply); addEventListener('resize', apply);
}
