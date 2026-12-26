import { BarChart3, Inbox, Package, Plus, Settings } from 'lucide-react';
import { Link, Navigate, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useBackend } from '../../data/backend';
import type { Building, Category, FoundReport, StaffClaim } from '../../data/types';
import { useLoad } from '../../lib/useLoad';
import { placeName } from '../../lib/display';
import { cx, LoadError, Mark, Spinner } from '../../ui';
import { AccountMenu } from '../AccountMenu';
import { useSide } from '../../lib/side';
import { useSession } from '../session';

/** What every staff screen needs. Loaded once and refreshed after each change. */
interface Desk {
  buildings: Building[];
  categories: Category[];
  claims: StaffClaim[];
  reports: FoundReport[];
  reload: () => Promise<void>;
}
export const useDesk = () => useOutletContext<Desk>();

/** Whether this person may change items kept at a building. The database checks again. */
export function useCanManage() {
  const { role, building } = useSession();
  return (name: string) => role === 'campus_admin' || building?.name === name;
}

export default function StaffLayout() {
  const backend = useBackend();
  const session = useSession();
  const { campus } = useParams();
  const { pathname } = useLocation();
  useSide('staff');
  const { data, error, reload } = useLoad(async () => {
    const [buildings, categories, claims, reports] = await Promise.all([backend.buildings(), backend.categories(), backend.claims(), backend.foundReports()]);
    return { buildings, categories, claims, reports };
  }, session.userId);
  if (campus !== session.campus.slug) return <Navigate to={pathname.replace(`/admin/${campus}`, `/admin/${session.campus.slug}`)} replace />;

  const waiting = data ? data.claims.filter((c) => c.status === 'pending').length + data.reports.filter((r) => r.status === 'pending_review').length : 0;
  const base = `/admin/${session.campus.slug}`;
  const tabs = [
    { to: base, end: true, icon: Package, label: 'Items' },
    { to: `${base}/requests`, icon: Inbox, label: 'Requests', badge: waiting },
    { to: `${base}/log`, icon: Plus, label: 'Log item', main: true },
    { to: `${base}/insights`, icon: BarChart3, label: 'Insights' },
    { to: `${base}/settings`, icon: Settings, label: 'Settings' },
  ];

  return (
    <div className="flex flex-1 bg-shelf">
      <aside className="sticky top-[var(--bar)] hidden h-[calc(100dvh-var(--bar))] self-start w-60 shrink-0 flex-col bg-side text-on-side md:flex">
        <Link to={base} className="flex items-center gap-3 px-5 pb-6 pt-6">
          <Mark className="h-9 w-auto shrink-0 text-accent" />
          <span className="font-display text-lg font-semibold leading-tight">{session.building ? placeName(session.building.name) : session.campus.name}</span>
        </Link>
        <div className="px-3 pb-3"><Link to={`${base}/log`} className="btn-gold w-full"><Plus className="h-4 w-4" /> Log item</Link></div>
        <nav aria-label="Main" className="space-y-1 px-3">
          {tabs.filter((t) => !t.main).map(({ icon: Icon, ...tab }) => (
            <NavLink key={tab.to} to={tab.to} end={tab.end}
              className={({ isActive }) => cx('flex min-h-[44px] items-center gap-3 rounded-lg px-3 font-semibold', isActive ? 'bg-on-side text-side' : 'text-on-side/75 hover:bg-on-side/10 hover:text-on-side')}>
              <Icon className="h-5 w-5" />{tab.label}
              {!!tab.badge && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-bold tabular-nums text-on-accent">{tab.badge}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto p-3"><Link to={`/${session.campus.slug}`} className="flex min-h-[44px] items-center rounded-lg px-3 text-on-side/75 hover:bg-on-side/10 hover:text-on-side">See what students see</Link></div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center gap-3 border-b border-line px-4 md:h-auto md:justify-end md:border-0 md:px-8 md:pt-4">
          <Link to={base} className="flex min-w-0 items-center gap-2.5 md:hidden"><Mark className="h-8 w-auto shrink-0" /><span className="truncate font-display text-lg font-semibold">{session.building ? placeName(session.building.name) : session.campus.name}</span></Link>
          <div className="ml-auto">
            <AccountMenu><Link to={`/${session.campus.slug}`} className="flex min-h-[44px] items-center rounded-lg px-3 font-medium hover:bg-shelf md:hidden">See what students see</Link></AccountMenu>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 pb-28 pt-5 md:-mt-11 md:px-8 md:pt-0 md:pb-12">
          {data ? <Outlet context={{ ...data, reload } satisfies Desk} /> : error ? <LoadError message={error} retry={reload} /> : <Spinner />}
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map(({ icon: Icon, ...tab }) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end}
            className={({ isActive }) => cx('flex min-h-[60px] flex-col items-center justify-center gap-1 text-xs font-semibold', isActive ? 'text-ink' : 'text-ink-faint')}>
            {tab.main
              ? <span className="grid h-8 w-12 place-items-center rounded-lg bg-accent text-on-accent"><Icon className="h-5 w-5" /></span>
              : <span className="relative grid h-8 place-items-center"><Icon className="h-5 w-5" />{!!tab.badge && <span className="absolute -right-3.5 top-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-on-accent">{tab.badge}</span>}</span>}
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function PageTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return <div className="mb-5 flex min-h-[44px] flex-wrap items-center gap-x-4 gap-y-2 md:pr-16"><h1 className="shout text-3xl">{children}</h1>{aside}</div>;
}
