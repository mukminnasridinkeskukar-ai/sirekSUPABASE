/**
 * Laporan & Unduhan: pusat unduhan laporan CSV dengan filter periode dan
 * lowongan bersama yang berlaku untuk seluruh kartu laporan.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, ClipboardList, Download, FileSearch, FileText, Users } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Button, Card, CardBody, CardHeader, Field, Loading, PageIntro, Select,
} from '../../components/ui';
import type { RecruitmentPeriod, Vacancy } from '../../lib/types';

type ReportKind = 'applicants' | 'documents' | 'exam' | 'interview' | 'recap';

/** Unduh blob CSV via objek URL sementara (helper lokal). */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const REPORTS: { kind: ReportKind; title: string; desc: string; icon: typeof Users; tone: 'teal' | 'blue' | 'sky' | 'purple' | 'green' }[] = [
  {
    kind: 'applicants',
    title: 'Laporan Pendaftar',
    desc: 'Seluruh pendaftaran beserta tahapan, status seleksi, dan nilai terkininya.',
    icon: Users,
    tone: 'teal',
  },
  {
    kind: 'documents',
    title: 'Laporan Dokumen',
    desc: 'Rekap unggahan dokumen seluruh pelamar beserta status verifikasinya.',
    icon: FileSearch,
    tone: 'blue',
  },
  {
    kind: 'exam',
    title: 'Laporan Hasil CBT',
    desc: 'Nilai CBT seluruh peserta beserta status kelulusannya.',
    icon: ClipboardList,
    tone: 'sky',
  },
  {
    kind: 'interview',
    title: 'Laporan Penilaian Wawancara',
    desc: 'Rincian penilaian wawancara per pewawancara beserta rekomendasinya.',
    icon: ClipboardCheck,
    tone: 'purple',
  },
  {
    kind: 'recap',
    title: 'Rekapitulasi Akhir',
    desc: 'Gabungan nilai seluruh tahapan hingga hasil akhir dan peringkat pelamar.',
    icon: FileText,
    tone: 'green',
  },
];

export default function Reports() {
  const { ds } = useAuth();
  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [periodId, setPeriodId] = useState('all');
  const [vacancyId, setVacancyId] = useState('all');
  const [downloading, setDownloading] = useState<ReportKind | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadRefs = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    try {
      const [p, v] = await Promise.all([
        ds.listPeriods({ page: 1, pageSize: 100 }),
        ds.listVacancies({ page: 1, pageSize: 100 }),
      ]);
      setPeriods(p.rows);
      setVacancies(v.rows);
    } catch {
      /* opsi filter gagal dimuat; laporan tetap dapat diunduh tanpa filter */
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void loadRefs(); }, [loadRefs]);

  // Reset pilihan lowongan bila periode berubah agar opsi tetap konsisten.
  useEffect(() => { setVacancyId('all'); }, [periodId]);

  const vacancyOptions = useMemo(
    () => vacancies.filter((v) => periodId === 'all' || v.periodId === periodId),
    [vacancies, periodId],
  );

  const download = async (kind: ReportKind) => {
    if (!ds) return;
    setDownloading(kind);
    setMsg(null);
    try {
      const blob = await ds.exportReport(kind, {
        filters: {
          periodId: periodId === 'all' ? undefined : periodId,
          vacancyId: vacancyId === 'all' ? undefined : vacancyId,
        },
      });
      downloadBlob(blob, `sirek-${kind}.csv`);
      const title = REPORTS.find((r) => r.kind === kind)?.title ?? kind;
      setMsg({ tone: 'success', text: `Laporan "${title}" berhasil diunduh.` });
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengunduh laporan.' });
    } finally {
      setDownloading(null);
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="space-y-4">
      <PageIntro
        title="Laporan & Unduhan"
        desc="Pusat unduhan laporan format CSV. Filter periode dan lowongan berlaku untuk seluruh laporan."
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <CardHeader title="Filter Laporan" desc="Filter bersama untuk semua laporan di bawah." />
        <CardBody className="p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Periode">
              <Select value={periodId} onChange={(e) => setPeriodId(e.target.value)} aria-label="Filter periode laporan">
                <option value="all">Semua Periode</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Lowongan">
              <Select value={vacancyId} onChange={(e) => setVacancyId(e.target.value)} aria-label="Filter lowongan laporan">
                <option value="all">Semua Lowongan</option>
                {vacancyOptions.map((v) => (
                  <option key={v.id} value={v.id}>{v.code} - {v.title}</option>
                ))}
              </Select>
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r) => {
          const Icon = r.icon;
          return (
            <Card key={r.kind}>
              <CardBody className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className={`rounded-lg p-2 ${
                    r.tone === 'teal' ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
                      : r.tone === 'blue' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                        : r.tone === 'sky' ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                          : r.tone === 'purple' ? 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                  }`}>
                    <Icon size={18} />
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{r.title}</h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{r.desc}</p>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Mengikuti filter periode dan lowongan di atas.
                  </p>
                </div>
                <Button
                  className="mt-auto w-fit"
                  icon={<Download size={15} />}
                  loading={downloading === r.kind}
                  disabled={downloading !== null && downloading !== r.kind}
                  onClick={() => void download(r.kind)}
                >
                  Unduh CSV
                </Button>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
