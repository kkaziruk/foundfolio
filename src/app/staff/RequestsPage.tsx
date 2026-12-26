import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { FoundReport, StaffClaim } from '../../data/types';
import { formatMoment } from '../../lib/dates';
import { placeName } from '../../lib/display';
import { useAction } from '../../lib/useLoad';
import { Chip, Empty, Field, ItemPicture, Notice, Segmented, useToast } from '../../ui';
import { useSession } from '../session';
import { withCategory, type Fields } from './ItemFields';
import { PageTitle, useCanManage, useDesk } from './StaffLayout';

export default function RequestsPage() {
  const { claims, reports } = useDesk();
  const [params, setParams] = useSearchParams();
  const pendingClaims = claims.filter((c) => c.status === 'pending').length;
  const pendingReports = reports.filter((r) => r.status === 'pending_review');
  const tab = params.get('tab') ?? 'claims';

  // People who want the same thing sit side by side, so their answers can be compared.
  const groups = new Map<string, StaffClaim[]>();
  claims.filter((c) => c.status === 'pending' || c.status === 'approved').forEach((c) => groups.set(c.item.id, [...(groups.get(c.item.id) ?? []), c]));
  const closed = claims.filter((c) => c.status === 'declined' || c.status === 'collected').slice(0, 20);

  return (
    <div className="max-w-4xl">
      <PageTitle>Requests</PageTitle>
      <div className="max-w-md">
        <Segmented label="Which requests" value={tab} onChange={(t) => setParams(t === 'claims' ? {} : { tab: t }, { replace: true })} options={[
          { value: 'claims', label: 'Claims', count: pendingClaims },
          { value: 'reports', label: 'Coming to the desk', count: pendingReports.length },
        ]} />
      </div>
      {tab === 'claims' ? (
        <div className="mt-6 space-y-6">
          {groups.size === 0 && <Empty title="No claims waiting">When a student says an item is theirs, their answer appears here.</Empty>}
          {[...groups.values()].map((group) => <ClaimGroup key={group[0].item.id} claims={group} />)}
          {closed.length > 0 && (
            <details className="border-t border-line pt-2">
              <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-brand-700">Closed claims</summary>
              <ul className="divide-y divide-line">
                {closed.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 py-3">
                    <span className="font-medium">{c.item.description}</span><span className="text-ink-soft">{c.contact_name}</span>
                    <Chip tone={c.status === 'collected' ? 'green' : 'plain'}>{c.status === 'collected' ? 'Collected' : 'Declined'}</Chip>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {pendingReports.length === 0 && <Empty title="Nothing on its way">Items students say they are bringing in appear here.</Empty>}
          {pendingReports.map((report) => <Report key={report.id} report={report} />)}
        </div>
      )}
    </div>
  );
}

function ClaimGroup({ claims }: { claims: StaffClaim[] }) {
  const { campus } = useSession();
  const { item } = claims[0];
  return (
    <section className="overflow-hidden rounded-xl border border-line">
      <div className="flex items-center gap-4 bg-shelf p-4">
        <ItemPicture item={item} className="h-20 w-[104px] shrink-0 rounded-md [&>span]:hidden" />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold"><Link className="hover:text-brand-700 hover:underline" to={`/admin/${campus.slug}?item=${item.id}`}>{item.description}</Link></h2>
          <p className="text-sm text-ink-soft"><span className="tabular-nums">{item.tag}</span>, {placeName(item.building)}, {item.specific_location}</p>
          {item.additional_notes && <p className="mt-1 text-sm"><span className="font-semibold">Your notes:</span> {item.additional_notes}</p>}
        </div>
      </div>
      <div className="divide-y divide-line">{claims.map((claim) => <Claim key={claim.id} claim={claim} />)}</div>
    </section>
  );
}

function Claim({ claim }: { claim: StaffClaim }) {
  const backend = useBackend();
  const toast = useToast();
  const canManage = useCanManage();
  const { reload } = useDesk();
  const { busy, error, run } = useAction();
  const [note, setNote] = useState('');
  const act = (action: () => Promise<void>, done: string) => run(async () => { await action(); toast(done); await reload(); });
  const approved = claim.status === 'approved';

  return (
    <article className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-base font-semibold">{claim.contact_name}</h3>
        <a href={`mailto:${claim.contact_email}`} className="text-sm text-brand-700 hover:underline">{claim.contact_email}</a>
        <span className="text-sm text-ink-soft">{formatMoment(claim.created_at)}</span>
        {approved && <Chip tone="green">Approved, not collected</Chip>}
      </div>
      <blockquote className="mt-2 max-w-prose whitespace-pre-wrap text-base">“{claim.proof}”</blockquote>
      {error && <div className="mt-3"><Notice>{error}</Notice></div>}
      {canManage(claim.item.building) && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {approved ? (
            <button className="btn-primary" disabled={busy} onClick={() => act(() => backend.handOver(claim.item.id, claim.contact_name, claim.contact_email, claim.id), 'Handed over')}>ID checked, hand over</button>
          ) : (
            <>
              <input className="input sm:max-w-xs" aria-label={`Note to ${claim.contact_name}`} maxLength={500} placeholder="Note to them (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn-primary" disabled={busy} onClick={() => act(() => backend.decideClaim(claim.id, true, note), 'Approved. They can see it is ready to collect.')}>Approve</button>
            </>
          )}
          <button className="btn-quiet" disabled={busy} onClick={() => act(() => backend.decideClaim(claim.id, false, note), 'Declined')}>Decline</button>
        </div>
      )}
    </article>
  );
}

function Report({ report }: { report: FoundReport }) {
  const backend = useBackend();
  const toast = useToast();
  const canManage = useCanManage();
  const { categories, reload } = useDesk();
  const { busy, error, run } = useAction();
  const [fields, setFields] = useState<Fields>({
    description: report.ai_description ?? '', category: categories.some((c) => c.name === report.ai_category) ? report.ai_category! : '', building: report.building,
    specific_location: '', date_found: '', additional_notes: null, sensitive: report.ai_sensitive, is_high_value: report.ai_high_value,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => { await backend.acceptReport(report, fields); toast('Added to the shelf'); await reload(); });
  };
  const dismiss = () => run(async () => { await backend.dismissReport(report.id); toast('Dismissed'); await reload(); });

  return (
    <article className="grid gap-5 rounded-xl border border-line p-4 sm:grid-cols-[220px_1fr] sm:p-5">
      <div>
        <ItemPicture className="aspect-[4/3] rounded-md" item={{ photo_url: report.photo_url, description: report.ai_description ?? '', category: report.ai_category ?? '', sensitive: report.ai_sensitive }} />
        <p className="mt-2 text-sm text-ink-soft">For {placeName(report.building)}, {formatMoment(report.created_at)}</p>
        {report.note && <p className="mt-1">“{report.note}”</p>}
      </div>
      {canManage(report.building) ? (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Description">{(id) => <input id={id} className="input" required minLength={3} maxLength={300} value={fields.description} onChange={(e) => setFields({ ...fields, description: e.target.value })} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kind of item">
              {(id) => (
                <select id={id} className="input" required value={fields.category} onChange={(e) => setFields(withCategory(fields, e.target.value, categories))}>
                  <option value="" disabled>Choose one</option>
                  {categories.map((c) => <option key={c.name}>{c.name}</option>)}
                </select>
              )}
            </Field>
            <Field label="Where it was found">{(id) => <input id={id} className="input" maxLength={200} placeholder="Front desk" value={fields.specific_location} onChange={(e) => setFields({ ...fields, specific_location: e.target.value })} />}</Field>
          </div>
          {fields.sensitive && <Notice tone="info">This kind of item may show personal details, so its photo will be deleted.</Notice>}
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={busy}>It arrived, add it</button>
            <button type="button" className="btn-quiet" disabled={busy} onClick={dismiss}>Dismiss</button>
          </div>
        </form>
      ) : <p className="text-ink-soft">{placeName(report.building)} will review this.</p>}
    </article>
  );
}
