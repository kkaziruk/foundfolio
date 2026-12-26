import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { Building } from '../../data/types';
import { placeName } from '../../lib/display';
import { useAction, useLoad } from '../../lib/useLoad';
import { Field, Notice } from '../../ui';
import { PhotoPicker } from '../../ui/PhotoPicker';
import { useSession } from '../session';

export default function FoundPage() {
  const backend = useBackend();
  const { campus } = useSession();
  const { data: buildings = [] } = useLoad<Building[]>(() => backend.buildings(), campus.slug);
  const { busy, error, run, setError } = useAction();
  const [photo, setPhoto] = useState<File | null>(null);
  const [building, setBuilding] = useState('');
  const [description, setDescription] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const place = buildings.find((b) => b.id === building);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!photo) return setError('Add a photo so the desk knows what to expect.');
    if (await run(() => backend.reportFound(photo, building, description.trim(), note.trim()))) setDone(true);
  };
  const again = () => {
    setPhoto(null);
    setDescription('');
    setNote('');
    setDone(false);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-16 text-center">
        <h1 className="shout text-pretty text-3xl">Now hand it in at {place && placeName(place.name)}</h1>
        <p className="mt-3 text-lg text-ink-soft">The desk has your photo.{place?.claim_hours && ` Open: ${place.claim_hours}.`}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button className="btn-quiet" onClick={again}>Report another item</button>
          <Link className="btn-quiet" to={`/${campus.slug}`}>Back to search</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 md:pt-8">
      <h1 className="shout text-3xl sm:text-4xl">I found something</h1>
      <p className="mt-2 text-ink-soft md:text-lg">Send a photo, then hand the item in at a desk. <span className="max-md:mt-2 max-md:block max-md:text-base">Keep wallets closed. Found a loose ID or bank card? Skip this form and just hand it in.</span></p>
      <form onSubmit={submit} className="md:tag mt-5 grid items-start gap-5 md:mt-6 md:grid-cols-2 md:gap-6 md:rounded-b-xl md:px-6 md:pt-10 md:pb-6">
        <PhotoPicker label="Take or choose a photo" photo={photo} onChange={setPhoto} />
        <div className="space-y-5">
        <Field label="What is it?">
          {(id) => <input id={id} className="input" required minLength={3} maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Grey scarf" />}
        </Field>
        <Field label="Which desk are you taking it to?">
          {(id) => (
            <select id={id} className="input" required value={building} onChange={(e) => setBuilding(e.target.value)}>
              <option value="" disabled>Choose a building</option>
              {buildings.map((b) => <option key={b.id} value={b.id}>{placeName(b.name)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Where was it? (optional)">
          {(id) => <input id={id} className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="On a chair by the printers" />}
        </Field>
        {error && <Notice>{error}</Notice>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending' : 'Send photo'}</button>
        </div>
      </form>
    </div>
  );
}
