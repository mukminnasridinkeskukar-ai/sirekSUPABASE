/**
 * Hasil Pengujian CBT: daftar nilai peserta dengan filter lulus/tidak lulus,
 * pencarian, pagination, dan unduh laporan CSV.
 */
import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Badge, Button, Card, EmptyState, PageIntro, SearchInput, Select,
} from '../../components/ui';
import { downloadBlob, errMessage, formatDateTime } from './helpers';
import type { ExamResult } from '../../lib/types';

const PAGE_SIZE = 10;

export default function Results() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<ExamResult[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [passedFilter, setPassedFilter] = useState('all');

  /* Unduh CSV */
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const load = useCallback(async (p: number, q: string, passed: string) => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listExamResults({
        page: p,
        pageSize: PAGE_SIZE,
        search: q || undefined,
        filters: { passed: passed === 'all' ? undefined : passed },
      });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(errMessage(err, 'Gagal memuat hasil pengujian.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load(1, search, passedFilter);
  }, [load, search, passedFilter]);

  const downloadCsv = async () => {
    if (!ds) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const blob = await ds.exportReport('exam');
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `hasil-cbt-${stamp}.csv`);
    } catch (err) {
      setDownloadError(errMessage(err, 'Gagal mengunduh laporan CSV.'));
    } finally {
      setDownloading(false);
    }
  };

  const columns: Column<ExamResult>[] = [
    {
      key: 'applicant',
      header: 'Pelamar',
      render: (r) => <p className="font-medium text-slate-800 dark:text-slate-100">{r.applicantName}</p>,
    },
    { key: 'schedule', header: 'Jadwal', render: (r) => r.scheduleName, hideOnMobile: true },
    { key: 'score', header: 'Nilai', render: (r) => <span className="font-semibold text-slate-800 dark:text-slate-100">{r.totalScore}</span> },
    { key: 'maxScore', header: 'Nilai Maks', render: (r) => r.maxScore },
    {
      key: 'passed',
      header: 'Hasil',
      render: (r) => (r.passed ? <Badge tone="green">Lulus</Badge> : <Badge tone="red">Tidak Lulus</Badge>),
    },
    {
      key: 'published',
      header: 'Dipublikasi',
      render: (r) => (r.published ? 'Ya' : 'Tidak'),
    },
    {
      key: 'createdAt',
      header: 'Tanggal',
      render: (r) => formatDateTime(r.createdAt),
      hideOnMobile: true,
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Hasil Pengujian"
        desc="Rekap nilai dan kelulusan peserta CBT seluruh jadwal."
        action={
          <Button onClick={downloadCsv} loading={downloading} icon={<Download size={15} />}>Unduh CSV</Button>
        }
      />

      {downloadError ? <Alert tone="error" onClose={() => setDownloadError('')}>{downloadError}</Alert> : null}
      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3 dark:border-line-dark">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari nama pelamar / jadwal..." className="w-full max-w-sm" />
          <div className="w-44">
            <label className="label" htmlFor="filter-passed">Hasil</label>
            <Select id="filter-passed" value={passedFilter} onChange={(e) => setPassedFilter(e.target.value)}>
              <option value="all">Semua Hasil</option>
              <option value="true">Lulus</option>
              <option value="false">Tidak Lulus</option>
            </Select>
          </div>
        </div>
        <div className="px-1 pb-1">
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error || undefined}
            empty={<EmptyState title="Belum ada hasil pengujian" message="Hasil akan muncul setelah nilai peserta diinput pada halaman Peserta CBT." />}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(p) => load(p, search, passedFilter)}
          />
        </div>
      </Card>
    </div>
  );
}
