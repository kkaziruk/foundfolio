import { useRef } from 'react';
import { PICTURED } from '../../data/kinds';
import type { Building, Category, ItemDraft } from '../../data/types';
import { toDay } from '../../lib/dates';
import { placeName } from '../../lib/display';
import { guessCategory } from '../../lib/match';
import { cx, Field } from '../../ui';

export type Fields = Omit<ItemDraft, 'photo_url'>;

/** Choosing a kind of item also sets whether it is valuable or private. Staff can change both. */
export function withCategory(fields: Fields, name: string, categories: Category[]): Fields {
  const category = categories.find((c) => c.name === name);
  return { ...fields, category: name, is_high_value: category?.is_high_value ?? false, sensitive: category?.is_sensitive ?? false };
}

export function ItemFields({ value, onChange, buildings, categories, narrow }: {
  value: Fields; onChange: (value: Fields) => void;
  /** Left out when the building is already decided. */
  buildings?: Building[];
  categories: Category[];
  /** In a side panel, which is narrow on any screen. */
  narrow?: boolean;
}) {
  const set = (patch: Partial<Fields>) => onChange({ ...value, ...patch });
  /** The kind worked out from the words. It follows them until someone chooses a kind. */
  const guessed = useRef('');
  const describe = (description: string) => {
    const guess = guessCategory(description, categories);
    if (!guess || guess === value.category || (value.category && value.category !== guessed.current)) return set({ description });
    guessed.current = guess;
    onChange(withCategory({ ...value, description }, guess, categories));
  };
  return (
    <div className="space-y-4">
      <Field label="Description" hint="Students see this. Leave out marks and contents.">
        {(id) => <input id={id} className="input" required minLength={3} maxLength={300} value={value.description} onChange={(e) => describe(e.target.value)} placeholder="Black over-ear headphones" />}
      </Field>
      <div role="group" aria-label="Common kinds" className={cx('-mx-1 hidden grid-cols-4 gap-1 md:grid', !narrow && 'sm:grid-cols-8')}>
        {PICTURED.filter(([name]) => categories.some((c) => c.name === name)).slice(0, 8).map(([name, label, picture]) => (
          <button key={name} type="button" aria-pressed={value.category === name} onClick={() => onChange(withCategory(value, name, categories))}
            className={cx('flex flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[13px] font-semibold', value.category === name ? 'bg-link-wash text-link ring-2 ring-inset ring-link' : 'text-ink-soft hover:bg-shelf hover:text-ink')}>
            <span className="grid h-9 place-items-center"><img src={picture} alt="" className="max-h-9 max-w-[44px]" /></span>{label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kind of item">
          {(id) => (
            <select id={id} className="input" required value={value.category} onChange={(e) => onChange(withCategory(value, e.target.value, categories))}>
              <option value="" disabled>Choose one</option>
              {categories.map((c) => <option key={c.name}>{c.name}</option>)}
            </select>
          )}
        </Field>
        <Field label="Date found">
          {(id) => <input id={id} type="date" className="input" required max={toDay()} value={value.date_found} onChange={(e) => set({ date_found: e.target.value })} />}
        </Field>
      </div>
      <div className={cx('grid gap-4', buildings && 'sm:grid-cols-2')}>
      {buildings && (
        <Field label="Kept at">
          {(id) => (
            <select id={id} className="input" required value={value.building} onChange={(e) => set({ building: e.target.value })}>
              <option value="" disabled>Choose a building</option>
              {buildings.map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
            </select>
          )}
        </Field>
      )}
      <Field label="Where it was found">
        {(id) => <input id={id} className="input" required maxLength={200} value={value.specific_location} onChange={(e) => set({ specific_location: e.target.value })} placeholder="Third floor, desk 14" />}
      </Field>
      </div>
      <Field label="Staff notes (optional)" hint="Marks and contents, for checking a claim. Students never see these.">
        {(id) => <textarea id={id} className="input" rows={2} maxLength={1000} value={value.additional_notes ?? ''} onChange={(e) => set({ additional_notes: e.target.value })} />}
      </Field>
      <fieldset className="grid gap-x-4 sm:grid-cols-2">
        <legend className="sr-only">Handling</legend>
        <Check label="Valuable" hint="Photo hidden from students" checked={value.is_high_value} onChange={(is_high_value) => set({ is_high_value })} />
        <Check label="Private" hint="Personal details. No photo kept." checked={value.sensitive} onChange={(sensitive) => set({ sensitive })} />
      </fieldset>
    </div>
  );
}

function Check({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
      <input type="checkbox" className="h-5 w-5 accent-link" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="leading-tight"><span className="block font-semibold">{label}</span><span className="text-sm text-ink-soft">{hint}</span></span>
    </label>
  );
}
