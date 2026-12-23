import assert from 'node:assert/strict';
import {test} from 'node:test';
import {alertFields, checkForm, emptyForm, formFromAlert} from '../../src/lib/alert-form.js';
import {seenFull} from '../../src/lib/time.js';

const now = new Date('2026-12-10T18:00:00Z');
const springfield = {zip: '62701', city: 'Springfield', state: 'IL', lat: 39.8, lng: -89.65};
const good = {
  ...emptyForm, childName: ' Sample Child ', age: '8', lastSeenDate: '2026-12-03', lastSeenTime: '21:15', timeZone: 'America/Chicago', lastSeenCity: 'Springfield', lastSeenState: 'IL',
  lastSeenZip: '62701', sourceName: 'Springfield PD', sourceUrl: 'https://example.gov/1', caseNumber: '26-1', contactPhone: '217-555-0188',
};
const check = (changes, place = springfield) => checkForm({...good, ...changes}, place, now);

test('a complete form passes, with or without a time', () => {
  assert.deepEqual(check({}), {});
  assert.deepEqual(check({lastSeenTime: '', timeZone: ''}), {});
  assert.deepEqual(check({age: '0'}), {}, 'babies are age 0');
  assert.deepEqual(check({}, undefined), {}, 'an offline zip check does not block posting');
});

test('an empty form explains every missing detail next to its field', () => {
  assert.deepEqual(Object.keys(checkForm(emptyForm, undefined, now)).sort(),
    ['age', 'caseNumber', 'childName', 'contactPhone', 'lastSeenCity', 'lastSeenDate', 'lastSeenState', 'lastSeenZip', 'sourceName', 'sourceUrl'].sort());
});

test('catches the mistakes that would reach nobody or mislead people', () => {
  assert.match(check({}, null).lastSeenZip, /nobody would be notified/);
  assert.match(check({lastSeenState: 'MO'}).lastSeenZip, /Springfield, IL, not Missouri/);
  assert.match(check({age: '21'}).age, /0 to 20/);
  assert.match(check({age: '8.5'}).age, /0 to 20/);
  assert.match(check({lastSeenDate: '2026-12-10', lastSeenTime: '23:00'}).lastSeenDate, /future/);
  assert.match(check({lastSeenDate: '2026-12-12', lastSeenTime: ''}).lastSeenDate, /future/);
  assert.deepEqual(check({lastSeenDate: '2026-12-10', lastSeenTime: ''}), {}, 'today is fine');
  assert.match(check({timeZone: ''}).timeZone, /time zone/);
  assert.match(check({sourceUrl: 'http://example.gov'}).sourceUrl, /https/);
  assert.match(check({photoUrl: 'javascript:alert(1)'}).photoUrl, /https/);
  assert.match(check({contactPhone: 'none'}).contactPhone, /phone/);
});

test('saving and reopening an alert for editing keeps every detail', () => {
  const stored = (form) => { const fields = alertFields(form); return {...fields, lastSeenAt: {toDate: () => fields.lastSeenAt}}; };
  const saved = stored(good);
  assert.equal(saved.childName, 'Sample Child');
  assert.equal(saved.age, 8);
  assert.equal(seenFull(saved).replace(/\u202f/g, ' '), 'Dec 3, 2026, 9:15 PM CST');
  assert.deepEqual(formFromAlert(saved), {...good, childName: 'Sample Child'});
  const undated = stored({...good, lastSeenTime: '', timeZone: 'America/Chicago'});
  assert.ok(!('timeZone' in undated), 'no time means no time zone is stored');
  assert.deepEqual(formFromAlert(undated), {...good, childName: 'Sample Child', lastSeenTime: '', timeZone: ''});
});
