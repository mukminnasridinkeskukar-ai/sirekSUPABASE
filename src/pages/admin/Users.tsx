/**
 * Pengguna & Role: kelola akun seluruh pengguna sistem — tambah, ubah role,
 * aktif/nonaktif, dan hapus akun (tidak dapat menghapus akun sendiri).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { ROLES } from '../../lib/rbac';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Input, Modal, PageIntro, SearchInput, Select,
} from '../../components/ui';
import { DataTable } from '../../components/DataTable';
import type { Column } from '../../components/DataTable';
import type { RoleId, UserAccount } from '../../lib/types';

function fmtDateTime(v?: string): string {
  if (!v) return '-';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function RoleBadge({ role }: { role: RoleId }) {
  const r = ROLES[role];
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${r?.badgeClass ?? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
      {r?.label ?? role}
    </span>
  );
}

function RoleCheckGrid({ selected, onToggle }: { selected: RoleId[]; onToggle: (r: RoleId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {(Object.keys(ROLES) as RoleId[]).map((r) => (
        <label
          key={r}
          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
            selected.includes(r)
              ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-900/20 dark:text-brand-300'
              : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <input type="checkbox" checked={selected.includes(r)} onChange={() => onToggle(r)} className="h-4 w-4 accent-brand-600" />
          {ROLES[r].label}
        </label>
      ))}
    </div>
  );
}

const EMPTY_CREATE = { email: '', fullName: '', phone: '', password: '' };

export default function UsersPage() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<UserAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  /* Modal tambah pengguna */
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE);
  const [createRoles, setCreateRoles] = useState<RoleId[]>([]);
  const [createError, setCreateError] = useState('');
  const [saving, setSaving] = useState(false);

  /* Modal ubah pengguna */
  const [editTarget, setEditTarget] = useState<UserAccount | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', phone: '' });
  const [editRoles, setEditRoles] = useState<RoleId[]>([]);
  const [editActive, setEditActive] = useState(true);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  /* Hapus */
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pageSize = 10;

  const load = useCallback(async (p: number) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listUsers({
        page: p,
        pageSize,
        search: search || undefined,
        filters: { role: roleFilter, isActive: statusFilter },
      });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  }, [ds, search, roleFilter, statusFilter]);

  useEffect(() => { void load(1); }, [load]);

  const openCreate = () => {
    setCreateForm(EMPTY_CREATE);
    setCreateRoles([]);
    setCreateError('');
    setCreateOpen(true);
  };

  const toggleCreateRole = (r: RoleId) => {
    setCreateRoles((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  };

  const submitCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!ds) return;
    setCreateError('');
    if (createRoles.length === 0) {
      setCreateError('Pilih minimal satu role.');
      return;
    }
    if (createForm.password.length < 8) {
      setCreateError('Kata sandi minimal 8 karakter.');
      return;
    }
    setSaving(true);
    try {
      const acc = await ds.createUserAccount({
        email: createForm.email.trim(),
        fullName: createForm.fullName.trim(),
        password: createForm.password,
        roles: createRoles,
        phone: createForm.phone.trim(),
      });
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE);
      setCreateRoles([]);
      setMsg({ tone: 'success', text: `Pengguna ${acc.fullName} berhasil ditambahkan.` });
      await load(1);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Gagal menambahkan pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (u: UserAccount) => {
    setEditTarget(u);
    setEditForm({ fullName: u.fullName, phone: u.phone ?? '' });
    setEditRoles([...u.roles]);
    setEditActive(u.isActive);
    setEditError('');
  };

  const toggleEditRole = (r: RoleId) => {
    setEditRoles((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  };

  const submitEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ds || !editTarget) return;
    setEditError('');
    if (editRoles.length === 0) {
      setEditError('Pilih minimal satu role.');
      return;
    }
    setSavingEdit(true);
    try {
      const acc = await ds.updateUserAccount(editTarget.id, {
        fullName: editForm.fullName.trim(),
        phone: editForm.phone.trim(),
        roles: editRoles,
        isActive: editActive,
      });
      setEditTarget(null);
      setMsg({ tone: 'success', text: `Pengguna ${acc.fullName} berhasil diperbarui.` });
      await load(page);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal memperbarui pengguna.');
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    try {
      await ds.deleteUserAccount(deleteTarget.id);
      setMsg({ tone: 'success', text: `Pengguna ${deleteTarget.fullName} dihapus.` });
    } catch (err) {
      // Termasuk galat "Tidak dapat menghapus akun sendiri."
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus pengguna.' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      await load(page);
    }
  };

  const columns: Column<UserAccount>[] = [
    {
      key: 'name',
      header: 'Nama',
      render: (u) => (
        <div className="min-w-0">
          <p className="font-medium text-slate-800 dark:text-slate-100">{u.fullName}</p>
          <p className="truncate text-xs text-slate-400">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Telepon',
      hideOnMobile: true,
      render: (u) => (u.phone ? u.phone : <span className="text-slate-400">-</span>),
    },
    {
      key: 'roles',
      header: 'Role',
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          {u.roles.map((r) => (
            <RoleBadge key={r} role={r} />
          ))}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (u.isActive ? <Badge tone="green">Aktif</Badge> : <Badge tone="red">Nonaktif</Badge>),
    },
    {
      key: 'lastLogin',
      header: 'Login Terakhir',
      hideOnMobile: true,
      render: (u) =>
        u.lastLoginAt ? <span className="text-xs">{fmtDateTime(u.lastLoginAt)}</span> : <span className="text-xs text-slate-400">Belum pernah</span>,
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (u) => (
        <div className="flex gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => openEdit(u)}>
            Ubah
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-red-300! text-red-600! hover:bg-red-50! dark:border-red-800! dark:text-red-400! dark:hover:bg-red-950!"
            onClick={() => setDeleteTarget(u)}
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
        title="Pengguna & Role"
        desc="Kelola akun pengguna sistem beserta role dan status aktifnya."
        action={<Button icon={<Plus size={15} />} onClick={openCreate}>Pengguna</Button>}
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <CardHeader title="Daftar Pengguna" desc={`${total} pengguna terdaftar.`} />
        <CardBody>
          <div className="mb-3 flex flex-wrap gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Cari nama, email, telepon..." className="w-full sm:w-64" />
            <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter role" className="w-full sm:w-44">
              <option value="all">Semua Role</option>
              {(Object.keys(ROLES) as RoleId[]).map((r) => (
                <option key={r} value={r}>{ROLES[r].label}</option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status akun" className="w-full sm:w-40">
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </Select>
          </div>
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error}
            empty="Tidak ada pengguna yang cocok dengan filter."
            page={page}
            pageSize={pageSize}
            total={total}
            onPage={(p) => void load(p)}
          />
        </CardBody>
      </Card>

      {/* Modal tambah pengguna */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tambah Pengguna"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Batal</Button>
            <Button type="submit" form="form-create-user" loading={saving}>Simpan</Button>
          </>
        }
      >
        {createError ? <div className="mb-3"><Alert tone="error" onClose={() => setCreateError('')}>{createError}</Alert></div> : null}
        <form id="form-create-user" className="grid gap-4" onSubmit={submitCreate}>
          <Field label="Email" required>
            <Input
              type="email"
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              placeholder="nama@instansi.go.id"
              required
              autoComplete="off"
            />
          </Field>
          <Field label="Nama Lengkap" required>
            <Input value={createForm.fullName} onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })} required />
          </Field>
          <Field label="Nomor Telepon / WA">
            <Input value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} placeholder="08xxxxxxxxxx" />
          </Field>
          <Field label="Kata Sandi" required hint="Minimal 8 karakter.">
            <Input
              type="password"
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              minLength={8}
              required
              autoComplete="new-password"
            />
          </Field>
          <Field label="Role" required hint="Satu akun dapat memiliki lebih dari satu role.">
            <RoleCheckGrid selected={createRoles} onToggle={toggleCreateRole} />
          </Field>
        </form>
      </Modal>

      {/* Modal ubah pengguna */}
      <Modal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title={editTarget ? `Ubah Pengguna: ${editTarget.fullName}` : 'Ubah Pengguna'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTarget(null)}>Batal</Button>
            <Button type="submit" form="form-edit-user" loading={savingEdit}>Simpan</Button>
          </>
        }
      >
        {editTarget ? (
          <>
            {editError ? <div className="mb-3"><Alert tone="error" onClose={() => setEditError('')}>{editError}</Alert></div> : null}
            <form id="form-edit-user" className="grid gap-4" onSubmit={submitEdit}>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Email: <b className="text-slate-700 dark:text-slate-200">{editTarget.email}</b>
              </p>
              <Field label="Nama Lengkap" required>
                <Input value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} required />
              </Field>
              <Field label="Nomor Telepon / WA">
                <Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} placeholder="08xxxxxxxxxx" />
              </Field>
              <Field label="Role" required hint="Satu akun dapat memiliki lebih dari satu role.">
                <RoleCheckGrid selected={editRoles} onToggle={toggleEditRole} />
              </Field>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} className="h-4 w-4 accent-brand-600" />
                Akun aktif (dapat masuk ke sistem)
              </label>
            </form>
          </>
        ) : null}
      </Modal>

      {/* Konfirmasi hapus */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Hapus Pengguna"
        message={
          deleteTarget
            ? `Yakin menghapus pengguna ${deleteTarget.fullName} (${deleteTarget.email})? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
