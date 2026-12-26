import { beforeEach, describe, expect, it } from 'vitest';
import { demoBackend, type DemoBackend } from '../../src/data/demo';

/** The demo has to follow the same rules as the database, or it would show a product that does not exist. */
let demo: DemoBackend;
beforeEach(() => {
  demo = demoBackend();
});
const wallet = 'item-wallet';

describe('demo campus', () => {
  it('puts the best match first and finds other words for the same thing', async () => {
    const [first] = await demo.search({ text: 'sony headset' }, true);
    expect(first.description).toBe('Black Sony over-ear headphones');
  });

  it('finds an item by the number on its tag', async () => {
    const [any] = await demo.search({ text: '' }, false);
    const found = await demo.search({ text: any.tag.toLowerCase() }, true);
    expect(found[0].id).toBe(any.id);
  });

  it('gives students no staff-only fields', async () => {
    const items = await demo.search({ text: '' }, false);
    expect(Object.keys(items[0])).not.toEqual(expect.arrayContaining(['additional_notes']));
    expect(Object.keys(items[0])).not.toEqual(expect.arrayContaining(['specific_location']));
  });

  it('allows one open claim per person, and closes rival claims at hand-over', async () => {
    await demo.submitClaim(wallet, 'My library card is behind the coins');
    await expect(demo.submitClaim(wallet, 'My library card is behind the coins')).rejects.toThrow('already have a claim');
    demo.become('building_manager');
    const mine = (await demo.claims()).find((c) => c.contact_name === 'Sam Rivera')!;
    await demo.decideClaim(mine.id, true, '');
    await demo.handOver(wallet, mine.contact_name, mine.contact_email, mine.id);
    const after = await demo.claims();
    expect(after.filter((c) => c.status === 'collected').map((c) => c.id)).toEqual([mine.id]);
    expect(after.filter((c) => c.status === 'pending')).toEqual([]);
  });

  it('approves one claim at a time', async () => {
    demo.become('campus_admin');
    const [a, b] = await demo.claims();
    await demo.decideClaim(a.id, true, '');
    await expect(demo.decideClaim(b.id, true, '')).rejects.toThrow('already approved');
  });

  it('keeps managers to their own building', async () => {
    demo.become('building_manager');
    const { items } = await demo.inventory({ view: 'available', building: 'Rec Center', page: 0 });
    await expect(demo.saveItem(items[0].id, { description: 'Changed' })).rejects.toThrow('another building');
  });

  it('tells a waiting student as soon as a match is logged', async () => {
    await demo.addLostReport({ description: 'Yellow umbrella', category: 'Umbrella', last_seen: '', lost_on: '2020-01-01' });
    expect((await demo.lostReports())[0].matches).toEqual([]);
    demo.become('campus_admin');
    await demo.logItem({
      description: 'Yellow golf umbrella', category: 'Umbrella', building: 'Main Library', specific_location: 'Door', date_found: '2026-01-01',
      photo_url: null, additional_notes: null, sensitive: false, is_high_value: false,
    });
    expect((await demo.lostReports())[0].matches.map((m) => m.item.description)).toEqual(['Yellow golf umbrella']);
  });

  it('records who did what, and undoes a hand-over', async () => {
    demo.become('building_manager');
    await demo.handOver('item-0', 'Jo Kim', '');
    await demo.undoHandOver('item-0');
    expect((await demo.history('item-0')).map((e) => e.kind)).toEqual(['returned_to_desk', 'handed_over', 'logged']);
    expect((await demo.staffItem('item-0'))?.status).toBe('available');
  });
});
