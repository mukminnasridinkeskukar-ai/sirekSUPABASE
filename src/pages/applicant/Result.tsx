/**
 * Hasil Seleksi: ringkasan akhir, tabel hasil per tahap, dan bukti pendaftaran
 * yang siap dicetak (window.print). Area cetak memakai class print-area; elemen
 * lain diberi class no-print sesuai CSS print di styles.css.
 */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, Printer } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { STAGE_LABELS } from '../../lib/stages';
import { DataTable } from '../../components/DataTable';
import type { Column } from '../../components/DataTable';
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageIntro } from '../../components/ui';
import { ASSIGNMENT_META, errMsg, fmtDateTime, fmtScore, OVERALL_META, TONE_CHIP_CLS } from './helpers';
import type { Application, SelectionResult } from '../../lib/types';

/** CSS khusus cetak: hanya .print-area yang tampil di atas kertas. */
const PRINT_STYLE = `
@media print {
  body * { visibility: hidden !important; }
  .print-area, .print-area * { visibility: visible !important; }
  .print-area {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    border: none !important;
    box-shadow: none !important;
  }
}
`;

export default function ResultPage() {
  const { user, ds } = useAuth();
  const navigate = useNavigate();
  const [apps, setApps] = useState<Application[]>([]);
  const [results, setResults] = useState<SelectionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const [myApps, myResults] = await Promise.all([ds.listMyApplications(), ds.getMyResults()]);
      setApps(myApps);
      setResults(myResults);
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat hasil seleksi.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load();
  }, [load]);

  const app = apps[0];
  const appResults = app ? results.filter((r) => r.applicationId === app.id) : [];

  const resultColumns: Column<SelectionResult>[] = [
    { key: 'tahap', header: 'Tahap', render: (r) => <span className="font-medium">{STAGE_LABELS[r.stage]}</span> },
    { key: 'nilai', header: 'Nilai', render: (r) => <b>{fmtScore(r.score)}</b> },
    {
      key: 'status',
      header: 'Status Lulus',
      render: (r) => <Badge tone={r.passed ? 'green' : 'red'}>{r.passed ? 'Lulus' : 'Tidak Lulus'}</Badge>,
    },
    {
      key: 'publikasi',
      header: 'Dipublikasi',
      hideOnMobile: true,
      render: (r) =>
        r.publishedAt ? (
          <span className="text-xs">{fmtDateTime(r.publishedAt)}</span>
        ) : (
          <Badge tone="gray">Belum</Badge>
        ),
    },
  ];

  if (loading && apps.length === 0 && results.length === 0) return <Loading label="Memuat hasil seleksi..." />;
  if (!ds) return <Loading />;

  return (
    <div className="space-y-4">
      <style>{PRINT_STYLE}</style>
      <PageIntro
        title="Hasil Seleksi"
        desc="Ringkasan akhir, nilai per tahap, dan bukti pendaftaran resmi Anda."
        action={
          <Button variant="secondary" onClick={load} icon={<Printer size={15} />} className="no-print">
            Muat Ulang
          </Button>
        }
      />

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      {loading && !app ? (
        <Loading label="Memuat hasil seleksi..." />
      ) : !app ? (
        <Card>
          <EmptyState
            icon={<Award size={34} />}
            title="Belum ada pendaftaran"
            message="Hasil seleksi dan bukti pendaftaran akan tersedia setelah Anda mendaftar pada salah satu lowongan."
            action={<Button onClick={() => navigate('/app/vacancies')}>Lihat Lowongan Tersedia</Button>}
          />
        </Card>
      ) : (
        <>
          {/* Bagian 1: Ringkasan akhir */}
          <Card className="no-print">
            <CardHeader
              title="Ringkasan Akhir"
              desc={`${app.registrationNumber} - ${app.vacancyTitle} (${app.institutionName})`}
              action={<Badge tone={OVERALL_META[app.overallStatus].tone}>{OVERALL_META[app.overallStatus].label}</Badge>}
            />
            <CardBody>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold ${TONE_CHIP_CLS[OVERALL_META[app.overallStatus].tone]}`}
                  >
                    <Award size={16} />
                    {OVERALL_META[app.overallStatus].label}
                  </span>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Nilai Akhir</p>
                    <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                      {app.finalScore !== undefined ? fmtScore(app.finalScore) : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Peringkat</p>
                    <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                      {app.rank !== undefined ? `#${app.rank}` : '-'}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Tanggal Publikasi</p>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {app.publishedAt ? fmtDateTime(app.publishedAt) : 'Belum dipublikasi'}
                  </p>
                </div>
              </div>
              {app.overallStatus === 'in_process' ? (
                <div className="mt-3">
                  <Alert tone="info">
                    Seleksi Anda masih berlangsung. Nilai akhir dan peringkat akan muncul otomatis setelah hasil
                    dipublikasikan oleh panitia.
                  </Alert>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {/* Bagian 2: Hasil per tahap */}
          <Card className="no-print">
            <CardHeader title="Hasil per Tahap" desc="Nilai dan status kelulusan setiap tahap seleksi." />
            <CardBody className="pt-0">
              <DataTable
                columns={resultColumns}
                rows={appResults}
                loading={loading}
                empty={
                  <EmptyState
                    title="Belum ada nilai tahapan"
                    message="Nilai akan muncul setelah Anda mengikuti tahap seleksi dan nilai diinput oleh tim penguji."
                  />
                }
              />
            </CardBody>
          </Card>

          {/* Bagian 3: Bukti pendaftaran (area cetak) */}
          <div>
            <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Bukti Pendaftaran</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Buka dialog cetak untuk menyimpan bukti ini sebagai PDF.
                </p>
              </div>
              <Button onClick={() => window.print()} icon={<Printer size={15} />}>
                Cetak / Simpan PDF
              </Button>
            </div>

            <div className="print-area card rounded-xl border border-line bg-white p-6 text-slate-800 dark:border-line-dark dark:bg-slate-900 dark:text-slate-200">
              <div className="border-b-2 border-slate-700 pb-3 text-center dark:border-slate-300">
                <p className="text-xl font-bold tracking-widest">SIREK</p>
                <p className="text-sm font-medium">Sistem Rekrutmen Kesehatan</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Dikelola oleh Dinas Kesehatan - Terintegrasi, Transparan, dan Terpercaya
                </p>
              </div>
              <p className="mt-4 text-center text-sm font-bold uppercase tracking-wider">Bukti Pendaftaran Seleksi</p>
              <p className="mt-0.5 text-center text-xs text-slate-500">
                Nomor: <span className="font-mono font-semibold">{app.registrationNumber}</span>
              </p>

              <dl className="mt-5 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-[220px_1fr]">
                <dt className="text-slate-500">Nama Lengkap</dt>
                <dd className="font-semibold">{app.applicantName}</dd>
                {user?.applicant?.nik ? (
                  <>
                    <dt className="text-slate-500">NIK</dt>
                    <dd className="font-semibold font-mono">{user.applicant.nik}</dd>
                  </>
                ) : null}
                <dt className="text-slate-500">Email</dt>
                <dd>{app.applicantEmail}</dd>
                <dt className="text-slate-500">Lowongan</dt>
                <dd className="font-semibold">
                  {app.vacancyTitle} <span className="font-mono text-xs">({app.vacancyCode})</span>
                </dd>
                <dt className="text-slate-500">Instansi</dt>
                <dd>
                  {app.institutionName} <span className="font-mono text-xs">({app.institutionCode})</span>
                </dd>
                <dt className="text-slate-500">Jenis Penugasan</dt>
                <dd className="font-semibold">{ASSIGNMENT_META[app.assignmentType].label}</dd>
                <dt className="text-slate-500">Periode Rekrutmen</dt>
                <dd>{app.periodName}</dd>
                <dt className="text-slate-500">Tanggal Daftar</dt>
                <dd>{fmtDateTime(app.submittedAt ?? app.createdAt)}</dd>
                <dt className="text-slate-500">Tahap Saat Ini</dt>
                <dd>{STAGE_LABELS[app.stage]}</dd>
                <dt className="text-slate-500">Status Akhir</dt>
                <dd className="font-semibold">{OVERALL_META[app.overallStatus].label}</dd>
              </dl>

              <p className="mt-6 border-t border-line pt-3 text-[10px] text-slate-400 dark:border-line-dark">
                Dokumen ini dihasilkan otomatis oleh SIREK pada {fmtDateTime(new Date().toISOString())}. Bawa bukti
                pendaftaran ini (cetak fisik atau PDF) saat mengikuti setiap tahapan seleksi.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
