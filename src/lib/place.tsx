import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const places = new Map<string, number>();
const kept = new Map<string, unknown>();
let current = '';

/** A new page starts at the top. Going back returns to the same spot, once the page is long enough again. */
export function KeepPlace() {
  const { key, pathname } = useLocation();
  const how = useNavigationType();

  useEffect(() => {
    const save = () => places.set(current, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, []);

  useLayoutEffect(() => { current = key; }, [key]);
  useEffect(() => {
    const y = how === 'POP' ? places.get(key) ?? 0 : 0;
    window.scrollTo(0, y);
    if (!y) return;
    let frame = 0;
    const until = performance.now() + 2000;
    const stop = () => cancelAnimationFrame(frame);
    const settle = () => {
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
      else return;
      if (performance.now() < until) frame = requestAnimationFrame(settle);
    };
    frame = requestAnimationFrame(settle);
    window.addEventListener('wheel', stop, { passive: true, once: true });
    window.addEventListener('touchstart', stop, { passive: true, once: true });
    return () => {
      stop();
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
    };
    // Typing in the search box changes the key but not the page, and must not move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return null;
}

/** State that is still there after going back, such as how many items were showing. */
export function useKept<Value>(name: string, initial: Value) {
  const { key } = useLocation();
  const [value, setValue] = useState<Value>(() => (kept.get(`${key}/${name}`) as Value | undefined) ?? initial);
  useEffect(() => { kept.set(`${key}/${name}`, value); }, [key, name, value]);
  return [value, setValue] as const;
}
