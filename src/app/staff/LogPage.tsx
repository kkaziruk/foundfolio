import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { StaffItem } from '../../data/types';
import { toDay } from '../../lib/dates';
import { placeName, plural } from '../../lib/display';
import { messageOf, useAction } from '../../lib/useLoad';
import { cx, Notice } from '../../ui';
import { PhotoPicker } from '../../ui/PhotoPicker';
import { useSession } from '../session';
import { ItemFields, withCategory, type Fields } from './ItemFields';
import { PageTitle, useDesk } from './StaffLayout';

const blank = (building: string): Fields => ({
  description: '', category: '', building, specific_location: '', date_found: toDay(), additional_notes: '', sensitive: false, is_high_value: false,
});

export default function LogPage() {
  const backend = useBackend();
  const { building, campus } = useSession();
  const { buildings, categories } = useDesk();
  const { busy, error, run } = useAction();
  const [fields, setFields] = useState(blank(building?.name ?? ''));
  const [photo, setPhoto] = useState<File | null>(null);
  const [reading, setReading] = useState<'' | 'busy' | 'done' | 'failed'>('');
  const [readingNote, setReadingNote] = useState('');
  const [logged, setLogged] = useState<{ item: StaffItem; seekers: number } | null>(null);
  /** The uploaded photo, until an item owns it. Anything left here is deleted. */
  const pending = useRef<string | null>(null);

  const discard = () => {
    const url = pending.current;
    pending.current = null;
    if (url) void backend.deletePhoto(url);
  };
  useEffect(() => () => {
    if (pending.current) void backend.deletePhoto(pending.current);
  }, [backend]);

  const choose = async (file: File | null) => {
    setPhoto(file);
    discard();
    if (!file || !backend.readsPhotos) return setReading('');
    setReading('busy');
    try {
      const url = await backend.uploadPhoto(file);
      pending.current = url;
      const guess = await backend.suggest(url);
      // Never overwrite what someone typed while the photo was being read.
      setFields((now) => {
        const next = now.category ? now : withCategory(now, guess.category, categories);
        return { ...next, description: now.description || guess.description, is_high_value: next.is_high_value || guess.high_value, sensitive: next.sensitive || guess.sensitive };
      });
      setReading('done');
    } catch (e) {
      setReadingNote(messageOf(e));
      setReading('failed');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await run(async () => {
      if (photo && !pending.current) pending.current = await backend.uploadPhoto(photo);
      if (fields.sensitive) discard();
      const item = await backend.logItem({ ...fields, additional_notes: fields.additional_notes?.trim() || null, photo_url: pending.current });
      pending.current = null;
      // The item is saved. Not being able to count seekers must not look like a failure.
      const seekers = await backend.seekers(item.id).catch(() => []);
      setLogged({ item, seekers: seekers.length });
    });
  };
  const again = () => {
    setFields(blank(fields.building));
    setPhoto(null);
    setReading('');
    setLogged(null);
  };

  if (logged) {
    return (
      <div className="mx-auto max-w-md pt-10 text-center">
        <div>
          <div className="tag rounded-b-2xl px-6 pb-7 pt-8 md:pt-12">
            <p className="text-ink-soft">Write this on the tag</p>
            <p className="stamp mt-1 text-[88px] leading-none">{logged.item.tag}</p>
            <h1 className="shout mt-4 text-xl font-semibold">{logged.item.description}</h1>
            <p className="text-ink-soft">{placeName(logged.item.building)}</p>
          </div>
        </div>
        {logged.seekers > 0 && <div className="mt-5 text-left"><Notice tone="good">{plural(logged.seekers, 'student')} described something like this. {logged.seekers === 1 ? 'They' : 'Each of them'} can see it under My items now.</Notice></div>}
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn-primary" onClick={again} autoFocus>Log another</button>
          <Link className="btn-quiet" to={`/admin/${campus.slug}?item=${logged.item.id}`}>Open item</Link>
        </div>
      </div>
    );
  }
  return (
    <>
      <PageTitle>Log item</PageTitle>
      <form onSubmit={submit} className="grid max-w-6xl items-start gap-5 lg:grid-cols-[340px_1fr]">
        <div className="space-y-3">
          {/* The tag fills in as they type, so what gets printed is never a surprise. */}
          <div className="md:tag md:rounded-b-xl md:px-3 md:pb-4 md:pt-9">
            <PhotoPicker label="Take or choose a photo" photo={photo} onChange={choose} />
            <div className="hidden px-1 pt-3 md:block" aria-hidden="true">
              <p className={cx('line-clamp-2 font-display text-xl font-bold leading-snug', !fields.description && 'text-ink-faint/60')}>{fields.description || 'What is it?'}</p>
              <p className="mt-1 text-sm text-ink-soft">{fields.building ? placeName(fields.building) : 'Building'}{fields.specific_location && `, ${fields.specific_location}`}</p>
              <p className="mt-3 flex items-baseline justify-between text-sm text-ink-soft"><span>Tag number</span><span>Given when you save</span></p>
            </div>
          </div>
          {reading === 'busy' && <p role="status" className="text-ink-soft">Reading the photo. You can start typing.</p>}
          {reading === 'done' && <Notice tone="good">Details filled in from the photo. Check them first.</Notice>}
          {reading === 'failed' && <Notice tone="info">{readingNote}</Notice>}
          {fields.sensitive && photo && <Notice tone="info">This photo will be deleted because the item shows personal details.</Notice>}
        </div>
        <div className="space-y-4 md:panel md:p-6">
          <ItemFields value={fields} onChange={setFields} categories={categories} buildings={building ? undefined : buildings} />
          {error && <Notice>{error}</Notice>}
          <button className="btn-primary w-full sm:w-auto sm:px-10" disabled={busy || reading === 'busy'}>{busy ? 'Saving' : 'Log item'}</button>
        </div>
      </form>
    </>
  );
}
