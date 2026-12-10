/**
 * Persetujuan Hasil: pelamar yang telah menyelesaikan tahap wawancara atau
 * rekapitulasi menunggu persetujuan kepala dinas (per baris atau massal).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, ConfirmDialog, ErrorState,
  Loading, PageIntro, SearchInput,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { STAGE_LABELS, STAGE_STATUS_LABELS } from '../../lib/stages';
import { stageStatusBadge } from './shared';
import type { Application, RecruitmentPeriod } from '../../lib/types';

const PAGE_SIZE = 10;

export default function Approval() {
  const { ds } = useAuth();
  const [periods, setPeriods] = useState<RecruitmentPeriod[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [approveTarget, setApproveTarget] = useState<Application | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      const [periodRes, appRes] = await Promise.all([
        ds.listPeriods({ page: 1, pageSize: 100 }),
        ds.listApplications({ page: 1, pageSize: 1000, filters: { overallStatus: 'in_process' } }),
      ]);
      setPeriods(periodRes.rows);
      setApps(appRes.rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data persetujuan.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage(1); }, [search]);

  const activePeriod = useMemo(
    () => periods.find((p) => p.status === 'active') ?? periods[0],
    [periods],
  );

  const ready = useMemo(
    () => apps.filter(
      (a) => (a.stage === 'interview' || a.stage === 'recap') && (a.stageStatus === 'passed' || a.stageStatus === 'failed'),
    ),
    [apps],
  );

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return ready;
    return ready.filter((a) =>
      [a.applicantName, a.registrationNumber, a.vacancyTitle].some((f) => f.toLowerCase().includes(s)),
    );
  }, [ready, search]);

  const pageRows = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  const approveOne = async () => {
    if (!ds || !approveTarget) return;
    setBusy(true);
    try {
      await ds.approveApplicationResult(approveTarget.id);
      setMsg({ tone: 'success', text: `Hasil seleksi ${approveTarget.applicantName} telah disetujui.` });
      await load();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menyetujui hasil seleksi.' });
    } finally {
      setBusy(false);
      setApproveTarget(null);
    }
  };

  const approveAll = async () => {
    if (!ds || !activePeriod) return;
    setBusy(true);
    try {
      const count = await ds.approveAllResults(activePeriod.id);
      setMsg({ tone: 'success', text: `${count} hasil seleksi berhasil disetujui.` });
      setBulkOpen(false);
      await load();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Gagal menyetujui hasil secara massal.' });
      setBulkOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<Application>[] = [
    {
      key: 'name',
      header: 'Nama',
      render: (a) => <span className="font-medium text-slate-800 dark:text-slate-100">{a.applicantName}</span>,
    },
    { key: 'reg', header: 'No. Registrasi', render: (a) => a.registrationNumber, hideOnMobile: true },
    { key: 'vacancy', header: 'Lowongan', render: (a) => a.vacancyTitle },
    {
      key: 'final',
      header: 'Nilai Final',
      render: (a) => a.finalScore !== undefined
        ? <span className="font-bold tabular-nums text-slate-800 dark:text-slate-100">{a.finalScore}</span>
        : '-',
      className: 'tabular-nums',
    },
    {
      key: 'stage',
      header: 'Status Tahap',
      render: (a) => {
        const b = stageStatusBadge(a.stageStatus);
        return (
          <div className="flex flex-col items-start gap-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">{STAGE_LABELS[a.stage]}</span>
            <Badge tone={b.tone}>{STAGE_STATUS_LABELS[a.stageStatus]}</Badge>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (a) => (
        <Button size="sm" icon={<ShieldCheck size={13} />} onClick={() => setApproveTarget(a)}>
          Setujui
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro
        title="Persetujuan Hasil"
        desc="Setujui hasil seleksi pelamar yang telah menyelesaikan tahap wawancara atau rekapitulasi."
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      {error && !loading ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading ? (
        <Loading />
      ) : (
        <>
          <Card>
            <CardBody className="p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Siap disetujui:{' '}
                    <span className="text-brand-700 dark:text-brand-300">{ready.length} pelamar</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {activePeriod
                      ? `Periode aktif: ${activePeriod.name}`
                      : 'Periode berstatus aktif tidak ditemukan; persetujuan massal tidak tersedia.'}
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <SearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder="Cari nama, no. registrasi, lowongan..."
                    className="sm:w-72"
                  />
                  <Button
                    icon={<CheckCheck size={15} />}
                    onClick={() => setBulkOpen(true)}
                    disabled={ready.length === 0 || !activePeriod}
                  >
                    Setujui Semua
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <DataTable
              columns={columns}
              rows={pageRows}
              loading={loading}
              empty="Tidak ada pelamar yang menunggu persetujuan."
              page={page}
              pageSize={PAGE_SIZE}
              total={filtered.length}
              onPage={setPage}
            />
          </Card>
        </>
      )}

      <ConfirmDialog
        open={approveTarget !== null}
        onClose={() => setApproveTarget(null)}
        onConfirm={() => void approveOne()}
        loading={busy}
        danger={false}
        confirmLabel="Setujui"
        title="Setujui Hasil Seleksi"
        message={approveTarget
          ? `Setujui hasil seleksi ${approveTarget.applicantName} (${STAGE_LABELS[approveTarget.stage]} - ${STAGE_STATUS_LABELS[approveTarget.stageStatus]})?`
          : ''}
      />

      <ConfirmDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onConfirm={() => void approveAll()}
        loading={busy}
        danger={false}
        confirmLabel="Setujui Semua"
        title="Setujui Seluruh Hasil Seleksi"
        message={activePeriod
          ? `Setujui seluruh ${ready.length} hasil seleksi pada periode "${activePeriod.name}"? Hasil lulus maupun tidak lulus pada tahap wawancara/rekapitulasi akan diproses.`
          : ''}
      />
    </div>
  );
}
