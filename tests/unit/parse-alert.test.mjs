// Invented names, 555 numbers and case numbers only. The layouts match real official alerts.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseOfficialAlert, tidyPhone} from '../../src/lib/parse-alert.js';

test('text copied from an NCMEC poster page', () => {
  const found = parseOfficialAlert(`GET HELP
MISSING CHILD
CALL 911
SUBMIT A TIP
PRINT POSTER
SHARE
Sample Q. O'Child-Smith
NCIC# M000000000
Missing Since: November 30, 2026
Fresno, CA
Age Now: 14 Years Old
Female
Sample may travel to Palm Springs, CA.
Fresno County Sheriff's Office (CA) (559) 555-0134
NCMEC: 1234567
24-Hour Call Center: 1-800-843-5678
Blog
Contact
New York
Texas`);
  assert.deepEqual(found, {
    caseNumber: 'NCMEC 1234567', sourceName: 'NCMEC', sourceUrl: 'https://www.missingkids.org/poster/NCMC/1234567/1', guessedLink: true, contactPhone: '1-800-843-5678',
    childName: "Sample Q. O'Child-Smith", age: '14', alertType: 'missing', lastSeenDate: '2026-11-30', lastSeenCity: 'Fresno', lastSeenState: 'CA',
    description: "Female. Sample may travel to Palm Springs, CA. Investigating agency: Fresno County Sheriff's Office, 559-555-0134.",
  });
});

test('a poster that lists its details one by one', () => {
  const found = parseOfficialAlert(`Sample Child One
Missing Since: Dec 19, 2026
Missing From: Springfield, IL
Date of Birth: Jan 4, 2016
Age Now: 10
Sex: Female
Hair Color: Brown
Height: 4'6"
Case Number: 9990001
She was last seen wearing a purple coat.
DON'T HESITATE!
ANYONE HAVING INFORMATION SHOULD CONTACT
911 or 1-800-843-5678 (1-800-THE-LOST)
Springfield Police Department (Illinois) 1-217-555-0142
https://www.missingkids.org/poster/NCMC/9990001/1`);
  assert.equal(found.childName, 'Sample Child One');
  assert.equal(found.lastSeenDate, '2026-12-19');
  assert.equal(found.description, `Sex: Female. Hair Color: Brown. Height: 4'6". She was last seen wearing a purple coat. Investigating agency: Springfield Police Department, 217-555-0142.`);
});

test('one line from the NCMEC feed, with the poster link', () => {
  const found = parseOfficialAlert(`Sample Child, Age Now: 17, Missing: 12/15/2026. Missing From St. Louis, MO. ANYONE HAVING INFORMATION SHOULD CONTACT: St. Louis Metropolitan Police Department
 (Missouri)
 1-314-555-0134
.
https://www.missingkids.org/poster/NCMC/1234567/2`);
  assert.equal(found.childName, 'Sample Child');
  assert.equal(found.age, '17');
  assert.equal(found.lastSeenDate, '2026-12-15');
  assert.equal(found.lastSeenCity, 'St. Louis');
  assert.equal(found.lastSeenState, 'MO');
  assert.equal(found.sourceUrl, 'https://www.missingkids.org/poster/NCMC/1234567/2');
  assert.equal(found.contactPhone, '1-800-843-5678');
  assert.match(found.description, /Investigating agency: St\. Louis Metropolitan Police Department, 314-555-0134\./);
});

test('just the poster link still gives the source, case number and phone', () => {
  assert.deepEqual(parseOfficialAlert('https://www.missingkids.org/poster/NCMC/7654321/1'), {
    caseNumber: 'NCMEC 7654321', sourceName: 'NCMEC', sourceUrl: 'https://www.missingkids.org/poster/NCMC/7654321/1', contactPhone: '1-800-843-5678', alertType: 'missing',
  });
});

test('an AMBER Alert notice written as a paragraph', () => {
  const found = parseOfficialAlert(`AMBER ALERT: Police are asking for help finding 8-year-old Sample Childs, last seen on December 3, 2026 at approximately 9:15 PM in Springfield, Illinois. She was wearing a red hoodie and jeans. Anyone with information should call the Springfield Police Department at (217) 555-0188. Case number 26-00123. https://example.gov/alerts/123.`);
  assert.deepEqual(found, {
    alertType: 'amber', childName: 'Sample Childs', age: '8', lastSeenDate: '2026-12-03', lastSeenTime: '21:15', lastSeenCity: 'Springfield', lastSeenState: 'IL',
    sourceName: 'Springfield Police Department', contactPhone: '217-555-0188', caseNumber: '26-00123', sourceUrl: 'https://example.gov/alerts/123',
    description: 'She was wearing a red hoodie and jeans.',
  });
});

test('leaves out what it cannot find instead of guessing', () => {
  assert.deepEqual(parseOfficialAlert('Please share this everywhere!!'), {alertType: 'missing'});
  assert.equal(parseOfficialAlert('Missing Since: February 31, 2026').lastSeenDate, undefined);
  assert.equal(parseOfficialAlert('Sample Child\nMissing Since: May 2, 1999\nAge Now: 41 Years Old').age, undefined);
  assert.equal(parseOfficialAlert('Missing Since: May 2, 2026\nReno, NV').lastSeenTime, undefined);
  assert.equal(parseOfficialAlert('').childName, undefined);
});

test('an endangered child, a baby, and a zip in the text', () => {
  const found = parseOfficialAlert('Endangered Missing Advisory\nName: Sample Child\nAge: 6\nMissing From: Fort Worth, TX 76102\nDate Missing: 2026-12-01\nHair: Brown\nHeight: 3 ft 8 in');
  assert.equal(found.alertType, 'endangered');
  assert.equal(found.childName, 'Sample Child');
  assert.equal(found.lastSeenZip, '76102');
  assert.equal(found.lastSeenDate, '2026-12-01');
  assert.equal(found.description, 'Hair: Brown. Height: 3 ft 8 in.');
  assert.equal(parseOfficialAlert('Police are looking for a 9-month-old boy').age, '0');
});

test('phone numbers read the same way however they were written', () => {
  assert.equal(tidyPhone('(559) 555-0134'), '559-555-0134');
  assert.equal(tidyPhone('+1 800 843 5678'), '1-800-843-5678');
  assert.equal(tidyPhone('911'), '911');
});

test('a name stops where the next detail starts', () => {
  for (const text of ['Name: Sample Child. Age: 5. Height: 4 feet', 'Name: Sample Child Age: 5 Height: 4 feet', 'Name: Sample Child Date of Birth: 1/2/2021', 'Child: Sample Child\nAge: 5', 'Victim: Sample Child. She was last seen on Monday.']) {
    assert.equal(parseOfficialAlert(text).childName, 'Sample Child', text);
  }
  for (const name of ['Sample Q. Child', 'Sample Child Jr.', 'Sample St. Child', 'Sample de la Child', "Sample O'Child-Smith"]) {
    assert.equal(parseOfficialAlert(`Name: ${name}\nAge: 5`).childName, name);
    assert.equal(parseOfficialAlert(`${name}, Age Now: 5, Missing: 12/02/2026. Missing From Austin, TX.`).childName, name);
  }
});
