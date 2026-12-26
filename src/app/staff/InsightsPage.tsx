import { ArrowRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import { PICTURED } from '../../data/kinds';
import type { Overview } from '../../data/types';
import { formatHours } from '../../lib/dates';
import { placeName, plural } from '../../lib/display';
import { useLoad } from '../../lib/useLoad';
import { usePhone } from '../../lib/usePhone';
import { cx, LoadError, Segmented, Spinner } from '../../ui';
import { byWeek, TrendChart } from '../../ui/TrendChart';
import { useSession } from '../session';
import { PageTitle, useDesk } from './StaffLayout';

type Period = '7' | '30' | '91';
const SPAN: Record<Period, string> = { 7: 'the 7 days before', 30: 'the 30 days before', 91: 'the 13 weeks before' };
const count = (n: number) => n.toLocaleString('en-US');

export default function InsightsPage() {
  const backend = useBackend();
  const { building: mine, campus } = useSession();
  const { buildings } = useDesk();
  const [params, setParams] = useSearchParams();
  const place = params.get('at') ?? '';
  const phone = usePhone();
  const [period, setPeriod] = useState<Period>('30');
  const { data, error, loading, reload } = useLoad(() => backend.overview(Number(period), place || undefined), `${period}|${place}`);
  const weekly = period === '91';
  const list = (view: string, at = place) => `/admin/${campus.slug}?${new URLSearchParams({ ...(view && { view }), ...(at && { at }) })}`;

  return (
    <div className="max-w-6xl">
      <PageTitle aside={(
        <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row">
          <div className="sm:w-[280px]">
            <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '91', label: '13 weeks' }]} />
          </div>
          {!mine && (
            <select className="input sm:!w-52" aria-label="Building" value={place} onChange={(e) => setParams(e.target.value ? { at: e.target.value } : {}, { replace: true })}>
              <option value="">All buildings</option>
              {buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
            </select>
          )}
        </div>
      )}>Insights</PageTitle>
      {error && !data && <LoadError message={error} retry={reload} />}
      {!data && loading && <Spinner />}
      {data && (
        <div className={cx('grid grid-cols-2 gap-3 transition-opacity md:gap-4 lg:grid-cols-12', loading && 'opacity-60')}>
          <Card className="lg:col-span-4" title="Handed over">
            <Big>{data.logged ? `${Math.round((data.returned / data.logged) * 100)}%` : 'None yet'}</Big>
            {!phone && <Parts label={`${data.returned} of ${data.logged} handed over`} parts={[[data.returned, 'bg-chart'], [data.logged - data.returned, 'bg-chart-soft']]} />}
            <p className="mt-2 text-sm text-ink-soft">{count(data.returned)} of the {plural(data.logged, 'item')} handed in</p>
          </Card>
          <Card className="lg:col-span-4" title="Typical time until handed over">
            <Big>{formatHours(data.median_hours)}</Big>
            {!phone && <>
              <Parts label="How long handed-over items waited" parts={[[data.speed.day, 'bg-chart'], [data.speed.week, 'bg-chart/60'], [data.speed.later, 'bg-chart-soft']]} />
              <Legend rows={[['bg-chart', 'Within a day', data.speed.day], ['bg-chart/60', '1 to 7 days', data.speed.week], ['bg-chart-soft', 'Longer', data.speed.later]]} />
            </>}
          </Card>
          <Card className="col-span-2 lg:col-span-4" title="On the shelf now">
            <div className="flex h-full flex-wrap items-start justify-between gap-x-6 gap-y-2">
              <Big>{count(data.on_shelf)}</Big>
              <div className="min-w-[180px] flex-1 divide-y divide-line border-y border-line">
                <Todo n={data.past_hold} to={list('past_hold')}>past {data.hold_days} days</Todo>
                <Todo n={data.needs_attention} to={list('attention')}>valuable or private, over 3 days</Todo>
              </div>
            </div>
          </Card>

          <Card className="col-span-2 lg:col-span-7" title={`In and out, by ${weekly ? 'week' : 'day'}`}>
            <p className="text-sm text-ink-soft"><Change data={data} span={SPAN[period]} /></p>
            <TrendChart points={weekly ? byWeek(data.by_day) : data.by_day} weekly={weekly} />
          </Card>
          <Card className="col-span-2 lg:col-span-5" title={mine || place ? 'What is piling up' : 'Where it is piling up'}>
            <Shelf data={data} to={mine || place ? undefined : (name) => list('', name)} />
          </Card>

          <Card className="col-span-2 lg:col-span-7" title="What is handed in">
            {data.by_category.length === 0 ? <p className="text-ink-soft">Nothing handed in during this period.</p> : (
              <ul className="grid grid-cols-3 gap-x-1 gap-y-4 sm:grid-cols-6">
                {data.by_category.slice(0, 6).map((row) => {
                  const kind = PICTURED.find(([category]) => category === row.name);
                  return (
                    <li key={row.name} className="text-center">
                      <span className="grid h-16 place-items-center">{kind ? <img src={kind[2]} alt="" className="max-h-16 max-w-full" /> : <span className="grid h-12 w-12 place-items-center rounded-full bg-shelf font-display text-lg font-bold">{row.name[0]}</span>}</span>
                      <span className="mt-1.5 block font-display text-2xl font-bold leading-none tabular-nums">{row.logged}</span>
                      <span className="mt-0.5 block truncate text-[13px] leading-snug" title={row.name}>{kind?.[1] ?? row.name}</span>
                      <span className="block text-sm text-ink-soft">{Math.round((row.returned / row.logged) * 100)}% handed over</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="col-span-2 lg:col-span-5" title="Looked for, not found">
            {data.unmet_searches.length === 0
              ? <p className="text-ink-soft">No search came up empty.</p>
              : <ul className="flex flex-wrap gap-2">{data.unmet_searches.map((s) => <li key={s.term} className="flex items-center gap-2 rounded-lg bg-shelf px-3 py-1.5"><span>{s.term}</span><span className="font-semibold tabular-nums" title={plural(s.times, 'search', 'searches')}>{s.times}</span></li>)}</ul>}
            <p className="mt-3 text-sm text-ink-soft">Across campus. {plural(data.open_alerts, 'item is', 'items are')} being watched for.</p>
          </Card>
        </div>
      )}
    </div>
  );
}

const Card = ({ title, className, children }: { title: string; className?: string; children: ReactNode }) => (
  <section className={cx('panel p-4 md:p-5', className)}><h2 className="mb-1.5 text-base font-semibold">{title}</h2>{children}</section>
);
const Big = ({ children }: { children: ReactNode }) => <p className="shout !leading-none text-4xl md:text-[52px] tabular-nums">{children}</p>;

/** One bar split into parts. The numbers beside it say the same in words. */
function Parts({ parts, label, className = 'mt-4 h-3' }: { parts: [number, string][]; label: string; className?: string }) {
  const shown = parts.filter(([n]) => n > 0);
  return (
    <div role="img" aria-label={label} className={cx('flex gap-0.5 overflow-hidden rounded', className, shown.length === 0 && 'bg-shelf')}>
      {shown.map(([n, color]) => <span key={color} className={color} style={{ flex: `${n} 0 0` }} />)}
    </div>
  );
}

const Legend = ({ rows }: { rows: [color: string, label: string, n?: number][] }) => (
  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
    {rows.map(([color, label, n]) => <li key={label} className="flex items-center gap-1.5"><span className={cx('h-2.5 w-2.5 rounded-sm', color)} />{label}{n !== undefined && <strong className="font-semibold tabular-nums text-ink">{n}</strong>}</li>)}
  </ul>
);

function Todo({ n, to, children }: { n: number; to: string; children: ReactNode }) {
  if (n === 0) return <p className="flex min-h-[44px] items-center text-sm text-ink-soft"><span>None {children}</span></p>;
  return (
    <Link to={to} className="group flex min-h-[44px] items-center gap-2 py-1 text-sm font-semibold hover:text-link">
      <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-md bg-accent px-1.5 tabular-nums text-on-accent">{count(n)}</span>
      <span className="flex-1 leading-tight">{children}</span>
      <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

function Change({ data, span }: { data: Overview; span: string }) {
  const back = data.by_day.reduce((n, d) => n + d.returned, 0);
  const net = data.logged - back;
  const change = back - data.before.handed_back;
  const earlier = back - data.returned;
  return <>{net === 0 ? 'As many were handed over as handed in.' : <>The shelf {net > 0 ? 'grew' : 'shrank'} by <strong className="font-semibold text-ink">{count(Math.abs(net))}</strong>.</>} Staff handed over {count(back)}{earlier > 0 && `, ${count(earlier)} of them logged earlier`}. That is {change === 0 ? 'the same as' : `${count(Math.abs(change))} ${change > 0 ? 'more' : 'fewer'} than`} in {span}.</>;
}

function Shelf({ data, to }: { data: Overview; to?: (name: string) => string }) {
  const rows = data.shelf.slice(0, 7);
  const most = Math.max(...rows.map((r) => r.week + r.older + r.past), 1);
  if (rows.length === 0) return <p className="text-ink-soft">The shelf is empty.</p>;
  return (
    <>
      <Legend rows={[['bg-chart-soft', 'This week'], ['bg-chart', 'Older'], ['bg-accent', `Past ${data.hold_days} days`]]} />
      <ul className="mt-2">
        {rows.map((row) => {
          const all = row.week + row.older + row.past;
          const line = (
            <>
              <span className="truncate">{to ? placeName(row.name) : row.name}</span>
              <span style={{ width: `${(all / most) * 100}%` }}><Parts className="h-4 min-w-1" label={`${row.week} this week, ${row.older} older, ${row.past} past ${data.hold_days} days`} parts={[[row.week, 'bg-chart-soft'], [row.older, 'bg-chart'], [row.past, 'bg-accent']]} /></span>
              <span className="text-right font-semibold tabular-nums">{all}</span>
            </>
          );
          const look = 'grid min-h-[42px] grid-cols-[minmax(0,8.5rem)_1fr_1.75rem] items-center gap-3';
          return <li key={row.name} title={`${row.week} this week, ${row.older} older, ${row.past} past ${data.hold_days} days`}>{to ? <Link to={to(row.name)} className={cx(look, '-mx-2 rounded-lg px-2 hover:bg-shelf')}>{line}</Link> : <div className={look}>{line}</div>}</li>;
        })}
      </ul>
      {data.shelf.length > rows.length && <p className="mt-1 text-sm text-ink-soft">and {data.shelf.length - rows.length} more</p>}
    </>
  );
}
