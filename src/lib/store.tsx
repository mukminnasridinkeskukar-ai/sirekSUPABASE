/**
 * Konteks aplikasi: sesi pengguna, adapter data, tema terang/gelap.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getDataSource } from './data';
import type { DataSource } from './data/types';
import type { UserAccount } from './types';

type AuthStatus = 'loading' | 'authed' | 'guest';

interface AuthContextValue {
  user: UserAccount | null;
  status: AuthStatus;
  ds: DataSource | null;
  refresh: () => Promise<void>;
  setUser: (u: UserAccount | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  status: 'loading',
  ds: null,
  refresh: async () => {},
  setUser: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [ds, setDs] = useState<DataSource | null>(null);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let alive = true;
    getDataSource()
      .then((source) => {
        if (!alive) return;
        setDs(source);
        unsub = source.onAuthChange((u) => {
          setUser(u);
          setStatus(u ? 'authed' : 'guest');
        });
        return source.getSession().then((u) => {
          if (!alive) return;
          setUser(u);
          setStatus(u ? 'authed' : 'guest');
        });
      })
      .catch(() => {
        if (alive) setStatus('guest');
      });
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!ds) return;
    const u = await ds.getSession();
    setUser(u);
    setStatus(u ? 'authed' : 'guest');
  }, [ds]);

  const value = useMemo<AuthContextValue>(() => ({ user, status, ds, refresh, setUser }), [user, status, ds, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

/* ---------- Tema ---------- */
const THEME_KEY = 'sirek_theme';
export type Theme = 'light' | 'dark';

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);
  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);
  return [theme, toggle];
}
