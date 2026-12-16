// Device-notification guidance against the local emulators (demo data only).
// Run with `npm run emulators` and `npm run dev:test` going; set BASE if Vite picked another port.
import {chromium, devices, expect} from '@playwright/test';
const BASE = process.env.BASE || 'http://127.0.0.1:4174';
const browser = await chromium.launch();

async function signIn(page) {
  await page.goto(BASE + '/dashboard');
  const next = page.waitForEvent('popup');
  await page.getByRole('button', {name: 'Continue with Google'}).click();
  const popup = await next; await popup.waitForLoadState();
  const existing = popup.getByText('@example.com').first();
  if (await existing.isVisible().catch(() => false)) await existing.click(); // reuse an emulator test account
  else {
    await popup.getByRole('button', {name: 'Add new account'}).click();
    await popup.getByText('Auto-generate user information').click();
    await popup.getByText('Sign in with Google.com').click();
  }
  await page.getByRole('heading', {name: 'My alert area'}).waitFor();
}

try {
  // The site offers an installable app with icons.
  const manifest = await (await fetch(BASE + '/manifest.webmanifest')).json();
  if (manifest.display !== 'standalone' || !manifest.icons.some((i) => i.sizes === '512x512')) throw Error('Bad manifest');
  for (const i of manifest.icons) if (!(await fetch(BASE + i.src)).ok) throw Error('Missing icon ' + i.src);

  // iPhone in a Safari tab: explain the Home Screen step instead of failing.
  // (iPhone user agent; sign in at desktop size because the emulator's popup needs it, then shrink.)
  const phone = await browser.newContext({userAgent: devices['iPhone 13'].userAgent, viewport: {width: 1280, height: 900}});
  const page = await phone.newPage();
  await signIn(page);
  await page.setViewportSize(devices['iPhone 13'].viewport);
  await page.getByText('notifications need the Home Screen app').waitFor();
  await page.getByLabel('Zip code').fill('62701');
  await page.getByLabel('Notifications on this device').check();
  await page.getByRole('button', {name: 'Start alerts'}).click();
  await page.getByRole('alert').filter({hasText: 'Add to Home Screen'}).waitFor();
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Dashboard overflows on iPhone');
  await phone.close();

  // Desktop with notifications blocked: say how to unblock them.
  const desk = await browser.newContext({viewport: {width: 1280, height: 900}});
  const dpage = await desk.newPage();
  await signIn(dpage);
  if (await dpage.getByText('notifications need the Home Screen app').count()) throw Error('iPhone hint shown on desktop');
  await dpage.evaluate(() => Object.defineProperty(Notification, 'permission', {get: () => 'denied'}));
  await dpage.getByLabel('Zip code').fill('62701');
  await dpage.getByLabel('Notifications on this device').check();
  await dpage.getByRole('button', {name: 'Start alerts'}).click();
  await dpage.getByRole('alert').filter({hasText: 'set Notifications to Allow'}).waitFor();
  await expect(dpage.getByRole('button', {name: 'Start alerts'})).toBeEnabled();
  console.log('iphone e2e passed');
} finally { await browser.close(); }
