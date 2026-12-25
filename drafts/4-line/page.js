// Every word, photo and control of the page, built from the shared content. Works on its own, without the 3D line.
import { site, about, contact, projects, projectsTitle, byId } from './shared/content.js';
import { make, picture, caseBody, metaList, reduced } from './shared/kit.js';

const link = (href, text, props = {}) => make('a', { href, textContent: text, ...props });

// Order along the line: the car is moulded first, so that station comes first.
const LINE = ['injection-moulding', 'scrubbing-tool', 'formula-sae', 'ingenics'];

document.querySelector('.bar').append(
  link('#top', site.name, { className: 'brand' }),
  make('nav', { ariaLabel: 'Main' }, ...site.nav.map((n) => link(`#${n.toLowerCase()}`, n))),
);

const stop = (id, cls, ...kids) => make('section', { id, className: `stop ${cls}` }, make('div', { className: 'panel' }, ...kids));

const hero = stop('top', 'hero',
  make('h1', {}, make('span', { textContent: site.first }), ' ', make('span', { textContent: site.last })),
  make('p', { className: 'tagline', textContent: site.tagline }),
  make('p', { className: 'cue' }, make('span', { textContent: 'Scroll to start the line' })),
);

const aboutStop = stop('about', 'about', make('h2', { textContent: about.title }), ...about.paragraphs.map((t) => make('p', { textContent: t })));
const title = stop('projects', 'title', make('h2', { textContent: projectsTitle }));

const station = (p) => {
  const open = make('button', { type: 'button', className: 'open', textContent: 'Open the case study' });
  open.setAttribute('aria-label', `Open the case study: ${p.title}`);
  open.dataset.open = p.id;
  const s = stop(p.id, 'project', make('p', { className: 'tag', textContent: p.tag }), make('h2', { textContent: p.title }), make('p', { className: 'line', textContent: p.line }), picture(p.cover, { className: 'cover', loading: 'lazy' }), metaList(p), open);
  return s;
};

const field = (label, a) => make('div', {}, make('dt', { textContent: label }), make('dd', {}, a));
const contactStop = stop('contact', 'contact',
  make('p', { className: 'tag', textContent: contact.label }),
  make('h2', { textContent: contact.title }),
  make('div', { className: 'who' }, picture(contact.photo, { className: 'portrait', loading: 'lazy' }), make('p', { className: 'role', textContent: contact.role })),
  make('p', { textContent: contact.intro }),
  make('dl', { className: 'reach' },
    field(contact.emailLabel, link(`mailto:${contact.email}`, contact.email)),
    field(contact.linkedinLabel, link(contact.linkedin.href, contact.linkedin.label, { target: '_blank', rel: 'noopener' }))),
  make('p', { className: 'drive', hidden: true }),
);
contactStop.append(make('footer', { textContent: site.footer }));

document.querySelector('main').append(hero, aboutStop, title, ...LINE.map((id) => station(byId[id])), contactStop);

// Case studies: one roller shutter each, with the text printed on it.
const shutters = Object.fromEntries(projects.map((p) => {
  const next = byId[LINE[(LINE.indexOf(p.id) + 1) % LINE.length]];
  const close = make('button', { type: 'button', className: 'close', textContent: 'Back to the line' });
  const on = make('button', { type: 'button', className: 'next' }, make('span', { textContent: 'Next station' }), make('strong', { textContent: next.title }));
  const h = make('h2', { textContent: p.title, id: `case-${p.id}`, tabIndex: -1 });
  const d = make('dialog', { className: 'shutter' },
    make('div', { className: 'sheet' },
      make('div', { className: 'top' }, make('span', { textContent: p.title }), close),
      make('div', { className: 'lead' }, make('p', { className: 'tag', textContent: p.tag }), h, make('p', { className: 'line', textContent: p.line })),
      picture(p.cover, { className: 'wide', loading: 'lazy' }),
      make('div', { className: 'read' }, metaList(p), make('div', { className: 'text' }, caseBody(p))),
      make('div', { className: 'end' }, on, make('button', { type: 'button', className: 'close', textContent: 'Back to the line' })),
    ),
    make('div', { className: 'edge' }));
  d.setAttribute('aria-labelledby', h.id);
  d.querySelectorAll('.close').forEach((c) => c.addEventListener('click', () => closeCase()));
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeCase(); });
  on.addEventListener('click', () => swapCase(next.id));
  d.querySelectorAll('img').forEach((i) => (i.loading = 'lazy'));
  document.body.append(d);
  return [p.id, d];
}));

// The 3D line listens here: { type: 'open' | 'shut' | 'closing' | 'closed', id }
export const caseEvents = new EventTarget();
const say = (type, id) => caseEvents.dispatchEvent(new CustomEvent('case', { detail: { type, id } }));
let current = null, back = null;

