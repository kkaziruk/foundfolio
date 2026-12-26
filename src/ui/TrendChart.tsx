import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { addDays, parseDay } from '../lib/dates';
import { cx } from '.';

export interface Point { day: string; logged: number; returned: number }

const SERIES = [
  { key: 'logged', label: 'Logged', color: '#1F66D6' },
  { key: 'returned', label: 'Returned', color: '#C27C00' },
] as const;
const HEIGHT = 240;
const PAD = { top: 14, right: 12, bottom: 28, left: 34 };

/** Adds days up into weeks ending today, so a long period shows its shape and not its noise. */
export function byWeek(points: Point[]): Point[] {
  const weeks: Point[] = [];
  for (let end = points.length; end >= 7; end -= 7) {
    const week = points.slice(end - 7, end);
    weeks.unshift({ day: week[0].day, logged: week.reduce((n, p) => n + p.logged, 0), returned: week.reduce((n, p) => n + p.returned, 0) });
  }
  return weeks;
}

/** A round number at or above the highest value, with 2 to 5 whole steps under it. */
export function axis(max: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find((s) => max / s <= 5) ?? Math.ceil(max / 5);
  const top = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: Math.max(top, 2) + 1 }, (_, n) => n * step);
}

export function TrendChart({ points, weekly }: { points: Point[]; weekly: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [table]);

  const ticks = axis(Math.max(...points.flatMap((p) => [p.logged, p.returned]), 0));
  const top = ticks[ticks.length - 1];
  const x = (n: number) => PAD.left + (n * (width - PAD.left - PAD.right)) / Math.max(1, points.length - 1);
  const y = (value: number) => HEIGHT - PAD.bottom - (value / top) * (HEIGHT - PAD.top - PAD.bottom);
  const short = (day: string) => parseDay(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const label = (day: string) => (weekly ? `${short(day)} to ${short(addDays(day, 6))}` : parseDay(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }));
  const every = Math.ceil(points.length / Math.max(2, Math.floor(width / 90)));
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const inside = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    const n = Math.round((inside / (width - PAD.left - PAD.right)) * (points.length - 1));
    setAt(Math.min(points.length - 1, Math.max(0, n)));
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setAt((n) => Math.min(points.length - 1, Math.max(0, (n ?? points.length - 1) + step)));
  };
  const focus = at === null ? null : points[at];

  return (
    <div>
      <div className="mb-2 flex items-center gap-5">
        {SERIES.map((s) => <span key={s.key} className="flex items-center gap-2 text-sm"><span className="h-[3px] w-5 rounded-full" style={{ background: s.color }} />{s.label}</span>)}
        <button className="btn-text ml-auto text-sm" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button>
      </div>
      {table ? (
        <div className="max-h-[280px] overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-white"><tr className="border-b border-line-strong"><th className="py-2">{weekly ? 'Week' : 'Day'}</th><th className="text-right">Logged</th><th className="pr-2 text-right">Returned</th></tr></thead>
            <tbody>{[...points].reverse().map((p) => <tr key={p.day} className="border-b border-line"><td className="py-1.5">{label(p.day)}</td><td className="text-right">{p.logged}</td><td className="pr-2 text-right">{p.returned}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative">
          <svg width={width} height={HEIGHT} role="img" tabIndex={0} aria-label={`Items logged and returned per ${weekly ? 'week' : 'day'}. Use the arrow keys to read each point.`}
            className="block touch-pan-y" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#B9C5D6' : '#E6ECF4'} />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-ink-soft text-[12px] tabular-nums">{t.toLocaleString('en-US')}</text>
              </g>
            ))}
            {points.map((p, n) => (points.length - 1 - n) % every === 0 && (
              <text key={p.day} x={x(n)} y={HEIGHT - 8} textAnchor={n === points.length - 1 ? 'end' : n === 0 ? 'start' : 'middle'} className="fill-ink-soft text-[12px]">{short(p.day)}</text>
            ))}
            {focus && <line x1={x(at!)} x2={x(at!)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="#66748A" />}
            {SERIES.map((s) => (
              <polyline key={s.key} points={points.map((p, n) => `${x(n)},${y(p[s.key])}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {focus && SERIES.map((s) => <circle key={s.key} cx={x(at!)} cy={y(focus[s.key])} r="5" fill={s.color} stroke="#fff" strokeWidth="2" />)}
          </svg>
          {focus && (
            <div role="status" className={cx('pointer-events-none absolute top-0 rounded-lg border border-line bg-white px-3 py-2 text-sm shadow-lift', at! > points.length / 2 && '-translate-x-full')}
              style={{ left: x(at!) + (at! > points.length / 2 ? -10 : 10) }}>
              <p className="whitespace-nowrap font-semibold">{label(focus.day)}</p>
              {SERIES.map((s) => <p key={s.key} className="flex items-center gap-2"><span className="h-[3px] w-3 rounded-full" style={{ background: s.color }} />{s.label}<span className="ml-auto pl-3 font-semibold tabular-nums">{focus[s.key]}</span></p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
