import { Check, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import headphones from '../data/photos/headphones.webp';
import bottle from '../data/photos/bottle.webp';
import keys from '../data/photos/keys.webp';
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
const ORDER = [2, 1, 3];
const STEPS: Record<View, number> = { lost: 34, found: 30, desk: 40 };
/** What the scene shows to anyone who asked for less motion. */
const STILL: Record<View, number> = { lost: 26, found: 24, desk: 30 };

/** One small story for each kind of visitor. It is a picture of the product, so the words around it carry the meaning. */
export function Scene({ view }: { view: View }) {
  const [calm] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [paused, setPaused] = useState(calm);
  const [tick, setTick] = useState(calm ? STILL[view] : 0);

  useEffect(() => { setTick(paused ? STILL[view] : 0); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps -- pausing keeps the frame
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => { if (!document.hidden) setTick((t) => t + 1); }, 120);
    return () => clearInterval(timer);
  }, [paused]);

  const round = Math.floor(tick / STEPS[view]);
  const step = tick % STEPS[view];
  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none relative h-[430px] sm:h-[500px]">
        {view === 'lost' && <Lost round={round} step={step} />}
        {view === 'found' && <Found round={round} step={step} />}
        {view === 'desk' && <Desk step={step} />}
      </div>
      <button onClick={() => setPaused(!paused)} className="absolute bottom-0 right-0 z-10 grid h-11 w-11 place-items-center rounded-full text-ink/70 hover:bg-ink/10 hover:text-ink" aria-label={paused ? 'Play the animation' : 'Pause the animation'}>
        {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
      </button>
    </div>
  );
}

