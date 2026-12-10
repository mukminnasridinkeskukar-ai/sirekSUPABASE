/**
 * Detail jadwal wawancara: informasi jadwal, daftar peserta, dan aksi
 * penilaian. Admin dapat menambah peserta dari kandidat yang lolos
 * tes kesehatan atau sedang berada pada tahap wawancara.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState,
  ErrorState, Loading, Modal, PageIntro,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { STAGE_LABELS, STAGE_STATUS_LABELS } from '../../lib/stages';
import { AssessmentModal, PresenceBadge, ScheduleStatusBadge, fmtDateTime } from './shared';
import type { Application, InterviewParticipant, InterviewSchedule } from '../../lib/types';

function stageStatusTone(s: Application['stageStatus']): 'green' | 'red' | 'sky' | 'amber' {
  if (s === 'passed') return 'green';
  if (s === 'failed') return 'red';
  if (s === 'in_review') return 'sky';
  return 'amber';
}

/* ---------- Modal tambah peserta (khusus admin) ---------- */
function AddParticipantsModal({ open, onClose, scheduleId, existingIds, onDone }: {
  open: boolean;
  onClose: () => void;
  scheduleId: string;
  existingIds: string[];
  onDone: (message: string) => void;
}) {
  const { ds } = useAuth();
  const [candidates, setCandidates] = useState<Application[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !ds) return;
    setError(null);
    setSelected(new Set());
    setLoading(true);
    void (async () => {
      try {
        const [health, interview] = await Promise.all([
          ds.listApplications({ page: 1, pageSize: 100, filters: { stage: 'health', stageStatus: 'passed' } }),
          ds.listApplications({ page: 1, pageSize: 100, filters: { stage: 'interview' } }),
        ]);
        const exclude = new Set(existingIds);
        const seen = new Set<string>();
        const merged: Application[] = [];
        for (const a of [...health.rows, ...interview.rows]) {
          if (seen.has(a.id) || exclude.has(a.id)) continue;
          seen.add(a.id);
          merged.push(a);
        }
        setCandidates(merged);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat daftar kandidat.');
      } finally {
        setLoading(false);
      }
    })();
  }, [open, ds, scheduleId, existingIds]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submit = async () => {
    if (!ds || selected.size === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await ds.addInterviewParticipants(scheduleId, [...selected]);
      onDone(`${selected.size} peserta berhasil ditambahkan ke jadwal.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan peserta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Tambah Peserta Wawancara"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>Batal</Button>
          <Button onClick={() => void submit()} loading={submitting} disabled={selected.size === 0}>
            Tambahkan ({selected.size})
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Kandidat berasal dari pelamar yang lulus tes kesehatan atau sedang berada pada tahap wawancara.
          Pelamar yang sudah terdaftar pada jadwal ini tidak ditampilkan.
        </p>
        {error ? <Alert tone="error" onClose={() => setError(null)}>{error}</Alert> : null}
        {loading ? (
          <Loading label="Memuat kandidat..." />
        ) : candidates.length === 0 ? (
          <EmptyState
            title="Tidak ada kandidat tersedia"
            message="Seluruh pelamar yang memenuhi syarat sudah terdaftar pada jadwal ini."
          />
        ) : (
          <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line dark:divide-line-dark dark:border-line-dark">
            {candidates.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-600"
                    checked={selected.has(c.id)}
                    onChange={() => toggle(c.id)}
                    aria-label={`Pilih ${c.applicantName}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{c.applicantName}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {c.registrationNumber} - {c.vacancyTitle}
                    </p>
                  </div>
                  <Badge tone={stageStatusTone(c.stageStatus)}>
                    {STAGE_LABELS[c.stage]}: {STAGE_STATUS_LABELS[c.stageStatus]}
                  </Badge>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/* ---------- Halaman detail ---------- */
export default function ScheduleDetail() {
  const { ds, user } = useAuth();
  const params = useParams();
  const scheduleId = params.scheduleId;
  const isAdmin = user?.roles.includes('admin') ?? false;

  const [schedule, setSchedule] = useState<InterviewSchedule | null>(null);
  const [rows, setRows] = useState<InterviewParticipant[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [assessTarget, setAssessTarget] = useState<InterviewParticipant | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async (p: number) => {
    if (!ds || !scheduleId) return;
    setLoading(true);
    setError(null);
    try {
      const [schedRes, partRes] = await Promise.all([
        ds.listInterviewSchedules({ page: 1, pageSize: 200 }),
        ds.listInterviewParticipants(scheduleId, { page: p, pageSize }),
      ]);
      setSchedule(schedRes.rows.find((s) => s.id === scheduleId) ?? null);
      setRows(partRes.rows);
      setTotal(partRes.total);
      setPage(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail jadwal.');
    } finally {
      setLoading(false);
    }
  }, [ds, scheduleId]);

  useEffect(() => { void load(1); }, [load]);

  const participantIds = useMemo(() => rows.map((r) => r.applicationId), [rows]);

  const columns: Column<InterviewParticipant>[] = [
    { key: 'slot', header: 'Slot Waktu', render: (p) => fmtDateTime(p.slotStart) },
    {
      key: 'name',
      header: 'Peserta',
      render: (p) => <span className="font-medium text-slate-800 dark:text-slate-100">{p.applicantName}</span>,
    },
    { key: 'reg', header: 'No. Registrasi', render: (p) => p.registrationNumber, hideOnMobile: true },
    { key: 'status', header: 'Status', render: (p) => <PresenceBadge status={p.status} /> },
    {
      key: 'actions',
      header: 'Aksi',
      render: (p) => p.status === 'waiting' ? (
        <Button size="sm" icon={<ClipboardCheck size={13} />} onClick={() => setAssessTarget(p)}>Nilai</Button>
      ) : (
        <span className="text-xs text-slate-400">-</span>
      ),
    },
  ];

  if (!scheduleId) return <ErrorState message="ID jadwal wawancara tidak valid." />;
  if (loading && !schedule) return <Loading />;
  if (error && !schedule) return <ErrorState message={error} onRetry={() => void load(1)} />;
  if (!schedule) {
    return (
      <div className="space-y-4">
        <ErrorState message="Jadwal wawancara tidak ditemukan." onRetry={() => void load(1)} />
        <div className="text-center">
          <Link
            to="/interview/schedules"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline dark:text-brand-300"
          >
            <ArrowLeft size={15} /> Kembali ke daftar jadwal
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        to="/interview/schedules"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline dark:text-brand-300"
      >
        <ArrowLeft size={15} /> Kembali ke daftar jadwal
      </Link>

      <PageIntro
        title={schedule.name}
        desc={`Periode: ${schedule.periodName}`}
        action={isAdmin ? (
          <Button icon={<UserPlus size={15} />} onClick={() => setAddOpen(true)}>+ Tambah Peserta</Button>
        ) : undefined}
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <Card>
        <CardHeader title="Informasi Jadwal" />
        <CardBody className="p-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Status</p>
              <div className="mt-1"><ScheduleStatusBadge status={schedule.status} /></div>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Waktu Mulai</p>
              <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">{fmtDateTime(schedule.startAt)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Waktu Selesai</p>
              <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">{fmtDateTime(schedule.endAt)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Lokasi</p>
              <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">{schedule.location}</p>
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Anggota Panel ({schedule.panelMembers.length})</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {schedule.panelMembers.length === 0 ? (
                  <span className="text-xs text-slate-400">Belum ada anggota panel.</span>
                ) : (
                  schedule.panelMembers.map((m) => (
                    <Badge key={m} tone="purple">{m}</Badge>
                  ))
                )}
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Daftar Peserta"
          desc={`Total ${total} peserta pada jadwal ini.`}
        />
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error ?? undefined}
          empty="Belum ada peserta pada jadwal ini."
          page={page}
          pageSize={pageSize}
          total={total}
          onPage={(p) => void load(p)}
        />
      </Card>

      <AssessmentModal
        open={assessTarget !== null}
        onClose={() => setAssessTarget(null)}
        participant={assessTarget}
        onSubmitted={(text) => { setMsg({ tone: 'success', text }); void load(page); }}
      />

      <AddParticipantsModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        scheduleId={schedule.id}
        existingIds={participantIds}
        onDone={(text) => { setMsg({ tone: 'success', text }); void load(1); }}
      />
    </div>
  );
}
