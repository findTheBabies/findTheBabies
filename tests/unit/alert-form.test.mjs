import assert from 'node:assert/strict';
import {test} from 'node:test';
import {alertFields, checkForm, emptyForm, fillForm, formFromAlert, sameChild} from '../../src/lib/alert-form.js';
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

test('month boundaries reject nonexistent dates with or without a time', () => {
  for (const [year, february] of [[2023, 28], [2024, 29]]) {
    const monthLengths = [31, february, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (const [index, lastDay] of monthLengths.entries()) {
      const month = String(index + 1).padStart(2, '0');
      for (const lastSeenTime of ['', '21:15']) {
        const valid = `${year}-${month}-${lastDay}`;
        const invalid = `${year}-${month}-${lastDay + 1}`;
        assert.deepEqual(check({lastSeenDate: valid, lastSeenTime}), {}, valid);
        assert.deepEqual(check({lastSeenDate: invalid, lastSeenTime}), {lastSeenDate: 'Enter a valid date.'}, invalid);
      }
    }
  }
  assert.deepEqual(check({lastSeenDate: 'December 3'}), {lastSeenDate: 'Enter a valid date.'});
});

test('time boundaries and unknown time zones produce field errors', () => {
  for (const hour of ['00', '01', '22', '23', '24', '25']) {
    for (const minute of ['00', '01', '58', '59', '60', '61']) {
      const lastSeenTime = `${hour}:${minute}`;
      const expected = Number(hour) < 24 && Number(minute) < 60 ? {} : {lastSeenTime: 'Enter a valid time.'};
      assert.deepEqual(check({lastSeenTime}), expected, lastSeenTime);
    }
  }
  assert.deepEqual(check({lastSeenTime: 'evening'}), {lastSeenTime: 'Enter a valid time.'});
  assert.deepEqual(check({timeZone: 'Unknown/Local'}), {timeZone: 'Choose the time zone for this time.'});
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

const poster = (n) => `https://www.missingkids.org/poster/NCMC/1234567/${n}`;
const first = {
  ...emptyForm, childName: 'Sample Child One', age: '9', alertType: 'amber', description: 'Purple coat.', photoUrl: 'https://example.gov/one.jpg', lastSeenDate: '2026-12-01', lastSeenTime: '21:15',
  timeZone: 'America/Denver', lastSeenCity: 'Boise', lastSeenState: 'ID', lastSeenZip: '83705', sourceName: 'NCMEC', caseNumber: 'NCMEC 1234567', sourceUrl: poster(1), contactPhone: '1-800-843-5678', radiusMiles: 100, days: 7,
};

test('knows whether pasted text is about the child already in the form', () => {
  assert.equal(sameChild(first, {childName: 'SAMPLE CHILD ONE', caseNumber: '26-1'}, true), true, 'same name, another agency');
  assert.equal(sameChild(first, {childName: 'Sample Child Two', caseNumber: 'NCMEC 1234567'}, true), false, 'a brother or sister in the same case');
  assert.equal(sameChild(first, {caseNumber: 'NCMEC 1234567', sourceUrl: poster(1), guessedLink: true, age: '9'}, true), true);
  assert.equal(sameChild(first, {sourceName: 'Boise Police Department', contactPhone: '208-555-0134'}, true), true, 'nothing about a child');
  assert.equal(sameChild(emptyForm, {childName: 'Sample Child One', caseNumber: 'NCMEC 1234567'}), true, 'an empty form');
  assert.equal(sameChild({...emptyForm, childName: 'Sample Child One'}, {age: '9', caseNumber: '26-1'}), true, 'a name typed by hand, then the first paste');
  // Only the admin can tell.
  assert.equal(sameChild(first, {age: '4', description: 'Red shirt.'}, true), undefined);
  assert.equal(sameChild(first, {caseNumber: 'NCMEC 7654321'}, true), undefined);
  assert.equal(sameChild(first, {caseNumber: 'NCMEC 1234567', sourceUrl: poster(2)}, true), undefined, 'a link to the other child in the case');
});

test("another child's alert keeps nothing about the first child", () => {
  const other = fillForm(first, {childName: 'Sample Child Two', caseNumber: 'NCMEC 7654321', alertType: 'missing'}, false);
  assert.deepEqual(other.form, {...emptyForm, childName: 'Sample Child Two', caseNumber: 'NCMEC 7654321', radiusMiles: 100, days: 7});
  assert.deepEqual([other.names, other.needsLink], [['childName', 'caseNumber'], false]);
  // Children in one case have their own posters, so the second child's link is never a guess.
  const sibling = {childName: 'Sample Child Two', caseNumber: 'NCMEC 1234567', sourceUrl: poster(1), guessedLink: true};
  assert.deepEqual([fillForm(first, sibling, false).form.sourceUrl, fillForm(first, sibling, false).needsLink], ['', true]);
  const linked = fillForm(first, {...sibling, sourceUrl: poster(2), guessedLink: undefined}, false);
  assert.deepEqual([linked.form.sourceUrl, linked.form.photoUrl, linked.needsLink], [poster(2), '', false]);
  assert.ok(!('guessedLink' in linked.form));
});

test('more text about the same child adds to the form', () => {
  const second = {...first, sourceUrl: poster(2)};
  const again = fillForm(second, {caseNumber: 'NCMEC 1234567', sourceUrl: poster(1), guessedLink: true, alertType: 'missing', age: '10'}, true);
  assert.deepEqual(again.form, {...second, age: '10'}, 'a guess never replaces the real link, and an AMBER Alert stays one');
  assert.deepEqual(again.names, ['age', 'caseNumber']);
  const moved = fillForm(first, {lastSeenDate: '2026-12-02', lastSeenCity: 'Meridian', lastSeenState: 'ID', alertType: 'endangered'}, true).form;
  assert.deepEqual([moved.description, moved.lastSeenTime, moved.lastSeenZip, moved.timeZone, moved.alertType], ['Purple coat.', '', '', '', 'endangered']);
  assert.equal(fillForm(first, {lastSeenZip: '83705', alertType: 'missing'}, true).form.timeZone, 'America/Denver', 'the same zip keeps its clock');
});
