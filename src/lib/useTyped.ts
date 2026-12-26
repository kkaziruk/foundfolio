import { useEffect, useRef, useState } from 'react';

/**
 * A search box whose value lives in the address bar. Typing commits after a
 * short pause; going back, or opening a link, fills the box again.
 */
export function useTyped(value: string, commit: (value: string) => void) {
  const [draft, setDraft] = useState(value);
  const latest = useRef(commit);
  latest.current = commit;

  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => latest.current(draft), 300);
    return () => clearTimeout(timer);
  }, [draft, value]);

  return [draft, setDraft] as const;
}
