import { addDays, daysBetween, toDay } from '../lib/dates';
import { ALERT_FLOOR, coverage, describe, GOOD_MATCH, likeness, SEARCH_FLOOR } from '../lib/match';
import type { Backend } from './backend';
import { BUILDINGS, CATEGORIES, photoOf, seedItems, type SeedItem } from './demoSeed';
import type * as T from './types';

/**
 * A whole campus that lives in this tab. It follows the same rules as the
 * database (one open claim per person, hand-over closes other claims, every
 * change is recorded) so the demo behaves like the product. Reloading resets it.
 */

type DemoRole = T.Role;
interface Lost { id: string; mine: boolean; draft: T.LostReportDraft; status: 'open' | 'closed'; at: string }
interface Claim extends Omit<T.StaffClaim, 'item'> { itemId: string; mine: boolean }

const wait = () => new Promise((r) => setTimeout(r, 120));
const now = () => new Date().toISOString();
const PEOPLE: Record<DemoRole, { name: string; email: string }> = {
  student: { name: 'Sam Rivera', email: 'sam@lakeside.edu' },
  building_manager: { name: 'Maya Chen', email: 'maya@lakeside.edu' },
  campus_admin: { name: 'Alex Morgan', email: 'alex@lakeside.edu' },
};

export interface DemoBackend extends Backend {
  isDemo: true;
  role(): DemoRole;
  become(role: DemoRole): void;
}

