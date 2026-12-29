// The pictures and the film in the text open in a large view when they are clicked. It grows out of the
// picture's place in the text and goes back there: with another click, the cross or the Escape key.
import { make, icon, reduced } from './kit.js';

const cross = make('button', { type: 'button', className: 'cross', title: 'Close', ariaLabel: 'Close' }), box = make('dialog', { className: 'large' }, cross);
let small = null, big = null, closing = false;

// The place of a picture in the text, seen from the large one. The one in the text can be cropped.
function there() {
  const a = small.getBoundingClientRect(), b = big.getBoundingClientRect(), ratio = b.width / b.height, cover = getComputedStyle(small).objectFit === 'cover', w = Math[cover ? 'max' : 'min'](a.width, a.height * ratio), h = w / ratio;
  const cut = (size, full) => `${Math.max(0, 50 - (50 * size) / full).toFixed(2)}%`;
  return { transform: `translate(${a.x + a.width / 2 - b.x - b.width / 2}px,${a.y + a.height / 2 - b.y - b.height / 2}px) scale(${w / b.width})`, clipPath: `inset(${cut(a.height, h)} ${cut(a.width, w)} round 10px)` };
}
const fly = (out) => big.animate([there(), { transform: 'none', clipPath: 'inset(0 round 10px)' }], { duration: reduced.matches ? 1 : out ? 240 : 340, easing: out ? 'cubic-bezier(.6,0,.8,.4)' : 'cubic-bezier(.2,.8,.2,1)', direction: out ? 'reverse' : 'normal', fill: 'both' });

function open(button) {
  if (box.open) return;
  small = button.querySelector('img, video'); const [w, h] = [small.getAttribute('width'), small.getAttribute('height')].map(Number), film = small.tagName === 'VIDEO';
  big = film ? make('video', { src: small.currentSrc, poster: small.poster, muted: true, loop: true, playsInline: true, autoplay: true, controls: true }) : make('img', { src: small.currentSrc || small.src, alt: small.alt });
  // Small pictures are not blown up without end.
  big.style.cssText = `width:min(96vw, ${(92 * w) / h}svh, ${Math.round(w * 2.6)}px);aspect-ratio:${w} / ${h}`;
  if (film) { big.currentTime = small.currentTime; small.pause(); }
  else if (small.currentSrc !== small.src) { const full = new Image(); full.src = small.src; full.decode().then(() => { big.src = full.src; }).catch(() => {}); }
  box.ariaLabel = small.alt || small.ariaLabel || small.getAttribute('aria-label'); box.append(big); box.showModal(); small.style.visibility = 'hidden'; fly(false);
}
function close() {
  if (closing || !box.open) return;
  closing = true; box.classList.add('closing');
  fly(true).finished.catch(() => {}).then(() => { closing = false; box.close(); });
}
export function buildLarge() {
  cross.innerHTML = icon('cross'); document.body.append(box);
  document.addEventListener('click', (e) => { const button = e.target.closest?.('.zoom'); if (button) open(button); });
  box.addEventListener('click', (e) => { if (e.target.tagName !== 'VIDEO') close(); });
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  box.addEventListener('close', () => { box.classList.remove('closing'); small.style.visibility = ''; if (small.tagName === 'VIDEO') small.play().catch(() => {}); big.remove(); });
  // The page behind it stays where it is. Two fingers can still zoom in.
  box.addEventListener('wheel', (e) => { if (!e.ctrlKey) e.preventDefault(); }, { passive: false }); box.addEventListener('touchmove', (e) => { if (e.touches.length < 2 && (visualViewport?.scale ?? 1) < 1.02) e.preventDefault(); }, { passive: false });
}
