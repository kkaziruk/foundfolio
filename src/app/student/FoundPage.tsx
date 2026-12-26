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
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const place = buildings.find((b) => b.id === building);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!photo) return setError('Add a photo so the desk knows what to expect.');
    if (await run(() => backend.reportFound(photo, building, note.trim()))) setDone(true);
  };
  const again = () => {
    setPhoto(null);
    setNote('');
    setDone(false);
  };

  if (done) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-16 text-center">
        <h1 className="text-3xl font-bold">Thank you</h1>
        <p className="mt-3 text-lg text-ink-soft">
          Now hand it in at <strong className="text-ink">{place && placeName(place.name)}</strong>{place?.claim_hours && ` (${place.claim_hours})`}. The desk has your photo and will list it once it arrives.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button className="btn-primary" onClick={again}>Report another item</button>
          <Link className="btn-quiet" to={`/${campus.slug}`}>Back to search</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <h1 className="text-3xl font-bold sm:text-4xl">I found something</h1>
      <p className="mt-2 text-lg text-ink-soft">Take a photo, then hand the item in at the nearest desk.</p>
      <form onSubmit={submit} className="panel mt-6 space-y-5 p-5">
        <PhotoPicker label="Take or choose a photo" photo={photo} onChange={setPhoto} />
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
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending' : 'Send to the desk'}</button>
        <p className="text-center text-sm text-ink-soft">Location data is removed from your photo before it is sent.</p>
      </form>
    </div>
  );
}
