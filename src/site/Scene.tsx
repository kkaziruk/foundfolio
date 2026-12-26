import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import headphones from '../data/photos/headphones.webp';
import bottle from '../data/photos/bottle.webp';
import keys from '../data/photos/keys.webp';
import scarf from '../data/photos/scarf.webp';
import umbrella from '../data/photos/umbrella.webp';
import wallet from '../data/photos/wallet.webp';
import { cx } from '../ui';

export type View = 'lost' | 'found' | 'desk';

const RAIL = [
  { photo: umbrella, name: 'Yellow umbrella', place: 'Science Hall', tag: '4C19E0', ask: 'yellow umbrella' },
  { photo: wallet, name: 'Brown leather wallet', place: 'Student Center', tag: '19E8C7', ask: 'leather wallet' },
  { photo: headphones, name: 'Black over-ear headphones', place: 'Main Library', tag: '7A3F21', ask: 'black headset' },
  { photo: bottle, name: 'Blue steel water bottle', place: 'Rec Center', tag: 'B0D452', ask: 'blue bottle' },
  { photo: keys, name: 'Key on an oval tag', place: 'North Dining Hall', tag: '6E02A9', ask: 'room key' },
];
/** What a student sees. A wallet is valuable, so its photo stays at the desk. */
const SEEN = RAIL.map((item) => (item.photo === wallet ? { ...item, photo: scarf, name: 'Grey scarf with fringe' } : item));
/** Each story runs once, in under five seconds, and rests on its last frame. */
const LAST: Record<View, number> = { lost: 24, found: 27, desk: 20 };

/** One small story for each kind of visitor. It is a picture of the product, so the words around it carry the meaning. */
export function Scene({ view, onOpen }: { view: View; onOpen: () => void }) {
  const [at, setAt] = useState({ view, step: 0 });
  const step = at.view === view ? at.step : 0;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAt({ view, step: LAST[view] });
      return;
    }
    setAt({ view, step: 0 });
    const timer = setInterval(() => setAt((now) => (now.step < LAST[view] ? { view, step: now.step + 1 } : now)), 120);
    return () => clearInterval(timer);
  }, [view]);

  return (
    <div aria-hidden="true" className={cx('pointer-events-none relative h-[460px]', view === 'lost' && 'max-lg:-translate-y-20')}>
      {view === 'lost' && <Lost step={step} onOpen={onOpen} />}
      {view === 'found' && <Found step={step} />}
      {view === 'desk' && <Desk step={step} />}
    </div>
  );
}

