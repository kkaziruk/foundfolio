import { useCallback, useEffect, useRef, useState } from 'react';

export const messageOf = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.';

/**
 * Loads data for a screen and reloads when `key` changes. Keeps showing the old
 * data while new data is on its way, and ignores answers that arrive too late.
 */
export function useLoad<Data>(load: () => Promise<Data>, key: string) {
  const [state, setState] = useState<{ data?: Data; error?: string; loading: boolean }>({ loading: true });
  const latest = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  const reload = useCallback(async () => {
    const turn = ++latest.current;
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await loader.current();
      if (turn === latest.current) setState({ data, loading: false });
    } catch (error) {
      if (turn === latest.current) setState((s) => ({ data: s.data, error: messageOf(error), loading: false }));
    }
  }, []);

  useEffect(() => {
    void reload();
    return () => {
      // Anything still on its way belongs to the old key.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a page element
      latest.current++;
    };
  }, [key, reload]);

  return { ...state, reload };
}

/** Runs one action at a time and keeps its error message for the form that started it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError('');
    try {
      await action();
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}
