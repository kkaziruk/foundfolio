import { Bell, Search, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { PublicItem } from '../../data/types';
import { placeName, plural } from '../../lib/display';
import { GOOD_MATCH } from '../../lib/match';
import { useLoad } from '../../lib/useLoad';
import { useTyped } from '../../lib/useTyped';
import { cx, LoadError, Spinner } from '../../ui';
import { TagGrid } from '../../ui/TagCard';
import { useSession } from '../session';
import { AlertDialog } from './AlertDialog';
import type { Mine } from './StudentLayout';

const FIRST_PAGE = 24;
// Fetched ahead, so opening the first result is instant.
void import('./ItemPage');

export default function SearchPage() {
  const backend = useBackend();
  const { campus } = useSession();
  const { reload: reloadMine } = useOutletContext<Mine>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const text = params.get('q') ?? '';
  const category = params.get('kind') ?? '';
  const building = params.get('at') ?? '';
  const [alerting, setAlerting] = useState(false);
  const [shown, setShown] = useState(FIRST_PAGE);
  const submitted = useRef(false);

  const change = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next, { replace: true });
    setShown(FIRST_PAGE);
  };
  const [draft, setDraft] = useTyped(text, (q) => change({ q }));

  const { data: options } = useLoad(async () => {
    const [categories, buildings] = await Promise.all([backend.categories(), backend.buildings()]);
    return { categories, buildings };
  }, campus.slug);
  const results = useLoad(async () => {
    const log = submitted.current;
    submitted.current = false;
    return { asked: text, items: await backend.search({ text, category, building }, log) };
  }, `${text}|${category}|${building}`);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    submitted.current = true;
    if (draft === text) void results.reload();
    else change({ q: draft });
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const items = results.data?.items ?? [];
  const asked = results.data?.asked.trim() ?? '';
  const good = items.filter((i) => i.score >= GOOD_MATCH);
  const maybe = items.filter((i) => i.score < GOOD_MATCH);
  const select = 'min-h-[44px] w-full rounded-lg border border-white/35 bg-brand-700 px-3 text-base text-white hover:border-white/70 focus-visible:outline-gold-400 sm:w-auto';

  return (
    <>
      <section className="bg-brand-600 px-4 pb-8 pt-9 text-white sm:px-6 sm:pb-10 sm:pt-12">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold sm:text-5xl">What did you lose?</h1>
          <form onSubmit={submit} role="search" className="mt-5 flex items-center gap-2 rounded-xl bg-white p-1.5 focus-within:ring-4 focus-within:ring-gold-400">
            <Search className="ml-2.5 h-5 w-5 shrink-0 text-ink-faint" />
            <input
              value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Describe the item or type its tag number" enterKeyHint="search" maxLength={200}
              placeholder="Black Sony headphones" className="h-12 min-w-0 flex-1 bg-transparent text-lg text-ink outline-none"
            />
            {draft && <button type="button" aria-label="Clear" onClick={() => { setDraft(''); change({ q: '' }); }} className="grid h-11 w-9 place-items-center rounded-lg text-ink-soft hover:bg-shelf"><X className="h-5 w-5" /></button>}
            <button className="btn-gold h-12 px-5 sm:px-7">Search</button>
          </form>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
            <select aria-label="Kind of item" className={select} value={category} onChange={(e) => change({ kind: e.target.value })}>
              <option value="">Any kind of item</option>
              {options?.categories.map((c) => <option key={c.name}>{c.name}</option>)}
            </select>
            <select aria-label="Building" className={select} value={building} onChange={(e) => change({ at: e.target.value })}>
              <option value="">Any building</option>
              {options?.buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
            </select>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        {results.error && !results.data && <LoadError message={results.error} retry={results.reload} />}
        {!results.data && results.loading && <Spinner label="Looking" />}
        {results.data && (
          <div className={cx('transition-opacity', results.loading && 'opacity-60')} aria-busy={results.loading}>
            <p role="status" className="sr-only">{plural(items.length, 'item')} found</p>
            {!asked && items.length > 0 && <Group title="Turned in lately" note={plural(items.length, 'item')} items={items.slice(0, shown)} campus={campus.slug} />}
            {asked && good.length > 0 && <Group title={good.length === 1 ? 'This looks right' : 'These look right'} items={good.slice(0, shown)} campus={campus.slug} />}
            {asked && maybe.length > 0 && <Group title={good.length ? 'Less likely' : 'Nothing exact, but these are close'} items={maybe.slice(0, Math.max(0, shown - good.length))} campus={campus.slug} />}
            {items.length > shown && <button className="btn-quiet mx-auto mb-10 flex" onClick={() => setShown(shown + FIRST_PAGE)}>Show more</button>}
            <NotHere asked={asked} none={items.length === 0} onAlert={() => setAlerting(true)} />
          </div>
        )}
      </div>
      {alerting && (
        <AlertDialog description={draft.trim()} category={category} onClose={() => setAlerting(false)}
          onSaved={() => { void reloadMine(); navigate(`/${campus.slug}/mine`); }} />
      )}
    </>
  );
}

function Group({ title, note, items, campus }: { title: string; note?: string; items: PublicItem[]; campus: string }) {
  if (items.length === 0) return null;
  return (
    <section className="mb-10">
      <div className="mb-4 flex items-baseline gap-3"><h2 className="text-2xl font-semibold">{title}</h2>{note && <span className="text-ink-soft">{note}</span>}</div>
      <TagGrid items={items} campus={campus} />
    </section>
  );
}

function NotHere({ asked, none, onAlert }: { asked: string; none: boolean; onAlert: () => void }) {
  return (
    <section className="panel flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
      <div className="flex-1">
        <h2 className="text-xl font-semibold">{none ? 'Nobody has turned that in yet' : asked ? 'None of these?' : 'Not here?'}</h2>
        <p className="mt-1 max-w-prose text-ink-soft">Most things take a day or two to reach a desk. Describe yours once and we will compare it with everything that comes in.</p>
      </div>
      <button className="btn-primary w-full sm:w-auto" onClick={onAlert}><Bell className="h-4 w-4" /> Tell me when it turns up</button>
    </section>
  );
}
