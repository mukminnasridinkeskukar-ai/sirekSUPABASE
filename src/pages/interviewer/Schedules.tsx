/**
 * Halaman Jadwal Wawancara (Tim Pewawancara): daftar jadwal dengan filter
 * status dan pencarian. Admin dapat menambah, mengubah, dan menghapus jadwal.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Pencil, Trash2, UserPlus } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Button, Card, ConfirmDialog, Field, Input, Modal,
  PageIntro, SearchInput, Select,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { ScheduleStatusBadge, fmtDateTime, toIso, toLocalInput } from './shared';
import type { InterviewSchedule, RecruitmentPeriod } from '../../lib/types';

type ScheduleStatus = InterviewSchedule['status'];

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'all', label: 'Semua Status' },
  { value: 'draft', label: 'Draf' },
  { value: 'scheduled', label: 'Terjadwal' },
  { value: 'ongoing', label: 'Berlangsung' },
  { value: 'completed', label: 'Selesai' },
];

const LINK_BTN =
  'inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

interface ScheduleForm {
  id?: string;
  name: string;
  periodId: string;
  startAt: string;
  endAt: string;
  location: string;
  panelMembers: string[];
  status: ScheduleStatus;
}

const EMPTY_FORM: ScheduleForm = {
  name: '', periodId: '', startAt: '', endAt: '', location: '', panelMembers: [''], status: 'scheduled',
};

/* ---------- Modal tambah/ubah jadwal (khusus admin) ---------- */
function ScheduleModal({ open, onClose, schedule, periods, onSaved }: {
  open: boolean;
  onClose: () => void;
  schedule: InterviewSchedule | null;
  periods: RecruitmentPeriod[];
  onSaved: (message: string) => void;
}) {
  const { ds } = useAuth();
  const [form, setForm] = useState<ScheduleForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (schedule) {
      setForm({
        id: schedule.id,
        name: schedule.name,
        periodId: schedule.periodId,
        startAt: toLocalInput(schedule.startAt),
        endAt: toLocalInput(schedule.endAt),
        location: schedule.location,
        panelMembers: schedule.panelMembers.length > 0 ? [...schedule.panelMembers] : [''],
        status: schedule.status,
      });
    } else {
      const active = periods.find((p) => p.status === 'active') ?? periods[0];
      setForm({ ...EMPTY_FORM, periodId: active?.id ?? '' });
    }
  }, [open, schedule, periods]);

  const valid =
    form.name.trim() !== '' &&
    form.periodId !== '' &&
    form.startAt !== '' &&
    form.endAt !== '' &&
    new Date(form.endAt).getTime() > new Date(form.startAt).getTime();

  const save = async () => {
    if (!ds || !valid) return;
    setSaving(true);
    setError(null);
    try {
      await ds.saveInterviewSchedule({
        id: form.id,
        name: form.name.trim(),
        periodId: form.periodId,
        startAt: toIso(form.startAt),
        endAt: toIso(form.endAt),
        location: form.location.trim(),
        panelMembers: form.panelMembers.map((m) => m.trim()).filter(Boolean),
        status: form.status,
      });
      onSaved(form.id ? 'Jadwal wawancara berhasil diperbarui.' : 'Jadwal wawancara berhasil ditambahkan.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal wawancara.');
    } finally {
      setSaving(false);
    }
  };

  const setPanel = (i: number, v: string) =>
    setForm((f) => ({ ...f, panelMembers: f.panelMembers.map((m, idx) => (idx === i ? v : m)) }));
  const addPanel = () => setForm((f) => ({ ...f, panelMembers: [...f.panelMembers, ''] }));
  const removePanel = (i: number) =>
    setForm((f) => ({ ...f, panelMembers: f.panelMembers.length > 1 ? f.panelMembers.filter((_, idx) => idx !== i) : f.panelMembers }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={schedule ? 'Ubah Jadwal Wawancara' : 'Tambah Jadwal Wawancara'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={() => void save()} loading={saving} disabled={!valid}>Simpan</Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error" onClose={() => setError(null)}>{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Jadwal" required>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Contoh: Wawancara Gelombang I"
            />
          </Field>
          <Field label="Periode" required>
            <Select value={form.periodId} onChange={(e) => setForm((f) => ({ ...f, periodId: e.target.value }))}>
              <option value="">Pilih periode</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Waktu Mulai" required>
            <Input
              type="datetime-local"
              value={form.startAt}
              onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))}
            />
          </Field>
          <Field label="Waktu Selesai" required hint="Harus setelah waktu mulai.">
            <Input
              type="datetime-local"
              value={form.endAt}
              onChange={(e) => setForm((f) => ({ ...f, endAt: e.target.value }))}
            />
          </Field>
          <Field label="Lokasi" required>
            <Input
              value={form.location}
              onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              placeholder="Contoh: Ruang Rapat Dinas Kesehatan"
            />
          </Field>
          <Field label="Status">
            <Select
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ScheduleStatus }))}
            >
              <option value="draft">Draf</option>
              <option value="scheduled">Terjadwal</option>
              <option value="ongoing">Berlangsung</option>
              <option value="completed">Selesai</option>
            </Select>
          </Field>
        </div>
        <Field label="Anggota Panel" hint="Masukkan nama lengkap pewawancara anggota panel.">
          <div className="space-y-2">
            {form.panelMembers.map((m, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  value={m}
                  onChange={(e) => setPanel(i, e.target.value)}
                  placeholder={`Nama anggota panel ${i + 1}`}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  type="button"
                  onClick={() => removePanel(i)}
                  disabled={form.panelMembers.length <= 1}
                  aria-label={`Hapus anggota panel ${i + 1}`}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
            <Button size="sm" variant="secondary" type="button" icon={<UserPlus size={13} />} onClick={addPanel}>
              Tambah Anggota
            </Button>
          </div>
        </Field>
      </div>
    </Modal>
  );
}

/* ---------- Halaman utama ---------- */
export default function Schedules() {
  const { ds, user } = useAuth();
  const isAdmin = user?.roles.includes('admin') ?? false;
  const [rows, setRows] = useState<InterviewSchedule[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InterviewSchedule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InterviewSchedule | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (p: number, status: string, q: string) => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ds.listInterviewSchedules({
        page: p,
        pageSize,
        search: q || undefined,
        filters: { status },
      });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat jadwal wawancara.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void load(1, statusFilter, search); }, [load, statusFilter, search]);

  useEffect(() => {
    if (!ds || !isAdmin) return;
    ds.listPeriods({ page: 1, pageSize: 100 })
      .then((res) => setPeriods(res.rows))
      .catch(() => setPeriods([]));
  }, [ds, isAdmin]);

  const remove = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    try {
      await ds.deleteInterviewSchedule(deleteTarget.id);
      setMsg({ tone: 'success', text: `Jadwal "${deleteTarget.name}" berhasil dihapus.` });
      await load(1, statusFilter, search);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus jadwal.' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const columns: Column<InterviewSchedule>[] = [
    {
      key: 'name',
      header: 'Nama Jadwal',
      render: (s) => <span className="font-medium text-slate-800 dark:text-slate-100">{s.name}</span>,
    },
    { key: 'period', header: 'Periode', render: (s) => s.periodName, hideOnMobile: true },
    { key: 'start', header: 'Mulai', render: (s) => fmtDateTime(s.startAt) },
    { key: 'end', header: 'Selesai', render: (s) => fmtDateTime(s.endAt), hideOnMobile: true },
    { key: 'location', header: 'Lokasi', render: (s) => s.location, hideOnMobile: true },
    {
      key: 'panel',
      header: 'Panel',
      render: (s) => s.panelMembers.join(', ') || '-',
      hideOnMobile: true,
    },
    { key: 'participants', header: 'Peserta', render: (s) => s.participantCount, className: 'tabular-nums' },
    { key: 'status', header: 'Status', render: (s) => <ScheduleStatusBadge status={s.status} /> },
    {
      key: 'actions',
      header: 'Aksi',
      render: (s) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link className={LINK_BTN} to={`/interview/schedules/${s.id}`}>
            <Eye size={13} /> Detail
          </Link>
          {isAdmin ? (
            <Button
              size="sm"
              variant="secondary"
              icon={<Pencil size={13} />}
              onClick={() => { setEditing(s); setModalOpen(true); }}
            >
              Ubah
            </Button>
          ) : null}
          {isAdmin ? (
            <Button size="sm" variant="danger" icon={<Trash2 size={13} />} onClick={() => setDeleteTarget(s)}>
              Hapus
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Jadwal Wawancara"
        desc="Daftar jadwal wawancara beserta panel dan pesertanya."
        action={isAdmin ? (
          <Button onClick={() => { setEditing(null); setModalOpen(true); }}>+ Jadwal</Button>
        ) : undefined}
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 dark:border-line-dark sm:flex-row sm:items-center">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-48"
            aria-label="Filter status jadwal"
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari nama atau lokasi jadwal..."
            className="sm:w-72"
          />
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error ?? undefined}
          empty="Belum ada jadwal wawancara."
          page={page}
          pageSize={pageSize}
          total={total}
          onPage={(p) => void load(p, statusFilter, search)}
        />
      </Card>

      <ScheduleModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        schedule={editing}
        periods={periods}
        onSaved={(text) => { setMsg({ tone: 'success', text }); void load(1, statusFilter, search); }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
        loading={deleting}
        title="Hapus Jadwal Wawancara"
        message={deleteTarget
          ? `Yakin menghapus jadwal "${deleteTarget.name}"? Jadwal yang sudah memiliki peserta tidak dapat dihapus.`
          : ''}
      />
    </div>
  );
}
