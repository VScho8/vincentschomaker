// Builds the page from the shared content: every word and picture comes from content.js.
import { site, about, contact, projectsTitle, byId } from './shared/content.js';
import { make, picture, caseBody, metaList } from './shared/kit.js';

export const STROKES = ['Intake', 'Compression', 'Power', 'Exhaust'];
// One project for each stroke, in the order the crank reaches them.
export const order = ['formula-sae', 'injection-moulding', 'scrubbing-tool', 'ingenics'].map((id) => byId[id]);

// Splits text into words and letters that can be moved one by one. The text itself stays
// readable to a screen reader through the label.
export function letters(el, text) {
  el.setAttribute('aria-label', text);
  text.split(' ').forEach((word, i) => {
    if (i) el.append(' ');
    const w = make('span', { className: 'word' }, ...[...word].map((c) => make('i', { textContent: c })));
    w.dataset.word = word;
    w.ariaHidden = 'true';
    el.append(w);
  });
  return el;
}

const button = (className, props, ...kids) => make('button', { type: 'button', className, ...props }, ...kids);

function hero() {
  return make('section', { id: 'top', className: 'hero' },
    make('div', { className: 'falloff', ariaHidden: 'true' }),
    letters(make('h1', { className: 'name' }), site.name),
    make('p', { className: 'tagline', textContent: site.tagline }));
}

function person() {
  return make('section', { id: 'about', className: 'about' },
    make('div', { className: 'plate prose' },
      make('h2', { textContent: about.title }),
      ...about.paragraphs.map((t) => make('p', { textContent: t }))));
}

function stroke(project, i) {
  const el = make('article', { className: 'stroke' },
    letters(make('h3', { className: 'charge' }), project.title),
    make('div', { className: 'caption' },
      make('p', { className: 'tag', textContent: project.tag }),
      make('p', { className: 'line', textContent: project.line }),
      button('open', { ariaLabel: `Open ${project.title}` }, make('span', { textContent: 'Open' }))),
    button('cover', { ariaLabel: `Open ${project.title}`, tabIndex: -1 }, picture(project.cover)));
  el.dataset.id = project.id;
  el.dataset.stroke = i;
  return el;
}

function wheel() {
  const el = make('nav', { className: 'wheel', ariaLabel: 'Projects by stroke' },
    ...STROKES.map((name, i) => {
      const b = button('quarter', { ariaLabel: `${name}: ${order[i].title}` }, make('span', { textContent: name }));
      b.dataset.stroke = i;
      return b;
    }));
  const ticks = Array.from({ length: 72 }, (_, i) => `<path d="M0 -100V-${i % 18 ? (i % 2 ? 95 : 92) : 86}" transform="rotate(${i * 5})"/>`).join('');
  el.insertAdjacentHTML('beforeend', `<svg viewBox="-104 -104 208 208" aria-hidden="true">${ticks}</svg><b class="needle" aria-hidden="true"></b><output class="hub" aria-hidden="true">0°</output>`);
  return el;
}

function work() {
  return make('section', { id: 'projects', className: 'work' },
    make('div', { className: 'lead' }, make('h2', { textContent: projectsTitle })),
    make('div', { className: 'cycle' },
      make('div', { className: 'stage' }, make('div', { className: 'falloff', ariaHidden: 'true' }), ...order.map(stroke), wheel())));
}

function reach() {
  const { photo, linkedin } = contact;
  return make('section', { id: 'contact', className: 'contact' },
    button('rev', { ariaLabel: 'Hold to rev the engine, with sound' }, make('span', { textContent: 'Hold to rev' })),
    make('div', { className: 'plate' },
      make('p', { className: 'label', textContent: contact.label }),
      make('h2', { textContent: contact.title }),
      make('div', { className: 'card' },
        picture(photo, { className: 'portrait', loading: 'lazy' }),
        make('p', { className: 'role', textContent: contact.role }),
        make('p', { className: 'intro', textContent: contact.intro }),
        make('dl', { className: 'links' },
          make('div', {}, make('dt', { textContent: contact.emailLabel }), make('dd', {}, make('a', { href: `mailto:${contact.email}`, textContent: contact.email }))),
          make('div', {}, make('dt', { textContent: contact.linkedinLabel }), make('dd', {}, make('a', { href: linkedin.href, target: '_blank', rel: 'noopener', textContent: linkedin.label }))))),
      make('footer', { textContent: site.footer })));
}

function caseStudy(project) {
  const title = make('h2', { id: `title-${project.id}`, textContent: project.title });
  const el = make('dialog', { id: project.id, className: 'case' },
    make('div', { className: 'sheet' },
      make('header', {},
        make('p', { className: 'tag', textContent: project.tag }), title,
        make('p', { className: 'line', textContent: project.line })),
      make('figure', { className: 'lead-shot' }, picture(project.cover)),
      metaList(project),
      make('div', { className: 'body' }, caseBody(project))),
    button('close', {}, make('span', { textContent: 'Close' })));
  el.setAttribute('aria-labelledby', title.id);
  for (const img of el.querySelectorAll('img')) img.loading = 'lazy';
  for (const v of el.querySelectorAll('video')) v.autoplay = false; // started when the page opens
  return el;
}

export function buildPage() {
  const ids = ['about', 'projects', 'contact'];
  const nav = make('nav', { className: 'menu', ariaLabel: 'Sections' }, ...site.nav.map((t, i) => make('a', { href: `#${ids[i]}`, textContent: t })));
  document.body.prepend(nav, make('main', {}, hero(), person(), work(), reach()));
  document.body.append(...order.map(caseStudy));
}
