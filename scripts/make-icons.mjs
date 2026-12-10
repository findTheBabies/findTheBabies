// Renders the app icons in public/ from one SVG. Run: node scripts/make-icons.mjs
// The artwork stays inside the center 60% so the same image works as a
// "maskable" icon (Android crops it to a circle or squircle).
import {chromium} from 'playwright';
import {mkdir, writeFile} from 'node:fs/promises';

const ink = '#293f68', glow = '#f5d9a2', cream = '#fbf9f4';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" fill="${ink}"/>
<circle cx="256" cy="256" r="178" fill="${glow}" opacity=".16"/>
<circle cx="256" cy="256" r="128" fill="${glow}" opacity=".18"/>
<g transform="translate(112 112) scale(12)" fill="none" stroke="${cream}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
<path fill="${cream}" d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
<path stroke="${glow}" d="M20 3v4M22 5h-4M4 17v2M5 18H3"/>
</g></svg>`;

await mkdir('public/icons', {recursive: true});
await writeFile('public/icons/icon.svg', svg);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]]) {
  await page.setViewportSize({width: size, height: size});
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({path: `public/icons/${name}`, omitBackground: false});
}
await browser.close();
console.log('icons written to public/icons');
