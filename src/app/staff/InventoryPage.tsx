import { Check, Download, LayoutGrid, List, Search } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { InventoryView, StaffItem } from '../../data/types';
import { download, toCsv } from '../../lib/csv';
import { toDay } from '../../lib/dates';
import { placeName, plural, when } from '../../lib/display';
import { useAction, useLoad } from '../../lib/useLoad';
import { useTyped } from '../../lib/useTyped';
import { usePhone } from '../../lib/usePhone';
import { Chip, Confirm, cx, Empty, ItemPicture, LoadError, Notice, Spinner, useToast } from '../../ui';
import { useSession } from '../session';
import { ItemDrawer } from './ItemDrawer';
import { MoveDialog } from './MoveDialog';
import { PageTitle, useCanManage, useDesk } from './StaffLayout';

const PAGE = 40;
const VIEWS: [InventoryView, string, ('on_shelf' | 'needs_attention' | 'past_hold')?][] = [
  ['available', 'On the shelf', 'on_shelf'], ['attention', 'Needs attention', 'needs_attention'], ['past_hold', 'Past', 'past_hold'], ['picked_up', 'Handed over'],
];
type Look = 'shelf' | 'list';
const EMPTY: Record<InventoryView, [string, string]> = {
  available: ['The shelf is empty', 'Items you log will appear here.'],
  attention: ['Nothing needs attention', 'Valuable and private items show here after 3 days on the shelf.'],
  past_hold: ['Nothing here', 'Items kept longer than your campus allows are listed here.'],
  picked_up: ['Nothing handed over yet', 'Items stay here as a record once they are picked up.'],
};

