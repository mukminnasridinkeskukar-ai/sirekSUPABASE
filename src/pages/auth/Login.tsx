/**
 * Halaman masuk SIREK. Mendukung login Supabase Auth (produksi) dan
 * quick-login akun contoh pada mode demo.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { hasSupabaseConfig } from '../../lib/data';
import { HOME_BY_ROLE, ROLES } from '../../lib/rbac';
import { Alert, Button, Field, Input } from '../../components/ui';

export default function Login() {
  const { ds, user, setUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<{ email: string; fullName: string; roleLabel: string }[]>([]);

  useEffect(() => {
    if (user) navigate(HOME_BY_ROLE[user.roles[0]], { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (ds?.listDemoAccounts) setDemoAccounts(ds.listDemoAccounts());
  }, [ds]);

  const doLogin = async (mail: string, pass: string) => {
    setError('');
    setLoading(true);
    try {
      const acc = await ds!.signIn(mail, pass);
      setUser(acc);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal masuk. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    doLogin(email, password);
  };

  return (
    <div className="flex min-h-screen bg-app dark:bg-app-dark">
      {/* Panel kiri: identitas sistem */}
      <div className="hidden w-1/2 flex-col justify-between bg-brand-700 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
            <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
              <path d="M14 7h4v7h7v4h-7v7h-4v-7H7v-4h7z" fill="currentColor" />
            </svg>
          </div>
          <div>
            <p className="text-lg font-bold tracking-wide">SIREK</p>
            <p className="text-xs text-brand-100">Sistem Rekrutmen Kesehatan</p>
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-bold leading-snug">
            Platform rekrutmen tenaga kesehatan yang aman, cepat, dan transparan.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-brand-100">
            Pendaftaran online, verifikasi berkas terpusat, CBT, tes kesehatan, wawancara, hingga
            publikasi hasil - seluruh tahapan terintegrasi dengan audit log dan perlindungan data
            sesuai prinsip least privilege.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-brand-100">
            <li className="flex items-center gap-2"><ShieldCheck size={16} /> Data pelamar dilindungi Row Level Security</li>
            <li className="flex items-center gap-2"><ShieldCheck size={16} /> Dokumen tersimpan privat dengan signed URL</li>
            <li className="flex items-center gap-2"><ShieldCheck size={16} /> Setiap aktivitas penting tercatat pada audit log</li>
          </ul>
        </div>
        <p className="text-xs text-brand-200">Hemat bandwidth, ringan diakses dari jaringan seluler.</p>
      </div>

      {/* Panel kanan: form */}
      <div className="flex w-full items-center justify-center p-6 lg:w-1/2">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
              <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden>
                <path d="M14 7h4v7h7v4h-7v7h-4v-7H7v-4h7z" fill="currentColor" />
              </svg>
            </div>
            <div>
              <p className="font-bold text-slate-800 dark:text-white">SIREK</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Sistem Rekrutmen Kesehatan</p>
            </div>
          </div>

          <div className="card p-6">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Masuk ke akun Anda</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Gunakan email dan kata sandi terdaftar.
            </p>
            {error ? <div className="mt-3"><Alert tone="error" onClose={() => setError('')}>{error}</Alert></div> : null}
            <form className="mt-4 space-y-4" onSubmit={onSubmit}>
              <Field label="Email" required>
                <Input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@contoh.id"
                />
              </Field>
              <Field label="Kata Sandi" required>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kata sandi Anda"
                />
              </Field>
              <Button type="submit" className="w-full" loading={loading} icon={<LogIn size={15} />}>
                Masuk
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum punya akun?{' '}
              <Link to="/register" className="font-semibold text-brand-600 hover:underline dark:text-brand-300">
                Daftar sebagai pelamar
              </Link>
            </p>
          </div>

          {!hasSupabaseConfig && ds?.listDemoAccounts ? (
            <div className="card mt-4 p-4">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                MODE DEMO - Masuk cepat (kata sandi semua akun: <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">demo123</code>)
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {demoAccounts.map((a) => (
                  <button
                    key={a.email}
                    onClick={() => doLogin(a.email, 'demo123')}
                    disabled={loading}
                    className="flex flex-col items-start rounded-lg border border-line px-2.5 py-2 text-left transition-colors hover:border-brand-400 hover:bg-brand-50 disabled:opacity-50 dark:border-line-dark dark:hover:border-brand-700 dark:hover:bg-brand-900/30"
                  >
                    <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{a.fullName}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">{a.roleLabel}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                Data demo tersimpan di browser Anda dan terpisah dari lingkungan produksi.
                {demoAccounts.some((a) => a.roleLabel.includes('Pelamar')) ? ' Tiga akun pelamar contoh juga tersedia.' : ''}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
