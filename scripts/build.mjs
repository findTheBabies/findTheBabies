import { execFileSync } from 'node:child_process';
import { build } from 'vite';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { brands } from '../src/brands.js';
import { publicHeaders, writePublicContent } from './public-content.mjs';
import { llmsTxt, seoHead } from './seo.mjs';
import { sitePages } from './site-pages.mjs';
import { profile } from './site-profile.mjs';

// Builds the FindTheBabies site into dist/ and writes firebase.json for it.
const key = 'findthebabies';
const brand = brands[key];
const config = JSON.parse(await readFile(`config/${key}.json`, 'utf8'));
if (config.projectId !== brand.project) throw new Error(`Wrong Firebase project for ${key}`);
const define = { __SITE__: JSON.stringify(key), __FIREBASE__: JSON.stringify(config) };
await build({ define, build: { outDir: 'dist', emptyOutDir: true } });

// A second, temporary build runs the same components here, so pages arrive with their content in them.
const temporary = '.prerender';
await build({ define, logLevel: 'warn', build: { ssr: 'src/prerender.jsx', outDir: temporary, emptyOutDir: true } });
const { render } = await import(pathToFileURL(`${temporary}/prerender.js`));

const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
await writeFile('dist/version.txt', revision);

const pages = sitePages(brand);
await writePublicContent(await readFile('dist/index.html', 'utf8'), brand, pages, page => seoHead(brand, profile, page), render);
await rm(temporary, { recursive: true });

// Real robots.txt and sitemap (otherwise the SPA rewrite serves index.html for them).
const site = `https://${brand.domain}`;
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\nDisallow: /dashboard\nDisallow: /admin\n\nSitemap: ${site}/sitemap.xml\n`);
await writeFile('dist/llms.txt', llmsTxt(brand, profile));
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n  <url><loc>${site}/alerts</loc><changefreq>hourly</changefreq><priority>0.9</priority></url>\n  <url><loc>${site}/help</loc><changefreq>monthly</changefreq><priority>0.9</priority></url>\n  <url><loc>${site}/privacy</loc><changefreq>yearly</changefreq><priority>0.2</priority></url>\n</urlset>\n`);

// Service worker for device notifications. It must be served from the site root.
const sdk = JSON.parse(await readFile('node_modules/firebase/package.json', 'utf8')).version;
await writeFile('dist/firebase-messaging-sw.js', `importScripts('https://www.gstatic.com/firebasejs/${sdk}/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/${sdk}/firebase-messaging-compat.js');
firebase.initializeApp(${JSON.stringify(config)});
firebase.messaging();
`);

await writeFile('firebase.json', JSON.stringify({
  hosting: {
    site: brand.project, public: 'dist', ignore: ['**/.!(well-known)', '**/.!(well-known)/**', '.well-known/!(security.txt)', '.well-known/!(security.txt)/**'],
    rewrites: pages.filter(page => page.path !== '/').map(({ path, file }) => ({ source: path.endsWith('*') ? path : `${path}{,/}`, destination: `/${file}` })),
    headers: [
      ...publicHeaders,
      // Cached HTML can reference asset hashes from a previous Hosting release.
      ...['/', '/index.html', '/app-shell.html', '/pages/**', '/alerts{,/**}', '/help{,/}', '/privacy{,/}',
        '/dashboard{,/}', '/newsletter{,/}', '/admin{,/}', '/version.txt', '/start-check.js'].map(source => ({
        source, headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      })),
      { source: '/.well-known/security.txt', headers: [
        { key: 'Content-Type', value: 'text/plain; charset=utf-8' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ] },
      { source: '**', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self' https://static.cloudflareinsights.com/beacon.min.js https://apis.google.com https://www.gstatic.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; connect-src 'self' https://cloudflareinsights.com/cdn-cgi/rum https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://us-west2-${brand.project}.cloudfunctions.net; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://apis.google.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'` },
      ] },
      // Hosting applies this rule to missing assets too. Revalidate to avoid caching a 404 across releases.
      { source: '/assets/**', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      // Zip code files change about once a year, and every possible file exists, so there is no 404 to cache.
      { source: '/zips/**', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }] },
      { source: '/firebase-messaging-sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ],
  },
  firestore: { rules: 'firestore.rules', indexes: 'firestore.indexes.json' },
  extensions: { 'firestore-send-email': 'firebase/firestore-send-email@0.2.11' },
  functions: [{ source: 'functions', codebase: 'default', runtime: 'nodejs22', ignore: ['node_modules', 'test', '*.log'] }],
  // Google sign-in settings are written only when SUPPORT_EMAIL is set, so the address stays out of the repo.
  ...(process.env.SUPPORT_EMAIL ? { auth: { providers: { googleSignIn: {
    oAuthBrandDisplayName: brand.name, supportEmail: process.env.SUPPORT_EMAIL,
    authorizedRedirectUris: [
      `https://${brand.project}.firebaseapp.com/__/auth/handler`,
      `https://${brand.project}.web.app/__/auth/handler`,
      `https://${brand.domain}/__/auth/handler`,
      `https://www.${brand.domain}/__/auth/handler`,
    ],
  } } } } : {}),
  emulators: { firestore: { host: '127.0.0.1', port: 8080 }, auth: { host: '127.0.0.1', port: 9099 }, functions: { host: '127.0.0.1', port: 5001 }, ui: { enabled: false }, singleProjectMode: true },
}, null, 2) + '\n');
