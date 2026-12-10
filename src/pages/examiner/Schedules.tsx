/**
 * Jadwal & Peserta CBT: daftar jadwal dengan filter status dan pencarian,
 * tambah/ubah/hapus jadwal (periode, bank soal, lowongan, waktu, kuota).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, SquarePen, Trash2, Users } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageIntro, SearchInput, Select,
} from '../../components/ui';
import { LinkButton, ScheduleStatusBadge, errMessage, formatDateTime, localInputToIso, toLocalInput } from './helpers';
import type { ExamSchedule, QuestionBank, RecruitmentPeriod, Vacancy } from '../../lib/types';

const PAGE_SIZE = 10;
const STATUS_OPTIONS: { value: ExamSchedule['status']; label: string }[] = [
  { value: 'draft', label: 'Draf' },
  { value: 'scheduled', label: 'Terjadwal' },
  { value: 'ongoing', label: 'Berlangsung' },
  { value: 'completed', label: 'Selesai' },
];

interface ScheduleForm {
  name: string;
  periodId: string;
  bankId: string;
  vacancyId: string;
  startAt: string;
  endAt: string;
  durationMinutes: string;
  location: string;
  quota: string;
  status: ExamSchedule['status'];
}

const EMPTY_FORM: ScheduleForm = {
  name: '',
  periodId: '',
  bankId: '',
  vacancyId: '',
  startAt: '',
  endAt: '',
  durationMinutes: '120',
  location: '',
  quota: '',
  status: 'scheduled',
};

export default function Schedules() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<ExamSchedule[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  /* Form tambah/ubah */
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExamSchedule | null>(null);
  const [form, setForm] = useState<ScheduleForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [refLoading, setRefLoading] = useState(false);
  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);

  /* Hapus */
  const [deleteTarget, setDeleteTarget] = useState<ExamSchedule | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (p: number, q: string, status: string) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listExamSchedules({
        page: p,
        pageSize: PAGE_SIZE,
        search: q || undefined,
        filters: { status: status === 'all' ? undefined : status },
      });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(errMessage(err, 'Gagal memuat jadwal CBT.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load(1, search, statusFilter);
  }, [load, search, statusFilter]);

  /* Muat data referensi (periode, bank, lowongan) setiap kali modal dibuka */
  const loadReferences = useCallback(async () => {
    if (!ds) return;
    setRefLoading(true);
    try {
      const [per, bk, vac] = await Promise.all([
        ds.listPeriods({ page: 1, pageSize: 100 }),
        ds.listBanks({ page: 1, pageSize: 100 }),
        ds.listVacancies({ page: 1, pageSize: 100 }),
      ]);
      setPeriods(per.rows);
      setBanks(bk.rows);
      setVacancies(vac.rows);
    } catch (err) {
      setFormError(errMessage(err, 'Gagal memuat data referensi (periode/bank/lowongan).'));
    } finally {
      setRefLoading(false);
    }
  }, [ds]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
    loadReferences();
  };

  const openEdit = (s: ExamSchedule) => {
    setEditing(s);
    setForm({
      name: s.name,
      periodId: s.periodId,
      bankId: s.bankId,
      vacancyId: s.vacancyId,
      startAt: toLocalInput(s.startAt),
      endAt: toLocalInput(s.endAt),
      durationMinutes: String(s.durationMinutes),
      location: s.location,
      quota: String(s.quota),
      status: s.status,
    });
    setFormError('');
    setFormOpen(true);
    loadReferences();
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) return setFormError('Nama jadwal wajib diisi.');
    if (!form.periodId) return setFormError('Periode wajib dipilih.');
    if (!form.bankId) return setFormError('Bank soal wajib dipilih.');
    if (!form.vacancyId) return setFormError('Lowongan wajib dipilih.');
    const startIso = localInputToIso(form.startAt);
    const endIso = localInputToIso(form.endAt);
    if (!startIso || !endIso) return setFormError('Waktu mulai dan selesai wajib diisi.');
    if (endIso <= startIso) return setFormError('Waktu selesai harus setelah waktu mulai.');
    const duration = Number(form.durationMinutes);
    if (!Number.isFinite(duration) || duration <= 0) return setFormError('Durasi (menit) harus angka lebih dari 0.');
    const quota = Number(form.quota);
    if (!Number.isFinite(quota) || quota <= 0) return setFormError('Kuota harus angka lebih dari 0.');
    if (!ds) return;
    setSaving(true);
    try {
      await ds.saveExamSchedule({
        id: editing?.id,
        name: form.name.trim(),
        periodId: form.periodId,
        bankId: form.bankId,
        vacancyId: form.vacancyId,
        startAt: startIso,
        endAt: endIso,
        durationMinutes: duration,
        location: form.location.trim(),
        quota,
        status: form.status,
      });
      setFormOpen(false);
      await load(page, search, statusFilter);
    } catch (err) {
      setFormError(errMessage(err, 'Gagal menyimpan jadwal CBT.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await ds.deleteExamSchedule(deleteTarget.id);
      setDeleteTarget(null);
      await load(page, search, statusFilter);
    } catch (err) {
      setDeleteError(errMessage(err, 'Gagal menghapus jadwal CBT.'));
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<ExamSchedule>[] = [
    {
      key: 'name',
      header: 'Nama Jadwal',
      render: (s) => <p className="font-medium text-slate-800 dark:text-slate-100">{s.name}</p>,
    },
    { key: 'vacancy', header: 'Lowongan', render: (s) => s.vacancyTitle, hideOnMobile: true },
    { key: 'bank', header: 'Bank Soal', render: (s) => s.bankName, hideOnMobile: true },
    { key: 'start', header: 'Mulai', render: (s) => formatDateTime(s.startAt) },
    { key: 'end', header: 'Selesai', render: (s) => formatDateTime(s.endAt), hideOnMobile: true },
    { key: 'duration', header: 'Durasi', render: (s) => `${s.durationMinutes} mnt`, hideOnMobile: true },
    { key: 'location', header: 'Lokasi', render: (s) => s.location || '-', hideOnMobile: true },
    { key: 'quota', header: 'Kuota', render: (s) => s.quota, hideOnMobile: true },
    { key: 'participants', header: 'Peserta', render: (s) => `${s.participantCount}/${s.quota}`, hideOnMobile: true },
    { key: 'status', header: 'Status', render: (s) => <ScheduleStatusBadge status={s.status} /> },
    {
      key: 'actions',
      header: 'Aksi',
      render: (s) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <LinkButton to={`schedules/${s.id}`} icon={<Users size={13} />}>Peserta</LinkButton>
          <Button size="sm" variant="secondary" icon={<SquarePen size={13} />} onClick={() => openEdit(s)}>
            Ubah
          </Button>
          <Button size="sm" variant="ghost" className="text-red-600 dark:text-red-400" icon={<Trash2 size={13} />} onClick={() => { setDeleteTarget(s); setDeleteError(''); }}>
            Hapus
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Jadwal & Peserta CBT"
        desc="Atur jadwal ujian berbasis komputer beserta pesertanya."
        action={
          <Button onClick={openCreate} icon={<CalendarPlus size={15} />}>Jadwal Baru</Button>
        }
      />

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3 dark:border-line-dark">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari nama jadwal / lowongan..." className="w-full max-w-sm" />
          <div className="w-44">
            <label className="label" htmlFor="filter-status">Status</label>
            <Select id="filter-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Semua Status</option>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="px-1 pb-1">
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error || undefined}
            empty={<EmptyState title="Belum ada jadwal CBT" message="Klik Jadwal Baru untuk membuat jadwal pengujian." />}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(p) => load(p, search, statusFilter)}
          />
        </div>
      </Card>

      {/* Modal tambah/ubah jadwal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="lg"
        title={editing ? 'Ubah Jadwal CBT' : 'Tambah Jadwal CBT'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button type="submit" form="schedule-form" loading={saving} disabled={refLoading}>Simpan</Button>
          </>
        }
      >
        {refLoading ? <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Memuat data referensi...</p> : null}
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="schedule-form" className="space-y-4" onSubmit={submitForm}>
          <Field label="Nama Jadwal" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contoh: CBT Perawat - RSUD Harapan Sehat" required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Periode" required>
              <Select value={form.periodId} onChange={(e) => setForm({ ...form, periodId: e.target.value })} required>
                <option value="" disabled>Pilih periode...</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Bank Soal" required>
              <Select value={form.bankId} onChange={(e) => setForm({ ...form, bankId: e.target.value })} required>
                <option value="" disabled>Pilih bank soal...</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Lowongan" required>
              <Select value={form.vacancyId} onChange={(e) => setForm({ ...form, vacancyId: e.target.value })} required>
                <option value="" disabled>Pilih lowongan...</option>
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>{v.title}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Waktu Mulai" required>
              <Input type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} required />
            </Field>
            <Field label="Waktu Selesai" required>
              <Input type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Durasi (menit)" required>
              <Input type="number" min={1} value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} required />
            </Field>
            <Field label="Kuota Peserta" required>
              <Input type="number" min={1} value={form.quota} onChange={(e) => setForm({ ...form, quota: e.target.value })} required />
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ExamSchedule['status'] })}>
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Lokasi" hint="Nama ruangan / laboratorium komputer pelaksanaan ujian.">
            <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Contoh: Lab Komputer SMK Negeri 1" />
          </Field>
        </form>
      </Modal>

      {/* Konfirmasi hapus jadwal (guard peserta dari adapter ditampilkan di dialog) */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Hapus Jadwal CBT"
        loading={deleting}
        message={
          <span className="block space-y-2">
            <span className="block">
              Yakin ingin menghapus jadwal <b>{deleteTarget?.name}</b>?
            </span>
            {deleteError ? <Alert tone="error" onClose={() => setDeleteError('')}>{deleteError}</Alert> : null}
          </span>
        }
      />
    </div>
  );
}
