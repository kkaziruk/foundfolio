import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { Building, Invite } from '../../data/types';
import { placeName } from '../../lib/display';
import { useAction, useLoad } from '../../lib/useLoad';
import { Confirm, Field, LoadError, Notice, Segmented, Spinner, useToast } from '../../ui';
import { useAuth, useSession } from '../session';
import { Flyer } from './Flyer';
import { PageTitle, useDesk } from './StaffLayout';

type Tab = 'campus' | 'buildings' | 'staff' | 'flyer';

export default function SettingsPage() {
  const { role, building } = useSession();
  const { buildings } = useDesk();
  const [params, setParams] = useSearchParams();
  const admin = role === 'campus_admin';
  const tabs: { value: Tab; label: string }[] = admin
    ? [{ value: 'campus', label: 'Campus' }, { value: 'buildings', label: 'Buildings' }, { value: 'staff', label: 'Staff' }, { value: 'flyer', label: 'Flyer' }]
    : [{ value: 'buildings', label: 'Opening hours' }, { value: 'flyer', label: 'Flyer' }];
  const tab = tabs.find((t) => t.value === params.get('tab'))?.value ?? tabs[0].value;
  const mine = buildings.find((b) => b.id === building?.id);

  return (
    <>
      <div className="print:hidden">
        <PageTitle>Settings</PageTitle>
        <div className="mb-5 max-w-md"><Segmented<Tab> label="Settings" value={tab} options={tabs} onChange={(t) => setParams({ tab: t }, { replace: true })} /></div>
      </div>
      {tab === 'campus' && <CampusSettings />}
      {tab === 'buildings' && (admin ? <Buildings /> : mine && <div className="panel max-w-2xl p-6"><p className="mb-4 text-ink-soft">Students see these on your items.</p><Hours building={mine} /></div>)}
      {tab === 'staff' && <Staff />}
      {tab === 'flyer' && <Flyer />}
    </>
  );
}

function CampusSettings() {
  const backend = useBackend();
  const toast = useToast();
  const { campus } = useSession();
  const { refresh } = useAuth();
  const { busy, error, run } = useAction();
  const [email, setEmail] = useState(campus.contact_email ?? '');
  const [days, setDays] = useState(String(campus.hold_days));
  const [policy, setPolicy] = useState(campus.policy_note ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await backend.saveCampus({ contact_email: email.trim() || null, hold_days: Number(days), policy_note: policy.trim() || null });
      await refresh();
      toast('Saved');
    });
  };
  return (
    <form onSubmit={submit} className="panel max-w-2xl space-y-5 p-6">
      <Field label="Contact email" hint="Students see this.">{(id) => <input id={id} type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Field label="Days to keep an item" hint="Older items are listed separately under Items.">{(id) => <input id={id} type="number" min={1} max={365} required className="input !w-32" value={days} onChange={(e) => setDays(e.target.value)} />}</Field>
      <Field label="What students should know" hint="For example, what happens to unclaimed items.">{(id) => <textarea id={id} className="input" rows={3} maxLength={500} value={policy} onChange={(e) => setPolicy(e.target.value)} />}</Field>
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary" disabled={busy}>Save</button>
    </form>
  );
}

function Hours({ building }: { building: Building }) {
  const backend = useBackend();
  const toast = useToast();
  const { reload } = useDesk();
  const { busy, error, run } = useAction();
  const [hours, setHours] = useState(building.claim_hours ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => { await backend.saveHours(building.id, hours.trim()); await reload(); toast('Hours saved'); });
  };
  return (
    <form onSubmit={submit}>
      <div className="flex gap-2">
        <input className="input" aria-label={`Opening hours at ${building.name}`} maxLength={200} placeholder="Mon to Fri 8am to 8pm" value={hours} onChange={(e) => setHours(e.target.value)} />
        <button className="btn-quiet" disabled={busy || hours.trim() === (building.claim_hours ?? '')}>Save</button>
      </div>
      {error && <div className="mt-2"><Notice>{error}</Notice></div>}
    </form>
  );
}

