import { ArrowRight } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../app/session';
import { useBackend } from '../data/backend';
import type { PublicItem } from '../data/types';
import { addDays, toDay } from '../lib/dates';
import { useAction } from '../lib/useLoad';
import { cx, Field, ItemPicture, Logo, Notice } from '../ui';
import bottle from '../data/photos/bottle.webp';
import headphones from '../data/photos/headphones.webp';
import umbrella from '../data/photos/umbrella.webp';
import wallet from '../data/photos/wallet.webp';
import deskShot from './desk.webp';
import insightsShot from './insights.webp';
import searchShot from './search.webp';

const SHELF: [description: string, category: string, building: string, tag: string, photo: string][] = [
  ['Black and red umbrella', 'Umbrella', 'Science Hall', '4C19E0', umbrella],
  ['Black over-ear headphones', 'Headphones / Earbuds', 'Main Library', '7A3F21', headphones],
  ['Green water bottle', 'Water Bottle', 'Rec Center', 'B0D452', bottle],
  ['Brown leather wallet', 'Wallet', 'Student Center', '19E8C7', wallet],
];
const example = ([description, category, building, tag, photo_url]: (typeof SHELF)[number], n: number): PublicItem => ({
  id: tag, tag, description, category, building, date_found: addDays(toDay(), -n), photo_url, sensitive: false, status: 'available', score: 0,
});

const QUESTIONS: [string, string][] = [
  ['How do students get in?', 'They sign in with their campus Google account in any browser. There is no app to install.'],
  ['What can students see?', 'The description, photo, building and date of each item. Never who found it, where exactly it was, or the private notes staff keep to check a claim. Photos of IDs and other private items are not kept at all.'],
  ['Who can hand an item over?', 'Staff at the building that has it, and campus admins. Each hand-over records who took the item, who gave it and when.'],
  ['Do we need new equipment?', 'No. Staff log items on a phone or a computer. Each item gets a six-character number to write on its tag.'],
  ['What does the pilot include?', 'Thirty days free, with setup, staff training and support.'],
];

