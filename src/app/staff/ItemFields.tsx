import type { Building, Category, ItemDraft } from '../../data/types';
import { toDay } from '../../lib/dates';
import { placeName } from '../../lib/display';
import { Field } from '../../ui';

export type Fields = Omit<ItemDraft, 'photo_url'>;

/** Choosing a kind of item also sets whether it is valuable or private. Staff can change both. */
export function withCategory(fields: Fields, name: string, categories: Category[]): Fields {
  const category = categories.find((c) => c.name === name);
  return { ...fields, category: name, is_high_value: category?.is_high_value ?? false, sensitive: category?.is_sensitive ?? false };
}

export function ItemFields({ value, onChange, buildings, categories }: {
  value: Fields; onChange: (value: Fields) => void;
  /** Left out when the building is already decided. */
  buildings?: Building[];
  categories: Category[];
}) {
  const set = (patch: Partial<Fields>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-4">
      <Field label="Description" hint="Students see this. Leave out details only the owner would know.">
        {(id) => <input id={id} className="input" required minLength={3} maxLength={300} value={value.description} onChange={(e) => set({ description: e.target.value })} placeholder="Black Sony over-ear headphones" />}
      </Field>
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
      <Field label="Private notes (optional)" hint="Staff only. Use them to check a claim.">
        {(id) => <textarea id={id} className="input" rows={2} maxLength={1000} value={value.additional_notes ?? ''} onChange={(e) => set({ additional_notes: e.target.value })} />}
      </Field>
      <fieldset className="space-y-1">
        <legend className="sr-only">Handling</legend>
        <Check label="Valuable" hint="Reminds staff after 72 hours on the shelf" checked={value.is_high_value} onChange={(is_high_value) => set({ is_high_value })} />
        <Check label="Shows personal details" hint="The photo is never kept" checked={value.sensitive} onChange={(sensitive) => set({ sensitive })} />
      </fieldset>
    </div>
  );
}

function Check({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
      <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="font-semibold">{label}</span> <span className="text-sm text-ink-soft">{hint}</span></span>
    </label>
  );
}
