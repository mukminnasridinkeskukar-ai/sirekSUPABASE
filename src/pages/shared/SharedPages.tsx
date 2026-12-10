/**
 * Halaman bersama: Profil Akun (ganti data diri, biodata pelamar, kata sandi)
 * dan Notifikasi (daftar lengkap). Dipakai seluruh role.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { CheckCheck, KeyRound, Save } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { ROLES } from '../../lib/rbac';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Loading, PageIntro, Select,
} from '../../components/ui';
import type { ApplicantData, Notification } from '../../lib/types';

/* ================= Profil Akun ================= */
export function AccountPage() {
  const { user, ds, setUser } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState<Partial<ApplicantData>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [msg2, setMsg2] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
      if (user.applicant) setBio({ ...user.applicant });
    }
  }, [user]);

  if (!user || !ds) return <Loading />;

  const isApplicant = user.roles.includes('applicant');

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const patch: Parameters<typeof ds.updateMyProfile>[0] = { fullName, phone };
      if (isApplicant) patch.applicant = bio;
      const acc = await ds.updateMyProfile(patch);
      setUser(acc);
      setMsg({ tone: 'success', text: 'Profil berhasil disimpan.' });
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menyimpan profil.' });
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    setMsg2(null);
    if (pwNew !== pwConfirm) {
      setMsg2({ tone: 'error', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    setSavingPw(true);
    try {
      await ds.changeMyPassword(pwCurrent, pwNew);
      setMsg2({ tone: 'success', text: 'Kata sandi berhasil diubah.' });
      setPwCurrent(''); setPwNew(''); setPwConfirm('');
    } catch (err) {
      setMsg2({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengubah kata sandi.' });
    } finally {
      setSavingPw(false);
    }
  };

  const b = bio as Record<string, string | number>;
  const setB = (k: string, v: string | number) => setBio((prev) => ({ ...(prev as Record<string, string | number>), [k]: v }));

  return (
    <div className="space-y-5">
      <PageIntro title="Profil Akun" desc="Kelola data akun dan kata sandi Anda." />
      <div className="card flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
          {user.fullName.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{user.fullName}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {user.roles.map((r) => <Badge key={r} tone="teal">{ROLES[r]?.label ?? r}</Badge>)}
        </div>
      </div>

      <Card>
        <CardHeader title="Data Diri" desc="Pastikan data sesuai dokumen resmi." />
        <CardBody>
          {msg ? <div className="mb-3"><Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert></div> : null}
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
            <Field label="Nama Lengkap" required>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
            <Field label="Nomor Telepon / WA">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" />
            </Field>
            {isApplicant ? (
              <>
                <Field label="NIK"><Input value={b.nik ?? ''} onChange={(e) => setB('nik', e.target.value)} maxLength={16} /></Field>
                <Field label="Tempat Lahir"><Input value={b.placeOfBirth ?? ''} onChange={(e) => setB('placeOfBirth', e.target.value)} /></Field>
                <Field label="Tanggal Lahir"><Input type="date" value={b.dateOfBirth ?? ''} onChange={(e) => setB('dateOfBirth', e.target.value)} /></Field>
                <Field label="Jenis Kelamin">
                  <Select value={String(b.gender ?? 'L')} onChange={(e) => setB('gender', e.target.value)}>
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </Select>
                </Field>
                <Field label="Agama"><Input value={b.religion ?? ''} onChange={(e) => setB('religion', e.target.value)} /></Field>
                <Field label="Status Perkawinan">
                  <Select value={String(b.maritalStatus ?? 'Belum Menikah')} onChange={(e) => setB('maritalStatus', e.target.value)}>
                    <option>Belum Menikah</option><option>Menikah</option><option>Cerai</option>
                  </Select>
                </Field>
                <Field label="Alamat" hint="Alamat domisili sesuai KTP.">
                  <Input value={b.address ?? ''} onChange={(e) => setB('address', e.target.value)} />
                </Field>
                <Field label="Kota/Kabupaten"><Input value={b.city ?? ''} onChange={(e) => setB('city', e.target.value)} /></Field>
                <Field label="Provinsi"><Input value={b.province ?? ''} onChange={(e) => setB('province', e.target.value)} /></Field>
                <Field label="Jenjang Pendidikan Terakhir">
                  <Select value={String(b.education ?? 'S1')} onChange={(e) => setB('education', e.target.value)}>
                    <option>D3</option><option>D4</option><option>S1</option><option>S2</option><option>Profesi</option>
                  </Select>
                </Field>
                <Field label="Universitas/Institusi"><Input value={b.university ?? ''} onChange={(e) => setB('university', e.target.value)} /></Field>
                <Field label="Jurusan"><Input value={b.major ?? ''} onChange={(e) => setB('major', e.target.value)} /></Field>
                <Field label="Tahun Lulus">
                  <Input type="number" min={1970} max={2100} value={b.graduationYear ?? ''} onChange={(e) => setB('graduationYear', Number(e.target.value))} />
                </Field>
                <Field label="IPK / Nilai Akhir">
                  <Input type="number" step="0.01" min={0} max={4} value={b.gpa ?? ''} onChange={(e) => setB('gpa', e.target.value ? Number(e.target.value) : '')} />
                </Field>
                <Field label="Nomor STR" hint="Kosongkan jika tidak memiliki STR.">
                  <Input value={b.strNumber ?? ''} onChange={(e) => setB('strNumber', e.target.value)} />
                </Field>
                <Field label="Masa Berlaku STR"><Input type="date" value={b.strExpiry ?? ''} onChange={(e) => setB('strExpiry', e.target.value)} /></Field>
                <Field label="Pengalaman Kerja (Tahun)">
                  <Input type="number" min={0} max={50} value={b.workExperienceYears ?? 0} onChange={(e) => setB('workExperienceYears', Number(e.target.value))} />
                </Field>
                <Field label="Instansi Kerja Saat Ini">
                  <Input value={b.currentEmployer ?? ''} onChange={(e) => setB('currentEmployer', e.target.value)} placeholder="Kosongkan jika belum bekerja" />
                </Field>
              </>
            ) : null}
            <div className="sm:col-span-2">
              <Button type="submit" loading={saving} icon={<Save size={15} />}>Simpan Profil</Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Ubah Kata Sandi" desc="Gunakan kata sandi kuat yang tidak dipakai di layanan lain." />
        <CardBody>
          {msg2 ? <div className="mb-3"><Alert tone={msg2.tone} onClose={() => setMsg2(null)}>{msg2.text}</Alert></div> : null}
          <form className="grid gap-4 sm:grid-cols-3" onSubmit={savePassword}>
            <Field label="Kata Sandi Saat Ini" required>
              <Input type="password" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)} required autoComplete="current-password" />
            </Field>
            <Field label="Kata Sandi Baru" required hint="Minimal 8 karakter.">
              <Input type="password" value={pwNew} onChange={(e) => setPwNew(e.target.value)} required minLength={8} autoComplete="new-password" />
            </Field>
            <Field label="Ulangi Kata Sandi Baru" required>
              <Input type="password" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} required autoComplete="new-password" />
            </Field>
            <div className="sm:col-span-3">
              <Button type="submit" variant="secondary" loading={savingPw} icon={<KeyRound size={15} />}>Ubah Kata Sandi</Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}

/* ================= Notifikasi ================= */
export function NotificationsPage() {
  const { ds } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const pageSize = 15;

  const load = async (p: number) => {
    if (!ds) return;
    setLoading(true);
    try {
      const res = await ds.listMyNotifications({ page: p, pageSize });
      setItems(res.rows);
      setTotal(res.total);
      setPage(p);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const markAll = async () => {
    await ds?.markAllNotificationsRead();
    load(page);
  };

  return (
    <div className="space-y-4">
      <PageIntro
        title="Notifikasi"
        desc="Riwayat pemberitahuan seluruh tahapan seleksi Anda."
        action={
          <Button variant="secondary" size="sm" onClick={markAll} icon={<CheckCheck size={14} />}>
            Tandai semua dibaca
          </Button>
        }
      />
      <Card>
        {loading ? (
          <Loading />
        ) : items.length === 0 ? (
          <EmptyState title="Belum ada notifikasi" message="Pemberitahuan tahapan seleksi akan muncul di sini." />
        ) : (
          <ul>
            {items.map((n) => (
              <li
                key={n.id}
                className={`border-b border-line px-4 py-3 last:border-0 dark:border-line-dark ${n.read ? '' : 'bg-brand-50/50 dark:bg-brand-900/10'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {!n.read ? <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-brand-500" /> : null}
                    {n.title}
                  </p>
                  <span className="shrink-0 text-[10px] text-slate-400">
                    {new Date(n.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {total > pageSize ? (
        <div className="flex justify-center gap-2">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => load(page - 1)}>Sebelumnya</Button>
          <span className="px-2 py-1.5 text-xs text-slate-500">Halaman {page} dari {Math.ceil(total / pageSize)}</span>
          <Button size="sm" variant="secondary" disabled={page * pageSize >= total} onClick={() => load(page + 1)}>Berikutnya</Button>
        </div>
      ) : null}
    </div>
  );
}
