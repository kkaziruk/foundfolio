import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { ItemEvent, Pickup, StaffClaim, StaffItem } from '../../data/types';
import { formatMoment } from '../../lib/dates';
import { placeName, when } from '../../lib/display';
import { useAction, useLoad } from '../../lib/useLoad';
import { Chip, Confirm, Dialog, Empty, Field, ItemPicture, LoadError, Notice, Spinner, useToast } from '../../ui';
import { PhotoPicker } from '../../ui/PhotoPicker';
import { useSession } from '../session';
import { ItemFields, type Fields } from './ItemFields';
import { MoveDialog } from './MoveDialog';
import { useCanManage, useDesk } from './StaffLayout';

export function ItemDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => Promise<void> }) {
  const backend = useBackend();
  const toast = useToast();
  const canManage = useCanManage();
  const { campus } = useSession();
  const { claims } = useDesk();
  const { busy, error: actionError, run } = useAction();
  const [mode, setMode] = useState<'view' | 'edit' | 'hand-over' | 'move' | 'delete'>('view');
  const { data, error, reload } = useLoad(async () => {
    const [item, history, pickup, seekers] = await Promise.all([backend.staffItem(id), backend.history(id), backend.pickup(id), backend.seekers(id)]);
    return { item, history, pickup, seekers };
  }, id);

  const item = data?.item;
  const finish = async () => {
    setMode('view');
    await Promise.all([reload(), onChanged()]);
  };
  const undo = () => run(async () => {
    await backend.undoHandOver(id);
    toast('Back on the shelf');
    await finish();
  });
  if (mode === 'move' && item) return <MoveDialog items={[item]} onClose={() => setMode('view')} onMoved={finish} />;
  if (mode === 'delete' && item) {
    return (
      <Confirm title="Delete this item?" action="Delete" busy={busy} error={actionError} onClose={() => setMode('view')}
        onConfirm={() => run(async () => { await backend.deleteItems([item]); toast('Deleted'); onClose(); await onChanged(); })}>
        “{item.description}”, its photo and its history are removed for good.
      </Confirm>
    );
  }

  const open = claims.filter((c) => c.item.id === id && (c.status === 'pending' || c.status === 'approved'));
  const title = mode === 'edit' ? 'Edit item' : mode === 'hand-over' ? 'Hand over' : item ? `Tag ${item.tag}` : 'Item';
  return (
    <Dialog side title={title} onClose={() => (mode === 'view' ? onClose() : setMode('view'))}>
      {!data && (error ? <LoadError message={error} retry={reload} /> : <Spinner />)}
      {data && !item && <Empty title="This item was deleted" />}
      {data && item && mode === 'edit' && <Edit item={item} onSaved={finish} />}
      {data && item && mode === 'hand-over' && (
        <HandOver item={item} claims={open} onDone={async () => {
          await finish();
          toast(`${item.description} handed over`, undo);
        }} />
      )}
      {data && item && mode === 'view' && (
        <div className="space-y-6">
          <div>
            <ItemPicture item={item} className="aspect-[16/10] rounded-xl" />
            <h3 className="mt-4 text-2xl font-semibold">{item.description}</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <Chip tone={item.status === 'available' ? 'blue' : 'plain'}>{item.status === 'available' ? 'On the shelf' : 'Handed over'}</Chip>
              <Chip>{item.category}</Chip>
              {item.is_high_value && <Chip tone="gold">Valuable</Chip>}
              {item.sensitive && <Chip tone="red">Private</Chip>}
            </div>
          </div>

          {data.pickup && item.status === 'picked_up' && <Collected pickup={data.pickup} />}
          {canManage(item.building) ? (
            <div className="grid grid-cols-2 gap-2">
              {item.status === 'available' ? (
                <>
                  <button className="btn-primary col-span-2" onClick={() => setMode('hand-over')}>Hand over</button>
                  <button className="btn-quiet" onClick={() => setMode('edit')}>Edit</button>
                  <button className="btn-quiet" onClick={() => setMode('move')}>Move</button>
                </>
              ) : <button className="btn-quiet col-span-2" disabled={busy} onClick={undo}>Put back on the shelf</button>}
            </div>
          ) : <Notice tone="info">Only staff at {placeName(item.building)} and campus admins can change this item.</Notice>}
          {actionError && <Notice>{actionError}</Notice>}

          {open.length > 0 && (
            <Part title={open.length === 1 ? 'Someone has claimed this' : `${open.length} people have claimed this`}>
              <p className="text-ink-soft">Compare what they said before handing it over.</p>
              <Link className="btn-text" to={`/admin/${campus.slug}/requests`}>Review claims</Link>
            </Part>
          )}
          {item.status === 'available' && data.seekers.length > 0 && (
            <Part title="Students looking for something like this">
              <ul className="space-y-2">
                {data.seekers.map((s, n) => <li key={n} className="rounded-lg bg-gold-50 px-3 py-2"><strong className="font-semibold">{s.description}</strong><br /><span className="text-sm text-ink-soft">Lost {when(s.lost_on)}{s.last_seen && `, ${s.last_seen}`}</span></li>)}
              </ul>
            </Part>
          )}
          <Part title="Details">
            <dl className="grid grid-cols-[110px_1fr] gap-y-2">
              <dt className="text-ink-soft">Kept at</dt><dd>{placeName(item.building)}</dd>
              <dt className="text-ink-soft">Found</dt><dd>{item.specific_location}, {when(item.date_found)}</dd>
              {item.additional_notes && <><dt className="text-ink-soft">Notes</dt><dd className="whitespace-pre-wrap">{item.additional_notes}</dd></>}
            </dl>
          </Part>
          <Part title="History"><History events={data.history} /></Part>
          {canManage(item.building) && <button className="btn-text !text-red-700" onClick={() => setMode('delete')}>Delete item</button>}
        </div>
      )}
    </Dialog>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line pt-4"><h4 className="mb-2 font-display text-lg font-semibold">{title}</h4>{children}</section>
);

const Collected = ({ pickup }: { pickup: Pickup }) => (
  <Notice tone="good">Collected by <strong>{pickup.owner_name}</strong>{pickup.owner_email && ` (${pickup.owner_email})`} on {formatMoment(pickup.created_at)}.</Notice>
);

const FIELD_NAMES: Record<string, string> = {
  description: 'description', category: 'kind', specific_location: 'where it was found', date_found: 'date found', photo_url: 'photo',
  additional_notes: 'notes', sensitive: 'privacy', is_high_value: 'value', building: 'building',
};
function describe({ kind, detail }: ItemEvent): string {
  switch (kind) {
    case 'logged': return detail.building ? `Logged at ${placeName(detail.building)}` : 'Logged';
    case 'edited': return detail.fields?.length ? `Changed ${detail.fields.map((f) => FIELD_NAMES[f] ?? f).join(', ')}` : 'Edited';
    case 'moved': return `Moved from ${placeName(detail.from ?? '')} to ${placeName(detail.to ?? '')}`;
    case 'handed_over': return 'Handed over';
    case 'returned_to_desk': return 'Put back on the shelf';
    case 'deleted': return 'Deleted';
  }
}
function History({ events }: { events: ItemEvent[] }) {
  if (events.length === 0) return <p className="text-ink-soft">No history was kept before this version.</p>;
  return (
    <ol className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line-strong">
      {events.map((event) => (
        <li key={event.id} className="relative before:absolute before:-left-5 before:top-1.5 before:h-[11px] before:w-[11px] before:rounded-full before:border-2 before:border-brand-600 before:bg-white">
          <p className="font-medium">{describe(event)}</p>
          <p className="text-sm text-ink-soft">{formatMoment(event.created_at)}{event.actor_name && `, ${event.actor_name}`}</p>
        </li>
      ))}
    </ol>
  );
}

function Edit({ item, onSaved }: { item: StaffItem; onSaved: () => Promise<void> }) {
  const backend = useBackend();
  const toast = useToast();
  const { categories } = useDesk();
  const { busy, error, run } = useAction();
  const [photo, setPhoto] = useState<File | null>(null);
  const [fields, setFields] = useState<Fields>({
    description: item.description, category: item.category, building: item.building, specific_location: item.specific_location, date_found: item.date_found,
    additional_notes: item.additional_notes, sensitive: item.sensitive, is_high_value: item.is_high_value,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      let photo_url = fields.sensitive ? null : item.photo_url;
      if (photo && !fields.sensitive) photo_url = await backend.uploadPhoto(photo);
      await backend.saveItem(item.id, { ...fields, additional_notes: fields.additional_notes?.trim() || null, photo_url });
      if (item.photo_url && photo_url !== item.photo_url) void backend.deletePhoto(item.photo_url);
      toast('Saved');
      await onSaved();
    });
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <ItemFields value={fields} onChange={setFields} categories={categories} />
      {fields.sensitive
        ? item.photo_url && <Notice tone="info">Saving will delete the current photo, because the item shows personal details.</Notice>
        : <PhotoPicker label={item.photo_url ? 'Replace the photo' : 'Add a photo'} photo={photo} onChange={setPhoto} />}
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary w-full" disabled={busy}>Save changes</button>
    </form>
  );
}

