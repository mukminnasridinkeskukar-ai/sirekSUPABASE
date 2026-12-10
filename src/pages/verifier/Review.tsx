/**
 * Review Berkas (VERIFIKATOR): detail pelamar, ringkasan progres dokumen
 * wajib, tabel dokumen dengan pratinjau on-demand (getDocumentAccess),
 * serta aksi verifikasi per dokumen (Setujui / Tolak / Minta Perbaikan)
 * melalui modal catatan -> ds.verifyDocument.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Eye, FileSearch, FileWarning, Wrench, X } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { STAGE_LABELS } from '../../lib/stages';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Field, Loading,
  Modal, PageIntro, Textarea,
} from '../../components/ui';
import type { Application, ApplicationDocument, DocumentType, Vacancy } from '../../lib/types';
import { DOC_STATUS_BADGE, STAGE_STATUS_BADGE, VERIFY_SUCCESS_VERB, errMsg, fmtBytes, fmtDateTime } from './helpers';

type VerifyAction = 'verified' | 'rejected' | 'fix_required';

const PAGE_SIZE_DOCS = 100;

/** Warna tombol aksi per keputusan: hijau / merah / amber sesuai spesifikasi UI. */
const ACTION_CHIP: Record<VerifyAction, { cls: string; label: string; icon: ReactNode; modalTitle: string; confirm: string; variant: 'primary' | 'danger' }> = {
  verified: {
    cls: 'bg-emerald-600 text-white hover:bg-emerald-700',
    label: 'Setujui',
    icon: <Check size={13} />,
    modalTitle: 'Setujui Dokumen',
    confirm: 'Setujui',
    variant: 'primary',
  },
  rejected: {
    cls: 'bg-red-600 text-white hover:bg-red-700',
    label: 'Tolak',
    icon: <X size={13} />,
    modalTitle: 'Tolak Dokumen',
    confirm: 'Tolak',
    variant: 'danger',
  },
  fix_required: {
    cls: 'bg-amber-500 text-white hover:bg-amber-600',
    label: 'Minta Perbaikan',
    icon: <Wrench size={13} />,
    modalTitle: 'Minta Perbaikan Dokumen',
    confirm: 'Kirim Permintaan',
    variant: 'primary',
  },
};

