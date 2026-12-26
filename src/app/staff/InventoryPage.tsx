import { Download, Search } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { InventoryView, StaffItem } from '../../data/types';
import { download, toCsv } from '../../lib/csv';
import { toDay } from '../../lib/dates';
import { placeName, plural, when } from '../../lib/display';
import { useAction, useLoad } from '../../lib/useLoad';
import { useTyped } from '../../lib/useTyped';
import { Chip, Confirm, cx, Empty, ItemPicture, LoadError, Notice, Segmented, Spinner, useToast } from '../../ui';
import { useSession } from '../session';
import { ItemDrawer } from './ItemDrawer';
import { MoveDialog } from './MoveDialog';
import { PageTitle, useCanManage, useDesk } from './StaffLayout';

const PAGE = 40;
const EMPTY: Record<InventoryView, [string, string]> = {
  available: ['The shelf is empty', 'Items you log will appear here.'],
  attention: ['Nothing needs attention', 'Valuable and private items show here after 72 hours on the shelf.'],
  past_hold: ['Nothing is past its hold period', 'Items kept longer than your campus allows will show here.'],
  picked_up: ['Nothing handed over yet', 'Collected items are kept here as a record.'],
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
  const { busy, error: actionError, run, setError } = useAction();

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
      <PageTitle aside={<button className="btn-text ml-auto" disabled={busy} onClick={exportCsv}><Download className="h-4 w-4" /> Export</button>}>Items</PageTitle>
      <div className="max-w-2xl">
        <Segmented<InventoryView> label="Which items" value={view} onChange={(v) => change({ view: v === 'available' ? '' : v })} options={[
          { value: 'available', label: 'On the shelf' },
          { value: 'attention', label: 'Needs attention', count: counts.data?.needs_attention },
          { value: 'past_hold', label: 'Past hold', count: counts.data?.past_hold },
          { value: 'picked_up', label: 'Handed over' },
        ]} />
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input className="input !pl-9" aria-label="Search items" placeholder="Description, tag, spot or notes" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </div>
        <select className="input sm:!w-60" aria-label="Building" value={place} onChange={(e) => change({ at: e.target.value })}>
          <option value="all">All buildings</option>
          {buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
        </select>
      </div>
      {actionError && !dialog && <div className="mt-3"><Notice>{actionError}</Notice></div>}

      <div className="mt-4 flex min-h-[44px] flex-wrap items-center gap-3 border-b border-line pb-2">
        {manageable.length > 0 && (
          <label className="flex min-h-[44px] items-center gap-3 pl-1 font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={manageable.every((i) => picked.has(i.id))}
              onChange={(e) => setPicked(e.target.checked ? new Map(manageable.map((i) => [i.id, i])) : new Map())} />
            {picked.size > 0 ? `${picked.size} selected` : 'Select all'}
          </label>
        )}
        {picked.size > 0 ? (
          <div className="flex gap-2">
            {view !== 'picked_up' && <button className="btn-quiet" onClick={() => { setError(''); setDialog('move'); }}>Move</button>}
            <button className="btn-danger" onClick={() => { setError(''); setDialog('delete'); }}>Delete</button>
          </div>
        ) : list.data && <span className="ml-auto text-ink-soft">{plural(total, 'item')}</span>}
      </div>

      {list.error && !list.data && <div className="mt-4"><LoadError message={list.error} retry={list.reload} /></div>}
      {!list.data && list.loading && <Spinner />}
      {list.data && items.length === 0 && (text
        ? <Empty title={`Nothing matches “${text}”`}>Try fewer words, or look in all buildings.</Empty>
        : <Empty title={EMPTY[view][0]}>{EMPTY[view][1]}</Empty>)}
      <ul className={cx('divide-y divide-line transition-opacity', list.loading && 'opacity-60')}>
        {items.map((item) => (
          <li key={item.id} className="group relative flex items-center gap-3 py-3 pl-1 hover:bg-brand-50/60 sm:gap-4">
            <input type="checkbox" aria-label={`Select ${item.description}`} disabled={!canManage(item.building)} checked={picked.has(item.id)}
              className="relative z-10 h-5 w-5 shrink-0 accent-brand-600 disabled:opacity-30"
              onChange={(e) => setPicked((before) => {
                const next = new Map(before);
                if (e.target.checked) next.set(item.id, item);
                else next.delete(item.id);
                return next;
              })} />
            <ItemPicture item={item} className="h-14 w-[74px] shrink-0 rounded-md [&>span]:hidden" />
            <div className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_110px] sm:items-center">
              <div className="min-w-0">
                <button onClick={() => change({ item: item.id })} className="max-w-full truncate text-left font-semibold after:absolute after:inset-0 group-hover:text-brand-700">{item.description}</button>
                <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                  <span className="tabular-nums">{item.tag}</span>
                  {item.is_high_value && <Chip tone="gold">Valuable</Chip>}
                  {item.sensitive && <Chip tone="red">Private</Chip>}
                </div>
              </div>
              <p className="truncate text-sm text-ink-soft"><span className="text-ink">{placeName(item.building)}</span><span className="hidden sm:inline"><br /></span><span className="sm:hidden">, </span>{item.specific_location}</p>
              <p className="hidden text-sm text-ink-soft first-letter:uppercase sm:block sm:text-right">{when(item.date_found)}</p>
            </div>
          </li>
        ))}
      </ul>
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
          The record, its photo and its history are removed for good. To close an item that was collected, use “Hand over” instead.
        </Confirm>
      )}
    </>
  );
}
