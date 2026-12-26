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
  'backpack-grey': ['Black and grey backpack', 'Backpack'],
  'backpack-navy': ['Navy backpack with blue zip pulls', 'Backpack'],
  'backpack-orange': ['Orange running backpack', 'Backpack'],
  book: ['Old leather-bound book', 'Books / Notebooks'],
  bottle: ['Green water bottle with a flip lid', 'Water Bottle'],
  calculator: ['Black scientific calculator', 'Calculator'],
  'calculator-blue': ['Blue Texas Instruments calculator', 'Calculator'],
  'calculator-silver': ['Silver TI-89 graphing calculator', 'Calculator'],
  charger: ['Black USB charger', 'Charger / Cable'],
  earbuds: ['White wired earbuds', 'Headphones / Earbuds'],
  glasses: ['Thin metal glasses on a cord', 'Glasses'],
  gloves: ['Black suede gloves with fur cuffs', 'Clothing'],
  'gloves-blue': ['Light blue knitted gloves', 'Clothing'],
  'gloves-ski': ['Blue ski gloves', 'Clothing'],
  handbag: ['Dark red handbag with black handles', 'Other / Unclassified'],
  'hat-navy': ['Navy knitted hat', 'Clothing'],
  headphones: ['Black JVC over-ear headphones', 'Headphones / Earbuds'],
  headset: ['Black and green gaming headset', 'Headphones / Earbuds'],
  hoodie: ['Navy fleece hoodie with ears', 'Clothing'],
  'id-card': ['Student ID card', 'ID Card'],
  'jacket-leather': ['Black leather jacket', 'Clothing'],
  'jacket-red': ['Red rain jacket', 'Clothing'],
  keys: ['Key on an oval room tag, number 3', 'Keys'],
  'keys-monkey': ['Bunch of keys with a green monkey', 'Keys'],
  laptop: ['Small black Samsung laptop', 'Laptop / Tablet'],
  'laptop-red': ['Red ThinkPad laptop', 'Laptop / Tablet'],
  mug: ['Teal pottery mug', 'Other / Unclassified'],
  'notebook-red': ['Red notebook with a metal clasp', 'Books / Notebooks'],
  phone: ['Black Android phone', 'Phone'],
  'prayer-beads': ['White prayer beads', 'Jewelry / Watch'],
  ring: ['Ring with a green stone', 'Jewelry / Watch'],
  scarf: ['Striped knitted scarf with fringe', 'Clothing'],
  'scarf-blue': ['Dark blue woven scarf', 'Clothing'],
  sunglasses: ['Black aviator sunglasses', 'Glasses'],
  'sunglasses-purple': ['Purple sunglasses', 'Glasses'],
  tablet: ['iPad and iPhone, left together', 'Laptop / Tablet'],
  tote: ['Spotted tote bag with cherries', 'Other / Unclassified'],
  'travel-mug': ['Steel travel mug', 'Water Bottle'],
  umbrella: ['Black and red umbrella', 'Umbrella'],
  wallet: ['Brown leather wallet', 'Wallet'],
  watch: ['Steel watch with a black face', 'Jewelry / Watch'],
  'watch-blue': ['Dark steel watch with a blue face', 'Jewelry / Watch'],
} satisfies Record<string, [description: string, category: string]>;

type Thing = keyof typeof THINGS;
type Row = [daysAgo: number, thing: Thing, building: string, spot: string, returnedAfterHours?: number, extra?: Partial<StaffItem>];

const SHELF: Row[] = [
  [0, 'headphones', 'Main Library', 'Third floor, desk 14'],
  [0, 'wallet', 'Main Library', 'Cafe counter', undefined, { id: 'item-wallet', additional_notes: 'Cards inside. Check a detail before handing over.' }],
  [0, 'backpack-navy', 'Student Center', 'Food court'],
  [1, 'bottle', 'Rec Center', 'Court 2'],
  [1, 'keys-monkey', 'Main Library', 'Second floor sofas'],
  [1, 'umbrella', 'Science Hall', 'Lobby'],
  [2, 'calculator-blue', 'Science Hall', 'Room 118'],
  [2, 'id-card', 'Main Library', 'Printer room'],
  [3, 'sunglasses', 'Main Library', 'Reading room'],
  [3, 'scarf-blue', 'North Dining Hall', 'Table by the window'],
  [4, 'jacket-red', 'Student Center', 'Coat hooks'],
  [5, 'laptop-red', 'Main Library', 'Group room 3'],
  [5, 'mug', 'North Dining Hall', 'Tray return'],
  [6, 'notebook-red', 'Science Hall', 'Lecture hall A'],
  [6, 'charger', 'Main Library', 'Third floor'],
  [8, 'watch', 'Rec Center', 'Locker 40'],
  [9, 'hat-navy', 'Main Library', 'Entrance'],
  [11, 'earbuds', 'Rec Center', 'Weight room'],
  [12, 'phone', 'Student Center', 'Ticket desk'],
  [14, 'calculator', 'Main Library', 'Second floor'],
  [16, 'tote', 'Student Center', 'Bookshop'],
  [19, 'hoodie', 'Main Library', 'Reading room'],
  [23, 'gloves-ski', 'Rec Center', 'Front steps'],
  [27, 'glasses', 'Science Hall', 'Room 204'],
  [31, 'travel-mug', 'Science Hall', 'Lecture hall B'],
  [38, 'backpack-grey', 'Main Library', 'Group room 1'],
  [46, 'book', 'Main Library', 'Reading room'],
  [71, 'handbag', 'Student Center', 'Stage'],
  [76, 'gloves', 'Main Library', 'Umbrella stand'],
];

/** Repeatable, so the demo looks the same for everyone on the same day. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Mostly returned. The few that never were are things not already on the shelf, so no photo shows up there twice. */
function past(): Row[] {
  const next = random(7);
  const pick = <V,>(list: V[]): V => list[Math.floor(next() * list.length)];
  const things = Object.keys(THINGS) as Thing[];
  const left = things.filter((thing) => !SHELF.some((row) => row[1] === thing) && thing !== 'scarf');
  return Array.from({ length: 150 }, (_, n) => {
    const daysAgo = 2 + Math.floor(next() * 110);
    const building = pick(BUILDINGS.slice(0, 5)).name;
    if (n < left.length) return [20 + daysAgo, left[n], building, 'Front desk'];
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
