/**
 * Bank Soal: daftar, pencarian, pagination, tambah/ubah/hapus bank.
 * Hapus dilindungi guard adapter (ditolak bila bank dipakai jadwal CBT).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, SquarePen, Trash2 } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageIntro, SearchInput, Select, Textarea,
} from '../../components/ui';
import { LinkButton, BankStatusBadge, errMessage } from './helpers';
import type { QuestionBank } from '../../lib/types';

const PAGE_SIZE = 10;
const BANK_STATUS_OPTIONS: { value: QuestionBank['status']; label: string }[] = [
  { value: 'draft', label: 'Draf' },
  { value: 'active', label: 'Aktif' },
  { value: 'archived', label: 'Arsip' },
];

interface BankForm {
  name: string;
  subject: string;
  description: string;
  status: QuestionBank['status'];
}
const EMPTY_FORM: BankForm = { name: '', subject: '', description: '', status: 'draft' };

export default function Banks() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<QuestionBank[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  /* Form tambah/ubah */
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionBank | null>(null);
  const [form, setForm] = useState<BankForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  /* Hapus */
  const [deleteTarget, setDeleteTarget] = useState<QuestionBank | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (p: number, q: string) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listBanks({ page: p, pageSize: PAGE_SIZE, search: q || undefined });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(errMessage(err, 'Gagal memuat bank soal.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load(1, search);
  }, [load, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (b: QuestionBank) => {
    setEditing(b);
    setForm({ name: b.name, subject: b.subject, description: b.description, status: b.status });
    setFormError('');
    setFormOpen(true);
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) {
      setFormError('Nama bank soal wajib diisi.');
      return;
    }
    if (!ds) return;
    setSaving(true);
    try {
      await ds.saveBank({
        id: editing?.id,
        name: form.name.trim(),
        subject: form.subject.trim(),
        description: form.description.trim(),
        status: form.status,
      });
      setFormOpen(false);
      await load(page, search);
    } catch (err) {
      setFormError(errMessage(err, 'Gagal menyimpan bank soal.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await ds.deleteBank(deleteTarget.id);
      setDeleteTarget(null);
      await load(page, search);
    } catch (err) {
      setDeleteError(errMessage(err, 'Gagal menghapus bank soal.'));
    } finally {
      setDeleting(false);
    }
  };

  const columns: Column<QuestionBank>[] = [
    {
      key: 'name',
      header: 'Nama Bank',
      render: (b) => (
        <div className="min-w-0">
          <p className="font-medium text-slate-800 dark:text-slate-100">{b.name}</p>
          {b.description ? (
            <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{b.description}</p>
          ) : null}
        </div>
      ),
    },
    { key: 'subject', header: 'Subjek', render: (b) => b.subject || '-' },
    { key: 'count', header: 'Jumlah Soal', render: (b) => <span className="font-semibold">{b.questionCount}</span> },
    { key: 'status', header: 'Status', render: (b) => <BankStatusBadge status={b.status} /> },
    { key: 'creator', header: 'Pembuat', render: (b) => b.createdByName || '-', hideOnMobile: true },
    {
      key: 'actions',
      header: 'Aksi',
      render: (b) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <LinkButton to={`banks/${b.id}`}>Kelola Soal</LinkButton>
          <Button size="sm" variant="secondary" icon={<SquarePen size={13} />} onClick={() => openEdit(b)}>
            Ubah
          </Button>
          <Button size="sm" variant="ghost" className="text-red-600 dark:text-red-400" icon={<Trash2 size={13} />} onClick={() => { setDeleteTarget(b); setDeleteError(''); }}>
            Hapus
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Bank Soal"
        desc="Kelola kumpulan soal untuk Computer Based Test (CBT)."
        action={
          <Button onClick={openCreate} icon={<Plus size={15} />}>Bank Soal</Button>
        }
      />

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      <Card>
        <div className="border-b border-line px-4 py-3 dark:border-line-dark">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari nama atau subjek bank soal..." className="max-w-sm" />
        </div>
        <div className="px-1 pb-1">
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error || undefined}
            empty={<EmptyState title="Belum ada bank soal" message="Klik tombol Bank Soal untuk menambahkan bank baru." />}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(p) => load(p, search)}
          />
        </div>
      </Card>

      {/* Modal tambah/ubah bank soal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Ubah Bank Soal' : 'Tambah Bank Soal'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button type="submit" form="bank-form" loading={saving}>Simpan</Button>
          </>
        }
      >
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="bank-form" className="space-y-4" onSubmit={submitForm}>
          <Field label="Nama Bank" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contoh: Tes Kompetensi Dasar Kesehatan" required />
          </Field>
          <Field label="Subjek">
            <Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Contoh: Kompetensi Dasar" />
          </Field>
          <Field label="Deskripsi">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Deskripsi singkat cakupan materi..." />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as QuestionBank['status'] })}>
              {BANK_STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </Field>
        </form>
      </Modal>

      {/* Konfirmasi hapus (error guard dari adapter ditampilkan di dalam dialog) */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Hapus Bank Soal"
        loading={deleting}
        message={
          <span className="block space-y-2">
            <span className="block">
              Yakin ingin menghapus bank soal <b>{deleteTarget?.name}</b>? Seluruh soal di dalamnya juga akan terhapus.
            </span>
            {deleteError ? <Alert tone="error" onClose={() => setDeleteError('')}>{deleteError}</Alert> : null}
          </span>
        }
      />
    </div>
  );
}
