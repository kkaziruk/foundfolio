import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import backpack from '../../data/photos/cut/backpack-navy.webp';
import headphones from '../../data/photos/cut/headphones.webp';
import umbrella from '../../data/photos/cut/umbrella.webp';
import { useBackend } from '../../data/backend';
import { useAction } from '../../lib/useLoad';
import { cx, Field, Mark, Notice, Spinner } from '../../ui';
import { homeFor, landingFor, useAuth } from '../session';

const HANGING = [[headphones, 'Main Library'], [umbrella, 'Science Hall'], [backpack, 'Student Center']];

function Frame({ title, children, footer, side }: { side?: 'staff'; title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main data-side={side} className="grid flex-1 bg-shelf text-ink md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-side text-on-side md:block" aria-hidden="true">
        <p className="shout max-w-md p-10 text-6xl lg:text-7xl">Somebody found it.</p>
        {/* Three things on the rail, waiting to be collected. */}
        <div className="absolute inset-x-0 bottom-0 top-[46%] border-t-2 border-on-side/40">
          {HANGING.map(([picture, place], n) => (
            <div key={place} className={cx('absolute top-7 w-[220px] text-ink before:absolute before:-top-7 before:left-1/2 before:h-9 before:w-0.5 before:bg-on-side/40', ['left-10', 'left-[290px]', 'left-[540px]'][n])}>
              <div className="tag rounded-b-xl px-3 pb-3 pt-9"><img src={picture} alt="" className="mx-auto h-36 object-contain" /><p className="mt-3 text-sm text-ink-soft">{place}</p></div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-[380px]">
          <Link to="/about" aria-label="FoundFolio" className="mb-6 block w-fit"><Mark className="h-12 w-auto" /></Link>
          <h1 className="shout mb-6 text-4xl">{title}</h1>
          {children}
          {footer && <div className="mt-8 border-t border-line-strong pt-4 text-ink-soft">{footer}</div>}
        </div>
      </div>
    </main>
  );
}

const lightLink = 'font-semibold text-ink underline underline-offset-4 hover:no-underline';

function GoogleButton({ label }: { label: string }) {
  const backend = useBackend();
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-3">
      <button className="btn-quiet w-full" disabled={busy} onClick={() => run(() => backend.auth.withGoogle())}>
        <svg viewBox="0 0 18 18" className="h-[18px] w-[18px]" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
          <path fill="#FBBC05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
        </svg>
        {label}
      </button>
      {error && <Notice>{error}</Notice>}
    </div>
  );
}

/** Sends people who are already signed in to where they belong. */
function useAlreadyIn() {
  const { auth } = useAuth();
  if (auth?.kind === 'ready') return <Navigate to={landingFor(auth.session)} replace />;
  if (auth?.kind === 'no-campus') return <Navigate to="/not-onboarded" replace />;
  return auth ? null : <Spinner />;
}

export function Login() {
  const elsewhere = useAlreadyIn();
  if (elsewhere) return elsewhere;
  return (
    <Frame title="Find what you lost" footer={<>Work at a lost and found desk? <Link className={lightLink} to="/staff">Staff sign in</Link></>}>
      <GoogleButton label="Continue with campus Google" />
    </Frame>
  );
}

export function StaffLogin() {
  const backend = useBackend();
  const { refresh } = useAuth();
  const elsewhere = useAlreadyIn();
  const { busy, error, run } = useAction();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState(false);
  if (elsewhere) return elsewhere;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await run(async () => {
      if (forgot) {
        await backend.auth.sendReset(email.trim());
        setSent(true);
      } else {
        await backend.auth.withPassword(email.trim(), password);
        await refresh();
      }
    });
  };

  if (sent) {
    return (
      <Frame title="Check your email">
        <p className="text-ink-soft">If {email} has an account, a link to set a new password is on its way.</p>
        <button className="btn-text mt-4 flex" onClick={() => { setSent(false); setForgot(false); }}>Back to sign in</button>
      </Frame>
    );
  }
  return (
    <Frame side="staff" title={forgot ? 'Reset your password' : 'Staff sign in'} footer={<>Looking for something you lost? <Link className={lightLink} to="/login">Student sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Work email">{(id) => <input id={id} className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        {!forgot && <Field label="Password">{(id) => <input id={id} className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>}
        {error && <Notice>{error}</Notice>}
        <button className="btn-primary w-full" disabled={busy}>{forgot ? 'Email me a link' : 'Sign in'}</button>
      </form>
      <button className="btn-text mt-1 flex" onClick={() => setForgot(!forgot)}>{forgot ? 'Back to sign in' : 'Forgot your password?'}</button>
      {!forgot && <div className="mt-3 border-t border-line pt-5"><GoogleButton label="Continue with Google" /></div>}
    </Frame>
  );
}

export function ResetPassword() {
  const backend = useBackend();
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const { busy, error, run, setError } = useAction();
  const [valid, setValid] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  useEffect(() => {
    let live = true;
    void backend.auth.openEmailLink().catch(() => false).then((ok) => live && setValid(ok));
    return () => { live = false; };
  }, [backend]);

  if (valid === null) return <Spinner />;
  if (!valid) {
    return (
      <Frame title="This link has expired">
        <p className="text-ink-soft">Ask for a new one from the sign-in page.</p>
        <Link to="/staff" className="btn-primary mt-5 w-full">Go to sign in</Link>
      </Frame>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== again) return setError('The two passwords are different.');
    if (await run(async () => { await backend.auth.setPassword(password); await refresh(); })) navigate('/app', { replace: true });
  };
  return (
    <Frame title="Choose a password">
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" hint="At least 8 characters.">{(id) => <input id={id} className="input" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Field label="Type it again">{(id) => <input id={id} className="input" type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} />}</Field>
        {error && <Notice>{error}</Notice>}
        <button className="btn-primary w-full" disabled={busy}>Save and continue</button>
      </form>
    </Frame>
  );
}

export function NotOnboarded() {
  const backend = useBackend();
  const { auth } = useAuth();
  if (auth?.kind === 'ready') return <Navigate to={homeFor(auth.session)} replace />;
  return (
    <Frame title="Your campus isn't here yet">
      <p className="text-ink-soft">
        {auth?.kind === 'no-campus' ? <>No campus uses <strong className="text-ink">{auth.email}</strong>. If you have a university account, sign in with that one.</> : 'Sign in with your university account.'}
      </p>
      <div className="mt-6 space-y-3">
        <button className="btn-primary w-full" onClick={async () => { await backend.auth.signOut(); location.assign('/login'); }}>Use another account</button>
        <Link to="/campuses#pilot" className="btn-quiet w-full">Bring FoundFolio to your campus</Link>
      </div>
    </Frame>
  );
}

export function NotFound() {
  return (
    <Frame title="This page is lost too">
      <p className="text-ink-soft">Check the address and try again.</p>
      <Link to="/" className="btn-primary mt-6 w-full">Go to the start</Link>
    </Frame>
  );
}
