import assert from 'node:assert/strict';
import {test} from 'node:test';
import {zipFiles} from '../../scripts/zip-data.mjs';
import {cityKey} from '../../src/lib/city.js';
import {lookupZip, miles, milesAway, zipForCity} from '../../src/lib/zip.js';
import {dateOnly, momentIn, seenAgo, seenDate, seenFull, wallClock, zoneForPlace} from '../../src/lib/time.js';

const files = zipFiles();
let requests = [];
globalThis.fetch = async (url) => { requests.push(url); const body = files.get(url.replace('/zips/', '')); return {ok: Boolean(body), json: async () => JSON.parse(body)}; };

test('zip lookup names the place, and says no to zips that would never get alerts', async () => {
  assert.deepEqual(await lookupZip('62701'), {zip: '62701', city: 'Springfield', state: 'IL', lat: 39.8, lng: -89.65});
  assert.equal(await lookupZip('00000'), null);
  assert.equal(await lookupZip('99999'), null);
  assert.equal(await lookupZip('6270'), null);
  assert.equal(await lookupZip('09002'), null, 'overseas military zip with no location');
  requests = [];
  await Promise.all([lookupZip('62702'), lookupZip('62703'), lookupZip('61602')]);
  assert.deepEqual(requests, ['/zips/61.json'], 'each file is fetched once');
});

test('every two-digit file exists, so a wrong zip is an answer and not an error', () => {
  for (let i = 0; i < 100; i++) assert.ok(files.has(`${String(i).padStart(2, '0')}.json`));
  assert.ok(Math.max(...[...files.values()].map((body) => body.length)) < 60000, 'files stay small');
});

test('distance and a zip for a city', async () => {
  const [springfield, peoria] = [await lookupZip('62701'), await lookupZip('61602')];
  assert.ok(Math.abs(miles(springfield, peoria) - 61) < 4);
  assert.equal(milesAway(0.4), 'Less than 1 mile away');
  assert.equal(milesAway(1.2), '1 mile away');
  assert.equal(milesAway(61.3), '61 miles away');
  assert.equal((await lookupZip(await zipForCity('St. Louis', 'MO'))).city, 'Saint Louis');
  assert.equal((await lookupZip(await zipForCity('fresno', 'CA'))).city, 'Fresno');
  assert.equal(await zipForCity('Nowhere At All', 'CA'), '');
  assert.equal(cityKey('Ft. Worth'), 'fort worth');
});

test('time zone for a place, including states that span two', async () => {
  const zone = async (zip) => zoneForPlace(await lookupZip(zip));
  const [eastern, central, mountain, pacific] = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'];
  for (const [zip, expected] of Object.entries({
    '10001': eastern, '62701': central, '80202': mountain, '90012': pacific, '85001': 'America/Phoenix', '99501': 'America/Anchorage', '96813': 'Pacific/Honolulu', '00901': 'America/Puerto_Rico',
    '32301': eastern, '32501': central, '46204': eastern, '46402': central, '47708': central, '40202': eastern, '42101': central, '37402': eastern, '37902': eastern, '37203': central, '38103': central,
    '49855': eastern, '49801': central, '67735': mountain, '67202': central, '69361': mountain, '68102': central, '58601': mountain, '58102': central, '57701': mountain, '57104': central,
    '79901': mountain, '75201': central, '83702': mountain, '83814': pacific, '97914': mountain, '97201': pacific,
  })) assert.equal(await zone(zip), expected, zip);
  assert.equal(zoneForPlace(null), '');
});

test('a time belongs to the place the child was last seen, in winter and summer', () => {
  assert.equal(momentIn('2026-12-03', '21:15', 'America/Chicago').toISOString(), '2026-12-04T03:15:00.000Z');
  assert.equal(momentIn('2026-07-03', '21:15', 'America/Chicago').toISOString(), '2026-07-04T02:15:00.000Z');
  assert.equal(momentIn('2026-07-03', '08:00', 'America/Phoenix').toISOString(), '2026-07-03T15:00:00.000Z');
  assert.equal(momentIn('2026-11-01', '00:30', 'America/New_York').toISOString(), '2026-11-01T04:30:00.000Z');
  for (const [date, time, zone] of [['2026-12-03', '21:15', 'America/Chicago'], ['2026-03-08', '03:30', 'America/Denver'], ['2026-01-01', '00:00', 'Pacific/Honolulu']]) {
    assert.deepEqual(wallClock(momentIn(date, time, zone), zone), {date, time});
  }
  assert.deepEqual(wallClock(dateOnly('2026-12-03'), ''), {date: '2026-12-03', time: ''});
});

test('a date without a time never shows a made-up time, and every reader sees the same day', () => {
  const known = {lastSeenAt: momentIn('2026-12-03', '21:15', 'America/Chicago'), timeZone: 'America/Chicago'};
  const unknown = {lastSeenAt: dateOnly('2026-12-03')};
  assert.equal(seenFull(known).replace(/\u202f/g, ' '), 'Dec 3, 2026, 9:15 PM CST');
  assert.equal(seenDate(known), 'Dec 3, 2026');
  assert.equal(seenFull(unknown), 'Dec 3, 2026');
  assert.equal(seenDate({}), '');
});

test('how long ago', () => {
  const now = new Date(2026, 11, 10, 15, 0);
  const known = (minutes) => seenAgo({lastSeenAt: new Date(now - minutes * 60000), timeZone: 'America/Chicago'}, now);
  assert.equal(known(1), 'just now');
  assert.equal(known(45), '45 minutes ago');
  assert.equal(known(60), '1 hour ago');
  assert.equal(known(35 * 60), '35 hours ago');
  const on = (date) => seenAgo({lastSeenAt: dateOnly(date)}, now);
  assert.equal(on('2026-12-10'), 'today');
  assert.equal(on('2026-12-09'), 'yesterday');
  assert.equal(on('2026-12-03'), '7 days ago');
  assert.equal(on('2026-09-01'), '3 months ago');
  assert.equal(on('2023-12-01'), '3 years ago');
});
