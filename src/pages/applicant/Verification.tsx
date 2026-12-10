/**
 * Status Verifikasi: ringkasan tahap verifikasi berkas + tabel status per
 * dokumen beserta catatan verifikator.
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { STAGE_LABELS } from '../../lib/stages';
import { DataTable } from '../../components/DataTable';
import type { Column } from '../../components/DataTable';
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageIntro } from '../../components/ui';
import { DOC_STATUS_META, errMsg, fmtDateTime, STAGE_STATUS_META, TONE_CHIP_CLS } from './helpers';
import type { ApplicantDashboard, ApplicationDocument, StageStatus } from '../../lib/types';

const VERIF_EXPLAIN: Record<StageStatus, string> = {
  pending: 'Berkas Anda menunggu untuk diproses oleh verifikator. Pantau halaman ini secara berkala.',
  in_review: 'Berkas Anda sedang ditinjau oleh verifikator. Hasil verifikasi akan muncul di halaman ini.',
  fix_required: 'Sebagian berkas perlu diperbaiki. Unggah ulang berkas sesuai catatan verifikator pada menu Dokumen Saya.',
  passed: 'Seluruh berkas telah dinyatakan memenuhi persyaratan. Lanjutkan ke tahap seleksi berikutnya.',
  failed: 'Verifikasi berkas dinyatakan tidak lulus. Bila Anda berkeberatan, ajukan sanggah melalui menu Sanggah.',
};

const AFTER_VERIF_STAGES = ['cbt', 'health', 'interview', 'recap', 'approval', 'published'];

export default function VerificationPage() {
  const { ds } = useAuth();
  const navigate = useNavigate();
  const [dash, setDash] = useState<ApplicantDashboard | null>(null);
  const [docs, setDocs] = useState<ApplicationDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const d = await ds.getApplicantDashboard();
      setDash(d);
      setDocs(d.application ? await ds.listMyDocuments(d.application.id) : []);
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat status verifikasi.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load();
  }, [load]);

  const columns: Column<ApplicationDocument>[] = [
    { key: 'jenis', header: 'Jenis Dokumen', render: (d) => <span className="font-medium">{d.typeName}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (d) => {
        const meta = DOC_STATUS_META[d.status];
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      key: 'catatan',
      header: 'Catatan Verifikator',
      hideOnMobile: true,
      render: (d) => (d.notes ? <span className="text-xs">{d.notes}</span> : <span className="text-slate-400">-</span>),
    },
    {
      key: 'tgl',
      header: 'Tanggal Verifikasi',
      hideOnMobile: true,
      render: (d) => (d.verifiedAt ? fmtDateTime(d.verifiedAt) : <span className="text-slate-400">-</span>),
    },
    {
      key: 'verifikator',
      header: 'Verifikator',
      hideOnMobile: true,
      render: (d) => (d.verifiedByName ?? <span className="text-slate-400">-</span>),
    },
  ];

  if (loading && !dash) return <Loading label="Memuat status verifikasi..." />;
  if (!dash) return <ErrorState message={error || 'Gagal memuat status verifikasi.'} onRetry={load} />;

  const app = dash.application;
  const problemDocs = docs.filter((d) => d.status === 'fix_required' || d.status === 'rejected');
  const verifiedAll =
    app !== undefined &&
    (AFTER_VERIF_STAGES.includes(app.stage) || (app.stage === 'verification' && app.stageStatus === 'passed'));

  return (
    <div className="space-y-4">
      <PageIntro
        title="Status Verifikasi"
        desc="Hasil pemeriksaan kelengkapan dan keabsahan dokumen Anda oleh verifikator."
      />

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      {!app ? (
        <Card>
          <EmptyState
            icon={<ShieldCheck size={34} />}
            title="Belum ada pendaftaran"
            message="Status verifikasi akan tersedia setelah Anda mendaftar dan mengunggah dokumen persyaratan."
            action={<Button onClick={() => navigate('/app/vacancies')}>Lihat Lowongan Tersedia</Button>}
          />
        </Card>
      ) : (
        <>
          {/* Ringkasan status */}
          <Card>
            <CardHeader
              title={`Tahap Saat Ini: ${STAGE_LABELS[app.stage]}`}
              desc={`${app.registrationNumber} - ${app.vacancyTitle} (${app.institutionName})`}
              action={<Badge tone={STAGE_STATUS_META[app.stageStatus].tone}>{STAGE_STATUS_META[app.stageStatus].label}</Badge>}
            />
            <CardBody>
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold ${TONE_CHIP_CLS[STAGE_STATUS_META[app.stageStatus].tone]}`}
                >
                  <ShieldCheck size={16} />
                  Verifikasi Berkas: {STAGE_STATUS_META[app.stageStatus].label}
                </span>
                <p className="text-sm text-slate-600 dark:text-slate-300">{VERIF_EXPLAIN[app.stageStatus]}</p>
              </div>
              {verifiedAll ? (
                <div className="mt-3">
                  <Alert tone="success">Seluruh berkas terverifikasi. Silakan pantau jadwal tahap selanjutnya.</Alert>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {/* Peringatan dokumen bermasalah */}
          {problemDocs.length > 0 ? (
            <Alert tone="warning">
              <div className="space-y-1.5">
                <p className="font-semibold">
                  Terdapat {problemDocs.length} dokumen yang perlu diperbaiki atau ditolak:
                </p>
                <ul className="list-disc pl-4">
                  {problemDocs.map((d) => (
                    <li key={d.id}>
                      <b>{d.typeName}</b> ({DOC_STATUS_META[d.status].label}) - {d.notes ?? 'Periksa kembali berkas Anda.'}
                    </li>
                  ))}
                </ul>
                <p>
                  Buka menu <b>Dokumen Saya</b>, gunakan tombol <b>Ganti</b> pada dokumen terkait untuk mengunggah
                  ulang berkas yang benar sebelum batas waktu verifikasi.
                </p>
              </div>
            </Alert>
          ) : null}

          {/* Tabel dokumen */}
          <Card>
            <CardHeader title="Rincian Verifikasi Dokumen" desc="Status, catatan, dan verifikator untuk setiap berkas." />
            <CardBody className="pt-0">
              <DataTable
                columns={columns}
                rows={docs}
                error={undefined}
                empty={
                  <EmptyState
                    title="Belum ada dokumen terunggah"
                    message="Unggah dokumen persyaratan melalui menu Dokumen Saya."
                    action={<Button size="sm" variant="secondary" onClick={() => navigate('/app/documents')}>Buka Menu Dokumen</Button>}
                  />
                }
              />
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
