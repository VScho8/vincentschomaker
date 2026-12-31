// Builds the page from content.js: the title, about, projects and contact screens, and one article
// for each project, which stays hidden until it is picked.
import { site, about, contact, projectsTitle, byId, cylinders, firing } from './content.js';
import { make, picture, zoom, block, metaList, icon } from './kit.js';

// Firing order: k is the place in it, n the cylinder.
export const order = firing.map((n, k) => ({ n, k, project: byId[cylinders[n - 1]] }));

const html = (text) => { const t = document.createElement('template'); t.innerHTML = text; return t.content.firstElementChild; };
const button = (href, text, sign, className = 'button') => { const a = make('a', { href, className }, text); a[sign === 'left' ? 'prepend' : 'append'](html(icon(sign))); return a; };
const still = (p, props) => picture({ src: `scene-${p.id}.webp`, w: 960, h: 720, alt: '', small: 480 }, props);

// The six cylinders in their two banks, as the sign of the site. Each lights up when it fires.
const mark = () => html(`<svg class="mark" viewBox="0 0 26 24" aria-hidden="true">${[3, 2, 1, 6, 5, 4].map((n, i) => `<rect data-n="${n}" x="${i < 3 ? 1 : 14}" y="${1 + (i % 3) * 8}" width="11" height="6" rx="1.6"/>`).join('')}</svg>`);

const header = () => make('header', { className: 'bar' },
  make('a', { className: 'brand', href: '#top', ariaLabel: `${site.name}, back to the title` }, mark(), make('span', { textContent: site.name })),
  make('div', { className: 'dock' },
    make('a', { className: 'back', href: '#projects' }, html(icon('left')), make('span', { textContent: 'All projects' })),
    make('nav', { className: 'menu', ariaLabel: 'Sections' }, ...site.nav.map((t) => make('a', { href: `#${t.toLowerCase()}`, textContent: t }))),
    make('button', { className: 'sound', type: 'button', ariaPressed: 'false', ariaLabel: 'Engine sound', title: 'Engine sound' }, html(icon('mute')), html(icon('loud')))));

// A rev counter that is also the throttle: the engine revs for as long as it is held.
const RAD = Math.PI / 180, spoke = (deg, r) => `${(50 + r * Math.sin(deg * RAD)).toFixed(1)} ${(50 - r * Math.cos(deg * RAD)).toFixed(1)}`;
const throttle = () => make('button', { className: 'rev', type: 'button' }, html(`<svg class="dial" viewBox="0 0 100 100" aria-hidden="true"><circle class="face" cx="50" cy="50" r="49"/>
  <path class="red" d="M${spoke(97.5, 42)}A42 42 0 0 1 ${spoke(120, 42)}"/><path class="ticks" d="${Array.from({ length: 17 }, (_, i) => `M${spoke(-120 + i * 15, 44)}L${spoke(-120 + i * 15, i % 2 ? 40 : 36)}`).join('')}"/>
  ${Array.from({ length: 9 }, (_, i) => { const [x, y] = spoke(-120 + i * 30, 27.5).split(' '); return `<text x="${x}" y="${+y + 3.6}">${i}</text>`; }).join('')}<text class="unit" x="50" y="74">1000 rpm</text>
  <path class="needle" d="M48.2 58 49.4 12h1.2L51.8 58z"/><circle class="hub" cx="50" cy="50" r="6"/></svg>`), make('span', { textContent: 'Hold to rev' }));

// Six small cylinders that fire in turn until the engine itself is ready.
const wait = () => make('div', { className: 'wait', ariaHidden: 'true' }, ...[3, 6, 2, 5, 1, 4].map((n) => { const i = make('i'); i.style.setProperty('--turn', order.find((o) => o.n === n).k); return i; }), make('span', { textContent: 'Starting the engine' }));

const person = () => make('section', { className: 'about' }, make('div', { id: 'about', className: 'sheet' },
  make('h2', { textContent: about.title }), ...about.paragraphs.map((t) => make('p', { textContent: t })),
  button('#projects', 'See my projects', 'down')));

