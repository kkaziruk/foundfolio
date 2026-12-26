import { Camera, LogOut } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBackend } from '../data/backend';
import { useSession } from './session';

const ROLE = { student: 'Student', building_manager: 'Front desk', campus_admin: 'Campus admin' };

export function AccountMenu({ children }: { children?: ReactNode }) {
  const backend = useBackend();
  const navigate = useNavigate();
  const session = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        aria-label="Your account" aria-expanded={open} onClick={() => setOpen(!open)}
        className="grid h-11 w-11 place-items-center rounded-full bg-brand-100 font-display text-lg font-bold text-brand-800 hover:bg-brand-200"
      >
        {session.name[0]?.toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-64 animate-rise rounded-xl border border-line bg-white p-2 text-ink shadow-lift" onClick={() => setOpen(false)}>
          <div className="px-3 py-2">
            <p className="truncate font-semibold">{session.name}</p>
            <p className="truncate text-sm text-ink-soft">{session.email}</p>
            <p className="text-sm text-ink-soft">{ROLE[session.role]}{session.building && `, ${session.building.name}`}</p>
          </div>
          {children}
          {backend.isDemo && <Link className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 font-medium hover:bg-shelf" to="/credits"><Camera className="h-4 w-4" /> Photo credits</Link>}
          <button
            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 font-medium hover:bg-shelf"
            onClick={async () => { await backend.auth.signOut(); navigate('/login'); }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
