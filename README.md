# vincentschomaker

Vincent Schomaker's portfolio: https://vscho8.github.io/vincentschomaker/

A static site without a build step. GitHub Pages serves it from the root of `main`.

- `index.html` holds the title and the page data, `site/content.js` all other text. Photos and the video are in `site/media/`.
- `site/page.js` and `site/style.css` make the pages, `site/route.js` opens and closes the projects.
- `site/world.js` runs the engine. Every project has its own scene in `site/scenes/`.
- Visitors who have motion switched off, or whose computer has no 3D, see the same pages with still pictures.

To look at it on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

three.js and the typefaces Anybody and Instrument Sans are included, each with its licence.
