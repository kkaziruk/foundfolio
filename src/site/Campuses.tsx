import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBackend } from '../data/backend';
import { useAction } from '../lib/useLoad';
import { cx, Field, Notice, Wordmark } from '../ui';
import deskShot from './desk.webp';
import { Foot } from './Foot';
import insightsShot from './insights.webp';
import searchShot from './search.webp';

const TOUR = [
  { name: 'Search', shot: searchShot, alt: 'Search results for a black headset, best match first', line: '“Black headset” also finds “Black over-ear headphones”. If a thing is not there yet, students are told when it turns up.' },
  { name: 'Claims', shot: deskShot, alt: 'Two students claim the same wallet, with their answers side by side', line: 'Students say something only the owner would know, and staff compare the answers. Every hand-over keeps a name and a time.' },
  { name: 'Insights', shot: insightsShot, alt: 'Charts of items logged and returned, with the time it takes to return them', line: 'See how much comes in, how much goes home and how long it takes, for each building.' },
];

const QUESTIONS: [string, string][] = [
  ['How do students get in?', 'They sign in with their campus Google account in any browser. There is no app to install.'],
  ['What can students see?', 'The description, photo, building and date of each item. Never who found it, where exactly it was, or the private notes staff keep to check a claim. Photos of IDs and other private items are not kept at all.'],
  ['Who can hand an item over?', 'Staff at the building that has it, and campus admins. Each hand-over records who took the item, who gave it and when.'],
  ['Do we need new equipment?', 'No. Staff log items on a phone or a computer. Each item gets a six-character number to write on its tag.'],
  ['What does the pilot include?', 'Thirty days free, with setup, staff training and support.'],
];

/** For the people who decide whether a campus uses it. */
export default function Campuses() {
  const [tab, setTab] = useState(0);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const { shot, alt, line } = TOUR[tab];
  return (
    <div className="flex flex-1 flex-col bg-shelf text-[17px]">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6"><Link to="/about"><Wordmark /></Link></header>
      <main className="mx-auto w-full max-w-6xl px-4 pb-12 pt-4 sm:px-6 sm:pt-8">
        <div className="grid items-center gap-x-14 gap-y-6 lg:grid-cols-[1fr_1.5fr]">
          <div>
            <h1 className="text-5xl font-extrabold leading-[.92] sm:text-6xl">One lost and found for the whole campus.</h1>
            <div role="group" aria-label="What it does" className="mt-6 flex gap-2">
              {TOUR.map((t, n) => <button key={t.name} aria-pressed={n === tab} onClick={() => setTab(n)} className={cx('min-h-[44px] rounded-lg px-4 font-semibold transition-colors', n === tab ? 'bg-ink text-white' : 'bg-white hover:bg-line')}>{t.name}</button>)}
            </div>
            <p className="mt-4 min-h-[7.5rem] text-ink-soft">{line}</p>
          </div>
          <img src={shot} alt={alt} width={1280} height={800} className="h-auto w-full rounded-xl border border-line-strong" />
        </div>

        <div className="mt-14 grid items-start gap-x-14 gap-y-10 lg:grid-cols-2">
          <section>
            <h2 className="text-3xl font-extrabold">Questions campuses ask</h2>
            <div className="mt-4 divide-y divide-line-strong border-y border-line-strong">
              {QUESTIONS.map(([question, answer]) => (
                <details key={question} className="group">
                  <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">{question}<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" /></summary>
                  <p className="pb-4 text-ink-soft">{answer}</p>
                </details>
              ))}
            </div>
          </section>
          <section id="pilot">
            <h2 className="mb-4 text-3xl font-extrabold">Try it free for 30 days</h2>
            <PilotForm />
          </section>
        </div>
      </main>
      <Foot />
    </div>
  );
}

const EMPTY = { name: '', email: '', university: '', locations: '', notes: '' };

function PilotForm() {
  const backend = useBackend();
  const { busy, error, run } = useAction();
  const [form, setForm] = useState(EMPTY);
  const [sent, setSent] = useState(false);
  const input = (key: keyof typeof EMPTY, more: object) => (id: string) => (
    <input id={id} className="input" maxLength={200} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...more} />
  );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as typeof EMPTY;
    if (await run(() => backend.requestPilot(clean))) setSent(true);
  };

  if (sent) {
    return <div className="panel flex flex-col justify-center p-8" role="status"><h3 className="text-2xl font-semibold">Got it, thank you</h3><p className="mt-2 text-ink-soft">We will write to {form.email} within one business day.</p></div>;
  }
  return (
    <form onSubmit={submit} className="panel space-y-5 p-5 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name">{input('name', { required: true, autoComplete: 'name' })}</Field>
        <Field label="Work email">{input('email', { required: true, type: 'email', autoComplete: 'email' })}</Field>
      </div>
      <Field label="University">{input('university', { required: true, autoComplete: 'organization' })}</Field>
      <Field label="How many places keep lost items? (optional)">{input('locations', { placeholder: 'About 6' })}</Field>
      <Field label="Anything else? (optional)">
        {(id) => <textarea id={id} className="input" rows={3} maxLength={2000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />}
      </Field>
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary w-full" disabled={busy}>Request a pilot</button>
    </form>
  );
}
