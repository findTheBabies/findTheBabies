import {STATES, stateCode} from './states.js';

// Reads an official alert that an admin pasted in and pulls out what the "Post an alert" form
// needs. It understands text copied from an NCMEC poster page, NCMEC's feed, and most police
// and AMBER Alert notices. Nothing is fetched, and anything it can't find is left out so the
// admin fills it in. A person still checks every detail before it is published.

export const NCMEC_PHONE = '1-800-843-5678';
const literal = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
const STATE = `(?:${[...Object.keys(STATES), ...Object.values(STATES)].map(literal).join('|')})`;
const CITY = "[A-Z][A-Za-z.'’-]*(?: [A-Z][A-Za-z.'’-]*){0,3}";
// A name stops at the end of a sentence and at the next label, as in "Name: Sample Child. Age: 5".
const LABEL = '(?:Age|Aged|Date|DOB|Sex|Gender|Race|Hair|Eyes?|Height|Weight|Missing|Last|Case|City|State|Location|Clothing|Contact|Vehicle|Suspect|Description)\\b[^:\\n]{0,20}:';
const NAME = `[A-Z][A-Za-z'’-]+(?: (?!${LABEL})(?:(?:[A-Z]|Jr|Sr|St)\\.|(?:de|la|los|del|van|von|bin|al)\\b|[A-Z][A-Za-z'’-]+)){1,4}`;
const PHONE = '(?:\\+?1[-. ]?)?\\(?\\d{3}\\)?[-. ]?\\d{3}[-. ]\\d{4}';
const AGENCY_WORD = 'Police|Sheriff|Department|Dept|Office|Bureau|Patrol|Investigation|Public Safety|Marshal|Constable|Troopers?';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DATE = '(?:\\d{1,2}/\\d{1,2}/\\d{4}|\\d{4}-\\d{2}-\\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?,? \\d{4})';
// Buttons and headings that come along when a poster page is copied.
const PAGE_WORDS = /^(missing child(ren)?|call 911|submit a tip|print( poster)?|share|english( poster)?|spanish( poster)?|en|es|donate|have you seen (this|these) child(ren)?\??|subscribe|menu|search|close|skip to main content|get help|the issues|our work|education|support us)$/i;

const first = (text, ...patterns) => { for (const pattern of patterns) { const match = text.match(pattern); if (match) return match; } return null; };