function Tag({ item, className, strip }: { item: (typeof RAIL)[number]; className?: string; strip?: string }) {
  return (
    <div className={cx('tag rounded-b-lg pt-9 text-ink before:!bg-gold-400', className)}>
      <img src={item.photo} alt="" className="mx-3 aspect-[4/3] w-[calc(100%-24px)] rounded object-cover" />
      <div className="px-4 pb-3 pt-3">
        <p className="font-display text-lg font-bold leading-tight">{item.name}</p>
        <p className="mt-1 flex items-baseline justify-between text-sm text-ink-soft"><span>{item.place}</span><span className="stamp text-base text-ink">{item.tag}</span></p>
      </div>
      <div className={cx('grid bg-ink text-center font-semibold text-white transition-[grid-template-rows] duration-300', strip ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}><p className="overflow-hidden text-[15px]"><span className="block py-2.5">{strip ?? '\u00a0'}</span></p></div>
    </div>
  );
}

/** Someone types a few words, and the rail runs until their thing is in front of them. */
function Lost({ round, step }: { round: number; step: number }) {
  const now = ORDER[round % ORDER.length];
  const before = ORDER[(round + ORDER.length - 1) % ORDER.length];
  const { ask } = RAIL[now];
  const asked = step >= 15;
  const front = asked ? now : before;
  const met = step >= 21;
  return (
    <>
      <div className="flex h-14 max-w-[440px] items-center gap-2 rounded-lg bg-white pl-4 pr-2 text-lg shadow-[0_2px_0_#101B2D]">
        <span className="flex-1">{ask.slice(0, step)}<span className={cx('ml-px inline-block h-5 w-0.5 translate-y-1 bg-ink', step >= 15 && 'opacity-0')} /></span>
        <span className={cx('rounded-md px-4 py-2 text-[15px] font-semibold text-white transition-colors', step === 14 || step === 15 ? 'bg-brand-600' : 'bg-ink')}>Look</span>
      </div>
      <div className="absolute -left-4 -right-[50vw] top-[92px] h-[3px] bg-ink lg:left-0" />
      {RAIL.map((item, n) => {
        const away = n - front;
        return (
          <div key={item.tag} className="absolute left-1/2 top-[93px] lg:left-[42%] w-[250px] origin-top transition-[transform,opacity] duration-700 ease-[cubic-bezier(.3,.9,.3,1)] sm:w-[280px]"
            style={{ transform: `translateX(calc(-50% + ${away * 108}%)) rotate(${away === 0 ? 0 : away * 1.5}deg)`, opacity: away < 0 || away > 2 ? 0 : 1 }}>
            <span className="mx-auto -mb-3 block h-7 w-[3px] bg-ink" />
            <Tag item={item} strip={away === 0 && met ? 'This looks right' : undefined} />
          </div>
        );
      })}
    </>
  );
}

/** A photo becomes a tag: the words fill in, then the number. */
function Found({ round, step }: { round: number; step: number }) {
  const item = RAIL[[3, 4, 0][round % 3]];
  const snapped = step >= 6;
  const corner = 'absolute h-8 w-8 border-ink';
  return (
    <div className="grid h-full place-items-center">
      <div className="relative w-[320px] sm:w-[380px]">
        <div className={cx('tag rounded-b-lg transition-[padding] duration-500 before:!bg-gold-400', snapped ? 'pt-10' : 'pt-4 before:opacity-0')}>
          <div className="relative mx-4">
            <img src={item.photo} alt="" className="aspect-[4/3] w-full rounded object-cover" />
            {!snapped && <><i className={`${corner} left-3 top-3 border-l-4 border-t-4`} /><i className={`${corner} right-3 top-3 border-r-4 border-t-4`} /><i className={`${corner} bottom-3 left-3 border-b-4 border-l-4`} /><i className={`${corner} bottom-3 right-3 border-b-4 border-r-4`} /></>}
            <div className={cx('absolute inset-0 rounded bg-white transition-opacity duration-300', step === 5 ? 'opacity-90' : 'opacity-0')} />
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 px-4 pb-5 pt-4 text-ink">
            <div className="col-span-2 min-h-[54px] border-b border-line-strong"><dt className="text-[13px] text-ink-soft">What it is</dt><dd className="font-display text-xl font-bold">{item.name.slice(0, Math.max(0, (step - 7) * 3))}</dd></div>
            <div className="min-h-[54px] pt-2"><dt className="text-[13px] text-ink-soft">Take it to</dt><dd className="font-semibold">{step >= 17 && item.place}</dd></div>
            <div className="w-24 pt-2"><dt className="text-[13px] text-ink-soft">Tag</dt><dd className="stamp text-2xl leading-none">{item.tag.slice(0, Math.max(0, step - 19))}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  );
}

/** The morning at a desk: one thing after another goes home. */
function Desk({ step }: { step: number }) {
  const home = [step >= 24, step >= 8, step >= 16, false];
  return (
    <div className="flex h-full items-center">
      <div className="w-full overflow-hidden rounded-xl bg-white text-ink shadow-[0_3px_0_#101B2D]">
        <div className="flex items-center justify-between bg-ink px-5 py-4 text-white"><span className="font-display text-lg font-bold">Main Library</span><span className="rounded-md bg-gold-400 px-3 py-1.5 text-sm font-semibold text-ink">Log item</span></div>
        <ul className="divide-y divide-line">
          {[2, 1, 0, 3].map((n, row) => (
            <li key={n} className="flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
              <img src={RAIL[n].photo} alt="" className="h-14 w-[74px] rounded object-cover sm:h-16 sm:w-[84px]" />
              <div className="min-w-0 flex-1"><p className="font-semibold leading-snug">{RAIL[n].name}</p><p className="stamp text-ink-soft">{RAIL[n].tag}</p></div>
              <span className={cx('flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1.5 text-[13px] font-semibold transition-colors duration-300', home[row] ? 'bg-emerald-100 text-emerald-900' : 'bg-shelf text-ink-soft')}>
                {home[row] && <Check className="h-4 w-4" />}{home[row] ? 'Went home' : 'On the shelf'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
