/**
 * Instansi & Unit Kerja: master data instansi pemberi lowongan
 * (Dinas, Rumah Sakit, Puskesmas, dan lainnya).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Input, Modal, PageIntro, SearchInput, Select,
} from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import type { Column } from '../../components/DataTable';
import type { Institution } from '../../lib/types';

const TYPES = ['Dinas', 'Rumah Sakit', 'Puskesmas', 'Lainnya'];
const EMPTY_FORM = { code: '', name: '', type: 'Dinas', address: '', phone: '' };

export default function InstitutionsPage() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<Institution[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  /* Modal form (tambah/ubah) */
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Institution | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  /* Hapus */
  const [deleteTarget, setDeleteTarget] = useState<Institution | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pageSize = 10;

  const load = useCallback(async (p: number) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listInstitutions({ page: p, pageSize, search: search || undefined });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat daftar instansi.');
    } finally {
      setLoading(false);
    }
  }, [ds, search]);

  useEffect(() => { void load(1); }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (inst: Institution) => {
    setEditing(inst);
    setForm({ code: inst.code, name: inst.name, type: inst.type || 'Dinas', address: inst.address, phone: inst.phone ?? '' });
    setFormError('');
    setModalOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ds) return;
    setFormError('');
    setSaving(true);
    try {
      const saved = await ds.saveInstitution({
        ...(editing ? { id: editing.id } : {}),
        code: form.code.trim(),
        name: form.name.trim(),
        type: form.type,
        address: form.address.trim(),
        phone: form.phone.trim(),
      });
      setModalOpen(false);
      setMsg({ tone: 'success', text: editing ? `Instansi ${saved.name} berhasil diperbarui.` : `Instansi ${saved.name} berhasil ditambahkan.` });
      await load(editing ? page : 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan instansi.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    try {
      await ds.deleteInstitution(deleteTarget.id);
      setMsg({ tone: 'success', text: `Instansi ${deleteTarget.name} dihapus.` });
    } catch (err) {
      // Contoh galat dari adapter: instansi masih dipakai lowongan.
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus instansi.' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      await load(page);
    }
  };

  const columns: Column<Institution>[] = [
    {
      key: 'code',
      header: 'Kode',
      className: 'w-28',
      render: (i) => <span className="font-mono text-xs text-slate-600 dark:text-slate-300">{i.code || '-'}</span>,
    },
    {
      key: 'name',
      header: 'Nama Instansi',
      render: (i) => <span className="font-medium text-slate-800 dark:text-slate-100">{i.name}</span>,
    },
    { key: 'type', header: 'Jenis', render: (i) => i.type || '-' },
    {
      key: 'address',
      header: 'Alamat',
      hideOnMobile: true,
      render: (i) => <span className="text-xs">{i.address || '-'}</span>,
    },
    {
      key: 'phone',
      header: 'Telepon',
      hideOnMobile: true,
      render: (i) => (i.phone ? i.phone : <span className="text-slate-400">-</span>),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (i) => (
        <div className="flex gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => openEdit(i)}>
            Ubah
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-red-300! text-red-600! hover:bg-red-50! dark:border-red-800! dark:text-red-400! dark:hover:bg-red-950!"
            onClick={() => setDeleteTarget(i)}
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
        title="Instansi & Unit Kerja"
        desc="Master data instansi tempat lowongan ditugaskan."
        action={<Button icon={<Plus size={15} />} onClick={openCreate}>Instansi</Button>}
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <CardHeader title="Daftar Instansi" desc={`${total} instansi terdaftar.`} />
        <CardBody>
          <div className="mb-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Cari kode, nama, atau jenis instansi..." className="w-full sm:w-72" />
          </div>
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error}
            empty="Tidak ada instansi yang cocok dengan pencarian."
            page={page}
            pageSize={pageSize}
            total={total}
            onPage={(p) => void load(p)}
          />
        </CardBody>
      </Card>

      {/* Modal tambah/ubah instansi */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Ubah Instansi: ${editing.name}` : 'Tambah Instansi'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" form="form-institution" loading={saving}>Simpan</Button>
          </>
        }
      >
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="form-institution" className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <Field label="Kode Instansi" hint="Contoh: DKK, RSUD, PUSK01.">
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="DKK" />
          </Field>
          <Field label="Nama Instansi" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="Dinas Kesehatan Kota..." />
          </Field>
          <Field label="Jenis Instansi">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Nomor Telepon">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="021-xxxxxxx" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Alamat">
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Jalan..." />
            </Field>
          </div>
        </form>
      </Modal>

      {/* Konfirmasi hapus */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Hapus Instansi"
        message={
          deleteTarget
            ? `Yakin menghapus instansi ${deleteTarget.name}? Instansi yang masih dipakai lowongan tidak dapat dihapus.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
