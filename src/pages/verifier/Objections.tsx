/**
 * Sanggahan (VERIFIKATOR): daftar sanggahan pelamar per status dengan tab,
 * pencarian, paginasi sisi adapter, serta modal tanggapan (pesan sanggahan
 * ditampilkan, tanggapan wajib, keputusan Diterima/Ditolak) -> ds.respondObjection.
 */
import { useCallback, useEffect, useState } from 'react';
import { Eye, Gavel, MessageSquareWarning, Send } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { STAGE_LABELS } from '../../lib/stages';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Badge, Button, Card, EmptyState, ErrorState, Field, Loading, Modal, PageIntro,
  SearchInput, Select, Tabs, Textarea,
} from '../../components/ui';
import type { Objection } from '../../lib/types';
import { OBJECTION_STATUS_BADGE, errMsg, fmtDateTime } from './helpers';

type TabKey = 'submitted' | 'in_review' | 'accepted' | 'rejected' | 'all';
type CountKey = Exclude<TabKey, 'all'>;
type Decision = 'accepted' | 'rejected';

const PAGE_SIZE = 10;

const TABS: { key: TabKey; label: string; emptyTitle: string; emptyMsg: string }[] = [
  {
    key: 'submitted',
    label: 'Terkirim',
    emptyTitle: 'Tidak ada sanggahan baru',
    emptyMsg: 'Tidak ada sanggahan yang menunggu ditanggapi.',
  },
  {
    key: 'in_review',
    label: 'Ditinjau',
    emptyTitle: 'Tidak ada sanggahan ditinjau',
    emptyMsg: 'Tidak ada sanggahan yang sedang ditinjau.',
  },
  {
    key: 'accepted',
    label: 'Diterima',
    emptyTitle: 'Belum ada sanggahan diterima',
    emptyMsg: 'Belum ada sanggahan dengan keputusan diterima.',
  },
  {
    key: 'rejected',
    label: 'Ditolak',
    emptyTitle: 'Belum ada sanggahan ditolak',
    emptyMsg: 'Belum ada sanggahan dengan keputusan ditolak.',
  },
  {
    key: 'all',
    label: 'Semua',
    emptyTitle: 'Belum ada sanggahan',
    emptyMsg: 'Sanggahan yang diajukan pelamar akan muncul di sini.',
  },
];

const COUNT_KEYS: CountKey[] = ['submitted', 'in_review', 'accepted', 'rejected'];

const DECISION_OPTIONS: { value: Decision; label: string }[] = [
  { value: 'accepted', label: 'Diterima' },
  { value: 'rejected', label: 'Ditolak' },
];

