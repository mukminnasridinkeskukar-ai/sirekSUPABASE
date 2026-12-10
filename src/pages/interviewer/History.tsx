/**
 * Riwayat Penilaian: seluruh penilaian wawancara yang pernah diinput oleh
 * pewawancara, dengan pencarian, pagination, dan modal detail penilaian.
 */
import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Button, Card, ErrorState, Field, Loading, Modal, PageIntro, SearchInput,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { RecommendationBadge, fmtDateTime } from './shared';
import type { InterviewAssessment } from '../../lib/types';

const PAGE_SIZE = 10;

const SCORE_COLS: { key: 'communication' | 'motivation' | 'knowledge' | 'ethics' | 'appearance'; header: string }[] = [
  { key: 'communication', header: 'Kom' },
  { key: 'motivation', header: 'Mot' },
  { key: 'knowledge', header: 'Tek' },
  { key: 'ethics', header: 'Etik' },
  { key: 'appearance', header: 'Penampil' },
];

const SCORE_DETAIL: { key: 'communication' | 'motivation' | 'knowledge' | 'ethics' | 'appearance'; label: string }[] = [
  { key: 'communication', label: 'Komunikasi' },
  { key: 'motivation', label: 'Motivasi' },
  { key: 'knowledge', label: 'Pengetahuan Teknis' },
  { key: 'ethics', label: 'Etika & Integritas' },
  { key: 'appearance', label: 'Kepribadian/Penampilan' },
];

export default function History() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<InterviewAssessment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<InterviewAssessment | null>(null);

  const load = useCallback(async (p: number, q: string) => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ds.listMyAssessments({ page: p, pageSize: PAGE_SIZE, search: q || undefined });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat penilaian.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void load(1, search); }, [load, search]);

  const columns: Column<InterviewAssessment>[] = [
    { key: 'time', header: 'Waktu', render: (a) => fmtDateTime(a.createdAt), hideOnMobile: true },
    {
      key: 'name',
      header: 'Pelamar',
      render: (a) => <span className="font-medium text-slate-800 dark:text-slate-100">{a.applicantName}</span>,
    },
    ...SCORE_COLS.map((c): Column<InterviewAssessment> => ({
      key: c.key,
      header: c.header,
      hideOnMobile: true,
      render: (a) => <span className="tabular-nums">{a.scores[c.key]}</span>,
    })),
    {
      key: 'total',
      header: 'Total',
      render: (a) => <span className="font-bold text-slate-800 dark:text-slate-100">{a.totalScore}</span>,
      className: 'tabular-nums',
    },
    { key: 'rec', header: 'Rekomendasi', render: (a) => <RecommendationBadge value={a.recommendation} /> },
    {
      key: 'notes',
      header: 'Catatan',
      render: (a) => a.notes
        ? (
          <p
            className="max-w-[220px] line-clamp-2 text-xs text-slate-500 dark:text-slate-400"
            title={a.notes}
          >
            {a.notes}
          </p>
        )
        : <span className="text-xs text-slate-400">-</span>,
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (a) => (
        <Button size="sm" variant="ghost" icon={<Eye size={13} />} onClick={() => setDetail(a)}>
          Detail
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Riwayat Penilaian"
        desc="Seluruh penilaian wawancara yang pernah Anda input."
        action={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari nama pelamar..."
            className="sm:w-72"
          />
        }
      />

      {error && !loading ? (
        <ErrorState message={error} onRetry={() => void load(1, search)} />
      ) : (
        <Card>
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            empty="Belum ada penilaian yang diinput."
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(p) => void load(p, search)}
          />
        </Card>
      )}

      <Modal open={detail !== null} onClose={() => setDetail(null)} title="Detail Penilaian Wawancara">
        {detail ? (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-line bg-slate-50 px-3 py-2.5 dark:border-line-dark dark:bg-slate-800/60">
              <p className="font-semibold text-slate-800 dark:text-slate-100">{detail.applicantName}</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Dinilai oleh {detail.interviewerName} - {fmtDateTime(detail.createdAt)}
              </p>
            </div>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {SCORE_DETAIL.map((c) => (
                <Field key={c.key} label={c.label}>
                  <p className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold tabular-nums text-slate-800 dark:border-line-dark dark:text-slate-100">
                    {detail.scores[c.key]} <span className="text-xs font-normal text-slate-400">/ 20</span>
                  </p>
                </Field>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-lg bg-brand-50 px-3 py-2.5 dark:bg-brand-900/20">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Total Nilai</p>
              <p className="text-xl font-bold text-brand-700 dark:text-brand-300">
                {detail.totalScore}<span className="text-xs font-medium text-slate-400"> / 100</span>
              </p>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-600 dark:text-slate-300">Rekomendasi</p>
              <RecommendationBadge value={detail.recommendation} />
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-600 dark:text-slate-300">Catatan</p>
              <p className="rounded-lg border border-line px-3 py-2 text-sm text-slate-600 dark:border-line-dark dark:text-slate-300">
                {detail.notes || '-'}
              </p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
