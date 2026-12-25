// The member dashboard: menu, profile, saved resources, clearing data and signing out.
import {expect} from '@playwright/test';
import {BASE, newEmail, run} from './helpers.mjs';

const baseUrl = new URL(BASE);
if (baseUrl.protocol !== 'http:' || baseUrl.hostname !== '127.0.0.1') {
  throw Error('Dashboard tests require a loopback test server');
}

await run('dashboard menu, profile, saved resources, clear data and sign out', {
  viewport: {width: 1440, height: 1000}, localOnly: true, serviceWorkers: 'block',
}, async (page) => {
  await page.goto(BASE + '/dashboard');
  await expect(page.getByRole('heading', {name: 'Get alerts for your area'})).toBeVisible();
  await page.evaluate(async (email) => {
    const {signInDemoMember} = await import('/tests/dashboard-sign-in.mjs');
    await signInDemoMember(email);
  }, newEmail('dashboard'));
  await expect(page.getByRole('heading', {name: 'Hello, Test.'})).toBeVisible();

  const menu = page.getByRole('button', {name: 'Open menu'}), drawer = page.getByRole('dialog', {name: 'Menu'});
  await menu.click();
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await drawer.getByRole('link', {name: 'Account settings'}).click();
  await expect(drawer).toBeHidden();
  await expect(page.locator('#dashboard-account')).toBeFocused(); // not left behind on the menu button
  await expect(page).toHaveURL(/#dashboard-account$/);
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('.site-header').getBoundingClientRect().top))).toBe(0);

  const name = page.getByLabel('Display name', {exact: true}), focus = page.getByLabel('What would you like to explore?');
  await name.fill('Saved Test Name');
  await focus.fill('Explore community resources');
  await page.getByRole('button', {name: 'Save profile', exact: true}).click();
  await expect(page.getByRole('status').filter({hasText: 'Saved to your account.'})).toBeVisible();
  await page.getByRole('button', {name: 'Save Missing-child support', exact: true}).click();
  const saved = page.getByRole('button', {name: 'Unsave Missing-child support', exact: true});
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(name).toHaveValue('Saved Test Name');
  await expect(focus).toHaveValue('Explore community resources');
  await expect(saved).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({path: 'screenshots/dashboard-tested.png', fullPage: true});

  const mobileJumps = [
    {width: 390, height: 844, destination: 'alert-area', link: 'My alert area'},
    {width: 320, height: 700, destination: 'dashboard-account', link: 'Account settings'},
  ];
  for (const {width, height, destination, link} of mobileJumps) {
    await page.setViewportSize({width, height});
    await menu.click();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('link', {name: 'Site administration'})).toHaveCount(0);
    await expect.poll(() => drawer.evaluate((element) => {
      const {left, right} = element.getBoundingClientRect();
      return Math.abs(left) < 1 && right < innerWidth;
    })).toBe(true);

    await drawer.getByRole('button', {name: 'Close menu'}).click();
    await expect(menu).toBeFocused();
    await menu.click();
    await drawer.getByRole('link', {name: link}).click();
    await expect(page).toHaveURL(`${BASE}/dashboard#${destination}`);
    await expect(drawer).toBeHidden();
    await expect(page.locator(`#${destination}`)).toBeFocused();
    const heading = page.getByRole('heading', {name: link, level: 2, exact: true});
    await expect.poll(() => heading.evaluate((element) => {
      const header = document.querySelector('.site-header').getBoundingClientRect();
      const headingTop = element.getBoundingClientRect().top;
      return Math.abs(header.top) < 1 && headingTop >= header.bottom && headingTop < innerHeight
        && document.documentElement.scrollWidth === innerWidth;
    })).toBe(true);
  }
  await page.screenshot({path: 'screenshots/dashboard-mobile-tested.png', fullPage: true});

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', {name: 'Clear my dashboard data'}).click();
  await expect(page.getByRole('status').filter({hasText: 'Dashboard data cleared.'})).toBeVisible();
  await page.reload();
  await expect(focus).toHaveValue('');
  await page.getByRole('button', {name: 'Sign out', exact: true}).click();
  await page.waitForURL(BASE + '/');
  await page.goto(BASE + '/dashboard');
  await expect(page.getByRole('button', {name: 'Continue with Google'})).toBeVisible();
});
