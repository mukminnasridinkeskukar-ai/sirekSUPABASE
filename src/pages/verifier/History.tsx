/**
 * Riwayat Verifikasi (VERIFIKATOR): log seluruh keputusan verifikasi dokumen
 * dari seluruh verifikator. Filter aksi, pencarian, paginasi sisi adapter,
 * dan modal detail catatan lengkap. Data via ds.listVerificationHistory.
 */
import { useEffect, useState } from 'react';
import { History as HistoryIcon } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Badge, Button, Card, EmptyState, ErrorState, Loading, Modal, PageIntro, SearchInput, Select,
} from '../../components/ui';
import type { VerificationLog } from '../../lib/types';
import { ACTION_BADGE, errMsg, fmtDateTime } from './helpers';

type ActionFilter = 'all' | VerificationLog['action'];

const PAGE_SIZE = 10;

const ACTION_OPTIONS: { value: ActionFilter; label: string }[] = [
  { value: 'all', label: 'Semua Aksi' },
  { value: 'verified', label: 'Disetujui' },
  { value: 'rejected', label: 'Ditolak' },
  { value: 'fix_required', label: 'Minta Perbaikan' },
];

export default function History() {
  const { ds } = useAuth();
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [rows, setRows] = useState<VerificationLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<VerificationLog | null>(null);

  useEffect(() => {
    if (!ds) return;
    let alive = true;
    setLoading(true);
    setError(null);
    ds.listVerificationHistory({
      page,
      pageSize: PAGE_SIZE,
      search: search || undefined,
      filters: { action: actionFilter },
    })
      .then((res) => {
        if (!alive) return;
        setRows(res.rows);
        setTotal(res.total);
      })
      .catch((e: unknown) => {
        if (alive) setError(errMsg(e, 'Gagal memuat riwayat verifikasi.'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [ds, actionFilter, search, page, tick]);

  if (!ds) return <Loading />;

  const columns: Column<VerificationLog>[] = [
    {
      key: 'time',
      header: 'Waktu',
      render: (l) => <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{fmtDateTime(l.createdAt)}</span>,
    },
    {
      key: 'verifier',
      header: 'Verifikator',
      render: (l) => <span className="text-xs text-slate-700 dark:text-slate-200">{l.verifierName || '-'}</span>,
    },
    {
      key: 'applicant',
      header: 'Pelamar',
      render: (l) => <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{l.applicantName || '-'}</span>,
    },
    {
      key: 'docType',
      header: 'Jenis Dokumen',
      hideOnMobile: true,
      render: (l) => <span className="text-xs text-slate-600 dark:text-slate-300">{l.documentTypeName || '-'}</span>,
    },
    {
      key: 'action',
      header: 'Aksi',
      render: (l) => {
        const b = ACTION_BADGE[l.action];
        return <Badge tone={b.tone}>{b.label}</Badge>;
      },
    },
    {
      key: 'notes',
      header: 'Catatan',
      render: (l) =>
        l.notes ? (
          <button
            type="button"
            onClick={() => setDetail(l)}
            className="line-clamp-2 block max-w-[260px] text-left text-xs text-slate-500 decoration-dotted underline-offset-2 hover:text-brand-700 hover:underline dark:text-slate-400 dark:hover:text-brand-300"
            title="Klik untuk melihat catatan lengkap"
          >
            {l.notes}
          </button>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Riwayat Verifikasi"
        desc="Log seluruh keputusan verifikasi dokumen beserta catatan verifikator."
      />

      <Card>
        <div className="flex flex-col gap-2 border-b border-line px-4 py-3 dark:border-line-dark md:flex-row md:items-center">
          <SearchInput
            className="md:max-w-xs md:flex-1"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Cari pelamar, jenis dokumen, atau verifikator..."
          />
          <Select
            className="md:w-52"
            value={actionFilter}
            aria-label="Filter aksi"
            onChange={(e) => {
              setActionFilter(e.target.value as ActionFilter);
              setPage(1);
            }}
          >
            {ACTION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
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
                  title="Belum ada riwayat"
                  message="Keputusan verifikasi dokumen akan tercatat di sini setelah Anda memproses berkas pelamar."
                  icon={<HistoryIcon size={36} />}
                />
              }
            />
          )}
        </div>
      </Card>

      {/* Modal detail catatan lengkap */}
      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Detail Verifikasi"
        size="sm"
        footer={
          <Button variant="secondary" onClick={() => setDetail(null)}>
            Tutup
          </Button>
        }
      >
        {detail ? (
          <div className="space-y-2.5 text-sm">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Pelamar</p>
              <p className="font-semibold text-slate-800 dark:text-slate-100">{detail.applicantName || '-'}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Jenis Dokumen</p>
              <p className="text-slate-700 dark:text-slate-200">{detail.documentTypeName || '-'}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Verifikator</p>
              <p className="text-slate-700 dark:text-slate-200">{detail.verifierName || '-'}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Waktu</p>
              <p className="text-slate-700 dark:text-slate-200">{fmtDateTime(detail.createdAt)}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Aksi</p>
              <div className="mt-1">
                <Badge tone={ACTION_BADGE[detail.action].tone}>{ACTION_BADGE[detail.action].label}</Badge>
              </div>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Catatan</p>
              <p className="whitespace-pre-wrap rounded-lg border border-line bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-line-dark dark:bg-slate-800/60 dark:text-slate-300">
                {detail.notes || '-'}
              </p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