export default function Review() {
  const { ds } = useAuth();
  const navigate = useNavigate();
  const { applicationId } = useParams<{ applicationId: string }>();

  const [app, setApp] = useState<Application | null>(null);
  const [docs, setDocs] = useState<ApplicationDocument[]>([]);
  const [types, setTypes] = useState<DocumentType[]>([]);
  const [vacancy, setVacancy] = useState<Vacancy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const [success, setSuccess] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  const [action, setAction] = useState<{ doc: ApplicationDocument; act: VerifyAction } | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!ds || !applicationId) return;
    setLoading(true);
    setError(null);
    try {
      const [appsRes, docRes, docTypes] = await Promise.all([
        ds.listApplications({ page: 1, pageSize: 1000 }),
        ds.listAllDocuments({ page: 1, pageSize: PAGE_SIZE_DOCS, filters: { applicationId } }),
        ds.listDocumentTypes(),
      ]);
      setApp(appsRes.rows.find((a) => a.id === applicationId) ?? null);
      setDocs(docRes.rows);
      setTypes(docTypes);
      const found = appsRes.rows.find((a) => a.id === applicationId);
      if (found) {
        try {
          setVacancy(await ds.getVacancy(found.vacancyId));
        } catch {
          setVacancy(null);
        }
      } else {
        setVacancy(null);
      }
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat data verifikasi.'));
    } finally {
      setLoading(false);
    }
  }, [ds, applicationId]);

  useEffect(() => {
    load();
  }, [load, tick]);

  /* Himpunan jenis dokumen WAJIB: required dasar + STR/PKD sesuai persyaratan lowongan */
  const requiredIds = useMemo(() => {
    const ids = new Set(types.filter((t) => t.required).map((t) => t.id));
    if (vacancy?.requiresStr) {
      const t = types.find((x) => x.code === 'STR');
      if (t) ids.add(t.id);
    }
    if (vacancy?.requiresPkd) {
      const t = types.find((x) => x.code === 'PKD');
      if (t) ids.add(t.id);
    }
    return ids;
  }, [types, vacancy]);

  const requiredTypes = useMemo(() => types.filter((t) => requiredIds.has(t.id)), [types, requiredIds]);
  const verifiedRequired = docs.filter((d) => requiredIds.has(d.typeId) && d.status === 'verified').length;
  const missingRequired = requiredTypes.filter((t) => !docs.some((d) => d.typeId === t.id));
  const progressPct = requiredTypes.length > 0 ? Math.round((verifiedRequired / requiredTypes.length) * 100) : 0;

  const preview = async (d: ApplicationDocument) => {
    if (!ds) return;
    setPreviewError(null);
    setPreviewingId(d.id);
    try {
      const acc = await ds.getDocumentAccess(d.id);
      const win = window.open(acc.url, '_blank', 'noopener,noreferrer');
      if (!win) window.location.assign(acc.url);
    } catch (e) {
      setPreviewError(errMsg(e, 'Gagal membuka pratinjau dokumen.'));
    } finally {
      setPreviewingId(null);
    }
  };

  const openAction = (doc: ApplicationDocument, act: VerifyAction) => {
    setAction({ doc, act });
    setNotes(doc.notes ?? '');
    setModalError(null);
  };

  const submitAction = async () => {
    if (!ds || !action) return;
    if (action.act !== 'verified' && !notes.trim()) {
      setModalError('Catatan wajib diisi untuk aksi tolak atau minta perbaikan.');
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      const updated = await ds.verifyDocument(action.doc.id, action.act, notes.trim());
      setAction(null);
      setSuccess(
        `Dokumen ${updated.typeName} atas nama ${updated.applicantName} berhasil ${VERIFY_SUCCESS_VERB[action.act]}.`,
      );
      await load();
    } catch (e) {
      setModalError(errMsg(e, 'Gagal menyimpan keputusan verifikasi.'));
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<ApplicationDocument>[] = [
    {
      key: 'type',
      header: 'Jenis Dokumen',
      render: (d) => (
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{d.typeName}</p>
          <p className="text-[10px] text-slate-400">
            {requiredIds.has(d.typeId) ? 'Wajib' : 'Pendukung'}
            {d.verifiedAt ? ` - Diperiksa ${fmtDateTime(d.verifiedAt)}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'file',
      header: 'Nama Berkas',
      hideOnMobile: true,
      render: (d) => (
        <span className="block max-w-[220px] truncate text-xs text-slate-600 dark:text-slate-300" title={d.fileName}>
          {d.fileName}
        </span>
      ),
    },
    {
      key: 'size',
      header: 'Ukuran',
      hideOnMobile: true,
      render: (d) => <span className="text-xs text-slate-500 dark:text-slate-400">{fmtBytes(d.sizeBytes)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (d) => {
        const b = DOC_STATUS_BADGE[d.status];
        return <Badge tone={b.tone}>{b.label}</Badge>;
      },
    },
    {
      key: 'notes',
      header: 'Catatan',
      hideOnMobile: true,
      render: (d) =>
        d.notes ? (
          <span className="line-clamp-2 block max-w-[240px] text-xs text-slate-500 dark:text-slate-400" title={d.notes}>
            {d.notes}
          </span>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
    },
    {
      key: 'aksi',
      header: 'Aksi',
      render: (d) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            icon={<Eye size={13} />}
            loading={previewingId === d.id}
            disabled={submitting}
            onClick={() => preview(d)}
          >
            Pratinjau
          </Button>
          {(Object.keys(ACTION_CHIP) as VerifyAction[]).map((act) => {
            const chip = ACTION_CHIP[act];
            const active = d.status === act;
            return (
              <button
                key={act}
                type="button"
                disabled={submitting || previewingId !== null}
                onClick={() => openAction(d, act)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${chip.cls} ${
                  active ? 'ring-2 ring-slate-300 dark:ring-slate-600' : ''
                }`}
                title={active ? `Status saat ini: ${chip.label}` : chip.label}
              >
                {chip.icon}
                {chip.label}
              </button>
            );
          })}
        </div>
      ),
    },
  ];

  if (!ds) return <Loading />;

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={() => navigate('/verify/applicants')}>
        Kembali ke Daftar
      </Button>

      {error ? (
        <Card>
          <ErrorState message={error} onRetry={() => setTick((t) => t + 1)} />
        </Card>
      ) : loading && !app && docs.length === 0 ? (
        <Card>
          <Loading label="Memuat data pelamar dan dokumen..." />
        </Card>
      ) : !app ? (
        <Card>
          <EmptyState
            title="Pendaftaran tidak ditemukan"
            message="Data pelamar tidak tersedia atau telah dihapus."
            icon={<FileSearch size={36} />}
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate('/verify/applicants')}>
                Kembali ke Daftar
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <PageIntro
            title={`Periksa Berkas: ${app.applicantName}`}
            desc={`No. Registrasi ${app.registrationNumber} - tahap ${STAGE_LABELS[app.stage]}`}
          />

          {/* Notifikasi hasil aksi / pratinjau */}
          {success ? (
            <Alert tone="success" onClose={() => setSuccess(null)}>
              {success}
            </Alert>
          ) : null}
          {previewError ? (
            <Alert tone="error" onClose={() => setPreviewError(null)}>
              {previewError}
            </Alert>
          ) : null}

          {/* Header info pelamar */}
          <Card>
            <CardHeader
              title="Informasi Pelamar"
              desc={`${app.vacancyCode} - ${app.vacancyTitle}`}
              action={<Badge tone={STAGE_STATUS_BADGE[app.stageStatus].tone}>{STAGE_STATUS_BADGE[app.stageStatus].label}</Badge>}
            />
            <CardBody>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Nama Pelamar</dt>
                  <dd className="text-sm font-semibold text-slate-800 dark:text-slate-100">{app.applicantName}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">No. Registrasi</dt>
                  <dd className="text-sm text-slate-700 dark:text-slate-200">{app.registrationNumber}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Instansi</dt>
                  <dd className="text-sm text-slate-700 dark:text-slate-200">
                    {app.institutionCode} - {app.institutionName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Periode</dt>
                  <dd className="text-sm text-slate-700 dark:text-slate-200">{app.periodName}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Tipe Penugasan</dt>
                  <dd className="text-sm text-slate-700 dark:text-slate-200">{app.assignmentType === 'pkd' ? 'PKD' : 'Umum'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Verifikator</dt>
                  <dd className="text-sm text-slate-700 dark:text-slate-200">{app.assignedVerifierName ?? '-'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Tanggal Daftar</dt>
                  <dd className="text-sm text-slate-700 dark:text-slate-200">{fmtDateTime(app.submittedAt ?? app.createdAt)}</dd>
                </div>
              </dl>
            </CardBody>
          </Card>

          {/* Ringkasan progres dokumen wajib */}
          <Card>
            <CardHeader title="Progres Verifikasi" desc="Kemajuan pemeriksaan dokumen wajib pelamar ini." />
            <CardBody className="space-y-3">
              <p className="text-sm text-slate-700 dark:text-slate-200">
                <span className="text-2xl font-bold">{verifiedRequired}</span>
                <span className="text-slate-500 dark:text-slate-400"> dari {requiredTypes.length} dokumen wajib terverifikasi</span>
              </p>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all"
                  style={{ width: `${progressPct}%` }}
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['verified', 'uploaded', 'fix_required', 'rejected'] as const).map((s) => {
                  const b = DOC_STATUS_BADGE[s];
                  const n = docs.filter((d) => d.status === s).length;
                  return (
                    <span key={s} className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Badge tone={b.tone}>{b.label}</Badge> {n}
                    </span>
                  );
                })}
              </div>
              {missingRequired.length > 0 ? (
                <Alert tone="warning">
                  <span>
                    Dokumen wajib belum diunggah: <b>{missingRequired.map((t) => t.name).join(', ')}</b>.
                  </span>
                </Alert>
              ) : (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">Semua jenis dokumen wajib telah diunggah.</p>
              )}
            </CardBody>
          </Card>

          {/* Tabel dokumen */}
          <Card>
            <CardHeader
              title="Dokumen Pelamar"
              desc="Klik Pratinjau untuk membuka berkas, lalu tentukan keputusan verifikasi per dokumen."
            />
            <div className="px-4 pb-2 pt-1">
              <DataTable
                columns={columns}
                rows={docs}
                loading={loading}
                empty={
                  <EmptyState
                    title="Belum ada dokumen"
                    message="Pelamar ini belum mengunggah dokumen apa pun."
                    icon={<FileWarning size={36} />}
                  />
                }
              />
            </div>
          </Card>

          {/* Modal aksi verifikasi */}
          <Modal
            open={action !== null}
            onClose={() => (submitting ? undefined : setAction(null))}
            title={action ? ACTION_CHIP[action.act].modalTitle : ''}
            footer={
              <>
                <Button variant="secondary" disabled={submitting} onClick={() => setAction(null)}>
                  Batal
                </Button>
                <Button
                  variant={action ? ACTION_CHIP[action.act].variant : 'primary'}
                  loading={submitting}
                  onClick={submitAction}
                >
                  {action ? ACTION_CHIP[action.act].confirm : 'Konfirmasi'}
                </Button>
              </>
            }
          >
            {action ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-line bg-slate-50 px-3 py-2.5 text-sm dark:border-line-dark dark:bg-slate-800/60">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{action.doc.typeName}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400" title={action.doc.fileName}>
                    {action.doc.fileName} ({fmtBytes(action.doc.sizeBytes)})
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Pelamar: {action.doc.applicantName}</p>
                </div>
                <Field
                  label="Catatan Verifikator"
                  required={action.act !== 'verified'}
                  hint={
                    action.act === 'verified'
                      ? 'Opsional. Catatan bersifat penguat keputusan.'
                      : 'Wajib. Jelaskan alasan atau perbaikan yang diminta secara jelas.'
                  }
                >
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={4}
                    placeholder="Tulis catatan untuk pelamar..."
                    autoFocus
                  />
                </Field>
                {modalError ? <Alert tone="error">{modalError}</Alert> : null}
              </div>
            ) : null}
          </Modal>
        </>
      )}
    </div>
  );
}
