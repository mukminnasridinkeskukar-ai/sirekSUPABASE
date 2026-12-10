/**
 * Kelola Lowongan: halaman presentasi utama super admin — grid kartu lowongan
 * dengan filter lengkap, badge status, sisa waktu pendaftaran, dan CRUD penuh.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageIntro, Pagination, SearchInput, Select, Textarea,
} from '../../components/ui';
import type { DataSource } from '../../lib/data/types';
import type { AssignmentType, Institution, RecruitmentPeriod, Vacancy, VacancyStatus } from '../../lib/types';

/* ---------- Util tanggal ---------- */

function fmtDate(v?: string): string {
  if (!v) return '-';
  const d = v.length === 10 ? new Date(`${v}T00:00:00`) : new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString('id-ID', { dateStyle: 'medium' });
}

/** Sisa waktu pendaftaran berdasarkan tanggal buka/tutup (YYYY-MM-DD). */
function RemainingBadge({ openDate, closeDate }: { openDate: string; closeDate: string }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const open = openDate ? new Date(`${openDate}T00:00:00`) : null;
  const close = closeDate ? new Date(`${closeDate}T00:00:00`) : null;
  if (open && !Number.isNaN(open.getTime()) && open.getTime() > today.getTime()) {
    return <Badge tone="gray">Belum dibuka</Badge>;
  }
  if (!close || Number.isNaN(close.getTime())) return null;
  const days = Math.round((close.getTime() - today.getTime()) / 86400000);
  if (days < 0) return <Badge tone="gray">Masa pendaftaran berakhir</Badge>;
  if (days === 0) return <Badge tone="red">Hari terakhir</Badge>;
  return <Badge tone="amber">Berakhir dalam {days} hari</Badge>;
}

/* ---------- Badge konsisten ---------- */

function VacancyStatusBadge({ status }: { status: VacancyStatus }) {
  if (status === 'open') return <Badge tone="green">Dibuka</Badge>;
  if (status === 'closed') {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-700 px-2 py-0.5 text-xs font-medium text-white dark:bg-slate-500 dark:text-white">
        Ditutup
      </span>
    );
  }
  return <Badge tone="gray">Draf</Badge>;
}

function AssignmentBadge({ type }: { type: AssignmentType }) {
  return type === 'pkd' ? <Badge tone="purple">Penugasan Khusus Daerah</Badge> : <Badge tone="blue">Umum</Badge>;
}

/* ---------- Persyaratan ---------- */

function RequirementBadges({ requiresStr, requiresPkd }: { requiresStr: boolean; requiresPkd: boolean }) {
  if (!requiresStr && !requiresPkd) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {requiresStr ? <Badge tone="teal">Wajib STR</Badge> : null}
      {requiresPkd ? <Badge tone="teal">Dokumen PKD</Badge> : null}
    </div>
  );
}

/* ---------- Form ---------- */

interface VacForm {
  code: string;
  title: string;
  description: string;
  institutionId: string;
  periodId: string;
  assignmentType: AssignmentType;
  quota: string;
  educationLevel: string;
  requiresStr: boolean;
  requiresPkd: boolean;
  status: VacancyStatus;
  openDate: string;
  closeDate: string;
}

const EMPTY_FORM: VacForm = {
  code: '',
  title: '',
  description: '',
  institutionId: '',
  periodId: '',
  assignmentType: 'umum',
  quota: '1',
  educationLevel: '',
  requiresStr: false,
  requiresPkd: false,
  status: 'draft',
  openDate: '',
  closeDate: '',
};

