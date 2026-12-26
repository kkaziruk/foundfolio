import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useBackend } from '../data/backend';
import type { AuthState, Role, Session } from '../data/types';
import { messageOf } from '../lib/useLoad';
import { LoadError, Spinner } from '../ui';

interface SessionState { auth: AuthState | null; refresh: () => Promise<void> }
const SessionContext = createContext<SessionState>({ auth: null, refresh: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const backend = useBackend();
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      setAuth(await backend.auth.current());
    } catch (e) {
      setError(messageOf(e));
    }
  }, [backend]);

  useEffect(() => {
    void refresh();
    return backend.auth.onChange(() => void refresh());
  }, [backend, refresh]);

  const value = useMemo(() => ({ auth, refresh }), [auth, refresh]);
  if (error && !auth) return <div className="mx-auto max-w-md p-6 pt-24"><LoadError message={error} retry={refresh} /></div>;
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useAuth = () => useContext(SessionContext);

/** The signed-in person. Only for screens inside <Require>. */
export function useSession(): Session {
  const { auth } = useAuth();
  if (auth?.kind !== 'ready') throw new Error('useSession outside <Require>');
  return auth.session;
}

const NEXT = 'foundfolio-next';
/** Remembers the page a signed-out visitor asked for, so a shared link still opens after they sign in. */
function remember(path: string | null) {
  try {
    if (path) sessionStorage.setItem(NEXT, path);
    else sessionStorage.removeItem(NEXT);
  } catch { /* Storage can be blocked. They land on the home screen instead. */ }
}
export function landingFor(session: Session): string {
  try {
    return sessionStorage.getItem(NEXT) ?? homeFor(session);
  } catch {
    return homeFor(session);
  }
}

export const homeFor = (session: Session) => (session.role === 'student' ? `/${session.campus.slug}` : `/admin/${session.campus.slug}`);

/** Lets the listed roles through and sends everyone else where they belong. */
export function Require({ roles }: { roles: Role[] }) {
  const { auth } = useAuth();
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (auth?.kind === 'signed-out') remember(pathname + search);
    if (auth?.kind === 'ready') remember(null);
  }, [auth, pathname, search]);
  if (!auth) return <Spinner />;
  if (auth.kind === 'signed-out') return <Navigate to="/login" replace />;
  if (auth.kind === 'no-campus') return <Navigate to="/not-onboarded" replace />;
  if (!roles.includes(auth.session.role)) return <Navigate to={homeFor(auth.session)} replace />;
  return <Outlet key={auth.session.userId} />;
}
