import { useState, type FormEvent } from 'react';
import { useBackend } from '../../data/backend';
import type { Category } from '../../data/types';
import { toDay } from '../../lib/dates';
import { useAction, useLoad } from '../../lib/useLoad';
import { Dialog, Field, Notice, useToast } from '../../ui';

/** Keeps looking for something after the student has left. */
export function AlertDialog({ description = '', category = '', onClose, onSaved }: {
  description?: string; category?: string; onClose: () => void; onSaved: () => void;
}) {
  const backend = useBackend();
  const toast = useToast();
  const { busy, error, run } = useAction();
  const { data: categories = [] } = useLoad<Category[]>(() => backend.categories(), '');
  const [form, setForm] = useState({ description, category, last_seen: '', lost_on: toDay() });
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!(await run(() => backend.addLostReport(form)))) return;
    toast('Saved. Matches will show under My items.');
    onSaved();
  };
  return (
    <Dialog title="Tell me when it turns up" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="What did you lose?" hint="Color, brand and anything unusual help most.">
          {(id) => <input id={id} className="input" required minLength={3} maxLength={300} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Blue Hydro Flask with a dent" />}
        </Field>
        <Field label="Kind of item">
          {(id) => (
            <select id={id} className="input" value={form.category} onChange={(e) => set({ category: e.target.value })}>
              <option value="">Not sure</option>
              {categories.map((c) => <option key={c.name}>{c.name}</option>)}
            </select>
          )}
        </Field>
        <Field label="Where did you last have it?">
          {(id) => <input id={id} className="input" maxLength={200} value={form.last_seen} onChange={(e) => set({ last_seen: e.target.value })} placeholder="Library, second floor" />}
        </Field>
        <Field label="When did you lose it?">
          {(id) => <input id={id} type="date" className="input" required max={toDay()} value={form.lost_on} onChange={(e) => set({ lost_on: e.target.value })} />}
        </Field>
        {error && <Notice>{error}</Notice>}
        <button className="btn-primary w-full" disabled={busy}>Watch for it</button>
        <p className="text-center text-sm text-ink-soft">Desk staff see the description and place, never your name.</p>
      </form>
    </Dialog>
  );
}