function HandOver({ item, claims, onDone }: { item: StaffItem; claims: StaffClaim[]; onDone: () => Promise<void> }) {
  const backend = useBackend();
  const { busy, error, run } = useAction();
  const [claim, setClaim] = useState<StaffClaim | undefined>(claims.find((c) => c.status === 'approved'));
  const [name, setName] = useState(claim?.contact_name ?? '');
  const [email, setEmail] = useState(claim?.contact_email ?? '');
  const choose = (next?: StaffClaim) => {
    setClaim(next);
    setName(next?.contact_name ?? '');
    setEmail(next?.contact_email ?? '');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => { await backend.handOver(item.id, name, email, claim?.id); await onDone(); });
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <p>Check a photo ID, then record who is taking <strong className="font-semibold">{item.description}</strong>.</p>
      {claims.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 font-semibold">Who is collecting it?</legend>
          {[...claims, undefined].map((c) => (
            <label key={c?.id ?? 'other'} className="flex cursor-pointer gap-3 rounded-lg border border-line-strong p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="radio" name="claim" className="mt-1 h-4 w-4 accent-brand-600" checked={claim === c} onChange={() => choose(c)} />
              <span>{c ? <><strong className="font-semibold">{c.contact_name}</strong>{c.status === 'approved' && ' (approved)'}<br /><span className="text-sm text-ink-soft">{c.proof}</span></> : 'Someone else'}</span>
            </label>
          ))}
        </fieldset>
      )}
      <Field label="Full name">{(id) => <input id={id} className="input" required minLength={2} maxLength={120} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label="Email (optional)">{(id) => <input id={id} type="email" className="input" maxLength={200} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      {claims.length > (claim ? 1 : 0) && <p className="text-sm text-ink-soft">Other claims on this item will be closed.</p>}
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary w-full" disabled={busy}>Confirm hand over</button>
    </form>
  );
}