// The engine seen from above with its six cylinders open, and a card wired to every one of them.
const overview = () => make('section', { id: 'projects', className: 'overview' }, make('div', { className: 'pin' },
  make('div', { className: 'head' }, make('h2', { textContent: projectsTitle }), make('p', { textContent: 'Pick a cylinder to open its project.' })),
  html(`<svg class="leads" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map((n) => `<g data-n="${n}"><path/><path/><path/></g>`).join('')}</svg>`),
  make('div', { className: 'bores', ariaHidden: 'true' }, ...[1, 2, 3, 4, 5, 6].map((n) => { const a = make('a', { href: `#${cylinders[n - 1]}`, tabIndex: -1, textContent: n }); a.dataset.n = n; return a; })),
  make('ul', { className: 'cards' }, ...[1, 2, 3, 4, 5, 6].map((n) => {
    const p = byId[cylinders[n - 1]], a = make('a', { className: 'card', href: `#${p.id}` }, still(p), make('span', { className: 'what' }, make('small', { textContent: p.tag }), make('b', { textContent: p.title })), make('i', { textContent: n, ariaHidden: 'true' }));
    a.dataset.n = n;
    return make('li', {}, a);
  })),
  button('#contact', contact.title.replace('.', ''), 'down', 'button light past')));

function reach() {
  const { photo, linkedin } = contact, row = (sign, label, a) => { a.prepend(html(icon(sign)), make('span', {}, make('small', { textContent: label }), make('b', { textContent: a.title }))); a.title = ''; a.className = 'way'; return a; };
  return make('section', { className: 'contact' }, make('div', { id: 'contact', className: 'sheet' },
    make('div', { className: 'hello' }, make('p', { className: 'label', textContent: contact.label }), make('h2', { textContent: contact.title })),
    make('div', { className: 'who' }, picture(photo, { className: 'portrait' }), make('div', {}, make('p', { className: 'role', textContent: contact.role }), make('p', { textContent: contact.intro }))),
    make('div', { className: 'ways' },
      row('mail', contact.emailLabel, make('a', { href: `mailto:${contact.email}`, title: contact.email }, html(icon('right')))),
      row('link', contact.linkedinLabel, make('a', { href: linkedin.href, target: '_blank', rel: 'noopener', title: linkedin.label }, html(icon('out'))))),
    make('footer', { textContent: site.footer })));
}

// One project: its text and pictures on a sheet beside the scene. Every heading begins a new part, and
// story.js lets the scene show one chapter of its animation for each of them.
function project({ k, n, project: p }) {
  const next = order[(k + 1) % 6].project, on = button(`#${next.id}`, 'Next project', 'right');
  on.ariaLabel = `Next project: ${next.title}`;
  const parts = [[make('header', {}, make('p', { className: 'label', textContent: p.tag }), make('h2', { textContent: p.title, tabIndex: -1 }), make('p', { className: 'line', textContent: p.line })), zoom(picture(p.cover, { className: 'cover' }), p.cover), metaList(p)]];
  for (const item of p.body) { if (item.type === 'h') parts.push([]); parts.at(-1).push(block(item)); }
  const article = make('article', { id: p.id, className: 'project', hidden: true }, still(p, { className: 'still' }),
    ...parts.map((list) => make('section', { className: 'part' }, ...list)),
    make('footer', { className: 'go' }, button('#projects', 'Back to projects', 'left', 'button light'), on));
  article.dataset.n = n;
  return article;
}

// The title of the project that is about to be fired, as the charge in its cylinder. type.js draws it.
const charge = () => html('<svg class="charge" aria-hidden="true"><linearGradient id="burn" gradientUnits="userSpaceOnUse" y1="0" y2="0"><stop stop-color="#ff5a14" stop-opacity="0"/><stop offset=".3" stop-color="#ffc060"/><stop offset=".6" stop-color="#8a2306"/><stop offset="1" stop-color="#10171b"/></linearGradient><path fill="url(#burn)"/></svg>');

export function buildPage() {
  const $ = (s) => document.querySelector(s);
  $('.name .word').textContent = site.first; $('.name .word:last-child').textContent = site.last; $('.tagline').textContent = site.tagline;
  $('.base').append(make('div', { className: 'go' }, button('#projects', 'See my projects', 'down'), throttle()));
  $('.hero').append(wait());
  $('.home').append(person(), overview(), reach());
  $('main').append(...order.map(project));
  document.body.prepend(header());
  document.body.append(wait(), charge(),
    make('div', { className: 'below' }, // what the scene shows and how far it is, and what can be tried there
      make('div', { className: 'caption' }, make('span', { ariaHidden: 'true' }), html('<div class="track" role="slider" tabindex="0" aria-label="Timeline of the animation" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="rail"></div><div class="knob"></div></div>')),
      make('p', { className: 'hint' }, make('span')), make('button', { className: 'act', type: 'button' })),
    make('div', { className: 'pedal' }, throttle()));
}
