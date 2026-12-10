/**
 * Registrasi akun pelamar baru.
 */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { HOME_BY_ROLE } from '../../lib/rbac';
import { Alert, Button, Field, Input } from '../../components/ui';

export default function Register() {
  const { ds, setUser } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) return setError('Nama lengkap wajib diisi.');
    if (!email.includes('@')) return setError('Email tidak valid.');
    if (password.length < 8) return setError('Kata sandi minimal 8 karakter.');
    if (password !== confirm) return setError('Konfirmasi kata sandi tidak cocok.');
    setLoading(true);
    try {
      const acc = await ds!.signUp(email.trim(), password, fullName.trim());
      if (acc) {
        setUser(acc);
        navigate(HOME_BY_ROLE.applicant, { replace: true });
      } else {
        setInfo('Registrasi berhasil. Silakan periksa email Anda untuk verifikasi, lalu masuk.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registrasi gagal. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-app p-6 dark:bg-app-dark">
      <div className="w-full max-w-md">
        <div className="mb-5 flex items-center justify-center gap-2.5">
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
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Daftar Akun Pelamar</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Buat akun untuk memilih lowongan, mengisi biodata, dan mengunggah dokumen persyaratan.
          </p>
          {error ? <div className="mt-3"><Alert tone="error" onClose={() => setError('')}>{error}</Alert></div> : null}
          {info ? <div className="mt-3"><Alert tone="success">{info}</Alert></div> : null}
          <form className="mt-4 space-y-4" onSubmit={onSubmit}>
            <Field label="Nama Lengkap" required>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Sesuai KTP" />
            </Field>
            <Field label="Email Aktif" required>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@contoh.id" />
            </Field>
            <Field label="Kata Sandi" required hint="Minimal 8 karakter. Gunakan kombinasi huruf dan angka.">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Ulangi Kata Sandi" required>
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <Button type="submit" className="w-full" loading={loading} icon={<UserPlus size={15} />}>
              Daftar
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">
            Sudah punya akun?{' '}
            <Link to="/login" className="font-semibold text-brand-600 hover:underline dark:text-brand-300">
              Masuk
            </Link>
          </p>
        </div>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
          Dengan mendaftar, Anda menyetujui agar data pribadi digunakan hanya untuk keperluan
          proses rekrutmen oleh instansi yang berwenang.
        </p>
      </div>
    </div>
  );
}
