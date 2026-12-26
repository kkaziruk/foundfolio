import { Bell, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { ClaimStatus, LostReport, MyClaim } from '../../data/types';
import { placeName, when } from '../../lib/display';
import { useAction } from '../../lib/useLoad';
import { Chip, ItemPicture, LoadError, Notice, Spinner } from '../../ui';
import { useSession } from '../session';
import { AlertDialog } from './AlertDialog';
import type { Mine } from './StudentLayout';

export default function MinePage() {
  const { reports, claims, loading, error, reload } = useOutletContext<Mine>();
  const [adding, setAdding] = useState(false);
  const open = reports.filter((r) => r.status === 'open');
  const live = claims.filter((c) => c.status !== 'withdrawn');

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold sm:text-4xl">My items</h1>
        <button className="btn-primary" onClick={() => setAdding(true)}><Bell className="h-4 w-4" /> Watch for something</button>
      </div>
      {loading && <Spinner />}
      {error && <div className="mt-6"><LoadError message={error} retry={reload} /></div>}
      {!loading && !error && (
        <>
          <section className="mt-8">
            <h2 className="text-xl font-semibold">Watching for</h2>
            <div className="mt-3 space-y-4">
              {open.map((report) => <Watched key={report.id} report={report} reload={reload} />)}
              {open.length === 0 && <p className="panel p-5 text-ink-soft">Nothing yet. Describe something you lost and matches will appear here.</p>}
            </div>
          </section>
          <section className="mt-10">
            <h2 className="text-xl font-semibold">Claims</h2>
            <div className="panel mt-3 divide-y divide-line">
              {live.map((claim) => <Claimed key={claim.id} claim={claim} reload={reload} />)}
              {live.length === 0 && <p className="p-5 text-ink-soft">When you claim an item, the desk's answer appears here.</p>}
            </div>
          </section>
        </>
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
      <div className="flex items-start justify-between gap-4 p-5">
        <div>
          <h3 className="text-lg font-semibold">{report.description}</h3>
          <p className="text-ink-soft">Lost {when(report.lost_on)}{report.last_seen && `, ${report.last_seen}`}</p>
        </div>
        <button className="btn-text shrink-0" disabled={busy} onClick={() => act(() => backend.closeLostReport(report.id))}>Stop watching</button>
      </div>
      {error && <div className="px-5 pb-4"><Notice>{error}</Notice></div>}
      {report.matches.length === 0 ? (
        <p className="border-t border-line bg-shelf px-5 py-3 text-ink-soft">No match so far. We check every item as it is logged.</p>
      ) : (
        <ul className="divide-y divide-gold-100 border-t border-gold-100 bg-gold-50">
          {report.matches.map(({ item, state }) => (
            <li key={item.id} className="flex items-center gap-4 px-5 py-3">
              <ItemPicture item={item} className="h-16 w-20 shrink-0 rounded-md [&>span]:hidden" />
              <div className="min-w-0 flex-1">
                <Link to={`/${campus.slug}/item/${item.id}`} onClick={() => { if (state === 'new') void backend.markMatch(report.id, item.id, 'seen').then(reload); }}
                  className="font-semibold text-brand-700 underline-offset-2 hover:underline">{item.description}</Link>
                <p className="text-sm text-ink-soft">{placeName(item.building)}, {when(item.date_found)}</p>
                {state === 'new' && <Chip tone="gold">New</Chip>}
              </div>
              <button aria-label={`${item.description} is not mine`} title="Not mine" disabled={busy} onClick={() => act(() => backend.markMatch(report.id, item.id, 'dismissed'))}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-gold-100"><X className="h-5 w-5" /></button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

const CLAIM: Record<ClaimStatus, { label: string; tone: 'gold' | 'green' | 'red' | 'plain' }> = {
  pending: { label: 'Being checked', tone: 'gold' },
  approved: { label: 'Ready to collect', tone: 'green' },
  declined: { label: 'Not confirmed', tone: 'red' },
  collected: { label: 'Collected', tone: 'plain' },
  withdrawn: { label: 'Withdrawn', tone: 'plain' },
};

function Claimed({ claim, reload }: { claim: MyClaim; reload: () => Promise<void> }) {
  const backend = useBackend();
  const { campus } = useSession();
  const { busy, error, run } = useAction();
  const look = CLAIM[claim.status];
  return (
    <article className="flex gap-4 p-4 sm:p-5">
      <ItemPicture item={claim.item} className="h-16 w-20 shrink-0 rounded-md [&>span]:hidden" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link to={`/${campus.slug}/item/${claim.item.id}`} className="font-semibold hover:text-brand-700 hover:underline">{claim.item.description}</Link>
          <Chip tone={look.tone}>{look.label}</Chip>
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
    </article>
  );
}