function CheckChip({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
        checked
          ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-900/20 dark:text-brand-300'
          : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
      }`}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-brand-600" />
      {label}
    </label>
  );
}

export default function VacanciesPage() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<Vacancy[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  /* Sumber filter */
  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [institutions, setInstitutions] = useState<Institution[]>([]);

  /* Filter */
  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [institutionFilter, setInstitutionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assignFilter, setAssignFilter] = useState('all');

  /* Modal form (tambah/ubah) */
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vacancy | null>(null);
  const [form, setForm] = useState<VacForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  /* Hapus */
  const [deleteTarget, setDeleteTarget] = useState<Vacancy | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pageSize = 9;

  const load = useCallback(async (p: number) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listVacancies({
        page: p,
        pageSize,
        search: search || undefined,
        filters: {
          periodId: periodFilter,
          institutionId: institutionFilter,
          status: statusFilter,
          assignmentType: assignFilter,
        },
      });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat daftar lowongan.');
    } finally {
      setLoading(false);
    }
  }, [ds, search, periodFilter, institutionFilter, statusFilter, assignFilter]);

  useEffect(() => { void load(1); }, [load]);

  /* Muat pilihan filter (periode & instansi) */
  useEffect(() => {
    if (!ds) return;
    ds.listPeriods({ page: 1, pageSize: 50 }).then((r) => setPeriods(r.rows)).catch(() => { /* abaikan */ });
    ds.listInstitutions({ page: 1, pageSize: 100 }).then((r) => setInstitutions(r.rows)).catch(() => { /* abaikan */ });
  }, [ds]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (v: Vacancy) => {
    setEditing(v);
    setForm({
      code: v.code,
      title: v.title,
      description: v.description,
      institutionId: v.institutionId,
      periodId: v.periodId,
      assignmentType: v.assignmentType,
      quota: String(v.quota),
      educationLevel: v.educationLevel,
      requiresStr: v.requiresStr,
      requiresPkd: v.requiresPkd,
      status: v.status,
      openDate: v.openDate,
      closeDate: v.closeDate,
    });
    setFormError('');
    setModalOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ds) return;
    setFormError('');
    if (!form.institutionId) {
      setFormError('Pilih instansi terlebih dahulu.');
      return;
    }
    if (!form.periodId) {
      setFormError('Pilih periode rekrutmen terlebih dahulu.');
      return;
    }
    if (Number(form.quota) < 1) {
      setFormError('Kuota minimal 1.');
      return;
    }
    setSaving(true);
    try {
      const payload: Parameters<DataSource['saveVacancy']>[0] = {
        ...(editing ? { id: editing.id } : {}),
        title: form.title.trim(),
        institutionId: form.institutionId,
        periodId: form.periodId,
        quota: Number(form.quota),
        description: form.description.trim(),
        assignmentType: form.assignmentType,
        educationLevel: form.educationLevel.trim(),
        requiresStr: form.requiresStr,
        requiresPkd: form.requiresPkd,
        status: form.status,
        openDate: form.openDate,
        closeDate: form.closeDate,
      };
      if (form.code.trim()) payload.code = form.code.trim();
      const saved = await ds.saveVacancy(payload);
      setModalOpen(false);
      setMsg({ tone: 'success', text: editing ? `Lowongan ${saved.code} berhasil diperbarui.` : `Lowongan ${saved.code} berhasil ditambahkan.` });
      await load(editing ? page : 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan lowongan.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    try {
      await ds.deleteVacancy(deleteTarget.id);
      setMsg({ tone: 'success', text: `Lowongan ${deleteTarget.code} dihapus.` });
    } catch (err) {
      // Contoh galat dari adapter: lowongan sudah memiliki pendaftar.
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus lowongan.' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      await load(page);
    }
  };

  return (
    <div className="space-y-4">
      <PageIntro
        title="Kelola Lowongan"
        desc="Seluruh formasi lowongan per instansi dan periode rekrutmen."
        action={<Button icon={<Plus size={15} />} onClick={openCreate}>Lowongan</Button>}
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      {/* Bar filter */}
      <Card>
        <CardBody>
          <div className="flex flex-wrap gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Cari jabatan, kode, instansi..." className="w-full sm:w-64" />
            <Select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)} aria-label="Filter periode" className="w-full sm:w-48">
              <option value="all">Semua Periode</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
            <Select value={institutionFilter} onChange={(e) => setInstitutionFilter(e.target.value)} aria-label="Filter instansi" className="w-full sm:w-48">
              <option value="all">Semua Instansi</option>
              {institutions.map((i) => (
                <option key={i.id} value={i.id}>{i.name}</option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status lowongan" className="w-full sm:w-40">
              <option value="all">Semua Status</option>
              <option value="open">Dibuka</option>
              <option value="closed">Ditutup</option>
              <option value="draft">Draf</option>
            </Select>
            <Select value={assignFilter} onChange={(e) => setAssignFilter(e.target.value)} aria-label="Filter jenis penugasan" className="w-full sm:w-48">
              <option value="all">Semua Jenis Penugasan</option>
              <option value="umum">Umum</option>
              <option value="pkd">Penugasan Khusus Daerah</option>
            </Select>
          </div>
        </CardBody>
      </Card>

      {/* Grid kartu lowongan */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-72 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(page)} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Tidak ada lowongan"
          message="Tidak ada lowongan yang cocok dengan filter, atau data lowongan masih kosong."
          action={<Button variant="secondary" size="sm" onClick={openCreate}>Tambah Lowongan</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((v) => (
            <Card key={v.id} className="flex flex-col p-4">
              {/* Nama jabatan + kode + status */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold leading-snug text-slate-800 dark:text-slate-100">{v.title}</h3>
                  <p className="mt-0.5 font-mono text-xs text-slate-400">{v.code}</p>
                </div>
                <VacancyStatusBadge status={v.status} />
              </div>

              {/* Jenis penugasan + kuota + pendaftar */}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <AssignmentBadge type={v.assignmentType} />
                <Badge tone="blue">Kuota: {v.quota}</Badge>
                <Badge tone="blue">Pendaftar: {v.applicantCount}</Badge>
              </div>

              {/* Instansi */}
              <p className="mt-2.5 text-sm text-slate-700 dark:text-slate-200">
                {v.institutionName}{' '}
                <span className="font-mono text-[11px] text-slate-400">({v.institutionCode})</span>
              </p>

              <RequirementBadges requiresStr={v.requiresStr} requiresPkd={v.requiresPkd} />

              {v.educationLevel ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Jenjang pendidikan: {v.educationLevel}</p>
              ) : null}

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Periode: {v.periodName}</p>

              {/* Tanggal + sisa waktu */}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>Buka: {fmtDate(v.openDate)}</span>
                <span>Tutup: {fmtDate(v.closeDate)}</span>
              </div>
              <div className="mt-1.5">
                <RemainingBadge openDate={v.openDate} closeDate={v.closeDate} />
              </div>

              <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                {v.description || 'Tidak ada deskripsi.'}
              </p>

              {/* Aksi */}
              <div className="mt-auto flex gap-2 pt-4">
                <Button variant="secondary" size="sm" className="flex-1" onClick={() => openEdit(v)}>
                  Ubah
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 border-red-300! text-red-600! hover:bg-red-50! dark:border-red-800! dark:text-red-400! dark:hover:bg-red-950!"
                  onClick={() => setDeleteTarget(v)}
                >
                  Hapus
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination grid */}
      <Pagination page={page} pageSize={pageSize} total={total} onPage={(p) => void load(p)} />

      {/* Modal tambah/ubah lowongan */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editing ? `Ubah Lowongan: ${editing.code}` : 'Tambah Lowongan'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" form="form-vacancy" loading={saving}>Simpan</Button>
          </>
        }
      >
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="form-vacancy" className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <div className="sm:col-span-2">
            <Field label="Nama Jabatan" required>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required placeholder="Contoh: Perawat Pelaksana" />
            </Field>
          </div>
          <Field label="Kode Jabatan" hint="Kosongkan untuk dibuat otomatis.">
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="VAC-2025-01" />
          </Field>
          <Field label="Jenjang Pendidikan" hint="Contoh: D3, D4, S1, Profesi.">
            <Input value={form.educationLevel} onChange={(e) => setForm({ ...form, educationLevel: e.target.value })} placeholder="S1" />
          </Field>
          <Field label="Instansi" required>
            <Select value={form.institutionId} onChange={(e) => setForm({ ...form, institutionId: e.target.value })} required>
              <option value="">Pilih instansi</option>
              {institutions.map((i) => (
                <option key={i.id} value={i.id}>{i.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Periode Rekrutmen" required>
            <Select value={form.periodId} onChange={(e) => setForm({ ...form, periodId: e.target.value })} required>
              <option value="">Pilih periode</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Jenis Penugasan" required>
            <Select value={form.assignmentType} onChange={(e) => setForm({ ...form, assignmentType: e.target.value as AssignmentType })}>
              <option value="umum">Umum</option>
              <option value="pkd">Penugasan Khusus Daerah (PKD)</option>
            </Select>
          </Field>
          <Field label="Kuota" required>
            <Input type="number" min={1} value={form.quota} onChange={(e) => setForm({ ...form, quota: e.target.value })} required />
          </Field>
          <Field label="Status Lowongan" required>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as VacancyStatus })}>
              <option value="draft">Draf</option>
              <option value="open">Dibuka</option>
              <option value="closed">Ditutup</option>
            </Select>
          </Field>
          <Field label="Tanggal Buka" hint="Tanggal awal masa pendaftaran.">
            <Input type="date" value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} />
          </Field>
          <Field label="Tanggal Tutup" hint="Tanggal akhir masa pendaftaran.">
            <Input type="date" value={form.closeDate} onChange={(e) => setForm({ ...form, closeDate: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Deskripsi" hint="Tugas, tanggung jawab, dan kualifikasi singkat.">
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <span className="label">Persyaratan</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <CheckChip checked={form.requiresStr} onChange={(v) => setForm({ ...form, requiresStr: v })} label="Wajib STR" />
              <CheckChip checked={form.requiresPkd} onChange={(v) => setForm({ ...form, requiresPkd: v })} label="Wajib dokumen PKD" />
            </div>
          </div>
        </form>
      </Modal>

      {/* Konfirmasi hapus */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Hapus Lowongan"
        message={
          deleteTarget
            ? `Yakin menghapus lowongan "${deleteTarget.title}" (${deleteTarget.code})? Lowongan yang sudah memiliki pendaftar tidak dapat dihapus.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