const settle = (el, done) => {
  const wait = reduced.matches ? 0 : 900; let over = false;
  const end = () => { if (!over) { over = true; done(); } };
  el.addEventListener('transitionend', (e) => e.target === el && end(), { once: true }); setTimeout(end, wait + 60);
};
export function openCase(id, from = document.activeElement) {
  const d = shutters[id]; if (!d || current) return;
  current = id; back = from; say('open', id);
  d.querySelectorAll('video').forEach((v) => (v.muted = true));
  d.showModal(); d.querySelector('.sheet').scrollTop = 0;
  d.getBoundingClientRect(); d.classList.add('down');
  d.querySelector('h2').focus({ preventScroll: true });
  document.documentElement.classList.add('reading');
  settle(d, () => current === id && (d.querySelectorAll('video').forEach((v) => v.play().catch(() => {})), say('shut', id)));
}
export function closeCase() {
  const id = current, d = shutters[id]; if (!d) return;
  current = null; say('closing', id); d.classList.remove('down');
  document.documentElement.classList.remove('reading');
  settle(d, () => { d.querySelectorAll('video').forEach((v) => v.pause()); d.close(); say('closed', id); back?.focus?.({ preventScroll: true }); });
}
function swapCase(id) {
  // Behind the closed shutter the page moves on to the next station, so it rolls up in the right place.
  const from = shutters[current]; from.querySelectorAll('video').forEach((v) => v.pause()); from.classList.add('swap'); from.classList.remove('down'); from.close(); from.classList.remove('swap');
  const btn = document.querySelector(`[data-open="${id}"]`); current = null; say('swap', id);
  const d = shutters[id]; d.classList.add('swap'); current = id; back = btn; d.showModal(); d.querySelector('.sheet').scrollTop = 0; d.classList.add('down'); d.getBoundingClientRect(); d.classList.remove('swap'); d.querySelector('h2').focus({ preventScroll: true });
  d.querySelectorAll('video').forEach((v) => v.play().catch(() => {}));
}
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-open]'); if (b) openCase(b.dataset.open, b); });

// Plan of the line.
export const STOPS = [
  ['top', 'Start'], ['about', 'About'], ['injection-moulding', byId['injection-moulding'].title], ['scrubbing-tool', byId['scrubbing-tool'].title], ['formula-sae', byId['formula-sae'].title], ['ingenics', byId.ingenics.title], ['contact', 'Contact'],
];
const icons = {
  top: 'M4 12h11M11 7l5 5-5 5', about: 'M3 14h16M5 14c1-4 3-5 6-5s5 2 6 5M6 18v-4M16 18v-4',
  'injection-moulding': 'M4 4h14M4 18h14M6 4v14M16 4v14M8.500 8h5v3h-5z', 'scrubbing-tool': 'M11 2v7M7 9h8v10H7zM7 12h8M7 15h8',
  'formula-sae': 'M2 7c5 0 6-3 10-3s4 3 8 3M2 12c5 0 6-3 10-3s4 3 8 3M4 17h14', ingenics: 'M4 4h5v5H4zM13 4h5v5h-5zM13 13h5v5h-5zM4 13h5v5H4zM9 6.500h4M15.500 9v4M13 15.500H9M6.500 13V9',
  contact: 'M6 19V3M6 4h11l-3 3.500 3 3.500H6',
};
const plan = make('nav', { className: 'plan', ariaLabel: 'Plan of the line' }, make('ol', {}, ...STOPS.map(([id, label]) => {
  const a = link(`#${id}`, ''); a.dataset.stop = id;
  a.innerHTML = `<svg viewBox="0 0 22 22" aria-hidden="true"><path d="${icons[id]}"/></svg>`;
  a.append(make('span', { textContent: label }));
  return make('li', {}, a);
})), make('i', { className: 'marker' }));
const recolour = make('button', { type: 'button', className: 'recolour' }, make('i', {}), make('span', { textContent: 'New colours' }));
document.querySelector('.tools').append(plan, recolour);

// Panels stick where they fit. A panel taller than the window scrolls until its end shows, then sticks.
export const narrow = matchMedia('(max-width: 899px)');
export function seat() {
  const h = innerHeight;
  for (const p of document.querySelectorAll('.stop:not(.hero) .panel')) {
    const own = p.offsetHeight, room = h - own;
    // on a phone the About text is long: it scrolls over the picture like an ordinary page
    p.style.top = narrow.matches ? (p.parentNode.id === 'about' ? '0' : `${Math.round(room)}px`) : `${Math.round(Math.min(Math.max(92, room * 0.40), room - 28))}px`;
  }
}
new ResizeObserver(seat).observe(document.querySelector('main'));
addEventListener('resize', seat); document.fonts.ready.then(seat); seat();
