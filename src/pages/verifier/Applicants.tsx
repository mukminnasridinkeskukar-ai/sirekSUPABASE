/**
 * Daftar Pelamar (VERIFIKATOR): antrian verifikasi berkas dengan tab status
 * tahap, pencarian nama/no. registrasi, filter lowongan & periode, dan
 * paginasi sisi adapter. Aksi utama: "Periksa Berkas" menuju halaman review.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, FileSearch } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { STAGE_STATUS_LABELS } from '../../lib/stages';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Badge, Button, Card, EmptyState, ErrorState, Loading, PageIntro, SearchInput, Select, Tabs,
} from '../../components/ui';
import type { Application, RecruitmentPeriod, Vacancy } from '../../lib/types';
import { ASSIGNMENT_BADGE, STAGE_STATUS_BADGE, errMsg, fmtDateTime } from './helpers';

type TabKey = 'in_review' | 'fix_required' | 'passed' | 'failed' | 'all';
type CountKey = Exclude<TabKey, 'all'>;

const PAGE_SIZE = 10;

const TABS: { key: TabKey; label: string; emptyTitle: string; emptyMsg: string }[] = [
  {
    key: 'in_review',
    label: 'Menunggu Verifikasi',
    emptyTitle: 'Antrian kosong',
    emptyMsg: 'Tidak ada pelamar yang menunggu verifikasi berkas.',
  },
  {
    key: 'fix_required',
    label: 'Perlu Perbaikan',
    emptyTitle: 'Tidak ada perbaikan tertunda',
    emptyMsg: 'Tidak ada pelamar dengan dokumen yang perlu diperbaiki.',
  },
  {
    key: 'passed',
    label: 'Lulus',
    emptyTitle: 'Belum ada yang lulus',
    emptyMsg: 'Belum ada pelamar yang lulus verifikasi berkas.',
  },
  {
    key: 'failed',
    label: 'Ditolak',
    emptyTitle: 'Tidak ada yang ditolak',
    emptyMsg: 'Tidak ada pelamar yang dinyatakan tidak lulus verifikasi.',
  },
  {
    key: 'all',
    label: 'Semua',
    emptyTitle: 'Belum ada pendaftar',
    emptyMsg: 'Belum ada pendaftaran pelamar yang tercatat.',
  },
];

const COUNT_KEYS: CountKey[] = ['in_review', 'fix_required', 'passed', 'failed'];

export default function Applicants() {
  const { ds } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>('in_review');
  const [search, setSearch] = useState('');
  const [vacancyId, setVacancyId] = useState('all');
  const [periodId, setPeriodId] = useState('all');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [rows, setRows] = useState<Application[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<CountKey, number> | null>(null);

  /* Opsi filter: lowongan & periode (pageSize 100, sekali saat mount) */
  useEffect(() => {
    if (!ds) return;
    let alive = true;
    Promise.all([ds.listVacancies({ page: 1, pageSize: 100 }), ds.listPeriods({ page: 1, pageSize: 100 })])
      .then(([v, p]) => {
        if (!alive) return;
        setVacancies(v.rows);
        setPeriods(p.rows);
      })
      .catch(() => {
        /* filter opsional: biarkan kosong bila gagal */
      });
    return () => {
      alive = false;
    };
  }, [ds]);

  /* Jumlah item per tab (kosmetik): 1 request ringan (pageSize 1) per status */
  useEffect(() => {
    if (!ds) return;
    let alive = true;
    Promise.all(
      COUNT_KEYS.map((k) =>
        ds.listApplications({ page: 1, pageSize: 1, filters: { stage: 'verification', stageStatus: k } }),
      ),
    )
      .then((res) => {
        if (!alive) return;
        const c = {} as Record<CountKey, number>;
        COUNT_KEYS.forEach((k, i) => {
          c[k] = res[i].total;
        });
        setCounts(c);
      })
      .catch(() => {
        /* hitungan tab bersifat tambahan, abaikan bila gagal */
      });
    return () => {
      alive = false;
    };
  }, [ds]);

  /* Daftar aplikasi: server-side filter + search + pagination */
  useEffect(() => {
    if (!ds) return;
    let alive = true;
    setLoading(true);
    setError(null);
    const filters: Record<string, string | boolean | undefined> =
      tab === 'all' ? {} : { stage: 'verification', stageStatus: tab };
    if (vacancyId !== 'all') filters.vacancyId = vacancyId;
    if (periodId !== 'all') filters.periodId = periodId;
    ds.listApplications({ page, pageSize: PAGE_SIZE, search: search || undefined, filters })
      .then((res) => {
        if (!alive) return;
        setRows(res.rows);
        setTotal(res.total);
      })
      .catch((e: unknown) => {
        if (alive) setError(errMsg(e, 'Gagal memuat daftar pelamar.'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [ds, tab, search, vacancyId, periodId, page, tick]);

  if (!ds) return <Loading />;

  const changeTab = (k: string) => {
    setTab(k as TabKey);
    setPage(1);
  };
  const changeSearch = (v: string) => {
    setSearch(v);
    setPage(1);
  };

  const columns: Column<Application>[] = [
    {
      key: 'reg',
      header: 'No. Registrasi',
      render: (a) => <span className="font-medium text-slate-700 dark:text-slate-200">{a.registrationNumber}</span>,
    },
    {
      key: 'name',
      header: 'Nama Pelamar',
      render: (a) => <span className="text-slate-700 dark:text-slate-200">{a.applicantName}</span>,
    },
    {
      key: 'vacancy',
      header: 'Lowongan',
      hideOnMobile: true,
      render: (a) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">{a.vacancyCode}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400" title={a.vacancyTitle}>
            {a.vacancyTitle}
          </p>
        </div>
      ),
    },
    {
      key: 'institution',
      header: 'Instansi',
      hideOnMobile: true,
      render: (a) => <span className="text-xs text-slate-600 dark:text-slate-300">{a.institutionName}</span>,
    },
    {
      key: 'type',
      header: 'Tipe',
      render: (a) => {
        const b = ASSIGNMENT_BADGE[a.assignmentType];
        return <Badge tone={b.tone}>{b.label}</Badge>;
      },
    },
    {
      key: 'stageStatus',
      header: 'Status Tahap',
      render: (a) => {
        const b = STAGE_STATUS_BADGE[a.stageStatus];
        return (
          <span title={STAGE_STATUS_LABELS[a.stageStatus]}>
            <Badge tone={b.tone}>{b.label}</Badge>
          </span>
        );
      },
    },
    {
      key: 'verifier',
      header: 'Verifikator',
      hideOnMobile: true,
      render: (a) => <span className="text-xs text-slate-600 dark:text-slate-300">{a.assignedVerifierName ?? '-'}</span>,
    },
    {
      key: 'submittedAt',
      header: 'Tanggal Daftar',
      hideOnMobile: true,
      render: (a) => <span className="text-xs text-slate-500 dark:text-slate-400">{fmtDateTime(a.submittedAt ?? a.createdAt)}</span>,
    },
    {
      key: 'aksi',
      header: 'Aksi',
      render: (a) => (
        <Button size="sm" icon={<FileSearch size={13} />} onClick={() => navigate(`/verify/review/${a.id}`)}>
          Periksa Berkas
        </Button>
      ),
    },
  ];

  const activeTab = TABS.find((t) => t.key === tab) ?? TABS[0];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Daftar Pelamar"
        desc="Antrian verifikasi berkas pelamar. Pilih pelamar untuk memeriksa dokumen satu per satu."
      />

      <Card>
        <div className="px-4 pt-3">
          <Tabs
            tabs={TABS.map((t) => ({
              key: t.key,
              label: t.label,
              count: t.key !== 'all' && counts ? counts[t.key] : undefined,
            }))}
            active={tab}
            onChange={changeTab}
          />
        </div>

        <div className="flex flex-col gap-2 border-b border-line px-4 py-3 dark:border-line-dark md:flex-row md:items-center">
          <SearchInput
            className="md:max-w-xs md:flex-1"
            value={search}
            onChange={changeSearch}
            placeholder="Cari nama pelamar atau no. registrasi..."
          />
          <Select
            className="md:w-64"
            value={vacancyId}
            aria-label="Filter lowongan"
            onChange={(e) => {
              setVacancyId(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Lowongan</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} - {v.title}
              </option>
            ))}
          </Select>
          <Select
            className="md:w-56"
            value={periodId}
            aria-label="Filter periode"
            onChange={(e) => {
              setPeriodId(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Semua Periode</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="px-4 pb-2 pt-1">
          {error ? (
            <ErrorState message={error} onRetry={() => setTick((t) => t + 1)} />
          ) : (
            <DataTable
              columns={columns}
              rows={rows}
              loading={loading}
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              onPage={setPage}
              empty={
                <EmptyState
                  title={activeTab.emptyTitle}
                  message={activeTab.emptyMsg}
                  icon={<ClipboardList size={36} />}
                />
              }
            />
          )}
        </div>
      </Card>
    </div>
  );
}
