import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { brands } from '../src/brands.js';

const brand = brands.findthebabies;
const hub = process.env.FIREBASE_EMULATOR_HUB;
assert.ok(hub, 'Run through npm run test:hosting');
const emulators = await fetch(`http://${hub}/emulators`).then(response => response.json());
const origin = `http://127.0.0.1:${emulators.hosting.port}`;
const request = (path, options) => fetch(origin + path, options);

test('homepage exposes public content without JavaScript and links its Markdown alternate', async () => {
  const response = await request('/');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html/i);
  assert.equal(response.headers.get('link'), '</home.md>; rel="alternate"; type="text/markdown"');
  const html = await response.text();
  const headline = html.match(/<h1>(.*?)<\/h1>/)[1];
  for (const line of brand.title) assert.ok(headline.includes(line), line);
  assert.ok(html.includes(brand.description));
  assert.ok(html.includes('<link rel="alternate" type="text/markdown" href="/home.md">'));

  const alternate = await request('/home.md');
  assert.equal(alternate.status, 200);
  assert.match(alternate.headers.get('content-type'), /^text\/markdown(?:;|$)/i);
  const md = await alternate.text();
  assert.ok(md.startsWith(`# ${brand.name}\n`));
  assert.ok(md.includes(brand.description));

  const htmlAgain = await request('/', { headers: { Accept: 'text/markdown' } });
  assert.match(htmlAgain.headers.get('content-type'), /^text\/html/i);
});

const pages = {
  '/alerts': 'pages/alerts.html', '/alerts/readiness-fixture': 'pages/alert.html', '/help': 'pages/help.html', '/privacy': 'pages/privacy.html',
  '/dashboard': 'app-shell.html', '/newsletter': 'app-shell.html', '/admin': 'app-shell.html',
};

test('unknown URLs return a readable 404 while every page loads its own file', async () => {
  for (const path of ['/.well-known/api-catalog', '/.well-known/unimplemented.json',
    '/assets/missing.js', '/assets/missing.css', '/unknown-page', '/zips/missing.json']) {
    const response = await request(path);
    assert.equal(response.status, 404, path);
    const html = await response.text();
    assert.doesNotMatch(html, /id="root"/, path);
    assert.match(html, /We can't find that page[\s\S]*href="\/alerts"/, path);
    if (path.startsWith('/assets/')) {
      assert.equal(response.headers.get('cache-control'), 'no-cache', path);
    }
  }
  for (const [path, file] of Object.entries(pages)) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), await readFile(`dist/${file}`, 'utf8'), path);
  }
});

test('public pages say what they are for before any script runs', async () => {
  const expected = {
    '/alerts': ['Active missing-child alerts', /call 911/], '/help': ['What to do if a child is missing', /1-800-843-5678/],
    '/alerts/readiness-fixture': ['Missing child alert', /call 911/], '/privacy': ['Privacy', /What we save/],
  };
  for (const [path, [title, content]] of Object.entries(expected)) {
    const html = await (await request(path)).text();
    assert.ok(html.includes(`<title>${title} — ${brand.name}</title>`), path);
    assert.match(html.split('<body>')[1], /<h1>[^<]+<\/h1>/, path);
    assert.match(html.split('<body>')[1], content, path);
  }
  for (const path of ['/', ...Object.keys(pages)]) {
    const html = await (await request(path)).text();
    assert.ok(!html.includes('PAGE_'), path);
    assert.ok(!html.includes('<script>'), path); // the security policy blocks inline scripts
  }
});

test('shared links have a title, description and picture, and alerts stay out of search engines', async () => {
  for (const [path, image] of [['/', '/social.png'], ['/help', '/social.png'], ['/alerts/readiness-fixture', '/social-alert.png']]) {
    const html = await (await request(path)).text();
    assert.match(html, /<meta property="og:title" content="[^"]+">/, path);
    assert.match(html, /<meta property="og:description" content="[^"]+">/, path);
    assert.ok(html.includes(`<meta property="og:image" content="https://${brand.domain}${image}">`), path);
    const picture = await request(image);
    assert.equal(picture.headers.get('content-type'), 'image/png');
    assert.equal(Buffer.from(await picture.arrayBuffer()).readUInt32BE(16), 1200, image);
  }
  for (const path of ['/alerts/readiness-fixture', '/dashboard', '/admin']) assert.match(await (await request(path)).text(), /<meta name="robots" content="noindex">/, path);
  for (const path of ['/', '/alerts', '/help']) assert.ok((await (await request(path)).text()).includes(`<link rel="canonical" href="https://${brand.domain}${path}">`), path);
});

