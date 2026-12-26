import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { addDays, parseDay } from '../lib/dates';
import { cx } from '.';

export interface Point { day: string; logged: number; returned: number }

const SERIES = [
  { key: 'logged', label: 'Handed in', color: 'rgb(var(--chart))' },
  { key: 'returned', label: 'Handed over', color: 'rgb(var(--ink-faint))' },
] as const;
const HEIGHT = 220;
const PAD = { top: 8, right: 4, bottom: 24, left: 28 };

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

/** A bar from the middle line outwards, rounded only at its far end. */
function bar(x: number, width: number, from: number, to: number): string {
  const r = Math.min(3, width / 2, Math.abs(to - from));
  const out = Math.sign(to - from);
  return `M${x},${from}V${to - out * r}Q${x},${to} ${x + r},${to}H${x + width - r}Q${x + width},${to} ${x + width},${to - out * r}V${from}Z`;
}

/** What came in stands above the line and what was handed over hangs below it, so a growing pile is a top-heavy chart. */
export function TrendChart({ points, weekly }: { points: Point[]; weekly: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [table]);

  const steps = axis(Math.max(...points.flatMap((p) => [p.logged, p.returned]), 0));
  const top = steps[steps.length - 1];
  const middle = (PAD.top + HEIGHT - PAD.bottom) / 2;
  const reach = middle - PAD.top;
  const y = (value: number) => middle - (value / top) * reach;
  const slot = (width - PAD.left - PAD.right) / Math.max(1, points.length);
  const thick = Math.min(28, Math.max(3, slot * 0.66));
  const x = (n: number) => PAD.left + slot * (n + 0.5);
  const short = (day: string) => parseDay(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const label = (day: string) => (weekly ? `${short(day)} to ${short(addDays(day, 6))}` : parseDay(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }));
  const every = Math.ceil(points.length / Math.max(2, Math.floor(width / 84)));
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const inside = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    setAt(Math.min(points.length - 1, Math.max(0, Math.floor(inside / slot))));
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setAt((n) => Math.min(points.length - 1, Math.max(0, (n ?? points.length) + step)));
  };
  const focus = at === null ? null : points[at];
  const right = at !== null && at > points.length / 2;

  return (
    <div>
      <div className="mb-1 flex items-center gap-5">
        {SERIES.map((s) => <span key={s.key} className="flex items-center gap-2 text-sm"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>)}
        <button className="btn-text ml-auto text-sm" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button>
      </div>
      {table ? (
        <div className="overflow-auto" style={{ height: HEIGHT }}>
          <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-card"><tr className="border-b border-line-strong"><th className="py-2">{weekly ? 'Week' : 'Day'}</th><th className="text-right">Handed in</th><th className="pr-2 text-right">Handed over</th></tr></thead>
            <tbody>{[...points].reverse().map((p) => <tr key={p.day} className="border-b border-line"><td className="py-1.5">{label(p.day)}</td><td className="text-right">{p.logged}</td><td className="pr-2 text-right">{p.returned}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative" style={{ height: HEIGHT }}>
          <svg width={width} height={HEIGHT} role="img" tabIndex={0} aria-label={`Items handed in and handed over per ${weekly ? 'week' : 'day'}. Use the arrow keys to read each one.`}
            className="block touch-pan-y rounded" onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
            {focus && <rect x={x(at!) - slot / 2} y={PAD.top} width={slot} height={reach * 2} style={{ fill: 'rgb(var(--shelf))' }} />}
            {[top, -top].map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} style={{ stroke: 'rgb(var(--line))' }} />
                <text x={PAD.left - 8} y={y(t) + (t > 0 ? 9 : 0)} textAnchor="end" className="fill-ink-soft text-[12px] tabular-nums">{Math.abs(t).toLocaleString('en-US')}</text>
              </g>
            ))}
            {points.map((p, n) => (
              <g key={p.day}>
                {p.logged > 0 && <path d={bar(x(n) - thick / 2, thick, middle - 1, y(p.logged))} style={{ fill: SERIES[0].color }} />}
                {p.returned > 0 && <path d={bar(x(n) - thick / 2, thick, middle + 1, y(-p.returned))} style={{ fill: SERIES[1].color }} />}
                {(points.length - 1 - n) % every === 0 && <text x={n === points.length - 1 ? width - PAD.right : x(n)} y={HEIGHT - 5} textAnchor={n === points.length - 1 ? 'end' : 'middle'} className="fill-ink-soft text-[12px]">{short(p.day)}</text>}
              </g>
            ))}
            <text x={PAD.left - 8} y={middle + 4} textAnchor="end" className="fill-ink-soft text-[12px]">0</text>
          </svg>
          {focus && (
            <div role="status" className={cx('pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-lift', right && '-translate-x-full')}
              style={{ left: x(at!) + (right ? -1 : 1) * (slot / 2 + 6) }}>
              <p className="whitespace-nowrap font-semibold">{label(focus.day)}</p>
              {SERIES.map((s) => <p key={s.key} className="flex items-center gap-2 whitespace-nowrap"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}<span className="ml-auto pl-3 font-semibold tabular-nums">{focus[s.key]}</span></p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
