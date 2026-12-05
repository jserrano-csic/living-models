#!/usr/bin/env node
// Build one self-contained HTML page per card, plus a gallery page.
// Each page works offline, inside an iframe, and inside a learning platform.
// Usage: node tools/build.mjs [cards/*.yaml]
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, cpSync } from 'node:fs';
import { basename } from 'node:path';
import { build } from 'esbuild';
import { checkFile, loadCard } from './validate.mjs';

const root = new URL('..', import.meta.url).pathname;
const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(`${root}cards`).filter((f) => f.endsWith('.yaml')).map((f) => `${root}cards/${f}`);

const bundle = await build({
  entryPoints: [`${root}src/app.js`],
  bundle: true, format: 'iife', globalName: 'LivingModels', minify: true, write: false, target: 'es2020',
});
const js = bundle.outputFiles[0].text;
const css = readFileSync(`${root}src/viewer.css`, 'utf8');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Keep "</script>" sequences in JSON from closing the script element.
const safeJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

mkdirSync(`${root}dist`, { recursive: true });

// Link previews: absolute addresses need the site's home page, set in package.json.
const site = (JSON.parse(readFileSync(`${root}package.json`, 'utf8')).homepage ?? '').replace(/\/?$/, '/');
if (existsSync(`${root}assets/og`)) cpSync(`${root}assets/og`, `${root}dist/assets/og`, { recursive: true });
// Files in static/ go to the site's root unchanged, for example a search-engine verification file.
if (existsSync(`${root}static`)) cpSync(`${root}static`, `${root}dist`, { recursive: true, filter: (src) => !basename(src).startsWith('.') });
const previewOf = (id) => (existsSync(`${root}assets/og/${id}.jpg`) ? `assets/og/${id}.jpg` : 'assets/og/living-models.png');
const metaTags = ({ title, description, path, image }) => site ? `
<link rel="canonical" href="${site}${path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Living Models">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${site}${path}">
<meta property="og:image" content="${site}${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${site}${image}">` : '';
const built = [];
let failed = false;
for (const f of files) {
  const problems = checkFile(f);
  if (problems.length) {
    failed = true;
    console.error(`✗ ${basename(f)} skipped:\n  ${problems.join('\n  ')}`);
    continue;
  }
  const card = loadCard(f);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(card.title)} · Living Models</title>
<meta name="description" content="${esc(card.summary)}">${metaTags({ title: `${card.title} · Living Models`, description: card.summary, path: `${card.id}.html`, image: previewOf(card.id) })}
<style>${css}</style>
</head>
<body>
<main id="app"></main>
<noscript>This interactive page needs JavaScript.</noscript>
<script>${js}</script>
<script>LivingModels.mount(document.getElementById('app'), ${safeJson(card)});</script>
</body>
</html>
`;
  writeFileSync(`${root}dist/${card.id}.html`, html);
  built.push(card);
  console.log(`✓ dist/${card.id}.html (${(html.length / 1024).toFixed(0)} kB)`);
}

const galleryDescription = `Free, open, interactive science cards. Each shows a concept at four linked levels: mechanism, emergence, model, and data. ${built.length} cards, from plasmonics and quantum sensing to epidemiology.`;
const gallery = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Living Models · gallery</title>
<meta name="description" content="${esc(galleryDescription)}">${metaTags({ title: 'Living Models: see the cause behind the curve', description: galleryDescription, path: '', image: 'assets/og/living-models.png' })}
<style>${css}
.gal { max-width: 960px; margin: 0 auto; padding: 28px 20px; }
.gal h1 { font-size: 1.8rem; margin: 0 0 6px; }
.gal > p { color: var(--muted); max-width: 70ch; line-height: 1.5; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; margin-top: 18px; }
.card { display: block; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px; color: inherit; text-decoration: none; }
.card:hover { border-color: var(--accent); }
.card h2 { font-size: 1.05rem; margin: 8px 0 6px; }
.card p { font-size: 0.85rem; color: var(--muted); line-height: 1.45; margin: 0; }
.gal > p.lm-foot { max-width: none; margin-top: 24px; }
</style>
</head>
<body>
<div class="gal">
<h1>Living Models</h1>
<p>Each card shows one concept at four linked levels: the mechanism, the pattern that emerges, the model equation, and data. Predict, move a slider, and compare.</p>
<div class="cards">
${built.map((c) => `<a class="card" href="${c.id}.html"><div class="lm-tags">${c.discipline.map((d) => `<span class="lm-tag">${esc(d)}</span>`).join('')}</div><h2>${esc(c.title)}</h2><p>${esc(c.summary)}</p></a>`).join('\n')}
</div>
<p class="lm-foot">Code AGPL-3.0-or-later · cards CC BY-SA 4.0 · <a href="https://github.com/jserrano-csic/living-models">source</a> · cite: <a href="https://doi.org/10.5281/zenodo.24870829">doi:10.5281/zenodo.24870829</a></p>
</div>
</body>
</html>
`;
writeFileSync(`${root}dist/index.html`, gallery);
console.log('✓ dist/index.html');

// Search engines: a sitemap of every page, and a robots file that points to it.
if (site) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = ['', ...built.map((c) => `${c.id}.html`)];
  writeFileSync(`${root}dist/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${site}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
  writeFileSync(`${root}dist/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${site}sitemap.xml\n`);
  console.log('✓ dist/sitemap.xml and dist/robots.txt');
}
process.exit(failed ? 1 : 0);
