/**
 * Halaman Penilaian Wawancara: daftar peserta yang ditugaskan kepada
 * pewawancara dengan tab Menunggu / Selesai / Semua dan formulir penilaian.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Button, Card, ErrorState, Loading, PageIntro, Tabs,
} from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { AssessmentModal, PresenceBadge, fmtDateTime } from './shared';
import type { InterviewParticipant } from '../../lib/types';

type TabKey = 'waiting' | 'done' | 'all';

const PAGE_SIZE = 10;

export default function Assessments() {
  const { ds } = useAuth();
  const [parts, setParts] = useState<InterviewParticipant[]>([]);
  const [scheduleNames, setScheduleNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [tab, setTab] = useState<TabKey>('waiting');
  const [page, setPage] = useState(1);
  const [assessTarget, setAssessTarget] = useState<InterviewParticipant | null>(null);

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      const [assignments, schedules] = await Promise.all([
        ds.listMyInterviewAssignments({ page: 1, pageSize: 1000 }),
        ds.listInterviewSchedules({ page: 1, pageSize: 200 }),
      ]);
      setParts(assignments.rows);
      const names: Record<string, string> = {};
      for (const s of schedules.rows) names[s.id] = s.name;
      setScheduleNames(names);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data penugasan.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage(1); }, [tab]);

  const counts = useMemo(() => ({
    waiting: parts.filter((p) => p.status === 'waiting').length,
    done: parts.filter((p) => p.status === 'done').length,
    all: parts.length,
  }), [parts]);

  const filtered = useMemo(
    () => (tab === 'all' ? parts : parts.filter((p) => p.status === tab)),
    [parts, tab],
  );
  const total = filtered.length;
  const pageRows = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  const columns: Column<InterviewParticipant>[] = [
    { key: 'slot', header: 'Slot Waktu', render: (p) => fmtDateTime(p.slotStart) },
    {
      key: 'name',
      header: 'Peserta',
      render: (p) => <span className="font-medium text-slate-800 dark:text-slate-100">{p.applicantName}</span>,
    },
    { key: 'reg', header: 'No. Registrasi', render: (p) => p.registrationNumber, hideOnMobile: true },
    { key: 'schedule', header: 'Jadwal', render: (p) => scheduleNames[p.scheduleId] ?? '-', hideOnMobile: true },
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

  const EMPTY_BY_TAB: Record<TabKey, string> = {
    waiting: 'Tidak ada peserta yang menunggu penilaian.',
    done: 'Belum ada penilaian yang selesai.',
    all: 'Belum ada penugasan peserta wawancara.',
  };

  return (
    <div className="space-y-4">
      <PageIntro
        title="Penilaian Wawancara"
        desc="Input nilai wawancara untuk peserta yang ditugaskan kepada Anda."
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      {error && !loading ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <Card>
          <div className="px-4 pt-3">
            <Tabs
              tabs={[
                { key: 'waiting', label: 'Menunggu', count: counts.waiting },
                { key: 'done', label: 'Selesai', count: counts.done },
                { key: 'all', label: 'Semua', count: counts.all },
              ]}
              active={tab}
              onChange={(k) => setTab(k as TabKey)}
            />
          </div>
          <DataTable
            columns={columns}
            rows={pageRows}
            loading={loading}
            empty={EMPTY_BY_TAB[tab]}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={setPage}
          />
        </Card>
      )}

      <AssessmentModal
        open={assessTarget !== null}
        onClose={() => setAssessTarget(null)}
        participant={assessTarget}
        onSubmitted={(text) => { setMsg({ tone: 'success', text }); void load(); }}
      />
    </div>
  );
}
