import { LEXICON, NOT_SLIPS, PHRASES } from './lexicon';

/**
 * How well an item answers a description. This is the algorithm in
 * supabase/migrations/20261226010000_search_alerts_claims.sql, used by the demo.
 * supabase/tests/match_cases.json holds the cases both versions must pass.
 */

type Sort = 'thing' | 'colour' | 'brand';
interface Meaning {
  sort: Sort;
  group: string;
  /** Empty for a loose word such as "bag". */
  family: string;
}

const meanings = new Map<string, Meaning[]>();
for (const line of LEXICON) {
  const [name, words] = line.split(': ');
  const [group, family] = name.split('/');
  const meaning: Meaning = {
    sort: name[0] === '#' ? 'colour' : name[0] === '@' ? 'brand' : 'thing', group, family: family ?? group,
  };
  for (const word of words.split(' ')) meanings.set(word, [...(meanings.get(word) ?? []), meaning]);
}
const joined = new Map(PHRASES.map((line) => line.split('=') as [string, string]));

const FILLER = new Set(
  ('an and at blank brand clean color colour for found from has have in is it item its left lost missing my near of on or other pair ' +
    'size small large some that the they this to unclassified was water were with').split(' '),
);
const known = (word: string) => meanings.has(word);
const is = (word: string, sort: Sort) => !!meanings.get(word)?.some((m) => m.sort === sort);

