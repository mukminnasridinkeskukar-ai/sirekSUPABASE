/**
 * Tahapan Seleksi: alur seleksi dikonfigurasi per periode tanpa mengubah kode —
 * urutan, bobot nilai, status aktif/nonaktif, tambah, ubah, dan hapus tahapan.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, EmptyState, Field, Input, Loading, Modal, PageIntro, Select,
} from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import type { Column } from '../../components/DataTable';
import type { RecruitmentPeriod, SelectionStage } from '../../lib/types';

const EMPTY_FORM = { name: '', code: '', order: '1', weight: '0', enabled: true };

export default function StagesPage() {
  const { ds } = useAuth();
  const navigate = useNavigate();

  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [loadingPeriods, setLoadingPeriods] = useState(true);
  const [periodId, setPeriodId] = useState('');
  const [stages, setStages] = useState<SelectionStage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  /* Modal form (tambah/ubah) */
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SelectionStage | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  /* Hapus & toggle */
  const [deleteTarget, setDeleteTarget] = useState<SelectionStage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState('');
  const [moving, setMoving] = useState(false);

  /* Muat daftar periode, pilih periode aktif secara default */
  useEffect(() => {
    if (!ds) return;
    setLoadingPeriods(true);
    ds.listPeriods({ page: 1, pageSize: 50 })
      .then((res) => {
        setPeriods(res.rows);
        const active = res.rows.find((p) => p.status === 'active');
        setPeriodId(active?.id ?? res.rows[0]?.id ?? '');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Gagal memuat periode.'))
      .finally(() => setLoadingPeriods(false));
  }, [ds]);

  const loadStages = useCallback(async (pid: string) => {
    if (!ds) return;
    if (!pid) {
      setStages([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setStages(await ds.listStages(pid));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat tahapan.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void loadStages(periodId); }, [periodId, loadStages]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, order: String(stages.length + 1) });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (st: SelectionStage) => {
    setEditing(st);
    setForm({ name: st.name, code: st.code, order: String(st.order), weight: String(st.weight), enabled: st.enabled });
    setFormError('');
    setModalOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ds || !periodId) return;
    setFormError('');
    if (!form.code.trim()) {
      setFormError('Kode tahapan wajib diisi (huruf kecil).');
      return;
    }
    setSaving(true);
    try {
      const order = Number(form.order) > 0 ? Number(form.order) : stages.length + 1;
      const weight = Number.isFinite(Number(form.weight)) ? Number(form.weight) : 0;
      const saved = await ds.saveStage({
        ...(editing ? { id: editing.id } : {}),
        periodId,
        name: form.name.trim(),
        code: form.code.trim(),
        order,
        weight,
        enabled: form.enabled,
      });
      setModalOpen(false);
      setMsg({ tone: 'success', text: editing ? `Tahapan ${saved.name} diperbarui.` : `Tahapan ${saved.name} ditambahkan.` });
      await loadStages(periodId);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan tahapan.');
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (st: SelectionStage) => {
    if (!ds) return;
    setToggling(st.id);
    setMsg(null);
    try {
      await ds.saveStage({ ...st, enabled: !st.enabled });
      setMsg({ tone: 'success', text: `Tahapan ${st.name} ${st.enabled ? 'dinonaktifkan' : 'diaktifkan'}.` });
      await loadStages(periodId);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengubah status tahapan.' });
    } finally {
      setToggling('');
    }
  };

  const move = async (index: number, dir: -1 | 1) => {
    if (!ds) return;
    const target = index + dir;
    if (target < 0 || target >= stages.length) return;
    const a = stages[index];
    const b = stages[target];
    setMoving(true);
    setMsg(null);
    try {
      await ds.saveStage({ ...a, order: b.order });
      await ds.saveStage({ ...b, order: a.order });
      await loadStages(periodId);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengubah urutan tahapan.' });
    } finally {
      setMoving(false);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    try {
      await ds.deleteStage(deleteTarget.id);
      setMsg({ tone: 'success', text: `Tahapan ${deleteTarget.name} dihapus.` });
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus tahapan.' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      await loadStages(periodId);
    }
  };

  const columns: Column<SelectionStage>[] = [
    {
      key: 'order',
      header: 'No',
      className: 'w-14',
      render: (st) => <span className="font-semibold text-slate-800 dark:text-slate-100">{st.order}</span>,
    },
    {
      key: 'code',
      header: 'Kode',
      render: (st) => <span className="font-mono text-xs text-slate-600 dark:text-slate-300">{st.code}</span>,
    },
    {
      key: 'name',
      header: 'Nama Tahapan',
      render: (st) => <span className="font-medium text-slate-800 dark:text-slate-100">{st.name}</span>,
    },
    {
      key: 'weight',
      header: 'Bobot (%)',
      hideOnMobile: true,
      render: (st) => `${st.weight}%`,
    },
    {
      key: 'enabled',
      header: 'Status',
      render: (st) => (
        <div className="flex flex-wrap items-center gap-2">
          {st.enabled ? <Badge tone="green">Aktif</Badge> : <Badge tone="gray">Nonaktif</Badge>}
          <Button
            size="sm"
            variant="secondary"
            loading={toggling === st.id}
            onClick={() => void toggleEnabled(st)}
          >
            {st.enabled ? 'Nonaktifkan' : 'Aktifkan'}
          </Button>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (st) => {
        const idx = stages.findIndex((x) => x.id === st.id);
        return (
          <div className="flex flex-wrap items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              disabled={idx <= 0 || moving}
              onClick={() => void move(idx, -1)}
              aria-label={`Naikkan tahapan ${st.name}`}
              icon={<ArrowUp size={14} />}
            />
            <Button
              size="sm"
              variant="ghost"
              disabled={idx >= stages.length - 1 || moving}
              onClick={() => void move(idx, 1)}
              aria-label={`Turunkan tahapan ${st.name}`}
              icon={<ArrowDown size={14} />}
            />
            <Button size="sm" variant="secondary" onClick={() => openEdit(st)}>
              Ubah
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-red-300! text-red-600! hover:bg-red-50! dark:border-red-800! dark:text-red-400! dark:hover:bg-red-950!"
              onClick={() => setDeleteTarget(st)}
            >
              Hapus
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Tahapan Seleksi"
        desc="Alur seleksi setiap periode dapat dikonfigurasi tanpa mengubah kode aplikasi."
        action={
          <Button icon={<Plus size={15} />} disabled={!periodId} onClick={openCreate}>
            Tahapan
          </Button>
        }
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <CardHeader
          title="Konfigurasi Tahapan"
          desc="Pilih periode, lalu atur urutan, bobot, dan status tahapan."
          action={
            periodId ? (
              <Select
                value={periodId}
                onChange={(e) => setPeriodId(e.target.value)}
                aria-label="Pilih periode rekrutmen"
                className="w-full sm:w-64"
              >
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            ) : null
          }
        />
        <CardBody>
          {loadingPeriods ? (
            <Loading label="Memuat periode..." />
          ) : periods.length === 0 ? (
            <EmptyState
              title="Belum ada periode rekrutmen"
              message="Buat terlebih dahulu satu periode rekrutmen untuk dapat mengatur tahapan."
              action={
                <Button variant="secondary" size="sm" onClick={() => navigate('/admin/periods')}>
                  Kelola Periode
                </Button>
              }
            />
          ) : (
            <>
              <div className="mb-3">
                <Alert tone="info">Perubahan tahapan berlaku untuk alur seleksi periode terpilih.</Alert>
              </div>
              <DataTable
                columns={columns}
                rows={stages}
                loading={loading}
                error={error}
                empty={periodId ? 'Belum ada tahapan pada periode ini. Tambahkan tahapan pertama.' : 'Pilih periode terlebih dahulu.'}
              />
            </>
          )}
        </CardBody>
      </Card>

      {/* Modal tambah/ubah tahapan */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Ubah Tahapan: ${editing.name}` : 'Tambah Tahapan'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" form="form-stage" loading={saving}>Simpan</Button>
          </>
        }
      >
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="form-stage" className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <div className="sm:col-span-2">
            <Field label="Nama Tahapan" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="Contoh: Tes Kesehatan" />
            </Field>
          </div>
          <Field label="Kode Tahapan" required hint="Huruf kecil tanpa spasi. Contoh: health.">
            <Input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
              required
              placeholder="health"
            />
          </Field>
          <Field label="Nomor Urut" required>
            <Input
              type="number"
              min={1}
              value={form.order}
              onChange={(e) => setForm({ ...form, order: e.target.value })}
              required
            />
          </Field>
          <Field label="Bobot Nilai (%)" required hint="Porsi nilai tahap terhadap skor akhir.">
            <Input
              type="number"
              min={0}
              max={100}
              value={form.weight}
              onChange={(e) => setForm({ ...form, weight: e.target.value })}
              required
            />
          </Field>
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="h-4 w-4 accent-brand-600"
              />
              Tahapan aktif
            </label>
          </div>
        </form>
      </Modal>

      {/* Konfirmasi hapus */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Hapus Tahapan"
        message={
          deleteTarget
            ? `Yakin menghapus tahapan "${deleteTarget.name}" dari periode terpilih?`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
