import { ArrowLeft, Link2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { MyClaim, PublicItem } from '../../data/types';
import { placeName, when } from '../../lib/display';
import { useAction, useLoad } from '../../lib/useLoad';
import { usePhone } from '../../lib/usePhone';
import { Empty, Field, ItemPicture, LoadError, Notice, Spinner, useToast } from '../../ui';
import { useSession } from '../session';
import type { Mine } from './StudentLayout';

export default function ItemPage() {
  const { id = '' } = useParams();
  const backend = useBackend();
  const { campus } = useSession();
  const { claims, reload: reloadMine } = useOutletContext<Mine>();
  const navigate = useNavigate();
  const toast = useToast();
  const phone = usePhone();
  const { data, error, loading, reload } = useLoad(async () => {
    const [item, buildings] = await Promise.all([backend.item(id), backend.buildings()]);
    return { item, hours: buildings.find((b) => b.name === item?.building)?.claim_hours };
  }, id);

  if (loading && !data) return <Spinner />;
  if (error && !data) return <div className="mx-auto max-w-lg p-6"><LoadError message={error} retry={reload} /></div>;
  const item = data?.item;
  if (!item) return <Empty title="This item is no longer listed"><Link to={`/${campus.slug}`} className="btn-text">Search for it</Link></Empty>;

  // "Back" keeps the search when there is one. A shared link has nowhere to go back to.
  const back = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(`/${campus.slug}`));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast('Link copied');
    } catch {
      toast('Your browser did not allow copying. Copy the address bar instead.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pt-4 sm:px-6">
      <div className="flex items-center justify-between">
        <button onClick={back} className="btn-text"><ArrowLeft className="h-4 w-4" /> Back</button>
        <button onClick={copy} className="btn-text"><Link2 className="h-4 w-4" /><span className="max-md:sr-only">Copy link</span></button>
      </div>
      <div className="mt-2 grid items-start gap-5 md:grid-cols-2 md:gap-10">
        <div>
          <div className="md:tag md:rounded-b-xl md:px-4 md:pb-4 md:pt-9">
            <ItemPicture item={item} className="aspect-[4/3] rounded-md" />
            <div className="hidden items-baseline justify-between pt-3 text-ink-soft md:flex"><span>{item.category}</span><span className="stamp text-2xl text-ink">{item.tag}</span></div>
          </div>
        </div>
        <div>
          <h1 className="shout text-pretty text-3xl sm:text-5xl">{item.description}</h1>
          <dl className="mt-3 md:mt-5 md:divide-y md:divide-line-strong md:border-y md:border-line-strong">
            {[['Where it is', placeName(item.building)], ['Open', data.hours], ['Found', when(item.date_found)], ['Tag number', phone && item.tag]].map(([name, value]) => value && (
              <div key={String(name)} className="flex items-baseline justify-between gap-6 py-1.5 md:py-2.5"><dt className="shrink-0 text-ink-soft">{name}</dt><dd className="text-right font-semibold first-letter:uppercase">{value}</dd></div>
            ))}
          </dl>
          {item.sensitive && <p className="mt-4 text-ink-soft">No photo is kept of private items.</p>}
          {item.photo_hidden && <p className="mt-4 text-ink-soft">The desk keeps the photo back because this is valuable. Describe yours and they will compare.</p>}
          <div className="panel mt-6 p-4 md:p-5"><Claim item={item} claim={claims.find((c) => c.item.id === item.id && c.status !== 'withdrawn')} onChange={reloadMine} /></div>
          {(campus.policy_note || campus.contact_email) && (
            <p className="mt-4 text-sm text-ink-soft">
              {campus.policy_note} {campus.contact_email && <>Questions: <a className="font-semibold text-link underline" href={`mailto:${campus.contact_email}`}>{campus.contact_email}</a></>}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Claim({ item, claim, onChange }: { item: PublicItem; claim?: MyClaim; onChange: () => Promise<void> }) {
  const backend = useBackend();
  const { busy, error, run } = useAction();
  const [proof, setProof] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => { await backend.submitClaim(item.id, proof); await onChange(); });
  };

  if (claim?.status === 'pending') return <Status title="The desk is checking your claim">You said: “{claim.proof}” The answer will show under My items.</Status>;
  if (claim?.status === 'approved') return <Status title="It's yours. Go and pick it up.">Bring a photo ID to {placeName(item.building)}. {claim.staff_note}</Status>;
  if (claim?.status === 'collected') return <Status title="You picked this up" />;
  if (item.status === 'picked_up') return <Status title="Someone has picked this up">If it was yours, talk to the desk at {placeName(item.building)}.</Status>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-xl font-semibold">Is this yours?</h2>
      {claim?.status === 'declined' && <Notice tone="info">The desk could not confirm your last claim. {claim.staff_note} You can add more detail and try again.</Notice>}
      <Field label="Tell the desk something only the owner would know" hint="A scratch, a sticker, what is inside.">
        {(id) => <textarea id={id} className="input" rows={3} required minLength={10} maxLength={1000} value={proof} onChange={(e) => setProof(e.target.value)} />}
      </Field>
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary w-full" disabled={busy}>Claim it</button>
      <p className="text-sm text-ink-soft">The desk's answer will show under My items. We do not send emails.</p>
    </form>
  );
}

function Status({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div role="status"><h2 className="text-xl font-semibold">{title}</h2>{children && <p className="mt-1 text-ink-soft">{children}</p>}</div>;
}
