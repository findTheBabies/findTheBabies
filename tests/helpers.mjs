// Shared by the browser tests. They need `npm run emulators` and `npm run dev:test` going, and use demo data only.
// Set BASE, AUTH_PORT or FIRESTORE_PORT if you run those on other ports.
import {chromium, expect} from '@playwright/test';

export const BASE = process.env.BASE || 'http://127.0.0.1:4174';
const AUTH = `http://127.0.0.1:${process.env.AUTH_PORT || 9199}`;
const FIRESTORE = `http://127.0.0.1:${process.env.FIRESTORE_PORT || 8181}/v1/projects/demo-four-sites/databases/(default)/documents`;
const owner = {Authorization: 'Bearer owner', 'Content-Type': 'application/json'};

export const PHONE = {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true};
export const newEmail = (name) => `${name}-${Date.now()}@example.com`;

// Runs a test in a fresh browser window and fails on any script error or sideways scrolling.
export async function run(name, {localOnly = false, ...options}, test) {
  const browser = await chromium.launch();
  const context = await browser.newContext({viewport: {width: 1280, height: 900}, ...options});
  if (localOnly) {
    const origins = new Set([new URL(BASE).origin, AUTH, new URL(FIRESTORE).origin]);
    await context.route('**/*', (route) => origins.has(new URL(route.request().url()).origin)
      ? route.continue()
      : route.abort());
  } else {
    // The emulator's sign-in window asks for fonts and styles it doesn't need, and waits for them.
    await context.route(/^https:\/\/(fonts|unpkg|cdn)[^/]*\//, (route) => route.abort());
  }
  const page = await context.newPage(), problems = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => problems.push(error.message));
  try {
    await test(page);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('The page scrolls sideways');
    if (problems.length) throw Error('Script errors: ' + problems.join('; '));
    console.log('PASS: ' + name);
  } finally { await browser.close(); }
}

// Presses a button that opens Google's sign-in window, then signs in with a new demo account there.
// Firebase downloads part of that window from Google, so give a slow connection time.
export async function signIn(page, email, button = 'Continue with Google', displayName = 'Test User') {
  const opening = page.waitForEvent('popup', {timeout: 45000});
  await page.getByRole('button', {name: button}).first().click();
  const popup = await opening;
  popup.setDefaultTimeout(15000);
  await popup.getByText('Add new account').click();
  await popup.locator('#email-input').fill(email);
  await popup.locator('#display-name-input').fill(displayName);
  await popup.getByRole('button', {name: 'Sign in with Google.com', exact: true}).click();
  await expect(page.getByRole('link', {name: 'My dashboard', exact: true})).toBeVisible({timeout: 45000});
}

export async function makeAdmin(email) {
  const call = async (action, body) => {
    const response = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/demo-four-sites/accounts:${action}`, {method: 'POST', headers: owner, body: JSON.stringify(body)});
    if (!response.ok) throw Error(`Auth emulator: ${await response.text()}`);
    return response.json();
  };
  const {users} = await call('lookup', {email: [email]});
  await call('update', {localId: users[0].localId, customAttributes: JSON.stringify({admin: true})});
}

// Adds an active alert the way an admin's form would. Returns its id.
export async function addAlert({childName, zip = '62701', city = 'Springfield', state = 'IL', ...more}) {
  const now = Date.now(), at = (ms) => ({timestampValue: new Date(ms).toISOString()});
  const text = Object.fromEntries(Object.entries({
    childName, alertType: 'missing', description: 'Demo record. Green jacket.', photoUrl: '', lastSeenCity: city, lastSeenState: state, lastSeenZip: zip,
    sourceName: 'Demo Police Department', sourceUrl: 'https://example.org/alert', caseNumber: 'DEMO-1', contactPhone: '1-800-843-5678', status: 'active', createdBy: 'test', ...more,
  }).map(([key, value]) => [key, {stringValue: value}]));
  const fields = {...text, age: {integerValue: 8}, radiusMiles: {integerValue: 50}, lastSeenAt: at(now - 3600000), createdAt: at(now), updatedAt: at(now), expiresAt: at(now + 86400000)};
  const response = await fetch(`${FIRESTORE}/alerts`, {method: 'POST', headers: owner, body: JSON.stringify({fields})});
  if (!response.ok) throw Error(`Firestore emulator: ${await response.text()}`);
  return (await response.json()).name.split('/').pop();
}
