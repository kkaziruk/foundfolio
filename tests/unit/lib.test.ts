import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import cases from '../../supabase/tests/match_cases.json';
import { toCsv } from '../../src/lib/csv';
import { addDays, daysBetween, formatDay, formatHours, toDay } from '../../src/lib/dates';
import { when } from '../../src/lib/display';
import { LEXICON, NOT_SLIPS, PHRASES } from '../../src/lib/lexicon';
import { coverage, describe as read, guessCategory } from '../../src/lib/match';
import { CATEGORIES } from '../../src/data/demoSeed';
import { axis, byWeek } from '../../src/ui/TrendChart';

describe('matching', () => {
  // The database runs the same file, so both sides of the product rank alike.
  it.each(cases)('$why', ({ query, item, category, coverage: expected }) => {
    expect(coverage(read(query), read(item, category))).toBeCloseTo(expected, 2);
  });

  it('knows the same words as the database', () => {
    const sql = readFileSync('supabase/migrations/20261226010000_search_alerts_claims.sql', 'utf8');
    expect(sql).toContain(`$lexicon$${LEXICON.join('\n')}$lexicon$`);
    expect(sql).toContain(`$phrases$${PHRASES.join('\n')}$phrases$`);
    expect(sql).toContain(`'${[...NOT_SLIPS].join(' ')}'`);
  });

  it.each([
    ['White AirPods case', 'Headphones / Earbuds'], ['MacBook charger', 'Charger / Cable'], ['Red wool scarf', 'Clothing'], ['Visa debit card', 'ID Card'],
    ['Silver ring', 'Jewelry / Watch'], ['Black bag', 'Backpack'], ['Something odd', ''],
  ])('files "%s" under "%s"', (words, category) => expect(guessCategory(words, CATEGORIES)).toBe(category));
});

describe('dates', () => {
  it('reads a date as that day, wherever the browser is', () => {
    expect(formatDay('2026-03-25', '2026-06-01')).toBe('Mar 25');
    expect(toDay(new Date(2026, 2, 25, 23, 59))).toBe('2026-03-25');
  });
  it('counts across a clock change', () => {
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
  });
  it('writes recent days as words', () => {
    expect(when('2026-06-01', '2026-06-01')).toBe('today');
    expect(when('2026-05-29', '2026-06-01')).toBe('3 days ago');
    expect(when('2026-05-02', '2026-06-01')).toBe('on May 2');
    expect(when('2025-12-30', '2026-06-01')).toBe('on Dec 30, 2025');
  });
  it('rounds durations to what people say', () => {
    expect([null, 0.5, 5.4, 50].map(formatHours)).toEqual(['None yet', '30 min', '5 hours', '2 days']);
  });
});

describe('spreadsheet export', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(toCsv([{ a: 'x, "y"\nz', b: null }], [['a', 'A'], ['b', 'B']])).toBe('A,B\r\n"x, ""y""\nz",');
  });
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1'])('keeps %j from running as a formula', (value) => {
    expect(toCsv([{ a: value }], [['a', 'A']]).split('\r\n')[1]).toBe(`'${value}`);
  });
});

describe('trend chart', () => {
  it('keeps every item when days become weeks', () => {
    const days = Array.from({ length: 91 }, (_, n) => ({ day: addDays('2026-01-01', n), logged: 1, returned: n % 2 }));
    const weeks = byWeek(days);
    expect(weeks).toHaveLength(13);
    expect(weeks.reduce((n, w) => n + w.logged, 0)).toBe(91);
  });
  it.each([0, 1, 6, 11, 99, 1234, 98765])('has whole, readable steps up to %i', (max) => {
    const ticks = axis(max);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(ticks.every(Number.isInteger)).toBe(true);
  });
});
