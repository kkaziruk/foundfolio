import { Archive, HandHeart, Search } from 'lucide-react';
import { Link, Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { LostReport, MyClaim } from '../../data/types';
import { useLoad } from '../../lib/useLoad';
import { cx, Mark } from '../../ui';
import { AccountMenu } from '../AccountMenu';
import { useSide } from '../../lib/side';
import { useSession } from '../session';

/** What this person is waiting for. Loaded once here, since several screens and the badge use it. */
export interface Mine {
  reports: LostReport[];
  claims: MyClaim[];
  loading: boolean;
  error?: string;
  reload: () => Promise<void>;
}

export default function StudentLayout() {
  const backend = useBackend();
  const session = useSession();
  const { campus } = useParams();
  const { pathname } = useLocation();
  useSide('student');
  const { data, error, loading, reload } = useLoad(async () => {
    const [reports, claims] = await Promise.all([backend.lostReports(), backend.myClaims()]);
    return { reports, claims };
  }, campus ?? '');
  if (campus !== session.campus.slug) return <Navigate to={pathname.replace(`/${campus}`, `/${session.campus.slug}`)} replace />;

  const mine: Mine = { reports: data?.reports ?? [], claims: data?.claims ?? [], loading: loading && !data, error, reload };
  const news = mine.reports.filter((r) => r.status === 'open').flatMap((r) => r.matches).filter((m) => m.state === 'new').length
    + mine.claims.filter((c) => c.status === 'approved').length;
  const base = `/${session.campus.slug}`;
  const tabs = [
    { to: base, end: true, icon: Search, label: 'Search' },
    { to: `${base}/mine`, icon: Archive, label: 'My items', badge: news },
    { to: `${base}/found`, icon: HandHeart, label: 'I found something' },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link to={base} className="flex min-w-0 items-center gap-2.5">
            <Mark className="h-10 w-auto shrink-0" />
            <span className="truncate font-display text-lg font-semibold">{session.campus.name}</span>
          </Link>
          <nav aria-label="Main" className="ml-auto hidden h-full items-stretch gap-1 md:flex">
            {tabs.map((tab) => (
              <NavLink key={tab.to} to={tab.to} end={tab.end}
                className={({ isActive }) => cx('relative flex items-center gap-2 px-3 font-semibold', isActive ? 'text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-deep' : 'text-ink-soft hover:text-ink')}>
                {tab.label}<Badge count={tab.badge} />
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto md:ml-2">
            <AccountMenu>
              {session.role !== 'student' && <Link to={`/admin/${session.campus.slug}`} className="flex min-h-[44px] items-center rounded-lg px-3 font-medium hover:bg-shelf">Back to the desk</Link>}
            </AccountMenu>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-24 md:pb-12"><Outlet context={mine} /></main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map(({ icon: Icon, ...tab }) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end}
            className={({ isActive }) => cx('flex min-h-[60px] flex-col items-center justify-center gap-1 text-xs', isActive ? 'font-semibold text-ink' : 'text-ink-faint')}>
            <span className="relative"><Icon className="h-5 w-5" />{!!tab.badge && <span className="absolute -right-1.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-card" aria-label={`${tab.badge} new`} />}</span>
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Badge({ count }: { count?: number }) {
  if (!count) return null;
  return <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-bold tabular-nums text-on-accent" aria-label={`${count} new`}>{count}</span>;
}
