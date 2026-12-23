import { mkdir, writeFile } from 'node:fs/promises';

const escapeHtml = (value) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const escapeMarkdown = (value) => value.replace(/[\\[]*_<>]/g, '\\$&');
const markdown = (destination) => ({ source: destination, headers: [
  { key: 'Content-Type', value: 'text/markdown; charset=utf-8' },
] });

// Fills the built page template in for every page of the site.
export async function writePublicContent(template, brand, pages, headFor, render) {
  await mkdir('dist/pages', {recursive: true});
  const files = new Map(pages.map(page => [page.file, page]));
  for (const page of files.values()) {
    const extra = page.path === '/' ? '<link rel="alternate" type="text/markdown" href="/home.md">' : '';
    const content = page.render
      ? `<div id="root" data-page="${escapeHtml(page.path)}">${render(page.render)}</div>`
      : '<div id="root"><main class="wrap centered-page"><p role="status">Loading…</p></main></div>';
    await writeFile(`dist/${page.file}`, template
      .replace('PAGE_TITLE', () => escapeHtml(page.title))
      .replace('PAGE_DESCRIPTION', () => escapeHtml(page.description))
      .replace('</head>', () => `${extra}${headFor(page)}</head>`)
      .replace('<div id="root"></div>', () => content));
  }

  // Shown for old or mistyped links. It works without any scripts.
  const stylesheet = template.match(/<link rel="stylesheet"[^>]+>/)[0];
  await writeFile('dist/404.html', `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex"><title>Page not found — ${escapeHtml(brand.name)}</title><link rel="icon" href="/icons/icon.svg" type="image/svg+xml">${stylesheet}</head>
<body><main class="wrap centered-page"><h1>We can't find that page</h1>
<p>The link may be old or mistyped. If you're looking for a missing-child alert, it may have ended.</p>
<p class="button-row"><a class="button" href="/alerts">See active alerts</a><a class="button outline" href="/help">Get help</a><a class="button outline" href="/">Go to the homepage</a></p>
<p>If a child is missing or in danger, <a href="tel:911">call 911</a>.</p></main></body></html>
`);

  const site = `https://${brand.domain}`;
  const links = [['Official missing-child alerts', '/alerts'], ['What to do if a child is missing', '/help'], ...brand.official.map(([label, , url]) => [label, url])];
  await writeFile('dist/home.md', [
    `# ${escapeMarkdown(brand.name)}`, '', escapeMarkdown(brand.title.join(' ')), '',
    escapeMarkdown(brand.description), '', escapeMarkdown(brand.about), '',
    escapeMarkdown(brand.notice), '',
    '## Public resources', '',
    ...links.map(([label, url]) => `- [${escapeMarkdown(label)}](${new URL(url, site).href})`), '',
  ].join('\n'));
}

export const publicHeaders = [
  { source: '/', headers: [{ key: 'Link', value: '</home.md>; rel="alternate"; type="text/markdown"' }] },
  markdown('/home.md'),
];
