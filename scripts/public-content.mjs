import { writeFile } from 'node:fs/promises';

const escapeHtml = (value) => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const escapeMarkdown = (value) => value.replace(/[\\[]*_<>]/g, '\\$&');
const markdown = (destination) => ({ source: destination, headers: [
  { key: 'Content-Type', value: 'text/markdown; charset=utf-8' },
] });

export async function writePublicContent(html, brand) {
  const site = `https://${brand.domain}`;
  const alternate = '<link rel="alternate" type="text/markdown" href="/home.md">';
  const heading = brand.title.join(' ');
  const links = brand.resources.map(([, label, , url]) => [label, url]);
  links.unshift(["Official missing-child alerts", "/alerts"]);
  const linkList = (items) => items.map(([label, url]) =>
    `<li><a href="${escapeHtml(url)}">${escapeHtml(label)}</a></li>`).join('');

  const homepage = `<main id="main" class="wrap">
    <p>${escapeHtml(brand.name)}</p>
    <h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(brand.description)}</p>
    <section id="about"><h2>${escapeHtml(brand.heading)}</h2><p>${escapeHtml(brand.about)}</p></section>
    <h2>Public resources</h2><ul>${linkList(links)}</ul>
    <section id="roadmap"><h2>Project updates</h2><ul>${brand.roadmap.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>
    ${brand.notice ? `<p>${escapeHtml(brand.notice)}</p>` : ''}
  </main>`;
  const writePage = (path, content, metadata = '') =>
    writeFile(`dist/${path}`, html.replace('</head>', () => metadata + '</head>')
      .replace('<div id="root"></div>', () => `<div id="root">${content}</div>`));

  await writeFile('dist/app-shell.html', html);
  await writePage('index.html', homepage, alternate);
  await writeFile('dist/home.md', [
    `# ${escapeMarkdown(brand.name)}`, '', escapeMarkdown(heading), '',
    escapeMarkdown(brand.description), '', escapeMarkdown(brand.about), '',
    ...(brand.notice ? [escapeMarkdown(brand.notice), ''] : []),
    '## Public resources', '',
    ...links.map(([label, url]) => `- [${escapeMarkdown(label)}](${new URL(url, site).href})`), '',
  ].join('\n'));

}

export const publicHeaders = [
  { source: '/', headers: [{ key: 'Link', value: '</home.md>; rel="alternate"; type="text/markdown"' }] },
  markdown('/home.md'),
];