/** One letter added, dropped or changed, or two neighbours swapped. The first letter must be right. */
export function oneSlip(a: string, b: string): boolean {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

const vocabulary = [...meanings.keys()].sort();
/** The form of a word that the lexicon knows: singular, and with one slip put right. */
function plain(word: string): string {
  if (known(word)) return word;
  const singular = word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
  if (known(singular)) return singular;
  if (word.length > 4 && word.endsWith('es') && known(word.slice(0, -2))) return word.slice(0, -2);
  if (singular.length < 5 || NOT_SLIPS.has(singular)) return singular;
  return vocabulary.find((v) => v.length >= 5 && (oneSlip(singular, v) || oneSlip(word, v))) ?? singular;
}

/** The words in order, with '' where a sentence breaks. */
function read(text: string): string[] {
  const raw = text.toLowerCase().replace(/['’]/g, '').replace(/([a-z]{2})(\d)/g, '$1 $2')
    .replace(/[^a-z0-9\s-]+/g, ' | ').split(/[\s-]+/).filter(Boolean);
  const words: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const next = raw[i + 1] ?? '';
    const pair = joined.get(`${raw[i]} ${next}`) ?? joined.get(`${raw[i]} ${next.replace(/s$/, '')}`);
    if (pair) {
      words.push(pair);
      i++;
    } else words.push(raw[i] === '|' || FILLER.has(raw[i]) ? '' : plain(raw[i]));
  }
  return words;
}

/** Each word that says something, once. */
export const terms = (text: string): string[] => [...new Set(read(text).filter((w) => w.length >= 2))];

/**
 * What the text is about: the last word of the first unbroken run of things.
 * A "MacBook charger" is a charger, and a "backpack with a laptop" is a backpack.
 */
export function kinds(text: string): string[] {
  const words = read(text);
  let n = words.findIndex((w) => is(w, 'thing'));
  if (n < 0) return [];
  while (n + 1 < words.length && is(words[n + 1], 'thing')) n++;
  return [...new Set(meanings.get(words[n])!.filter((m) => m.sort === 'thing').map((m) => m.group))];
}

export interface Described {
  terms: string[];
  kinds: string[];
}
/** The category counts only when the description does not say what the thing is, or only says "bag". */
export function describe(text: string, category = ''): Described {
  const own = kinds(text);
  const words = terms(text);
  const clear = words.some((w) => meanings.get(w)?.some((m) => m.sort === 'thing' && m.family && own.includes(m.group)));
  return {
    terms: clear ? words : [...new Set([...words, ...terms(category.replace(/\//g, ' , '))])],
    kinds: own.length > 0 ? own : [...new Set(category.split('/').flatMap(kinds))],
  };
}

function termScore(asked: string, word: string): number {
  if (asked === word) return 1;
  let best = 0;
  for (const a of meanings.get(asked) ?? []) {
    for (const b of meanings.get(word) ?? []) {
      if (a.sort !== b.sort || a.group !== b.group) continue;
      // Someone who says AirPods may well be looking at "white earbuds", but less surely than at AirPods.
      if (a.sort === 'thing') best = Math.max(best, a.family === b.family ? (is(asked, 'brand') ? 0.8 : 0.9) : !a.family || !b.family ? 0.8 : 0.5);
      else best = Math.max(best, 0.85);
    }
  }
  if (best > 0) return best;
  if (asked.length >= 3 && word.startsWith(asked)) return 0.8;
  return asked.length >= 5 && word.length >= 5 && !NOT_SLIPS.has(asked) && oneSlip(asked, word) ? 0.7 : 0;
}

const share = (words: string[], sort: Sort) => words.filter((w) => is(w, sort));
/** Both sides name one, and none of them agree. */
const clash = (a: string[], b: string[], sort: Sort) => {
  const x = share(a, sort);
  const y = share(b, sort);
  return x.length > 0 && y.length > 0 && !x.some((s) => y.some((t) => meanings.get(s)!.some((m) => m.sort === sort && meanings.get(t)!.some((o) => o.sort === sort && o.group === m.group))));
};

/**
 * The share of the asked words that the item answers. Naming the thing counts
 * most and colours count half. Other words help when they fit and cost little
 * when they do not, so a whole sentence works as well as two words.
 */
export function coverage(asked: Described, item: Described): number {
  if (asked.terms.length === 0) return 0;
  const named = asked.kinds.length > 0;
  let sum = 0;
  let total = 0;
  let loose = 0;
  let hit = false;
  for (const term of asked.terms) {
    const score = Math.max(0, ...item.terms.map((word) => termScore(term, word)));
    const main = !!meanings.get(term)?.some((m) => m.sort === 'thing' && asked.kinds.includes(m.group));
    if (main || is(term, 'colour') || !named || score > 0) {
      const weight = main ? 1 : is(term, 'colour') ? 0.5 : named ? 0.6 : 1;
      sum += score * weight;
      total += weight;
    } else if (is(term, 'brand')) total += 0.4;
    else if (is(term, 'thing')) total += 0.3;
    else loose += 0.15;
    hit ||= main && score > 0;
  }
  if (named && !hit) return 0;
  total += Math.min(loose, 0.3);
  const other = asked.kinds.length > 0 && item.kinds.length > 0 && !asked.kinds.some((k) => item.kinds.includes(k));
  return (sum / total) * (other ? 0.4 : 1) * (clash(asked.terms, item.terms, 'colour') ? 0.8 : 1) * (clash(asked.terms, item.terms, 'brand') ? 0.8 : 1);
}

/**
 * For alerts, where both sides describe the same thing in their own words. A
 * second colour or brand is a different thing, so it costs more than in a search.
 */
export const likeness = (a: Described, b: Described): number =>
  ((coverage(a, b) + coverage(b, a)) / 2) * (clash(a.terms, b.terms, 'colour') ? 0.75 : 1) * (clash(a.terms, b.terms, 'brand') ? 0.75 : 1);

export const SEARCH_FLOOR = 0.15;
export const ALERT_FLOOR = 0.75;
/** From here up a result is shown as a good match. */
export const GOOD_MATCH = 0.75;

/** Kinds that campuses file under another name. */
const FILED_UNDER: Record<string, string> = { hat: 'clothing', hand: 'clothing', neck: 'clothing', shoe: 'clothing' };
/** The campus's category for a description, or '' when the words do not settle it. */
export function guessCategory(text: string, categories: { name: string }[]): string {
  const own = kinds(text).map((k) => FILED_UNDER[k] ?? k);
  return categories.find((c) => c.name.split('/').flatMap(kinds).some((k) => own.includes(k)))?.name ?? '';
}
