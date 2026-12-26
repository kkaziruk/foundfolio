import { formatDay } from './dates';

/** Buildings whose stored name is a code. Item rows refer to the code, so only the label changes. */
const PLACE_NAMES: Record<string, string> = { NDPD: 'Hammes Mowbray Hall (NDPD)' };
export const placeName = (building: string): string => PLACE_NAMES[building] ?? building;

/** "today", "3 days ago" or "on Mar 3", to follow a word such as "Found". */
export function when(day: string, today?: string): string {
  const text = formatDay(day, today);
  if (text === 'Today' || text === 'Yesterday') return text.toLowerCase();
  return text.endsWith('ago') ? text : `on ${text}`;
}

export const plural = (count: number, one: string, many = `${one}s`): string => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
