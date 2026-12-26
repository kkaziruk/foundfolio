import { Link } from 'react-router-dom';

const link = 'flex min-h-[44px] items-center hover:text-ink hover:underline';

export function Foot() {
  return (
    <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 px-4 py-1 text-sm text-ink-soft sm:px-6">
      <Link className={link} to="/login">Student sign in</Link>
      <Link className={link} to="/staff">Staff sign in</Link>
      <Link className={link} to="/credits">Photo credits</Link>
    </footer>
  );
}
