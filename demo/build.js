'use strict';
// Builds the online demo into site/: the real renderer with fictional games and no access to the PC.
const fs = require('node:fs');
const path = require('node:path');
const { GAMES, svg, slug } = require('./covers');

const root = path.join(__dirname, '..');
const site = path.join(root, 'site');
const renderer = path.join(root, 'src', 'renderer');
const put = (name, data) => { const file = path.join(site, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
const edit = (text, from, to) => { if (!text.includes(from)) throw new Error(`demo: "${from}" not found in index.html`); return text.replace(from, to); };

fs.rmSync(site, { recursive: true, force: true });
let html = fs.readFileSync(path.join(renderer, 'index.html'), 'utf8');
html = edit(html, '../../assets/', 'assets/');
html = edit(html, '<script src="app.js" defer></script>', '<link rel="icon" href="assets/app-icon.svg">\n<meta name="description" content="All your games in Steam: demo with fictional games">\n<meta property="og:title" content="OpenShelf">\n<meta property="og:image" content="https://luis-0508.github.io/openshelf/assets/social-preview.png">\n<link rel="stylesheet" href="demo.css">\n<script src="games.js"></script>\n<script src="shelf-demo.js"></script>\n<script src="app.js" defer></script>');
put('index.html', html);
for (const f of ['app.js', 'styles.css']) put(f, fs.readFileSync(path.join(renderer, f)));
put('shelf-demo.js', fs.readFileSync(path.join(__dirname, 'shelf-demo.js')));
put('demo.css', '.demo-note { position: fixed; right: 16px; bottom: 16px; z-index: 3; padding: 8px 14px; border-radius: 6px; background: var(--strong); color: var(--on-strong); font-size: 12px; line-height: 18px; }\n.demo-note a { color: inherit; }\n@media (max-width: 760px) { .demo-note { left: 8px; right: 8px; bottom: 64px; } }\n');
put('games.js', `window.DEMO_GAMES = ${JSON.stringify(GAMES.map((g) => ({ title: g.title, launcher: g.launcher, slug: slug(g.title) })))};\n`);
for (const g of GAMES) for (const slot of ['portrait', 'banner', 'hero']) put(`covers/${slug(g.title)}-${slot}.svg`, svg(g, slot));
for (const f of ['openluis-logo.png', 'app-icon.svg']) put(`assets/${f}`, fs.readFileSync(path.join(root, 'assets', f)));
const social = path.join(root, 'docs', 'images', 'social-preview.png');
if (fs.existsSync(social)) put('assets/social-preview.png', fs.readFileSync(social));
console.log('Demo written to site/index.html');
