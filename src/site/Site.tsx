import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../app/session';
import { useBackend } from '../data/backend';
import type { DemoBackend } from '../data/demo';
import umbrella from '../data/photos/cut/umbrella.webp';
import type { Role } from '../data/types';
import { cx, Logo } from '../ui';
import { Foot } from './Foot';
import { Scene, type View } from './Scene';

const VIEWS: { view: View; title: string; line: string; role: Role; demo: string; path: string; signIn: string }[] = [
  { view: 'lost', title: 'I lost something', line: 'Search every desk at once.', role: 'student', demo: '/lakeside', path: '/app', signIn: '/login' },
  { view: 'found', title: 'I found something', line: 'Send a photo, then hand it in at a desk.', role: 'student', demo: '/lakeside/found', path: '/found', signIn: '/found' },
  { view: 'desk', title: 'I run the lost and found', line: 'See your shelf and who claimed what.', role: 'building_manager', demo: '/admin/lakeside', path: '/app', signIn: '/staff' },
];

export default function Site() {
  const { auth } = useAuth();
  const backend = useBackend();
  const navigate = useNavigate();
  const [view, setView] = useState<View>('lost');
  const signedIn = auth?.kind === 'ready';

  const open = (v: (typeof VIEWS)[number]) => {
    if (backend.isDemo) (backend as DemoBackend).become(v.role);
    navigate(backend.isDemo ? v.demo : signedIn ? v.path : v.signIn);
  };

  return (
    <div className="flex min-h-dvh flex-col overflow-hidden bg-shelf text-[17px]">
        <header className="mx-auto flex h-20 w-full max-w-6xl items-center gap-1 px-4 sm:gap-3 sm:px-6">
          <Link to="/about" className="mr-auto"><Logo className="h-[68px] w-auto" /></Link>
          <Link to="/campuses" className="flex min-h-[44px] items-center px-2 font-semibold last:pr-0 hover:underline sm:px-3 sm:last:pr-0">For campuses</Link>
          {!backend.isDemo && <Link to={signedIn ? '/app' : '/login'} className="btn-primary">{signedIn ? 'Open FoundFolio' : 'Sign in'}</Link>}
      </header>

        <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-x-14 px-4 pt-3 sm:px-6 lg:grid-cols-[1.08fr_1fr] lg:content-center lg:pt-0">
          <div className="min-w-0">
            <h1 className="shout text-[54px] sm:text-[96px]">Somebody found it.</h1>
            <p className="mt-3 max-w-md text-lg leading-snug text-ink-soft sm:mt-5 sm:text-[22px]">Everything handed in across campus, in one place you can search.</p>
            <ul className="mt-8 border-t border-line-strong md:border-t-2 md:border-ink">
              {VIEWS.map((v) => {
                const look = cx('group flex min-h-[84px] md:min-h-[68px] w-full items-center gap-4 py-2.5 text-left transition-[padding,background-color,color] duration-200 focus-visible:-outline-offset-2 focus-visible:outline-ink', view === v.view && 'lg:bg-deep lg:px-5 lg:text-on-deep');
                const inside = (
                  <>
                    <span className="flex-1"><span className="block font-display text-2xl font-bold leading-tight">{v.title}</span><span className={cx('block text-base leading-snug', view === v.view ? 'text-ink-soft lg:text-on-deep/80' : 'text-ink-soft')}>{v.line}</span></span>
                    <ArrowRight className="h-6 w-6 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
                  </>
                );
                const show = { className: look, onMouseEnter: () => setView(v.view), onFocus: () => setView(v.view) };
                return (
                  <li key={v.view} className="border-b border-line-strong md:border-b-2 md:border-ink">
                    {backend.isDemo
                      ? <button {...show} onClick={() => open(v)}>{inside}</button>
                      : <Link {...show} to={signedIn ? v.path : v.signIn}>{inside}</Link>}
                  </li>
                );
              })}
            </ul>
            {backend.isDemo && <p className="mt-4 text-base text-ink-soft">This is a demo with made-up items.</p>}
            {!backend.isDemo && <p className="mt-4 text-base">Just looking? <a href="/demo" className="font-semibold underline underline-offset-4 hover:no-underline">Try the demo</a></p>}
          </div>
          {/* A phone gets one still picture. A tablet gets the scene, smaller, unless the screen is short. */}
          <img src={umbrella} alt="" className="ml-auto mt-4 h-36 md:hidden [@media(max-height:780px)]:hidden" />
        <div className="mt-3 h-[196px] min-w-0 max-md:hidden lg:mt-0 lg:h-auto max-lg:[@media(max-height:780px)]:hidden"><div className="w-[182%] origin-top-left scale-[.55] lg:w-auto lg:scale-100"><Scene view={view} onOpen={() => open(VIEWS[0])} /></div></div>
      </main>
      <Foot />
    </div>
  );
}
