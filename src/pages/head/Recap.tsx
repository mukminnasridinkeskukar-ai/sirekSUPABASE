/**
 * Rekapitulasi Hasil: gabungan nilai seluruh tahapan per pelamar dengan
 * filter periode, lowongan, instansi, tipe penugasan, pencarian, dan
 * ekspor CSV.
 */
import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, Field, PageIntro, SearchInput, Select,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { healthBadge, overallBadge, verificationBadge } from './shared';
import type { Institution, RecapRow, RecruitmentPeriod, Vacancy } from '../../lib/types';

const PAGE_SIZE = 10;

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

export default function Recap() {
  const { ds } = useAuth();
  const [rows, setRows] = useState<RecapRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [institutions, setInstitutions] = useState<Institution[]>([]);

  const [periodId, setPeriodId] = useState('all');
  const [vacancyId, setVacancyId] = useState('all');
  const [institutionId, setInstitutionId] = useState('all');
  const [assignmentType, setAssignmentType] = useState('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async (p: number) => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ds.getRecapitulation({
        page: p,
        pageSize: PAGE_SIZE,
        search: search || undefined,
        filters: { periodId, vacancyId, institutionId, assignmentType },
      });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat rekapitulasi.');
    } finally {
      setLoading(false);
    }
  }, [ds, periodId, vacancyId, institutionId, assignmentType, search]);

  useEffect(() => { void load(1); }, [load]);

  useEffect(() => {
    if (!ds) return;
    void (async () => {
      try {
        const [p, v, i] = await Promise.all([
          ds.listPeriods({ page: 1, pageSize: 100 }),
          ds.listVacancies({ page: 1, pageSize: 100 }),
          ds.listInstitutions({ page: 1, pageSize: 100 }),
        ]);
        setPeriods(p.rows);
        setVacancies(v.rows);
        setInstitutions(i.rows);
      } catch {
        /* opsi filter gagal dimuat; tabel tetap dapat digunakan */
      }
    })();
  }, [ds]);

  const downloadCsv = async () => {
    if (!ds) return;
    setDownloading(true);
    setMsg(null);
    try {
      const blob = await ds.exportReport('recap', {
        filters: { periodId, vacancyId, institutionId, assignmentType },
        search: search || undefined,
      });
      downloadBlob(blob, 'sirek-recap.csv');
      setMsg({ tone: 'success', text: 'Laporan rekapitulasi berhasil diunduh.' });
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal mengunduh laporan.' });
    } finally {
      setDownloading(false);
    }
  };

  const columns: Column<RecapRow>[] = [
    {
      key: 'rank',
      header: 'Peringkat',
      render: (r) => r.rank ?? '-',
      className: 'tabular-nums',
    },
    { key: 'reg', header: 'No. Registrasi', render: (r) => r.registrationNumber },
    {
      key: 'name',
      header: 'Nama',
      render: (r) => <span className="font-medium text-slate-800 dark:text-slate-100">{r.applicantName}</span>,
    },
    { key: 'vacancy', header: 'Lowongan', render: (r) => r.vacancyTitle, hideOnMobile: true },
    { key: 'institution', header: 'Instansi', render: (r) => r.institutionName, hideOnMobile: true },
    {
      key: 'verif',
      header: 'Verifikasi',
      render: (r) => {
        const b = verificationBadge(r.verificationPassed);
        return <Badge tone={b.tone}>{b.label}</Badge>;
      },
    },
    {
      key: 'cbt',
      header: 'Nilai CBT',
      render: (r) => r.examScore ?? '-',
      className: 'tabular-nums',
    },
    {
      key: 'health',
      header: 'Tes Kesehatan',
      render: (r) => {
        const b = healthBadge(r.healthPassed);
        return <Badge tone={b.tone}>{b.label}</Badge>;
      },
      hideOnMobile: true,
    },
    {
      key: 'interview',
      header: 'Nilai Wawancara',
      render: (r) => r.interviewScore ?? '-',
      className: 'tabular-nums',
    },
    {
      key: 'final',
      header: 'Nilai Final',
      render: (r) => r.finalScore !== undefined
        ? <span className="font-bold text-slate-800 dark:text-slate-100">{r.finalScore}</span>
        : '-',
      className: 'tabular-nums',
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => {
        const b = overallBadge(r.overallStatus);
        return <Badge tone={b.tone}>{b.label}</Badge>;
      },
    },
    {
      key: 'published',
      header: 'Publikasi',
      render: (r) => r.published
        ? <Badge tone="teal">Dipublikasi</Badge>
        : <span className="text-xs text-slate-400">-</span>,
      hideOnMobile: true,
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Rekapitulasi Hasil"
        desc="Gabungan nilai seluruh tahapan seleksi per pelamar."
        action={
          <Button icon={<Download size={15} />} loading={downloading} onClick={() => void downloadCsv()}>
            Unduh CSV
          </Button>
        }
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <CardBody className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Periode">
              <Select value={periodId} onChange={(e) => setPeriodId(e.target.value)} aria-label="Filter periode">
                <option value="all">Semua Periode</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Lowongan">
              <Select value={vacancyId} onChange={(e) => setVacancyId(e.target.value)} aria-label="Filter lowongan">
                <option value="all">Semua Lowongan</option>
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>{v.code} - {v.title}</option>
                ))}
              </Select>
            </Field>
            <Field label="Instansi">
              <Select value={institutionId} onChange={(e) => setInstitutionId(e.target.value)} aria-label="Filter instansi">
                <option value="all">Semua Instansi</option>
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Tipe Penugasan">
              <Select value={assignmentType} onChange={(e) => setAssignmentType(e.target.value)} aria-label="Filter tipe penugasan">
                <option value="all">Semua Tipe</option>
                <option value="umum">Umum</option>
                <option value="pkd">PKD</option>
              </Select>
            </Field>
            <Field label="Pencarian">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Cari nama atau no. registrasi..."
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <Card>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error ?? undefined}
          empty="Tidak ada data rekapitulasi sesuai filter."
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          onPage={(p) => void load(p)}
        />
      </Card>
    </div>
  );
}
