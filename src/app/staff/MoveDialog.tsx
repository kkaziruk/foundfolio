import { useState, type FormEvent } from 'react';
import { useBackend } from '../../data/backend';
import type { StaffItem } from '../../data/types';
import { placeName, plural } from '../../lib/display';
import { useAction } from '../../lib/useLoad';
import { Dialog, Field, Notice, useToast } from '../../ui';
import { useDesk } from './StaffLayout';

export function MoveDialog({ items, onClose, onMoved }: { items: StaffItem[]; onClose: () => void; onMoved: () => void }) {
  const backend = useBackend();
  const toast = useToast();
  const { buildings } = useDesk();
  const { busy, error, run } = useAction();
  const [building, setBuilding] = useState('');
  const [spot, setSpot] = useState('');
  const from = new Set(items.map((i) => i.building));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!(await run(() => backend.moveItems(items.map((i) => i.id), building, spot.trim())))) return;
    toast(`Moved ${plural(items.length, 'item')} to ${placeName(building)}`);
    onMoved();
  };
  return (
    <Dialog title={items.length === 1 ? 'Move this item' : `Move ${items.length} items`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Send to">
          {(id) => (
            <select id={id} className="input" required value={building} onChange={(e) => setBuilding(e.target.value)}>
              <option value="" disabled>Choose a building</option>
              {buildings.filter((b) => from.size > 1 || !from.has(b.name)).map((b) => <option key={b.id} value={b.name}>{placeName(b.name)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Where it is kept there (optional)">
          {(id) => <input id={id} className="input" maxLength={200} value={spot} onChange={(e) => setSpot(e.target.value)} placeholder="Front desk, shelf B" />}
        </Field>
        <p className="text-sm text-ink-soft">The desk there takes over, and the move is kept in the item's history.</p>
        {error && <Notice>{error}</Notice>}
        <button className="btn-primary w-full" disabled={busy}>Move</button>
      </form>
    </Dialog>
  );
}
