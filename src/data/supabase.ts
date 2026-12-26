import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import { addDays, toDay } from '../lib/dates';
import type { Backend } from './backend';
import type * as T from './types';

const BUCKET = 'item-photos';
const PAGE = 40;
const STAFF_COLUMNS =
  'id, tag, description, category, building, specific_location, date_found, photo_url, additional_notes, status, sensitive, is_high_value, logged_by_name, created_at';

interface Result {
  data: unknown;
  error: { message: string; code?: string } | null;
}

/** Unwraps a reply. Our own database messages are written for people; the rest are translated. */
function take<Data>({ data, error }: Result): Data {
  if (!error) return data as Data;
  console.error(error);
  if (error.message.includes('row-level security') || error.message.startsWith('permission denied')) {
    throw new Error('Your role does not allow this.');
  }
  if (error.code === '23505') throw new Error('That already exists.');
  if (error.code === '23503') throw new Error('It is still in use, so it cannot be deleted.');
  if (error.code === 'P0001' || error.code === '42501') throw new Error(error.message);
  throw new Error('We could not reach the server. Please try again.');
}

export function supabaseBackend(url: string, key: string): Backend {
  const db = createClient(url, key);
  let session: T.Session | null = null;

  const me = (): T.Session => {
    if (!session) throw new Error('Your session has ended. Sign in again.');
    return session;
  };
  const rpc = async <Data = void>(name: string, args?: object): Promise<Data> => take<Data>(await db.rpc(name, args));

  async function call<Data>(name: string, body: object): Promise<Data> {
    const { data, error } = await db.functions.invoke(name, { body });
    if (error instanceof FunctionsHttpError) {
      const reply = await (error.context as Response).json().catch(() => null);
      throw new Error(reply?.error ?? 'Something went wrong. Please try again.');
    }
    if (error) throw new Error('We could not reach the server. Please try again.');
    return data as Data;
  }

  async function upload(file: File, folder: string): Promise<string> {
    const path = `${folder}/${crypto.randomUUID()}.jpg`;
    take(await db.storage.from(BUCKET).upload(path, file, { contentType: file.type }));
    return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function removePhotos(urls: (string | null)[]): Promise<void> {
    const marker = `/${BUCKET}/`;
    const paths = urls.filter((u): u is string => !!u?.includes(marker)).map((u) => decodeURIComponent(u.split(marker)[1]));
    if (paths.length === 0) return;
    const { error } = await db.storage.from(BUCKET).remove(paths);
    if (error) console.warn('Photo cleanup failed:', error.message);
  }

  /**
   * Works out who is signed in. A staff invitation decides the role; otherwise
   * the email domain decides the campus. The database checks both again before
   * it accepts the profile, so nothing here is a security decision.
   */
  async function resolve(): Promise<T.AuthState> {
    const user = (await db.auth.getSession()).data.session?.user;
    if (!user?.email) return { kind: 'signed-out' };
    const email = user.email.toLowerCase();

    interface Profile { role: T.Role; campus_slug: string | null; building_id: string | null }
    let profile = take<Profile | null>(
      await db.from('profiles').select('role, campus_slug, building_id').eq('user_id', user.id).maybeSingle(),
    );
    const invites = take<(Profile & { email: string })[]>(
      await db.from('staff_invites').select('email, role, campus_slug, building_id').ilike('email', email.replace(/[%_\\]/g, '\\$&')),
    );
    const invite = invites.find((i) => i.campus_slug === profile?.campus_slug) ?? invites[0];

    let wanted: Profile | null = null;
    if (invite && (invite.role !== profile?.role || invite.campus_slug !== profile?.campus_slug || invite.building_id !== profile?.building_id)) {
      wanted = { role: invite.role, campus_slug: invite.campus_slug, building_id: invite.building_id };
    } else if (!profile?.campus_slug) {
      const campus = take<{ slug: string } | null>(
        await db.from('campuses').select('slug').eq('status', 'active').contains('allowed_domains', [email.split('@')[1]]).limit(1).maybeSingle(),
      );
      if (campus) wanted = { role: 'student', campus_slug: campus.slug, building_id: null };
    }
    if (wanted) {
      take(await db.from('profiles').upsert({ user_id: user.id, ...wanted }, { onConflict: 'user_id' }));
      profile = wanted;
    }
    if (!profile?.campus_slug) return { kind: 'no-campus', email };

    const campus = take<T.Campus>(
      await db.from('campuses').select('slug, name, contact_email, hold_days, policy_note').eq('slug', profile.campus_slug).single(),
    );
    const building = profile.building_id
      ? take<T.Building | null>(await db.from('buildings').select('id, name, is_system, claim_hours').eq('id', profile.building_id).maybeSingle())
      : null;
    const name = String(user.user_metadata?.full_name || email.split('@')[0]);
    session = { userId: user.id, email, name, role: profile.role, campus, building };
    return { kind: 'ready', session };
  }

  const staffItems = () => db.from('items').select(STAFF_COLUMNS, { count: 'exact' }).eq('campus_slug', me().campus.slug);

  return {
    isDemo: false,

    auth: {
      current: resolve,
      onChange(callback) {
        // Deferred: supabase-js holds a lock while it calls back, and callback() queries it again.
        const { data } = db.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(callback, 0);
        });
        return () => data.subscription.unsubscribe();
      },
      async withGoogle() {
        const { error } = await db.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: `${location.origin}/app`, queryParams: { prompt: 'select_account' } },
        });
        if (error) throw new Error(error.message);
      },
      async withPassword(email, password) {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
      },
      async sendReset(email) {
        const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` });
        if (error) throw new Error(error.message);
      },
      async openEmailLink() {
        const params = new URLSearchParams(location.search);
        const token = params.get('token_hash');
        if (token) {
          const type = params.get('type') === 'invite' ? 'invite' : 'recovery';
          const { error } = await db.auth.verifyOtp({ token_hash: token, type });
          if (error) return false;
        }
        // Links that carry ?code= or #access_token are read by the client itself on load.
        return !!(await db.auth.getSession()).data.session;
      },
      async setPassword(password) {
        const { error } = await db.auth.updateUser({ password });
        if (error) throw new Error(error.message);
      },
      async signOut() {
        session = null;
        await db.auth.signOut();
      },
    },

    async buildings() {
      return take(await db.from('buildings').select('id, name, is_system, claim_hours').eq('campus_slug', me().campus.slug).order('is_system').order('name'));
    },
    async categories() {
      return take(await db.from('categories').select('name, is_high_value, is_sensitive').eq('campus_slug', me().campus.slug).order('name'));
    },

    search: (q, submitted) =>
      rpc('search_items', { p_query: q.text, p_category: q.category || null, p_building: q.building || null, p_log: submitted }),
    item: async (id) => (await rpc<T.PublicItem[]>('get_item', { p_id: id }))[0] ?? null,
    lostReports: () => rpc('my_lost_reports'),
    addLostReport: async (d) => {
      await rpc('create_lost_report', { p_description: d.description, p_category: d.category, p_last_seen: d.last_seen, p_lost_on: d.lost_on });
    },
    closeLostReport: (id) => rpc('close_lost_report', { p_id: id }),
    markMatch: (report, item, state) => rpc('mark_match', { p_report: report, p_item: item, p_state: state }),
    myClaims: () => rpc('my_claims'),
    submitClaim: async (item, proof) => {
      await rpc('submit_claim', { p_item: item, p_proof: proof });
    },
    withdrawClaim: (id) => rpc('withdraw_claim', { p_claim: id }),
    async reportFound(photo, buildingId, description, note) {
      const photoUrl = await upload(photo, `found-reports/${me().campus.slug}`);
      await call('submit-found-report', { building_id: buildingId, photo_url: photoUrl, description, note });
    },

    async inventory({ view, building, text, page }) {
      let query = staffItems().eq('status', view === 'picked_up' ? 'picked_up' : 'available');
      if (view === 'attention') {
        query = query.or('is_high_value.eq.true,sensitive.eq.true').lt('created_at', new Date(Date.now() - 72 * 3_600_000).toISOString());
      }
      if (view === 'past_hold') query = query.lt('date_found', addDays(toDay(), -me().campus.hold_days));
      if (building) query = query.eq('building', building);
      if (text?.trim()) {
        const pattern = `"%${text.trim().replace(/[%_\\]/g, '\\$&').replace(/["\\]/g, '\\$&')}%"`;
        query = query.or(['description', 'category', 'specific_location', 'additional_notes', 'tag'].map((c) => `${c}.ilike.${pattern}`).join(','));
      }
      const reply = await query.order('created_at', { ascending: view !== 'available' && view !== 'picked_up' }).range(page * PAGE, page * PAGE + PAGE - 1);
      return { items: take<T.StaffItem[]>(reply), total: reply.count ?? 0 };
    },
    async allItems(building) {
      const all: T.StaffItem[] = [];
      for (let from = 0; ; from += 1000) {
        let query = staffItems();
        if (building) query = query.eq('building', building);
        const rows = take<T.StaffItem[]>(await query.order('created_at', { ascending: false }).order('id').range(from, from + 999));
        all.push(...rows);
        if (rows.length < 1000) return all;
      }
    },
    staffItem: async (id) => take(await staffItems().eq('id', id).maybeSingle()),
    history: async (id) =>
      take(await db.from('item_events').select('id, kind, actor_name, detail, created_at').eq('item_id', id).order('id', { ascending: false })),
    pickup: async (id) =>
      take(await db.from('pickups').select('owner_name, owner_email, created_at').eq('item_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle()),
    seekers: (id) => rpc('people_looking_for', { p_item: id }),
    uploadPhoto: (photo) => upload(photo, `${me().campus.slug}/items`),
    deletePhoto: (photoUrl) => removePhotos([photoUrl]),
    readsPhotos: import.meta.env.VITE_PHOTO_SUGGESTIONS === 'on',
    suggest: (photoUrl) => call('analyze-image', { imageUrl: photoUrl }),
    async logItem(draft) {
      const row = { ...draft, campus_slug: me().campus.slug, logged_by_name: me().name };
      return take(await db.from('items').insert(row).select(STAFF_COLUMNS).single());
    },
    async saveItem(id, patch) {
      take(await db.from('items').update(patch).eq('id', id));
    },
    async moveItems(ids, building) {
      take(await db.from('items').update({ building }).in('id', ids));
    },
    async deleteItems(items) {
      take(await db.from('items').delete().in('id', items.map((i) => i.id)));
      await removePhotos(items.map((i) => i.photo_url));
    },
    handOver: (item, name, email, claim) =>
      rpc('hand_over_item', { p_item: item, p_owner_name: name, p_owner_email: email, p_claim: claim ?? null }),
    undoHandOver: (item) => rpc('undo_hand_over', { p_item: item }),
    claims: async () =>
      take(
        await db.from('claims')
          .select(`id, status, proof, staff_note, contact_name, contact_email, created_at, decided_at, reported_lost_at, other_claims, item:items(${STAFF_COLUMNS})`)
          .eq('campus_slug', me().campus.slug).neq('status', 'withdrawn').order('created_at', { ascending: false }).limit(200),
      ),
    decideClaim: (id, approve, note) => rpc('decide_claim', { p_claim: id, p_approve: approve, p_note: note }),
    async foundReports() {
      const rows = take<(Omit<T.FoundReport, 'building'> & { building: { name: string } | null })[]>(
        await db.from('found_item_reports')
          .select('id, photo_url, description, note, status, ai_description, ai_category, ai_high_value, ai_sensitive, created_at, building:buildings(name)')
          .eq('campus_slug', me().campus.slug).order('created_at', { ascending: false }).limit(200),
      );
      return rows.map((r) => ({ ...r, building: r.building?.name ?? 'Unknown building' }));
    },
    async acceptReport(report, d) {
      const id = await rpc<string>('accept_found_report', {
        p_report: report.id, p_description: d.description, p_category: d.category,
        p_location: d.specific_location, p_high_value: d.is_high_value, p_sensitive: d.sensitive,
      });
      if (d.sensitive) await removePhotos([report.photo_url]);
      return id;
    },
    async dismissReport(id) {
      take(await db.from('found_item_reports').update({ status: 'dismissed', reviewed_by_user_id: me().userId, reviewed_at: new Date().toISOString() }).eq('id', id));
    },
    overview: (days, building) => rpc('campus_overview', { p_days: days, p_building: building ?? null }),

    async addBuilding(name) {
      take(await db.from('buildings').insert({ name, campus_slug: me().campus.slug }));
    },
    async deleteBuilding(id) {
      take(await db.from('buildings').delete().eq('id', id));
    },
    async saveHours(id, hours) {
      take(await db.from('buildings').update({ claim_hours: hours || null }).eq('id', id));
    },
    async saveCampus(patch) {
      take(await db.from('campuses').update(patch).eq('slug', me().campus.slug));
    },
    invites: async () =>
      take(await db.from('staff_invites').select('id, email, role, building_id').eq('campus_slug', me().campus.slug).order('email')),
    invite: async (email, role, buildingId) => (await call<{ emailed: boolean }>('invite-staff', { email, role, building_id: buildingId })).emailed,
    async removeInvite(id) {
      take(await db.from('staff_invites').delete().eq('id', id));
    },

    async requestPilot(r) {
      const id = crypto.randomUUID();
      take(
        await db.from('campus_requests').insert({
          id, contact_name: r.name, contact_email: r.email.toLowerCase(), university_name: r.university,
          location_count: r.locations || null, notes: r.notes || null,
        }),
      );
      // The request is saved. A failed notification should not look like a failed request.
      await call('notify-pilot-request', { id }).catch(console.warn);
    },
  };
}
