// City names are written several ways ("St. Louis", "Saint Louis"). This gives them one spelling to match on.
export function cityKey(city) {
  return city.toLowerCase().replace(/[.']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(st|ste) /, 'saint ').replace(/^ft /, 'fort ').replace(/^mt /, 'mount ');
}
