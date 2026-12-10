/**
 * Kerangka aplikasi SIREK: sidebar dinamis per role + header + area konten.
 * Desktop: sidebar permanen. Mobile: sidebar menjadi drawer.
 */
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, ChevronDown, ClipboardCheck, ClipboardList, Coins, FileSearch, FileText, Gavel,
  GraduationCap, History, Home, LayoutList, LogOut, Menu, Moon,
  Settings, ShieldCheck, Stethoscope, Sun, Trash2, Upload, UserCircle, Users, Wallet, X,
} from 'lucide-react';
import { HOME_BY_ROLE, NAV_BY_ROLE, ROLES } from '../../lib/rbac';
import { useAuth, useTheme } from '../../lib/store';
import { STAGE_LABELS } from '../../lib/stages';
import { Badge, Button, Loading } from '../ui';
import type { Notification } from '../../lib/types';

const ICONS: Record<string, typeof Home> = {
  'app-dashboard': Home, 'app-vacancies': LayoutList, 'app-biodata': UserCircle,
  'app-documents': Upload, 'app-verification': ShieldCheck, 'app-objection': Gavel,
  'app-cbt': ClipboardList, 'app-health': Stethoscope, 'app-interview': Users,
  'app-result': GraduationCap, 'app-notifications': Bell, 'app-account': Settings,
  'ver-dashboard': Home, 'ver-applicants': Users, 'ver-history': History, 'ver-objections': Gavel,
  'ex-dashboard': Home, 'ex-banks': ClipboardList, 'ex-schedules': LayoutList,
  'ex-results': ClipboardCheck, 'ex-health': Stethoscope,
  'it-dashboard': Home, 'it-schedules': LayoutList, 'it-assessments': ClipboardCheck, 'it-history': History,
  'hd-dashboard': Home, 'hd-recap': ClipboardCheck, 'hd-approval': ShieldCheck,
  'hd-publish': FileText, 'hd-reports': FileSearch,
  'ad-dashboard': Home, 'ad-users': Users, 'ad-applicants': UserCircle, 'ad-institutions': Coins,
  'ad-periods': History, 'ad-stages': LayoutList, 'ad-vacancies': FileText, 'ad-documents': FileSearch,
  'ad-distribution': Upload, 'ad-verif': ShieldCheck, 'ad-objection': Gavel, 'ad-banks': ClipboardList,
  'ad-cbt': LayoutList, 'ad-stages2': LayoutList, 'ad-health': Stethoscope,
  'ad-itv-schedule': Users, 'ad-itv-assess': ClipboardCheck, 'ad-recap': ClipboardCheck,
  'ad-publish': FileText, 'ad-settings': Settings, 'ad-audit': History, 'ad-broadcast': Bell,
  'ver-notifications': Bell, 'ver-account': Settings,
  'ex-notifications': Bell, 'ex-account': Settings,
  'it-notifications': Bell, 'it-account': Settings,
  'hd-notifications': Bell, 'hd-account': Settings,
  'ad-account': Settings,
};

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
        <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden>
          <path d="M14 7h4v7h7v4h-7v7h-4v-7H7v-4h7z" fill="currentColor" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <p className="text-sm font-bold tracking-wide text-slate-800 dark:text-white">SIREK</p>
          <p className="truncate text-[10px] leading-tight text-slate-500 dark:text-slate-400">Sistem Rekrutmen Kesehatan</p>
        </div>
      )}
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  if (!user) return null;
  const primaryRole = user.roles[0];
  const groups = NAV_BY_ROLE[primaryRole] ?? [];
  return (
    <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
      {groups.map((group) => (
        <div key={group.key}>
          <p className="mb-1.5 px-2 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.key] ?? LayoutList;
              return (
                <li key={item.key}>
                  <NavLink
                    to={item.path}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        isActive
                          ? 'bg-brand-600 font-semibold text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`
                    }
                  >
                    <Icon size={16} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.order ? (
                      <span className={`rounded-full px-1.5 text-[10px] font-semibold ${
                        item.order ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300' : ''
                      }`}>{item.order}</span>
                    ) : null}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function NotifDropdown() {
  const { ds } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();

  const load = async () => {
    if (!ds) return;
    try {
      const [list, count] = await Promise.all([ds.listMyNotifications({ page: 1, pageSize: 8 }), ds.unreadNotificationCount()]);
      setItems(list.rows);
      setUnread(count);
    } catch {
      /* abaikan */
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ds, location.pathname]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const navigate = useNavigate();

  const markAll = async () => {
    if (!ds) return;
    await ds.markAllNotificationsRead();
    load();
  };
  const openItem = async (n: Notification) => {
    if (!n.read && ds) {
      await ds.markNotificationRead(n.id);
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label="Notifikasi"
      >
        <Bell size={18} />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="card absolute right-0 z-40 mt-1 w-80 max-w-[calc(100vw-2rem)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-3 py-2 dark:border-line-dark">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Notifikasi</p>
            <button onClick={markAll} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-300">
              Tandai dibaca
            </button>
          </div>
          <ul className="max-h-72 overflow-y-auto">
            {items.length === 0 ? (
              <li className="px-3 py-6 text-center text-xs text-slate-400">Tidak ada notifikasi.</li>
            ) : (
              items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => openItem(n)}
                    className={`block w-full border-b border-line/60 px-3 py-2.5 text-left transition-colors last:border-0 hover:bg-slate-50 dark:border-line-dark/60 dark:hover:bg-slate-800 ${
                      n.read ? '' : 'bg-brand-50/60 dark:bg-brand-900/20'
                    }`}
                  >
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {!n.read ? <span className="h-1.5 w-1.5 rounded-full bg-brand-500" /> : null}
                      <span className="truncate">{n.title}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{n.body}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {new Date(n.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function AccountDropdown() {
  const { user, ds } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  if (!user) return null;
  const roleLabel = ROLES[user.roles[0]]?.label ?? user.roles[0];
  const initials = user.fullName.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
        aria-label="Menu akun"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
          {initials}
        </div>
        <div className="hidden text-left md:block">
          <p className="max-w-[140px] truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{user.fullName}</p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">{roleLabel}</p>
        </div>
        <ChevronDown size={14} className="hidden text-slate-400 md:block" />
      </button>
      {open ? (
        <div className="card absolute right-0 z-40 mt-1 w-56 overflow-hidden">
          <div className="border-b border-line px-3 py-2.5 dark:border-line-dark">
            <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{user.fullName}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
            <Badge tone="teal" className="mt-1.5">{roleLabel}</Badge>
          </div>
          <ul className="py-1">
            <li>
              <button
                onClick={() => { setOpen(false); navigate('/account'); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Settings size={14} /> Profil Akun
              </button>
            </li>
            <li>
              <button
                onClick={async () => { setOpen(false); await ds?.signOut(); navigate('/login'); }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
              >
                <LogOut size={14} /> Keluar
              </button>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function DemoBanner() {
  const { ds, setUser, refresh } = useAuth();
  const [resetting, setResetting] = useState(false);
  if (!ds || ds.mode !== 'demo') return null;
  const reset = async () => {
    setResetting(true);
    try {
      await ds.demoReset?.();
      setUser(null);
      await refresh();
      window.location.assign('/login');
    } finally {
      setResetting(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300">
      <p className="flex items-center gap-1.5">
        <Wallet size={13} />
        <b>MODE DEMO</b> — data tersimpan di browser Anda (bukan server produksi). Akun contoh tersedia di halaman masuk.
      </p>
      <Button size="sm" variant="ghost" onClick={reset} loading={resetting} icon={<Trash2 size={12} />}>
        Reset data demo
      </Button>
    </div>
  );
}

export function AppShell() {
  const { user } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  useEffect(() => setDrawer(false), [location.pathname]);
  if (!user) return null;

  // Judul halaman aktif dari menu sidebar
  const primaryRole = user.roles[0];
  const allItems = (NAV_BY_ROLE[primaryRole] ?? []).flatMap((g) => g.items);
  const activeItem = allItems
    .filter((i) => location.pathname.startsWith(i.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
  const pageTitle = activeItem?.label ?? 'Dashboard';
  void STAGE_LABELS;

  return (
    <div className="flex min-h-screen bg-app dark:bg-app-dark">
      {/* Sidebar desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-white dark:border-line-dark dark:bg-slate-900 lg:flex">
        <div className="border-b border-line px-4 py-4 dark:border-line-dark">
          <Logo />
        </div>
        <SidebarContent />
      </aside>

      {/* Drawer mobile */}
      {drawer ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="absolute left-0 top-0 flex h-full w-72 flex-col bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5 dark:border-line-dark">
              <Logo />
              <button onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Tutup menu">
                <X size={18} />
              </button>
            </div>
            <SidebarContent onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      ) : null}

      {/* Konten */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur dark:border-line-dark dark:bg-slate-900/95">
          <DemoBanner />
          <div className="flex items-center gap-2 px-4 py-2.5">
            <button
              onClick={() => setDrawer(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu size={20} />
            </button>
            <div className="lg:hidden">
              <Logo compact />
            </div>
            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{pageTitle}</p>
              <p className="text-[11px] text-slate-400">{ROLES[primaryRole]?.label}</p>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                onClick={toggleTheme}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label={theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <NotifDropdown />
              <AccountDropdown />
            </div>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-5 md:px-6">
          <div className="mx-auto max-w-7xl">
            <Suspense fallback={<Loading />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
        <footer className="border-t border-line px-4 py-3 text-center text-[11px] text-slate-400 dark:border-line-dark">
          SIREK - Sistem Rekrutmen Kesehatan. Data dilindungi Row Level Security dan dicatat pada audit log.
        </footer>
      </div>
    </div>
  );
}

/** Pengaman rute: hanya pengguna dengan salah satu role yang boleh lewat. */
export function RoleGate({ roles, children }: { roles: string[]; children: ReactNode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (user && !user.roles.some((r) => roles.includes(r))) {
      navigate(HOME_BY_ROLE[user.roles[0]], { replace: true });
    }
  }, [user, roles, navigate]);
  if (!user || !user.roles.some((r) => roles.includes(r))) return null;
  return <>{children}</>;
}
