/**
 * Dokumen Saya: unggah, ganti, hapus, dan pratinjau dokumen per jenis.
 * Pratinjau TIDAK dimuat otomatis (hemat bandwidth): hanya dibuka saat tombol
 * diklik lewat ds.getDocumentAccess() (signed URL / blob URL berlaku terbatas).
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Eye, FileText, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, EmptyState, ErrorState,
  Loading, PageIntro, Select,
} from '../../components/ui';
import {
  DOC_STATUS_META, errMsg, fmtDateTime, fmtSizeBytes, mimeListLabel, STAGE_STATUS_META, OVERALL_META,
} from './helpers';
import type { Application, ApplicationDocument, DocumentType } from '../../lib/types';

type RowMsg = { typeId: string; tone: 'success' | 'error' | 'info'; text: string };
type PageMsg = { tone: 'success' | 'error' | 'info'; text: string };

export default function DocumentsPage() {
  const { ds } = useAuth();
  const navigate = useNavigate();

  const [apps, setApps] = useState<Application[]>([]);
  const [appId, setAppId] = useState('');
  const [types, setTypes] = useState<DocumentType[]>([]);
  const [docs, setDocs] = useState<ApplicationDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [busyType, setBusyType] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<'upload' | 'replace' | null>(null);
  const [previewType, setPreviewType] = useState<string | null>(null);
  const [rowMsg, setRowMsg] = useState<RowMsg | null>(null);
  const [pageMsg, setPageMsg] = useState<PageMsg | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const pendingAction = useRef<{ mode: 'upload' | 'replace'; typeId: string; docId?: string } | null>(null);

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const [myApps, docTypes] = await Promise.all([ds.listMyApplications(), ds.listDocumentTypes()]);
      setApps(myApps);
      setTypes(docTypes);
      const target = myApps[0];
      if (target) {
        setAppId(target.id);
        setDocs(await ds.listMyDocuments(target.id));
      } else {
        setAppId('');
        setDocs([]);
      }
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat data dokumen.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load();
  }, [load]);

  const app = apps.find((a) => a.id === appId) ?? apps[0];
  const docsByType = new Map<string, ApplicationDocument>();
  for (const d of docs) if (!docsByType.has(d.typeId)) docsByType.set(d.typeId, d);

  /** Pendaftaran sudah melewati tahap unggah dokumen (bukan registration/verification). */
  const uploadLocked = app !== undefined && !['registration', 'verification'].includes(app.stage);

  const reloadAll = useCallback(async () => {
    if (!ds) return;
    const [myApps, myDocs] = await Promise.all([ds.listMyApplications(), ds.listMyDocuments(appId)]);
    setApps(myApps);
    setDocs(myDocs);
  }, [ds, appId]);

  const changeApp = async (id: string) => {
    setAppId(id);
    setRowMsg(null);
    if (!ds) return;
    try {
      setDocs(await ds.listMyDocuments(id));
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat dokumen pendaftaran ini.'));
    }
  };

  /* ---------- Pratinjau (hanya saat tombol diklik) ---------- */
  const preview = async (doc: ApplicationDocument) => {
    if (!ds) return;
    setRowMsg({ typeId: doc.typeId, tone: 'info', text: 'Menyiapkan pratinjau...' });
    setPreviewType(doc.typeId);
    try {
      const access = await ds.getDocumentAccess(doc.id);
      const win = window.open(access.url, '_blank', 'noopener,noreferrer');
      if (win) setRowMsg(null);
      else {
        setRowMsg({
          typeId: doc.typeId,
          tone: 'error',
          text: 'Jendela pratinjau diblokir oleh browser. Izinkan pop-up untuk halaman ini lalu coba lagi.',
        });
      }
    } catch (e) {
      setRowMsg({ typeId: doc.typeId, tone: 'error', text: errMsg(e, 'Gagal membuka pratinjau dokumen.') });
    } finally {
      setPreviewType(null);
    }
  };

  /* ---------- Unggah / ganti berkas ---------- */
  const pickFile = (mode: 'upload' | 'replace', type: DocumentType, docId?: string) => {
    setRowMsg(null);
    pendingAction.current = { mode, typeId: type.id, docId };
    const input = fileRef.current;
    if (!input) return;
    input.value = '';
    input.accept = type.allowedMimes.join(',');
    input.click();
  };

  const onFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const action = pendingAction.current;
    const type = action ? types.find((t) => t.id === action.typeId) : undefined;
    if (!file || !action || !type || !ds) return;

    // Validasi sisi klien sebelum mengirim ke adapter (hemat bandwidth).
    if (!type.allowedMimes.includes(file.type)) {
      setRowMsg({
        typeId: type.id,
        tone: 'error',
        text: `Format berkas tidak didukung. Gunakan format: ${mimeListLabel(type.allowedMimes)}.`,
      });
      return;
    }
    if (file.size > type.maxSizeMb * 1024 * 1024) {
      setRowMsg({
        typeId: type.id,
        tone: 'error',
        text: `Ukuran berkas ${(file.size / (1024 * 1024)).toFixed(2)} MB melebihi batas ${type.maxSizeMb} MB.`,
      });
      return;
    }

    setBusyType(type.id);
    setBusyMode(action.mode);
    try {
      if (action.mode === 'upload') {
        await ds.uploadDocument({ applicationId: appId, typeId: type.id, file });
        setRowMsg({ typeId: type.id, tone: 'success', text: `${type.name} berhasil diunggah dan menunggu verifikasi.` });
      } else if (action.docId) {
        await ds.replaceDocument(action.docId, file);
        setRowMsg({ typeId: type.id, tone: 'success', text: `${type.name} berhasil diganti dan menunggu verifikasi ulang.` });
      }
      await reloadAll();
    } catch (err) {
      setRowMsg({ typeId: type.id, tone: 'error', text: errMsg(err, 'Gagal mengunggah berkas.') });
    } finally {
      setBusyType(null);
      setBusyMode(null);
      pendingAction.current = null;
    }
  };

  /* ---------- Hapus ---------- */
  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    try {
      await ds.deleteDocument(deleteTarget.id);
      setPageMsg({ tone: 'success', text: `${deleteTarget.typeName} (${deleteTarget.fileName}) berhasil dihapus.` });
      setDeleteTarget(null);
      await reloadAll();
    } catch (err) {
      setPageMsg({ tone: 'error', text: errMsg(err, 'Gagal menghapus dokumen.') });
    } finally {
      setDeleting(false);
    }
  };

  /* ---------- Render ---------- */
  return (
    <div className="space-y-4">
      <PageIntro
        title="Dokumen Saya"
        desc="Unggah dokumen persyaratan sesuai jenis yang diminta. Pratinjau dibuka di tab baru (signed URL berlaku terbatas)."
      />

      {pageMsg ? <Alert tone={pageMsg.tone} onClose={() => setPageMsg(null)}>{pageMsg.text}</Alert> : null}

      <input ref={fileRef} type="file" className="hidden" onChange={onFileSelected} aria-hidden tabIndex={-1} />

      {loading ? (
        <Loading label="Memuat dokumen..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : apps.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FileText size={34} />}
            title="Belum ada pendaftaran aktif"
            message="Dokumen persyaratan hanya dapat diunggah setelah Anda mendaftar pada salah satu lowongan."
            action={<Button onClick={() => navigate('/app/vacancies')}>Lihat Lowongan Tersedia</Button>}
          />
        </Card>
      ) : (
        <>
          {/* Info aplikasi aktif */}
          <Card>
            <CardHeader
              title="Pendaftaran Aktif"
              desc={uploadLocked ? 'Pendaftaran ini sudah melewati tahap unggah dokumen.' : undefined}
              action={
                app ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={STAGE_STATUS_META[app.stageStatus].tone}>
                      {STAGE_STATUS_META[app.stageStatus].label}
                    </Badge>
                    <Badge tone={OVERALL_META[app.overallStatus].tone}>{OVERALL_META[app.overallStatus].label}</Badge>
                  </div>
                ) : undefined
              }
            />
            <CardBody>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {app ? (
                    <>
                      <p className="font-mono text-sm font-bold text-brand-700 dark:text-brand-300">
                        {app.registrationNumber}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {app.vacancyTitle} ({app.vacancyCode})
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {app.institutionName} - {app.periodName}
                      </p>
                    </>
                  ) : null}
                </div>
                {apps.length > 1 ? (
                  <div className="sm:w-72">
                    <Select value={appId} onChange={(e) => changeApp(e.target.value)} aria-label="Pilih pendaftaran">
                      {apps.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.registrationNumber} - {a.vacancyTitle}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
              </div>
              {uploadLocked ? (
                <div className="mt-3">
                  <Alert tone="info">
                    Pendaftaran Anda berada pada tahap seleksi lanjutan. Perubahan berkas hanya dapat dilakukan
                    pada tahap pendaftaran/verifikasi; silakan hubungi panitia bila diperlukan.
                  </Alert>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {/* Daftar jenis dokumen */}
          <Card>
            <CardHeader
              title="Jenis Dokumen Persyaratan"
              desc="Unggah semua dokumen wajib. Berkas diverifikasi oleh verifikator pada tahap berikutnya."
            />
            <CardBody className="p-0">
              <ul>
                {types.map((t, idx) => {
                  const doc = docsByType.get(t.id);
                  const docMeta = doc ? DOC_STATUS_META[doc.status] : null;
                  const isBusyThis = busyType === t.id;
                  const busyOther = busyType !== null && !isBusyThis;
                  const needFix = doc?.status === 'fix_required' || doc?.status === 'rejected';
                  return (
                    <li
                      key={t.id}
                      className={`px-4 py-4 ${idx > 0 ? 'border-t border-line dark:border-line-dark' : ''}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t.name}</p>
                            {t.required ? (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700 dark:bg-red-900/40 dark:text-red-300">
                                Wajib
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                Opsional
                              </span>
                            )}
                            {docMeta && doc ? <Badge tone={docMeta.tone}>{docMeta.label}</Badge> : null}
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.description}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            Format: {mimeListLabel(t.allowedMimes)} - Maksimal {t.maxSizeMb} MB
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {!doc ? (
                            <Button
                              size="sm"
                              onClick={() => pickFile('upload', t)}
                              loading={isBusyThis && busyMode === 'upload'}
                              disabled={busyOther || uploadLocked}
                              icon={<Upload size={13} />}
                            >
                              Unggah
                            </Button>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => preview(doc)}
                                loading={previewType === t.id}
                                disabled={busyOther}
                                icon={<Eye size={13} />}
                              >
                                Pratinjau
                              </Button>
                              {doc.status !== 'verified' ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => pickFile('replace', t, doc.id)}
                                    loading={isBusyThis && busyMode === 'replace'}
                                    disabled={busyOther || uploadLocked}
                                    icon={<RefreshCw size={13} />}
                                  >
                                    Ganti
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => setDeleteTarget(doc)}
                                    disabled={busyOther || uploadLocked}
                                    icon={<Trash2 size={13} />}
                                  >
                                    Hapus
                                  </Button>
                                </>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Detail berkas terunggah */}
                      {doc ? (
                        <div className="mt-3 rounded-lg border border-line bg-slate-50 px-3 py-2.5 dark:border-line-dark dark:bg-slate-800/60">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                            <span className="flex items-center gap-1.5 font-medium">
                              <FileText size={13} className="shrink-0 text-brand-600 dark:text-brand-400" />
                              {doc.fileName}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">{fmtSizeBytes(doc.sizeBytes)}</span>
                            <span className="text-slate-500 dark:text-slate-400">
                              Diunggah {fmtDateTime(doc.uploadedAt)}
                            </span>
                            {doc.status === 'verified' && doc.verifiedByName ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                Diverifikasi {doc.verifiedByName}
                                {doc.verifiedAt ? ` pada ${fmtDateTime(doc.verifiedAt)}` : ''}
                              </span>
                            ) : null}
                          </div>
                          {doc.notes ? (
                            <div className="mt-2">
                              <Alert tone={needFix ? (doc.status === 'rejected' ? 'error' : 'warning') : 'info'}>
                                <span className="font-semibold">Catatan verifikator: </span>
                                {doc.notes}
                                {needFix
                                  ? ' Silakan gunakan tombol Ganti untuk mengunggah ulang berkas yang benar.'
                                  : ''}
                              </Alert>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Pesan per baris */}
                      {rowMsg && rowMsg.typeId === t.id ? (
                        <div className="mt-2">
                          <Alert tone={rowMsg.tone} onClose={() => setRowMsg(null)}>{rowMsg.text}</Alert>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Hapus Dokumen"
        loading={deleting}
        message={
          <>
            Yakin menghapus <b>{deleteTarget?.typeName}</b> ({deleteTarget?.fileName})? Tindakan ini tidak dapat
            dibatalkan dan berkas harus diunggah ulang.
          </>
        }
      />
    </div>
  );
}
