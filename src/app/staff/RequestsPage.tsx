import { Check, Info } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { FoundReport, StaffClaim } from '../../data/types';
import { formatMoment, toDay } from '../../lib/dates';
import { placeName, when } from '../../lib/display';
import { useAction } from '../../lib/useLoad';
import { Chip, cx, Empty, Field, ItemPicture, Notice, Segmented, useToast } from '../../ui';
import { useSession } from '../session';
import { guessCategory } from '../../lib/match';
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
    <div className="max-w-6xl">
      <PageTitle>Requests</PageTitle>
      <div className="max-w-md">
        <Segmented label="Which requests" value={tab} onChange={(t) => setParams(t === 'claims' ? {} : { tab: t }, { replace: true })} options={[
          { value: 'claims', label: 'Claims', count: pendingClaims },
          { value: 'reports', label: 'Coming to the desk', count: pendingReports.length },
        ]} />
      </div>
      {tab === 'claims' ? (
        <div className="mt-5 space-y-5">
          {groups.size === 0 && <Empty title="No claims waiting" />}
          {[...groups.values()].map((group) => <ClaimGroup key={group[0].item.id} claims={group} />)}
          {closed.length > 0 && (
            <details className="panel px-5 py-1">
              <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-link">Closed claims</summary>
              <ul className="divide-y divide-line">
                {closed.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 py-3">
                    <span className="font-medium">{c.item.description}</span><span className="text-ink-soft">{c.contact_name}</span>
                    <Chip tone={c.status === 'collected' ? 'green' : 'plain'}>{c.status === 'collected' ? 'Picked up' : 'Declined'}</Chip>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {pendingReports.length === 0 && <Empty title="Nothing on its way" />}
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
    <section className="grid items-start gap-4 lg:grid-cols-[280px_1fr]">
      <div className="flex gap-4 md:tag md:rounded-b-xl md:px-3 md:pb-4 md:pt-8 lg:block">
        <ItemPicture item={item} className="aspect-[4/3] w-24 self-start md:w-32 md:self-auto shrink-0 rounded lg:w-full [&>span]:hidden" />
        <div className="min-w-0 lg:px-1 lg:pt-3">
          <h2 className="text-lg font-bold leading-snug"><Link className="hover:underline" to={`/admin/${campus.slug}?item=${item.id}`}>{item.description}</Link></h2>
          <p className="text-sm text-ink-soft">{placeName(item.building)}, {item.specific_location}</p>
          <p className="stamp mt-1 text-lg">{item.tag}</p>
          {item.additional_notes && <p className="mt-2 border-t border-line pt-2 text-sm"><span className="font-semibold">Staff notes:</span> {item.additional_notes}</p>}
        </div>
      </div>
      <div className={cx('grid gap-4', claims.length > 1 && 'md:grid-cols-2')}>{claims.map((claim) => <Claim key={claim.id} claim={claim} />)}</div>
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
    <article className="panel flex flex-col p-4 md:p-5">
      <blockquote className="whitespace-pre-wrap text-pretty font-display text-lg font-semibold leading-snug md:text-xl md:leading-snug">“{claim.proof}”</blockquote>
      <div className="mt-3 text-sm text-ink-soft">
        <h3 className="text-base font-semibold text-ink">{claim.contact_name}</h3>
        <a href={`mailto:${claim.contact_email}`} className="text-link hover:underline">{claim.contact_email}</a><br />
        {formatMoment(claim.created_at)}
      </div>
      <ul className="mt-2 space-y-1 text-pretty text-sm">
        {claim.reported_lost_at && <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-link" />Reported lost {when(toDay(new Date(claim.reported_lost_at)))}, before it came in</li>}
        {claim.other_claims >= 2 && <li className="flex gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0" />{claim.other_claims} other claims in the past 30 days</li>}
      </ul>
      {approved && <p className="mt-3"><Chip tone="green">Approved{claim.decided_at && ` ${when(toDay(new Date(claim.decided_at)))}`}, not picked up</Chip></p>}
      {error && <div className="mt-3"><Notice>{error}</Notice></div>}
      {canManage(claim.item.building) && (
        <div className="mt-auto space-y-2 pt-4">
          {!approved && <input className="input" aria-label={`Note to ${claim.contact_name}`} maxLength={500} placeholder="Note the student will see (optional)" value={note} onChange={(e) => setNote(e.target.value)} />}
          <div className="flex gap-2">
            {approved
              ? <button className="btn-primary flex-1" disabled={busy} onClick={() => act(() => backend.handOver(claim.item.id, claim.contact_name, claim.contact_email, claim.id), 'Handed over')}>ID checked, hand over</button>
              : <button className="btn-primary flex-1" disabled={busy} onClick={() => act(() => backend.decideClaim(claim.id, true, note), 'Approved. They can see it is ready to pick up.')}>Approve</button>}
            <button className="btn-quiet flex-1" disabled={busy} onClick={() => act(() => backend.decideClaim(claim.id, false, note), 'Declined')}>Decline</button>
          </div>
        </div>
      )}
    </article>
  );
}

function Report({ report }: { report: FoundReport }) {
  const backend = useBackend();
  const toast = useToast();
  const canManage = useCanManage();
  const { campus } = useSession();
  const navigate = useNavigate();
  const { categories, reload } = useDesk();
  const { busy, error, run } = useAction();
  const said = report.description ?? report.ai_description ?? '';
  const [fields, setFields] = useState<Fields>(() => {
    const category = categories.some((c) => c.name === report.ai_category) ? report.ai_category! : guessCategory(said, categories);
    const flags = withCategory({} as Fields, category, categories);
    return {
      description: said, category, building: report.building, specific_location: (report.note ?? '').slice(0, 200), date_found: '', additional_notes: null,
      sensitive: flags.sensitive || report.ai_sensitive, is_high_value: flags.is_high_value || report.ai_high_value,
    };
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => { 
      const id = await backend.acceptReport(report, fields);
      await reload();
      navigate(`/admin/${campus.slug}?item=${id}`);
      toast('Logged. Write this number on the tag.');
    });
  };
  const dismiss = () => run(async () => { await backend.dismissReport(report.id); toast('Report closed'); await reload(); });

  return (
    <article className="md:panel grid gap-4 sm:grid-cols-[280px_1fr] sm:gap-6 md:p-5">
      <div>
        <ItemPicture className="aspect-[16/10] rounded-md sm:aspect-[4/3]" item={{ photo_url: report.photo_url, description: said, category: fields.category, sensitive: report.ai_sensitive }} />
        <p className="mt-2 text-sm text-ink-soft">For {placeName(report.building)}, {formatMoment(report.created_at)}</p>
        {report.note && (!canManage(report.building) || report.note.length > 200) && <p className="mt-1">“{report.note}”</p>}
      </div>
      {canManage(report.building) ? (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Description" hint="Students see this. Leave out marks and contents.">{(id) => <input id={id} className="input" required minLength={3} maxLength={300} value={fields.description} onChange={(e) => setFields({ ...fields, description: e.target.value })} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kind of item">
              {(id) => (
                <select id={id} className="input" required value={fields.category} onChange={(e) => setFields(withCategory(fields, e.target.value, categories))}>
                  <option value="" disabled>Choose one</option>
                  {categories.map((c) => <option key={c.name}>{c.name}</option>)}
                </select>
              )}
            </Field>
            <Field label="Where it was found">{(id) => <input id={id} className="input" maxLength={200} placeholder="Third floor, desk 14" value={fields.specific_location} onChange={(e) => setFields({ ...fields, specific_location: e.target.value })} />}</Field>
          </div>
          {fields.sensitive && <Notice tone="info">This kind of item may show personal details, so its photo will be deleted.</Notice>}
          {error && <Notice>{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={busy}>It arrived, log it</button>
            <button type="button" className="btn-quiet" disabled={busy} onClick={dismiss}>It never came</button>
          </div>
        </form>
      ) : <p className="text-ink-soft">{placeName(report.building)} will review this.</p>}
    </article>
  );
}
