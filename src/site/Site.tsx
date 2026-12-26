import { ArrowRight } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../app/session';
import { useBackend } from '../data/backend';
import type { DemoBackend } from '../data/demo';
import type { Role } from '../data/types';
import { useAction } from '../lib/useLoad';
import { cx, Field, Notice, Wordmark } from '../ui';
import deskShot from './desk.webp';
import insightsShot from './insights.webp';
import { Scene, type View } from './Scene';
import searchShot from './search.webp';

const VIEWS: { view: View; title: string; line: string; role: Role; demo: string; path: string; signIn: string }[] = [
  { view: 'lost', title: 'I lost something', line: 'Look through every desk at once.', role: 'student', demo: '/lakeside', path: '/app', signIn: '/login' },
  { view: 'found', title: 'I found something', line: 'Send a photo and see where to take it.', role: 'student', demo: '/lakeside/found', path: '/found', signIn: '/found' },
  { view: 'desk', title: 'I run the lost and found', line: 'Tag it, match it, hand it back.', role: 'building_manager', demo: '/admin/lakeside', path: '/app', signIn: '/staff' },
];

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
  const backend = useBackend();
  const navigate = useNavigate();
  const [view, setView] = useState<View>('lost');
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const signedIn = auth?.kind === 'ready';

  return (
    <div className="bg-white text-[17px]">
      <header className="overflow-hidden bg-gold-400">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center gap-1 px-4 sm:gap-3 sm:px-6">
          <Link to="/about" className="mr-auto"><Wordmark /></Link>
          <a href="#pilot" className="hidden min-h-[44px] items-center px-3 font-semibold hover:underline sm:flex">Bring it to your campus</a>
          {!backend.isDemo && <Link to={signedIn ? '/app' : '/login'} className="btn-primary">{signedIn ? 'Open FoundFolio' : 'Sign in'}</Link>}
        </div>

        <div className="mx-auto grid max-w-6xl gap-x-14 px-4 pb-12 pt-6 sm:px-6 lg:grid-cols-[1.08fr_1fr] lg:pb-16 lg:pt-10">
          <div className="min-w-0">
            <h1 className="text-[60px] font-extrabold leading-[.88] tracking-[-.035em] sm:text-[104px]">Somebody found it.</h1>
            <p className="mt-5 max-w-md text-xl leading-snug sm:text-[22px]">Everything handed in across campus, in one place you can search.</p>
            <ul className="mt-7 border-t-2 border-ink sm:mt-9">
              {VIEWS.map((v) => {
                const look = cx('group flex min-h-[76px] w-full items-center gap-4 py-3 text-left transition-[padding,background-color,color] duration-200 focus-visible:-outline-offset-2 focus-visible:outline-ink', view === v.view && 'lg:bg-ink lg:px-5 lg:text-white');
                const inside = (
                  <>
                    <span className="flex-1"><span className="block font-display text-[26px] font-bold leading-tight">{v.title}</span><span className={cx('text-base', view === v.view ? 'lg:text-white/80' : '')}>{v.line}</span></span>
                    <ArrowRight className="h-7 w-7 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                  </>
                );
                const show = { className: look, onMouseEnter: () => setView(v.view), onFocus: () => setView(v.view) };
                return (
                  <li key={v.view} className="border-b-2 border-ink">
                    {backend.isDemo
                      ? <button {...show} onClick={() => { (backend as DemoBackend).become(v.role); navigate(v.demo); }}>{inside}</button>
                      : <Link {...show} to={signedIn ? v.path : v.signIn}>{inside}</Link>}
                  </li>
                );
              })}
            </ul>
            {!backend.isDemo && <p className="mt-4 text-base">Just looking? <a href="/demo" className="font-semibold underline underline-offset-4 hover:no-underline">Try the demo</a></p>}
          </div>
          <div className="mt-12 min-w-0 lg:mt-3"><Scene view={view} /></div>
        </div>
      </header>

      <main>
        <div className="mx-auto max-w-6xl space-y-20 px-4 py-16 sm:space-y-28 sm:px-6 sm:py-24">
          <Part title="Describe it your way" shot={searchShot} alt="Search results for a black headset, best match first">
            <p>“Black headset” also finds “Black over-ear headphones”. Results are ranked by how well the color, brand and kind of thing match, so the right one comes first.</p>
            <p>If it isn't there yet, one tap keeps watch. Every item logged from then on is compared with what you described.</p>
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
            <h2 className="text-4xl font-extrabold sm:text-5xl">Questions campuses ask</h2>
            <dl className="divide-y divide-line-strong border-y border-line-strong">
              {QUESTIONS.map(([q, a]) => (
                <div key={q} className="py-5"><dt className="text-lg font-semibold">{q}</dt><dd className="mt-1 max-w-prose text-ink-soft">{a}</dd></div>
              ))}
            </dl>
          </div>
        </section>

        <section id="pilot" className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 className="text-4xl font-extrabold sm:text-5xl">Try it on your campus</h2>
            <p className="mt-4 max-w-md text-ink-soft">Tell us where lost items go today. We will reply within one business day to set up a free 30-day pilot.</p>
          </div>
          <PilotForm />
        </section>
      </main>

      <footer className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 sm:px-6">
          <span className="mr-auto text-gold-400"><Wordmark className="text-lg" /></span>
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
        <h2 className="text-4xl font-extrabold sm:text-5xl">{title}</h2>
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
