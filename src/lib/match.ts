/**
 * How well an item answers a description. This is the algorithm in
 * supabase/migrations/20261226010000_search_alerts_claims.sql, used by the demo.
 * supabase/tests/match_cases.json holds the cases both versions must pass.
 */

const FAMILIES = [
  'airpod earbud earphone headphone headset',
  'bottle flask hydroflask nalgene stanley thermos tumbler yeti',
  'backpack bookbag jansport rucksack',
  'crewneck hoodie pullover sweater sweatshirt',
  'coat fleece jacket parka windbreaker',
  'android cellphone iphone phone smartphone',
  'chromebook computer laptop macbook',
  'ipad tablet',
  'eyeglasse glasse spectacle sunglasse',
  'billfold cardholder wallet',
  'id licence license',
  'fob key keychain keyring',
  'adapter cable charger cord dongle',
  'fitbit garmin smartwatch watch',
  'beanie cap hat',
  'glove mitten',
  'binder journal notebook planner',
  'bracelet earring jewelry necklace ring',
];
const COLOUR_FAMILIES = [
  'black', 'cream white', 'gray grey silver', 'blue navy teal', 'burgundy maroon red', 'green olive',
  'gold yellow', 'orange', 'purple violet', 'pink', 'beige brown tan',
];
const FILLER = new Set(
  ('an and at brand color colour for found from has have in is it item left lost missing my near of on or other pair ' +
    'small large some the to unclassified was with').split(' '),
);

const family = new Map<string, number>();
[...FAMILIES, ...COLOUR_FAMILIES].forEach((words, i) => words.split(' ').forEach((w) => family.set(w, i)));
const isColour = (term: string) => (family.get(term) ?? -1) >= FAMILIES.length;

/** Lower-cased words without filler or a plural "s", each once. */
export function terms(text: string): string[] {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !FILLER.has(w));
  return [...new Set(words.map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)))];
}

/** Shared three-letter pieces, the way Postgres's pg_trgm counts them. */
function similarity(a: string, b: string): number {
  const pieces = (w: string) => {
    const padded = `  ${w} `;
    return new Set(Array.from({ length: padded.length - 2 }, (_, i) => padded.slice(i, i + 3)));
  };
  const x = pieces(a);
  const y = pieces(b);
  const shared = [...x].filter((p) => y.has(p)).length;
  return shared / (x.size + y.size - shared);
}

function termScore(asked: string, word: string): number {
  if (asked === word) return 1;
  if (family.has(asked) && family.get(asked) === family.get(word)) return 0.85;
  if (asked.length >= 3 && word.startsWith(asked)) return 0.8;
  const alike = asked.length >= 4 ? similarity(asked, word) : 0;
  return alike >= 0.45 ? 0.7 * alike : 0;
}

/**
 * The share of the asked words that the item answers. Colours count half, a
 * clashing colour costs a fifth, and a shared colour alone is never a match
 * when the search also named a thing.
 */
export function coverage(asked: string[], item: string[]): number {
  if (asked.length === 0) return 0;
  const best = asked.map((term) => ({
    colour: isColour(term),
    score: Math.max(0, ...item.map((word) => termScore(term, word))),
  }));
  const things = best.filter((b) => !b.colour);
  const colours = best.filter((b) => b.colour);
  if (things.length > 0 && things.every((b) => b.score === 0)) return 0;

  const total = things.length + colours.length * 0.5;
  const sum = best.reduce((n, b) => n + b.score * (b.colour ? 0.5 : 1), 0);
  const clash = colours.length > 0 && colours.every((b) => b.score === 0) && item.some(isColour);
  return (sum / total) * (clash ? 0.8 : 1);
}

/** For alerts, where both sides describe the same thing in their own words. */
export const likeness = (a: string[], b: string[]): number => (coverage(a, b) + coverage(b, a)) / 2;

export const SEARCH_FLOOR = 0.15;
export const ALERT_FLOOR = 0.6;
/** From here up a result is shown as a good match. */
export const GOOD_MATCH = 0.75;