function Tag({ item, className, strip }: { item: (typeof RAIL)[number]; className?: string; strip?: string }) {
  return (
    <div className={cx('tag rounded-b-lg pt-9 text-ink before:!bg-shelf', className)}>
      <img src={item.photo} alt="" className="mx-3 aspect-[4/3] w-[calc(100%-24px)] rounded object-cover" />
      <div className="px-4 pb-3 pt-3">
        <p className="font-display text-lg font-bold leading-tight">{item.name}</p>
        <p className="mt-1 flex items-baseline justify-between text-sm text-ink-soft"><span>{item.place}</span><span className="stamp text-base text-ink">{item.tag}</span></p>
      </div>
      <div className={cx('grid bg-accent text-center font-semibold text-on-accent transition-[grid-template-rows] duration-300', strip ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}><p className="overflow-hidden text-[15px]"><span className="block py-2.5">{strip ?? '\u00a0'}</span></p></div>
    </div>
  );
}

/** Someone types a few words, and the rail runs until their thing is in front of them. */
function Lost({ step, onOpen }: { step: number; onOpen: () => void }) {
  const { ask } = RAIL[2];
  const asked = step >= 15;
  const front = asked ? 2 : 0;
  const met = step >= 21;
  return (
    <>
      {/* It looks like a search, so it opens one. On a phone there is only room for the rail. */}
      <div onClick={onOpen} className="pointer-events-auto flex h-14 max-w-[440px] cursor-pointer items-center max-lg:invisible gap-2 rounded-lg bg-card pl-4 pr-2 text-lg border-2 border-ink">
        <span className="flex-1">{ask.slice(0, step)}<span className={cx('ml-px inline-block h-5 w-0.5 translate-y-1 bg-deep', step >= 15 && 'opacity-0')} /></span>
        <span className={cx('rounded-md px-4 py-2 text-[15px] font-semibold text-on-deep transition-colors', step === 14 || step === 15 ? 'bg-deep-soft' : 'bg-deep')}>Search</span>
      </div>
      <div className="absolute -left-4 -right-[50vw] top-[92px] h-[3px] bg-deep lg:left-0" />
      {SEEN.map((item, n) => {
        const away = n - front;
        return (
          <div key={item.tag} className="absolute left-1/2 top-[93px] lg:left-[42%] w-[250px] origin-top transition-[transform,opacity] duration-700 ease-[cubic-bezier(.3,.9,.3,1)] sm:w-[280px]"
            style={{ transform: `translateX(calc(-50% + ${away * 108}%)) rotate(${away === 0 ? 0 : away * 1.5}deg)`, opacity: away < 0 || away > 2 ? 0 : 1 }}>
            <span className="mx-auto -mb-3 block h-7 w-[3px] bg-deep" />
            <Tag item={item} strip={away === 0 && met ? 'Closest match' : undefined} />
          </div>
        );
      })}
    </>
  );
}

/** A photo becomes a tag: what it is, then the desk it is going to. */
function Found({ step }: { step: number }) {
  const item = RAIL[3];
  const snapped = step >= 6;
  const corner = 'absolute h-8 w-8 border-ink';
  return (
    <div className="grid h-full place-items-center">
      <div className="relative w-[320px] sm:w-[380px]">
        <div className={cx('tag rounded-b-lg transition-[padding] duration-500 before:!bg-shelf', snapped ? 'pt-10' : 'pt-4 before:opacity-0')}>
          <div className="relative mx-4">
            <img src={item.photo} alt="" className="aspect-[4/3] w-full rounded object-cover" />
            {!snapped && <><i className={`${corner} left-3 top-3 border-l-4 border-t-4`} /><i className={`${corner} right-3 top-3 border-r-4 border-t-4`} /><i className={`${corner} bottom-3 left-3 border-b-4 border-l-4`} /><i className={`${corner} bottom-3 right-3 border-b-4 border-r-4`} /></>}
            <div className={cx('absolute inset-0 rounded bg-card transition-opacity duration-300', step === 5 ? 'opacity-90' : 'opacity-0')} />
          </div>
          <dl className="px-4 pb-5 pt-4 text-ink">
            <div className="min-h-[54px] border-b border-line-strong"><dt className="text-[13px] text-ink-soft">What it is</dt><dd className="font-display text-xl font-bold">{item.name.slice(0, Math.max(0, (step - 7) * 3))}</dd></div>
            <div className="min-h-[54px] pt-2"><dt className="text-[13px] text-ink-soft">Taking it to</dt><dd className="font-semibold">{step >= 17 && item.place}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  );
}

/** The morning at a desk: one thing after another is handed over. */
function Desk({ step }: { step: number }) {
  const home = [false, step >= 8, step >= 16, false];
  return (
    <div className="flex h-full items-center">
      <div data-side="staff" className="w-full overflow-hidden rounded-xl bg-card text-ink border border-line-strong">
        <div className="flex items-center justify-between bg-side px-5 py-4 text-on-side"><span className="font-display text-lg font-bold">Main Library</span><span className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent">Log item</span></div>
        <ul className="divide-y divide-line">
          {[2, 1, 0, 3].map((n, row) => (
            <li key={n} className="flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
              <img src={RAIL[n].photo} alt="" className="h-14 w-[74px] rounded object-cover sm:h-16 sm:w-[84px]" />
              <div className="min-w-0 flex-1"><p className="font-semibold leading-snug">{RAIL[n].name}</p><p className="stamp text-ink-soft">{RAIL[n].tag}</p></div>
              <span className={cx('flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-[13px] font-semibold transition-colors duration-300', home[row] ? 'bg-emerald-100 text-emerald-900' : 'bg-shelf text-ink-soft')}>
                {home[row] && <Check className="h-4 w-4" />}{home[row] ? 'Handed over' : 'On the shelf'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
