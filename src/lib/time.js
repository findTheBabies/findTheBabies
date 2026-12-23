// When a child was last seen, shown the same way to every reader.
//
// Official alerts often give a date but no time, and any time belongs to the place the child
// was last seen, not to whoever is reading the page.
//   Time known:  lastSeenAt is the exact moment, and timeZone says which clock it was on.
//   Date only:   lastSeenAt is noon UTC on that date, and there is no timeZone.

export const TIME_ZONES = {
  'America/New_York': 'Eastern',
  'America/Chicago': 'Central',
  'America/Denver': 'Mountain',
  'America/Phoenix': 'Arizona',
  'America/Los_Angeles': 'Pacific',
  'America/Anchorage': 'Alaska',
  'Pacific/Honolulu': 'Hawaii',
  'America/Puerto_Rico': 'Puerto Rico and Virgin Islands',
  'Pacific/Guam': 'Guam',
  'Pacific/Pago_Pago': 'American Samoa',
};

const STATE_ZONES = {
  'America/New_York': 'CT DE DC FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV',
  'America/Chicago': 'AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI',
  'America/Denver': 'CO ID MT NM UT WY',
  'America/Phoenix': 'AZ',
  'America/Los_Angeles': 'CA NV OR WA',
  'America/Anchorage': 'AK',
  'Pacific/Honolulu': 'HI',
  'America/Puerto_Rico': 'PR VI',
  'Pacific/Guam': 'GU MP',
  'Pacific/Pago_Pago': 'AS',
};
const zoneOfState = Object.fromEntries(Object.entries(STATE_ZONES)
  .flatMap(([zone, states]) => states.split(' ').map((state) => [state, zone])));

// States that span two zones. Close to the line this can be wrong, so the form shows it and lets an admin change it.
const EXCEPTIONS = {
  FL: ({lng}) => lng < -85 && 'America/Chicago',
  IN: ({lat, lng}) => ((lat > 40.9 && lng < -86.65) || (lat < 38.2 && lng < -86.7) || (lat < 38.45 && lng < -87.3)) && 'America/Chicago',
  KY: ({lat, lng}) => (lng < -86.25 || (lat < 37.3 && lng < -85.2)) && 'America/Chicago',
  MI: ({lat, lng}) => lat > 45 && lat < 46.5 && lng < -87.45 && 'America/Chicago',
  TN: ({lat, lng}) => (lng > -84.9 || (lat < 35.5 && lng > -85.35)) && 'America/New_York',
  KS: ({lat, lng}) => lng < -101.5 && lat > 37.8 && lat < 39.6 && 'America/Denver',
  NE: ({lng}) => lng < -101.3 && 'America/Denver',
  ND: ({lat, lng}) => lat < 47.5 && lng < -102 && 'America/Denver',
  SD: ({lng}) => lng < -100.95 && 'America/Denver',
  TX: ({lng}) => lng < -104.9 && 'America/Denver',
  ID: ({lat}) => lat > 45.5 && 'America/Los_Angeles',
  OR: ({lat, lng}) => lng > -117.5 && lat < 44.5 && 'America/Denver',
};

export const zoneForPlace = (place) => EXCEPTIONS[place?.state]?.(place) || zoneOfState[place?.state] || '';

function offsetAt(moment, timeZone) {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(moment).map(({type, value}) => [type, Number(value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - moment;
}

// '2026-12-03', '21:15' on a clock in that zone, as an exact moment.
export function momentIn(date, time, timeZone) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const guess = wall - offsetAt(wall, timeZone);
  return new Date(wall - offsetAt(guess, timeZone));
}

export const dateOnly = (date) => new Date(`${date}T12:00:00Z`);

// The reverse, for editing: what the date and time boxes should show.
export function wallClock(moment, timeZone) {
  const iso = new Date(moment.getTime() + (timeZone ? offsetAt(moment.getTime(), timeZone) : 0)).toISOString();
  return {date: iso.slice(0, 10), time: timeZone ? iso.slice(11, 16) : ''};
}

const asDate = (value) => value?.toDate?.() || value || null;
const DAY = {month: 'short', day: 'numeric', year: 'numeric'};

export const day = (value) => asDate(value)?.toLocaleDateString('en-US', DAY) || '';

export function seenDate({lastSeenAt, timeZone}) {
  return asDate(lastSeenAt)?.toLocaleDateString('en-US', {...DAY, timeZone: timeZone || 'UTC'}) || '';
}

export function seenFull({lastSeenAt, timeZone}) {
  if (!timeZone) return seenDate({lastSeenAt});
  return asDate(lastSeenAt)?.toLocaleString('en-US', {...DAY, hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short'}) || '';
}

const count = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

export function seenAgo({lastSeenAt, timeZone}, now = new Date()) {
  const seen = asDate(lastSeenAt);
  if (!seen) return '';
  if (timeZone) {
    const minutes = Math.max(0, Math.floor((now - seen) / 60000));
    if (minutes < 60) return minutes < 2 ? 'just now' : count(minutes, 'minute');
    if (minutes < 36 * 60) return count(Math.floor(minutes / 60), 'hour');
  }
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [year, month, date] = wallClock(seen, timeZone).date.split('-').map(Number);
  const days = Math.max(0, Math.round((today - Date.UTC(year, month - 1, date)) / 86400000));
  if (days < 2) return days ? 'yesterday' : 'today';
  if (days < 60) return count(days, 'day');
  return days < 730 ? count(Math.floor(days / 30.4), 'month') : count(Math.floor(days / 365.25), 'year');
}
