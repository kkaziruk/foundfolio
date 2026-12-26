import { Camera, RefreshCw } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { preparePhoto } from '../lib/photo';
import { messageOf } from '../lib/useLoad';
import { cx, Notice } from '.';

/** Takes or chooses one photo, shrinks it and removes its location data before handing it on. */
export function PhotoPicker({ label, photo, onChange }: { label: string; photo: File | null; onChange: (photo: File | null) => void }) {
  const id = useId();
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!photo) return setPreview('');
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      onChange(await preparePhoto(file));
    } catch (e) {
      setError(messageOf(e));
    }
  };

  return (
    <div className="grid gap-2">
      <input
        id={id} type="file" accept="image/*" className="peer sr-only"
        onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }}
      />
      <label
        htmlFor={id}
        className={cx(
          'relative flex w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl text-center font-semibold peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-link',
          preview ? 'aspect-[4/3]' : 'aspect-[5/2] md:aspect-[4/3]',
          preview ? 'bg-deep' : 'border border-line-strong bg-card md:border-2 md:border-dashed md:bg-shelf text-ink hover:border-link hover:bg-link-wash',
        )}
      >
        {preview ? (
          <>
            <img src={preview} alt="Your photo" className="h-full w-full object-contain" />
            <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-card px-3 py-2 text-sm"><RefreshCw className="h-4 w-4" /> Change photo</span>
          </>
        ) : (
          <><Camera className="h-8 w-8 text-link" />{label}</>
        )}
      </label>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
