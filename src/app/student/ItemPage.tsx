import { ArrowLeft, Clock, Link2, MapPin } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { MyClaim, PublicItem } from '../../data/types';
import { placeName, when } from '../../lib/display';
import { useAction, useLoad } from '../../lib/useLoad';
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
        <button onClick={copy} className="btn-text"><Link2 className="h-4 w-4" /> Copy link</button>
      </div>
      <div className="mt-2 grid items-start gap-6 md:grid-cols-2 md:gap-10">
        <div className="tag-shadow">
          <div className="tag rounded-b-xl px-4 pb-4 pt-9">
            <ItemPicture item={item} className="aspect-[4/3] rounded-md" />
            <div className="flex items-baseline justify-between pt-3 text-ink-soft"><span>{item.category}</span><span className="tabular-nums">Tag {item.tag}</span></div>
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{item.description}</h1>
          <p className="mt-2 text-lg text-ink-soft">Found {when(item.date_found)}</p>
          <dl className="mt-5 space-y-3">
            <div className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /><div><dt className="sr-only">Where it is</dt><dd className="font-semibold">{placeName(item.building)}</dd></div></div>
            {data.hours && <div className="flex gap-3"><Clock className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /><div><dt className="sr-only">Collection hours</dt><dd>{data.hours}</dd></div></div>}
          </dl>
          {item.sensitive && <p className="mt-4 text-ink-soft">This item may show personal details, so its photo is hidden.</p>}
          <div className="panel mt-6 p-5"><Claim item={item} claim={claims.find((c) => c.item.id === item.id && c.status !== 'withdrawn')} onChange={reloadMine} /></div>
          {(campus.policy_note || campus.contact_email) && (
            <p className="mt-4 text-sm text-ink-soft">
              {campus.policy_note} {campus.contact_email && <>Questions: <a className="font-semibold text-brand-700 underline" href={`mailto:${campus.contact_email}`}>{campus.contact_email}</a></>}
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
  if (claim?.status === 'approved') return <Status title="It's yours. Go and collect it.">Bring a photo ID to {placeName(item.building)}. {claim.staff_note}</Status>;
  if (claim?.status === 'collected') return <Status title="You collected this" />;
  if (item.status === 'picked_up') return <Status title="Someone has collected this">If it was yours, speak to the desk at {placeName(item.building)}.</Status>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-xl font-semibold">Is this yours?</h2>
      {claim?.status === 'declined' && <Notice tone="info">The desk could not confirm your last claim. {claim.staff_note} You can add more detail and try again.</Notice>}
      <Field label="Tell the desk something only the owner would know" hint="A scratch, a sticker, what is inside, the lock screen.">
        {(id) => <textarea id={id} className="input" rows={3} required minLength={10} maxLength={1000} value={proof} onChange={(e) => setProof(e.target.value)} />}
      </Field>
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary w-full" disabled={busy}>Claim it</button>
    </form>
  );
}

function Status({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div role="status"><h2 className="text-xl font-semibold">{title}</h2>{children && <p className="mt-1 text-ink-soft">{children}</p>}</div>;
}
