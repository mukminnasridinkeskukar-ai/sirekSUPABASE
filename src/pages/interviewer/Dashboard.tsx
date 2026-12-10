/**
 * Dashboard Tim Pewawancara: ringkasan statistik penugasan wawancara
 * dan pintasan cepat ke halaman kerja.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, ClipboardCheck, History, LayoutList, Users } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { Card, CardBody, ErrorState, Loading, PageIntro, StatCard } from '../../components/ui';
import type { InterviewerStats } from '../../lib/types';

const SHORTCUTS = [
  {
    to: '/interview/schedules',
    icon: LayoutList,
    title: 'Jadwal Wawancara',
    desc: 'Lihat jadwal dan daftar peserta wawancara.',
  },
  {
    to: '/interview/assessments',
    icon: ClipboardCheck,
    title: 'Penilaian Wawancara',
    desc: 'Input nilai peserta yang menunggu penilaian.',
  },
  {
    to: '/interview/history',
    icon: History,
    title: 'Riwayat Penilaian',
    desc: 'Telusuri seluruh penilaian yang pernah diinput.',
  },
];

export default function Dashboard() {
  const { ds, user } = useAuth();
  const [stats, setStats] = useState<InterviewerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      setStats(await ds.getInterviewerStats());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat statistik dashboard.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void load(); }, [load]);

  if (loading && !stats) return <Loading />;
  if (error && !stats) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!stats) return null;

  return (
    <div className="space-y-5">
      <PageIntro
        title={`Selamat datang, ${user?.fullName ?? 'Pewawancara'}`}
        desc="Ringkasan penugasan wawancara dan progres penilaian Anda."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Jadwal Mendatang" value={stats.upcomingSchedules} icon={<CalendarClock size={18} />} tone="blue" />
        <StatCard label="Peserta Ditugaskan" value={stats.assignedParticipants} icon={<Users size={18} />} tone="purple" />
        <StatCard label="Dinilai Saya" value={stats.assessedByMe} icon={<ClipboardCheck size={18} />} tone="green" />
        <StatCard label="Menunggu Penilaian" value={stats.pendingAssessment} icon={<History size={18} />} tone="amber" />
        <StatCard label="Rata-rata Nilai" value={stats.avgScore} sub="Skala 0-100" tone="teal" />
      </div>

      <Card>
        <CardBody className="p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Pintasan Cepat</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {SHORTCUTS.map((s) => {
              const Icon = s.icon;
              return (
                <Link
                  key={s.to}
                  to={s.to}
                  className="group rounded-xl border border-line bg-white p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/60 dark:border-line-dark dark:bg-slate-900 dark:hover:border-brand-700 dark:hover:bg-brand-900/20"
                >
                  <Icon size={20} className="text-brand-600 dark:text-brand-300" />
                  <p className="mt-2 text-sm font-semibold text-slate-800 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">
                    {s.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{s.desc}</p>
                </Link>
              );
            })}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
