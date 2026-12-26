// Builds the page from content.js. The projects come in the order the engine fires them.
import { site, about, contact, projectsTitle, byId, cylinders, firing } from './content.js';
import { make, picture, block, metaList } from './kit.js';

// k is the place in the firing order, n the cylinder.
export const order = firing.map((n, k) => ({ n, k, project: byId[cylinders[n - 1]] }));

function letters(el, text) {
  el.setAttribute('aria-label', text);
  for (const word of text.split(' ')) {
    const w = make('span', { className: 'word' }, ...[...word].map((c) => make('i', { textContent: c })));
    w.dataset.word = word;
    w.ariaHidden = 'true';
    el.append(w, ' ');
  }
  return el;
}

const hero = () => make('section', { id: 'top', className: 'hero' },
  letters(make('h1', { className: 'name' }), site.name),
  make('p', { className: 'tagline', textContent: site.tagline }));

const person = () => make('section', { className: 'about' },
  make('div', { id: 'about', className: 'plate prose' }, make('h2', { textContent: about.title }), ...about.paragraphs.map((t) => make('p', { textContent: t }))));

// The engine from above with its six cylinders open. The names are links, nobody has to use them.
const overview = () => make('section', { className: 'overview' },
  make('span', { id: 'projects', className: 'mark' }), // where the six names are in place
  make('div', { className: 'pin' },
    make('h2', { textContent: projectsTitle }),
    make('nav', { ariaLabel: 'Projects' }, ...[1, 2, 3, 4, 5, 6].map((n) => {
      const a = make('a', { className: 'cyl', href: `#${cylinders[n - 1]}` }, make('b', { textContent: n }), make('span', { textContent: byId[cylinders[n - 1]].title }));
      a.dataset.n = n;
      return a;
    }))));

// One project: the cylinder that fires, the text beside its scene, and the way back out.
function project({ n, project: p }) {
  const bore = make('div', { className: 'bore', ariaHidden: 'true' }, make('div', { className: 'pin' }, letters(make('p', { className: 'charge' }), p.title.toUpperCase())));
  const panels = [make('header', { className: 'panel' }, make('p', { className: 'tag', textContent: p.tag }), make('h2', { textContent: p.title }), make('p', { className: 'line', textContent: p.line }), picture(p.cover, { className: 'cover' }), metaList(p))];
  let now;
  for (const item of p.body) {
    if (!now || item.type === 'h') panels.push((now = make('div', { className: 'panel' })));
    now.append(block(item));
  }
  const text = make('article', { id: p.id, className: 'project' }, ...panels);
  for (const el of text.querySelectorAll('img')) el.loading = 'lazy';
  text.dataset.n = n;
  return [bore, text, make('div', { className: 'exit', ariaHidden: 'true' })];
}

function reach() {
  const { photo, linkedin } = contact, row = (k, a) => make('div', {}, make('dt', { textContent: k }), make('dd', {}, a));
  return make('section', { className: 'contact' }, make('div', { id: 'contact', className: 'plate' },
    make('p', { className: 'label', textContent: contact.label }), make('h2', { textContent: contact.title }),
    make('div', { className: 'card' }, picture(photo, { className: 'portrait', loading: 'lazy' }),
      make('p', { className: 'role', textContent: contact.role }), make('p', { className: 'intro', textContent: contact.intro }),
      make('dl', { className: 'links' },
        row(contact.emailLabel, make('a', { href: `mailto:${contact.email}`, textContent: contact.email })),
        row(contact.linkedinLabel, make('a', { href: linkedin.href, target: '_blank', rel: 'noopener', textContent: linkedin.label })))),
    make('footer', { textContent: site.footer })));
}

export function buildPage() {
  const ids = ['about', 'projects', 'contact'];
  document.body.prepend(
    make('nav', { className: 'menu', ariaLabel: 'Sections' }, ...site.nav.map((t, i) => make('a', { href: `#${ids[i]}`, textContent: t }))),
    make('nav', { className: 'map', ariaLabel: 'Cylinders' }, ...[3, 6, 2, 5, 1, 4].map((n) => { const a = make('a', { href: `#${cylinders[n - 1]}`, textContent: n, title: byId[cylinders[n - 1]].title }); a.dataset.n = n; return a; })),
    make('div', { className: 'below' }, // what the scene shows, and what can be tried there
      make('p', { className: 'hint' }), make('button', { className: 'act', type: 'button' }), make('p', { className: 'caption', ariaHidden: 'true' }),
      make('div', { className: 'drive' }, make('button', { type: 'button', textContent: 'Hold to rev' }), make('button', { type: 'button', textContent: 'Sound: off', ariaPressed: 'false' }))),
    make('main', {}, hero(), person(), overview(), ...order.flatMap(project), reach()));
}
