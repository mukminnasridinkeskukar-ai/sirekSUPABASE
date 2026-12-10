/**
 * Publikasi Hasil: ringkasan hasil terpublikasi dan aksi publikasi
 * gelombang hasil seleksi pada periode aktif. Publikasi bersifat final
 * dan tidak dapat ditarik kembali.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog,
  ErrorState, Loading, PageIntro,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtDateTime } from './shared';
import type { Application, RecruitmentPeriod, SelectionResult } from '../../lib/types';

const PAGE_SIZE = 10;

export default function Publish() {
  const { ds } = useAuth();
  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [pending, setPending] = useState<Application[]>([]);
  const [results, setResults] = useState<SelectionResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const activePeriod = useMemo(
    () => periods.find((p) => p.status === 'active') ?? periods[0],
    [periods],
  );

  const loadMeta = useCallback(async () => {
    if (!ds) return;
    const [periodRes, passedRes, failedRes] = await Promise.all([
      ds.listPeriods({ page: 1, pageSize: 100 }),
      ds.listApplications({ page: 1, pageSize: 1000, filters: { overallStatus: 'passed' } }),
      ds.listApplications({ page: 1, pageSize: 1000, filters: { overallStatus: 'failed' } }),
    ]);
    setPeriods(periodRes.rows);
    setPending([...passedRes.rows, ...failedRes.rows].filter((a) => a.stage === 'approval'));
  }, [ds]);

  const loadResults = useCallback(async (p: number) => {
    if (!ds) return;
    const res = await ds.listSelectionResults({
      page: p,
      pageSize: PAGE_SIZE,
      filters: { stage: 'published' },
    });
    setResults(res.rows);
    setTotal(res.total);
    setPage(p);
  }, [ds]);

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      await Promise.all([loadMeta(), loadResults(1)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data publikasi.');
    } finally {
      setLoading(false);
    }
  }, [ds, loadMeta, loadResults]);

  useEffect(() => { void load(); }, [load]);

  const doPublish = async () => {
    if (!ds || !activePeriod) return;
    setPublishing(true);
    try {
      const count = await ds.publishResults(activePeriod.id);
      setMsg(count > 0
        ? { tone: 'success', text: `${count} hasil seleksi berhasil dipublikasikan.` }
        : { tone: 'warning', text: 'Tidak ada hasil baru yang dipublikasikan.' });
      setPublishOpen(false);
      await Promise.all([loadMeta(), loadResults(1)]);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mempublikasikan hasil.' });
      setPublishOpen(false);
    } finally {
      setPublishing(false);
    }
  };

  const resultColumns: Column<SelectionResult>[] = [
    {
      key: 'name',
      header: 'Pelamar',
      render: (r) => <span className="font-medium text-slate-800 dark:text-slate-100">{r.applicantName}</span>,
    },
    { key: 'reg', header: 'No. Registrasi', render: (r) => r.registrationNumber },
    { key: 'score', header: 'Nilai', render: (r) => r.score, className: 'tabular-nums' },
    { key: 'rank', header: 'Peringkat', render: (r) => r.rank ?? '-', className: 'tabular-nums' },
    {
      key: 'passed',
      header: 'Kelulusan',
      render: (r) => r.passed
        ? <Badge tone="green">Lulus</Badge>
        : <Badge tone="red">Tidak Lulus</Badge>,
    },
    { key: 'publishedAt', header: 'Tanggal Publikasi', render: (r) => fmtDateTime(r.publishedAt) },
    { key: 'approved', header: 'Disetujui Oleh', render: (r) => r.approvedByName ?? '-', hideOnMobile: true },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Publikasi Hasil"
        desc="Publikasikan hasil akhir seleksi dan pantau hasil yang telah terpublikasi."
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      {error && !loading ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading ? (
        <Loading />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader title="Menunggu Publikasi" desc="Pelamar dengan hasil yang telah disetujui." />
              <CardBody className="p-4">
                <p className="text-3xl font-bold text-slate-800 dark:text-slate-100">{pending.length}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">pelamar siap dipublikasikan</p>
                {pending.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {pending.slice(0, 5).map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-slate-600 dark:text-slate-300">{a.applicantName}</span>
                        <span className="shrink-0 text-slate-400">{a.registrationNumber}</span>
                      </li>
                    ))}
                    {pending.length > 5 ? (
                      <li className="text-xs text-slate-400">+{pending.length - 5} pelamar lainnya</li>
                    ) : null}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-slate-400">Tidak ada pelamar menunggu publikasi.</p>
                )}
              </CardBody>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Aksi Publikasi" desc="Publikasikan hasil seleksi gelombang berjalan." />
              <CardBody className="space-y-3 p-4">
                {activePeriod ? (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Periode aktif:{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{activePeriod.name}</span>
                  </p>
                ) : (
                  <Alert tone="warning">
                    Tidak ada periode berstatus aktif. Publikasi memerlukan periode aktif.
                  </Alert>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Seluruh pelamar dengan hasil yang telah disetujui (lulus maupun tidak lulus) pada periode aktif
                  akan dipublikasikan sekaligus dan langsung dapat dilihat oleh pelamar.
                </p>
                <Button
                  onClick={() => setPublishOpen(true)}
                  disabled={!activePeriod}
                  icon={<Send size={15} />}
                >
                  Publikasikan Hasil Gelombang Ini
                </Button>
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Hasil Terpublikasi"
              desc={`Total ${total} hasil seleksi telah dipublikasikan.`}
            />
            <DataTable
              columns={resultColumns}
              rows={results}
              loading={loading}
              empty="Belum ada hasil seleksi yang dipublikasikan."
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              onPage={(p) => void loadResults(p)}
            />
          </Card>
        </>
      )}

      <ConfirmDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={() => void doPublish()}
        loading={publishing}
        confirmLabel="Ya, Publikasikan"
        title="Publikasikan Hasil Seleksi"
        message={activePeriod
          ? `Publikasikan seluruh hasil seleksi periode "${activePeriod.name}"? Perhatian: hasil yang telah dipublikasikan tidak dapat ditarik kembali dan langsung terlihat oleh pelamar.`
          : ''}
      />
    </div>
  );
}
