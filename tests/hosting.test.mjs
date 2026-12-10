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
  assert.ok(html.includes(`<h1>${brand.title.join(' ')}</h1>`));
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

test('unknown discovery and asset URLs return 404 while app deep links load', async () => {
  for (const path of ['/.well-known/api-catalog', '/.well-known/unimplemented.json',
    '/assets/missing.js', '/assets/missing.css', '/unknown-page']) {
    const response = await request(path);
    assert.equal(response.status, 404, path);
    assert.doesNotMatch(await response.text(), /id="root"/, path);
    if (path.startsWith('/assets/')) {
      assert.equal(response.headers.get('cache-control'), 'no-cache', path);
    }
  }
  const app = await readFile('dist/app-shell.html', 'utf8');
  for (const path of ['/alerts', '/alerts/readiness-fixture', '/privacy', '/dashboard', '/newsletter']) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), app, path);
  }
});

test('pages revalidate and their referenced assets have the correct content types', async () => {
  const assets = new Map();
  for (const path of ['/', '/index.html', '/app-shell.html', '/alerts', '/alerts/',
    '/alerts/readiness-fixture', '/dashboard', '/newsletter', '/privacy']) {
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
  }
});

test('robots exclusions and canonical sitemap still work', async () => {
  const response = await request('/robots.txt');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain/i);
  const robots = await response.text();
  assert.match(robots, /^Disallow: \/dashboard$/m);
  assert.match(robots, /^Content-Signal: search=yes, ai-input=yes, ai-train=yes$/m);
  assert.ok(robots.includes(`Sitemap: https://${brand.domain}/sitemap.xml`));
  const sitemap = await request('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  const xml = await sitemap.text();
  assert.ok(xml.includes(`<loc>https://${brand.domain}/</loc>`));
  assert.doesNotMatch(xml, /\/dashboard/);
});

test('security.txt is served as plain text with the approved reporting channels', async () => {
  const path = '/.well-known/security.txt';
  const response = await request(path);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain;\s*charset=utf-8$/i);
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
