/**
 * Periode Rekrutmen: kelola siklus rekrutmen (mulai, selesai, batas sanggah)
 * dan statusnya. Hanya satu periode dapat aktif dalam satu waktu.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Input, Modal, PageIntro, Select,
} from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import type { Column } from '../../components/DataTable';
import type { PeriodStatus, RecruitmentPeriod } from '../../lib/types';

const PERIOD_STATUS: Record<PeriodStatus, { label: string; tone: 'gray' | 'green' | 'amber' }> = {
  draft: { label: 'Draf', tone: 'gray' },
  active: { label: 'Aktif', tone: 'green' },
  closed: { label: 'Ditutup', tone: 'amber' },
  archived: { label: 'Arsip', tone: 'gray' },
};

function PeriodStatusBadge({ status }: { status: PeriodStatus }) {
  const s = PERIOD_STATUS[status];
  return <Badge tone={s?.tone ?? 'gray'}>{s?.label ?? status}</Badge>;
}

function fmtDate(v?: string): string {
  if (!v) return '-';
  const d = v.length === 10 ? new Date(`${v}T00:00:00`) : new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString('id-ID', { dateStyle: 'medium' });
}

const EMPTY_FORM = {
  name: '',
  startDate: '',
  endDate: '',
  objectionDeadline: '',
  status: 'draft' as PeriodStatus,
};

export default function PeriodsPage() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<RecruitmentPeriod[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  /* Modal form (tambah/ubah) */
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecruitmentPeriod | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  /* Hapus & aktifkan */
  const [deleteTarget, setDeleteTarget] = useState<RecruitmentPeriod | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [activateTarget, setActivateTarget] = useState<RecruitmentPeriod | null>(null);
  const [activating, setActivating] = useState(false);

  const pageSize = 10;

  const load = useCallback(async (p: number) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listPeriods({ page: p, pageSize });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat daftar periode.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void load(1); }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: RecruitmentPeriod) => {
    setEditing(p);
    setForm({
      name: p.name,
      startDate: p.startDate,
      endDate: p.endDate,
      objectionDeadline: p.objectionDeadline,
      status: p.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ds) return;
    setFormError('');
    setSaving(true);
    try {
      const saved = await ds.savePeriod({
        ...(editing ? { id: editing.id } : {}),
        name: form.name.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        objectionDeadline: form.objectionDeadline,
        status: form.status,
      });
      setModalOpen(false);
      setMsg({ tone: 'success', text: editing ? `Periode ${saved.name} berhasil diperbarui.` : `Periode ${saved.name} berhasil ditambahkan.` });
      await load(editing ? page : 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan periode.');
    } finally {
      setSaving(false);
    }
  };

  const confirmActivate = async () => {
    if (!ds || !activateTarget) return;
    setActivating(true);
    try {
      await ds.activatePeriod(activateTarget.id);
      setMsg({ tone: 'success', text: `Periode ${activateTarget.name} kini aktif. Periode lain yang aktif otomatis ditutup.` });
      await load(page);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengaktifkan periode.' });
    } finally {
      setActivating(false);
      setActivateTarget(null);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    try {
      await ds.deletePeriod(deleteTarget.id);
      setMsg({ tone: 'success', text: `Periode ${deleteTarget.name} dihapus.` });
    } catch (err) {
      // Contoh galat dari adapter: periode masih dipakai lowongan.
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus periode.' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      await load(page);
    }
  };

  const columns: Column<RecruitmentPeriod>[] = [
    {
      key: 'name',
      header: 'Nama Periode',
      render: (p) => <span className="font-medium text-slate-800 dark:text-slate-100">{p.name}</span>,
    },
    {
      key: 'startDate',
      header: 'Mulai',
      hideOnMobile: true,
      render: (p) => <span className="text-xs">{fmtDate(p.startDate)}</span>,
    },
    {
      key: 'endDate',
      header: 'Selesai',
      hideOnMobile: true,
      render: (p) => <span className="text-xs">{fmtDate(p.endDate)}</span>,
    },
    {
      key: 'objectionDeadline',
      header: 'Batas Sanggah',
      render: (p) => <span className="text-xs">{fmtDate(p.objectionDeadline)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <PeriodStatusBadge status={p.status} />,
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (p) => (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => openEdit(p)}>
            Ubah
          </Button>
          {p.status !== 'active' ? (
            <Button size="sm" variant="secondary" onClick={() => setActivateTarget(p)}>
              Aktifkan
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            className="border-red-300! text-red-600! hover:bg-red-50! dark:border-red-800! dark:text-red-400! dark:hover:bg-red-950!"
            onClick={() => setDeleteTarget(p)}
          >
            Hapus
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Periode Rekrutmen"
        desc="Kelola siklus rekrutmen beserta tanggal penting dan statusnya."
        action={<Button icon={<Plus size={15} />} onClick={openCreate}>Periode</Button>}
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <CardHeader
          title="Daftar Periode"
          desc="Mengaktifkan satu periode akan otomatis menutup periode aktif lainnya."
        />
        <CardBody>
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error}
            empty="Belum ada periode rekrutmen. Tambahkan periode pertama."
            page={page}
            pageSize={pageSize}
            total={total}
            onPage={(p) => void load(p)}
          />
        </CardBody>
      </Card>

      {/* Modal tambah/ubah periode */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Ubah Periode: ${editing.name}` : 'Tambah Periode'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" form="form-period" loading={saving}>Simpan</Button>
          </>
        }
      >
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="form-period" className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <div className="sm:col-span-2">
            <Field label="Nama Periode" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="Rekrutmen ASN Kesehatan 2025 Gelombang 1" />
            </Field>
          </div>
          <Field label="Tanggal Mulai" required>
            <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
          </Field>
          <Field label="Tanggal Selesai" required>
            <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required />
          </Field>
          <Field label="Batas Akhir Sanggah">
            <Input type="date" value={form.objectionDeadline} onChange={(e) => setForm({ ...form, objectionDeadline: e.target.value })} />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as PeriodStatus })}>
              <option value="draft">Draf</option>
              <option value="active">Aktif</option>
              <option value="closed">Ditutup</option>
              <option value="archived">Arsip</option>
            </Select>
          </Field>
        </form>
      </Modal>

      {/* Konfirmasi aktifkan */}
      <ConfirmDialog
        open={!!activateTarget}
        onClose={() => setActivateTarget(null)}
        onConfirm={() => void confirmActivate()}
        title="Aktifkan Periode"
        confirmLabel="Aktifkan"
        danger={false}
        loading={activating}
        message={
          activateTarget
            ? `Aktifkan periode "${activateTarget.name}"? Periode lain yang sedang aktif akan otomatis ditutup.`
            : ''
        }
      />

      {/* Konfirmasi hapus */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Hapus Periode"
        message={
          deleteTarget
            ? `Yakin menghapus periode "${deleteTarget.name}"? Seluruh tahapan pada periode ini juga akan terhapus.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
