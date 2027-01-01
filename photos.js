// Which photo each location shows. Card and header of a location are different parts of one photo.
const KNOWN = [['t1', /^(terminal|t)\s*-?1$/i], ['t2', /^(terminal|t)\s*-?2$/i], ['t3', /^(terminal|t)\s*-?3$/i], ['jetty', /jetty|jeti/i], ['osbl', /osbl/i]];
const MORE = ['more1', 'more2', 'more3', 'more4'];
export const PHOTOS = ['home', ...KNOWN.flatMap(([n]) => [n, n + '-top']), ...MORE];

// Map of location id to { card, top }. Other names take the spare photos in turn.
export function photosFor(locations) {
  const used = new Set(), found = new Map();
  let next = 0;
  for (const l of locations) {
    const name = KNOWN.find(([n, rule]) => !used.has(n) && rule.test(l.name.trim()))?.[0];
    if (name) { used.add(name); found.set(l.id, { card: name, top: name + '-top' }); }
    else { const spare = MORE[next++ % MORE.length]; found.set(l.id, { card: spare, top: spare }); }
  }
  return found;
}
