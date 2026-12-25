// Builds the page from the shared content. Every word comes from content.js.
import { site, about, contact, projects, projectsTitle } from './shared/content.js';
import { make, picture, caseBody, metaList, mediaUrl } from './shared/kit.js';

export const DRAWINGS = { 'scrubbing-tool': 'bores', 'formula-sae': 'wing', ingenics: 'floor', 'injection-moulding': 'mould' };

// How each milled heading breaks into lines on wide and narrow screens.
const BREAKS = {
  'Vincent Schomaker': [['Vincent', 'Schomaker'], ['Vincent', 'Schomaker']],
  'Selected Projects.': [['Selected Projects.'], ['Selected', 'Projects.']],
  'Adjustable Cylinder Scrubbing Tool': [['Adjustable Cylinder', 'Scrubbing Tool'], ['Adjustable', 'Cylinder', 'Scrubbing Tool']],
  'Formula SAE': [['Formula SAE'], ['Formula SAE']],
  'Ingenics Consulting': [['Ingenics', 'Consulting'], ['Ingenics', 'Consulting']],
  'Injection Moulding': [['Injection', 'Moulding'], ['Injection', 'Moulding']],
  "Let's connect.": [["Let's", 'connect.'], ["Let's", 'connect.']],
};

// A heading that the cutter will mill. The text stays real text; `data-max` caps its size.
function milled(tag, text, max, props = {}) {
  const el = make(tag, { ...props, className: `milled ${props.className ?? ''}` });
  el.dataset.text = text;
  el.dataset.max = max;
  return el;
}

export function breakLines(el, narrow) {
  const text = el.dataset.text, lines = (BREAKS[text] ?? [[text], [text]])[narrow ? 1 : 0];
  el.replaceChildren(...lines.flatMap((t, i) => (i ? [' ', make('span', { textContent: t })] : [make('span', { textContent: t })])));
  return lines;
}

function project(p, i) {
  const open = make('button', { className: 'open', type: 'button', textContent: 'Open project' });
  open.setAttribute('aria-label', `Open project: ${p.title}`);
  open.dataset.open = p.id;
  const photo = make('figure', { className: 'seat photo' }, picture(p.cover, { loading: i ? 'lazy' : 'eager' }));
  photo.dataset.open = p.id;
  const plan = make('div', { className: 'plan' });
  plan.dataset.drawing = DRAWINGS[p.id];
  plan.setAttribute('aria-hidden', 'true');
  const words = make('div', { className: 'words' }, make('p', { className: 'tag', textContent: p.tag }), milled('h3', p.title, [92, 150, 104, 116][i]), make('p', { className: 'line', textContent: p.line }), open);
  return make('article', { className: `project ${DRAWINGS[p.id]}`, id: p.id }, words, plan, photo);
}

export function buildPage() {
  const page = document.getElementById('page'), bar = document.getElementById('bar');
  const link = (t) => make('a', { href: `#${t.toLowerCase()}`, textContent: t });
  bar.append(
    make('nav', { ariaLabel: 'Sections' }, ...site.nav.map(link)),
    make('div', { className: 'shop' },
      make('button', { type: 'button', id: 'by-hand', textContent: 'Cut by hand', ariaPressed: 'false' }),
      make('button', { type: 'button', id: 're-dye', textContent: 'Re-dye', hidden: true })),
  );

  const portrait = make('figure', { className: 'portrait' }, picture(contact.photo, { loading: 'lazy' }));
  page.append(
    make('section', { className: 'hero', id: 'top' },
      milled('h1', site.name, 400),
      make('p', { className: 'tagline', textContent: site.tagline }),
      make('p', { className: 'hint', id: 'hint', textContent: 'Drag on the metal to cut it' })),
    make('section', { className: 'about', id: 'about' },
      make('div', { className: 'etched' }, make('h2', { textContent: about.title }), ...about.paragraphs.map((t) => make('p', { textContent: t })))),
    make('section', { className: 'projects', id: 'projects' }, milled('h2', projectsTitle, 168), ...projects.map(project)),
    make('section', { className: 'contact', id: 'contact' },
      make('div', { className: 'words' },
        make('p', { className: 'tag', textContent: contact.label }),
        milled('h2', contact.title, 170),
        make('p', { className: 'role', textContent: contact.role }),
        make('p', { className: 'intro', textContent: contact.intro }),
        make('dl', {},
          make('div', {}, make('dt', { textContent: contact.emailLabel }), make('dd', {}, make('a', { href: `mailto:${contact.email}`, textContent: contact.email }))),
          make('div', {}, make('dt', { textContent: contact.linkedinLabel }), make('dd', {}, make('a', { href: contact.linkedin.href, textContent: contact.linkedin.label, target: '_blank', rel: 'noopener' }))))),
      portrait),
    make('footer', { className: 'foot' }, make('p', { textContent: site.footer })),
  );

  const bed = document.getElementById('bed');
  projects.forEach((p, i) => {
    const next = projects[(i + 1) % projects.length];
    const onward = make('button', { type: 'button', className: 'open onward', textContent: `Next project: ${next.title}` });
    onward.dataset.next = next.id;
    const head = make('header', {}, make('p', { className: 'tag', textContent: p.tag }), make('h2', { textContent: p.title }), make('p', { className: 'line', textContent: p.line }));
    const cover = make('figure', { className: 'shot cover' }, picture(p.cover, { loading: 'lazy' }));
    const article = make('article', { className: 'case', id: `case-${p.id}`, hidden: true }, head, metaList(p), cover, make('div', { className: 'body' }, caseBody(p)), make('footer', {}, onward));
    article.querySelectorAll('.body img').forEach((im) => {
      im.loading = 'lazy';
      if (im.closest('.shot')) im.closest('.shot').style.maxWidth = `${Math.round(im.width * 1.3)}px`;   // small originals stay sharp
    });
    article.querySelectorAll('video').forEach((v) => v.removeAttribute('autoplay'));
    bed.append(article);
  });
  document.getElementById('sheet').prepend(make('button', { type: 'button', className: 'close', id: 'close', textContent: 'Close' }));
}
