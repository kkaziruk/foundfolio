import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { Tally } from '../../data/types';
import { formatHours } from '../../lib/dates';
import { placeName, plural } from '../../lib/display';
import { useLoad } from '../../lib/useLoad';
import { cx, LoadError, Segmented, Spinner } from '../../ui';
import { byWeek, TrendChart } from '../../ui/TrendChart';
import { useSession } from '../session';
import { PageTitle, useDesk } from './StaffLayout';

type Period = '7' | '30' | '91';

export default function InsightsPage() {
  const backend = useBackend();
  const { building: mine, campus } = useSession();
  const { buildings } = useDesk();
  const [params, setParams] = useSearchParams();
  const place = params.get('at') ?? '';
  const [period, setPeriod] = useState<Period>('30');
  const { data, error, loading, reload } = useLoad(() => backend.overview(Number(period), place || undefined), `${period}|${place}`);
  const weekly = period === '91';

  return (
    <div className="max-w-5xl">
      <PageTitle>Insights</PageTitle>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="sm:w-[340px]">
          <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '91', label: '13 weeks' }]} />
        </div>
        {!mine && (
          <select className="input sm:!w-60" aria-label="Building" value={place} onChange={(e) => setParams(e.target.value ? { at: e.target.value } : {}, { replace: true })}>
            <option value="">All buildings</option>
            {buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
          </select>
        )}
      </div>
      {error && !data && <div className="mt-6"><LoadError message={error} retry={reload} /></div>}
      {!data && loading && <Spinner />}
      {data && (
        <div className={cx('mt-7 space-y-10 transition-opacity', loading && 'opacity-60')}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
            <Figure label="Logged" value={data.logged.toLocaleString('en-US')} />
            <Figure label="Returned to owners" value={data.logged ? `${Math.round((data.returned / data.logged) * 100)}%` : 'None yet'} note={`${data.returned.toLocaleString('en-US')} of ${data.logged.toLocaleString('en-US')}`} />
            <Figure label="Typical time to return" value={formatHours(data.median_hours)} note="Half take less" />
            <Figure label="On the shelf now" value={data.on_shelf.toLocaleString('en-US')}
              note={data.past_hold > 0 ? <Link className="font-semibold text-brand-700 underline" to={`/admin/${campus.slug}?view=past_hold${place ? `&at=${encodeURIComponent(place)}` : ''}`}>{data.past_hold} past {data.hold_days} days</Link> : `None past ${data.hold_days} days`} />
          </dl>
          <section>
            <h2 className="mb-2 text-xl font-semibold">Logged and returned, by {weekly ? 'week' : 'day'}</h2>
            <TrendChart points={weekly ? byWeek(data.by_day) : data.by_day} weekly={weekly} />
          </section>
          <div className="grid gap-10 lg:grid-cols-2">
            <Ranking title="What turns up" rows={data.by_category} />
            {!mine && !place && <Ranking title="Where" rows={data.by_building.map((b) => ({ ...b, name: placeName(b.name) }))} />}
            <section>
              <h2 className="text-xl font-semibold">Searches that found nothing</h2>
              <p className="text-ink-soft">Across campus. {plural(data.open_alerts, 'student')} waiting for an item to turn up.</p>
              {data.unmet_searches.length === 0
                ? <p className="mt-3 text-ink-soft">None in this period.</p>
                : <ul className="mt-3 divide-y divide-line">{data.unmet_searches.map((s) => <li key={s.term} className="flex justify-between py-2"><span>{s.term}</span><span className="tabular-nums text-ink-soft">{plural(s.times, 'time')}</span></li>)}</ul>}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

const Figure = ({ label, value, note }: { label: string; value: string; note?: ReactNode }) => (
  <div className="border-t-2 border-ink pt-3"><dt className="text-ink-soft">{label}</dt><dd className="font-display text-3xl font-semibold">{value}</dd>{note && <dd className="text-sm text-ink-soft">{note}</dd>}</div>
);

function Ranking({ title, rows }: { title: string; rows: Tally[] }) {
  const most = Math.max(...rows.map((r) => r.logged), 1);
  return (
    <section>
      <h2 className="text-xl font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-3 text-ink-soft">Nothing logged in this period.</p> : (
        <table className="mt-2 w-full text-left">
          <thead><tr className="text-sm text-ink-soft"><th className="py-1 font-medium">Items logged</th><th className="text-right font-medium">Returned</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td className="py-1.5 pr-4">
                  <span className="block">{row.name}</span>
                  <span className="flex items-center gap-2"><span className="h-2.5 rounded-r bg-brand-600" style={{ width: `${(row.logged / most) * 85}%` }} /><span className="text-sm tabular-nums">{row.logged}</span></span>
                </td>
                <td className="text-right align-bottom tabular-nums text-ink-soft">{Math.round((row.returned / row.logged) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
