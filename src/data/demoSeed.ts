import { addDays, parseDay } from '../lib/dates';
import type { Building, Category, StaffItem } from './types';

/** An invented campus. No real people, places or records. */

export const BUILDINGS: Building[] = [
  { id: 'b-library', name: 'Main Library', is_system: false, claim_hours: 'Mon to Fri 8am to 8pm, Sat 10am to 4pm' },
  { id: 'b-student', name: 'Student Center', is_system: false, claim_hours: 'Every day 9am to 9pm' },
  { id: 'b-rec', name: 'Rec Center', is_system: false, claim_hours: 'Every day 6am to 10pm' },
  { id: 'b-science', name: 'Science Hall', is_system: false, claim_hours: null },
  { id: 'b-dining', name: 'North Dining Hall', is_system: false, claim_hours: 'Every day 7am to 8pm' },
  { id: 'b-safety', name: 'Campus Safety', is_system: true, claim_hours: 'Always open' },
];

const category = (name: string, is_high_value = false, is_sensitive = false): Category => ({ name, is_high_value, is_sensitive });
export const CATEGORIES: Category[] = [
  category('Backpack'), category('Books / Notebooks'), category('Calculator'), category('Charger / Cable'), category('Clothing'), category('Glasses'),
  category('Headphones / Earbuds', true), category('ID Card', false, true), category('Jewelry / Watch', true), category('Keys'), category('Laptop / Tablet', true),
  category('Other / Unclassified'), category('Phone', true), category('Umbrella'), category('Wallet', true), category('Water Bottle'),
];

export interface SeedItem extends StaffItem {
  returnedAfterHours?: number;
  owner?: string;
}

const files = import.meta.glob<string>('./photos/*.webp', { eager: true, import: 'default' });
export const photoOf = (thing: string): string | null => files[`./photos/${thing}.webp`] ?? null;

/** What turns up at the desk. Each name is also the name of its photo; the ID card has none, like any private item. */
export const THINGS = {
  'backpack-navy': ['Navy backpack', 'Backpack'],
  'backpack-red': ['Red laptop backpack', 'Backpack'],
  beanie: ['Dark red striped beanie', 'Clothing'],
  bottle: ['Blue steel water bottle', 'Water Bottle'],
  'bottle-copper': ['Hammered copper bottle', 'Water Bottle'],
  calculator: ['Black scientific calculator', 'Calculator'],
  cap: ['Khaki baseball cap', 'Clothing'],
  charger: ['White USB-C charger', 'Charger / Cable'],
  crossbody: ['Olive green shoulder bag', 'Backpack'],
  'earbuds-pink': ['Pink earbuds in their case', 'Headphones / Earbuds'],
  headphones: ['Black over-ear headphones', 'Headphones / Earbuds'],
  'headphones-white': ['White headphones with pink ear cups', 'Headphones / Earbuds'],
  'id-card': ['Student ID card', 'ID Card'],
  keys: ['Key on an oval tag, number 3', 'Keys'],
  'laptop-bag': ['Grey laptop bag', 'Backpack'],
  necklace: ['Gold necklace with a heart', 'Jewelry / Watch'],
  notebook: ['Black hardcover notebook', 'Books / Notebooks'],
  scarf: ['Grey scarf with fringe', 'Clothing'],
  sunglasses: ['Tortoiseshell sunglasses', 'Glasses'],
  tote: ['Tan leather tote bag', 'Backpack'],
  tumbler: ['Steel travel mug', 'Water Bottle'],
  umbrella: ['Yellow umbrella', 'Umbrella'],
  'umbrella-green': ['Dark green umbrella', 'Umbrella'],
  wallet: ['Brown leather wallet', 'Wallet'],
  'wallet-red': ['Red zip wallet with a tassel', 'Wallet'],
  watch: ['Watch with a black face and tan strap', 'Jewelry / Watch'],
  'watch-digital': ['Turquoise digital watch', 'Jewelry / Watch'],
} satisfies Record<string, [description: string, category: string]>;

type Thing = keyof typeof THINGS;
type Row = [daysAgo: number, thing: Thing, building: string, spot: string, returnedAfterHours?: number, extra?: Partial<StaffItem>];

const SHELF: Row[] = [
  [0, 'headphones', 'Main Library', 'Third floor, desk 14'],
  [0, 'wallet', 'Main Library', 'Cafe counter', undefined, { id: 'item-wallet', additional_notes: 'Cards inside. Check a detail before handing over.' }],
  [0, 'backpack-navy', 'Student Center', 'Food court'],
  [1, 'bottle', 'Rec Center', 'Court 2'],
  [1, 'umbrella', 'Science Hall', 'Lobby'],
  [1, 'keys', 'Main Library', 'Second floor sofas'],
  [2, 'calculator', 'Science Hall', 'Room 118'],
  [2, 'id-card', 'Main Library', 'Printer room'],
  [3, 'sunglasses', 'Main Library', 'Reading room'],
  [3, 'beanie', 'North Dining Hall', 'Table by the window'],
  [4, 'watch', 'Rec Center', 'Locker 40'],
  [5, 'notebook', 'Main Library', 'Group room 3'],
  [6, 'charger', 'Main Library', 'Third floor'],
  [7, 'tote', 'Student Center', 'Bookshop'],
  [9, 'earbuds-pink', 'Rec Center', 'Weight room'],
  [11, 'tumbler', 'Science Hall', 'Lecture hall B'],
  [15, 'cap', 'Student Center', 'Ticket desk'],
  [22, 'backpack-red', 'North Dining Hall', 'Coat hooks'],
  [34, 'umbrella-green', 'Main Library', 'Umbrella stand'],
  [71, 'crossbody', 'Student Center', 'Stage'],
  [76, 'bottle-copper', 'Main Library', 'Reading room'],
];

/** Repeatable, so the demo looks the same for everyone on the same day. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** All returned, so nothing on the shelf appears twice. */
function past(): Row[] {
  const next = random(7);
  const pick = <V,>(list: V[]): V => list[Math.floor(next() * list.length)];
  const things = Object.keys(THINGS) as Thing[];
  return Array.from({ length: 130 }, () => {
    const daysAgo = 2 + Math.floor(next() * 110);
    const building = pick(BUILDINGS.slice(0, 5)).name;
    return [daysAgo, pick(things), building, 'Front desk', Math.min(2 + next() ** 2 * 120, daysAgo * 24 - 12)];
  });
}

export function seedItems(today: string): SeedItem[] {
  const next = random(42);
  return [...SHELF, ...past()].map(([daysAgo, thing, building, spot, returnedAfterHours, extra], n) => {
    const [description, name] = THINGS[thing];
    const day = addDays(today, -daysAgo);
    const morning = parseDay(day).getTime() + (8 + (n % 9)) * 3_600_000;
    const flags = CATEGORIES.find((c) => c.name === name);
    return {
      id: `item-${n}`,
      tag: Math.floor(next() * 0xffffff).toString(16).padStart(6, '0').toUpperCase(),
      description, category: name, building, specific_location: spot, date_found: day, photo_url: photoOf(thing), additional_notes: null,
      status: returnedAfterHours === undefined ? 'available' : 'picked_up',
      sensitive: flags?.is_sensitive ?? false, is_high_value: flags?.is_high_value ?? false,
      logged_by_name: building === 'Main Library' ? 'Maya Chen' : 'Theo Park',
      created_at: new Date(Math.min(morning, Date.now() - 30 * 60_000)).toISOString(),
      returnedAfterHours,
      ...extra,
    };
  });
}
