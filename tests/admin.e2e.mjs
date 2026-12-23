// What an admin does: paste an official alert, check it, publish it, correct it, end it.
import {expect} from '@playwright/test';
import {BASE, makeAdmin, newEmail, PHONE, run, signIn} from './helpers.mjs';

const poster = (name) => `${name}
Missing Since: Dec 1, 2026
Boise, ID
Age Now: 9 Years Old
Female
She was last seen wearing a purple coat.
Boise Police Department (ID) (208) 555-0134
NCMEC: 1234567
24-Hour Call Center: 1-800-843-5678`;

async function admin(page) {
  const email = newEmail('admin');
  await page.goto(BASE + '/admin');
  await signIn(page, email);
  await expect(page.getByRole('heading', {name: 'This page is for site admins'})).toBeVisible();
  await makeAdmin(email);
  await page.reload(); // new admins don't have to sign out first
  await expect(page.getByRole('heading', {name: 'Site admin'})).toBeVisible();
}

const flow = (name) => async (page) => {
  await admin(page);
  const row = (text) => page.locator('.admin-alert-list li').filter({hasText: text}), done = page.locator('.success'), box = page.locator('.paste-box');
  const paste = async (text) => { await page.getByLabel('Start from the official alert').fill(text); await page.getByRole('button', {name: 'Fill in the form'}).click(); };
  await page.getByRole('button', {name: 'Post an alert'}).click();
  await page.getByRole('button', {name: 'Preview alert'}).click();
  await expect(page.locator('.alert-form')).toContainText('10 details need attention');
  await expect(page.getByLabel("Child's name")).toBeFocused();

  await paste(poster(name));
  await expect(page.getByLabel("Child's name")).toHaveValue(name);
  await expect(page.getByLabel('Date last seen')).toHaveValue('2026-12-01');
  await expect(page.getByLabel('Zip code')).toHaveValue(/^837\d\d$/); // worked out from the city
  await expect(page.getByLabel('Official alert link')).toHaveValue('https://www.missingkids.org/poster/NCMC/1234567/1');
  await expect(page.getByLabel('Description')).toHaveValue(/purple coat/);

  // A sister in the same case starts from a clean form, and nobody guesses her poster's link.
  await paste('Second Sample Child, Age Now: 5, Missing: 12/02/2026. Missing From Austin, TX. NCMEC: 1234567');
  await expect(box).toContainText("another child in the same case, so we cleared the first child's details");
  await expect(page.getByLabel("Child's name")).toHaveValue('Second Sample Child');
  await expect(page.getByLabel('Description')).toHaveValue('');
  await expect(page.getByLabel('Official alert link')).toHaveValue('');
  await expect(page.getByLabel('Zip code')).toHaveValue(/^787\d\d$/);

  // Text that doesn't say who it's about waits for an answer.
  await paste('She was last seen wearing a green hat.');
  await expect(box).toContainText('Is this about Second Sample Child?');
  await expect(page.getByLabel('Description')).toHaveValue('');
  await box.getByRole('button', {name: 'Yes, add it'}).click();
  await expect(page.getByLabel('Description')).toHaveValue('She was last seen wearing a green hat.');
  await expect(page.getByLabel("Child's name")).toHaveValue('Second Sample Child');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', {name: 'Clear the form'}).click();
  await expect(page.getByRole('heading', {name: 'Post an alert'})).toBeFocused();
  await expect(page.getByLabel("Child's name")).toHaveValue('');
  await expect(box).not.toContainText('Filled in');

  await paste(poster(name));
  await expect(page.getByLabel('Zip code')).toHaveValue(/^837\d\d$/);
  await page.reload();
  await expect(page.getByLabel("Child's name")).toHaveValue(name); // the draft survives a refresh
  await expect(page.locator('.alert-form')).toContainText('We kept the alert you were writing.');

  await page.getByRole('button', {name: 'Preview alert'}).click();
  await expect(page.locator('.alert-preview')).toContainText(/Nobody has signed up within 50 miles|within 50 miles of 837/);
  const publish = page.getByRole('button', {name: /^Publish/});
  await expect(publish).toBeDisabled();
  await page.getByLabel(/I checked every detail/).check();
  await publish.click();
  await expect(done).toContainText(`${name}'s alert is live.`);
  await expect(row(name)).toContainText(/No members were in range|Notified \d+ member/, {timeout: 30000});

  await row(name).getByRole('button', {name: 'Edit'}).click();
  await page.getByLabel('Time last seen').fill('15:30');
  await expect(page.getByLabel('Time zone')).toHaveValue('America/Denver');
  await page.getByRole('button', {name: 'Preview alert'}).click();
  await page.getByLabel(/I checked every detail/).check();
  await page.getByRole('button', {name: 'Save changes'}).click();
  await expect(done).toContainText('Saved your changes');
  await row(name).getByRole('button', {name: 'Extend 14 days'}).click();
  await expect(done).toContainText('will stay up until');
  await row(name).getByRole('link', {name}).click();
  await expect(page.locator('.last-seen')).toContainText('Dec 1, 2026, 3:30 PM MST');

  await page.goBack();
  page.once('dialog', (dialog) => dialog.accept());
  await row(name).getByRole('button', {name: 'Found safe'}).click();
  await expect(done).toContainText('is down, and the photo and description are deleted.');
  await expect(row(name)).toContainText('Found safe.');
  await page.getByRole('button', {name: 'Members'}).click();
  await expect(page.locator('.admin-members')).toContainText(/watching|Nobody has set up an alert area yet/);
};

// A name nobody has, different on every run, written the way a poster writes names.
const stamp = 'X' + Date.now().toString(36).replace(/\d/g, '');
await Promise.all([
  run('post, correct and end an alert on a computer', {}, flow(`Desk ${stamp} Sample`)),
  run('post, correct and end an alert on a phone', PHONE, flow(`Phone ${stamp} Sample`)),
]);
