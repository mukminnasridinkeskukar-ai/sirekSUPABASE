/**
 * Tes Kesehatan: daftar hasil pemeriksaan dengan filter dan pencarian,
 * input hasil baru untuk kandidat lulus CBT, dan ubah hasil yang ada.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, SquarePen, Stethoscope } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Button, Card, EmptyState, Field, Input, Modal, PageIntro, SearchInput, Select, Textarea,
} from '../../components/ui';
import { ConclusionBadge, errMessage, formatDateTime, localInputToIso, toLocalInput } from './helpers';
import type { Application, HealthTestResult } from '../../lib/types';

const PAGE_SIZE = 10;
const CONCLUSION_OPTIONS: { value: HealthTestResult['conclusion']; label: string }[] = [
  { value: 'fit', label: 'Sehat' },
  { value: 'fit_with_notes', label: 'Sehat Bercatatan' },
  { value: 'unfit', label: 'Tidak Sehat' },
];

interface HealthForm {
  applicationId: string;
  scheduledAt: string;
  heightCm: string;
  weightKg: string;
  bloodPressure: string;
  vision: string;
  conclusion: HealthTestResult['conclusion'];
  notes: string;
}

const EMPTY_FORM: HealthForm = {
  applicationId: '',
  scheduledAt: '',
  heightCm: '',
  weightKg: '',
  bloodPressure: '',
  vision: 'Normal',
  conclusion: 'fit',
  notes: '',
};

export default function Health() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<HealthTestResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [passedFilter, setPassedFilter] = useState('all');

  /* Form input/ubah hasil */
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HealthTestResult | null>(null);
  const [form, setForm] = useState<HealthForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [candidates, setCandidates] = useState<Application[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState('');

  const load = useCallback(async (p: number, q: string, passed: string) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listHealthTests({
        page: p,
        pageSize: PAGE_SIZE,
        search: q || undefined,
        filters: { passed: passed === 'all' ? undefined : passed },
      });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(errMessage(err, 'Gagal memuat hasil tes kesehatan.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load(1, search, passedFilter);
  }, [load, search, passedFilter]);

  /* Muat kandidat lulus CBT yang belum memiliki hasil tes */
  const loadCandidates = useCallback(async () => {
    if (!ds) return;
    setCandidatesLoading(true);
    setCandidatesError('');
    try {
      const [apps, tests] = await Promise.all([
        ds.listApplications({ page: 1, pageSize: 100, filters: { stage: 'cbt', stageStatus: 'passed' } }),
        ds.listHealthTests({ page: 1, pageSize: 500 }),
      ]);
      const existing = new Set(tests.rows.map((t) => t.applicationId));
      setCandidates(apps.rows.filter((a) => !existing.has(a.id)));
    } catch (err) {
      setCandidatesError(errMessage(err, 'Gagal memuat daftar kandidat.'));
    } finally {
      setCandidatesLoading(false);
    }
  }, [ds]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setFormError('');
    setCandidates([]);
    setFormOpen(true);
    loadCandidates();
  };

  const openEdit = (h: HealthTestResult) => {
    setEditing(h);
    setForm({
      applicationId: h.applicationId,
      scheduledAt: toLocalInput(h.scheduledAt),
      heightCm: String(h.heightCm),
      weightKg: String(h.weightKg),
      bloodPressure: h.bloodPressure,
      vision: h.vision,
      conclusion: h.conclusion,
      notes: h.notes,
    });
    setFormError('');
    setFormOpen(true);
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!editing && !form.applicationId) {
      setFormError('Pelamar wajib dipilih.');
      return;
    }
    const scheduledIso = localInputToIso(form.scheduledAt);
    if (!scheduledIso) {
      setFormError('Tanggal tes wajib diisi.');
      return;
    }
    const height = Number(form.heightCm);
    if (!Number.isFinite(height) || height <= 0) {
      setFormError('Tinggi badan (cm) harus angka lebih dari 0.');
      return;
    }
    const weight = Number(form.weightKg);
    if (!Number.isFinite(weight) || weight <= 0) {
      setFormError('Berat badan (kg) harus angka lebih dari 0.');
      return;
    }
    if (!ds) return;
    setSaving(true);
    try {
      await ds.saveHealthTest({
        id: editing?.id,
        applicationId: form.applicationId,
        scheduledAt: scheduledIso,
        heightCm: height,
        weightKg: weight,
        bloodPressure: form.bloodPressure.trim(),
        vision: form.vision.trim(),
        conclusion: form.conclusion,
        notes: form.notes.trim(),
      });
      setFormOpen(false);
      await load(page, search, passedFilter);
    } catch (err) {
      setFormError(errMessage(err, 'Gagal menyimpan hasil tes kesehatan.'));
    } finally {
      setSaving(false);
    }
  };

  const columns: Column<HealthTestResult>[] = [
    {
      key: 'applicant',
      header: 'Pelamar',
      render: (h) => <p className="font-medium text-slate-800 dark:text-slate-100">{h.applicantName}</p>,
    },
    { key: 'scheduledAt', header: 'Jadwal Tes', render: (h) => formatDateTime(h.scheduledAt), hideOnMobile: true },
    { key: 'height', header: 'Tinggi (cm)', render: (h) => h.heightCm },
    { key: 'weight', header: 'Berat (kg)', render: (h) => h.weightKg },
    { key: 'bp', header: 'Tekanan Darah', render: (h) => h.bloodPressure || '-', hideOnMobile: true },
    { key: 'vision', header: 'Penglihatan', render: (h) => h.vision || '-', hideOnMobile: true },
    { key: 'conclusion', header: 'Kesimpulan', render: (h) => <ConclusionBadge conclusion={h.conclusion} /> },
    {
      key: 'notes',
      header: 'Catatan',
      render: (h) => (
        <p className="line-clamp-2 max-w-xs text-xs text-slate-500 dark:text-slate-400">{h.notes || '-'}</p>
      ),
      hideOnMobile: true,
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (h) => (
        <Button size="sm" variant="secondary" icon={<SquarePen size={13} />} onClick={() => openEdit(h)}>
          Ubah
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Tes Kesehatan"
        desc="Input dan kelola hasil pemeriksaan kesehatan pelamar."
        action={
          <Button onClick={openCreate} icon={<Plus size={15} />}>Input Hasil</Button>
        }
      />

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3 dark:border-line-dark">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari nama pelamar..." className="w-full max-w-sm" />
          <div className="w-44">
            <label className="label" htmlFor="filter-health">Hasil</label>
            <Select id="filter-health" value={passedFilter} onChange={(e) => setPassedFilter(e.target.value)}>
              <option value="all">Semua Hasil</option>
              <option value="true">Lulus</option>
              <option value="false">Tidak Lulus</option>
            </Select>
          </div>
        </div>
        <div className="px-1 pb-1">
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error || undefined}
            empty={<EmptyState title="Belum ada hasil tes kesehatan" message="Klik Input Hasil untuk mencatat hasil pemeriksaan pertama." />}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(p) => load(p, search, passedFilter)}
          />
        </div>
      </Card>

      {/* Modal input/ubah hasil tes */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="lg"
        title={editing ? 'Ubah Hasil Tes Kesehatan' : 'Input Hasil Tes Kesehatan'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button type="submit" form="health-form" loading={saving}>Simpan</Button>
          </>
        }
      >
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="health-form" className="space-y-4" onSubmit={submitForm}>
          <Field label="Pelamar" required hint={editing ? 'Pelamar tidak dapat diubah pada hasil yang sudah tersimpan.' : 'Kandidat: pelamar pada tahap CBT berstatus Lulus dan belum memiliki hasil tes.'}>
            {editing ? (
              <Input value={editing.applicantName} disabled readOnly aria-label="Nama pelamar" />
            ) : (
              <Select value={form.applicationId} onChange={(e) => setForm({ ...form, applicationId: e.target.value })} required>
                <option value="" disabled>
                  {candidatesLoading ? 'Memuat kandidat...' : 'Pilih pelamar...'}
                </option>
                {candidates.map((a) => (
                  <option key={a.id} value={a.id}>{`${a.applicantName} (${a.registrationNumber}) - ${a.vacancyTitle}`}</option>
                ))}
              </Select>
            )}
          </Field>
          {!editing && candidatesError ? <Alert tone="error" onClose={() => setCandidatesError('')}>{candidatesError}</Alert> : null}
          {!editing && !candidatesLoading && candidates.length === 0 && !candidatesError ? (
            <Alert tone="info">
              Tidak ada kandidat tersedia. Pastikan ada pelamar pada tahap CBT berstatus Lulus yang belum memiliki hasil tes kesehatan.
            </Alert>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tanggal Tes" required>
              <Input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                required
              />
            </Field>
            <Field label="Kesimpulan" required>
              <Select
                value={form.conclusion}
                onChange={(e) => setForm({ ...form, conclusion: e.target.value as HealthTestResult['conclusion'] })}
              >
                {CONCLUSION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tinggi Badan (cm)" required>
              <Input type="number" min={1} max={250} value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} required />
            </Field>
            <Field label="Berat Badan (kg)" required>
              <Input type="number" min={1} max={300} value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} required />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tekanan Darah" hint="Format: sistolik/diastolik, contoh 120/80.">
              <Input value={form.bloodPressure} onChange={(e) => setForm({ ...form, bloodPressure: e.target.value })} placeholder="120/80" />
            </Field>
            <Field label="Penglihatan">
              <Input value={form.vision} onChange={(e) => setForm({ ...form, vision: e.target.value })} placeholder="Normal / Buta warna parsial / dsb." />
            </Field>
          </div>
          <Field label="Catatan" hint="Catatan pemeriksaan, terutama untuk kesimpulan Sehat Bercatatan atau Tidak Sehat.">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Catatan hasil pemeriksaan..." />
          </Field>
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Stethoscope size={13} />
            Kesimpulan "Tidak Sehat" akan menandai pelamar gagal pada tahap Tes Kesehatan.
          </p>
        </form>
      </Modal>
    </div>
  );
}
