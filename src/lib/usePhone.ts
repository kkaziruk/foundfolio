import { useSyncExternalStore } from 'react';

const phone = window.matchMedia('(max-width: 767px)');
const listen = (changed: () => void) => {
  phone.addEventListener('change', changed);
  return () => phone.removeEventListener('change', changed);
};

/** Whether the screen is phone sized. For screens that show fewer things there, not only smaller ones. */
export const usePhone = () => useSyncExternalStore(listen, () => phone.matches);
