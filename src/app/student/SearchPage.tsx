import { Bell, ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { PublicItem } from '../../data/types';
import { addDays, toDay } from '../../lib/dates';
import { placeName, plural } from '../../lib/display';
import { GOOD_MATCH } from '../../lib/match';
import { useKept } from '../../lib/place';
import { useLoad } from '../../lib/useLoad';
import { useTyped } from '../../lib/useTyped';
import { usePhone } from '../../lib/usePhone';
import { cx, LoadError, Spinner } from '../../ui';
import { BigTag, TagGrid } from '../../ui/TagCard';
import { useSession } from '../session';
import { AlertDialog } from './AlertDialog';
import { PICTURED } from '../../data/kinds';
import type { Mine } from './StudentLayout';

const FIRST_PAGE = 4;
const MORE = 8;
const WHEN: [days: string, label: string][] = [['', 'Not sure'], ['0', 'Today'], ['1', 'Since yesterday'], ['3', 'Last 3 days'], ['7', 'Last week'], ['31', 'Last month']];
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
  const lost = params.get('lost') ?? '';
  const [alerting, setAlerting] = useState(false);
  const [shown, setShown] = useKept('shown', FIRST_PAGE);
  const submitted = useRef(false);
  const phone = usePhone();
  const [filtering, setFiltering] = useState(false);

  const change = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next, { replace: true });
    setShown(FIRST_PAGE);
  };
  const [draft, setDraft] = useTyped(text, (q) => change({ q, kind: '' }));

  const { data: options } = useLoad(async () => {
    const [categories, buildings] = await Promise.all([backend.categories(), backend.buildings()]);
    return { categories, buildings };
  }, campus.slug);
  const results = useLoad(async () => {
    const log = submitted.current;
    submitted.current = false;
    const found = await backend.search({ text, category, building }, log);
    // A thing cannot have been handed in before it was lost.
    const from = /^\d+$/.test(lost) ? addDays(toDay(), -Number(lost)) : '';
    return { asked: text, narrowed: !!(category || building || from), items: found.filter((i) => i.date_found >= from) };
  }, `${text}|${category}|${building}|${lost}`);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    submitted.current = true;
    if (draft === text) void results.reload();
    else change({ q: draft, kind: '' });
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const items = results.data?.items ?? [];
  const asked = results.data?.asked.trim() ?? '';
  const good = items.filter((i) => i.score >= GOOD_MATCH);
  const maybe = items.filter((i) => i.score < GOOD_MATCH);
  const narrowed = !!results.data?.narrowed;
  const best = asked ? good[0] : undefined;
  const tiles = PICTURED.filter(([name]) => options?.categories.some((c) => c.name === name)).slice(0, 8);
  const others = options?.categories.filter((c) => !tiles.some(([name]) => name === c.name)) ?? [];
  const pick = (name: string) => change({ kind: category === name ? '' : name });
  const to = (item: PublicItem) => `/${campus.slug}/item/${item.id}`;

  const clear = () => { setDraft(''); change({ q: '' }); };
  // On a phone the desk, the date and the kind wait behind one word, which says what is set.
  const set = [category, building && placeName(building), WHEN.find(([days]) => days && days === lost)?.[1]].filter(Boolean).join(', ');
  const small = (
    <form onSubmit={submit} role="search" className="mt-4">
      <div className="flex items-center rounded-xl border border-line-strong bg-card p-1.5 pl-4 focus-within:border-link">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Describe the item or type its tag number" enterKeyHint="search" maxLength={200} placeholder="Black headphones" className="min-h-[44px] w-full min-w-0 flex-1 bg-transparent text-lg outline-none" />
        {draft && <button type="button" aria-label="Clear" onClick={clear} className="grid h-11 w-10 shrink-0 place-items-center text-ink-faint"><X className="h-5 w-5" /></button>}
        <button aria-label="Search" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-accent text-on-accent"><Search className="h-5 w-5" /></button>
      </div>
      <button type="button" aria-expanded={filtering} onClick={() => setFiltering(!filtering)} className="mt-1 flex min-h-[44px] max-w-full items-center gap-2 text-ink-soft">
        <SlidersHorizontal className="h-4 w-4 shrink-0" /><span className={cx('truncate', set && 'font-semibold text-ink')}>{set || 'Filter'}</span>
      </button>
      {filtering && (
        <div className="space-y-2 pb-2">
          <select aria-label="Kind of item" className="input" value={category} onChange={(e) => change({ kind: e.target.value })}>
            <option value="">Any kind</option>
            {options?.categories.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
          <select aria-label="Desk that has it" className="input" value={building} onChange={(e) => change({ at: e.target.value })}>
            <option value="">Any desk</option>
            {options?.buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
          </select>
          <select aria-label="When you lost it" className="input" value={lost} onChange={(e) => change({ lost: e.target.value })}>
            {WHEN.map(([days, label]) => <option key={days} value={days}>{days ? label : 'Lost any time'}</option>)}
          </select>
        </div>
      )}
    </form>
  );

  return (
    <>
      <section className="pt-6 sm:pt-9">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h1 className="shout text-4xl sm:text-5xl">What did you lose?</h1>
          {phone ? small : <div className="mt-4 drop-shadow-[0_2px_6px_rgb(16_27_45/.12)] md:mt-6"><form onSubmit={submit} role="search" className="tag-wide grid grid-cols-2 rounded-b-xl md:mt-7 md:grid-cols-[1.7fr_1fr_1fr_auto] md:rounded-r-xl">
            <Cell label="Describe it" className="col-span-2 pt-3 md:col-span-1 md:pl-10 md:pt-4">
              {(look) => (
                <div className="flex items-center">
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Describe the item or type its tag number" enterKeyHint="search" maxLength={200} placeholder="Black headphones" className={cx(look, 'placeholder:font-medium')} />
                  {draft && <button type="button" aria-label="Clear" onClick={clear} className="-my-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-shelf"><X className="h-5 w-5" /></button>}
                </div>
              )}
            </Cell>
            <Cell label="Desk" pick className="border-t border-line-strong md:border-l md:border-t-0">
              {(look) => (
                <select aria-label="Desk that has it" className={look} value={building} onChange={(e) => change({ at: e.target.value })}>
                  <option value="">Any desk</option>
                  {options?.buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
                </select>
              )}
            </Cell>
            <Cell label="Lost" pick className="border-l border-t border-line-strong md:border-t-0">
              {(look) => (
                <select aria-label="When you lost it" className={look} value={lost} onChange={(e) => change({ lost: e.target.value })}>
                  {WHEN.map(([days, label]) => <option key={days} value={days}>{label}</option>)}
                </select>
              )}
            </Cell>
            <button className="col-span-2 min-h-[52px] bg-accent px-10 font-display text-xl font-bold text-on-accent transition-colors hover:bg-accent-soft focus-visible:-outline-offset-4 focus-visible:outline-ink md:col-span-1">Search</button>
          </form></div>}

          {!phone && !text && tiles.length > 0 && (
            <div role="group" aria-label="Kind of item" className="mt-3 grid grid-cols-4 gap-x-1 sm:mt-4 sm:grid-cols-8">
              {tiles.map(([name, label, picture]) => (
                <button key={name} aria-pressed={category === name} onClick={() => pick(name)}
                  className={cx('group flex flex-col items-center gap-1.5 rounded-xl px-1 pb-2 pt-2 text-sm font-semibold transition-colors', category === name ? 'bg-deep text-on-deep' : 'hover:bg-card')}>
                  <img src={picture} alt="" className="h-11 w-11 object-contain transition-transform duration-200 group-hover:-translate-y-1 sm:h-14 sm:w-14" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6 sm:pt-7">
        {results.error && !results.data && <LoadError message={results.error} retry={results.reload} />}
        {!results.data && results.loading && <Spinner label="Searching" />}
        {results.data && (
          <div className={cx('transition-opacity', results.loading && 'opacity-60')} aria-busy={results.loading}>
            <p role="status" className="sr-only">{plural(items.length, 'item')} found</p>
            {best && (
              <section className="mb-6">
                <h2 className="mb-2 text-lg font-bold md:mb-4 md:text-2xl">Closest match</h2>
                <BigTag item={best} to={to(best)} />
              </section>
            )}
            {asked && good.length > 1 && <Group title="These could be it too" items={good.slice(1, shown + 1)} campus={campus.slug} />}
            {asked && maybe.length > 0 && <Group title={good.length ? 'Less likely' : 'Nothing exact, but these are close'} items={maybe.slice(0, good.length ? 4 : shown)} campus={campus.slug} />}
            {!asked && items.length > 0 && (
              <Group title={narrowed ? plural(items.length, 'item') : 'Newest'} items={items.slice(0, shown)} campus={campus.slug}
                aside={!phone && others.length > 0 && (
                  <select aria-label="Other kinds of item" className="input !w-auto" value={others.some((c) => c.name === category) ? category : ''} onChange={(e) => change({ kind: e.target.value })}>
                    <option value="">Other kinds</option>
                    {others.map((c) => <option key={c.name}>{c.name}</option>)}
                  </select>
                )} />
            )}
            {!asked && items.length > shown && <button className="btn-quiet mx-auto mb-6 flex" onClick={() => setShown(shown + MORE)}>Show more</button>}
            <NotHere asked={asked} none={items.length === 0} narrowed={!!(building || lost)} onAlert={() => setAlerting(true)} />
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

/** One ruled box on the tag: a small label with a large answer. */
function Cell({ label, className, pick, children }: { label: string; className?: string; pick?: boolean; children: (look: string) => ReactNode }) {
  return (
    <div className={cx('relative min-w-0 px-4 py-2.5 focus-within:bg-link-wash md:px-6 md:py-4', className)}>
      <span aria-hidden="true" className="block text-sm text-ink-soft">{label}</span>
      {children('block min-h-[36px] w-full min-w-0 appearance-none truncate bg-transparent pr-6 font-display text-xl font-bold text-ink outline-none md:text-2xl')}
      {pick && <ChevronDown aria-hidden="true" className="pointer-events-none absolute bottom-4 right-3 h-5 w-5 md:bottom-6 md:right-4" />}
    </div>
  );
}

function Group({ title, aside, items, campus }: { title: string; aside?: ReactNode; items: PublicItem[]; campus: string }) {
  if (items.length === 0) return null;
  return (
    <section className="mb-6">
      <div className="flex items-center justify-between gap-3 md:mb-3 md:min-h-[44px]"><h2 className="text-lg font-bold md:text-2xl">{title}</h2>{aside}</div>
      <TagGrid items={items} campus={campus} />
    </section>
  );
}

function NotHere({ asked, none, narrowed, onAlert }: { asked: string; none: boolean; narrowed: boolean; onAlert: () => void }) {
  const title = none ? (narrowed ? 'Nothing at this desk or date' : 'No match yet') : asked ? 'None of these?' : 'Not here?';
  const phone = usePhone();
  if (phone && !none) {
    return (
      <section className="flex items-center justify-between gap-4 border-t border-line-strong/60 pt-4">
        <h2 className="text-lg font-bold">{title}</h2>
        <button className="btn-quiet" onClick={onAlert}><Bell className="h-4 w-4" /> Watch for it</button>
      </section>
    );
  }
  return (
    <section className="panel flex flex-col items-start gap-4 p-4 sm:flex-row sm:items-center">
      <div className="flex-1">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="mt-1 max-w-prose text-ink-soft">{none && narrowed ? 'Try any desk or any date, or watch for it.' : 'Matches will show under My items. We do not send emails.'}</p>
      </div>
      <button className="btn-primary w-full sm:w-auto" onClick={onAlert}><Bell className="h-4 w-4" /> Watch for it</button>
    </section>
  );
}