export function demoBackend(today = toDay()): DemoBackend {
  let role: DemoRole = 'student';
  let signedIn = true;
  const listeners = new Set<() => void>();
  const announce = () => listeners.forEach((l) => l());

  const campus: T.Campus = {
    slug: 'lakeside', name: 'Lakeside University', contact_email: 'lostandfound@lakeside.edu', hold_days: 60,
    policy_note: 'Unclaimed items are donated after 60 days.',
  };
  let buildings: T.Building[] = BUILDINGS.map((b) => ({ ...b }));
  let nextId = 1;
  const id = () => `demo-${nextId++}`;

  const events = new Map<string, T.ItemEvent[]>();
  const pickups = new Map<string, T.Pickup>();
  const record = (itemId: string, kind: T.EventKind, detail: T.ItemEvent['detail'] = {}, at = now(), who = PEOPLE[role].name) =>
    events.set(itemId, [{ id: nextId++, kind, detail, actor_name: who, created_at: at }, ...(events.get(itemId) ?? [])]);

  let items: T.StaffItem[] = seedItems(today).map(({ returnedAfterHours, owner, ...item }: SeedItem) => {
    record(item.id, 'logged', { building: item.building }, item.created_at, item.logged_by_name ?? undefined);
    if (returnedAfterHours !== undefined) {
      const at = new Date(Date.parse(item.created_at) + returnedAfterHours * 3_600_000).toISOString();
      pickups.set(item.id, { owner_name: owner ?? 'Jordan Lee', owner_email: 'owner@lakeside.edu', created_at: at });
      record(item.id, 'handed_over', {}, at, item.logged_by_name ?? undefined);
    }
    return item;
  });

  const find = (itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    if (!item) throw new Error('That item no longer exists.');
    return item;
  };
  const described = (i: T.StaffItem) => describe(i.description, i.category);
  const toPublic = (i: T.StaffItem, score = 0): T.PublicItem => ({
    id: i.id, tag: i.tag, description: i.description, category: i.category, building: i.building, date_found: i.date_found,
    photo_url: i.sensitive || i.is_high_value ? null : i.photo_url, photo_hidden: i.is_high_value && !i.sensitive && !!i.photo_url,
    sensitive: i.sensitive, status: i.status, score,
  });

  const lost: Lost[] = [
    { id: id(), mine: true, status: 'open', at: now(), draft: { description: 'Black over-ear headphones', category: 'Headphones / Earbuds', last_seen: 'Main Library, third floor', lost_on: addDays(today, -3) } },
    { id: id(), mine: false, status: 'open', at: now(), draft: { description: 'Blue metal water bottle', category: 'Water Bottle', last_seen: 'Rec Center', lost_on: addDays(today, -2) } },
  ];
  const seen = new Map<string, 'seen' | 'dismissed'>();
  const matchesFor = (l: Lost) =>
    items
      .filter((i) => i.status === 'available' && i.date_found >= addDays(l.draft.lost_on, -1) && seen.get(`${l.id}/${i.id}`) !== 'dismissed')
      .map((i) => ({ item: i, score: likeness(describe(l.draft.description, l.draft.category), described(i)) }))
      .filter((m) => m.score >= ALERT_FLOOR)
      .sort((a, b) => b.score - a.score);

  const claims: Claim[] = [
    {
      id: id(), itemId: 'item-wallet', mine: false, status: 'pending', staff_note: null, contact_name: 'Priya Patel', contact_email: 'priya@lakeside.edu',
      proof: 'There is a photo booth strip behind the cards and a punch card for Lakeside Coffee with six stamps.',
      decided_at: null, reported_lost_at: new Date(Date.now() - 30 * 3_600_000).toISOString(), other_claims: 0, created_at: new Date(Date.now() - 5 * 3_600_000).toISOString(),
    },
    {
      id: id(), itemId: 'item-wallet', mine: false, status: 'pending', staff_note: null, contact_name: 'Chris Doyle', contact_email: 'chris@lakeside.edu',
      proof: 'Brown wallet, I lost it this week.',
      decided_at: null, reported_lost_at: null, other_claims: 3, created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    },
  ];
  const reports: T.FoundReport[] = [
    {
      id: id(), building: 'Main Library', photo_url: photoOf('scarf'), description: 'Grey scarf with fringe', note: 'On a chair by the printers', status: 'pending_review', ai_description: null,
      ai_category: null, ai_high_value: false, ai_sensitive: false, created_at: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    },
  ];
  const unmet = new Map([['retainer case', 9], ['ti-84 cover', 6], ['airpod left', 5], ['blue raincoat', 3]]);
  let invites: T.Invite[] = [
    { id: id(), email: 'alex@lakeside.edu', role: 'campus_admin', building_id: null },
    { id: id(), email: 'maya@lakeside.edu', role: 'building_manager', building_id: 'b-library' },
    { id: id(), email: 'theo@lakeside.edu', role: 'building_manager', building_id: 'b-rec' },
  ];

  const myBuilding = () => (role === 'building_manager' ? buildings[0] : null);
  const inScope = (building: string) => !myBuilding() || myBuilding()?.name === building;
  const manage = (building: string) => {
    if (role === 'student' || !inScope(building)) throw new Error('That item belongs to another building.');
  };
  const update = (itemId: string, patch: Partial<T.StaffItem>) => {
    items = items.map((i) => (i.id === itemId ? { ...i, ...patch } : i));
  };

  return {
    isDemo: true,
    role: () => role,
    become(next) {
      role = next;
      signedIn = true;
      announce();
    },

    auth: {
      async current() {
        if (!signedIn) return { kind: 'signed-out' };
        return { kind: 'ready', session: { userId: role, ...PEOPLE[role], role, campus: { ...campus }, building: myBuilding() } };
      },
      onChange(callback) {
        listeners.add(callback);
        return () => listeners.delete(callback);
      },
      async withGoogle() {
        signedIn = true;
        announce();
      },
      async withPassword() {
        signedIn = true;
        announce();
      },
      async sendReset() {},
      openEmailLink: async () => true,
      async setPassword() {},
      async signOut() {
        signedIn = false;
        announce();
      },
    },

    buildings: async () => buildings.map((b) => ({ ...b })),
    categories: async () => CATEGORIES,

    async search(q, submitted) {
      await wait();
      const asked = describe(q.text);
      const tag = q.text.replace(/[^0-9a-z]/gi, '').toUpperCase();
      const pool = items.filter((i) => i.status === 'available' && (!q.category || i.category === q.category) && (!q.building || i.building === q.building));
      const newest = (a: T.PublicItem, b: T.PublicItem) => b.date_found.localeCompare(a.date_found);
      if (asked.terms.length === 0) return pool.map((i) => toPublic(i)).sort(newest);
      const found = pool
        .map((i) => toPublic(i, i.tag === tag ? 2 : coverage(asked, described(i))))
        .filter((i) => i.score >= SEARCH_FLOOR)
        .sort((a, b) => b.score - a.score || newest(a, b));
      if (submitted && !found.some((i) => i.score >= GOOD_MATCH)) unmet.set(q.text.trim().toLowerCase(), (unmet.get(q.text.trim().toLowerCase()) ?? 0) + 1);
      return found;
    },
    async item(itemId) {
      const item = items.find((i) => i.id === itemId);
      return item ? toPublic(item) : null;
    },
    lostReports: async () =>
      lost.filter((l) => l.mine).map((l) => ({
        id: l.id, ...l.draft, status: l.status,
        matches: matchesFor(l).map((m) => ({ state: seen.get(`${l.id}/${m.item.id}`) === 'seen' ? 'seen' : 'new', item: toPublic(m.item, m.score) })),
      })),
    async addLostReport(draft) {
      if (draft.description.trim().length < 3) throw new Error('Describe what you lost.');
      lost.unshift({ id: id(), mine: true, status: 'open', at: now(), draft });
    },
    async closeLostReport(reportId) {
      const report = lost.find((l) => l.id === reportId);
      if (report) report.status = 'closed';
    },
    async markMatch(reportId, itemId, state) {
      seen.set(`${reportId}/${itemId}`, state);
    },
    myClaims: async () => claims.filter((c) => c.mine).map((c) => ({ ...c, item: toPublic(find(c.itemId)) })),
    async submitClaim(itemId, proof) {
      await wait();
      if (proof.trim().length < 10) throw new Error('Describe something only the owner would know, in at least 10 characters');
      if (find(itemId).status !== 'available') throw new Error('That item has already been picked up');
      if (claims.some((c) => c.mine && c.itemId === itemId && (c.status === 'pending' || c.status === 'approved'))) {
        throw new Error('You already have a claim on this item');
      }
      if (claims.filter((c) => c.mine && c.itemId === itemId && c.status === 'declined').length >= 2) {
        throw new Error('The desk could not confirm two claims on this item. Please visit the desk.');
      }
      const item = find(itemId);
      const report = lost.find((l) => l.mine && l.at < item.created_at && matchesFor(l).some((m) => m.item.id === itemId));
      claims.unshift({
        id: id(), itemId, mine: true, status: 'pending', proof: proof.trim(), staff_note: null,
        contact_name: PEOPLE.student.name, contact_email: PEOPLE.student.email, created_at: now(), decided_at: null,
        reported_lost_at: report?.at ?? null, other_claims: claims.filter((c) => c.mine && c.itemId !== itemId && c.status !== 'withdrawn').length,
      });
    },
    async withdrawClaim(claimId) {
      const claim = claims.find((c) => c.id === claimId);
      if (claim) claim.status = 'withdrawn';
    },
    async reportFound(photo, buildingId, description, note) {
      await wait();
      reports.unshift({
        id: id(), building: buildings.find((b) => b.id === buildingId)?.name ?? '', photo_url: URL.createObjectURL(photo), description, note: note || null,
        status: 'pending_review', ai_description: null, ai_category: null, ai_high_value: false, ai_sensitive: false, created_at: now(),
      });
    },

    async inventory({ view, building, text, page }) {
      await wait();
      const cutoff = addDays(today, -campus.hold_days);
      const needle = text?.trim().toLowerCase();
      const all = items
        .filter((i) => i.status === (view === 'picked_up' ? 'picked_up' : 'available'))
        .filter((i) => view !== 'attention' || ((i.is_high_value || i.sensitive) && Date.now() - Date.parse(i.created_at) > 72 * 3_600_000))
        .filter((i) => view !== 'past_hold' || i.date_found < cutoff)
        .filter((i) => !building || i.building === building)
        .filter((i) => !needle || [i.description, i.category, i.specific_location, i.additional_notes, i.tag].some((v) => v?.toLowerCase().includes(needle)))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { items: all.slice(page * 40, page * 40 + 40), total: all.length };
    },
    allItems: async (building) => items.filter((i) => !building || i.building === building),
    staffItem: async (itemId) => items.find((i) => i.id === itemId) ?? null,
    history: async (itemId) => events.get(itemId) ?? [],
    pickup: async (itemId) => pickups.get(itemId) ?? null,
    seekers: async (itemId) =>
      lost.filter((l) => l.status === 'open' && matchesFor(l).some((m) => m.item.id === itemId))
        .map((l) => ({ description: l.draft.description, last_seen: l.draft.last_seen, lost_on: l.draft.lost_on })),
    uploadPhoto: async (photo) => URL.createObjectURL(photo),
    async deletePhoto(url) {
      URL.revokeObjectURL(url);
    },
    readsPhotos: false,
    async suggest() {
      throw new Error('Photo suggestions are off in the demo. Fill in the details yourself.');
    },
    async logItem(draft) {
      await wait();
      manage(draft.building);
      const itemId = id();
      const tag = Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0').toUpperCase();
      const item: T.StaffItem = { ...draft, id: itemId, tag, status: 'available', logged_by_name: PEOPLE[role].name, created_at: now() };
      items = [item, ...items];
      record(itemId, 'logged', { building: draft.building });
      return item;
    },
    async saveItem(itemId, patch) {
      const before = find(itemId);
      manage(before.building);
      const fields = (Object.keys(patch) as (keyof T.ItemDraft)[]).filter((k) => patch[k] !== before[k]);
      update(itemId, patch);
      if (fields.length > 0) record(itemId, 'edited', { fields });
    },
    async moveItems(ids, building) {
      ids.forEach((itemId) => {
        const before = find(itemId);
        manage(before.building);
        update(itemId, { building });
        record(itemId, 'moved', { from: before.building, to: building });
      });
    },
    async deleteItems(doomed) {
      doomed.forEach((i) => manage(i.building));
      const ids = new Set(doomed.map((i) => i.id));
      items = items.filter((i) => !ids.has(i.id));
      claims.splice(0, claims.length, ...claims.filter((c) => !ids.has(c.itemId)));
    },
    async handOver(itemId, name, email, claimId) {
      const item = find(itemId);
      manage(item.building);
      if (item.status !== 'available') throw new Error('That item has already been handed over');
      if (name.trim().length < 2) throw new Error('Enter the name of the person picking it up');
      const at = now();
      const owner = email.trim().toLowerCase();
      const open = claims.filter((c) => c.itemId === itemId && (c.status === 'pending' || c.status === 'approved'));
      // Someone may walk in without mentioning their claim. It is still theirs.
      const own = open.find((c) => (claimId ? c.id === claimId : c.contact_email === owner));
      if (own?.mine) lost.forEach((l) => { if (l.mine && matchesFor(l).some((m) => m.item.id === itemId)) l.status = 'closed'; });
      pickups.set(itemId, { owner_name: name.trim(), owner_email: owner, created_at: at });
      update(itemId, { status: 'picked_up' });
      record(itemId, 'handed_over');
      open.forEach((c) => {
        c.status = c === own ? 'collected' : 'declined';
        c.decided_at = at;
        if (c !== own) c.staff_note = 'Someone else picked this up.';
      });
    },
    async undoHandOver(itemId) {
      manage(find(itemId).building);
      const at = pickups.get(itemId)?.created_at;
      claims.filter((c) => c.itemId === itemId && c.decided_at === at && (c.status === 'collected' || c.status === 'declined'))
        .forEach((c) => Object.assign(c, { status: 'pending', staff_note: null, decided_at: null }));
      pickups.delete(itemId);
      update(itemId, { status: 'available' });
      record(itemId, 'returned_to_desk');
    },
    claims: async () =>
      claims.filter((c) => c.status !== 'withdrawn').map((c) => ({ ...c, item: find(c.itemId) })).filter((c) => inScope(c.item.building)),
    async decideClaim(claimId, approve, note) {
      const claim = claims.find((c) => c.id === claimId);
      if (!claim) throw new Error('That claim is closed, or belongs to another building');
      manage(find(claim.itemId).building);
      if (approve && claims.some((c) => c.itemId === claim.itemId && c.status === 'approved' && c !== claim)) {
        throw new Error('Another claim on this item is already approved. Decline it first.');
      }
      claim.status = approve ? 'approved' : 'declined';
      claim.staff_note = note.trim() || null;
      claim.decided_at = now();
    },
    foundReports: async () => reports.filter((r) => inScope(r.building)).map((r) => ({ ...r })),
    async acceptReport(report, draft) {
      manage(report.building);
      const item = await this.logItem({
        ...draft, building: report.building, date_found: toDay(new Date(report.created_at)), specific_location: draft.specific_location || 'Front desk',
        photo_url: draft.sensitive ? null : report.photo_url, additional_notes: null,
      });
      reports.forEach((r) => r.id === report.id && (r.status = 'converted'));
      return item.id;
    },
    async dismissReport(reportId) {
      reports.forEach((r) => r.id === reportId && (r.status = 'dismissed'));
    },

    async overview(days, building) {
      await wait();
      const scope = items.filter((i) => inScope(i.building) && (!building || i.building === building));
      const from = addDays(today, 1 - days);
      const dayOf = (iso: string) => toDay(new Date(iso));
      const period = scope.filter((i) => dayOf(i.created_at) >= from);
      const returned = period.filter((i) => i.status === 'picked_up');
      const hours = returned.map((i) => (Date.parse(pickups.get(i.id)?.created_at ?? i.created_at) - Date.parse(i.created_at)) / 3_600_000).sort((a, b) => a - b);
      const shelf = scope.filter((i) => i.status === 'available');
      const tally = (key: 'building' | 'category'): T.Tally[] => {
        const rows = new Map<string, T.Tally>();
        period.forEach((i) => {
          const row = rows.get(i[key]) ?? { name: i[key], logged: 0, returned: 0 };
          row.logged++;
          if (i.status === 'picked_up') row.returned++;
          rows.set(i[key], row);
        });
        return [...rows.values()].sort((a, b) => b.logged - a.logged || a.name.localeCompare(b.name));
      };
      const waiting = (list: T.StaffItem[], key: 'building' | 'category') => {
        const rows = new Map<string, T.Overview['shelf'][number]>();
        list.forEach((i) => {
          const row = rows.get(i[key]) ?? { name: i[key], week: 0, older: 0, past: 0 };
          const age = daysBetween(i.date_found, today);
          row[age > campus.hold_days ? 'past' : age < 7 ? 'week' : 'older']++;
          rows.set(i[key], row);
        });
        const all = (r: T.Overview['shelf'][number]) => r.week + r.older + r.past;
        return [...rows.values()].sort((a, b) => all(b) - all(a) || a.name.localeCompare(b.name));
      };
      const mid = hours.length / 2;
      return {
        logged: period.length, returned: returned.length,
        median_hours: hours.length === 0 ? null : (hours[Math.floor(mid)] + hours[Math.ceil(mid) - 1]) / 2,
        on_shelf: shelf.length, past_hold: shelf.filter((i) => daysBetween(i.date_found, today) > campus.hold_days).length,
        needs_attention: shelf.filter((i) => (i.is_high_value || i.sensitive) && Date.now() - Date.parse(i.created_at) > 72 * 3_600_000).length,
        hold_days: campus.hold_days, open_alerts: lost.filter((l) => l.status === 'open').length,
        speed: { day: hours.filter((h) => h <= 24).length, week: hours.filter((h) => h > 24 && h <= 168).length, later: hours.filter((h) => h > 168).length },
        before: {
          logged: scope.filter((i) => { const day = dayOf(i.created_at); return day >= addDays(from, -days) && day < from; }).length,
          handed_back: scope.filter((i) => { const day = i.status === 'picked_up' ? dayOf(pickups.get(i.id)?.created_at ?? '') : ''; return day >= addDays(from, -days) && day < from; }).length,
        },
        shelf: waiting(shelf, building || role === 'building_manager' ? 'category' : 'building'),
        by_day: Array.from({ length: days }, (_, n) => {
          const day = addDays(from, n);
          return {
            day, logged: scope.filter((i) => dayOf(i.created_at) === day).length,
            returned: scope.filter((i) => i.status === 'picked_up' && dayOf(pickups.get(i.id)?.created_at ?? '') === day).length,
          };
        }),
        by_building: tally('building'), by_category: tally('category').slice(0, 8),
        unmet_searches: [...unmet].map(([term, times]) => ({ term, times })).sort((a, b) => b.times - a.times).slice(0, 8),
      };
    },

    async addBuilding(name) {
      if (buildings.some((b) => b.name.toLowerCase() === name.toLowerCase())) throw new Error('That already exists.');
      buildings = [...buildings, { id: id(), name, is_system: false, claim_hours: null }];
    },
    async deleteBuilding(buildingId) {
      const building = buildings.find((b) => b.id === buildingId);
      if (reports.some((r) => r.building === building?.name)) throw new Error('It is still in use, so it cannot be deleted.');
      buildings = buildings.filter((b) => b.id !== buildingId);
    },
    async saveHours(buildingId, hours) {
      buildings = buildings.map((b) => (b.id === buildingId ? { ...b, claim_hours: hours || null } : b));
    },
    async saveCampus(patch) {
      Object.assign(campus, patch);
    },
    invites: async () => [...invites],
    async invite(email, inviteRole, buildingId) {
      invites = [...invites.filter((i) => i.email !== email), { id: id(), email, role: inviteRole, building_id: buildingId }];
      return false;
    },
    async removeInvite(inviteId) {
      invites = invites.filter((i) => i.id !== inviteId);
    },
    async requestPilot() {
      await wait();
    },
  };
}
