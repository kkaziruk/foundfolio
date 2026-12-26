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

type Row = [daysAgo: number, description: string, category: string, building: string, spot: string, returnedAfterHours?: number, extra?: Partial<StaffItem>];

const SHELF: Row[] = [
  [0, 'Black Sony over-ear headphones', 'Headphones / Earbuds', 'Main Library', 'Third floor, desk 14'],
  [0, 'Brown leather wallet', 'Wallet', 'Main Library', 'Cafe counter', undefined, { id: 'item-wallet', additional_notes: 'Cards inside. Check a detail before handing over.' }],
  [0, 'Navy backpack with a red keychain', 'Backpack', 'Student Center', 'Food court'],
  [1, 'Green Hydro Flask with a mountain sticker', 'Water Bottle', 'Rec Center', 'Court 2'],
  [1, 'White AirPods case', 'Headphones / Earbuds', 'Main Library', 'Second floor sofas'],
  [1, 'Red folding umbrella', 'Umbrella', 'Science Hall', 'Lobby'],
  [2, 'TI-84 graphing calculator, blue', 'Calculator', 'Science Hall', 'Room 118'],
  [2, 'Student ID card', 'ID Card', 'Main Library', 'Printer room'],
  [3, 'Tortoiseshell glasses in a black case', 'Glasses', 'Main Library', 'Reading room'],
  [3, 'Ring of keys with a yellow tag', 'Keys', 'North Dining Hall', 'Table by the window'],
  [4, 'Gray North Face jacket', 'Clothing', 'Student Center', 'Coat hooks'],
  [5, 'Silver iPad with a purple cover', 'Laptop / Tablet', 'Main Library', 'Group room 3'],
  [6, 'Organic chemistry textbook', 'Books / Notebooks', 'Science Hall', 'Lecture hall A'],
  [6, 'White USB-C charger', 'Charger / Cable', 'Main Library', 'Third floor'],
  [8, 'Pink water bottle', 'Water Bottle', 'Rec Center', 'Weight room'],
  [9, 'Black beanie', 'Clothing', 'Main Library', 'Entrance'],
  [11, 'Silver watch with a brown strap', 'Jewelry / Watch', 'Rec Center', 'Locker 40'],
  [14, 'Purple spiral notebook', 'Books / Notebooks', 'Main Library', 'Second floor'],
  [19, 'Blue hoodie, size M', 'Clothing', 'Main Library', 'Reading room'],
  [71, 'Black umbrella with a wooden handle', 'Umbrella', 'Main Library', 'Umbrella stand'],
  [76, 'Orange scarf', 'Clothing', 'Student Center', 'Stage'],
];

/** Repeatable, so the demo looks the same for everyone on the same day. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function past(): Row[] {
  const next = random(7);
  const pick = <V,>(list: V[]): V => list[Math.floor(next() * list.length)];
  const things: [string, string][] = [
    ['backpack', 'Backpack'], ['water bottle', 'Water Bottle'], ['wallet', 'Wallet'], ['earbuds', 'Headphones / Earbuds'], ['keys', 'Keys'],
    ['umbrella', 'Umbrella'], ['jacket', 'Clothing'], ['phone', 'Phone'], ['laptop charger', 'Charger / Cable'], ['glasses', 'Glasses'],
  ];
  return Array.from({ length: 150 }, () => {
    const [thing, kind] = pick(things);
    const colour = pick(['Black', 'Blue', 'Gray', 'Red', 'White', 'Green']);
    const daysAgo = 2 + Math.floor(next() * 110);
    const returned = next() < 0.85 ? Math.min(2 + next() ** 2 * 120, daysAgo * 24 - 12) : undefined;
    return [daysAgo, `${colour} ${thing}`, kind, pick(BUILDINGS.slice(0, 5)).name, 'Front desk', returned] as Row;
  });
}

export function seedItems(today: string): SeedItem[] {
  const next = random(42);
  return [...SHELF, ...past()].map(([daysAgo, description, name, building, spot, returnedAfterHours, extra], n) => {
    const day = addDays(today, -daysAgo);
    const morning = parseDay(day).getTime() + (8 + (n % 9)) * 3_600_000;
    const flags = CATEGORIES.find((c) => c.name === name);
    return {
      id: `item-${n}`,
      tag: Math.floor(next() * 0xffffff).toString(16).padStart(6, '0').toUpperCase(),
      description, category: name, building, specific_location: spot, date_found: day, photo_url: null, additional_notes: null,
      status: returnedAfterHours === undefined ? 'available' : 'picked_up',
      sensitive: flags?.is_sensitive ?? false, is_high_value: flags?.is_high_value ?? false,
      logged_by_name: building === 'Main Library' ? 'Maya Chen' : 'Theo Park',
      created_at: new Date(Math.min(morning, Date.now() - 30 * 60_000)).toISOString(),
      returnedAfterHours,
      ...extra,
    };
  });
}
