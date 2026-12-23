// What a visitor does: find an alert, sign up by zip code, test it, change it, stop it.
import {expect} from '@playwright/test';
import {addAlert, BASE, newEmail, PHONE, run, signIn} from './helpers.mjs';

const stamp = `${Date.now() % 1e6}${process.pid}`, near = `Near ${stamp}`, far = `Far ${stamp}`;
const nearId = await addAlert({childName: near});
await addAlert({childName: far, zip: '78701', city: 'Austin', state: 'TX'}); // posted later, so it's listed first until a zip is given

await Promise.all([
  run('alerts sort by distance, and an alert page keeps calling in reach on a phone and prints a poster', PHONE, async (page) => {
    await page.goto(BASE + '/alerts');
    const names = page.locator('.alert-card .alert-name');
    await expect(names.filter({hasText: far})).toBeVisible();
    const order = async () => { const all = await names.allInnerTexts(); return [all.findIndex((t) => t.includes(near)), all.findIndex((t) => t.includes(far))]; };
    let [first, second] = await order();
    expect(first).toBeGreaterThan(second);
    await page.getByLabel('Closest to').fill('62703');
    await expect(page.locator('.alert-card').filter({hasText: near})).toContainText('miles away');
    [first, second] = await order();
    expect(first).toBeLessThan(second);

    await names.filter({hasText: near}).click();
    await expect(page.getByRole('heading', {name: `${near}, 8`})).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(`Missing: ${near}`));
    const bar = page.locator('.call-bar');
    await expect(bar.getByRole('link', {name: 'Call 911'})).toHaveAttribute('href', 'tel:911');
    await expect(bar.getByRole('link', {name: 'Tip line'})).toHaveAttribute('href', 'tel:+18008435678');
    await expect(bar).toBeInViewport();
    await page.evaluate(() => scrollTo(0, 500));
    await expect(bar).toBeInViewport();

    // Paper stays up after today, so the printed poster gives the date instead.
    const poster = page.locator('.poster');
    await expect(poster).toBeHidden();
    await page.emulateMedia({media: 'print'});
    await expect(poster).toContainText(`${near}, 8`);
    await expect(poster).toContainText(/Last seen [A-Z][a-z]{2} \d+, 20\d\d.* in Springfield, IL 62701/);
    await expect(poster).toContainText('call 911or 1-800-843-5678');
    await expect(bar).toBeHidden();
    await page.emulateMedia({media: 'screen'});
  }),

  run('an alert that ended says so, and a lost connection says something different', {}, async (page) => {
    await page.goto(BASE + '/alerts/no-such-alert');
    await expect(page.getByRole('heading', {name: 'This alert is no longer active'})).toBeVisible();
    await page.route('**/documents**', (route) => route.abort());
    await page.goto(BASE + '/alerts/' + nearId);
    await expect(page.getByRole('alert')).toContainText("couldn't load");
    await page.unroute('**/documents**');
    await page.getByRole('button', {name: 'Try again'}).click();
    await expect(page.getByRole('heading', {name: `${near}, 8`})).toBeVisible();
  }),

  run('zip code to working alerts, then test, change and stop them', PHONE, async (page) => {
    const email = newEmail('visitor'), box = page.getByLabel('Get alerts near your zip code'), status = page.locator('.area-status');
    await page.goto(BASE + '/');
    await expect(page.getByText('Loading alerts…')).toHaveCount(0);
    await page.getByRole('button', {name: 'Get alerts'}).click();
    await expect(page.locator('.zip-signup')).toContainText('Enter your 5-digit zip code.');
    await box.fill('00000');
    await expect(page.locator('.zip-signup')).toContainText("We don't recognize that zip code");
    await box.fill('62701');
    await expect(page.locator('.zip-signup')).toContainText(/Springfield, IL\. \d+ active alert/);
    await signIn(page, email, 'Get alerts');

    // Signing in is the last step: the zip code is already saved.
    await expect(status).toContainText('Alerts are on for 25 miles around Springfield, IL 62701.');
    await expect(page.getByLabel(`Email to ${email}`)).toBeChecked();
    await page.getByRole('button', {name: 'Send me a test'}).click();
    await expect(page.locator('.form-message')).toContainText(`Test sent to ${email}`);

    await page.getByLabel('Zip code').fill('6270');
    await page.getByRole('button', {name: 'Save changes'}).click();
    await expect(page.locator('.alert-area').getByRole('alert')).toContainText('5-digit');
    await page.getByLabel('Zip code').fill('61602');
    await page.getByLabel('Watch within').selectOption('50');
    await page.getByRole('button', {name: 'Save changes'}).click();
    await expect(status).toContainText('50 miles around Peoria, IL 61602');
    await page.reload();
    await expect(status).toContainText('50 miles around Peoria, IL 61602');

    await page.getByRole('link', {name: 'FindTheBabies'}).first().click();
    await expect(page.locator('.my-area')).toContainText("You're watching 50 miles around Peoria, IL 61602.");
    await page.getByRole('link', {name: 'Change'}).click();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', {name: 'Stop alerts'}).click();
    await expect(status).toContainText('Alerts are off.');
  }),

  run('links to a section work from any page, and every page has its own title', {}, async (page) => {
    // On a weak signal the alerts arrive after the jump and push the section down.
    await page.route(/runQuery/, async (route) => { await new Promise((done) => setTimeout(done, 400)); await route.continue(); });
    await page.goto(BASE + '/help');
    const section = page.getByRole('heading', {name: 'Official help and lists'}), card = page.locator('.alert-card').first();
    // Playwright's own click scrolls a page with a sticky header first, and a person's click doesn't.
    const menu = (name) => page.getByRole('navigation', {name: 'Main navigation'}).getByRole('link', {name}).evaluate((link) => link.click());
    await menu('Resources');
    await expect(page).toHaveURL(/#resources$/);
    await expect(card).toBeAttached();
    const atSection = () => expect.poll(async () => (await section.boundingBox())?.y).toBeLessThan(200);
    await atSection();

    // Going back returns people to where they were, not to the section in the address.
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await expect(page).toHaveURL(/\/alerts\/.+/);
    await page.goBack();
    await expect(card).toBeInViewport();

    await menu('Resources'); // on the page itself now, so this one glides
    await atSection();
    await expect(page.locator('#resources')).toBeFocused(); // the keyboard comes along
    await menu('Get help');
    await expect(page.getByRole('heading', {name: 'Is a child missing?'})).toBeInViewport();
    await expect(page).toHaveTitle(/What to do if a child is missing/);
    expect(await page.evaluate(() => document.activeElement.id)).toBe('main');
    await page.goBack();
    await atSection();
    await page.goto(BASE + '/no-such-page');
    await expect(page.getByRole('heading', {name: "We can't find that page"})).toBeVisible();
  }),
]);
