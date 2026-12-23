// Device notifications: what people see before they can turn them on.
import {devices, expect} from '@playwright/test';
import {BASE, newEmail, run, signIn} from './helpers.mjs';

// The site offers an installable app with icons.
const manifest = await (await fetch(BASE + '/manifest.webmanifest')).json();
if (manifest.display !== 'standalone' || !manifest.icons.some((icon) => icon.sizes === '512x512')) throw Error('Bad manifest');
for (const icon of manifest.icons) if (!(await fetch(BASE + icon.src)).ok) throw Error('Missing icon ' + icon.src);

async function askForNotifications(page) {
  await page.getByLabel('Zip code').fill('62701');
  await page.getByLabel('Notifications on this device').check();
  await page.getByRole('button', {name: 'Start alerts'}).click();
}
const problem = (page) => page.locator('.alert-area').getByRole('alert');

await Promise.all([
  // iPhone user agent at desktop size, because the emulator's sign-in window needs the room, then phone size.
  run('an iPhone browser tab explains the Home Screen step', {userAgent: devices['iPhone 13'].userAgent}, async (page) => {
    await page.goto(BASE + '/dashboard');
    await signIn(page, newEmail('iphone'));
    await page.setViewportSize(devices['iPhone 13'].viewport);
    await expect(page.getByText('notifications need the Home Screen app')).toBeVisible();
    await askForNotifications(page);
    await expect(problem(page)).toContainText('Add to Home Screen');
    await page.getByLabel('Notifications on this device').uncheck();
    await page.getByRole('button', {name: 'Start alerts'}).click();
    await expect(page.locator('.area-status')).toContainText('Alerts are on'); // email still works
  }),
  run('blocked notifications say how to unblock them', {}, async (page) => {
    await page.goto(BASE + '/dashboard');
    await signIn(page, newEmail('blocked'));
    await expect(page.getByText('notifications need the Home Screen app')).toHaveCount(0);
    await page.evaluate(() => Object.defineProperty(Notification, 'permission', {get: () => 'denied'}));
    await askForNotifications(page);
    await expect(problem(page)).toContainText('set Notifications to Allow');
    await expect(page.getByRole('button', {name: 'Start alerts'})).toBeEnabled();
  }),
  run("Facebook's built-in browser is told to open Safari or Chrome", {userAgent: devices['iPhone 13'].userAgent + ' [FBAN/FBIOS;FBAV/500.0]'}, async (page) => {
    await page.goto(BASE + '/dashboard');
    await page.getByRole('button', {name: 'Continue with Google'}).click();
    await expect(page.getByRole('alert')).toContainText('Open findthebabies.org in Safari or Chrome');
  }),
]);
