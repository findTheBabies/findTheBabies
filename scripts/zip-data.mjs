// Publishes US zip codes as small files the site can look up without a server:
//   /zips/62.json        {"701": ["Springfield", "IL", 39.8, -89.65], ...}
//   /zips/state-IL.json  {"springfield": "62702", ...}  (a zip near the middle of each city)
// It is the same data the alert function matches on, so a zip that works here gets alerts.
import zipcodes from 'zipcodes';
import {cityKey} from '../src/lib/city.js';

const round = (value) => Math.round(value * 100) / 100;

export function zipFiles() {
  const byPrefix = {}, byState = {};
  for (let i = 0; i < 100; i++) byPrefix[String(i).padStart(2, '0')] = {};
  for (const [zip, {city, state, latitude, longitude}] of Object.entries(zipcodes.codes)) {
    const lat = Number(latitude), lng = Number(longitude);
    // Some overseas military zips have no location, so distance alerts can't work for them.
    if (!/^\d{5}$/.test(zip) || !lat || !lng) continue;
    byPrefix[zip.slice(0, 2)][zip.slice(2)] = [city, state, round(lat), round(lng)];
    ((byState[state] ??= {})[cityKey(city)] ??= []).push({zip, lat, lng});
  }
  const files = Object.entries(byPrefix).map(([prefix, rows]) => [`${prefix}.json`, rows]);
  for (const [state, cities] of Object.entries(byState)) {
    files.push([`state-${state}.json`, Object.fromEntries(Object.entries(cities).map(([city, zips]) => {
      const lat = zips.reduce((sum, z) => sum + z.lat, 0) / zips.length;
      const lng = zips.reduce((sum, z) => sum + z.lng, 0) / zips.length;
      const middle = zips.reduce((best, z) => (Math.hypot(z.lat - lat, z.lng - lng) < Math.hypot(best.lat - lat, best.lng - lng) ? z : best));
      return [city, middle.zip];
    }))]);
  }
  return new Map(files.map(([name, data]) => [name, JSON.stringify(data)]));
}

export function zipDataPlugin() {
  let files;
  return {
    name: 'zip-data',
    configureServer(server) {
      server.middlewares.use('/zips', (request, response, next) => {
        const body = (files ??= zipFiles()).get(request.url.split('?')[0].slice(1));
        if (!body) return next();
        response.setHeader('Content-Type', 'application/json');
        response.end(body);
      });
    },
    generateBundle() {
      for (const [name, source] of zipFiles()) this.emitFile({type: 'asset', fileName: `zips/${name}`, source});
    },
  };
}