test('zip codes are looked up on this site and can be cached', async () => {
  const response = await request('/zips/62.json');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=604800');
  assert.deepEqual((await response.json())['701'].slice(0, 2), ['Springfield', 'IL']);
  assert.match((await (await request('/zips/state-IL.json')).json()).springfield, /^62\d{3}$/);
});

test('pages revalidate and their referenced assets have the correct content types', async () => {
  const assets = new Map();
  for (const path of ['/', '/index.html', '/app-shell.html', '/alerts/', ...Object.keys(pages)]) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('cache-control') ?? '', /\bno-cache\b/, path);
    const html = await response.text();
    const stylesheet = html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
    const module = html.match(/<script type="module"[^>]+src="([^"]+)"/)?.[1];
    assert.ok(stylesheet?.startsWith('/assets/'), path);
    assert.ok(module?.startsWith('/assets/'), path);
    assets.set(stylesheet, /^text\/css\b/i);
    assets.set(module, /^(?:text|application)\/javascript\b/i);
  }
  for (const [path, contentType] of assets) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') ?? '', contentType, path);
    assert.equal(response.headers.get('cache-control'), 'no-cache', path);
    if (path.endsWith('.css')) assert.doesNotMatch(await response.text(), /url\(["']?data:font/, 'The security policy only allows fonts served as files');
  }
});

test('robots exclusions and canonical sitemap still work', async () => {
  const response = await request('/robots.txt');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain/i);
  const robots = await response.text();
  assert.match(robots, /^Disallow: \/dashboard$/m);
  assert.match(robots, /^Disallow: \/admin$/m);
  assert.match(robots, /^Content-Signal: search=yes, ai-input=yes, ai-train=yes$/m);
  assert.ok(robots.includes(`Sitemap: https://${brand.domain}/sitemap.xml`));
  const sitemap = await request('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  const xml = await sitemap.text();
  assert.ok(xml.includes(`<loc>https://${brand.domain}/</loc>`));
  assert.ok(xml.includes(`<loc>https://${brand.domain}/help</loc>`));
  assert.doesNotMatch(xml, /\/dashboard|\/admin/);
});

test('security.txt is served as plain text with the approved reporting channels', async () => {
  const path = '/.well-known/security.txt';
  const response = await request(path);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain;\s*charset=utf-8$/i);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const body = await response.text();
  const source = await readFile('public/.well-known/security.txt', 'utf8');
  assert.equal(body, source);
  assert.ok(body.includes('Contact: https://mailxto.com/zdhn3fit2a\n'));
  assert.ok(body.includes('Contact: https://flowcrypt.com/me/w3develops\n'));
  assert.ok(body.includes(`Canonical: https://${brand.domain}${path}\n`));
  const expiry = Date.parse(body.match(/^Expires: (.+)$/m)?.[1]);
  assert.ok(expiry > Date.now(), 'Renew the disclosure file before it expires');
  assert.ok(expiry - Date.now() < 366 * 24 * 60 * 60 * 1000, 'Expiry must be less than one year away');
});

test('homepage carries canonical, social and JSON-LD metadata, and llms.txt summarizes the site', async () => {
  const html = await (await request('/')).text();
  assert.ok(html.includes(`<link rel="canonical" href="https://${brand.domain}/">`));
  assert.match(html, /<meta property="og:title" content="[^"]+">/);
  assert.match(html, /<meta name="twitter:card" content="summary(?:_large_image)?">/);
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, 'JSON-LD block missing');
  const graph = JSON.parse(ld[1])['@graph'];
  assert.ok(graph.some(node => node['@type'] === 'WebSite' && node.url === `https://${brand.domain}/`));
  const shell = await readFile('dist/app-shell.html', 'utf8');
  assert.doesNotMatch(shell, /rel="canonical"/);

  const llms = await request('/llms.txt');
  assert.equal(llms.status, 200);
  assert.match(llms.headers.get('content-type'), /^text\/plain/i);
  const text = await llms.text();
  assert.ok(text.startsWith(`# ${brand.name}\n\n> `));
  assert.ok(text.includes(`https://${brand.domain}/`));
});

test('release exposes its Git revision as plain text', async () => {
  const response = await request('/version.txt');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain(?:;|$)/i);
  const revision = await response.text();
  assert.match(revision, /^[0-9a-f]{40}\n$/);
  assert.equal(revision, await readFile('dist/version.txt', 'utf8'));
});
