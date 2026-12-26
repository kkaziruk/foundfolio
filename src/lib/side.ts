import { useLayoutEffect } from 'react';

/** Colors the whole page, dialogs included, for the side of the app it belongs to. The values are in src/themes.css. */
export function useSide(side: 'staff' | 'student') {
  useLayoutEffect(() => {
    const page = document.documentElement;
    page.dataset.side = side;
    return () => { delete page.dataset.side; };
  }, [side]);
}
