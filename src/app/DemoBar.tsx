import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useBackend } from '../data/backend';
import type { DemoBackend } from '../data/demo';
import type { Role } from '../data/types';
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
  // The front page has its own, bigger choice of view.
  if (!backend.isDemo || ['/', '/about', '/campuses'].includes(pathname)) return null;
  const demo = backend as DemoBackend;
  const current = auth?.kind === 'ready' ? auth.session.role : null;

  return (
    <div className="demo-bar z-40 flex h-12 items-center justify-center gap-x-2 bg-side sm:gap-x-5 md:sticky md:top-0 px-3 text-sm text-on-side print:hidden">
      <Link to="/" className="flex min-h-[36px] items-center rounded-md px-2 font-semibold hover:bg-on-side/15"><span className="sm:hidden">Demo</span><span className="hidden sm:inline">Demo, made-up items</span></Link>
      <div role="group" aria-label="See the demo as" className="flex items-center gap-1">
        {VIEWS.map((view) => (
          <button
            key={view.role}
            aria-pressed={current === view.role}
            onClick={() => { demo.become(view.role); navigate(view.home); }}
            className={cx('min-h-[36px] rounded-md px-3 font-semibold', current === view.role ? 'bg-on-side text-side' : 'text-on-side hover:bg-on-side/15')}
          >
            {view.label}
          </button>
        ))}
      </div>
    </div>
  );
}