export default function Site() {
  const { hash } = useLocation();
  const { auth } = useAuth();
  const { isDemo } = useBackend();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const signedIn = auth?.kind === 'ready';
  const demo = (look: string, children: ReactNode) => (isDemo ? <Link to="/app" className={look}>{children}</Link> : <a href="/demo" className={look}>{children}</a>);

  return (
    <div className="bg-white text-[17px]">
      <header className="bg-brand-600 text-white">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center gap-1 px-4 sm:gap-3 sm:px-6">
          <Link to="/about" className="mr-auto flex items-center gap-2.5 font-display text-xl font-semibold"><Logo plate /> FoundFolio</Link>
          <a href="#pilot" className="hidden min-h-[44px] items-center px-3 font-semibold hover:underline sm:flex">Request a pilot</a>
          <Link to={signedIn ? '/app' : '/login'} className="btn bg-white text-ink hover:bg-brand-50">{signedIn ? 'Open FoundFolio' : 'Sign in'}</Link>
        </div>

        <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-20">
          <h1 className="max-w-4xl text-5xl font-bold leading-[1.02] sm:text-7xl">One place to look for everything lost on campus.</h1>
          <p className="mt-6 max-w-2xl text-xl leading-relaxed">Desks log what turns up. Students search all of them at once, and hear about it if their item arrives later.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {demo('btn-gold !min-h-[52px] !px-6 !text-lg', <>Try the demo <ArrowRight className="h-5 w-5" /></>)}
            <a href="#pilot" className="btn !min-h-[52px] border border-white/50 !px-6 !text-lg hover:bg-white/10">Request a pilot</a>
          </div>
        </div>
        {/* The shelf: tags hang over the edge of the blue. */}
        <div className="overflow-hidden pt-14" aria-hidden="true">
          <div className="bg-[linear-gradient(to_bottom,transparent_45%,white_45%)]">
            <ul className="mx-auto flex max-w-6xl gap-4 px-4 pb-6 sm:gap-6 sm:px-6">
              {SHELF.map((row, n) => {
                const item = example(row, n);
                return (
                  <li key={item.id} className="tag-shadow w-[210px] shrink-0 md:w-auto md:flex-1">
                    <div className="tag rounded-b-xl pt-8 text-[15px] text-ink before:!bg-brand-600">
                      <ItemPicture item={item} className="mx-3 aspect-[4/3] rounded-md" />
                      <div className="px-4 pb-4 pt-3"><p className="font-display text-lg font-semibold leading-snug">{item.description}</p><p className="flex justify-between text-ink-soft"><span>{item.building}</span><span className="tabular-nums">{item.tag}</span></p></div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </header>

      <main>
        <div className="mx-auto max-w-6xl space-y-20 px-4 py-16 sm:space-y-28 sm:px-6 sm:py-24">
          <Part title="Students describe it their way" shot={searchShot} alt="Search results for a black headset, best match first">
            <p>“Black headset” also finds “Black JVC over-ear headphones”. Results are ranked by how well the color, brand and kind of thing match, so the right one comes first.</p>
            <p>If it isn't there yet, one tap keeps watch. Every item logged from then on is compared with what they described.</p>
          </Part>
          <Part flip title="Desks know whose it is" shot={deskShot} alt="Two students claim the same wallet, with their answers side by side">
            <p>To claim an item, a student says something only the owner would know. When two people want the same wallet, staff see both answers next to each other.</p>
            <p>Every move, edit and hand-over is written down with a name and a time, so nobody has to remember.</p>
          </Part>
          <Part title="Admins see the whole campus" shot={insightsShot} alt="Charts of items logged and returned, with the time it takes to return them">
            <p>How much comes in, how much goes home and how long it takes, for each building. You also see what students searched for and did not find.</p>
            <p>Items kept past your hold period, and valuables still on the shelf after three days, are listed for you.</p>
          </Part>
        </div>

        <section className="bg-shelf">
          <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1fr_1.6fr]">
            <h2 className="text-4xl font-bold">Questions campuses ask</h2>
            <dl className="divide-y divide-line-strong border-y border-line-strong">
              {QUESTIONS.map(([q, a]) => (
                <div key={q} className="py-5"><dt className="text-lg font-semibold">{q}</dt><dd className="mt-1 max-w-prose text-ink-soft">{a}</dd></div>
              ))}
            </dl>
          </div>
        </section>

        <section id="pilot" className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 className="text-4xl font-bold">Try it on your campus</h2>
            <p className="mt-4 max-w-md text-ink-soft">Tell us where lost items go today. We will reply within one business day to set up a free 30-day pilot.</p>
          </div>
          <PilotForm />
        </section>
      </main>

      <footer className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 sm:px-6">
          <span className="mr-auto flex items-center gap-2.5 font-display text-lg font-semibold"><Logo plate className="h-8 w-8" /> FoundFolio</span>
          <Link className="flex min-h-[44px] items-center hover:underline" to="/login">Student sign in</Link>
          <Link className="flex min-h-[44px] items-center hover:underline" to="/staff">Staff sign in</Link>
          <Link className="flex min-h-[44px] items-center hover:underline" to="/credits">Photo credits</Link>
        </div>
      </footer>
    </div>
  );
}

function Part({ title, shot, alt, flip, children }: { title: string; shot: string; alt: string; flip?: boolean; children: ReactNode }) {
  return (
    <section className={cx('grid items-center gap-8 lg:gap-16', flip ? 'lg:grid-cols-[1.5fr_1fr]' : 'lg:grid-cols-[1fr_1.5fr]')}>
      <div className={flip ? 'lg:order-2' : ''}>
        <h2 className="text-4xl font-bold">{title}</h2>
        <div className="mt-4 max-w-prose space-y-4 text-ink-soft">{children}</div>
      </div>
      <img src={shot} alt={alt} width={1280} height={800} loading="lazy" className="w-full rounded-xl border border-line shadow-lift" />
    </section>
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
