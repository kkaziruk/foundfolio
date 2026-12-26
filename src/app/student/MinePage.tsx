import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { ClaimStatus, LostReport, MyClaim } from '../../data/types';
import { placeName, when } from '../../lib/display';
import { useAction } from '../../lib/useLoad';
import { Chip, cx, ItemPicture, LoadError, Notice, Spinner } from '../../ui';
import { useSession } from '../session';
import { AlertDialog } from './AlertDialog';
import type { Mine } from './StudentLayout';

export default function MinePage() {
  const { reports, claims, loading, error, reload } = useOutletContext<Mine>();
  const [adding, setAdding] = useState(false);
  const open = reports.filter((r) => r.status === 'open');
  const live = claims.filter((c) => c.status !== 'withdrawn');

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 md:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="shout text-3xl sm:text-4xl">My items</h1>
        <button className="btn-quiet md:border-0 md:bg-deep md:text-on-deep md:hover:bg-deep-soft" onClick={() => setAdding(true)}><Bell className="h-4 w-4" /> Watch for something</button>
      </div>
      {loading && <Spinner />}
      {error && <div className="mt-6"><LoadError message={error} retry={reload} /></div>}
      {!loading && !error && (
        <div className="mt-6 grid items-start gap-x-6 gap-y-8 lg:grid-cols-2">
          <section>
            <h2 className="text-xl font-semibold">Watching for</h2>
            <div className="mt-3 space-y-4">
              {open.map((report) => <Watched key={report.id} report={report} reload={reload} />)}
              {open.length === 0 && <p className="panel p-5 text-ink-soft">Nothing yet.</p>}
            </div>
          </section>
          <section className={cx(live.length === 0 && 'max-md:hidden')}>
            <h2 className="text-xl font-semibold">Claims</h2>
            <div className="mt-3 space-y-4">
              {live.map((claim) => <Claimed key={claim.id} claim={claim} reload={reload} />)}
              {live.length === 0 && <p className="panel p-5 text-ink-soft">None yet.</p>}
            </div>
          </section>
        </div>
      )}
      {adding && <AlertDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void reload(); }} />}
    </div>
  );
}

function Watched({ report, reload }: { report: LostReport; reload: () => Promise<void> }) {
  const backend = useBackend();
  const { campus } = useSession();
  const { busy, error, run } = useAction();
  const act = (action: () => Promise<void>) => run(async () => { await action(); await reload(); });
  return (
    <article className="panel overflow-hidden">
      <div className="items-start justify-between gap-4 p-4 md:flex md:p-5">
        <div>
          <h3 className="text-lg font-semibold">{report.description}</h3>
          <p className="text-ink-soft">Lost {when(report.lost_on)}{report.last_seen && `, ${report.last_seen}`}</p>
        </div>
        <button className="btn-text -mb-2 shrink-0 max-md:!px-0 max-md:text-sm md:mb-0" disabled={busy} onClick={() => act(() => backend.closeLostReport(report.id))}>Stop watching</button>
      </div>
      {error && <div className="px-5 pb-4"><Notice>{error}</Notice></div>}
      {report.matches.length === 0 ? (
        <p className="border-t border-line bg-shelf px-5 py-3 text-ink-soft">No match so far.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line md:divide-accent-tint md:border-accent-tint md:bg-accent-wash">
          {report.matches.map(({ item, state }) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-4 px-4 py-3 sm:flex-nowrap md:px-5">
              <ItemPicture item={item} className="h-20 w-24 shrink-0 sm:h-24 sm:w-32 rounded-md [&>span]:hidden" />
              <div className="min-w-0 flex-1 basis-[calc(100%-7rem)] sm:basis-0">
                <Link to={`/${campus.slug}/item/${item.id}`} onClick={() => { if (state === 'new') void backend.markMatch(report.id, item.id, 'seen').then(reload); }}
                  className="font-semibold text-link underline-offset-2 hover:underline">{item.description}</Link>
                <p className="text-sm text-ink-soft">{placeName(item.building)}, {when(item.date_found)}</p>
                {state === 'new' && <Chip tone="gold">New</Chip>}
              </div>
              <button aria-label={`${item.description} is not mine`} disabled={busy} onClick={() => act(() => backend.markMatch(report.id, item.id, 'dismissed'))}
                className="btn-text -my-2 ml-[112px] shrink-0 !px-0 sm:my-0 sm:ml-0 sm:!px-3">Not mine</button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

const CLAIM: Record<ClaimStatus, { label: string; tone: 'gold' | 'green' | 'plain' }> = {
  pending: { label: 'Being checked', tone: 'gold' },
  approved: { label: 'Ready to pick up', tone: 'green' },
  declined: { label: 'Not confirmed', tone: 'plain' },
  collected: { label: 'Picked up', tone: 'plain' },
  withdrawn: { label: 'Withdrawn', tone: 'plain' },
};

const STEP: Partial<Record<ClaimStatus, number>> = { pending: 1, approved: 2, collected: 3 };

function Claimed({ claim, reload }: { claim: MyClaim; reload: () => Promise<void> }) {
  const backend = useBackend();
  const { campus } = useSession();
  const { busy, error, run } = useAction();
  const look = CLAIM[claim.status];
  const step = STEP[claim.status];
  return (
    <article className="panel p-4 md:p-5">
      <div className="flex gap-4">
      <ItemPicture item={claim.item} className="h-20 w-24 shrink-0 sm:h-24 sm:w-32 rounded-md [&>span]:hidden" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link to={`/${campus.slug}/item/${claim.item.id}`} className="font-semibold hover:text-link hover:underline">{claim.item.description}</Link>
          {step === undefined && <Chip tone={look.tone}>{look.label}</Chip>}
        </div>
        <p className="mt-0.5 text-ink-soft">
          {claim.status === 'approved' ? `Bring a photo ID to ${placeName(claim.item.building)}.` : placeName(claim.item.building)}
        </p>
        {claim.staff_note && <p className="mt-1">The desk says: {claim.staff_note}</p>}
        {error && <Notice>{error}</Notice>}
        {(claim.status === 'pending' || claim.status === 'approved') && (
          <button className="btn-text -ml-1" disabled={busy} onClick={() => run(async () => { await backend.withdrawClaim(claim.id); await reload(); })}>Withdraw claim</button>
        )}
      </div>
      </div>
      {step !== undefined && (
        <ol className="mt-4 grid grid-cols-3 gap-1.5 text-sm" aria-label={look.label}>
          {['Being checked', 'Ready to pick up', 'Picked up'].map((name, n) => (
            <li key={name} aria-current={n + 1 === step ? 'step' : undefined} className={cx('border-t-4 pt-1.5', n + 1 < step ? 'border-deep text-ink-soft' : n + 1 === step ? 'border-accent font-semibold' : 'border-line text-ink-faint')}>{name}</li>
          ))}
        </ol>
      )}
    </article>
  );
}