export default function InventoryPage() {
  const backend = useBackend();
  const toast = useToast();
  const { building: mine, campus } = useSession();
  const { buildings, reload: reloadDesk } = useDesk();
  const canManage = useCanManage();
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') ?? 'available') as InventoryView;
  // Managers start at their own building and can still look across campus.
  const place = params.get('at') ?? mine?.name ?? 'all';
  const text = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 0);
  const open = params.get('item');
  const [picked, setPicked] = useState<Map<string, StaffItem>>(new Map());
  const [dialog, setDialog] = useState<'' | 'move' | 'delete'>('');
  const [look, setLook] = useState<Look>(() => (localStorage.getItem('foundfolio.items') === 'list' ? 'list' : 'shelf'));
  const { busy, error: actionError, run, setError } = useAction();

  // A phone always lists the items, and shows the boxes to tick only when asked.
  const phone = usePhone();
  const [selecting, setSelecting] = useState(false);
  const shape = phone ? 'list' : look;
  const picking = !phone || selecting;
  const name = (value: InventoryView) => (value === 'past_hold' ? `Past ${campus.hold_days} days` : VIEWS.find(([v]) => v === value)![1]);

  const building = place === 'all' ? undefined : place;
  const list = useLoad(() => backend.inventory({ view, building, text, page }), [view, place, text, page].join('|'));
  const counts = useLoad(() => backend.overview(7, building), place);

  const change = (patch: Record<string, string>) => {
    setParams((before) => {
      const next = new URLSearchParams(before);
      if (!('item' in patch) && !('page' in patch)) next.delete('page');
      Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
      return next;
    }, { replace: !('item' in patch) });
    if (!('item' in patch)) setPicked(new Map());
  };
  const [draft, setDraft] = useTyped(text, (q) => change({ q }));

  const refresh = async () => {
    await Promise.all([list.reload(), counts.reload(), reloadDesk()]);
  };
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const choices = [...picked.values()];
  const manageable = items.filter((i) => canManage(i.building));

  const exportCsv = () => run(async () => {
    const all = await backend.allItems(building);
    download(`foundfolio-${campus.slug}-${toDay()}.csv`, toCsv(all, [
      ['tag', 'Tag'], ['description', 'Description'], ['category', 'Category'], ['building', 'Building'], ['specific_location', 'Where found'],
      ['date_found', 'Date found'], ['status', 'Status'], ['is_high_value', 'Valuable'], ['sensitive', 'Private'], ['additional_notes', 'Notes'],
      ['logged_by_name', 'Logged by'], ['created_at', 'Logged at'],
    ]), 'text/csv;charset=utf-8');
    toast(`Saved ${plural(all.length, 'item')} to your downloads`);
  });
  const remove = async () => {
    if (await run(() => backend.deleteItems(choices))) {
      toast(`Deleted ${plural(choices.length, 'item')}`);
      setPicked(new Map());
      setDialog('');
      await refresh();
    }
  };

  return (
    <>
      <PageTitle aside={<button className="btn-text ml-auto" disabled={busy} onClick={exportCsv}><Download className="h-4 w-4" /><span className="max-md:sr-only">Download list</span></button>}>Items</PageTitle>
      {!phone && <div role="group" aria-label="Which items" className="grid grid-cols-4 gap-2 sm:gap-3">
        {VIEWS.map(([value, , total]) => (
          <button key={value} aria-pressed={value === view} onClick={() => change({ view: value === 'available' ? '' : value })}
            className={cx('flex flex-col rounded-xl border px-3 py-2.5 text-left transition-colors sm:px-4 sm:py-3', value === view ? 'border-deep bg-deep text-on-deep' : 'border-line bg-card hover:border-ink-faint')}>
            <span className="flex h-8 items-center font-display text-2xl font-bold tabular-nums sm:text-3xl">
              {total ? counts.data?.[total].toLocaleString('en-US') ?? <span className="opacity-30">0</span> : <Check className="h-6 w-6" />}
            </span>
            <span className="block text-[13px] font-semibold leading-tight sm:text-[15px]">{name(value)}</span>
          </button>
        ))}
      </div>}
      <div className="flex md:mt-3 flex-col gap-2 md:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input className="input !pl-9" aria-label="Search items" placeholder="Description, tag, spot or notes" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2 md:contents">
        {phone && (
          <select className="input" aria-label="Which items" value={view} onChange={(e) => change({ view: e.target.value === 'available' ? '' : e.target.value })}>
            {VIEWS.map(([value, , total]) => <option key={value} value={value}>{name(value)}{total && counts.data && ` (${counts.data[total]})`}</option>)}
          </select>
        )}
        <select className="input md:!w-60" aria-label="Building" value={place} onChange={(e) => change({ at: e.target.value })}>
          <option value="all">All buildings</option>
          {buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
        </select>
        </div>
      </div>
      {actionError && !dialog && <div className="mt-3"><Notice>{actionError}</Notice></div>}

      <div className="my-1.5 flex min-h-[48px] flex-wrap items-center gap-x-4 gap-y-1">
        {picking && manageable.length > 0 && (
          <label className="flex min-h-[44px] items-center gap-3 pl-1 font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-link" checked={manageable.every((i) => picked.has(i.id))}
              onChange={(e) => setPicked(e.target.checked ? new Map(manageable.map((i) => [i.id, i])) : new Map())} />
            {picked.size > 0 ? `${picked.size} selected` : 'Select all'}
          </label>
        )}
        {picked.size > 0 ? (
          <div className="flex gap-2">
            {view !== 'picked_up' && <button className="btn-quiet" onClick={() => { setError(''); setDialog('move'); }}>Move</button>}
            <button className="btn-danger" onClick={() => { setError(''); setDialog('delete'); }}>Delete</button>
          </div>
        ) : list.data && <span className="text-ink-soft">{plural(total, 'item')}{view === 'attention' && total > 0 && ', valuable or private, here over 3 days'}</span>}
        {phone && manageable.length > 0 && <button className="btn-text ml-auto" onClick={() => { setSelecting(!selecting); setPicked(new Map()); }}>{selecting ? 'Done' : 'Select'}</button>}
        <div role="group" aria-label="Show as" className="ml-auto hidden md:flex">
          {([['shelf', 'Pictures', LayoutGrid], ['list', 'List', List]] as const).map(([value, label, Icon]) => (
            <button key={value} aria-label={label} title={label} aria-pressed={look === value} onClick={() => { setLook(value); localStorage.setItem('foundfolio.items', value); }}
              className={cx('grid h-11 w-11 place-items-center rounded-lg', look === value ? 'text-ink' : 'text-ink-faint/60 hover:text-ink')}><Icon className="h-5 w-5" /></button>
          ))}
        </div>
      </div>

      {list.error && !list.data && <div className="mt-4"><LoadError message={list.error} retry={list.reload} /></div>}
      {!list.data && list.loading && <Spinner />}
      {list.data && items.length === 0 && (text
        ? <Empty title={`Nothing matches “${text}”`}>Try fewer words, or look in all buildings.</Empty>
        : <Empty title={EMPTY[view][0]}>{EMPTY[view][1]}</Empty>)}
      {items.length > 0 && (
        <ul className={cx('transition-opacity', list.loading && 'opacity-60', shape === 'list' ? 'divide-y divide-line-strong/60 md:panel md:divide-line md:overflow-hidden' : 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5')}>
          {items.map((item) => (
            <Row key={item.id} item={item} look={shape} picking={picking} picked={picked.has(item.id)} canPick={canManage(item.building)} onOpen={() => change({ item: item.id })}
              onPick={(on) => setPicked((before) => {
                const next = new Map(before);
                if (on) next.set(item.id, item);
                else next.delete(item.id);
                return next;
              })} />
          ))}
        </ul>
      )}
      {total > PAGE && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-4">
          <button className="btn-quiet" disabled={page === 0} onClick={() => change({ page: page > 1 ? String(page - 1) : '' })}>Newer</button>
          <span className="tabular-nums text-ink-soft">{page * PAGE + 1} to {Math.min(total, (page + 1) * PAGE)} of {total.toLocaleString('en-US')}</span>
          <button className="btn-quiet" disabled={(page + 1) * PAGE >= total} onClick={() => change({ page: String(page + 1) })}>Older</button>
        </nav>
      )}

      {open && <ItemDrawer key={open} id={open} onClose={() => change({ item: '' })} onChanged={refresh} />}
      {dialog === 'move' && <MoveDialog items={choices} onClose={() => setDialog('')} onMoved={() => { setPicked(new Map()); setDialog(''); void refresh(); }} />}
      {dialog === 'delete' && (
        <Confirm title={`Delete ${plural(choices.length, 'item')}?`} action="Delete" busy={busy} error={actionError} onConfirm={remove} onClose={() => setDialog('')}>
          The items, their photos and any record of who picked them up are removed for good. If the owner has just come for one, use “Hand over” instead.
        </Confirm>
      )}
    </>
  );
}

/** One item, as a tag on the shelf or as a line in a list. Either way the whole of it opens the item. */
function Row({ item, look, picking, picked, canPick, onOpen, onPick }: { item: StaffItem; look: Look; picking: boolean; picked: boolean; canPick: boolean; onOpen: () => void; onPick: (on: boolean) => void }) {
  const box = picking && <input type="checkbox" aria-label={`Select ${item.description}`} disabled={!canPick} checked={picked} onChange={(e) => onPick(e.target.checked)} className="relative z-10 h-5 w-5 shrink-0 accent-link disabled:opacity-30" />;
  const marks = <>{item.is_high_value && <Chip tone="gold">Valuable</Chip>}{item.sensitive && <Chip>Private</Chip>}</>;
  if (look === 'shelf') {
    return (
      <li className="group rounded-xl focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-link">
        <div className={cx('tag flex h-full flex-col rounded-b-xl px-2.5 pb-3 pt-3', picked && '!bg-link-wash')}>
          <div className="flex h-6 items-start justify-between pl-3 pr-2">{box}</div>
          <div className="relative">
            <ItemPicture item={item} className="aspect-[4/3] rounded [&>span]:hidden" />
            <span className="absolute bottom-1.5 left-1.5 flex gap-1">{marks}</span>
          </div>
          <button onClick={onOpen} className="mt-2.5 line-clamp-2 px-1 text-left font-display text-base font-bold leading-snug decoration-2 underline-offset-4 outline-none after:absolute after:inset-0 group-hover:underline">{item.description}</button>
          <p className="truncate px-1 text-sm text-ink-soft" title={item.specific_location}>{placeName(item.building)}</p>
          <p className="mt-auto flex items-baseline justify-between px-1 pt-2 text-sm text-ink-soft"><span className="first-letter:uppercase">{when(item.date_found)}</span><span className="stamp text-base text-ink">{item.tag}</span></p>
        </div>
      </li>
    );
  }
  return (
    <li className={cx('group relative flex items-center gap-4 py-3 md:px-4 md:py-2.5 md:hover:bg-link-wash/60', picked && 'bg-link-wash')}>
      {box}
      <ItemPicture item={item} className="h-14 w-[72px] shrink-0 md:h-12 md:w-16 rounded [&>span]:hidden" />
      <div className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[80px_minmax(0,1.5fr)_minmax(0,1fr)_100px] sm:items-center">
        <span className="stamp hidden text-lg sm:block">{item.tag}</span>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2">
          <button onClick={onOpen} className="max-w-full truncate text-left font-semibold after:absolute after:inset-0 group-hover:text-link">{item.description}</button>{marks}
        </div>
        <p className="truncate text-sm text-ink-soft"><span className="md:text-ink">{placeName(item.building)}</span><span className="hidden sm:inline"><br /></span><span className="hidden sm:inline">{item.specific_location}</span><span className="sm:hidden">, {when(item.date_found)}</span></p>
        <p className="hidden text-right text-sm text-ink-soft first-letter:uppercase sm:block">{when(item.date_found)}</p>
      </div>
    </li>
  );
}
