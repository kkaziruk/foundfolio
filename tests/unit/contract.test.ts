import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/**
 * TypeScript cannot see the database, so a renamed SQL argument would only fail
 * for a signed-in person. This compares every call with its definition.
 */
const folder = 'supabase/migrations';
const sql = readdirSync(folder).sort().map((f) => readFileSync(`${folder}/${f}`, 'utf8')).join('\n');
const client = readFileSync('src/data/supabase.ts', 'utf8');

const defined = new Map<string, string[]>();
for (const [, name, args] of sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\(([^)]*)\)/g)) {
  defined.set(name, args.split(',').map((a) => a.trim().split(/\s+/)[0]).filter(Boolean));
}
const calls = [...client.matchAll(/rpc(?:<[^(]*>)?\('(\w+)'(?:,\s*\{([^}]*)\})?/g)].map(([, name, body = '']) => ({ name, args: [...body.matchAll(/(p_\w+):/g)].map((m) => m[1]) }));

it('finds the calls', () => expect(calls.length).toBeGreaterThanOrEqual(15));
it.each(calls)('$name is called with arguments it has', ({ name, args }) => {
  expect(defined.get(name), `${name} is not in the migrations`).toBeDefined();
  expect(defined.get(name)).toEqual(expect.arrayContaining(args));
});