export default function Objections() {
  const { ds } = useAuth();
  const [tab, setTab] = useState<TabKey>('submitted');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [rows, setRows] = useState<Objection[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<CountKey, number> | null>(null);

  const [success, setSuccess] = useState<string | null>(null);
  const [respondTo, setRespondTo] = useState<Objection | null>(null);
  const [viewItem, setViewItem] = useState<Objection | null>(null);
  const [response, setResponse] = useState('');
  const [decision, setDecision] = useState<Decision>('accepted');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  /* Jumlah item per tab (kosmetik): 1 request ringan (pageSize 1) per status */
  const loadCounts = useCallback(() => {
    if (!ds) return;
    Promise.all(
      COUNT_KEYS.map((k) => ds.listObjections({ page: 1, pageSize: 1, filters: { status: k } })),
    )
      .then((res) => {
        const c = {} as Record<CountKey, number>;
        COUNT_KEYS.forEach((k, i) => {
          c[k] = res[i].total;
        });
        setCounts(c);
      })
      .catch(() => {
        /* hitungan tab bersifat tambahan, abaikan bila gagal */
      });
  }, [ds]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  /* Daftar sanggahan: server-side filter + search + pagination */
  useEffect(() => {
    if (!ds) return;
    let alive = true;
    setLoading(true);
    setError(null);
    const filters: Record<string, string | boolean | undefined> =
      tab === 'all' ? {} : { status: tab };
    ds.listObjections({ page, pageSize: PAGE_SIZE, search: search || undefined, filters })
      .then((res) => {
        if (!alive) return;
        setRows(res.rows);
        setTotal(res.total);
      })
      .catch((e: unknown) => {
        if (alive) setError(errMsg(e, 'Gagal memuat daftar sanggahan.'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [ds, tab, search, page, tick]);

  if (!ds) return <Loading />;

  const changeTab = (k: string) => {
    setTab(k as TabKey);
    setPage(1);
  };

  const openRespond = (o: Objection) => {
    setRespondTo(o);
    setResponse('');
    setDecision('accepted');
    setModalError(null);
  };

  const submitRespond = async () => {
    if (!ds || !respondTo) return;
    if (!response.trim()) {
      setModalError('Tanggapan wajib diisi.');
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      await ds.respondObjection(respondTo.id, response.trim(), decision);
      setRespondTo(null);
      setSuccess(
        `Tanggapan untuk sanggahan "${respondTo.subject}" terkirim (keputusan: ${decision === 'accepted' ? 'Diterima' : 'Ditolak'}).`,
      );
      loadCounts();
      setTick((t) => t + 1);
    } catch (e) {
      setModalError(errMsg(e, 'Gagal mengirim tanggapan sanggahan.'));
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<Objection>[] = [
    {
      key: 'applicant',
      header: 'Pelamar',
      render: (o) => <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{o.applicantName}</span>,
    },
    {
      key: 'subject',
      header: 'Subjek',
      render: (o) => (
        <span className="block max-w-[260px] truncate text-xs text-slate-600 dark:text-slate-300" title={o.subject}>
          {o.subject}
        </span>
      ),
    },
    {
      key: 'stage',
      header: 'Tahap',
      hideOnMobile: true,
      render: (o) => <span className="text-xs text-slate-600 dark:text-slate-300">{STAGE_LABELS[o.stage]}</span>,
    },
    {
      key: 'createdAt',
      header: 'Tanggal',
      hideOnMobile: true,
      render: (o) => <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{fmtDateTime(o.createdAt)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (o) => {
        const b = OBJECTION_STATUS_BADGE[o.status];
        return <Badge tone={b.tone}>{b.label}</Badge>;
      },
    },
    {
      key: 'aksi',
      header: 'Aksi',
      render: (o) =>
        o.status === 'submitted' || o.status === 'in_review' ? (
          <Button size="sm" icon={<Send size={13} />} onClick={() => openRespond(o)}>
            Tanggapi
          </Button>
        ) : (
          <Button size="sm" variant="secondary" icon={<Eye size={13} />} onClick={() => setViewItem(o)}>
            Lihat Detail
          </Button>
        ),
    },
  ];

  const activeTab = TABS.find((t) => t.key === tab) ?? TABS[0];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Sanggahan"
        desc="Proses sanggahan pelamar atas hasil verifikasi berkas. Berikan tanggapan dan keputusan akhir."
      />

      {success ? (
        <Alert tone="success" onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      ) : null}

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

        <div className="border-b border-line px-4 py-3 dark:border-line-dark">
          <SearchInput
            className="max-w-sm"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Cari nama pelamar atau subjek sanggahan..."
          />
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
                  icon={<MessageSquareWarning size={36} />}
                />
              }
            />
          )}
        </div>
      </Card>

      {/* Modal tanggapan sanggahan */}
      <Modal
        open={respondTo !== null}
        onClose={() => (submitting ? undefined : setRespondTo(null))}
        title="Tanggapi Sanggahan"
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setRespondTo(null)}>
              Batal
            </Button>
            <Button loading={submitting} onClick={submitRespond} icon={<Gavel size={14} />}>
              Kirim Tanggapan
            </Button>
          </>
        }
      >
        {respondTo ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-line bg-slate-50 px-3 py-2.5 dark:border-line-dark dark:bg-slate-800/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{respondTo.subject}</p>
                <Badge tone={OBJECTION_STATUS_BADGE[respondTo.status].tone}>
                  {OBJECTION_STATUS_BADGE[respondTo.status].label}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Pelamar: {respondTo.applicantName} - Tahap: {STAGE_LABELS[respondTo.stage]} - {fmtDateTime(respondTo.createdAt)}
              </p>
            </div>
            <div>
              <p className="label">Pesan Sanggahan</p>
              <p className="whitespace-pre-wrap rounded-lg border border-line bg-white px-3 py-2 text-sm text-slate-600 dark:border-line-dark dark:bg-slate-900 dark:text-slate-300">
                {respondTo.message}
              </p>
            </div>
            <Field label="Tanggapan Verifikator" required hint="Jelaskan dasar keputusan secara jelas untuk pelamar.">
              <Textarea
                value={response}
                onChange={(e) => setResponse(e.target.value)}
                rows={4}
                placeholder="Tulis tanggapan atas sanggahan pelamar..."
                autoFocus
              />
            </Field>
            <Field label="Keputusan" required>
              <Select value={decision} onChange={(e) => setDecision(e.target.value as Decision)}>
                {DECISION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            {modalError ? <Alert tone="error">{modalError}</Alert> : null}
          </div>
        ) : null}
      </Modal>

      {/* Modal detail sanggahan selesai diproses */}
      <Modal
        open={viewItem !== null}
        onClose={() => setViewItem(null)}
        title="Detail Sanggahan"
        footer={
          <Button variant="secondary" onClick={() => setViewItem(null)}>
            Tutup
          </Button>
        }
      >
        {viewItem ? (
          <div className="space-y-2.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-800 dark:text-slate-100">{viewItem.subject}</p>
              <Badge tone={OBJECTION_STATUS_BADGE[viewItem.status].tone}>
                {OBJECTION_STATUS_BADGE[viewItem.status].label}
              </Badge>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Pelamar</p>
              <p className="text-slate-700 dark:text-slate-200">{viewItem.applicantName}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Tahap</p>
              <p className="text-slate-700 dark:text-slate-200">{STAGE_LABELS[viewItem.stage]}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Dikirim</p>
              <p className="text-slate-700 dark:text-slate-200">{fmtDateTime(viewItem.createdAt)}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Pesan Sanggahan</p>
              <p className="whitespace-pre-wrap rounded-lg border border-line bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-line-dark dark:bg-slate-800/60 dark:text-slate-300">
                {viewItem.message}
              </p>
            </div>
            {viewItem.respondedAt ? (
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Ditanggapi</p>
                <p className="text-slate-700 dark:text-slate-200">
                  {fmtDateTime(viewItem.respondedAt)}
                  {viewItem.assignedToName ? ` oleh ${viewItem.assignedToName}` : ''}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