function Buildings() {
  const backend = useBackend();
  const toast = useToast();
  const { buildings, reload } = useDesk();
  const add = useAction();
  const remove = useAction();
  const [name, setName] = useState('');
  const [doomed, setDoomed] = useState<Building | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void add.run(async () => { await backend.addBuilding(name.trim()); setName(''); await reload(); toast('Building added'); });
  };
  return (
    <div className="max-w-3xl">
      <form onSubmit={submit} className="flex gap-2">
        <input className="input" aria-label="Name of the new building" required maxLength={120} placeholder="Name of a building" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-primary" disabled={add.busy}>Add</button>
      </form>
      {add.error && <div className="mt-2"><Notice>{add.error}</Notice></div>}
      <ul className="panel mt-4 divide-y divide-line px-5">
        <li aria-hidden="true" className="hidden grid-cols-[160px_1fr_64px] gap-x-4 py-2.5 text-sm text-ink-soft sm:grid"><span>Building</span><span>Opening hours</span></li>
        {buildings.map((b) => (
          <li key={b.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 [&:nth-child(2)]:max-sm:!border-t-0 sm:grid-cols-[160px_1fr_64px]">
            <span className="font-semibold">{placeName(b.name)}<span className="font-normal text-ink-soft sm:hidden">, opening hours</span></span>
            <div className="order-last col-span-2 sm:order-none sm:col-span-1"><Hours building={b} /></div>
            {!b.is_system && <button className="btn-text justify-self-end !text-red-700" onClick={() => { remove.setError(''); setDoomed(b); }}>Delete</button>}
          </li>
        ))}
      </ul>
      {doomed && (
        <Confirm title={`Delete ${placeName(doomed.name)}?`} action="Delete" busy={remove.busy} error={remove.error} onClose={() => setDoomed(null)}
          onConfirm={() => remove.run(async () => { await backend.deleteBuilding(doomed.id); setDoomed(null); await reload(); toast('Building deleted'); })}>
          Its front desk staff lose access. Move its items to another building first, or they stay listed under the old name.
        </Confirm>
      )}
    </div>
  );
}

function Staff() {
  const backend = useBackend();
  const toast = useToast();
  const { email: me } = useSession();
  const { buildings } = useDesk();
  const { data: invites, error: loadError, reload } = useLoad(() => backend.invites(), '');
  const { busy, error, run, setError } = useAction();
  const removal = useAction();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Invite['role']>('building_manager');
  const [building, setBuilding] = useState('');
  const [doomed, setDoomed] = useState<Invite | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (role === 'building_manager' && !building) return setError('Choose the building they work at.');
    void run(async () => {
      const emailed = await backend.invite(email.trim().toLowerCase(), role, role === 'building_manager' ? building : null);
      setEmail('');
      await reload();
      toast(emailed ? 'Invitation sent' : 'Access saved. Ask them to sign in with this email.');
    });
  };
  return (
    <div className="max-w-3xl">
      <form onSubmit={submit} className="panel space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Email">{(id) => <input id={id} type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@campus.edu" />}</Field>
          <Field label="Role">
            {(id) => <select id={id} className="input" value={role} onChange={(e) => setRole(e.target.value as Invite['role'])}><option value="building_manager">Front desk, one building</option><option value="campus_admin">Campus admin</option></select>}
          </Field>
          {role === 'building_manager' && (
            <Field label="Building">
              {(id) => <select id={id} className="input" value={building} onChange={(e) => setBuilding(e.target.value)}><option value="" disabled>Choose one</option>{buildings.map((b) => <option key={b.id} value={b.id}>{placeName(b.name)}</option>)}</select>}
            </Field>
          )}
        </div>
        {error && <Notice>{error}</Notice>}
        <button className="btn-primary" disabled={busy}>Give access</button>
      </form>
      {loadError && !invites && <div className="mt-5"><LoadError message={loadError} retry={reload} /></div>}
      {!invites && !loadError && <Spinner />}
      {invites && (
        <ul className="panel mt-4 divide-y divide-line px-5">
          {invites.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-4 py-2">
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{i.email}</span><span className="text-sm text-ink-soft">{i.role === 'campus_admin' ? 'Campus admin' : placeName(buildings.find((b) => b.id === i.building_id)?.name ?? 'No building')}</span></span>
              {i.email === me ? <span className="text-sm text-ink-soft">You</span> : <button className="btn-text !text-red-700" onClick={() => { removal.setError(''); setDoomed(i); }}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
      {doomed && (
        <Confirm title="Remove access?" action="Remove access" busy={removal.busy} error={removal.error} onClose={() => setDoomed(null)}
          onConfirm={() => removal.run(async () => { await backend.removeInvite(doomed.id); setDoomed(null); await reload(); toast('Access removed'); })}>
          {doomed.email} will lose staff access right away. Items they logged stay.
        </Confirm>
      )}
    </div>
  );
}
