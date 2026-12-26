import {STATES} from './states.js';
import {TIME_ZONES, dateOnly, momentIn, wallClock} from './time.js';

// The "Post an alert" form: its starting values, its checks, and how it becomes a saved alert.
// The Firestore rules check the same limits again on the server.

export const TYPES = {amber: 'AMBER Alert', endangered: 'Endangered missing', missing: 'Missing child'};
export const RADII = [10, 25, 50, 100, 250];

export const emptyForm = {
  childName: '', age: '', alertType: 'missing', description: '', photoUrl: '',
  lastSeenDate: '', lastSeenTime: '', timeZone: '', lastSeenCity: '', lastSeenState: '', lastSeenZip: '',
  sourceName: '', sourceUrl: '', caseNumber: '', contactPhone: '', radiusMiles: 50, days: 14,
};

export const LABELS = {
  childName: "Child's name", age: 'Age', alertType: 'Alert type', description: 'Description', photoUrl: 'Photo link',
  lastSeenDate: 'Date last seen', lastSeenTime: 'Time last seen', timeZone: 'Time zone', lastSeenCity: 'City', lastSeenState: 'State', lastSeenZip: 'Zip code',
  sourceName: 'Issuing agency', sourceUrl: 'Official alert link', caseNumber: 'Case number', contactPhone: 'Tip line phone',
};

const compare = (form, found) => {
  const same = (name) => Boolean(found[name]) && form[name].trim().toLowerCase() === found[name].toLowerCase();
  return {same, differs: (name) => Boolean(found[name] && form[name].trim()) && !same(name)};
};

// Is pasted text about the child already in the form? true, false, or undefined when only the admin can tell.
// Brothers and sisters can share a case number, so a different name always means a different child.
const ABOUT_THE_CHILD = ['childName', 'caseNumber', 'age', 'description', 'lastSeenDate', 'lastSeenCity'];
export function sameChild(form, found, filledBefore = false) {
  const {same, differs} = compare(form, found);
  if (same('childName')) return true;
  if (differs('childName')) return false;
  if (differs('caseNumber') || (differs('sourceUrl') && !found.guessedLink)) return undefined;
  if (same('caseNumber')) return true;
  return filledBefore && ABOUT_THE_CHILD.some((name) => found[name]) ? undefined : true;
}

// Puts pasted details into the form. Another child's alert starts from an empty form, so one child's
// details can never end up on another child's alert.
export function fillForm(form, {guessedLink, ...found}, isSameChild) {
  const sameCase = compare(form, found).same('caseNumber');
  const next = {
    ...(isSameChild ? form : {...emptyForm, radiusMiles: form.radiusMiles, days: form.days}),
    ...(found.lastSeenDate && found.lastSeenDate !== form.lastSeenDate ? {lastSeenTime: ''} : {}), // the old time went with the old date
    ...(found.lastSeenCity || found.lastSeenZip ? {lastSeenZip: '', timeZone: ''} : {}), // worked out again from the new place
    ...found,
  };
  if (next.lastSeenZip && next.lastSeenZip === form.lastSeenZip) next.timeZone = form.timeZone;
  // "Missing" only means the text didn't say more, so it never replaces a more serious type.
  if (isSameChild && found.alertType === 'missing') next.alertType = form.alertType;
  // Same case: a guessed poster link never replaces one we have, or stands in for a second child's own poster.
  const needsLink = !isSameChild && sameCase && Boolean(guessedLink);
  if (needsLink) next.sourceUrl = '';
  else if (guessedLink && sameCase && form.sourceUrl.trim()) next.sourceUrl = form.sourceUrl;
  const names = Object.keys(LABELS).filter((name) => name !== 'alertType' && found[name] && next[name] === found[name]);
  return {form: next, names, needsLink};
}