function isoDate(value) {
  let match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  let year, month, date;
  if (match) [, month, date, year] = match.map(Number);
  else if ((match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [, year, month, date] = match.map(Number);
  else if ((match = value.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/))) {
    month = MONTHS.indexOf(match[1].toLowerCase()) + 1; date = Number(match[2]); year = Number(match[3]);
  }
  const real = new Date(Date.UTC(year, month - 1, date));
  return month && real.getUTCMonth() === month - 1 && real.getUTCDate() === date ? real.toISOString().slice(0, 10) : '';
}

function clock(match) {
  if (!match) return '';
  const hour = (Number(match[1]) % 12) + (/^p/i.test(match[3]) ? 12 : 0);
  return Number(match[1]) > 12 ? '' : `${String(hour).padStart(2, '0')}:${match[2] || '00'}`;
}

export function tidyPhone(value) {
  const digits = value.replace(/\D/g, '');
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (ten.length !== 10) return value.trim();
  return `${/^8(00|33|44|55|66|77|88)/.test(ten) ? '1-' : ''}${ten.slice(0, 3)}-${ten.slice(3, 6)}-${ten.slice(6)}`;
}

export function parseOfficialAlert(input) {
  const text = input.replace(/\r/g, '').replace(/[\u00a0\t]+/g, ' ').replace(/[ ]{2,}/g, ' ');
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line && !PAGE_WORDS.test(line));
  const rows = lines.join('\n');
  const flat = lines.join(' ');
  const found = {};

  // Where it came from. An NCMEC number gives the poster's address, and NCMEC's own phone line goes with its number.
  const ncmec = first(text, /poster\/NCMC\/(\d{6,8})(?:\/(\d{1,2}))?/i, /NCMC\/?(\d{6,8})(?:\/(\d{1,2}))?/, /NCMEC(?: case)?(?: number| no\.?)?\s*[:#]*\s*(\d{6,8})\b/i);
  const contact = first(flat,
    new RegExp(`(?:CONTACT:?|call|contact)\\s+(?:the )?([A-Z][^()\\d:]{2,80}?)\\s*(?:\\([A-Za-z .]+\\))?\\s*(?:at |: ?)?(${PHONE})`),
    new RegExp(`([A-Z][A-Za-z.'’& -]*?(?:${AGENCY_WORD})[A-Za-z.'’& -]*?)\\s*(?:\\([A-Za-z .]+\\))?\\s*(?:at |: ?)?(${PHONE})`));
  const agency = contact && lines.map((line) => line.match(new RegExp(`^([A-Z][^()\\d:]*?(?:${AGENCY_WORD})[^()\\d:]*?)\\s*(?:\\([A-Za-z .]+\\))?\\s*(${PHONE})$`))).find(Boolean) || contact;
  const agencyName = agency && new RegExp(AGENCY_WORD).test(agency[1]) ? agency[1].trim() : '';
  if (ncmec) {
    found.caseNumber = `NCMEC ${ncmec[1]}`;
    found.sourceName = 'NCMEC';
    found.sourceUrl = `https://www.missingkids.org/poster/NCMC/${ncmec[1]}/${ncmec[2] || 1}`;
    // Children in one case share its number and have their own posters: 1, 2 and so on. Without a link we assume the first.
    if (!ncmec[2]) found.guessedLink = true;
    found.contactPhone = NCMEC_PHONE;
  } else {
    if (agencyName) found.sourceName = agencyName;
    if (agency) found.contactPhone = tidyPhone(agency[2]);
    const url = text.match(/https:\/\/[^\s<>"')]+[^\s<>"').,;]/);
    if (url) found.sourceUrl = url[0];
    const number = flat.match(/\b(?:case|report|incident)\s*(?:number|no\.?|#)?\s*(?:is)?\s*[:#]?\s*((?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{3,24})\b/i);
    if (number) found.caseNumber = number[1];
  }

  // The child
  const aboveDetails = lines.findIndex((line) => /^(NCIC\s*#|Missing Since\b)/i.test(line));
  const name = (aboveDetails > 0 && lines[aboveDetails - 1].match(new RegExp(`^(${NAME})$`)))
    || first(rows, new RegExp(`(?:^|[:.] ?)\\s*(${NAME}), Age Now`, 'm'), new RegExp(`\\b(?:Name|Child|Victim) ?: ?(${NAME})`))
    || flat.match(new RegExp(`\\d{1,2}[- ]year[- ]old\\s+(?:boy |girl )?(${NAME})`));
  if (name && !new RegExp(`\\b(?:${AGENCY_WORD}|Missing|Alert)\\b`).test(name[1])) found.childName = name[1].trim();
  const age = first(flat, /\bAge Now:?\s*(\d{1,2})\b/i, /\b(\d{1,2})[- ]years?[- ]old\b/i, /\bAged?:?\s*(\d{1,2})\b/i);
  if (age && Number(age[1]) <= 20) found.age = String(Number(age[1]));
  else if (!age && /\b\d{1,2}[- ]months?[- ]old\b/i.test(flat)) found.age = '0';
  found.alertType = /\bAMBER ALERT\b/.test(text) || /^\W*Amber Alert\b/im.test(text) ? 'amber' : /\bendangered\b/i.test(flat) ? 'endangered' : 'missing';

  // When and where they were last seen
  const when = first(flat, new RegExp(`\\bMissing(?: Since)?:?\\s*(${DATE})(.{0,40})`, 'i'), new RegExp(`\\blast seen\\b.{0,80}?(${DATE})(.{0,40})`, 'i'),
    new RegExp(`\\b(?:Date Missing|Missing Date|since)\\s*:?\\s*(${DATE})(.{0,40})`, 'i'));
  if (when) {
    found.lastSeenDate = isoDate(when[1]);
    found.lastSeenTime = clock(when[2].match(/^,?\s*(?:at|around|about|approximately|near)\b[a-z ]*?(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b/i));
  }
  const place = first(flat, new RegExp(`\\bMissing From:?\\s*(${CITY}),\\s*(${STATE})\\b(?:\\s+(\\d{5})\\b)?`))
    || lines.map((line) => line.match(new RegExp(`^(${CITY}),\\s*(${STATE})(?:\\s+(\\d{5}))?(?:,? (?:USA|United States))?$`))).find(Boolean)
    || first(flat, new RegExp(`\\blast seen\\b.{0,120}?\\b(?:in|at|near|from)\\s+(${CITY}),\\s*(${STATE})\\b(?:\\s+(\\d{5})\\b)?`));
  if (place) {
    found.lastSeenCity = place[1];
    found.lastSeenState = stateCode(place[2]);
    if (place[3]) found.lastSeenZip = place[3];
  }

  // What they look like: the poster's lines between the age and the contact line, word for word.
  const from = lines.findIndex((line) => /^Age Now:/i.test(line));
  const to = lines.findIndex((line, i) => i > from && (new RegExp(PHONE).test(line) || /^NCMEC\b|DON.?T HESITATE|ANYONE (?:HAVING|WITH) INFORMATION/i.test(line)));
  const details = from >= 0 && to > from ? lines.slice(from + 1, to).filter((line) => !/^(?:NCIC|Case)\b[^:#]{0,10}[:#]/i.test(line)) : lines.filter((line) => /^(sex|gender|race|hair|eyes?|height|weight|clothing|wearing|vehicle)\b[^:]{0,12}:/i.test(line));
  const sentences = details.map((line) => (/[.!?]$/.test(line) ? line : `${line}.`));
  if (!details.length) {
    const wearing = flat.match(/[^.]*\b(?:wearing|hair|driving|vehicle)\b[^.]*\./i);
    if (wearing) sentences.push(wearing[0].trim());
  }
  if (ncmec && agencyName) sentences.push(`Investigating agency: ${agencyName}, ${tidyPhone(agency[2])}.`);
  if (sentences.length) found.description = sentences.join(' ').slice(0, 1000);

  return Object.fromEntries(Object.entries(found).filter(([, value]) => value));
}
