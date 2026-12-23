import {cityKey} from './city.js';

// Zip codes come from small static files on this site (see scripts/zip-data.mjs), so looking one
// up tells nobody outside the site where a visitor lives.
const files = new Map();

function load(name) {
  if (!files.has(name)) {
    files.set(name, fetch(`/zips/${name}.json`).then((response) => {
      if (!response.ok) throw new Error('zip-data');
      return response.json();
    }).catch((error) => { files.delete(name); throw error; }));
  }
  return files.get(name);
}

export const isZip = (value) => /^\d{5}$/.test(value);

// The place for a zip, or null when it isn't one we can send alerts for. Throws when offline.
export async function lookupZip(zip) {
  if (!isZip(zip)) return null;
  const row = (await load(zip.slice(0, 2)))[zip.slice(2)];
  return row ? {zip, city: row[0], state: row[1], lat: row[2], lng: row[3]} : null;
}

// A zip near the middle of a city, or '' when we don't know the city.
export async function zipForCity(city, state) {
  if (!city || !/^[A-Z]{2}$/.test(state)) return '';
  return (await load(`state-${state}`))[cityKey(city)] || '';
}

export function miles(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

export const milesAway = (distance) => (distance < 1 ? 'Less than 1 mile away' : `${Math.round(distance)} ${Math.round(distance) === 1 ? 'mile' : 'miles'} away`);