const isHttps = (value) => /^https:\/\/[^\s<>"]+$/.test(value) && value.length <= 500;
const REQUIRED = {
  childName: "Enter the child's name.", lastSeenDate: 'Enter the date the child was last seen.', lastSeenCity: 'Enter the city.', lastSeenState: 'Choose the state.',
  sourceName: 'Enter the agency that issued the alert.', caseNumber: 'Enter the case number.', contactPhone: 'Enter the phone number for tips.',
};

// place is what the zip lookup returned: an object, null for an unknown zip, or undefined if it couldn't be checked.
export function checkForm(form, place, now = new Date()) {
  const errors = {};
  for (const [name, message] of Object.entries(REQUIRED)) if (!String(form[name]).trim()) errors[name] = message;
  const age = String(form.age).trim();
  if (!/^\d{1,2}$/.test(age) || Number(age) > 20) errors.age = 'Enter an age from 0 to 20.';
  if (!/^\d{5}$/.test(form.lastSeenZip)) errors.lastSeenZip = 'Enter the 5-digit zip code. It decides who gets notified.';
  else if (place === null) errors.lastSeenZip = "We don't recognize this zip code, so nobody would be notified. Check it, or use one nearby.";
  else if (place && form.lastSeenState && place.state !== form.lastSeenState) errors.lastSeenZip = `This zip code is in ${place.city}, ${place.state}, not ${STATES[form.lastSeenState]}.`;
  if (form.lastSeenDate && !errors.lastSeenDate) {
    const date = dateOnly(form.lastSeenDate);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== form.lastSeenDate) {
      errors.lastSeenDate = 'Enter a valid date.';
    } else if (form.lastSeenTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(form.lastSeenTime)) {
      errors.lastSeenTime = 'Enter a valid time.';
    } else if (form.lastSeenTime && !Object.hasOwn(TIME_ZONES, form.timeZone)) errors.timeZone = 'Choose the time zone for this time.';
    else if (seenMoment(form) > new Date(now.getTime() + (form.lastSeenTime ? 0 : 86400000))) errors.lastSeenDate = "This is in the future. Check the date and time.";
  }
  if (!isHttps(form.sourceUrl.trim())) errors.sourceUrl = 'Paste the full link to the official alert. It starts with https://';
  if (form.photoUrl.trim() && !isHttps(form.photoUrl.trim())) errors.photoUrl = 'Paste a full link that starts with https://, or leave this empty.';
  if (form.contactPhone.trim() && form.contactPhone.replace(/\D/g, '').length < 3) errors.contactPhone = 'Enter a phone number people can call.';
  return errors;
}

const seenMoment = (form) => (form.lastSeenTime ? momentIn(form.lastSeenDate, form.lastSeenTime, form.timeZone) : dateOnly(form.lastSeenDate));

// Everything an alert stores apart from who posted it, its status and its dates. timeZone is
// included only when the time is known (see time.js).
export function alertFields(form) {
  const text = (name) => form[name].trim();
  return {
    childName: text('childName'), age: Number(form.age), alertType: form.alertType, description: text('description'), photoUrl: text('photoUrl'),
    lastSeenCity: text('lastSeenCity'), lastSeenState: form.lastSeenState, lastSeenZip: form.lastSeenZip, lastSeenAt: seenMoment(form),
    ...(form.lastSeenTime ? {timeZone: form.timeZone} : {}),
    sourceName: text('sourceName'), sourceUrl: text('sourceUrl'), caseNumber: text('caseNumber'), contactPhone: text('contactPhone'),
    radiusMiles: Number(form.radiusMiles),
  };
}

export function formFromAlert(alert) {
  const {date, time} = wallClock(alert.lastSeenAt.toDate(), alert.timeZone);
  return {
    ...emptyForm,
    ...Object.fromEntries(Object.keys(emptyForm).filter((name) => alert[name] !== undefined).map((name) => [name, alert[name]])),
    age: String(alert.age), lastSeenDate: date, lastSeenTime: time, timeZone: alert.timeZone || '',
  };
}
