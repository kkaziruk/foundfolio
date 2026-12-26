import { ChevronDown } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useBackend } from '../data/backend';
import type { DemoBackend } from '../data/demo';
import type { Role } from '../data/types';
import { usePhone } from '../lib/usePhone';
import { cx } from '../ui';
import { useAuth } from './session';

const VIEWS: { role: Role; label: string; home: string }[] = [
  { role: 'student', label: 'Student', home: '/lakeside' },
  { role: 'building_manager', label: 'Front desk', home: '/admin/lakeside' },
  { role: 'campus_admin', label: 'Campus admin', home: '/admin/lakeside' },
];

/** Shown only in the demo: which person you are looking through, and a way to change it. */
export function DemoBar() {
  const backend = useBackend();
  const navigate = useNavigate();
  const { auth } = useAuth();
  const { pathname } = useLocation();
  const phone = usePhone();
  // The front page has its own, bigger choice of view.
  if (!backend.isDemo || ['/', '/about', '/campuses'].includes(pathname)) return null;
  const demo = backend as DemoBackend;
  const current = auth?.kind === 'ready' ? auth.session.role : null;
  const become = (role: Role) => {
    demo.become(role);
    navigate(VIEWS.find((v) => v.role === role)!.home);
  };

  if (phone) {
    return (
      <div className="flex h-11 items-center justify-between border-b border-line bg-shelf px-4 text-sm text-ink-soft print:hidden">
        <Link to="/" className="flex min-h-[44px] items-center">Demo</Link>
        <label className="relative flex items-center">
          <span className="sr-only">See the demo as</span>
          <select value={current ?? ''} onChange={(e) => become(e.target.value as Role)} className="min-h-[44px] appearance-none bg-transparent pr-5 text-right text-ink">
            {!current && <option value="" disabled>Choose a view</option>}
            {VIEWS.map((view) => <option key={view.role} value={view.role}>{view.label}</option>)}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-0 h-4 w-4" />
        </label>
      </div>
    );
  }

  return (
    <div className="demo-bar z-40 flex h-12 items-center justify-center gap-x-2 bg-side sm:gap-x-5 md:sticky md:top-0 px-3 text-sm text-on-side print:hidden">
      <Link to="/" className="flex min-h-[36px] items-center rounded-md px-2 font-semibold hover:bg-on-side/15">Demo, made-up items</Link>
      <div role="group" aria-label="See the demo as" className="flex items-center gap-1">
        {VIEWS.map((view) => (
          <button
            key={view.role}
            aria-pressed={current === view.role}
            onClick={() => become(view.role)}
            className={cx('min-h-[36px] rounded-md px-3 font-semibold', current === view.role ? 'bg-on-side text-side' : 'text-on-side hover:bg-on-side/15')}
          >
            {view.label}
          </button>
        ))}
      </div>
    </div>
  );
}
